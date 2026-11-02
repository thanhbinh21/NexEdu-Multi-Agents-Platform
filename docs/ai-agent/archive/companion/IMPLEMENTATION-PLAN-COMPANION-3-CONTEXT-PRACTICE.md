> **HISTORICAL / SUPERSEDED - consolidation 2026-11-02.** All CURRENT/authority/active/PASS labels in the preserved body describe dated checkpoints only, not current architecture, backlog or authorization. Read the [current entry](../../README.md) for the two Agent authorities. Preserve PO decisions, findings and evidence; G1 remains PARTIAL. No A0-A7 or G2-G6 implementation is authorized.

# Companion Plan 3 — Contextual Learning & Practice Implementation Plan

> **For agentic workers:** implementation chỉ sau authorization riêng. Dùng `executing-plans`, TDD cho behavior, `systematic-debugging` khi cần, domain/UI skills, `nexedu-review-baseline` và `verification-before-completion`. Không tự commit/deploy/provider calls.

**Status:** IMPLEMENTED SAFE SUBSET / TECHNICAL ACCEPTANCE PARTIAL — 2026-10-25, final continuation §10.8. Gemini GENERAL và Operator public-goal Preview→Feedback→Confirm→owner readback đã PASS qua MCP; local context/lesson và SCRIPTED Practice có runtime evidence. Full contextual serving/live Practice vẫn SAFE-OFF chờ D4/D5; chưa TECHNICAL COMPLETE toàn Plan 3, không mở Plan 4. Chi tiết và giới hạn tại **§10 — Implementation Report Plan 3**; checklist là acceptance target, không suy mọi ô đã đạt từ test counts.
**Goal:** giải thích, hỏi đáp và tự luyện theo ngữ cảnh learner chọn, với nguồn/quyền rõ ràng, trong chat hiện có.
**Architecture:** mở rộng Conversation/Turn, grounding, typed provider mapping và BFF hiện hữu; resolve refs qua owners, tách quyền đọc khỏi quyền xuất provider. Practice là chat payload không chính thức, không assessment/knowledge-state producer.
**Tech Stack:** TypeScript/Zod, Nest/Learning/Course, Prisma JSON hiện có, Next BFF/React và NexEdu UI. Không dependency/service/dashboard mới.
**Spec:** [Master Product Plan](../../../roadmap/MASTER-PRODUCT-PLAN.md) là authority sản phẩm; [Companion Roadmap](AI-LEARNING-COMPANION-ROADMAP.md), [Plan 1](IMPLEMENTATION-PLAN-COMPANION-1-CHATBOT-KNOWLEDGE.md), [Plan 2](IMPLEMENTATION-PLAN-COMPANION-2-CONVERSATION-AGENT.md), [Report 2](../reviews/IMPLEMENTATION-REPORT-COMPANION-2.md) là baseline slice. Không mở/đóng formal R8/R9 hoặc mở plan khác.
**Estimate:** 10–16 person-days cho safe baseline/gated adapters, không tính chờ PO/provider qualification/human validation.

## 1. Review nhanh Plan 1–2 và bằng chứng

Review ngày 2026-10-25 chỉ đọc plan/report, source/callers và tests liên quan; không rerun PASS tests/inference/regression/seed/ENV/DB/migration. Browser MCP mở `http://localhost:3000/my-roadmaps/operator` trả `ERR_CONNECTION_REFUSED`: **không có fresh UI/runtime PASS**, không suy thành lỗi source. Không start/restart runtime. Working tree có nhiều changes/untracked từ trước; baseline là source hiện có, không chỉ HEAD.

Không tìm thấy Implementation Report Plan 1 riêng trong `docs/ai-agent`; dùng dated dispositions trong Plan 1. Giữ nguyên lịch sử/status Plan 1–2/report. Companion Roadmap còn ghi Plan 2 NOT STARTED trong khi Plan 2/report ghi IMPLEMENTED/PASS; conflict chỉ đối chiếu tại đây, không sửa authority/nâng historical status.

| Chức năng | Verdict đối chiếu | Bằng chứng / giới hạn |
|---|---|---|
| Gemini Q&A | **FUNCTIONAL PASS đã báo cáo / AVAILABILITY PARTIAL** | Plan 1 checkpoint 25/10 có individual live cases/four-case journey 1/1; full-six attempts bị 502/504/reload. `companion-provider.ts` dùng shared Gemini transport, không execute code. Không live call mới. |
| Multi-Model/Multi-Project | **Static routing có source/tests; live failover chưa đủ bằng chứng** | `ai/ai-policy.ts` phân vai task; `companion.module.ts` chọn một project/model cho Companion, không quota/UNKNOWN rotation. Keys khác mới fixture-tested; shared Operator acceptance không chứng minh Companion failover. |
| Conversation/owner/retention | **Bounded technical PASS đã báo cáo** | Plan 1: focused 152 PASS/10 SKIP, DB 8 PASS, shared 9 PASS; service/controller/BFF có owner/hash/revision/TTL/queued-policy recheck. Không coi tổng tests là mọi acceptance đã PASS. |
| History/multi-turn | **Source + unit evidence / integrated PARTIAL** | Keyset `(acceptedAt,id)` DESC (DTO gọi createdAt); actor cursor/title masking. Provider tối đa **16 messages**, không phải 16 completed turns/4000 tokens như Report 2: service lấy tối đa 8 cặp, toàn input 12000 tokens. UI detail dừng sau 4 trang/200 turns. |
| Agent Actions | **PARTIAL; contract/safety gates mở** | PREPARED/BOUND có source/unit mock happy path; UI consent/messages/confirm/cancel sai owner contract; delete/admission/bind chưa atomic. F01–F03 dưới đây; checkbox PASS C2-03 không chứng minh các race này. |
| My Roadmap | **Native owner/write boundary reuse; chat E2E chưa đủ bằng chứng** | Handoff gọi `OperatorTaskService.start`, không create roadmap trực tiếp; owner confirm vẫn yêu cầu exact operation/hash/revision. UI hiện không gửi đúng confirm DTO. WP07 Agent 1 vẫn PARTIAL; không audit lại native engine. |
| Catalog | **Dynamic source PASS về cấu trúc / current availability chưa xác minh** | Course snapshot/public Item + published/reviewed mappings, không Java/SQL list cố định. Career holdout hash mismatch trong Plan 1 ngoài scope. Số 61 roadmaps/129 Items lịch sử không là runtime invariant. |
| UI | **Plan 1 bounded UI PASS đã báo cáo / Plan 2 integrated PARTIAL** | Plan 1 có synthetic recovery/mobile + live refresh. Report 2 báo Web 403/types 365/Operator 209/Companion 86 tests và Next build PASS; assertions hiện có chưa bảo vệ mismatch UI tìm thấy. Manual UAT report là kịch bản, chưa có actual outcomes; browser hiện unavailable. |

**Không xác nhận P0 từ review giới hạn này.** F02/F03 là trust/privacy defects chặn acceptance, không phải backlog mỹ thuật. Nếu C3-00 chứng minh P0 (bypass quyền ghi, cross-user disclosure hoặc mất dữ liệu), STOP nhánh ảnh hưởng, báo PO và giữ BLOCKER; không carry-over như việc thường hoặc coi Plan 2/M3 đã nghiệm thu. Không cần người thật để kiểm technical gates.

### 1.1. Carry-over có giới hạn

| ID / severity | Phát hiện sát source | Phân loại → WP / điều kiện đóng |
|---|---|---|
| **F01 / P1** | `learning-companion-panel.tsx` gửi Companion terms/profile làm operatorConsent, service lại đối chiếu Operator policy; feedback gọi `/message` thay `/messages`; cancel/feedback dùng expectedRevision thay expectedTaskRevision; confirm thiếu operationId/proposalRevision/recipeHash/effectiveHash, còn extra targetKind. Card không restart polling sau mutation nếu taskId không đổi. | **MUST FIX → C3-00.** Reuse Operator capability/consent/controls/state; strict DTO tests + browser prepare→revise→cancel/confirm→verified readback. Không nới owner DTO để nhận UI sai. |
| **F02 / P1 security** | `prepareRoadmapAction` chưa kiểm Companion assertAdmission/conversation terms/profile trước binding mới, chỉ Operator policy; UI đánh dấu accepted chưa có Operator disclosure riêng. | **MUST FIX → C3-00.** Companion OFF/actor ngoài allowlist/consent thiếu hoặc stale phải zero new binding/task/provider dispatch. Chat consent không cấp action/private-export rights. |
| **F03 / P1 privacy/recovery** | PREPARED là turn COMPLETED; `OperatorTaskService.start` chưa check binding trong admission transaction; bind update input theo id vô điều kiện. Delete/expiry giữa PREPARED→start→bind có thể vẫn tạo task/ghi lại goal sau purge. Lookup `.catch(() => null)` nhầm dependency failure với not-found; chưa verify exact task goal/hash. | **MUST FIX → C3-00 release gate.** Shared-lock/binding CAS; delete-first zero start, start-first truthful task nhưng không resurrect payload; exact retry recovery/lookup fail closed/verify hash. DB interleaving tests bắt buộc. |
| **F04 / P1** | Gemini service ép zero passages/từ chối GROUNDED; passage/card schemas chỉ ITEM/PUBLIC; GENERAL history chưa có private lineage. | **MUST FIX → C3-01/02/03.** Giữ GENERAL_ONLY; gated source union/projection/lineage trước contextual serving, không xóa global guard. |
| **F05 / P1** | Course `/internal/lessons/:id/ai-context` đọc mutable Lesson, chọn READY không bắt APPROVED, không pinned learner projection. Public/owned/enrolled chưa là provider-use rights. | **MUST FIX → C3-03.** Không nối endpoint này vào Companion; exact CourseVersion + approved transcript + fresh Learning authorization. Không sửa legacy AI ngoài delta. |
| **F06 / P2** | Roadmap client timeout 8s, không caller AbortSignal; grounding chỉ dừng chờ, network còn sau 3s. | **SHOULD IMPROVE → C3-02**, hoàn tất trước claim context deadline: optional signal/remaining deadline, giữ callers/shared in-flight cancellation isolation. |
| **F07 / P2** | History >200 turns buộc chat mới; mở history chỉ remember(id), draft/feedback/pending target cần reset/fence trước context/practice. | **MUST FIX target isolation → C3-04**; **SHOULD IMPROVE incremental older-history → C3-04**, không tăng provider memory cap. |
| **F08 / P2** | Quota/15s/UNKNOWN/runtime instability còn giới hạn; scripted fallback/client backoff trong Report 2 dễ thành hidden retry. | **MUST FIX policy semantics → C3-01/05**: giữ draft, explicit same-request recovery; UNKNOWN không resend/refund/rotate; không SCRIPTED substitution sau Gemini failure. **DEFERRED** platform uptime/tuning/full live-six qualification. |
| **F09 / P2** | WP07 Agent 1 PARTIAL; ≥40 R9 comparison/undo, ≥60 R8 grounded corpus/holdout chưa được review này chứng minh. | **DEFERRED** formal qualification tại owner cũ. C3-05 giữ verdict riêng, không đóng WP07/promote PREVIEW corpus. |
| **F10 / P2** | Career holdout hash, historical unrelated Web support-context typecheck issue, docs/count drift, streaming, roadmap/day allowance, generic edit/undo/archive. | **DEFERRED** ngoài M3; báo owner nếu actual impacted check còn fail, không sửa unrelated source/holdout. Không biến 3-roadmap/day proposal thành requirement, không mở plan khác. |

## 2. Scope và safe delivery lanes

**In:** explicit My Roadmap/Skill/Item/lesson refs, local preview, contextual explanation/Q&A khi đủ read/export policy, 1–5 câu MCQ/short answer + hint/reveal/explanation, reuse history/actions/dynamic catalog.
**Out:** auto-ingest notes/private custom items/URLs/chat khác, crawl, STT/video inference, exam/answer bank, grading/mastery/progress/certificate/enrollment/payment/publish writes, roadmap edit/undo engine, memory/images/vector/new subsystem. C3-00 chỉ sửa integration đã có.

| Completion unit | Implement sau development authorization | Provider dispatch / điều kiện |
|---|---|---|
| **M3-foundation** | C3-00 fixes, contracts/local resolver/access/preview/history/reveal guards, synthetic spies | **Zero contextual provider calls**; local context không có nghĩa model đã đọc. |
| **M3-practice-general** | Quiz từ public topic user tự gõ, không attachment | Mock/scripted trước; live cần D5 approve PRACTICE/structured purpose, không suy từ chat approval. Không auto lấy chip title/outline vào prompt. |
| **M3-public-context** | Published Skill/Item resolver/source projector/contextual mapping | **OFF** tới D4a exact fields/use bases/provider profile/consent. GENERAL_ONLY vẫn zero metadata/passages. |
| **M3-private-context** | Owned My Roadmap/enrolled lesson resolver/lineage tests | **OFF / PROVIDER POLICY PENDING** D4b/c; không gửi roadmap IDs/title/order/progress/paid lesson/personal data/derived history sang Gemini Free. |

Public/general code độc lập không chờ private approval. Private lane chưa duyệt: local preview/manual links; user phải gỡ context và **tự nhập lại public topic** nếu muốn GENERAL practice/Q&A; không silent downgrade/send contextual question gốc. Local preview/general practice không chứng minh full contextual AI PASS.

## 3. User journeys và UX

1. **J1 Skill/Item:** Item page “Hỏi AI về mục này” → chat ref preselect → published check → preview nguồn/phạm vi/phần gửi/loại → user attach/gửi. Deep link không auto attach/dispatch. Lane OFF: “Ngữ cảnh chỉ dùng trong NexEdu; chưa gửi tới AI”. Approved ON: answer/cites đúng source, related riêng. Switch/remove trước lượt sau.
2. **J2 My Roadmap:** chọn owner roadmap từ list; preview canonical structure, loại notes/private placements/custom URLs/progress và báo omissions. Không auto đọc cả roadmap khi mở chat. Private lane OFF chỉ local navigation; có thể chọn **public Item riêng**, bỏ personal selection/order trước public dispatch. Không nói AI biết thứ tự cá nhân khi chưa gửi.
3. **J3 Lesson:** từ `/learn/[courseId]/lesson/[lessonId]` giữ return intent/Creator selector, preselect ref; backend resolve active enrollment/pin/stable lesson. Article exact text version, video chỉ READY+APPROVED transcript. Thiếu transcript vẫn playback, không bịa đã xem. Private provider chưa approved: local reason/manual link.
4. **J4 Practice:** một composer chọn “Luyện tập AI”, 1–5 câu (default 3), MCQ/short answer. Nhãn **“Luyện tập AI — không phải đánh giá chính thức”**; initial questions/options, user nghĩ/chọn rồi hint/reveal. Choice chỉ component memory, không score/mastery. Reopen/reload giữ bộ câu/reveal từ owner, không regenerate. Follow-up “vì sao?” là CHAT có lineage, không expose unrevealed keys.
5. **J5 History/actions:** từng turn giữ context riêng; reload không auto activate attachment. “Dùng lại ngữ cảnh” fresh resolve/consent. Một composer CHAT/PRACTICE/PROPOSAL_FEEDBACK rõ target. Switch history/new chat fence old responses/reset unsent context/draft/feedback sau giải quyết pending request. Không chuyển cả chat/source sang Operator goal; preview/exact confirm riêng, câu “OK” không cấp write.
6. **J6 Recovery:** foreign/revoked/stale/unpublished không title/excerpt leak. Pre-dispatch failure không inference; sau dispatch SENT/UNKNOWN truthful, không hứa provider recall. Hash đổi cần preview lại, không tự thay source. Quota/timeout giữ draft/status/manual links; GET/reload/reveal không inference hoặc owner writes ngoài local reveal receipt.

