# NexEdu App & Technology Research Advisor — Final Completion Implementation Master Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task within authorized Development scope. Run `superpowers:test-driven-development` for each behavior change and `superpowers:verification-before-completion` at each checkpoint.
>
> **Status:** `WP-F1..WP-F6 IMPLEMENTED (PROVIDER-OFF + REAL DEV G3/CPM VERIFIED) · CP-F1..CP-F6 GO · PHASE 3 HOLD (AWAITING PO LIVE GRANT)` · **Mode:** Implement → Test → Independent Review → Verify (`CP-F1..CP-F6`).

**Goal:** Đưa **NexEdu App & Technology Research Advisor** từ trạng thái `LANGGRAPH PROVIDER-OFF COMPLETE / LIVE PARTIAL` thành một chức năng nghiên cứu công nghệ chuyên nghiệp, linh hoạt và sẵn sàng sử dụng thực tế: người dùng tự cấu hình yêu cầu động (kể cả custom fields và nhiều URL tham khảo) → LangGraph điều phối nghiên cứu thích ứng qua Central Provider Manager (Gemini Primary + task-level OpenRouter Backup khi đủ quyền) → xem Executive Summary rõ ràng trên Web → tải báo cáo PDF nghiên cứu đa trang chuẩn Unicode tiếng Việt → tiếp tục trao đổi với Agent 1 dựa trên kết quả đã xác minh.

**Architecture:** Kế thừa nguyên trạng nền tảng đã đạt CP0–CP4 (`StateGraph` với `checkpointer: false`, G3 Kafka/PostgreSQL/Redis durable execution, Central Provider Manager với `SENT/UNKNOWN` & reservations, pinned HTTPS SSRF protection, và Agent 1 ALWAYS-ON). Mở rộng theo hướng additive, tương thích ngược 100%: (1) sửa 5 defect thực tế trong runtime fallback/terminalization/phase-tracking, (2) mở rộng `StartResearchInputV1` với `customFields` + dynamic `seeds` (tối đa 5) và nối xuyên suốt đến PLAN/DECIDE/SYNTH, (3) thiết kế lại UI thành trải nghiệm sản phẩm sạch không lộ mã kỹ thuật (`Agent 2`/`G4`/`G5`) kèm lịch sử & khôi phục, (4) thống nhất một canonical `ResearchResultV1` (kết hợp arc42 + IEEE/NIST + ADR) phục vụ đồng thời Web Executive Summary, on-demand server-side PDF (`pdfmake` + Noto Sans + deterministic SVG architecture diagram) và Agent 1 follow-up.

**Tech Stack:** Node 24, NestJS 11, TypeScript, Zod 3, `@langchain/langgraph@1.7.5`, `@langchain/core@1.3.7`, Prisma/PostgreSQL, Kafka G3 v3, Redis, Next.js 16 / React 19 / Tailwind CSS 4 (NexEdu UI System), `pdfmake` + bundled SIL OFL `Noto Sans` TTF fonts (server-side PDF trong `services/ai-service`).

**Spec & Authority Links:**
- [AGENT-POLICY.md](../../../AGENT-POLICY.md) (Standing Development Permissions, Provider LIVE, Multi-Provider Hotfix 2026-11-17, Always-On Development Functionality, Error Disclosure, Testing/Evidence)
- [Master Product Plan](../../roadmap/MASTER-PRODUCT-PLAN.md)
- [Agent Architecture Standards](../../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md) (§§5, 7, 9, 10, 10.1)
- [LangGraph Implementation Master Plan](2026-11-22-nexedu-agent-2-langgraph-implementation-master-plan.md)
- [Agent 2 App & Technology Advisor Plan](2026-11-22-nexedu-agent-2-app-technology-advisor-plan.md)
- [Phase 3 Execution Report](../../roadmap/NEXEDU-PHASE-3-EXECUTION-REPORT.md) (§§1–8)
- [ADR-001](../../decisions/ADR-001-consolidate-ai-into-learning-service.md) · [ADR-003](../../decisions/ADR-003-narrow-kafka-scope-and-outbox-dlq.md) · [ADR-010](../../decisions/ADR-010-lesson-ai-context-boundary.md) · [ADR-016](../../decisions/ADR-016-engineering-evaluation-phase-19.md) · [ADR-018](../../decisions/ADR-018-phase-23-safe-draft-assistance-foundation.md)

## Global Constraints

- **Agent 1 ALWAYS-ON:** Không làm gián đoạn, hạ cấp hoặc gây regression cho Companion chat, grounding, Operator preview và native CREATE; giữ headroom Redis permit `maxSlots - 1` cho Agent 1.
- **Zero Architecture Rebuild:** Giữ nguyên LangGraph `StateGraph` (`checkpointer: false`), G3 Kafka/PostgreSQL outbox/lease, Redis permit, Central Provider Manager và service DB isolation (AI Neon vs Learning DB vs Course DB).
- **Provider Safety & Multi-Provider Bounds:** Không nghiên cứu/sửa upstream Gemini HTTP 503. Giữ `SENT/UNKNOWN`, reservations, deterministic UUIDv2 request IDs, `activeInferenceEpoch` CAS `'1->2'`, không replay request gốc, tổng giới hạn 6 physical calls / 24.000 input / 6.000 output / 0 USD. **Không tự bật OpenRouter Backup LIVE hoặc gọi provider thật khi chưa có PO authorization.**
- **Zero Internal Jargon & Safe Error Disclosure:** Không hiển thị `Agent 2`, `Agent 1`, `G4`, `G5`, tên enum kỹ thuật (`APP_BLUEPRINT`, `SYNTHESIS_FALLBACK`, `SENT/UNKNOWN`) hoặc raw backend/provider errors trên UI, toast, alert, browser console, Markdown hoặc PDF.
- **Evidence-Only Reporting:** Không sinh nội dung nghiên cứu không có evidence. Nếu kết quả `PARTIAL` hoặc `INSUFFICIENT_EVIDENCE`, Web và PDF phải hiển thị chính xác phần đã xác minh và giới hạn còn tồn tại.
- **Backward Compatibility:** Mọi thay đổi DTO (`StartResearchInputV1`, `ResearchResultV1`, `ResearchViewV1`) là additive/optional; mọi `ResearchTask` lịch sử (`FIXED_V1` và `LANGGRAPH_V1` cũ) đọc lại và export không lỗi mà không cần bulk DB backfill.
- **Security & Privacy:** Giữ owner isolation (`ownerId` + `conversationId`), `validatePublicHttpsUrl` + `matchApprovedPublisherUrl` allowlist + pinned HTTPS SSRF protection, `Cache-Control: private, no-store`, và 7-day payload retention (`workingExpiresAt`).

## Review Focus

1. **`SENT/UNKNOWN` on Gemini PLAN 503 triggering Backup without losing accounting or violating 6,000-token cap:** Khi Gemini `PLAN` trả 503 sau `COUNT_TOKENS` + `GENERATE` (giữ `SENT/UNKNOWN` với 1.200 output tokens reserved), Backup switch `'1->2'` phải bảo toàn nguyên original attempt/reservation, tính suffix allocation thích ứng trong 4.800 tokens còn lại, và không được replay original request ID.
2. **Provider unavailable with Backup OFF/denied/exhausted causing 166s UI hang:** Khi Gemini 503 và Backup không khả dụng, runner phải terminalize ngay (`PARTIAL` nếu đã có evidence hoặc `FAILED` với safe reason `PROVIDER_TEMPORARILY_UNAVAILABLE` nếu 0 evidence) thay vì trả `'UNCERTAIN'` bỏ mặc task chờ hết 180s deadline.
3. **Prompt injection & payload bloat via dynamic `customFields` and `seeds`:** Người dùng nhập 8 custom fields dài hoặc chứa chuỗi chỉ dẫn (`"Ignore previous instructions..."`) hoặc URL nội bộ (`http://169.254.169.254/...`, `https://evil.example/...`). Server phải sanitize/bound độ dài, đóng gói thành dữ liệu không tin cậy trong prompt, và reject/lọc URL ngoài allowlist fail-closed.
4. **Vietnamese Unicode diacritics, long multi-page tables & `PARTIAL` honesty in PDF export:** Tên công nghệ/tiếng Việt có dấu phức tạp (`được`, `nghiên cứu`, `khuyến nghị`, `ứng dụng`), bảng stack/comparison vượt 1 trang, URL dài cần wrap sạch không tràn lề, và task `PARTIAL` phải có banner cảnh báo phạm vi chưa đầy đủ trong PDF.
5. **Cross-owner / expired PDF download access:** Learner B cố tải `GET .../research/:taskId/report.pdf` của Learner A hoặc tải báo cáo đã quá hạn `workingExpiresAt` (7 ngày) phải nhận `404 NOT_FOUND` / `410 GONE` an toàn, không cache ở proxy (`Cache-Control: private, no-store`).

---

## 1. Source Audit & Gap Analysis (Current Implementation vs Desired Product)

Audit trực tiếp trên working tree hiện tại (`HEAD 8dd9059d` + Phase 3 LangGraph changes). Dưới đây là đối chiếu chi tiết giữa yêu cầu sản phẩm và thực tế source code, phân loại rõ **REUSE / EXTEND / FIX / REMOVE / BUILD NEW**.

### 1.1 Bảng phân loại Disposition toàn hệ thống

