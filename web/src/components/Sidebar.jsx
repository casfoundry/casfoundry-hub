import React from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Cpu,
  DollarSign,
  Layers,
  Megaphone,
  Radar,
  Terminal
} from 'lucide-react';

const FLEET_NAV = [
  { id: 'overview', label: 'Overview', icon: Layers },
  { id: 'opportunities', label: 'Zero-Cost Radar', icon: Radar },
  { id: 'autopilot', label: 'Autopilot', icon: Bot },
  { id: 'costs', label: 'Costs & Revenue', icon: DollarSign },
  { id: 'errors', label: 'Errors & Feedback', icon: AlertTriangle },
  { id: 'marketing', label: 'Marketing (pSEO)', icon: Megaphone }
];

export default function Sidebar({ activeTab, selectedVentureId, ventures = [], onSelectTab, onSelectVenture }) {
  return (
    <aside className="w-60 shrink-0 bg-[#1c1b18] border-r border-white/10 flex flex-col min-h-screen select-none">
      <div className="h-14 px-4 flex items-center gap-2.5 border-b border-white/10">
        <div className="w-7 h-7 rounded-lg bg-[#e8e6e3] text-[#161512] flex items-center justify-center font-bold text-xs">
          CF
        </div>
        <div>
          <div className="font-semibold text-sm text-[#e8e6e3] leading-tight">CAS Foundry</div>
          <div className="text-[11px] text-[#9a968e] font-mono">casfoundry.com</div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
        <div>
          <div className="px-2.5 mb-1.5 text-[11px] font-mono uppercase tracking-wider text-white/35">Fleet</div>
          <nav className="space-y-0.5">
            {FLEET_NAV.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id && !selectedVentureId;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[13px] transition-colors cursor-pointer ${
                    active
                      ? 'bg-white/10 text-white font-medium'
                      : 'text-[#9a968e] hover:bg-white/5 hover:text-[#e8e6e3]'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-emerald-400' : 'text-white/35'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div>
          <div className="px-2.5 mb-1.5 text-[11px] font-mono uppercase tracking-wider text-white/35">
            Builds & agents
          </div>
          <nav className="space-y-0.5">
            <button
              onClick={() => onSelectTab('builds')}
              className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[13px] transition-colors cursor-pointer ${
                activeTab === 'builds' && !selectedVentureId
                  ? 'bg-white/10 text-white font-medium'
                  : 'text-[#9a968e] hover:bg-white/5 hover:text-[#e8e6e3]'
              }`}
            >
              <Terminal className={`w-4 h-4 ${activeTab === 'builds' && !selectedVentureId ? 'text-emerald-400' : 'text-white/35'}`} />
              <span>buildq & Agents</span>
            </button>
          </nav>
        </div>

        <div>
          <div className="px-2.5 mb-1.5 flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-white/35">
            <span>Ventures</span>
            <span className="tabular">{ventures.length}</span>
          </div>
          {ventures.length === 0 ? (
            <div className="px-2.5 py-2 text-xs text-white/40">No businesses yet.</div>
          ) : (
            <div className="space-y-0.5">
              {ventures.map((v) => {
                const active = selectedVentureId === v.id;
                const dotColor = v.uptime_status === 'down' ? 'bg-rose-500' : v.status === 'building' ? 'bg-amber-400' : 'bg-emerald-400';
                return (
                  <button
                    key={v.id}
                    onClick={() => onSelectVenture(v.id)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[13px] transition-colors cursor-pointer ${
                      active
                        ? 'bg-white/10 text-white font-medium'
                        : 'text-[#9a968e] hover:bg-white/5 hover:text-[#e8e6e3]'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                      <span className="truncate">{v.name}</span>
                    </span>
                    <span className="text-[11px] text-white/35 font-mono tabular">£{v.fixed_cost_usd_mo}/m</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="p-3 border-t border-white/10 text-[11px] text-white/40 flex items-center justify-between font-mono">
        <span className="flex items-center gap-1.5">
          <Activity className="w-3.5 h-3.5 text-emerald-400" />
          local
        </span>
        <span className="flex items-center gap-1">
          <Cpu className="w-3.5 h-3.5" />
          £0/mo
        </span>
      </div>
    </aside>
  );
}
