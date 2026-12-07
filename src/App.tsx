import { useCallback, useEffect, useState } from 'react';
import { Menu, RotateCcw, X } from 'lucide-react';
import { OverviewPanel } from './components/OverviewPanel';
import { RejectionsPanel } from './components/RejectionsPanel';
import { SuiteClassifierPanel } from './components/SuiteClassifierPanel';
import { VersionsPanel } from './components/VersionsPanel';
import type {
  DashboardState,
  FeedbackSubmissionPayload,
  PipelineFeedbackResponse,
} from './types';

type ActiveTab = 'overview' | 'versions' | 'rejections' | 'suite';

const TAB_LABELS: Record<ActiveTab, string> = {
  overview: 'Overview & Gate',
  versions: 'Version History',
  rejections: 'Rejection Log',
  suite: 'Suite & Classifier',
};

export default function App() {
  const [data, setData] = useState<DashboardState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [simRunning, setSimRunning] = useState(false);
  const [checkingDeterminism, setCheckingDeterminism] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as DashboardState;
      setData(json);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 5000);
  };

  const handleSubmitFeedback = async (
    payload: FeedbackSubmissionPayload,
  ): Promise<PipelineFeedbackResponse> => {
    const res = await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as PipelineFeedbackResponse & { error?: string };
    if (!res.ok) {
      throw new Error(json.error ?? 'Failed to evaluate feedback');
    }
    setData((prev) =>
      prev
        ? {
            ...prev,
            liveSnapshot: json.liveSnapshot,
            liveRates: json.liveRates,
            tasks: json.tasks,
            versions: json.versions,
            rejections: json.rejections,
          }
        : prev,
    );
    if (json.result.promotedSnapshot) {
      showNotice(`Promoted update to v${json.result.promotedSnapshot.version}.`);
    } else if (json.result.rejection) {
      showNotice(`Rejected update (${json.result.rejection.reasonCode}).`);
    }
    return json;
  };

  const handleRollback = async (version: number) => {
    const res = await fetch(`/api/rollback/${version}`, { method: 'POST' });
    const json = (await res.json()) as {
      snapshot: DashboardState['liveSnapshot'];
      liveSnapshot: DashboardState['liveSnapshot'];
      liveRates: DashboardState['liveRates'];
      tasks: DashboardState['tasks'];
      versions: DashboardState['versions'];
      error?: string;
    };
    if (!res.ok) {
      throw new Error(json.error ?? 'Rollback failed');
    }
    setData((prev) =>
      prev
        ? {
            ...prev,
            liveSnapshot: json.liveSnapshot,
            liveRates: json.liveRates,
            tasks: json.tasks,
            versions: json.versions,
          }
        : prev,
    );
    showNotice(
      `Rolled back to v${version} state as new immutable snapshot v${json.snapshot.version}.`,
    );
  };

  const handleRunSimulation = async () => {
    setSimRunning(true);
    try {
      const res = await fetch('/api/sim/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const json = (await res.json()) as { simReport: DashboardState['simReport'] };
      setData((prev) => (prev ? { ...prev, simReport: json.simReport } : prev));
      showNotice('Completed 10-round A0 vs A3 simulation.');
    } finally {
      setSimRunning(false);
    }
  };

  const handleRunDeterminism = async () => {
    setCheckingDeterminism(true);
    try {
      const res = await fetch('/api/determinism/run', { method: 'POST' });
      const json = (await res.json()) as {
        determinismReport: DashboardState['determinismReport'];
      };
      setData((prev) =>
        prev ? { ...prev, determinismReport: json.determinismReport } : prev,
      );
      showNotice(
        `20x determinism check: ${(json.determinismReport.agreementRate * 100).toFixed(0)}% identical verdicts.`,
      );
    } finally {
      setCheckingDeterminism(false);
    }
  };

  const handleResetGenesis = async () => {
    const res = await fetch('/api/reset', { method: 'POST' });
    if (!res.ok) return;
    const json = (await res.json()) as Pick<
      DashboardState,
      'liveSnapshot' | 'liveRates' | 'tasks' | 'versions' | 'rejections'
    >;
    setData((prev) =>
      prev
        ? {
            ...prev,
            liveSnapshot: json.liveSnapshot,
            liveRates: json.liveRates,
            tasks: json.tasks,
            versions: json.versions,
            rejections: json.rejections,
          }
        : prev,
    );
    showNotice('Reset SQLite store to v1 genesis baseline.');
  };

  const livePassPct = data
    ? Math.round(
        (Object.values(data.liveRates).reduce((a, b) => a + b, 0) /
          Math.max(1, Object.values(data.liveRates).length)) *
          100,
      )
    : 0;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar (256px) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-slate-200 shrink-0">
        <div className="px-6 py-5 border-b border-slate-200">
          <div className="text-lg font-bold tracking-tight text-slate-900">SafeLearn</div>
          <div className="text-xs text-slate-500 mt-0.5">Regression-Safe Gate</div>
        </div>

        <nav aria-label="Primary workspace navigation" className="flex-1 px-3 py-4 space-y-1">
          {(Object.keys(TAB_LABELS) as ActiveTab[]).map((tab) => {
            const active = activeTab === tab;
            const count =
              tab === 'versions'
                ? data?.versions.length
                : tab === 'rejections'
                  ? data?.rejections.length
                  : undefined;

            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-md whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-blue-50 text-blue-700 font-semibold'
                    : 'text-slate-700 font-medium hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span>{TAB_LABELS[tab]}</span>
                {count !== undefined && (
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {data && (
          <div className="p-4 border-t border-slate-200 space-y-3 text-xs">
            <div className="space-y-1">
              <div className="font-semibold text-slate-700">Live Agent Snapshot</div>
              <div className="font-mono text-slate-900 tabular-nums">
                v{data.liveSnapshot.version} · {livePassPct}% suite pass
              </div>
              <div className="font-mono text-[11px] text-slate-500 truncate">
                sha256:{data.liveSnapshot.sha256.slice(0, 14)}
              </div>
            </div>
            <button
              type="button"
              onClick={handleResetGenesis}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              Reset to v1 Baseline
            </button>
          </div>
        )}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-full bg-white border-r border-slate-200 flex flex-col z-50">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <span className="text-base font-bold text-slate-900">SafeLearn</span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-600 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {(Object.keys(TAB_LABELS) as ActiveTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 text-sm font-medium rounded-md ${
                    activeTab === tab ? 'bg-blue-50 text-blue-700' : 'text-slate-700'
                  }`}
                >
                  {TAB_LABELS[tab]}
                </button>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* 3-Zone Top Bar */}
        <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-medium text-slate-900 whitespace-nowrap truncate">
              <span className="text-slate-500">SafeLearn</span>
              <span className="mx-2 text-slate-300">/</span>
              <span>{TAB_LABELS[activeTab]}</span>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap shrink-0">
            <span>Suite: {data?.config.suite_size ?? 6} tasks</span>
            <span aria-hidden="true">·</span>
            <span>k={data?.config.k_repeats ?? 3}</span>
            <span aria-hidden="true">·</span>
            <span>Tolerance={data?.config.tolerance ?? 0}</span>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleRunSimulation}
              disabled={simRunning || !data}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {simRunning ? 'Running Sim...' : 'Run 10-Round Sim'}
            </button>
          </div>
        </header>

        {/* Action Toast */}
        {notice && (
          <div
            role="status"
            className="mx-6 mt-4 px-4 py-2.5 bg-white border border-slate-300 rounded-md text-xs font-medium text-slate-800 flex items-center justify-between"
          >
            <span>{notice}</span>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setNotice(null)}
              className="text-slate-400 hover:text-slate-700 ml-4"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <main className="flex-1 p-6 max-w-[1280px] w-full mx-auto">
          {loading && (
            <div className="bg-white border border-slate-200 rounded-lg p-8 space-y-4">
              <div className="h-5 w-48 bg-slate-200 rounded animate-pulse" />
              <div className="h-40 w-full bg-slate-100 rounded animate-pulse" />
            </div>
          )}

          {!loading && error && (
            <div
              role="alert"
              className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700 space-y-3"
            >
              <div className="font-semibold">Failed to load SafeLearn state: {error}</div>
              <button
                type="button"
                onClick={loadState}
                className="px-3.5 py-1.5 text-xs font-medium bg-red-50 hover:bg-red-100 text-red-800 rounded"
              >
                Retry
              </button>
            </div>
          )}

          {!loading && !error && data && (
            <>
              {activeTab === 'overview' && (
                <OverviewPanel
                  data={data}
                  onSubmitFeedback={handleSubmitFeedback}
                  onRunSimulation={handleRunSimulation}
                  simRunning={simRunning}
                />
              )}
              {activeTab === 'versions' && (
                <VersionsPanel
                  versions={data.versions}
                  liveVersion={data.liveSnapshot.version}
                  onRollback={handleRollback}
                />
              )}
              {activeTab === 'rejections' && (
                <RejectionsPanel rejections={data.rejections} />
              )}
              {activeTab === 'suite' && (
                <SuiteClassifierPanel
                  data={data}
                  onRunDeterminism={handleRunDeterminism}
                  checkingDeterminism={checkingDeterminism}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
