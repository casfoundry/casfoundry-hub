import React, { useEffect, useState } from 'react';
import { api, timeAgo } from '../api.js';

export default function ErrorsFeedback() {
  const [data, setData] = useState({ errors: [], feedback: [] });

  useEffect(() => {
    api.getErrorsFeedback().then(setData);
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-white/40">Self-Healing Telemetry</div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Errors & Customer Feedback</h1>
        <p className="text-xs text-[#9a968e] mt-0.5">
          Uncaught browser errors reported by deployed ventures automatically trigger zero-human-input bugfix builds.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#1e1d1a] border border-white/10 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 text-sm font-semibold text-white">
            Runtime Errors ({data.errors.length})
          </div>
          <div className="divide-y divide-white/10 text-xs">
            {data.errors.map((e) => (
              <div key={e.id} className="p-3.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{e.venture_name}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      e.status === 'fixed' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {e.status} ({e.occurrences}x)
                  </span>
                </div>
                <div className="font-mono text-[11px] text-[#e8e6e3]">{e.message}</div>
                <div className="text-[11px] text-white/40">Last seen {timeAgo(e.last_seen_at)}</div>
              </div>
            ))}
            {data.errors.length === 0 && (
              <div className="p-8 text-center text-white/40">0 runtime errors across the entire fleet.</div>
            )}
          </div>
        </div>

        <div className="bg-[#1e1d1a] border border-white/10 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 text-sm font-semibold text-white">
            User Feedback Inbox ({data.feedback.length})
          </div>
          <div className="divide-y divide-white/10 text-xs">
            {data.feedback.map((f) => (
              <div key={f.id} className="p-3.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{f.venture_name}</span>
                  <span className="text-[11px] text-white/40">{timeAgo(f.created_at)}</span>
                </div>
                <div className="text-[#e8e6e3]">{f.message}</div>
              </div>
            ))}
            {data.feedback.length === 0 && (
              <div className="p-8 text-center text-white/40">
                Feedback submitted inside any venture app appears here automatically.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
