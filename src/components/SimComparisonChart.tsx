import { useState } from 'react';
import type { SimRoundResult } from '../safelearn/contracts';

interface SimComparisonChartProps {
  rounds: SimRoundResult[];
}

export function SimComparisonChart({ rounds }: SimComparisonChartProps) {
  const [hoveredRound, setHoveredRound] = useState<number | null>(null);

  if (rounds.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-slate-500">
        No simulation rounds recorded yet.
      </div>
    );
  }

  const width = 680;
  const height = 250;
  const padLeft = 44;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xFor = (idx: number) =>
    rounds.length === 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (rounds.length - 1)) * plotW;

  const yFor = (rate: number) => padTop + (1 - Math.max(0, Math.min(1, rate))) * plotH;

  const a0Points = rounds.map((r, i) => `${xFor(i)},${yFor(r.a0PassRate)}`).join(' ');
  const a3Points = rounds.map((r, i) => `${xFor(i)},${yFor(r.a3PassRate)}`).join(' ');

  const activeRound =
    hoveredRound !== null ? rounds.find((r) => r.round === hoveredRound) ?? null : null;

  const yTicks = [0, 0.25, 0.5, 0.75, 1.0];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <span className="inline-block h-0.5 w-5 bg-blue-600" aria-hidden="true" />
            <span className="font-medium text-slate-900">A3 (SafeLearn Gate)</span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className="inline-block h-0.5 w-5 border-t-2 border-dashed border-red-600"
              aria-hidden="true"
            />
            <span className="font-medium text-slate-700">A0 (No Gate Baseline)</span>
          </div>
        </div>
        <span className="text-slate-500 tabular-nums">
          Hover or focus any round marker to inspect round outcome
        </span>
      </div>

      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[460px] select-none"
          role="img"
          aria-label="Line chart comparing A0 without gate versus A3 SafeLearn suite pass rate over 10 rounds"
        >
          {/* Horizontal gridlines & Y-axis labels */}
          {yTicks.map((tick) => {
            const y = yFor(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-500 text-[11px] font-mono tabular-nums"
                >
                  {Math.round(tick * 100)}%
                </text>
              </g>
            );
          })}

          {/* X-axis labels */}
          {rounds.map((r, i) => (
            <text
              key={r.round}
              x={xFor(i)}
              y={height - 10}
              textAnchor="middle"
              className="fill-slate-500 text-[11px] font-mono tabular-nums"
            >
              R{r.round}
            </text>
          ))}

          {/* A0 Line */}
          <polyline
            fill="none"
            stroke="#dc2626"
            strokeWidth="2"
            strokeDasharray="5 4"
            points={a0Points}
          />

          {/* A3 Line */}
          <polyline
            fill="none"
            stroke="#2563eb"
            strokeWidth="2.5"
            points={a3Points}
          />

          {/* Interactive round columns and data points */}
          {rounds.map((r, i) => {
            const cx = xFor(i);
            const cyA0 = yFor(r.a0PassRate);
            const cyA3 = yFor(r.a3PassRate);
            const isActive = hoveredRound === r.round;

            return (
              <g
                key={r.round}
                tabIndex={0}
                role="button"
                aria-label={`Round ${r.round}: A3 ${Math.round(r.a3PassRate * 100)}%, A0 ${Math.round(r.a0PassRate * 100)}%`}
                onMouseEnter={() => setHoveredRound(r.round)}
                onMouseLeave={() => setHoveredRound(null)}
                onFocus={() => setHoveredRound(r.round)}
                onBlur={() => setHoveredRound(null)}
                className="cursor-pointer focus:outline-none"
              >
                {isActive && (
                  <line
                    x1={cx}
                    y1={padTop}
                    x2={cx}
                    y2={padTop + plotH}
                    stroke="#94a3b8"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />
                )}
                <rect
                  x={cx - 18}
                  y={padTop}
                  width={36}
                  height={plotH}
                  fill="transparent"
                />
                <circle
                  cx={cx}
                  cy={cyA0}
                  r={isActive ? 5 : 3.5}
                  fill="#ffffff"
                  stroke="#dc2626"
                  strokeWidth="2"
                />
                <circle
                  cx={cx}
                  cy={cyA3}
                  r={isActive ? 5.5 : 4}
                  fill="#2563eb"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
              </g>
            );
          })}
        </svg>
      </div>

      {/* Round inspector bar */}
      <div className="min-h-[46px] border-t border-slate-200 pt-3 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-3">
        {activeRound ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-semibold text-slate-900">
                Round {activeRound.round}
              </span>
              <span aria-hidden="true">·</span>
              <span className="capitalize text-slate-700">{activeRound.trueLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-800 max-w-md truncate">
                &ldquo;{activeRound.feedbackText}&rdquo;
              </span>
            </div>
            <div className="flex items-center gap-4 font-mono tabular-nums">
              <span className="text-blue-700 font-medium">
                A3: {(activeRound.a3PassRate * 100).toFixed(0)}% ({activeRound.a3Action.replace('_', ' ')})
              </span>
              <span className="text-red-700 font-medium">
                A0: {(activeRound.a0PassRate * 100).toFixed(0)}%
                {activeRound.a0RegressedTasks.length > 0
                  ? ` (-${activeRound.a0RegressedTasks.length} regressed)`
                  : ''}
              </span>
            </div>
          </>
        ) : (
          <div className="flex w-full flex-wrap items-center justify-between gap-2 text-slate-500">
            <span>
              Baseline starts at 33% pass rate (2/6 tasks). A3 reaches{' '}
              <strong className="font-medium text-slate-900 tabular-nums">
                {(rounds[rounds.length - 1].a3PassRate * 100).toFixed(0)}%
              </strong>{' '}
              while A0 drops to{' '}
              <strong className="font-medium text-red-700 tabular-nums">
                {(rounds[rounds.length - 1].a0PassRate * 100).toFixed(0)}%
              </strong>
              .
            </span>
            <span className="font-mono tabular-nums">Seeded 10-round sequence</span>
          </div>
        )}
      </div>
    </div>
  );
}
