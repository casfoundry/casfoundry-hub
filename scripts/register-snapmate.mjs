import fs from 'node:fs';
import path from 'node:path';
import { getDb, logActivity, VENTURES_DIR } from '../server/db.js';

const db = getDb();
const repoPath = path.join(VENTURES_DIR, 'snapmate');
const previewUrl = 'http://127.0.0.1:4310/preview/snapmate/';

// Ensure marketing & SEO files exist
fs.mkdirSync(path.join(repoPath, 'marketing'), { recursive: true });
fs.writeFileSync(
  path.join(repoPath, 'robots.txt'),
  'User-agent: *\nAllow: /\nSitemap: /sitemap.xml\n'
);
fs.writeFileSync(
  path.join(repoPath, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>./index.html</loc><priority>1.0</priority></url>\n</urlset>\n`
);
fs.writeFileSync(
  path.join(repoPath, 'marketing', 'launch-reddit-chess.md'),
  `# Show & Tell: SnapMate — Paste any chess screenshot to step through the winning combination AND see why other moves fail\n\nI built a free, 100% browser-side chess screenshot analyser:\n- Paste any chess screenshot (Ctrl+V) -> auto-crops the 8x8 board & scans all 64 pieces locally ($0 server uploads)\n- Runs Stockfish 19 WASM directly in your browser + instant Lichess Cloud Eval\n- Interactive combination walkthrough + click ANY alternative move on the board to see its exact tactical refutation ("why it fails")\n- One-click button to open the exact position on Lichess\n`
);

// Register opportunity
db.prepare(`
  INSERT OR IGNORE INTO opportunities (
    slug, name, archetype, category, tagline, problem, solution,
    monetization, price_usd, fixed_cost_usd_mo, marginal_cost_usd,
    cac_channel, build_hours_agent, viability_score, status, spec_json
  ) VALUES (
    'snapmate', 'SnapMate', 'client-wasm-utility', 'Chess & AI Utility',
    'Paste any chess screenshot — Stockfish 19 winning combinations & why other moves fail, 100% on-site.',
    'Chess players screenshot puzzles, YouTube videos, and games, then waste time manually setting up boards on Lichess just to understand why tempting moves fail.',
    '100% browser-side 8x8 board auto-cropper + piece detector + self-hosted Stockfish 19 WASM MultiPV engine + interactive Refutation / Failure-Mode Explorer + 1-click exact Lichess link.',
    'Free core analysis; £14 ($19) one-time Pro License for deep Depth 22 scans, bulk puzzle screenshot pack, and saved repertoire flashcards',
    19, 0, 0,
    'Programmatic SEO ("chess screenshot to FEN", "chess board image analyser") + Reddit r/chess + Chrome extension',
    0.8, 96, 'launched', '{}'
  )
`).run();

const opp = db.prepare("SELECT id FROM opportunities WHERE slug = 'snapmate'").get();

// Upsert venture
const existing = db.prepare("SELECT id FROM ventures WHERE slug = 'snapmate'").get();
let ventureId;
if (existing) {
  ventureId = existing.id;
  db.prepare(
    `UPDATE ventures
     SET status = 'live', health = 'ok', uptime_status = 'up', preview_url = ?, repo_path = ?,
         last_autopilot_job = 'build', last_autopilot_at = datetime('now'), updated_at = datetime('now')
     WHERE id = ?`
  ).run(previewUrl, repoPath, ventureId);
} else {
  const res = db
    .prepare(
      `INSERT INTO ventures (
        slug, name, archetype, category, tagline, description, status, health,
        preview_url, repo_path, monetization_model, price_usd,
        fixed_cost_usd_mo, marginal_cost_per_user, budget_usd_mo,
        uptime_status, last_autopilot_job, last_autopilot_at, opportunity_id
      ) VALUES (
        'snapmate', 'SnapMate', 'client-wasm-utility', 'Chess & AI Utility',
        'Paste any chess screenshot — Stockfish 19 winning combinations & why other moves fail, 100% on-site.',
        'Browser-side screenshot-to-FEN detector + Stockfish 19 WASM combination walkthrough + interactive failure-mode refutation explorer + exact Lichess analysis link.',
        'live', 'ok', ?, ?, 'one-time-pro', 19, 0, 0, 5, 'up', 'build', datetime('now'), ?
      )`
    )
    .run(previewUrl, repoPath, opp?.id || null);
  ventureId = res.lastInsertRowid;
}

// Register 5 recurring autopilot jobs
const jobs = [
  ['uptime', 5],
  ['bugfix', 30],
  ['seo_marketing', 360],
  ['revenue_sync', 60],
  ['budget_watchdog', 15]
];
const insertJob = db.prepare(`
  INSERT OR IGNORE INTO autopilot_jobs (venture_id, job_type, schedule_minutes, enabled, status, next_run_at)
  VALUES (?, ?, ?, 1, 'healthy', datetime('now', '+' || ? || ' minutes'))
`);
for (const [type, mins] of jobs) {
  insertJob.run(ventureId, type, mins, mins);
}

// Register marketing asset
db.prepare(`
  INSERT OR IGNORE INTO marketing_assets (venture_id, channel, title, content, target_url, status)
  VALUES (?, 'reddit', 'r/chess launch post for SnapMate', ?, '/preview/snapmate/', 'ready')
`).run(ventureId, fs.readFileSync(path.join(repoPath, 'marketing', 'launch-reddit-chess.md'), 'utf8'));

logActivity('Launched first custom microapp: SnapMate (Screenshot -> Stockfish 19 WASM + Lichess link, $0/mo cost)', {
  ventureId,
  actor: 'venture-factory'
});

console.log('Registered SnapMate venture #' + ventureId + ' cleanly in VentureOS SQLite!');
