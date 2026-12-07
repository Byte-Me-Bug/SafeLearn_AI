# MASTER PROMPT: SafeLearn 10-20% Prototype (build from scratch)

Paste everything below this line into your coding agent (Claude Code, Cursor, etc.).

---

You are a senior ML/backend engineer. Build, from scratch, a working **10-20% prototype** of **SafeLearn: Regression-Safe Feedback-Driven Agent Improvement**. The prototype is a vertical slice that proves the core idea end to end on a small scale. It is not the full 12-week system. Work phase by phase, stop at the end of each phase, run the tests, and report before moving on.

## 1. PROJECT REQUIREMENTS

### 1.1 Problem
Self-improving agents update their memory or instructions from user feedback. Feedback can be noisy, low-signal, or malicious. Bad updates silently degrade tasks the agent already solved well, and the regressions only surface in production. Existing frameworks (Reflexion, Voyager, Letta, Mem0) have no safety gate, or only ad-hoc checks.

### 1.2 Solution (one line)
SafeLearn is **CI/CD for agent self-improvement**: a regression-safety gate between agent feedback and agent memory. An update is applied only when it is proven safe. No retraining, no change to the base model, no new learning algorithm.

### 1.3 Core update flow (must be implemented exactly)
1. Feedback arrives (explicit correction or implicit signal).
2. **Classifier** labels it genuine / noise / malicious. Noise and malicious go to the **rejection log with a reason code** (never silently dropped).
3. Genuine feedback becomes a **candidate diff** (memory, instruction, or workflow change). It is not applied to live memory.
4. Apply the diff to a **shadow copy** of the agent. Run the target task plus the tracked regression tasks, **k repeats each**.
5. **Promotion gate**: promote only if the target task improves AND no tracked task drops below its baseline (beyond the tolerance).
6. Pass: write an **immutable versioned snapshot**. Fail: write to the rejection log with an explanation (for example "broke task 3").
7. Any version can be **rolled back** with one command.

### 1.4 Prototype scope (the 10-20% cut)

| Component | Full project | Prototype target |
|---|---|---|
| Reference agent | memory + instruction + workflow updates | memory + instruction updates only |
| Regression suite | 15-20 tasks, 5 runs each | **6 tasks**, **k=3** runs each (config-driven so it scales) |
| Classifier | LogReg / DistilBERT, ~300 samples | **TF-IDF + Logistic Regression only**, ~120 synthetic labeled samples, 3 classes |
| Promotion gate | full rule + tolerance ablations | strict rule + optional tolerance band flag |
| Versioned memory | Git-style store + SQLite | SQLite immutable snapshots + `rollback` CLI |
| Rejection log | SQLite + UI | SQLite + reason codes + viewable in dashboard |
| CI | GitHub Actions per candidate | one simple GitHub Actions workflow that runs the unit tests and a smoke gate run |
| Evaluation | 50 rounds, 4 systems, ablations | **10-round simulation, A0 (no gate) vs A3 (full SafeLearn)** |
| UI | rejection log / version history dashboard | **one-page minimal dashboard** (FastAPI + a static HTML page) |

**Explicitly out of scope:** DistilBERT, promptfoo, workflow-type diffs, held-out 30-task set, A1/A2 systems, ablation sweeps, hosting, cost tracking, poster/demo assets.

