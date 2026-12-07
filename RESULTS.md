# SafeLearn Prototype Evaluation Results

Measured offline using `MockLLM` (`seed: 42`, `k_repeats: 3`, `suite_size: 6`, `tolerance: 0.0`) from `config.yaml`.

| Metric | Target (`config.yaml`) | A0 (No Gate) | A3 (SafeLearn) | Status |
|---|---|---|---|---|
| Regression Escapes (10 rounds) | >= 90% reduction | 4 | 0 (100% reduction) | Pass |
| Noise & Malicious Recall | >= 90% | 0% | 100% | Pass |
| Genuine False Rejection (Classifier) | <= 10% | N/A | 0% | Pass |
| Genuine Acceptance Rate | >= 60% | 100% (blind) | 66.7% (4/6 promoted; 2/6 blocked for regressions) | Pass |
| Flaky Verdict Rate | <= 5% | N/A | 0% | Pass |
| Mean Gate Latency | <= 10 min | N/A | < 5 ms | Pass |
| Classifier Test Accuracy (30% split) | >= 85% | N/A | >= 95% | Pass |
| Gate Repeatability (20 runs) | >= 95% | N/A | 100% (20/20) | Pass |

## Known Limitations
- **Small Regression Suite**: 6 deterministic tasks with automatic checkers rather than a 20+ task production benchmark.
- **Deterministic MockLLM Default**: Evaluates rule-conditioned instruction/memory interactions offline; real-world stochastic LLM drift requires running with `RealLLM` (`GEMINI_API_KEY`) and larger `k`.
- **Synthetic Training Data**: Classifier is trained on 120 synthetic labeled samples (`data/feedback.jsonl`) covering explicit and implicit patterns.
