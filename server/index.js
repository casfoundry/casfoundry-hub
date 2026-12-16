import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'node:url';
import { getConfig, getDb, logActivity, setConfig, VENTURES_DIR } from './db.js';
import { getAllOpportunities, seedOpportunities, ZERO_COST_ARCHETYPES } from './core/playbooks.js';
import { detectEnvironment } from './core/detector.js';
import { enqueueBuild, processQueue } from './core/buildQueue.js';
import { addCustomOpportunity, autonomousIncubateNext, spawnVenture } from './core/ventureFactory.js';
import { runAutopilotJobById, runDueAutopilotJobs, startAutopilotLoop } from './core/autopilot.js';
import { handlePaymentWebhook, recordLedgerEntry } from './core/revenue.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIST = path.resolve(__dirname, '..', 'web', 'dist');

// Load .env if present (zero-dependency lightweight parser)
loadDotEnv(path.resolve(__dirname, '..', '.env'));

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Initialize SQLite, seed low-cost playbooks, detect local CLIs (claude/codex/vercel)
const db = getDb();
seedOpportunities(db);

let envSnapshot = null;
detectEnvironment()
  .then((snap) => {
    envSnapshot = snap;
  })
  .catch(() => {});

// Serve every autonomously generated venture live at /preview/:slug/
app.use('/preview', express.static(VENTURES_DIR, { extensions: ['html'] }));

