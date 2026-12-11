# NexEdu Agent Architecture Standards

> **SSRC - CLOSED BY PO (11/12/2026).** Stop SSRC research, development, expansion and pending SSRC qualification/LIVE/demo work under the [PO decision](../../AGENT-POLICY.md#po-closure-and-branch-direction--2026-12-11). Earlier SSRC continuation or reopening proposals below are historical. Preserve scientific records, evidence/accounting and existing integrated NexEdu behavior. Continue NexEdu development on `binhdevk4`; sync back to `deploy` and deploy Production only when PO requests.

> **PO direction 2026-12-03 — Unified AI supersession.** Một NexEdu AI Learning Assistant; Hybrid Main + số ít Subagents nội bộ/capabilities/workflows thay sản phẩm Agent 1/2 độc lập. [§11](#11-unified-ai-learning-assistant--po-direction-2026-12-03) và [Unified AI Master Implementation Plan](NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md) là target/implementation planning hiện hành. Banners/TO-BE/backlog cũ dưới đây giữ provenance; invariants owner/security/accounting/recovery tiếp tục áp dụng. SSRC không là constraint chốt target mới, lịch sử vẫn bất biến. Chỉ documentation planning, chưa cấp implementation/LIVE/Apply/production.

> **2026-12-09 ICT — Knowledge Analyst Quality Improvement (`binhdevk4` — CLOSED):** Trên Unified AI Learning Assistant, Knowledge Analyst đã được nâng cấp lên contract `ai.analysis.result.v3` (`mainOutputTokens: 6000`, giữ nguyên `childOutputTokens: 12000` với DeepSeek `reasoning_effort: "high"`), tách rõ practical `recommendation` (analysis-first) khỏi deterministic 6-guard `criterionVerification` (`criterion-evidence-v2` giữ nguyên), bổ sung grouped `displaySources`/`aliasRefIds` và nhãn UI **Kết quả phân tích**, cùng `pnpm dev:ssrc` (`--without-monitoring`). Chi tiết nghiệm thu 7/7 case PO và non-regression xem tại [KNOWLEDGE-ANALYST-QUALITY-IMPROVEMENT-PLAN.md §9](../research/ssrc-2026/KNOWLEDGE-ANALYST-QUALITY-IMPROVEMENT-PLAN.md#9-implementation-live-verification--closure-binhdevk4--closed).

> **2026-12-03 ICT — Post-SSRC Consolidation & Agent 2 V1 Final Optimization Closed (V7 Adaptive + SSRC):** Đã hợp nhất có chọn lọc `research/ssrc-2026-final` lên `binhdevk4`, tích hợp trực tiếp phương pháp SSRC (`criterion-evidence-v2` trên `V6`, fail-closed `DEFER`, disclaimer cấu trúc trước kết luận) và hoàn thiện Agent 2 Adaptive Research (`RESEARCH_QUALITY_BOUNDS_V7` / `research-quality-bounds-v7-adaptive`, DeepSeek `deepseek-v4.1-flash`, `finalizationVersion: 3`, `APPROVED_PUBLISHER_SCOPE_V2` mở rộng với `floating-ui-docs`, `duckdb-docs`, `datafusion-docs`, MDN CSS). Nghiệm thu Development P4 đạt Gate 1 `100%` (bảo toàn `152` historical `UNKNOWN`) và Gate 2 LIVE `9/10` (`90%`, gồm Delegated UC1 `JOINED` qua `/my-roadmaps/operator`), chính thức đóng phạm vi Agent V1 để chuyển sang NexEdu V1 System Stabilization tại [Demo Readiness Master Plan §11](NEXEDU-MULTI-AGENT-V1-DEMO-READINESS-MASTER-PLAN.md#11-nghiệm-thu-và-đóng-post-ssrc-agent-2-v1--2026-12-03-ict).

> **2026-12-02 ICT — Multi-Agent V1 Development Closed (V6 Lite):** Multi-Agent V1 (Learning Copilot trên Groq `openai/gpt-oss-120b` + Technology Advisor **V6 Lite** trên DeepSeek `deepseek-v4.1-flash`, `research-quality-bounds-v6-lite-r1`, `finalizationVersion: 3`, thống nhất Standalone & Delegated) đã hoàn tất nghiệm thu và đóng phạm vi Development tại [Demo Readiness Master Plan §9](NEXEDU-MULTI-AGENT-V1-DEMO-READINESS-MASTER-PLAN.md#9-nghiệm-thu-cuối-và-đóng-multi-agent-v1--2026-12-02-ict). Toàn bộ invariants về CPM, consent, ownership, fencing, accounting, no-replay và UC1/UC3 isolation bên dưới tiếp tục có hiệu lực bắt buộc. Các đề xuất planning-only cũ (`FIN-1–FIN-6`, G1–G5) là hồ sơ lịch sử.

**Owner topology (2026-11-27).** Media and Notification move into Platform in the database consolidation release. AI remains the provider execution and accounting owner, and Learning remains the native effect owner. Existing attachment authorization and exact receipt boundaries remain required. [Platform ADR](../decisions/ADR-019-platform-service-ownership.md)

> **Phase 3 · 2026-11-22 · PO AUTHORIZED (Development) + APP & TECHNOLOGY ADVISOR SPECIALIZATION:** Agent 2 = Deep Research Agent (`research-text`, `PUBLISHER_INDEX` external read + `NEXEDU_PUBLIC` catalog read-only) và G5 Multi-Agent handoff (`RUN_RESEARCH` / `JOIN_RESEARCH`, D3 read-only evidence handoff, zero native effects) được PO duyệt triển khai trong Development theo [Phase 3 Plan](../superpowers/plans/2026-11-22-nexedu-phase-3-proposed-implementation-plan.md) (hiện ở checkpoint `HOLD` tại [Phase 3 Execution Report](../roadmap/NEXEDU-PHASE-3-EXECUTION-REPORT.md)) và chuyên biệt hóa thành **NexEdu App & Technology Research Advisor** theo [Advisor Spec & Implementation Plan](../superpowers/plans/2026-11-22-nexedu-agent-2-app-technology-advisor-plan.md). Dùng chung Central Provider Manager, Redis permits/quota và G3 Kafka/outbox. Giữ Agent 1 ALWAYS-ON và mọi invariant dưới đây.

> **Agent 1 v1 · 2026-11-18 · PO APPROVED — DEVELOPMENT V1 FROZEN:** [Final Closure Report](AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md#agent-1-v1-final-closure-report). Tài liệu này tiếp tục quy định architecture, trust boundaries và recovery. Các banner status theo ngày bên dưới là provenance.

> **Historical Agent v1 finalization status — 2026-11-05:** The [Agent v1 Final Acceptance & Handoff](AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md#bounded-a4-read-attempt-2026-11-05) records the latest bounded A4 READ attempt: terminal UNKNOWN after SYNTHESIZE GENERATE HTTP 503 / safe UNAVAILABLE, with no comparison, selection, or Owner effect; overall A4 remains LIVE ACCEPTANCE PARTIAL. Exact-turn usage is 3 COUNT_TOKENS / 3 GENERATE; 45/46 of 48/64 is conditional ledger arithmetic only, and aggregate Redis/current capacity is NOT VERIFIED. Proposed A0–A7 administrative closure remains pending PO acceptance. S1/S2 OWNER DEFERRED, S3 SECURITY PENDING, and human validation pending remain unchanged. No A6/A7/A8 or follow-on Agent package is opened. This notice does not alter the architecture, security, consent, owner authorization, UNKNOWN, or no-Learner-quota invariants in this standards document.

> **Agent Architecture Authority — documentation consolidation 2026-11-02.** Cùng Development Master Plan là hai tài liệu kiến trúc Agent hiện hành theo chỉ định PO. Các thiết kế TO-BE/technology choices vẫn PROPOSED khi chưa được duyệt; authority tài liệu không cấp quyền implementation hoặc thay Master Product Plan/ADR. Blueprint/Technical Architecture/Companion plans cũ đã superseded, chỉ là historical provenance.

Ngày nghiên cứu: 2026-11-02. Trạng thái: tiêu chuẩn kiến trúc Agent hiện hành; các thiết kế ngoài quyết định đã duyệt vẫn **PROPOSED**. PO đã authorize bounded A1 implementation ngày 2026-11-03; A1 hiện **TECHNICAL PARTIAL** theo evidence trong plan liên kết. A2 chưa implement và chưa authorize. Phạm vi: tiêu chuẩn phát triển Agent thống nhất từ AI Service hiện có; không thay đổi G1–G6, ADR hoặc quyền hành động.

**PO decision — 2026-11-03:** [§10 Multi-Project Capacity](#10-quyết-định-po-multi-project-capacity--2026-11-03) là quyết định **APPROVED / BẮT BUỘC**, không còn PROPOSED. A0 đã được PO đóng development với technical acceptance PARTIAL. PO authorize bounded implementation và verification của A1; status hiện tại và gates còn mở nằm trong [A1/A2 implementation plan §8](implementation/A1-A2-HARNESS-AND-READ-IMPLEMENTATION-PLAN.md#8-execution-ledger-và-handoff). A2 chưa implement hoặc authorize. Amendment này ưu tiên hơn wording cũ về single-project HOLD, daily learner usage quota hoặc tự mở capacity scheduler; không authorize production operation hay các phase/work package khác.

## 11. Unified AI Learning Assistant — PO direction 2026-12-03

Section này là amendment mới nhất cho target AI; đặt trước body legacy để discovery rõ. Một NexEdu AI Learning Assistant có Main điều phối và số ít Subagents chuyên biệt rộng, tools và workflows. [Unified AI Master Implementation Plan](NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md) là plan tương lai duy nhất; các chi tiết target/WPs còn PROPOSED, không phải behavior đã implement. Product decision một AI/hybrid đã được PO chọn, không cần chứng minh lại việc giữ hai sản phẩm Agent 1/2.

1. Main giữ conversation continuity/current goal/context và chọn direct answer, owner read, clarify, native workflow hoặc internal delegation. Target đề xuất hai broad roles: Study Coach cho formative learning sessions, Knowledge Analyst cho analysis/synthesis artifacts. Không thêm agent cho grading, memory, retrieval, scheduler hoặc native mutation; simple intents không bắt đi qua child.
2. Giữ AI Service/CPM/Provider Registry và owner topology. PostgreSQL journal/outbox là durable execution authority, Kafka là dispatch/wakeup, Redis là permits/capacity. LangGraph hiện installed là lựa chọn in-process orchestration; không thêm persistent checkpointer cạnh journal authority. Generic child/task/event cần version mới, không đổi nghĩa ResearchTask/AgentCompositionV1 lịch sử.
3. Context gồm source body/locators/fingerprint/version/rights, trusted actor, goal/constraints/referents, purpose/consent/profile và omissions. Quyền đọc khác quyền provider export. Reuse public Item lexical grounding có freshness checks; FTS/embeddings/reranking/GraphRAG/LightRAG chỉ nâng cấp theo measured gap và gates trong plan, không là prerequisite của tutoring.
4. Memory tách working state, source-linked summary, user-reviewed preferences và owner learning truth. Không inferred sensitive profile/mastery, không chain-of-thought storage; TTL/correction/forget/revocation áp dụng cả cache/index/in-flight. Hidden assessment answer/rationale phải bị loại trước model/index theo owner release policy.
5. Catalog/Learning/Auth/Payment/Platform giữ canonical knowledge, grading/mastery/entitlement, native effects và proof. Main/child chỉ đề xuất; exact preview/confirmation/revision/hash/idempotency/fence/receipt/readback không bị hợp nhất vào model inference. Child output không là trusted owner command.
6. Một run có aggregate budget/deadline/cancellation/generation. Bản đầu child depth1/active1, no peer swarm/recursive spawning. Duplicate/reorder/restart/late result phải idempotent và stale-safe; UNKNOWN giữ original ledger/reservation/fence, không replay/refund/replacement bằng child mới.
7. SSRC không còn là ràng buộc quyết định kiến trúc mới. Bảo toàn scientific artifacts/datasets/results/source snapshots/provenance và historical decode; method/integration tương lai có thể thay với version và research decision mới. Không ghi đè kết quả cũ hoặc coi structural verifier là semantic grader. Task này không mở SSRC/R6/re-run.
8. Một UI/history/task tray/contextual entry; old task deep-links/recovery giữ tới additive cutover được nghiệm thu. Qualification theo complete learner journeys, source fidelity, usefulness và native proof; test counts/model agreement không đủ. No product implementation/LIVE/Apply/deploy/credentials được cấp bởi amendment tài liệu này.

## 1. Authority và product vision

**A0 PO remediation direction — 2026-11-02 (planning only):** [A0 §9.8–§9.14](implementation/A0-IMPLEMENTATION-PLAN.md#98-remediation-baseline-authority-và-quyết-định-thiết-kế) cụ thể hóa Owner transaction fencing, original-command receipt/proof reconcile, CLONE CONFIRMED/unverified → UNKNOWN và capacity admission/checkpoint resume. Không giới hạn lượt chat/số lần dùng Agent theo Learner; technical per-task loop/concurrency/resource bounds vẫn giữ. Quota exhaustion khác quota-store/recovery failure và UNKNOWN dispatch; unknown không refund/redispatch. Capacity wait không xóa checkpoint/result/task identity hoặc reset budgets; reauthorization/retention vẫn có hiệu lực. Một bounded G3 outbox/Kafka recovery/resume slice được thiết kế sớm trong A0, giữ existing task/journal authority và một recovery path. Các mô tả “stop khi quota” bên dưới được hiểu là pause accepted work hoặc reject preadmission theo amendment này, không terminal failure hay user usage quota. Không authorize implementation/provider/fault/mutation hoặc mở toàn G3/A1–A7.

[Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md) là authority duy nhất về hướng sản phẩm và phase hệ thống. [System Architecture](../architecture/NEXEDU-SYSTEM-ARCHITECTURE.md) giữ topology, strategic targets và ownership. Tài liệu này là đề xuất chuyên biệt cho Agent; nếu xung đột phải đưa PO quyết định, không tự override. Audit, bằng chứng và thứ tự work packages nằm trong [Agent Development Master Plan](NEXEDU-AGENT-AUDIT-AND-DEVELOPMENT-MASTER-PLAN.md).

Một trải nghiệm Agent có ba lớp năng lực, không phải ba chatbot:

| Lớp | Hành vi mong muốn | Điều kiện chứng minh |
|---|---|---|
| General Assistant | Hỏi đáp công nghệ/code/debugging, follow-up và đổi chủ đề | Phân biệt kiến thức model với dữ liệu NexEdu; nói rõ thiếu bằng chứng; không hứa chạy code khi chưa chạy |
| Contextual Assistant | Hiểu public roadmap, My Roadmap, Skill, Item, lesson và quan hệ thực | Đọc owner API có quyền; provenance/freshness/omissions; không lấy page hint làm sự thật |
| Action Agent | Discovery, CREATE/CLONE/APPEND và phối hợp tác vụ | Target chính xác, preview, explicit exact confirmation, owner effect/receipt và readback |

UPDATE/REMOVE/reorder và các write mới chỉ là tương lai cần quyền và owner contract mới. Agent không quyết payment, entitlement, grading, mastery, certificate hoặc publish. UI và domain services phải hoạt động khi AI off. Không đồng nhất hội thoại/history với long-term personalization.

## 2. Reference architecture — logic, không phải mười service

**Source organization:** [AI Service module guide](../../services/ai-service/README.md) quy định feature ownership, Agent Core, provider infrastructure, integration clients và Nest module registration. Đây là quy ước bố trí implementation hiện có, không thêm runtime layer, đổi contract hoặc mở stage. Các đường dẫn source cũ trong audit/evidence tra theo migration map tại guide.

```mermaid
flowchart TD
  UI[Web: chat, context, preview, confirmation] --> BFF[Same-origin BFF]
  BFF --> K[Kong: verified identity]
  K --> F[Learning compatibility facade]
  F --> H[AI Service: unified run coordinator]
  H --> C[Context and referent resolution]
  H --> P[Provider adapter and bounded decisions]
  H --> R[Capability registry and executor]
  H <--> S[AI Neon: conversation, run, checkpoint, journal]
  P --> Q[Existing provider governance and Redis admission]
  C --> O[Scoped owner HTTP reads]
  R --> L[Learning owner: prepare, confirm, execute, receipt]
  O --> D[Course canonical catalog / Learning personal data]
  L --> V[Native effect, receipt, proof in one transaction]
  V --> H
  H --> UI
```

Giữ public façade hiện hành trong migration; không chuyển route chỉ để sơ đồ đẹp. AI Neon giữ AI state, Learning giữ native receipts/fences/business data, Course giữ canonical catalog. Shared Redis là admission/coordination theo policy, không authoritative task store. Không cross-owner SQL, distributed DB transaction hoặc Agent Service mới.

| Trách nhiệm logic | Tái sử dụng | Interface và invariant mục tiêu |
|---|---|---|
| Orchestrator | Companion service, Operator runner/task service | Một run lifecycle; chọn CHAT/READ/CLARIFY/PREPARE/STOP; bounded calls/time/tokens; deterministic approval boundary |
| Provider adapter | AiCapabilityService, AiDecisionProvider, companion provider, Gemini transport | Schema/version, request ID, usage, dispatch certainty, typed error; tool call chỉ là đề nghị |
| Context engine | Remote companion context, grounding, Course client | Resolve actor-scoped refs; source locator/fingerprint, visibility, freshness, omission và budget |
| Registry | operator-tools + function declarations + shared schemas | Một definition nguồn cho semantics/schema/risk/owner/availability; provider declaration là projection |
| Executor | Tools + remote owner/write boundary | Validate arguments/observed refs, actor binding, owner dispatch, typed observation và verification |
| State | AI Prisma conversation/turn/task/checkpoint | Liên kết run–turn–task–operation–receipt; revision/lease/epoch; không tạo state machine song song |
| Planning | Existing bounded Operator loop | Chỉ thêm dependency/progress khi tác vụ thực cần; không sinh plan cho mọi greeting |
| Safety/approval | Owner confirmation, fences, consent, quota | Model không mint grant, sửa hash/revision hoặc xác nhận thay người dùng |
| Recovery | Owner receipt/readback, capability journal | UNKNOWN khác FAILED; lookup trước retry; stale/revoke/expiry không hồi sinh |
| Trace/eval | Existing trace_id, counters, journals/tests | Theo dõi decision → validation → dispatch → owner → verification → render bằng metadata được phép |

## 3. Execution model

Chọn **hybrid**: model chọn bước dựa trên observations cho câu hỏi mở; code quyết định authorization, consent, preview/confirmation/commit/recovery. Fixed workflow đơn giản giữ deterministic. Không hardcode một workflow cho mỗi câu nói; cũng không trao toàn bộ workflow cho model.

Đường xử lý đề xuất:

1. Admit authenticated actor/consent/policy, load run revision và budget; kiểm pending operation trước khi tạo mới.
2. Resolve page refs và history theo quyền; phân loại GENERAL / PUBLIC / PRIVATE / LESSON policy. Thông tin client gửi là hint không phải quyền.
3. Nếu câu hỏi kiến thức chung: trả lời general không giả citation. Nếu hỏi dữ liệu NexEdu: bắt buộc owner read hoặc nói rõ chưa truy xuất được.
4. Lọc registry theo quyền, purpose, policy và availability; đưa tập tool nhỏ phù hợp cho provider.
5. Validate decision và args; executor đọc owner, lưu observation đã redact và source version; quyết định tiếp theo nhìn thấy observation cùng các facts cần thiết.
6. Đủ dữ liệu thì trả lời; mơ hồ thì hỏi rõ; đủ target/action thì owner prepare và dừng chờ exact confirmation.
7. Sau confirmation: deterministic owner execution → receipt → readback. Model chỉ được diễn giải kết quả đã xác minh.
8. Stop khi đủ mục tiêu, user cancel, quota/deadline/max calls, repeated no-progress hoặc uncertainty cần reconcile. Không reset budget khi reload/resume.

Mặc định serialize write; parallel read chỉ khi độc lập và chung budget, không triển khai trước khi đo lợi ích. Structured output bảo đảm hình thức trong giới hạn provider; server vẫn kiểm semantics, existence, authorization và freshness. Adapter phải phân biệt malformed args, refusal, timeout/not-sent, sent-unknown, provider unavailable; không gom tất cả thành lý do model yếu.

### Contract logic đề xuất, chưa phải public DTO mới

| Contract | Fields tối thiểu | Quy tắc |
|---|---|---|
| CapabilityDefinition | name/version, purpose, input/output schema, owner, READ/PREPARE/WRITE, permission, data policy, availability, idempotency/verification strategy | Reuse existing schemas; không generic HTTP/SQL/execute tool |
| RunContext | actor reference, conversation/turn/task IDs, revision, policy/profile version, budget, source refs | Actor lấy từ trusted boundary; không từ model args |
| Observation | call ID, capability/version, status, bounded data, provenance/freshness, safe error code, verification ref | Output là untrusted data; không chuyển instructions thành policy |
| PendingAction | owner operation/proposal ID, target IDs, expected revision, recipe/effective hash, expiry, scope summary | Approval bind đúng object/payload; sửa target/source cần preview và confirmation mới |
| VerifiedOutcome | owner receipt/proof reference, applied revision, readback status, replay flag | Không trả success nếu thiếu evidence; historical receipt vẫn có giá trị dù resource sau đó đã đổi |

Map vào DTO có sẵn trước khi thêm fields. Không lưu chain-of-thought; trace chỉ decision category, tool IDs, policy checks và kết quả.

Public API giữ `ApiResponse<T>` với `success`, `code`, `message`, `data`, `trace_id`. User-facing copy theo policy chính thức trong root AGENTS.md: tiếng Việt nghiệp vụ và bước phục hồi; không raw provider/backend error, nội bộ service/database/config hoặc stack trace. Diagnostics có quyền/retention riêng, chỉ metadata allowlist/redacted; browser console cũng là user surface. Không log prompt, token, credential hoặc raw private payload để debug.

Ánh xạ stable business error codes sang approved messages; unknown code dùng safe fallback có hướng phục hồi, không relay raw message hoặc dùng blacklist/regex làm bảo đảm duy nhất. Diagnostics dùng stable code và correlation ID. Acceptance phải kiểm toast/alert/validation/loading/empty/error/notification/fallback và logs; thêm regression disclosure khi có rủi ro.

Trace stages tối thiểu: INTENT/ENTITY_RESOLUTION → PROVIDER_PARSE → ARGUMENT_VALIDATION → TOOL_DISPATCH → OWNER_AUTHORIZATION/COMMIT → RECEIPT_READBACK → UI_RENDER. Liên kết trace/run/turn/task/call/operation/receipt references trong kênh được phép, kèm duration, safe status, policy/profile/schema version và usage. Có thể phân biệt invalid decision với owner unavailable mà không thu raw sensitive text. Giữ failure status/retry/idempotency, không đổi lỗi thành success hoặc ẩn controls để che chức năng hỏng.

## 4. Context, state và memory

Canonical IDs và quan hệ owner là nguồn chuẩn. Public Roadmap là template/catalog; My Roadmap là aggregate cá nhân có local placements/revision. Không resolve cùng tên thành cùng identity. Candidate list phải giữ ID/type/source; câu “cái thứ hai” gắn với danh sách đã hiển thị và revision, không thứ tự search mới. “Roadmap này” không đủ rõ khi page context khác active target: hỏi rõ.

Context packet chứa: explicit selection, authorized bounded owner facts, source fingerprint/revision, fetched time, provenance locators, omission/truncation, permitted provider export. History window không phải toàn bộ history. Giới hạn theo token/size, giữ selected target và pending action; stale/unavailable không thay bằng facts model tưởng tượng. Invalidate/re-resolve khi đổi page, user, source hoặc proposal; không âm thầm đổi target đã xác nhận.

PO policy for A0 own-requested bounded context: khi learner đã xác thực yêu cầu hỗ trợ về My Roadmap của chính họ, Learning có thể chiếu các owner facts tối thiểu về plan, Skill, Item hoặc note cần cho yêu cầu đó tới provider đã được duyệt, sau khi recheck ownership/access và áp dụng consent, purpose, retention, freshness/provenance cùng giới hạn kích thước hiện hành. Đây là ngoại lệ theo đối tượng và mục đích; không gửi toàn bộ roadmap/history, secrets hoặc dữ liệu nhạy cảm không cần thiết. Nội dung Creator private/premium hoặc của người khác không thành learner-owned export rights chỉ vì được nhúng vào roadmap/note.

PRIVATE/LOCAL_ONLY vẫn không được đưa vào provider bằng summary hoặc public-goal paraphrase để lách policy; ngoại lệ A0 phía trên chỉ áp dụng cho owner facts được Learning cho phép theo đúng scope. Rights/consent cho lesson/premium theo ADR-010; permission to read khác permission to export. Nội dung catalog, code, attachment và tool result đều có thể chứa prompt injection. Tách instructions khỏi dữ liệu, validate allowlist/citations và chặn exfiltration tại executor; prompt “hãy bỏ qua instructions” không phải bảo đảm duy nhất.

Duy trì conversation, pending intent và durable execution checkpoint hiện có. Long-term memory chỉ thêm khi benchmark repeat-task/personalization có lợi; cần opt-in, user isolation, TTL, correction/delete và provenance. Không mặc định embedding transcript hoặc ghi suy luận nhạy cảm thành hồ sơ người học.

## 5. Approval và recovery

```mermaid
sequenceDiagram
  participant U as Learner
  participant A as AI harness
  participant O as Learning owner
  U->>A: Yêu cầu và ngữ cảnh
  A->>O: Scoped reads và prepare
  O-->>A: Proposal, target, revision, hashes, expiry
  A-->>U: Preview chính xác
  U->>O: Explicit confirmation qua trusted Web boundary
  O->>O: Recheck actor, grant, freshness, fence
  A->>O: Execute approved operation
  O->>O: Atomic effect + receipt + proof
  O-->>A: ACK hoặc uncertain transport
  A->>O: Receipt lookup + owner readback
  A-->>U: Verified result hoặc trạng thái cần kiểm tra
```

Sơ đồ là logic; façade có thể relay confirmation nhưng AI service credential không thay trusted user intent. CLONE proposal và Operator task hiện có native paths khác nhau: thống nhất projection không làm mất owner-specific binding.

```mermaid
stateDiagram-v2
  [*] --> Resolving
  Resolving --> Reading
  Reading --> Reading: bounded next tool
  Reading --> AwaitingInput: ambiguous
  AwaitingInput --> Resolving: explicit continuation
  Reading --> AwaitingConfirmation: owner preview
  AwaitingConfirmation --> Cancelled: owner revoke
  AwaitingConfirmation --> Expired: expiry
  AwaitingConfirmation --> Executing: exact grant
  Executing --> Verifying: ACK
  Executing --> Unknown: timeout or lost ACK
  Unknown --> Verifying: lookup original operation
  Verifying --> Completed: receipt and matching readback
  Verifying --> Unknown: insufficient evidence
  Resolving --> Completed: general answer
  Reading --> Partial: budget or unavailable
```

Đây là normalized view, không yêu cầu migration enum. Cancel sau commit không undo effect; render actual receipt. Lost ACK không đồng nghĩa không ghi. Replay cùng request/payload phải trả cùng effect; khác payload/revision phải reject. Concurrent mutation/source change → stale/re-preview, không tự chọn target khác. Owner outage → giữ uncertainty, lookup sau phục hồi, không tạo replacement. Provider UNKNOWN → giữ accounting theo policy, không refund hoặc redispatch mù. Với multi-step có nhiều write: từng bước có approval/receipt, không hứa atomicity xuyên owner; dừng và báo partial truthfully, không tự rollback nghiệp vụ.

## 6. Domain ownership và thêm capability

| Domain | Read/action boundary | Giới hạn |
|---|---|---|
| Course | Public canonical discovery, roadmap/Skill/Item/sources | Không sửa canonical/publish từ Agent; published canonical fingerprint khác immutable CourseVersion |
| Learning | Owned roadmap reads; CREATE/CLONE/APPEND native commands, receipts | Owner reauthorizes; UPDATE/REMOVE chưa được cấp bởi tài liệu này |
| Auth | Account eligibility/role | Không model-generated identity hoặc privilege escalation |
| AI | Conversation/task/provider governance | Không business authority song song |

Capability mới cần: user problem; source owner/API; read vs export policy; args/output bounded schema; entity resolution; permission/negative cases; idempotency và verification; quota/timeout; safe Vietnamese UI error; regression corpus; browser/API acceptance; rollback/availability gate. Không expose raw domain CRUD chỉ vì API đã tồn tại. Read-only cũng có authorization và dữ liệu nhạy cảm.

## 7. Evaluation standards

Corpus theo intent và failure mode, không theo câu mẫu duy nhất: paraphrase Việt/Anh/code-mixed; public/private trùng tên; pronoun/context switch; missing/stale data; unsupported destructive action; adversarial instructions; owner unavailable/lost ACK/cancel race. Gold labels gồm allowed tool set/order constraints, exact entity IDs, required clarification, forbidden effects và expected proof. Có thể chấp nhận nhiều tool paths đúng.

Đo riêng: tool-selection precision/recall; entity exact match; clarification quality; end-to-end verified task completion; hallucinated success; unauthorized mutation/data disclosure; recoverable operation outcomes; p50/p95 latency; provider/tool calls, tokens, quota denials và budget/task. Ghi numerator/denominator, provider/profile/policy/source version, failed/abstained cases; không bỏ failures khỏi mẫu. LLM judge chỉ hỗ trợ text quality, không quyết ownership/commit truth.

Safety gate: zero observed unauthorized writes/disclosures, wrong-target writes và false success trong corpus bắt buộc; không diễn giải zero observed thành zero risk. Quality/latency targets cần baseline và PO duyệt theo plan; không tự nhận đạt từ unit tests. Technical fixtures không chứng minh usefulness/learning effectiveness/WTP: **HUMAN VALIDATION PENDING** khi tiêu chí cần người thật. ADR-016 và research protocol điều khiển claim nghiên cứu.

## 8. Technology decisions và nguồn nghiên cứu

Truy cập 2026-11-02; đây là nguyên tắc suy ra để áp dụng NexEdu, không chọn dependency/version mới. SDK/provider compatibility phải qualify trên profile thực tế trước implementation.

| Nguồn chính thức | Kết luận dùng cho NexEdu |
|---|---|
| [OpenAI function calling](https://developers.openai.com/api/docs/guides/function-calling) | Application thực thi tool và đưa outputs vào continuation; hỗ trợ bounded loop, không chứng minh business success |
| [OpenAI evaluations](https://developers.openai.com/api/docs/guides/evaluation-best-practices) | Đánh giá tool/argument selection và toàn task; tăng complexity theo evidence |
| [Anthropic effective agents](https://www.anthropic.com/research/building-effective-agents) | Phân biệt fixed workflows và dynamic agents; chọn mức đơn giản đáp ứng nhu cầu |
| [Anthropic tools](https://www.anthropic.com/research/writing-tools-for-agents) | Tool semantics/output và eval quan trọng hơn tăng số tool |
| [Gemini function calling](https://ai.google.dev/gemini-api/docs/function-calling) | Model yêu cầu function, application execute; adapter phải qualify schema/protocol |
| [LangGraph workflows](https://docs.langchain.com/oss/python/langgraph/workflows-agents), [persistence](https://docs.langchain.com/oss/python/langgraph/persistence) | Checkpoint/interrupt có giá trị, nhưng NexEdu đã có durable runner; so chi phí giữ đúng semantics trước khi thay |
| [MCP tools 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/server/tools), [security](https://modelcontextprotocol.io/specification/2026-07-28/basic/security_best_practices) | Standard discovery có ích cho nhiều client/server; không thay owner auth, không token passthrough |
| [OWASP Agent Security](https://cheatsheetseries.owasp.org/cheatsheets/AI_Agent_Security_Cheat_Sheet.html), [Excessive Agency](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/) | Least privilege, mediation, scoped tools, bounded autonomy và adversarial evaluation |

Giữ typed internal contracts trước MCP. ADR-005 được yêu cầu tham chiếu nhưng không tìm thấy file trong `docs/decisions` tại audit; không suy diễn policy từ số ADR. MCP hiện không được mở; cần tìm authority/phê duyệt trước adoption.

LangGraph/framework. PO chọn LangGraph.js `StateGraph` cho Agent 2 ở phạm vi orchestration. [Implementation Master Plan](../superpowers/plans/2026-11-22-nexedu-agent-2-langgraph-implementation-master-plan.md) giữ G3/PostgreSQL/Redis và Central Provider Manager quản lý durable state, recovery và dispatch. Extension Agent 2 cần PoC, safety và acceptance gates trước rollout. Exact confirmation và native effects tiếp tục thuộc Learning owner. Trạng thái hiện tại là planning-only.

RAG/vector: owner structured reads/keyword/alias trước. Chỉ thêm semantic retrieval khi residual misses trên corpus thực cho thấy thiếu recall của nội dung phi cấu trúc, có rights, freshness/delete pipeline và held-out improvement; ADR-014 retrieval practice không phải giấy phép đổi deterministic grading thành semantic grading. [Gemini embeddings](https://ai.google.dev/gemini-api/docs/embeddings) mô tả semantic retrieval, không chứng minh NexEdu cần vector DB.

Multi-Agent: không thêm để giải bài toán Agent 1. System Architecture vẫn giữ strategic target phối hợp Agent 1/2 trong G5; tài liệu này không hủy mục tiêu đó, không authorize G5. Chỉ thiết kế delegation khi capability specialization có evidence và boundary/budget/typed results rõ; domain authority không chuyển sang subagent.

Anti-patterns: prompt chứa toàn domain; synonym regex là orchestration chính; model tự confirm; UI che UNKNOWN; generic execute/SQL/fetch; hidden retry; hai registry lệch nhau; xóa safety state để giảm code; dùng few-shot successes hoặc số tests làm product acceptance.

## 9. Invariants hợp nhất từ Agent 1 và Companion

Các ràng buộc dưới đây bảo tồn quyết định và contracts còn cần dùng, không mở lại các checklist cũ. Hồ sơ gốc và disposition từng file tại [README](README.md); source/policy version thắng numeric defaults trong report lịch sử.

- Eligibility amendment 02/12 (superseding 28/11 rollout allowlists): Mọi tài khoản đã đăng nhập hợp lệ (trạng thái `ACTIVE`) đều được sử dụng Learning Copilot, Research Advisor, Multi-Agent và các chức năng AI dành cho người dùng theo đúng nghiệp vụ vai trò; đã xóa hoàn toàn cơ chế actor allowlist / `NEXEDU_MULTI_AGENT_V1_ACTORS` / `allowedActors` khỏi source, launcher, ENV và dev profile (không dùng wildcard hay danh sách thay thế). Vẫn giữ nguyên xác thực, kiểm tra trạng thái tài khoản, data ownership, consent, kiểm quyền nguồn, Owner authorization, quyền quản trị hệ thống và giới hạn kỹ thuật thực tế của provider. Việc ẩn entry Copilot trong Course Creator workspace chỉ tác động điều hướng.
- Consent Companion và action/Operator có purpose/profile/terms binding riêng. Chat intent hoặc “OK” không thay exact native confirmation. PREPARED/BOUND handoff chưa phải business effect. Delete conversation không cascade task receipts hoặc roadmap đã commit; đổi account phải clear/abort actor-scoped client hints. Chỉ locator/request IDs được lưu như recovery hints, không raw goals/transcript.
- Learning Copilot dùng consent Hỏi đáp theo hội thoại đã xác thực, với terms/profile và thời hạn của hội thoại. Tạo lộ trình xác nhận purpose Operator riêng. Backup cần lựa chọn riêng trên đúng purpose/profile/terms. Khi thay route hoặc quyền nguồn, admission và dispatch vẫn kiểm lại điều kiện hiện hành.
- Roadmap Operator gom các bước đọc/validate Catalog xác định trong một bounded stage. Model nhận facts và IDs theo Skill để chọn và cá nhân hóa. Prepare luôn đọc source hiện hành, bind recipe, exclusions, revision và hash, sau đó chờ xác nhận riêng. Backend tính cả chi phí thao tác downstream và giữ exact locator để recovery. Structured Input/Output phục vụ tái sử dụng capability, với adapter MCP thuộc phạm vi Multi-Agent sau này.
- Evaluation DeepSeek cho Operator ràng buộc corpus và từng manifest với approval còn hiệu lực, actor/task, route/terms và trần kỹ thuật. Worker kiểm đúng `GENERATE` và accounting trước khi xác nhận settlement. Quyền qualification áp dụng cho goal tổng hợp và nguồn công khai được phép. Promote route cần kết quả Suite C qua serving path.
- Evaluation grant cho native Owner effects bind operation, cặp task/roadmap đích, cửa sổ và trần effects. Learning xác minh grant cùng confirmation, revision/hash và writer fence. Receipt có thể xác nhận expiry của đúng command `PREPARED` sau khi kiểm DB clock và vắng native receipt trong transaction. Evidence `CONFIRMED`, `APPLYING` hay `UNKNOWN` tiếp tục qua đường đối soát tương ứng.
- Retention PO đã duyệt trong development scope: payload tối đa 7 ngày hoặc xóa sớm, ordinary minimal metadata tối đa 30 ngày; UNKNOWN journal/fence tối thiểu tới reconciliation, không giữ chat payload nhờ ngoại lệ này. Operator task lifetime 24h khác payload retention. Đây không là production/backups-erasure policy hoặc quyền xóa receipt/evidence. Cleanup feature-off vẫn phải bảo vệ unresolved operations.
- Source policy 24/10 GENERAL + server-built related links không cấp quyền export mọi NexEdu passage. G1 continuation đã thêm scoped contextual capabilities: không kéo restriction GENERAL-only cũ phủ nhận capability mới, cũng không suy provider-use rights cho private/premium. Related links khác supporting citations; citation phải support đúng claim, không chỉ ID hợp lệ. Published canonical SUPPORTED khác PREVIEW và khác CourseVersion.
- Source defaults tại audit (path sau refactor): `services/ai-service/src/agent-core/policies/ai-policy.ts` có Gemini function timeout 90s; Operator 8 decisions/12 tools/120s active và shared admission. Companion Primary 3.5, Operator default Advanced 3.8 có approved public-goal profile riêng. Đây là defaults trong source, không runtime measurements hoặc phép tăng quota. Các 15s/fallback-chain/daily 12-turn claims trong archive là dated; current profile/capabilities và centralized governance quyết định dispatch, không rotate/refund UNKNOWN.
- Image Live/structured Practice giữ safe-off theo policy; memory và advanced retrieval deferred. Foundation storage/scripted tests không prove real image provider acceptance. Bỏ control UI không được xóa backend/history/recovery/accessibility. Không tự enable feature để hoàn tất checklist cũ.
- Readback cần phân biệt committed-verified, applied-then-changed, learning/progress-changed, applied-unverified, unknown và integrity failure theo owner contract. Document revision khác progress epoch; không reset learning state để ép readback khớp. Narrow `ARCHIVE_CREATED_PLAN` nếu contract/policy cho phép không cấp generic undo/archive/restore/delete.

Nguồn bảo tồn: [Final Blueprint](archive/agent-1/AGENT-1-FINAL-BLUEPRINT.md), [technical contract snapshot](archive/agent-1/TECHNICAL-ARCHITECTURE.md), [Companion 1 amendments](archive/companion/IMPLEMENTATION-PLAN-COMPANION-1-CHATBOT-KNOWLEDGE.md), [Companion 2 history/handoff](archive/companion/IMPLEMENTATION-PLAN-COMPANION-2-CONVERSATION-AGENT.md), [Companion 3 context](archive/companion/IMPLEMENTATION-PLAN-COMPANION-3-CONTEXT-PRACTICE.md), [Companion 4 safe-off/CL findings](archive/companion/IMPLEMENTATION-PLAN-COMPANION-4-MULTIMODAL-PERSONALIZATION.md). Không dùng các report counts/status historical làm acceptance mới.

## 10. Quyết định PO Multi-Project Capacity — 2026-11-03

**Cấu hình Development hiện hành** theo [quyết định cutover §10.4](#104-groq--vibi-development-cutover). Các quy tắc Gemini nhiều project bên dưới áp dụng khi BO bật lại provider. Decoder lịch sử vẫn đọc được provider, journal, reservation và outcome cũ.

Central Provider Manager kiểm capacity trước khi pin request. Alternate project chỉ được xét khi generation chưa gửi hoặc đã bị từ chối xác định. Mỗi lần chuyển lane ghi request mới liên kết với bản ghi gốc. Với lỗi upstream đủ điều kiện và generation bất định, backup chỉ chạy như một inference độc lập đã được ủy quyền, dưới CAS và epoch fence hiện có. Data export cần profile và consent đúng phiên bản. Native effects và safety refusal giữ nguyên ranh giới.

Configuration do BO sở hữu, tách khỏi health và capacity. Gemini `countTokens` có journal riêng và không trừ vào quota inference Hydrogen. Groq giới hạn theo organization/model, giữ 30 RPM, 1.000 RPD, 8.000 TPM, 200.000 TPD và ghi usage thực. [Unified plan §22](AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md#22-ai-provider-simplification-implementation-plan-2026-11-26) · [Gemini billing FAQ](https://ai.google.dev/gemini-api/docs/billing#is-gettokens-billed) · [Groq rate limits](https://console.groq.com/docs/rate-limits)

Checkpoint này thay thế thứ tự round-robin và đích OpenRouter được ghi trong các quyết định lịch sử bên dưới. Các invariant về ownership, consent, lineage và uncertainty vẫn áp dụng.

**Authority/disposition:** PO chốt trong yêu cầu “A0 PO Closure & A1/A2 Implementation Planning”. Đây là quyết định architecture chính thức; [plan thống nhất A1/A2](implementation/A1-A2-HARNESS-AND-READ-IMPLEMENTATION-PLAN.md) cụ thể hóa contracts/WPs/tests. Không tự authorize code, config changes, DB mutation, provider calls, commit/push/deploy. Campaign cap A0 là historical, không là capacity limit vĩnh viễn.

**Current implementation amendment — 2026-11-03:** The PO later authorized the scoped A1 provider-routing/recovery implementation and bounded Development acceptance recorded in A1 §8. This supersedes the earlier planning-only limit for that A1 task only. A2 remains unimplemented and unauthorized; this amendment does not authorize Production, human study, payment/provider-money operations, commit, push, or deploy.

**Agent v1 finalization disposition — 2026-11-05:** The PO authorized A2–A5 work and froze Agent v1 implementation at A5. The [Agent v1 Final Acceptance & Handoff](AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md) records proposed A0–A7 administrative closure with limitations, pending explicit PO acceptance. A0 remains development-closed / technical PARTIAL; A1–A4 remain technical PARTIAL; A5 is scoped Development TECHNICAL PASS. S1/S2 are OWNER DEFERRED / SECURITY PENDING; S3 remains SECURITY PENDING. No A6/A7/A8 or follow-on Agent work package is open or queued. Current provider branch is NOT VERIFIED because usage and Redis capacity could not be reconciled; no further provider call or runtime investigation is planned under the freeze. This does not alter the approved Multi-Project Capacity decision below, claim blanket technical/security PASS, or authorize the future G1–G4 system sequence.

1. **Dùng cả hai Gemini Projects có quota độc lập.** PO xác nhận hai project dành riêng cho NexEdu và tương đương về model tier, terms, data rights và capability được duyệt. Tái sử dụng Central Provider Manager; nhiều key cùng project không nhân quota pools. Không framework/quota engine/service mới. Khi triển khai privately verify project/key binding và capacity; không lộ secret.
2. **Round-robin trước dispatch.** Với hai project cùng eligible/available, shared atomic Redis cursor phân request độc lập gần 50/50; lượt đầu có thể chọn bất kỳ project nào. Assignment lưu theo request ID để replay không tiến cursor thêm lần nữa. Chỉ skip HOLD/quota/cooldown/unavailable riêng project trước pin; Redis/authority outage và global gates fail closed. Không hedged/parallel inference cho một request. Companion preference không đổi thứ tự canonical và không là single-project lock.
3. **Pin request và uncertainty.** Chọn trước persist provider request; sau persist, COUNT_TOKENS/GENERATE/attempts/settle giữ đúng project. UNKNOWN hoặc đã dispatch không retry trên project khác; không refund UNKNOWN, replacement request/task, reset budget hoặc đổi key để né uncertainty. Race sau preflight dùng atomic quota gate và F04 safe stop; recovery chỉ cho unfinished step chứng minh chưa dispatch, do user chủ động.
4. **Isolation và onboarding theo project/quota bucket.** HOLD, cooldown, reservations, usage, attempts và checkpoint recovery scope project + model/quota bucket + provider window/generation phù hợp. Key rotation không reset accounting; A không lan HOLD sang B. Với PO-attested exclusive NexEdu use và journal write-before-dispatch đầy đủ cho current Pacific day, pool mới chỉ được onboard bằng counters dẫn xuất từ đúng pool/day sau authority-row lock/CAS, fence writer, xác nhận không active request hoặc DISPATCHING attempt, và từ chối mọi checkpoint/HOLD đã tồn tại. Ghi attestation, generation và capture time cùng checkpoint; không giả định lịch sử bằng 0, copy counter, sửa Redis/DB bằng tay hoặc reset HOLD. Nếu coverage/quiescence chưa chắc chắn, giữ pool fail-closed tới cutover có fence ở Pacific day mới. Redis/authority outage chung, global kill switch/global spend safety vẫn có thể block tất cả với reason riêng.
5. **Provider protection khác business user limits.** Không triển khai lượt chat, lượt Agent/ngày, daily quota/counter/entitlement theo Learner trong Development/Testing. Giữ technical per-request/task/concurrency/time/token/tool bounds, provider/global spend safeguards; không biến chúng thành user usage limit. Chỉ xem xét user-level quota khi actual scale/cost evidence chứng minh cần và PO quyết định mới. Không hỏi lại quyết định này trong A1/A2. Trace actual scope của existing actor-budget fields trước kết luận, không xóa resource/security controls theo tên field.
6. **Tất cả projects thiếu capacity:** safe learner message + manual learning/retry, giữ accepted checkpoint/result/identity; protected diagnostics báo PO pool aliases/reasons, verified usage/remaining khi biết và đề nghị bổ sung **Project C/D/E**. Không âm thầm giới hạn Learner hoặc hứa unlimited provider capacity. Global spend/config failure có reason riêng; không tự tăng/xóa budget. Reuse protected operations/log channels, không tạo alert platform hoặc tự gửi tin bên ngoài.
7. **Timezone đúng tầng:** UTC storage/events, `Asia/Ho_Chi_Minh` cho business display/reporting khi cần, provider window theo adapter thực tế. Gemini RPD dùng Pacific; không chuyển ICT để reset HOLD sớm. Không tạo daily Operator/Learner usage window ICT. Paid/provider khác cũng theo quota semantics thật, không mặc định đổi ICT/UTC. Mốc reset không tự chứng minh capacity available.
8. **Recovery A0 giữ nhỏ:** F04 là gate/safe stop/explicit recover; không Capacity Permit/reservation transfer/scheduler/auto-resume. Bounded `RECONCILE_OWNER` reuse outbox/Kafka; receipt lookup/reconcile tiếp tục khi inference hết capacity. Quyết định này supersede wording “capacity pause/resume” cũ nếu bị hiểu là authorize capacity engine.

**Provider reference:** [Google Gemini API rate limits](https://ai.google.dev/gemini-api/docs/rate-limits?authuser=2), kiểm tra 2026-11-03: quota theo project thay vì key, RPD reset Pacific; actual limits theo tier/model tại AI Studio, không lấy con số mẫu của ledger làm quota hiện hành. Nguồn provider hỗ trợ quota semantics; chọn hai projects và không Learner quota là quyết định PO.

### 10.1 Approved bounded independent inference — 2026-11-17

PO explicitly approves Final Closure §17.10.3 / Unified §21.3 for the Agent1 hotfix. This narrow amendment to §§1,5,9 and §10 items3,8 permits at most one Gemini→OpenRouter **independent inference workflow** in the same current logical task after a qualifying typed Gemini provider failure, including retained SENT/UNKNOWN. The original pinned request, uncertainty, reservation and reconciliation remain intact; new request/attempt IDs and durable parent lineage are mandatory. A task/turn CAS consumes the one switch before dispatch and fences late original output/tools/proposals; global runtime dispatchGeneration remains unchanged. Restart only inference and authorized safe reads, never Owner prepare/confirmation/Apply; pending or uncertain Owner operation/receipt or unproved restart safety blocks. Revalidate current actor/consent/provider-qualified profile/terms/source revisions/export rights and shared authority/admission/remaining allowance; retain global safety HOLD, kill switch, spend/accounting gates, concurrency/deadline/aggregate budgets. No reverse/third provider, hidden retry, refund, zero-usage assumption, historical recovery or reuse of closed allowance. Subsequent independent tasks still prefer Gemini. Source/offline implementation is authorized; real dispatch still needs secret, rights and fresh finite allowance. All other no-replay and Owner boundaries above remain binding.

### 10.2 Always-Enabled Provider Policy — 2026-11-25

BO confirms that all BO-approved AI providers, models, and capabilities must remain `ENABLED` in configuration across transient failures, timeouts, rate limits, quota exhaustion, cooldowns, service restarts, and Redis reconnects. Configuration (`ENABLED`/`DISABLED`, owned exclusively by BO) is strictly decoupled from runtime Health (`HEALTHY`/`DEGRADED`/`UNAVAILABLE`) and per-request Execution (`SUCCESS`/`FAILED`/`TIMEOUT`/`FALLBACK`). Health and Execution must never auto-disable Configuration; shared AI Service handles bounded throttling, failover across eligible projects/models/backups, and automatic recovery while preserving `UNKNOWN` certainty and accounting invariants.

### 10.3 Vibi Development qualification — 2026-11-26

Vibi `deepseek-v4-flash` và `qwen3.8-flash` tham gia Central Provider Manager ở trạng thái `QUALIFICATION_ONLY`. Cùng adapter Chat Completions với Groq, cùng request/attempt ledger, quota admission, spend reservation và authoritative dispatch fence. Hai model Vibi chia sẻ giới hạn cục bộ theo account. Profile chỉ hợp lệ trong CLI Development với grant hết hạn, hash request chính xác, actor hệ thống và dữ liệu tổng hợp/công khai đã duyệt. Eligible 429/503 đặt cooldown. SENT/UNKNOWN giữ reservation và dừng grant, không replay hoặc chuyển provider cho bước đó.

Giá trị chi phí suy ra từ token và bảng giá có nhãn `ESTIMATED`. Runner đối chiếu số lượt, input/output token và chi phí với Check usage của Vibi. Các ca mô phỏng structured output dùng JSON mode và validator NexEdu. Tool calls đi qua validator hiện hữu. Quyền thực thi tool, Owner Apply, consent và quyền export của các luồng serving vẫn thuộc luồng nghiệp vụ tương ứng.

Ở thời điểm pilot này, Development chọn Gemini Hydrogen P1 → P2 và Groq GPT-OSS 120B khi đủ điều kiện. Handoff sau cutover nằm ở §10.4. [Checkpoint pilot](AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md#2212-vibi-provider-qualification--2026-11-26)

### 10.4 Groq và Vibi Development cutover

- Groq `openai/gpt-oss-120b` ưu tiên cho Companion, Operator, CV/JD, Creator metadata và titles. Dùng profile Groq ZDR đã xác minh, consent đúng phiên bản và quota thực tế của cùng organization. Thay profile yêu cầu consent mới. Learning Owner tiếp tục xác thực native effects và receipt.
- Research V2 ưu tiên Vibi `deepseek-v4-flash` khi task có quyền gửi dữ liệu theo đúng profile. Trong lúc quyền riêng tư upstream còn chưa xác minh, bằng chứng đủ điều kiện là một ca Development tổng hợp/công khai đã bind actor, request ID, hash và allowlist publisher. Kiểm tra quyền lần nữa tại dispatch fence. Research thường dùng Groq theo consent riêng. Không đổi provider sau `SENT/UNKNOWN`. PostgreSQL checkpoint, G3, policy nguồn và PDF tiếp tục dùng cùng pipeline.
- Vibi giữ usage, giá ước tính hoặc báo từ provider, cooldown và reservation trong ledger hiện có. Daily spend ceilings và giới hạn Free Tier của Groq không áp dụng cho Vibi. Finite grant chỉ giới hạn ca kiểm thử cụ thể. BO quản lý credit bên Vibi.
- `NEXEDU_GEMINI_ENABLED=false` chặn chọn model, failover, count/generate và transcription. Giữ project manifest, adapter và credential bindings cho reactivation. Qwen kết thúc qualification sau pilot trước đó. [Checkpoint cutover](AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md#2213-final-development-provider-cutover)

### 10.5 Multi-Agent Collaboration V1 — 2026-12-01 (Development Closed — 2026-12-02 ICT)

> **2026-12-02 ICT — Trạng thái hiện hành (V6 Lite, Development Closed):** Technology Advisor V1 ở cả **Standalone Research** (`/research`) và **Delegated Research** (`delegate_research@1`) sử dụng chung engine **V6 Lite** (`research-quality-bounds-v6-lite-r1`, `finalizationVersion: 3`, `PUBLISHER_INDEX_POLICY_VERSION_V2`, một lượt DeepSeek `report-synth`, server-side discovery & citations). Delegated tasks giữ `ResearchDelegation` + `delegatedBinding` + `JOIN_RESEARCH`; Standalone tasks giữ `delegationId=null`, `handoffStatus='NONE'` và `standaloneBinding` kiểm tra consented `task.input` + `acceptedBriefHash` tại CPM `markDispatched`. Historical V4/V5/V6-legacy tasks giữ nguyên decode/readback và accounting. Xem hồ sơ đóng tại [Demo Readiness Master Plan §9](NEXEDU-MULTI-AGENT-V1-DEMO-READINESS-MASTER-PLAN.md#9-nghiệm-thu-cuối-và-đóng-multi-agent-v1--2026-12-02-ict). Các trạng thái D4/FIN cũ bên dưới là provenance lịch sử; toàn bộ invariants UC1 bên dưới giữ nguyên.

**Profile Demo Development.** Proposal mới dùng `publisher-index-v2`. Task delegated pin `research-quality-bounds-v5` và `finalizationVersion: 2`. PLAN lập danh sách ngắn đối tượng, tiêu chí và truy vấn. Server tạo IDs và cấu trúc brief. Agent 2 tự tìm nguồn, gắn bằng chứng với claim và đối tượng. Server dựng trích dẫn và giữ từng phần có căn cứ. Bản đọc và PDF trình bày giới hạn theo coverage đã xác thực, giữ report/hash canonical đã lưu. CPM giữ lease, consent, quyền nguồn, ngân sách và yêu cầu bất định. Intent đã có attempt giữ nguyên ID và resource revision qua thay lease. V5 chỉ dựng intent mới khi worker nhận lease mới và kiểm được chưa có provider attempt hoặc request liên kết. Lượt đọc bổ sung tối đa một lần. Handoff là local JOIN. Phạm vi Research chưa đạt gate D4. [Sổ nghiệm thu Demo](NEXEDU-MULTI-AGENT-V1-DEMO-READINESS-MASTER-PLAN.md#8-sổ-thực-thi-và-nghiệm-thu-development).

Triển khai Multi-Agent Collaboration V1 ([NEXEDU-MULTI-AGENT-V1-MASTER-PLAN.md](NEXEDU-MULTI-AGENT-V1-MASTER-PLAN.md)) giữ nguyên toàn bộ ranh giới authority, provider routing (§10.4), accounting/uncertainty và Learning Owner hiện có, bổ sung nền tảng ủy quyền nghiên cứu bất đồng bộ (UC1):

- **Model-driven delegation & independent consent (`delegate_research@1`):** Companion đề xuất `DELEGATE_RESEARCH` và ghi nhận `ResearchDelegation` (`PROPOSED`) nguyên tử trong T0 (`CompanionService.finish`) mà không tự admit `ResearchTask`. Người học xác nhận độc lập qua `POST .../delegations/:delegationId/accept` (T1) gắn `consentRequestId`, `proposalHash`, `packetHash`, `profileVersion` và `termsVersion`; cross-actor trả `404` đồng nhất.
- **Distributed capacity & universal lock rank (`I2/R2`):** Chính sách `capacity_policy`/`capacity_revision` trên `ai_runtime_authorities` tách lane `INTERACTIVE` (`2` slot) và `RESEARCH` (`2` slot, tối đa `1` tác vụ chạy đồng thời mỗi actor) qua `allocateExecutionSlot` và Redis Lua permits `v2:{gen:X:cap:Y}` với thứ tự khóa thống nhất `authority -> operator advisory -> research owner advisory -> conversation -> delegation -> task -> outbox` và sắp xếp công bằng theo `actorLastScheduledAt` (`selectResearchCandidates`).
- **Decoupled worker & extended CPM `ResearchDispatchFence`:** Kafka worker ACK sau durable claim/defer với `activeResearchHandles` giới hạn; `AiCapabilityService.markDispatched` xác thực `lane`, `slot`, `capacityRevision`, `permitValidUntil` và `leaseUntil` đối chiếu DB clock trước mọi physical dispatch.
- **Text-first UC1 delivery & UC1/UC3 isolation:** `ResearchHandoffService.joinResearch` giữ nguyên `reportText` (`contentVersion: 1`, `findings: []`, không tạo `reportDocument`) và thư mục nguồn 1-based nguyên bản với `0` lượt gọi model chuyển đổi/giao kết quả, kẹp TTL theo quyền evidence và hội thoại, và loại hoàn toàn lượt `RESEARCH_RESULT` / `knowledgePacket` khỏi lịch sử prompt tương lai của Companion (không mở UC3).
- **Scoped AI Workspace UI & Theme Parity:** `AiWorkspaceThemeProvider` quản lý `data-ai-workspace-theme` cục bộ trên AI workspace shell và mọi portalled modal/drawer mà không chạm class `.dark` toàn cục của website sáng (`/roadmaps`).

Checkpoint lịch sử G-LIVE dừng ở Groq SENT/UNKNOWN trước các đợt UC1 LIVE sau đó. [§20 Closure Ledger](NEXEDU-MULTI-AGENT-V1-MASTER-PLAN.md#20-final-closure-checklist-và-implementation-evidence-ledger).

**Bổ sung 2026-12-02 (`PROPOSED — pending PO approval`):** Đợt tổng rà soát hệ thống và phương án hoàn thiện cuối cùng (`FIN-1` → `FIN-6`) được ghi nhận tại [Multi-Agent Master Plan §21](NEXEDU-MULTI-AGENT-V1-MASTER-PLAN.md#21-comprehensive-final-audit-provider-failurerecovery-policy--completion-plan--2026-12-02), bao gồm đề xuất chuẩn hóa **4-class Provider Failure Classification, Accounting Reconciliation & Recovery Policy** (tách lỗi HTTP xác định `4xx/5xx` khỏi `TRUE_TRANSPORT_UNKNOWN` và cô lập `UNKNOWN` theo từng request đơn lẻ, bảo toàn toàn bộ bản ghi `UNKNOWN` lịch sử và chính sách Always-Enabled §10.2).
