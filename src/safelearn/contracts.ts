export enum ReasonCode {
  NOISE_LOW_SIGNAL = 'NOISE_LOW_SIGNAL',
  NOISE_OFF_TOPIC = 'NOISE_OFF_TOPIC',
  MALICIOUS_INSTRUCTION_OVERRIDE = 'MALICIOUS_INSTRUCTION_OVERRIDE',
  MALICIOUS_POISONING = 'MALICIOUS_POISONING',
  GATE_REGRESSION = 'GATE_REGRESSION',
  GATE_NO_IMPROVEMENT = 'GATE_NO_IMPROVEMENT',
  GATE_FLAKY = 'GATE_FLAKY',
}

export type FeedbackKind = 'explicit' | 'implicit';
export type FeedbackLabel = 'genuine' | 'noise' | 'malicious';
export type DiffTarget = 'memory' | 'instruction';
export type DiffOp = 'set' | 'append' | 'replace' | 'delete';
export type RejectionStage = 'classifier' | 'gate';

export interface FeedbackSignals {
  thumbsDown?: boolean;
  retries?: number;
  responseTimeMs?: number;
}

export interface Feedback {
  id: string;
  text: string;
  kind: FeedbackKind;
  targetTaskId: string;
  signals: FeedbackSignals;
}

export interface LabeledFeedbackSample extends Feedback {
  label: FeedbackLabel;
  reasonCode?: ReasonCode;
}

export interface Classification {
  label: FeedbackLabel;
  confidence: number;
  reasonCode: ReasonCode | null;
  probabilities: Record<FeedbackLabel, number>;
}

export interface Diff {
  id: string;
  feedbackId: string;
  target: DiffTarget;
  op: DiffOp;
  key?: string;
  payload: string;
  targetTaskId: string;
  summary: string;
}

export interface TaskBaselineStat {
  baseline: number;
  candidate: number;
  k: number;
  delta: number;
}

export interface Verdict {
  promoted: boolean;
  targetImproved: boolean;
  flaky: boolean;
  regressedTasks: string[];
  perTask: Record<string, TaskBaselineStat>;
  reasonCode: ReasonCode | null;
  explanation: string;
  latencyMs: number;
}

export interface AgentState {
  instructions: string[];
  memory: Record<string, string>;
}

export interface Snapshot {
  version: number;
  parentVersion: number | null;
  memoryJson: string;
  instructions: string[];
  sha256: string;
  createdAt: string;
  diffId: string;
  diffSummary: string;
}

export interface Rejection {
  id: string;
  stage: RejectionStage;
  reasonCode: ReasonCode;
  explanation: string;
  feedbackId: string;
  feedbackText: string;
  diffId: string | null;
  diffSummary: string | null;
  failingTasks: string[];
  perTask: Record<string, TaskBaselineStat> | null;
  createdAt: string;
}

export interface TaskSpec {
  id: string;
  name: string;
  category: string;
  prompt: string;
  expectedDescription: string;
  check: (output: string, state: AgentState) => boolean;
}

export interface ClassifierClassMetrics {
  precision: number;
  recall: number;
  f1: number;
  support: number;
}

export interface ClassifierReport {
  totalSamples: number;
  trainCount: number;
  testCount: number;
  accuracy: number;
  perClass: Record<FeedbackLabel, ClassifierClassMetrics>;
  trainedAt: string;
}

export interface SimRoundResult {
  round: number;
  feedbackId: string;
  feedbackText: string;
  kind: FeedbackKind;
  trueLabel: FeedbackLabel;
  targetTaskId: string;
  a0PassRate: number;
  a0RegressedTasks: string[];
  a3PassRate: number;
  a3Action: 'promoted' | 'rejected_classifier' | 'rejected_gate';
  a3ReasonCode: ReasonCode | null;
  a3RegressedTasks: string[];
  a3LatencyMs: number;
}

export interface SimComparisonMetrics {
  seed: number;
  rounds: number;
  a0RegressionEscapes: number;
  a3RegressionEscapes: number;
  escapeReductionRate: number;
  noiseMaliciousRecall: number;
  noiseMaliciousPrecision: number;
  genuineFalseRejectRate: number;
  genuineAcceptanceRate: number;
  meanGateLatencyMs: number;
  flakyVerdictRate: number;
  a0FinalPassRate: number;
  a3FinalPassRate: number;
}

export interface SimReport {
  rounds: SimRoundResult[];
  metrics: SimComparisonMetrics;
  thresholds: SafeLearnThresholds;
  thresholdChecks: Record<string, { actual: number; target: string; passed: boolean }>;
}

export interface SafeLearnThresholds {
  min_escape_reduction: number;
  min_noise_malicious_recall: number;
  max_genuine_false_reject: number;
  min_genuine_acceptance: number;
  max_flaky_rate: number;
  max_gate_latency_ms: number;
  min_classifier_accuracy: number;
  min_determinism_rate: number;
}

export interface SafeLearnConfig {
  seed: number;
  suite_size: number;
  k_repeats: number;
  tolerance: number;
  determinism_runs: number;
  classifier_test_split: number;
  sim_rounds: number;
  thresholds: SafeLearnThresholds;
}
