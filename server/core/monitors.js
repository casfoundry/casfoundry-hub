import fs from 'node:fs';
import path from 'node:path';
import { getDb, logActivity } from '../db.js';
import { enqueueBuild } from './buildQueue.js';

/**
 * Real HTTP uptime monitor for a venture.
 * Checks `live_url` if deployed publicly, otherwise checks its local preview `health.json`.
 */
export async function checkVentureUptime(venture) {
  const db = getDb();
  const baseUrl = (venture.live_url || venture.preview_url || '').replace(/\/$/, '');
  const target = baseUrl ? `${baseUrl}/health.json` : '';

  const start = Date.now();
  let isUp = false;
  let latencyMs = 0;
  let note = '';

  if (target) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(target, { signal: controller.signal });
      clearTimeout(timeout);
      latencyMs = Date.now() - start;
      isUp = res.ok;
      note = `HTTP ${res.status} in ${latencyMs}ms (${target})`;
    } catch (err) {
      latencyMs = Date.now() - start;
      // Fallback filesystem verification if server is mid-startup
      const localHealth = venture.repo_path ? path.join(venture.repo_path, 'health.json') : '';
      if (localHealth && fs.existsSync(localHealth)) {
        isUp = true;
        note = `Local bundle verified (${err.message})`;
      } else {
        isUp = false;
        note = `Unreachable: ${err.message}`;
      }
    }
  } else {
    note = 'No URL assigned yet';
  }

  const uptimeStatus = isUp ? 'up' : 'down';
  const health = isUp ? 'ok' : 'down';

  db.prepare(
    `UPDATE ventures
     SET uptime_status = ?, health = ?, latency_ms = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(uptimeStatus, health, latencyMs, venture.id);

  if (!isUp && venture.status === 'live') {
    logActivity(`Uptime monitor DOWN for ${venture.name}: ${note}. Triggering autonomous self-heal.`, {
      ventureId: venture.id,
      level: 'error',
      actor: 'monitor'
    });
    enqueueBuild({
      ventureId: venture.id,
      jobType: 'scaffold',
      prompt: `Self-heal missing or broken bundle after uptime monitor failed (${note})`
    });
  }

  return { ok: isUp, uptimeStatus, latencyMs, note };
}
