> **HISTORICAL / SUPERSEDED - consolidation 2026-11-02.** All CURRENT/authority/active/PASS labels in the preserved body describe dated checkpoints only, not current architecture, backlog or authorization. Read the [current entry](../../README.md) for the two Agent authorities. Preserve PO decisions, findings and evidence; G1 remains PARTIAL. No A0-A7 or G2-G6 implementation is authorized.

# Agent 1 — kiến trúc hiện tại và Chat-First Completion

> **CURRENT G1 — 30/10/2026:** topology/owner map tại §2 thay mô tả pre-cutover Learning-hosted runtime. Source đã tách AI Service/Neon/providers; [Final Review & Closure](../../../testing/G1-FINAL-REVIEW-CLOSURE-2026-10-30.md) ghi regression fixes, evidence và **G1 PARTIAL**. Các checkpoint Chat-First bên dưới giữ ngày/phạm vi ban đầu; không biến chúng thành post-cutover acceptance hoặc PO UAT PASS. Không mở Kafka AI jobs/G2–G6.

> Updated 2026-10-25: Operator resolves all eligible Skill Roadmaps from the current published Course Catalog. NEXEDU_OPERATOR_MANIFEST_IDS and fixed ID allowlists are retired. Search/read/preview and owner apply reload current snapshots; source fingerprints, confirmation and owner-write checks remain mandatory. Role Roadmaps retain their separate owner flow. Java/SQL/Python limits in old evidence are historical fixture restrictions. manifestVersion remains a persisted-task compatibility label, not Catalog authorization.

**Đối chiếu working tree ngày 2026-10-24, gồm source chưa commit sẵn có.** §§1–11 mô tả source contract hiện tại cùng acceptance còn mở; bounded Chat-First source đã được implement nhưng full live acceptance chưa complete. Tài liệu ghi rõ technical PASS, scripted evidence và live-runtime evidence theo từng lớp; không sửa lịch sử trong [Execution Ledger](WP00-EXECUTION-LEDGER.md). [Master](../../../roadmap/MASTER-PRODUCT-PLAN.md) giữ product authority; [Chat-First Completion Plan](IMPLEMENTATION-PLAN-AGENT-1.md) là plan active duy nhất. [Proposal20/10](TECHNICAL-ARCHITECTURE-proposal-2026-10-20.md) và ledger giữ nguyên lịch sử. Không suy acceptance/PASS từ thiết kế.

**Implemented / proposed:** tài liệu này tiếp tục mô tả Agent 1 hiện có; kiến trúc chatbot/grounding/session/context/ảnh và handoff về Agent 1 nằm tại [AI Learning Companion Roadmap](../companion/AI-LEARNING-COMPANION-ROADMAP.md). Companion Plan 1 đã triển khai foundation kỹ thuật và live core verification (PARTIAL); Plan 2–4 là proposal chưa triển khai, không thay contract hoặc acceptance dưới đây; “plan active duy nhất” ở trên chỉ phạm vi hoàn tất Agent 1.

## 1. IMPLEMENTED — chức năng và giới hạn

Learner đăng nhập nhập goal học công nghệ, review disclosure/consent; Agent tìm **1–3 whole public SKILL_BASED roadmaps trong published Catalog**, đọc scope, chuẩn bị native SKILLS preview rồi chờ exact confirm. Sau confirm, deterministic lane tạo một My Roadmap PRIVATE qua native owner và đọc receipt/proof/current state.

Clarification qua WAITING_INPUT; structured revision nhận title/skillRoadmapIds. Working tree bổ sung durable task messages, typed reply, same-task text revision, transcript projection và guarded recovery. UI dùng transcript/shared composer nhưng vẫn giữ optional manual title/Skill editor. URL/task lookup phục hồi task; không có conversation-history listing hay unlimited session.

Không tạo canonical Item/Skill bằng model text, không tự promote PREVIEW thành SUPPORTED. Whole Java Skill không đồng nghĩa chỉ phần fundamentals; native composition mới quyết định phần thực sự đưa vào plan. Ordering không là prerequisite/pedagogy guarantee.

