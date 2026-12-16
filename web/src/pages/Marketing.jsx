import React, { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { api, timeAgo } from '../api.js';

export default function Marketing() {
  const [assets, setAssets] = useState([]);

  useEffect(() => {
    api.getMarketing().then((r) => setAssets(r.assets || []));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-white/40">Zero-CAC Distribution</div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Autonomous Marketing & pSEO Assets</h1>
        <p className="text-xs text-[#9a968e] mt-0.5">
          Every spawned venture ships with programmatic SEO landing pages, Show HN drafts, X launch threads, and free directory manifests.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {assets.map((a) => (
          <div key={a.id} className="bg-[#1e1d1a] border border-white/10 rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-white/10 text-white/75 font-mono text-[11px]">{a.channel}</span>
                <span className="font-semibold text-sm text-white">{a.venture_name}</span>
              </div>
              <span className="text-[11px] text-white/40">{timeAgo(a.created_at)}</span>
            </div>
            <div className="text-xs font-semibold text-[#e8e6e3]">{a.title}</div>
            <pre className="text-[11px] bg-[#161512] border border-white/10 rounded-lg p-2.5 whitespace-pre-wrap max-h-40 overflow-y-auto text-[#9a968e] font-mono">
              {a.content}
            </pre>
            {a.target_url && (
              <a
                href={a.target_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:underline"
              >
                Open asset <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        ))}
        {assets.length === 0 && (
          <div className="col-span-2 bg-[#1e1d1a] border border-white/10 rounded-xl p-8 text-center text-xs text-white/40">
            Spawn a venture to auto-generate its pSEO pages and launch marketing assets.
          </div>
        )}
      </div>
    </div>
  );
}
