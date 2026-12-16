import React, { useEffect, useState } from 'react';
import { Play, ShieldCheck } from 'lucide-react';
import { api, fmtMoney, timeAgo } from '../api.js';

export default function Autopilot({ onGlobalRefresh }) {
  const [data, setData] = useState({ config: {}, jobs: [], decisions: [], activity: [] });
  const [busy, setBusy] = useState(false);

  async function load() {
    const res = await api.getAutopilot();
    setData(res);
  }

  useEffect(() => {
    load();
  }, []);

  async function updateCfg(patch) {
    await api.updateConfig(patch);
    await load();
    onGlobalRefresh();
  }

  async function handleRunJob(id) {
    setBusy(true);
    try {
      await api.runJob(id);
      await load();
      onGlobalRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleResolve(id, action) {
    await api.resolveDecision(id, action);
    await load();
    onGlobalRefresh();
  }

  const cfg = data.config;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-white/40">Autonomy Engine</div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Autopilot & Guardrails</h1>
          <p className="text-xs text-[#9a968e] mt-0.5">
            Zero-human-input operating loop with hard budget kill-switches and self-healing remediation.
          </p>
        </div>

        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await api.runSweep(true);
            await load();
            onGlobalRefresh();
            setBusy(false);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-[#161512] font-semibold text-xs font-medium hover:bg-emerald-400 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" />
          Execute All Jobs Now
        </button>
      </div>

      {/* Policy Controls */}
      <div className="bg-[#1e1d1a] border border-white/10 rounded-xl p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-white mb-3">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          Zero-Human-Input Policy & Cost Guardrails
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block text-[#9a968e] mb-1">Autonomy Mode</label>
            <select
              value={cfg.autonomy_mode || 'full'}
              onChange={(e) => updateCfg({ autonomy_mode: e.target.value })}
              className="w-full border border-white/15 rounded-lg px-2.5 py-1.5 bg-[#161512]"
            >
              <option value="full">Full Autonomy (0 decisions)</option>
              <option value="supervised">Supervised (queue approvals)</option>
            </select>
          </div>
          <div>
            <label className="block text-[#9a968e] mb-1">Fleet Monthly Spend Cap ($)</label>
            <input
              type="number"
              value={cfg.fleet_monthly_budget_usd || 25}
              onChange={(e) => updateCfg({ fleet_monthly_budget_usd: e.target.value })}
              className="w-full border border-white/15 rounded-lg px-2.5 py-1.5"
            />
          </div>
          <div>
            <label className="block text-[#9a968e] mb-1">Auto-Incubate New Ventures</label>
            <select
              value={cfg.auto_incubate_enabled || 'false'}
              onChange={(e) => updateCfg({ auto_incubate_enabled: e.target.value })}
              className="w-full border border-white/15 rounded-lg px-2.5 py-1.5 bg-[#161512]"
            >
              <option value="false">Manual / On-Demand Spawn</option>
              <option value="true">Enabled (Auto-spawn up to {cfg.max_active_ventures || 18})</option>
            </select>
          </div>
          <div>
            <label className="block text-[#9a968e] mb-1">Auto-Deploy to Edge (Vercel)</label>
            <select
              value={cfg.auto_deploy || 'false'}
              onChange={(e) => updateCfg({ auto_deploy: e.target.value })}
              className="w-full border border-white/15 rounded-lg px-2.5 py-1.5 bg-[#161512]"
            >
              <option value="false">Local Preview Only (Safe)</option>
              <option value="true">Auto-Deploy Live (`vercel --prod`)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Waiting Decisions */}
      {data.decisions.filter((d) => d.status === 'waiting').length > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 space-y-2">
          <div className="text-sm font-semibold text-amber-300">Decisions Waiting ({data.decisions.filter((d) => d.status === 'waiting').length})</div>
          {data.decisions
            .filter((d) => d.status === 'waiting')
            .map((d) => (
              <div key={d.id} className="bg-[#262421] border border-amber-500/30 rounded-lg p-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-white">{d.title}</div>
                  <div className="text-[#9a968e]">{d.description}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleResolve(d.id, 'approve')}
                    className="px-2.5 py-1 rounded bg-emerald-600 text-white font-medium cursor-pointer"
                  >
                    Approve ({fmtMoney(d.estimated_cost_cents)})
                  </button>
                  <button
                    onClick={() => handleResolve(d.id, 'reject')}
                    className="px-2.5 py-1 rounded bg-white/10 text-[#e8e6e3] font-medium cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}

      {/* Scheduled Jobs Table */}
      <div className="bg-[#1e1d1a] border border-white/10 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-white/10 text-sm font-semibold text-white">
          Scheduled Autopilot Jobs ({data.jobs.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[11px] uppercase text-white/40">
                <th className="py-2.5 px-4">Venture</th>
                <th className="py-2.5 px-3">Job</th>
                <th className="py-2.5 px-3">Cadence</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Last Summary</th>
                <th className="py-2.5 px-3 text-right">Runs</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {data.jobs.map((j) => (
                <tr key={j.id} className="hover:bg-white/5">
                  <td className="py-2.5 px-4 font-semibold text-white">{j.venture_name}</td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-[#e8e6e3]">{j.job_type}</td>
                  <td className="py-2.5 px-3 text-[#9a968e]">every {j.schedule_minutes}m</td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-300">
                      {j.enabled ? j.status : 'paused'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-[#9a968e] max-w-xs truncate">{j.last_summary || 'Scheduled'}</td>
                  <td className="py-2.5 px-3 text-right tabular text-[#e8e6e3]">{j.total_runs}</td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      disabled={busy}
                      onClick={() => handleRunJob(j.id)}
                      className="px-2.5 py-1 rounded border border-white/15 hover:bg-white/5 text-[11px] font-medium cursor-pointer"
                    >
                      Run now
                    </button>
                  </td>
                </tr>
              ))}
              {data.jobs.length === 0 && (
                <tr>
                  <td colSpan="7" className="py-8 text-center text-white/40">
                    Spawn a venture to register its 5 autonomous autopilot jobs automatically.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Activity Feed */}
      <div className="bg-[#1e1d1a] border border-white/10 rounded-xl p-4">
        <div className="text-sm font-semibold text-white mb-3">Autonomous Activity Log</div>
        <div className="space-y-1.5 max-h-64 overflow-y-auto font-mono text-[11px]">
          {data.activity.map((a) => (
            <div key={a.id} className="flex items-start justify-between gap-3 py-1 border-b border-white/5">
              <div className="text-[#e8e6e3]">
                <span className="text-white/40 mr-2">[{a.actor}]</span>
                {a.message}
              </div>
              <span className="text-white/40 shrink-0">{timeAgo(a.created_at)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
