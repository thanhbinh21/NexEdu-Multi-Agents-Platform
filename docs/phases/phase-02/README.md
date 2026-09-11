# Phase 2 — Versioned learning-domain foundation (historical)

> **HISTORICAL — 2026-09-06:** This Phase 2 record is retained for provenance. Current phase authority is [`../../roadmap/ROADMAP.md`](../../roadmap/ROADMAP.md).

> **Status:** `IMPLEMENTED — migration/backfill/runtime Exit Gate pending`
> **Planning baseline:** 2026-08-19 · `HEAD 0f40953` · branch `binhdevk4`
> **Predecessor:** [Phase 1](../phase-01/README.md) `CLOSED` on 2026-08-19
> **Verification checkpoint:** 2026-08-20 · Canonical runtime cutover, domain tests and builds are implemented; migration/backfill, migrated-stack smoke and rollback evidence remain open. See [WALKTHROUGH.md](./WALKTHROUGH.md).
> **Historical canonical source:** [Master roadmap § Phase 2](../../discovery/06-master-roadmap.md)
> **Post-Phase-4 review — 2026-08-25:** giữ trạng thái `IMPLEMENTED — EXIT GATE OPEN`; không mở rộng thêm domain breadth. Migration/backfill/checksum/migrated-stack/rollback residual được chuyển vào Phase 5 foundation closure.

## 1. Mục tiêu và kết quả cần đạt

Phase 2 thay thế các state/projection rời rạc bằng learning definition và learner evidence có version, có thể replay và reconcile. Sau Phase này:

1. mỗi lần publish tạo một `CourseVersion` bất biến chứa course promise, sections, typed lessons và completion policy;
2. mỗi enrollment pin đúng một published version; thay đổi curriculum về sau không làm đổi denominator hoặc lịch sử của enrollment cũ;
3. assessment là optional, có version/attempt/answer/grading evidence và deterministic pass rule;
4. lesson completion và course completion được quyết định từ server-owned evidence, không từ client boolean hoặc thứ tự event;
5. certificate tham chiếu `CompletionDecision`, có lifecycle và public-minimal verification contract;
6. media/transcript phân biệt canonical storage reference, short-lived delivery, verbatim caption/transcript, AI context, provenance và human review;
7. legacy data được chuyển bằng additive migration, có nhãn chất lượng evidence, counts/checksums, dual-read, cutover và rollback rehearsal.

Phase 2 là data/domain/API foundation. Phase này không cố ship toàn bộ UI golden journey; phần actor-facing hoàn chỉnh thuộc Phase 3.

## 2. Evidence và assumptions

### 2.1 Nguồn đã đối chiếu

- toàn bộ bộ canonical discovery `docs/discovery/01` đến `06`;
- finding registry, ADR-001 đến ADR-005, Phase 1 plan và closeout walkthrough;
- live Prisma schemas của Course, Learning và Media;
- Course/Learning/Media controllers, internal clients, Kafka/outbox code, Kong configs và service package scripts;
- instructor authoring, learner player, certificate, transcript actions và support/admin surfaces trong web client;
- test inventory, root scripts, `.github/workflows/ci.yml` và Git state tại baseline trên.

