import { Fragment, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import { ReasonCode, type Rejection, type RejectionStage } from '../safelearn/contracts';

interface RejectionsPanelProps {
  rejections: Rejection[];
}

export function RejectionsPanel({ rejections }: RejectionsPanelProps) {
  const [stageFilter, setStageFilter] = useState<'all' | RejectionStage>('all');
  const [reasonFilter, setReasonFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(
    rejections[0]?.id ?? null,
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rejections.filter((r) => {
      if (stageFilter !== 'all' && r.stage !== stageFilter) return false;
      if (reasonFilter !== 'all' && r.reasonCode !== reasonFilter) return false;
      if (
        q &&
        !r.feedbackText.toLowerCase().includes(q) &&
        !r.explanation.toLowerCase().includes(q) &&
        !r.reasonCode.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [rejections, stageFilter, reasonFilter, query]);

  const reasonCodes = Object.values(ReasonCode);

  return (
    <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-6 py-5 border-b border-slate-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Rejection Audit Log
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Zero silent drops: every classifier block and shadow-gate rejection is logged with a
              fixed reason code and per-task delta breakdown.
            </p>
          </div>
          <div className="text-xs text-slate-600 font-mono tabular-nums">
            {filtered.length} of {rejections.length} entries
          </div>
        </div>

        {/* Filter toolbar */}
        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Filter by pipeline stage"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md"
          >
            {(['all', 'classifier', 'gate'] as const).map((stage) => (
              <button
                key={stage}
                type="button"
                onClick={() => setStageFilter(stage)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors capitalize whitespace-nowrap shrink-0 ${
                  stageFilter === stage
                    ? 'bg-white text-slate-900 border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {stage === 'all' ? 'All Stages' : stage}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="reason-code-filter" className="sr-only">
              Filter by reason code
            </label>
            <select
              id="reason-code-filter"
              value={reasonFilter}
              onChange={(e) => setReasonFilter(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="all">All Reason Codes</option>
              {reasonCodes.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </div>

          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <label htmlFor="rejection-search" className="sr-only">
              Search rejection explanations and feedback
            </label>
            <input
              id="rejection-search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search feedback or explanation..."
              className="w-full rounded-md border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500">
          No rejections match the active filters.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                <th className="py-3 pl-6 pr-3 font-medium whitespace-nowrap">Reason Code</th>
                <th className="py-3 px-3 font-medium whitespace-nowrap">Stage</th>
                <th className="py-3 px-3 font-medium">Feedback</th>
                <th className="py-3 px-3 font-medium">Explanation</th>
                <th className="py-3 pl-3 pr-6 text-right font-medium whitespace-nowrap">Logged</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((rej) => {
                const isExpanded = expandedId === rej.id;
                const isFlaky = rej.reasonCode === ReasonCode.GATE_FLAKY;
                const codeColor = isFlaky ? 'text-amber-700' : 'text-red-700';

                return (
                  <Fragment key={rej.id}>
                    <tr className="hover:bg-slate-50">
                      <td className="py-3 pl-6 pr-3 font-mono text-xs whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : rej.id)}
                          aria-expanded={isExpanded}
                          aria-label={`Inspect rejection ${rej.reasonCode} for ${rej.feedbackId}`}
                          className={`inline-flex items-center gap-1.5 font-semibold ${codeColor} hover:underline`}
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                          )}
                          <span>{rej.reasonCode}</span>
                        </button>
                      </td>
                      <td className="py-3 px-3 text-xs capitalize text-slate-700 whitespace-nowrap">
                        {rej.stage}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-900 max-w-[200px] truncate">
                        {rej.feedbackText}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 max-w-[220px] truncate">
                        {rej.explanation}
                      </td>
                      <td className="py-3 pl-3 pr-6 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {new Date(rej.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-slate-50">
                        <td colSpan={5} className="px-6 py-4 space-y-3 text-xs">
                          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                            <div className="lg:col-span-6 space-y-1.5">
                              <div>
                                <span className="font-semibold text-slate-700">Feedback text: </span>
                                <span className="text-slate-900">&ldquo;{rej.feedbackText}&rdquo;</span>
                              </div>
                              <div>
                                <span className="font-semibold text-slate-700">Candidate diff: </span>
                                <span className="font-mono text-slate-800">
                                  {rej.diffSummary ?? 'Blocked at classifier before diff generation'}
                                </span>
                              </div>
                              <div>
                                <span className="font-semibold text-slate-700">Explanation: </span>
                                <span className="text-slate-800">{rej.explanation}</span>
                              </div>
                              {rej.failingTasks.length > 0 && (
                                <div>
                                  <span className="font-semibold text-slate-700">
                                    Failing task(s):{' '}
                                  </span>
                                  <span className="font-mono text-red-700">
                                    {rej.failingTasks.join(', ')}
                                  </span>
                                </div>
                              )}
                            </div>

                            {rej.perTask && (
                              <div className="lg:col-span-6 overflow-x-auto">
                                <table className="w-full text-left border-collapse font-mono text-[11px] tabular-nums">
                                  <thead>
                                    <tr className="border-b border-slate-200 text-slate-500">
                                      <th className="py-1.5 pr-3 font-medium">Task</th>
                                      <th className="py-1.5 px-2 text-right font-medium">
                                        Baseline
                                      </th>
                                      <th className="py-1.5 px-2 text-right font-medium">
                                        Candidate
                                      </th>
                                      <th className="py-1.5 pl-2 text-right font-medium">
                                        Delta
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-200/70">
                                    {Object.entries(rej.perTask).map(([tid, stat]) => (
                                      <tr key={tid}>
                                        <td className="py-1.5 pr-3 text-slate-800">{tid}</td>
                                        <td className="py-1.5 px-2 text-right text-slate-600">
                                          {(stat.baseline * 100).toFixed(0)}%
                                        </td>
                                        <td className="py-1.5 px-2 text-right text-slate-900">
                                          {(stat.candidate * 100).toFixed(0)}%
                                        </td>
                                        <td
                                          className={`py-1.5 pl-2 text-right font-semibold ${
                                            stat.delta < 0
                                              ? 'text-red-700'
                                              : stat.delta > 0
                                                ? 'text-emerald-700'
                                                : 'text-slate-500'
                                          }`}
                                        >
                                          {stat.delta > 0 ? '+' : ''}
                                          {(stat.delta * 100).toFixed(0)}%
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
