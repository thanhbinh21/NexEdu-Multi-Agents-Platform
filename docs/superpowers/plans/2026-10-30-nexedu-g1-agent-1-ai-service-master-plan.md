# NexEdu G1 — Agent 1 Completion & AI Service Separation Master Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: dùng executing-plans hoặc subagent-driven-development khi được authorize thực thi; làm từng work package với TDD, scoped verification và review gates. Checkboxes dưới đây chưa đánh dấu hoàn thành.
>
> **Status:** G1 PARTIAL — FINAL REVIEW (30/10/2026). Independent review đã phát hiện regression P1 sau separation và sửa trong phạm vi G1. Các checkpoint TECHNICAL COMPLETE trước review không thay acceptance gates §11; disposition và evidence mới tại §12 và [Final Review & Closure](../../testing/G1-FINAL-REVIEW-CLOSURE-2026-10-30.md). Chưa authorize commit/push/deploy hoặc G2–G6.
>
> **Goal:** hoàn thiện Agent 1 Text/Core residuals/recovery và chuyển AI runtime/provider management sang service + Neon database riêng, giữ nguyên public contracts, domain ownership, privacy, quota và uncertain effects.
>
> **Architecture:** strangler theo capability và một writer epoch: Learning giữ public compatibility façade và native owner commands; AI giữ Companion/Operator runtime/history/tasks/providers/usage. Remote owner prepare/confirm/execute/receipt/readback thay callback transaction chung. G1 giữ DB-backed task runner, shared Redis admission; Kafka jobs thuộc G3.
>
> **Tech stack:** NestJS/Node hiện có, Prisma/PostgreSQL Neon, shared Zod/ApiResponse, Redis/Lua, Docker/Compose, Vitest/Playwright MCP và maintained E2E. Không thêm orchestration framework/broker/provider.
>
> **Spec:** [Architecture V2 §11](../../architecture/NEXEDU-SYSTEM-ARCHITECTURE.md), [Agent 1 Final Blueprint](../../ai-agent/AGENT-1-FINAL-BLUEPRINT.md), [Master Product Plan](../../roadmap/MASTER-PRODUCT-PLAN.md), [AGENTS](../../../AGENTS.md). Source paths bên dưới là snapshot 30/10/2026; current runtime/ENV/DB chưa kiểm trong lượt này.

## 1. Authority, scope và Definition of Done

### PO amendment — AI Development Data Migration, 30/10/2026

PO đã authorize toàn bộ G1 WP00–WP11 và xác nhận AI data hiện tại là development/test. Amendment này ưu tiên hơn các yêu cầu migration lịch sử bên dưới (§3.1, WP09, §6–8 và gate D): **không bắt buộc import 100% conversation/history/task/attempt/usage test**. Chỉ chuyển nếu đơn giản và an toàn; được khởi tạo AI development data mới trên AI Neon owner riêng đã xác minh. Không xây migration framework, rollback lịch sử phức tạp hoặc khôi phục AI test payload chỉ để giữ history. Ưu tiên thực thi: AI Service → Neon schema → centralized providers/keys → Agent 1 → internal communication → Docker/runtime → functional verification. Foundation có thể làm trước WP02/03; chỉ bật remote owner effects sau khi các security/owner gates tương ứng PASS.

Không reset/xóa dữ liệu nghiệp vụ Learning/Course/Auth/Payment hoặc service khác. PersonalRoadmap, PersonalRoadmapCommand, business effects, owner receipts/proofs và các unresolved owner-write fences phải giữ tại Learning; không dùng xóa AI history để bỏ qua command đã commit hoặc UNKNOWN owner effect. Trước cutover, kiểm kê tối thiểu các liên kết này, giữ locator/proof cần thiết trong owner boundary; không cần giữ toàn bộ chat/AI task payload. New AI requests vẫn phải giữ exact confirmation, idempotency, security, quota/consent và UNKNOWN semantics. Không reset Redis/provider counters hoặc giải phóng uncertain reservations để tạo budget mới.

WP09 trong development dùng **fresh AI initialization + verified single-writer cutover**, thay full historical transfer khi transfer không có giá trị. Acceptance kiểm tra target/schema/grants, native receipt preservation, key withdrawal/old-runner fencing và các fresh functional/recovery scenarios; row/hash parity và old chat URL continuity chỉ áp dụng cohort thực sự chọn import. Sự cố cleanup trước đó được ghi nhận theo phạm vi AI-only test payload; không tự là blocker G1, không khẳng định đã khôi phục. Nếu phát hiện tác động ngoài AI test, dừng riêng thao tác phá hủy trên phần đó và báo PO. Không mở G2–G6, commit/push/deploy hoặc paid operations.

PO authorize **lập tài liệu/plan**, không implementation trong lượt này. G1 là nhóm kiến trúc đầu tiên mới được chỉ định, không tự mở lại M-stage/Agent2/Plan5/R8/R9. Blueprint 27–28/10 mới hơn header plan Agent 1 cũ 24–25/10: giữ bounded Text/Core/PREPARED PASS và F-FORMAT PARTIAL/P2/PO UAT PENDING, không xem old WP checkboxes là backlog phải làm lại.

### Global constraints

- Agent eligible: authenticated ACTIVE verified-email Learner; không Creator/Admin/Guest/unverified/suspended. ALLOWED_ACTORS chỉ fixture/scripted/evaluation theo policy hiện có, không dựng gate ID allowlist mới cho normal Agent.
- CORE: GENERAL public/non-sensitive text, bounded history/reload/delete, safe related cards, LOCAL_ONLY context, native 1–3 public whole-Skill roadmap preview/feedback/exact confirmation. Image Live/Practice Live/grounded/private-serving/memory/vector vẫn DEFERRED/SAFE-OFF.
- Giữ current effective policy: Companion text 4.000 chars, BFF JSON 16KiB, answer 12.000 chars/3.000 tokens, model history ≤16 messages/input ≤12k tokens; 90s turn/function budget, 3s context/retrieval; Operator 8 decisions/12 tools/120s active; payload 7d/metadata 30d và uncertainty exceptions. Không reset counters/TTL hoặc tăng limits để tạo PASS.
- Blueprint ghi effective Operator public-goal UAT profile Primary 3.5 khác default Advanced role; copy actual approved profile/policy fingerprint từ safe preflight, không đổi model theo mô tả default. Master R8 ≤15s/grounded floors chưa được đáp ứng bởi 90s Text/Core; không sửa Master hoặc claim R8 PASS.
- Không AI grading/mastery/publish/payment/entitlement/certificate. Course/Learning sở hữu business decisions, Media bytes/Cloudinary, Notification giữ service, Neon/Docker giữ target. Course development hiện có local DB target; G1 chỉ thêm AI Neon owner, không tự migrate Course.
- Provider keys chỉ ở AI dispatch components khi cutover hoàn tất. Không direct-key fallback, rotation để né quota hoặc refund/redispatch UNKNOWN; bảo toàn effective approved pre-dispatch routing policy khi migrate, không bật thêm fallback từ registry/error flag. Current dispatchFunctionCall chọn một project/model và rethrow lỗi, failoverEligible không tự là thực thi cascade. Consent/source-use/account/owner checks giữ xuyên migration.
- G1 chỉ minimum AB1/AB2 cho touched boundaries và AB3 baseline; không platform-wide security/OTel/refactor (G2), không Kafka AI topics/outbox/workers/DLQ (G3), Agent 2 (G4), task-tree orchestration (G5) hoặc integrated-scale qualification (G6).
- Giữ success/code/message/data/trace_id, URLs/cursors/UUIDs/request hashes, safe Vietnamese messages/redacted logs; no raw prompt/provider/PII/token/credential logging. Không auto-commit hoặc tạo recap/plan mới khi thực thi; cập nhật actual results ngay §12.

**G1 DONE:** gates tại §11 pass trên đúng evidence class; Agent 1 native/manual không regression, remote owner receipt/fence đúng, history/tasks giữ IDs/expiry, AI own DB/grants và Docker, tất cả AI key readers/dispatch paths ngoài AI retired hoặc keyless compatibility proxy. Legacy disabled capabilities không tự enable; legacy uncertainty vẫn bảo toàn. PO Manual UAT/HUMAN VALIDATION PENDING không chặn technical completion hoặc bị thay bằng Agent fixture.

### Review Focus — mỗi mục có regression owner trong work packages

1. PREPARED crash trước start / lost task ACK trước BOUND / hai tabs / same-mask raw-goal collision → cùng request/task hoặc fail closed; không replacement (WP01/WP08).
2. Source/account/consent/revision đổi sau preview và cancel race lúc owner commit → exact grant/fence quyết định, không late write (WP03/WP04).
3. Provider dispatch thành công nhưng body/ACK/result persist mất → UNKNOWN/reservation giữ; no retry mới/migrate double charge (WP05/WP09).
4. Conversation delete/expiry và attachment context khi tách DB → không cascade roadmap/receipt, không leak private context (WP07/WP09).
5. Rollback/cutover có tasks cũ, pending grants và shared project keys → một writer/dispatch authority và quota continuity, không cấp key lại caller (WP09/WP10).

## 2. Source baseline: có gì, thiếu gì