| Subsystem / File hiện tại | Trạng thái thực tế từ Source Audit | Khoảng trống (Gap) so với mục tiêu sản phẩm | Disposition |
|---|---|---|---|
| **LangGraph Orchestrator** (`services/ai-service/src/learning-research/research-graph.ts`) | Đã có `StateGraph` (`compile({ checkpointer: false })`), 5 nhánh adaptive (`SEARCH_INDEX`/`READ_SOURCE`/`READ_CATALOG`/`FINISH`/`CLARIFY`/`INSUFFICIENT`), guard `recursionLimit: 24`. | Chưa truyền `customFields` vào state/context; khi provider thất bại ở `PLAN` trả `stopReason: 'PROVIDER_OUTCOME_UNCERTAIN'` nhưng không tạo terminal state hữu ích. | **REUSE + EXTEND** |
| **Research Runner & Backup Switch** (`services/ai-service/src/learning-research/research-runner.service.ts`, `research-graph.ts`, `ai-capability.service.ts`) | Đã có `runLangGraphClaimed`, `stepIntents`, `readDebits`, CAS `'1->2'`. | **Defects thực tế trong source (đã kiểm chứng độc lập):** (1) `research-runner.service.ts:944` trả sớm khi `firstAttempt.kind === 'UNCERTAIN'` nên không vào Backup cho Gemini 503 `SENT/UNKNOWN`; (2) `research-runner.service.ts:980` & `ai-capability.service.ts:1136,1149` chặn `UNKNOWN` / `restartSafe`; (3) `research-runner.service.ts:958-960`, `ai-capability.service.ts:2485-2493`, `research-graph.ts:214-223,928-931` & `ai-policy.ts:342` (`maxOutputTokens: 3_000`) xung đột ngân sách suffix Backup (còn 4.800 sau PLAN 503); (4) `ai-capability.service.ts:1015` bỏ sót `'research-text'` & `research-runner.service.ts:974` thiếu chuẩn hóa `NETWORK/TRANSPORT_FAILURE -> PROVIDER`; (5) `research-runner.service.ts:1428-1430` trả `'UNCERTAIN'` khiến task treo tới 180s + `commitTerminal` chưa hỗ trợ `FAILED`; (6) `research-runner.service.ts:753-757` bỏ qua phase `VERIFYING`. | **FIX + EXTEND** |
| **G3 Durable Execution & Permits** (`learning-operator/jobs/*`, `research-task.service.ts`, `research-recovery.ts`) | Đã đạt CP1 & T5.2 real Neon/Redis/Kafka (`D7` PASS): advisory lock, 3-key Redis Lua permit `'RESEARCH'` cap `min(1, maxSlots-1)`, exact lease/outbox CAS, dispatcher expiry fix (§8.4). | Cần đưa `customFields` + `seeds` (max 5) vào `requestHash`; hỗ trợ terminal `FAILED` với safe reason code; thêm `researchMode` và `inputSummary` vào `ResearchViewV1` để UI lịch sử/retry hiển thị đầy đủ. | **REUSE + EXTEND** |
| **Central Provider Manager & Policy** (`ai-capability.service.ts`, `ai-policy.ts`, `provider-registry.ts`) | Đã có `researchFence`, task-wide ledger, OpenRouter operational route (`inclusionai/ling-3.2-flash:free` tại `antdigital/fp8`, ZDR, 0 USD) cho Companion, và `submitOpenRouterCapability` kiểm `backupConsent` (`profileVersion@routeHash`). | `AI_POLICY.research.backupEnabled` đang hardcode `false` (L64), chưa có env/policy gate có kiểm soát cho `research-text` Backup; chưa có endpoint trả Research capability/consent metadata (Primary + Backup disclosure & version hash) cho Web; `RESEARCH_RESULT_JSON_SCHEMA` chưa có các trường báo cáo mở rộng (methodology, comparisonMatrix, costBreakdown). | **EXTEND** |
| **Approved Publishers & Tools** (`publisher-manifest.ts`, `research-source-reader.ts`, `research-catalog-reader.ts`) | 6 publisher families đã duyệt (`postgresql-docs`, `w3c-standards`, `nodejs-docs`, `react-docs`, `owasp-cheatsheets`, `ietf-rfc`) + NexEdu public Catalog; 4 `STAGED_P1_PUBLISHERS` (`fastapi-docs`, `cloudflare-workers-docs`, `sqlite-docs`, `nestjs-docs`) đang `HOLD_SOURCE_RIGHTS`. | Chưa hỗ trợ tốt >2 seed URLs trong `searchPublisherIndex` ranking/dedupe; 4 staged publishers vẫn chờ PO source-rights approval (không tự bật). | **REUSE + EXTEND** |
| **Validator & Provenance** (`research-validator.ts`) | Kiểm chứng canonical `sources[]`, chặn fabricated IDs/URLs, kiểm version mismatch & bilingual semantic tokens, hạ `SUPPORTED` không nguồn về `INSUFFICIENT`. | Cần validate thêm các optional report fields mới (`comparisonMatrix`, `costBreakdown`, `methodologySummary`) để đảm bảo 100% evidence-backed và không có citation mồ côi. | **EXTEND** |
| **Shared Contracts** (`packages/types/src/learning-research.ts`) | Có `RESEARCH_BOUNDS`, `RESEARCH_GRAPH_BOUNDS`, `StartResearchInputV1`, `ResearchResultV1`, `ResearchViewV1`, `ResearchExecutionJournalV1`. | `maxSeeds` đang cố định `2`; thiếu `customFields` trong `projectConstraintsV1Schema` / `startResearchInputV1Schema`; thiếu `researchCapabilityViewV1Schema`; thiếu additive report fields cho PDF & Executive Summary. | **EXTEND** |
| **Research Controller, Learning Façade & Web BFF** (`research.controller.ts`, `agent-facade.controller.ts`, `learning-companion-bff.ts`) | Đã có `POST/GET .../research`, `GET .../:id`, `POST .../:id/cancel` đi qua Web BFF → Kong → Learning Façade → AI Service. | Thiếu: (1) `GET .../research/capabilities` trả consent/profile/backup/publishers metadata; (2) `GET .../research/:taskId/report.pdf` stream PDF có owner check & retention check; (3) thông điệp controller L223/L246 còn chứa chữ `"G4"`. | **EXTEND + FIX** |
| **Web UI Panel & Hook** (`deep-research-panel.tsx`, `use-deep-research.ts`, `agent-workspace.tsx`) | Đã có 3 mode pills, 4 ràng buộc cơ bản, 2 ô URL cố định, progress bar 5 bước, Blueprint view, nút `Sao chép Blueprint (Markdown)`. | **Nhiều gap UX/Product:** (1) Lộ tên nội bộ `Agent 2` (L309), `Agent 1` (L528); (2) Không có "Thêm trường tùy chỉnh" (custom key-value) và ẩn mất `appType`/`scaleOrCompliance`; (3) Cố định 2 ô URL (`seed1`, `seed2`), không có "Thêm URL tham khảo"; (4) Hardcode consent version trong `use-deep-research.ts:189-193`, không có Backup consent flow; (5) Không có danh sách lịch sử nghiên cứu (chỉ hiện `activeTask ?? latestTask`); (6) Không có nút tải PDF; (7) Không có thông báo terminal hữu ích + nút "Thử lại với cấu hình này" khi `FAILED`/`EXPIRED`/`PARTIAL`. | **EXTEND + FIX + BUILD NEW** |
| **PDF Report Engine** *(chưa tồn tại)* | `apps/web-client` chỉ có `pdfjs-dist` (để xem PDF); chưa có thư viện tạo PDF server-side nào trong workspace. | Chưa có bộ render PDF đa trang hỗ trợ tiếng Việt Unicode, TOC, bảng dài, clickable citations và sơ đồ kiến trúc vector. | **BUILD NEW** |
| **Agent 1 G5 Handoff & Follow-up** (`research-handoff.service.ts`, `companion.service.ts`) | Đã có atomic `JOIN_RESEARCH`, `resolvePriorJoinedResearch`, `evaluateResearchUseForAnswer`, `researchUseV1Schema` (`USED`/`IGNORED`), verified qua `D7`. | Cần giữ nguyên không regression; chỉ cần đảm bảo `formatReplySummary` trong `research-handoff.service.ts` không lộ raw enum (`APP_BLUEPRINT`, `EXTERNAL_ONLY`, `SUPPORTED`) khi render vào hội thoại Agent 1. | **REUSE + FIX (minor copy)** |
| **Legacy Fixed Runner (`FIXED_V1`)** (`research-runner.service.ts`) | Vẫn giữ cho task lịch sử không có `LANGGRAPH_V1` journal. | Chỉ **REMOVE** sau khi CP5 qualification hoàn tất và xác nhận 0 pending `FIXED_V1` tasks (không xóa trong đợt này để bảo đảm rollback an toàn). | **REUSE (DEFER REMOVE TO POST-CP5)** |

---

## 2. Target Product Architecture & Technical Decisions

### 2.1 End-to-End Target Architecture & Data Flow

```mermaid
flowchart LR
    UI["Web UI: App & Tech Research Advisor\n(Dynamic Form, Progress, History, Summary)"]
    BFF["Next.js Web BFF\n(Zod validate, proxy JSON & PDF stream)"]
    KONG["Kong Gateway\n(JWT -> x-user-id, x-user-role)"]
    FACADE["Learning Service Facade\n(Authz, forward /internal/*)"]
    AI_CTRL["AI ResearchController\n(Capabilities, Start, List, Detail, Cancel, PDF)"]
    DB["AI PostgreSQL\n(ResearchTask + Outbox v3 + CPM Ledger)"]
    G3["G3 Kafka Worker + Redis Permit\n(Research cap=1, Agent 1 headroom>=1)"]
    GRAPH["LangGraph StateGraph\n(load->plan->act->observe->decide->synth->validate)"]
    CPM["Central Provider Manager\n(Gemini Primary + Authorized OpenRouter Backup)"]
    TOOLS["Approved Read Tools\n(Pinned HTTPS Publishers + Public Catalog)"]
    PDF["Server-side PDF Renderer\n(pdfmake + Noto Sans + SVG Diagram)"]
    A1["Agent 1 Companion\n(G5 Atomic JOIN + Verified Follow-up)"]

    UI --> BFF --> KONG --> FACADE --> AI_CTRL
    AI_CTRL <--> DB
    AI_CTRL --> PDF
    DB --> G3 --> GRAPH
    GRAPH --> CPM
    GRAPH --> TOOLS
    GRAPH --> DB
    DB --> A1
```

### 2.2 Decision 1 — Task-Level Multi-Provider Fallback & Terminal UX Safety

#### A. Sửa các defect cốt lõi trong Gemini → OpenRouter Task-Level Switch (`research-runner.service.ts`, `ai-capability.service.ts`, `research-graph.ts`)

1. **Cho phép `SENT/UNKNOWN` bước vào đánh giá Backup ở cả Runner lẫn CPM (theo PO Amendment 2026-11-17 & Standards §10.1):**
   - Trong `research-runner.service.ts`: Khi `firstAttempt.kind === 'UNCERTAIN'` hoặc `'FAILED'` trên `initialKind === 'PRIMARY'`, **không** return sớm trước khi kiểm tra Backup eligibility; chuẩn hóa `origin: projection.providerFailure.errorOrigin === 'NETWORK' && projection.providerFailure.category === 'TRANSPORT_FAILURE' ? 'PROVIDER' : ...` (khớp `ai-capability.service.ts:1155`).
   - Trong `ai-capability.service.ts`:
     - L1015: bổ sung `'research-text'` vào `['companion-text', 'operator-decision', 'research-text']` để `PROJECT_PROVIDER_HOLD` / `PROJECT_QUOTA_EXCEEDED` ghi `providerFailure` thay vì throw sớm không có projection.
     - L1136 & L1149 (`assertOperationalBackup` cho `'research-text'`): cho phép `!['FAILED', 'UNKNOWN'].includes(source.status)` và `restartSafe: true` (an toàn vì Research 100% read-only, 0 native Owner effect), trong khi giữ nguyên original `AiProviderRequest` + `AiProviderAttempt` + reservation bất biến (zero refund, zero replay).
     - Backup dùng `inferenceEpoch = 2`, deterministic `deriveResearchCapabilityRequestIdV2(..., 'BACKUP')` mới, và `backupClaims['1->2']` bền vững ghi trước dispatch qua CAS.
2. **Adaptive Suffix Budget Allocation & OpenRouter `3_000`-token Cap:**
   - Khi Gemini `PLAN` để lại `SENT/UNKNOWN` (đã trừ 2 physical calls và 1.200 output tokens reserved), ngân sách còn lại là **4 physical calls** và **4.800 output tokens**.
   - `loadOpenRouterCapabilityProfile` (`ai-policy.ts:342`) và `dispatchOpenRouter` (`ai-capability.service.ts:1817`) giới hạn `maxOutputTokens = 3_000`. Do đó, trên OpenRouter (`1 physical call / turn`, không cần `COUNT_TOKENS`):
     - `PLAN` suffix cần `3 calls` (`PLAN + DECIDE + SYNTH`) với `PLAN <= 1_000`, `DECIDE = 300`, `SYNTH = Math.min(3_000, remainingOutputTokens - 1_300)` (yêu cầu tối thiểu `PLAN >= 800`, `DECIDE >= 300`, `SYNTH >= 2_500`, tức tối thiểu `3_600` output tokens cho 3-turn suffix).
     - `DECIDE` suffix cần `2 calls` và tối thiểu `300 + 2_500 = 2_800` output tokens.
     - `SYNTH` suffix cần `1 call` với `Math.min(3_000, remainingOutputTokens)` (tối thiểu `2_500` output tokens).
   - Đồng bộ cả 3 nơi đang hardcode ngưỡng `4_800`/`4_500`: (a) `assertResearchDispatchBudget` (`ai-capability.service.ts:2485-2493`) dùng adaptive minimum suffix cho `providerKind === 'BACKUP'`, vẫn giữ chặt trần tổng `<= 6 calls / 24_000 input / 6_000 output / 0 USD`; (b) `research-graph.ts:214-223,928-931` tham số hóa ngưỡng tối thiểu cho `inferenceWorkflowEpoch >= 2` (`2_800` cho DECIDE+SYNTH, `2_500` cho SYNTH) và đọc `physicalCallsPerTurn` động (`1` cho Backup, `2` cho Primary); (c) `research-runner.service.ts:1031-1033` khấu trừ cả Gemini reserved tokens vào graph budget và cập nhật `inferenceWorkflowEpoch: 2` về graph state.
