# NexEdu thesis research charter

**Status:** `THESIS RESEARCH QUESTION — HUMAN EFFECTIVENESS NOT_EVALUATED`
**Effective date:** 2026-09-06; authority reconciliation 2026-10-02.

Product direction và execution scope thuộc [Master Roadmap](../roadmap/MASTER-PRODUCT-ROADMAP.md) và M-stage registers. Backend research candidate khác O1–O4 v6 supported-live; charter không mở human study hoặc stage M4–M9.

## Problem

Learners who already know how to code can complete a task or follow a course without understanding the underlying mental model, trade-offs or failure modes. Course completion and aggregate quiz scores do not reliably reveal which knowledge is missing or whether the learner can transfer understanding to a new debugging situation.

## Research question

For code-literate learners, does a goal- and evidence-oriented learning path improve held-out explanation, transfer and debugging performance compared with a fixed curated path serving the same goal and content domain?

Secondary questions cover time to sufficient understanding, unnecessary study, delayed retention, false-ready decisions and reviewer workload.

## Contribution

1. A design model connecting goal, knowledge claim, evidence, gap, learning unit and verification.
2. A versioned prototype that makes those decisions traceable and explainable.
3. A content/rubric/evaluation artifact for one narrow backend reasoning domain.
4. Evidence about feasibility and effectiveness only to the extent supported by the actual study design and sample.

The contribution is the integrated design and its evaluation. It does not claim novelty for microservices, prerequisite DAGs, retrieval practice, Evidence-Centered Design or deterministic recommendations in isolation.

## Scope and exclusions

- Initial participants: final-year students or junior developers with basic coding experience.
- Initial domain: backend retry, idempotency, error reasoning and verification.
- AI/Multi-Agent is optional and outside the thesis core.
- Deterministic server grading for objective knowledge checks is allowed as a technical evidence producer. Automated grading of practical explanation/debugging work, hiring decisions, job guarantees, autonomous remediation and Agent authority over mastery remain out of scope.
- If recruitment or study time is insufficient, the thesis may close at engineering/feasibility with explicit limitations.

## Validity boundaries

Control and treatment must use the same content pool, rubric, support level and held-out assessment standard; only the path-selection intervention should differ. Once a study is frozen, personalization and Agent changes cannot alter that treatment. Seed fixtures prove instrumentation, never learning effectiveness. Missing outcomes remain missing; small samples do not become positive evidence by convention. A single score, `verifiedAt` timestamp or course completion cannot stand in for the full mastery construct.

## Relationship to AI/Agent

AI/Agent can become a later experimental extension after the learning loop and measurements are stable. Any Agent study must define its own baseline, expected outcome, context boundary and safety gates. It is not required to validate this charter.

**Roadmap reference reconciliation — 2026-10-04:** current direction là M4 closure, M5 AI Capability Platform, M6 Product Optimization & Hardening, M7 Agent Opportunity & Architecture Decision, M8 selected Specialized Agents và M9 conditional Agentic/Multi-Agent evaluation. Định nghĩa AI feature/workflow/Agent/Multi-Agent và entry/exit authority tại [Master Roadmap §4–§5](../roadmap/MASTER-PRODUCT-ROADMAP.md#4-progression-và-dependency). M5 không nghiên cứu/implement Agent; M9 chỉ mở sau Specialized Agent evidence, không quota hoặc bắt buộc kết luận dương.

Research question, contribution và deterministic treatment/control ở charter/PROTOCOL/MEASUREMENT hiện có giữ nguyên như contract nghiên cứu ban đầu; câu “AI/Multi-Agent ngoài thesis core” áp dụng question đó, không loại Agent evaluation khỏi thesis contribution tương lai nếu được authorize. M7/M9 phải định nghĩa evaluation extension riêng trước thu dữ liệu, so sánh Agent/Multi-Agent với deterministic workflow, bounded AI module và human/manual baseline về outcome, effort, latency, cost, errors, recovery và usefulness. Không sửa historical fixture/held-out results, gộp population hoặc thêm AI vào frozen path-selection treatment để khớp direction mới. Thiếu human/manual evidence ghi missing/pending, không dùng synthetic timing/review làm human PASS. Khóa luận vẫn có kết luận engineering/feasibility hoặc reject/defer Agent khi evidence chỉ cho phép mức đó; reconciliation này không activate study hoặc freeze experiment mới.

## Necessary thesis evidence

- [Measurement contract](MEASUREMENT.md), [raw FIXTURE bundle](../evidence/phase-17/engineering-bundle-2026-09-10/manifest.json) và [generated report](../evidence/phase-17/engineering-report-2026-09-10/report.md): provenance, missingness và instrumentation reproducibility; không human outcome. Raw JSON/JSONL và report JSON/CSV là machine-readable input/output, không status docs trùng lặp.
- [Frozen engineering scenario manifest](../evidence/phase-18/phase-18-frozen-rehearsal-2026-09-10.json) là output mặc định của `services/learning-service/src/scripts/rehearse-phase18.ts`, giữ actual fixture/path/metric evidence; [evaluation disposition](../evidence/phase-19/phase-19-engineering-evaluation-2026-09-10.json) giữ HOLD 8/9 đúng ngày.
- [Backend runtime gate 2026-09-21](../evidence/phase-24/phase-24-runtime-gate-2026-09-21.md): actual API/owner-state lineage, controlled due-time advancement, dirty source và independent review chưa đạt. W2 acceptance tối thiểu đã chuyển vào [M1 §16](../../tasks/audits/next-stage/M1-product-commitment-and-platform-responsibility.md#16-inherited-acceptance-and-residual-boundaries); candidate/handoff files chưa freeze đã bị xóa, không có human sessions được ghi nhận.
- [AI draft benchmark 2026-09-20](../evidence/phase-23/p23-03-2026-09-20/P23-03-REPORT.md): frozen corpus/manifest, all runs, summary, negative results và blank human-review template giữ để kiểm tra PARTIAL/DEFER. Persistence mock; không learner-facing promotion hoặc AI effectiveness.
- [Human-study design](PROTOCOL.md) giữ intervention/held-out/missingness rules cần cho khóa luận; chưa activate và phải re-freeze trước thu human data. W3/W4 execution plans không còn authority; practice-coach/Agent chưa có comparative evaluation. [M5 source audit + implementation plan](../../tasks/audits/next-stage/M5-ai-capability-platform.md) đã được authorize riêng trước M4 closure; chưa implementation/provider evaluation hoặc human study. Không thay frozen research treatment/results.