Source code tại `HEAD 0f40953` là source of truth. Các audit có baseline `e68ec45` chỉ là historical discovery evidence; trạng thái sau Phase 1 được lấy từ source và [Phase 1 closeout](../phase-01/README.md#144-closeout-evidence-và-finding-registry).

### 2.2 Assumption đã hiệu chỉnh

#### Runtime handoff (2026-08-29)

Khi resume Phase 2, runtime chuẩn là Kafka KRaft single-node, không ZooKeeper và không Kafka UI mặc định. Local `docker compose` chỉ khởi động Kafka và Kong; Kong vẫn bắt buộc cho smoke/browser acceptance. Agent phải start Kafka → verify healthy → start Kong → start từng service thật sự cần → smoke qua Kong → cleanup theo đúng Global Working Rule. Không khôi phục topology Kafka/ZooKeeper, Kafka UI mặc định hoặc workflow mở toàn bộ process cũ. Handoff này không thay đổi status/evidence/metrics của Phase 2.

| Claim cũ | Live-state classification | Hiệu chỉnh dùng cho plan |
|---|---|---|
| Assessment đang là một module khả dụng trong Learning | `REMOVED` khỏi runtime, nhưng source/schema là `PARTIAL` residue | Không nối lại prototype. Thiết kế lifecycle mới; legacy `AssessmentSession` chỉ là nguồn migration có chất lượng `LEGACY_PARTIAL`. |
| Certificate được issue từ `completeLesson` | `REMOVED`/safe-off trong Phase 1 | Giữ safe-off cho tới khi evaluator + migration gate pass; không restore trigger cũ. |
| Learning/Media còn entitlement bypass | `SHIPPED` trong Phase 1 | Giữ actor/resource tests làm regression gate; Phase 2 mở rộng check theo pinned version. |
| Media boundary chưa có access classification | `SHIPPED` một phần | `MediaAccessClass` đã có. Tuy nhiên durable `url`, confirm/provider semantics và transcript delivery vẫn `PARTIAL`. |
| Authoring chưa có reorder | `PARTIAL` | Chapter reorder API/action đã có nhưng UI chưa gọi; lesson reorder chưa có. Không xây lại API chapter hiện hữu ở Phase 2. |
| CI/smoke hoàn toàn thiếu | `SHIPPED` cho Phase 1 gate | Mở rộng workflow hiện hữu; không tạo pipeline cạnh tranh. |
| Product Core contract chưa được chốt | `SHIPPED` ở mức decision table D9 | Dùng Phase 1 §10 làm contract baseline; Phase 2 phải formalize thành ADR/schema/API trước implementation. |

Không có assumption nào buộc thay đổi goal/exit criteria của master roadmap. Drift nằm ở current-state evidence và đã được phản ánh trong plan/finding status overlay.

## 3. Current state → target state

| Area | Current state tại baseline | Target state sau Phase 2 |
|---|---|---|
| Course lifecycle | `Course/Chapter/Lesson` mutable; `status` có thể set qua generic update hoặc dedicated publish | Stable `Course` identity + version aggregate; một publish command; published snapshot immutable; generic update không publish |
| Course promise | Chỉ title/description/level/price; không outcomes/target learner/workload/language/accessibility | Versioned structured promise và learner-facing completion/accessibility summary |
| Lesson semantics | `UPLOAD/YOUTUBE` đang vừa bị dùng như content semantics vừa là source; optional text blob | `lessonType=VIDEO|ARTICLE`; `videoSource=UPLOAD|YOUTUBE` chỉ hợp lệ với VIDEO; mỗi item explicit required/optional và completion rule |
| Enrollment | Unique user/course, chỉ pin `courseId` | Pin `courseVersionId`; version migration là explicit audited command/policy |
| Resume/progress | Mutable `LessonProgress(userId, lessonId)`; client gửi progress/complete | Resume state tách khỏi append-only completion evidence; mọi evidence bind enrollment + lesson version |
| Assessment | Runtime disabled; legacy JSON session, không start route, không persisted answers | Versioned MCQ assessment; conditional/idempotent state transitions; answers và grading decisions replayable |
| Completion | Đếm progress so với mutable `totalLessons`; issuance safe-off | `CompletionDecision` snapshot policy/evidence; evaluator idempotent từ mọi relevant evidence change + reconciler |
| Certificate | Read-only legacy row, unique user/course, không status/public verify | `ISSUED|REVOKED|SUPERSEDED`, bind decision/version, public-minimal verification, legacy quality label |
| Media | Access class đã có; Course vẫn giữ `videoUrl`; confirm vẫn có thể persist provider URL | Canonical reference là asset/storage key; URL mint khi authorized read; provider verification/readiness rõ |
| Transcript | `contentKind` string đã phân biệt một phần; artifact link legacy lesson; chưa review/access/readiness contract đầy đủ | Typed content kind/provenance/review state; bind lesson version; chỉ approved verbatim artifact được learner-deliverable |
| Tests | Phase 1 regression tốt nhưng Course domain chỉ health/Kafka; web không có behavioral test | Domain/state/concurrency/migration/contract/integration tests cho toàn bộ Phase 2 invariants |

## 4. Scope và out-of-scope

### 4.1 In scope

- Course version aggregate, draft/publish lifecycle, structured course promise và immutable published reads.
- Typed lesson/activity contract cho `VIDEO` và `ARTICLE`; required/optional; deterministic lesson completion rules.
- Enrollment pinning, legacy pin backfill, explicit future migration policy và retention rule.
- Minimal deterministic MCQ assessment lifecycle trong Learning: definition/version/item, attempt, answer autosave, submit, grade/regrade evidence, review/retry policy.
- Append-only lesson-completion evidence, `CompletionDecision`, certificate lifecycle và single-enrollment reconciliation.
- Media asset reference/readiness và transcript provenance/review contract cần cho correctness/accessibility foundation.
- Compatibility adapters, additive schemas, backfill scripts, dual-read/dual-write có thời hạn, cutover flags và rollback rehearsal.
- API/event contracts, internal authorization, idempotency, outbox, contract tests và migration evidence.
- Canonical docs/findings/ADRs/runbook cập nhật cùng implementation sau khi plan được approve.

### 4.2 Out-of-scope

- Phase 3 frontend golden journeys, full authoring decomposition, autosave UI, drag/drop UI và browser/a11y audit.
- Password recovery UI/backend, payment pending UX và actor-centered support case UI.
- Q&A restore, Community, notes, bookmark, wishlist, gamification hoặc recommendation.
- Question Bank, QTI/LTI/SCORM/Open Badges, essay/free-text/AI grading, proctoring hoặc randomized adaptive testing.
- AI quiz generation, Course Composer, chatbot, agent/MCP hoặc autonomous remediation.
- HLS/transcode/multipart/resumable upload hoặc media-provider replacement.
- Full cross-service reconciliation/observability platform, refund lifecycle hoặc campaign notification engine (Phase 4).
- Hard-delete legacy tables/columns trong cùng Phase; destructive cleanup cần phase/cutover riêng sau retention window.
- Production/shared database migration nếu chưa có approval riêng nêu rõ target và command.

## 5. Finding ownership và disposition

| Finding | Owner | Phase 2 disposition | Closure evidence bắt buộc | Residual/defer |
|---|---|---|---|---|
| EDU-002 | Course + Learning | `CLOSE` | immutable version tests, enrollment pinning, historical replay, migration checksum | UI migration UX sang Phase 3 |
| COURSE-001 | Course | `CLOSE` | một publish command; generic status publish bị chặn; compatibility tests | authoring UI dùng command ở Phase 3 |
| COURSE-002 | Course | `CLOSE core integrity` | published evidence không hard-delete; counters rebuild/checksum | broad projection observability Phase 4 |
| PROD-003 | Course | `CLOSE domain contract` | published version bắt buộc outcomes/requirements/satisfiable policy | catalog/detail presentation Phase 3 |
| LEARN-001 | Learning | `CLOSE` | version-bound server evidence, range/threshold/prerequisite tests | richer activity types later |
| EDU-003 | Learning | `CLOSE` | persisted answers/item outcomes, immutable version, append-only grading, concurrency tests | free-text/AI grading defer |
| EDU-004 | Learning | `CLOSE backend lifecycle` | author/start/autosave/submit/review/retry APIs usable by contract tests | full actor UX Phase 3 |
| EDU-001 | Learning | `CLOSE deterministic substrate` | event-order matrix, reconcile, decision + certificate issuance | golden learner journey Phase 3 |
| CERT-001 | Learning | `CLOSE lifecycle/API` | issued/revoked/superseded + public-minimal verify + idempotency | certificate UI/a11y Phase 3 |
| MEDIA-002 | Media + Course | `CLOSE remaining semantics` | object verification, key-based reference, on-demand delivery tests | advanced pipeline/QoE defer |
| MEDIA-003 | Course + Media | `CLOSE contract foundation` | typed provenance/review/readiness; AUTO_CONTEXT excluded | review/player UI and accessibility gate Phase 3 |
| TEST-001 | QA/domain owners | `IMPROVE` | Phase 2 domain/migration/integration suites enforced in CI | browser suite Phase 3 |
| AUTHOR-001 | Web/Course | `SUPPORT ONLY` | draft/version APIs expose revision/conflict semantics | UI recovery/reorder/upload Phase 3 |
| NOTIF-001 | Learning/Notification | `SUPPORT ONLY` | canonical completion/certificate event types + dedupe contract | delivery UI/coverage Phase 3–4 |
| ADMIN-001, PAY-001, OBS-001, UX-002, PROD-001 | — | `DEFER` | không được silently pull vào Phase 2 | Phase 3/4 theo roadmap |

Mỗi finding chỉ chuyển `CLOSED` trong registry khi implementation evidence thực tế được ghi; plan approval không tự đóng finding.

## 6. Decision gates trước code

Phase 1 D9 đã approve hướng Product Core, nhưng các quyết định dưới đây vẫn cần reviewer chốt vì ảnh hưởng data/public contract.

| ID | Decision cần approve | Recommendation | Blocks |
|---|---|---|---|
| P2-D1 | Version aggregate shape | `Course` là stable identity; mutable `DRAFT` version; `PUBLISHED` immutable; section/lesson có stable logical key qua các version | Course schema |
| P2-D2 | Assessment ownership | Learning sở hữu Assessment/Attempt/Grading theo ADR-001; CourseVersion chỉ chứa immutable binding/requirement snapshot | publish + assessment schema |
| P2-D3 | Cross-service publish visibility | prepare/freeze assessment dependency idempotently, sau đó publish CourseVersion trong Course transaction; orphan frozen assessment không public nếu Course publish fail | atomic publish semantics |
| P2-D4 | Completion model | mutable resume state tách append-only completion evidence; decision fingerprint unique theo enrollment/evidence/evaluator version | Learning schema/evaluator |
| P2-D5 | Legacy evidence | `LEGACY_COMPLETE`, `LEGACY_PARTIAL`, `NATIVE_V2`; không suy diễn answers/watch evidence còn thiếu | backfill/certificate |
| P2-D6 | Enrollment version migration | Existing enrollment pin v1; mặc định không auto-upgrade. Migration sau này cần explicit preview, reason, mapping và audit | retention/migration |
| P2-D7 | Certificate public data | Public verify trả validity/status, certificate number, course/version, issued date và holder display tối thiểu đã duyệt; không email/userId/raw evidence | verify API |
| P2-D8 | Transcript learner readiness | Chỉ `VERBATIM_TRANSCRIPT + APPROVED + READY`; `AUTO_CONTEXT` luôn non-display; legacy unreviewed không claim caption-ready | transcript schema/publish guard |
| P2-D9 | Event contracts | Versioned topic payloads, event ID/dedupe key, Learning outbox cho completion/certificate; không dùng event như source of truth | integration/notification |
| P2-D10 | Migration execution | Approve riêng disposable target trước; production/shared target cần data-readiness review khác | mọi `migrate deploy`/backfill |

Nếu reviewer chọn model khác, cập nhật ADR, plan và canonical docs trước code. Không để implementation tự quyết ngầm.

## 7. Target contracts

### 7.1 Course definition

```text
Course (stable catalog/commercial identity)
  └─ CourseVersion [DRAFT → PUBLISHED → RETIRED]
       ├─ course promise: outcomes, targetLearner, prerequisites,
       │  language, workload, completionSummary, accessibilitySummary
       ├─ CompletionPolicySnapshot(schemaVersion, required lesson keys,
       │  optional assessment binding, evaluator version)
       └─ SectionVersion(order, stableSectionKey)
            └─ LessonVersion(order, stableLessonKey,
               type VIDEO|ARTICLE, required, completionRule,
               media/text snapshot)
```

Invariants:

- `(courseId, versionNumber)` unique; tối đa một active published version tại một thời điểm.
- `PUBLISHED` row và children không update/delete; correction tạo draft/version mới.
- `VIDEO` yêu cầu `videoSource=UPLOAD|YOUTUBE`; `ARTICLE` không nhận video source.
- YouTube là source của VIDEO, không phải lesson type.
- Completion policy chỉ tham chiếu item/binding thuộc chính version và phải satisfiable trước publish.
- `Course.totalLessons/totalDuration` chỉ là projection từ active version, không là completion truth.
- Course/version có learner evidence chỉ archive/retire; không hard-delete.

### 7.2 Assessment/evidence

```text
Assessment (stable course/activity identity)
  └─ AssessmentVersion [DRAFT → PUBLISHED]
       └─ AssessmentItemVersion (MCQ snapshot + deterministic key/rationale)
            └─ AssessmentAttempt [CREATED → IN_PROGRESS → SUBMITTED → GRADED | EXPIRED]
                 ├─ AttemptAnswer (autosave revision, frozen on submit)
                 └─ GradingDecision (append-only, supersedes optional)
```

- Practice mặc định không góp completion; final assessment chỉ required khi CourseVersion policy nói vậy.
- Version chứa `attemptLimit`, `passScore`, `retryDelay`, `expiry`, `feedbackRelease` và review policy.
- Start kiểm tra enrollment, pinned course version, published binding và retry eligibility.
- Answer autosave dùng optimistic revision/idempotency; submit là conditional transition một lần.
- Deterministic MCQ grading chạy server-side từ immutable item snapshot; không LLM/random hidden mutation.
- Regrade tạo decision mới và `supersedesDecisionId`; không overwrite answers/decision cũ.

### 7.3 Progress, completion và certificate

```text
Enrollment(courseId, courseVersionId)
  ├─ LessonResumeState(enrollmentId, lessonVersionId, position/revision)
  ├─ LessonCompletionEvidence(enrollmentId, lessonVersionId, rule/evidence snapshot)
  ├─ AssessmentAttempt → GradingDecision
  └─ CompletionDecision(policy snapshot, evidence refs/hash, outcome/reasons)
       └─ Certificate(status, completionDecisionId, certificateNumber)
```

- Client progress được clamp/validate; client không tự tuyên bố đủ điều kiện.
- VIDEO upload dùng bounded watched evidence theo published threshold; ARTICLE dùng explicit acknowledgement; YouTube dùng rule được publish rõ, không giả có watch telemetry.
- Evaluator được trigger từ lesson evidence, assessment grade/regrade, enrollment pin/migration và manual reconcile; cùng input cho cùng decision fingerprint.
- Ineligible decision chứa typed reasons/missing requirements để Phase 3 render checklist.
- Certificate issue là idempotent consequence của latest eligible decision, không phụ thuộc “lesson cuối” hay “quiz cuối”.

### 7.4 Media/transcript

- `MediaAsset.storageKey`/external provider reference là canonical; protected delivery URL không lưu như durable CourseVersion truth.
- Upload confirm phải verify object/provider metadata phù hợp trước `READY`; `UPLOADED` không đồng nghĩa learner-ready.
- LessonVersion bind `mediaAssetId` hoặc immutable external reference snapshot theo provider contract.
- Transcript bind lesson version, có enum content kind/source/status/review status/access class/language, timed segments, content hash, confidence và provenance.
- Signed/caption/transcript delivery chỉ mint sau entitlement/owner/admin decision theo pinned version.

## 8. API, compatibility và event impact

### 8.1 Public/instructor API direction

Các tên cuối cùng được freeze ở P2-00; recommendation:

- Course: create/read/update draft version, validate/publish version, list version history.
- Existing `POST /course/api/courses/:id/publish` trở thành compatibility adapter gọi sole publish command.
- Existing `PUT /course/api/courses/:id` giữ metadata compatibility nhưng `status=PUBLISHED` trả typed `409/422` sau cutover.
- Public catalog/detail trả active version fields theo additive response; field cũ tiếp tục được projection trong compatibility window.
- Learning: assessment draft/version commands; start/answer/submit/review/retry; completion status/explain; certificate lifecycle và public verify.
- Internal Course reads nhận explicit `courseVersionId`/`lessonVersionId`; không fallback silent sang mutable current curriculum sau cutover.

Mọi response giữ `ApiResponse<T>` gồm `success`, `code`, `message`, `data`, `trace_id`. Browser tiếp tục đi qua Kong; `/internal/*` tiếp tục yêu cầu `x-internal-secret` và không public-route.

### 8.2 Events

Recommended versioned facts:

- `learning.enrollment.created.v2` thêm `course_version_id` nhưng giữ v1 consumer compatibility trong rollout;
- `learning.assessment.graded.v1`;
- `learning.completion.decided.v1`;
- `learning.certificate.issued.v1`, `revoked.v1`, `superseded.v1`.

Mỗi event có `event_id`, `trace_id`, `occurred_at`, aggregate/version IDs và schema version. Consumer idempotent theo event ID/business key. Notification chỉ consume canonical fact; không được suy đoán completion từ percentage.

## 9. Dependency graph

```text
Phase 1 CLOSED + review P2-D1…D10
  └─ P2-01 characterization/contract tests
       ├─ P2-02 Course additive version schema
       │    └─ P2-03 sole publish command + immutable reads
       │         ├─ P2-04 enrollment/order version pinning
       │         └─ P2-05 assessment definition binding
       ├─ P2-06 assessment evidence/state machine
       │    └─ P2-07 lesson completion evidence
       │         └─ P2-08 CompletionDecision + certificate lifecycle
       └─ P2-09 media/transcript contract
            └─ publish/accessibility validation

P2-03 + P2-04 + P2-06 + P2-08 + P2-09
  └─ P2-10 backfill + dual-read/dual-write
       └─ P2-11 cutover + rollback rehearsal
            └─ P2-12 full verification, docs/findings closeout
```

## 10. Ordered implementation slices

Mọi behavioral slice dùng RED → GREEN → REFACTOR, giữ branch buildable và không chạy migration nếu P2-D10 chưa được approve.

### P2-00 — Rebase, review và ADR freeze

**Mục đích:** xác nhận plan vẫn đúng với live `HEAD`, chốt P2-D1…D10 và ownership.

**Thay đổi:** re-run source/schema/route/test/Git inventory; ghi reviewer/date/amendment; tạo ADR cho course version/publish, assessment-completion evidence và media/transcript contract; xác định compatibility window/feature flags.

**Acceptance:** không còn TBD có thể đổi schema/public/event/trust boundary; Phase 1 gates vẫn xanh.

**Verification:** docs links, ADR index, `git diff --check`.

**Rollback:** docs-only; amend/reject trước code.

### P2-01 — Characterization và invariant tests

**Mục đích:** khóa behavior cũ cần giữ và tái hiện defect cần thay.

**Thay đổi:** tests cho dual publish, post-publish mutation/delete, mutable denominator, unversioned enrollment, progress tampering, assessment double-submit/evidence loss, event-order completion, certificate race, durable signed URL và AUTO_CONTEXT confusion.

**Acceptance:** defect tests fail vì đúng root problem; Phase 1 security regression tests vẫn pass.

**Verification:** service-local Vitest + architecture/Kong contract tests.

**Rollback:** test-only; không bỏ test đỏ bằng cách nới invariant.

### P2-02 — Course version schema và domain primitives

**Mục đích:** tạo additive version aggregate mà chưa cutover reads.

**Thay đổi:** Course-owned enums/models/indexes; draft revision/optimistic concurrency; structured promise/policy schema validation; immutable guard; projection builder; no hard-delete rule.

**Acceptance:** có thể tạo draft v1, validate types/policy, snapshot sections/lessons; published aggregate từ chối mutation; current APIs chưa bị breaking.

**Verification:** schema generate, domain/unit tests, disposable migration apply/rollback nếu được approve.

**Rollback:** feature flag/read path vẫn legacy; additive tables giữ nguyên hoặc rollback trên disposable target.

### P2-03 — Sole publish command và versioned reads

**Mục đích:** close COURSE-001 và tạo immutable public definition.

**Thay đổi:** validate course promise, content, required items, media/transcript readiness và assessment binding; prepare/freeze dependency; transaction publish + active version pointer + projections; compatibility publish adapter; block generic status publish; internal/public reads theo explicit/active version.

**Acceptance:** retry cùng idempotency key trả cùng published version; concurrent publish không tạo hai active version; text/article course không biến mất; failure trước commit không public partial version.

**Verification:** publish state/concurrency/contract tests, cache invalidation tests.

**Rollback:** flip versioned-read flag về legacy trong dual-read window; không unpublish/delete snapshot đã có evidence.

**Checkpoint A:** reviewer xem published snapshot và compatibility response trước enrollment pinning.

### P2-04 — Enrollment pinning và payment event compatibility

**Mục đích:** mọi entitlement/progress bind version tại thời điểm enroll/order.

**Thay đổi:** `Enrollment.courseVersionId`; Course internal active-version lookup; paid order snapshot/event field; free enrollment pin; v1/v2 event decoder; outbox payload; duplicate/race behavior.

**Acceptance:** free/paid enrollment pin version deterministic; retry không đổi pin; course republish sau order không silently đổi purchased definition; protected reads dùng pinned version.

**Verification:** Learning/Payment/Kafka contract tests, event compatibility fixtures, Phase 1 entitlement matrix.

**Rollback:** dual decoder; producer flag có thể phát payload compatibility; không null pin sau cutover.

### P2-05 — Assessment definition/version foundation

**Mục đích:** thay JSON session prototype bằng immutable authoring definition.

**Thay đổi:** stable assessment, version, item snapshots, policy/feedback fields; owner authorization; draft validation/preview; Course publish binding prepare/freeze; practice/final scope.

**Acceptance:** published assessment immutable/replayable; optional course không cần assessment; required binding phải thuộc đúng CourseVersion và có satisfiable pass/retry policy.

**Verification:** Learning schema/domain/API tests, cross-service publish contract tests.

**Rollback:** new module/route flag off; legacy assessment runtime vẫn off.

### P2-06 — Attempt, answer và grading lifecycle

**Mục đích:** tạo evidence đầy đủ cho start/autosave/submit/review/retry/regrade.

**Thay đổi:** attempt/answer/decision models; conditional transitions; revision/idempotency; deterministic MCQ grader; feedback release and retry eligibility; append-only regrade.

**Acceptance:** no answer leakage before policy allows; double submit yields one terminal attempt/decision; refresh/history reconstruct exact item result; regrade preserves old decision.

**Verification:** state-transition table, concurrency tests against disposable PostgreSQL, authorization/IDOR matrix.

**Rollback:** disable start route; never route traffic back to mutable session submit.

### P2-07 — Version-bound resume và lesson completion evidence

**Mục đích:** close LEARN-001 và tách UX progress khỏi educational evidence.

**Thay đổi:** version-bound resume state; validated ranges/revisions; evidence command per VIDEO/ARTICLE rule; idempotency/evidence hash; legacy progress adapter; explicit YouTube acknowledgement rule.

**Acceptance:** foreign/unpublished/wrong-version lesson denied; seek/client boolean không đủ cho upload-video threshold; article page load không tự complete; repeat command không duplicate evidence.

**Verification:** actor/resource/policy matrix, threshold boundary tests, malformed input tests.

**Rollback:** legacy read only during dual-read; completion writes must remain safe-off rather than accept unqualified evidence.

### P2-08 — CompletionDecision, reconciler và certificate lifecycle

**Mục đích:** close EDU-001/CERT-001 ở domain/API layer.

**Thay đổi:** decision/evidence references/fingerprint/reasons; evaluator invoked from all evidence changes; scheduled/bounded reconciliation; certificate states/commands; public-minimal verify; outbox events.

**Acceptance:** all permutations lesson-before-assessment/assessment-before-lesson/regrade/retry converge; eligible course without assessment completes; certificate created once; revoke/supersede audited and history preserved.

**Verification:** event-order property matrix, concurrency/race tests, reconciliation rerun, public privacy contract.

**Rollback:** stop event consumers/issuance via flag while retaining decisions; không restore last-lesson issuance.

**Checkpoint B:** review evidence explainability và public certificate payload trước mở issuance flag.

### P2-09 — Media reference và transcript provenance/readiness

**Mục đích:** close phần còn lại của MEDIA-002 và foundation của MEDIA-003.

**Thay đổi:** provider object verification/readiness; protected URL mint on read; Course version asset reference; typed transcript enums/lessonVersion binding/review state/provenance; approved transcript internal/delivery contract; publish guard.

**Acceptance:** DB/Course snapshot không dùng expiring signed URL làm truth; missing object không READY; AUTO_CONTEXT không thể được caption endpoint chọn; legacy unreviewed artifact không claim accessible.

**Verification:** Media provider contract tests, signed URL expiry tests, Course transcript selection tests, entitlement regression.

**Rollback:** deny protected delivery/publish rather than expose stale URL or unreviewed transcript.

### P2-10 — Backfill, dual-read/dual-write và evidence labels

**Mục đích:** chuyển dữ liệu hiện hữu mà không fabricate history.

**Thay đổi:** idempotent scripts/manifests cho CourseVersion v1, enrollment pins, progress mappings, certificate/transcript labels; legacy AssessmentSession inventory; counters rebuild; dry-run report; flags/metrics cho fallback.

**Acceptance:** every eligible published course gets exactly one v1; every enrollment gets a valid pin or explicit quarantine reason; no synthetic attempt answers; rerun produces zero unintended writes.

**Verification:** counts/checksums/FK-or-reference audit, sampled replay, before/after manifest signed by reviewer.

**Rollback:** stop backfill, restore read flag, preserve additive rows for diagnosis; no destructive down migration on shared data.

### P2-11 — Cutover và rollback rehearsal

**Mục đích:** chuyển truth sang version/evidence model có kiểm soát.

**Thay đổi:** shadow-read comparison; enable versioned writes then reads by environment; block legacy publish/completion/assessment writes; reconcile mismatches; execute rollback rehearsal trên disposable cloned fixtures.

**Acceptance:** mismatch zero hoặc từng exception được approved/quarantined; legacy write attempts fail typed; rollback returns compatible reads without data loss.

**Verification:** smoke + migration manifest + rollback timing/evidence.

**Rollback:** documented flag order, consumer pause/resume and compatibility adapter; không drop legacy storage trong Phase 2.

### P2-12 — Full verification và closeout

**Mục đích:** chỉ đóng Phase khi mọi Exit Gate có fresh evidence.

**Thay đổi:** full test/build/lint/generate/smoke; architecture/security/performance/code review; docs/findings/ADR/API/event/runbook update; record residual risks và Phase 3 handoff.

**Acceptance:** §15–§17 pass; no scope leakage; phase status chuyển `CLOSED` chỉ sau reviewer sign-off.

**Rollback:** nếu gate đỏ, giữ Phase open và rollback slice gây lỗi theo runbook.

## 11. Files likely touched khi implementation được approve

| Area | Dự kiến |
|---|---|
| Course data/domain | `services/course-service/prisma/schema.prisma`, additive migration dirs, new version/publish domain modules, internal/public controllers, tests |
| Learning data/domain | `services/learning-service/prisma/schema.prisma`, migrations, enrollment/learning modules, new assessment/completion/certificate modules, outbox/reconciler, tests |
| Payment/event snapshot | payment order schema/controller/outbox/event tests; chỉ phần `courseVersionId` cần cho paid enrollment |
| Media/transcript | Media schema/upload/storage contracts; Course transcript schema/selection/publish guard; tests |
| Shared contracts | `packages/types`, `packages/kafka-client`, architecture fixtures/tests |
| Gateway/config | `kong.yml`, `kong.local.yml`, render tests nếu thêm public verify/route precedence; `.env.example` chỉ cho flags mới |
| Delivery | root/package service scripts nếu cần backfill command, Phase 2 CI extension, disposable fixture/smoke scripts |
| Docs | `docs/decisions/ADR-006+`, discovery finding/status overlay, API/event/migration/runbook docs, chính plan này |

Không tạo service/database mới. Service không được import Prisma client/schema của service khác.

## 12. Data migration và rollback considerations

### 12.1 Migration sequence

1. **Inventory/dry run:** counts, invalid relations, duplicate order/course enrollment, published empty courses, legacy certificates/sessions/transcripts.
2. **Additive schema:** nullable references/new tables/indexes; generate clients; application vẫn legacy-read.
3. **Course backfill:** snapshot current published course thành v1; draft course thành draft v1; stable keys và hashes deterministic.
4. **Enrollment/order pin:** pin active v1; paid in-flight order dùng snapshot/fallback policy đã approve.
5. **Learning evidence:** map progress only khi lesson mapping unambiguous; mark quality, không infer watch threshold.
6. **Assessment/certificate/transcript:** inventory or label legacy; never invent answers/provenance/review approval.
7. **Dual-write/shadow-read:** compare active version projections, curriculum counts, completion explain results.
8. **Cutover:** block legacy writes, enable version reads/evaluator/issuance after checkpoint.
9. **Retention:** keep old tables/columns through at least the approved rollback window; destructive cleanup out-of-scope.

### 12.2 Required verification manifest

- per-table before/after counts and orphan/duplicate counts;
- hash per CourseVersion tree and completion policy;
- enrollment → version coverage = 100% or explicit quarantine list = 100%;
- legacy evidence-quality distribution;
- projection comparison for lesson count/duration;
- attempt/decision/certificate uniqueness checks;
- transcript kind/review/access coverage;
- dry-run and rerun idempotency result;
- rollback command/order, duration and observed result.

### 12.3 Migration authorization

Plan review không đồng nghĩa được chạy migration. Review record phải nêu target database, data classification, exact command và rollback. Không dùng real `.env`; chỉ `.env.example`/ephemeral secrets. Shared/production data cần backup/readiness/maintenance approval riêng.

## 13. Security, privacy và reliability gates

- Version/draft commands: instructor owner hoặc admin override có reason; student không enumerate drafts/answers.
- Internal prepare/read/reconcile: `InternalGuard`, bounded inputs, caller context/audit; không public route precedence leak.
- Answer keys/rubrics: không gửi trước feedback policy; không log raw answers/token/PII ngoài approved evidence.
- Certificate verify: minimal PII, rate limit/enumeration considerations, unguessable certificate number.
- Transcript/media: entitlement theo pinned version; signed URL short-lived; access class/provenance luôn hiện diện.
- Publish/start/submit/complete/reconcile: idempotency key, optimistic/conditional state transition, typed conflict.
- Outbox/consumer: DB mutation + event cùng transaction khi downstream fact quan trọng; consumers dedupe.
- Failure default: publish/completion/issuance/delivery fail closed; UI Phase 3 sẽ nhận typed remediation reason.

## 14. Testing và verification plan

| Layer | Required evidence |
|---|---|
| Domain/unit | Version state/immutability, lesson type/policy, assessment state/grader, completion evaluator, certificate transitions, transcript selector |
| Database integration | constraints, concurrent publish/submit/issue, additive migrations, backfill rerun, rollback on disposable PostgreSQL |
| Contract | `ApiResponse<T>`, public/protected/internal route precedence, old/new response compatibility, versioned event schemas |
| Cross-service | order snapshot → enrollment pin; Course publish ↔ assessment freeze; evidence → decision → certificate → notification outbox |
| Security | actor/resource IDOR matrix, answer leakage, internal-secret negative cases, certificate privacy, media entitlement |
| Migration | counts/checksums/hash, quarantine manifest, dual-read comparison, no fabricated evidence |
| Reliability | event-order permutations, duplicate/delayed events, dependency timeout, outbox retry, reconciler idempotency |
| Regression | toàn bộ Phase 1 Auth/Learning/Media/Payment/Kong/smoke gates |

Closeout command candidates, chỉ chạy phù hợp với approved environment:

```text
pnpm test:architecture
pnpm --filter @lms/kafka-client build
pnpm --filter @lms/payment-service test
pnpm --filter @lms/course-service test
pnpm --filter @lms/learning-service test
pnpm --filter @lms/notification-service test
pnpm --filter @lms/payment-service build
pnpm --filter @lms/course-service build
pnpm --filter @lms/learning-service build
pnpm --filter @lms/notification-service build
pnpm prisma:generate:all
pnpm test
pnpm build
pnpm lint
pnpm test:smoke
```

Thêm service-local migration integration và backfill verification commands đã được review. `prisma:generate` không authorize migration.

Khi resume runtime verification, chạy tuần tự và narrow-first: `pnpm docker:up` (Kafka + Kong) → `pnpm docker:health` → start đúng service cần thiết → smoke qua Kong → `pnpm docker:down` và cleanup process. Chỉ mở rộng sang các gate ở trên sau khi narrow check PASS; không chạy Phase 2 implementation/metric collection trong handoff này.

## 15. Acceptance criteria

- [ ] Một course có thể publish version chỉ qua một command; same key retry không tạo version khác.
- [ ] Published CourseVersion/SectionVersion/LessonVersion và required AssessmentVersion không mutate/delete.
- [ ] Published course luôn có outcomes, target/requirements, typed content và satisfiable completion policy.
- [ ] Course không có assessment vẫn complete; course required assessment chỉ complete khi đúng published pass rule.
- [ ] Enrollment free/paid pin version tại entitlement/order boundary và không đổi ngầm khi republish.
- [ ] Historical curriculum/progress/attempt/completion/certificate giải thích được bằng version/evidence ID còn tồn tại.
- [ ] Attempt autosave/submit/review/retry tuân policy; double submit/concurrency không tạo divergent history.
- [ ] Answers và grading decisions persisted; regrade append-only.
- [ ] Lesson completion rejects wrong actor/version/unqualified evidence và idempotent khi retry.
- [ ] Completion result độc lập event order; reconciler hội tụ cùng decision fingerprint.
- [ ] Certificate issue once, có revoke/supersede audit và public verify minimal PII.
- [ ] Protected media/transcript delivery dựa storage/reference + on-demand authorization, không durable signed URL truth.
- [ ] `AUTO_CONTEXT` không bao giờ được chọn/render/claim như transcript/caption.
- [ ] Backfill/dual-read/cutover có counts/checksums/quarantine/rollback rehearsal pass.
- [ ] Phase 1 security/delivery regression gates không bị phá.

## 16. Definition of Done

- [ ] P2-D1…D10 có reviewer, date, decision và amendments.
- [ ] ADR/schema/API/event/migration contracts khớp live implementation.
- [ ] Tất cả slice P2-00…P2-12 completed với linked fresh evidence.
- [ ] Không còn legacy write path có thể publish, submit, complete hoặc issue ngoài canonical commands.
- [ ] Không còn P0/P1 in-scope finding ở trạng thái open/unknown; residual risks có owner/phase.
- [ ] Migrations được áp dụng chỉ lên approved target; verification manifest và rollback rehearsal lưu lại.
- [ ] Full tests/build/lint/generate/smoke pass hoặc exception được reviewer chấp thuận rõ, không dùng “not run” làm pass.
- [ ] Security/architecture/code-quality review không còn blocker.
- [ ] Findings, ADRs, API/event docs, runbook và plan closeout được cập nhật cùng code.
- [ ] Git diff không có application change ngoài Phase 2 scope; không auto-commit.

## 17. Exit Gate

> **Post-Phase-4 disposition:** các tiêu chí dưới đây vẫn là correctness bar, nhưng Phase 5 được phép close hoặc re-scope từng runtime/operational item bằng decision record có evidence. Không được đổi immutable/versioned/domain correctness thành optional.

Phase 2 chỉ `CLOSED` khi reviewer xác nhận đồng thời:

1. published curriculum và assessment versions immutable/replayable;
2. historical attempt/completion/certificate explainable từ persisted evidence, không fabricated fields;
3. completion event-order independent, idempotent và reconciliation rerun hội tụ;
4. every published course có outcomes/requirements/satisfiable completion policy; assessment chỉ required khi configured;
5. caption/transcript artifacts có access/provenance/readiness/review contract; `AUTO_CONTEXT` bị loại khỏi learner transcript;
6. migration counts/checksums, shadow comparison và rollback rehearsal pass;
7. Phase 1 security/API/delivery invariants vẫn pass;
8. Phase 3 handoff ghi rõ stable contracts, flags đã retire/chưa retire, test fixtures và residual risks.

Chưa đạt một mục thì status vẫn `IN_PROGRESS`/`PROPOSED`; không hạ bar để chuyển Phase.

## 18. Review record và stop conditions

### 18.1 Review record

| Field | Value |
|---|---|
| Reviewer | `Engineering Team / Product Architect` |
| Review date | `2026-08-20` |
| Decision | `APPROVED — in execution; not closed` |
| Approved migration target/command | `Disposable PostgreSQL targets; pnpm prisma:generate:all; zero auto-migrations on shared/production targets` |
| Approved package/dependency changes | `NONE — strict boundary preserved` |
| Amendments | `P2-D1..P2-D10 confirmed; ADR-006 through ADR-009 accepted; Phase 3 remains locked until Phase 2 closeout` |

### 18.2 Stop conditions

Dừng implementation và quay lại review nếu:

- cần service/database/framework/package/topic mới ngoài danh sách approved;
- model yêu cầu service đọc DB của service khác;
- published snapshot không thể immutable hoặc legacy mapping cần fabricate evidence;
- compatibility cần breaking API/event mà không có adapter/window;
- cross-service publish có thể public partial/inconsistent version;
- migration counts/hash không deterministic hoặc rollback rehearsal fail;
- completion/certificate chỉ đúng khi event đến theo một thứ tự;
- protected media/transcript không thể fail closed;
- public certificate payload lộ PII ngoài decision P2-D7;
- công việc cần full UI/Q&A/support/reconciliation/AI thuộc Phase 3+.

### 18.3 Phase transition

Historical transition rule yêu cầu Phase 2 `CLOSED` trước Phase 3. Source hiện đã implement cả Phase 2/3 theo early execution decisions; vì vậy rule này không còn điều khiển thứ tự code. Phase 5 phải reconcile dependency debt và chỉ được close/re-scope Phase 2 bằng linked evidence/decision record.