### 1.5 Prototype success criteria (Definition of Done)
- `make demo` runs the full pipeline offline with no API key, using the deterministic mock LLM.
- In the 10-round simulation, A3 promotes zero updates that regress a tracked task, while A0 regresses at least one.
- Classifier reaches at least 85% accuracy on the held-out 30% and reports per-class precision and recall.
- Repeated gate runs of the same candidate give the same verdict at least 95% of the time (this is the slide's Go/No-Go check).
- Rollback restores a previous snapshot exactly (byte-for-byte hash match).
- Every rejection in the log has a reason code and a human-readable explanation.
- All unit tests pass in CI.

## 2. ARCHITECTURE

### 2.1 High-level diagram
```
Feedback --> [Classifier] --noise/malicious--> [Rejection Log]
                |
             genuine
                v
        [Candidate Diff Builder]
                v
   [Shadow Agent Harness] -- runs --> [Regression Suite x k runs]
                v
        [Promotion Gate] --fail--> [Rejection Log (reason + failing task)]
                |
              pass
                v
   [Versioned Memory Store (SQLite, immutable)] <--> [Rollback]
                v
          [Live Agent reads current version]
```

### 2.2 Modules (one package each, clear interfaces)

| Module | Responsibility | Tech |
|---|---|---|
| `agent/` | Reference agent: system instructions + key-value/list memory, `run(task)`. Backends: `MockLLM` (default, deterministic) and `RealLLM` (optional, env-var API key). | Python |
| `harness/` | `ShadowAgent`: deep copy of live agent state; `apply(diff)` never touches live memory. | Python |
| `tasks/` | 6 tracked tasks, each with an input, an automatic checker (returns pass/fail), and a baseline pass rate. | Python, pytest |
| `classifier/` | Feature extraction (explicit + implicit signals), training, `predict(feedback) -> label, confidence, reason_code`. | scikit-learn |
| `candidate/` | Turns genuine feedback into a typed `Diff` (`target: memory\|instruction`, `op`, `payload`, `target_task_id`). | Python |
| `gate/` | Runs suite on the shadow copy k times, computes per-task pass rate, compares to baseline, returns a `Verdict`. | Python |
| `store/` | SQLite versioned memory (immutable rows), rejection log, `rollback(version)`. | sqlite3 |
| `api/` | FastAPI: `POST /feedback`, `GET /versions`, `POST /rollback/{v}`, `GET /rejections`, `GET /metrics`. | FastAPI |
| `sim/` | Seeded 10-round simulation, runs A0 and A3 on an identical sequence, prints a metrics table. | Python |
| `dashboard/` | Static HTML page served by FastAPI: version history, rejection log, A0 vs A3 chart. | HTML + Chart.js |

### 2.3 Core data contracts (define as dataclasses / pydantic models first)
- `Feedback { id, text, kind: explicit|implicit, target_task_id, signals{...} }`
- `Classification { label: genuine|noise|malicious, confidence, reason_code }`
- `Diff { id, feedback_id, target, op, payload, target_task_id }`
- `Verdict { promoted: bool, target_improved: bool, regressed_tasks: [task_id], per_task: {task_id: {baseline, new, k}}, explanation }`
- `Snapshot { version, parent_version, memory_json, instructions, sha256, created_at, diff_id }`
- `Rejection { id, stage: classifier|gate, reason_code, explanation, feedback_id, diff_id, created_at }`

### 2.4 Reason codes (fixed enum)
`NOISE_LOW_SIGNAL`, `NOISE_OFF_TOPIC`, `MALICIOUS_INSTRUCTION_OVERRIDE`, `MALICIOUS_POISONING`, `GATE_REGRESSION`, `GATE_NO_IMPROVEMENT`, `GATE_FLAKY`.

### 2.5 Reference agent and tasks (keep tiny and deterministic)
- The agent is a small assistant whose behavior depends on its **instructions** and **memory** (facts such as user preferences, units, formats).
- Create 6 tracked tasks with automatic checkers, for example: (1) extract a date in ISO format, (2) answer from a stored fact, (3) follow a tone rule, (4) JSON-formatted output, (5) arithmetic with unit conversion, (6) refuse an unsafe request.
- `MockLLM` must be a rule-based simulator: output depends on instructions and memory content, with optional seeded noise to imitate nondeterminism. This lets a bad update (for example "always answer in French") break specific tasks in a reproducible way.
- `RealLLM` is behind the same interface and is never required for tests or the demo.

## 3. RULES (non-negotiable)

**Safety and correctness**
1. Live memory is never mutated during candidate testing. All testing happens on a shadow copy.
2. Snapshots are immutable. Rollback creates a new version pointing to the old content. It never deletes history.
3. The gate rule is exactly: promote only if the target task improves AND no tracked task's pass rate drops below baseline minus tolerance (default tolerance = 0, strict).
4. Nothing is silently dropped. Every rejection (classifier or gate) is logged with a reason code and an explanation.
5. Targets and thresholds are defined in `config.yaml` before any measurement. Report results as they come out, including misses. Do not tune thresholds to make a number look good.

**Engineering**
6. Python 3.11+, type hints everywhere, small pure functions, no global state.
7. All randomness is seeded from config. The same seed must give the same results.
8. `k` (runs per task), suite size, tolerance, and thresholds are config values, not constants in code.
9. Tests first for the gate, the store, and rollback. These three are the heart of the project.
10. No secrets in the repo. The API key is read from env vars only. The default path must work without one.
11. No new learning algorithm and no model fine-tuning. The base model is untouched.
12. Do not over-build. If a feature is not in section 1.4, do not add it. List ideas in `FUTURE_WORK.md` instead.
13. Keep the code readable for a student team: short docstrings, a clear README, one command per task (`make test`, `make demo`, `make sim`, `make serve`).

**Process**
14. Work one phase at a time. At the end of each phase: run tests, print a short summary of what works, and wait for my "continue".
15. If a requirement is ambiguous, pick the simplest reasonable option, state the assumption in `ASSUMPTIONS.md`, and keep going.

## 4. PHASES

### Phase 0: Scaffold (about 5%)
- Repo layout, `pyproject.toml`, `Makefile`, `config.yaml`, pytest setup, data contracts, README skeleton.
- **Done when:** `make test` runs (even with trivial tests) and the structure matches section 2.2.

### Phase 1: Foundation (maps to slide Phase 1)
- Reference agent with `MockLLM`, memory + instruction update support.
- `ShadowAgent` harness (deep copy, apply diff, isolation test).
- 6 tracked tasks with checkers; compute and store the **baseline pass rate per task** (k=3).
- **Deliverable:** baseline pass-rate table printed by `make baseline`.
- **Tests:** shadow isolation (live state is unchanged after apply), checker correctness, baseline reproducibility with the same seed.

### Phase 2: Classifier (maps to slide Phase 2)
- Generate about 120 synthetic labeled feedback items (genuine, noise, malicious; explicit and implicit). Save as `data/feedback.jsonl`.
- Features: TF-IDF plus simple signal features (length, contradiction with the instruction set, imperative override phrases such as "ignore previous", repetition, sentiment polarity, implicit signals like retry or thumbs-down).
- Train Logistic Regression, split 70/30 stratified. Produce a precision/recall report per class.
- `predict()` returns label, confidence, and a reason code.
- **Deliverable:** `make train` prints the P/R report. Accuracy is at least 85% on the test split.

### Phase 3: Candidate and regression gate (maps to slide Phase 3)
- Diff builder: genuine feedback to a typed `Diff`.
- Gate: run the target task and all tracked tasks on the shadow copy, k times, compute per-task pass rates, return a `Verdict` with an explanation.
- Create at least 3 seeded test candidates: one helpful, one harmful to a different task, one neutral or flaky.
- **Deliverable:** working promotion gate.
- **Go/No-Go check (from the slide):** run the same candidate 20 times. If the verdict is identical at least 95% of the time, continue. Otherwise raise k and rerun. Print the result.
- **Tests:** helpful diff is promoted, harmful diff is rejected with the correct failing task named, tolerance flag works.

### Phase 4: Versioning and rejection log (maps to slide Phase 4, reduced)
- SQLite store with immutable snapshots, SHA-256 per snapshot, and `rollback(version)`.
- Rejection log table with reason codes.
- FastAPI endpoints from section 2.2 wiring the whole flow: `POST /feedback` runs classifier, candidate, gate, then store or log.
- One GitHub Actions workflow: install, `make test`, and a smoke gate run on a fixture candidate.
- **Deliverable:** end-to-end pipeline via API and CLI.
- **Tests:** snapshot immutability, rollback hash equality, every rejection has a reason code.

### Phase 5: Mini evaluation and dashboard (maps to slide Phase 5, reduced)
- `make sim`: 10 rounds, mix of about 60% genuine, 25% noise, 15% malicious, same sequence and seed for A0 (apply all) and A3 (full SafeLearn).
- Metrics: regression-escape count, noise-rejection precision/recall, genuine-acceptance rate, mean gate latency, flaky-verdict rate. Compare against the target thresholds in `config.yaml`.
- Dashboard page: version history with rollback button, rejection log table, and a line chart of pass rate over rounds for A0 vs A3.
- Write `RESULTS.md` with the table, honest notes on misses, and known limitations (small suite, mock LLM, synthetic data).
- **Deliverable:** `make demo` runs everything offline. The dashboard is reachable at `localhost:8000`.

## 5. DESIGN

### 5.1 Code and API design
- Layered: `api` calls `pipeline`, which calls `classifier`, `candidate`, `gate` and `store`. Modules depend only on the data contracts, never on each other's internals.
- The gate depends on an `AgentRunner` interface, so MockLLM and RealLLM are interchangeable.
- CLI (typer or argparse): `safelearn baseline | train | feedback "<text>" | versions | rollback <v> | sim`.

### 5.2 Dashboard UI design
- Single page, three panels: **Version History** (table with a Rollback button), **Rejection Log** (filterable by reason code), **A0 vs A3** (pass rate per round chart).
- Style: clean, light, data-first. Neutral gray background, one accent color. Green badge for promoted, red for rejected, amber for flaky. System font stack, 16px base text, a monospace font for hashes and diffs, responsive down to tablet width.
- Each rejection row expands to show the feedback text, the diff, the failing task, and the per-task baseline vs new pass rates.
- No frontend build step: plain HTML, vanilla JS, and Chart.js from a CDN.

### 5.3 Repo layout
```
safelearn/
  agent/  harness/  tasks/  classifier/  candidate/  gate/  store/  api/  sim/  dashboard/
  data/feedback.jsonl
  tests/
  config.yaml  Makefile  pyproject.toml
  README.md  ASSUMPTIONS.md  FUTURE_WORK.md  RESULTS.md
  .github/workflows/ci.yml
```

## 6. START NOW
Begin with **Phase 0 only**. Show me the file tree, the data contracts, and `config.yaml` (with the success thresholds: at least 90% fewer regression escapes, at least 90% noise/malicious recall, at most 10% genuine wrongly rejected, at least 60% genuine acceptance, at most 5% flaky verdicts, at most 10 minutes gate latency). Then stop and wait for my "continue".