ARCHIVE_CREATED_PLAN chỉ archive plan được source task của cùng owner tạo, với current-state preview/grant mới. Không generic undo, arbitrary archive/restore/delete, progress/notes mutation, CV/JD/private-history planning, web research, general tutoring/practice hoặc Agent2/MCP.

## 2. IMPLEMENTED — topology và ownership

**Web → same-origin Next BFF → Kong /learning → Learning façade → AI Service → Learning owner APIs.** AI sở hữu Companion/Operator orchestration, history/tasks, centralized providers/credentials và Neon riêng; shared Redis giữ atomic quota/admission. Course/Auth/context được đọc qua scoped owner HTTP APIs. Learning giữ native authorization/confirmation/fences/effects/receipts/readback. G1 dùng DB-backed runner; không Kafka AI queue/vector database mới.

| Thành phần | Source / trách nhiệm |
|---|---|
| Shared | [learning-operator.ts](../../../../packages/types/src/learning-operator.ts), [career-catalog-search.ts](../../../../packages/types/src/career-catalog-search.ts), [career-skill-composition.ts](../../../../packages/types/src/career-skill-composition.ts): strict DTO/decision union, search, whole-Skill composition. |
| Web | [Companion panel](../../../../apps/web-client/src/components/roadmap/personal/operator/learning-companion-panel.tsx), [Operator panel](../../../../apps/web-client/src/components/roadmap/personal/operator/learning-operator-panel.tsx), [state](../../../../apps/web-client/src/components/roadmap/personal/operator/learning-operator-state.ts): consent, history, lookup/poll/recovery, preview/correction/confirm/manual fallback. |
| BFF/Gateway | [Operator BFF](../../../../apps/web-client/src/lib/server/learning-operator-bff.ts), [Companion BFF](../../../../apps/web-client/src/lib/server/learning-companion-bff.ts), [Kong](../../../../kong.yml): existing public URLs, same-origin/JSON/body limits, identity, no-store. |
| Façade/native owner | [façade](../../../../services/learning-service/src/agent-facade/agent-facade.controller.ts), [owner](../../../../services/learning-service/src/agent-owner/agent-owner.service.ts), [active-account guard](../../../../services/learning-service/src/auth/active-account.guard.ts): active verified learner, owner admission/confirmation, epoch fencing and atomic business effect/receipt. |
| AI runtime | [Companion](../../../../services/ai-service/src/learning-companion/companion.service.ts), [task service](../../../../services/ai-service/src/learning-operator/operator-task.service.ts), [runner](../../../../services/ai-service/src/learning-operator/operator-runner.service.ts): AI-owned state, generation fencing, bounded DB pump. |
| Tools/remote owner | [tools](../../../../services/ai-service/src/learning-operator/operator-tools.ts), [owner client](../../../../services/ai-service/src/owner/remote-owner.client.ts), [remote write boundary](../../../../services/ai-service/src/learning-operator/remote-operator-write.boundary.ts): HTTP prepare/execute/receipt/readback; no foreign SQL. |
| Policy/providers/quota | [policy](../../../../services/ai-service/src/ai/ai-policy.ts), [registry](../../../../services/ai-service/src/ai/provider-registry.ts), [capability journal](../../../../services/ai-service/src/ai/ai-capability.service.ts), [Redis quota](../../../../services/ai-service/src/ai/gemini-quota.store.ts): approved central dispatch, actor/task budgets, COUNT_TOKENS/GENERATE accounting, UNKNOWN and expiry. |
| Native owner | [write boundary](../../../../services/learning-service/src/learning-operator/operator-write-boundary.ts), [owner service](../../../../services/learning-service/src/roadmap/personal-roadmap.service.ts), [preparation](../../../../services/learning-service/src/roadmap/personal-roadmap-skills.ts), [command transaction](../../../../services/learning-service/src/roadmap/personal-roadmap-command.ts). |
| Persistence | [AI schema](../../../../services/ai-service/prisma/schema.prisma): tasks/conversations/provider journal/runtime authority on separate Neon. [Learning schema](../../../../services/learning-service/prisma/schema.prisma): PersonalRoadmap/native receipts + AgentOwnerTaskFence/AgentOwnerCommand. Historic Learning AI tables/source are retained, not active writers. |

