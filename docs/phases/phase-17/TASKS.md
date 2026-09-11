# Phase 17 — Tasks

**Status:** `ENGINEERING GATE SATISFIED — fixture-only; Phase 18 rehearsal remains`  
**Owner:** Learning measurement / Phase 17  
**Dependency:** Phase 16 technical acceptance and Phase 17 baseline instrumentation.

| ID | Task | Status | Evidence required |
|---|---|---|---|
| P17-C01 | Bind capture/report to one explicit `subject × goalPlan × requirementVersion` context. | DONE — fixture | Manifest and Neon capture are pinned to one declared goal plan and requirement version. |
| P17-C02 | Use expected outcome specifications in the CLI report path. | DONE — fixture | Capture and report CLI consumed the declared outcome specification and produced missingness-aware metrics. |
| P17-C03 | Harden producer provenance and cutoff interpretation. | DONE — fixture | Neon bundle contains seven evidence records and a cutoff-pinned report; correction rehearsal remains Phase 18. |
| P17-C04 | Harden observation authorization, context and retry behavior. | PARTIAL | Focused tests and authenticated runtime records pass; full browser recovery remains Phase 16/18 work. |
| P17-C05 | Make bundle publication private-safe and race-resistant. | DONE — bundle | Hash verification and retained sanitized bundle passed; concurrency rehearsal remains Phase 18. |
| P17-C06 | Run real Neon extraction/report verification and close the phase. | DONE — fixture gate | Dated bundle/report evidence is retained; participant and human-effectiveness gates are explicitly not evaluated. |

Each task is closed only with implementation, focused verification and a recorded residual. Fixture tests do not count as participant evidence.
