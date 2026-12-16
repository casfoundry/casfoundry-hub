import React, { useState } from 'react';
import { CheckCircle2, ExternalLink, Play, RefreshCw, Sparkles } from 'lucide-react';
import Sparkline from '../components/Sparkline.jsx';
import { api, fmtMoney, timeAgo } from '../api.js';

export default function Overview({ data, onRefresh, onSelectVenture, onNavigate }) {
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');

  if (!data) return null;
  const { kpis, autopilot, ventures, config } = data;

  const filtered = ventures.filter(
    (v) =>
      v.name.toLowerCase().includes(search.toLowerCase()) ||
      v.category.toLowerCase().includes(search.toLowerCase()) ||
      v.archetype.toLowerCase().includes(search.toLowerCase())
  );

  const allGood =
    kpis.needAttention === 0 &&
    kpis.monitorsDown === 0 &&
    kpis.decisionsWaiting === 0 &&
    autopilot.failing === 0 &&
    autopilot.over_budget === 0;

  async function handleAutoIncubate() {
    setBusy(true);
    setToast('');
    try {
      const res = await api.incubateAuto();
      setToast(res.spawned ? `Spawned "${res.venture.name}" at £0 ongoing cost.` : res.reason || 'No opportunity spawned.');
      await onRefresh();
    } catch (err) {
      setToast(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSweep() {
    setBusy(true);
    try {
      const res = await api.runSweep(true);
      setToast(`Autopilot sweep finished: executed ${res.executedCount} jobs.`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  const totalJobs = Math.max(autopilot.total, 1);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-white/40">Fleet</div>
          <div className="flex items-center gap-2.5 mt-0.5">
            <h1 className="text-2xl font-bold tracking-tight text-white">Overview</h1>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              {allGood ? 'ok' : 'attention'}
            </span>
          </div>
          <div className="text-xs text-[#9a968e] mt-0.5">
            {kpis.ventureCount} products · mode: <span className="text-[#e8e6e3] font-medium">{config.autonomy_mode}</span> · cap ${config.fleet_monthly_budget_usd}/mo
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleAutoIncubate}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-[#161512] text-xs font-semibold hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Spawn Next $0-Cost Business
          </button>
          <button
            onClick={handleSweep}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-[#e8e6e3] text-xs font-medium hover:bg-white/10 disabled:opacity-50 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            Run Sweep
          </button>
          <button
            onClick={onRefresh}
            className="p-1.5 rounded-lg bg-white/5 border border-white/10 text-white/60 hover:text-white hover:bg-white/10 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {toast && (
        <div className="px-3.5 py-2 rounded-lg bg-[#262421] border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between">
          <span>{toast}</span>
          <button onClick={() => setToast('')} className="text-white/40 hover:text-white ml-4 cursor-pointer">✕</button>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <KpiCard label="Need attention" dot={kpis.needAttention === 0 ? 'bg-emerald-400' : 'bg-amber-400'} value={kpis.needAttention} sub={`of ${kpis.ventureCount} products`} />
        <KpiCard label="Monitors down" value={kpis.monitorsDown} sub="HTTP uptime checks" />
        <KpiCard label="Decisions waiting" value={kpis.decisionsWaiting} sub="runs + cost approvals" />
        <KpiCard label="Revenue" value={fmtMoney(kpis.revenueCents)} sub="Polar MTD" valueClass="text-white" />
        <KpiCard label="Cost" value={fmtMoney(kpis.totalCostCents)} sub={`products ${fmtMoney(kpis.productCostCents)} · shared ${fmtMoney(kpis.sharedCostCents)}`} />
        <KpiCard label="Net" value={fmtMoney(kpis.netCents)} sub="revenue - cost" valueClass={kpis.netCents >= 0 ? 'text-emerald-400' : 'text-rose-400'} />
      </div>

      <div className="bg-[#1e1d1a] border border-white/10 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-white">Autopilot</span>
            <span className="text-[#9a968e] font-mono tabular">
              {autopilot.total} jobs · {autopilot.runs_today} runs today · {fmtMoney(autopilot.cost_today_cents)} today
            </span>
          </div>
          <button onClick={() => onNavigate('autopilot')} className="text-xs text-[#9a968e] hover:text-white cursor-pointer">
            Configure →
          </button>
        </div>

        <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden flex">
          {autopilot.total === 0 ? (
            <div className="w-full bg-white/10" />
          ) : (
            <>
              <div style={{ width: `${(autopilot.healthy / totalJobs) * 100}%` }} className="bg-emerald-500" />
              <div style={{ width: `${(autopilot.fixing / totalJobs) * 100}%` }} className="bg-amber-400" />
              <div style={{ width: `${(autopilot.needs_you / totalJobs) * 100}%` }} className="bg-orange-500" />
              <div style={{ width: `${(autopilot.failing / totalJobs) * 100}%` }} className="bg-rose-500" />
              <div style={{ width: `${(autopilot.over_budget / totalJobs) * 100}%` }} className="bg-purple-500" />
              <div style={{ width: `${(autopilot.paused / totalJobs) * 100}%` }} className="bg-white/30" />
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 mt-2.5 text-[11px] text-[#9a968e] tabular">
          <Legend dot="bg-emerald-400" label="Healthy" count={autopilot.healthy} />
          <Legend dot="bg-orange-400" label="Needs you" count={autopilot.needs_you} />
          <Legend dot="bg-rose-500" label="Failing" count={autopilot.failing} />
          <Legend dot="bg-amber-400" label="Fixing" count={autopilot.fixing} />
          <Legend dot="bg-white/25" label="Missed" count={autopilot.missed} />
          <Legend dot="bg-purple-400" label="Over budget" count={autopilot.over_budget} />
          <Legend dot="bg-white/40" label="Paused" count={autopilot.paused} />
        </div>
      </div>

      {allGood ? (
        <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-4 py-3 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            <strong>Nothing needs you:</strong> every product is up, no autopilot job is failing or stuck, no decision waits.
          </span>
        </div>
      ) : (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3 text-xs text-amber-300">
          Autopilot flagged {kpis.decisionsWaiting} decision(s) or {kpis.monitorsDown} down monitor(s).
        </div>
      )}

      <div className="bg-[#1e1d1a] border border-white/10 rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-semibold text-white">Products</div>
            <div className="text-xs text-[#9a968e]">Monitored and maintained by CAS Foundry Autopilot.</div>
          </div>
          <div className="text-xs text-white/40 font-mono tabular">{ventures.length} products</div>
        </div>

        <div className="px-4 py-2.5 border-b border-white/10 bg-[#161512]/50">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${ventures.length} products...`}
            className="w-full max-w-sm bg-[#161512] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-[#e8e6e3] placeholder:text-white/30 focus:outline-none focus:border-emerald-400"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-[11px] font-mono text-white/40 uppercase tracking-wider">
                <th className="py-2.5 px-4">Product</th>
                <th className="py-2.5 px-3 text-right">Users 7d</th>
                <th className="py-2.5 px-3">Trend</th>
                <th className="py-2.5 px-3 text-right">Errors 24h</th>
                <th className="py-2.5 px-3 text-right">Issues</th>
                <th className="py-2.5 px-3 text-right">Revenue</th>
                <th className="py-2.5 px-3 text-right">Cost</th>
                <th className="py-2.5 px-4 text-right">Last autopilot run</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-xs">
              {filtered.map((v) => (
                <tr key={v.id} onClick={() => onSelectVenture(v.id)} className="hover:bg-white/[0.04] transition-colors cursor-pointer">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${v.uptime_status === 'down' ? 'bg-rose-500' : 'bg-emerald-400'}`} />
                      <div>
                        <div className="font-semibold text-white flex items-center gap-1.5">
                          {v.name}
                          <a
                            href={v.live_url || v.preview_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="text-white/35 hover:text-emerald-400"
                            title="Open live business"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                        <div className="text-[11px] text-[#9a968e]">
                          {v.category} · {v.live_url ? v.live_url.replace(/^https?:\/\//, '') : 'local preview'}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular text-[#e8e6e3]">{v.users_7d}</td>
                  <td className="py-3 px-3"><Sparkline data={v.trend} color="#34d399" /></td>
                  <td className="py-3 px-3 text-right font-mono tabular text-[#9a968e]">{v.errors_24h}</td>
                  <td className="py-3 px-3 text-right font-mono tabular text-white/35">{v.open_issues || '-'}</td>
                  <td className="py-3 px-3 text-right font-mono font-semibold tabular text-white">{fmtMoney(v.revenue_cents_mtd)}</td>
                  <td className="py-3 px-3 text-right font-mono tabular text-[#9a968e]">{fmtMoney(v.cost_cents_mtd)}</td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5 font-mono">
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold">ok</span>
                      <span className="text-[#e8e6e3]">{v.last_autopilot_job || 'init'}</span>
                      <span className="text-white/35 text-[11px]">{timeAgo(v.last_autopilot_at)}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function KpiCard({ label, dot, value, sub, valueClass = 'text-white' }) {
  return (
    <div className="bg-[#1e1d1a] border border-white/10 rounded-xl p-3.5">
      <div className="flex items-center gap-1.5 text-[11px] text-[#9a968e]">
        {dot && <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />}
        <span>{label}</span>
      </div>
      <div className={`text-2xl font-bold tracking-tight mt-1.5 font-mono tabular ${valueClass}`}>{value}</div>
      <div className="text-[11px] text-white/35 mt-0.5 truncate">{sub}</div>
    </div>
  );
}

function Legend({ dot, label, count }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`w-2 h-2 rounded-full ${dot}`} />
      <span>{label}</span>
      <strong className="text-[#e8e6e3] font-mono">{count}</strong>
    </span>
  );
}