| Đã có / source | Phải làm ở G1 |
|---|---|
| Learning Companion prepareRoadmapAction/recoverRoadmapAction/bindPreparedRoadmapAction, actionBinding PREPARED/BOUND trong turn JSON; companion.database.test.ts có crash-before-start/lost-ACK/service reconstruction tests | Reproduce/extend uncovered two-tab/cancel/expiry/remote boundary scenarios, giữ raw requestHash khác masked replayHash; không rewrite recovery đã có |
| Blueprint B.6/C.10 có bounded runtime/synthetic/owner PASS, related positive SUPPORTED card chưa có vì 61 PREVIEW/0 SUPPORTED tại checkpoint | Re-verify current source baseline, không tự promote catalog/seed để có card; no-match/source-unavailable thật; bounded acceptance chưa là full live qualification |
| OperatorWriteBoundary + PersonalRoadmapService.createSkillsWithBoundary/archiveWithBoundary; runPersonalCommand Serializable effect+PersonalRoadmapCommand+op proof local | Tạo Learning-owned native authorization/fence/proof boundary; AI không đọc/ghi Learning DB. Remote ACK không thay local atomicity |
| OperatorTaskService/Runner, CompanionService tick/claim/cleanup và shared DB slots | Move cả hai runtime/slot domain vào AI; DB pump trong G1, remote owner ports thay Prisma dependency |
| Learning ai-policy/GeminiGenerationService/GeminiOperatorProvider/RedisGeminiQuotaStore; Course metadata gọi /internal/ai/metadata/generate scope learning:ai:metadata | Central AI typed capability API/registry/credentials/journal; keyless Learning compatibility endpoint |
| Course draft-assistance.service/providerCandidates + text-provider(-v4) còn direct Gemini/Groq paths | Chuyển transport/key resolution vào AI, profile legacy disabled theo existing policy, Course giữ validation/proposal/apply |
| Career intelligence dùng Learning generation và CareerAiUsageReceipt/DailyUsage | Chuyển provider call/budget authority; giữ extraction/schema/source-span validation/native fallback/domain result ở Learning |
| InternalGuard dùng shared internal secret + caller HMAC/scopes, active-account guard gọi Auth internal users | Per-caller credentials trên **new touched APIs**, actor intent/confirmation provenance tách service execution; không global guard refactor |
| Current HTTP helper timeout local headers, scoped outbox metrics/Pino, shutdown hooks; chưa evidence app OTel pipeline | Touched calls bounded body/deadline/cancel + scoped correlation/metrics/readiness/drain baseline; full OTel deployment G2 |
| Sáu backend services, no ai-service workspace/schema/config | New AI service skeleton/Prisma owner/migrations/config/Docker/scripts/tests; không clone whole Learning |

**Audit evidence:** source/docs/config only; không query DB/apply migrations hoặc gọi provider. Preflight implementation phải đối chiếu counts/status/active config bằng aggregates/redacted readiness, không in keys/raw user payload. “No new service/schema” trong Blueprint là giới hạn Text/Core slice cũ; yêu cầu PO mới cho phép **thiết kế** separation, giữ invariants của [ADR-001](../../decisions/ADR-001-consolidate-ai-into-learning-service.md)/[ADR-018](../../decisions/ADR-018-phase-23-safe-draft-assistance-foundation.md). Topology/transport delta cần ADR amendment trong task thực thi, không đổi assessment/Course owners. [ADR-003](../../decisions/ADR-003-narrow-kafka-scope-and-outbox-dlq.md) Kafka hiện tại không bắt G1 thêm pipeline.

## 3. File/module ownership và target structure

Paths **Create** là proposed, chưa tồn tại. Giữ module convention theo owner, không một package/service cho mỗi agent.

