import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const VENTURES_DIR = path.join(ROOT_DIR, 'ventures');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(VENTURES_DIR, { recursive: true });

export const DB_PATH = path.join(DATA_DIR, 'venture-os.sqlite');

let dbInstance = null;

export function getDb() {
  if (dbInstance) return dbInstance;
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);
  dbInstance = db;
  return db;
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS system_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS opportunities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      archetype TEXT NOT NULL,
      category TEXT NOT NULL,
      tagline TEXT NOT NULL,
      problem TEXT NOT NULL,
      solution TEXT NOT NULL,
      monetization TEXT NOT NULL,
      price_usd REAL NOT NULL DEFAULT 19,
      fixed_cost_usd_mo REAL NOT NULL DEFAULT 0,
      marginal_cost_usd REAL NOT NULL DEFAULT 0,
      cac_channel TEXT NOT NULL,
      build_hours_agent REAL NOT NULL DEFAULT 0.5,
      viability_score INTEGER NOT NULL DEFAULT 85,
      status TEXT NOT NULL DEFAULT 'ready',
      spec_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ventures (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      archetype TEXT NOT NULL,
      category TEXT NOT NULL,
      tagline TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'building',
      health TEXT NOT NULL DEFAULT 'ok',
      live_url TEXT DEFAULT '',
      preview_url TEXT DEFAULT '',
      repo_path TEXT NOT NULL DEFAULT '',
      checkout_url TEXT DEFAULT '',
      monetization_model TEXT NOT NULL DEFAULT 'one-time-pro',
      price_usd REAL NOT NULL DEFAULT 19,
      fixed_cost_usd_mo REAL NOT NULL DEFAULT 0,
      marginal_cost_per_user REAL NOT NULL DEFAULT 0,
      budget_usd_mo REAL NOT NULL DEFAULT 5,
      revenue_cents_mtd INTEGER NOT NULL DEFAULT 0,
      cost_cents_mtd INTEGER NOT NULL DEFAULT 0,
      users_7d INTEGER NOT NULL DEFAULT 0,
      trend_json TEXT NOT NULL DEFAULT '[0,0,0,0,0,0,0]',
      errors_24h INTEGER NOT NULL DEFAULT 0,
      open_issues INTEGER NOT NULL DEFAULT 0,
      uptime_status TEXT NOT NULL DEFAULT 'up',
      latency_ms INTEGER NOT NULL DEFAULT 0,
      autopilot_enabled INTEGER NOT NULL DEFAULT 1,
      last_autopilot_job TEXT DEFAULT '',
      last_autopilot_at TEXT DEFAULT '',
      opportunity_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS autopilot_jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      venture_id INTEGER NOT NULL,
      job_type TEXT NOT NULL,
      schedule_minutes INTEGER NOT NULL DEFAULT 60,
      enabled INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'healthy',
      last_run_at TEXT DEFAULT '',
      next_run_at TEXT DEFAULT '',
      consecutive_failures INTEGER NOT NULL DEFAULT 0,
      total_runs INTEGER NOT NULL DEFAULT 0,
      runs_today INTEGER NOT NULL DEFAULT 0,
      total_cost_cents INTEGER NOT NULL DEFAULT 0,
      last_summary TEXT DEFAULT '',
      FOREIGN KEY (venture_id) REFERENCES ventures(id) ON DELETE CASCADE,
      UNIQUE(venture_id, job_type)
    );

    CREATE TABLE IF NOT EXISTS builds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      venture_id INTEGER,
      job_type TEXT NOT NULL,
      runner TEXT NOT NULL DEFAULT 'local-builder',
      status TEXT NOT NULL DEFAULT 'queued',
      prompt TEXT NOT NULL DEFAULT '',
      logs TEXT NOT NULL DEFAULT '',
      cost_cents INTEGER NOT NULL DEFAULT 0,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      exit_code INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      started_at TEXT DEFAULT '',
      finished_at TEXT DEFAULT '',
      FOREIGN KEY (venture_id) REFERENCES ventures(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ledger_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      venture_id INTEGER,
      entry_type TEXT NOT NULL,
      source TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      description TEXT NOT NULL DEFAULT '',
      external_id TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (venture_id) REFERENCES ventures(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS errors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      venture_id INTEGER NOT NULL,
      fingerprint TEXT NOT NULL,
      message TEXT NOT NULL,
      stack TEXT DEFAULT '',
      url TEXT DEFAULT '',
      occurrences INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'open',
      fix_build_id INTEGER,
      first_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (venture_id) REFERENCES ventures(id) ON DELETE CASCADE,
      UNIQUE(venture_id, fingerprint)
    );

    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      venture_id INTEGER NOT NULL,
      source TEXT NOT NULL DEFAULT 'widget',
      rating INTEGER DEFAULT 5,
      author TEXT DEFAULT 'anonymous',
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (venture_id) REFERENCES ventures(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS decisions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      venture_id INTEGER,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      estimated_cost_cents INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'waiting',
      resolved_by TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT DEFAULT '',
      FOREIGN KEY (venture_id) REFERENCES ventures(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS marketing_assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      venture_id INTEGER NOT NULL,
      channel TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      target_url TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'generated',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (venture_id) REFERENCES ventures(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS agent_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      provider TEXT NOT NULL,
      runner_type TEXT NOT NULL,
      billing_model TEXT NOT NULL DEFAULT 'flat-rate',
      monthly_fixed_cents INTEGER NOT NULL DEFAULT 0,
      daily_limit INTEGER NOT NULL DEFAULT 200,
      runs_today INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'available',
      detected INTEGER NOT NULL DEFAULT 0,
      details_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS activity_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      venture_id INTEGER,
      level TEXT NOT NULL DEFAULT 'info',
      actor TEXT NOT NULL DEFAULT 'autopilot',
      message TEXT NOT NULL,
      meta_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const defaults = {
    autonomy_mode: process.env.AUTONOMY_MODE || 'full',
    fleet_monthly_budget_usd: process.env.FLEET_MONTHLY_BUDGET_USD || '25',
    default_venture_budget_usd: process.env.DEFAULT_VENTURE_BUDGET_USD || '5',
    auto_incubate_enabled: process.env.AUTO_INCUBATE_ENABLED || 'false',
    max_active_ventures: process.env.MAX_ACTIVE_VENTURES || '18',
    preferred_agent_runner: process.env.PREFERRED_AGENT_RUNNER || 'auto',
    auto_deploy: process.env.AUTO_DEPLOY || 'false',
    deploy_provider: process.env.DEPLOY_PROVIDER || 'vercel',
    shared_monthly_infra_cents: '0',
    autopilot_tick_seconds: '45',
    sunset_grace_days: '30'
  };

  const insertCfg = db.prepare(
    'INSERT OR IGNORE INTO system_config (key, value) VALUES (?, ?)'
  );
  for (const [k, v] of Object.entries(defaults)) {
    insertCfg.run(k, String(v));
  }
}

export function getConfig(db = getDb()) {
  const rows = db.prepare('SELECT key, value FROM system_config').all();
  const cfg = {};
  for (const r of rows) cfg[r.key] = r.value;
  return cfg;
}

export function setConfig(key, value, db = getDb()) {
  db.prepare(
    'INSERT INTO system_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, String(value));
}

export function logActivity(message, { ventureId = null, level = 'info', actor = 'autopilot', meta = {} } = {}) {
  const db = getDb();
  db.prepare(
    'INSERT INTO activity_log (venture_id, level, actor, message, meta_json) VALUES (?, ?, ?, ?, ?)'
  ).run(ventureId, level, actor, message, JSON.stringify(meta));
}