3. **Config-Gated Policy cho `research-text` Backup (Giữ `HOLD` mặc định):**
   - Trong `ai-policy.ts`, thay `backupEnabled: false` cứng bằng `isResearchBackupEnabled(env)` kiểm tra **đồng thời** `NEXEDU_RESEARCH_BACKUP_ENABLED === 'true'`, `NEXEDU_INFERENCE_FALLBACK_ENABLED === 'true'`, và `loadOpenRouterCapabilityProfile('research-text', ...).enabled && configured` (tránh drift giữa `/capabilities` và CPM dispatch), **mặc định luôn `false`** cho tới khi PO cấp quyền LIVE.
   - Bổ sung `GET /internal/learning-companion/research/capabilities` (qua Learning Façade `GET /api/learning-companion/research/capabilities` & Web BFF `GET /api/learning-companion/research/capabilities`) trả `ResearchCapabilityViewV1`:
     - `primary`: `{ available, profileVersion, termsVersion, disclosure }`
     - `backup`: `{ available, profileVersion, termsVersion, disclosure }` (chỉ `available: true` khi `isResearchBackupEnabled` đạt; `profileVersion` đã kèm `@routeHash` 32-hex đúng contract CPM `ai-capability.service.ts:968`). Không bao giờ trả `apiKey`, `projectId`, `accountAlias`, `endpoint`, hoặc `endpointTag`.
     - `limits`: `{ maxGoalLength, maxSeeds, maxCustomFields, hardDeadlineMs }`
     - `approvedPublishers`: danh sách `{ publisherKey, label, host }`.
   - Trên UI, khi `backup.available === true`, hiển thị checkbox **opt-in độc lập** cho nhà cung cấp dự phòng (nếu user không tick Backup vẫn được chạy Gemini Primary bình thường). Nếu `/capabilities` chưa tải xong hoặc lỗi, nút submit **fail-closed (disabled)** kèm nút tải lại — tuyệt đối không hardcode `termsVersion`/`profileVersion`.

#### B. Terminal State Ngay Lập Tức Khi Provider Không Khả Dụng (Loại bỏ chờ vô nghĩa 166s)

- Khi `PLAN`, `DECIDE`, hoặc `SYNTH` kết thúc thất bại (`PROVIDER_UNAVAILABLE`, `PROVIDER_QUOTA`, `PROVIDER_OUTCOME_UNCERTAIN`) và Backup không được bật / không đủ quyền / đã dùng hết:
  - **Trường hợp đã có verified evidence (`evidenceRefs.length > 0`, ví dụ lỗi tại `DECIDE` hoặc `SYNTH`):** `ResearchRunnerService` commit ngay terminal status `PARTIAL` với `reason: 'SYNTHESIS_FALLBACK'` và `result` chứa danh sách bằng chứng đã thu thập + thông báo giới hạn tiếng Việt rõ ràng.
  - **Trường hợp chưa có evidence (`evidenceRefs.length === 0`, ví dụ lỗi tại `PLAN` như ca LIVE §8.4):** `ResearchRunnerService` gọi `commitTerminalFailed` (mở rộng từ `commitTerminal`) commit ngay trong cùng CAS transaction: `status: 'FAILED'`, `phase: 'TERMINAL'`, `reason: 'PROVIDER_TEMPORARILY_UNAVAILABLE'` (hoặc `'PROVIDER_QUOTA_EXHAUSTED'`), `result: null`, `resultHash: null`, `workflowEpoch: { increment: 1 }` (fence mọi callback đến muộn), `leaseUntil: null`, `handoffStatus: 'REJECTED'` (và **không** enqueue `JOIN_RESEARCH`), đồng thời giữ nguyên toàn bộ CPM `AiProviderRequest`/`AiProviderAttempt` ở trạng thái `UNKNOWN` để đối soát. G3 `reconcileResearchRunOutbox` (`research-recovery.ts:149`) sẽ đóng outbox job sạch sẽ với `lastErrorCode: 'TASK_FAILED'`.
  - **Kết quả UX:** Thời gian phản hồi khi Gemini 503 giảm từ **~180 giây (timeout)** xuống còn **~15 giây** với thông báo tiếng Việt thân thiện và nút **"Thử lại với cấu hình này"**.

#### C. Đánh giá Deadline 180 giây và UX cho Nghiên cứu Chuyên sâu

| Khía cạnh | Đánh giá thực tế từ Evidence & Source | Quyết định kiến trúc |
|---|---|---|
| **Latency thực tế** | Các ca LIVE thành công (§2–§3) hoàn tất trong **32.8s – 54.3s** (dưới 1/3 hạn mức 180s). Ca 179.8s ở §8.4 là do bug treo sau 503 ở PLAN, **không** phải do nghiên cứu thật cần >180s. | **Giữ nguyên `hardDeadlineMs = 180_000` (180s) và `p95TargetMs = 120_000` (120s)** theo đúng Phase 3 §7 để không làm vô hiệu hóa baseline và tránh tăng rủi ro giữ Redis Research slot (`cap = 1`) quá lâu. |
| **UX trong lúc chờ** | Hiện tại `cursorToTaskPhase` bỏ qua bước `VERIFYING` (UI nhảy cóc từ `COLLECTING` sang `SYNTHESIZING`), và không hiển thị thời gian đã chạy / bước đang thực hiện. | Sửa `cursorToTaskPhase`: `PLAN -> PLANNING`, `ACT -> COLLECTING`, `OBSERVE|DECIDE -> VERIFYING`, `SYNTHESIZE|VALIDATE -> SYNTHESIZING`. Thêm đồng hồ đếm thời gian đã chạy + mô tả tiến trình thực theo phase. |
| **Nếu tương lai cần Deep Research >180s** | Tăng lên 240s–300s sẽ: (1) cần PO amendment cho §7 (`p95 ≤ 120s` / deadline 180s); (2) tăng thời gian giữ single Research Redis permit slot (làm tăng xác suất 429 `BUSY` nếu nhiều actor); (3) không tăng cost trực tiếp vì physical/token caps vẫn 6 calls / 24K / 6K, nhưng tăng thời gian mở lease/heartbeat (8–10 lần renew). | **Không tự tăng 180s.** Ghi nhận sẵn **Optional Amendment Profile (`DEEP_EXTENDED_240S`)** để PO quyết định sau khi có dữ liệu `n≥20` p95 thực tế. |

---

### 2.3 Decision 2 — Dynamic Research Form & UX Architecture

Tuân thủ `nexedu-ui-system`, `ui-layout`, và `Global User-Facing Error & Information Disclosure Policy`:

1. **Product Branding & Zero Internal Jargon:**
   - Tiêu đề panel: **"Tư vấn Nghiên cứu Ứng dụng & Công nghệ"** (English mode: *App & Technology Research Advisor*).
   - Badge nguồn: **"Tài liệu kỹ thuật chính thức & Catalog NexEdu"**.
   - Badge bàn giao: **"Đã lưu vào hội thoại"** (thay cho `"Đã bàn giao cho Agent 1"`).
   - Nút mở panel trong `agent-workspace.tsx`: **"Nghiên cứu công nghệ"**.
   - Loại bỏ toàn bộ chuỗi `Agent 2`, `Agent 1`, `G4`, `G5`, và raw enum (`APP_BLUEPRINT`, `COMPLETED`, `SYNTHESIS_FALLBACK`) khỏi UI, controller user-facing messages, Markdown export và PDF export.

2. **Dynamic Form Schema (`packages/types/src/learning-research.ts`):**
   - Mở rộng `RESEARCH_BOUNDS.maxSeeds`: `2` → `5` (backward compatible; `maxSourceGets: 8` vẫn là trần đọc thực tế).
   - Thêm `RESEARCH_BOUNDS.maxCustomFields: 8`, `maxCustomFieldLabelLength: 60`, `maxCustomFieldValueLength: 240`.
   - Thêm `researchCustomFieldV1Schema`:
     ```ts
     export const researchCustomFieldV1Schema = z.object({
       label: z.string().trim().min(1).max(60),
       value: z.string().trim().min(1).max(240),
     }).strict();
     ```
   - Mở rộng `projectConstraintsV1Schema` (tất cả optional, tương thích ngược 100%):
     - Giữ 6 trường chuẩn (`appType`, `teamSize`, `skillLevel`, `timeline`, `budget`, `scaleOrCompliance`) — và đưa `appType` + `scaleOrCompliance` ra UI (trong nhóm "Ràng buộc dự án").
     - Thêm `customFields: z.array(researchCustomFieldV1Schema).max(8).optional()`.
   - **Backend Persistence & Propagation:**
     - `ResearchTaskService.startResearch` tự động lưu `constraints.customFields` và `seeds` (0–5) vào `ResearchTask.input`, đưa vào `requestHash` (đảm bảo `409 REQUEST_MISMATCH` nếu đổi customFields/seeds với cùng `requestId`).
     - Validate `seeds`: giữ nguyên `https://` + `validatePublicHttpsUrl` + `matchApprovedPublisherUrl` (SSRF protection & allowlist). Nếu người dùng nhập URL hợp lệ HTTPS nhưng ngoài danh sách publisher được duyệt, UI cảnh báo inline ngay trước khi submit, và server fail-closed/ghi limitation minh bạch theo contract hiện hành (không bao giờ fetch host ngoài allowlist).
     - `ResearchGraphService` & `ProviderRegistryService` truyền `customFields` vào `research.plan.v2`, `research.next-action.v1`, và `research.synthesize.v1` dưới dạng JSON data (đóng khung untrusted data, kèm chỉ dẫn model ánh xạ ràng buộc tùy chỉnh vào `subQuestions`, `projectFrame.assumptionsAndConstraints`, `stackRecommendations`, và `limitations` nếu nguồn không phủ được).

3. **Tương tác Form Động (Modular Subcomponents dưới `apps/web-client/src/components/roadmap/personal/operator/research/`):**
   - Tách `deep-research-panel.tsx` (hiện 914 dòng) thành các module gọn, đúng trách nhiệm theo *Repository Organization Rules*:
     - `research-form.tsx`: Chế độ nghiên cứu, mục tiêu, ràng buộc mặc định, **Custom Fields Editor** ("+ Thêm trường tùy chỉnh", gợi ý nhanh như *Ngôn ngữ lập trình*, *Nền tảng*, *Yêu cầu đặc biệt*, sửa/xóa/di chuyển Lên-Xuống bằng nút có `aria-label` chuẩn keyboard accessibility), **Dynamic Seed URLs Editor** ("+ Thêm URL tham khảo" tới tối đa 5 ô, thêm/sửa/xóa/sắp xếp, inline validation HTTPS + domain hint), chọn ngôn ngữ, consent checkbox (và Backup disclosure khi khả dụng).
     - `research-progress.tsx`: Thanh tiến trình 5 bước thực (`Đang xếp hàng → Lập kế hoạch → Đọc nguồn → Xác minh → Tổng hợp`), bộ đếm thời gian chạy, nút `Dừng nghiên cứu`, và banner trạng thái kết thúc (`Hoàn thành`, `Hoàn thành một phần`, `Chưa hoàn tất`, `Đã dừng`, `Hết thời gian`) kèm giải thích tiếng Việt an toàn và nút **"Thử lại với cấu hình này"**.
     - `research-result-summary.tsx`: Web Executive Summary (xem §2.4), nút **"Tải báo cáo PDF"**, **"Sao chép Markdown"**, và nút **"Hỏi tiếp trong hội thoại"**.
     - `research-history-list.tsx`: Danh sách lịch sử các lượt nghiên cứu trong hội thoại (dùng `tasks[]` từ `useDeepResearch`), hiển thị tiêu đề rút gọn, chế độ, badge trạng thái, thời gian, cho phép chuyển đổi xem lại bất kỳ lượt nào sau reload.

---

### 2.4 Decision 3 — Canonical Research Result, Report Architecture & PDF Engine

#### A. Nghiên cứu Best Practices & Lựa chọn Report Architecture

Kết hợp 3 chuẩn công nghiệp phù hợp cho báo cáo kỹ thuật & quyết định công nghệ:
1. **arc42 Architecture Documentation:** Cấu trúc 12 ngăn tinh gọn — tập trung vào *Introduction & Goals (1)*, *Constraints (2)*, *Solution Strategy (4)*, *Building Block & Runtime Flow (5–6)*, *Deployment (7)*, *Crosscutting Security/Testing (8)*, *Architecture Decisions (9)*, *Risks & Technical Debt (11)*.
2. **IEEE / NIST Technical Research Reporting:** Cấu trúc khoa học có truy xuất nguồn gốc — *Executive Summary*, *Problem Statement & Scope*, *Research Methodology & Source Coverage*, *Verified Evidence & Findings*, *Limitations & Open Questions*, *References (numbered citations with access timestamps & license/rights)*.
3. **Architecture Decision Records (ADR — Michael Nygard):** Cấu trúc quyết định rõ đánh đổi — *Context*, *Options Evaluated*, *Comparison Matrix*, *Decision & Rationale*, *Consequences & Trade-offs*.

#### B. Canonical `ResearchResultV1` — Một Nguồn Dữ Liệu Duy Nhất cho Web, PDF & Agent 1

Mở rộng **additive & optional** trên `researchResultV1Schema` trong `packages/types/src/learning-research.ts` (không đổi tên hay xóa bất kỳ trường hiện có nào, giữ 100% tương thích ngược):

