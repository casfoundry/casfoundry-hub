async function request(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
    body: opts.body && typeof opts.body !== 'string' ? JSON.stringify(opts.body) : opts.body
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  getOverview: () => request('/api/overview'),
  getOpportunities: () => request('/api/opportunities'),
  addOpportunity: (body) => request('/api/opportunities', { method: 'POST', body }),
  spawnVenture: (body) => request('/api/ventures/spawn', { method: 'POST', body }),
  incubateAuto: (body = {}) => request('/api/ventures/incubate-auto', { method: 'POST', body }),
  getVenture: (id) => request(`/api/ventures/${id}`),
  updateVenture: (id, body) => request(`/api/ventures/${id}`, { method: 'PATCH', body }),
  getBuilds: () => request('/api/builds'),
  enqueueBuild: (body) => request('/api/builds', { method: 'POST', body }),
  redetectEnv: () => request('/api/environment/redetect', { method: 'POST' }),
  getAutopilot: () => request('/api/autopilot'),
  runSweep: (forceAll = true) => request('/api/autopilot/sweep', { method: 'POST', body: { forceAll } }),
  runJob: (id) => request(`/api/autopilot/jobs/${id}/run`, { method: 'POST' }),
  toggleJob: (id, enabled) => request(`/api/autopilot/jobs/${id}`, { method: 'PATCH', body: { enabled } }),
  updateConfig: (body) => request('/api/config', { method: 'PATCH', body }),
  resolveDecision: (id, action) => request(`/api/decisions/${id}/resolve`, { method: 'POST', body: { action } }),
  getLedger: () => request('/api/ledger'),
  addLedger: (body) => request('/api/ledger', { method: 'POST', body }),
  getErrorsFeedback: () => request('/api/errors-feedback'),
  getMarketing: () => request('/api/marketing'),
  sendTelemetry: (slug, body) => request(`/api/telemetry/${slug}`, { method: 'POST', body })
};

export function fmtMoney(cents = 0) {
  const neg = cents < 0;
  const abs = Math.abs(cents) / 100;
  const str = abs >= 100 && abs % 1 === 0 ? abs.toLocaleString('en-US', { maximumFractionDigits: 0 }) : abs.toLocaleString('en-US', { minimumFractionDigits: abs === 0 ? 0 : 2, maximumFractionDigits: 2 });
  return `${neg ? '-' : ''}$${str}`;
}

export function timeAgo(iso) {
  if (!iso) return 'never';
  const ts = new Date(iso.endsWith('Z') ? iso : `${iso}Z`).getTime();
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const m = Math.floor(diffSec / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m ago`;
  return `${Math.floor(h / 24)}d ago`;
}
