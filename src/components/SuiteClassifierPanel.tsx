import { RefreshCw } from 'lucide-react';
import type { DashboardState } from '../types';

interface SuiteClassifierPanelProps {
  data: DashboardState;
  onRunDeterminism: () => Promise<void>;
  checkingDeterminism: boolean;
}

export function SuiteClassifierPanel({
  data,
  onRunDeterminism,
  checkingDeterminism,
}: SuiteClassifierPanelProps) {
  const { tasks, classifierReport, determinismReport, liveSnapshot } = data;

  return (
    <div className="space-y-6">
      {/* Regression Suite Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Tracked Regression Suite (Live v{liveSnapshot.version})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              6 deterministic tasks evaluated k={data.config.k_repeats} times per candidate on the
              ShadowAgent harness
            </p>
          </div>
          <div className="text-xs font-mono text-slate-600 tabular-nums">
            Tolerance: {data.config.tolerance.toFixed(2)}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                <th className="py-3 pl-6 pr-3 font-medium">Task ID</th>
                <th className="py-3 px-3 font-medium">Name</th>
                <th className="py-3 px-3 font-medium">Category</th>
                <th className="py-3 px-3 font-medium">Automatic Checker Contract</th>
                <th className="py-3 pl-3 pr-6 text-right font-medium">Live Pass Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {tasks.map((task) => {
                const pct = Math.round(task.passRate * 100);
                const statusColor =
                  pct === 100
                    ? 'text-emerald-700'
                    : pct > 0
                      ? 'text-amber-700'
                      : 'text-slate-600';
                return (
                  <tr key={task.id} className="hover:bg-slate-50">
                    <td className="py-3 pl-6 pr-3 font-mono text-xs text-slate-900">
                      {task.id}
                    </td>
                    <td className="py-3 px-3 text-xs font-medium text-slate-900">
                      {task.name}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600">{task.category}</td>
                    <td className="py-3 px-3 text-xs text-slate-600">
                      {task.expectedDescription}
                    </td>
                    <td
                      className={`py-3 pl-3 pr-6 text-right font-mono text-xs font-semibold tabular-nums ${statusColor}`}
                    >
                      {pct}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Classifier + Go/No-Go Determinism */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Feedback Classifier (TF-IDF + Logistic Regression)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Trained on {classifierReport.trainCount} / tested on {classifierReport.testCount}{' '}
                stratified samples from data/feedback.jsonl
              </p>
            </div>
            <div className="text-right tabular-nums">
              <div className="text-lg font-semibold font-mono text-emerald-700">
                {(classifierReport.accuracy * 100).toFixed(1)}%
              </div>
              <div className="text-[11px] text-slate-500">Test accuracy (target &ge; 85%)</div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4 font-medium">Class</th>
                  <th className="py-2 px-3 text-right font-medium">Precision</th>
                  <th className="py-2 px-3 text-right font-medium">Recall</th>
                  <th className="py-2 px-3 text-right font-medium">F1</th>
                  <th className="py-2 pl-3 text-right font-medium">Support</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {(['genuine', 'noise', 'malicious'] as const).map((cls) => {
                  const m = classifierReport.perClass[cls];
                  return (
                    <tr key={cls}>
                      <td className="py-2.5 pr-4 font-sans font-medium capitalize text-slate-900">
                        {cls}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-800">
                        {(m.precision * 100).toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-800">
                        {(m.recall * 100).toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-900 font-semibold">
                        {(m.f1 * 100).toFixed(1)}%
                      </td>
                      <td className="py-2.5 pl-3 text-right text-slate-500">{m.support}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Go/No-Go Gate Stability Check
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Evaluates the identical candidate {determinismReport.runs} consecutive times;
                requires &ge; 95% verdict agreement.
              </p>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Repeated runs</span>
              <span className="font-mono tabular-nums text-slate-900">
                {determinismReport.identicalCount} / {determinismReport.runs} identical
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Verdict agreement</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  determinismReport.passed ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {(determinismReport.agreementRate * 100).toFixed(1)}% ({determinismReport.passed ? 'Go' : 'No-Go'})
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Repeats per task (k)</span>
              <span className="font-mono tabular-nums text-slate-900">
                {determinismReport.raisedK ?? determinismReport.k}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onRunDeterminism}
            disabled={checkingDeterminism}
            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${checkingDeterminism ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {checkingDeterminism ? 'Running 20x Gate Check...' : 'Run 20x Stability Check'}
          </button>
        </section>
      </div>
    </div>
  );
}