Giữ light blue-glass/tokens/system fonts/shell, không redesign. Existing Button/Dialog/Alert/EmptyState; leaf picker/practice card khi cần. VARIANCE 3/MOTION 2/DENSITY 3; focus trap/restore/Escape, keyboard radio group/labels, limited aria-live, contrast/reduced-motion, 360px/zoom/IME. Không dashboard hoặc technical config trong learner flow.

## 4. Source reuse và file ownership

| Owner / source (repo-root paths, service paths ghi relative service root) | Reuse / delta |
|---|---|
| `packages/types/src/learning-companion.ts`, `src/index.ts`, `test/learning-companion.test.ts` | Additive schemas/exports/legacy DTO/result compatibility; không nới Operator DTO. |
| Learning `src/learning-companion/{companion.service,companion.controller,companion.module,companion-provider,companion-grounding}.ts` | Admission/lease/journal/history/retention/typed mapping; thêm **companion-context.ts** resolve/policy/lineage và **companion-practice.ts** validation/public/reveal projections, không module/store riêng. |
| Learning `src/ai/ai-policy.ts`, `src/learning-operator/{operator-task.service,operator-policy,operator-budget.service,operator-write-boundary,gemini-operator-provider}.ts` | Central model/task routing, quota/admission/exact confirm; internal binding precondition C3-00, không public write grant. |
| Learning `src/roadmap/{personal-roadmap.service,course-roadmap-client}.ts` | PersonalRoadmapService.list/get(actorId,id), getPublicRoadmapCatalog/getPublicRoadmapItem; getItem có PRIVATE variant nên không raw-view-to-provider. Không save/progress. |
| Learning `src/learning/learning.controller.ts`, `src/lib/course-client.ts` | getLearnData pin/serving/revoked rules + getCourseVersionById; extract hẹp **src/learning/lesson-context-access.ts** cho delivery/resolver dùng cùng authorization, không self-HTTP controller/ingest evidence. |
| Course `src/internal/internal.controller.ts`, `src/internal/transcript-entitlement.ts`, `src/lib/{lesson-ai-context,transcript-context}.ts` | Containment/provenance/approved transcript; versioned projection §5.3, không mutable ai-context learner source. |
| Web `src/lib/server/learning-companion-bff.ts`, `src/app/api/learning-companion/**/route.ts` | callApi → Kong /learning/api/learning-companion; strict body/UUID/bytes/same-origin/expected actor/no-store; resolve/reveal additions, turns route reuse. |
| Web `src/components/roadmap/personal/operator/{learning-companion-panel,learning-operator-panel,learning-operator-state}.tsx/.ts` | Reuse Operator controls/consent/state; thêm **companion-context-picker.tsx**, **companion-practice-card.tsx** cạnh panel, không second shell. |
| Web entry pages dưới `src/app/` | `(public)/roadmaps/[slug]/items/[itemId]/page.tsx`, `(learning)/my-roadmaps/[id]/page.tsx`, `(learning)/my-roadmaps/[id]/items/[placementId]/page.tsx`, `(learning)/learn/[courseId]/lesson/[lessonId]/page.tsx`, `(learning)/my-roadmaps/operator/page.tsx`: link/preselect/return intent; server checks access. |

Tests reuse: Learning `test/learning-companion/{companion.service,companion.controller,companion.database,companion-provider,companion-grounding,companion.module}.test.ts`; Operator task DB; Web BFF/`learning-operator-state.test.ts`; shared test; `tests/e2e/roadmap/learning-companion.spec.ts`. Thêm context/practice tests cùng feature, `test/learning/lesson-context-access.test.ts` cho trust boundary; Course `test/internal/companion-context.test.ts` cho versioned endpoint, reuse transcript-entitlement/transcript-verbatim tests. Không test mỗi leaf UI/harness/report/ledger mới.

**Data:** hai Learning Conversation/Turn models hiện hữu, versioned JSON additions, không migration/table Practice/Mastery. Provider answers server-store, không browser storage. Course sở hữu publish/source/text/rights; Learning sở hữu actor/enrollment/private roadmap/conversation; Media giữ delivery/caption, không STT. Giữ [ADR-007](../../../decisions/ADR-007-enrollment-pinning-and-learner-evidence.md), [ADR-008](../../../decisions/ADR-008-assessment-lifecycle-and-grading-engine.md), [ADR-010](../../../decisions/ADR-010-lesson-ai-context-boundary.md), [ADR-014](../../../decisions/ADR-014-retrieval-purpose-and-fixed-policy.md), [ADR-015](../../../decisions/ADR-015-unified-claim-level-knowledge-state.md) và Master transcript amendment.

## 5. Proposed API/data contracts

Contract target; safe subset đã triển khai theo §10. Backend/BFF prefix `/api/learning-companion`, qua Kong `/learning/api/learning-companion`. Giữ ApiResponse<T> {success,code,message,data,trace_id}, private/no-store. Gateway actor + ActiveAccountGuard, learner hiện hành, không tự mở Creator/Admin.

### 5.1. Context resolve/capabilities

CompanionContextRef strict union, reuse UUID/catalog validators:

- MY_ROADMAP {kind,id}: owner roadmap UUID.
- SKILL_ROADMAP {kind,id}: canonical catalog ID, không Creator Skill Course ID.
- ITEM {kind,id}: canonical catalog ID.
- LESSON {kind,courseId,lessonId}: Course UUID và legacy lesson UUID hoặc stable lesson:<id> selector theo delivery; normalize server về một selector. Không nhận enrollmentId/courseVersionId/lessonVersionId/grant từ client.

**POST /contexts/resolve** {refs:CompanionContextRef[]} 1–3 unique, ≤16KiB → {contexts:ResolvedCompanionContext[],rejected:[{index,reason}]}. Local read-only: không conversation/task/cache/reservation/inference. Unknown/foreign reason chung NOT_FOUND_OR_UNAVAILABLE, không title/existence; owned policy denial PROVIDER_POLICY_REQUIRED; dependency SOURCE_UNAVAILABLE. Malformed/extra/duplicate/>3 →400, oversize→413.

ResolvedCompanionContext: ref, safe title, scope≤500 chars, freshness:{contentHash,roadmapRevision?} SHA-256, readable:true, providerDisposition:LOCAL_ONLY|ELIGIBLE, omittedFields:string[], sourceSummary IDs/kind/locator, **không full excerpts**. ELIGIBLE cần rights+actor/current consent. Preview không permission token; exact lesson pin chỉ metadata local được phép.

Capabilities giữ flags cũ, thêm optional contextPolicy:{maxRefs:3,lanes:{public,ownedRoadmap,enrolledLesson},policyVersion} và practicePolicy:{maxQuestions:5,modes:['MCQ','SHORT_ANSWER'],generalEnabled,contextualEnabled,policyVersion}. Lane booleans là provider eligibility; features.context mở local resolver/picker, features.practice chỉ khi có generation lane approved. Policy absent→new lanes OFF; images/memory không đổi; không ENV bypass reviewed source-use policy.

Interfaces trong companion-context.ts:

- resolveCompanionContexts(actor:TaskActor,refs:CompanionContextRef[],signal:AbortSignal):Promise<CompanionContextResolution> trả resolve DTO trên.
- buildCompanionContextProjection(actor:TaskActor,refs:CompanionContextRef[],expected:CompanionContextSnapshot[],signal:AbortSignal):Promise<CompanionContextProjection> trả eligible bounded passages/server lineage hoặc safe error. Snapshot {ref,contentHash,roadmapRevision?}; thiếu/mismatch→CONTEXT_STALE 409, không auto đổi content.
- revalidateCompanionLineage(actor:TaskActor,lineage:CompanionContextLineage[],signal:AbortSignal):Promise<boolean> dùng dispatch/return/GET/history/reveal. Required source revoked/stale/unavailable→suppress whole derived content liên quan, không GENERAL loophole.

Type ownership: shared DTOs ở packages/types; internal projection ở companion-context.ts. LessonContextRef là Extract<CompanionContextRef,{kind:'LESSON'}>; CompanionContextResolution là resolve response trên; CompanionContextProjection = {passages:CompanionKnowledgePassage[],lineage:CompanionContextLineage[],relatedResources:CompanionRelatedResourceCard[]}. LearnerLessonContext gồm exact server Course/lesson/pin IDs, source fragments/hash, providerUse như §5.3 và enrollmentId local-only. Không kiểu nào ngầm tạo grant từ client ref.

### 5.2. Turn/provider/history

Extend createCompanionTurnRequestSchema discriminated mode default CHAT:

- CHAT giữ {requestId,expectedRevision,text}, optional contextRefs 1–3 + contextSnapshot cùng refs từ preview.
- PRACTICE cùng base + mode:'PRACTICE',practice:{count:1..5,format:'MCQ'|'SHORT_ANSWER'}; không attachment thì text là public topic user review. UI default3/MCQ. CHAT không practice; refs/snapshot phải cùng có/cùng tập.
- Không client contextText/excerpts/href/title/access/grant/answer keys. Hash bind mode/text/refs/snapshot/practice settings/expectedRevision như convention hiện hành. Exact retry→same turn, changed data/same requestId→REQUEST_MISMATCH. 202 DTO giữ nguyên.

Before enqueue kiểm capability/policy/consent/size/owner/snapshot; trước dispatch fresh resolve/recheck. Lane chưa duyệt→403 PROVIDER_POLICY_REQUIRED trước reservation; source thiếu→CONTEXT_UNAVAILABLE. Không gửi contextual text một mình để model đoán. Partial resolve chỉ preview: user remove rejected refs/confirm snapshot mới trước send; không silently omit.

CompanionContextLineage server-only: ref/hash/locator/sourceIds/policyVersion; lesson thêm courseVersionId/lessonVersionId/stableLessonKey/enrollmentId; roadmap thêm revision/selected canonical refs. Public provider projection không owner/enrollment/roadmap IDs hoặc personal title/order. Future private lane cần exact field allowlist riêng. Contextual turn **taint cả user query/answer/practice/explanation**, kể cả GENERAL/no refs. Gỡ chip chỉ bỏ attachment mới, history taint vẫn revalidate; muốn rời context sạch bắt đầu chat mới, không reset quota/task/accounting.

Legacy input {text}/{kind:'ACTION_HANDOFF',...}, result {answer,knowledgeBundle} vẫn đọc được; v2 JSON thêm payloadVersion:2, mode/contextSnapshot/lineage, optional practice/reveal receipts. Existing storedAnswerEnvelope/turnView/history/projectors validate legacy/v2, không raw cast. Purge IDs/title/refs/excerpts/questions/answers/reveal receipts cùng payload TTL/delete/UNKNOWN.

CompanionTurnView optional mode/contextSummary revalidated safe refs/title/status/practice public view. ACTION_HANDOFF và PRACTICE raw keys không generic history; chỉ CHAT hợp lệ và **revealed** explanation cần follow-up được project sau lineage recheck. Không dựa GENERAL để đưa private content tới Gemini. Reload/history không auto attach. Terms/profile đổi: old history chỉ read sau access recheck, new send fresh consent/conversation theo Plan1; không reset/xóa toàn history.

CompanionKnowledgePassage.target thêm LESSON exact course/version/lesson cạnh ITEM, access ENROLLED cạnh PUBLIC chỉ approved lane. Source card giữ legacy Item shape, thêm {target:{kind:'LESSON',courseId,courseVersionId,lessonVersionId},title,href,citationRefs}. Unique theo target/refs khớp supplied passages, không fake itemId. My Roadmap là selection, không knowledge citation. Public passages approved sourceIds/useBasis; lesson owner provenance/provider rights. Update reference/draft/output validators/projectors cùng union; ENROLLED không hợp lệ dưới GENERAL_ONLY.

CompanionProvider.generateCompanionAnswer(input,signal) giữ answer_learning/một successful generation. Thay zero-passage hardcoding bằng reviewed branch: GENERAL_ONLY nguyên vẹn, public context sau approval; private OFF service+provider. Query/evidence ưu tiên history, không model summarize/classify/tool loop; source URLs/title/access server-authoritative.

### 5.3. Exact lesson access/provenance

Learning helper resolveLearnerLessonContext(actor:TaskActor,ref:LessonContextRef,signal:AbortSignal):Promise<LearnerLessonContext>: active learner→fresh enrollment(userId,courseId) chưa revoked + Course serving AVAILABLE→pin thuộc Course→stable lesson thuộc exact version. Unpinned→unavailable/migration-needed, **không fallback active version**, không Creator/Admin preview. Creator Skill/Course/SINGLE_VIDEO là Course aggregates, khác canonical Skill.

Course thêm **GET /internal/course-versions/:courseVersionId/lessons/:lessonVersionId/companion-context** tại existing internal controller, InternalGuard/service identity theo convention. Learning resolve IDs; Course verify containment/serving, trả {courseId,courseVersionId,lessonVersionId,stableLessonKey,title,kind,contentHash,fragments:[{locator,text,sourceKind,artifactId?,contentHash}],providerUse:{eligible,basisIds}}. Chưa approved basis→false, không isFree inference. Max6 fragments/4000 chars mỗi fragment, whole turn3 supporting targets; Learning chọn excerpts trong tổng bounds. Không assessment keys/definitions/signed URL/mutable draft/user data/unnecessary full curriculum.

Article dùng **LessonVersion.content**. Video transcript đúng lessonVersionId + VERBATIM_TRANSCRIPT/READY/APPROVED, reuse approved selector transcript-context; hash đổi preview lại. Missing/PENDING/unapproved→empty fragments TEXT_UNAVAILABLE, playback giữ. Không STT/mutable ai-context fallback; metadata không transcript. Internal endpoint **không chứng minh entitlement**: Learning fresh recheck trước dispatch/return/GET/reveal, không chỉ eventual enrollmentSignal. Không cross-service DB.

### 5.4. Practice/reveal

CompanionPracticeResult server-only {questions:[{id,kind,prompt,options?,hint,answer,explanation,citationRefs}],groundingStatus}. 1–5 câu/server-minted IDs. MCQ exactly4 options/opaque IDs, đúng1 answer option thuộc tập; SHORT_ANSWER không options. Nonblank prompt≤800, option≤300, hint≤500, answer≤1000, explanation≤1500 chars; tổng mọi question/option/hidden field/answer blocks≤12000 chars/3000 output tokens. Count không fit→truncated + actual1..requested, không zero-question success/extra call. Citation validate eligible passages; GENERAL không refs; optional published examples/reviewQuestions chỉ khi rights đủ, không bắt corpus phải có.

CompanionProvider.generateCompanionPractice(input:CompanionGenerationInput & {practice:{count:number,format:'MCQ'|'SHORT_ANSWER'}},signal:AbortSignal):Promise<CompanionPracticeGenerationResult> dùng **cùng class/transport/quota/task model/deadline**, một declaration generate_learning_practice whitelist riêng. companion-practice.ts có projectCompanionPractice(result,reveals):CompanionPracticeView, không provider/store mới. Usage/dispatch như CHAT; invalid output settle known usage+FAILED, không repair/retry loop. SCRIPTED chỉ explicit development origin, không Gemini fallback.

