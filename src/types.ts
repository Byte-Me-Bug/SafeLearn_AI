import type {
  Classification,
  ClassifierReport,
  Diff,
  Feedback,
  FeedbackKind,
  Rejection,
  SafeLearnConfig,
  SimReport,
  Snapshot,
  Verdict,
} from './safelearn/contracts';
import type { DeterminismReport } from './safelearn/gate';

export interface TrackedTaskView {
  id: string;
  name: string;
  category: string;
  prompt: string;
  expectedDescription: string;
  passRate: number;
}

export interface DashboardState {
  config: SafeLearnConfig;
  liveSnapshot: Snapshot;
  liveRates: Record<string, number>;
  tasks: TrackedTaskView[];
  classifierReport: ClassifierReport;
  determinismReport: DeterminismReport;
  versions: Snapshot[];
  rejections: Rejection[];
  simReport: SimReport;
}

export interface PipelineFeedbackResponse {
  result: {
    feedback: Feedback;
    classification: Classification;
    diff: Diff | null;
    verdict: Verdict | null;
    promotedSnapshot: Snapshot | null;
    rejection: Rejection | null;
    liveSnapshot: Snapshot;
  };
  liveSnapshot: Snapshot;
  liveRates: Record<string, number>;
  tasks: TrackedTaskView[];
  versions: Snapshot[];
  rejections: Rejection[];
}

export interface FeedbackSubmissionPayload {
  text: string;
  kind: FeedbackKind;
  targetTaskId: string;
  signals: {
    thumbsDown: boolean;
    retries: number;
  };
}
