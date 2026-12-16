import React, { useEffect, useState } from 'react';
import { Plus, Rocket, Sparkles } from 'lucide-react';
import { api } from '../api.js';

export default function Opportunities({ onVentureSpawned }) {
  const [data, setData] = useState({ archetypes: [], opportunities: [] });
  const [spawningId, setSpawningId] = useState(null);
  const [runner, setRunner] = useState('auto');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    name: '',
    category: 'Developer Utilities',
    archetype: 'client-wasm-utility',
    tagline: '',
    price_usd: 19,
    fixed_cost_usd_mo: 0,
    marginal_cost_usd: 0,
    cac_channel: 'Programmatic SEO + organic directories'
  });

  async function load() {
    const res = await api.getOpportunities();
    setData(res);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleSpawn(oppId) {
    setSpawningId(oppId);
    try {
      const res = await api.spawnVenture({ opportunityId: oppId, requestedRunner: runner });
      await load();
      onVentureSpawned(res.venture);
    } finally {
      setSpawningId(null);
    }
  }

  async function handleAddCustom(e) {
    e.preventDefault();
    if (!form.name.trim()) return;
    await api.addOpportunity(form);
    setForm({ ...form, name: '', tagline: '' });
    setShowForm(false);
    await load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-white/40">Opportunity Engine</div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Zero-Ongoing-Cost Business Radar</h1>
          <p className="text-xs text-[#9a968e] mt-0.5">
            Business models engineered for 94%+ gross margins: $0 server compute, $0 LLM token burn per user, $0 paid ads.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={runner}
            onChange={(e) => setRunner(e.target.value)}
            className="bg-[#1e1d1a] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-[#e8e6e3]"
          >
            <option value="auto">Runner: Auto ($0 cost)</option>
            <option value="local-builder">Runner: Local Zero-Cost Builder</option>
            <option value="claude-cli">Runner: Claude Code CLI ($0 flat-rate)</option>
            <option value="codex-cli">Runner: Codex CLI ($0 flat-rate)</option>
          </select>
          <button
            onClick={() => setShowForm(!showForm)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-[#161512] font-semibold text-xs font-medium hover:bg-emerald-400 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Opportunity
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleAddCustom} className="bg-[#1e1d1a] border border-white/10 rounded-xl p-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-medium text-[#9a968e] mb-1">Business Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. CleanCSV Local"
              className="w-full border border-white/15 rounded-lg px-2.5 py-1.5"
            />
          </div>
          <div>
            <label className="block font-medium text-[#9a968e] mb-1">Archetype</label>
            <select
              value={form.archetype}
              onChange={(e) => setForm({ ...form, archetype: e.target.value })}
              className="w-full border border-white/15 rounded-lg px-2.5 py-1.5"
            >
              {data.archetypes.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#9a968e] mb-1">One-Time Price (USD)</label>
            <input
              type="number"
              value={form.price_usd}
              onChange={(e) => setForm({ ...form, price_usd: Number(e.target.value) })}
              className="w-full border border-white/15 rounded-lg px-2.5 py-1.5"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block font-medium text-[#9a968e] mb-1">Tagline / Value Proposition</label>
            <input
              required
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              placeholder="Instant browser-only tool that solves..."
              className="w-full border border-white/15 rounded-lg px-2.5 py-1.5"
            />
          </div>
          <div className="flex items-end">
            <button type="submit" className="w-full py-1.5 rounded-lg bg-emerald-600 text-white font-medium hover:bg-emerald-700 cursor-pointer">
              Score & Save Opportunity
            </button>
          </div>
        </form>
      )}

      {/* 6 Zero-Ongoing-Cost Playbook Cards */}
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-white/40 mb-2.5">
          6 Proven Low-Ongoing-Cost Business Archetypes
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {data.archetypes.map((a) => (
            <div key={a.id} className="bg-[#1e1d1a] border border-white/10 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">{a.name}</h3>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[11px] font-semibold">
                  {a.ongoingCostRange}
                </span>
              </div>
              <p className="text-xs text-[#9a968e] leading-relaxed">{a.whyItWorks}</p>
              <div className="pt-1 border-t border-white/10 text-[11px] space-y-1 text-[#9a968e]">
                <div><strong>Margin:</strong> {a.grossMargin}</div>
                <div><strong>Zero-CAC Channel:</strong> {a.cacModel}</div>
                <div><strong>Monetization:</strong> {a.monetizationPattern}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Scored Opportunities Ready to Autonomously Spawn */}
      <div className="bg-[#1e1d1a] border border-white/10 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold text-white">Ready-to-Launch Micro-Businesses</div>
            <div className="text-xs text-[#9a968e]">
              Ranked by objective Zero-Cost Viability Score (fixed cost, marginal cost, organic CAC, and agent buildability).
            </div>
          </div>
          <span className="text-xs text-white/40">{data.opportunities.length} vetted concepts</span>
        </div>

        <div className="divide-y divide-white/10">
          {data.opportunities.map((opp) => (
            <div key={opp.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-white/5">
              <div className="space-y-1 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 text-xs font-bold tabular">
                    <Sparkles className="w-3 h-3" /> {opp.viability_score}/100
                  </span>
                  <span className="text-sm font-bold text-white">{opp.name}</span>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-white/10 text-white/75">{opp.category}</span>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 font-medium">
                    ${opp.price_usd} one-time · ${opp.fixed_cost_usd_mo}/mo infra
                  </span>
                  {opp.status === 'launched' && (
                    <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-semibold">
                      Launched
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#e8e6e3] font-medium">{opp.tagline}</p>
                <p className="text-xs text-[#9a968e]">{opp.solution}</p>
                <div className="text-[11px] text-white/40">
                  <strong>Acquisition:</strong> {opp.cac_channel} · <strong>Monetization:</strong> {opp.monetization}
                </div>
              </div>

              <div className="shrink-0">
                <button
                  disabled={spawningId === opp.id}
                  onClick={() => handleSpawn(opp.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 text-[#161512] font-semibold text-xs font-medium hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                >
                  <Rocket className="w-3.5 h-3.5" />
                  {spawningId === opp.id ? 'Building...' : opp.status === 'launched' ? 'Spawn Clone' : 'Spawn Autonomously'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