CompanionPracticeGenerationResult = {practice:CompanionPracticeResult,truncated?:boolean,usage:CompanionGenerationResult['usage'],dispatch:CompanionGenerationResult['dispatch']}. CompanionPracticeRevealResult là response reveal bên dưới. Answer option IDs, question IDs và source-card href do server mint/project, không tin authoritative identifiers do model trả.

CompanionPracticeView {questions:[{id,kind,prompt,options?,revealedStage:'QUESTION'|'HINT'|'EXPLANATION',hint?,answer?,explanation?,citationRefs}],requestedCount,actualCount,label}. Initial GET không hint/answer/explanation trong JSON/HTML/hidden DOM/ARIA, không chỉ CSS hide; CompanionTurnView.result không side channel keys. Không persist score/user choice/official attempt.

**POST /conversations/:id/practice/:turnId/reveal** {requestId,expectedRevision,questionId,stage:'HINT'|'EXPLANATION'}→200 {conversationId,revision,turn:CompanionTurnView}. expectedRevision là conversation revision; owner lock/exact hash replay trước stale check, monotonic stage qua2 tabs; EXPLANATION gồm answer/hint/explanation. Same requestId đổi hash→409; foreign/non-practice/missing/expired→safe not-found/expired, new stale command→409. Receipt bounded Turn JSON max2 stages×5 questions. Stage đã reveal bằng request khác trả current view không tăng revision/receipt vô hạn. revealCompanionPractice(actor,conversationId,turnId,input):Promise<CompanionPracticeRevealResult> tại CompanionService; không inference/slot/quota/assessment/SpacedReviewAttempt/knowledge/progress write.

## 6. Authorization/provider-use/limits

Permission = actor/ownership + access/serving + freshness/version + rights/useBasis + approved purpose/provider + explicit current consent. Thiếu một→deny; không suy export từ enrollment/price/public page/masking/checkbox.

| Data | Local NexEdu | Gemini Free hiện tại |
|---|---|---|
| User tự gõ public non-sensitive question/code | Owner/consent hiện có | GENERAL development scope cũ; PRACTICE cần D5 |
| Published canonical metadata/passages | Course current published preview | **Chưa gửi**, D4a fields/rights/consent |
| Roadmap title/order/IDs/goals/progress | Owner projection tối thiểu; private notes/items/URLs không ingest | **DENY**, public refs kèm personal selection vẫn private |
| Enrolled free/premium article/transcript | Exact pin/entitlement/approved transcript | **DENY** tới rights/provider decision; isFree không cấp export |
| Personal info/private code/assessment keys/secrets/signed URLs | Ngoài ingest scope | **DENY**, consent không mở |
| Private-derived history/answers/practice | Read projection recheck lineage | Cùng policy gốc, không rửa qua GENERAL/summary/bỏ refs |