| Trường mới (optional) | Mục đích, Zod Bounds & Provenance Rule | Dùng cho chế độ |
|---|---|---|
| `reportMeta?: { researchMode, generatedAt, customConstraintsApplied?: Array<{ label, value }> }` | Lưu ngữ cảnh & ràng buộc đã áp dụng (**server-attached only**, 0 LLM tokens; dùng trực tiếp `result.status` thay vì nhân đôi enum coverage). | Tất cả 3 chế độ |
| `methodologySummary?: { approach: string; publishersQueried: string[]; sourceCount: number; adaptiveFollowUpUsed: boolean }` | Tóm tắt phương pháp nghiên cứu (**server-attached only** từ `ResearchExecutionJournalV1` + `evidenceRefs`, 0 LLM tokens, bảo đảm 100% trung thực). | Tất cả 3 chế độ |
| `comparisonMatrix?: Array<{ optionName: string; criteria: Array<{ criterion: string; assessment: string; rating: 'STRONG' \| 'MODERATE' \| 'WEAK' \| 'UNKNOWN' }>; bestFor: string; limitations: string; evidenceIds: string[] }>` | Bảng so sánh nhiều tiêu chí có giới hạn chặt để không tràn Backup `3_000` tokens: `max(4)` options, `criteria: max(5)` (`criterion: max(80)`, `assessment: max(160)`), `bestFor/limitations: max(200)`, `evidenceIds: max(4)`. Validator yêu cầu `evidenceIds.length >= 1` cho rating khác `'UNKNOWN'`, đồng bộ `hasCanonicalEvidenceCoverage` trong `research-handoff.service.ts`. | `TECH_DECISION` (chính; bỏ qua ở `APP_BLUEPRINT`/`PROJECT_TO_SKILL` để tiết kiệm output tokens) |
| `blueprint.databaseAndDataModel?: { storageStrategy: string; keyEntitiesOrPatterns: string[]; backupAndIntegrity: string; evidenceIds: string[] }` | Chuyên mục Cơ sở dữ liệu & mô hình dữ liệu (`storageStrategy: max(300)`, `keyEntitiesOrPatterns: max(5)` × `max(120)`, `backupAndIntegrity: max(300)`, `evidenceIds: max(4)`). | `APP_BLUEPRINT` (bỏ qua ở `TECH_DECISION`/`PROJECT_TO_SKILL`) |

**Cấu trúc Ánh xạ 3 Chế độ (Web Executive Summary vs Full PDF Report):**

| Mục báo cáo | Web Executive Summary (Gọn, đọc nhanh) | Full PDF Research Report (Đa trang, chuẩn in ấn) |
|---|---|---|
| **Trang bìa & Mục lục (TOC)** | Header card: Tiêu đề, Chế độ, Trạng thái (`Hoàn thành` / `Một phần`), Ngày nghiên cứu. | Trang bìa NexEdu + Metadata bảng (Mục tiêu, Ràng buộc, Custom Fields, Trạng thái, Ngày tạo) + Banner cảnh báo nếu `PARTIAL` + **Mục lục tự động (TOC) có số trang & link nội bộ**. |
| **1. Tóm tắt điều hành (Executive Summary)** | Khối **Kết luận chính** nổi bật (khuyến nghị, stack tóm tắt, lý do). | Tổng quan quyết định chính, kiến trúc đề xuất & tóm tắt khuyến nghị. |
| **2. Bài toán, Phạm vi & Ràng buộc** | Chip ràng buộc tóm tắt. | Problem Statement, Functional/Non-Functional Goals, Default & **Custom Fields** người dùng nhập, Giả định & Giới hạn phạm vi. |
| **3. Phương pháp & Độ phủ nguồn** | Badge số nguồn đã xác minh. | Bảng phương pháp nghiên cứu (từ server journal: các nhóm nguồn đã tra cứu, số lượng bằng chứng, có/không lượt tìm bổ sung thích ứng). |
| **4. Đánh giá công nghệ & Ma trận so sánh** | Bảng Tech Stack rút gọn + bảng So sánh (cho `TECH_DECISION`). | Bảng **Comparison Matrix** đầy đủ (lặp header qua trang) + phân tích từng phương án & điều kiện áp dụng (`bestFor` / `when to choose alternative`). |
| **5. Kiến trúc đề xuất & Sơ đồ thành phần** | Tên mẫu kiến trúc + luồng các bước dạng pills. | Phân tích kiến trúc (arc42) + **Sơ đồ kiến trúc Vector SVG** (render deterministically từ `componentFlow` & `stackRecommendations`) + bảng Tech Stack chi tiết có citation `[1], [2]`. |
| **6. Cơ sở dữ liệu, Bảo mật, Triển khai & Chi phí** | 3 thẻ tóm tắt `Triển khai`, `Bảo mật`, `Chi phí`. | Chi tiết Database & Integrity, Security & Testing Baseline (OWASP/WCAG/RFC), Deployment & Scaling, và Conditional Cost Estimate (ghi rõ điều kiện/tier/unknown). |
| **7. Lộ trình MVP, Rủi ro & Kỹ năng cần học** | 2 cột `Trong MVP` / `Hoãn sau MVP` + danh sách Catalog Skills. | MVP Scope vs Deferred, Milestones theo tuần/giai đoạn, Technical Risks & Mitigations, và lộ trình Kỹ năng (`CORE`/`RECOMMENDED`/`OPTIONAL` kèm link Catalog NexEdu). |
| **8. Bằng chứng, Mâu thuẫn & Giới hạn** | Danh sách Findings có badge + khối Giới hạn. | Toàn bộ Verified Findings phân theo `SUPPORTED`/`CONFLICTING`/`INSUFFICIENT`, Conflicts, Limitations trung thực (đặc biệt nhấn mạnh khi `PARTIAL`), và Next Check. |
| **9. Tài liệu tham khảo (References)** | Danh sách nguồn rút gọn có link mở tab mới. | Bảng References đánh số `[1]..[N]` gồm Tiêu đề, Nhà xuất bản, Phiên bản, Thời điểm truy xuất, License/Rights và **clickable HTTPS hyperlink** hợp lệ. |

*(Ghi chú: Chế độ `TECH_DECISION` nhấn mạnh mục 4 & 8 và tự động ẩn mục 6–7 nếu không áp dụng; `PROJECT_TO_SKILL` nhấn mạnh mục 7 Kỹ năng & Catalog Mapping.)*

#### C. Lựa chọn Thư viện PDF — Trade-off Analysis

| Tiêu chí | **`pdfmake` (RECOMMENDED)** | `@react-pdf/renderer` | Playwright (Chromium HTML→PDF) | Typst (Rust CLI/WASM) |
|---|---|---|---|---|
| **Unicode tiếng Việt** | Hoàn hảo khi bundle `Noto Sans` TTF (SIL OFL) vào `services/ai-service/assets/fonts/`. | Tốt sau khi đăng ký font; dễ lỗi line-breaking tiếng Việt ở bản cũ. | Hoàn hảo (system fonts). | Hoàn hảo. |
| **Bảng dài đa trang (`headerRows`)** | **Native** (`headerRows: 1`, `dontBreakRows: true`, tự ngắt trang sạch). | Không có `<table>` native; phải tự ghép Flexbox dễ vỡ bảng dài. | Tốt qua CSS `thead { display: table-header-group }`. | Rất tốt. |
| **Mục lục tự động (TOC) & Page Numbers** | **Native** (`toc`, `tocItem`, `footer: (currentPage, pageCount)`). | Phải tự tính 2-pass thủ công. | Không có TOC số trang tự động (phải dùng Paged.js). | Native. |
| **Clickable Hyperlinks & Inline SVG** | **Native** (`{ text, link }` và `{ svg: '...' }`). | Có `<Link>` và `<Svg>` giới hạn subset. | Native. | Native. |
| **Footprint & Runtime (NestJS / Docker)** | **~15–25 MB RAM, 30–150 ms**, pure Node.js, zero binary ngoài. | ~30–50 MB RAM, cần React JSX trong backend hoặc chạy ở web-client. | **300–500 MB RAM**, cần cài Chromium binary trong container `ai-service`. | Cần cài Rust binary/CLI trên host & Docker image. |
| **Kiểm soát Bảo mật & Owner Boundary** | Render trực tiếp trong `ai-service` (chủ sở hữu `ResearchTask`), **zero SSRF/XSS** vì không chạy HTML/JS engine. | An toàn, nhưng tăng complexity nếu đặt ở BFF. | Rủi ro HTML/CSS injection nếu không escape kỹ; tốn tài nguyên. | Cần quản lý subprocess/sandbox. |

**Quyết định:** Chọn **`pdfmake`** (server-side trong `services/ai-service`, pure Node.js, on-demand deterministic rendering từ canonical `ResearchResultV1`, không cần object storage/S3 mới, không lưu file rác trên đĩa).

#### D. Architecture Diagram trong PDF (Evidence-Backed Deterministic `pdfmake` Canvas/Text Diagram)

Thay vì để LLM sinh mã Mermaid (dễ lỗi syntax hoặc bịa thêm service không có trong evidence) hoặc dùng `{ svg: '...' }` qua `svg-to-pdfkit` (có rủi ro fallback về WinAnsi Helvetica làm lỗi dấu tiếng Việt), xây dựng một helper thuần túy (`research-diagram-pdf.ts`, ~120 dòng) sinh trực tiếp **native `pdfmake` `canvas` + `text` layout nodes** dùng font `NotoSans` đã đăng ký:
- `blueprint.architectureOverview.componentFlow` (tối đa 6 bước) → sơ đồ khối sạch theo bảng màu xanh NexEdu (`#1d4ed8`, `#eff6ff`, `#1e293b`), mũi tên vector rõ ràng, tự xuống dòng chữ tiếng Việt chuẩn 100% Unicode.
- `blueprint.stackRecommendations` → các thẻ tầng kiến trúc (Frontend / Backend / Database / Auth / Hosting) gắn nhãn lựa chọn chính đã xác minh.
- Nếu không có `blueprint` (ví dụ `TECH_DECISION` thuần hoặc `PARTIAL` không có kiến trúc), bỏ qua sơ đồ một cách tự nhiên — **tuyệt đối không vẽ sơ đồ giả**.
- Toàn bộ hyperlinks trong PDF được guard chỉ gán `{ text, link }` khi URL bắt đầu bằng `https://` (các item NexEdu Catalog dạng `/roadmaps/...` hiển thị dưới dạng nhãn tên lộ trình an toàn, tránh broken relative PDF URI).

#### E. Quyền truy cập, Binary Proxy & Retention cho PDF Endpoint

- AI Service internal endpoint: `GET /internal/learning-companion/conversations/:conversationId/research/:researchTaskId/report.pdf` (và standalone `GET /internal/learning-research/tasks/:researchTaskId/report.pdf`).
- Learning Façade (`@Controller('api/learning-companion')`, Kong external path `/learning/api/learning-companion/...`): `GET /api/learning-companion/conversations/:conversationId/research/:researchTaskId/report.pdf` dùng `AgentAiClient.requestBinary()` mới (vì `AgentAiClient.request()` hiện chỉ parse JSON và giới hạn `512 KiB`; `requestBinary` hỗ trợ `maxResponseBytes = 5 * 1024 * 1024`, xác minh `Content-Type: application/pdf` khi `200`, và parse JSON error envelope an toàn khi `404`/`409`/`410`/`503`).
- Web BFF: `GET /api/learning-companion/conversations/[id]/research/[taskId]/report.pdf` dùng helper `fetchAuthenticatedResearchReportPdf()` mới trong `apps/web-client/src/lib/server/api-client.ts` (tương tự `fetchAuthenticatedCompanionAttachment`, kiểm JWT + `x-expected-user-id`, `redirect: 'error'`, stream binary `application/pdf`).
- **Security & Retention Guards (Thứ tự ưu tiên bắt buộc):**
  1. Xác thực JWT qua Kong → `x-user-id` khớp `ResearchTask.ownerId` và `conversationId` khớp `ResearchTask.conversationId` → sai trả `404 NOT_FOUND`.
  2. Kiểm tra `ResearchTask.workingExpiresAt <= now` (7 ngày payload retention theo AGENT-POLICY §9) **trước** kiểm tra `result == null` → quá hạn trả `410 GONE` với thông báo *"Báo cáo chi tiết đã hết thời hạn lưu trữ 7 ngày."*
  3. Kiểm tra `status` thuộc `['COMPLETED', 'PARTIAL']` và `result != null` → chưa sẵn sàng trả `409 CONFLICT` với thông báo tiếng Việt an toàn.
  4. Response headers: `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="nexedu-research-<shortId>.pdf"`, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`.

---

## 3. Detailed Work Packages & Execution Order

Tổng cộng **6 Work Packages (WP-F1 → WP-F6)**, chia theo thứ tự ưu tiên và dependency để nghiệm thu độc lập từng phần mà **không làm Agent 1 regression**.

```mermaid
flowchart LR
    WPF1["WP-F1 (P0)\nRuntime Fallback,\nTerminal State & Capabilities"]
    WPF2["WP-F2 (P0)\nDynamic Input Contract\n& Backend Propagation"]
    WPF3["WP-F3 (P1)\nDynamic Form UI,\nBranding & History"]
    WPF4["WP-F4 (P1)\nCanonical Report Schema\n& Web Summary"]
    WPF5["WP-F5 (P1)\nPDF Report Engine\n& Download Flow"]
    WPF6["WP-F6 (P2)\nVerification, Triage\n& LIVE Readiness"]

    WPF1 --> WPF3
    WPF2 --> WPF3
    WPF2 --> WPF4
    WPF4 --> WPF5
    WPF3 --> WPF6
    WPF5 --> WPF6
