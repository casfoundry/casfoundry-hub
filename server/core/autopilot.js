import { getConfig, getDb, logActivity } from '../db.js';
import { enqueueBuild } from './buildQueue.js';
import { checkVentureUptime } from './monitors.js';
import { evaluateVentureHealthEconomics } from './policyEngine.js';
import { syncExternalRevenueForVenture } from './revenue.js';
import { autonomousIncubateNext } from './ventureFactory.js';

let intervalHandle = null;
let isTicking = false;

export function startAutopilotLoop() {
  if (intervalHandle) return;
  const db = getDb();
  const cfg = getConfig(db);
  const tickSec = Math.max(10, Number(cfg.autopilot_tick_seconds || 45));

  logActivity(`Autopilot daemon started (tick every ${tickSec}s, mode=${cfg.autonomy_mode})`, {
    actor: 'autopilot'
  });

  // Initial light tick after startup
  setTimeout(() => {
    runDueAutopilotJobs().catch(() => {});
  }, 2500);

  intervalHandle = setInterval(() => {
    runDueAutopilotJobs().catch(() => {});
  }, tickSec * 1000);
}

export function stopAutopilotLoop() {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}

export async function runDueAutopilotJobs({ forceAll = false } = {}) {
  if (isTicking) return { skipped: true, reason: 'tick_in_progress' };
  isTicking = true;
  const executed = [];

  try {
    const db = getDb();
    const cfg = getConfig(db);

    const query = forceAll
      ? `SELECT j.*, v.name AS venture_name FROM autopilot_jobs j
         JOIN ventures v ON v.id = j.venture_id
         WHERE j.enabled = 1 AND v.autopilot_enabled = 1 AND v.status != 'archived'`
      : `SELECT j.*, v.name AS venture_name FROM autopilot_jobs j
         JOIN ventures v ON v.id = j.venture_id
         WHERE j.enabled = 1 AND v.autopilot_enabled = 1 AND v.status != 'archived'
           AND (j.next_run_at = '' OR j.next_run_at <= datetime('now'))`;

    const dueJobs = db.prepare(query).all();

    for (const job of dueJobs) {
      const outcome = await executeAutopilotJob(job);
      executed.push({ jobId: job.id, ventureId: job.venture_id, jobType: job.job_type, ...outcome });
    }

    // Optional hands-free venture incubation when enabled in config
    if (cfg.auto_incubate_enabled === 'true') {
      const inc = autonomousIncubateNext();
      if (inc.spawned) {
        logActivity(`Auto-incubated new zero-cost venture: ${inc.venture.name}`, {
          ventureId: inc.venture.id,
          actor: 'autopilot'
        });
      }
    }

    return { executedCount: executed.length, executed };
  } finally {
    isTicking = false;
  }
}

export async function executeAutopilotJob(job) {
  const db = getDb();
  const venture = db.prepare('SELECT * FROM ventures WHERE id = ?').get(job.venture_id);
  if (!venture) return { ok: false, summary: 'Venture missing' };

  let ok = true;
  let summary = '';
  let status = 'healthy';

  try {
    if (job.job_type === 'uptime') {
      const res = await checkVentureUptime(venture);
      ok = res.ok;
      status = res.ok ? 'healthy' : 'fixing';
      summary = res.note;
    } else if (job.job_type === 'bugfix') {
      const openErrs = db.prepare("SELECT COUNT(*) AS c FROM errors WHERE venture_id = ? AND status = 'open'").get(venture.id).c;
      if (openErrs > 0) {
        const queued = enqueueBuild({
          ventureId: venture.id,
          jobType: 'bugfix',
          prompt: `Autonomously fix ${openErrs} open error(s) for ${venture.name}`
        });
        status = queued.queued ? 'healthy' : 'needs_you';
        summary = queued.queued
          ? `Dispatched autonomous bugfix build #${queued.build.id} for ${openErrs} error(s)`
          : `Escalated bugfix (${queued.reason})`;
      } else {
        summary = '0 open errors — clean';
      }
    } else if (job.job_type === 'seo_marketing') {
      const queued = enqueueBuild({
        ventureId: venture.id,
        jobType: 'seo_marketing',
        prompt: `Generate programmatic SEO & zero-CAC marketing update for ${venture.name}`
      });
      status = queued.queued ? 'healthy' : 'needs_you';
      summary = queued.queued ? `Queued pSEO & distribution job #${queued.build.id}` : `Paused (${queued.reason})`;
    } else if (job.job_type === 'revenue_sync') {
      const res = await syncExternalRevenueForVenture(venture);
      ok = res.ok;
      summary = res.summary;
    } else if (job.job_type === 'budget_watchdog') {
      const evalRes = evaluateVentureHealthEconomics(venture);
      if (evalRes.action === 'pause_paid_jobs') {
        status = 'over_budget';
        summary = evalRes.reason;
      } else {
        summary = `Cost $${(venture.cost_cents_mtd / 100).toFixed(2)} / $${venture.budget_usd_mo} cap — ${evalRes.reason}`;
      }
    } else {
      summary = `Completed ${job.job_type}`;
    }
  } catch (err) {
    ok = false;
    status = 'failing';
    summary = `Error: ${err.message}`;
  }

  db.prepare(
    `UPDATE autopilot_jobs
     SET status = ?,
         last_run_at = datetime('now'),
         next_run_at = datetime('now', '+' || schedule_minutes || ' minutes'),
         total_runs = total_runs + 1,
         runs_today = runs_today + 1,
         consecutive_failures = CASE WHEN ? = 1 THEN 0 ELSE consecutive_failures + 1 END,
         last_summary = ?
     WHERE id = ?`
  ).run(status, ok ? 1 : 0, summary, job.id);

  db.prepare("UPDATE ventures SET last_autopilot_job = ?, last_autopilot_at = datetime('now') WHERE id = ?").run(
    job.job_type,
    venture.id
  );

  return { ok, status, summary };
}

export async function runAutopilotJobById(jobId) {
  const db = getDb();
  const job = db.prepare('SELECT * FROM autopilot_jobs WHERE id = ?').get(jobId);
  if (!job) throw new Error(`Autopilot job #${jobId} not found`);
  return executeAutopilotJob(job);
}
