import { getDb, logActivity } from '../db.js';

/**
 * Records a real revenue sale or cost event into the immutable ledger
 * and updates the venture's month-to-date totals.
 */
export function recordLedgerEntry({
  ventureId = null,
  entryType, // 'revenue' | 'cost'
  source,
  amountCents,
  currency = 'USD',
  description = '',
  externalId = ''
}) {
  const db = getDb();

  if (externalId) {
    const dup = db.prepare('SELECT id FROM ledger_entries WHERE external_id = ? AND source = ?').get(externalId, source);
    if (dup) return { deduplicated: true, id: dup.id };
  }

  const res = db
    .prepare(
      `INSERT INTO ledger_entries (venture_id, entry_type, source, amount_cents, currency, description, external_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(ventureId, entryType, source, Math.round(amountCents), currency, description, externalId);

  if (ventureId) {
    reconcileVentureTotals(ventureId);
  }

  logActivity(
    `${entryType === 'revenue' ? 'Revenue' : 'Cost'} $${(amountCents / 100).toFixed(2)} (${source}): ${description}`,
    { ventureId, level: 'info', actor: 'ledger' }
  );

  return { deduplicated: false, id: res.lastInsertRowid };
}

export function reconcileVentureTotals(ventureId) {
  const db = getDb();
  const rev =
    db
      .prepare(
        "SELECT COALESCE(SUM(amount_cents), 0) AS total FROM ledger_entries WHERE venture_id = ? AND entry_type = 'revenue' AND created_at >= date('now', 'start of month')"
      )
      .get(ventureId)?.total || 0;
  const cost =
    db
      .prepare(
        "SELECT COALESCE(SUM(amount_cents), 0) AS total FROM ledger_entries WHERE venture_id = ? AND entry_type = 'cost' AND created_at >= date('now', 'start of month')"
      )
      .get(ventureId)?.total || 0;

  db.prepare("UPDATE ventures SET revenue_cents_mtd = ?, cost_cents_mtd = ?, updated_at = datetime('now') WHERE id = ?").run(
    rev,
    cost,
    ventureId
  );
  return { rev, cost };
}

/**
 * Unified webhook processor for zero-fixed-fee payment processors:
 * - Stripe (checkout.session.completed / payment_intent.succeeded)
 * - Polar.sh (order.paid / checkout.updated)
 * - Lemon Squeezy (order_created)
 */
export function handlePaymentWebhook(provider, body) {
  const db = getDb();
  let slug = '';
  let amountCents = 0;
  let currency = 'USD';
  let externalId = '';
  let description = '';

  if (provider === 'stripe') {
    const obj = body?.data?.object || body;
    slug = obj?.metadata?.venture_slug || obj?.client_reference_id || '';
    amountCents = Number(obj?.amount_total ?? obj?.amount_received ?? obj?.amount ?? 0);
    currency = (obj?.currency || 'usd').toUpperCase();
    externalId = obj?.id || body?.id || '';
    description = `Stripe checkout (${obj?.customer_details?.email || 'customer'})`;
  } else if (provider === 'polar') {
    const obj = body?.data || body;
    slug = obj?.metadata?.venture_slug || obj?.product?.metadata?.venture_slug || '';
    amountCents = Number(obj?.amount ?? obj?.net_amount ?? 0);
    currency = (obj?.currency || 'usd').toUpperCase();
    externalId = obj?.id || '';
    description = `Polar.sh MoR order (${obj?.customer_email || 'customer'})`;
  } else if (provider === 'lemonsqueezy') {
    const attr = body?.data?.attributes || {};
    slug = body?.meta?.custom_data?.venture_slug || '';
    amountCents = Number(attr.total ?? attr.subtotal ?? 0);
    currency = (attr.currency || 'USD').toUpperCase();
    externalId = String(body?.data?.id || '');
    description = `Lemon Squeezy MoR order (${attr.user_email || 'customer'})`;
  }

  if (amountCents <= 0) {
    return { ok: false, message: 'No positive amount found in webhook payload' };
  }

  let venture = slug ? db.prepare('SELECT * FROM ventures WHERE slug = ?').get(slug) : null;
  if (!venture) {
    venture = db.prepare('SELECT * FROM ventures ORDER BY id ASC LIMIT 1').get();
  }

  const entry = recordLedgerEntry({
    ventureId: venture?.id || null,
    entryType: 'revenue',
    source: provider,
    amountCents,
    currency,
    description,
    externalId
  });

  return { ok: true, ventureSlug: venture?.slug || null, amountCents, ...entry };
}

/**
 * Optional live sync with Stripe Balance Transactions if STRIPE_SECRET_KEY is configured.
 */
export async function syncExternalRevenueForVenture(venture) {
  reconcileVentureTotals(venture.id);

  if (process.env.STRIPE_SECRET_KEY) {
    try {
      const res = await fetch('https://api.stripe.com/v1/checkout/sessions?limit=10', {
        headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` }
      });
      if (res.ok) {
        const data = await res.json();
        let synced = 0;
        for (const s of data.data || []) {
          if (s.payment_status === 'paid' && s.metadata?.venture_slug === venture.slug) {
            const out = recordLedgerEntry({
              ventureId: venture.id,
              entryType: 'revenue',
              source: 'stripe',
              amountCents: s.amount_total || 0,
              currency: (s.currency || 'usd').toUpperCase(),
              description: `Stripe sync (${s.customer_details?.email || 'paid'})`,
              externalId: s.id
            });
            if (!out.deduplicated) synced += 1;
          }
        }
        return { ok: true, summary: `Synced Stripe (${synced} new paid sessions)` };
      }
    } catch (err) {
      return { ok: false, summary: `Stripe sync error: ${err.message}` };
    }
  }

  return { ok: true, summary: `Ledger reconciled ($${(venture.revenue_cents_mtd / 100).toFixed(2)} MTD)` };
}
