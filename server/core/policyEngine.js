import { getConfig, getDb, logActivity } from '../db.js';

/**
 * Autonomy Policy Engine
 *
 * Ensures zero-human-input operation whenever actions fall inside strict
 * economic & safety guardrails. Escalates to `decisions` ONLY if:
 *  - Autonomy mode is set to 'supervised', OR
 *  - An action would breach a venture's monthly budget cap, OR
 *  - An action would breach the fleet-wide monthly budget cap.
 */
export function evaluateAction({ ventureId = null, category, title, description, estimatedCostCents = 0 }) {
  const db = getDb();
  const cfg = getConfig(db);
  const autonomyMode = cfg.autonomy_mode || 'full';
  const fleetCapCents = Math.round(Number(cfg.fleet_monthly_budget_usd || 25) * 100);

  const fleetSpent =
    db
      .prepare("SELECT COALESCE(SUM(amount_cents), 0) AS total FROM ledger_entries WHERE entry_type = 'cost'")
      .get()?.total || 0;

  // Hard fleet-wide cost cap check (always enforced, even in full autonomy)
  if (estimatedCostCents > 0 && fleetSpent + estimatedCostCents > fleetCapCents) {
    const decision = createDecision({
      ventureId,
      category: 'budget_cap',
      title: `Fleet budget cap reached: ${title}`,
      description: `${description} (Projected spend $${((fleetSpent + estimatedCostCents) / 100).toFixed(2)} exceeds fleet cap $${(fleetCapCents / 100).toFixed(2)})`,
      estimatedCostCents
    });
    return { approved: false, reason: 'fleet_budget_exceeded', decision };
  }

  // Per-venture budget cap check
  if (ventureId && estimatedCostCents > 0) {
    const venture = db.prepare('SELECT * FROM ventures WHERE id = ?').get(ventureId);
    if (venture) {
      const capCents = Math.round(Number(venture.budget_usd_mo || 5) * 100);
      if (venture.cost_cents_mtd + estimatedCostCents > capCents) {
        db.prepare("UPDATE autopilot_jobs SET status = 'over_budget' WHERE venture_id = ?").run(ventureId);
        const decision = createDecision({
          ventureId,
          category: 'venture_budget_cap',
          title: `Venture budget cap reached for ${venture.name}`,
          description: `${description} (Venture MTD cost $${(venture.cost_cents_mtd / 100).toFixed(2)} + $${(estimatedCostCents / 100).toFixed(2)} > cap $${(capCents / 100).toFixed(2)})`,
          estimatedCostCents
        });
        return { approved: false, reason: 'venture_budget_exceeded', decision };
      }
    }
  }

  // In full autonomy mode, zero-cost and within-budget actions execute with 0 human decisions
  if (autonomyMode === 'full') {
    return { approved: true, reason: 'auto_approved_within_policy' };
  }

  // Supervised mode creates a decision card
  const decision = createDecision({
    ventureId,
    category,
    title,
    description,
    estimatedCostCents
  });
  return { approved: false, reason: 'supervised_mode_approval_required', decision };
}

export function createDecision({ ventureId = null, category, title, description, estimatedCostCents = 0 }) {
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM decisions WHERE status = 'waiting' AND title = ? AND COALESCE(venture_id, 0) = COALESCE(?, 0)")
    .get(title, ventureId);
  if (existing) return existing;

  const res = db
    .prepare(
      'INSERT INTO decisions (venture_id, category, title, description, estimated_cost_cents) VALUES (?, ?, ?, ?, ?)'
    )
    .run(ventureId, category, title, description, estimatedCostCents);

  logActivity(`Decision queued: ${title}`, { ventureId, level: 'warn', actor: 'policy-engine' });
  return db.prepare('SELECT * FROM decisions WHERE id = ?').get(res.lastInsertRowid);
}

/**
 * Evaluate whether a venture should be automatically paused/sunset due to
 * persistent zero-traction or negative ROI past the grace window.
 */
export function evaluateVentureHealthEconomics(venture) {
  const db = getDb();
  const cfg = getConfig(db);
  const graceDays = Number(cfg.sunset_grace_days || 30);
  const ageMs = Date.now() - new Date(venture.created_at + 'Z').getTime();
  const ageDays = ageMs / (1000 * 60 * 60 * 24);

  const capCents = Math.round(Number(venture.budget_usd_mo || 5) * 100);
  const overBudget = venture.cost_cents_mtd > capCents && venture.revenue_cents_mtd < venture.cost_cents_mtd;

  if (overBudget) {
    return { action: 'pause_paid_jobs', reason: 'Spend exceeded monthly cap without covering cost' };
  }

  if (ageDays >= graceDays && venture.revenue_cents_mtd === 0 && venture.users_7d < 5 && venture.cost_cents_mtd > 0) {
    return { action: 'sunset_candidate', reason: `Zero revenue and <5 weekly users after ${Math.floor(ageDays)} days` };
  }

  return { action: 'keep_running', reason: 'Within unit-economics targets' };
}
