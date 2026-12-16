import React, { useCallback, useEffect, useState } from 'react';
import Sidebar from './components/Sidebar.jsx';
import Overview from './pages/Overview.jsx';
import Opportunities from './pages/Opportunities.jsx';
import Autopilot from './pages/Autopilot.jsx';
import Builds from './pages/Builds.jsx';
import CostsRevenue from './pages/CostsRevenue.jsx';
import Marketing from './pages/Marketing.jsx';
import ErrorsFeedback from './pages/ErrorsFeedback.jsx';
import VentureDetail from './pages/VentureDetail.jsx';
import { api } from './api.js';

export default function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedVentureId, setSelectedVentureId] = useState(null);
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState('');

  const refreshOverview = useCallback(async () => {
    try {
      const data = await api.getOverview();
      setOverview(data);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    refreshOverview();
    const timer = setInterval(refreshOverview, 12000);
    return () => clearInterval(timer);
  }, [refreshOverview]);

  function handleSelectTab(tab) {
    setSelectedVentureId(null);
    setActiveTab(tab);
  }

  return (
    <div className="min-h-screen flex bg-[#161512] text-[#e8e6e3]">
      <Sidebar
        activeTab={activeTab}
        selectedVentureId={selectedVentureId}
        ventures={overview?.ventures || []}
        onSelectTab={handleSelectTab}
        onSelectVenture={(id) => setSelectedVentureId(id)}
      />

      <main className="flex-1 min-w-0 flex flex-col">
        <header className="h-12 bg-[#1c1b18] border-b border-white/10 px-6 flex items-center justify-between text-xs text-[#9a968e]">
          <div>
            Fleet <span className="mx-1 text-white/25">/</span>{' '}
            <span className="font-medium text-[#e8e6e3] capitalize">
              {selectedVentureId ? 'Venture Inspector' : activeTab}
            </span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px]">
            {overview?.environment?.binaries?.claude?.detected && (
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                claude
              </span>
            )}
            {overview?.environment?.binaries?.codex?.detected && (
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                codex
              </span>
            )}
            {overview?.environment?.binaries?.git?.detected && (
              <span className="px-2 py-0.5 rounded bg-white/5 text-white/60 border border-white/10">
                git
              </span>
            )}
          </div>
        </header>

        <div className="p-6 max-w-[1380px] w-full mx-auto">
          {error && (
            <div className="mb-4 px-4 py-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">
              Control plane connection error: {error}
            </div>
          )}

          {selectedVentureId ? (
            <VentureDetail
              ventureId={selectedVentureId}
              onBack={() => setSelectedVentureId(null)}
              onGlobalRefresh={refreshOverview}
            />
          ) : activeTab === 'overview' ? (
            <Overview
              data={overview}
              onRefresh={refreshOverview}
              onSelectVenture={(id) => setSelectedVentureId(id)}
              onNavigate={handleSelectTab}
            />
          ) : activeTab === 'opportunities' ? (
            <Opportunities
              onVentureSpawned={async (v) => {
                await refreshOverview();
                setSelectedVentureId(v.id);
              }}
            />
          ) : activeTab === 'autopilot' ? (
            <Autopilot onGlobalRefresh={refreshOverview} />
          ) : activeTab === 'builds' ? (
            <Builds />
          ) : activeTab === 'costs' ? (
            <CostsRevenue overview={overview} onGlobalRefresh={refreshOverview} />
          ) : activeTab === 'marketing' ? (
            <Marketing />
          ) : activeTab === 'errors' ? (
            <ErrorsFeedback />
          ) : null}
        </div>
      </main>
    </div>
  );
}
