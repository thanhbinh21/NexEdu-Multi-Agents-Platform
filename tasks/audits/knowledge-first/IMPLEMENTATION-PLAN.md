# Knowledge Foundation — Sequential Implementation

> **STATUS: SUPERSEDED FOR PRODUCT DIRECTION (2026-10-10)**  
> **Authority thay thế:** [`tasks/audits/roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md`](../roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md).  
> **Lưu ý:** Kế hoạch triển khai tuần tự này đã hoàn thành nghiệm thu kỹ thuật ngày 2026-10-09 cho schema 4 tầng cũ. Target product direction hiện tại đã chuyển sang **Roadmap-Centric**. Tài liệu này được giữ lại như **HISTORICAL EVIDENCE & TECHNICAL VERIFICATION RECORD**; KHÔNG dùng làm target architecture cho các phase tiếp theo.

Baseline: [approved Blueprint](KNOWLEDGE-FOUNDATION-BLUEPRINT.md). Execution authorized by PO in this session; no further phase approval gate. No M-stage status change or automatic commit.

## Architecture and invariants

Course owner hosts one four-kind KnowledgeNode registry, typed relational adjacency, canonical Unit documents, editorial lifecycle and supplementary resource mappings. Learning owns custom paths, append-only review activity and version-bound references. Existing immutable Course publications, enrollment, entitlement, payment and claim evidence stay under their current owners. Legacy catalogs retain historical reads; new foundation is the active Knowledge-First entry point, with no dual authoring of the same new content.

## Sequential work and acceptance

- [x] **1. Dataset** — authored `scripts/knowledge-foundation/dataset.ts`, official references with access/version/use basis; Backend, Frontend, Fullstack, AI/ML, DevOps, Cloud, Data and QA templates, five language tracks; coherent Units with explained core, examples and answered review bank. Shared contract and validator in `packages/types/src/knowledge-foundation*.ts`. Dataset/integrity tests and independent technical editorial review passed for the exact dataset hash in DATASET-REVIEW.md.
- [x] **2. Registry** — additive Course schema/migration and `src/knowledge` aggregate: strict four kinds; adjacent composition, Unit prerequisites, contextual optional/alternative groups, atomic mutation and cycle/dangling/duplicate validation. Prisma validation/generation/build and 14 focused Course tests passed; additive development migration applied, independent source review cleared P1/P2 findings.
- [x] **3. Content operations** — Course public/admin APIs and functional Web pages for discovery, free Unit reading, create/edit/review/publish/archive. Reviewed dataset imported and separately reviewed/published through owner commands. Eight real Gateway integration checks and three maintained Guest/Admin browser journeys passed; Web build/TSC/scoped lint passed. Independent source review found JSON recovery and source-deletion UI defects; both fixed and re-reviewed. Browser also caught and verified fixes for encoding, multiline input and save/reload race.
- [x] **4. Creator mapping** — exact Course/Chapter/Lesson publication references and owned Article/Video/Document resources implemented with coverage/context, review, CAS correction and withdrawal. Additive migration applied; 26 Course focused checks, TSC and Web build/lint passed. Five real Gateway cases cover four selector kinds; maintained Creator–Admin–Guest browser maps one Course to Unit and Module, approves, follows safe Course link and retracts. Independent ownership/context findings fixed and rechecked. Sixteen original history fingerprints unchanged.
- [x] **5. Learning integration** — Learning-owned custom paths starting from any level, technology selection, deduplicated Unit traversal, add/remove/reorder/resume, optimistic concurrency. Review questions/results persisted separately from mastery/assessment evidence; references retain exact content revision. Functional path/review Web UI and owner internal Course reads. Additive development migration applied; focused Learning suites 18/18, real Gateway acceptance and two maintained Learner browser journeys passed. Independent source review cleared track/required-choice/pinned-candidate findings.
- [x] **6. Verification** — dataset/graph integrity, public/admin/Creator access and lifecycle, multi-role/multi-track path and review API scenarios; regression suites and Playwright MCP using normal development runtime. Final evidence: 68 focused data/domain checks, 32 real Gateway cases, 130 safety regression checks and 6/6 browser journeys; builds/TSC/lint passed. Independent source review cleared all P1/P2 findings; sixteen historical fingerprints unchanged. Exact reviewed corpus republished as graph revision 24 after fixture cleanup. **KNOWLEDGE FOUNDATION READY FOR PO UAT**; human/product validation remains pending.

## Delegation and review focus

Data author and source researcher run independently; backend begins after data contract/integrity acceptance. Creator then Learning stages consume frozen registry contracts. Functional UI can run alongside its corresponding backend only with disjoint files. Root controls database mutations, imports, runtime and integrated evidence. Independent reviewers inspect authored content and final source/runtime separately.

Critical negative checks: hidden draft/answer leakage; reviewed content edited after review; dangling/cyclic graphs under concurrent writes; prerequisite alternatives/track changes and duplicate paths; resource mapping ownership and exact version access; stale path writes and archived revisions; self-review mistaken for verified mastery; non-destructive imports and unchanged historical evidence.

## Execution record

Implementation started 2026-10-09. Skills: baseline audit, writing plans, subagent-driven development, TDD; UI uses NexEdu components/tokens without redesign. Tests are explicitly authorized. Production and destructive data changes are not authorized.

Dataset inventory verified from source: 54 Nodes (9 Roles, 10 Skills, 13 Modules, 22 Units), 110 core ideas, 177 answered review questions, 38 sources, 97 relationships. Canonical JSON SHA-256: `5d33ef1ba5b0b9a727b7dbd50c55cf8c8b4aa1994ba04b3a4f70d846c6f47c0f`. This is bounded technical editorial acceptance; no human learning-effectiveness claim.

Shared graph suites: 11 passing checks; dataset/integrity: 4 passing checks; tracks/reuse: 6 passing checks. Course focused registry/controller suite: 14 passing checks. Non-destructive Course development migration applied. Sixteen historical Course/Learning/Payment table fingerprints unchanged after initial import/runtime acceptance.

Stage 4 started after Stage 3 browser/source gate. Course backend/types/schema and mapping UI have separate owners. Stage 5 remains behind Stage 4 acceptance.

Stage 4 gate passed on 2026-10-09; Stage 5 started with separate Learning backend/types and Web UI owners. Custom paths and self-review activity use new Learning-owned records; existing GoalPlan, assessment/mastery and enrollment history remain separate.

Stage 5 gate passed on 2026-10-09. Required alternatives must be resolved before persistence; composite tracks resolve canonical tags. Ordinary membership edits, including additions, keep the saved graph snapshot and its candidate Units. Explicit entry rebuild adopts the current publication. Row-lock concurrency through real PostgreSQL and Kong was verified. MCQ results and unscored reflection persist as SELF_REPORTED activity with affectsMastery=false.

Stage 6 final source recheck: `/root/foundation_final_review` independently inspected whole-change ownership and then rechecked every reported P2 closure. No remaining P1/P2 source finding. This is technical source review, separate from runtime acceptance and human validation. Final evidence is recorded in [technical acceptance report](TECHNICAL-ACCEPTANCE.md).
