import React, { useEffect, useState } from 'react';
import { RefreshCw, Terminal } from 'lucide-react';
import { api, fmtMoney, timeAgo } from '../api.js';

export default function Builds() {
  const [data, setData] = useState({ builds: [], accounts: [], environment: null });
  const [selectedBuild, setSelectedBuild] = useState(null);

  async function load() {
    const res = await api.getBuilds();
    setData(res);
    if (!selectedBuild && res.builds.length > 0) setSelectedBuild(res.builds[0]);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleRedetect() {
    await api.redetectEnv();
    await load();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-white/40">Builds & Agents</div>
          <h1 className="text-2xl font-bold tracking-tight text-white">buildq & Agent Accounts</h1>
          <p className="text-xs text-[#9a968e] mt-0.5">
            Flat-rate CLI runners (Claude Code / Codex) and zero-cost local builders keep autonomous run cost at $0.
          </p>
        </div>
        <button
          onClick={handleRedetect}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1e1d1a] border border-white/10 text-xs font-medium text-[#e8e6e3] hover:bg-white/5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Re-detect Local CLIs
        </button>
      </div>

      {/* Agent Accounts Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {data.accounts.map((acc) => {
          const detected = Boolean(acc.detected);
          return (
            <div key={acc.id} className="bg-[#1e1d1a] border border-white/10 rounded-xl p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="font-semibold text-sm text-white">{acc.provider}</div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                    detected ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/10 text-white/75'
                  }`}
                >
                  {detected ? 'ready' : acc.status}
                </span>
              </div>
              <div className="text-xs text-[#9a968e] font-mono">{acc.runner_type}</div>
              <div className="flex items-center justify-between pt-2 text-[11px] text-[#9a968e] border-t border-white/10">
                <span>{acc.billing_model}</span>
                <span className="tabular">
                  {acc.runs_today} / {acc.daily_limit} runs today
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Build Queue + Log Viewer */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <div className="lg:col-span-3 bg-[#1e1d1a] border border-white/10 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 text-sm font-semibold text-white">
            Recent Build Queue Runs ({data.builds.length})
          </div>
          <div className="divide-y divide-white/10 max-h-[440px] overflow-y-auto">
            {data.builds.map((b) => (
              <button
                key={b.id}
                onClick={() => setSelectedBuild(b)}
                className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 text-xs hover:bg-white/5 cursor-pointer ${
                  selectedBuild?.id === b.id ? 'bg-slate-50' : ''
                }`}
              >
                <div>
                  <div className="font-semibold text-white">
                    #{b.id} · {b.venture_name || 'Fleet'} · <span className="font-mono">{b.job_type}</span>
                  </div>
                  <div className="text-[11px] text-[#9a968e]">
                    runner: {b.runner} · {b.duration_ms}ms · {fmtMoney(b.cost_cents)}
                  </div>
                </div>
                <div className="text-right">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      b.status === 'succeeded'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : b.status === 'failed'
                        ? 'bg-rose-500/15 text-rose-300'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {b.status}
                  </span>
                  <div className="text-[10px] text-white/40 mt-0.5">{timeAgo(b.created_at)}</div>
                </div>
              </button>
            ))}
            {data.builds.length === 0 && (
              <div className="p-8 text-center text-xs text-white/40">No builds yet. Spawn a venture to watch buildq execute.</div>
            )}
          </div>
        </div>

        <div className="lg:col-span-2 bg-slate-950 text-slate-100 rounded-xl p-4 flex flex-col">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-300 pb-2 border-b border-slate-800">
            <Terminal className="w-3.5 h-3.5 text-emerald-400" />
            <span>{selectedBuild ? `Build #${selectedBuild.id} Logs (${selectedBuild.runner})` : 'Select a build'}</span>
          </div>
          <pre className="mt-3 text-[11px] font-mono text-emerald-300/90 whitespace-pre-wrap overflow-y-auto max-h-[380px] leading-relaxed">
            {selectedBuild ? selectedBuild.logs || '(no output)' : 'Click any build row to inspect its live execution logs.'}
          </pre>
        </div>
      </div>
    </div>
  );
}