// --- Lichess Cloud Eval Zero-Cost Cached Proxy (keeps analysis 100% on-site) ---
const lichessCache = new Map();
app.get('/api/chess/cloud-eval', async (req, res) => {
  const fen = String(req.query.fen || '').trim();
  const multiPv = Math.min(5, Math.max(1, Number(req.query.multiPv || 4)));
  if (!fen) return res.status(400).json({ error: 'fen query parameter is required' });

  const cacheKey = `${fen}|${multiPv}`;
  const cached = lichessCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 10 * 60 * 1000) {
    return res.json(cached.data);
  }

  try {
    const url = `https://lichess.org/api/cloud-eval?fen=${encodeURIComponent(fen)}&multiPv=${multiPv}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const upstream = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'SnapMate/1.0 (VentureOS)' },
      signal: controller.signal
    });
    clearTimeout(timer);

    if (upstream.status === 404) {
      const miss = { found: false, source: 'lichess-cloud', reason: 'not_cached_in_lichess_cloud' };
      lichessCache.set(cacheKey, { ts: Date.now(), data: miss });
      return res.json(miss);
    }

    if (!upstream.ok) {
      return res.json({ found: false, source: 'lichess-cloud', reason: `upstream_${upstream.status}` });
    }

    const raw = await upstream.json();
    const payload = {
      found: true,
      source: 'lichess-cloud',
      fen: raw.fen || fen,
      depth: raw.depth || 0,
      knodes: raw.knodes || 0,
      pvs: Array.isArray(raw.pvs) ? raw.pvs : []
    };
    lichessCache.set(cacheKey, { ts: Date.now(), data: payload });
    if (lichessCache.size > 500) {
      const firstKey = lichessCache.keys().next().value;
      lichessCache.delete(firstKey);
    }
    return res.json(payload);
  } catch (err) {
    return res.json({ found: false, source: 'lichess-cloud', reason: err.message });
  }
});

// --- Fleet Overview & Summary ---
app.get('/api/overview', (req, res) => {
  const cfg = getConfig(db);
  const ventures = db.prepare("SELECT * FROM ventures WHERE status != 'archived' ORDER BY revenue_cents_mtd DESC, users_7d DESC, id ASC").all();
  const jobs = db.prepare('SELECT * FROM autopilot_jobs').all();
  const decisionsWaiting = db.prepare("SELECT COUNT(*) AS c FROM decisions WHERE status = 'waiting'").get().c;
  const monitorsDown = ventures.filter((v) => v.uptime_status === 'down').length;
  const needAttention = ventures.filter((v) => v.health !== 'ok' || v.errors_24h > 0 && !v.autopilot_enabled).length;

  const productRevenueCents = ventures.reduce((s, v) => s + (v.revenue_cents_mtd || 0), 0);
  const productCostCents = ventures.reduce((s, v) => s + (v.cost_cents_mtd || 0), 0);
  const sharedCostCents = Number(cfg.shared_monthly_infra_cents || 0);
  const totalCostCents = productCostCents + sharedCostCents;
  const netCents = productRevenueCents - totalCostCents;

  const jobCounts = {
    total: jobs.length,
    healthy: jobs.filter((j) => j.status === 'healthy' && j.enabled).length,
    needs_you: jobs.filter((j) => j.status === 'needs_you').length,
    failing: jobs.filter((j) => j.status === 'failing').length,
    fixing: jobs.filter((j) => j.status === 'fixing').length,
    missed: jobs.filter((j) => j.status === 'missed').length,
    over_budget: jobs.filter((j) => j.status === 'over_budget').length,
    paused: jobs.filter((j) => !j.enabled).length,
    runs_today: jobs.reduce((s, j) => s + (j.runs_today || 0), 0),
    cost_today_cents:
      db
        .prepare("SELECT COALESCE(SUM(amount_cents), 0) AS c FROM ledger_entries WHERE entry_type = 'cost' AND date(created_at) = date('now')")
        .get()?.c || 0
  };

  const formattedVentures = ventures.map((v) => ({
    ...v,
    trend: safeJson(v.trend_json, [0, 0, 0, 0, 0, 0, 0])
  }));

  res.json({
    config: cfg,
    kpis: {
      ventureCount: ventures.length,
      needAttention,
      monitorsDown,
      decisionsWaiting,
      revenueCents: productRevenueCents,
      productCostCents,
      sharedCostCents,
      totalCostCents,
      netCents
    },
    autopilot: jobCounts,
    ventures: formattedVentures,
    environment: envSnapshot
  });
});

// --- Opportunities & Zero-Ongoing-Cost Playbooks ---
app.get('/api/opportunities', (req, res) => {
  res.json({
    archetypes: ZERO_COST_ARCHETYPES,
    opportunities: getAllOpportunities(db)
  });
});

app.post('/api/opportunities', (req, res) => {
  try {
    const opp = addCustomOpportunity(req.body || {});
    res.status(201).json(opp);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// --- Ventures CRUD & Autonomous Creation ---
app.get('/api/ventures', (req, res) => {
  const rows = db.prepare('SELECT * FROM ventures ORDER BY id DESC').all();
  res.json(rows.map((v) => ({ ...v, trend: safeJson(v.trend_json, [0, 0, 0, 0, 0, 0, 0]) })));
});

app.get('/api/ventures/:id', (req, res) => {
  const venture = db.prepare('SELECT * FROM ventures WHERE id = ? OR slug = ?').get(req.params.id, req.params.id);
  if (!venture) return res.status(404).json({ error: 'Venture not found' });

  const jobs = db.prepare('SELECT * FROM autopilot_jobs WHERE venture_id = ?').all(venture.id);
  const builds = db.prepare('SELECT * FROM builds WHERE venture_id = ? ORDER BY id DESC LIMIT 20').all(venture.id);
  const errors = db.prepare('SELECT * FROM errors WHERE venture_id = ? ORDER BY last_seen_at DESC LIMIT 20').all(venture.id);
  const feedback = db.prepare('SELECT * FROM feedback WHERE venture_id = ? ORDER BY id DESC LIMIT 20').all(venture.id);
  const marketing = db.prepare('SELECT * FROM marketing_assets WHERE venture_id = ? ORDER BY id DESC LIMIT 20').all(venture.id);
  const ledger = db.prepare('SELECT * FROM ledger_entries WHERE venture_id = ? ORDER BY id DESC LIMIT 30').all(venture.id);

  let files = [];
  if (venture.repo_path && fs.existsSync(venture.repo_path)) {
    files = listFilesRecursive(venture.repo_path, venture.repo_path);
  }

  res.json({
    venture: { ...venture, trend: safeJson(venture.trend_json, [0, 0, 0, 0, 0, 0, 0]) },
    jobs,
    builds,
    errors,
    feedback,
    marketing,
    ledger,
    files
  });
});

app.post('/api/ventures/spawn', (req, res) => {
  try {
    const out = spawnVenture(req.body || {});
    res.status(201).json(out);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/ventures/incubate-auto', (req, res) => {
  try {
    const out = autonomousIncubateNext(req.body || {});
    res.json(out);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.patch('/api/ventures/:id', (req, res) => {
  const venture = db.prepare('SELECT * FROM ventures WHERE id = ?').get(req.params.id);
  if (!venture) return res.status(404).json({ error: 'Venture not found' });

  const { checkout_url, budget_usd_mo, autopilot_enabled, price_usd, status } = req.body || {};
  db.prepare(
    `UPDATE ventures
     SET checkout_url = COALESCE(?, checkout_url),
         budget_usd_mo = COALESCE(?, budget_usd_mo),
         autopilot_enabled = COALESCE(?, autopilot_enabled),
         price_usd = COALESCE(?, price_usd),
         status = COALESCE(?, status),
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    checkout_url ?? null,
    budget_usd_mo ?? null,
    typeof autopilot_enabled === 'boolean' ? (autopilot_enabled ? 1 : 0) : null,
    price_usd ?? null,
    status ?? null,
    venture.id
  );

  // If checkout URL changed, re-scaffold so the live HTML links to the real payment link
  if (checkout_url && checkout_url !== venture.checkout_url) {
    enqueueBuild({ ventureId: venture.id, jobType: 'scaffold', prompt: 'Update live checkout URL' });
  }

  res.json(db.prepare('SELECT * FROM ventures WHERE id = ?').get(venture.id));
});