ADR-001/002 giữ database/service ownership; ADR-003 không bắt Kafka cho CRUD này. ADR-006–011 bảo vệ published versions, pinning/evidence, grading, certificates/media, payment/OAuth. ADR-014/015 giữ deterministic knowledge/retrieval; roadmap self-report không là mastery. ADR-018 giữ AI proposal/explicit apply principle, không cấp quyền Creator cho Operator. Xem [Master authority map](../../../roadmap/MASTER-PRODUCT-PLAN.md) theo phạm vi; không cần nạp mọi ADR cho fix hẹp.

## 3. IMPLEMENTED — tools, catalog, context và clarification

Model chọn search_skills/read_skill/read_item/preview_skills hoặc Gemini functions ask_user/present_candidate/reply_to_user/stop_operator map về validated shared decisions. Reply text có schema bound; functionCallingConfig.mode=ANY vẫn yêu cầu một validated function output. Đây là app contract, không bằng chứng Gemini không hỗ trợ hội thoại.

For a fresh initial OPERATOR task only, after consent/freshness checks, a finite normalized greeting/capability allowlist returns bounded server copy with zero provider dispatch/reservation and moves the task to WAITING_INPUT. It is not a short-text rule: nonmatching inputs, including short/mixed Go/R/AWS goals, continue through the normal Gemini path. A scripted DB scenario verified zero dispatch for the greeting, then SQL continuation in the same task and one native create after explicit confirmation (1 PASS / 8 SKIP; not live Gemini evidence).

Tools chỉ read/prepare trong published Catalog, observed Skill/Item/source refs và source fingerprint hiện hành. Preview reuse owner.prepareSkillsCreate; model present chỉ candidate có thật và reasonClaims trỏ observed refs/locators. Sau `preview_skills` thành công với status `data` và candidate/context đã validate, runner persist observation, gọi existing `present()` với candidateId và `reasonClaims: []`, rồi vào WAITING_CONFIRMATION. Legacy `present_candidate` decision contract vẫn được hỗ trợ. Không raw URL/fetch/SQL/save tool, arbitrary actor/document/command ID hoặc quyền publish.

Catalog path: [Course client](../../../../services/learning-service/src/roadmap/course-roadmap-client.ts) lấy owner internal snapshot → publicRoadmapDataset → searchCareerCatalog(published Skill roadmaps,includeItems=false) → publicSkill validation. Search exact/prefix/includes/registry aliases/common-term extraction và scope/description; không thể kết luận mọi query tiếng Việt dài đều fail.

**Catalog scope:** Java, SQL and Python are development examples. All eligible published Skill Roadmaps are discovered through Course, including Rust. PREVIEW/SUPPORTED are coverage states within the published snapshot; draft catalog content is excluded by the Course owner. Candidate content is validated by native owner preparation.

Checkpoint chứa trusted candidates/source context, observations, pending question, retry/repetition, consumedMessageId, compact currentProposal và project/model metadata. Runner derives up to 8 discovered Skills from current observed candidates, each `{roadmapId,title,scopeRead}`, validated against the current published Catalog by native read/preview tools; the safe summary goes through the provider compactor. Provider also receives latest up to 16 messages, up to 3 paired Q/A turns, last 2 observations and proposal title/roadmap IDs; backend keeps full sources/candidates for validation. No long-term memory/private-history access.

Clarification WAITING_INPUT and WAITING_CONFIRMATION accept bounded text via messages route; legacy /input and structured /proposal remain compatible. Runner uses consumedMessageId and latest message; task service rejects stale DRAFT and queues same task while preserving compact currentProposal. Provider instructions reuse successful search facts, avoid repeating identical successful searches, and read each selected Skill whose `scopeRead` is false before preview; if preview reports unread scope, read scope before retry. No activeTurnId/sequence or intentNotes schema. Source implementation does not prove live clarification/revision quality; historical G037 false refusal stays in audit baseline.

## 4. IMPLEMENTED — state, confirm và consistency

Task: QUEUED → RUNNING → WAITING_INPUT/WAITING_CONFIRMATION → APPLY_QUEUED → VERIFYING → COMPLETED; terminal khác PARTIAL/FAILED/CANCELLED/EXPIRED. Operation: DRAFT/CONFIRMED/APPLYING/COMMITTED/UNKNOWN/REJECTED/REVOKED. Status không tự chứng minh owner effect.

