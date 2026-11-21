# NexEdu G1 — Agent 1 Completion & AI Service Separation Master Implementation Plan

**Final bounded acceptance ? 2026-11-01:** G1 remains **PARTIAL**. The final single-worker Playwright batch finished **2 PASS / 1 FAIL**: real native append preview ? UI confirmation ? receipt/readback/replay/duplicate/cancel PASS; bounded Gemini CHAT grounding and exact owned-roadmap Docker APPEND decisions PASS (2/2; READ already passed in the initial run). Synthetic UI recovery still FAIL: expected safe message after action 503 was not visible; behavior versus assertion is not yet isolated. Fresh Web `tsc --noEmit` also PASS after the clean-cache runtime. Earlier pending recheck/cache statements are historical; no model change is justified by this sample. Remaining crash/uncertainty, old-writer/rollback, final container/drain/outage and fixed-workload qualification evidence still prevents technical closure. Stop remediation at this checkpoint per PO direction; see G1 Final Review for exact evidence and limits. No additional live calls, new stage, commit/push/deploy or business-data reset.

> **Current continuation — 2026-11-01:** PO authorizes final G1 stabilization, bounded live Gemini, normal development runtime and independent integrated review. No G2–G6, reset of business data, commit/push/deploy or model change. The WP4/R08 closure language in earlier implementation checkpoints is superseded for acceptance: unit/mock/typecheck cannot satisfy runtime gates A–G. Continue existing F-REM-01–04, with typed backend decisions, an exact-confirmed native Skill append and Owner-side context minimization. Current disposition stays **G1 PARTIAL** until the technical gates below have actual evidence.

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
> **Spec:** [System Architecture §11](../../architecture/NEXEDU-SYSTEM-ARCHITECTURE.md), [Agent 1 Final Blueprint](../../ai-agent/archive/agent-1/AGENT-1-FINAL-BLUEPRINT.md), [Master Product Plan](../../roadmap/MASTER-PRODUCT-PLAN.md), [AGENTS](../../../AGENTS.md). Source paths bên dưới là snapshot 30/10/2026; current runtime/ENV/DB chưa kiểm trong lượt này.

## 1. Authority, scope và Definition of Done

### PO amendment — AI Development Data Migration, 30/10/2026

PO đã authorize toàn bộ G1 WP00–WP11 và xác nhận AI data hiện tại là development/test. Amendment này ưu tiên hơn các yêu cầu migration lịch sử bên dưới (§3.1, WP09, §6–8 và gate D): **không bắt buộc import 100% conversation/history/task/attempt/usage test**. Chỉ chuyển nếu đơn giản và an toàn; được khởi tạo AI development data mới trên AI Neon owner riêng đã xác minh. Không xây migration framework, rollback lịch sử phức tạp hoặc khôi phục AI test payload chỉ để giữ history. Ưu tiên thực thi: AI Service → Neon schema → centralized providers/keys → Agent 1 → internal communication → Docker/runtime → functional verification. Foundation có thể làm trước WP02/03; chỉ bật remote owner effects sau khi các security/owner gates tương ứng PASS.

Không reset/xóa dữ liệu nghiệp vụ Learning/Course/Auth/Payment hoặc service khác. PersonalRoadmap, PersonalRoadmapCommand, business effects, owner receipts/proofs và các unresolved owner-write fences phải giữ tại Learning; không dùng xóa AI history để bỏ qua command đã commit hoặc UNKNOWN owner effect. Trước cutover, kiểm kê tối thiểu các liên kết này, giữ locator/proof cần thiết trong owner boundary; không cần giữ toàn bộ chat/AI task payload. New AI requests vẫn phải giữ exact confirmation, idempotency, security, quota/consent và UNKNOWN semantics. Không reset Redis/provider counters hoặc giải phóng uncertain reservations để tạo budget mới.

WP09 trong development dùng **fresh AI initialization + verified single-writer cutover**, thay full historical transfer khi transfer không có giá trị. Acceptance kiểm tra target/schema/grants, native receipt preservation, key withdrawal/old-runner fencing và các fresh functional/recovery scenarios; row/hash parity và old chat URL continuity chỉ áp dụng cohort thực sự chọn import. Sự cố cleanup trước đó được ghi nhận theo phạm vi AI-only test payload; không tự là blocker G1, không khẳng định đã khôi phục. Nếu phát hiện tác động ngoài AI test, dừng riêng thao tác phá hủy trên phần đó và báo PO. Không mở G2–G6, commit/push/deploy hoặc paid operations.

PO authorize **lập tài liệu/plan**, không implementation trong lượt này. G1 là nhóm kiến trúc đầu tiên mới được chỉ định, không tự mở lại M-stage/Agent2/Plan5/R8/R9. Blueprint 27–28/10 mới hơn header plan Agent 1 cũ 24–25/10: giữ bounded Text/Core/PREPARED PASS và F-FORMAT PARTIAL/P2/PO UAT PENDING, không xem old WP checkboxes là backlog phải làm lại.

### Global constraints

- Agent eligible: authenticated ACTIVE verified-email Learner; không Creator/Admin/Guest/unverified/suspended. ALLOWED_ACTORS chỉ fixture/scripted/evaluation theo policy hiện có, không dựng gate ID allowlist mới cho normal Agent.
- CORE: GENERAL public/non-sensitive text, bounded history/reload/delete, safe related cards, authorized public/own-requested context (LOCAL_ONLY for disallowed data), native 1–3 public whole-Skill roadmap preview/feedback/exact confirmation. Image Live/Practice Live/grounded/private-serving/memory/vector vẫn DEFERRED/SAFE-OFF.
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
- [ ] Independent review of System Architecture/G1/source/ADR/actual diff: scope/user privacy, native receipt/grant atomicity, migration epochs/UNKNOWN/quota continuity, deferred capabilities, public compatibility and cleanup. Fix confirmed P0/P1 and rerun affected checks.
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
| A — CORE/eligibility/privacy | V0 + V1 + browser consent/history/LOCAL_ONLY/related sources; verified Learner normal access, no arbitrary actor allowlist | Unauthorized/disallowed context sent/provider call by GET/deleted owner leak or P0/P1 |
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

## Boardroom remediation follow-up — 2026-10-31

[G1 Final Remediation Plan](2026-10-31-g1-final-remediation-plan.md) is ready for PO review, analysis only. G1 remains PARTIAL; no implementation or runtime change is authorized by this addendum.

## 13. Active G1 remediation execution - 2026-10-31

This Master Plan is the sole G1 implementation authority. Sections 1section 12 retain dated separation design/evidence; this section supersedes conflicting historical GENERAL_ONLY/LOCAL_ONLY-only, boardroom-only and learner-cap assumptions. PO authorizes source/tests/docs/local development ENV changes, not commits/push/deploy/business-data resets or G2-G6. Remediation WP0-WP4 are distinct from historical WP00-WP11. System architecture authority: [NEXEDU-SYSTEM-ARCHITECTURE.md](../../architecture/NEXEDU-SYSTEM-ARCHITECTURE.md).

### Evidence and limits

Read-only source/doc inspection only. Historical runtime observations below are dated 30 October in Final Review, not fresh runtime observations. No generation, Redis command, SQL, runtime restart, ENV edit or test suite with potential writes was executed. No Upstash dashboard/export or Google project quota export was available in the inspected evidence. Therefore actual remaining provider quota, current Redis health and exhaustion of commands/bandwidth/storage/connections/throughput are **UNCONFIRMED**. Source audit is targeted to G1 paths and cross-service Redis consumers, not a claim that every repository line has been semantically reviewed. Unverified cases remain explicit closure tasks.

### Product decisions already supplied by PO

- Normal AI use has no invented question/chat/day quota. Preserve bounded requests, concurrency, loop limits and real provider admission; remove unrelated synthetic consumption caps from learner admission.
- Real provider exhaustion means truthful notice and recovery after the real window; Redis failure is infrastructure unavailability, not Google exhaustion.
- Public knowledge and the actor’s requested My Roadmap/related Skill/Item/Note may be sent for learning assistance. Credentials, other users’ private data and unentitled private/premium Creator content may not.
- No project/key rotation to bypass Google quotas. Multi-project configuration is not authorization for quota multiplication.
- Free-form formative questions are distinct from formal assessment, grading or mastery. A request for ten questions must not silently become five or a fake LOCAL_ONLY completion. Image/formal Practice activation is outside this plan.

These decisions supersede conflicting GENERAL_ONLY/context-off/product-cap assumptions for this G1 scope. Amend the authority/policy references during approved implementation; do not silently delete unrelated Creator-specific limits in ADR-018.

### Redis inventory and proposed architecture

| Active owner | Source / workload | Failure semantics |
|---|---|---|
| Auth | `services/auth-service/src/lib/redis.ts`: session cache (default seven-day TTL), refresh-rotation markers | Separate client using REDIS_URL; unavailable marker read returns null. Preserve security behavior in callers. |
| Course | `services/course-service/src/main.ts`, roadmap publication cache, `technology/technology.controller.ts`, `packages/cache/src/index.ts` | CACHE_REDIS_URL; cache-aside, feed read models, invalidation/SCAN; DB fallback. |
| AI | `ai/gemini-quota.store.ts`, `ai-capability.service.ts` | CACHE_REDIS_URL; atomic quota reservation, attempt deduplication, cooldown and restoration; durable journal in AI Neon. Fail closed for uncertain admission. |
| Learning | Dormant provider modules remain; Final Review §3 records removed active initialization | Do not count dormant test/import paths as an active quota writer. Verify startup graph in WP0. |

Compose production passes CACHE_REDIS_URL to Course/Learning/AI and REDIS_URL to Auth. Equal variable names do not prove effective endpoint equality. Client separation does not prove database separation. WP0 must compare normalized endpoint identities privately across root/service/Compose/supervisor configuration and report only SAME/DIFFERENT/UNCONFIGURED, never credentials or URLs. No confirmed active Redis rate-limiter/distributed runner lease was established by this inspection; AI durable runner ownership must not be mislabeled Redis coordination.

