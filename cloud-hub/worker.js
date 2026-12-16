/**
 * CAS Foundry Cloud Hub — Cloudflare Worker (24/7 Monitoring + Revenue Dashboard)
 *
 * - Zero self-healing, zero AI keys, zero GitHub tokens.
 * - Designed to sit strictly behind Cloudflare Zero Trust Access at hub.casfoundry.com.
 * - Persists history in Cloudflare D1 (binding: DB) when attached, and still works
 *   gracefully out-of-the-box with live edge checks before D1 is attached!
 */

const DEFAULT_PRODUCTS = [
  {
    slug: 'casfoundry-site',
    name: 'CAS Foundry',
    category: 'Studio Site',
    url: 'https://casfoundry.com',
    health_url: 'https://casfoundry.com/',
    price_gbp: 0,
    fixed_cost_gbp_mo: 0.73 // £8.72/yr Cloudflare Registrar ÷ 12
  },
  {
    slug: 'snapmate',
    name: 'SnapMate',
    category: 'Chess Utility & PDF',
    url: 'https://snapmate.casfoundry.com',
    health_url: 'https://snapmate.casfoundry.com/health.json',
    price_gbp: 15,
    fixed_cost_gbp_mo: 0
  }
];

let schemaReady = false;

async function ensureSchema(db) {
  if (!db || schemaReady) return;
  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Web App',
        url TEXT NOT NULL,
        health_url TEXT NOT NULL,
        price_gbp REAL NOT NULL DEFAULT 15,
        fixed_cost_gbp_mo REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'up',
        last_status_code INTEGER DEFAULT 200,
        last_latency_ms INTEGER DEFAULT 0,
        last_checked_at TEXT DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS uptime_checks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_slug TEXT NOT NULL,
        ok INTEGER NOT NULL,
        status_code INTEGER NOT NULL,
        latency_ms INTEGER NOT NULL,
        checked_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS ledger (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_slug TEXT DEFAULT '',
        entry_type TEXT NOT NULL,
        source TEXT NOT NULL,
        amount_pence INTEGER NOT NULL,
        currency TEXT NOT NULL DEFAULT 'GBP',
        description TEXT DEFAULT '',
        external_id TEXT DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_slug TEXT NOT NULL,
        event_type TEXT NOT NULL,
        message TEXT DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `)
  ]);

  for (const p of DEFAULT_PRODUCTS) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO products (slug, name, category, url, health_url, price_gbp, fixed_cost_gbp_mo)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(p.slug, p.name, p.category, p.url, p.health_url, p.price_gbp, p.fixed_cost_gbp_mo)
      .run();
  }
  await db
    .prepare("UPDATE products SET fixed_cost_gbp_mo = 0.73 WHERE slug = 'casfoundry-site' AND fixed_cost_gbp_mo = 0.67")
    .run();

  schemaReady = true;
}

async function probeUrl(healthUrl) {
  const start = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(healthUrl, {
      method: 'GET',
      headers: { 'User-Agent': 'CASFoundry-Monitor/1.0' },
      signal: controller.signal
    });
    clearTimeout(timer);
    return {
      ok: res.ok,
      statusCode: res.status,
      latencyMs: Date.now() - start
    };
  } catch {
    return {
      ok: false,
      statusCode: 0,
      latencyMs: Date.now() - start
    };
  }
}

async function runHealthSweep(env) {
  const db = env.DB;
  if (db) {
    await ensureSchema(db);
    const { results: products } = await db.prepare('SELECT * FROM products ORDER BY id ASC').all();
    const checked = [];
    for (const p of products) {
      const res = await probeUrl(p.health_url || p.url);
      await db
        .prepare(
          `UPDATE products
           SET status = ?, last_status_code = ?, last_latency_ms = ?, last_checked_at = datetime('now')
           WHERE slug = ?`
        )
        .bind(res.ok ? 'up' : 'down', res.statusCode, res.latencyMs, p.slug)
        .run();
      await db
        .prepare('INSERT INTO uptime_checks (product_slug, ok, status_code, latency_ms) VALUES (?, ?, ?, ?)')
        .bind(p.slug, res.ok ? 1 : 0, res.statusCode, res.latencyMs)
        .run();
      checked.push({ slug: p.slug, ...res });
    }
    // Keep table lean (last 30 days)
    await db.prepare("DELETE FROM uptime_checks WHERE checked_at < datetime('now', '-30 days')").run();
    return checked;
  }

  // Fallback without D1 attached yet: live ephemeral probe
  const checked = [];
  for (const p of DEFAULT_PRODUCTS) {
    const res = await probeUrl(p.health_url);
    checked.push({ slug: p.slug, ...res });
  }
  return checked;
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'no-store'
    }
  });
}

export default {
  // 5-minute automated uptime check via Cloudflare Cron Trigger
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runHealthSweep(env));
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const accessEmail = request.headers.get('Cf-Access-Authenticated-User-Email') || '';
    const db = env.DB || null;

    if (db) {
      await ensureSchema(db);
    }

    // --- API: Fleet Overview ---
    if (path === '/api/overview' && request.method === 'GET') {
      if (!db) {
        // Live stateless fallback before user attaches D1 binding
        const products = [];
        for (const p of DEFAULT_PRODUCTS) {
          const r = await probeUrl(p.health_url);
          products.push({
            ...p,
            status: r.ok ? 'up' : 'down',
            last_status_code: r.statusCode,
            last_latency_ms: r.latencyMs,
            last_checked_at: new Date().toISOString(),
            revenue_pence_mtd: 0,
            cost_pence_mtd: Math.round(p.fixed_cost_gbp_mo * 100),
            checks_24h: 1,
            uptime_pct_24h: r.ok ? 100 : 0,
            latency_history: [r.latencyMs]
          });
        }
        const totalCostPence = products.reduce((s, p) => s + p.cost_pence_mtd, 0);
        return jsonResponse({
          storageMode: 'ephemeral',
          accessEmail,
          kpis: {
            productCount: products.length,
            monitorsDown: products.filter((p) => p.status === 'down').length,
            revenuePence: 0,
            costPence: totalCostPence,
            netPence: -totalCostPence,
            errors24h: 0
          },
          products,
          ledger: [],
          events: []
        });
      }

      const { results: rawProducts } = await db.prepare('SELECT * FROM products ORDER BY id ASC').all();
      const { results: ledger } = await db.prepare('SELECT * FROM ledger ORDER BY id DESC LIMIT 50').all();
      const { results: events } = await db.prepare('SELECT * FROM events ORDER BY id DESC LIMIT 30').all();

      const products = [];
      for (const p of rawProducts) {
        const revRow = await db
          .prepare(
            "SELECT COALESCE(SUM(amount_pence), 0) AS t FROM ledger WHERE product_slug = ? AND entry_type = 'revenue' AND created_at >= date('now', 'start of month')"
          )
          .bind(p.slug)
          .first();
        const costRow = await db
          .prepare(
            "SELECT COALESCE(SUM(amount_pence), 0) AS t FROM ledger WHERE product_slug = ? AND entry_type = 'cost' AND created_at >= date('now', 'start of month')"
          )
          .bind(p.slug)
          .first();
        const checkStats = await db
          .prepare(
            "SELECT COUNT(*) AS total, COALESCE(SUM(ok), 0) AS up_count FROM uptime_checks WHERE product_slug = ? AND checked_at >= datetime('now', '-24 hours')"
          )
          .bind(p.slug)
          .first();
        const { results: recentLat } = await db
          .prepare('SELECT latency_ms FROM uptime_checks WHERE product_slug = ? ORDER BY id DESC LIMIT 12')
          .bind(p.slug)
          .all();

        const totalChecks = Number(checkStats?.total || 0);
        const upCount = Number(checkStats?.up_count || 0);
        products.push({
          ...p,
          revenue_pence_mtd: Number(revRow?.t || 0),
          cost_pence_mtd: Number(costRow?.t || 0),
          checks_24h: totalChecks,
          uptime_pct_24h: totalChecks > 0 ? Math.round((upCount / totalChecks) * 1000) / 10 : 100,
          latency_history: recentLat.map((r) => r.latency_ms).reverse()
        });
      }

      const mtdRev = await db
        .prepare("SELECT COALESCE(SUM(amount_pence), 0) AS t FROM ledger WHERE entry_type = 'revenue' AND created_at >= date('now', 'start of month')")
        .first();
      const mtdCost = await db
        .prepare("SELECT COALESCE(SUM(amount_pence), 0) AS t FROM ledger WHERE entry_type = 'cost' AND created_at >= date('now', 'start of month')")
        .first();
      const err24h = await db
        .prepare("SELECT COUNT(*) AS c FROM events WHERE event_type = 'error' AND created_at >= datetime('now', '-24 hours')")
        .first();

      const revenuePence = Number(mtdRev?.t || 0);
      const costPence = Number(mtdCost?.t || 0);

      return jsonResponse({
        storageMode: 'd1',
        accessEmail,
        kpis: {
          productCount: products.length,
          monitorsDown: products.filter((p) => p.status === 'down').length,
          revenuePence,
          costPence,
          netPence: revenuePence - costPence,
          errors24h: Number(err24h?.c || 0)
        },
        products,
        ledger,
        events
      });
    }

    // --- API: Trigger Immediate Uptime Sweep ---
    if (path === '/api/check-now' && request.method === 'POST') {
      const checked = await runHealthSweep(env);
      return jsonResponse({ ok: true, checked });
    }

    // --- API: Add a Product to Monitor ---
    if (path === '/api/products' && request.method === 'POST') {
      if (!db) return jsonResponse({ error: 'Attach a Cloudflare D1 binding named DB to save custom products.' }, 400);
      const body = await request.json().catch(() => ({}));
      const name = String(body.name || '').trim();
      const urlVal = String(body.url || '').trim();
      if (!name || !urlVal) return jsonResponse({ error: 'name and url are required' }, 400);

      const slug = (body.slug || name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const healthUrl = String(body.health_url || urlVal).trim();

      await db
        .prepare(
          `INSERT INTO products (slug, name, category, url, health_url, price_gbp, fixed_cost_gbp_mo)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(slug) DO UPDATE SET name=excluded.name, url=excluded.url, health_url=excluded.health_url`
        )
        .bind(slug, name, String(body.category || 'Web App'), urlVal, healthUrl, Number(body.price_gbp || 0), Number(body.fixed_cost_gbp_mo || 0))
        .run();

      await runHealthSweep(env);
      return jsonResponse({ ok: true, slug }, 201);
    }

    // --- API: Delete Monitored Product ---
    if (path.startsWith('/api/products/') && request.method === 'DELETE') {
      if (!db) return jsonResponse({ error: 'D1 not attached' }, 400);
      const slug = decodeURIComponent(path.slice('/api/products/'.length));
      await db.prepare('DELETE FROM products WHERE slug = ?').bind(slug).run();
      return jsonResponse({ ok: true });
    }

    // --- API: Record Manual Revenue or Cost Entry ---
    if (path === '/api/ledger' && request.method === 'POST') {
      if (!db) return jsonResponse({ error: 'Attach a Cloudflare D1 binding named DB to persist ledger entries.' }, 400);
      const body = await request.json().catch(() => ({}));
      const entryType = body.entryType === 'cost' ? 'cost' : 'revenue';
      const amountPence = Math.round(Number(body.amountGbp || 0) * 100);
      if (amountPence <= 0) return jsonResponse({ error: 'amountGbp must be > 0' }, 400);

      await db
        .prepare(
          `INSERT INTO ledger (product_slug, entry_type, source, amount_pence, currency, description)
           VALUES (?, ?, ?, ?, 'GBP', ?)`
        )
        .bind(String(body.productSlug || ''), entryType, String(body.source || 'manual'), amountPence, String(body.description || ''))
        .run();

      return jsonResponse({ ok: true }, 201);
    }

    // --- API: Polar.sh Webhook Receiver (Path-bypassed in Cloudflare Access later) ---
    if (path === '/api/webhooks/polar' && request.method === 'POST') {
      if (!db) return jsonResponse({ ok: false, error: 'D1 not attached' }, 503);
      const body = await request.json().catch(() => ({}));
      const obj = body?.data || body;
      const eventType = body?.type || 'order.paid';

      if (!['order.paid', 'order.created', 'checkout.updated'].includes(eventType) && !obj?.amount) {
        return jsonResponse({ ok: true, ignored: eventType });
      }

      const amount = Number(obj?.net_amount ?? obj?.amount ?? 0);
      const currency = String(obj?.currency || 'GBP').toUpperCase();
      const slug = String(obj?.metadata?.product_slug || obj?.product?.metadata?.product_slug || 'snapmate');
      const externalId = String(obj?.id || '');
      const desc = `Polar ${eventType} (${obj?.customer_email || 'customer'})`;

      if (amount > 0) {
        if (externalId) {
          const dup = await db.prepare('SELECT id FROM ledger WHERE external_id = ?').bind(externalId).first();
          if (dup) return jsonResponse({ ok: true, deduplicated: true });
        }
        await db
          .prepare(
            `INSERT INTO ledger (product_slug, entry_type, source, amount_pence, currency, description, external_id)
             VALUES (?, 'revenue', 'polar', ?, ?, ?, ?)`
          )
          .bind(slug, Math.round(amount), currency, desc, externalId)
          .run();
      }

      return jsonResponse({ ok: true, recorded: amount > 0 });
    }

    // Serve static Cloud Hub UI with strict noindex header
    const assetRes = await env.ASSETS.fetch(request);
    const headers = new Headers(assetRes.headers);
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    return new Response(assetRes.body, {
      status: assetRes.status,
      statusText: assetRes.statusText,
      headers
    });
  }
};