1. prepareSkillsCreate dựng frozen recipe/projection và source/effective/document/init-state hashes bằng native composition/validators.
2. present lưu proposal, chưa tạo PersonalRoadmap. Correction reject old draft, prepare mới; grant cũ không áp dụng được với new revision.
3. confirm chỉ operation/revision/hash binding, không arbitrary document; actor/owner/account/consent/profile/source/TTL/CAS/fences vẫn được kiểm.
4. WriteBoundary.execute qua runPersonalCommand: receipt lookup/replay, grant/fence authorization, native mutation + owner receipt + Operator proof trong cùng **Serializable transaction**. Proof callback fail rollback cả effect/receipt.
5. Restart resolve durable committed proof trước new model/source action; lost ACK không mint command mới; same owner/command/payload replay cùng plan.
6. Readback phân biệt COMPLETE, APPLIED_THEN_CHANGED, APPLIED_THEN_LEARNING_CHANGED, APPLIED_UNVERIFIED, UNKNOWN, INTEGRITY_FAILURE. Document revision khác progress epoch; shared learning state không bị reset hoặc tính thành create effect.
7. Cancel trước commit revoke/fence; sau commit báo truth đã áp dụng, không undo. Archive cần current-state preview/confirm mới.

Không distributed transaction với Course/Auth; remote freshness/account checks và local commit fences là các lớp khác nhau. Không claim khóa được external owner changes trong local transaction.

## 5. IMPLEMENTED - shared Gemini roles, explicit project selection

Current authority is Learning's `src/ai/ai-policy.ts`: Primary 3.5 Flash-Lite for Companion, Career exact-span extraction and descriptive metadata; Advanced 3.8 Flash for Operator; Lightweight 3.1 Flash-Lite for title-only metadata normalization. All three use their shared feature prompts/context regardless of project. Career keeps strict native source-span validation and provides redacted deterministic span hints to avoid model arithmetic; invalid output still falls back to native extraction.

Projects JSON contains identities/key ENV names/eligibility flags and optional lower quota overrides. Google project numbers and local aliases are accepted. A supplied API key never proves Free Tier, rights or quota. Only enabled/verified/authorized/freeTier projects qualify, duplicate identities/key references/fingerprints fail closed, and keys never enter public responses or checkpoints. PO confirmed both projects' AI Studio limits on 2026-10-25: Lite models 15 RPM/250K TPM/500 RPD, Advanced 5 RPM/250K TPM/20 RPD. These provider quotas are separate from internal request/task/budget/retention bounds.

Dispatch chooses one model and one project before any provider request. Operator respects a stored project affinity; Companion retains explicit project selection but is pinned to Primary (model ENV is retired); otherwise the first eligible project is used. Quota denial, unavailable model, count failure or provider failure never rotates to another project/model. Historical fallback-chain profiles below and in frozen evidence no longer describe the current runtime.

Response bodies retain bounded abort-aware reads. Count failures remain NOT_SENT; ambiguous generation failures stay UNKNOWN, hold their reservation and cannot authorize retry/replacement dispatch. Cooldowns are best-effort for future independent requests and do not extend an uncertain request's deadline. Existing consent, GENERAL-only, native owner confirmation, source-use, receipt and retention boundaries remain mandatory. Practice Coach has no approved private-submission provider-consent contract, so its ordinary runtime path stays deterministic and no longer reads a Gemini key directly.

Gemini runtime now injects `RedisGeminiQuotaStore` through the existing `@lms/cache` capability. Before each `generateContent`, it atomically reserves counted input plus configured max output for that project/model against minute RPM/TPM and Pacific-day RPD windows. Reservations remain until their window TTL expires; Redis does not refund ambiguous or failed calls. A persisted cooldown is bounded to five minutes. Redis missing or unavailable fails closed before generation. The process-local Map is only local bookkeeping, not the cross-process capacity authority. Redis initializes only when the Gemini Operator route is enabled; unrelated Learning APIs continue if initialization fails. No new quota policy, external dependency, database, service, or budget increase was added; Learning reuses the existing @lms/cache workspace package.