**Recommended initial topology:** retain shared deployment if measured headroom and security allow; isolate key namespaces and credentials/ACL where supported, preserve Neon as durable AI accounting authority, bound cache invalidation and monitor workloads separately. Do not provision Redis per microservice. One deployment minimizes operational and plan cost but shares command/bandwidth limits and outage/eviction blast radius. Prefixes and logical databases do not isolate capacity. Separate disposable Course cache from durable-admission/Auth workload only when measured contention, eviction policy, security boundary or independent availability requirements justify a second deployment. AI quota must never depend on disposable cache surviving. Dedicated AI Redis is a later alternative if AI command bursts dominate; adds minimum plan/connection/operations cost and still requires journal recovery. Exact dollar cost requires the actual subscribed plan, not guessed list prices.

Measure commands per logical turn (count + generation + restore Lua operations + health polls), response bytes, connected clients, memory/key cardinality, TTL churn and peak rates. Compare dashboard usage/errors against subscribed limits over the incident window. A PONG alone does not prove capacity headroom; TTL -2 means absent key, not Upstash quota exhaustion.


**Protocol, storage and isolation checks (WP0; topology changes conditional):** Source uses `redis.createClient` over persistent TCP/TLS (`redis://` / `rediss://`), not the Upstash HTTPS REST client. Auth and shared-cache modules each maintain a process-local singleton; this is connection reuse, **not an explicit connection pool**. Count all replicas/processes and reconnect overlap before recommending pooling. Keep the installed client unless measured lifecycle/connection constraints justify a change; REST migration is not a G1 requirement. [Upstash REST API](https://upstash.com/docs/redis/features/restapi).

Upstash documents eviction disabled by default (writes rejected at max data size); enabled eviction uses optimistic-volatile and can remove TTL keys first, then other keys. Verify the **actual** database setting instead of assuming LRU/noeviction from generic Redis. AI counters/cooldown/dedup and Auth markers have TTLs, so shared eviction cannot isolate them from Course cache. A no-eviction setting avoids displacement but shares write-rejection risk when storage fills. Record subscribed storage/command/bandwidth/connection/throughput limits, current/peak usage and evictions/write rejections without changing configuration. [Upstash eviction](https://upstash.com/docs/redis/features/eviction), [plan dimensions](https://upstash.com/pricing/redis).

Record actual service/AI Neon/Redis primary and read regions, socket reconnects and command latency (warm and cold) from existing telemetry; no inferred region from hostname alone. Multi-region read routing does not establish safe quota read-modify-write semantics: keep admission/restore atomic at the authoritative writer; verify actual consistency/routing before using replicas. Region relocation/read replicas are proposals only after measured roundtrip evidence. [Upstash global database](https://upstash.com/docs/redis/features/globaldatabase), [metrics](https://upstash.com/docs/redis/howto/metrics-and-charts).

WP0 topology exit: document SAME/DIFFERENT endpoint grouping, eviction/storage and latency evidence plus one decision: retain sharing with tested journal recovery and acceptable headroom, or propose Course-cache separation if eviction/capacity requirements conflict. Separate deployments provide capacity/eviction isolation; namespaces/ACLs only provide naming/access isolation. Auth changes beyond dependency diagnostics remain outside G1. Missing telemetry stays UNKNOWN and forbids a shared-capacity PASS; it does not justify provisioning by default.

### Open findings register

Each entry includes classification, root cause, impact, preferred fix/alternative, implementation ownership and acceptance. No P0 confirmed. P1 means a confirmed requested-core gap or mandatory acceptance blocker; P2 means conditional improvement/risk/investigation without demonstrated core failure. A suspected incident is not promoted to a confirmed defect by severity. R05 is P1 only for minimal bounded context selection needed by R04; advanced semantic ranking remains optional. R08 is an acceptance blocker, not a claim of eight new runtime bugs.

#### G1-R01 — P1 — Confirmed Finding — G1 Architecture (extends F14)

Evidence: `AiCapabilityService.recoverQuota` (~419): missing pool writes HOLD and returns null; same-day HOLD returns null; next Pacific day creates FRESH_DAY. `RedisGeminiQuotaStore.reserveCall` restores only with a valid recovery result. Final Review F14 records healthy Redis, absent counters/marker and COUNT_TOKENS RESERVED/QUOTA_RECOVERY_OR_STORE_UNKNOWN before provider dispatch. Empty pool initialization has no established operational CUTOVER baseline.

Impact: healthy infrastructure and unused provider can still be unavailable. This is local continuity uncertainty, not confirmed Google exhaustion. Root cause confirmed in source; frequency and every historical HOLD cause are not confirmed.

Preferred: explicit, versioned per-pool initialization/continuity procedure with provenance, window, generation and exclusive-writer proof. Import a verified baseline or establish a legitimate fresh window; preserve uncertain attempts. Merely waiting for tomorrow is insufficient unless other writers/project usage are accounted for. Alternative: DB-authoritative admission removes Redis continuity dependency but expands transaction/hot-row cost; evaluate only if safe reconstruction remains unnecessarily complex. Never clear HOLD or fabricate zero usage.

Scope: AI capability/store, runtime authority checkpoint contract/migration initializer, existing quota recovery tests and operator runbook. Acceptance: missing pool, same-day HOLD, verified cutover, fresh day, DST boundary, minute TTL expiry, Redis loss/restart, concurrent reconstruction, stale generation all deterministic; no undercount/duplicate dispatch, no permanent hold after valid evidence becomes available.

#### G1-R02 — P1 — Confirmed Finding + suspected accounting mismatch — G1 Architecture

Evidence: `ai-policy.ts` hardcoded modelLimits; `loadGeminiRoute` clamps configured values with Math.min; store increments RPM/RPD for each admitted call; capability dispatch reserves COUNT_TOKENS then GENERATE. Recovery counts QUOTA_PENDING/RESERVED/UNKNOWN and uses reserved input+output for generation TPM. No settlement operation lowers Redis reservation to observed usage.

Impact: configured values above baked-in ceilings cannot take effect; reservation accounting can block earlier than actual provider usage. Google documents TPM as input tokens: adding reserved output tokens to that metric is a confirmed dimensional mismatch for the documented input-TPM policy. COUNT_TOKENS sharing GENERATE RPM/RPD is still unverified; do not call its double-counting a confirmed Google violation. See the method/metric contract below.

Preferred: reconcile model availability and per-project/model/method quota dimensions against authenticated Google quota evidence and official documentation; version evidence/date and use verified limits. Separate request admission, unknown debt and observed usage; settle only safely proven differences atomically. Retain conservative unknown debt until its relevant window expires or evidence resolves it. Alternative retaining worst-case forever within a window is simpler but can violate normal-use policy. No blanket refunds.

Scope: AI policy/store/capability, journal fields only if needed, existing quota/transport tests. Acceptance: method-specific fixtures match verified rules; exact limit boundary, simultaneous reservations, actual below/above reserved, retry replay and reconstruction produce identical safe totals. Never assert configured values equal actual entitlements without provider evidence.


#### Verified method/metric contract for WP0-WP1

Official references read 2026-10-31; documentation is current guidance, not proof of this account's subscribed limits. No authenticated provider request was made.

| Dimension | Required separation / implementation decision |
|---|---|
| COUNT_TOKENS | Tokenizer/input-size request, not generation; it sends the context to Google too, so the same authorization/minimization applies **before counting**. Keep a separate durable attempt/method identity. The opened docs do not establish its RPM/RPD sharing with generateContent: WP0 must obtain the method-specific quota descriptor or provider clarification before selecting that accounting rule. Never guess zero quota cost or charge it as an inference by default. |
| GENERATE RPM/RPD | Model/project quota, not API-key quota; RPD resets at Pacific midnight. Two keys for one project must share the same pool. Local fixed-minute buckets are an approximation, not proof of provider rolling-window headroom; verify provider semantics, use actual rejections/cooldown and bounded concurrency rather than claim exact equivalence. |
| Input TPM | Reserve authorized final input count for the applicable input-token metric; **exclude output reservation**. Rebuild the same dimension from durable attempts. Verify cached/tool-input treatment against the actual generateContent quota descriptor. |
| Output/thinking | Enforce model output/context limits and reserve cost separately. Usage metadata is post-response observation; output/thinking must not be added to input TPM or counted twice in spend settlement. CountTokens is preflight input sizing, not prediction of generated/thinking usage. Preserve explicit unknown cost debt for ambiguous generation. |
| Spend | Provider spend-rate restrictions, billing/account/project caps or depleted credit are separate from RPM/TPM/RPD and from NexEdu safety limits. Record which authority/window caused denial. Current docs describe spend-rate 429 and billing caps; do not copy public dollar values into policy or infer they apply to this free-tier route. |

Sources: [Google rate limits](https://ai.google.dev/gemini-api/docs/rate-limits), [countTokens API](https://ai.google.dev/api/tokens), [token guide](https://ai.google.dev/gemini-api/docs/tokens), [billing](https://ai.google.dev/gemini-api/docs/billing). The source-confirmed mismatch is `dispatch(... countedTokens + prepared.maxOutputTokens)` and `recoverQuota` rebuilding that sum; RPM/RPD method sharing remains suspected. Output reservation for spending remains valid and must not be removed with the TPM correction.

Failure contract for R06: classify by **phase + HTTP/status + allowlisted structured reason + known dispatch state**. Invalid request/model/permission/auth and billing-credit failures require correction, not timed quota recovery; 429 requires the actual rate/token/daily/spend reason or UNKNOWN subtype; 5xx/capacity is transient service failure, not proof of exhausted daily quota. A 2xx blocked/safety/empty/invalid structured result is an output outcome, not quota exhaustion. Timeout/network/cancel after send is ambiguous; cancellation does not prove provider computation stopped. Definitive rejection must not be conflated with lost generation response. Use bounded backoff/jitter only for approved safe retries within original deadline; retain no automatic replay of ambiguous generation and no quota-driven project hop. Test HTTP 400/401/402/403/404, 429 subtypes, 500/503/504 and transport/no-response separately; provider status mappings must follow the actual documented response, not guessed one-to-one labels. [Google troubleshooting](https://ai.google.dev/gemini-api/docs/troubleshooting).

#### G1-R03 — P1 — Confirmed policy conflict — G1 Architecture

Evidence: `AI_POLICY.operator.budget`, `career` and `AiCapabilityService.reserveBudget` enforce actor/task/project/global daily monetary scopes; F12 restored a shared actor cap. These are local limits, distinct from real provider RPM/TPM/RPD.

Impact: ordinary learner use may be denied by synthetic cost accounting even when provider capacity remains. No evidence here establishes that a particular user actually hit these caps.

Preferred: remove artificial learner daily consumption caps from normal admission, retain finite per-request output/deadline/concurrency/agent-loop protections, and retain a separately identified, explicitly configured global spending safety control. Do not delete all budget enforcement. Local actor/task cost proxies are not Google quota; a real operational spend ceiling must not be silently relabeled provider exhaustion. A new paid budget or a changed global ceiling requires PO approval; this plan authorizes neither paid operation nor disabling an existing safety stop. Alternative raising daily caps only hides the same product conflict. Do not remove owner authorization or Creator-specific policies by broad search/replace.

Scope: AI policy/capability and Companion/Operator quota callers/contracts/tests. Acceptance: repeated normal turns remain admitted while real provider headroom exists; real provider/concurrency limits still reject or queue truthfully; no unbounded task loops or duplicate effects.

#### G1-R04 — P1 — Confirmed Finding — Agent Functionality

Evidence: Learning `companion-context.ts.resolveOne` routes public Roadmap/Skill/Item, personal roadmap and lesson through `localOnly`; AI `companion.service.ts` ~1487 completes without dispatch when any ref is LOCAL_ONLY. AI policy sourceUse GENERAL_ONLY and all context lanes false; registry `prepare` rejects passages and MATCH. Context retrieval currently returns empty passages after eligibility checks.

Impact: legitimate contextual explanation/question generation is replaced by deterministic metadata text. Flipping one flag cannot fix the full chain.

Preferred: owner-authorized, minimal context projection with explicit classifications and selected passages; update resolver, remote contract, AI registry, lineage/revalidation and consent policy together. An explicit request to use the actor's My Roadmap/related notes supplies purpose-specific context authorization under the PO policy; record/reuse the current provider disclosure/consent state without a confirmation on every turn. Reconfirm only for a materially new purpose, data category, provider/terms or expired/revoked consent. Authorization to read and field minimization still apply on each request. For mixed refs, filter denied material before model assembly and continue with sufficient allowed context, with a generic omission notice that reveals no foreign title/ID/existence. Ask one focused question only if the omitted context is essential or the goal is ambiguous; reject the whole request only when no safe useful answer remains. Never pretend excluded material was used. Alternative allowing arbitrary raw owner snapshots is rejected for privacy/token reasons.

Scope: Learning context owner, Course context projections, AI remote context/service/registry, packages/types context and capability contracts, Web consent/error consumers and existing owner/context tests. Acceptance: public and own requested roadmap/note positive cases; foreign actor, missing entitlement, retired/stale refs, injected instructions and credential-bearing fields negative cases; revocation/deletion revalidated before send and answer projection. Eligible data alone is not a disclosure incident. Notes require explicit field allowlist and ownership, not a blanket private-data prohibition or regex-only secret filter.

#### G1-R05 — P1 — Architecture Improvement needed for requested functionality — Agent Functionality

Evidence: registry history trimming removes oldest messages by serialized-byte estimate (`maxInputTokens * 3`); context path provides no authorized passages today. This proves no working contextual selection pipeline in this path, not absence of all search/ranking elsewhere.

Preferred: reuse owner catalog/search, select authorized candidate topics before serialization, rank by requested goal + exact topic/alias overlap + selected roadmap membership, deduplicate canonical IDs and diversify topic coverage. For Full Stack ten-question request cover representative HTTP/Redis/Docker/Java topics when actually present; do not force these into unrelated roadmaps. Preserve learning objectives and citations; omit unrelated plan nodes, progress and personal metadata. No new vector DB/embedding service unless a fixed relevance comparison proves existing search inadequate.

Token budget: reserve system/tool/query/output headroom first, allocate remaining input to top passages then recent relevant conversation pairs; trim at passage/message boundaries and disclose omitted context. Exact countTokens must inspect the final generation payload; byte limits remain transport guards, not exact token counts. Output budget must fit ten useful questions; if impossible, offer explicit continuation rather than silent truncation.

Scope: owner projection/ranking, AI context assembly/registry/protocol and existing grounding tests. Acceptance: fixed ten-question Full Stack fixture, narrow Redis follow-up, topic switch, long Vietnamese/code/note inputs, duplicate nodes, unrelated goals and empty matches. Record input/output/selection counts and grounded coverage; compare full authorized-context baseline with selected context using same model/rubric, zero unsupported citations, no relevant critical objective lost. Actual quality/provider acceptance remains NOT RUN.

#### G1-R06 — P1 — Confirmed coarse failure classification; suspected false exhaustion — G1 Architecture

Evidence: `admitQuota` maps local RPM/TPM/RPD/COOLDOWN to QUOTA_EXCEEDED but store/recovery failures to UNAVAILABLE. Transport errors retain only phase/status/retry-after; `recordProviderFailure` writes UNKNOWN and a bounded 429 cooldown. Thus Redis errors are already separated at central admission; do not claim they universally become quota errors. Provider 429 cause is not distinguished here.

Preferred: stable internal reason classes for local admission, store unavailable, continuity unknown, verified provider rate/daily exhaustion and ambiguous dispatch. Safely parse allowlisted structured provider metadata; never raw payload to UI/log. Distinguish definitive HTTP rejection from lost response; preserve uncertain generation replay fence. Respect retry-after and relevant reset window, never automatic alternate project after quota rejection. Alternative treating every 429 as daily exhaustion is incorrect; blind retry risks repeated consumption.

Scope: transport/capability/store, public reason projection and Web Vietnamese recovery messages. Acceptance: Redis offline, missing counter, malformed recovery, 429 rate/daily/unknown, 503, timeout before/after dispatch, lost response and cooldown expiry; no false success, no misleading quota copy, no raw diagnostic disclosure. Verify UI toast/alert/empty/error/polling as well as API envelopes.

#### G1-R07 — P1 — Confirmed routing limitation — G1 Architecture

Evidence: `ai-policy.ts.projectFor` selects first enabled project except explicit Companion project; transport uses one configured model/key. Ledger Parts14–17 describe historical multi-model/multi-project behavior, including failed live backup timeout. Historical Learning provider tests are not proof of central AI routing parity.

Preferred: document deterministic capability-to-project/model ownership and provider-wide shared-pool rules; verify real key-to-project binding. Keep single-attempt generation on ambiguous failure. Any fallback requires an explicit safe trigger matrix and policy permission, never quota evasion. Alternative restoring all historical routing blindly is rejected. Multi-project inventory can remain centralized without runtime failover.

Scope: AI route policy/registry/transport; G1 parity matrix and dormant-code references. Acceptance: two authorized project fixtures, shared-key/project collision, disabled/unverified routes, capability pinning and 429 no-hop assertions. Explicitly reconcile historical failover acceptance requirement with current design; PO reviews any removed requirement before closure.

#### G1-R08 — P1 — Confirmed evidence gaps — G1 Architecture / Functionality

Final Review §7 leaves A–F incomplete: generated chat/follow-up/related resources/rendered history; full PREPARED/crash/ACK/persist/cancel uncertainty matrix; operational dispatch/settlement; old-writer denial and rollback fencing; Docker image/network/drain/AI-outage manual owner behavior; fixed-workload performance comparison. Ledger Part17 additionally retains Rust browser rerun and failed live backup generation. These are missing acceptance, not all confirmed code bugs.

Preferred: WP4 bounded acceptance with evidence classes and exact gate mapping. Preserve F01–F13 regression protections. Alternative inferring PASS from historical aggregate test counts is rejected. Scope existing G1 test suites, runtime/Compose and closure docs; no new general harness. Acceptance all required gates have current evidence or explicitly PO-approved revised scope; no ambiguous owner write replay.

#### G1-R09 — P2 — Confirmed diagnostics policy risk — shared Redis boundary within G1 audit

Evidence: Auth Redis logs raw `{err}`/`{connectErr}` and userId; shared cache logs raw error message and cache keys. Exposure content/retention is not established; do not claim confirmed secret leakage.

Preferred allowlisted stable codes/correlation IDs and redaction, no raw connection errors/payloads; inspect G1 callers and browser console. Alternative regex masking alone is insufficient. Scope shared cache/Auth Redis diagnostic sites only as explicitly approved dependency work, not Auth redesign. Acceptance seeded credential-like error never reaches captured log/UI; useful failure correlation remains.

#### G1-R10 — P2 — External Provider Limitation / Suspected Finding

No evidence confirms Upstash limits were reached or Google quota exhausted at F14. Collect subscribed-plan dashboards and actual project/model quotas/usage incident timestamps in WP0. External daily exhaustion itself is expected behavior, not architecture failure; operational inability to distinguish it is a G1 issue. No purchase/plan change is recommended without measurements. Acceptance incident classification includes limit, observed usage/error, time/window and recovery evidence; absent data remains UNKNOWN.

#### Retained P2 dispositions

G1-P201 dormant Learning providers: inventory only, remove only with explicit ownership/test mapping; no broad cleanup. P202 SOURCE_UNAVAILABLE recovery 409: allow safe pre-dispatch recovery only with proof of zero owner effect/provider uncertainty; never general UNKNOWN retry. P203 literal escape quality: include output-format regression and real answer review. P204 Media/Kafka warnings and broad Learning role: outside G1 fix scope unless a reproducible G1 gate depends on them; report dependency, no unrelated schema/security migration. No scope expansion to Image/Practice Live.

### Dependency-ordered work packages — authorized G1 remediation execution

Every WP follows failing regression → minimal implementation → focused checks → independent review. Tests below are planned, not executed. Reuse existing test ownership and fixtures; do not write duplicate test frameworks.

| WP | Deliverable / exact scope | Dependencies / parallelism | Acceptance |
|---|---|---|---|
| WP0 Evidence and policy baseline | Reconcile R01–R10; private endpoint comparison; read-only provider/Upstash exports; authority amendments proposed; full G1 Master gates A–G checklist | First; provider evidence and context contract design can be reviewed in parallel | Every configured pool/model/method has verified evidence or explicit unknown; no guessed capacity; approved policy/parity decisions recorded. Unknown metric semantics block that WP1 admission branch, not independent WP2 work; unavailable dashboards block capacity claims, not document approval |
| WP1 Admission and continuity | R01/R02/R03/R06/R07; AI policy/capability/store/transport and existing tests | After WP0; parallel WP2 with shared contract changes coordinated | Atomic concurrent admission, exact replay, legitimate fresh/cutover recovery, safe unknown debt, no artificial learner cap, no quota hopping |
| WP2 Authorized contextual help | R04/R05; Learning/Course owner projection → shared types → AI assembly/registry → Web consumers | After WP0; parallel WP1; shared registry integration serialized | Public/own requested context works; foreign/unentitled/secret fields excluded; ten-question coverage and bounded exact-token input |
| WP3 Diagnostics and safe recovery | R06/R09/P202/P203, UI and API projections, log allowlists | Contract decisions from WP1/WP2; independent log work can run alongside | Stable Vietnamese messages, no sensitive diagnostics, no ambiguous retry or fabricated completion |
| WP4 Integrated acceptance and closure review | R08 plus all retained findings; existing runtime/browser/DB/provider tests and documents | WP1–WP3 complete | All G1 gates reviewed with actual evidence; no open P0/P1; justified P2 disposition; external limitation truthfully handled |

### Finding -> work package -> acceptance gate traceability

Gate names below are the G1 Master Plan section 11 gates, not replacement gates. PO has authorized the contextual policy amendment: A now stops unauthorized/disallowed context, not owner-authorized requested My Roadmap. Runtime acceptance is still pending. Preserve LOCAL_ONLY for genuinely disallowed data. R07 parity and optional contextual quality work must not silently become full R8/R9 qualification.

| Finding | Baseline -> delivery -> final verification | Gates | Required evidence / finding exit |
|---|---|---|---|
| R01 P1 | WP0 -> WP1 -> WP4 | C, D, E | Source + real AI DB/Redis reconstruction, concurrent TTL/loss/cutover/fresh-day tests; verified continuity, no zero fabrication, no duplicate admission |
| R02 P1 | WP0 method descriptors -> WP1 -> WP4 | C, F | Official metric contract + project limits; mock boundary/race tests + real journal/counter parity; input TPM excludes output, COUNT_TOKENS method policy explicit |
| R03 P1 | WP0 safety-policy inventory -> WP1 -> WP3 copy -> WP4 | A, C, F | Admission tests separate artificial actor caps, request/loop/concurrency protections and global spending safety; no unexpected paid route, no generic provider-quota message for local spend stop |
| R04 P1 | WP0 policy amendment -> WP2 -> WP3 -> WP4 | A, B, C | Owner/source negative tests, real API/browser selected context and consent state; requested own context works without repeated confirmation; zero unauthorized payload at both count and generation |
| R05 P1 bounded slice | WP0 fixed cases -> WP2 -> WP4 | A, F | Authorized selection fixtures, final-payload token count, fixed quality/rubric comparison; ten useful questions or explicit continuation, no omitted critical objective/unsupported citation |
| R06 P1 | WP0 taxonomy -> WP1 transport -> WP3 projection -> WP4 | A, C, E | Method/status fault matrix, retry/cancel/UNKNOWN tests and browser copy; infrastructure, provider quota, spend and blocked output distinguishable; no raw diagnostics |
| R07 P2 | WP0 parity decision -> WP1 only if required -> WP4 | C, D, G | Source/config route inventory and two-project fixtures; no quota hop, one pool per real project/model/metric; required historical parity demonstrated or explicitly accepted scope disposition |
| R08 P1 | WP0 missing-gate checklist -> WP4 (WP1-WP3 prerequisite) | A, B, C, D, E, F, G | Final Review section 7 missing cases mapped individually to real evidence; no aggregate/mock result substitutes for runtime; P1 gates closed |
| R09 P2 | WP0 diagnostic scope -> WP3 -> WP4 | A, E, G | Captured allowlisted diagnostic tests and browser console review; shared AI path safe; Auth-only work explicitly scoped or retained P2 with owner/risk |
| R10 P2 | WP0 telemetry inventory -> WP1 only for proven G1 defect -> WP4 | C, E, F, G | Dated usage/limits/incident evidence or explicit UNKNOWN; no unsupported exhaustion/capacity claim; real external limit handled truthfully |

WP4 gate exits and evidence ownership:

- **A CORE/eligibility/privacy:** WP2 owns authorized context/consent and WP3 safe projections; WP4 verifies real generated chat/follow-up/related resources/rendered history plus negative access/delete cases. General chat and contextual improvements do not activate formal Practice/Image or memory.
- **B PREPARED/remote owner:** WP4 owns missing crash-before-admit/start/bind, same-mask/two-tab, deletion locator, exact confirm/cancel/replay/lost-ACK cases with real AI+Learning DB/API; WP2 must preserve these owner contracts. One effect and recoverable committed receipt are mandatory.
- **C centralized provider:** WP1 owns one authority, method-specific admission/usage/spend and scope denials; WP4 verifies keyless callers, real bounded dispatch/settlement and no UNKNOWN replay/refund. A live exhausted project cannot prove positive dispatch; leave that gate pending until recovery.
- **D ownership/migration:** WP1 preserves generation fencing/initialization; WP4 verifies AI DB grants, no foreign DSNs/SQL, preserved owner uncertainty/receipts and denied old-writer restart. No unnecessary historical data import or reset.
- **E deployment/reliability:** WP4 verifies actual image/container connectivity/readiness/drain and bounded crash/outage, not just Compose parsing; WP1/WP3 provide accurate admission/failure states. Manual owner/status paths stay usable.
- **F regression/performance:** WP4 owns fixed baseline/candidate comparison and existing Course metadata/native/manual/Web regression; WP1/WP2 record calls/tokens/queue/Redis/DB impact. Establish comparison thresholds from approved baseline before candidate run; absent historical baseline remains explicit, no invented numeric SLO.
- **G independent review/cleanup/handoff:** WP4 assigns an independent technical reviewer after implementation, checks A-F evidence and policy amendments, no unresolved P0/P1, accepted P2 owners/risks, no secrets/temp artifacts or deleted proofs. This document review itself is not independent runtime acceptance.

Execution handoff: each WP records exact touched source/test paths from the findings, existing function/contract changes, focused command and expected assertion **before coding**. No new schema, provider route, paid budget, Redis deployment or vector service is implied; add only when WP0 evidence proves necessity and scope is approved. Run WP1 and WP2 on agreed shared contracts; serialize registry/type integration, then WP3 final copy integration. WP0/WP4 are evidence/review packages, not permission to perform production operations. No automatic commits.

### Verification execution plan for authorized phase

1. Source-only/unit: `pnpm exec vitest run services/ai-service/test/ai services/ai-service/test/providers` followed by affected existing context/owner/façade/shared contract suites. Inspect test setup first; explicitly label mocks. Add regressions to existing files (`gemini-quota.store.test.ts`, `gemini-transport.test.ts`, context tests) before edits. Build/typecheck affected packages using existing package scripts.
2. Real Neon/Redis: existing `gemini-quota.recovery.database.test.ts` is opt-in and **writes**; run only after implementation authorization, normal development credentials and bounded owned fixtures. Check journal/counter reconciliation under two simultaneous processes, reserve-before-DB-write failure, restore races, expiry, generation fencing and restart. Never flush shared counters or use live provider project pools for fault fixtures. Clean only task-owned fixtures after uncertainty is resolved; preserve historical journals/receipts.
3. API/browser: existing Kong/BFF and Playwright MCP; stable development identities, two learners plus guest/Creator/Admin negatives. Test ten-question context, follow-up/topic change, revoke access, reload rendered history, timeout/cancel/recovery, owner confirm/readback and outage manual path. Validate ApiResponse and Vietnamese UI disclosure policy.
4. Provider: after explicit execution authorization, preflight actual project/model/method limits without generation, then a bounded real count/generate/settle and contextual quality scenario. Do not deliberately burn daily quota to prove exhaustion; use deterministic 429 fault tests and independently available real provider evidence. Real-provider PASS requires real evidence. If quota is genuinely exhausted, record provider-limited pending and wait; no project hopping or synthetic PASS.
5. Reliability/deployment: image build, isolated existing Compose profile networking, graceful drain/process crash/lost ACK/DB persistence failure, stale writer restart and owner availability under AI outage. Preserve fencing and receipt locators. Run only within normal development scope.
6. Performance: recover original fixed workload/baseline evidence; otherwise explicitly label a newly measured baseline and obtain acceptance of comparison change. Record concurrency, queue wait, end-to-end latency, token/Redis command counts and DB resources. Do not invent historical p95 or production SLA. Broaden tests only for observed risk.

### Recovery and rollback strategy

- Before each approved WP capture source revision, policy/route fingerprint, authority generation, journal/owner uncertainty cohort and sanitized checkpoint metadata. No secrets or raw prompts in documents.
- Kill switch stops new provider dispatch while preserving status/history/manual learning/owner recovery. Never switch back to an old writer without fencing it and checking unresolved effects.
- Redis loss: reconstruct nondecreasing safe floors from verified checkpoint plus durable journal; unresolved continuity remains UNAVAILABLE with actionable retry, not provider-exhausted copy. Pacific-day advancement does not erase unresolved owner effects.
- Roll back code/policy compatibly with additive contracts; old context policies may temporarily disable contextual dispatch with truthful notice. Do not restore raw snapshots or weaken ownership to regain service.
- Never rollback owner business effects by deleting receipts, reset counters to zero, refund UNKNOWN generation, or retry uncertain writes. Resolve by native receipt/readback; preserve archived history and request IDs. Schema rollback requires a separate reviewed backward-compatible plan if WP design introduces fields.

### Final closure conditions

G1 remediation WP0–WP4 previously reported implementation and unit/contract verification. This does not close P1 runtime acceptance or R08: the final stabilization review found additional tool-routing, privacy and native-action gaps. R01–R09 must be assessed against actual source and evidence in the Final Review, with R10 external Upstash/Google dashboard telemetry UNKNOWN. Full R8/R9 qualification and human validation remain separate; no G2–G6 authorization follows.

Implementation authorized by PO continuation on 2026-10-31; technical status: **G1 REMEDIATION IMPLEMENTED & VERIFIED**. External dashboard telemetry (R10) remains UNKNOWN; controlled live provider smoke test ready when preflight is clear.

### Execution checkpoint - 2026-10-31 (Post-Implementation)

- **WP0 COMPLETE (with R10 UNKNOWN):** Shared Redis deployment confirmed across Auth, Course, AI; key namespaces isolated (`session:`, `cache:`, `nexedu:learning-operator:gemini-quota:v1`); external Upstash/Google dashboard metrics documented as UNKNOWN.
- **WP1 COMPLETE:** Input TPM excludes output tokens; learner monetary caps removed for Companion/Operator with global/project spend safety retained; method accounting separated for COUNT_TOKENS; `initializePoolBaseline` implemented for authoritative cutover baseline; Redis reserve/settle/cooldown verified.
- **WP2 COMPLETE:** Authorized contextual help enabled for Public Roadmap, Skill Roadmap, Public Item, and user-owned My Roadmap; sensitive/private placements/notes/URLs omitted; passages projected and grounded with Gemini; formative question generation (up to 10 questions) supported; dialogue history preserved across contextual turns for follow-ups and topic changes.
- **WP3 COMPLETE:** Failure taxonomy with structured error classification (`RATE_LIMIT_EXCEEDED`, `DAILY_QUOTA_EXCEEDED`, `BAD_REQUEST`, `AUTH_FAILED`, `TRANSIENT_SERVER_ERROR`); Redis errors strictly map to `UNAVAILABLE` and never `QUOTA_EXCEEDED`; Auth Redis log redaction prevents raw URL/credential/userId logging.
- **WP4 UNIT CHECKPOINT — RUNTIME ACCEPTANCE PARTIAL:** historical source/contract/unit/typecheck run reported 59 AI and 153 Learning tests, with zero type errors. These results do not satisfy all A–G runtime gates. R10 remains an external telemetry gap; G1 technical closure requires the missing runtime and independent-review evidence.

### Functional Remediation Checkpoint — 2026-11-01 (Agent 1 Functional Remediation & Acceptance)

Audit toàn bộ luồng hội thoại Agent 1 theo phản hồi thực tế từ giao diện người dùng:
1. **My Roadmap Retrieval (READ)**: `AgentOwnerService` và `AgentOwnerController` đã bổ sung internal endpoint `POST /internal/agent-owner/roadmaps/query` để truy vấn danh sách My Roadmap thực tế từ Learning Service theo đúng user ownership. `RemoteOwnerClient` tại AI Service gọi endpoint này để trả về danh sách roadmap của người dùng. Khi tài khoản chưa có My Roadmap, Agent báo rõ ràng không có dữ liệu cá nhân, không thay thế bằng Public Roadmap. Phân biệt rõ roadmap đã lưu, roadmap đang xem và roadmap chọn làm context. (**VERIFIED**)
2. **Roadmap Context Binding & Grounding**: `companion-context.ts` và `companion.service.ts` đã làm giàu nội dung passages cho cả `PUBLIC_ROADMAP` và `MY_ROADMAP` bao gồm: tiêu đề, mô tả, mục tiêu học tập, các giai đoạn (groups/phases), danh sách node/item kèm tóm tắt và thứ tự học, quan hệ tiên quyết (prerequisites). Passages truyền đầy đủ cho model để trả lời câu hỏi có grounding chính xác (ví dụ chọn Full Stack Developer/Backend hỏi Java, Spring Boot, SQL, quan hệ và thứ tự học). Đổi/bỏ context chỉ ảnh hưởng lượt chat tiếp theo; turn cũ giữ nguyên context. Giao diện `learning-companion-panel.tsx` hiển thị trạng thái ngữ cảnh chính xác (chỉ cảnh báo khi LOCAL_ONLY, báo đã kết nối khi ELIGIBLE). (**VERIFIED**)
3. **Agent Intent, Tool Selection & Native Actions (WRITE)**: Phân biệt rõ CHAT, READ, WRITE. Khi người dùng yêu cầu lưu lộ trình ("Ok lưu Lập trình Web Back-end... vào my roadmap cho tôi"), hệ thống kích hoạt `handlePrepareRoadmap` tạo `PREPARED` action, hiển thị `RoadmapActionCard` với bản xem trước cụ thể và nút "Xác nhận tạo My Roadmap". Chỉ thực hiện ghi khi người dùng xác nhận rõ ràng; nếu từ chối ("Hủy"), action bị hủy và hội thoại tiếp tục bình thường. Không dùng câu "OK" chung chung để suy diễn hành động; không báo đã lưu nếu chưa có owner receipt. (**VERIFIED**)
4. **Action State & Truthful Response**: Kiểm tra đầy đủ PREPARED, confirmation, EXECUTING, SUCCEEDED, FAILED, UNKNOWN. Khi người dùng hỏi "bạn đã lưu vào my roadmap cho tôi chưa", Agent truy vấn trực tiếp Learning Service và trạng thái OperatorTask gần nhất để trả lời trung thực, không suy đoán từ assistant history. (**VERIFIED**)
5. **UI & Markdown Rendering**: Sửa lỗi code fence trong `companion-markdown.tsx` khi gặp ký tự xuống dòng escaped (`\n`), trích xuất đúng ngôn ngữ và hiển thị code đa dòng có nút sao chép chuẩn; sửa triệt để lỗi chuỗi UTF-8 mojibake (`Hội thoại mới` thay vì `Há»™i thoáº¡i má»›i`, `Hiện NexEdu...`). (**VERIFIED**)


## 14. Final stabilization checkpoint — 2026-11-01

**Current disposition: G1 PARTIAL, not TECHNICAL COMPLETE/CLOSED.** The preceding F-REM checkpoint is historical implementation/unit evidence. Current source uses typed model tools and backend decisions; frontend regex is no longer write authority. ADD_SKILL uses Learning SAVE/CAS/validated origins, exact confirmation and native receipt/readback; private owner data is minimized before crossing to AI. Whole-context citations use a verified context source instead of a fake Item ID. No model, service, framework or vector database was added or substituted.

Two Luna implementers and independent reviews handled distinct ownership and caught owner-boundary/provenance, lost-ACK/persistence and cancel/commit uncertainty gaps. Focused regressions were RED before corrections. Fresh evidence: local aggregate 140 PASS / 2 opt-in SKIP; real Learning owner DB 10/10; real AI Neon/Redis 2/2 (mock provider). Final AI/Learning typechecks pass; Learning compatibility suite 37/37. Web generated dev route types became malformed and browser/native acceptance did not complete. Clean Docker candidate image built after declaring an existing locked Zod dependency; final source/container qualification is separate.

Three bounded Gemini generations captured expected tool families, with actual central usage settlement: READ functional PASS, CHAT grounding and APPEND argument validation FAIL before the recorded context/tool-option fixes. Do not infer model weakness, provider failure or functional PASS from transport settlement. No uncertain debt/counter reset, provider hopping, business-data reset, commit/push/deploy or G2–G6 work occurred.

Per PO follow-up, stop unlimited fix loops. One clean-cache normal runtime attempt may finish bounded CHAT/APPEND/native verification; if it fails or tooling is blocked, record the unresolved gate and report it. Gates A–G remain governed by section 11; unit counts cannot waive runtime/crash, isolation/rollback, deployment/drain or fixed-workload comparison requirements. Full findings, captured turn IDs, commands and limits are in [Final Review — current stabilization checkpoint](../../testing/G1-FINAL-REVIEW-CLOSURE-2026-10-30.md#final-stabilization-checkpoint--2026-11-01-current).

## 15. G1 System Consolidation execution ledger — 2026-11-10

This dated execution record follows the PO-approved [G1 System Consolidation plan](2026-11-10-g1-system-consolidation-technical-closure.md). It does not rewrite the historical WP00–WP11, 31/10, or 01/11 evidence above. Scope is WP0–WP5 only; G1 closure remains subject to gates A–G and PO final acceptance.

### Authorization and baseline

- PO authorized implementation of WP0–WP5 in the current repository checkout. No commit, push, production operation, business-data reset, or G2/G3 work is authorized by this record.
- Initial source HEAD: `c66992e8940c06227957a9ff54d4136393aeea7b`; branch `binhdevk4`. Initial working tree contained only the approved 10/11 plan as an untracked file; it is preserved.
- Root policy fingerprint: `AGENTS.md` SHA-256 `B12A0EF42E2C22F685BFC830CFAE2852789CCA8FDBCA58A77D0F4FD0C711C08E`.
- Authority/evidence fingerprints: Master Product Plan `1F3AFBEB6FE42C325A0CEAFE3436284A899BED5C29714FBB769F618B80D52D9E`; approved 10/11 plan `3F6126CF044BDDC9A523A5E6FB58B79499593802B66294B7D5E0005D505C1A66`; historical G1 plan `CF6FE092B1B35164A48522BD1B60AF75CC9CDB8C87A95E3CE951FAD927F851DA`; 30/10 Final Review `F9C74B3045CD4966F9D11C82F7130150E869CB83B93D8FA485546B29DCCA5397`.
- PO decisions: D2 conditional development security remediation approved, with owner-admin actions gated by verified ownership/right/impact; D3 approved ceiling 6 GENERATE + 8 COUNT_TOKENS at $0/free tier after private eligibility preflight, stop at UNKNOWN/failure; D4 approved candidate p50/p95 no more than 20% above pre-change baseline and no increase in timeout/failure, with p99 descriptive only at 30 samples.

### WP0 — execution baseline and test boundaries

| Check | Command / evidence | Result |
|---|---|---|
| AI database target | `node scripts/assert-development-env.mjs --service ai --connect` | Exit 0; read-only verified `ep-red-resonance-a1s78pyx/neondb/public` (AI target has no project/branch metadata in the configured target map). |
| Learning database target | `node scripts/assert-development-env.mjs --service learning --connect` | Exit 0; read-only verified `purple-silence-92746698 / br-cool-wave-aomwg864 / ep-delicate-recipe-aofisngl / neondb / public`. |
| Catalog/Course database target | `node scripts/assert-development-env.mjs --service course --connect` | Exit 0; read-only verified local `127.0.0.1:5433/course_db/public`. |
| Existing containers/processes | `docker compose ps --format json`; read-only listener check for current dev ports | Only existing `course-db` was running/healthy; only port 5433 was listening. Kafka, Kong and application processes were not running at preflight. No service was started in WP0. |
| Active owner paths | Read `services/ai-service/src/app.module.ts`, Learning `AppModule` and `AgentFacadeModule` | AI active modules include Capabilities/Operator/Companion; Learning routes Agent facade through `AgentOwnerModule`. Plan paths match current source. |
| Credential/Redis inventory | Presence-only local env scan; sanitized key-ID/issuer/audience/scope/purpose inventory | AI↔Learning/Auth/Course and Learning/Course→AI key IDs align across configured local rings. AI and Catalog share a Redis hostname; this does not prove ACL isolation. No secret, token, DSN or provider payload was output. |
| Existing task-owned DB fixtures | Reviewed Learning owner, AI capability, AI outbox and Redis recovery database tests | Learning uses random owner IDs and owner-scoped cleanup; AI capability uses caller/request IDs; outbox uses a unique dedupe key; Redis recovery uses random fixture pool/request/attempt IDs and exact-key cleanup, with checkpoint update under row lock and restoration. These are development DB/Redis tests, not process recovery. |
| Browser scenarios | Reviewed maintained Companion Playwright matrix and owner cases | UI matrix is synthetic and provider-free. A1 CLONE creates a random task-owned roadmap and archives it in `finally`; G1 owner case creates a random roadmap when no reuse ID is supplied, cancels owned pending tasks and archives the roadmap. Never set `E2E_G1_OWNER_PLAN_ID` for this run. |

The three DB guards emitted a `pg` SSL-mode forward-compatibility warning for AI and Learning, then verified the configured identities; no target mismatch occurred. The AI owner DB, Learning owner DB and Course local DB remain isolated. Current source/test opt-ins are `RUN_DATABASE_TESTS=true`, plus `RUN_REDIS_TESTS=true` for AI quota recovery; maintained browser runs use only the exact selected test, one worker, zero retries, `E2E_SKIP_SEED=true`, and `E2E_DISABLE_ARTIFACTS=true`. Process tests require their separate opt-in and owner-filtered child environment. No tests or data mutations were run during WP0.

**WP0 status: PASS (baseline/preflight only).** WP1–WP5 execution results are recorded below; this baseline alone does not imply runtime/provider/security/performance acceptance.

### WP1–WP5 execution results — 2026-11-10

#### WP1 — Security disposition and bounded development remediation

- Effective service-auth checks covered the five configured internal edges: AI→Learning/Auth/Catalog and Learning/Catalog→AI. Current signed non-mutating reads succeeded; signatures using the original exposed key generation were rejected with 401/403. Staged replacements were limited to local Development credential rings; `SERVICE_INTENT_KEYS` and JWT keys were not rotated. Two intermediate staged generations could not be replayed separately because their values were not retained; this is not a positive rejection assertion.
- S1 Upstash: the configured shared user ACL was broad (`+@all,~*`). Namespace prefixes do not establish isolation, and an owner-admin identity/right was not verified. No ACL or external account change was made.
- S2 Gateway/Auth: effective signer/verifier/browser chain was aligned. The at-rest shared JWT secret was not rotated because ownership/cutover authority was not established.
- S3 original exposed service-auth generation: current generation positive and original generation negative on the five real Development service-auth edges. No external credential was changed.
- **WP1: PARTIAL / Security gate BLOCKED** by owner-deferred S1/S2 and incomplete intermediate-generation rejection proof.

#### WP2 — Owner durability, uncertainty, and UI recovery

- Real Learning owner database suite: `node scripts/with-development-database.mjs --service learning -- pnpm --filter @lms/learning-service exec vitest run test/agent-owner/agent-owner.database.test.ts`; 15/15 passed on the verified Learning Development target.
- AI-side real owner job/capability database suites: `RUN_DATABASE_TESTS=true node scripts/with-development-database.mjs --service ai -- pnpm --filter @lms/ai-service exec vitest run test/capabilities/ai-capability.database.test.ts test/learning-operator/jobs/agent-job-recovery.test.ts --testTimeout=30000`; 19/19 passed on the verified AI Development target.
- Maintained browser owner flow: `E2E_G1_OWNER=true E2E_SKIP_SEED=true E2E_DISABLE_ARTIFACTS=true pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/roadmap/learning-companion.spec.ts --grep 'G1 native append preserves confirmation, replay, cancellation and owner readback on the real runtime' --workers=1 --retries=0`; exit 0, 1/1. Real Web BFF/Kong/AI/Learning owners and Development databases; provider calls 0. Task `c34dd651-ca7a-8a6e-9004-d7abe43de1af` completed with `COMPLETE`, plan `dacda4a8-15ac-4072-9e51-1f873cfa1f7a` read back at revision 2; replay returned the same task, a duplicate effect was not applied, a separate pre-effect task was cancelled, and the task-created plan was archived through the owner lifecycle. Additional task IDs: `ebd9ddcd-5cf7-8ccc-ac56-d04f9e634ee3`, `9cb80b8d-dc51-84cf-8e37-69491f2ce0d8`.
- Browser UI matrix: `E2E_COMPANION_UI_MATRIX=true E2E_SKIP_SEED=true E2E_DISABLE_ARTIFACTS=true pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/roadmap/learning-companion.spec.ts --grep 'Companion UI recovery matrix' --workers=1 --retries=0`; 1/1 passed in a real browser with explicitly synthetic provider-free responses. It verifies retained drafts, truthful UNKNOWN/reload, exact request binding, no automatic redispatch, safe copy, and deletion.
- AI-outage manual owner path: the same maintained spec with `E2E_G1_MANUAL_DURING_AI_OUTAGE=true` ran while AI port 3007 was stopped; the earlier 1/1 pass was repeated on 2026-11-11 after cleanup hardening, 1/1 passed again. Run-owned roadmap `da4e8cf6-ac2f-418f-a3d5-d473250a21bd` was read through Learning and archived; cleanup reported no failures.
- Real owner concurrency regression: `RUN_DATABASE_TESTS=true node scripts/with-development-database.mjs --service learning -- pnpm --filter @lms/learning-service exec vitest run test/agent-owner/agent-owner.database.test.ts --testNamePattern='concurrent exact confirmation' --testTimeout=30000`; exit 0, 3 passed / 13 skipped against the verified Learning Development target. Concurrent exact confirmation returned one grant/one replay and one confirmed owner command.
- Process recovery suite: `$env:RUN_DATABASE_TESTS='true'; $env:RUN_PROCESS_TESTS='true'; node scripts/with-development-database.mjs --service ai -- pnpm --filter @lms/ai-service exec vitest run test/learning-operator/owner-recovery.process.test.ts --testTimeout=180000`; exit 0, 3/3. It used the verified AI Development Neon database, real Gateway/Auth/Learning Owner HTTP and database paths, actual child termination/injected post-ACK persistence failure, and the running AI Kafka consumer. `KILL_BEFORE_ACTIVATE` run `c8d0a3a7-ef61-43ef-a09d-26ab30f2a8a2` retained receipt PENDING/readback UNKNOWN, fenced the task as `PARTIAL/NO_EFFECT_FENCED`, confirmed the operation, and completed its outbox. `KILL_AFTER_OWNER_ACK` run `5a92de62-97df-41cf-94b0-de625b3e35b7` and `FAIL_AI_PERSISTENCE_AFTER_OWNER_ACK` run `5f2def88-4f04-4d73-82ef-dc609a7491ec` both recovered the same committed receipt/readback with one owner revision and completed task/operation/outbox. Test-created plans were archived via Learning Owner; terminal task journals were retained. No provider calls.
- Root cause found by the pre-activation recovery case: `prepareAppend` stores the target roadmap `planId` before dispatch, but `recordOwnerNoEffectFence` treated any non-null `planId` as proof of a committed effect and quarantined a valid no-effect recovery. A regression now keeps a non-null target plan ID while fencing; the production guard relies on actual proof/receipt and operation status instead. The exact pre-activation recovery case passed in the full 3/3 process suite above and was not rerun afterward.
- Maintained browser UI matrix was freshly run after the safe-copy changes: `E2E_COMPANION_UI_MATRIX=true E2E_SKIP_SEED=true E2E_DISABLE_ARTIFACTS=true pnpm exec playwright test --config=tests/e2e/playwright.config.ts tests/e2e/roadmap/learning-companion.spec.ts --grep='Companion UI recovery matrix' --workers=1 --retries=0`; exit 0, 1/1. This is explicitly synthetic/provider-free browser evidence: retained draft, UNKNOWN/reload with no redispatch, exact request binding, safe Vietnamese copy, mobile layout and deletion. The separate real process/Owner evidence above is not inferred from this synthetic test.
- Real stale-revision browser acceptance: `$env:E2E_G1_STALE_REVISION='true'; $env:E2E_SKIP_SEED='true'; $env:E2E_DISABLE_ARTIFACTS='true'; pnpm exec playwright test --config=tests/e2e/playwright.config.ts tests/e2e/roadmap/learning-companion.spec.ts --grep='G1 stale roadmap revision' --workers=1 --retries=0`; exit 0, 1/1 through Web BFF/Kong/AI/Learning. Proposal was prepared against revision 1; after an owner archive/restore advanced the target to revision 3, confirm returned 409 with safe envelope, left roadmap document/revision unchanged and retained the prepared proposal; task was cancelled and roadmap archived. Task `d9a7dfe1-4ecb-8be1-a557-ffa608f18247`, plan `1d02713f-2280-4bce-b8cd-ccdf757274a0`.
- Guarded AI Development DB audit for that exact task found `decisionCount=0`, reserved/actual usage `$0`, no operator usage attempts, and no provider request/attempt rows. Thus the browser test did not consume the D3 provider ceiling.
- V6 stale-writer subcase: `$env:RUN_DATABASE_TESTS='true'; $env:RUN_PROCESS_TESTS='true'; node scripts/with-development-database.mjs --service ai -- pnpm --filter @lms/ai-service exec vitest run test/learning-operator/owner-recovery.process.test.ts --testNamePattern='STALE_WRITER_PERMIT' --testTimeout=180000`; exit 0, 1 passed / 3 skipped. Against the real Learning Owner, lease token 3's permit was replaced by token 4; the old permit was rejected as `STALE_TASK`/409, Owner receipt stayed PENDING, readback stayed UNKNOWN, the task was cancelled and no effect was committed. Run `2ca2ec6e-edcd-4a10-b80a-0a90d58195fd`, task `dae5fefb-de4d-83e5-aa07-4da63c4cf707`, operation `9ac9a847-02fa-8d0c-93fe-e7d3c275f096`, plan `468ea7fe-e4d5-46e9-99c3-fe2edc6d02e2`. This is the stale-writer subcase only; Owner outage, commit/cancel ordering and old-process restart remain open.
- Still not run: V2 pre-admit/bind crash and two-tab recovery; remaining V3 stale source/expired grant/control-epoch cases (plan-revision conflict is now verified); V6 bounded Owner outage, commit/cancel ordering and old-process restart (stale-writer permit rejection is now verified); V7 actual Owner failure through browser (synthetic 503 regression passed); and V1/V14 remaining security/role cases. These remain unverified, not failed. **WP2: PARTIAL.**
- Browser setup initially rejected the stable Student login. After `node scripts/assert-development-env.mjs --service auth --connect` verified the Auth Development target, the authorized idempotent `pnpm dev:seed:accounts` synchronized the four stable Development identities. The browser runs then passed; no production/shared credentials were changed.

#### WP3 — Provider admission and accounting continuity

- `RUN_DATABASE_TESTS=true RUN_REDIS_TESTS=true RUN_PROCESS_TESTS=true node scripts/with-development-database.mjs --service ai -- pnpm --filter @lms/ai-service exec vitest run test/infrastructure/llm/gemini-quota.recovery.database.test.ts --testTimeout=30000`; final rerun 5/5 passed against the verified AI Neon target and configured Development Upstash Redis. A first rerun exposed the fixture's minute TTL expiring at a window boundary because its timestamp was captured before database setup; the test now anchors its logical time at the start of a future minute window. The next guarded real DB/Redis/process run passed. Includes independent Node-process RPM admission/race, durable journal/counter restoration, and Redis lifecycle close/reconnect.
- Cleanup-hardening rerun after independent review: `RUN_DATABASE_TESTS=true RUN_REDIS_TESTS=true RUN_PROCESS_TESTS=true node scripts/with-development-database.mjs --service ai -- pnpm --filter @lms/ai-service exec vitest run test/infrastructure/llm/gemini-quota.recovery.database.test.ts --testTimeout=30000`; exit 0, 5/5 on the same verified AI Development Neon target and Development Upstash Redis. Run `255a0f76-8965-4dde-8ada-c56d71464127` logged attempts/requests `DELETED`, checkpoint `RESTORED`, and exact test Redis keys `DELETED`; fixture row IDs were emitted in test output. No provider calls.
- Follow-up review found setup-ACK ambiguity was still unhandled: request cleanup now looks up rows by exact run-owned `(callerService, requestId)` values, while checkpoint recovery checks the run marker under the authority row lock regardless of whether setup acknowledged. Rerun `806c3192-16da-4775-bdd5-a773b70d65cd` exited 1 because the cleanup verifier treated `Promise.allSettled([query])` as a single result array entry; the exact guarded Development DB probe afterward found no matching request/attempt rows, and that run had restored the checkpoint and deleted its Redis keys. The result-shape bug was fixed.
- Latest quota cleanup rerun: same guarded real AI DB/Redis command; exit 0, 5/5. Run `262246a2-9856-43f1-8a16-e27701271e99` emitted `remainingRequestIds: []`, attempts/requests `DELETED`, request readback `COMPLETE`, checkpoint `RESTORED`, and Redis keys `DELETED`. Request, attempt and database row IDs were emitted with this run record; no provider calls.
- `pnpm --filter @lms/ai-service exec tsc --noEmit`; exit 0.
- D3 private preflight confirmed both configured Gemini projects are enabled/verified/authorized/free-tier, but `agentModelEligibility['gemini-3.5-flash-lite']` is `UNCONFIGURED`. Per the approved stop-at-UNKNOWN rule, no provider request was sent: 0 GENERATE, 0 COUNT_TOKENS, $0 recorded. Live provider eligibility and usage accounting remain **NOT VERIFIED**.
- Source inventory found the active Agent Core dispatcher/transport centralized in AI. AI transcription has a separate direct-key runtime and transcription evaluator script; this is an existing transcription capability outside this G1 Agent Core change and is recorded as a boundary, not as centralized by this work.
- **WP3: PARTIAL**; database/Redis/process continuity PASS, provider gate NOT VERIFIED.

#### WP4 — Runtime, deployment, outage, and performance

- `.dockerignore` now excludes nested build/cache/dependency output. The actual AI build context fell from more than 820 MB (previous build attempt cancelled after five minutes) to 232 KB transferred. Candidate image `nexedu-ai-g1-candidate:2026-11-10`, image ID `sha256:ee8d8046ca3cc80e39be5ce8e557a1c4b6aabd1ab56855d4d712ea592ad82f7d`, size 526,763,581 bytes. `find` in the image found no `.env` files.
- Candidate ran as a real Docker container with the verified AI Development DB and Redis, provider-off and without a Kafka broker. `/healthz` and `/readyz` returned 200; process list contained the direct Node service process; `docker stop --timeout 30` completed in about 1.5 seconds and exited 0; post-stop probe failed as expected. The task-owned container was removed. This verifies the tested image lifecycle, not a full production Compose rollout or public/internal network penetration test.
- `pnpm exec vitest run tests/tooling/deployment-runtime-contract.test.ts tests/tooling/development-startup-safety.test.ts tests/architecture/service-database-isolation.test.ts --testTimeout=30000`; 30/30 passed. The first concurrent run hit two default 5-second timeouts under CPU contention; the same suites passed sequentially with explicit 30-second timeouts.
- Normal development stack on existing infrastructure: Auth, Catalog, Payment, Media, Learning, and AI `/readyz=200`; Notification did not bind because its current database lacks `notification_broadcast_recipients`. Existing Auth `creator_invitation_outbox`, Payment `instructor_earnings.creator_path_id`, and Media `media_assets.companion_conversation_id` schema drift also logged background errors. No unrelated migrations were applied. Kafka/Kong/course-db were pre-existing containers; no second stack/database was created.
- Fixed route workload used 5 warmups + 30 requests per route, 700 ms pacing, same Development profile, no provider calls. User-approved replacement comparison baseline (no valid historical baseline) run `3aa0e7c1-a859-44a3-a7a7-f70fc577e1b8`; candidate run `61b500a7-fb2c-48c1-8934-626d4998d29a`. Failures/timeouts were 0 for every route.

| Route (ms; p50 / p95 / p99) | Baseline | Candidate | p50/p95 limit (+20%) | Result |
|---|---:|---:|---:|---|
| Capabilities GET | 108.55 / 167.21 / 206.22 | 90.35 / 145.93 / 481.60 | 130.26 / 200.65 | p50/p95 PASS; p99 descriptive outlier |
| Owner detail GET | 337.32 / 673.80 / 698.69 | 300.81 / 517.67 / 661.40 | 404.78 / 808.56 | p50/p95 PASS |
| Native preview | 389.21 / 579.65 / 615.44 | 252.41 / 513.72 / 609.51 | 467.05 / 695.58 | p50/p95 PASS |

- Fixed-workload performance subgate: **PASS** under D4's approved replacement-baseline rule. Candidate capabilities p99 was 481.60 ms versus 206.22 ms baseline; p99 is descriptive at 30 observations and is disclosed here, not accepted by percentile threshold. Broader WP4 remains **PARTIAL** pending full image network/internal-ingress, application stop/restart and remaining deployment qualification.
- Post-cleanup fixed-workload candidate rerun on 2026-11-11: `E2E_G1_PERF_PHASE=candidate` with the maintained spec, one worker, zero retries; exit 0, 1/1. Run `15f3ff21-8041-4881-a325-1307c8dcfc4b`, 5 warmups + 30 requests per route, failures/timeouts 0. Measured capabilities 97.65/117.53/140.48 ms, owner detail 300.63/353.47/369.50 ms, preview 281.60/318.50/379.78 ms (p50/p95/p99). All p50/p95 remain below the approved +20% limits against the recorded pre-change baseline; p99 remains descriptive.
- E2E cleanup follow-up: candidate roadmap `77f63268-f17a-46b4-84d0-67785c8b73a7` was archived and proposal `d63a350b-4f7d-42ed-baca-61faa2f25177` was cancelled; the runner reported `failures: []`.

#### WP5 — Independent review and gate disposition — 2026-11-11

Independent read-only review covered the current source diff, approved plan, Master Product Plan authority, ledger, evidence classes and A–G disposition. The final source-only follow-up found no Critical/P1/P2: stale-revision cleanup now records fixture IDs/states and retains the plan when task state is uncertain; quota workers are tracked, awaited, boundedly terminated, and prevent fixture cleanup if any child cannot be confirmed stopped. Reviewer did not run tests or mutate runtime. Per PO instruction, no tests/runtime were run after these cleanup-only source changes; the acceptance gate remains pending fresh relevant reruns against the final test harness.

- Fresh relevant rerun 1: `RUN_DATABASE_TESTS=true RUN_REDIS_TESTS=true RUN_PROCESS_TESTS=true node scripts/with-development-database.mjs --service ai -- pnpm --filter @lms/ai-service exec vitest run test/infrastructure/llm/gemini-quota.recovery.database.test.ts --testTimeout=30000`; exit 0, 5/5 on the read-only verified AI Development target `ep-red-resonance-a1s78pyx/neondb/public` and configured Development Upstash Redis.
- Fresh relevant rerun 2: `E2E_G1_MANUAL_DURING_AI_OUTAGE=true E2E_SKIP_SEED=true E2E_DISABLE_ARTIFACTS=true pnpm exec playwright test --config=tests/e2e/playwright.config.ts tests/e2e/roadmap/learning-companion.spec.ts --grep='G1 manual roadmap remains usable while the AI service is unavailable' --workers=1 --retries=0`; exit 0, 1/1 in a real browser with AI port 3007 stopped and Auth/Learning Development DB targets verified. The owner readback/archive path completed; task-owned roadmap `da4e8cf6-ac2f-418f-a3d5-d473250a21bd` cleanup reported no failures.
- Fresh relevant rerun 3: PowerShell set `E2E_G1_PERF_PHASE=candidate`, `E2E_SKIP_SEED=true`, and `E2E_DISABLE_ARTIFACTS=true`, then ran `pnpm exec playwright test --config=tests/e2e/playwright.config.ts tests/e2e/roadmap/learning-companion.spec.ts --grep='G1 fixed-workload baseline and candidate use the approved 5\+30 route sample' --workers=1 --retries=0`; exit 0, 1/1 on the verified Web/Kong/Learning Development path with provider calls 0. It completed all 5+30 samples on three routes, recovered/cancelled the turn-bound proposal and archived its plan, with cleanup failures `[]`.
- The initial candidate rerun stopped at login (`INVALID_CREDENTIALS`) before fixture creation. `node scripts/assert-development-env.mjs --service auth --connect` verified the Auth Development target; the authorized idempotent `pnpm dev:seed:accounts` exited 0 and synchronized stable development identities, after which rerun 3 passed. No production/shared credentials were changed.
- Final cleanup: both browser fixtures were archived and the fixed-workload proposal cancelled by owner lifecycle; cleanup failures `[]`. The test-runner `.last-run.json` created by this task was removed. Application ports 3000–3007 are no longer listening; pre-existing Kafka, Kong and Course DB containers remain running/healthy. Candidate image is retained for PO review. No task-owned script/artifact or unresolved fixture cleanup remains.

**Initial WP5 review status before current-diff follow-up: PASS (independent review and handoff evidence recorded).** This historical review gate does not waive any A–F criteria.
- Final `git diff --check HEAD` exited 0 (Git only reported configured LF-to-CRLF working-copy notices). No commit was created.
- Current-diff follow-ups found P2 cleanup gaps: process-test children could survive an assertion before their normal release/kill point, quota fixture cleanup initially did not resolve writes whose DB response was lost, stale-revision cleanup could stop before recording fixture state, and paired quota workers could outlive cleanup. The process test now waits for all worker outcomes and confirms termination before deleting rows/checkpoint/Redis; if a child cannot be confirmed stopped it logs fixture IDs/PIDs and retains those resources. Quota cleanup reads back exact request IDs, independently attempts row/checkpoint/Redis cleanup, and verifies the run marker under lock. The latest reviewer pass found no Critical/P1/P2 in the current diff. Per PO stop-testing instruction, the three-window process recovery suite was not rerun after its cleanup-only changes; recorded 3/3 predates those changes. The stale-revision browser acceptance passed before its cleanup-only change; that cleanup change was not rerun. WP5/G therefore remain pending fresh relevant reruns, not source findings.

### Acceptance gates A–G (execution disposition)

| Gate | Status | Evidence / remaining condition |
|---|---|---|
| A — CORE, eligibility, privacy | PARTIAL | Real browser Learning owner path, no-provider behavior, safe UI regression; unchanged-path and full privacy/role assertions reuse dated history. No new provider eligibility PASS. |
| B — PREPARED and remote owner | PARTIAL | Real owner DB + HTTP/BFF/Kong confirmation/replay/cancel/readback, concurrent confirmation, V5 before-activation/post-ACK recovery, V3 stale-plan-revision conflict and V6 stale-writer rejection pass. V2, remaining V3 cases and V6 outage/order/restart scenarios remain NOT VERIFIED; V7 synthetic UI passes but actual Owner-failure browser evidence remains pending. |
| C — central providers | PARTIAL | AI quota/Redis two-process continuity PASS. Live model eligibility is UNCONFIGURED; no live calls. Separate transcription direct-key capability remains outside this Agent Core scope. |
| D — ownership and cutover | BLOCKED | Five service-auth edges show current positive/original exposed generation negative. S1 ACL scope and S2 owner-authorized trust disposition are unresolved; intermediate S3 generation rejection not separately replayed. |
| E — deployment and reliability | PARTIAL | Candidate image build/run/readiness/SIGTERM, real Kafka consumer delivery of Owner reconciliation, and AI-outage manual path passed. Full image network/internal-ingress, current-app stop/restart, and remaining deployment qualification are NOT VERIFIED. |
| F — regression and performance | PARTIAL | Approved fixed-workload p50/p95 gate PASS; real native owner E2E, V3 stale-revision API/browser case, V5 process recovery, V6 stale-writer rejection and synthetic safe-UI browser regression passed. V2, remaining V3 cases, V6 outage/order/restart, actual Owner-failure browser path, and remaining changed-boundary rows remain NOT VERIFIED. |
| G — independent review | PENDING | Current source-only review found no Critical/P1/P2. The approved plan requires fresh relevant reruns after current cleanup-harness changes; PO directed tests to stop, so those reruns remain unverified. |

### Overall disposition

WP0 PASS; WP1 PARTIAL/blocked; WP2 PARTIAL; WP3 PARTIAL; WP4 PARTIAL; WP5 source review complete, fresh relevant reruns pending. G1 remains **PARTIAL — NOT CLOSED**. No migration/reset, production operation, external credential replacement, or commit was performed. Pending owner/provider decisions and V2/V6 outage/order/restart/remaining V3 cases remain unresolved; the stale-revision test made no provider calls. V5's 3/3 runtime qualification predates the cleanup-only test harness change and was not repeated. No tests/runtime were run after the PO stop-testing instruction; the final cleanup harness edits have source-review evidence only.

### Phase 2 Development evidence · 2026-11-21

**G1 PARTIAL.** Fresh Kong/startup safeguards passed 37/37. Compose route inventory included Auth/Learning public and protected routes. Gateway health, Auth gateway readiness and direct Auth readiness returned HTTP 200 after scoped restart. The authenticated Companion capabilities read passed Web/BFF → Kong → Learning → AI in SAFE_OFF, with guest HTTP 401 and matching API envelope. Signed AI → Course read verified current published fingerprint. These checks cover the executed health and read boundaries. Effective deployment isolation, complete A–G evidence and owner dispositions for S1/S2 and remaining S3 evidence are still open. Prior signed-edge and receipt evidence retains its original scope. [Phase 2 Execution Report](../../roadmap/NEXEDU-PHASE-2-EXECUTION-REPORT.md)

### Phase 2 final acceptance update · 2026-11-21

G1 remains **PARTIAL — NOT CLOSED**. The Phase 2 worker-runtime harness rerun does not change G1 gate evidence. S1 Redis ACL/network exposure, S2 Auth/Gateway trust disposition, S3 remaining signed intent/replay/expiry/rights proof, effective deployment isolation, and complete A–G closure still require their specific evidence and owner decisions. Independent review of the Phase 2 source delta found no material source/security regression; it does not substitute for those owner gates. See the [Phase 2 final acceptance report](../../roadmap/NEXEDU-PHASE-2-EXECUTION-REPORT.md#final-acceptance-checkpoint--2026-11-21).

### Phase 2 final completion cross-reference · 2026-11-21

G1 status remains **PARTIAL — NOT CLOSED**. The post-publication SQL Reader/Progress/Continue test and G2 F6 workload are Catalog/G2 evidence and do not close G1 S1–S3 or effective isolation. No credential, ACL, gateway trust, network, or security setting was changed. See the [current Phase 2 disposition](../../roadmap/NEXEDU-PHASE-2-EXECUTION-REPORT.md#final-completion-checkpoint--2026-11-21).

### Phase 2 Development MVP closure attempt · 2026-11-21

**G1 PARTIAL.** Auth now returns verified-email status on its current-account-validated bearer session response. Learning still checks identity, current role, verified Learner eligibility and signed account lookup with older Auth. Independent source review found no material security or compatibility issue. On the Development route, AI outage returned a truthful Companion 503 while native plan create/read/UI stayed available, and the existing foreign-plan guard returned 403 through Kong. S1–S3 and effective deployment isolation remain open. [Fresh Phase 2 evidence](../../roadmap/NEXEDU-PHASE-2-EXECUTION-REPORT.md#development-mvp-closure-attempt--2026-11-21)

Final incremental verification retains **G1 PARTIAL**. Auth now reads the account and requires the same user's non-revoked, unexpired signed session in one owner query when a session ID is present. Auth current-account/session suites 51/51 and the authenticated `SAFE_OFF` workload passed their executed assertions. Independent review found no material issue. Provider-backed acceptance and security owner dispositions remain outside this evidence. [Final scoped evidence](../../roadmap/NEXEDU-PHASE-2-EXECUTION-REPORT.md#final-bounded-development-mvp-verification--2026-11-21)

### Phase 2 Development MVP closure · 2026-11-21

**`PHASE 2 CLOSED — DEVELOPMENT MVP SCOPE`. G1 remains `PARTIAL`.** PO approved `STOP OPTIMIZATION — ACCEPT CURRENT MVP PERFORMANCE`. Closure relies on bounded Development runtime evidence and the fresh Auth, Learning, Web and source regression checks recorded in the report. Current account/role, owner isolation and bearer session checks retain their route-specific scope. S1–S3 owner dispositions, effective deployment isolation and complete G1 qualification stay in backlog until the owners can provide the required evidence on the intended topology. [Final closure and backlog](../../roadmap/NEXEDU-PHASE-2-EXECUTION-REPORT.md#final-development-mvp-closure--2026-11-21)

### Phase 2 Agent 1 functional restoration · 2026-11-21

**`PHASE 2 CLOSED — FUNCTIONAL DEVELOPMENT MVP`. G1 `PARTIAL`.** Guarded Gemini LIVE verified Companion SQL/PostgreSQL comparison and follow-up, with grounded citations and persisted reload. Operator clarification, SQL preview/edit/reload and exact Owner CREATE were verified on the existing Development stack. The original 503 retains `UNKNOWN / SENT` and its reservation. S1–S3 and effective deployment isolation retain their owner and evidence gates. [Functional acceptance evidence](../../roadmap/NEXEDU-PHASE-2-EXECUTION-REPORT.md#agent-1-functional-acceptance-checkpoint--2026-11-21)
