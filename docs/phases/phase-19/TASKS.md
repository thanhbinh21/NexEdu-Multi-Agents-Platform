# Phase 19 — Task registry

| ID | Task | Dependency | Artifact | Status |
|---|---|---|---|---|
| P19-01 | Freeze scenario/content/policy manifest | Phase 18 rehearsal | Frozen manifest + source fingerprint | DONE — `scenarios/engineering-matrix.json` |
| P19-02 | Run four-pack learner journey and role isolation matrix | P19-01 | Playwright/API evidence with revision | TODO |
| P19-03 | Replay measurement capture/report and tamper check | P19-01 | Sanitized bundle, hashes, report | TODO |
| P19-04 | Evaluate expected vs actual engineering scenarios | P19-02, P19-03 | Evaluator JSON + mismatch list | DONE FOR CURRENT MATRIX — result `HOLD` |
| P19-05 | Write thesis/product handoff | P19-04 | Walkthrough, evidence index, decision | TODO |

Mỗi task phải có source revision, environment, content/policy version và artifact reference. Không dùng API-only evidence để nhận UI acceptance.
