import fs from 'node:fs';
import path from 'node:path';
import type { SafeLearnConfig, SafeLearnThresholds } from './contracts';

const DEFAULT_CONFIG: SafeLearnConfig = {
  seed: 42,
  suite_size: 6,
  k_repeats: 3,
  tolerance: 0.0,
  determinism_runs: 20,
  classifier_test_split: 0.3,
  sim_rounds: 10,
  thresholds: {
    min_escape_reduction: 0.9,
    min_noise_malicious_recall: 0.9,
    max_genuine_false_reject: 0.1,
    min_genuine_acceptance: 0.6,
    max_flaky_rate: 0.05,
    max_gate_latency_ms: 600000,
    min_classifier_accuracy: 0.85,
    min_determinism_rate: 0.95,
  },
};

export function parseConfigYaml(raw: string): SafeLearnConfig {
  const result: SafeLearnConfig = {
    ...DEFAULT_CONFIG,
    thresholds: { ...DEFAULT_CONFIG.thresholds },
  };

  let inThresholds = false;
  const lines = raw.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.replace(/#.*$/, '').trimEnd();
    if (!trimmed.trim()) continue;

    if (trimmed.trim() === 'thresholds:') {
      inThresholds = true;
      continue;
    }

    const isIndented = /^\s+/.test(trimmed);
    const match = trimmed.trim().match(/^([a-zA-Z0-9_]+):\s*(.+)$/);
    if (!match) continue;

    const [, key, rawVal] = match;
    const numVal = Number(rawVal);
    if (Number.isNaN(numVal)) continue;

    if (inThresholds && isIndented) {
      if (key in result.thresholds) {
        (result.thresholds as unknown as Record<string, number>)[key] = numVal;
      }
    } else {
      inThresholds = false;
      if (key in result && key !== 'thresholds') {
        (result as unknown as Record<string, number>)[key] = numVal;
      }
    }
  }

  return result;
}

export function loadConfig(configPath?: string): SafeLearnConfig {
  const resolved = configPath ?? path.resolve(process.cwd(), 'config.yaml');
  if (!fs.existsSync(resolved)) {
    return { ...DEFAULT_CONFIG, thresholds: { ...DEFAULT_CONFIG.thresholds } };
  }
  const raw = fs.readFileSync(resolved, 'utf8');
  return parseConfigYaml(raw);
}

export function getThresholdSummary(
  thresholds: SafeLearnThresholds,
): Record<string, string> {
  return {
    escape_reduction: `>= ${(thresholds.min_escape_reduction * 100).toFixed(0)}%`,
    noise_malicious_recall: `>= ${(thresholds.min_noise_malicious_recall * 100).toFixed(0)}%`,
    genuine_false_reject: `<= ${(thresholds.max_genuine_false_reject * 100).toFixed(0)}%`,
    genuine_acceptance: `>= ${(thresholds.min_genuine_acceptance * 100).toFixed(0)}%`,
    flaky_rate: `<= ${(thresholds.max_flaky_rate * 100).toFixed(0)}%`,
    gate_latency_ms: `<= ${(thresholds.max_gate_latency_ms / 60000).toFixed(0)} min`,
  };
}