// --- Build Queue (buildq) & Agent Accounts ---
app.get('/api/builds', (req, res) => {
  const builds = db
    .prepare(
      `SELECT b.*, v.name AS venture_name, v.slug AS venture_slug
       FROM builds b LEFT JOIN ventures v ON v.id = b.venture_id
       ORDER BY b.id DESC LIMIT 60`
    )
    .all();
  const accounts = db.prepare('SELECT * FROM agent_accounts ORDER BY detected DESC, id ASC').all();
  res.json({ builds, accounts, environment: envSnapshot });
});

app.post('/api/builds', (req, res) => {
  const { ventureId, jobType = 'adhoc', prompt = '', requestedRunner = 'auto' } = req.body || {};
  if (!ventureId) return res.status(400).json({ error: 'ventureId is required' });
  const result = enqueueBuild({ ventureId, jobType, prompt, requestedRunner });
  res.status(result.queued ? 201 : 202).json(result);
});

app.post('/api/environment/redetect', async (req, res) => {
  envSnapshot = await detectEnvironment();
  res.json(envSnapshot);
});

// --- Autopilot Controls ---
app.get('/api/autopilot', (req, res) => {
  const jobs = db
    .prepare(
      `SELECT j.*, v.name AS venture_name, v.slug AS venture_slug, v.uptime_status
       FROM autopilot_jobs j JOIN ventures v ON v.id = j.venture_id
       ORDER BY j.id ASC`
    )
    .all();
  const decisions = db
    .prepare(
      `SELECT d.*, v.name AS venture_name FROM decisions d
       LEFT JOIN ventures v ON v.id = d.venture_id
       ORDER BY d.id DESC LIMIT 30`
    )
    .all();
  const activity = db
    .prepare(
      `SELECT a.*, v.name AS venture_name FROM activity_log a
       LEFT JOIN ventures v ON v.id = a.venture_id
       ORDER BY a.id DESC LIMIT 80`
    )
    .all();

  res.json({ config: getConfig(db), jobs, decisions, activity });
});