```

---

### WP-F1 (P0) · AI Runtime Multi-Provider Fallback, Fast Terminalization & Capability Endpoint

**Estimated Effort:** 2–3 ngày công · **Dependencies:** None (nền tảng CP0–CP4 đã xong) · **Checkpoint:** `CP-F1`

#### Task F1.1: Sửa Task-Level Gemini → OpenRouter Backup Switch (`SENT/UNKNOWN` + Adaptive Suffix Budget + CPM/Graph Sync)
**Files:**
- Modify: `services/ai-service/src/learning-research/research-runner.service.ts` (lines 933–1044, 1077, 1394)
- Modify: `services/ai-service/src/capabilities/ai-capability.service.ts` (lines 1015, 1136, 1149, 2485–2493)
- Modify: `services/ai-service/src/learning-research/research-graph.ts` (lines 214–223, 928–931)
- Modify: `services/ai-service/src/agent-core/policies/ai-policy.ts` (lines 60–69, thêm `isResearchBackupEnabled`)
- Test: `services/ai-service/test/learning-research/research-wp2-runtime.test.ts`

**Interfaces:**
- Consumes: `AiCapabilityService.getUsageProjection`, `AiCapabilityService.submitOpenRouterCapability`, `classifyInferenceFallback`, `loadOpenRouterCapabilityProfile`
- Produces: `isResearchBackupEnabled(env?: NodeJS.ProcessEnv): boolean`, adaptive Backup suffix allocator (cap OpenRouter `SYNTH <= 3_000`, min `2_500`) trong `invokeGraphModel`, `assertResearchDispatchBudget`, và `ResearchGraphService`

- [ ] **Step 1:** Viết failing tests trong `research-wp2-runtime.test.ts`:
  - `test_backup_switch_triggers_on_primary_plan_503_sent_unknown_with_adaptive_output_budget`: Gemini `PLAN` trả `UNKNOWN` (2 calls, 1.200 output reserved) + Backup enabled & consented → switch `'1->2'` thành công với `PLAN(<=1000) + DECIDE(300) + SYNTH(<=3000)`, cập nhật `inferenceWorkflowEpoch = 2` và `physicalCallsPerTurn = 1` trong graph, giữ nguyên original `SENT/UNKNOWN` request ID & reservation.
  - `test_backup_switch_triggers_on_project_hold_and_network_transport_failure`: Kiểm chứng `ai-capability.service.ts:1015` và chuẩn hóa `NETWORK/TRANSPORT_FAILURE -> PROVIDER`.
  - `test_backup_switch_blocked_when_policy_disabled_or_missing_backup_consent`: Backup mặc định OFF hoặc thiếu `backupConsent` → 0 Backup calls.
  - `test_backup_switch_blocked_when_remaining_output_below_minimum_viable_suffix`: Còn `< 3_600` output tokens tại `PLAN` → fail-closed, 0 Backup calls.
- [ ] **Step 2:** Chạy `pnpm --filter @lms/ai-service exec vitest run test/learning-research/research-wp2-runtime.test.ts` → verify FAIL.
- [ ] **Step 3:** Implement `isResearchBackupEnabled` trong `ai-policy.ts` (kiểm `NEXEDU_RESEARCH_BACKUP_ENABLED === 'true'` && `NEXEDU_INFERENCE_FALLBACK_ENABLED === 'true'` && `loadOpenRouterCapabilityProfile('research-text', ...).enabled && configured`). Cập nhật `ai-capability.service.ts` (L1015, L1136, L1149, L2485–2493), `research-graph.ts` (L214–223, L928–931), và `research-runner.service.ts` (L933–1044, L1077, L1394).
- [ ] **Step 4:** Chạy lại Vitest → verify PASS.

#### Task F1.2: Immediate Terminal State (`commitTerminalFailed`) khi Provider Unavailable & Real `VERIFYING` Phase Mapping
**Files:**
- Modify: `services/ai-service/src/learning-research/research-runner.service.ts` (lines 606–707, 753–757, 1428–1446)
- Modify: `services/ai-service/src/learning-research/research-graph.ts` (emit `OBSERVE`/`DECIDE` checkpoint + explicit `PROVIDER_TEMPORARILY_UNAVAILABLE` stop reason)
- Test: `services/ai-service/test/learning-research/research-wp2-runtime.test.ts`

**Interfaces:**
- Produces: `cursorToTaskPhase` ánh xạ đầy đủ `PLAN -> PLANNING`, `ACT -> COLLECTING`, `OBSERVE | DECIDE -> VERIFYING`, `SYNTHESIZE | VALIDATE -> SYNTHESIZING`; `commitTerminalFailed` commit `status: 'FAILED'`, `result: null`, `workflowEpoch: { increment: 1 }`, `handoffStatus: 'REJECTED'`, zero `JOIN_RESEARCH` enqueue, giữ nguyên CPM `UNKNOWN` journal.

- [ ] **Step 1:** Viết failing tests:
  - `test_plan_provider_503_with_backup_off_commits_terminal_failed_immediately`: Không để task kẹt `PLANNING` chờ 180s; commit `status: 'FAILED'`, `phase: 'TERMINAL'`, `reason: 'PROVIDER_TEMPORARILY_UNAVAILABLE'`, `workflowEpoch` tăng 1, `handoffStatus: 'REJECTED'`, 0 `JOIN_RESEARCH` outbox row, giữ nguyên CPM `UNKNOWN` journal.
  - `test_synth_provider_503_with_evidence_commits_partial_immediately`: Đã có evidence → commit `status: 'PARTIAL'`, `reason: 'SYNTHESIS_FALLBACK'`, giữ nguyên danh sách nguồn xác minh.
  - `test_observe_and_decide_cursors_persist_verifying_phase`: Xác nhận DB `status`/`phase` chuyển qua `VERIFYING` trước `SYNTHESIZING`.
- [ ] **Step 2:** Chạy Vitest → verify FAIL.
- [ ] **Step 3:** Sửa `cursorToTaskPhase`, thêm `commitTerminalFailed` và cập nhật nhánh terminalization ở cuối `runLangGraphClaimed` trong `research-runner.service.ts`.
- [ ] **Step 4:** Chạy Vitest → verify PASS.

#### Task F1.3: Research Capability & Consent Metadata Endpoint (AI → Learning Façade → Web BFF)
**Files:**
- Modify: `packages/types/src/learning-research.ts` (thêm `researchCapabilityViewV1Schema`)
- Modify: `services/ai-service/src/learning-research/research.controller.ts` (thêm `GET internal/learning-companion/research/capabilities`, đồng thời bỏ chữ `"G4"` khỏi messages L223/L246)
- Modify: `services/learning-service/src/modules/agent-owner/facade/agent-facade.controller.ts` (thêm `GET research/capabilities`)
- Create: `apps/web-client/src/app/api/learning-companion/research/capabilities/route.ts`
- Modify: `apps/web-client/src/lib/server/learning-companion-bff.ts` (thêm `companionResearchCapabilities`)
- Test: `services/ai-service/test/learning-research/research-task-and-handoff.test.ts`

**Interfaces:**
- Produces: `GET /api/learning-companion/research/capabilities` → `ApiResponse<ResearchCapabilityViewV1>` gồm `primary` (`available`, `profileVersion`, `termsVersion`, `disclosure`), `backup` (`available`, `profileVersion`, `termsVersion`, `disclosure`), `limits`, `approvedPublishers`.

- [ ] **Step 1:** Viết failing contract test xác nhận endpoint trả Primary/Backup consent metadata đúng `profileVersion@routeHash` khi Backup ON và `backup.available: false` khi Backup OFF, không lộ API key/project ID/env.
- [ ] **Step 2:** Chạy test → verify FAIL.
- [ ] **Step 3:** Implement schema, AI controller handler, Learning Façade route và Web BFF route.
- [ ] **Step 4:** Chạy `@lms/types build`, `@lms/ai-service build`, `@lms/learning-service build`, Vitest → verify PASS.

---

### WP-F2 (P0) · Dynamic Research Input Contract & Backend Propagation

**Estimated Effort:** 1.5–2 ngày công · **Dependencies:** None (có thể chạy song song WP-F1) · **Checkpoint:** `CP-F2`

#### Task F2.1: Mở rộng `StartResearchInputV1` (`customFields` + `maxSeeds: 5`), `inputSnapshot` & `requestHash`
**Files:**
- Modify: `packages/types/src/learning-research.ts` (`RESEARCH_BOUNDS.maxSeeds = 5`, `maxCustomFields = 8`, `researchCustomFieldV1Schema` có strip control/BiDi chars, mở rộng `projectConstraintsV1Schema` & thêm optional `inputSnapshot: { researchMode?, constraints?, seeds?, versionConstraint? }` vào `researchViewV1Schema` để nút Retry hoạt động cả sau reload)
- Modify: `services/ai-service/src/learning-research/research-task.service.ts` (tính `requestHash` bao gồm `constraints.customFields` đã chuẩn hóa thứ tự/trim, trả `inputSnapshot` trong `toResearchView`)
- Test: `services/ai-service/test/learning-research/research-task-and-handoff.test.ts`

**Interfaces:**
- Produces: `ResearchCustomFieldV1 = { label: string; value: string }`; `ProjectConstraintsV1.customFields?: ResearchCustomFieldV1[]`; `StartResearchInputV1.seeds` (0–5 HTTPS URLs); `ResearchViewV1.inputSnapshot`.

- [ ] **Step 1:** Viết failing tests:
  - Accept 5 valid HTTPS seeds và 8 custom fields; reject 6 seeds hoặc 9 custom fields hoặc label/value rỗng hoặc vượt maxLength (`400 INVALID_INPUT`).
  - Đổi 1 custom field với cùng `requestId` → `409 REQUEST_MISMATCH`.
  - Historical task rows (0–2 seeds, không có `customFields`, không có `researchMode`) parse `toResearchView` thành công 100%.
- [ ] **Step 2:** Chạy Vitest → verify FAIL.
- [ ] **Step 3:** Implement thay đổi schema & `ResearchTaskService`.
- [ ] **Step 4:** Chạy `@lms/types build` & Vitest → verify PASS.

#### Task F2.2: Nối `customFields` & Dynamic `seeds` vào LangGraph, Publisher Inference, Source Reader & Prompts
**Files:**
- Modify: `services/ai-service/src/learning-research/research-graph.ts` (đảm bảo `constraints.customFields` đi qua `planStep`, `decideStep`, `synthStep`)
- Modify: `services/ai-service/src/learning-research/research-runner.service.ts` (lines 78–94: bổ sung `constraints.customFields` values vào `inferPublisherFamiliesFromGoal`)
- Modify: `services/ai-service/src/learning-research/research-source-reader.ts` (hỗ trợ tối đa 5 seed URLs: dedupe theo `normalizedUrl`, ưu tiên seed đã qua `matchApprovedPublisherUrl`, giữ SSRF pinned HTTPS & `maxSourceGets: 8`, trả danh sách rejected seed URLs để ghi limitation minh bạch)
- Modify: `services/ai-service/src/infrastructure/llm/provider-registry.ts` (đưa `constraints.customFields` vào prompt `research.plan.v2`, `research.next-action.v1`, `research.synthesize.v1` dưới khung untrusted data; yêu cầu model phản ánh custom fields vào subQuestions, stack fit và `assumptionsAndConstraints`)
- Test: `services/ai-service/test/learning-research/research-foundation.test.ts`, `services/ai-service/test/learning-research/research-wp3-product.test.ts`

- [ ] **Step 1:** Viết failing tests:
  - `test_custom_fields_propagated_to_plan_decide_synth_prompts`: Custom field `Ngôn ngữ lập trình: Python`, `Yêu cầu: Offline` xuất hiện trong prepared payload của PLAN, DECIDE, SYNTH.
  - `test_five_seeds_allowlist_and_ssrf_enforcement`: 3 URL hợp lệ từ allowlist + 1 URL private IP (`https://127.0.0.1/...`) + 1 URL host lạ → chỉ 3 URL allowlist được đọc, 2 URL không hợp lệ bị chặn fail-closed.
