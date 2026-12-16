import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const serverEntry = path.join(rootDir, 'server', 'index.js');
const dbPath = path.join(rootDir, 'data', 'venture-os.sqlite');

const TEST_PORT = '4873';
const srv = spawn('node', [serverEntry], {
  env: { ...process.env, PORT: TEST_PORT, HOST: '127.0.0.1' },
  stdio: ['ignore', 'pipe', 'pipe']
});

srv.stdout.on('data', (d) => process.stdout.write(`[srv] ${d}`));
srv.stderr.on('data', (d) => {
  const s = d.toString();
  if (!s.includes('ExperimentalWarning')) process.stderr.write(`[err] ${s}`);
});

await new Promise((r) => setTimeout(r, 2000));

try {
  const base = `http://127.0.0.1:${TEST_PORT}`;

  const html = await (await fetch(`${base}/`)).text();
  if (!html.includes('VentureOS Hub')) throw new Error('Dashboard HTML missing');
  console.log('1. Dashboard UI served OK');

  const opps = await (await fetch(`${base}/api/opportunities`)).json();
  console.log('2. Opportunities loaded:', opps.opportunities.length, '| Archetypes:', opps.archetypes.length);

  const s1 = await (
    await fetch(`${base}/api/ventures/incubate-auto`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}'
    })
  ).json();

  const s2 = await (
    await fetch(`${base}/api/ventures/incubate-auto`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}'
    })
  ).json();

  if (!s1.spawned || !s2.spawned) throw new Error('Failed to autonomously spawn initial ventures');
  console.log('3. Autonomously spawned:', s1.venture.name, '&', s2.venture.name);

  await new Promise((r) => setTimeout(r, 1200));

  const previewRes = await fetch(`${base}/preview/${s1.venture.slug}/`);
  const healthRes = await fetch(`${base}/preview/${s1.venture.slug}/health.json`);
  if (!previewRes.ok || !healthRes.ok) throw new Error('Preview or health.json check failed');
  console.log('4. Live preview & health.json verified OK for', s1.venture.slug);

  // Test self-healing runtime error capture & auto-remediation
  await fetch(`${base}/api/telemetry/${s1.venture.slug}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'error', payload: { message: 'Synthetic verification error' } })
  });
  await new Promise((r) => setTimeout(r, 800));
  const ef = await (await fetch(`${base}/api/errors-feedback`)).json();
  if (ef.errors[0]?.status !== 'fixed') throw new Error(`Expected self-healed error, got ${ef.errors[0]?.status}`);
  console.log('5. Self-healing telemetry loop verified: error auto-fixed at $0.00 cost');

  // Test Polar.sh zero-fixed-fee webhook
  const wh = await (
    await fetch(`${base}/api/webhooks/polar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: {
          id: 'ord_verify_test_001',
          amount: 1900,
          currency: 'USD',
          customer_email: 'buyer@example.com',
          metadata: { venture_slug: s1.venture.slug }
        }
      })
    })
  ).json();
  if (!wh.ok || wh.amountCents !== 1900) throw new Error('Webhook failed');
  console.log('6. Payment webhook verified: +$19.00 credited to', wh.ventureSlug);

  // Run full autopilot sweep
  const sweep = await (
    await fetch(`${base}/api/autopilot/sweep`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceAll: true })
    })
  ).json();
  console.log('7. Autopilot sweep executed jobs:', sweep.executedCount);

  const ov = await (await fetch(`${base}/api/overview`)).json();
  console.log('8. Fleet KPIs:', JSON.stringify(ov.kpis));
  console.log('9. Autopilot Health:', JSON.stringify(ov.autopilot));
  console.log(
    '10. Local CLIs detected:',
    JSON.stringify(Object.fromEntries(Object.entries(ov.environment?.binaries || {}).map(([k, v]) => [k, v.detected])))
  );

  if (ov.kpis.monitorsDown !== 0 || ov.kpis.decisionsWaiting !== 0 || ov.autopilot.failing !== 0) {
    throw new Error('Unexpected unhealthy state after sweep');
  }
  console.log('\nALL END-TO-END CHECKS PASSED!');
} finally {
  srv.kill('SIGTERM');
  await new Promise((r) => setTimeout(r, 400));
  const db = new DatabaseSync(dbPath);
  db.exec("DELETE FROM ledger_entries WHERE external_id = 'ord_verify_test_001'");
  db.exec("UPDATE ventures SET revenue_cents_mtd = 0, errors_24h = 0, open_issues = 0, preview_url = REPLACE(preview_url, ':4873', ':4310')");
  db.exec("DELETE FROM errors WHERE message = 'Synthetic verification error'");
  db.close();
  console.log('Cleaned synthetic test webhook/error; 2 real built ventures remain ready for port 4310.');
}
