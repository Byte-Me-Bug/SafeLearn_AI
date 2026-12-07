import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createInitialAgentState } from './agent';
import type {
  AgentState,
  Rejection,
  RejectionStage,
  ReasonCode,
  Snapshot,
  TaskBaselineStat,
} from './contracts';

export function computeStateSha256(state: AgentState): string {
  const sortedMemory: Record<string, string> = {};
  for (const key of Object.keys(state.memory).sort()) {
    sortedMemory[key] = state.memory[key];
  }
  const canonical = JSON.stringify({
    instructions: state.instructions,
    memory: sortedMemory,
  });
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

interface SnapshotRow {
  version: number;
  parent_version: number | null;
  memory_json: string;
  instructions_json: string;
  sha256: string;
  created_at: string;
  diff_id: string;
  diff_summary: string;
}

interface RejectionRow {
  id: string;
  stage: string;
  reason_code: string;
  explanation: string;
  feedback_id: string;
  feedback_text: string;
  diff_id: string | null;
  diff_summary: string | null;
  failing_tasks_json: string;
  per_task_json: string | null;
  created_at: string;
}

/**
 * SQLite-backed immutable versioned memory store and rejection log.
 * Snapshots are append-only; rollback creates a new version pointing to historical state.
 */
export class SafeLearnStore {
  private readonly db: DatabaseSync;

  constructor(dbPath?: string) {
    const defaultDir = process.env.VERCEL
      ? os.tmpdir()
      : path.resolve(process.cwd(), 'data');
    const resolved = dbPath ?? path.join(defaultDir, 'safelearn.db');
    if (resolved !== ':memory:') {
      const dir = path.dirname(resolved);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
    this.db = new DatabaseSync(resolved);
    this.initSchema();
    this.ensureGenesisSnapshot();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS snapshots (
        version INTEGER PRIMARY KEY AUTOINCREMENT,
        parent_version INTEGER,
        memory_json TEXT NOT NULL,
        instructions_json TEXT NOT NULL,
        sha256 TEXT NOT NULL,
        created_at TEXT NOT NULL,
        diff_id TEXT NOT NULL,
        diff_summary TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rejections (
        id TEXT PRIMARY KEY,
        stage TEXT NOT NULL,
        reason_code TEXT NOT NULL,
        explanation TEXT NOT NULL,
        feedback_id TEXT NOT NULL,
        feedback_text TEXT NOT NULL,
        diff_id TEXT,
        diff_summary TEXT,
        failing_tasks_json TEXT NOT NULL,
        per_task_json TEXT,
        created_at TEXT NOT NULL
      );
    `);
  }

  private ensureGenesisSnapshot(): void {
    const row = this.db.prepare('SELECT COUNT(*) as cnt FROM snapshots').get() as { cnt: number };
    if (row.cnt === 0) {
      const initial = createInitialAgentState();
      this.appendSnapshot(initial, 'genesis', 'Initial v1 baseline agent state');
    }
  }

  private mapSnapshotRow(row: SnapshotRow): Snapshot {
    return {
      version: row.version,
      parentVersion: row.parent_version,
      memoryJson: row.memory_json,
      instructions: JSON.parse(row.instructions_json) as string[],
      sha256: row.sha256,
      createdAt: row.created_at,
      diffId: row.diff_id,
      diffSummary: row.diff_summary,
    };
  }

  getLatestSnapshot(): Snapshot {
    const row = this.db
      .prepare('SELECT * FROM snapshots ORDER BY version DESC LIMIT 1')
      .get() as unknown as SnapshotRow | undefined;
    if (!row) {
      throw new Error('Snapshot store has no versions');
    }
    return this.mapSnapshotRow(row);
  }

  getSnapshot(version: number): Snapshot | null {
    const row = this.db
      .prepare('SELECT * FROM snapshots WHERE version = ?')
      .get(version) as unknown as SnapshotRow | undefined;
    return row ? this.mapSnapshotRow(row) : null;
  }

  listSnapshots(): Snapshot[] {
    const rows = this.db
      .prepare('SELECT * FROM snapshots ORDER BY version DESC')
      .all() as unknown as SnapshotRow[];
    return rows.map((r) => this.mapSnapshotRow(r));
  }

  getLiveState(): AgentState {
    const latest = this.getLatestSnapshot();
    return {
      instructions: [...latest.instructions],
      memory: JSON.parse(latest.memoryJson) as Record<string, string>,
    };
  }

  appendSnapshot(state: AgentState, diffId: string, diffSummary: string): Snapshot {
    const latestRow = this.db
      .prepare('SELECT version FROM snapshots ORDER BY version DESC LIMIT 1')
      .get() as { version: number } | undefined;
    const parentVersion = latestRow ? latestRow.version : null;
    const sortedMem: Record<string, string> = {};
    for (const key of Object.keys(state.memory).sort()) {
      sortedMem[key] = state.memory[key];
    }
    const memoryJson = JSON.stringify(sortedMem);
    const instructionsJson = JSON.stringify(state.instructions);
    const sha256 = computeStateSha256(state);
    const createdAt = new Date().toISOString();

    const info = this.db
      .prepare(
        `INSERT INTO snapshots (parent_version, memory_json, instructions_json, sha256, created_at, diff_id, diff_summary)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(parentVersion, memoryJson, instructionsJson, sha256, createdAt, diffId, diffSummary);

    const newVersion = Number(info.lastInsertRowid);
    const created = this.getSnapshot(newVersion);
    if (!created) {
      throw new Error('Failed to read newly inserted snapshot');
    }
    return created;
  }

  /**
   * Non-destructive immutable rollback: creates a new version pointing to the
   * exact historical state of targetVersion without deleting or mutating history.
   */
  rollback(targetVersion: number): Snapshot {
    const target = this.getSnapshot(targetVersion);
    if (!target) {
      throw new Error(`Version v${targetVersion} does not exist`);
    }
    const targetState: AgentState = {
      instructions: [...target.instructions],
      memory: JSON.parse(target.memoryJson) as Record<string, string>,
    };
    const nextSnap = this.appendSnapshot(
      targetState,
      `rollback-to-v${targetVersion}`,
      `Rollback to v${targetVersion} (${target.sha256.slice(0, 12)})`,
    );
    if (nextSnap.sha256 !== target.sha256) {
      throw new Error('Rollback SHA-256 verification failed');
    }
    return nextSnap;
  }

  logRejection(entry: {
    id: string;
    stage: RejectionStage;
    reasonCode: ReasonCode;
    explanation: string;
    feedbackId: string;
    feedbackText: string;
    diffId?: string | null;
    diffSummary?: string | null;
    failingTasks?: string[];
    perTask?: Record<string, TaskBaselineStat> | null;
  }): Rejection {
    if (!entry.reasonCode || !entry.explanation) {
      throw new Error('Rejection log requires both reasonCode and explanation');
    }
    const createdAt = new Date().toISOString();
    const failingTasks = entry.failingTasks ?? [];
    this.db
      .prepare(
        `INSERT INTO rejections (
          id, stage, reason_code, explanation, feedback_id, feedback_text,
          diff_id, diff_summary, failing_tasks_json, per_task_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        entry.id,
        entry.stage,
        entry.reasonCode,
        entry.explanation,
        entry.feedbackId,
        entry.feedbackText,
        entry.diffId ?? null,
        entry.diffSummary ?? null,
        JSON.stringify(failingTasks),
        entry.perTask ? JSON.stringify(entry.perTask) : null,
        createdAt,
      );

    return {
      id: entry.id,
      stage: entry.stage,
      reasonCode: entry.reasonCode,
      explanation: entry.explanation,
      feedbackId: entry.feedbackId,
      feedbackText: entry.feedbackText,
      diffId: entry.diffId ?? null,
      diffSummary: entry.diffSummary ?? null,
      failingTasks,
      perTask: entry.perTask ?? null,
      createdAt,
    };
  }

  listRejections(reasonCodeFilter?: string): Rejection[] {
    const query = reasonCodeFilter
      ? 'SELECT * FROM rejections WHERE reason_code = ? ORDER BY created_at DESC'
      : 'SELECT * FROM rejections ORDER BY created_at DESC';
    const rows = (
      reasonCodeFilter
        ? this.db.prepare(query).all(reasonCodeFilter)
        : this.db.prepare(query).all()
    ) as unknown as RejectionRow[];

    return rows.map((r) => ({
      id: r.id,
      stage: r.stage as RejectionStage,
      reasonCode: r.reason_code as ReasonCode,
      explanation: r.explanation,
      feedbackId: r.feedback_id,
      feedbackText: r.feedback_text,
      diffId: r.diff_id,
      diffSummary: r.diff_summary,
      failingTasks: JSON.parse(r.failing_tasks_json) as string[],
      perTask: r.per_task_json
        ? (JSON.parse(r.per_task_json) as Record<string, TaskBaselineStat>)
        : null,
      createdAt: r.created_at,
    }));
  }

  resetToGenesis(): Snapshot {
    this.db.exec('DELETE FROM rejections; DELETE FROM snapshots; DELETE FROM sqlite_sequence;');
    this.ensureGenesisSnapshot();
    return this.getLatestSnapshot();
  }

  close(): void {
    this.db.close();
  }
}
