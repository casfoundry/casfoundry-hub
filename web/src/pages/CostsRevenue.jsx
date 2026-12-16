import React, { useEffect, useState } from 'react';
import { api, fmtMoney, timeAgo } from '../api.js';

export default function CostsRevenue({ overview, onGlobalRefresh }) {
  const [entries, setEntries] = useState([]);
  const [form, setForm] = useState({
    ventureId: '',
    entryType: 'revenue',
    source: 'polar',
    amountUsd: '19',
    description: 'Pro one-time license sale'
  });

  async function load() {
    const res = await api.getLedger();
    setEntries(res.entries || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    await api.addLedger(form);
    await load();
    onGlobalRefresh();
  }

  const ventures = overview?.ventures || [];

  return (
    <div className="space-y-6">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-white/40">Unit Economics</div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Costs, Revenue & Real Payment Webhooks</h1>
        <p className="text-xs text-[#9a968e] mt-0.5">
          Zero-fixed-fee payment webhooks (Polar.sh, Lemon Squeezy, Stripe) — you only pay a small % when real money arrives.
        </p>
      </div>

      {/* Zero-Fixed-Fee Webhook Endpoints */}
      <div className="bg-[#1e1d1a] border border-white/10 rounded-xl p-4 space-y-2.5">
        <div className="text-sm font-semibold text-white">Live Payment Webhook Endpoints ($0/mo Fixed Cost)</div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-[#161512] border border-white/10">
            <div className="font-semibold text-white">Polar.sh (Recommended MoR)</div>
            <div className="font-mono text-[11px] text-emerald-400 mt-1">POST /api/webhooks/polar</div>
            <div className="text-[#9a968e] mt-1">$0/mo fixed · 4% + 40¢ per sale · handles global VAT/sales tax automatically.</div>
          </div>
          <div className="p-3 rounded-lg bg-[#161512] border border-white/10">
            <div className="font-semibold text-white">Lemon Squeezy (MoR + License Keys)</div>
            <div className="font-mono text-[11px] text-emerald-400 mt-1">POST /api/webhooks/lemonsqueezy</div>
            <div className="text-[#9a968e] mt-1">$0/mo fixed · built-in license key API for browser tools & extensions.</div>
          </div>
          <div className="p-3 rounded-lg bg-[#161512] border border-white/10">
            <div className="font-semibold text-white">Stripe Payment Links</div>
            <div className="font-mono text-[11px] text-emerald-400 mt-1">POST /api/webhooks/stripe</div>
            <div className="text-[#9a968e] mt-1">$0/mo fixed · 2.9% + 30¢ per sale · pass `metadata.venture_slug`.</div>
          </div>
        </div>
      </div>

      {/* Record Manual / Test Sale or Cost */}
      <form onSubmit={handleSubmit} className="bg-[#1e1d1a] border border-white/10 rounded-xl p-4 grid grid-cols-1 md:grid-cols-6 gap-3 text-xs items-end">
        <div>
          <label className="block text-[#9a968e] mb-1">Venture</label>
          <select
            value={form.ventureId}
            onChange={(e) => setForm({ ...form, ventureId: e.target.value })}
            className="w-full border border-white/15 rounded-lg px-2.5 py-1.5 bg-[#161512]"
          >
            <option value="">Fleet / Shared</option>
            {ventures.map((v) => (
              <option key={v.id} value={v.id}>{v.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[#9a968e] mb-1">Type</label>
          <select
            value={form.entryType}
            onChange={(e) => setForm({ ...form, entryType: e.target.value })}
            className="w-full border border-white/15 rounded-lg px-2.5 py-1.5 bg-[#161512]"
          >
            <option value="revenue">Revenue (+)</option>
            <option value="cost">Cost (-)</option>
          </select>
        </div>
        <div>
          <label className="block text-[#9a968e] mb-1">Source</label>
          <input
            value={form.source}
            onChange={(e) => setForm({ ...form, source: e.target.value })}
            className="w-full border border-white/15 rounded-lg px-2.5 py-1.5"
          />
        </div>
        <div>
          <label className="block text-[#9a968e] mb-1">Amount (USD)</label>
          <input
            type="number"
            step="0.01"
            value={form.amountUsd}
            onChange={(e) => setForm({ ...form, amountUsd: e.target.value })}
            className="w-full border border-white/15 rounded-lg px-2.5 py-1.5"
          />
        </div>
        <div>
          <label className="block text-[#9a968e] mb-1">Description</label>
          <input
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full border border-white/15 rounded-lg px-2.5 py-1.5"
          />
        </div>
        <button type="submit" className="py-1.5 px-3 rounded-lg bg-emerald-500 text-[#161512] font-semibold font-medium hover:bg-emerald-400 cursor-pointer">
          Record Entry
        </button>
      </form>

      {/* Immutable Ledger */}
      <div className="bg-[#1e1d1a] border border-white/10 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-white/10 text-sm font-semibold text-white">
          Financial Ledger ({entries.length})
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-white/10 text-[11px] uppercase text-white/40">
              <th className="py-2.5 px-4">When</th>
              <th className="py-2.5 px-3">Venture</th>
              <th className="py-2.5 px-3">Source</th>
              <th className="py-2.5 px-3">Description</th>
              <th className="py-2.5 px-4 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/10">
            {entries.map((e) => (
              <tr key={e.id}>
                <td className="py-2.5 px-4 text-white/40">{timeAgo(e.created_at)}</td>
                <td className="py-2.5 px-3 font-medium text-white">{e.venture_name || 'Shared Fleet'}</td>
                <td className="py-2.5 px-3 font-mono text-[11px] text-[#9a968e]">{e.source}</td>
                <td className="py-2.5 px-3 text-[#9a968e]">{e.description}</td>
                <td
                  className={`py-2.5 px-4 text-right font-semibold tabular ${
                    e.entry_type === 'revenue' ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {e.entry_type === 'revenue' ? '+' : '-'}
                  {fmtMoney(e.amount_cents)}
                </td>
              </tr>
            ))}
            {entries.length === 0 && (
              <tr>
                <td colSpan="5" className="py-8 text-center text-white/40">
                  No ledger entries yet. Connect a payment webhook or record a test sale above.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