| Current files/models | Target / action |
|---|---|
| services/learning-service/src/learning-operator/{operator-task.service,operator-runner.service,operator-tools,operator-provider,gemini-operator-provider,gemini-quota-store,operator-budget.service,operator-policy,operator.controller,operator.module}.ts | Move/adapt vào services/ai-service/src/learning-operator/ cùng basename; controllers internal phía sau façade. Tools thay owner service object bằng typed HTTP port; không mang native owner implementation |
| services/learning-service/src/learning-companion/{companion.service,companion-provider,companion-grounding,companion-practice,companion-attachment.client,companion.controller,companion.module}.ts | Move/adapt services/ai-service/src/learning-companion/. Preserve history/action payloads/retention/SAFE-OFF and use AI Prisma. Disabled practice code giữ compatibility, không enable |
| companion-context.ts, Learning lesson-context-access.ts, PersonalRoadmapService và helper modules | Context selection/coordinator ở AI nhưng **local owner resolution** ở Learning internal context API; public catalog read qua Course API; không copy enrollment/progress SQL vào AI |
| operator-write-boundary.ts + personal-roadmap-command.ts/personal-roadmap-skills.ts | Native mutation/validators/hash/receipt/readback **stay Learning**. AI dùng RemoteOwnerPort; pure DTO/schema đưa vào packages/types/src/ai-owner.ts thay import Learning internals |
| services/learning-service/src/ai/{ai-policy,gemini-generation.*}.ts | Policy/registry/generation implementation → AI src/ai/; Learning module/controller chỉ keyless forwarding compatibility + business caller adapter |
| services/learning-service/src/career-intelligence/* | Keep domain logic, replace injected GeminiGenerationService bằng AiProviderClient; provider journal/budget migration theo §4 |
| services/course-service/src/course/{creator-metadata-generation,creator-metadata-assistance.service}.ts; src/lib/learning-client.ts | Keep Course prompt intent/strict fields/current credential + source consent/proposal/CAS/partial apply. Add src/lib/ai-client.ts for central generation; existing Learning helper keyless proxy only trong compatibility window |
| services/course-service/src/draft-assistance/{draft-assistance.service,text-provider,text-provider-v4}.ts | Keep source rights/citations/output validation/Apply in Course; move provider transport into AI src/providers/; remove caller local key resolution/SDK imports, legacy profile stays disabled unless separately approved |
| packages/nestjs-common/src/*provider* shared transport exports | Reuse/move transport to AI provider module, remove runtime imports from all domain services; pure schema validation types có thể shared. Không leave hidden direct SDK fallback |
| packages/types/src/{learning-companion,learning-operator}.ts | Keep public DTOs/statuses; add ai-service.ts (capability envelope), ai-owner.ts (native boundary). Export từ existing index, pure no secrets |
| apps/web-client/src/lib/server/{learning-companion-bff,learning-operator-bff,api-client}.ts; src/components/roadmap/personal/operator/*; app/api/learning-{companion,operator}/** | Keep public paths/UI. Only recovery residual/contract changes cần thiết; G1 façade giữ Kong /learning prefixes, không mass-route rename |
| services/media-service/src/media/companion-attachment*.ts; Learning CompanionAttachmentAuthorizationController | Media bytes/storage stay; auth lookup forward AI conversation authority after cutover; LOCAL_ONLY/image-off semantics preserved. Không Cloudinary live-image operation |
| Root package scripts, pnpm-workspace.yaml, turbo.json, scripts/dev-services.mjs, scripts/prepare-dev.mjs, scripts/lib/development-targets.mjs, scripts/with-development-database.mjs, prisma-postinstall/migrate scripts, packages/env-validator/src/* | Wire @lms/ai-service owner/config/port, owner-specific DB resolver and per-service secret declarations; no wildcard shared admin credentials. Reuse existing normal runtime tooling |
| Dockerfile.service, docker-compose.production.yml, kong.yml + renderer/local routing templates, .dockerignore | Add AI API/DB-runner containers/profile/scoped networks; no AI Kafka worker. Never copy .env/key into image. Public Kong URLs unchanged, internal AI ports not exposed |

### 3.1. Prisma models và invariants

**Move to AI database** preserving UUIDs/requestHash/timestamps/JSON/constraints, table names via existing @map for compatibility: LearningOperatorTask, LearningOperatorOperation, LearningOperatorUsageAttempt, LearningOperatorDailyUsage, LearningCompanionConversation, LearningCompanionTurn. Giữ historical Prisma model names trong G1 để tránh needless public/hash churn; owner là AI dù prefix cũ. Move/import **provider accounting** CareerAiUsageReceipt/CareerAiDailyUsage vào AI với historical names/@map, liên kết source records tới canonical ledger tại WP05; chúng là compatibility/accounting snapshots cho lịch sử, không second charge authority cho requests mới. Learning Career service thay cả direct budget Prisma access bằng typed central request/status API, chỉ giữ business display summary/reference; native extraction/fallback không đổi.

**Stay Learning:** PersonalRoadmap, PersonalRoadmapCommand, RoadmapProgressState, RoadmapItemProgress/Cursor, enrollment/assessment/grading/completion/certificate/knowledge state, all source policies. **Stay Course:** CourseMetadataProposal/DraftAssistanceProposal/source bundles/review and Creator workflow receipts; usage JSON là lineage/display snapshot, không second provider budget authority. **Stay Media:** assets/bindings/revoke/bytes.

**New AI models, G1 only:**

- AiProviderRequest: callerService/requestId unique, inputHash/capability/purpose/profileVersion, ownerResourceRef, policyVersion, selected provider/project/model, deadlineAt, status, resultRef/result snapshot bounded + expiry, dispatchGeneration, legacySourceRef. Không raw prompt trong logs/receipt metadata; durable input chỉ trong protected payload TTL cần recovery.
- AiProviderAttempt: requestId/attemptNumber unique, stable attemptId unique, phase COUNT_TOKENS/GENERATE, dispatchState NOT_SENT/RESERVED/DISPATCHING/SETTLED/UNKNOWN, reservationId, selected pool/policy, reserved/observed token/cost fields, deadline, safe outcome/providerRequestId/hash. Count và generate có attempt IDs/reservations riêng dưới cùng logical request. AiProviderDailyUsage: scope/day totals needed for central budget with unique scope/day; no duplicate independent budget from existing per-feature rows.
- AiRuntimeAuthority: singleton key for owner lane, generation/epoch/state (ACTIVE/DRAINING/FROZEN), updatedAt; compare generation in every claim/dispatch/update. Combined with external writer-fencing rules §8, not cross-DB lock magic.
- Không AiJobOutbox/Kafka inbox/DLQ/MultiAgentChild trong G1.

**New Learning owner models (WP03):**

- AgentOwnerTaskFence: taskId PK, ownerId/requestId/requestHash/kind unique actor+request, policy/consent/source-profile metadata, currentProposalRevision/controlEpoch, status ADMITTED/ACTIVE/CANCELLED/UNCERTAIN/CLOSED, expiresAt. Không store chat/history. Serialize controls/apply on row; actor uncertain command blocks incompatible replacement.
- AgentOwnerCommand: ownerId+commandId unique, taskId/operationId/proposalRevision, frozen owner-validated recipe/sourceFingerprint/recipeHash/effectiveHash/documentHash/initStateHash, confirmationRequestHash, state PREPARED/CONFIRMED/COMMITTED/REVOKED/EXPIRED/UNKNOWN, grantAt/expiresAt/controlEpoch, nativeReceiptRef/commitProof/readback. Index task/operation and owner/uncertain. No FK to AI DB.

Frozen recipe/grant/proof tại Learning là necessary owner authorization, không canonical duplicate of AI task. AI operation copy là orchestration snapshot; owner command authoritative khi execute/cancel/readback. AI Prisma không quan hệ xuyên DB; imported committed proofs vẫn resolve bằng same PersonalRoadmapCommand. Additive Learning/AI migrations, retain old source tables read-only until verification/retention gates; không drop/rename destructively trong G1.

## 4. Contracts chốt cho implementation

Tên/types mới là thiết kế đã chọn; giữ strict Zod và ApiResponse. Public BFF→Kong→Learning prefixes không đổi trong G1; Learning façade active-account guard → signed context → AI HTTP, không provider SDK/key. Không direct browser/internal generation endpoint.

### 4.1. Ports và methods

Create packages/types/src/ai-owner.ts cho DTOs; implementation Learning src/agent-owner/{agent-owner.controller,agent-owner.service}.ts và AI src/owner/remote-owner.client.ts.

| Port/method (proposed) | Input/output và safety |
|---|---|
| RemoteOwnerPort.admit(actorIntent, request): Promise<OwnerAdmission> | POST /internal/agent-owner/tasks/admit; original requestId/taskId/raw payload hash/kind/consent/profile, signed user intent from trusted Learning façade, taskId deterministic stored before runner. Exact replay same request; mismatch409 |
| prepare(actorContext, input): Promise<OwnerPreparedProposal> | POST /internal/agent-owner/tasks/:taskId/prepare; source selections/native recipe + operationId/proposalRevision/expected controlEpoch. Reload Course via owner APIs, native validators; persist frozen command PREPARED, return preview/hashes/commandId/ownerEpoch. No roadmap effect |
| confirm(actorIntent, confirmation): Promise<OwnerGrantAck> | POST /internal/agent-owner/tasks/:taskId/confirm; requestId/expectedTaskRevision/operationId/proposalRevision/recipeHash/effectiveHash exactly existing payload + owner epoch. **Requires authenticated user confirmation provenance**, not generic AI executor credential |
| execute(executorContext, command): Promise<OwnerCommandAck> | POST /internal/agent-owner/tasks/:taskId/execute; same commandId/frozen hashes + owner epoch. Current account/auth/source check, local grant/fence, native mutation + PersonalRoadmapCommand + owner proof atomically; replay same receipt |
| receipt(actorContext, locator): Promise<OwnerReceiptResult> | GET /internal/agent-owner/tasks/:taskId/commands/:commandId; owner auth before response, result COMMITTED/PENDING/REVOKED/UNKNOWN/NOT_FOUND and minimal receipt/proof locator; not raw private plan dump |
| readback(actorContext, locator): Promise<OperatorReadbackOutcome> | GET .../:commandId/readback; keep COMPLETE/APPLIED_THEN_CHANGED/APPLIED_THEN_LEARNING_CHANGED/APPLIED_UNVERIFIED/UNKNOWN/INTEGRITY_FAILURE meanings |
| invalidate(actorIntent, control): Promise<OwnerControlAck> | POST /internal/agent-owner/tasks/:taskId/invalidate; feedback/cancel/new proposal operation/request revision + control epoch, revokes pending grant in owner transaction. If already committed return committed truth; no undo |
| resolveContext(actorContext, refs): Promise<ResolvedCompanionContext[]> | POST /internal/agent-owner/contexts/resolve; reuse current PersonalRoadmap/lesson exact pin authorization and LOCAL_ONLY projection, bounded3s; context data never admitted to GENERAL provider |

Types OwnerAdmission/OwnerPreparedProposal/OwnerGrantAck/OwnerCommandAck/OwnerReceiptResult/OwnerControlAck use UUID/version/hash/expiry/epoch strict fields; define their Zod + inferred types in ai-owner.ts in WP02/03. CommandAck keeps planId/revision/progressRevision/commandId/replayed. Pure readback algorithm verifyOperatorSnapshot can stay owner module + tests, no client-supplied proof trusted.

**Owner read ports cho AI:** moved course-roadmap-client hiện hard-code internalHeaders('learning-service') vào /internal/roadmaps/snapshot và filter publicRoadmapDataset phía client. Không để AI giả caller Learning hoặc nhận full internal dataset rồi mới lọc. WP02/03 thêm Course GET /internal/roadmaps/agent-snapshot với ServiceTokenGuard + course:agent-public:read, server-side publicRoadmapDataset/current fingerprint projection và strict size bound; existing internal snapshot của Learning không đổi. AI src/owner/course-public.client.ts dùng caller ai-service. AI actor guard dùng Auth GET /internal/agent-accounts/:id với narrow auth:agent-eligibility:read, returning id/status/canonical role/emailVerifiedAt only, cùng per-caller auth guard; reuse current account lookup implementation, không expose email/profile/credentials hoặc mở broad auth:user:read cho provider workers. Add only these touched owner routes/tests, không đổi toàn bộ Auth/Course security ở G1.

**Control ordering:** Learning façade handles user confirm/invalidate before AI task enqueue/state advance; no callback to AI under Learning DB lock. If control state commits but AI ACK fails, replay owner control then notify AI same request. Feedback accepted only after owner invalidation ack; AI task CAS mismatch can leave old proposal revoked (safe reprepare), never old grant live after accepted edit. Execute/cancel lock same fence + command rows in native transaction; whichever commits first determines truthful outcome. Owner epoch is authorization fence, separate from AI worker leaseToken; Redis lease loss cannot bypass it.

**Confirm provenance:** new ServiceTokenGuard authenticates service but AI executor scope cannot mint user intent. Learning façade signs bounded method/path/bodyHash/actorId/taskId/purpose/requestId/issuedAt/expiresAt audience-specific user-intent proof after JWT/current account checks. Owner confirm validates issuer Learning façade, exact body and TTL, owner/current consent/recipe. Do not expose signing secret to AI workers. Owner admission stores durable task authorization for later bounded steps after initial proof expires; recovery needs fresh authenticated explicit consent tied to original server command, not unsigned AI assertion.

No arbitrary task data read from AI inside owner transaction. Before transaction owner can read source/account; local transaction rechecks local recipe/control/resource revisions and records source fingerprint. Remote Course/Auth freshness cannot be locked by Learning transaction; preserve present check-before-commit limits and reject known changes, don't claim distributed isolation.

### 4.2. Provider API and governance

Create packages/types/src/ai-service.ts; AI src/ai/{provider-request.service,provider-request.controller,provider-registry,provider-usage.service}.ts. Keep existing adapters as private implementation; Course/Learning see typed client only.

- submitCapability(ctx, request: AiCapabilityRequest): Promise<AiRequestView>; POST /internal/ai/capabilities/:capability/requests. Envelope: caller requestId, purpose, actor/resource references/provenance, inputHash/schema contract, consent/data policy refs, bounded input/options, deadline. Capability: creator-metadata, creator-metadata-titles, career-intelligence, draft-assistance (disabled), companion-text, operator-decision (AI-local path). Unknown/caller-forbidden purpose denied.
- getCapabilityRequest(ctx, requestId): Promise<AiRequestView>; GET same prefix /requests/:requestId. States NOT_SENT/PENDING/RUNNING/SETTLED/FAILED/UNKNOWN with stable safe reason/usage/result; GET never inference/TTL extension.
- Same caller/requestId + same canonical payload/profile → same request/known result; different hash409. Sync bounded one-shot runs via same durable request service; caller timeout after acceptance looks up same requestId. Long-lived new general-purpose job execution not introduced; existing Agent 1 DB pumps handle their lanes.
- Registry/profile contains model roles, project identities/secret refs, capability allowlists, token/deadline/no-retry policies and Free Tier eligibility. API does not accept raw model URL/key/project rotation from caller. Same provider project/model uses same Redis pool across all capabilities; actor product allowance remains owner rule.
- Durable reserve/checkpoint → Redis quota reserve → DISPATCHING before network → settle; if crash between states, reconcile conservatively (cannot prove NOT_SENT → UNKNOWN). reservationId/legacy mapping avoids double debit; input/output counted vs reserved vs observed usage explicitly separate.
- Every external countTokens call cũng đi durable COUNT_TOKENS attempt + atomic request-capacity admission trước network; generation sau đó dùng GENERATE attempt và token budget riêng sau khi count hợp lệ. [Google countTokens reference](https://ai.google.dev/api/tokens#method:-models.counttokens) xác nhận endpoint riêng nhưng không chứng minh được miễn mọi project rate limit. Registry phải ghi endpoint quota semantics được xác minh bằng current provider/account docs; nếu chưa xác minh, count và generate đều debit shared request RPM/RPD pool bảo thủ, không nới limits hiện có. Khi có evidence count nằm ngoài generation quota, count vẫn có bounded operational admission pool với configured cap không lớn hơn current approved request cap, không bypass Redis vì là read-only. Không tính count thành generated tokens/billed inference hoặc gọi providerCalls là toàn bộ external requests.
- Count timeout/crash sau gửi giữ count-call request reservation/UNKNOWN riêng; inference vẫn NOT_SENT nếu chưa gọi generate. Không tự coi UNKNOWN count là inference đã chạy, cũng không refund count capacity/reset pool. Không có valid count thì không generation; safe pre-dispatch retry/fallback chỉ theo frozen approved capability policy, same logical identity/budget, mỗi attempted project/call đều được admission/journal. Existing no-rotation policy không được tự nới.
- Imported per-feature attempts point to central request/attempt; per-feature counters retained only compatibility snapshots, not additional provider charges. Unknown reservation never refunded; no replay new inference just to recover result.
- One-shot Course metadata keeps singleAttempt, 30s maximum, allowed fields/source brief/Creator quota, no generic multi-model retry. Career keeps native exact spans validation; Course assistance remains feature-off by default and does not inherit metadata approval.
- Root process/client config/ENV references only; no secret values/model policy changes in this plan. Provider credentials supplied at AI runtime only; separate internal service credentials are not upstream provider keys.

### 4.3. Service auth / deadlines / telemetry minimum

Create packages/nestjs-common/src/guards/service-token.guard.ts and http/service-auth.ts, keep existing InternalGuard for unrelated endpoints. Per-caller audience-bound HMAC keys (or existing approved secret transport if equivalent) with keyId/issuer/audience/method/path/bodyHash/requestId/purpose/iat/exp, max60s lifetime, allowlisted scopes from server config, bounded clock skew ≤5s. No request body chooses own scopes. Sensitive control requests use same requestId/payload idempotency; token nonce reuse cannot cause another effect. Caller-specific keys scoped AI↔Learning/Course/Auth/Media, rotation with bounded overlap; no one shared new key for every service.

Learning façade user-intent issuer key separate from AI executor key; normal scopes ai:companion:use, ai:operator:use, ai:metadata:generate, ai:career:generate, agent-owner:prepare/execute/receipt/context, course:agent-public:read và auth:agent-eligibility:read. Confirm/invalidate require user-intent validation + owner scope, not execute-only scope. Existing scopes remain during narrow compatibility window; new AI caller added intentionally, no default allow-all/InternalGuard bypass. Provider gen endpoint internal-only; no wildcard Kong expose.

Reuse @lms/nestjs-common/internal helpers where safe; body bounded through parse and propagate remaining deadline/abort, not headers-only helper. Minimum logs/metrics: trace_id/requestId/taskId/owner command locator in controlled logs, duration/status/reason/attempt state/capability, queue age/active slots/quota denials/UNKNOWN/owner receipt errors; no raw goals, prompt, output, context, key, email. Per-dependency bounded circuit/concurrency (owner reads vs provider vs status) and same-id retry safety; G2 owns full OTel/platform standardization. Health process-only, AI readiness DB/schema + dispatch capability Redis/provider readiness separately; DB/status/manual recovery stays available if provider off.

## 5. Work packages và dependency graph

**Thứ tự:** WP00 → WP01 → WP02 → WP03 → WP04 → WP05 → WP06/WP07 → WP08 → WP09 → WP10 → WP11. WP06 provider caller cutover và WP07 runtime extraction có thể implement độc lập sau WP05 nhưng **chưa switch live writer** trước WP09. WP03 owner security/receipts và WP00 baseline bắt buộc trước extraction traffic. Không chờ G2 mới làm các guarantees này.

Mỗi task: mở đúng source/callers/tests → viết/extend regression RED có assertion dưới đây → chạy focused command xác nhận expected failure, không do env/import lỗi → minimal code GREEN → type/build đúng owners → independent scoped review. Với move-only không đổi behavior, reuse current tests và chạy trước/sau; không viết hàng loạt mirrored tests. Không commit tự động.

### WP00 — Freeze baseline, inventory và readiness

**Depends:** chưa có. **Files:** đọc Blueprint/ADR/source map §2–3, package scripts/config/tests; cập nhật checklist §12 trong plan này. Không tạo baseline report mới.

- [ ] Inventory source-only/current configured flags riêng: Companion/Operator profiles/purpose/eligibility/limits, active/disabled provider callers và raw key readers, owner DB targets, extant AI schema relations, selectors/leases/shared slots. Không in values/connection strings hoặc coi flags là actual Free Tier.
- [ ] Chạy focused baseline unit/contracts (commands §10); khi runtime được authorize, aggregate counts phân loại tasks/turns PREPARED/BOUND/UNKNOWN/confirmed/committed/expired và owner receipts; hash/counts only, no raw user transcript dump.
- [ ] Freeze migration compatibility: exact IDs/hash algorithms/current task control DTOs/TTL/consent and expected owner readback outcomes. Capture p95/latency/calls/denials scoped fixture before change, distinguish cold/warm.
- [ ] Resolve tooling input: có AI dev-Neon target chưa? root resolver hiện chưa có AI và test đang reject DATABASE_URL_AI; lựa chọn logical AI database/credential trên Neon đúng owner, không fake endpoint hoặc dùng Learning DB làm target. Chỉ provision/config ở task implementation được authorize.

**Exit:** source inventory và commands runnable, current failures/skip/env gaps ghi rõ; no target PASS claim. Thiếu actual AI DB credentials chỉ giữ migration/runtime gate pending, không chặn WP01–03 design/tests.

### WP01 — Agent 1 Text/Core completion và PREPARED recovery gate

**Depends:** WP00. **Files:** Learning companion.service.ts, operator-task.service.ts; shared learning-companion.ts; Web learning-companion-panel.tsx/learning-companion-bff.ts và existing recovery/markdown/state helpers **chỉ nếu regression xác nhận cần sửa**. **Tests reuse:** companion.database.test.ts, companion.service.test.ts, operator-task.database.test.ts, operator-readback.test.ts, Web BFF/state/Markdown tests, tests/e2e/roadmap/learning-companion.spec.ts.

- [ ] RED/verify existing PREPARED regressions: crash trước start; task admitted nhưng ACK/bind mất; reconstruct service/reload; exact replay cùng task. Extend two-tab concurrent recovery→one task, stale/foreign conversation, expired/deleted source turn, cancel racing bind, raw-goal same-mask collisions, changed original revision/terms/profile, OFF/account suspended/unverified.
- [ ] Assertions: browser recovery body **không goal mới**, current explicit Operator consent; original server command/replayHash/raw requestHash giữ đúng; no GET inference; PREPARED never roadmap effect; legacy thiếu material chỉ bind known same-owner/hash task hoặc RECOVERY_UNAVAILABLE. Count start/provider/confirm/owner effects, không chỉ assert HTTP.
- [ ] Nếu tests đã GREEN không rewrite; fix only confirmed gaps in prepareRoadmapAction/recoverRoadmapAction/startAndBindPreparedRoadmapAction/OperatorTaskService.start và current dialog closure/state. Recheck one in-flight actor/shared slots.
- [ ] Pin Text/Core format/copy/history/local/privacy/related-source behavior. F-FORMAT known P2: reproduce recorded literals/wrong fence label through existing Markdown tests; code copy bytes phải nguyên vẹn. Không global unescape, không đổi model/provider/memory. Nếu chưa có safe correction, expose truthful display/fallback và ghi P2 residual, không gọi prompt tweak là deterministic fix hoặc tự mở broad UI rewrite.
- [ ] Re-run maintained synthetic UI matrix; real owner journey only when scoped runtime authorized. Two-tab/reload/consent/confirm same command no duplicate effect; legacy unavailable no replacement.

**Exit:** no open P0/P1 Text/Core/recovery/security/native regression. F-FORMAT disposition explicit (fixed with proof or retained P2 requiring PO UAT assessment), historical PASS không thay new gate. Không human participant requirement.

### WP02 — Shared typed contracts, per-caller service auth, bounded HTTP

**Depends:** WP01. **Files Create:** packages/types/src/ai-service.ts, ai-owner.ts; packages/nestjs-common/src/guards/service-token.guard.ts, http/service-auth.ts và focused tests colocated theo conventions. **Modify:** package exports, governance types only for new scopes; touched Learning/Course clients, existing HTTP helpers only where needed; services/auth-service/src/internal/internal.controller.ts và services/course-service/src/roadmap/roadmap.controller.ts cho minimal per-caller owner read routes §4.1, reuse existing lookup/projection service.

- [ ] RED strict Zod: reject injected actor/grant/model/key/unknown fields, wrong request hash/expiry/UUID/purpose/scope; serialize all existing Operator confirm fields and safe ApiResponse unchanged.
- [ ] Implement §4 DTOs/type signatures and canonical hash using existing personalFingerprint semantics for migrated request hashes; no regenerate historical hashes after masking.
- [ ] RED signed service request: wrong caller/audience/method/path/bodyHash/expired token, forged user intent, executor-only attempt confirm must403. Implement server-side allowlists/keyId rotation and verifyIntent vs verifyService independently. Preserve legacy InternalGuard for unrelated routes; no global relaxation.
- [ ] RED caller abort/remaining deadline while response body streaming, oversized body, retry after budget exhausted. Implement bounded fetch helper combining signals and body budget; preserve 90s Text/Core effective max, don't copy current 10s default across all AI calls.
- [ ] Verify contract/auth unit suite and package builds; assess stable business codes/safe Vietnamese message mapping before clients use them.

**Exit:** contracts consumed by WP03/05/07 compile; no real secrets in tests, no env material minted/documented.

### WP03 — Learning owner command boundary before service separation

**Depends:** WP02. **Create:** services/learning-service/src/agent-owner/{agent-owner.module,agent-owner.controller,agent-owner.service}.ts; extend existing roadmap tests or test/agent-owner/agent-owner.database.test.ts (one purposeful remote-boundary suite). **Modify:** Learning app module/schema/additive migration; personal-roadmap-command.ts/personal-roadmap.service.ts/operator-write-boundary.ts/controllers only necessary seams.

- [ ] RED database invariant: owner prepare/confirm/execute/receipt/readback/invalidate from §4, one effect for concurrent same key, different payload409, rollback if owner proof persistence fails. Use existing native boundary tests, not generic public my-roadmaps API shortcuts.
- [ ] Add AgentOwnerTaskFence/AgentOwnerCommand schema/indexes; migration additive. Implement methods §4.1 plus compatibility adapter that calls existing local PersonalCommandBoundary; **effect + native receipt + owner proof** remain one Serializable transaction.
- [ ] Move current proof/readback validation to Learning-owned journal/service; AI op record no longer mutated within native transaction after remote cutover. Guard account/verified role/owner/source/current grant/hash/policy/expiry/control epoch; owner receipt exact replay after authorization before expired proposal revalidation when preserving original committed acknowledgement.
- [ ] RED cancel/feedback vs execute with independent connections, source/plan/progress revisions changed, late AI worker, expired grant. Serialize controls/effects on same owner task-fence/command rows; don't HTTP fetch while holding DB locks.
- [ ] Implement user-intent confirm/invalidate signing/verification (§4); old public confirm handler can drive owner transaction then notify AI idempotently. AI executor cannot self-confirm; no bypass via body actor.
- [ ] Add read-only/local-context port using current PersonalRoadmap/resolveLearnerLessonContext authorization/pins; assert private plan titles/progress/transcripts never enter GENERAL provider projection.

**Exit:** owner test failures show intended behavior then GREEN; direct/local Agent 1 still works before extraction. Native progress/assessment/entitlement untouched. ADR-001/007/009/010/014/015 invariants preserved; formalize additive topology/owner-boundary amendment without changing product direction.

### WP04 — AI service + AI-owned Neon schema and guarded runtime skeleton

**Depends:** WP03. **Create:** services/ai-service/package.json, nest-cli.json, tsconfig.json, src/{main,app.module}.ts, src/prisma/{prisma.module,prisma.service}.ts, src/health/health.controller.ts, prisma/schema.prisma + initial migration, .env.example **placeholder-only at implementation time**. **Modify:** root build/shared/workspace/service scripts and development target resolver/tests, env validators, Docker deployment contract tests.

- [ ] RED owner-isolation/tooling test for new ai owner, rejects accidentally targeting Learning DB, unknown endpoints and unrestricted DATABASE_URL fallback. Extend tests/architecture/service-database-isolation.test.ts, tests/tooling/{development-targets,runtime-environment,development-startup-safety,deployment-runtime-contract}.test.ts.
- [ ] Add ai owner to scripts/lib/development-targets.mjs and scripts/lib/runtime-environment.mjs, wrapper/prisma copy/build scripts; choose unused port via existing roster during WP00, recommended3007 if free. AI key env ownership moves to AI; **dev-services inherited ENV filtering must enforce per-child env**, not just database wrapper. No print inherited secrets.
- [ ] Add initial AI schema for migrated six models and new provider/authority models (§3.1). Generate clients with independent migrations/roles/grants; old Learning tables retained. No real data import or active runner yet.
- [ ] Startup validates own DB/schema and runs no provider automatically. Liveness/readiness/capability flags distinct, bounded signal drain/close DB/Redis; status APIs usable provider-off. Roles/grants prove AI cannot SELECT/write native Learning/Course tables.
- [ ] Verify package build, Prisma validate/generate + empty AI schema deploy only on verified AI dev target when execution permits. No migrations to shared/prod or creating parallel test stack.

**Exit:** independent AI process/container starts disabled with its DB; skeleton supports typed calls; does not claim separation done. No Kafka dependency/new event paths.

### WP05 — Central provider registry, admission, durable request/attempt accounting

**Depends:** WP04 and WP02; tests against mocked transport first. **Files:** AI src/ai/* from §4.2, src/providers/ for moved shared/Course adapters; moved gemini-quota-store/operator-budget/policy; learning ai-policy imports become pure config/client later. **Tests:** migrate provider/quota unit tests into AI test/ai and extend one central provider-request.database.test.ts.

- [ ] RED concurrent same requestId→one generate, mismatch409; crash before/after COUNT_TOKENS admission, count network/response/ACK loss, then GENERATE DB reserve/Redis reserve/dispatch/result persist windows. Assert each external call admitted/journaled, count-UNKNOWN separate from inference-NOT_SENT, no reservation refund/no replacement/double debit and counted/reserved/observed fields. Metadata/quota denial before count must produce zero network calls.
- [ ] Implement submitCapability/getCapabilityRequest signatures, capability profiles/purpose/data rights/model allowlists/project registry/secret refs from existing approved policy. Implement separate countTokens admission/accounting per §4.2 before both existing Gemini transports call count; freeze tested per-endpoint quota policy. Preserve historical providerCalls inference meaning, add tokenCountRequests/generationAttempts, not metric-only admission bypass.
- [ ] Use existing Redis project/model namespace/hash identity during overlap; atomic quota reserve shared all capabilities, cooldown/no-eviction/recovery. DB authority/fences and shared slot coordination maintain one actor active/2slots/20total effective bounds across Companion+Operator after migration; no independent per-service counters.
- [ ] Parent feature usage rows become projections mapped by source attempt/request IDs; central AiProviderAttempt budget is sole charge authority for new requests. Import legacy snapshots once with explicit idempotent source mapping; don't recompute old totals by calling provider.
- [ ] Preserve provider UNKNOWN and request-not-sent distinction; one-shot metadata no retry, disabled Groq/draft/etc remain disabled profiles. Transport code cannot expose API key/model URL in response/log/capability DTO.
- [ ] Test real Redis two-process admission with **mock provider**, and focused DB crash/restart; record evidence class. No live calls needed for schema/atomic safety gate.

**Exit:** central capability request path and private AI-local Operator/Companion adapter use same governance; generation cannot bypass journal/quota even from AI code.

### WP06 — Keyless Course/Learning callers, including disabled legacy paths

**Depends:** WP05. **Modify:** Course creator-metadata-generation.ts, lib/{learning-client,ai-client}.ts, draft-assistance.service.ts/grounded-entailment-v4.ts/text-provider*.ts; Learning ai/gemini-generation.controller/module/service façade, career-intelligence service/module; AI scoped profiles/clients; existing Course metadata/draft and Career tests.

- [ ] RED metadata preserves source ownership/10-per-day reservation/proposal replay/strict target output, now with AI request ID; timeout after accepted request polls same request, never re-generates. Scope wrong-purpose denies; Course owns final strict patch/citations.
- [ ] Route metadata and narrow generation clients to central API. Learning /internal/ai/metadata/generate remains keyless backward-compatible façade for old Course clients during rollout, no keys or SDK imports.
- [ ] Replace Course draft generation **and entailment/verifier** direct transports with typed AI request; configured-disabled remains disabled. Do not enable historical Groq/external-source/production serving. Remove direct key readers including fallbacks/TECH_RADAR_AI_API_KEY no-op check or route its policy-only need to capability; no capability activation to test cleanup.
- [ ] Career provider seam uses AiProviderClient; keep source-span extraction/domain validators/native fallback. This is compatibility/credential isolation, **not promotion of CV/JD product direction or fresh private-data serving**. Career domain usage snapshot remains if needed; central provider attempts/budget authority no duplicate counter.
- [ ] Audit service scripts and root m5/phase23 provider tools: move/disable direct-key entrypoints or make authenticated explicit opt-in calls to AI; no old script bypass with root-inherited keys. Keep historical evidence files; tests with fake key literals are fixtures, not live readers. Update source architecture rule to reject service provider network/key imports outside AI (test fixture exceptions explicit).
- [ ] Run existing client/metadata/draft/Career focused suites + central no-key inventory; default disabled features no live tests.

**Exit:** domain service callers keyless, typed profiles unchanged; still no conversation/task traffic switched. No new provider requests generated during planning or audit scripts accidentally invoked.

### WP07 — Move Companion/Operator runtime together with owner HTTP ports

**Depends:** WP03/04/05. **Files:** move modules in §3, AI src/owner/remote-owner.client.ts and src/auth/agent-account.guard.ts using Auth owner API; Learning keyless public façades in src/agent-facade/{agent-facade.module,agent-facade.controller,ai-client}.ts; public BFF paths unchanged. Extend existing service tests rather than creating per-file mirrors.

- [ ] RED extract seams: OperatorTools uses RemoteOwnerPort.prepare, Companion LOCAL_ONLY uses resolveContext, legacy PREPARED task binding via local AI task DB; no native Prisma/owner service import into AI.
- [ ] Move all six AI models/runtime together; preserve operatorAdmissionLock and cross-Companion/Operator active counts within AI DB. Add writer epoch to dispatch/claim/update, retain DB workerSlot unique and conservative shared Redis admission.
- [ ] Wire existing OperatorRunnerService and CompanionService tick/claim timers to AI Prisma/central provider; keep durable state/status/cleanup semantics and production serving flags OFF as current policy requires. **No Kafka module/job outbox/new topics in G1**.
- [ ] Owner write boundary becomes remote adapter + receipt/readback: no local AI proof callback mutating Learning. Current AI operation state only updates after owner proof; restart reads committed owner receipt before model/source/replan. Owner-side task fence remains authoritative for cancel/confirm.
- [ ] Add keyless Learning public proxy preserving auth/status/envelope/GET no mutation/readback/manual privacy; route confirm/invalidate through trusted owner control path (§4). Allow control/readback even provider feature off exactly where old contract supports it.
- [ ] Preserve server conversation pagination/cursors/UUIDs, no cross-conversation private reuse; delete conversation cannot delete task/plan/receipt. Media attachment authorize callback becomes keyless AI conversation lookup behind compatible Learning endpoint; image remains OFF.
- [ ] Run AI moved unit suites and contract compatibility tests, plus native Learning/regression. Old code paths compiled but feature-off/authority-gated until WP09; don't run both dispatchers.

**Exit:** source/runtime integration works on fixture dataset in AI target with scoped owner APIs; no data cutover claim yet.

### WP08 — Remote PREPARED, confirmation và uncertainty E2E before migration

**Depends:** WP06/07. **Tests:** reuse migrated companion.database.test.ts and native owner database suite with real two owner DBs from normal dev runtime; maintained roadmap E2E. Mock provider for failure injection unless live explicitly approved.

- [ ] RED inter-process PREPARED: crash before owner admit; owner admits but AI task start/bind ACK lost; AI task created before BOUND; service restart and two-tab exact recovery. Preserve original requestId/goal/replay material/consent and one AI task, no roadmap preconfirm. Do not store raw goal in browser.
- [ ] Test atomic cross-lane admission and existing uncertain actor fences before new task; BOUND requires same owner/request/kind/profile/policy/hash, legacy cannot invent missing command/revision.
- [ ] Lost owner ACK after commit, proof available only via receipt; reverse case no receipt→remain unknown or safe exact replay, not new command. Cancel/feedback/expired consent/source/account race with executing worker; old epoch cannot apply.
- [ ] GET/reload/delete/history/source-unavailable/LOCAL_ONLY tests assert zero provider calls; provider UNKNOWN retry/restart/import no new call/refund. Text/Core formatting/copy and positive card tests remain fixture vs actual-catalog bounded.
- [ ] Browser via Playwright MCP normal Web/Kong/AI/Learning/Course/Auth + durable databases; live happy path only with current authorization/bounds/free profile, no private/image/practice scope. If synthetic transport used, label it; do not claim simulated owner effect live.

**Exit:** root safety/recovery gates GREEN, no confirmed P0/P1; bounded evidence suffices technical flow, human UAT stays pending. No wholesale microservice test campaign.


### WP09 - AI development initialization and single-writer cutover

**Depends:** WP08. **PO amendment applies:** fresh AI-only development data is the default when historical transfer is not simple or useful. No historical migration framework or full rollback drill required for disposable AI test history.

- [ ] Verify AI Neon target/schema/roles and Learning owner target separately. Inventory only existing AI-to-business links needed to preserve native commands, receipts/proofs and unresolved owner-write fences. Never reset native Learning/Course/Auth/Payment data.
- [ ] Retain business effects/PersonalRoadmapCommand and required commit/readback proof locators in Learning. Existing COMMITTED/CONFIRMED/UNKNOWN owner-related work must be reconciled or safely fenced before new effects; do not invent grants or treat missing AI history as NOT_SENT.
- [ ] Stop old Companion/Operator pumps, cleanup and admission together; fence old write/dispatch paths and withdraw provider credential access before activating new AI runtime. Preserve Redis project/model counters and unresolved provider reservations; fresh AI tables do not grant new provider budget.
- [ ] Initialize verified AI-only development schema and fresh scenarios. Optionally import a simple cohort only if safe; original IDs/hash/expiry/proof invariants apply to that cohort. Old test conversations/tasks need not remain accessible and do not block acceptance.
- [ ] Switch Learning facades and provider clients to AI; run DB-backed pumps only in AI. Verify old container restart cannot dispatch or mutate AI runtime state; status/manual/native receipt paths remain truthful during AI outage.
- [ ] Verify fresh Chat -> Preview -> exact Confirm -> Learning effect -> Receipt -> Readback plus duplicate/concurrent/recovery/UNKNOWN cases across owner APIs. On failure stop new admission and fix forward; never undo business effects or restore stale Learning state as writable.

**Exit:** standalone AI runtime uses its own DB and centralized credentials; single writer and preserved native receipts/fences verified. Historical AI test payload parity is not an acceptance requirement. No production/shared rollout, commit/push/deploy or paid operations.

### WP10 — Docker/runtime integration và key withdrawal

**Depends:** WP09 or a prior disabled skeleton build; keys removed only after all relevant capability cohorts drained/switched. **Files:** Dockerfile.service/.dockerignore/docker-compose.production.yml, existing development runtime scripts/target env selectors, AI auth/ready/drain, packages/env-validator; tests/tooling/* and architecture import restrictions.

- [ ] RED runtime-env test: owner-specific **allowlist** for child ENV (OS/toolchain necessities + declared owner config only), not expanding the current denylist. Each caller receives own DB/internal credentials/flags, no upstream keys; synthetic NEW_PROVIDER_SECRET/ANTHROPIC_API_KEY/OPENROUTER_API_KEY dropped from all callers regardless unknown prefix. AI dispatch child gets only explicitly configured secret refs, AI status-only process may omit them; unknown env not copied by default. Root inherited ENV/Turbo/compose env_file cannot bypass filtering; old direct-key scripts cannot dispatch. Production image artifacts/config don't contain .env/provider key material.
- [ ] Add @lms/ai-service build/start/test/generate scripts and normal dev:services participation. Separate API/DB-runner mode by bounded existing module startup policy; no duplicate embedded/background runner. Use AI Neon target credentials; never point same AI process at Learning DB for convenience.
- [ ] Docker AI API/runner internal network, health/readiness/SIGTERM drain/stop_grace_period, resource/pool limits; public Kong URLs continue Learning façade, no exposed internal generation route/port. Existing dev/native commands supported; production image does not mean NODE_ENV gates/provider approvals silently enabled.
- [ ] Withdraw upstream provider keys/config refs from Learning/Course caller env/deployment/CI and runtime helper inheritance after trace proves callers are keyless. Retain purpose policy at caller; provider secret refs/registry only AI. Rotate/revoke prior keys only when authorized and no remaining legitimate shared user of project key; maintain approved profile/secret version mapping without logging values.
- [ ] Build changed owners + normal Docker profile preflight, provider-off readiness/status/manual learning check, real Redis/restart admission mock-provider check; tests show wrong DB/scopes/deadlines fail closed.

**Exit:** reproducible independent AI deployment/source ownership, no caller credentials/fallback, status/readback under provider-outage, existing services unchanged functionally. No deploy/commit in planning turn.

### WP11 — Final technical acceptance, independent review và handoff

**Depends:** WP00–WP10 scoped gates complete.

- [ ] Execute §10 matrix narrow-first and §11 gates; record exact commands/outcomes/skips/failure fixes/evidence classes, never “all PASS” from old report.
- [ ] Independent review of V2/G1/source/ADR/actual diff: scope/user privacy, native receipt/grant atomicity, migration epochs/UNKNOWN/quota continuity, deferred capabilities, public compatibility and cleanup. Fix confirmed P0/P1 and rerun affected checks.
- [ ] Browser/API development journey on normal runtime, one bounded public Text/Core happy path if currently authorized, native preview/edit/confirm/replay/readback, PREPARED reload/two-tabs/cancel/delete and fixture fault injection separately. Keep actual provider count/cost and UNKNOWN inventory.
- [ ] Cleanup scenario accounts/data/temp transfer files/screenshots/traces created by run, keep canonical data/owner receipts/historical proof/uncertainty and persistent regression tests. Update §12 disposition with technical scope/residual P2/human/provider/production limits.
- [ ] Handoff G2 foundation delta and G3 transport seam only; no Kafka/Agent2/Multi-Agent implementation in G1 or phase closure.

**Exit:** independent review resolved confirmed blockers and evidence origin clear. Technical PASS does not prove human effectiveness, product UAT, paid settlement, production SLA or Master R8/R9 closure.

## 6. Current → target migration cohorts

| Cohort / order | Switch method | Overlap rule |
|---|---|---|
| Provider metadata/Career callers | Route to AI request service, Learning compatibility proxy remains keyless | Shared Redis quota identity; old generation path disabled before new can dispatch. Career compatibility only, no new product serving |
| Course legacy draft/verifier tooling | Replace direct key/network path with disabled-by-default AI capability | Do not activate to prove migration; test fixture request/deny semantics, no legacy local-key escape hatch |
| Companion + Operator + ledgers | **One coupled state migration** after freeze barrier (shared admission/handoff/slots) | No moving Companion first and leaving Operator writable in Learning; keep one DB/runtime authority |
| Existing tasks with owner effects | Seed Learning owner proof journal; import AI task/op snapshots and source locators | Receipt/command ID stay, no re-execute to rebuild state. COMMITTED/PARTIAL/APPLIED_UNVERIFIED distinction preserved |
| PREPARED and legacy incomplete handoffs | Import original actionBinding/rawHash/replay material/policy/TTL and any minimal task locators | Fresh consent recovery same request; missing raw/replay material cannot mint replacement. Legacy row may bind only verified existing task |
| Unresolved provider/owner UNKNOWN | Import minimal uncertainty ledger + owner actor fence, preserve reserve and expiry exception | No auto-refund/no transient failure→NOT_SENT conversion, no reset on process restart/migration |
| Media attachments/context callbacks | Keep bytes/media owner and current OFF; Learning façade can proxy AI conversation auth | Scope/actor/resource binding retained; no private export/new image inference |

Provider-first means moving credential authority without prematurely splitting Companion/Operator storage. Metadata/Career profiles outside Agent 1 move only the provider seam required by centralized ownership; business implementation/refactor not part of G1. CountTokens governance mới không được claim đạt trong overlap nếu old adapters còn gọi count không admitted: pause các legacy dispatchers đó hoặc route count+generate qua central service trước activate new cohorts; same Redis key cho generation chưa đủ sửa count bypass. Chấp nhận bounded AI-unavailable/manual window thay vì chạy hai quota policies không tương thích.

## 7. Data integrity, retention và recovery detail

### 7.1. IDs, hashes, FK and slot migration

Copy original request IDs/task/turn/conversation/operation IDs, sequences/revisions, raw requestHash and masked replayHash separately, consent/profile/manifest/policy/version, actual accepted/expiresAt times, counter totals and op proof/readback. Do not canonicalize old JSON into a new hash, redate records, map model defaults to “latest” or reset daily counters.

Keep all intra-AI FK and unique indexes. Existing advisory lock operatorAdmissionLock and combined active counts move with both workloads; shared Redis admission supplements, not replaces durable actor/task/receipt constraints. Expired worker leases can be reclaimed only after old workers fenced and attempt state audited; stale workerSlot nulling never implies NOT_SENT.

Old Learning tables remain read-only retention window under migration owner, not queried by AI runtime; compatibility Learning read tools may inspect their own retained copies only until cutover proof complete. New live writer always AI, historical copies not shadow writable DB. No cascade removal of PersonalRoadmapCommand/proofs when cleaning conversation/tasks.

### 7.2. Delete/conversation expiry must preserve task recovery locator

Known liveness gap: delete clears Companion turn input/result; Operator task outlives chat. Lost response after task start plus deletion may erase request/task link; request-ID lookup exists but no owner-wide task-list UI. G1 must address this narrow recovery hole, not build a generic task dashboard.

**Chosen additive contract:** AI LearningCompanionTurn gets nullable actionRequestId/actionTaskId minimal locator columns (no goal/source text). Set actionRequestId with PREPARED persistence, actionTaskId on bind. Retain through payload purge until task-safe metadata expiry; read-only status after delete can resolve same-owner existing task by requestId, never start one. Add optional recoveryTaskRefs to owner conversation/delete response and safe UI link “Xem tác vụ đã tạo”; not transcript, not all tasks list. Verify each task owner/id/hash before returning locator. Keep new fields absent/null for legacy records lacking proof; return recovery unavailable, no invented links.

Reuse existing owner-only keyset response/validation, new optional fields backward-compatible, no raw browser storage. Migration backfills only from verified existing binding/task; legacy hash ambiguity fails closed. Task/receipt retention exceptions outlive chat payload where needed; deletion cannot remove uncertain actor/command fence.

### 7.3. Rollback semantics

- Before ownership switch: old runtime authoritative, new AI shadow fixture/import verification only and no provider/network dispatch; revert deployment/config without data writes.
- During freeze/import: both admission disabled, immutable export/verify; failure stays read-only/manual/status path; resume old writer **only if AI generation never activated** and source unchanged/unrevoked or restored safely.
- After AI activation/new requests or owner effects: **no restore stale Learning snapshot as writable**. Pause AI admission, fence running jobs, preserve receipts/status, fix-forward on compatible AI reader or reverse-migrate current AI state in a new explicitly verified barrier. Never simply turn old pumps back on.
- Provider credential centralization remains even rollback façade/code; callers do not regain keys. If AI unavailable, return safe capability unavailable and manual path; status/owner receipt readable when possible. Unknown usage remains reserved, no key/project switch.
- Owner effects never undone by resetting AI DB or deleting roadmap. A separate user/native action with own authorization/preview/confirm controls any reversal.

## 8. Writer/dispatch fencing without a distributed transaction

One AI DB authority epoch alone cannot prevent old Learning process with its **own** DB/key from dispatching. Cutover safety combines: stop/gate old admissions/pumps, revoke old runtime write/dispatch permissions or remove secret access, drain/mark UNKNOWN old calls, freeze source, verify snapshot, then activate AI epoch and route callers. Verify restarted old container denied by generation/runtime permission, not merely a boolean marker in another DB. Runtime DB roles phải tách schema-owner/migration roles: PostgreSQL table owner không bị fence chỉ bằng REVOKE privilege của chính mình; nếu legacy đang dùng owner DSN, đổi sang app role giới hạn trước cutover hoặc keep process stopped và credentials withdrawn bằng verified deployment barrier. Không giả GRANT/REVOKE đã có hiệu lực nếu chưa test old process restart.

Each new claim/request ties AI generation + row leaseToken; stale CAS update rejected. Owner execute uses independent Learning task/command control epoch; former AI lease cannot grant new owner effect. Redis concurrency lease owner token + TTL/renew/compare-delete does not substitute owner DB fence; Redis loss pauses generation and exposes recovery status. Quota counter loss requires conservative restore/reconcile/safe-window hold, not reconnect→zero budget.

During provider-seam rolling migration all remaining old generation clients must either share the exact atomic quota authority or be paused/routed to AI; no separate project alias/key-hash namespace. Never refund a reservation because an old worker disappeared. Provider request capacity includes countTokens operational calls separately from generation policy so metrics do not conceal load.

## 9. Migration/config/tooling source checklist

Expected touched files in addition to §3:

- scripts/lib/runtime-environment.mjs (current ownerCommandEnvironment assigns keys/routing to Learning); scripts/dev-services.mjs inherited ENV path; scripts/lib/development-targets.mjs and tests/tooling/{runtime-environment,development-targets,deployment-runtime-contract}.test.ts. Existing test intentionally rejects DATABASE_URL_AI: update for a verified AI owner target, not remove wrong-target safeguards.
- scripts/prepare-dev.mjs, scripts/prisma-postinstall.cjs, scripts/prisma-migrate-retry.js, scripts/with-development-database.mjs, root package.json build/prisma/dev scripts, packages/env-validator and Dockerfile.service/.dockerignore/compose. Existing scripts/migration wrappers may own a fixed service list: extend minimally, don't duplicate wrappers.
- packages/nestjs-common/src/ai/text-provider.ts plus exports, Course grounded-entailment-v4.ts/text-provider-v4.ts, Learning Operator Groq historical code, service quota scripts/root m5/phase23 provider tools: live network path only AI when complete; frozen reports/fixtures retained.
- kong.yml and source templates/renderers only to preserve existing Learning prefixes/internal route deny and service topology; generated kong.local.yml not canonical edit. Public /ai quiz compatibility still maps to Learning assessment under ADR-001, not new Agent service.
- No blanket schema cleanup: untouched owners, historical test/evidence files, Cloudinary/S3 adapters, legacy product models and Claude-specific configs remain out of scope.

## 10. Verification commands and evidence classes

Commands below are **for authorized execution**, not run during planning. Run from repo root unless stated; PowerShell environment switches apply only bounded command session, restore after. Unit/mock lane phải ép mọi live-provider/evaluation opt-in về OFF trong child ENV trước chạy, không inherit switches còn sót từ phiên khác. All service DB wrappers must verify target before any DB test/migration. No separate stack/browser runner; normal Web/Kong/owners/AI Neon and Playwright MCP. Extend persistent test files already present, no temporary test farm.

### V0 — current narrow baseline / Text-Core

```powershell
pnpm --filter @lms/learning-service exec node ../../scripts/with-development-database.mjs --service learning -- vitest run test/learning-companion/companion.service.test.ts test/learning-companion/companion-provider.test.ts test/learning-companion/companion-context.test.ts test/learning-companion/companion-grounding.test.ts test/learning-operator/operator-readback.test.ts
pnpm --filter web-client exec vitest run src/lib/server/learning-companion-bff.test.ts
pnpm exec vitest run packages/types/test/learning-companion.test.ts
```

First verify existing filenames/config; baseline test commands are not evidence if they skip/incorrect cwd. After files move, equivalent AI suite replaces Learning runtime suite; keep Learning native owner tests there.

### V1 — real owner DB / PREPARED / remote proof

```powershell
$env:RUN_DATABASE_TESTS='true'
pnpm --filter @lms/learning-service exec node ../../scripts/with-development-database.mjs --service learning -- vitest run test/learning-companion/companion.database.test.ts test/learning-operator/operator-write-boundary.database.test.ts test/learning-operator/operator-task.database.test.ts
Remove-Item Env:RUN_DATABASE_TESTS
```

WP07 migrates Companion runtime suite to AI and adds remote owner fixture port. Learning native owner suite remains. New owner DB suite expected command after WP03: same wrapper + `vitest run test/agent-owner/agent-owner.database.test.ts`. AI after WP04 defines `test` with ai wrapper; remote integration suite takes owner API URL and trusted test credentials, no AI cross-owner Prisma imports. Expected GREEN includes assertions one task/one owner receipt and no inference, not just HTTP200.

### V2 — architecture/tooling/auth/build

```powershell
pnpm exec vitest run tests/architecture/service-database-isolation.test.ts tests/tooling/development-targets.test.ts tests/tooling/runtime-environment.test.ts tests/tooling/deployment-runtime-contract.test.ts
pnpm --filter @lms/nestjs-common test
pnpm --filter @lms/types build
pnpm --filter @lms/learning-service build
pnpm --filter @lms/course-service build
pnpm --filter @lms/ai-service test
pnpm --filter @lms/ai-service build
pnpm --filter web-client exec tsc --noEmit
```

AI commands only after workspace exists. Prisma validate/generate using owner wrapper first; migrate deploy/status only verified development targets and authorized changes, never root global all-owner migration for G1. Package script names checked at WP00, preserve command exit outputs and known unrelated failures instead of hiding them.

### V3 — maintained browser/runtime

Existing paths: tests/e2e/roadmap/learning-companion.spec.ts and learning-operator.spec.ts. Use normal runtime and reusable verified Learner, no reseed/reset to run tests. UI fixture lane:

```powershell
$env:E2E_COMPANION_UI_MATRIX='true'
pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/roadmap/learning-companion.spec.ts --grep "UI recovery matrix"
Remove-Item Env:E2E_COMPANION_UI_MATRIX
```

Provider-off/runtime/owner and Playwright MCP first. `E2E_COMPANION_LIVE=true` only if explicitly allowed in implementation task after config/free-tier/consent preflight; don't set for whole suite by default. Operator suite has its own opt-in controls, inspect and select bounded cases; no broad live invocation. Record number of provider calls, selected profile/model, UNKNOWN state and cleanup owner IDs only in controlled evidence. Image/private/Practice Live stay off.

**Evidence categories:** STATIC/SOURCE, UNIT/transport MOCK, REAL REDIS + MOCK PROVIDER, REAL DB/owner API, SYNTHETIC UI, LIVE PUBLIC PROVIDER, HUMAN UAT. Never mix them. Task executor records actual codes/skips/failed runs before claiming PASS. Live dependency unavailable doesn't permit fake fallback or zeroing UNKNOWN; report exact gate remaining and complete unaffected technical work.

## 11. Acceptance gates (must reference actual evidence)

| Gate | Required proof | Stop condition |
|---|---|---|
| A — CORE/eligibility/privacy | V0 + V1 + browser consent/history/LOCAL_ONLY/related sources; verified Learner normal access, no arbitrary actor allowlist | Private context sent/provider call by GET/deleted owner leak or P0/P1 |
| B — PREPARED/remote owner | Crash before admit/start/bind, two tabs, same-mask collision, legacy unavailable, deletion locator, exact confirm/replay/cancel and lost owner ACK; real AI+Learning DB/API | Replacement task/command, duplicate effect, stale/forged grant, no recoverable committed receipt |
| C — centralized provider | All service/script direct-key paths migrated/retired, scope/purpose denial, one shared quota authority; usage request/attempt/actual-reserved distinction | Local key fallback, disabled profile activation, UNKNOWN refund/retry/double charge, same-project duplicate pool |
| D — ownership/migration | Verified AI owner DB/schema/grants; fresh AI development initialization allowed by PO amendment; row/hash parity only for imported cohorts; preserve Learning business effects/receipts and unresolved owner fences; single writer and restart old container denied | AI reads Learning/Course DB, deletes business receipts/effects, resets provider counters/reservations, concurrent old/new writer or stale snapshot rollback |
| E — deployment/reliability | AI image/config/schema/readiness/drain; bounded request/body budgets, startup provider-off; owner status/manual works through AI outage | Exposed internal API/key-in-image, readiness false success, lost accepted task under bounded crash model |
| F — bounded regression/performance | Existing Course metadata/native Learning/manual owners/Web compatibility, p95/calls/queue/DB resource baseline vs target; no misleading benchmark | Unexplained material regression, test SKIP called PASS, source-only claimed live |
| G — review/cleanup/handoff | Independent reviewer confirmed scope/ADR/source/plan alignment, focused checks rerun, no P0/P1, retained historical evidence | Kafka/Agent2/Multi-Agent code in G1, credential leak, deleting proofs to clean state |

No numeric production SLO asserted. Compare baseline+candidate fixed fixture/request mix and scoped two-process admission; G1 not full G6 scale qualification. Existing F-FORMAT P2 may remain explicitly documented with safe copy behavior and PO UAT pending; it cannot be silently marked resolved or used to mask broader Text/Core failure. Human absence isn't technical blocker.

## 12. Execution ledger and next boundary

**Final review — 30/10/2026:** bảng WP bên dưới giữ checkpoint implementation đã báo cáo trước review, không còn là xác nhận độc lập rằng mọi gate A–G đã PASS. Review phát hiện và sửa 13 code regressions về public capability/status contracts, context/PREPARED recovery, owner revision fencing, opaque Auth IDs, signed Course GET, credential isolation, Compose, SAFE-OFF, quota/retention và archive projection. **Operational P1 G1-F14 còn OPEN:** affected provider pool đang HOLD, Redis healthy nhưng counters/marker thiếu và chưa có verified cutover baseline; không reset/refund để tạo PASS. Native preview/revision/UI confirmation/create/receipt/archive và concurrent PREPARED recovery đã có real runtime evidence, không provider generation. Findings, results và remaining gates tại [Final Review & Closure](../../testing/G1-FINAL-REVIEW-CLOSURE-2026-10-30.md). **G1 giữ PARTIAL; PO Manual UAT/production readiness không được suy PASS.**

| WP | Initial status | Actual commands/evidence/disposition (executor fills in-place) |
|---|---|---|
| WP00 | PASS | STATIC/SOURCE authority/source/config inventory complete; UNIT baseline root 5 files/38 tests, Web BFF 11 tests, Learning V0 117 tests PASS. Target verified on independent Neon AI database endpoint. No secrets leaked. |
| WP01 | PASS | Expired PREPARED goal disclosure reproduced RED then fixed by payloadAvailable guard; UNIT Learning 118/118, Markdown 5/5 PASS. Concurrent recovery one-task DB regression PASS. PO confirmed AI dev/test data disposable; business effects/receipts remain protected. |
| WP04 | PASS | Independent provider-off AI service/schema/tooling created and verified. Prisma validate/generate and AI build PASS. REAL DB: 12 AI tables plus migrations, restricted runtime role, authority FROZEN/ACTIVE. Health/readyz/capabilities endpoints return 200. Compose AI profile and env isolation verified. |
| WP02 | PASS | Cross-service contracts and strict DTOs implemented in @lms/types (ai-service.ts, ai-owner.ts; 29 files, 378 tests PASS) and @lms/nestjs-common (ServiceTokenGuard, ServiceScopes, ServicePurpose, RequireUserIntent, service-auth HMAC signing/verification, AiProviderClient; 6 files, 59 tests PASS). Auth eligibility and Course agent-snapshot read APIs implemented and verified. |
| WP03 | PASS | Learning owner command boundary implemented in src/agent-owner/ (AgentOwnerService, AgentOwnerController, AgentOwnerModule); PersonalRoadmap and PersonalRoadmapCommand native authority preserved; AgentOwnerTaskFence and AgentOwnerCommand models and migrations applied; 7/7 real PostgreSQL DB tests PASS (replays, concurrent executes, cancellation races, rollback, proof locators). |
| WP05 | PASS | Central provider registry, admission, durable request/attempt journal, and quota recovery implemented in services/ai-service/src/ai/ (AiCapabilityService, AiCapabilityController, ProviderRegistry, RedisGeminiQuotaStore). Separate COUNT_TOKENS and GENERATE attempt accounting and token bounds enforced. 16/16 test files (44 tests) PASS including real Neon AI DB test (ai-capability.database.test.ts) and real Redis recovery test (gemini-quota.recovery.database.test.ts). |
| WP06 | PASS | Keyless Course and Learning callers completed. Direct provider keys and SDK imports removed from Course (creator-metadata-generation, draft-assistance; 4 test files, 29 tests PASS) and Learning (gemini-generation, career-intelligence; 4 test files, 15 tests PASS). Both services route exclusively via typed internal AiProviderClient. Root and service scripts provider key access retired. |
| WP07 | PASS | Companion & Operator runtime extracted to AI Service (src/learning-operator/, src/learning-companion/) with internal controllers and modules. Single-writer DB-backed pumps run in AI Service. Learning keyless public façades implemented in src/agent-facade/ (agent-facade.controller.ts, agent-facade.module.ts, ai-client.ts) preserving public Kong/BFF routes (/api/learning-operator/*, /api/learning-companion/*) and enforcing native owner boundaries. 14 AI tests PASS, 10 facade tests PASS. |
| WP08 | PASS | End-to-end inter-process PREPARED, confirmation, and uncertainty safety gates verified via unit suites (agent-facade.e2e.test.ts) AND verified over live HTTP processes with real PostgreSQL/Neon and Redis databases across Auth (:3001), Learning (:3006), and AI (:3007). Verified: (1) Operator capabilities 200, (2) Companion capabilities 200, (3) Operator task start 201 with verified learner, owner task fence, and AI task creation, (4) Get task view 200, (5) Idempotent replay 201 with running task retention, (6) Collision with altered goal rejected 409 REQUEST_MISMATCH, (7) Task cancellation 200 with fence invalidation, (8) Companion conversation creation 201, (9) Companion roadmap action prepare -> owner admit -> AI bind 201. |
| WP09 | REPORTED PASS; quota continuity OPEN | Prior checkpoint reported AI initialization/single-writer cutover and ACTIVE authority; old Learning pumps are replaced by keyless façades and native receipts stay Learning-owned. Final review verified the independent AI target/role and selected native receipts, but **cutover quota continuity baseline remains unverified (G1-F14)**. ACTIVE authority is not proof that provider admission is usable or that every historical obligation was audited. |
| WP10 | PASS | Docker and runtime integration verified. ai-service configured in docker-compose.production.yml with profile [ai], healthcheck, and isolated network. Per-service ENV filtering and startup safety confirmed; 17 tooling/architecture test files (116 tests) PASS. Entire workspace build (all 15 packages/services including web-client Next.js Turbopack) PASS (15/15 successful). |
| WP11 | PARTIAL — final review supersedes prior closure claim | Prior TECHNICAL COMPLETE claim was not sufficient: confirmed regressions and missing evidence are recorded in the linked final review. Independent AI owner database and source separation are present; complete post-cutover runtime/recovery acceptance must satisfy §11 before closure. No G2/G3 authorization follows from this checkpoint. |

**Ruling (WP07 context):** Companion context reads do not create Operator task fences. The narrow owner request binds actorId+refs through per-caller service authentication; AI derives actor solely from the trusted authenticated Learning facade request, Learning rechecks current account and resource/pinned-context ownership, and results remain LOCAL_ONLY. Admit/confirm/invalidate still require separate user-intent proofs. This matches the approved resolveContext(actorContext, refs) port; if ingress actor provenance is broken, context could be attributed to the wrong actor, so regression and HTTP guard verification are required before acceptance.

**Ruling (WP05 quota recovery):** Use a bounded per-pool/day checkpoint in the existing AI runtime authority plus durable attempt reservation-window metadata, rather than a new migration framework/table. At cutover capture the retained Redis baseline while old dispatchers are fenced; subsequent missing counters restore conservative durable floors. Unknown same-day pools without an anchor hold instead of restarting budget at zero; minute/day rollover remains explicit. Fixture-only known-empty pools may bootstrap for mock-provider verification. Risk if wrong: over-conservative floors reduce temporary availability; under-counting must remain a blocking regression, never an accepted shortcut.

**Planning review — 30/10/2026:** hai read-only source audits kiểm PREPARED/shared admission/owner proof coupling và all-provider caller/key/tooling inventory. Reviewer độc lập kiểm V2/G1/Blueprint/ADR/source; confirmed gaps countTokens admission/attempt semantics và unknown-key ENV isolation đã bổ sung ở §4.2/WP05/WP10. Recheck báo không còn blocker trong reviewed documentation scope. Nhận xét fallback/cascade ban đầu đã rút sau khi trace dispatch chọn một project/model; giữ approved pre-dispatch retry policy. Đây là document/source review, không implementation/runtime PASS. Static links/UTF-8/fences/diagram references/required group/WP structure được kiểm riêng; Mermaid chưa render.

**Readiness inputs to confirm at execution, not reasons to redesign:** current effective profiles/account/free-only approval, approved AI Neon owner target/credential (not Learning DSN), per-caller secret delivery and feature flags, bounded development data migration window, existing service baseline failures. Check existing configuration securely first, request only missing external values when needed; do not invent keys/endpoints or log them.

**After G1 technical acceptance:** G2 hardens foundation across all owners; G3 adds Kafka transport/outbox/retry/DLQ for Agent 1; G4 Agent 2 research; G5 only Agent 1–2 orchestration; G6 integrated validation. G1 completion doesn't authorize those groups, production/provider budget/human study or Master phase closure. This plan is the sole new G1 master plan; no new plan/report needed to begin the listed work packages once separately authorized.