WP02 restart evidence is **TECHNICAL PASS**: the reported suite used real Redis and two separate Node provider processes; the second process was denied before generation. Its provider transport was mocked, so it does not establish live Gemini quota headroom, provider response behavior, or live multi-project failover. The conservative Redis reservation is the cross-process capacity guard; it is not a journal of actual provider usage or a refund/settlement mechanism.

Google mô tả quota theo project, TPM input, RPD midnight Pacific; active limits tùy account. [Official rate limits](https://ai.google.dev/gemini-api/docs/rate-limits), đối chiếu2026-10-23. Không suy quota mới từ nhiều keys cùng project.

Money budget Learning dùng integer micro-USD, UTC financial day và task/actor/global/eval scopes, giữ UNKNOWN reserve. Source có attemptSettled guard/dừng non-SETTLED và reserveAttempt chặn task có UNKNOWN: A1 đã implemented, cần regression theo delta.

Runner currently applies min(15_000ms, remaining task time) across each decision; Gemini countTokens/generation body reads and quota reservation share that decision deadline. On ambiguous post-dispatch timeout/network failures, preserve UNKNOWN and the full reservation; detached best-effort cooldown persistence cannot extend the deadline. Keep the existing 8 decisions / 12 tools / 120s active-task limits; USD0 pricing does not increase provider request/token allowance. Process restart persistence has technical probe evidence; live Gemini behavior, account headroom, and browser/failover acceptance remain open under WP07.

Groq adapter còn source lịch sử; không là tuning/benchmark target của plan này.

## 6. IMPLEMENTED — API, UI, privacy và recovery

Learning prefix /learning/api/learning-operator qua Kong; Web BFF /api/learning-operator.

| Method/path sau prefix | Contract |
|---|---|
| GET /capabilities | Flags/profile/terms/disclosure/compatibility versions/bounds; không raw key/policy secrets. |
| POST /tasks | UUID requestId, kind, goal/sourceTaskId, consent;202 task locator. |
| GET /tasks?requestId=…; GET /tasks/:taskId | Owner lookup/read/resume view; **không list conversations**. |
| POST /tasks/:taskId/messages, /recover | Bounded strict input, requestId, expectedTaskRevision; messages admit same-task chat, recover computes safe action server-side;202. |
| POST /tasks/:taskId/input, /proposal, /confirm, /cancel | Legacy strict inputs plus exact request/revision/hash confirmation;202. |

ApiResponse success/code/message/data/trace_id giữ nguyên; numeric code theo HTTP, business reason trong data.reason. Kong inject identity; service learner/active account/owner checks không dùng body/model actor. BFF same-origin,16KiB body, private no-store; same request/hash mismatch reject, foreign task không leak.

Before settling a dispatched provider attempt as unknown, the runner logs only taskId, provider error code, HTTP status, phase and notDispatched; it does not log prompt/messages, provider payload or raw error body. This diagnostic logging has a regression check.

UI dùng components/tokens, server transcript, shared composer state, readonly graph/preview, optional manual title/Skill editor and manual link; confirm disabled nếu capability/catalog/hash/state không đủ. Pending command/body memory dùng lại requestId khi retry trong page. Outcome dựa readback, không provider200.

Storage browser chỉ actor-scoped task/request UUID hints; identity change abort/clear. Goal/message được bounded/masked nhưng regex không là privacy approval. Fixture hash lane không authorize arbitrary private-input dispatch. Consent remains explicit before first dispatch and covers follow-up messages.

Refresh loads the bounded server transcript/proposal from the task. GET does not restart terminal preparation; POST recover separates safe UNAVAILABLE requeue from owner-effect readback. Unknown without sufficient receipt/proof remains unresolved and is not retried. Browser still stores locator/request IDs, not pending message body across a full reload.

## 7. IMPLEMENTED — config, retention và evidence limits

Normal runtime uses existing Web/Kong/services and development databases. Operator uses the current published Course Catalog; there is no roadmap ID configuration. Provider/apply still require explicit runtime approvals, actor authorization, current consent and target guards. See [Learning ENV example](../../../../services/learning-service/.env.example). Deterministic fixture data stays in tests.

Approved bounded fixture profile:1Learning replica/2slots/1live task mỗi actor/20live total;8decisions/12tools/120s active; live24h/payload7d/metadata30d. Cleanup hoạt động feature-off; unresolved attempts/ops và owner receipts có safeguards/lifecycle riêng, không xóa progress.

Feature off không rollback committed effect; dừng admission/provider/pump, fence/revoke pending, giữ status/readback/manual. Không drop/reset để rollback.

Historical ledger A1–A4/B1 results remain unchanged. Latest reported technical evidence is listed in the plan; it does not yet establish Gemini Live browser acceptance or actual provider-failover under a second project. Full qualification/capacity/migration provenance/Career holdout limits remain in the plan; human evidence is **HUMAN VALIDATION PENDING** under [ADR-016](../../../decisions/ADR-016-engineering-evaluation-phase-19.md).

<a id="8-proposed-chat-first-contracts"></a>

## 8. IMPLEMENTED — Chat-First message/API contract

Source is implemented in the working tree; this section describes current bounds, not final live acceptance.

| Contract | Current behavior |
|---|---|
| Task payload | Initial goal remains in the existing task payload. Follow-up messages use { id, role, text, createdAt }; the user request UUID is the message ID and the server supplies createdAt. No transcript table or migration. |
| TaskView | Projects the initial goal first, then stored messages. Older tasks without messages use available legacy Q/A/question data; the first accepted follow-up seeds that available clarification history before appending the new message. No fabricated user answer. API returns bounded history and current proposal. |
| POST tasks/:taskId/messages | requestId, expectedTaskRevision and text 1–4000. Strict BFF/schema, owner checks, masked persistence, request/hash idempotency and task revision lock. Accepted only while WAITING_INPUT or WAITING_CONFIRMATION. |
| Transcript bounds | Only `payload.messages` is capped by `Buffer.byteLength(JSON.stringify(messages)) <= 8,000`; the initial goal remains separate in `payload.goal` (max 4,000 chars) and TaskView projects it first, so the bound is not on the entire visible transcript. Learner messages max 4,000 chars; assistant reply max 1,000 chars. Current admission reserves 3,200 serialized bytes for an assistant reply under the source comment's ≤1,000 UTF-16-unit assumption. Provider receives at most the latest 16 messages. The old 16-turn/32KiB contract was not implemented. |
| POST tasks/:taskId/recover | requestId + expectedTaskRevision only. Service chooses safe resume or owner-effect readback; client cannot submit an action that grants provider or write authority. |
| Confirm | Existing operationId, proposalRevision, recipeHash and effectiveHash binding. Only the exact proposal action applies the owner write. |

A new message during WAITING_CONFIRMATION rejects the old DRAFT, clears its active pointer and queues the same task. The compact prior proposal remains in checkpoint currentProposal as title + skillRoadmapIds so the provider can revise it. RUNNING/APPLY_QUEUED/VERIFYING reject a new message. Existing /input and /proposal routes remain for compatibility/manual editing.

## 9. IMPLEMENTED — Conversation context, revision and budget

The runner records consumedMessageId and uses the newest stored user message. This status/revision gate admits one message while the task is waiting, so a separate activeTurnId or sequence framework is not present. Provider projection includes the reviewed goal, up to 16 latest messages, up to 3 paired Q/A turns, last 2 observations, compact currentProposal and up to 8 derived Skills `{roadmapId,title,scopeRead}` from observed published Catalog candidates. The compactor carries these summaries into the model request; it does not add a stored schema or alter task/token limits. Before dispatch, the reviewed goal, stored/legacy conversation and current proposal title are masked. Structured title/Skill corrections are consumed after the replacement proposal is persisted, preventing their replay on later chat. Backend still validates candidates and source freshness; model context does not gain write authority.

The shared decision union supports typed reply text up to 1000 characters, ask up to 500 and present for an observed candidate. Gemini adapter remains function-call-only; arbitrary provider prose is not interpreted as a command. intentNotes, semantic preference memory and full effectiveIntent are not implemented and are not acceptance prerequisites for this bounded slice.

Limits remain 8 decisions, 12 tools, 120 seconds active per task and 15 seconds per decision, shared across message revisions. Waiting for user input does not consume active time; wall TTL remains. Runner currently clamps each decision to min(15 seconds, remaining task time). Do not reset counters or raise budgets for chat. WP02 Redis restart reservation has technical PASS evidence; live provider acceptance remains in WP07. See [Plan WP02](IMPLEMENTATION-PLAN-AGENT-1.md).

## 10. IMPLEMENTED — Recovery and consistency

- Safe preparation resume is limited to PARTIAL / UNAVAILABLE with current policy, manifest, profile and consent; nonexpired task/working TTL; remaining decisions/tools/time; no PENDING/UNKNOWN usage attempt; and no other uncertain owner write. It requeues the same task and preserves counters/expiry.
- An operation in UNKNOWN/APPLYING/COMMITTED is checked against the same owner effect, receipt and readback. Verified completion updates truthful task state. Missing/unavailable proof remains UNKNOWN/PARTIAL with an assistant message that says it did not retry or create a replacement.
- Request controls remain idempotent by requestId/hash and expected revision. Exact confirmation is still required. GET reads current task/readback and does not dispatch, apply, requeue or extend TTL.
- Owner-effect uncertainty continues to block a replacement Operator create for that actor. Provider usage UNKNOWN does not become an automatic refund or same-task retry.
- Full transient/browser fault acceptance is still pending under WP07. No source or unit test alone proves actual live owner recovery.

## 11. IMPLEMENTED — Learner UI and acceptance status

The panel renders server messages as learner/assistant bubbles, shares composer state between initial goal and follow-up, retains explicit consent, and shows the native proposal card with exact-confirm control. The optional title/Skill editor and existing manual My Roadmap path remain. Recovery CTA follows server-provided status helpers; no model tool or chat text can confirm.

Synthetic Playwright clarification and recovery each passed. A broad `.gitignore` rule hid the `tasks/` segment from Turbopack route discovery; the anchored route layout fix exposes all six nested POST controls. After normal cache clean, malformed-ID requests return JSON 400 before auth, and route discovery persisted across two page reloads.

The earlier full browser attempt reported 3 PASS / 8 FAIL: the first SQL request dispatched Gemini then ended PARTIAL/UNKNOWN before any tool call (0 tools) and remains untouched; a second Gemini 3.5/project-a task reached WAITING_CONFIRMATION but the cancel route returned 404, and only that known task was canceled through the service; remaining cases hit the one-actor 429 cap. Subsequent traces found search/scope-read planning loops despite roadmapId projection. Bounded derived-Skill context and read-before-preview instructions enabled one SQL/Python preview-to-refresh-to-cancel pass (36.2s). Java greeting/search/initial preview passed before auto-present, but title-only revisions reached NO_PROGRESS at the 8-decision cap. The runner now persists validated preview_skills, calls present() with candidateId and reasonClaims: [], then waits for confirmation; legacy present_candidate remains.
The original 11-case normal-runtime browser run finished 7 PASS / 4 FAIL in 8.2 minutes; preserve it as the initial full-run outcome. All 13 baseline journeys later passed across full and focused runs, and L06 SQL source explanation passed in 30s: 14 distinct browser journey passes across runs, not a full15 green batch. Stable-Web native-preservation/accessibility and poll-backoff each passed in 1.1 minutes. L07 public Rust is PREVIEW but excluded from support; two observations for the frozen Rust goal returned NO_MATCHING before model decision. The Operator-only data-driven whole-public-title fallback is implemented with 27 targeted unit tests and build PASS, without global registry expansion; final browser validation after the fix was not run and is deferred. L10 live failover was attempted with the verified existing profile: route enabled, one configured project, 3.5/3.1/3.8 model chain and key readiness. Test-mode preflight dispatched zero; development-mode run connected Redis, primary countTokens returned 503, then real backup generateContent timed out at 15s. Task remains UNKNOWN, reservation held, no same-call fallback/retry; follow-up is deferred. Latest seven-file Learning service suite: 136 PASS / 2 SKIP; Learning build and Web TypeScript/lint/14 unit tests PASS. WP07 remains PARTIAL; preserve the first UNKNOWN without inferring its provider cause.

Capabilities no longer returns a roadmap allowlist. Catalog publication determines available Skill Roadmaps, while native preparation validates content suitability. Historical Java/SQL/Python profiles are not current runtime configuration. Human usefulness/effectiveness and full Agent 1 qualification remain separate; **HUMAN VALIDATION PENDING**.