app.post('/api/autopilot/sweep', async (req, res) => {
  const out = await runDueAutopilotJobs({ forceAll: Boolean(req.body?.forceAll) });
  res.json(out);
});

app.post('/api/autopilot/jobs/:id/run', async (req, res) => {
  try {
    const out = await runAutopilotJobById(Number(req.params.id));
    res.json(out);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.patch('/api/autopilot/jobs/:id', (req, res) => {
  const enabled = req.body?.enabled ? 1 : 0;
  db.prepare('UPDATE autopilot_jobs SET enabled = ? WHERE id = ?').run(enabled, req.params.id);
  res.json(db.prepare('SELECT * FROM autopilot_jobs WHERE id = ?').get(req.params.id));
});

app.patch('/api/config', (req, res) => {
  const allowed = [
    'autonomy_mode',
    'fleet_monthly_budget_usd',
    'default_venture_budget_usd',
    'auto_incubate_enabled',
    'max_active_ventures',
    'preferred_agent_runner',
    'auto_deploy',
    'deploy_provider',
    'shared_monthly_infra_cents',
    'sunset_grace_days'
  ];
  for (const k of allowed) {
    if (req.body && req.body[k] !== undefined) {
      setConfig(k, req.body[k], db);
    }
  }
  logActivity('Updated VentureOS autonomy & budget configuration', { actor: 'config' });
  res.json(getConfig(db));
});

app.post('/api/decisions/:id/resolve', (req, res) => {
  const status = req.body?.action === 'reject' ? 'rejected' : 'approved';
  db.prepare("UPDATE decisions SET status = ?, resolved_by = 'operator', resolved_at = datetime('now') WHERE id = ?").run(
    status,
    req.params.id
  );
  res.json(db.prepare('SELECT * FROM decisions WHERE id = ?').get(req.params.id));
});

// --- Costs, Revenue Ledger & Real Payment Webhooks ---
app.get('/api/ledger', (req, res) => {
  const entries = db
    .prepare(
      `SELECT l.*, v.name AS venture_name, v.slug AS venture_slug
       FROM ledger_entries l LEFT JOIN ventures v ON v.id = l.venture_id
       ORDER BY l.id DESC LIMIT 100`
    )
    .all();
  res.json({ entries });
});

app.post('/api/ledger', (req, res) => {
  const { ventureId, entryType = 'revenue', source = 'manual', amountUsd = 0, description = '' } = req.body || {};
  const amountCents = Math.round(Number(amountUsd) * 100);
  if (amountCents <= 0) return res.status(400).json({ error: 'amountUsd must be > 0' });
  const out = recordLedgerEntry({
    ventureId: ventureId ? Number(ventureId) : null,
    entryType,
    source,
    amountCents,
    description
  });
  res.status(201).json(out);
});

app.post('/api/webhooks/:provider', (req, res) => {
  const provider = String(req.params.provider || '').toLowerCase();
  if (!['stripe', 'polar', 'lemonsqueezy'].includes(provider)) {
    return res.status(400).json({ error: 'Unsupported provider. Use stripe, polar, or lemonsqueezy.' });
  }
  const out = handlePaymentWebhook(provider, req.body || {});
  res.status(out.ok ? 200 : 400).json(out);
});

// --- Live Telemetry, Errors & Feedback Collector (called by deployed ventures) ---
app.post('/api/telemetry/:slug', (req, res) => {
  const venture = db.prepare('SELECT * FROM ventures WHERE slug = ?').get(req.params.slug);
  if (!venture) return res.status(404).json({ error: 'Unknown venture' });

  const { type, url = '', payload = {} } = req.body || {};

  if (type === 'pageview') {
    const trend = safeJson(venture.trend_json, [0, 0, 0, 0, 0, 0, 0]);
    trend[trend.length - 1] = (trend[trend.length - 1] || 0) + 1;
    db.prepare('UPDATE ventures SET users_7d = users_7d + 1, trend_json = ? WHERE id = ?').run(
      JSON.stringify(trend),
      venture.id
    );
  } else if (type === 'error') {
    const msg = String(payload.message || 'Runtime error').slice(0, 300);
    const fp = crypto.createHash('sha1').update(`${venture.slug}:${msg}`).digest('hex').slice(0, 12);
    db.prepare(
      `INSERT INTO errors (venture_id, fingerprint, message, stack, url, occurrences, status, last_seen_at)
       VALUES (?, ?, ?, ?, ?, 1, 'open', datetime('now'))
       ON CONFLICT(venture_id, fingerprint) DO UPDATE SET
         occurrences = occurrences + 1,
         status = 'open',
         last_seen_at = datetime('now')`
    ).run(venture.id, fp, msg, String(payload.stack || '').slice(0, 1500), url);

    const openCount = db.prepare("SELECT COUNT(*) AS c FROM errors WHERE venture_id = ? AND status = 'open'").get(venture.id).c;
    db.prepare('UPDATE ventures SET errors_24h = errors_24h + 1, open_issues = ? WHERE id = ?').run(openCount, venture.id);

    // Self-healing: immediately trigger autonomous bugfix if autopilot is enabled
    if (venture.autopilot_enabled) {
      enqueueBuild({
        ventureId: venture.id,
        jobType: 'bugfix',
        prompt: `Auto-remediate newly reported error: ${msg}`
      });
    }
  } else if (type === 'feedback') {
    db.prepare('INSERT INTO feedback (venture_id, source, rating, author, message) VALUES (?, ?, ?, ?, ?)').run(
      venture.id,
      'widget',
      Number(payload.rating || 5),
      String(payload.author || 'user'),
      String(payload.message || '')
    );
  } else if (type === 'checkout_click') {
    logActivity(`Checkout CTA clicked on ${venture.name}`, { ventureId: venture.id, actor: 'telemetry', meta: payload });
  }

  res.json({ ok: true });
});

app.get('/api/errors-feedback', (req, res) => {
  const errors = db
    .prepare(
      `SELECT e.*, v.name AS venture_name, v.slug AS venture_slug
       FROM errors e JOIN ventures v ON v.id = e.venture_id
       ORDER BY e.last_seen_at DESC LIMIT 80`
    )
    .all();
  const feedback = db
    .prepare(
      `SELECT f.*, v.name AS venture_name, v.slug AS venture_slug
       FROM feedback f JOIN ventures v ON v.id = f.venture_id
       ORDER BY f.id DESC LIMIT 80`
    )
    .all();
  res.json({ errors, feedback });
});

app.get('/api/marketing', (req, res) => {
  const assets = db
    .prepare(
      `SELECT m.*, v.name AS venture_name, v.slug AS venture_slug
       FROM marketing_assets m JOIN ventures v ON v.id = m.venture_id
       ORDER BY m.id DESC LIMIT 100`
    )
    .all();
  res.json({ assets });
});

// Serve built frontend dashboard when available
if (fs.existsSync(WEB_DIST)) {
  app.use(express.static(WEB_DIST));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/preview')) return next();
    res.sendFile(path.join(WEB_DIST, 'index.html'));
  });
}

const PORT = Number(process.env.PORT || 4310);
const HOST = process.env.HOST || '127.0.0.1';

app.listen(PORT, HOST, () => {
  console.log(`\n🚀 CAS Foundry Control Plane listening on http://${HOST}:${PORT}`);
  console.log(`   SQLite DB : ${path.resolve(__dirname, '..', 'data', 'venture-os.sqlite')}`);
  console.log(`   Ventures  : ${VENTURES_DIR}`);
  console.log(`   Webhooks  : /api/webhooks/{stripe,polar,lemonsqueezy}\n`);
  processQueue();
  startAutopilotLoop();
});

function safeJson(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function listFilesRecursive(dir, rootDir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(full, rootDir));
    } else {
      results.push(path.relative(rootDir, full).replace(/\\/g, '/'));
    }
  }
  return results;
}

function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim();
    if (k && process.env[k] === undefined) {
      process.env[k] = v;
    }
  }
}