- [ ] **Step 2:** Chạy Vitest → verify FAIL.
- [ ] **Step 3:** Implement propagation trong graph, reader và provider-registry.
- [ ] **Step 4:** Chạy Vitest → verify PASS.

---

### WP-F3 (P1) · Dynamic Research Form, Clean Product Branding & History/Progress UX

**Estimated Effort:** 2.5–3 ngày công · **Dependencies:** WP-F1 (Task F1.3), WP-F2 (Task F2.1) · **Checkpoint:** `CP-F3`

#### Task F3.1: Refactor Hook `useDeepResearch` (Capabilities Fail-Closed, Backup Consent, `customFields` Preservation & Selection)
**Files:**
- Modify: `apps/web-client/src/components/roadmap/personal/operator/use-deep-research.ts`

**Interfaces:**
- Produces: `useDeepResearch` trả thêm `capabilities: ResearchCapabilityViewV1 | null`, `capabilitiesLoading`, `capabilitiesError`, `reloadCapabilities`, `selectedTaskId`, `setSelectedTaskId`, `displayedTask` (ưu tiên `activeTask` → `selectedTask` → `latestTask`), `startResearch` nhận `customFields` (sửa `cleanedConstraints` tại L173–177 để **không** strip mảng `customFields`!) và `backupConsentAccepted`. **Fail-closed:** nếu `capabilities` chưa tải xong hoặc `!capabilities.primary.available`, khóa submit và hiện nút tải lại — tuyệt đối không dùng hardcoded `termsVersion`/`profileVersion`. Đồng thời cập nhật toàn bộ copy `"nghiên cứu sâu"` (L60, 69, 161, 169, 198, 209) sang `"nghiên cứu công nghệ"`.

- [ ] **Step 1:** Viết unit/hook logic tests cho mapping params (`customFields` preserved, `seeds` up to 5, optional `backupConsent`), fail-closed khi thiếu `capabilities`, và safe Vietnamese error fallback.
- [ ] **Step 2:** Cập nhật `use-deep-research.ts` tải `/api/learning-companion/research/capabilities`, quản lý `selectedTaskId` cho lịch sử, và tự động chọn task mới tạo.
- [ ] **Step 3:** Chạy `pnpm --filter web-client exec tsc --noEmit` → verify PASS.

#### Task F3.2: Modularize & Upgrade UI (`research-form.tsx`, `research-progress.tsx`, `research-history-list.tsx`, `deep-research-panel.tsx`)
**Files:**
- Create: `apps/web-client/src/components/roadmap/personal/operator/research/research-form.tsx`
- Create: `apps/web-client/src/components/roadmap/personal/operator/research/research-progress.tsx`
- Create: `apps/web-client/src/components/roadmap/personal/operator/research/research-history-list.tsx`
- Modify: `apps/web-client/src/components/roadmap/personal/operator/deep-research-panel.tsx` (trở thành thin container có `max-h-[65vh] overflow-y-auto` để không che khuất `AgentChatTimeline`/`AgentChatComposer` ở `1280x800` và `375x812`)
- Modify: `apps/web-client/src/components/roadmap/personal/operator/agent-workspace.tsx` (kiểm tra nút mở panel & props, không lộ `Agent 2`/`Agent 1`)

**UX, Copy & Accessibility Checklist (`nexedu-ui-system`):**
- **Zero internal jargon & raw enums:** Đổi tiêu đề thành **"Tư vấn Nghiên cứu Ứng dụng & Công nghệ"**; đổi badge handoff thành **"Đã lưu vào hội thoại"**; dọn sạch `aria-label` (L302, L319), `buildBlueprintMarkdown` (L112, 151, 183–184, 192, 209 — không in raw `status`, `item.layer`, `catalogStatus`, `priority`, `publisherKey`, `rightsRef`), và danh sách nguồn trên UI (L881–883, 898–900 — dùng số trích dẫn `[1]..[N]` + tên nhà xuất bản thân thiện thay vì `ev-...` và `rightsRef`).
- **Default fields + Custom Fields & URLs ở cả 3 chế độ:** Hiển thị `customFields` ("+ Thêm trường tùy chỉnh", tối đa 8 cặp, thêm/sửa/xóa/Lên-Xuống) và `seeds` ("+ Thêm URL tham khảo", tối đa 5 URL HTTPS, thêm/sửa/xóa/Lên-Xuống, hint domain được duyệt) ở **cả 3 chế độ** (các trường đặc thù dự án như `appType`/`timeline` hiển thị gọn theo chế độ).
- **Form Ergonomics & Focus Restoration:** Dùng `<Button type="submit">` với `noValidate` + Zod validation, gắn `aria-invalid` và `aria-describedby` trên từng ô/hàng động, giữ nguyên toàn bộ input khi submit lỗi, và khôi phục focus hợp lý khi xóa hoặc di chuyển Lên/Xuống hàng custom field / URL.
- **Consent Alignment:** Checkbox chính nêu rõ mục tiêu và kết quả sẽ được lưu vào hội thoại AI hiện tại (khớp `ensureConversation`); khi `capabilities.backup.available === true`, hiện checkbox **opt-in độc lập** cho nhà cung cấp dự phòng.
- **Progress, Terminal Recovery & History:** 5 bước tiến trình thực (`Đang xếp hàng`, `Lập kế hoạch`, `Đọc nguồn`, `Xác minh`, `Tổng hợp`) + elapsed timer; banner kết thúc tiếng Việt rõ ràng + nút **"Thử lại với cấu hình này"** khôi phục đầy đủ form từ `task.inputSnapshot` (hoạt động cả sau reload); thanh lịch sử (`research-history-list.tsx`) cho phép xem lại mọi lượt cũ.

- [ ] **Step 1:** Implement 3 subcomponents và cập nhật `deep-research-panel.tsx` + `agent-workspace.tsx` theo chuẩn `nexedu-ui-system` (light blue-glass, semantic tokens, responsive desktop `1280x800` & mobile `375x812`).
- [ ] **Step 2:** Chạy `pnpm --filter web-client exec tsc --noEmit` & `pnpm --filter web-client lint` → verify PASS.
- [ ] **Step 3:** Kiểm tra trực tiếp trên browser qua **Playwright MCP** tại `1280x800` và `375x812`: xác nhận zero horizontal overflow, zero console errors, keyboard navigation cho thêm/sửa/xóa/sắp xếp custom fields & URLs, và zero chuỗi `Agent 2`/`G4`/`G5` trên DOM.

---

### WP-F4 (P1) · Canonical Report Schema Enrichment & Web Executive Summary

**Estimated Effort:** 2 ngày công · **Dependencies:** WP-F2 · **Checkpoint:** `CP-F4`

#### Task F4.1: Mở rộng Canonical `ResearchResultV1`, Prompts & Provenance Validator
**Files:**
- Modify: `packages/types/src/learning-research.ts` (thêm optional `reportMeta`, `methodologySummary`, `comparisonMatrix`, `blueprint.databaseAndDataModel`)
- Modify: `services/ai-service/src/infrastructure/llm/provider-registry.ts` (cập nhật `RESEARCH_RESULT_JSON_SCHEMA` & prompt `research.synthesize.v1` hỗ trợ `comparisonMatrix` và `databaseAndDataModel` theo chế độ, giữ output cap `<= 4_500` tokens)
- Modify: `services/ai-service/src/learning-research/research-validator.ts` (validate `comparisonMatrix[].evidenceIds` — yêu cầu `>= 1` cho rating khác `UNKNOWN`, chấp nhận `comparisonMatrix.length >= 2` cho `TECH_DECISION COMPLETE` — và `blueprint.databaseAndDataModel.evidenceIds` phải thuộc `evidenceById`, thêm vào `referencedEvidenceIds`)
- Modify: `services/ai-service/src/learning-research/research-runner.service.ts` (server deterministically đính kèm `reportMeta` và `methodologySummary` từ `lease.input` + `currentJournal` sau khi validate, không đưa vào LLM JSON schema)
- Modify: `services/ai-service/src/learning-research/research-handoff.service.ts` (cập nhật `hasCanonicalEvidenceCoverage` L20–28 bao phủ `comparisonMatrix` và `databaseAndDataModel`; dọn sạch raw enum `item.layer`/`catalogStatus`/`priority`/`finding.status`/`publisherKey`/`rightsRef` trong `formatReplySummary` L48–93 và `buildCatalogRelatedLearning` L123)
- Test: `services/ai-service/test/learning-research/research-wp3-product.test.ts`

- [ ] **Step 1:** Viết failing tests trong `research-wp3-product.test.ts`:
  - `test_validator_rejects_fabricated_evidence_in_comparison_matrix_and_database_model`
  - `test_runner_attaches_deterministic_report_meta_and_methodology_summary`
  - `test_legacy_v1_result_without_new_optional_fields_still_parses_and_validates`
- [ ] **Step 2:** Chạy Vitest → verify FAIL.
- [ ] **Step 3:** Implement schema, prompt, validator và server-side metadata enrichment.
- [ ] **Step 4:** Chạy `@lms/types build`, `@lms/ai-service build` & Vitest → verify PASS.

#### Task F4.2: Web Executive Summary Component (`research-result-summary.tsx`)
**Files:**
- Create: `apps/web-client/src/components/roadmap/personal/operator/research/research-result-summary.tsx`
- Modify: `apps/web-client/src/components/roadmap/personal/operator/deep-research-panel.tsx`

**Nội dung Web Executive Summary:**
- Banner trạng thái trung thực khi `PARTIAL` / `INSUFFICIENT_EVIDENCE`.
- Action bar: **"Tải báo cáo PDF"** (nối ở WP-F5), **"Sao chép Markdown"** (sạch, không lộ raw enum), **"Hỏi tiếp trong hội thoại"** (focus ô chat Agent 1 với gợi ý ngữ cảnh).
- Executive Summary Card: Khuyến nghị chính, Kiến trúc đề xuất + luồng thành phần, Stack khuyến nghị & Trade-offs, Bảng Comparison Matrix (khi có), MVP Scope & Risks, Kỹ năng NexEdu Catalog, và danh sách Citations có link.

- [ ] **Step 1:** Implement `research-result-summary.tsx` với responsive table (`overflow-x-auto`) và clean Vietnamese labels.
- [ ] **Step 2:** Chạy `pnpm --filter web-client exec tsc --noEmit` → verify PASS.

---

### WP-F5 (P1) · Professional PDF Research Report Engine & Authenticated Download Flow

**Estimated Effort:** 3–4 ngày công · **Dependencies:** WP-F4 · **Checkpoint:** `CP-F5`

#### Task F5.1: Cài đặt `pdfmake` + Bundled Noto Sans Fonts & Deterministic Canvas/Text Architecture Diagram
**Files:**
- Modify: `services/ai-service/package.json` (pin `pdfmake`, `@types/pdfmake`)
- Create: `services/ai-service/assets/fonts/NotoSans-{Regular,Bold,Italic,BoldItalic}.ttf` + `LICENSE-OFL.txt`
- Create: `services/ai-service/src/learning-research/report/research-diagram-pdf.ts` (native `pdfmake` `canvas` + `text` diagram — zero `svg-to-pdfkit` Vietnamese font-fallback risk)
- Create: `services/ai-service/src/learning-research/report/research-pdf-renderer.service.ts` (ESM-compatible `createRequire(import.meta.url)` loader + package-root font resolver hoạt động cho cả `src/` Vitest và `dist/main.js` production build)
- Modify: `services/ai-service/src/learning-research/learning-research.module.ts` (đăng ký `ResearchPdfRendererService`)
- Test: `services/ai-service/test/learning-research/research-pdf-renderer.test.ts`

