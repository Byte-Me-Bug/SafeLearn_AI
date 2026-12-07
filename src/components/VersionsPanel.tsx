import { Fragment, useState } from 'react';
import { ChevronDown, ChevronRight, RotateCcw } from 'lucide-react';
import type { Snapshot } from '../safelearn/contracts';

interface VersionsPanelProps {
  versions: Snapshot[];
  liveVersion: number;
  onRollback: (version: number) => Promise<void>;
}

export function VersionsPanel({ versions, liveVersion, onRollback }: VersionsPanelProps) {
  const [expandedVersion, setExpandedVersion] = useState<number | null>(liveVersion);
  const [rollingBack, setRollingBack] = useState<number | null>(null);

  const handleRollback = async (version: number) => {
    setRollingBack(version);
    try {
      await onRollback(version);
    } finally {
      setRollingBack(null);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-6 py-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Immutable Versioned Memory Store
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Append-only SQLite snapshots with canonical SHA-256 digests. Rollback appends a new
            version pointing to historical state without deleting history.
          </p>
        </div>
        <div className="text-xs text-slate-600 font-mono tabular-nums">
          {versions.length} snapshot{versions.length === 1 ? '' : 's'} · Active: v{liveVersion}
        </div>
      </div>

      {versions.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500">
          No snapshots recorded yet.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                <th className="py-3 pl-6 pr-3 font-medium">Version</th>
                <th className="py-3 px-3 font-medium">Parent</th>
                <th className="py-3 px-3 font-medium">Change / Diff Summary</th>
                <th className="py-3 px-3 font-medium">SHA-256 Digest</th>
                <th className="py-3 px-3 font-medium">Created</th>
                <th className="py-3 pl-3 pr-6 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {versions.map((snap) => {
                const isLive = snap.version === liveVersion;
                const isExpanded = expandedVersion === snap.version;
                const memoryObj = JSON.parse(snap.memoryJson) as Record<string, string>;

                return (
                  <Fragment key={snap.version}>
                    <tr className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 pl-6 pr-3 font-mono text-xs tabular-nums">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedVersion(isExpanded ? null : snap.version)
                          }
                          aria-expanded={isExpanded}
                          aria-label={`Inspect snapshot v${snap.version}`}
                          className="inline-flex items-center gap-1.5 font-semibold text-slate-900 hover:text-blue-600"
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                          )}
                          <span>v{snap.version}</span>
                          {isLive && (
                            <span className="text-emerald-700 font-sans font-medium">
                              (Active)
                            </span>
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-500 tabular-nums">
                        {snap.parentVersion ? `v${snap.parentVersion}` : '—'}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-800 max-w-md">
                        {snap.diffSummary}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-600 tabular-nums">
                        {snap.sha256.slice(0, 16)}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {new Date(snap.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </td>
                      <td className="py-3 pl-3 pr-6 text-right">
                        {isLive ? (
                          <span className="text-xs text-slate-400">Current</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRollback(snap.version)}
                            disabled={rollingBack === snap.version}
                            aria-label={`Rollback to v${snap.version}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded transition-colors whitespace-nowrap shrink-0"
                          >
                            <RotateCcw className="w-3 h-3" aria-hidden="true" />
                            {rollingBack === snap.version ? 'Restoring...' : `Rollback to v${snap.version}`}
                          </button>
                        )}
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-slate-50">
                        <td colSpan={6} className="px-6 py-4">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                            <div>
                              <div className="font-semibold text-slate-700 mb-2">
                                System Instructions ({snap.instructions.length})
                              </div>
                              <ul className="space-y-1 font-mono text-slate-700 list-disc pl-4">
                                {snap.instructions.map((inst, idx) => (
                                  <li key={idx}>{inst}</li>
                                ))}
                              </ul>
                            </div>
                            <div>
                              <div className="font-semibold text-slate-700 mb-2">
                                Memory Key-Value Store ({Object.keys(memoryObj).length} keys)
                              </div>
                              <pre className="font-mono text-slate-800 bg-white rounded p-3 overflow-x-auto">
                                {JSON.stringify(memoryObj, null, 2)}
                              </pre>
                              <div className="mt-2 font-mono text-[11px] text-slate-500 break-all">
                                Full SHA-256: {snap.sha256}
                              </div>
                            </div>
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