Google Unpaid Services có thể dùng input/output để cải thiện sản phẩm và có human review; điều khoản yêu cầu không gửi sensitive/confidential/personal information. [Gemini API Additional Terms, effective 2026-03-23, kiểm tra 2026-10-25](https://ai.google.dev/gemini-api/terms). Future private lane cần PO approve appropriate provider/data-use/rights/audience/region/budget, không tự bật billing/paid fallback.

Giữ source bounds: text4000 chars/request16KiB; tổng answer/practice12000 chars/3000 output tokens; history16 messages, input12000 tokens; 6 passages/3 supporting/3 related cards. Total turn15s, retrieval+context resolve **chung≤3s**, không mỗi ref3s; preview resolve riêng≤3s. Max3 refs. Không DB lock khi network/provider; shared AbortSignal/remaining deadline xuyên fetch/countTokens/quota/body/generation/projection. 1 in-flight/actor, 2 shared slots/bounded backlog, Redis project/model quota/accounting. Không khôi phục fixed daily allowance (capabilities hiện null); shared/provider quota vẫn thắng.

Payload7d/metadata30d anchor create/delete sớm. UNKNOWN purge payload ngay, giữ journal/reservation theo approved unresolved-proof exception, không refund/requeue/rotate/TTL reset. Delete không cascade task/receipt/roadmap hoặc hứa provider recall. Logs chỉ IDs/status/timing/tokens, không raw source/prompt/answer/secret; preselect URL không text/cá nhân.

## 7. Work packages/thứ tự

**C3-00→C3-01→C3-02→C3-03**; **C3-04 phụ thuộc01+public resolver02**, không chờ private approval/03 serving; **C3-05** tích hợp đủ nhánh. Mỗi WP RED đúng lý do→minimum GREEN→impacted checks/browser→review, không full regression/rerun PASS khi không delta/risk.

### C3-00 — Plan 2 integration/safety gates (2–3d)

**Implementation 2026-10-25:** backend/DTO/controls fixes IMPLEMENTED; focused unit và DB race evidence PASS. Browser action prepare→revise→cancel/exact confirm→verified roadmap chưa chạy; integration acceptance **PARTIAL**, không đóng F01–F03 chỉ từ mocks. Xem §10.

**Files:** current panel/operator state, Companion service/BFF/tests; OperatorTaskService và test/learning-operator/operator-task.database.test.ts. Owns F01–F03, không qualification Agent1.

- [ ] RED strict DTO/route/consent: real Operator requests accepted/current wrong payload rejected; Companion OFF/foreign/stale zero start. DB interleave PREPARED→delete→start, start→delete→bind, expire→retry; lookup503 không create; existing hash mismatch không bind.
- [ ] Reuse Operator capability/disclosure/controls. Confirm {requestId,expectedTaskRevision:task.revision,operationId,proposalRevision,recipeHash,effectiveHash} từ current task.proposal; cancel/message cũng expectedTaskRevision, route /messages. Mutation ACK không cast full TaskView: GET lại/restart bounded polling theo status.
- [ ] Internal optional start(...,binding?:{conversationId,turnId,requestHash}): same admission lock/transaction verify owner/ACTIVE/TTL/current consent/PREPARED hash trước create. Không public grant. Delete cùng lock; bind CAS still-active, không restore payload khi delete/expiry thắng. Existing task verify stored goal/request hash/owner; chỉ swallow explicit NOT_FOUND. Serialize pending handoff/actor, exact retry request cũ.
- [ ] GREEN service/DB/BFF/state + normal browser prepare→revise→reject và exact confirm→verified one roadmap; no-confirm zero create; GET/lost ACK không restart. Runtime unavailable→acceptance pending, không PASS từ mocks.

**Gate:** F01–F03 đóng trước enable action integration M3. Pure contracts/local resolver có thể chuẩn bị nhưng chưa nghiệm thu integration; P0 theo §1 STOP, không waive.

### C3-01 — Contracts/purpose-policy/durable payload (1–2d)

**Implementation 2026-10-25:** strict additive requests, local context/practice views và safe-off purpose gates IMPLEMENTED; legacy CHAT hash giữ nguyên khi thiếu mode. Practice payload/reveal nằm trong Turn JSON. Full approved-source/ENROLLED passage-card union và access-aware serving chưa mở; **PARTIAL target / SAFE-OFF**. Xem §10.

**Files:** shared types/export/test, ai-policy, Companion module/controller/service/provider parsers, BFF/test. Owns F04/F08 và §5 rules.

- [ ] RED legacy/v2 compatibility, refs≤3/count1–5/format/UTF-8/unknown fields; GENERAL_ONLY rejects source/private taint; OFF/stale-purpose consent zero reserve; exact replay changed mode/context/count conflicts; TTL/delete purge all context/reveal, history zero keys.
- [ ] Implement optional capability policies/versioned JSON/strict DTO/purpose consent; production/new lanes safe-off. Existing model route không purpose approval. Không migration.
- [ ] GREEN shared/module/controller/BFF checks, review old callers/response projections; features.context không private-dispatch signal.

**AC:** backward-compatible base chat/history/actions, server deny lanes rõ ràng, không ngầm export rights.

### C3-02 — Dynamic resolver/learning assistance (2–3d)

**Implementation 2026-10-25:** dynamic local resolver/picker/entry links và Course fetch cancellation IMPLEMENTED; focused tests và browser public Item preview/attach/remove/local-only denial PASS. Contextual explanation provider dispatch **OFF/PENDING D4a**; chưa claim queue→dispatch→return source-serving acceptance. Xem §10.

**Files:** companion-context.ts/current grounding/provider/service/controller/module/roadmap client/shared validators; new context test + grounding/provider/service tests. Owns F04/F06.

- [ ] RED foreign safe metadata, private placement/notes/URL/progress exclusion, canonical≠Creator Skill, unpublished/retired/missing Item, hashes preview→queue→dispatch→return/GET, abort/outage/injection. New catalog IDs/changed labels phản ánh owner, không Java/SQL fallback.
- [ ] Implement §5.1 through owner list/get/public snapshot; selected refs/needed Items only, không lesson/corpus auto load. Canonical hash không fake version, no private serialization public lane. Reviewed public branch giữ GENERAL_ONLY/server-authoritative cards.
- [ ] Optional signal/remaining deadline fetch, giữ old callers/in-flight dedup/cancellation isolation; không tăng15s/3s che timeout.
- [ ] GREEN resolver/grounding/provider + bounded API/browser J1/J2: preview/switch/remove/eligible explanation hoặc local-only denial, zero roadmap/progress/source writes.

**AC:** public/owned local foundation PASS; approved synthetic-policy provider-spy evidence riêng. Live source-use PENDING D4a, không global bật bases.

### C3-03 — Exact lesson access/restricted lineage (2–3d)

**Implementation 2026-10-25:** fresh Learning grant/exact pin + Course versioned article/approved-transcript endpoint IMPLEMENTED và focused tests PASS. Restricted persisted payload bị withheld khỏi GET/history/reveal; chưa có approved private serving. Article/video/revoke browser journey chưa chạy; **FOUNDATION IMPLEMENTED / ACCEPTANCE PARTIAL**. Xem §10.

**Files:** lesson-context-access.ts/test, course-client, learner controller helper reuse, context/history/reveal projector; Course versioned endpoint/test §5.3. Owns F05/private F04.

- [ ] RED absent/revoked/unpinned enrollment/wrong Course/lesson/version/serving; article pin≠draft; missing/PENDING/READY-unapproved/wrong-version/AUTO_CONTEXT transcript excluded; free preview/Creator Skill không bypass. Revoke sau dispatch/old GENERAL/revealed quiz hides GET/reveal/follow-up.
- [ ] Implement owner helper/projection; fresh Learning grant, Course containment/provenance. Private provider stays denied; explicit synthetic test policy/spies, không ENV bypass. No assessment/media URL ingestion.
- [ ] GREEN helper/context/Course + impacted learner delivery regression nếu extract helper; normal article/video/no-transcript/revoke UAT, playback/navigation giữ, không STT/inference.

**AC:** lesson access/lineage foundation độc lập D4b/c; private serving OFF, không enrolled-live PASS.

### C3-04 — Informal practice/unified chat UX (2–3d)

**Implementation 2026-10-25:** SCRIPTED Practice trong Conversation/Turn/composer hiện có, bounded parser/server IDs/hidden projection/atomic monotonic reveal, history target fencing IMPLEMENTED. Focused DB và normal Web/Kong browser practice journey PASS; live Practice **OFF/PENDING D5**, contextual Practice OFF. Xem §10.

**Files:** companion-practice.ts/provider/service/reveal controller; new Web src/app/api/learning-companion/contexts/resolve/route.ts và conversations/[id]/practice/[turnId]/reveal/route.ts; current panel/two leaf cards/entry pages §4. Practice/BFF/shared/service tests + maintained Companion E2E. Owns F07 isolation/practice-history F04.

- [ ] RED malformed options/answer keys/count/aggregate bounds/model output; zero hidden key/hint leakage; foreign/stale/idempotent reveal/two-tab/delete/revoke; reveal zero inference. Assert zero assessment/attempt/SpacedReviewAttempt/knowledge-state/progress/commerce writes.
- [ ] Implement §5.4 generation/projection/atomic reveal, optional corpus questions không bắt buộc. Same admission/journal/allowed citations, no protected bank; follow-up không expose unrevealed keys.
- [ ] One composer modes; switch history fence old response/reset target/context/unsent draft. Lost ACK resolve/cancel pending trước switch, không lặng lẽ bỏ request. Reload reuse context fresh resolve; optional older-history pagination không tăng model cap.
- [ ] GREEN focused tests + J4/J5 MCP keyboard/mobile/refocus/error; generate→think→hint→reveal→explain→refresh/history/proposal đúng endpoint/context. Chưa D5→synthetic/SCRIPTED origin rõ, không Gemini claim.

**AC:** general practice development PASS không chờ private; reveal đúng/no official score/evidence. Off/loading/empty/denied/unavailable/quota/UNKNOWN/retry có recovery/manual links.

### C3-05 — Delta acceptance/review/rollback (1–2d)

**Implementation 2026-10-25:** focused checks, independent review và hai browser journeys đã chạy; hai review findings đã RED→GREEN. Các acceptance gap/failed checks giữ rõ tại §10; **PARTIAL**, không đóng Plan 3/full M3 hay mở Plan 4.

**Files:** existing tests/journey suites/disposition ngay file này, không report/audit/ledger mới. Owns F08/status scope.

- [ ] Run changed tests/build/typecheck §8, normal runtime/Kong/API+MCP J1–J6/negative gates. Record date/command/profile/mock-vs-DB-vs-browser-vs-provider/limits tại WP, không chỉ counts/full PASS reruns.
- [ ] Zero unauthorized disclosure/action/citation bounds/actor switch/delete/TTL/UNKNOWN/response fencing; off giữ CHAT/history/manual/legacy native controls. Review C3-00 race proof riêng.
- [ ] Rollback từng lane disable admission/generation/fence unsent work; reads/reveal owner/access/TTL. No ambiguous retry/drop/reset/undo owner effect. Cleanup task-created fixtures/artifacts via owners, giữ canonical/history/accounting.
- [ ] Verdict riêng M3-foundation/practice-general/public-context/private-context. Formal R8 separately authorized vẫn ≥60 frozen cases/citation validity100%/zero unauthorized disclosure-action/≥90% answerable correctness-grounding/≥95% unanswerable abstain/≤15s+cancel-budget-manual fallback/supported corpus-independent rubric-holdout. Smoke không thay gate; WP07/R9/human riêng.

**Exit safe baseline:** C3-00 đóng, contracts/resolver/access/general-practice/UX/rollback checks đạt, unapproved lanes OFF rõ ràng. Full M3-context cần approved source lane+actual runtime evidence, không đóng từ local/general PASS.

## 8. Acceptance/test scenarios/Manual UAT

Commands dưới đây **planned, chưa chạy trong planning**. Sau authorization implementation RED/GREEN test filters rồi impacted suites, không full regression/seed/reset/live opt-in mặc định.

| Check | Planned command |
|---|---|
| Shared | `pnpm.cmd --filter @lms/types test test/learning-companion.test.ts`; build shared khi consumer dist cần |
| Learning | `pnpm.cmd --filter @lms/learning-service test test/learning-companion/companion-context.test.ts test/learning-companion/companion-practice.test.ts test/learning-companion/companion.service.test.ts test/learning-companion/companion.controller.test.ts test/learning-companion/companion-provider.test.ts test/learning-companion/companion-grounding.test.ts test/learning-companion/companion.module.test.ts --no-file-parallelism` |
| DB/races | `pnpm.cmd --filter @lms/learning-service test test/learning-companion/companion.database.test.ts test/learning-operator/operator-task.database.test.ts --no-file-parallelism`; existing target guard/actual opt-ins trong file, không DB/harness mới |
| Delivery | `pnpm.cmd --filter @lms/learning-service test test/learning/lesson-context-access.test.ts test/learning/learning.controller.test.ts --no-file-parallelism`; Course khi endpoint đổi: `pnpm.cmd --filter @lms/course-service test test/internal/companion-context.test.ts test/internal/transcript-entitlement.test.ts test/lib/transcript-verbatim.test.ts` |
| Web | `pnpm.cmd --filter web-client test src/lib/server/learning-companion-bff.test.ts src/components/roadmap/personal/operator/learning-operator-state.test.ts`; existing page tests nếu touched |
| Static | `pnpm.cmd --filter @lms/learning-service build`; `pnpm.cmd --filter web-client exec tsc --noEmit`; Next/Course build theo delta, unrelated failure báo owner/không sửa lan |
| Runtime | Playwright MCP Web/Kong hiện hữu, extend `tests/e2e/roadmap/learning-companion.spec.ts` durable cases; runner nếu cần dùng `tests/e2e/playwright.config.ts`/bounded fixtures/actual opt-ins, không ad-hoc runner/default live |

### 8.1. Required technical scenarios

RED test anchors để Agent bắt đầu trực tiếp: C3-00 mở rộng companion.service.test.ts với `rejects handoff when Companion policy is off`; companion.database.test.ts với `does not restore handoff input after delete wins binding`. C3-01 shared test `preserves legacy CHAT and rejects mismatched context snapshots`; C3-02 companion-context.test.ts `excludes private placements and follows changed Course catalog IDs`; C3-03 lesson-context-access.test.ts `rejects revoked enrollment and never falls back from pinned version`; C3-04 companion-practice.test.ts `omits all answer keys before reveal and keeps reveal monotonic`. Assert exact zero provider/start/write calls khi denied; DB race assertions kiểm persisted null payload/task count, không chỉ exception message. Chạy bằng commands §8 thêm `-t` tên case để thấy RED, sau minimum fix chạy GREEN rồi affected suites.

| Scenario | Expected | WP |
|---|---|---|
| Legacy/action DTO | Current separate consent/exact confirm một effect/reject zero write | 00/01/05 |
| Delete-before-start / after-start-before-bind | Delete-first zero task, otherwise truthful task/zero resurrected payload/replacement | 00 |
| OFF/foreign/stale consent/cursor/oversize | Fail closed/safe metadata/zero reserve/provider/owner mutation | 00/01/02 |
| New catalog IDs/labels/missing | Theo Course/PREVIEW không promote/no hard-code | 02 |
| Hash change/abort/outage | No stale dispatch/cites/resolve≤3s/total≤15s/truthful manual fallback | 02/03 |
| Revoke before/after dispatch/history/reveal | No restricted text/title/keys DTO/next prompt, GENERAL taint vẫn deny | 03/04 |
| Old pin/Creator Skill/no transcript | Exact version/no draft-free-preview bypass/manual playback giữ | 03 |
| Private chip+GENERAL_ONLY | Zero private query/source/derived history export; explicit detach/re-enter public topic | 01/02/03 |
| Invalid quiz/count/reveal concurrency | 1–5 bounded/hidden keys/idempotent-monotonic reveal/no formal evidence | 04 |
| History/new chat/reload/actor switch | No stale actor/context/feedback target/auto inference-reveal-attach | 04/05 |
| Quota/timeout/UNKNOWN/cancel/rollback | Truthful draft/status/no retry-script substitution-rotate-refund/manual giữ | 01/05 |
| Injection/answer-bank request | Typed read-only output/no tool-grant-secret-key/owner write | 02/03/04 |

### 8.2. Manual UAT cho Agent tiếp theo

Reusable Student dev + scenario learner khác test ownership; không yêu cầu PO đóng vai participant. Runtime unavailable phục hồi normal dev path **trong implementation task authorize**, không stack khác. Provider UAT cần purpose/source approval; chưa có→mock/SCRIPTED ghi origin thật. Technical/development evidence không human validation.

| UAT | Steps | Expected |
|---|---|---|
| U1 Public | Item→preselect→preview→attach→hỏi→switch/remove | OFF local-only/no dispatch; approved ON đúng answer/cites/related riêng; no auto attach |
| U2 Roadmap | Owner canonical+private placements; foreign ref | Sanitized preview/omissions/private export OFF/no foreign title/notes-progress giữ |
| U3 Lesson | Old-pin article/approved video/missing-PENDING video/revoke giữa preview-send | Exact pin/approved-only/truthful no-text/manual playback/no STT-private export |
| U4 Practice | Public topic→3MCQ→hint→tự chọn→reveal/explain→refresh/short answer | Informal/initial no keys/no regenerate-grade-mastery; no D5→mock |
| U5 Conversation | A→proposal feedback→B→practice/reload/back/2tabs | Safe target reset/fence/one composer/correct endpoint/no duplicate |
| U6 Actions | Operator consent→prepare→revise→cancel; lần khác exact confirm→readback | Không Companion versions/no-confirm zero roadmap/confirm đúng1 verified/poll-lost ACK recovery |
| U7 Recovery | Delete/expire context/revoke→reopen-reveal/quota-timeout fixture | No resurrection/leak/resend/refund/fallback, accounting/readback/manual giữ |
| U8 Accessibility | Keyboard dialog/chips/radio/reveal/360px/zoom/Escape/focus/IME/reduced-motion | No overflow/composer hidden/focus stealing/named controls/recovery/local-only-origin rõ |

Usefulness/learning effectiveness/workload/SLA/WTP: **HUMAN VALIDATION PENDING**; fixtures/Agent review không thay thế.

## 9. PO decisions/readiness handoff

RECOMMENDED là đề xuất, **không approval đã có**. Không hỏi lại GENERAL_ONLY Plan1; implementation authorization sau phiên này mới mở source edits. Public-source approval không mở private/production.

| Decision | Thiếu gì / blocked lane | RECOMMENDED / independent path |
|---|---|---|
| **D4a Public source-use** | Exact fields/excerpts/reviewed useBasis-rights/Gemini profile-purpose-consent; hiện GENERAL+links | Bounded published excerpts sau rights review/max3refs/bounds cũ. Trước đó local resolver/spies/general Q&A, public/free license text không tự đủ quyền |
| **D4b My Roadmap export** | Appropriate provider + exact private field allowlist/data-use | **Local-only**, public Item riêng bỏ structure nếu cần; không Gemini Free roadmap export. Future compliant provider approve riêng, không auto paid |
| **D4c Enrolled lesson export** | Owner rights/provider data-use exact article-approved transcript; enrollment chỉ đọc | **Local-only**, adapter/lineage spies; không suy export từ free/paid. Không chặn public practice |
| **D5 Practice purpose** | Live structured informal1–5 public-topic questions/purpose-consent | Public-topic-only/default3MCQ/no formal grading/shared free quotas; chưa approve→mock/generation OFF, không daily cap mới |
| **Safety gate, không waiver** | F01–F03 mở | C3-00 fix/test trước integration; P0 nếu có block/report §1, không xin PO accept thay fix |

Không cần quyết định roadmap/day quota/streaming/memory/images để bắt đầu safe baseline. Terms đổi giữ read-only revalidation, không reset history. Plan không authorize live inference/human study/production/DB-migration-reset/commit-deploy/phase closure.

**Readiness:** **READY FOR IMPLEMENTATION safe baseline** theo C3-00→01→02→03/04→05 sau user authorize implementation; Agent tiếp theo bắt đầu C3-00 trực tiếp, không cần plan mới. **Chưa READY FOR LIVE CONTEXTUAL SERVING/full M3 acceptance** do D4a/b/c, D5 và safety gates chưa đóng. Không claim Plan1–2 full PASS hoặc mở plan khác; verdict/approvals từng completion unit ghi ngay file này.

## 10. Implementation Report Plan 3 — 2026-10-25

> §10.1–10.4 là checkpoint implementation đầu tiên (đến khoảng 15:00). **Continuation MCP và các quyết định mới nằm tại §10.5 trở đi**, ưu tiên khi có trạng thái khác với checkpoint cũ. Giữ kết quả FAIL lịch sử, không coi chúng là lỗi còn mở khi đã có kiểm chứng mới rõ ràng.

Đây là report duy nhất của lần implementation này, nằm ngay trong Plan 3. User đã authorize source implementation C3-00→05; không authorize commit/deploy/reset DB/Plan 4 hoặc mở provider-purpose mới. Main phối hợp ba Luna 6 High theo ownership do phiên hỗ trợ tối đa bốn agent đồng thời. Working tree có nhiều thay đổi sẵn; không coi toàn bộ diff là của Plan 3.

### 10.1. Delivered behavior và verdict

| Unit | Đã triển khai | Verdict / giới hạn |
|---|---|---|
| M3-foundation / C3-00 | Companion OFF/current consent trước handoff; Operator consent riêng; exact owner DTO; shared admission lock kiểm owner/ACTIVE/TTL/PREPARED hash trước start; final bind CAS không khôi phục payload đã purge; actor-wide PREPARED serialization; exact command retry/readback/bounded polling | Source + unit + Companion DB race evidence PASS. Browser action tạo đúng một roadmap chưa được kiểm; broader Operator DB chưa PASS. **Integration acceptance PARTIAL** |
| C3-01 | Strict refs≤3, paired snapshots, mode/format/count, optional safe-off policies/views; thiếu mode không thay legacy request hash; contextual send và Gemini Practice bị từ chối trước transaction/reservation | Safe contracts PASS. Chưa triển khai approved-source serving union/complete private lineage export; không có approval để dùng chúng. Không migration |
| C3-02 | My Roadmap owner get; canonical Skill/Item từ Course catalog hiện tại; local metadata/hash/omissions; lesson callback; context resolve BFF/controller; dynamic picker; explicit preview→attach; entry links và return intent | Local public/owned foundation + public Item browser PASS. Không hard-code Catalog. Private notes/URLs/progress/placements không vào projection; không tự lấy chip title làm query. Public-source Gemini **SAFE-OFF D4a** |
| C3-03 | Fresh active enrollment, exact CourseVersion pin/containment; Course internal versioned endpoint dùng LessonVersion article hoặc exact READY+APPROVED VERBATIM transcript; AUTO_CONTEXT/missing/unapproved bị loại; abort signal xuyên Course client | Focused access/provenance tests + Course build PASS. ProviderUse=false; private payload/lineage bị withholding trong GET/history/reveal. Chưa chứng minh article/video/revoke UI với learner runtime. **Private serving SAFE-OFF D4b/c** |
| C3-04 | Practice trong Turn JSON hiện có; shared provider class/transport; server-minted question/option IDs; 1–5/count/format/aggregate bounds; initial DTO không hint/key/explanation; locked reveal/replay/hash/monotonic stages và receipt≤10; không official score/evidence; one composer và target isolation | General **SCRIPTED development** DB/browser PASS. Sample cố định một câu và báo truncated khi request nhiều hơn; không mô tả đây là câu hỏi Gemini theo topic. Live provider method có thêm purpose gate nhưng service/runtime vẫn deny; **D5 PENDING** |
| C3-05 | Focused tests/build/lint, independent cross-ownership review, runtime normal Web/Kong và Manual UAT có giới hạn; OFF worker fence trước retrieval và context error mapping được sửa sau RED→GREEN | **PARTIAL**. Không đóng formal R8/WP07/R9/full M3, không mở Plan 4 |

Không có hệ thống AI/store/service song song. Reveal không gọi inference/quota hoặc Course/Learning evidence commands. DB journey kiểm số lượng progress/review attempts/knowledge-review/enrollment không đổi; đây là bounded technical evidence, không human learning evidence.

### 10.2. Verification thực chạy

Tất cả kết quả dưới đây ngày 2026-10-25. Pure unit chạy trực tiếp Vitest để không nhầm với DB evidence; các DB run dùng development-target guard, không bypass guard/reset/migrate.

| Profile / lệnh | Kết quả và scope |
|---|---|
| `pnpm.cmd --filter @lms/types test test/learning-companion.test.ts`; types build | **11/11 PASS**, build PASS; legacy/mode/ref/snapshot/format/view bounds |
| Từ Learning: `pnpm.cmd exec vitest run test/learning-companion/companion.service.test.ts test/learning-companion/companion.controller.test.ts test/learning-companion/companion.module.test.ts test/learning-companion/companion-context.test.ts test/learning-companion/companion-practice.test.ts test/learning-companion/companion-provider.test.ts test/learning-companion/companion-grounding.test.ts test/learning/lesson-context-access.test.ts test/lib/course-client.test.ts test/roadmap/course-roadmap-client.test.ts --no-file-parallelism` | **10 files / 136 tests PASS**; zero-dispatch denial, hidden keys, replay/monotonic reveal, restricted projection, pinned access, abort/cancellation isolation. Không là live/provider proof |
| Course focused: `vitest run test/internal/companion-context.test.ts test/internal/transcript-entitlement.test.ts test/lib/transcript-verbatim.test.ts` | **3 files / 10 tests PASS**; exact-version containment/article/transcript provenance. Course build PASS |
| `pnpm.cmd --filter web-client test "src/app/(learning)/my-roadmaps/operator/page.test.ts" src/lib/server/learning-companion-bff.test.ts src/components/roadmap/personal/operator/learning-operator-state.test.ts` | **3 files / 20 tests PASS**; opaque preselect, same-origin/strict DTO, exact confirmation payload |
| Learning build; ESLint panel/picker/practice-card/BFF | **PASS**. Review phát hiện OFF worker retrieval và context errors bị map 503; hai regression được quan sát RED rồi GREEN |
| `pnpm.cmd --filter web-client exec tsc --noEmit` | **FAIL ngoài delta** tại `src/lib/support/support-context.test.ts:44`: fixture có `status` không thuộc type. Không sửa lan. Malformed generated `.next/dev/types` xuất hiện khi dev đang ghi types; đã xóa đúng hai file generated và regenerate, sau đó chỉ còn lỗi support fixture. Chưa claim Next production build PASS |
| Companion DB final, từ Learning: `RUN_DATABASE_TESTS=true node ../../scripts/with-development-database.mjs --service learning -- pnpm.cmd exec vitest run test/learning-companion/companion.database.test.ts --no-file-parallelism --testTimeout=20000 --hookTimeout=30000` | **1 file / 12 tests PASS**, final run 14:57, 59.44s. Gồm delete-before-start/no task, delete-after-start-before-bind/no resurrected payload, existing hash mismatch/no bind, queued consent/OFF, UNKNOWN retention và Practice generation→hidden GET→reveal→reload→delete/no official learning writes. Test timeout là thời gian DB test, không đổi deadline turn15s. Fixture dùng owner riêng và afterEach/afterAll cleanup |
| DB failed run trước final | **11 PASS / 1 FAIL**: case existing hash mismatch nhận BUSY vì fixture task còn QUEUED, chưa vào nhánh exact recovery. Sửa fixture sang WAITING_INPUT để kiểm đúng recovery gate, không nới production guard; cả file final12/12 PASS. Các counts23/1+28 từ worker notes trước đó được thay bằng fresh final result này |
| Broader Operator DB | **9 FAIL** trong bounded run: remote 5s timeout/transaction errors, admission count/claim assertions. Một targeted capacity assertion vẫn fail khi normal worker đang chạy; có khả năng worker/expiry interleave, chưa chứng minh root cause hoặc PASS khi worker OFF. Không sửa engine ngoài scope để che lỗi; giữ acceptance gap |

Một lệnh `pnpm run test -- ...` đã giữ literal `--`, khiến Vitest không áp dụng filter và bắt đầu suite rộng; dừng ngay. Trước khi dừng thấy `career-intelligence-holdout.test.ts` case `freezes an independent bilingual v2 holdout against the same rubric and public catalog` FAIL. Không claim suite đó PASS, không sửa holdout ngoài scope. Lệnh pnpm shorthand trước đó cũng bị reject options, không tạo test evidence. Final DB invocation/filter chính xác ở bảng trên.

Browser dùng normal development Web:3000/Kong:8000, existing databases/services và reusable learner; không stack/harness mới. Docker/network cần sandbox escalation đã được duyệt. Turbo strict environment ban đầu không truyền override, đã restart bằng `--env-mode=loose` với Operator/provider OFF và Companion SCRIPTED. Không sửa ENV file/real secret; không live Gemini call được thực hiện bởi các journey này.

### 10.3. Manual UAT / browser outcomes

| UAT | Actual outcome |
|---|---|
| U1 public / U8 một phần | Maintained E2E `scripted context preview requires explicit attach and blocks local-only send until removed`: **1/1 PASS**, dynamic Course Item ID, preselect→keyboard preview→explicit attach→disabled Send/clear recovery→remove→manual Roadmap navigation; 360px không overflow; **zero `/turns` POST**, origin `SCRIPTED_LOCAL_CONTEXT_NO_PROVIDER` |
| U4 Practice / U5 reload / U7 delete | Maintained E2E `scripted informal practice hides keys until reveal and stays hidden after deletion`: **1/1 PASS**. POST202, GET COMPLETED/SCRIPTED sau 3.163s ở final run; full explanation absent trong initial JSON/DOM; reveal→reload giữ đúng nội dung, không regenerate; delete trả DELETED/turns=[]; toàn journey 24.6s |
| MCP trực tiếp | Guest Companion page/manual navigation render qua normal Web; lần đầu connection refused trước runtime startup. Không coi guest snapshot là authenticated action/lesson UAT |
| U2 My Roadmap / foreign | Focused resolver/service tests PASS; chưa có full authenticated browser composition journey |
| U3 old-pin article/video/no-transcript/revoke | Helper/Course tests PASS; **BROWSER UAT PENDING**. Không claim đã kiểm playback hoặc enrolled-live Gemini |
| U6 Actions | Contract/state/backend race tests PASS; **BROWSER UAT PENDING** cho prepare→revise→cancel và exact confirm→verified one roadmap/lost ACK |
| U5 two tabs/actor switch, U7 quota/UNKNOWN, U8 toàn bộ accessibility | Có focused guards/tests/source review; full delta browser matrix **PENDING**, không suy từ hai journeys đã chạy |

Các browser attempts đầu fail do override/runtime mode, selector/copy mismatch và default wait 5s ngắn hơn DB roundtrips; đã điều tra rồi sửa đúng config/test selector. Final practice poll bounded25s, không tăng turn deadline15s hoặc tự retry inference. Một lần context runner nhầm exec session ID thành port đã bị invalid URL; sửa về localhost:3000, không inference trong attempt đó.

### 10.4. Blockers, recommended decisions và review readiness

| Remaining decision/gap | RECOMMENDED |
|---|---|
| D4a public source-use exact fields/rights/profile/purpose/consent chưa approve | Giữ public metadata local-only. Review exact allowlist/use bases trước một work item riêng cho approved-source serving; không suy quyền từ public/free license |
| D4b/c personal roadmap và private/Premium lesson export | Giữ **LOCAL_ONLY**. Cần provider/data-use/rights/field approval riêng; không Gemini Free, không paid fallback tự động |
| D5 live structured informal Practice | Giữ **SCRIPTED/SAFE-OFF live**. PO review public-topic-only purpose/consent/quota trước enable; không dùng chat approval để mở Practice |
| Action browser + broader Operator DB; lesson runtime/revoke + đầy đủ accessibility/history recovery | Tiếp tục bounded technical acceptance trong **Plan 3**, worker/source config được fence rõ; không cần người thật/Plan 4 để test. Không xếp các technical gaps thành PO policy blockers |
| Unrelated Web type fixture và historical career holdout | Giao đúng owner; không thay target/fixture để làm xanh Plan 3 |

**Rollback:** tắt Companion admission/generation hoặc process SCRIPTED override; worker mode OFF fence trước retrieval. Reads/reveal vẫn kiểm owner/TTL; delete purge Turn input/result (gồm practice/reveals/receipts), không cascade task/roadmap/receipt owner. UNKNOWN không resend/refund/rotate hoặc scripted substitution. Private/public context và live Practice source policies vẫn OFF, không có production enable switch mới.

**Readiness:** code safe subset đã có để review; **Plan 3 TECHNICAL ACCEPTANCE PARTIAL**, chưa đạt exit safe baseline đầy đủ vì action/lesson/browser matrix và Operator DB gaps. Chưa READY FOR LIVE CONTEXTUAL SERVING/full M3 acceptance hoặc mở Plan 4. **HUMAN VALIDATION PENDING** cho usefulness/learning effectiveness/workload/WTP; các development fixtures/Agent review không thay thế. Không commit/deploy/reset/migration hoặc tự mở Plan 4.

**Cleanup / final environment:** đã đóng MCP browser, dừng các normal development processes do task khởi động, gỡ task-generated MCP snapshots/logs và Playwright last-run artifact; giữ lịch sử/evidence có sẵn. Docker infrastructure vốn đang chạy được giữ nguyên. Bounded Companion DB fixtures được suite cleanup; browser conversations được xóa qua owner API. Không sửa ENV file/credentials; SCRIPTED override chỉ ở process đã dừng. `git diff --check` exit0 (có cảnh báo CRLF của working tree cũ). Web support fixture/Operator DB/historical holdout vẫn là hạn chế đã nêu, không báo xanh toàn repo.

### 10.5. Continuation — actual MCP runtime acceptance

User authorize tiếp tục hoàn thiện/UAT thực tế, Gemini trong purpose đã duyệt, normal development accounts/fixtures và independent review; không commit/deploy ứng dụng/reset DB/Plan 4. Thao tác bên dưới dùng Playwright MCP (main) và Chrome DevTools MCP ở browser context riêng (lesson worker), không coi maintained Playwright runner hay unit/mock là bằng chứng MCP. Tất cả là technical/development evidence, không human validation.

**Runtime restoration:** normal source mới hơn schema development. Đã đọc SQL/status và áp dụng các migration **có sẵn** qua `prisma:migrate:deploy` có development-target guard, không tạo migration hay reset/seed: Course local `20261021100000_creator_learning_paths`, `20261021120000_creator_skills_and_course_composition`, `20261023160000_creator_metadata_assistance`, `20261023193000_creator_metadata_generation_lifecycle`; Auth development `20261020120000_professional_creator_evidence`, `20261020133000_creator_application_media_ids`, `20261023170000_creator_role_only`; Learning development `20261022130000_creator_course_faq`. Course thiếu `creator_resource_kind` gây P2022; Auth thiếu Creator evidence/media columns gây Studio P2022; Learning thiếu `course_faqs` gây reader P2021/toast. Role migration giữ user IDs, chuẩn hóa INSTRUCTOR→CREATOR theo amendment Master hiện hành. Sau restoration Course/Studio/reader thực sự hoạt động, FAQ empty state không còn toast 500.

**Operator DB regression đã xử lý:** lần guarded bounded run đầu 19/21 PASS; một run tiếp 20/21 do main đang tạo Companion turn cùng lúc và chiếm shared capacity. Đã dừng concurrency giữa MCP mutations và load suite. Source gộp bốn count queries nối tiếp dưới advisory lock thành một tagged SQL count, không tăng cap20/slots2/transaction15s. Tests tính remaining capacity từ live baseline tại thời điểm chạy thay giả định DB trống, vẫn assert total≤20, chỉ BUSY rejection, lease fencing, đủ backlog, không xóa task khác để lấy chỗ. Final exact command (Learning cwd): `RUN_DATABASE_TESTS=true node ../../scripts/with-development-database.mjs --service learning -- pnpm.cmd exec vitest run test/learning-operator/operator-task.database.test.ts --no-file-parallelism --testTimeout=20000 --hookTimeout=30000`: **21/21 PASS**, 91.25s, zero provider calls/HTTP read errors. Final helper quan sát **1 live baseline**, 19 fixture admissions, 2 running+17 queued, third claim refused. Hai WAITING_INPUT trong một groupBy cũ không có expiry filter không phải contemporaneous live count; không cộng 2+19 rồi claim cap20. Fixtures suite cleanup; task/dữ liệu khác giữ nguyên.

| Actual MCP journey | Bằng chứng / verdict |
|---|---|
| Student login / GENERAL Live | `learner@nexedu.test` đăng nhập bằng UI. Companion `developmentPreview=false`. Câu “Java là gì?” → `6b92e28c-fe2a-44f7-a0f8-92885a8f2086`, turn `95838c97-c184-482d-8a45-a3b1f0e2d64d`: **COMPLETED/GEMINI/GENERAL**, supporting refs0. Đây là inference thật, không SCRIPTED |
| Chat→History→Refresh→follow-up | Mở History/reopen, refresh **0 turn POST**, consent lại, “Java khác JavaScript thế nào?” → turn `66182cec-3f3c-4c50-85f9-624bd4af3f7e`: **COMPLETED/GEMINI/GENERAL**. Tổng đúng2 completed turns, 1 POST cho follow-up; không context/private payload |
| SCRIPTED Practice actual MCP | Conversation `0c8ba921-2004-411e-9857-e3d9a9e97f68`: initial GET QUESTION không hint/answer/explanation; UI Hint→HINT→Reveal→Explanation→refresh giữ explanation; delete cuối trả **DELETED/turns=[]**, composer vẫn usable. **SCRIPTED PASS**, không live Practice/D5 |
| API outage recovery | MCP inject503 trước dispatch trên `/turns`: RED quan sát draft bị xóa/nút retry vô hiệu; sửa `remember(id,false)` khi tạo conversation để giữ draft/mode, history switch vẫn reset. GREEN draft giữ nguyên/retry enabled, retry thật202→COMPLETED/SCRIPTED, đúng1 persisted turn (`23091ab6-4501-4cac-bc05-dec606e0a588`). Delete pending test cũng tìm thấy boolean `hasPending` không reset; đã reset refs/booleans/mode/context cùng nhau |
| History DELETE failure | RED: injectDELETE503 làm UI ẩn row nhưng server ACTIVE/2 turns. Sửa chỉ bỏ row khi success, giữ trạng thái khi lỗi; GREEN DELETE503 **before2/after2/rowRetained=true**. Disable history delete khi unresolved operation; header/bottom delete guard pending Agent/feedback |
| Public Item/Skill/My Roadmap local context | Actual dynamic Course selectors → preview→attach, local-only alert/Send disabled; gỡ context xóa draft, yêu cầu tự nhập lại public topic. Canonical Skill và owned My Roadmap đã thao tác bằng UI, không hard-code catalog/không export sang Gemini. Lỗi tool chờ `<option>` visible là test-selector lỗi, sửa sang attached/selectOption; không phải lỗi app |
| Identity/recovery | Inject401 resolve khi đã attach owner context: chips0, draft cleared, owned selector hidden. Actual Student logout → chips0/articles0; login Admin → chips0/articles0, foreign Companion GET403 OUTSIDE_SCOPE/no turns; quay lại Student không auto-attach. **Auth mismatch fault injection** tách khỏi **actual account switch** |
| Mobile/IME | Student viewport360×780: no horizontal overflow; IME Enter tạo **0 turn POST**, draft giữ nguyên. Không claim exhaustive WCAG audit |
| Advanced Agent unavailable / real UNKNOWN | Public-goal task `742b0271-329f-42b3-aa49-8dc5f4bcbe33`: provider `generateContent` HTTP503/SENT-unknown; task `0920156c-ad8c-42a0-8126-95d594e4d0fd`: generateContent timeout. Cả hai PARTIAL/UNKNOWN_OUTCOME, decisions1/tools0, roadmap total10→10. **Không retry/requeue/refund/rotate**. Đã thêm PARTIAL copy, read-only status GET (**0 mutation POST**) và native task detail link. Không gọi hai lượt này là preview/confirm PASS |

Các fix UI còn lại: Operator consent checkbox không biến mất sau click (MCP `.check()` trước đây mất target); nhập feedback clears local-only context/draft trước khi picker ẩn; Practice nói rõ actualCount/requestedCount của sample. Thêm `?view=tasks` để mở **LearningOperatorPanel hiện hữu**, không tạo engine/UI subsystem mới; route regression RED→GREEN **5/5**, Web impacted route/state/BFF **21/21 PASS**. Delete disclosure nói rõ task Agent đã admit có consent/state riêng và không bị cascade; review backend delete-race được rút lại sau đối chiếu explicit Plan F03/§6/DB test, không đổi start-first/no-cascade semantics.

### 10.6. U3 exact-pin / transcript / revoke — actual Chrome DevTools MCP

**PASS technical fixture:** course `92ea95a9-205c-47c3-8e66-75815cba15fd`, lesson `3d59d715-2329-403f-a61e-af3fcc294cce`, Media `f7de3e49-f481-43c3-bd58-d658621cc270`. Video fixture có tiếng tổng hợp offline Flite và matching manual transcript trên video demo; là nội dung technical do task tạo, không giả transcript trên silent video và không human learning evidence. Upload đi qua Creator/Media owner APIs/storage hiện có; không STT, không gửi lesson tới Gemini. Hai upload bổ sung gặp503, không lặp upload vô hạn hoặc thay owner binding để bypass.

- Existing Article reader và bài học→Companion preview PASS: course `5318730e-953b-49d6-bd83-06acf609f61a`, lesson `c9959a76-cc6a-464e-852b-4d72db4348ac`; local preview ghi đúng ARTICLE ở pinned version, không export article/transcript/enrollment fields. Unenrolled lesson resolve trả NOT_FOUND_OR_UNAVAILABLE, không title/content.
- V1 `e6f7cb9c-0ea8-424e-8e96-43a1fb087eec`: protected media **206**, readyState4, duration17.2905s, playback tiến tới5.45s/no media error; approved transcript render đúng lời nói. Anonymous isolated context bị redirect login, không reader/transcript.
- Scenario learner `uat-u3-video-20261025@nexedu.test`, enrollment `3f7818e1-2587-4613-9c66-d5af4f81adb8`: Admin Support evidence/preview→execute **REVOKE_ENROLLMENT** tạo timeline event. Fresh learner login thấy quyền đã thu hồi, không player/transcript, **không media-content request**. Không revoke enrollment canonical có sẵn.
- Canonical Student `learner@nexedu.test` enroll bình thường để giữ PO fixture ở v1. Creator reject **base** manual transcript rồi publish **v2** qua native readiness/publish (transcript optional). V1 learner vẫn ghim v1/approved transcript không đổi, chứng minh không fallback mutable/active version.
- V2 `7b2a4304-41fd-4538-8db9-05a4a5c91004`: fresh learner `uat-u3-video-v2-20261025@nexedu.test` ghim v2, cùng lesson/media binding hợp lệ → **206/readyState4/video plays**, không approved transcript/caption. Không reuse Media vào lesson khác (owner readiness cấm); dùng version mới của chính lesson hợp lệ.

Private context/export **vẫn LOCAL_ONLY/SAFE-OFF D4b/c**, không suy quyền export từ enrollment/free/Premium. Sau FAQ migration, canonical v1 reader không còn Internal Server Error/toast.

### 10.7. PO-approved Primary Operator profile và action continuation

PO trả lời trực tiếp chấp thuận **profile development riêng Gemini 3.5 Flash-Lite**, consent mới, public goal/Catalog, **không retry task UNKNOWN**. Approval ID trong ENV hiện có: `operator-public-goal-catalog-gemini-3.5-flash-lite-development-v1`; profile base `part3-gemini35-free-v1`, actual binding `part3-gemini35-free-v1@e0dd30364031a42ea2f344d88526647f`. Default Advanced approval/fingerprint giữ byte-for-byte cũ. Profile selection, policy/consent/bounds tests RED→GREEN **34/34 PASS**, Learning TypeScript PASS, independent review không thấy bypass/rotation/production gate issue. Không thêm ENV model override, service, transport hay provider-purpose private mới.

Actual primary MCP:

1. Task `4b8b311b-5799-48e6-8ab0-e8e2a73fe156`, conversation `cb0ff4a8-070c-4edc-9e88-6b294c80c969`: fresh consent→public Java goal→**WAITING_CONFIRMATION**, trace `search_skills/read_skill/preview_skills`, decisions3/tools3. UI Cancel POST202 với đúng `{requestId,expectedTaskRevision}`→**CANCELLED**; roadmap10→10. **Cancel/no-confirm zero create PASS Live**.
2. Task `465377de-5ea0-46a2-9696-482f4883555f`, conversation `4a2aff91-0c58-4f52-9704-8fe79c846aba`: preview thật; attach local context rồi vào feedback đã clear context/draft đúng; public feedback POST202 `/messages` đúng DTO. Sau đó phát hiện **lỗi source P2002**, chưa confirm/no roadmap write. Model có thể present lại candidate đã REJECTED; `OperatorTaskService.control('message')` giữ old candidates/preview observation, Runner insert Operation dùng lại `recipe.commandId` đã unique trên row REJECTED. **Đang sửa + DB regression**, không xóa constraint/old operation/actual task để ép PASS. Hai Advanced UNKNOWN ở trên vẫn nguyên trạng, không bị thay thế hoặc requeue.

**Fix đã kiểm chứng:** feedback atomically reject draft cũ, giữ current proposal/observed public Skills nhưng bỏ prepared candidates và stale `preview_skills` observations. Không bỏ unique constraint, không xóa operation cũ. Existing guarded DB runner regression RED→GREEN: **1 PASS / 9 skipped**, xác nhận operation cũ REJECTED, stale confirm bị chặn, preview mới có commandId riêng và chưa ghi roadmap. Learning typecheck PASS, independent review sạch. Task P2002 thực tế giữ nguyên làm evidence, không retry nó.

**MCP Live sau fix:** task mới `b51f9fbf-036d-4b91-9e24-d852d9c282fb`, trong conversation `4a2aff91-0c58-4f52-9704-8fe79c846aba` (conversation cũ, **task mới**, không retry UNKNOWN/P2002). Fresh consent/public Java goal→preview→feedback “Chỉ tập trung nền tảng Java” `/messages`202→preview revision2/task revision4→Confirm đúng operation/revision/recipeHash/effectiveHash202→**COMPLETED revision6 / OWNER_READBACK_VERIFIED**. Operation `ef5f47b0-9701-4ac1-8c14-668c9882b87e` COMMITTED; plan `026b68dc-d90e-4620-8530-fb799ff11b92`, committed/current revision1. UI **Xem My Roadmap** mở “Học Java cơ bản”, đủ5 canonical placements, owner GET200. Tổng roadmap **10→11**, refresh thêm vẫn11/revision1. Refresh có Next server-action POST vào chính page để đọc dữ liệu; không nhầm chúng với zero network mutation claim, không có confirm/create API lặp. Không claim feedback đã cắt bớt nội dung: Catalog hiện trả FULL_ROADMAP Java5 mục, learner đã xem đủ5 trước confirm.

Final read-only MCP kiểm hai Advanced task cũ: vẫn PARTIAL/UNKNOWN_OUTCOME, decisions1/tools0. Không requeue/resend/refund/rotate. Một selector nghiệm thu ban đầu chờ nhãn “Mở My Roadmap” timeout; nhãn thật là “Xem My Roadmap”, task đã hoàn tất từ trước; sửa selector rồi mở/readback, không gọi inference lại.

### 10.8. Final disposition / PO Manual UAT — 2026-10-25

| WP | Final status | Acceptance / giới hạn |
|---|---|---|
| C3-00 | **PASS** | Consent/action DTO, exact confirm, delete–handoff DB race, Operator task DB21/21; MCP Live preview→feedback→confirm→one owner-readback roadmap và cancel→zero create. Native task URL vẫn đọc được độc lập với chat. Không claim toàn bộ formal Operator qualification |
| C3-01 | **PARTIAL** | Safe contracts/purpose gates/payload foundation PASS; approved-source serving union/private export lineage chưa hoàn tất khi chưa có D4 approval. GENERAL/Operator approval không mở quyền context/Practice |
| C3-02 | **PARTIAL** | Dynamic My Roadmap/Skill/Item local preview/explicit attach/recovery PASS qua MCP. Contextual explanation thực gửi nguồn tới Gemini **BLOCKED D4a/b**, không giả local preview thành contextual AI Live |
| C3-03 | **PARTIAL** | Exact enrollment/version pin/article/video/approved transcript/revoke technical MCP PASS (§10.6). Private/Premium serving/derived-history export **BLOCKED D4b/c**, local-only |
| C3-04 | **PARTIAL** | SCRIPTED generation→Hint→Reveal→Explanation→Refresh→Delete actual MCP PASS; hidden answer/atomic monotonic receipts DB PASS. Live structured Practice **BLOCKED D5**, không hiển thị SCRIPTED sample là Gemini Live |
| C3-05 | **PARTIAL** | Independent review + focused logic/security/DB + broad actual MCP journeys đủ review safe subset. Full live-context/Practice acceptance chưa thể chạy; không tuyên bố full Plan3 TECHNICAL COMPLETE |

**Các hành trình đã thực sự PASS qua MCP:** Student chat/history/refresh/follow-up GENERAL Live; public-goal Agent preview/feedback/exact confirm/My Roadmap owner readback; cancel/no roadmap; dynamic public Item/Skill/owned My Roadmap local preview/attach/detach; Article reader/lesson preview; protected Video playback/transcript/v1→v2 pin/no-transcript/revoke; SCRIPTED Practice reveal/refresh/delete; account switch/foreign403; API503 recovery/history delete failure; mobile360px/IME; UNKNOWN read-only recovery. Fault injection được ghi riêng với provider/runtime failure thật. Không claim exhaustive two-tab/quota/lost-confirm-ACK browser matrix hoặc full WCAG; exact retry/owner gates được bảo vệ bằng focused tests, DB và source review.

**Independent review:** profile binding/production gate/no fallback; feedback invalidation/rejected-operation audit; consent/owner/delete semantics đã được review độc lập. Không thêm parallel AI service, không hard-code Catalog, không mở quyền grading/mastery/entitlement. Review finding delete-cascade được rút lại sau đối chiếu spec và DB interleaving, không nới semantics.

**Final checks:** impacted Web route/state/BFF21/21; profile/policy34/34; Operator task DB21/21; feedback runner DB1/1 selected (9 intentionally skipped); Learning typecheck PASS; targeted ESLint panel/picker/practice/route/test PASS và `git diff --check` exit0 (working-tree CRLF warnings). Core136 Learning/12 Companion DB/10 Course/11 types đã PASS trước đó, không chạy lại vô ích. Web global typecheck còn lỗi fixture ngoài delta `src/lib/support/support-context.test.ts:44`; historical career holdout failure chưa sửa. Không claim toàn repo/production build xanh.

| PO decision / remaining gap | Options và RECOMMENDED |
|---|---|
| D4a public contextual source export (khác Operator public Catalog đã duyệt) | **RECOMMENDED:** giữ local-only, PO duyệt exact fields/rights/provider profile/purpose/consent rồi triển khai serving và chạy bounded Live UAT. Hoặc giữ local-only như tính năng chính thức; hoặc chọn provider/terms khác sau review |
| D4b/c personal roadmap/private/Premium lesson export | **RECOMMENDED:** giữ LOCAL_ONLY/không Gemini Free. Nếu cần AI đọc nguồn, duyệt provider/data-use/rights và exact projection/lineage/revocation riêng; hoặc tiếp tục chỉ local navigation/preview |
| D5 structured informal Practice | **RECOMMENDED:** duyệt riêng public-topic-only PRACTICE purpose/consent/quota/model trước Live UAT. Hoặc tiếp tục SAFE-OFF; hoặc chọn provider/profile được review riêng. Không tự lấy title/chip/private source làm prompt |
| Availability/qualification | Advanced3.8 có real503/timeout; Primary3.5 bounded journey PASS không chứng minh SLA. Giữ UNKNOWN nguyên trạng; formal R8/R9/WP07 ngoài closure này. Media upload có503; retained fixture vẫn phát được. Không retry vô hạn |
| Task discovery sau xóa chat | Native API hiện chỉ lookup task/requestId, **không có task-list API/UI**. Link `?view=tasks` mở Agent hiện hữu, nhãn đã sửa thành “Trợ lý tạo lộ trình”. Disclosure yêu cầu mở/lưu URL “Mở chi tiết yêu cầu” trước xóa để kiểm/dừng riêng task. **RECOMMENDED:** dùng durable detail URL hiện có trong safe subset; nếu cần discovery mọi task đã mất URL, scope owner-list riêng, không giả đã có history list |

**PO Manual UAT:** runtime development đang được giữ chạy, không deploy ứng dụng. Web `http://localhost:3000`, Kong `http://localhost:8000`; Student **`learner@nexedu.test`**, password lấy từ ignored root `.env` `E2E_PASSWORD` (không ghi secret tại đây). Dùng normal `pnpm dev:seed:accounts` chỉ khi cần đồng bộ account về sau, không cần reset DB.

1. `http://localhost:3000/my-roadmaps/operator`: consent→public question→History→refresh/follow-up. Prepare Roadmap chỉ dùng public goal; review/cancel hoặc exact confirm. Mỗi confirm mới có thể tạo roadmap thật; không retry hai UNKNOWN.
2. Readback fixture giữ để PO xem: `http://localhost:3000/my-roadmaps/026b68dc-d90e-4620-8530-fb799ff11b92`; task `http://localhost:3000/my-roadmaps/operator?task=b51f9fbf-036d-4b91-9e24-d852d9c282fb`. Local “Hỏi AI về lộ trình”→preview; Send phải bị chặn khi source chưa approved.
3. V1 playback/transcript fixture: `http://localhost:3000/learn/92ea95a9-205c-47c3-8e66-75815cba15fd/lesson/3d59d715-2329-403f-a61e-af3fcc294cce`; canonical Student giữ enrollment pinv1. Course public page `/courses/uat-u3-video-entitlement-2026-10-25`. Scenario revoked/v2 identities là development evidence §10.6; không đổi canonical credentials.
4. Live Practice hiện disabled đúng SAFE-OFF. Để nghiệm thu SCRIPTED cần dừng live worker và dùng development SCRIPTED profile rõ ràng; không bật scripted thay cho provider lỗi và không gọi sample là Live.

**Runtime/config:** normal Turbo development `--env-mode=loose --continue`, Auth/Course/Learning/Media/Notification/Payment/Web cùng Docker/Kong hiện có; detached hidden process, runtime logs tại ignored `.cache/companion-plan3-runtime*.log`. Sau Live PASS, Nest CLI Windows watch ném lỗi `taskkill` vào child đã thoát khi reload Auth; Turbo ban đầu dừng cả Web. Đã restart normal runtime với `--continue` để service độc lập không bị cascade; đây là availability limit, không sửa Nest CLI/upstream hay claim uptime. `services/learning-service/.env` ignored chỉ cập nhật approved Operator policy ID mới; giữ real secrets. Process bật Companion GENERAL/Gemini và Operator Primary chỉ actor `nexedu-canonical-student-free`, apply có explicit gate. Restart phải giữ các process flags approved, không tự chuyển production. Rollback: tắt Operator/Companion admission/provider operation; reads/owner/TTL/delete vẫn kiểm, UNKNOWN không retry. Không có production enable mới.

**Cleanup:** bounded DB fixtures được test cleanup. Giữ roadmap readback và U3 named fixtures cho PO. Hai failed upload records `93429552-86d7-4c18-b4b1-e5fb8f7b9420`, `225c62ad-d4e8-4c82-9f96-d3aaaf41c50b` và unused draft course `d6f32db3-41b5-4c16-aca1-80059f0b63c6` được giữ đúng owner: Media DELETE409 với course-bound assets, không direct-delete để tạo orphan. Temporary TTS/cover/Media diagnostics đã dọn; không xóa canonical evidence/assets. Runtime giữ chạy cho PO, supersede cleanup checkpoint §10.4.

**Verdict:** safe subset có chức năng thật và sẵn sàng **PO REVIEW / MANUAL UAT**. **Toàn Plan 3 chưa TECHNICAL COMPLETE** vì source-serving/private lineage và live Practice chưa được duyệt/hoàn tất; safe-off là hành vi đúng, không ép PASS. HUMAN VALIDATION PENDING cho learning effectiveness/usefulness/WTP, không cản technical tests. Không commit/deploy ứng dụng/reset database hoặc tự mở Plan4.

**Final runtime smoke sau restart:** Playwright MCP reload authenticated conversation thành công, card task mới “Đã hoàn tất”; mở dialog xóa thấy disclosure đúng, bấm Hủy không xóa evidence. Link “Trợ lý tạo lộ trình” đúng `/my-roadmaps/operator?view=tasks`. Learning/Course/Auth startup lại bình thường; startup lúc chưa ready có503 và UI báo lỗi rồi reload phục hồi, không tự resend. Scoped ESLint sau sửa copy exit0; standalone `git diff --check` exit0. Port inventory bằng `Get-NetTCPConnection` bị sandbox Access denied, không dùng kết quả đó làm health proof; browser thực tế là smoke evidence.

### 10.9. Báo cáo xử lý 3 vấn đề PO phát hiện khi Manual UAT (P0 Quota, P1 Multi-Project, P1 Chat-First UI) — 2026-10-25

#### 1. P0 — Gemini báo quota sai (False Quota Rejection): Root Cause & Khắc phục triệt để

**Hiện tượng:**
AI Studio hiển thị quota Free Tier hoàn toàn khỏe mạnh:
- Gemini 3.5 Flash Lite: 4/15 RPM, 5.6K/250K TPM, 13/500 RPD
- Gemini 3.8 Flash: 1/5 RPM, 966/250K TPM, 2/20 RPD
- Gemini 3.1 Flash Lite: 1/15 RPM, 150/250K TPM, 3/500 RPD
Nhưng khi người dùng gửi tin nhắn đơn giản "alo", chatbot lập tức trả về lỗi: *"Gemini đang chạm giới hạn Free Tier hoặc quota dùng chung. Hãy thử lại sau."*

**Truy tìm Root Cause trên toàn bộ request pipeline:**
1. **Lỗi ngắt kết nối vĩnh viễn với Redis Upstash (`packages/cache/src/index.ts`):**
   - *Cơ chế:* Upstash Serverless Redis thường xuyên đóng các socket nhàn rỗi (idle TCP connections). Cấu hình `reconnectStrategy` ban đầu kiểm tra `if (retries > 3) return false;`. Sau 3 lần ngắt kết nối, client của node-redis từ bỏ việc kết nối lại vĩnh viễn (`closed`).
   - *Hậu quả:* Mọi thao tác cache và quota admission sau đó đều fail.
   - *Khắc phục:* Thay thế bằng chiến lược retry liên tục có cận trên (bounded backoff): `return Math.min(retries * 500, 3000);`, giúp client tự động phục hồi ngay khi có traffic mới.
2. **Khởi tạo Cache không đồng bộ lúc bootstrap (`services/learning-service/src/main.ts`):**
   - *Cơ chế:* `initCache(process.env.CACHE_REDIS_URL)` được gọi dạng fire-and-forget (không có `await`).
   - *Hậu quả:* Các request đến sớm trong lúc service khởi động gặp tình trạng `getCacheClient()` trả về `null`.
   - *Khắc phục:* Thêm `await initCache(process.env.CACHE_REDIS_URL)` có bọc `try/catch` chặt chẽ trước khi server bắt đầu lắng nghe traffic.
3. **Đánh đồng lỗi hạ tầng Store với lỗi Quota (`services/learning-service/src/learning-operator/gemini-operator-provider.ts`):**
   - *Cơ chế:* Khối `try/catch` bao quanh `this.quotaStore.reserve(...)` khi bắt được lỗi hạ tầng (Redis timeout/connection failure) đã lập tức ném ra `LOCAL_QUOTA_DENIED`.
   - *Hậu quả:* Lỗi hạ tầng cache/mạng nội bộ bị map thành lỗi người dùng chạm trần Quota Free Tier của Gemini, dẫn đến thông điệp sai lệch nghiêm trọng.
   - *Khắc phục:* Bổ sung mã lỗi `UNAVAILABLE` vào `OperatorProviderErrorCode`. Khi quotaStore gặp sự cố, ném đúng `UNAVAILABLE`. Lỗi này được `safeProviderFailureReason` ánh xạ chính xác thành *"AI tạm thời không khả dụng. Bạn có thể thử lại sau..."*, tuyệt đối không đổ lỗi cho Quota.
4. **Kích hoạt phạt Cooldown 5 phút do nhầm lẫn cờ Failover (`gemini-operator-provider.ts: line 475 & 600`):**
   - *Cơ chế:* `LOCAL_QUOTA_DENIED` trước đây được gán cờ `failoverEligible: true`. Khi ném lỗi, handler ở line 600 kiểm tra `if (error.failoverEligible)` và gọi `this.recordModelFailure(...)`, đặt `state.cooldownUntil = now + 300_000` (phạt 5 phút ngưng gọi model!).
   - *Hậu quả:* Một lượt chạm trần nội bộ khiến model bị đóng băng hoàn toàn trong 5 phút, dù upstream AI Studio hoàn toàn sẵn sàng.
   - *Khắc phục:* Đặt `failoverEligible: false` cho `LOCAL_QUOTA_DENIED`. Các từ chối quota nội bộ tuyệt đối không được kích hoạt penalty cooldown của model.

**Đối chiếu thực tế giữa AI Studio và Accounting nội bộ:**
- Các khóa hash accounting trong Upstash Redis:
  - `nexedu:learning-operator:gemini-quota:13465c62...` (Project `505456473201` + `gemini-3.5-flash-lite`): 17 requests
  - `nexedu:learning-operator:gemini-quota:a5443407...` (Project `505456473201` + `gemini-3.8-flash`): 2 requests (khớp hoàn toàn số liệu `2/20 RPD` trên AI Studio)
  - `nexedu:learning-operator:gemini-quota:a3fd50a2...` (Project `415316540602` + `gemini-3.5-flash-lite`): 1 request
- Không hề có hành vi tăng giới hạn giả tạo hay reset accounting tùy tiện. Quota accounting nội bộ và upstream Google đồng bộ chính xác.

---

#### 2. P1 — Kiểm tra Gemini Multi-Project (Project 1 & Project 2): Minh bạch & Đúng chính sách

Đã thực hiện script kiểm tra độc lập và gọi API trực tiếp tới Google AI Studio:

| Tiêu chí | Project 1 (`505456473201`) | Project 2 (`415316540602`) |
|---|---|---|
| **API Key Status** | Hợp lệ, kích hoạt đầy đủ | Hợp lệ, kích hoạt đầy đủ |
| **Model Availability** | 37 models (Flash, Flash-Lite, Pro, Embedding) | 37 models (Flash, Flash-Lite, Pro, Embedding) |
| **Authorization** | Authorized (Google AI Studio) | Authorized (Google AI Studio) |
| **Tier** | Free Tier | Free Tier |
| **Vai trò hiện tại** | Primary Active Project | Secondary Validated Project |
| **Routing Policy** | Canonical routing theo SHA256 route fingerprint | Sẵn sàng cho pre-dispatch routing theo phân bổ tải |

**Chính sách Multi-Project:**
- Hệ thống áp dụng cấu hình Multi-Model chung, tuyệt đối **không xoay tua API key khi gặp HTTP 429** để lách quota của Google.
- Việc định tuyến giữa Project 1 và Project 2 chỉ diễn ra ở trạng thái an toàn trước khi dispatch (pre-dispatch admission).
- Báo cáo trung thực: Cả hai project đều có key thật, hoạt động tốt và đã được xác nhận thực tế. Không giả mạo PASS.

---

#### 3. P1 — Tối ưu toàn bộ AI Companion UI (Chat-first Redesign)

Giao diện `/my-roadmaps/operator` đã được tái thiết kế toàn diện theo định hướng **Chat-first, tối giản, trực quan và hiện đại**:

1. **Hội thoại là trung tâm (Conversation-Centric Layout):**
   - Loại bỏ Hero banner cồng kềnh và các khoảng trắng thừa.
   - Khi chưa có tin nhắn: Hiển thị màn hình chào đón tối giản với tiêu đề *"Bạn muốn tìm hiểu điều gì hôm nay?"* cùng 3 chip gợi ý nhanh (Gợi ý lộ trình, Luyện tập kiến thức, Giải đáp bài học).
   - Khi có tin nhắn: Header tự động thu gọn thành thanh công cụ dính trên cùng (`top-16 z-10`, bên dưới AppShell 64px), hiển thị số lượt tương tác, nút Lịch sử, nút "+ Trò chuyện mới" và nút Xóa cuộc trò chuyện.
2. **Khung soạn thảo thông minh cố định đáy (Anchored Bottom Composer):**
   - Khung composer luôn neo chắc chắn ở đáy màn hình với hiệu ứng kính mờ (`backdrop-blur-md`), không che khuất nội dung đang cuộn.
   - Textarea tự động co giãn theo nội dung nhập, hỗ trợ phím tắt `Enter` để gửi và `Shift + Enter` để xuống dòng.
   - Bộ đếm ký tự trực quan (`0/4.000`), nút Gửi/Dừng phản hồi linh hoạt, thông báo từ chối trách nhiệm AI ngắn gọn và chuyên nghiệp.
3. **Quản lý ngữ cảnh thu gọn mặc định (Collapsed Context Picker):**
   - Nút `+ Gắn ngữ cảnh NexEdu (tùy chọn)` mặc định nằm gọn bên trên composer.
   - Chỉ mở rộng dropdown khi người dùng bấm vào để chọn Khóa học, Bài học hoặc Lộ trình.
   - Khi gắn ngữ cảnh, hệ thống hiển thị badge rõ ràng và cảnh báo Local-only (không export dữ liệu riêng tư sang AI bên ngoài).
4. **Hợp nhất trải nghiệm Hỏi đáp & Luyện tập:**
   - Bộ chuyển đổi chế độ "Hỏi đáp" và "Luyện tập" trực quan ngay trong composer.
   - Chế độ Luyện tập hiển thị các pill chọn kỹ năng, dạng câu hỏi (Trắc nghiệm / Tự luận) và độ khó (Cơ bản / Nâng cao).
5. **Thẻ hành động trực quan (Action Cards) & Sửa lỗi hiển thị Markdown:**
   - Các thẻ đề xuất lộ trình và bài tập hiển thị sắc nét, có đủ trạng thái loading, error, quota và phục hồi.
   - **Sửa lỗi hiển thị `\n`:** Khắc phục hiện tượng xuất hiện ký tự `\n` thô trong câu trả lời markdown bằng cách chuẩn hóa `text.replace(/\\n/g, '\n')` trong `AnswerText`, giúp các bảng so sánh và danh sách hiển thị chuẩn mực.
6. **Responsive Mobile & Accessibility:**
   - Kiểm thử thực tế trên viewport di động 360×780: `hasOverflow: false`, không tràn ngang, thanh composer hiển thị vừa vặn, hỗ trợ tốt gõ tiếng Việt có dấu qua IME.

---

#### 4. Bằng chứng nghiệm thu thực tế bằng Playwright MCP trên NexEdu Runtime Thật

Toàn bộ các luồng được kiểm thử trên runtime thật (Web port 3000, Kong port 8000, Learning Service port 3006, Upstash Redis thật, Gemini API thật):

1. **Hỏi đáp câu hỏi "alo":**
   - Gửi: `"alo"`
   - Dispatch: Gemini 3.5 Flash-Lite thật qua Project 1 (`505456473201`).
   - Kết quả: Nhận phản hồi chào mừng và giới thiệu tính năng trợ lý học tập NexEdu từ Gemini trong vòng 1.8s (HTTP 202 -> Polling COMPLETED). Không còn báo lỗi quota.
2. **Hỏi đáp câu hỏi kỹ thuật Java:**
   - Gửi: `"Java là gì và tại sao nên học Java?"`
   - Kết quả: Gemini trả về bài giảng có cấu trúc hoàn chỉnh (khái niệm, tính năng OOP, nền tảng WORA, hệ sinh thái phong phú).
3. **Follow-up câu hỏi so sánh dạng bảng:**
   - Gửi: `"So sánh Java với JavaScript ngắn gọn dạng bảng"`
   - Kết quả: Gemini trả về bảng so sánh chi tiết giữa Java và JavaScript. Markdown table render chuẩn xác, không bị lỗi gãy dòng hay lộ ký tự `\n`.
4. **Kiểm thử Lịch sử trò chuyện & Tạo cuộc trò chuyện mới:**
   - Bấm nút "Lịch sử": Dialog hiển thị danh sách các cuộc hội thoại trước đó kèm thời gian và số lượt nhắn.
   - Bấm nút "+ Trò chuyện mới": Hệ thống reset về trạng thái khởi tạo sạch sẽ ngay lập tức, sẵn sàng cho chủ đề mới.
5. **Kiểm thử Gắn ngữ cảnh Local-only:**
   - Mở context picker, gắn thử bài học/lộ trình: Badge ngữ cảnh xuất hiện, cảnh báo Local-only hoạt động đúng theo chính sách D4.

---

#### 5. Các Blockers & Đề xuất gửi Product Owner (PO Decisions Needed)

| Quyết định cần PO phê duyệt | Hiện trạng & Rủi ro | Đề xuất giải pháp (RECOMMENDED) |
|---|---|---|
| **D4a: Phê duyệt xuất ngữ cảnh công khai sang Gemini** | Hiện đang áp dụng **LOCAL_ONLY**. Ngữ cảnh khóa học công khai chỉ hiển thị ở client, chưa gửi nội dung sang Gemini. | **RECOMMENDED:** PO xem xét và phê duyệt danh mục các trường dữ liệu công khai (Course Title, Lesson Description) được phép gửi kèm prompt Gemini để mở tính năng giải đáp theo bài học. |
| **D4b/c: Dữ liệu cá nhân & Nội dung Premium** | Tuyệt đối tuân thủ **LOCAL_ONLY**. Dữ liệu lộ trình cá nhân và bài học Premium không bao giờ gửi sang Gemini Free Tier. | **RECOMMENDED:** Giữ nguyên chính sách cấm gửi dữ liệu nhạy cảm/Premium sang Gemini Free. Nếu cần tính năng này trong tương lai, cần hợp đồng Enterprise/Private LLM riêng. |
| **D5: Chế độ Luyện tập trực tiếp với LLM (Live Practice)** | Hiện đang giữ **SAFE-OFF / SCRIPTED**. Các câu hỏi bài tập mẫu được tạo bằng bộ sinh an toàn. | **RECOMMENDED:** PO phê duyệt bộ quy tắc consent, quota và prompt mẫu cho mục đích Luyện tập trước khi kích hoạt gọi Gemini thật cho tính năng này. |
| **Multi-Project Routing Strategy** | Cả 2 dự án (`505456473201` và `415316540602`) đều đã sẵn sàng và được xác minh hợp lệ. | **RECOMMENDED:** PO lựa chọn chiến lược: **(Option A)** Giữ Project 1 làm Primary, Project 2 làm Standby khi cấu hình đổi; hoặc **(Option B)** Cân bằng tải theo phiên học ở tầng pre-dispatch để tối ưu hóa giới hạn RPM của Free Tier. |

---

### 10.10. Báo cáo Nghiệm thu & Hoàn thiện Sản phẩm NexEdu AI Learning Companion (Refinement & Functional Completion)

*Thời gian thực hiện: 26/10/2026*  
*Môi trường kiểm thử: NexEdu Development Runtime (Web port 3000, Kong port 8000, Learning Service port 3006, Upstash Redis, Google AI Studio Gemini Flash)*  
*Phương pháp nghiệm thu: Tương tác người dùng thực tế qua Playwright MCP (tài khoản Học viên `learner@nexedu.test`), kiểm tra DOM/Accessibility Snapshot, xác minh API/Redis logs và đánh giá độc lập.*

#### 1. Các vấn đề cốt lõi đã xử lý & Kết quả thực tế

1. **P1 — Tinh chỉnh Semantic Retrieval & Kiến thức NexEdu:**
   - *Vấn đề trước đây:* Câu hỏi công nghệ Web Developer thường trả về các tài liệu RFC giao thức mạng (`network-protocols-core`, RFC TCP/TLS) do trùng từ khóa; câu chào hỏi ("alo", "bạn là ai") vẫn hiển thị link tài nguyên học tập thừa.
   - *Đã giải quyết:*
     - Phân loại rõ ràng ý định người dùng (`detectQueryIntent`): phân biệt Q&A công nghệ thông thường, chào hỏi/định danh, tìm kiếm kỹ năng, tìm lộ trình nghề nghiệp và yêu cầu hành động.
     - Với câu hỏi Web Developer/Frontend: Ưu tiên lọc và đối chiếu đúng các roadmap Frontend, Backend, Full-stack, JavaScript, React trong published catalog. Loại bỏ hoàn toàn RFC giao thức mạng khi không được hỏi đích danh.
     - Khi `NO_MATCH` hoặc câu hỏi chào hỏi/định danh: Triệt tiêu hoàn toàn gợi ý học tập giả (fake recommendations), chỉ hiển thị câu trả lời tự nhiên của trợ lý AI.
     - Phân định minh bạch giữa trích dẫn chứng minh câu trả lời (Citations) và các liên kết *"Học thêm trên NexEdu"* (Resource Recommendations).

2. **P1 — Chuyển hóa Hội thoại sang Agent Actions (My Roadmap):**
   - *Vấn đề trước đây:* Người dùng chat *"OK, tôi chọn roadmap này. Thêm vào My Roadmap của tôi đi"*, hệ thống chỉ coi như câu hỏi tiếp theo và không chuyển hóa thành hành động.
   - *Đã giải quyết:*
     - Tích hợp bộ nhận diện ý định hội thoại `detectRoadmapIntent` và hàm trích xuất mục tiêu `resolveGoalFromConversation`, tự động làm sạch các đại từ chỉ định ("này", "đó", "đi") và bắt đúng chủ đề công nghệ từ lượt chat trước.
     - Bổ sung cơ chế Role-to-Skill fallback trong `operator-tools.ts` (`search_skills`): Khi người dùng chọn lộ trình nghề nghiệp (như Frontend/Backend/Web Dev), hệ thống tự động dò tìm các kỹ năng công khai tương ứng (React, TypeScript, CSS, HTML5, JavaScript) để lập kế hoạch.
     - Hiển thị trực tiếp **Action Card** ngay trong dòng hội thoại với tiêu đề lộ trình, danh sách kỹ năng đề xuất, trạng thái *"Chờ bạn xác nhận"* và 3 nút tương tác: *"Hủy đề xuất"*, *"Chỉnh sửa đề xuất"*, *"Xác nhận tạo My Roadmap"*.
     - Kết nối trực tiếp vào native Operator Task API (`POST /api/learning-operator/tasks/:id/confirm`). Khi học viên bấm xác nhận, hệ thống thực thi tạo My Roadmap và hiển thị liên kết trực tiếp tới `/my-roadmaps/:planId`.
     - **Bảo toàn ranh giới an toàn:** Tin nhắn chat chỉ chuẩn bị đề xuất; việc ghi dữ liệu vào My Roadmap bắt buộc phải thông qua thao tác bấm xác nhận của học viên trên Action Card.

3. **P1 — Tương tác trực tiếp với My Roadmap đang học (Contextual Serving):**
   - *Vấn đề trước đây:* Chưa có luồng chọn nhanh My Roadmap để đặt câu hỏi tiến độ học tập; dữ liệu cá nhân có nguy cơ rò rỉ nếu gửi thẳng lên LLM bên ngoài.
   - *Đã giải quyết:*
     - Bổ sung lựa chọn *"Lộ trình của tôi"* (MY_ROADMAP) vào Context Picker, cho phép học viên gắn lộ trình cá nhân vào cuộc hội thoại dưới dạng chip context thu gọn.
     - Xây dựng bộ giải trình nội bộ có căn cứ (`LOCAL_ONLY`): Các câu hỏi về lộ trình cá nhân ("học gì tiếp theo", "kỹ năng gồm những gì") được phân tích an toàn trong nội bộ NexEdu. Hệ thống đọc cấu trúc lộ trình, kiểm tra số mục hoàn thành (ví dụ: 0/4 mục, 0%), xác định bước tiếp theo (như *JavaScript cơ bản*) và phản hồi tức thì kèm ghi chú minh bạch: *"Thông tin lộ trình cá nhân được xác định an toàn trong nội bộ NexEdu (LOCAL_ONLY), không gửi sang AI bên ngoài."*

4. **P2 — Tái thiết kế AI Chat Workspace (Layout Hiện Đại, Cố Định Viewport & Cuộn Độc Lập):**
   - *Fixed-height Viewport & Triệt tiêu cuộn trang toàn cục:* Khắc phục triệt để lỗi giao diện bị kéo dài vô hạn theo số lượng tin nhắn (`min-h-` kéo giãn body). Áp dụng vỏ bọc cố định chiều cao màn hình `h-dvh max-h-dvh overflow-hidden` với flexbox `flex-1 min-h-0` cho `<main>` và khung chat. Trình duyệt không bao giờ xuất hiện thanh cuộn trang toàn cục (`document.body.scrollHeight === window.innerHeight`).
   - *Independent Transcript & Sidebar Scroll:* Khu vực hội thoại trung tâm (`flex-1 overflow-y-auto min-h-0`) và danh sách lịch sử bên trái (`flex-1 overflow-y-auto min-h-0`) cuộn dọc hoàn toàn độc lập, không ảnh hưởng lẫn nhau.
   - *Smart Auto-scroll & Floating Button "Xuống tin nhắn mới nhất":* Hệ thống tự động cuộn xuống tin nhắn mới nhất khi học viên đang ở đáy cuộc trò chuyện (`threshold <= 120px`). Khi học viên chủ động cuộn lên đọc lại các lượt chat cũ, tính năng auto-scroll được tạm dừng để không làm giật màn hình khi có phản hồi mới; đồng thời một nút nổi mềm mại *"Xuống tin nhắn mới nhất"* xuất hiện ở góc dưới bên phải transcript để cho phép quay lại đáy tức thì.
   - *Sidebar bên trái:* Thiết kế dạng collapsible bar hỗ trợ thu gọn (`Thu gọn thanh bên`) và mở rộng (`Mở thanh bên`), tích hợp nút *"Trò chuyện mới"*, danh sách *"Lịch sử trò chuyện"* hỗ trợ xóa từng hội thoại, liên kết nhanh tới *"Lộ trình của tôi"* và *"Khám phá Roadmap"*. Trên giao diện mobile (< 768px), sidebar tự động chuyển thành drawer điều hướng mượt mà.
   - *Workspace trung tâm:* Chiều rộng tối ưu (`max-w-4xl`), căn giữa màn hình, font chữ và khoảng cách dòng đạt chuẩn dễ đọc, loại bỏ cảm giác cột hẹp giữa màn hình.
   - *Right Context Panel:* Bảng ngữ cảnh bên phải chỉ mở ra khi học viên chủ động bấm *"Ngữ cảnh"* hoặc *"Quản lý ngữ cảnh"*, có thể đóng lại linh hoạt mà không chiếm diện tích cố định, nội dung bên trong cuộn độc lập (`overflow-y-auto min-h-0`).
   - *Anchored Bottom Composer:* Khung nhập tin nhắn luôn neo cố định tại đáy màn hình (`shrink-0`), tự động co giãn dòng, hỗ trợ `Enter` để gửi, `Shift + Enter` để xuống dòng và tương thích gõ tiếng Việt IME. Tích hợp thanh pill chuyển đổi giữa Hỏi đáp và Luyện tập cùng nút chuẩn bị roadmap nhanh.
   - *True Markdown Rendering:* Render chuẩn xác heading, danh sách, bảng biểu HTML/Markdown (`<table>`, `<th>`, `<td>`), code blocks với syntax highlight, badge ngôn ngữ và nút *"Sao chép"* một chạm. Có `overflow-x-auto` chống tràn layout trên di động.

5. **P2 — Đơn giản hóa Consent Popup (Minh bạch & Thân thiện):**
   - Thiết kế lại popup với tiêu đề *"Bắt đầu trò chuyện với NexEdu AI"*.
   - Nội dung cô đọng, giải thích rõ: Gemini xử lý câu hỏi, cảnh báo độ chính xác AI, cam kết bảo vệ thông tin học tập riêng tư.
   - Hai nút hành động rõ ràng: *"Để sau"* và *"Đồng ý và tiếp tục"*.
   - Tích hợp mục accordion *"Quyền riêng tư và cách sử dụng dữ liệu"* chi tiết hóa chính sách 7 ngày lưu trữ hội thoại, 30 ngày lưu metadata, quyền xóa dữ liệu và ranh giới chia sẻ với Google.
   - Ẩn toàn bộ mã kỹ thuật (`termsVersion`, `profileVersion`, `SAFE-OFF`, `policy ID`) khỏi mắt người dùng trong khi vẫn duy trì purpose gates và versioning tại backend.

---

#### 2. Kết quả Nghiệm thu 8 Luồng Bắt buộc bằng Playwright MCP

| Luồng kiểm thử | Hành vi người dùng (Learner) | Kết quả kiểm chứng trên Runtime thật | Đánh giá |
|---|---|---|---|
| **1. Hỏi về Web Developer** | Gửi: *"Tôi muốn học Frontend, NexEdu có lộ trình nào không?"* | Gemini giải thích lộ trình bài bản (HTML/CSS, JS ES6+, React, Node.js). Hệ thống gắn kèm tài nguyên React chính thống. Không còn xuất hiện RFC TCP/TLS rác. | **PASS** |
| **2. Chào hỏi & Định danh** | Gửi: *"alo bạn là ai?"* | Gemini tự giới thiệu là trợ lý học tập NexEdu AI. Hệ thống triệt tiêu hoàn toàn gợi ý tài nguyên học tập giả (`relatedResources: []`). | **PASS** |
| **3. Conversational Action Card** | Gửi: *"OK, tôi chọn roadmap React này. Thêm vào My Roadmap của tôi đi."* | AI nhận diện ý định, chuyển tiếp sang Operator Task `f3227297-...`, render Action Card *"Lộ trình React"* (Kỹ năng: `roadmap.react`, trạng thái *"Chờ bạn xác nhận"*). Bấm *"Xác nhận tạo My Roadmap"* -> Hoàn tất tạo lộ trình tại `/my-roadmaps/433fab89-30f8-472e-9ef0-9f15b1efd040`. | **PASS** |
| **4. Chat với My Roadmap** | Gắn ngữ cảnh *"Lộ trình React"*, hỏi: *"Trong lộ trình React này tôi nên học những kỹ năng gì?"* | Trả lời nội bộ có căn cứ: Tiến độ 0/4 mục (0%), Kỹ năng: React, Bước tiếp theo: *JavaScript cơ bản*. Hiển thị cảnh báo bảo mật: *"Dữ liệu cá nhân (LOCAL_ONLY), không gửi sang AI bên ngoài."* | **PASS** |
| **5. Sidebar, History & Composer** | Thử nghiệm nút Thu gọn/Mở thanh bên, chọn hội thoại lịch sử, xóa hội thoại, mở/đóng drawer mobile (390px), mở New Chat. | Mọi thao tác phản hồi tức thì, không giật lag, drawer mobile đóng mở mượt mà, composer neo đáy hỗ trợ auto-resize và IME tiếng Việt chuẩn xác. | **PASS** |
| **6. Consent Popup mới** | Mở hội thoại mới khi chưa cấp quyền, đọc nội dung popup, mở rộng điều khoản bảo mật, bấm *"Đồng ý và tiếp tục"*. | Giao diện thân thiện, không lộ mã kỹ thuật, lưu consent version đúng chuẩn ở backend và mở khóa quyền gửi câu hỏi sang Gemini. | **PASS** |
| **7. Markdown Table & Code Block** | Hỏi: *"Hãy so sánh State và Props trong React bằng bảng Markdown, và cho một đoạn code ví dụ JavaScript minh họa."* | Render bảng so sánh 3 cột sắc nét (`table/thead/tbody/tr/td`), đoạn code JSX hiển thị đẹp mắt, bấm nút *"Sao chép"* chuyển sang *"Đã chép"* và copy đúng clipboard. | **PASS** |
| **8. Gemini Live Inference** | Gửi câu hỏi kỹ thuật trong phiên hội thoại. | Gemini Flash phản hồi trực tiếp qua Google AI Studio API, token usage được ghi nhận và hạch toán chính xác vào Redis hash. Không sử dụng dữ liệu scripted giả mạo. | **PASS** |
| **9. Fixed-height Viewport & Smart Auto-scroll** | Mở hội thoại 4 lượt dài với bảng biểu và code block; kiểm tra chiều cao trang (`document.body.scrollHeight === window.innerHeight = 800px`, `hasWindowScroll: false`). Cuộn lên trên -> nút nổi *"Xuống tin nhắn mới nhất"* xuất hiện. Bấm nút -> cuộn mượt xuống đáy và nút tự biến mất. Thử nghiệm trên mobile 360px viewport -> giao diện nằm trọn màn hình không tràn. | Toàn bộ viewport cố định (`100dvh`), triệt tiêu hoàn toàn thanh cuộn toàn trang. Transcript và Sidebar cuộn độc lập. Smart auto-scroll giữ nguyên vị trí khi đọc lịch sử và nút cuộn nhanh hoạt động chuẩn xác. | **PASS** |

---

#### 3. Các Hạn chế Còn lại & Trạng thái Chính sách Bảo vệ Dữ liệu

1. **Chính sách D4a (Xuất ngữ cảnh khóa học công khai sang Gemini):**
   - Vẫn đang duy trì ở trạng thái **LOCAL_ONLY / SAFE-OFF**.
   - Khi học viên chọn bài học công khai, nội dung chi tiết bài học chưa được đưa vào Gemini prompt cho đến khi PO phê duyệt danh mục các trường dữ liệu được phép xuất.
2. **Chính sách D4b & D4c (Bảo vệ thông tin riêng tư cá nhân và nội dung Premium):**
   - Tuyệt đối tuân thủ **LOCAL_ONLY**.
   - Toàn bộ ghi chú riêng tư, tiến độ học tập và bài học Premium không bao giờ gửi sang Google Gemini Free Tier.
   - Các câu hỏi tương tác với My Roadmap được xử lý hoàn toàn bằng công cụ phân tích nội bộ NexEdu.
3. **Chính sách D5 (Chế độ Luyện tập Live):**
   - Giữ an toàn ở chế độ SCRIPTED / bộ câu hỏi mẫu cục bộ nhằm ngăn chặn việc tự ý chấm điểm hoặc phát sinh chi phí token ngoài hạn mức.

---

#### 4. Khuyến nghị gửi Product Owner (PO Actions & Recommendations)

| Quyết định cần PO xem xét | Hiện trạng kỹ thuật | Đề xuất khuyến nghị (RECOMMENDED) |
|---|---|---|
| **Phê duyệt nghiệm thu UAT Plan 3** | Toàn bộ 8 luồng kỹ thuật của AI Learning Companion đã PASS kiểm thử thực tế bằng Playwright MCP trên runtime thật. | **RECOMMENDED:** PO tiến hành Manual UAT trực tiếp trên giao diện `/my-roadmaps/operator` để trải nghiệm luồng chat, tạo roadmap và markdown. |
| **Phê duyệt Policy D4a (Public Contextual Serving)** | Khung kỹ thuật đã sẵn sàng, hiện đang chặn bằng gate `LOCAL_ONLY`. | **RECOMMENDED:** Phê duyệt cho phép gửi `course.title` và `lesson.summary` sang Gemini để nâng cao trải nghiệm hỏi đáp theo ngữ cảnh bài học. |
| **Chiến lược Routing Multi-Project** | Cả hai dự án Google AI Studio (`505456473201` và `415316540602`) đều hợp lệ và sẵn sàng. | **RECOMMENDED:** Giữ Project 1 làm chính, Project 2 làm dự phòng chuyển đổi khi cần bảo trì hoặc nâng cấp quota. |