**Interfaces:**
- Produces: `ResearchPdfRendererService.renderReportPdf(task: ResearchPdfSource): Promise<{ buffer: Buffer; filename: string }>`
- Produces: `buildArchitectureDiagramContent(blueprint: AppTechBlueprintV1, language: 'vi' | 'en'): Content | null`

**Yêu cầu kỹ thuật PDF:**
1. **Unicode tiếng Việt 100%:** Dùng `NotoSans` TTF nhúng trực tiếp; resolver tra `assets/fonts` từ package root (hoạt động cả khi chạy `src/` lẫn `dist/`); test kiểm chứng chuỗi có dấu phức tạp không bị lỗi font/encoding.
2. **Cấu trúc chuyên nghiệp (arc42 + IEEE/NIST + ADR):**
   - Trang bìa với thương hiệu NexEdu, tiêu đề dự án, chế độ, ngày tạo, bảng tóm tắt thông số đầu vào (gồm cả `customFields`), và **banner nổi bật nếu `PARTIAL`/`INSUFFICIENT_EVIDENCE`**.
   - **Mục lục (TOC)** tự động có số trang & internal jump links.
   - Đầy đủ các phần thích ứng theo 3 chế độ (`APP_BLUEPRINT`, `TECH_DECISION`, `PROJECT_TO_SKILL`): Executive Summary → Problem Statement & Scope → Research Methodology & Source Coverage → Technology Evaluation & Comparison Matrix → Recommended Architecture (kèm **native `pdfmake` vector diagram**) → Database, Security, Deployment & Conditional Costs → MVP Roadmap, Risks & Learning Skills → Evidence Findings, Conflicts & Limitations → Numbered References với **clickable `https://`-only hyperlinks** (relative `/roadmaps/...` hiển thị dạng nhãn an toàn).
   - Header/Footer mỗi trang (tên báo cáo rút gọn + `Trang X / Y` + ngày xuất), `headerRows: 1` và `dontBreakRows: true` cho mọi bảng dài, tự động wrap URL dài.
3. **Zero Fabricated Content:** Chỉ render những phần có dữ liệu thực trong `ResearchResultV1` đã validate; phần thiếu dữ liệu ghi rõ theo `limitations`.

- [ ] **Step 1:** Cài đặt `pdfmake` + `@types/pdfmake` (dùng `BypassSandbox: true` theo Windows pnpm rule trong policy) và tải font `Noto Sans` (SIL OFL).
- [ ] **Step 2:** Viết failing tests trong `research-pdf-renderer.test.ts`:
  - `test_renders_valid_multipage_vietnamese_pdf_for_app_blueprint`: Output bắt đầu bằng `%PDF-`, dung lượng > 5KB, kiểm chứng font `NotoSans` resolve được, chứa tiêu đề tiếng Việt, TOC, sơ đồ kiến trúc và chỉ gán clickable link cho URL `https://`.
  - `test_renders_tech_decision_with_comparison_matrix_and_project_to_skill`: Render sạch cả 2 chế độ còn lại.
  - `test_partial_result_includes_explicit_partial_warning_and_limitations`: Không giả mạo `COMPLETE`.
  - `test_legacy_v1_result_without_new_optional_fields_renders_cleanly`: Tương thích ngược 100%.
- [ ] **Step 3:** Implement `research-diagram-pdf.ts` và `research-pdf-renderer.service.ts`.
- [ ] **Step 4:** Chạy Vitest → verify PASS.

#### Task F5.2: Authenticated PDF Download Endpoint (AI → Learning Façade Binary Proxy → Web BFF → UI Button)
**Files:**
- Modify: `services/ai-service/src/learning-research/research.controller.ts` (thêm `GET internal/learning-companion/conversations/:conversationId/research/:researchTaskId/report.pdf` và `GET internal/learning-research/tasks/:researchTaskId/report.pdf`)
- Modify: `services/learning-service/src/modules/agent-owner/clients/ai-service-client.ts` (thêm `requestBinary()` với `maxResponseBytes = 5 * 1024 * 1024`, kiểm `Content-Type: application/pdf` khi 200, parse JSON error khi 404/409/410/503)
- Modify: `services/learning-service/src/modules/agent-owner/facade/agent-facade.controller.ts` (thêm `GET conversations/:conversationId/research/:researchTaskId/report.pdf` stream binary PDF)
- Modify: `apps/web-client/src/lib/server/api-client.ts` (thêm `fetchAuthenticatedResearchReportPdf()` tương tự `fetchAuthenticatedCompanionAttachment`, kiểm JWT + `x-expected-user-id`, `redirect: 'error'`)
- Create: `apps/web-client/src/app/api/learning-companion/conversations/[id]/research/[taskId]/report.pdf/route.ts`
- Modify: `apps/web-client/src/lib/server/learning-companion-bff.ts` (thêm `companionResearchReportPdf` proxy binary stream với `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`)
- Modify: `apps/web-client/src/components/roadmap/personal/operator/research/research-result-summary.tsx` (nối nút **"Tải báo cáo PDF"** với loading state & safe Vietnamese error toast nếu lỗi/410)
- Test: `services/ai-service/test/learning-research/research-task-and-handoff.test.ts`

- [ ] **Step 1:** Viết failing authorization & retention tests (đúng thứ tự ưu tiên):
  - Owner hợp lệ + task `COMPLETED`/`PARTIAL` còn hạn `workingExpiresAt` → `200 application/pdf` với `Cache-Control: private, no-store`.
  - Wrong owner / wrong conversationId → `404 NOT_FOUND`.
  - Task quá hạn `workingExpiresAt` (> 7 ngày, kể cả khi `result` đã bị purge về `null`) → `410 GONE` với thông báo tiếng Việt an toàn.
  - Task còn hạn nhưng đang chạy (`PLANNING`) hoặc `FAILED` không có result → `409 CONFLICT` với thông báo tiếng Việt an toàn.
- [ ] **Step 2:** Chạy Vitest → verify FAIL.
- [ ] **Step 3:** Implement AI controller, `AgentAiClient.requestBinary`, Learning Façade route, Web `api-client.ts` + BFF stream route và nút tải PDF trên UI.
- [ ] **Step 4:** Chạy builds (`ai-service`, `learning-service`, `web-client tsc`) & Vitest → verify PASS.

---

### WP-F6 (P2) · End-to-End Verification, Residual Findings Triage & LIVE Readiness

**Estimated Effort:** 2 ngày công (provider-off + real Dev DB/Redis/Kafka + Web UI) · **Dependencies:** WP-F1..WP-F5 · **Checkpoint:** `CP-F6`

#### Task F6.1: Full Offline, Real Dev DB/Redis/Kafka & Playwright UI Verification
- Chạy toàn bộ regression suites:
  - Builds: `pnpm build` (15/15 packages) + `web-client tsc --noEmit`.
  - AI Service unit/contract tests: `test/learning-research`, `test/learning-companion`, `test/learning-operator/jobs`, `test/capabilities`, `test/infrastructure/llm`.
  - Learning Service tests: `test/learning-companion`, `test/learning-operator`.
  - Architecture boundary tests: `tests/architecture`.
  - Real Development DB + Redis + Kafka G3 tests (`RUN_DATABASE_TESTS=true`, `RUN_REDIS_TESTS=true`, `RUN_AGENT_POSTFIX_RUNTIME=true` trên verified Neon `ep-red-resonance-a1s78pyx`).
  - Playwright MCP & Web E2E (`agent-unified-workspace.spec.ts` guest smoke + dynamic form / PDF download / history / reload / responsive `1280x800` & `375x812` + Agent 1 non-regression).

#### Task F6.2: Scoped LIVE Qualification Prep (CHỈ KHI PO CẤP QUYỀN)
- Chuẩn bị proposal finite LIVE grant cập nhật cho:
  1. Primary + Backup (`research-text`) real failover rehearsal (chứng minh Gemini 503 → OpenRouter Backup hoàn tất ra Blueprint + PDF + Agent 1 follow-up với 0 USD).
  2. Standalone LIVE `R03`, `R10`, `R12` + `n≥20` p95 để đóng §7 và Phase 3.
- **Không tự chạy LIVE hoặc bật `NEXEDU_RESEARCH_BACKUP_ENABLED=true` khi chưa có PO approval.**

---

## 4. Compatibility, Migration & Rollback Strategy

| Hạng mục | Chiến lược tương thích & Migration | Chiến lược Rollback |
|---|---|---|
| **Database Schema (`ResearchTask`)** | **Zero DDL migration bắt buộc.** `customFields` nằm trong cột JSON `input`; `reportMeta`, `methodologySummary`, `comparisonMatrix`, `databaseAndDataModel` nằm trong cột JSON `result`; `backupClaims` đã có trong `usageJournal`. | Không cần rollback DDL. Dữ liệu cũ và mới cùng tồn tại an toàn. |
| **Shared DTOs (`@lms/types`)** | Mọi trường mới đều `optional()` với default an toàn. `maxSeeds` tăng từ 2 → 5 (superset). Historical rows (`FIXED_V1` và `LANGGRAPH_V1` cũ) đọc lại qua `toResearchView` và render PDF không lỗi. **Lưu ý `.strict()`:** Vì các schema dùng `.strict()`, trong rolling deployment phải deploy `@lms/types` + readers (`web-client`, `learning-service`) trước khi writer (`ai-service`) phát sinh các trường optional mới. | Revert code giữ nguyên readers; task cũ vẫn đọc được. |
| **Multi-Provider Backup** | Default `NEXEDU_RESEARCH_BACKUP_ENABLED=false` (`HOLD`). Chỉ kích hoạt khi PO cấp quyền và OpenRouter route được xác minh. | Đặt `NEXEDU_RESEARCH_BACKUP_ENABLED=false` ngay lập tức khóa Backup lane mới mà không ảnh hưởng Gemini Primary hay Agent 1. |
| **LangGraph Engine** | Giữ cờ `NEXEDU_RESEARCH_GRAPH_ENABLED` (default `false` khi chưa pilot toàn bộ) và giữ `FIXED_V1` reader/runner qua cửa sổ rollout. | Tắt `NEXEDU_RESEARCH_GRAPH_ENABLED=false` để task mới về `FIXED_V1`; task đã pin `LANGGRAPH_V1` vẫn settle sạch (đã chứng minh ở `D7`). |
| **PDF Endpoint** | Pure on-demand streaming từ `ResearchTask.result`, không lưu file tạm/S3, không thay đổi trạng thái DB. | Gỡ nút/route PDF không ảnh hưởng bất kỳ dữ liệu nghiên cứu hay hội thoại nào. |

---

## 5. Comprehensive Test Matrix & Acceptance Checkpoints

| Layer / Boundary | Phạm vi kiểm thử bắt buộc | Công cụ / Môi trường | Checkpoint |
|---|---|---|---|
| **Unit — Runtime & CPM Safety** | Backup CAS `'1->2'` trên `SENT/UNKNOWN` (503), adaptive output suffix, zero replay/refund, immediate terminal `FAILED`/`PARTIAL`, `VERIFYING` phase mapping, capability metadata endpoint. | Vitest (`services/ai-service`) | `CP-F1` |
| **Unit — Dynamic Input & SSRF** | `customFields` (0–8), `seeds` (0–5), `requestHash` mismatch 409, prompt propagation, SSRF private IP / unapproved host rejection, historical row readback. | Vitest (`@lms/types`, `services/ai-service`) | `CP-F2` |
| **UI & Accessibility** | Zero `Agent 2`/`G4`/`G5`/raw enum on DOM, thêm/sửa/xóa/sắp xếp custom fields & URLs bằng chuột + bàn phím, history switcher, terminal retry pre-fill, desktop `1280x800` & mobile `375x812` (`0` overflow, `0` console error). | `tsc --noEmit`, ESLint, Playwright MCP | `CP-F3` |
| **Unit — Report & Provenance** | Canonical `ResearchResultV1` additive fields, fabricated ID rejection in `comparisonMatrix` & `databaseAndDataModel`, server-generated `reportMeta`/`methodologySummary`, clean handoff copy. | Vitest (`services/ai-service`) | `CP-F4` |
| **PDF Quality & Security** | Valid multi-page `%PDF-`, Vietnamese Unicode diacritics, TOC, long repeating tables, clickable citation hyperlinks, deterministic SVG diagram, `PARTIAL` warning banner, owner 404 / in-progress 409 / expired-7d 410, `Cache-Control: private, no-store`. | Vitest + binary PDF inspection + Browser download check | `CP-F5` |
| **Real Dev Integration (G3/CPM)** | Real Neon PostgreSQL + Dev Redis + Dev Kafka: `ai-capability.database.test.ts`, `background-job-claim.database.test.ts`, `background-worker-permit.redis.test.ts`, `background-worker-delivery.runtime.test.ts` (incl. `D7` & Agent 1 non-regression). | Verified Dev DB/Redis/Kafka (`--fileParallelism=false`) | `CP-F6` |
| **Real LIVE Qualification (PO Gate)** | Primary LIVE + OpenRouter Backup LIVE failover rehearsal (`research-text`), Web E2E full flow (Dynamic Form → Research → Web Summary → PDF Download → Agent 1 Follow-up `ResearchUseV1`), standalone `R03`/`R10`/`R12` + `n≥20` p95 `≤ 120s`, semantic citation rubric (`≥90%` supported, `0` critical wrong). | Scoped LIVE Grant (PO Authorization Required) | `CP-LIVE` (Phase 3 Closure) |

