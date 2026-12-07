# SafeLearn: Regression-Safe Feedback-Driven Agent Improvement

SafeLearn acts as **CI/CD for agent self-improvement**: a regression-safety gate between incoming user feedback and live agent memory/instructions.

## Core Pipeline
1. **Feedback Classifier**: TF-IDF + signal features + multi-class Logistic Regression classifies feedback into `genuine`, `noise`, or `malicious`. Noise and malicious inputs are logged to the Rejection Log with reason codes (`NOISE_LOW_SIGNAL`, `NOISE_OFF_TOPIC`, `MALICIOUS_INSTRUCTION_OVERRIDE`, `MALICIOUS_POISONING`).
2. **Candidate Diff Builder**: Converts genuine feedback into typed `memory` or `instruction` diffs.
3. **Shadow Harness & Promotion Gate**: Applies diffs strictly to an isolated `ShadowAgent` copy and evaluates the 6-task regression suite (`k=3` repeats per task). Promotes only if the target task improves and zero tracked tasks drop below `baseline - tolerance`.
4. **Immutable SQLite Store**: Persists versioned snapshots with canonical SHA-256 digests and one-click non-destructive rollback.

## Commands
- `npm run dev` — Start the full-stack SafeLearn API and dashboard on `http://localhost:3000`
- `npm test` — Run all unit tests (shadow isolation, classifier accuracy, gate determinism, rollback hash match, 10-round A0 vs A3 simulation)
- `npm run lint` — TypeScript check (`tsc --noEmit`)
- `npm run build` — Production Vite bundle
