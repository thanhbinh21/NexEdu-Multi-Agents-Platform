# Canonical Finding Registry

**Current count:** 38 findings (31 technical/domain baseline + 7 Product/Edu/AI delta findings).

## 1. Priority và decision taxonomy

- **P0:** exploit/financial integrity/core learning journey impossible hoặc historical evidence không đáng tin; release blocker.
- **P1:** journey lớn bị hỏng, serious data/reliability/operability risk; phải xử lý trước MVP pilot.
- **P2:** partial capability, UX/test/scale gap có workaround; xử lý theo dependency.
- **P3:** polish/optimization chỉ làm sau measurement.
- **KEEP:** nền tảng đúng, bảo vệ và mở rộng có kiểm soát.
- **IMPROVE:** giữ boundary/model chính, bổ sung invariant/gate.
- **REPLACE:** semantics/model hiện tại không thể sửa an toàn bằng patch nhỏ.
- **REMOVE:** bỏ khỏi product surface/current deployment.
- **DEFER:** có thể có giá trị nhưng không thuộc core phase.

Mỗi record bên dưới có đủ: problem, evidence, actor, current/expected behavior, impact, root cause, category, priority, dependencies, thesis relevance, AI opportunity và decision.

## 2. Post-Phase-1 status overlay

> **As of:** 2026-08-19 · live baseline `HEAD 0f40953`. Nội dung finding gốc bên dưới được giữ làm provenance tại `HEAD e68ec45`; bảng này là current lifecycle state. Evidence chi tiết nằm trong [Phase 1 closeout](../phases/phase-01/README.md#144-closeout-evidence-và-finding-registry), [Phase 2 plan](../phases/phase-02/README.md) và [Phase 3 plan](../phases/phase-03/README.md).

| State | Findings | Ghi chú current |
|---|---|---|
| `CLOSED` by Phase 1 | SEC-001, AUTH-001, SEC-002, SEC-003, MEDIA-001, PROD-002, AI-002, UX-001, UX-003, API-001, OPS-001, DOC-001, OPS-002 | Giữ regression gates; không reopen trừ khi có live regression evidence. |
| `CLOSED in repository / rollout safe-off` | FIN-001 | Payout enablement vẫn cần production data-readiness approval riêng. |
| `CONTAINED; RESTORE in Phase 3` | PROD-001 | Broken Q&A surface đã bị remove/redirect; minimal Learning-owned Q&A là Phase 3 scope. |
| `PARTIAL` | TEST-001 | Phase 1 đã restore CI/API smoke và critical containment tests; Course/version/migration/browser/a11y coverage vẫn thuộc Phase 2/3. |
| `PARTIAL` | MEDIA-002 | Phase 1 đã close access/ownership containment, nhưng durable provider URL/reference/confirm semantics còn thuộc Phase 2. |
| `OPEN — Phase 2 owner` | EDU-001, EDU-002, EDU-003, EDU-004, COURSE-001, COURSE-002, LEARN-001, CERT-001, PROD-003 | Versioned definition/evidence/completion lifecycle plan tại Phase 2. |
| `OPEN — Phase 2 foundation, Phase 3 learner value` | MEDIA-003 | Provenance/readiness contract ở Phase 2; transcript review/caption/player/accessibility ở Phase 3. |
| `OPEN — Phase 3 owner` | AUTHOR-001, ADMIN-001 | Golden author/support journeys và bounded commands. |
| `OPEN/PARTIAL — Phase 3 then Phase 4` | PAY-001, NOTIF-001, OBS-001, UX-002 | Phase 3 chỉ làm pilot journey/core event/case evidence; platform reconciliation/observability rộng vẫn Phase 4. |

Plan approval không đổi finding state. Chỉ close khi implementation evidence, rollback và residual risk đã được ghi trong phase closeout.

### 2.1 Phase 2/3 implementation checkpoint — 2026-08-20

> Baseline `HEAD 2328cdd` + working tree hiện tại. Đây là implementation overlay, chưa phải closeout; migration/browser/SLO gates còn mở.

| State | Findings | Evidence/residual |
|---|---|---|
| `IMPLEMENTED — EXIT GATE PENDING` | EDU-001, EDU-002, EDU-003, EDU-004, COURSE-001, COURSE-002, LEARN-001, CERT-001, PROD-003, MEDIA-002, MEDIA-003 | CourseVersion, pinned enrollment, evidence/evaluator, assessment, certificate, signed media và approved transcript đã có; chưa chạy migration/backfill/migrated-stack rollback gate. |
| `PARTIALLY IMPLEMENTED` | AUTHOR-001 | reorder/upload progress/transcript/publish có; server revision/autosave/local recovery/two-tab conflict còn thiếu. |
| `PARTIALLY IMPLEMENTED` | ADMIN-001 | ba bounded owner commands/audit có; evidence aggregation/timeline/operator UI còn thiếu. |
| `RESTORED — VERIFICATION PENDING` | PROD-001 | minimal Learning-owned Q&A có ownership/moderation; browser actor matrix và notification coverage còn thiếu. |
| `PARTIAL — PHASE 3/4` | PAY-001, NOTIF-001, OBS-001, UX-002, TEST-001 | core events/UX nền có; browser/a11y/SLO và broad reconciliation/observability thuộc gates còn mở/Phase 4. |

### 2.2 Phase 4 safe-off implementation checkpoint — 2026-08-20

> Đây là handoff record, không phải closeout: mọi write command, production rollout và Phase 4 Exit Gate vẫn bị khóa theo ADR-012. Evidence local: full workspace test/build/Prisma generate/architecture pass; migration của `ops/evidence` chỉ được verify trên PostgreSQL disposable.

| State | Findings | Evidence/residual |
|---|---|---|
| `PARTIALLY IMPLEMENTED — SAFE-OFF` | PAY-001, OBS-001, ADMIN-001 | Dedicated `ops/evidence` DB, canonical correlation/causation envelope, local evidence projection, anomaly owner/timeline, repair/replay preview audit, malformed-event quarantine và low-cardinality metrics đã có. Chưa có owner outbox E2E, execute/verify, DLQ policy, dashboard/alert/SLO window hoặc canary. |
| `PARTIALLY IMPLEMENTED — SOURCE + EMPTY-CHAIN; RUNTIME BLOCKED` | TEST-001 | Node 24 source gates, v2.2 contracts/scorer và run-labelled disposable empty-chain migration đã pass. Chưa có owner Kafka/evidence runtime, fault/recovery truth, sealed custody/split hoặc final research freeze; Phase 5 chưa research-ready. |
| `OPEN — OWNER/PRODUCT DECISION REQUIRED` | PAY-001, NOTIF-001, OBS-001, ADMIN-001 | Refund semantics, repair execution, high-risk approval/capability, SLO thresholds/alert routing và notification completeness cần owner/product approval hoặc external runtime. Không được coi là code-only gap. |
| `OPEN — PHASE 5–7 HANDOFF` | OBS-001, AI-001, TEST-001 | Phase 5 freeze read-only/redacted evidence và deterministic baseline; Phase 6 tạo constrained treatments; Phase 7 evaluation. Không cấp agent write/replay/refund. |

### 2.3 Post-Phase-4 roadmap handoff — 2026-08-25

- **Phase 5 — foundation closure/research baseline:** close hoặc re-scope Phase 2–4 residual; chứng minh migration/backfill/rollback, owner E2E, hero browser/a11y và fault harness; freeze read-only evidence tools, cases, scorer và D0. Không dùng LLM/agent.
- **Phase 6 — constrained AI/Agent treatments:** xây A1 trước; chỉ giữ A2 Investigator + Challenger nếu có incremental hypothesis/pilot evidence. Tool contract chỉ trả sanitized facts, freshness, correlation/causation và audit provenance; không raw payload, direct DB hoặc write command.
- **Phase 7 — controlled thesis experiment/handoff:** chạy held-out/repeated evaluation trên frozen artifacts, báo accuracy/evidence/safety/calibration/cost/latency và negative results.
- **Deferred khỏi thesis critical path:** product AI workflows, MCP, full refund/replay automation, full dashboard/alert/canary và broad production polish.
- **Entry gate Phase 5 còn mở:** clean CI/source freeze, owner outbox/consumer E2E, bounded browser/a11y/security matrix, fault/recovery harness, runtime observation baseline, sealed custody/split và rollback/cleanup rehearsal. Empty-chain migration đã có local disposable evidence nhưng cần giữ checksum trong final manifest.

## 3. P0 findings

### SEC-001 — Student có thể tự cấp role INSTRUCTOR

- **Evidence:** `AuthService.becomeEducator`, `POST api/auth/become-educator`, đồng thời tồn tại InstructorRequest approve/reject; frontend có `becomeEducatorAction`.
- **Actor:** Student, Admin, Instructor.
- **Current / expected:** STUDENT gọi command trực tiếp và được mint token role INSTRUCTOR / chỉ APPROVED request hoặc audited admin override được cấp role.
- **Impact:** elevation of privilege, bypass vetting, mở quyền authoring/earning.
- **Root cause:** hai workflow cùng sở hữu một state transition.
- **Category / priority:** security, authorization, product lifecycle / **P0**.
- **Dependencies:** chọn canonical onboarding state machine; token invalidation policy.
- **Thesis relevance / AI opportunity:** làm hỏng trust của mọi learner/instructor evidence / **NONE**; deterministic authorization.
- **Decision:** **REPLACE** dual path; một command cấp role.

### SEC-002 — Paid learning content không được chặn khi chưa enrollment

- **Evidence:** Learning `getLearnData` gọi enrollment check nhưng vẫn tiếp tục lấy internal curriculum khi false; Course internal curriculum trả content/video.
- **Actor:** unauthorised authenticated user, paid learner, instructor.
- **Current / expected:** biết courseId có thể nhận curriculum/content / entitlement phải được enforce trước mọi paid content response.
- **Impact:** content disclosure, commercial loss, access-control bypass.
- **Root cause:** check được dùng như metadata thay vì guard; authorization phân tán.
- **Category / priority:** security, IDOR, payment entitlement / **P0**.
- **Dependencies:** entitlement policy; Course/Learning internal contract.
- **Thesis relevance / AI opportunity:** dataset/course context có thể bị lộ cho agent / **NONE**.
- **Decision:** **REPLACE** read policy; deny by default.

### SEC-003 — Media read endpoints bypass entitlement

- **Evidence:** Kong public allowlist cho `GET /media/api/media/:id`, `/lesson/:id`, `/file/*`; Media returns URL/metadata without enrollment or course visibility check.
- **Actor:** visitor hoặc user đoán ID/storage key.
- **Current / expected:** asset paid lesson có thể đọc public / delivery URL chỉ mint sau resource-level authorization; public thumbnail tách riêng.
- **Impact:** paid video/file disclosure, IDOR.
- **Root cause:** Media không có purpose/access class; public route được dùng chung cho catalog và protected content.
- **Category / priority:** security, privacy, media / **P0**.
- **Dependencies:** media access classification, entitlement verification design, signed delivery.
- **Thesis relevance / AI opportunity:** tool/context access phải tuân cùng entitlement / **NONE**.
- **Decision:** **REPLACE** public read boundary.

### FIN-001 — Payout không sở hữu earnings đã reserve

- **Evidence:** `InstructorEarning` đổi AVAILABLE→PENDING nhưng schema `Payout` không có allocation relation; admin transition lấy/release PENDING rows theo amount/user.
- **Actor:** Instructor, Admin, finance operator.
- **Current / expected:** nhiều payout đồng thời có thể consume/release earnings của nhau / mỗi payout có immutable allocation rows và settlement evidence.
- **Impact:** trả thiếu/thừa/đúp tiền, khó audit và reconcile.
- **Root cause:** balance state thay cho ledger/allocation aggregate.
- **Category / priority:** financial integrity, data model / **P0**.
- **Dependencies:** payout state machine, migration/reconciliation của pending rows.
- **Thesis relevance / AI opportunity:** incident domain tốt để evaluate read-only diagnosis; write remediation phải deterministic / **READ_ONLY_SUPPORT** sau khi model đúng.
- **Decision:** **REPLACE** payout allocation model.

### EDU-001 — Core completion/certificate journey không khả dụng

- **Evidence:** Assessment chỉ submit session đã tồn tại, không có create route/UI; final assessment luôn required; certificate chỉ evaluate trong `completeLesson`.
- **Actor:** Student, Instructor, Admin/support.
- **Current / expected:** learner không tạo được attempt; nếu quiz được pass sau lesson cuối vẫn không issue / evaluator phải chạy từ mọi evidence change và reconcile.
- **Impact:** không hoàn thành được promised learning outcome; support debt; thesis hero flow không chạy.
- **Root cause:** trigger-driven side effect thay cho explicit completion aggregate; assessment migration dở dang.
- **Category / priority:** education core, lifecycle, reliability / **P0**.
- **Dependencies:** assessment version/attempt, completion policy/evaluator, certificate idempotency.
- **Thesis relevance / AI opportunity:** trực tiếp là hero incident / **HIGH**, nhưng fix deterministic trước agent.
- **Decision:** **REPLACE** lifecycle end-to-end.

### EDU-002 — Mutable curriculum phá historical correctness

- **Evidence:** published Course/Chapter/Lesson mutable; enrollment không pin version; completion so completed rows với `Course.totalLessons`; archived course có thể delete.
- **Actor:** Learner, Instructor, auditor, researcher.
- **Current / expected:** thêm/xóa lesson thay denominator và có thể orphan progress/certificate / learner evidence tham chiếu immutable curriculum version.
- **Impact:** progress thay đổi hồi tố; certificate/experiment không reproducible.
- **Root cause:** content authoring state và published learning definition dùng cùng record.
- **Category / priority:** education domain, data integrity / **P0**.
- **Dependencies:** versioned curriculum, enrollment pinning, migration policy.
- **Thesis relevance / AI opportunity:** ground truth và replay bắt buộc versioning / **AI authoring proposal** chỉ sau versioning.
- **Decision:** **REPLACE** curriculum lifecycle.

### EDU-003 — Assessment không lưu evidence để replay/regrade

- **Evidence:** `AssessmentSession` lưu JSON questions/correctData và score aggregate; submitted answers/item outcomes không persist; concurrent submit read-then-update.
- **Actor:** Learner, Instructor, auditor, thesis evaluator.
- **Current / expected:** history chỉ có summary, không giải thích/recompute / immutable version + answers + append-only grading decisions.
- **Impact:** grading disputes, no historical correctness, research result không tái lập.
- **Root cause:** session prototype được dùng như assessment domain model.
- **Category / priority:** education integrity, research validity / **P0**.
- **Dependencies:** assessment model/state machine, privacy/retention.
- **Thesis relevance / AI opportunity:** bắt buộc cho deterministic vs agent comparison / **HIGH** after evidence substrate.
- **Decision:** **REPLACE** model; không mở rộng JSON session.

## 4. P1 findings

### AUTH-001 — BANNED/SUSPENDED vẫn login/refresh được

- **Evidence:** auth login query/refresh relation không enforce `User.status`; admin có API đổi status.
- **Actor:** banned/suspended user, Admin.
- **Current / expected:** account status không ảnh hưởng token mint / disabled account không được login/refresh và token policy rõ.
- **Impact:** admin control ineffective, security incident persistence.
- **Root cause:** status là metadata, không phải auth invariant.
- **Category / priority:** security/session / **P1**.
- **Dependencies:** token invalidation/session cache policy.
- **Thesis relevance / AI opportunity:** trust substrate / **NONE**.
- **Decision:** **IMPROVE** auth guards.

### PROD-001 — Course Q&A UI tồn tại nhưng backend/gateway 404

- **Evidence:** pages/actions/navigation cho `/qa`; không có service/schema/Kong route; observed `/qa/api/qa/questions` = 404.
- **Actor:** Student, Instructor, Admin.
- **Current / expected:** users thấy full flow nhưng mọi data action fail / Q&A tối giản phải có owner, authorization và lifecycle, hoặc ẩn hoàn toàn.
- **Impact:** broken learning support journey và mất niềm tin.
- **Root cause:** service deletion không có product-surface cutover.
- **Category / priority:** product integration, UX / **P1**.
- **Dependencies:** quyết định owner (không mặc định tạo service mới), course/learning authorization.
- **Thesis relevance / AI opportunity:** Q&A có thể tạo learning signal sau consent/quality controls / **LATER**.
- **Decision:** **REPLACE/RESTORE as PRODUCT_CORE**, scope nhỏ.

### PROD-002 — Community feed là dead non-core surface

- **Evidence:** `/community` pages/actions/nav và `/admin/community`; backend/Kong không có; observed 404.
- **Actor:** Visitor, Student, Admin.
- **Current / expected:** advertised capability dead / core navigation chỉ hiện capability hoạt động.
- **Impact:** UX failure, moderation/data scope không cần thiết.
- **Root cause:** frontend cleanup không theo service retirement.
- **Category / priority:** product scope, UX / **P1** vì live dead routes.
- **Dependencies:** navigation/content cleanup; product decision.
- **Thesis relevance / AI opportunity:** thấp, tạo privacy/moderation noise / **NONE now**.
- **Decision:** **REMOVE** khỏi current core; **DEFER** future community.

### COURSE-001 — Hai publish path có semantics mâu thuẫn

- **Evidence:** generic `updateCourse` nhận status PUBLISHED; dedicated publish auto-publishes chapter và video-backed lesson; guard chỉ đếm lesson/thumbnail/price.
- **Actor:** Instructor, Student, Admin.
- **Current / expected:** cùng trạng thái PUBLISHED tạo output khác nhau; text-only course có thể empty / một publish command validate immutable snapshot.
- **Impact:** catalog course unusable, undefined learner content.
- **Root cause:** state field public mutation thay cho domain command.
- **Category / priority:** course lifecycle, consistency / **P1**.
- **Dependencies:** curriculum versioning/lesson types.
- **Thesis relevance / AI opportunity:** agent proposal cần publish diff/approval boundary / **ASSISTIVE later**.
- **Decision:** **REPLACE** publish semantics.

### COURSE-002 — Counters và delete lifecycle gây drift/orphan

- **Evidence:** chapter cascade delete không recalc totals; lesson/counter writes tách transaction; ARCHIVED course delete không check Learning evidence.
- **Actor:** Instructor, Learner, Admin.
- **Current / expected:** totalLessons/totalDuration sai và learning references orphan / projections rebuildable; evidence-bearing content không hard delete.
- **Impact:** completion sai, analytics sai, broken playback/certificate.
- **Root cause:** denormalized counters được coi là truth; cross-service retention policy thiếu.
- **Category / priority:** data integrity / **P1**.
- **Dependencies:** versioning, projection/reconciliation, retention contract.
- **Thesis relevance / AI opportunity:** incident signals valuable / agent only diagnose after deterministic reconciler.
- **Decision:** **REPLACE** truth model, **KEEP** counters as projection.

### MEDIA-001 — Upload intent không verify ownership/resource

- **Evidence:** presign/external schemas nhận courseId/lessonId; controller không gọi Course ownership/existence; any authenticated user có thể attach IDs.
- **Actor:** authenticated user, Instructor.
- **Current / expected:** arbitrary association/storage namespace / only course owner/admin can create appropriate asset intent.
- **Impact:** namespace abuse, cost, content injection, orphan assets.
- **Root cause:** auth-only route, no resource capability token/internal validation.
- **Category / priority:** authorization, abuse prevention / **P1**.
- **Dependencies:** upload purpose contract, course ownership endpoint/token.
- **Thesis relevance / AI opportunity:** AI-generated assets must use same intent/approval / **NONE for enforcement**.
- **Decision:** **IMPROVE** Media boundary.

### MEDIA-002 — Remote confirm và signed delivery URL không đáng tin

- **Evidence:** non-local missing object không block confirm; `getFileUrl` S3 private returns expiring signed URL rồi stored in DB.
- **Actor:** Instructor, Student.
- **Current / expected:** DB có thể UPLOADED khi object thiếu; URL chết theo thời gian / verify object then store key; mint URL on access.
- **Impact:** broken course content và intermittent playback.
- **Root cause:** upload URL, canonical asset reference và delivery URL bị trộn.
- **Category / priority:** media reliability / **P1**.
- **Dependencies:** media state machine/provider contract.
- **Thesis relevance / AI opportunity:** none.
- **Decision:** **REPLACE** confirm/delivery semantics.

### LEARN-001 — Progress accepts invalid/unqualified completion

- **Evidence:** progress input không clamp/range validation; completeLesson không watch threshold/prerequisite và internal lesson fetch không enforce publication.
- **Actor:** Student, Instructor.
- **Current / expected:** arbitrary progress/complete mutation / completion policy per lesson version, validated server-side.
- **Impact:** certificate evidence không có ý nghĩa giáo dục.
- **Root cause:** generic progress row không gắn typed completion policy.
- **Category / priority:** education rule, validation / **P1**.
- **Dependencies:** lesson type/version/policy.
- **Thesis relevance / AI opportunity:** ground truth quality / **NONE**.
- **Decision:** **REPLACE** completion command semantics.

### PAY-001 — Không có end-to-end reconciliation/refund policy

- **Evidence:** OrderEvent/outbox/DLQ tồn tại nhưng không có correlator; `REFUNDED` enum không có route/effects.
- **Actor:** Student, Instructor, finance/support.
- **Current / expected:** missing entitlement/earning phải tìm thủ công; refund semantics undefined / detect every mismatch and execute approved compensation.
- **Impact:** paid-without-access, revenue mismatch, support escalation.
- **Root cause:** event delivery được coi là completion, không có business reconciliation.
- **Category / priority:** reliability, payment / **P1**.
- **Dependencies:** canonical facts, correlation IDs, refund product decision.
- **Thesis relevance / AI opportunity:** strong incident-research domain / **READ_ONLY diagnosis** after deterministic detector.
- **Decision:** **IMPROVE** with reconciliation; refund scope needs explicit decision.

### OPS-001 — Deployment artifacts còn yêu cầu service đã xóa

- **Evidence:** `scripts/deploy-lightsail.sh` yêu cầu Community/AI env; `.env.production.example`, root `.env.example`, seed comments/config giữ removed DBs; production compose chỉ có 6 service.
- **Actor:** DevOps, developer, operator.
- **Current / expected:** standard deploy can fail before start / one inventory across workspace/compose/Kong/scripts/env.
- **Impact:** deployment blocker/configuration error.
- **Root cause:** retirement không có delete/cutover checklist xuyên artifact.
- **Category / priority:** delivery, docs/config drift / **P1**.
- **Dependencies:** canonical deployment topology.
- **Thesis relevance / AI opportunity:** reliable research environment needs repeatability / **NONE**.
- **Decision:** **IMPROVE** cleanup in Phase 1.

### OPS-002 — CI missing và smoke environment không self-contained

- **Evidence:** `.github/workflows` empty; latest commit deleted CI; smoke 1/9 vì service ports down, trong khi Kong đang chạy.
- **Actor:** Engineer, reviewer, operator, researcher.
- **Current / expected:** green build local không được enforced; runtime test phụ thuộc manual state / repeatable quality gate provisions dependencies or declares preconditions.
- **Impact:** regression risk, non-reproducible thesis runs.
- **Root cause:** delivery pipeline removed during architecture cleanup.
- **Category / priority:** testability, delivery / **P1**.
- **Dependencies:** local/CI runtime profile, test data strategy.
- **Thesis relevance / AI opportunity:** mandatory experiment reproducibility / **NONE**.
- **Decision:** **RESTORE/REPLACE** CI and smoke harness.

### API-001 — Kong auth error vi phạm ApiResponse contract

- **Evidence:** smoke observed 401 body has success/code/message/trace_id but no `data` for Course/Payment protected routes.
- **Actor:** All API clients/frontend.
- **Current / expected:** gateway error shape khác service response / every edge response follows stable `ApiResponse<T>`.
- **Impact:** client branching, contract tests fail.
- **Root cause:** gateway plugin/error transformer không cùng schema.
- **Category / priority:** API contract, integration / **P1**.
- **Dependencies:** Kong response template/contract tests.
- **Thesis relevance / AI opportunity:** tool/API substrate requires machine-readable stable errors / **NONE**.
- **Decision:** **IMPROVE** edge contract.

### TEST-001 — Critical domains không có protective tests đủ sâu

- **Evidence:** 114 tests pass nhưng Auth 3 support-only, Course 3 health/Kafka-only, frontend 0; P0 flows không có tests.
- **Actor:** Engineering, product, research.
- **Current / expected:** suite xanh nhưng không bắt core failures / risk-weighted unit/contract/integration/browser coverage.
- **Impact:** false confidence; regression P0 không bị chặn.
- **Root cause:** test count tăng theo infrastructure modules, không theo business invariants.
- **Category / priority:** testability / **P1**.
- **Dependencies:** target invariants/spec, CI.
- **Thesis relevance / AI opportunity:** baseline/control group cần deterministic tests / **NONE**.
- **Decision:** **IMPROVE** quality gate.

### DOC-001 — Canonical docs mô tả 8 service, source chỉ còn 6

- **Evidence:** root README/old audits/thesis current-state claims còn AI/Community independent; workspace/inventory chỉ 6; gateway Q&A/Community absent.
- **Actor:** Developer, architect, evaluator.
- **Current / expected:** onboarding/plan dựa topology không tồn tại / docs declare date/status/canonicality and derive inventories.
- **Impact:** sai plan, sai deploy, duplicate implementation.
- **Root cause:** docs không có lifecycle/cutover owner.
- **Category / priority:** documentation architecture / **P1**.
- **Dependencies:** this baseline and automated inventory.
- **Thesis relevance / AI opportunity:** invalid system description undermines thesis / **NONE**.
- **Decision:** **REPLACE** current-state docs; retain history.

## 5. P2/P3 findings

### UX-001 — Fake settings/recovery success states

- **Evidence:** forgot-password no action; SecurityPanel comment says backend later then timer success; `/settings` shows “Đã lưu tạm thời”; Display only localStorage.
- **Actor:** Student/Instructor/Admin account holder.
- **Current / expected:** UI implies persisted security/profile behavior / unavailable capability hidden or explicitly local preference.
- **Impact:** trust, account lockout/support.
- **Root cause:** presentation built ahead of contract.
- **Category / priority:** UX/product truth / **P2**.
- **Dependencies:** account capability decision.
- **Thesis relevance / AI opportunity:** none.
- **Decision:** **REMOVE fake actions**, later **REPLACE** real flows.

### AUTH-002 — Instructor evidence media registration silently fails

- **Evidence:** Auth submits `{sourceUrl}` to Media external endpoint expecting filename/sourceType/externalUrl; catches error and stores raw value.
- **Actor:** Applicant, Admin reviewer.
- **Current / expected:** failed integration hidden / validated evidence reference or explicit upload failure.
- **Impact:** inconsistent documents, unreliable review evidence.
- **Root cause:** cross-service contract drift and swallowed error.
- **Category / priority:** integration/data quality / **P2**.
- **Dependencies:** instructor request media policy.
- **Thesis relevance / AI opportunity:** none.
- **Decision:** **IMPROVE** contract or keep URL explicitly; no silent fallback.

### API-002 — Internal APIs không đồng nhất response contract

- **Evidence:** Learning internal enrollment/completion responses thiếu full ApiResponse fields ở một số paths.
- **Actor:** Course/other internal consumers, ops tooling.
- **Current / expected:** callers handle bespoke shape / stable typed internal contract or explicitly versioned alternative.
- **Impact:** integration brittleness.
- **Root cause:** internal endpoints bypass shared response helper.
- **Category / priority:** API design / **P2**.
- **Dependencies:** API contract inventory.
- **Thesis relevance / AI opportunity:** tool substrate benefits from stable errors / later.
- **Decision:** **IMPROVE**.

### CERT-001 — Certificate thiếu verify/revoke/supersede lifecycle

- **Evidence:** schema unique user/course, no status; reads auth-context; no public minimal verification command.
- **Actor:** Learner, verifier/employer, Admin.
- **Current / expected:** issued row permanent/privately retrievable / public verification + auditable revoke/supersede.
- **Impact:** weak credential trust and correction handling.
- **Root cause:** certificate modeled as side-effect row.
- **Category / priority:** credential lifecycle / **P2**, elevated after EDU-001/002.
- **Dependencies:** CompletionDecision/versioning.
- **Thesis relevance / AI opportunity:** evidence endpoint useful but deterministic.
- **Decision:** **REPLACE** with lifecycle.

### NOTIF-001 — Notification delivery evidence/coverage chưa đủ

- **Evidence:** payment/enrollment handled; completion/certificate producers absent; internal writes without eventId not idempotent; email and in-app share rows.
- **Actor:** Student, Instructor, support.
- **Current / expected:** critical lifecycle changes may be silent / explicit notification intent, delivery attempt/status, dedupe.
- **Impact:** user uncertainty, support load.
- **Root cause:** notification model conflates message and delivery.
- **Category / priority:** reliability/UX / **P2**.
- **Dependencies:** canonical domain events.
- **Thesis relevance / AI opportunity:** agent may summarize after evidence exists, not own delivery.
- **Decision:** **IMPROVE**.

### OBS-001 — Không có cross-service metrics/correlation/reconciliation UI

- **Evidence:** logs/trace IDs and separate admin pages exist; no metrics/alert/SLO/correlation view.
- **Actor:** Operator, support, researcher.
- **Current / expected:** incident investigation manual across logs/DB/admin screens / common evidence graph and deterministic detectors.
- **Impact:** MTTR cao, silent failure, thesis agent không có trustworthy tools.
- **Root cause:** observability built per component, not per business journey.
- **Category / priority:** observability / **P2**, dependency for AI phases.
- **Dependencies:** event/evidence IDs, SLOs.
- **Thesis relevance / AI opportunity:** **HIGH** as read-only agent substrate.
- **Decision:** **IMPROVE** before agent work.

### PERF-001 — Retry sleep blocks Kafka partitions

- **Evidence:** shared `consumeWithRetry` sleeps 5/30/60s inside message handler before republish.
- **Actor:** Operator, learners waiting entitlement.
- **Current / expected:** one poison/transient message delays later messages in same partition / delayed retry mechanism that releases main consumer capacity.
- **Impact:** lag spikes during downstream outage.
- **Root cause:** retry topic delay implemented synchronously.
- **Category / priority:** scalability/reliability / **P2**, promote after measurement.
- **Dependencies:** Kafka topology/lag metrics.
- **Thesis relevance / AI opportunity:** agent can diagnose lag only; fix deterministic.
- **Decision:** **IMPROVE after baseline/load evidence**.

### PERF-002 — Video/upload strategy không hỗ trợ course video thực tế

- **Evidence:** 100 MB single upload, no multipart/resume/transcode/HLS; provider behavior differs.
- **Actor:** Instructor, Student.
- **Current / expected:** large uploads brittle; playback quality undefined / explicitly chosen supported media strategy and QoE targets.
- **Impact:** authoring failure and poor learning experience.
- **Root cause:** storage abstraction mistaken for media pipeline.
- **Category / priority:** product/performance / **P2**.
- **Dependencies:** product video requirements/cost envelope.
- **Thesis relevance / AI opportunity:** low.
- **Decision:** **DECIDE then IMPROVE**; avoid premature platform build.

### UX-002 — Frontend breadth vượt quality capacity

- **Evidence:** 64 pages, 90 client components, 0 tests, 238 lint warnings; duplicate settings, dead routes, >1k-line authoring page.
- **Actor:** All users, frontend engineers.
- **Current / expected:** broad but inconsistent surface / small golden paths with tested state/accessibility.
- **Impact:** regressions, slow iteration, confusing journeys.
- **Root cause:** page-first expansion without capability gates/design system contracts.
- **Category / priority:** UX/maintainability / **P2**.
- **Dependencies:** product scope freeze.
- **Thesis relevance / AI opportunity:** reduce UI noise before research instrumentation.
- **Decision:** **REMOVE/CONSOLIDATE**, then targeted **IMPROVE**.

### AI-001 — MCP/agent write access trước reliability substrate sẽ tăng rủi ro

- **Evidence:** current internal APIs use coarse secret; no evidence graph, tool scopes, approval/rollback protocol; ADR-005 already marks MCP LATER.
- **Actor:** Operator/researcher, any future agent.
- **Current / expected:** no MCP runtime (correct) / only expose stable read tools after deterministic core and observability gates.
- **Impact:** early agent could act on incomplete/unsafe state and invalidate experiments.
- **Root cause:** pressure to equate AI-native with autonomous operations.
- **Category / priority:** research architecture / **P2 guardrail**.
- **Dependencies:** Phase 1–3, threat model, evaluation protocol.
- **Thesis relevance / AI opportunity:** central sequencing decision / **DEFER**.
- **Decision:** **KEEP MCP out of MVP; gate later**.

## 6. Product/Edu/AI delta findings

### UX-003 — Login/register làm mất intent quay lại course

- **Problem:** Visitor bắt đầu enroll từ course detail nhưng sau authentication không quay lại task đang làm.
- **Evidence:** `EnrollButton` chỉ `router.push('/login')`; `LoginForm` redirect ADMIN→`/admin`, còn lại→`/dashboard`; `RegisterForm` redirect `/`; không có `returnTo`/callback contract.
- **Actor:** Visitor, Student.
- **Current behavior:** User phải tự tìm lại course sau login/register.
- **Expected behavior:** Auth flow bảo toàn một allowlisted internal return intent và tiếp tục enroll/payment an toàn.
- **Impact:** tăng drop-off discover→enroll; inconvenience có workaround, không phải core data failure.
- **Category:** **UX / PRODUCT_COMPLETENESS**.
- **Priority:** **P2**.
- **Dependencies:** safe redirect validation; auth/session hardening AUTH-001.
- **AI opportunity:** **NONE**.
- **Thesis relevance:** thấp; golden-path measurement cần intent correlation.
- **Decision:** **IMPROVE**; không thêm OAuth/OTP để giải quyết sai vấn đề.

### PROD-003 — Course promise thiếu learning outcomes và completion/accessibility contract

- **Problem:** Course detail không giúp learner quyết định “sẽ học được gì, phải làm gì để hoàn thành và media có accessible không”.
- **Evidence:** Course schema/detail chỉ có title/description/level/price/curriculum/duration/instructor; không có outcomes, target learner, completion policy, language/caption availability; UI vẫn hứa certificate và Q&A.
- **Actor:** Visitor, Student, Instructor.
- **Current behavior:** Generic description và lesson list thay cho learning contract; claims có thể không đạt được.
- **Expected behavior:** Published CourseVersion có outcomes, learner-facing requirements, completion summary và accurate media/accessibility disclosure.
- **Impact:** enrollment decision kém thông tin, authoring không aligned với assessment, support/trust debt.
- **Category:** **PRODUCT_CORE / EDU_DOMAIN**.
- **Priority:** **P2**, cần đóng trước pilot content quality gate.
- **Dependencies:** CourseVersion, lesson/completion policy, MEDIA-003, EDU-004.
- **AI opportunity:** Draft outcomes/metadata và alignment proposal; instructor approve diff.
- **Thesis relevance:** outcomes là reference để đánh giá evidence, nhưng không phải thesis experiment đầu tiên.
- **Decision:** **IMPROVE** trong Product Core; không dùng marketing copy thay domain field.

### EDU-004 — Assessment là backend residue, chưa phải product lifecycle

- **Problem:** Không actor nào có thể author→publish→start→autosave→submit→review→retry assessment end-to-end.
- **Evidence:** Không có frontend quiz/assessment action/component/page; `AssessmentQuizController` chỉ submit/history/lesson status/course status; không có create-session route; schema chỉ có mutable `AssessmentSession`, không Assessment definition/version/item/answer; final quiz lại hard-gate certificate.
- **Actor:** Student, Instructor, Admin/support.
- **Current behavior:** Session chỉ có thể tồn tại do legacy/manual DB path; submit trả per-answer result transient nhưng history chỉ giữ aggregate.
- **Expected behavior:** Instructor author/configure/preview immutable AssessmentVersion; learner start/autosave/submit/review/retry theo policy; support xem evidence và regrade append-only.
- **Impact:** practice và assessment unusable; trực tiếp giữ EDU-001 ở trạng thái broken; không chứng minh learning outcome.
- **Category:** **PRODUCT_CORE / EDU_DOMAIN / PRODUCT_COMPLETENESS**.
- **Priority:** **P1**; EDU-001/003 vẫn là P0 root integrity/blocker.
- **Dependencies:** EDU-003 evidence model, CourseVersion, completion policy, UI state/accessibility.
- **AI opportunity:** Quiz/explanation draft và practice generation ở **PROPOSAL** mode sau deterministic versioning.
- **Thesis relevance:** cao; cung cấp ground truth cho certificate incident và evaluation.
- **Decision:** **REPLACE** residue bằng lifecycle nhỏ; Question Bank/QTI **DEFER**.

### MEDIA-003 — Transcript pipeline chưa tạo caption/transcript value cho learner

- **Problem:** NexEdu đã tạo transcript artifacts nhưng prerecorded video vẫn không có caption/transcript accessible trong player.
- **Evidence:** Course có `LessonTranscript`, `TranscriptJob`, STT worker, manual/retry server actions; các actions chỉ được export, không có UI consumer; learner `VideoPlayer` không render `<track>` hoặc transcript; search learner support không tìm thấy transcript/subtitle/caption.
- **Actor:** Student (đặc biệt Deaf/hard-of-hearing, cognitive/language needs), Instructor.
- **Current behavior:** Transcript phục vụ AI context/backend nhưng không phục vụ access, review hoặc search; `AUTO_CONTEXT` có thể bị hiểu nhầm là verbatim nếu boundary không rõ.
- **Expected behavior:** Verbatim/approved transcript có provenance và timed segments; player render caption + accessible transcript; AI context luôn labelled/non-display truth.
- **Impact:** accessibility blocker cho video pilot, sunk pipeline value, learner không tra cứu/review nội dung.
- **Category:** **PRODUCT_CORE / UX / EDU_DOMAIN**.
- **Priority:** **P1** trước accessible video MVP; provider-scale optimization vẫn P2.
- **Dependencies:** media entitlement, transcript quality/review state, caption format/player accessibility.
- **AI opportunity:** STT cleanup, timestamp alignment, chapter proposal với human review; không tự công bố low-confidence transcript.
- **Thesis relevance:** evidence-grounded learner AI phụ thuộc content provenance nhưng không thuộc hero incident đầu.
- **Decision:** **IMPROVE/INTEGRATE** pipeline hiện có; không tạo transcript service mới.

### AUTHOR-001 — Authoring thiếu recovery và thao tác cấu trúc tối thiểu

- **Problem:** Instructor có wizard rộng nhưng nhiều thay đổi phụ thuộc manual save và từng-row operation; lỗi/session loss gây rework.
- **Evidence:** `autoSaveTimerRef`/`pendingAutoSave` chỉ được khai báo; chapter reorder action/controller tồn tại nhưng không có UI caller; không có lesson reorder/bulk/clone; upload là single `fetch` không progress/resume; transcript actions không có UI; wizard >1,400 lines.
- **Actor:** Instructor, content operator.
- **Current behavior:** Author có thể tạo course nhỏ bằng nhiều save/upload/edit riêng lẻ, khó recovery/maintain khi content tăng.
- **Expected behavior:** Draft save state rõ, safe autosave hoặc explicit dirty-state recovery; chapter/lesson reorder; persisted upload/processing state; focused publish blockers.
- **Impact:** authoring time/error cao và khả năng mất draft edits; không chứng minh frequency nên không nâng bulk/clone thành core.
- **Category:** **UX / PRODUCT_COMPLETENESS**.
- **Priority:** **P2**.
- **Dependencies:** CourseVersion/draft semantics; media state machine; frontend decomposition/tests.
- **AI opportunity:** Course Composer/bulk proposal chỉ sau structured commands + diff/approval; AI không thay recovery primitives.
- **Thesis relevance:** thấp/trung bình; product AI evaluation cần time-on-task baseline.
- **Decision:** **SIMPLIFY/IMPROVE** autosave/reorder/upload recovery; templates/clone/bulk library **DEFER** tới usage evidence.

### ADMIN-001 — Support không có case view và bounded commands cho core Edu incidents

- **Problem:** Admin có screen theo service nhưng không thể giải quyết một learner case từ đầu đến cuối mà không ghép evidence hoặc can thiệp ngoài product.
- **Evidence:** Admin actions/pages có user/course/review/order event/notification/audit/DLQ/payout/support; không có enrollment/completion/certificate/assessment case query, deterministic re-evaluate/reissue, refund/regrade lifecycle; DLQ payload được hiển thị raw và retry chỉ hỗ trợ một topic.
- **Actor:** Admin, support, finance/course operator, affected learner/instructor.
- **Current behavior:** Paid-without-access, eligible-without-certificate và grading dispute cần đoán state/query DB/log hoặc chỉ đổi ticket status.
- **Expected behavior:** Actor-centered evidence timeline + typed, authorized, reasoned, idempotent commands; mọi override có precondition/audit và không rewrite history.
- **Impact:** MTTR/support load cao; unsafe manual work; core failure không có recovery product.
- **Category:** **ADMIN_SUPPORT / PRODUCT_CORE**.
- **Priority:** **P1** cho pilot supportability.
- **Dependencies:** PAY-001, EDU-001/003/004, CERT-001, OBS-001; canonical command/state machines.
- **AI opportunity:** Read-only case summarization và next-step proposal sau deterministic detector; không execute high-impact action.
- **Thesis relevance:** cao, vì cùng evidence substrate với reliability-agent research.
- **Decision:** **BUILD** minimal casework in Phase 3/4; generic DB editor/impersonation **REJECT**.

### AI-002 — Product quảng bá AI chat/quiz/personalization chưa tồn tại

- **Problem:** Public/admin UI tạo expectation về learner-facing AI nhưng không có usable flow hoặc evaluation evidence.
- **Evidence:** homepage/register copy hứa AI chat, contextual quiz và personalization; Admin System Config có enable/quota AI; không có frontend AI/quiz action/component; Learning assessment không create session; `/ai` chỉ compatibility alias/health.
- **Actor:** Visitor, Student, Admin, product owner.
- **Current behavior:** Marketing/configuration surface đi trước capability; transcript `AUTO_CONTEXT` là backend artifact, không phải AI product.
- **Expected behavior:** Current UI chỉ claim capability đã enabled/evaluated; future AI feature có explicit user task, grounded artifact, provenance, approval/safety và value metric.
- **Impact:** product trust giảm, roadmap dễ ưu tiên chatbot hơn core learning, config tạo false operability.
- **Category:** **AI_NATIVE / PRODUCT_COMPLETENESS**.
- **Priority:** **P1 product-truth containment**; không phải yêu cầu build AI ở P1.
- **Dependencies:** enabled-capability manifest, Product Core, AI evaluation gates.
- **AI opportunity:** Course/quiz draft, transcript cleanup, grounded explanation và support summary ở phase sau.
- **Thesis relevance:** cần tách product AI khỏi reliability research agent để không làm loãng experiment.
- **Decision:** **REMOVE/DEACTIVATE current promises/config**, rồi **BUILD gated proposals later**.

## 7. Root problems and coverage map

| Root problem | Findings explained |
|---|---|
| State fields/projections used instead of explicit lifecycle aggregates | SEC-001, FIN-001, COURSE-001/002, EDU-001/002/003, CERT-001 |
| Authorization not co-located with protected resource/entitlement | SEC-002/003, MEDIA-001, AUTH-001 |
| Feature surface/marketing đi trước capability thật | PROD-001/002/003, UX-001/002/003, AI-002, DOC-001, OPS-001 |
| Course authoring breadth không tạo learning contract/recovery | COURSE-001/002, PROD-003, AUTHOR-001, MEDIA-002/003 |
| Learner evidence tồn tại rời rạc, chưa thành learning loop | EDU-001/002/003/004, LEARN-001, CERT-001, PROD-001 |
| Infrastructure reliability không tạo actor-centered recovery | PAY-001, ADMIN-001, OBS-001, NOTIF-001, PERF-001 |
| Research ambition ahead of evidence substrate | EDU-002/003/004, OBS-001, AI-001/002, TEST-001/OPS-002 |

Không được mở một phase riêng cho từng symptom. Roadmap phải giải quyết root problem và đóng nhiều finding bằng cùng invariant/contract.