---

## 6. Residual Findings Triage, Blockers, PO Authorization & Effort Estimate

### 6.1 Phân loại Residual Findings (Real Blockers vs Optional Improvements)

| Finding | Phân loại | Phân tích & Hành động đề xuất |
|---|---|---|
| **5 Runtime Defects (Backup `SENT/UNKNOWN`, suffix budget, 166s hang on 503, missing `VERIFYING`, hardcoded consent)** | **REAL BLOCKER (P0)** | Chặn trực tiếp trải nghiệm thực tế và mục tiêu multi-provider fallback. Xử lý trọn vẹn trong **WP-F1**. |
| **Dynamic Form Gaps (lộ `Agent 2`/`G4`/`G5`, thiếu custom fields, cố định 2 URL, thiếu lịch sử & PDF)** | **REAL BLOCKER (P1)** | Chặn yêu cầu sản phẩm cốt lõi của đợt hoàn thiện này. Xử lý trọn vẹn trong **WP-F2, WP-F3, WP-F4, WP-F5**. |
| **OpenRouter Backup LIVE cho `research-text` (`HOLD`)** | **AUTHORIZATION BLOCKER (cho LIVE)** | Không chặn implementation/provider-off (WP-F1 làm xong + test provider-off); **chặn** LIVE failover thực tế cho tới khi PO duyệt quyền vận hành Backup cho `research-text`. |
| **Zod 3.25.76 High Advisory (`GHSA-mrhx-c7xc-m3w5`)** | **NON-BLOCKER / SEPARATE MAINTENANCE** | Ảnh hưởng oversized collection validation; Research đã enforce strict array/byte bounds (`maxSeeds: 5`, `maxCustomFields: 8`, `maxGoalLength: 2_000`, `maxWireBytes: 512 KiB`) tại trust boundaries. Nâng shared Zod toàn monorepo (15 packages) có rủi ro breaking compatibility với `@langchain/core` → tách thành maintenance ticket riêng, không chặn WP-F1..F6. |
| **Root Tooling Test Failures (7 launcher `fs` + 2 M5 missing scripts ở §7.4)** | **NON-BLOCKER / OUT OF SCOPE** | Nằm ngoài boundary Agent 2 / Research Advisor; không sửa lẫn vào PR này. |
| **`STAGED_P1_PUBLISHERS` (`fastapi-docs`, `cloudflare-workers-docs`, `sqlite-docs`, `nestjs-docs`)** | **OPTIONAL PRODUCT ENHANCEMENT (PO Source-Rights Gate)** | Cải thiện đáng kể coverage cho bài toán Python/Edge/SQLite, nhưng không chặn hoàn thiện kiến trúc & PDF. Giữ `approved: false` cho tới khi PO duyệt source rights từng host/path. |
| **Formal §7 `n≥20` p95 & Standalone `R03`/`R10`/`R12` LIVE** | **PHASE 3 CLOSURE GATE** | Cần finite LIVE grant riêng sau khi WP-F1..F6 đạt `CP-F6` (để đo đúng bản hoàn chỉnh có dynamic form, fallback và PDF). |

### 6.2 Ma trận Quyền cần PO Phê duyệt

| Cổng phê duyệt | Nội dung cần PO xác nhận | Thời điểm cần |
|---|---|---|
| **1. Implementation Approval (WP-F1 → WP-F6)** | Duyệt kế hoạch triển khai code, thêm `pdfmake` + font `Noto Sans` (SIL OFL) trong `services/ai-service`, mở rộng `maxSeeds` (2→5) & `customFields` (0–8), và mở rộng additive `ResearchResultV1`. | **Trước khi bắt đầu lượt IMPLEMENT** |
| **2. OpenRouter Backup LIVE Authorization cho `research-text`** | Duyệt mở rộng quyền vận hành Gemini → OpenRouter (`inclusionai/ling-3.2-flash:free`, `antdigital/fp8`, ZDR, 0 USD) cho `research-text` tương tự Development Operational Authorization của Agent 1, hoặc cấp finite LIVE qualification grant riêng. | **Trước bước kiểm thử LIVE Backup** |
| **3. Source-Rights Approval (`STAGED_P1_PUBLISHERS`)** *(tùy chọn)* | Duyệt 1–4 publisher staging (`fastapi-docs`, `cloudflare-workers-docs`, `sqlite-docs`, `nestjs-docs`) kèm exact paths & export rights. | **Độc lập, có thể duyệt sau WP-F6** |
| **4. Deadline Policy** | Xác nhận giữ nguyên 180s (`p95 ≤ 120s`) theo §7 (khuyến nghị), hoặc duyệt amendment nếu muốn mở profile `DEEP_EXTENDED_240S`. | **Cùng lúc duyệt Implementation** |
| **5. Phase 3 Closure (`HOLD` → `CLOSED`)** | Sau khi chạy finite LIVE qualification (`R01–R12`, `n≥20` p95, Web E2E PDF + Agent 1 follow-up). | **Sau CP-F6 & CP-LIVE** |

### 6.3 Ước lượng Effort Tổng thể

| Work Package | Ưu tiên | Ước lượng | Nghiệm thu độc lập |
|---|---|---|---|
| **WP-F1** · Multi-Provider Fallback, Fast Terminalization & Capabilities | P0 | 2–3 ngày công | `CP-F1` (Vitest + CPM/Backup safety) |
| **WP-F2** · Dynamic Input Contract & Backend Propagation | P0 | 1.5–2 ngày công | `CP-F2` (Vitest + SSRF/hash/compat) |
| **WP-F3** · Dynamic Form UI, Clean Branding & History UX | P1 | 2.5–3 ngày công | `CP-F3` (tsc/lint + Playwright MCP) |
| **WP-F4** · Canonical Report Schema & Web Executive Summary | P1 | 2 ngày công | `CP-F4` (Vitest provenance + UI render) |
| **WP-F5** · PDF Report Engine (`pdfmake`) & Download Flow | P1 | 3–4 ngày công | `CP-F5` (PDF binary tests + authz/410 + browser download) |
| **WP-F6** · Full Regression, Real Dev DB/Redis/Kafka & LIVE Prep | P2 | 2 ngày công | `CP-F6` (15/15 build + real G3/CPM + Agent 1 non-regression) |
| **Tổng cộng** | — | **13–16 ngày công** | *(Không gồm thời gian chờ PO LIVE grant & source-rights)* |

---

## 7. Implementation Handoff (Ready-to-Execute)

Ngay khi PO phê duyệt kế hoạch này, lượt **IMPLEMENT** tiếp theo có thể bắt đầu ngay mà không cần lập lại plan:
1. **Bắt đầu song song WP-F1 + WP-F2** (backend core + shared types, không đụng UI):
   - Sửa 5 defects trong `research-runner.service.ts` + `ai-policy.ts`.
   - Mở rộng `@lms/types` (`customFields`, `maxSeeds: 5`, `researchCapabilityViewV1Schema`) và `research.controller.ts` / `agent-facade.controller.ts` / `learning-companion-bff.ts`.
   - Chốt `CP-F1` & `CP-F2` bằng Vitest + builds.
2. **Tiếp tục WP-F3 + WP-F4** (Dynamic Form UI + Canonical Report Schema + Web Executive Summary):
   - Tách `deep-research-panel.tsx` sang `research/{research-form,research-progress,research-history-list,research-result-summary}.tsx`, dọn sạch 100% nhãn nội bộ.
   - Nâng cấp `research-validator.ts` & `provider-registry.ts` cho canonical report fields.
   - Chốt `CP-F3` & `CP-F4` bằng Vitest + `tsc --noEmit` + Playwright MCP desktop/mobile.
3. **Hoàn thiện WP-F5** (Server-side PDF Engine & Download):
   - Cài `pdfmake`, bundle `Noto Sans` TTF, xây `research-diagram-svg.ts` + `research-pdf-renderer.service.ts` + authenticated streaming endpoint + UI button.
   - Chốt `CP-F5` bằng PDF verification tests + owner/retention negative tests + browser download.
4. **Chạy WP-F6** (Full regression + real Dev Neon/Redis/Kafka G3/CPM verification + Agent 1 non-regression), cập nhật `NEXEDU-PHASE-3-EXECUTION-REPORT.md`, và dừng trước LIVE để PO cấp finite qualification grant.

---

## 8. Independent Review Disposition (2026-11-22)

Bản kế hoạch này đã qua phản biện độc lập bởi hai reviewer đọc trực tiếp source code hiện hành (read-only, zero code mutation):
- **Architecture & Security Reviewer (`e98b7349-edc6-40a0-99a2-4701d48b38d1`):** Xác nhận 5 defect runtime trong §1.1–§2.2 và bảo toàn Agent 1 ALWAYS-ON; phát hiện bổ sung 4 P0 (`ai-capability.service.ts:1136,1149` chặn `UNKNOWN`, `assertResearchDispatchBudget:2485-2493` hardcode `4_800`/`4_500`, OpenRouter `maxOutputTokens: 3_000` tại `ai-policy.ts:342`, `research-graph.ts:214-223,928-931` & `physicalCallsPerTurn` cố định), 3 P1 (`AgentAiClient` JSON-only 512 KiB cap, `commitTerminal` cần `commitTerminalFailed` với `workflowEpoch+1` & 0 `JOIN_RESEARCH`, `ai-capability.service.ts:1015` + `NETWORK/TRANSPORT_FAILURE` normalization), và 3 P2/P3 (`isResearchBackupEnabled` gate sync, `https://`-only PDF links, `inferPublisherFamiliesFromGoal` customFields, route prefix `/api/learning-companion`). **Tất cả 11/11 findings đã được tích hợp vào §2.2, §2.4, WP-F1, WP-F2 và WP-F5.**
- **Product UX, Report & PDF Reviewer (`7dd010dd-da17-46e3-828d-8e58a03e3a26`):** Phát hiện 3 P0 (`AgentAiClient` + Web `api-client.ts` binary stream & route prefix, `use-deep-research.ts:173-177` strip mảng `customFields` + fail-closed `/capabilities` không hardcode consent, giới hạn Zod bounds & mode-scoping cho `comparisonMatrix`/`databaseAndDataModel` trong ngân sách Backup `3_000` tokens), 4 P1 (dọn raw enum trong `buildBlueprintMarkdown` / UI sources / `research-handoff.service.ts`, đổi SVG sang native `pdfmake` `canvas`+`text` để loại bỏ rủi ro WinAnsi tiếng Việt + ESM/dist font resolver, `inputSnapshot` cho Retry sau reload + `max-h-[65vh] overflow-y-auto` cho panel, đồng bộ `hasCanonicalEvidenceCoverage`), và 5 P2/P3 (`type="submit"` + `aria-invalid`/`aria-describedby` + focus restoration, thứ tự `404 -> 410 GONE -> 409 CONFLICT`, consent copy đồng bộ `ensureConversation`, bỏ enum trùng `coverageLevel`, lưu ý `.strict()` readers-first deploy). **Tất cả 12/12 findings đã được tích hợp vào §2.3, §2.4, §4, WP-F2, WP-F3, WP-F4 và WP-F5.**

