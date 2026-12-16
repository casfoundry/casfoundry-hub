import path from 'node:path';
import { getConfig, getDb, logActivity, VENTURES_DIR } from '../db.js';
import { enqueueBuild } from './buildQueue.js';
import { scoreOpportunity } from './playbooks.js';

const DEFAULT_AUTOPILOT_JOBS = [
  { job_type: 'uptime', schedule_minutes: 5 },
  { job_type: 'bugfix', schedule_minutes: 30 },
  { job_type: 'seo_marketing', schedule_minutes: 360 },
  { job_type: 'revenue_sync', schedule_minutes: 60 },
  { job_type: 'budget_watchdog', schedule_minutes: 15 }
];

/**
 * Spawns a real autonomous venture from either a curated Opportunity ID
 * or a custom business specification, registers its recurring autopilot jobs,
 * and enqueues its initial scaffold/build job.
 */
export function spawnVenture({ opportunityId = null, custom = null, requestedRunner = 'auto', checkoutUrl = '' } = {}) {
  const db = getDb();
  const cfg = getConfig(db);

  let sourceOpp = null;
  if (opportunityId) {
    sourceOpp = db.prepare('SELECT * FROM opportunities WHERE id = ?').get(opportunityId);
    if (!sourceOpp) throw new Error(`Opportunity #${opportunityId} not found`);
  }

  const name = custom?.name || sourceOpp?.name;
  if (!name) throw new Error('A venture name or opportunityId is required');

  const baseSlug = (custom?.slug || sourceOpp?.slug || name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  // Ensure unique slug if re-spawning
  let slug = baseSlug;
  let suffix = 2;
  while (db.prepare('SELECT id FROM ventures WHERE slug = ?').get(slug)) {
    slug = `${baseSlug}-${suffix++}`;
  }

  const archetype = custom?.archetype || sourceOpp?.archetype || 'client-wasm-utility';
  const category = custom?.category || sourceOpp?.category || 'Micro-Utility';
  const tagline = custom?.tagline || sourceOpp?.tagline || `Zero-server ${name} utility`;
  const description = custom?.description || sourceOpp?.solution || tagline;
  const priceUsd = Number(custom?.price_usd ?? sourceOpp?.price_usd ?? 19);
  const fixedCost = Number(custom?.fixed_cost_usd_mo ?? sourceOpp?.fixed_cost_usd_mo ?? 0);
  const marginalCost = Number(custom?.marginal_cost_usd ?? sourceOpp?.marginal_cost_usd ?? 0);
  const budgetUsd = Number(custom?.budget_usd_mo ?? cfg.default_venture_budget_usd ?? 5);
  const repoPath = path.join(VENTURES_DIR, slug);

  const port = process.env.PORT || 4310;
  const host = process.env.HOST || '127.0.0.1';
  const previewUrl = `http://${host}:${port}/preview/${slug}/`;

  const res = db
    .prepare(
      `INSERT INTO ventures (
        slug, name, archetype, category, tagline, description, status, health,
        preview_url, repo_path, checkout_url, monetization_model, price_usd,
        fixed_cost_usd_mo, marginal_cost_per_user, budget_usd_mo, opportunity_id
      ) VALUES (?, ?, ?, ?, ?, ?, 'building', 'ok', ?, ?, ?, 'one-time-pro', ?, ?, ?, ?, ?)`
    )
    .run(
      slug,
      name,
      archetype,
      category,
      tagline,
      description,
      previewUrl,
      repoPath,
      checkoutUrl || process.env.DEFAULT_CHECKOUT_URL || '',
      priceUsd,
      fixedCost,
      marginalCost,
      budgetUsd,
      sourceOpp?.id || null
    );

  const ventureId = res.lastInsertRowid;

  // Register recurring autopilot jobs for this business
  const insertJob = db.prepare(`
    INSERT OR IGNORE INTO autopilot_jobs (venture_id, job_type, schedule_minutes, enabled, status, next_run_at)
    VALUES (?, ?, ?, 1, 'healthy', datetime('now', '+' || ? || ' minutes'))
  `);
  for (const job of DEFAULT_AUTOPILOT_JOBS) {
    insertJob.run(ventureId, job.job_type, job.schedule_minutes, job.schedule_minutes);
  }

  if (sourceOpp) {
    db.prepare("UPDATE opportunities SET status = 'launched' WHERE id = ?").run(sourceOpp.id);
  }

  // Enqueue real build & scaffold in buildq
  const buildResult = enqueueBuild({
    ventureId,
    jobType: 'scaffold',
    requestedRunner,
    prompt: `Build and verify zero-ongoing-cost business ${name} (${tagline})`,
    estimatedCostCents: 0
  });

  logActivity(`Autonomous venture spawned: ${name} ($${fixedCost}/mo fixed, $${marginalCost}/user marginal)`, {
    ventureId,
    actor: 'venture-factory'
  });

  const venture = db.prepare('SELECT * FROM ventures WHERE id = ?').get(ventureId);
  return { venture, build: buildResult.build };
}

/**
 * Fully autonomous opportunity selector: picks the highest-viability
 * zero-ongoing-cost opportunity not yet launched and creates a business with 0 human input.
 */
export function autonomousIncubateNext({ requestedRunner = 'auto' } = {}) {
  const db = getDb();
  const cfg = getConfig(db);
  const maxActive = Number(cfg.max_active_ventures || 18);
  const activeCount = db.prepare("SELECT COUNT(*) AS c FROM ventures WHERE status != 'archived'").get().c;

  if (activeCount >= maxActive) {
    return { spawned: false, reason: `Fleet at max capacity (${activeCount}/${maxActive})` };
  }

  const bestOpp = db
    .prepare("SELECT * FROM opportunities WHERE status = 'ready' ORDER BY viability_score DESC, id ASC LIMIT 1")
    .get();

  if (!bestOpp) {
    return { spawned: false, reason: 'No unlaunched opportunities remaining in queue' };
  }

  const out = spawnVenture({ opportunityId: bestOpp.id, requestedRunner });
  return { spawned: true, ...out };
}

/**
 * Adds a newly discovered custom low-cost opportunity and scores its unit economics.
 */
export function addCustomOpportunity(input) {
  const db = getDb();
  const slug = (input.slug || input.name || 'opportunity')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const score = scoreOpportunity(input);
  const res = db
    .prepare(
      `INSERT INTO opportunities (
        slug, name, archetype, category, tagline, problem, solution,
        monetization, price_usd, fixed_cost_usd_mo, marginal_cost_usd,
        cac_channel, build_hours_agent, viability_score, status, spec_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?)`
    )
    .run(
      `${slug}-${Date.now().toString(36).slice(-3)}`,
      input.name,
      input.archetype || 'client-wasm-utility',
      input.category || 'Micro-Utility',
      input.tagline || '',
      input.problem || '',
      input.solution || '',
      input.monetization || `One-time Pro unlock ($${input.price_usd || 19})`,
      Number(input.price_usd ?? 19),
      Number(input.fixed_cost_usd_mo ?? 0),
      Number(input.marginal_cost_usd ?? 0),
      input.cac_channel || 'Programmatic SEO + organic directories',
      Number(input.build_hours_agent ?? 0.5),
      score,
      JSON.stringify(input.spec || {})
    );

  return db.prepare('SELECT * FROM opportunities WHERE id = ?').get(res.lastInsertRowid);
}
