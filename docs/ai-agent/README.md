# NexEdu AI Agent — documentation entry

> **SSRC - CLOSED BY PO (11/12/2026).** Stop SSRC research, development, expansion and pending SSRC qualification/LIVE/demo work under the [PO decision](../../AGENT-POLICY.md#po-closure-and-branch-direction--2026-12-11). Earlier SSRC continuation or reopening proposals below are historical. Preserve scientific records, evidence/accounting and existing integrated NexEdu behavior. Continue NexEdu development on `binhdevk4`; sync back to `deploy` and deploy Production only when PO requests.

> **Current direction / planning authority — 2026-12-03:** [Unified NexEdu AI Learning Assistant Master Implementation Plan](NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md) là plan AI active duy nhất cho hướng mới. Một trải nghiệm AI, Main điều phối broad Subagents/tools/workflows; Agent 2 Research không tiếp tục độc lập. Đọc Master Product Plan → Architecture Standards §11 → Unified AI Plan. Các read-order/backlog/status cũ bên dưới là historical evidence, không yêu cầu tiếp tục A0–A7 hoặc Agent 1/2 plans. Product direction đã quyết định; architecture details/WPs chờ review/authorization riêng, không provider LIVE hoặc implementation trong task này.

> **2026-12-03 ICT — Agent V1 Scope Closed (Post-SSRC Consolidation, Adaptive V7 & SSRC):** Đã hợp nhất lên `binhdevk4`, tích hợp SSRC (`criterion-evidence-v2`) và hoàn thiện Agent 2 Adaptive Research (`RESEARCH_QUALITY_BOUNDS_V7` trên DeepSeek `deepseek-v4.1-flash`) cùng Delegated UC1 `JOINED` qua Agent 1. Nghiệm thu P4 đạt Gate 1 `100%` (`152` `UNKNOWN` preserved) và Gate 2 LIVE `9/10` (`90%`). Xem [Demo Readiness Master Plan §11](NEXEDU-MULTI-AGENT-V1-DEMO-READINESS-MASTER-PLAN.md#11-nghiệm-thu-và-đóng-post-ssrc-agent-2-v1--2026-12-03-ict).

> **2026-12-02 ICT — Multi-Agent V1 Development Closed (V6 Lite).** Multi-Agent V1 (Learning Copilot Groq + Technology Advisor **V6 Lite** DeepSeek, thống nhất Standalone & Delegated Research) đã hoàn thiện và chính thức đóng ở phạm vi Development. Xem hồ sơ nghiệm thu và đóng chính thức tại [Demo Readiness Master Plan §9](NEXEDU-MULTI-AGENT-V1-DEMO-READINESS-MASTER-PLAN.md#9-nghiệm-thu-cuối-và-đóng-multi-agent-v1--2026-12-02-ict). Các tài liệu G1–G5, D4 và `FIN-1–FIN-6` giữ vai trò provenance lịch sử.

> **Agent 1 v1 · 2026-11-18 · PO APPROVED — DEVELOPMENT V1 FROZEN:** [Final Closure Report](AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md#agent-1-v1-final-closure-report). Handoff ghi quyết định đóng v1 của PO. Các checkpoint dưới đây giữ vai trò provenance. Architecture Standards quy định contracts và safety, Development Master Plan giữ bản đồ A0–A7.

> **Historical Agent 1 closure entry - 2026-11-16:** use [Final Closure Implementation Plan §16](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#16-final-closure-execution-fc-w1--fc-w2--development-verified-ready-for-po-acceptance--2026-11-16) and [Unified checkpoint §20](AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md#20-final-closure-source-audit-and-implementation-planning---2026-11-16). FC-W1 & FC-W2 are **DEVELOPMENT VERIFIED (READY FOR PO ACCEPTANCE OF BOUNDED HANDOFF)**; SSRC remains submitted/frozen. No production/R8/R9 phase or credential/billing change is opened.


> **Historical Agent v1 finalization status — 2026-11-05:** PO froze new Agent v1 implementation at A5 and authorized finalization. The [Agent v1 Final Acceptance & Handoff](AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md#bounded-a4-read-attempt-2026-11-05) was the status/evidence entry for that checkpoint. The latest bounded A4 READ ended terminal UNKNOWN after SYNTHESIZE GENERATE HTTP 503 / safe UNAVAILABLE; no comparison, selection, or Owner effect occurred, so overall A4 remains LIVE ACCEPTANCE PARTIAL. Exact-turn usage is 3 COUNT_TOKENS / 3 GENERATE; 45/46 of 48/64 is conditional arithmetic only, and aggregate Redis/current capacity is NOT VERIFIED. A0 remains development-closed / technical PARTIAL; A1/A2/A3/A4 remain TECHNICAL PARTIAL; A5 W5.0–W5.3 is scoped Development TECHNICAL PASS. Administrative A0–A7 closure remains proposed pending PO acceptance of limitations. Security and human validation remain pending. No A6/A7/A8 or follow-on Agent package; no further provider call is planned.

> **Historical Agent status as of 2026-11-03 — superseded for current finalization planning:** A0 **DEVELOPMENT CLOSED BY PO / technical PARTIAL, NOT TECHNICAL PASS** theo [§9.16](implementation/A0-IMPLEMENTATION-PLAN.md#916-po-development-closure--2026-11-03). Tiếp theo là [A1/A2 unified implementation plan](implementation/A1-A2-HARNESS-AND-READ-IMPLEMENTATION-PLAN.md) cho **PO review, planning only**; A2 phụ thuộc A1. [Standards §10](NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md#10-quyết-định-po-multi-project-capacity--2026-11-03) chốt Multi-Project Capacity/no Learner usage quota. Không tự tiếp tục A0 hoặc triển khai A1–A7; G1 PARTIAL. Paragraphs 02/11 bên dưới là consolidation history. Evidence và decisions của mốc này được giữ nguyên, không quyết định final scope closure.

Consolidated 2026-11-02. **Hai Agent Architecture Authority** dưới đây là điểm đọc hiện hành. Consolidation chỉ authorize documentation, không implementation A0–A7, provider calls, G2–G6 hoặc closure. **G1 vẫn PARTIAL.**

## Thứ tự đọc cho Coding Agent

1. Xác nhận scope được giao và authority map trong [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md). Product direction, system phases và ADR không bị hai tài liệu Agent thay thế.
2. Đọc [Architecture Standards](NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md): chuẩn dài hạn, ownership, contracts, context, safety và recovery.
3. Đọc [Audit & Development Master Plan](NEXEDU-AGENT-AUDIT-AND-DEVELOPMENT-MASTER-PLAN.md): AS-IS/evidence, TO-BE và dependencies/acceptance A0–A7.
4. Đọc [Final Closure Report](AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md#agent-1-v1-final-closure-report) cho quyết định v1 hiện hành. [A0 PO closure §9.16](implementation/A0-IMPLEMENTATION-PLAN.md#916-po-development-closure--2026-11-03), [A1/A2 ledger](implementation/A1-A2-HARNESS-AND-READ-IMPLEMENTATION-PLAN.md) và A3–A5 là evidence theo thời điểm.

Không cần đọc toàn archive để bắt đầu. Hai authority đã giữ invariants/open gaps; chỉ mở hồ sơ gốc khi cần kiểm decision/evidence cụ thể. Source/config/runtime quyết định behavior hiện tại; consolidation không tạo fresh runtime PASS.

## Cấu trúc và trách nhiệm

Quy ước tổ chức source, module ownership, dependency/DI và bản đồ đường dẫn trước/sau của AI Service nằm tại [AI Service module guide](../../services/ai-service/README.md). Dùng guide này khi thêm code; đường dẫn trong evidence lịch sử giữ nguyên. Refactor cấu trúc không thay đổi authority, trạng thái acceptance hoặc quyền triển khai A1/A2.

```text
docs/ai-agent/
  README.md
  NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md
  NEXEDU-AGENT-AUDIT-AND-DEVELOPMENT-MASTER-PLAN.md
  implementation/
    A0-IMPLEMENTATION-PLAN.md      # PO development closed; technical PARTIAL; §9.16
    A1-A2-HARNESS-AND-READ-IMPLEMENTATION-PLAN.md # implementation/evidence ledger; live acceptance PARTIAL
  archive/
    agent-1/                      # blueprint, design, plan, ledger và entry cũ
      diagrams/                   # drawio + SVG historical, không re-render
    companion/                    # roadmap và implementation plans 1–4 cũ
    reviews/                      # audits/review/implementation reports lịch sử
```

Không tạo thêm plan Agent implementation song song hoặc A8; tồn đọng v1 tập trung tại finalization plan. Không tạo folder `implementation/` rỗng hoặc tám plan rỗng.

[System Architecture](../architecture/NEXEDU-SYSTEM-ARCHITECTURE.md), [ADRs](../decisions/), [G1 Master Plan + ledger §12](../superpowers/plans/2026-10-30-nexedu-g1-agent-1-ai-service-master-plan.md#12-execution-ledger-and-next-boundary), [G1 Final Review](../testing/G1-FINAL-REVIEW-CLOSURE-2026-10-30.md) và [quality checkpoint §11](../superpowers/plans/2026-11-01-agent-1-quality-functional-improvement-master-plan.md) giữ nguyên vị trí/vai trò system scope hoặc evidence. Đây không là Agent Architecture Authority thứ ba. Không sửa kết quả lịch sử để khớp thiết kế mới.

## Disposition từng hồ sơ

MERGE nghĩa là invariants/gaps cần dùng đã vào các tài liệu authority, hồ sơ gốc vẫn ở archive. ARCHIVE chỉ tra lịch sử. CURRENT chỉ vai trò hiện hành ghi trong bảng. Giữ hồ sơ có evidence độc lập.

| Hồ sơ sau consolidation | Phân loại | Nội dung bảo tồn / lý do |
|---|---|---|
| [Architecture Standards](NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md) | CURRENT | Agent architecture authority dài hạn |
| [Development Master Plan](NEXEDU-AGENT-AUDIT-AND-DEVELOPMENT-MASTER-PLAN.md) | CURRENT | Agent AS-IS/TO-BE và A0–A7 |
| README này | CURRENT | Navigation/disposition, không quyết định kiến trúc |
| [Final Closure Report](AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md#agent-1-v1-final-closure-report) | CURRENT | Kết luận và feature freeze v1 để PO phê duyệt |
| [Final Closure Implementation Plan](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md) và [Unified MVP Stabilization Plan](AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md) | PROVENANCE | FC/RS evidence đã chạy, Multi-Provider optional SAFE-OFF và các checklist theo thời điểm |
| [Final Blueprint](archive/agent-1/AGENT-1-FINAL-BLUEPRINT.md) | MERGE → ARCHIVE | Eligibility, U/W/S/R, safe-off, native recovery và historical UAT |
| [Technical Architecture](archive/agent-1/TECHNICAL-ARCHITECTURE.md) | MERGE → ARCHIVE | API/state/provider/retention; Learning-owned AI/fallback/15s là dated |
| [Agent 1 plan](archive/agent-1/IMPLEMENTATION-PLAN-AGENT-1.md) | MERGE → ARCHIVE | WP findings/acceptance/stop boundaries, không backlog A0 |
| [Companion roadmap](archive/companion/AI-LEARNING-COMPANION-ROADMAP.md) | MERGE → ARCHIVE | D1–D7 decision lineage, không roadmap song song |
| [Companion Plan 1](archive/companion/IMPLEMENTATION-PLAN-COMPANION-1-CHATBOT-KNOWLEDGE.md) | MERGE → ARCHIVE | Consent/retention/source-use, retired allowances, historical live failures |
| [Companion Plan 2](archive/companion/IMPLEMENTATION-PLAN-COMPANION-2-CONVERSATION-AGENT.md) | MERGE → ARCHIVE | History/handoff/delete, old API/token-window không current contract |
| [Companion Plan 3](archive/companion/IMPLEMENTATION-PLAN-COMPANION-3-CONTEXT-PRACTICE.md) | MERGE → ARCHIVE | D4/D5/context/privacy và embedded implementation report |
| [Companion Plan 4](archive/companion/IMPLEMENTATION-PLAN-COMPANION-4-MULTIMODAL-PERSONALIZATION.md) | MERGE → ARCHIVE | Image foundation, CL findings, safe-off/deferred memory/retrieval |
| [Plans 1–3 review](archive/reviews/COMPANION-PLAN-1-3-FINAL-REVIEW-REPORT.md) | ARCHIVE | R/T findings/remediation và bounded historical verdicts |
| [Companion 2 report](archive/reviews/IMPLEMENTATION-REPORT-COMPANION-2.md) | ARCHIVE | Work packages/test/UAT evidence; không promote count thành acceptance |
| [WP00 Execution Ledger](archive/agent-1/WP00-EXECUTION-LEDGER.md) | ARCHIVE — evidence retained | Chronological authorization/results/failures, Part 15/G1 continuations; chỉ sửa references |
| [End-to-end audit](archive/reviews/AGENT-1-END-TO-END-AUDIT.md) | ARCHIVE | Capacity/quality failures, corpus và remediation evidence |
| [Final PO review](archive/reviews/ARCHITECTURE-FINAL-REVIEW-FOR-PO.md) | ARCHIVE | F01–F06 design disposition, không runtime/PO approval |
| [Independent review](archive/reviews/INDEPENDENT-ARCHITECTURE-REVIEW.md) | ARCHIVE | Findings/test-wrapper limitations nguyên gốc |
| [Functional Design](archive/agent-1/FUNCTIONAL-DESIGN.md) | ARCHIVE | Use cases/undo/branch semantics, không cấp quyền mới |
| [Product Vision](archive/agent-1/PRODUCT-VISION.md) | ARCHIVE | Vision trước G1 separation, không thay Master |
| [Use Cases & Actions](archive/agent-1/USE-CASES-AND-ACTIONS.md) | ARCHIVE | 12 UC/25 action candidates, không authorized registry |
| [Reconciliation & Decisions](archive/agent-1/RECONCILIATION-AND-DECISIONS.md) | ARCHIVE | D/F register, pending khác approved |
| [Sources & Document Map](archive/agent-1/SOURCES-AND-DOCUMENT-MAP.md) | ARCHIVE | Paths/hashes/Git locators và cleanup provenance |
| [Architecture proposal 20/10](archive/agent-1/TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md) | ARCHIVE | Frozen recipe/effective projection; topology đã superseded |
| [Plan through 23/10](archive/agent-1/IMPLEMENTATION-PLAN-AGENT-1-through-2026-10-23.md) | ARCHIVE | Contract/WP/evaluation snapshot, không plan mới |
| [Old entry snapshot](archive/agent-1/README-2026-10-25.md) | MERGE → ARCHIVE | Unique evidence-retention inventory và previous cleanup provenance |
| [Diagram set](archive/agent-1/diagrams/README.md) | ARCHIVE | Drawio + 5 SVG byte-preserved; old topology không hiện hành |

## Evidence và giới hạn giữ nguyên

[Raw evidence](../evidence/agent1/) giữ nguyên vị trí/bytes: frozen catalogs/corpora, manifests/profile hashes, case records, usage/quota/transport journals, UNKNOWN state, DB/cleanup proofs, archived source và single-start latch. Predecessors có thể được tests/manifests import/hash trực tiếp; không sửa/xóa hoặc chạy lại vì đã có kết quả mới. Inventory chi tiết tại old entry snapshot.

G1 current ledger vẫn trong G1 Master Plan; WP00 là chronological provenance. Bounded READ/CHAT/APPEND/CLONE không chứng minh CREATE goal task/recovery/full browser reliability hoặc human effectiveness. “Ready 100%”, “fully passed”, “all gates closed” trong archive chỉ thuộc scope/ngày cũ. **HUMAN VALIDATION PENDING** cho tiêu chí thực sự cần người thật.

Checkpoint A0 lịch sử ghi CREATE INVALID_INPUT attribution UNKNOWN, fresh CREATE HOLD, và các khoảng trống R06 receipt continuity, R09 fencing, confirmed CLONE uncertainty và qualification. R07 có bounded real process evidence. Xem §9 A0 để truy provenance và Final Closure Report để quyết định v1 trên evidence mới hơn.
