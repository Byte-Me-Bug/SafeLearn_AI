# Future Work (Out of Prototype Scope)

- **DistilBERT / Embedding Classifier**: Upgrade TF-IDF + Logistic Regression to a fine-tuned small transformer encoder for ambiguous implicit feedback.
- **Workflow-Type Diffs**: Extend typed `Diff` beyond `memory` and `instruction` updates to multi-step tool-use workflow graphs.
- **Expanded Regression Suite & Held-Out Set**: Scale from 6 tracked tasks (`k=3`) to 15–20 tracked tasks (`k=5`) plus a 30-task held-out generalization benchmark.
- **A1 / A2 Ablation Baselines & Tolerance Sweeps**: Add classifier-only (A1) and gate-only (A2) baselines across 50-round evaluations and tolerance band sweeps.
- **GitHub Actions CI Per Candidate**: Trigger ephemeral CI runners on each candidate PR with promptfoo evaluation and automated cost/latency tracking.
