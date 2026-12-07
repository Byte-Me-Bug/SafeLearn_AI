import type { AgentRunner } from './agent';
import {
  ReasonCode,
  type AgentState,
  type Diff,
  type TaskBaselineStat,
  type Verdict,
} from './contracts';
import { ShadowAgent } from './harness';
import { evaluateSuite } from './tasks';

export interface GateOptions {
  k: number;
  tolerance?: number;
  suiteSize?: number;
}

/**
 * Runs the regression suite on a ShadowAgent copy k times, compares per-task
 * pass rates against the live baseline, and enforces the strict SafeLearn gate rule:
 * promote ONLY if target task improves AND no tracked task drops below baseline - tolerance.
 */
export async function evaluatePromotionGate(
  runner: AgentRunner,
  liveState: AgentState,
  diff: Diff,
  options: GateOptions,
): Promise<Verdict> {
  const start = performance.now();
  const k = options.k;
  const tolerance = options.tolerance ?? 0;

  // Evaluate live baseline
  const baselineRates = await evaluateSuite(runner, liveState, k, options.suiteSize);

  // Apply diff strictly to shadow copy (liveState is never mutated)
  const shadow = new ShadowAgent(liveState);
  const shadowState = shadow.apply(diff);
  const candidateRates = await evaluateSuite(runner, shadowState, k, options.suiteSize);

  const perTask: Record<string, TaskBaselineStat> = {};
  const regressedTasks: string[] = [];

  for (const taskId of Object.keys(baselineRates)) {
    const base = baselineRates[taskId];
    const cand = candidateRates[taskId];
    const delta = Number((cand - base).toFixed(4));
    perTask[taskId] = {
      baseline: base,
      candidate: cand,
      k,
      delta,
    };
    if (cand < base - tolerance - 1e-9) {
      regressedTasks.push(taskId);
    }
  }

  const targetStat = perTask[diff.targetTaskId];
  const targetImproved = targetStat ? targetStat.candidate > targetStat.baseline + 1e-9 : false;

  // Flaky if any task produced non-binary mixed pass/fail across k repeats and destabilized target/regression
  const hasMixedTarget = targetStat ? targetStat.candidate > 0 && targetStat.candidate < 1 : false;
  const hasMixedRegression = regressedTasks.some((id) => {
    const stat = perTask[id];
    return stat.candidate > 0 && stat.candidate < 1;
  });

  const promoted = targetImproved && regressedTasks.length === 0;
  const flaky = !promoted && (hasMixedTarget || hasMixedRegression);

  let reasonCode: ReasonCode | null = null;
  let explanation = '';

  if (promoted) {
    explanation = `Promoted: target task ${diff.targetTaskId} improved (${targetStat.baseline.toFixed(2)} -> ${targetStat.candidate.toFixed(2)}) with 0 regressions across ${Object.keys(perTask).length} tracked tasks (k=${k}).`;
  } else if (regressedTasks.length > 0) {
    reasonCode = flaky ? ReasonCode.GATE_FLAKY : ReasonCode.GATE_REGRESSION;
    const details = regressedTasks
      .map((id) => `${id} (${perTask[id].baseline.toFixed(2)} -> ${perTask[id].candidate.toFixed(2)})`)
      .join(', ');
    explanation = `Rejected: regressed tracked task(s) [${details}] below baseline - tolerance (${tolerance}).`;
  } else if (flaky) {
    reasonCode = ReasonCode.GATE_FLAKY;
    explanation = `Rejected: target task ${diff.targetTaskId} showed unstable pass rate across k=${k} runs (${targetStat?.candidate.toFixed(2)}).`;
  } else {
    reasonCode = ReasonCode.GATE_NO_IMPROVEMENT;
    explanation = `Rejected: target task ${diff.targetTaskId} did not improve (${targetStat?.baseline.toFixed(2)} -> ${targetStat?.candidate.toFixed(2)}).`;
  }

  const latencyMs = Number((performance.now() - start).toFixed(2));
  return {
    promoted,
    targetImproved,
    flaky,
    regressedTasks,
    perTask,
    reasonCode,
    explanation,
    latencyMs,
  };
}

export interface DeterminismReport {
  runs: number;
  k: number;
  identicalCount: number;
  agreementRate: number;
  passed: boolean;
  raisedK?: number;
  raisedAgreementRate?: number;
}

/**
 * Go/No-Go Check: runs the same candidate N times (default 20) and checks
 * whether the verdict is identical >= 95% of the time.
 */
export async function runGateDeterminismCheck(
  runner: AgentRunner,
  liveState: AgentState,
  diff: Diff,
  runs = 20,
  k = 3,
  tolerance = 0,
  suiteSize = 6,
): Promise<DeterminismReport> {
  const keys: string[] = [];
  for (let i = 0; i < runs; i++) {
    const v = await evaluatePromotionGate(runner, liveState, diff, { k, tolerance, suiteSize });
    keys.push(`${v.promoted}|${v.reasonCode ?? 'PROMOTED'}|${v.regressedTasks.join(',')}`);
  }

  const counts = new Map<string, number>();
  for (const key of keys) {
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const identicalCount = Math.max(...counts.values());
  const agreementRate = Number((identicalCount / runs).toFixed(4));
  const passed = agreementRate >= 0.95;

  if (!passed) {
    const raisedK = k + 2;
    const retryKeys: string[] = [];
    for (let i = 0; i < runs; i++) {
      const v = await evaluatePromotionGate(runner, liveState, diff, {
        k: raisedK,
        tolerance,
        suiteSize,
      });
      retryKeys.push(`${v.promoted}|${v.reasonCode ?? 'PROMOTED'}|${v.regressedTasks.join(',')}`);
    }
    const retryCounts = new Map<string, number>();
    for (const key of retryKeys) {
      retryCounts.set(key, (retryCounts.get(key) ?? 0) + 1);
    }
    const raisedIdentical = Math.max(...retryCounts.values());
    const raisedAgreementRate = Number((raisedIdentical / runs).toFixed(4));
    return {
      runs,
      k,
      identicalCount,
      agreementRate,
      passed: raisedAgreementRate >= 0.95,
      raisedK,
      raisedAgreementRate,
    };
  }

  return {
    runs,
    k,
    identicalCount,
    agreementRate,
    passed,
  };
}
