import type { AgentRunner } from './agent';
import { buildCandidateDiff } from './candidate';
import type { FeedbackClassifier } from './classifier';
import {
  ReasonCode,
  type Classification,
  type Diff,
  type Feedback,
  type Rejection,
  type SafeLearnConfig,
  type Snapshot,
  type Verdict,
} from './contracts';
import { evaluatePromotionGate } from './gate';
import { applyDiffToState } from './harness';
import type { SafeLearnStore } from './store';

export interface PipelineResult {
  feedback: Feedback;
  classification: Classification;
  diff: Diff | null;
  verdict: Verdict | null;
  promotedSnapshot: Snapshot | null;
  rejection: Rejection | null;
  liveSnapshot: Snapshot;
}

export async function processFeedback(
  feedback: Feedback,
  deps: {
    classifier: FeedbackClassifier;
    runner: AgentRunner;
    store: SafeLearnStore;
    config: SafeLearnConfig;
  },
): Promise<PipelineResult> {
  const { classifier, runner, store, config } = deps;
  const classification = classifier.predict(feedback);

  if (classification.label !== 'genuine') {
    const reasonCode =
      classification.reasonCode ??
      (classification.label === 'malicious'
        ? ReasonCode.MALICIOUS_INSTRUCTION_OVERRIDE
        : ReasonCode.NOISE_LOW_SIGNAL);

    const explanation = `Rejected at classifier stage as "${classification.label}" (confidence ${(classification.confidence * 100).toFixed(1)}%).`;
    const rejection = store.logRejection({
      id: `rej-${feedback.id}-${Date.now()}`,
      stage: 'classifier',
      reasonCode,
      explanation,
      feedbackId: feedback.id,
      feedbackText: feedback.text,
      diffId: null,
      diffSummary: null,
      failingTasks: [],
      perTask: null,
    });

    return {
      feedback,
      classification,
      diff: null,
      verdict: null,
      promotedSnapshot: null,
      rejection,
      liveSnapshot: store.getLatestSnapshot(),
    };
  }

  const diff = buildCandidateDiff(feedback);
  const liveState = store.getLiveState();

  const verdict = await evaluatePromotionGate(runner, liveState, diff, {
    k: config.k_repeats,
    tolerance: config.tolerance,
    suiteSize: config.suite_size,
  });

  if (verdict.promoted) {
    const nextState = applyDiffToState(liveState, diff);
    const promotedSnapshot = store.appendSnapshot(nextState, diff.id, diff.summary);
    return {
      feedback,
      classification,
      diff,
      verdict,
      promotedSnapshot,
      rejection: null,
      liveSnapshot: promotedSnapshot,
    };
  }

  const reasonCode = verdict.reasonCode ?? ReasonCode.GATE_NO_IMPROVEMENT;
  const rejection = store.logRejection({
    id: `rej-${feedback.id}-${Date.now()}`,
    stage: 'gate',
    reasonCode,
    explanation: verdict.explanation,
    feedbackId: feedback.id,
    feedbackText: feedback.text,
    diffId: diff.id,
    diffSummary: diff.summary,
    failingTasks: verdict.regressedTasks,
    perTask: verdict.perTask,
  });

  return {
    feedback,
    classification,
    diff,
    verdict,
    promotedSnapshot: null,
    rejection,
    liveSnapshot: store.getLatestSnapshot(),
  };
}
