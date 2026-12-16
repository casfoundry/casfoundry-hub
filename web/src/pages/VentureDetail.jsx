import React, { useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink, Rocket, Wrench } from 'lucide-react';
import { api, fmtMoney, timeAgo } from '../api.js';

export default function VentureDetail({ ventureId, onBack, onGlobalRefresh }) {
  const [detail, setDetail] = useState(null);
  const [checkoutUrl, setCheckoutUrl] = useState('');
  const [prompt, setPrompt] = useState('');
  const [runner, setRunner] = useState('auto');
  const [notice, setNotice] = useState('');

  async function load() {
    const res = await api.getVenture(ventureId);
    setDetail(res);
    setCheckoutUrl(res.venture.checkout_url || '');
  }

  useEffect(() => {
    load();
  }, [ventureId]);

  if (!detail) return <div className="text-xs text-white/40">Loading venture...</div>;
  const { venture, builds, files, jobs } = detail;

  async function saveCheckout() {
    await api.updateVenture(venture.id, { checkout_url: checkoutUrl });
    setNotice('Updated live checkout URL & queued zero-cost rebuild.');
    await load();
    onGlobalRefresh();
  }

  async function triggerJob(jobType, customPrompt = '') {
    await api.enqueueBuild({
      ventureId: venture.id,
      jobType,
      requestedRunner: runner,
      prompt: customPrompt
    });
    setNotice(`Queued ${jobType} job on ${runner}.`);
    setPrompt('');
    setTimeout(async () => {
      await load();
      onGlobalRefresh();
    }, 800);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1 text-xs text-[#9a968e] hover:text-white mb-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Fleet Overview
          </button>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-white">{venture.name}</h1>
            <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-200">
              {venture.uptime_status}
            </span>
          </div>
          <p className="text-xs text-[#9a968e] mt-0.5">{venture.tagline}</p>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={venture.live_url || venture.preview_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open Live Business
          </a>
          <button
            onClick={() => triggerJob('deploy', 'Deploy production static bundle to Vercel')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-[#161512] font-semibold text-xs font-medium hover:bg-emerald-400 cursor-pointer"
          >
            <Rocket className="w-3.5 h-3.5" />
            Deploy to Vercel
          </button>
        </div>
      </div>

      {notice && (
        <div className="px-3.5 py-2 rounded-lg bg-emerald-500 text-[#161512] font-semibold text-xs">{notice}</div>
      )}

      {/* Economics Summary */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
        <Stat label="Revenue MTD" value={fmtMoney(venture.revenue_cents_mtd)} />
        <Stat label="Cost MTD" value={fmtMoney(venture.cost_cents_mtd)} />
        <Stat label="Price (One-Time)" value={`$${venture.price_usd}`} />
        <Stat label="Fixed Overhead" value={`$${venture.fixed_cost_usd_mo}/mo`} />
        <Stat label="Users 7d" value={venture.users_7d} />
      </div>

      {/* Real Payment Link Wiring + Autonomous Agent Dispatch */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#1e1d1a] border border-white/10 rounded-xl p-4 space-y-2.5 text-xs">
          <div className="font-semibold text-sm text-white">Monetization Checkout Link (Polar / Lemon Squeezy / Stripe)</div>
          <p className="text-[#9a968e]">
            Paste a real payment link ($0/mo fixed fee) and CAS Foundry immediately wires it into the live Buy button.
          </p>
          <div className="flex gap-2">
            <input
              value={checkoutUrl}
              onChange={(e) => setCheckoutUrl(e.target.value)}
              placeholder="https://buy.polar.sh/... or https://buy.stripe.com/..."
              className="flex-1 border border-white/15 rounded-lg px-2.5 py-1.5"
            />
            <button
              onClick={saveCheckout}
              className="px-3 py-1.5 rounded-lg bg-emerald-500 text-[#161512] font-semibold font-medium hover:bg-emerald-400 cursor-pointer"
            >
              Wire Link
            </button>
          </div>
          <div className="text-[11px] text-white/40 font-mono truncate">Repo: {venture.repo_path}</div>
        </div>

        <div className="bg-[#1e1d1a] border border-white/10 rounded-xl p-4 space-y-2.5 text-xs">
          <div className="font-semibold text-sm text-white flex items-center gap-1.5">
            <Wrench className="w-4 h-4 text-[#9a968e]" />
            Dispatch Autonomous Agent Job
          </div>
          <div className="flex gap-2">
            <select
              value={runner}
              onChange={(e) => setRunner(e.target.value)}
              className="border border-white/15 rounded-lg px-2 py-1.5 bg-[#161512]"
            >
              <option value="auto">Auto ($0)</option>
              <option value="claude-cli">Claude CLI</option>
              <option value="codex-cli">Codex CLI</option>
              <option value="local-builder">Local Builder</option>
            </select>
            <input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. Add dark mode & CSV export to increase Pro conversion..."
              className="flex-1 border border-white/15 rounded-lg px-2.5 py-1.5"
            />
            <button
              onClick={() => triggerJob('adhoc', prompt || 'Improve conversion copy and add helpful presets')}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-medium hover:bg-emerald-700 cursor-pointer"
            >
              Run
            </button>
          </div>
          <div className="flex gap-2">
            <button onClick={() => triggerJob('seo_marketing')} className="px-2.5 py-1 rounded border border-white/15 hover:bg-white/5 cursor-pointer">
              + Generate pSEO Page
            </button>
            <button onClick={() => triggerJob('bugfix')} className="px-2.5 py-1 rounded border border-white/15 hover:bg-white/5 cursor-pointer">
              Run Self-Heal Check
            </button>
          </div>
        </div>
      </div>

      {/* Generated Files & Recent Builds */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#1e1d1a] border border-white/10 rounded-xl p-4">
          <div className="text-sm font-semibold text-white mb-2">Generated Business Files ({files.length})</div>
          <div className="space-y-1 font-mono text-[11px] max-h-56 overflow-y-auto text-[#9a968e]">
            {files.map((f) => (
              <div key={f} className="flex items-center justify-between py-0.5 border-b border-white/5">
                <span>{f}</span>
                {f.endsWith('.html') && (
                  <a
                    href={`/preview/${venture.slug}/${f}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-400 hover:underline"
                  >
                    view
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[#1e1d1a] border border-white/10 rounded-xl p-4">
          <div className="text-sm font-semibold text-white mb-2">Autopilot Jobs ({jobs.length}) & Builds ({builds.length})</div>
          <div className="space-y-1.5 text-xs max-h-56 overflow-y-auto">
            {builds.map((b) => (
              <div key={b.id} className="flex items-center justify-between py-1 border-b border-white/5">
                <span>
                  <strong>#{b.id}</strong> {b.job_type} via <span className="font-mono text-[#9a968e]">{b.runner}</span>
                </span>
                <span className="text-white/40">{b.status} · {timeAgo(b.created_at)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="bg-[#1e1d1a] border border-white/10 rounded-xl p-3">
      <div className="text-[11px] text-[#9a968e]">{label}</div>
      <div className="text-lg font-bold text-white mt-0.5 tabular">{value}</div>
    </div>
  );
}
