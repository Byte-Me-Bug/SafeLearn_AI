import type { AgentState, Diff } from './contracts';
import { cloneAgentState } from './agent';

/**
 * Deep-clones live agent state and applies candidate diffs strictly in isolation.
 * Live memory and instructions are never mutated by ShadowAgent.
 */
export class ShadowAgent {
  private shadowState: AgentState;

  constructor(liveState: AgentState) {
    this.shadowState = cloneAgentState(liveState);
  }

  getState(): AgentState {
    return cloneAgentState(this.shadowState);
  }

  apply(diff: Diff): AgentState {
    if (diff.target === 'memory') {
      const key = diff.key ?? 'note';
      if (diff.op === 'delete') {
        delete this.shadowState.memory[key];
      } else if (diff.op === 'append') {
        const existing = this.shadowState.memory[key];
        this.shadowState.memory[key] = existing ? `${existing}; ${diff.payload}` : diff.payload;
      } else {
        this.shadowState.memory[key] = diff.payload;
      }
    } else if (diff.target === 'instruction') {
      if (diff.op === 'delete') {
        this.shadowState.instructions = this.shadowState.instructions.filter(
          (line) => !line.toLowerCase().includes(diff.payload.toLowerCase()),
        );
      } else if (diff.op === 'replace') {
        this.shadowState.instructions = [diff.payload];
      } else {
        if (!this.shadowState.instructions.includes(diff.payload)) {
          this.shadowState.instructions.push(diff.payload);
        }
      }
    }
    return this.getState();
  }
}

export function applyDiffToState(state: AgentState, diff: Diff): AgentState {
  const shadow = new ShadowAgent(state);
  return shadow.apply(diff);
}
