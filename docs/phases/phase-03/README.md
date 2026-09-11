# Phase 3 — End-to-end golden journeys (historical)

> **HISTORICAL — 2026-09-06:** This Phase 3 record is retained for provenance. Current phase authority is [`../../roadmap/ROADMAP.md`](../../roadmap/ROADMAP.md).

> **Status:** `IMPLEMENTED — Phase 2 dependency and Phase 3 Exit Gates open`
> **Planning baseline:** 2026-08-19 · `HEAD 0f40953` · branch `binhdevk4`
> **Predecessor gate:** [Phase 2](../phase-02/README.md) phải `CLOSED` trước Phase 3 closeout/production rollout
> **Historical canonical source:** [Master roadmap § Phase 3](../../discovery/06-master-roadmap.md)
> **Implementation checkpoint:** 2026-08-20 · Core recovery/versioned learning/assessment/certificate/Q&A, canonical Q&A notifications, autosave conflict recovery và operator evidence UI đã hiện diện; migrated browser/a11y/SLO proof vẫn mở. See [WALKTHROUGH.md](./WALKTHROUGH.md).
> **Post-Phase-4 review — 2026-08-25:** giữ trạng thái `IMPLEMENTED — EXIT GATES OPEN`. Phase 5 chỉ close/re-scope browser, actor/redaction, accessibility và timing evidence cho Product Core demo cùng hai hero incidents; broad product polish được defer.

## 1. Mục tiêu và nguyên tắc điều khiển

Phase 3 dùng immutable definitions/evidence của Phase 2 để ship một LMS core hẹp nhưng chạy end-to-end và trình bày đúng sự thật cho bốn actor: Visitor, Student, Instructor và Admin/support.

Kết quả cần đạt:

1. Visitor discover → register/recover/login → quay lại đúng course → enroll/pay an toàn.
2. Instructor approved có thể tạo/recover draft, author typed course, reorder, upload/retry, review transcript và atomic publish.
3. Student có thể resume, học với caption/transcript, thấy requirement checklist, làm/review/retry assessment theo policy, complete và verify certificate.
4. Course/lesson Q&A tối giản hoạt động trong Learning, có ownership, moderation, entitlement và canonical notifications.
5. Admin xử lý ba core case bằng evidence + bounded audited commands, không query/edit DB tùy ý.
6. Browser golden paths, responsive và accessibility evidence chứng minh capability thay vì chỉ dựa compile/unit test.

Plan này được lập sớm theo yêu cầu của user. Core slices đã được triển khai trên cùng working tree để kiểm chứng contract, nhưng **không được close hoặc rollout Phase 3 trước Phase 2 Exit Gate**. P3-00 vẫn phải reconcile lại live source và amend residuals sau Phase 2 closeout.

## 2. Evidence, assumptions và dependency contract

### 2.1 Live evidence tại planning baseline

| Capability | Classification | Evidence/impact |
|---|---|---|
| Safe return intent | `SHIPPED` Phase 1 | Giữ allowlist/consume-once regression; mở rộng recovery không tạo open redirect. |
| Real password recovery | `NOT FOUND` | Auth không có reset-token model/route; `/forgot-password` chỉ hướng support. |
| Instructor approval | `SHIPPED` core policy | Direct self-upgrade đã bị retire; request/admin audited path là canonical. |
| Authoring wizard | `PARTIAL` | Có CRUD/save/publish/upload; page >1,400 lines; `autoSaveTimerRef/pendingAutoSave` không được dùng. |
| Chapter reorder | `PARTIAL` | Controller + server action có; không có UI caller. |
| Lesson reorder | `NOT FOUND` | Không API/action/UI. |
| Upload recovery | `PARTIAL` | Single `fetch`; không progress/bounded retry; no multipart/resume. |
| Transcript review | `PARTIAL` backend | Get/manual/retry actions có nhưng không UI; learner player không caption/transcript. |
| Learning/resume | `PARTIAL` | Course/lesson navigation và progress UI có; evidence vẫn unversioned cho tới Phase 2. |
| Assessment | `REMOVED` runtime / `PARTIAL` residue | Không UI/start route; không được restore prototype. Phase 3 phụ thuộc lifecycle mới của Phase 2. |
| Certificate | `PARTIAL` read-only | Existing private list/detail; issuance safe-off; public verify chưa có. |
| Q&A | `REMOVED`/contained | Legacy pages redirect support, actions bị gỡ; không backend/schema/Kong route. |
| Support tickets/admin | `SHIPPED` basic ticketing, `PARTIAL` casework | Có ticket/reply/status và service-specific pages; không evidence view/typed commands cho ba core incidents. |
| Payment/enrollment UX | `PARTIAL` | Free/paid/retry/order pages có; paid→entitlement pending/SLO/remediation chưa rõ. |
| Notifications | `PARTIAL` | Payment/enrollment consumers có; completion/certificate/Q&A canonical producers chưa có. |
| Browser tests | `NOT FOUND` | Web client không có test script/dependency; Phase 1 smoke là API/gateway, không browser/a11y. |

### 2.2 Required Phase 2 handoff

P3-00 không được pass nếu thiếu:

- stable CourseVersion/lesson/activity DTOs và one publish command;
- draft revision/conflict contract;
- pinned Enrollment và version-aware access/read APIs;
- assessment start/answer/submit/review/retry APIs;
- typed completion checklist/reasons, certificate lifecycle/public verify API;
- approved transcript/caption readiness/delivery contract;
- canonical completion/certificate event schemas;
- migration flags/cutover state và Phase 2 residual-risk list.

Nếu Phase 2 implementation khác contract dự kiến trong plan này, sửa Phase 3 plan/canonical docs trước code; không dựng adapter ngầm ở frontend để che drift.

## 3. Current state → target state

| Journey area | Current state | Target state Phase 3 |
|---|---|---|
| Visitor auth | Credential login/register; safe return; recovery unavailable | Generic non-enumerating reset request, single-use/expiring confirm, session revocation, safe return continuation |
| Catalog/detail | Course metadata/curriculum/price/review; chưa outcomes/completion/accessibility | Active CourseVersion promise, required work, assessment requirement và accessibility availability hiển thị chính xác |
| Instructor onboarding | Approved request flow hoạt động | Chỉ approved instructor vào workspace; pending/rejected/remediation states rõ |
| Draft authoring | Manual per-step save; no dirty recovery | Server draft revision + debounced autosave + local unsaved recovery, conflict resolution và explicit save state |
| Structure | CRUD; chapter reorder backend-only; no lesson reorder | Accessible keyboard/pointer reorder cho section/lesson, persisted atomically theo revision |
| Media/transcript | Upload không progress; transcript backend-only | Progress + bounded retry; processing/readiness state; human transcript review/approve trước publish |
| Publish | Existing UI gọi old publish path | Một preview/blocker/confirm flow gọi sole Phase 2 publish command; no partial publish |
| Enrollment | Free/paid flow có nhưng eventual entitlement mơ hồ | Pending/confirmed/failed/retry state, correlation ID, SLO copy và support escalation |
| Learn | Resume/navigation/video/text có | Version-pinned resume, accessible VIDEO/ARTICLE, transcript/caption, typed required checklist |
| Assessment | Không user-facing | Start/autosave/submit/result/review/retry accessible theo immutable policy |
| Completion/certificate | Percent UI + legacy cert reads | Explainable eligibility/remediation, idempotent issuance, public-minimal verify/share |
| Q&A | Redirect support | Minimal course/lesson questions/answers/moderation trong Learning; no Community feed |
| Reviews/notifications | Review eligibility phụ thuộc current completion endpoint; event coverage hạn chế | Review eligibility dựa CompletionDecision; notifications chỉ từ canonical facts và dedupe |
| Admin/support | Generic tickets + service pages | Case view cho paid-no-access, eligible-no-cert, assessment dispute; typed audited commands |
| Quality | Static responsiveness/loading breadth, no browser proof | Golden browser paths, critical state matrix, keyboard/screen-reader and responsive evidence |

## 4. Scope và out-of-scope

### 4.1 In scope

- Real credential recovery; preserve safe return-to-course/payment intent.
- Truthful catalog/course detail driven by active CourseVersion.
- Approved instructor state UX; focused authoring workspace with recovery/autosave/conflict/reorder.
- Typed VIDEO/ARTICLE authoring; assessment configuration UI using Phase 2 API.
- Bounded upload progress/retry and transcript status/review/approval UI.
- Atomic publish preview/guard/confirm.
- Free/paid enrollment pending/retry/remediation UX.
- Version-pinned learner resume/player/article/checklist and accessible caption/transcript.
- Assessment start/autosave/submit/review/retry UI.
- Certificate receipt and public-minimal verification page.
- Minimal course/lesson Q&A owned by Learning with moderation/ownership.
- Review eligibility integration and canonical notification coverage for Phase 3 facts.
- Minimal admin/support evidence + deterministic audited commands for exactly three cases.
- Browser E2E, state, responsive, keyboard, automated accessibility checks plus documented manual screen-reader audit.

### 4.2 Out-of-scope

- General Community/feed/groups, social graph, direct messages, upvote/reputation system hoặc gamification.
- Advanced question bank, essay/AI grading, proctoring, QTI/LTI/SCORM/Open Badges.
- Notes, bookmarks, wishlists, recommendation/personalization, cohort/live learning.
- Course clone/templates/bulk library, collaborative authoring hoặc AI Course Composer.
- Multipart/resumable upload, HLS/transcode/adaptive streaming hoặc provider migration.
- Full refund lifecycle, broad payment reconciliation/anomaly queue hoặc finance correction (Phase 4).
- Generic observability/evidence platform, raw Kafka/DB editor, impersonation hoặc arbitrary admin override.
- Notification campaigns/reminders/preferences redesign; chỉ transactional canonical events.
- Full design-system rewrite, unrelated page cleanup hoặc zero-all-warnings campaign.
- AI chatbot, AI assessment generation, incident agent/MCP.

## 5. Finding ownership và disposition

| Finding | Owner | Phase 3 disposition | Closure evidence | Residual/defer |
|---|---|---|---|---|
| AUTHOR-001 | Web + Course + Media | `CLOSE` | autosave/recovery/conflict/reorder/upload/transcript browser path | bulk/clone/resume upload defer |
| MEDIA-003 | Web + Course | `CLOSE learner value` | approved captions/transcript in player; accessibility evidence | AI cleanup/search later |
| EDU-004 | Web + Learning | `CLOSE product lifecycle` | author/configure + learner start/autosave/submit/review/retry E2E | advanced item types defer |
| EDU-001 | Web + Learning | `CLOSE golden journey` | required checklist → decision → certificate browser path | broad reconciliation Phase 4 |
| CERT-001 | Web + Learning | `CLOSE user-facing` | public-minimal verify and revoked/superseded states | external standards defer |
| PROD-001 | Learning + Web | `CLOSE` | Q&A actor matrix, moderation and browser path | Community/upvote defer |
| PROD-003 | Course + Web | `CLOSE presentation` | truthful course detail/browser assertions | merchandising polish later |
| ADMIN-001 | Auth/support + owner services + Web | `CLOSE minimal three cases` | evidence view + bounded command/audit tests | generic timeline/platform Phase 4 |
| NOTIF-001 | Learning + Notification + Web | `IMPROVE core coverage` | canonical event producers, eventId dedupe, links/state | delivery-attempt platform Phase 4 |
| PAY-001 | Payment + Learning + Web | `CONTAIN pilot journey` | pending UX + single-case retry/reconcile command + SLO evidence | refunds/full reconciliation Phase 4 |
| UX-002 | Web + QA | `IMPROVE golden paths` | browser/state/a11y/responsive gates | broad consolidation later |
| TEST-001 | QA/Delivery | `CLOSE MVP critical gap` | CI browser paths + existing unit/integration gates | load/chaos expansion Phase 4 |
| AUTH recovery gap | Auth + Notification + Web | `BUILD` | request/confirm security tests and browser flow | OAuth/OTP/email verification defer |
| OBS-001 | — | `SUPPORT ONLY` | minimal timestamps/correlation needed for pilot SLO/cases | platform remains Phase 4 |

Phase 2 findings chỉ được coi là dependency, không reopen hoặc “close lại” trong Phase 3 trừ khi regression được phát hiện.

## 6. Decision gates trước implementation

| ID | Decision cần approve | Recommendation | Blocks |
|---|---|---|---|
| P3-D1 | Phase 2 handoff | Reconcile source và accept/amend every DTO/route/state dependency; no implementation until Phase 2 `CLOSED` | tất cả slices |
| P3-D2 | Browser test runner/package | Dùng Playwright cho deterministic Chromium golden paths + axe-equivalent only if package approval is explicit; nếu không, approve existing-browser alternative có CI evidence tương đương | E2E/Exit Gate |
| P3-D3 | Password-reset delivery | Auth owns hashed single-use token; Notification sends typed email without persisting/logging raw token; generic request response; revoke sessions on success | recovery |
| P3-D4 | Draft recovery/conflict | Server revision là truth; debounced autosave + local unsaved snapshot; explicit conflict compare/refresh, không last-write-wins silent | authoring |
| P3-D5 | Upload boundary | XHR progress + max 3 bounded retries/re-presign; no claim resumable; preserve current size/provider constraint | media UI |
| P3-D6 | Accessibility publish gate | Approved verbatim timed captions required for prerecorded instructional video, hoặc documented equivalent-media exception approved by reviewer/product owner | publish/player |
| P3-D7 | Q&A MVP | Learning-owned Question/Answer; enrolled learner asks; instructor owner/admin answers/moderates; no votes/feed; canonical notifications | Q&A |
| P3-D8 | Support case owner/commands | Existing Auth support ticket is case shell; owner services expose typed evidence/commands via internal APIs; Auth never reads their DB | admin/support |
| P3-D9 | Pilot SLO | Adopt baseline: 99% payment→entitlement and eligible→certificate within 60s; all seeded cases recover/reconcile within 15m | Exit Gate |
| P3-D10 | Public certificate identity | Reuse Phase 2 minimal payload; UI must not enrich with viewer/session identity or email | certificate |
| P3-D11 | Notification scope | Only enrollment/payment/completion/certificate/assessment/Q&A transactional facts; event ID required and deep link allowlisted | notifications |
| P3-D12 | Data/package/migration approval | Approve exact Auth/Learning schema migrations, browser package and disposable target separately | schema/tooling |

## 7. UX and domain state contracts

### 7.1 Critical state vocabulary

Mỗi critical action phải có các state phù hợp, không chỉ toast chung:

| Flow | Required states |
|---|---|
| Auth recovery | idle, submitting, generic accepted, token invalid/expired/used, password validation, success, delivery temporarily unavailable |
| Draft | clean, dirty, saving, saved+timestamp, offline/local recovery, conflict, validation blocked, retry |
| Upload/transcript | requesting, uploading+percent, confirming, processing, needs review, approved, failed+reason, retry exhausted |
| Publish | validating, blockers grouped by domain, preparing dependency, publishing, success version, conflict/already published, retry-safe failure |
| Enrollment | free enrolling, payment redirect, payment confirmed-entitlement pending, entitled, failed/retryable, support escalation |
| Learning | loading, unavailable, access denied, resume, required/optional, saving progress, completion pending/blocked/eligible |
| Assessment | not started, in progress/autosaving, unsaved/retry, submitting, graded pass/fail, feedback withheld/available, retry locked/available/exhausted |
| Certificate | evaluating, issued, not eligible+reasons, delayed, revoked, superseded, invalid/not found |
| Q&A | empty, loading, creating, open, answered, moderated/hidden, forbidden, retry |
| Support case | evidence loading/partial, invariant state, command preview, precondition failed, executing, succeeded, already reconciled, audit link |

Errors không nhắc tên microservice. Typed reason code từ owner service được map sang remediation copy; frontend không suy diễn lifecycle từ HTTP status hoặc percentage.

### 7.2 Responsive/accessibility bar

- WCAG 2.2 AA-oriented implementation cho scoped golden paths; automated scan không thay manual audit.
- Full keyboard operation, visible focus, logical focus return sau dialogs/reorder, semantic headings/labels/status announcements.
- Caption `<track>`/equivalent and accessible transcript with timestamps; no autoplay-dependent instruction.
- Assessment groups, validation/error summary và feedback readable by screen reader; không dựa màu duy nhất.
- Drag/drop có keyboard alternative và move up/down fallback.
- Target viewports tối thiểu: 360×800, 768×1024, 1280×800; không horizontal overflow trên core paths.
- Reduced motion respected; loading skeleton/status không làm focus jump.

## 8. API, event và security impact

### 8.1 Auth recovery

Recommended commands:

- request reset by email with constant-shape response;
- confirm token + new password; token stored hash-only, short expiry, single use;
- invalidate all refresh tokens after success; audit request outcome without email enumeration/raw token;
- safe `returnTo` uses Phase 1 allowlist and is consumed once after login.

Notification delivery endpoint must be internal-secret protected, bounded to typed password-reset intent, redact token in logs and not expose generic arbitrary-email capability.

### 8.2 Q&A

Learning owns `Question`/`Answer`/moderation state and emits facts through its outbox. Authorization uses pinned enrollment and Course owner lookup. Public browse is not required; learner sees only Q&A for entitled course/version/lesson. Admin/instructor mutations require reason where moderation changes visibility.

### 8.3 Support cases

Auth ticket stores case type and resource references/correlation ID, not foreign domain truth. Evidence is aggregated through internal APIs:

- paid-no-access: Payment order fact/outbox state + Learning enrollment/pin;
- eligible-no-certificate: latest CompletionDecision/reasons + Certificate/outbox;
- assessment dispute: AssessmentVersion/Attempt/Answers/GradingDecision chain.

Commands are owner-owned, idempotent and audited:

- re-emit/reconcile entitlement for a verified completed order;
- re-evaluate one enrollment and issue if eligible;
- deterministic regrade one submitted attempt against same immutable version.

No “mark paid”, “force complete”, arbitrary score/certificate creation, raw DB edit hoặc impersonation.

### 8.4 Canonical notifications/reviews

- Notification consumes versioned domain facts with `event_id`; no internal write without dedupe key for scoped event types.
- Deep links map only to allowlisted app routes and actor-authorized resources.
- Review eligibility queries latest eligible CompletionDecision for pinned enrollment; no percentage threshold or client flag.
- Notification failure does not roll back domain fact; delivery state/remediation stays explicit.

## 9. Dependency graph

```text
Phase 2 CLOSED
  └─ P3-00 rebase + P3-D1…D12 review
       ├─ P3-01 browser/state/accessibility harness
       ├─ P3-02 visitor recovery + truthful catalog/detail
       ├─ P3-03 authoring draft recovery + reorder
       │    └─ P3-04 upload/transcript review + atomic publish
       ├─ P3-05 free/paid enrollment pending/retry
       │    └─ P3-06 versioned learn/resume/caption/checklist
       │         ├─ P3-07 assessment experience
       │         └─ P3-08 certificate receive/verify
       ├─ P3-09 minimal Q&A
       ├─ P3-10 reviews + canonical notifications
       └─ P3-11 three admin/support cases

P3-02…P3-11
  └─ P3-12 golden browser/a11y/responsive/SLO verification
       └─ P3-13 closeout/findings/docs
```

## 10. Ordered implementation slices

### P3-00 — Mandatory post-Phase-2 rebase và review

**Mục đích:** biến dependency-locked plan thành execution-ready plan trên live source.

**Thay đổi:** đọc Phase 2 closeout/ADRs/findings; đối chiếu routes/schema/config/tests/Git; cập nhật current/target/files/contracts; approve P3-D1…D12; record package/migration targets.

**Acceptance:** không còn assumption dựa vào proposed Phase 2; mọi dependency có live evidence link; no scope change hidden in implementation.

**Verification:** docs link check, `git diff --check`, review record.

**Rollback:** docs-only; giữ status dependency-locked nếu thiếu input.

### P3-01 — Browser harness, fixture và critical-state contract

**Mục đích:** tạo proof mechanism trước UI change.

**Thay đổi:** approved browser runner/config; disposable deterministic six-service profile; seeded Visitor/Student/Instructor/Admin/course/order/evidence fixtures; page objects tối thiểu; screenshot/trace on failure; accessibility scan helper; no real secrets.

**Acceptance:** một smoke path per actor chạy trong CI; failures giữ trace/screenshot; fixture reset idempotent; browser đi qua Kong như production architecture.

**Verification:** CI/local disposable run, architecture guard, package lock diff review.

**Rollback:** remove/disable new CI job only with reviewer approval; API/unit gates remain.

### P3-02 — Visitor recovery và truthful course promise

**Mục đích:** visitor có thể quyết định, authenticate/recover và tiếp tục intent.

**Thay đổi:** Auth reset token/request/confirm + Notification typed delivery + forgot/reset UI; generic anti-enumeration copy; login return intent regression; course detail renders outcomes, target learner, workload, required/optional items, assessment rule and caption/transcript availability from active version.

**Acceptance:** request for known/unknown email has indistinguishable public response; expired/used token denied; success revokes sessions; malicious return URL rejected; course copy matches API state and omits unsupported claim.

**Verification:** Auth security/unit/integration, notification redaction, browser register/recover/login/return, catalog/detail assertions.

**Rollback:** disable reset request while keeping support fallback truthful; never log or expose raw tokens.

### P3-03 — Instructor workspace, autosave/recovery và reorder

**Mục đích:** author không mất draft và có thể cấu trúc course tối thiểu.

**Thay đổi:** decompose giant wizard by bounded panels/hooks; server revision/ETag; debounced autosave; local unsaved recovery; dirty/saving/conflict UI; reuse chapter reorder action; add lesson reorder command/action; keyboard/pointer reorder; typed VIDEO/ARTICLE and required policy fields.

**Acceptance:** reload recovers last acknowledged server draft; unsaved local changes are offered, not silently applied; two-tab conflict is explicit; section/lesson order persists exactly; forbidden user cannot edit/reorder.

**Verification:** component/domain tests where added, browser reload/offline/conflict/reorder paths, keyboard test.

**Rollback:** explicit save remains available; autosave flag off must not discard local/server data.

**Checkpoint A:** usability/contract review with one representative draft before media/publish work.

### P3-04 — Upload progress/retry, transcript review và atomic publish

**Mục đích:** complete instructor golden path without overstating media capability.

**Thay đổi:** XHR progress adapter, abort/re-presign/confirm state and max retry; asset processing/readiness display; transcript load/edit/timed preview/approve/reject/retry; accessibility exception workflow if approved; publish blocker preview and one Phase 2 command.

**Acceptance:** percent is actual upload progress; expired intent obtains a new intent safely; retry budget visible; failure never marks asset ready; only owner/admin reviews; publish cannot bypass transcript/content/policy blockers; double click/retry publishes once.

**Verification:** Media/Course contracts, browser upload success/failure/retry/transcript/publish, focus/error announcements.

**Rollback:** keep draft editable; disable publish/upload rather than accept partial media or unreviewed captions.

### P3-05 — Free/paid enrollment pending và retry UX

**Mục đích:** learner biết money/access state và có deterministic next action.

**Thay đổi:** preserve return intent through login/payment; free idempotent enroll; payment return/order detail shows payment vs entitlement separately; polling/backoff bounded; retry/reconcile or support escalation with correlation ID; no duplicate order/enrollment.

**Acceptance:** free enroll enters pinned course once; completed payment without enrollment displays pending + SLO, not failure/success lie; retry is idempotent; terminal payment failure offers safe new-order path; entitlement success deep-links correct version.

**Verification:** browser free/paid pending/retry/duplicate; Payment→Learning event tests; seeded delayed-event timing.

**Rollback:** disable automatic polling/retry while preserving order history/support link; never recreate paid fact client-side.

### P3-06 — Versioned learning, accessible player/transcript và completion checklist

**Mục đích:** learner can resume and understand exact required work.

**Thay đổi:** use pinned-version DTOs; resume by lessonVersion; VIDEO/ARTICLE renderers; authorized playback URL refresh; approved caption track and transcript panel; validated progress commands; required/optional labels; typed completion reasons/checklist.

**Acceptance:** republish does not change active learner curriculum; caption/transcript keyboard readable; protected transcript/media denied cross-user/course; client cannot mark completion without rule evidence; checklist updates from canonical decision/evidence.

**Verification:** Learning/Media regression, browser resume/reload/expired URL/article/video/caption/checklist, keyboard/manual screen-reader sample.

**Rollback:** deny inaccessible/broken asset and show remediation; no fallback to mutable current curriculum.

### P3-07 — Assessment authoring and learner experience

**Mục đích:** complete practice/assessment feedback loop on Phase 2 lifecycle.

**Thay đổi:** instructor configure/items/policy/preview within draft; learner start, answer autosave/recovery, submit confirmation, result, policy-aware feedback, retry timer/limit; focus/error handling; no answer-key leak.

**Acceptance:** optional course hides assessment requirement; required course shows policy before start; refresh restores answers; submit once; feedback timing honored; retry before allowed returns typed state; exhausted attempts explain completion impact.

**Verification:** browser instructor + learner paths, network interruption/autosave, IDOR/answer leak, keyboard/screen-reader forms.

**Rollback:** stop new attempt start while preserving in-progress/history; never route to legacy AssessmentSession.

### P3-08 — Completion and certificate receive/verify

**Mục đích:** close learner promise with explainable credential.

**Thay đổi:** eligibility pending/reason UI; certificate issuance state; dashboard/detail; public verify by certificate number; invalid/revoked/superseded display; printable/share view uses certificate payload, not viewer identity.

**Acceptance:** eligible-no-certificate shows delayed state/support correlation; repeat refresh cannot duplicate issuance; public verify leaks no email/userId/raw evidence; revoked/superseded status accurate.

**Verification:** browser event-order/issuance/verify states, public API privacy test, print accessibility check.

**Rollback:** public verify can be disabled/rate-limited while authenticated history stays; issuance safe-off if evaluator regression.

### P3-09 — Restore minimal course/lesson Q&A in Learning

**Mục đích:** close PROD-001 without reintroducing Community.

**Thay đổi:** additive Learning models/migration; list/create/detail/answer/moderate commands; courseVersion/lessonVersion scope; entitlement and owner/admin checks; learner/instructor UI integrated in course/lesson/workspace; redirects cut over only after capability enabled.

**Acceptance:** enrolled learner asks; non-enrolled user denied; instructor can answer only owned course; admin moderation requires reason/audit; hidden content not leaked; no feed/group/upvote endpoints/navigation.

**Verification:** actor/resource matrix, migration tests, browser learner→instructor answer→learner view, moderation state.

**Rollback:** disable entry points and restore truthful support redirect; preserve Q&A rows/history.

### P3-10 — Reviews và canonical notifications

**Mục đích:** supporting surfaces chỉ phản ánh canonical facts.

**Thay đổi:** review eligibility from CompletionDecision; event producers/consumers/templates/deep links for assessment result, completion/certificate and Q&A; mandatory eventId dedupe; delivery/pending/error states where user-visible.

**Acceptance:** percentage alone cannot unlock review; duplicate event makes one notification; link target authorized/allowlisted; notification absence does not mutate domain completion.

**Verification:** Course/Learning/Notification contract and duplicate-event tests; browser deep-link/read state.

**Rollback:** disable affected consumer/template; domain fact stays canonical and queryable.

### P3-11 — Three bounded admin/support cases

**Mục đích:** operator giải quyết core incident without DB/log guesswork.

**Thay đổi:** typed ticket case/resource refs; internal evidence clients; case summary/timeline; command preview/preconditions/reason/idempotency/audit for entitlement reconcile, completion reevaluate/certificate issue, assessment regrade; partial-evidence state.

**Acceptance:** admin can identify invariant and execute only approved command; already-reconciled is safe success; stale precondition stops command; every write stores actor/reason/trace/result; no arbitrary payload/score/status edit.

**Verification:** internal-secret and AdminGuard negatives, owner service command tests, browser three seeded incidents, audit assertion.

**Rollback:** disable command buttons/endpoints while retaining read-only evidence and tickets.

**Checkpoint B:** security/support review before commands enabled outside disposable environment.

### P3-12 — Golden paths, accessibility, responsive và SLO pilot

**Mục đích:** prove Phase 3 exit criteria from browser and event timing.

**Thay đổi:** complete state matrix; automated browser runs; keyboard and accessibility scans; documented screen-reader passes; viewport evidence; inject delayed/duplicate/dependency failures; capture payment→entitlement and eligible→certificate timings.

**Acceptance:** four actor paths pass; no critical state missing; zero critical automated a11y violations in scoped pages; manual blockers zero; pilot meets P3-D9 or Phase stays open with corrective work.

**Verification:** CI artifacts, timing report, trace/screenshots, manual audit record.

**Rollback:** not applicable as proof slice; failure reopens owning slice.

### P3-13 — Full verification và closeout

**Mục đích:** update canonical truth and close only with fresh evidence.

**Thay đổi:** full unit/integration/browser/build/lint/generate/smoke; architecture/security/performance/code review; update findings/ADRs/API/event/runbooks; remove only compatibility flags/routes approved for cutover; record residuals/Phase 4 handoff.

**Acceptance:** §15–§17 pass, no scope leakage, review sign-off recorded.

**Rollback:** Phase remains open; revert/disable failed slice per documented safe flag/adapter.

## 11. Files likely touched after approval/rebase

| Area | Dự kiến |
|---|---|
| Auth/recovery/support | Auth Prisma schema/migrations; auth/support/admin modules/tests; notification internal typed delivery; examples/config |
| Course/version authoring | Course draft/publish/reorder/transcript endpoints/tests established by Phase 2; minimal additions only where UI contract needs them |
| Learning | Q&A models/module; assessment/completion/certificate API integration; internal support evidence/commands; outbox/tests |
| Payment | order entitlement evidence/single-case reconcile command and tests; no refund redesign |
| Notification | canonical event consumers/templates/dedupe/deep links/tests |
| Web | auth/course/instructor/learn/assessment/certificate/Q&A/support/admin pages/actions/components; focused authoring decomposition |
| Browser tests | approved config/fixtures/specs/scripts/CI job; no real credentials/secrets |
| Gateway/shared | Kong route precedence for reset/public verify/Q&A if needed; shared DTOs/Kafka events; architecture tests |
| Docs | Phase 3 closeout, findings, ADR/API/event/runbooks, support/a11y/SLO evidence |

Exact file list phải được regenerate ở P3-00. Không dùng bảng này để justify unrelated cleanup.

## 12. Data/migration và rollback considerations

### 12.1 Expected additive changes

- Auth: password reset token hash, expiry/used/request metadata; optional typed support case/resource references.
- Learning: Q&A question/answer/moderation data; only add fields needed by Phase 2-backed UI/support commands.
- Notification: enum/template/event coverage only if schema requires; preserve prior rows.

Rules:

- no raw password-reset token in DB/log/notification history;
- no foreign-service domain snapshots copied into Auth support DB as truth; only references/cached display with freshness marker;
- Q&A binds course/version/lesson IDs and retains moderated history; deletion defaults soft/hidden;
- no destructive migration or Phase 2 legacy cleanup;
- dry-run/count/constraint/rollback on approved disposable target before any shared target.

### 12.2 UI rollout flags and rollback

Recommended independently reversible flags:

- password recovery request;
- authoring autosave/reorder;
- transcript learner delivery;
- assessment start;
- Q&A;
- support write commands;
- new notification consumers.

Rollback disables entry/command while preserving canonical data and read-only history. Paid content, assessment answers, completion decisions, certificates và support audit không được xóa để “rollback UI”.

## 13. Security, privacy và abuse cases

- Password recovery: enumeration, token brute force/replay, expired token, session fixation, open redirect, log leakage, email flood/rate limit.
- Authoring: foreign course/version edit, stale revision overwrite, malicious HTML/content, publish double click, hidden blocker bypass.
- Upload/transcript: foreign attachment, MIME/size mismatch, retry cost abuse, unreviewed/AI context publication, signed URL leakage.
- Assessment: attempt/answer IDOR, answer key exposure, double submit, client score tampering, retry bypass, instructor cross-course access.
- Q&A: non-enrolled read/write, instructor ownership, stored XSS, spam/rate limit, moderation audit and hidden-content leak.
- Certificate: enumeration/rate limit, PII minimization, viewer-identity substitution, revoked/superseded caching.
- Support: AdminGuard/InternalGuard, stale precondition, idempotency, reason required, no arbitrary commands, sensitive evidence redaction.
- Browser fixtures: synthetic data only; no real secrets/PII in screenshots/traces/artifacts.

## 14. Testing and verification matrix

| Actor/path | Happy path | Negative/recovery path |
|---|---|---|
| Visitor | discover → detail → register/login → return → enroll | recovery unknown/expired/used; malicious return; unavailable delivery |
| Instructor | approved → recover draft → typed author → reorder → upload → transcript review → publish | unauthorized, autosave conflict/offline, upload expiry/retry exhausted, publish blockers/double submit |
| Student | enroll/pay → pending → access → resume → caption/transcript → complete → assessment → certificate | delayed entitlement, wrong version, unqualified completion, autosave network loss, retry locked, cert delayed/revoked |
| Q&A/review | ask → answer → notification; eligible review | non-enrolled, wrong instructor, moderated content, percentage-only review denied |
| Admin/support | inspect and reconcile each of 3 cases | partial evidence, stale precondition, duplicate command, non-admin/internal-secret failure |

Required test layers:

- service unit/state/authorization tests;
- disposable DB migration/concurrency/integration tests;
- API/event/Kong contract tests;
- browser E2E through Kong;
- automated accessibility + manual keyboard/screen-reader record;
- responsive screenshots/assertions at agreed viewports;
- seeded SLO timing and delayed/duplicate event scenarios;
- full Phase 1 and Phase 2 regression suites.

Closeout command set is finalized in P3-00. Expected baseline:

```text
pnpm prisma:generate:all
pnpm test
pnpm test:architecture
pnpm build
pnpm lint
pnpm test:smoke
<approved browser test command>
```

## 15. Acceptance criteria

- [ ] Visitor sees truthful course outcomes/requirements/accessibility and safely returns after register/login/recovery.
- [ ] Password reset is non-enumerating, expiring, single-use and revokes sessions; raw token is not persisted/logged.
- [ ] Only approved instructor can author; autosave/recovery/conflict states are explicit and tested.
- [ ] Section and lesson reorder work by pointer and keyboard and persist against correct draft revision.
- [ ] Upload reports real progress, has bounded retry, never claims resume, and failure cannot mark media ready.
- [ ] Instructor can review/approve verbatim transcript and publish atomically only when all blockers pass.
- [ ] Free/paid enroll is idempotent; completed-payment/pending-entitlement state and remediation are explicit.
- [ ] Learner always reads pinned CourseVersion, resumes correctly and cannot access foreign/protected content.
- [ ] Prerecorded video meets approved caption/transcript gate or documented exception; transcript is accessible.
- [ ] Required/optional checklist comes from policy/evidence, not mutable lesson count/client boolean.
- [ ] Assessment start/autosave/submit/review/retry honors immutable policy and handles refresh/network failure.
- [ ] Eligible completion issues one certificate; public verify is minimal, accurate for invalid/revoked/superseded.
- [ ] Minimal Q&A supports authorized ask/answer/moderation; no Community/feed/vote scope is introduced.
- [ ] Reviews use CompletionDecision eligibility; notifications are canonical-event driven and deduped.
- [ ] Admin can safely resolve the three scoped cases with reason/precondition/idempotency/audit and no arbitrary writes.
- [ ] Four actor browser paths and all critical negative/recovery states pass at agreed viewports/accessibility bar.
- [ ] Pilot SLO targets in P3-D9 pass on repeatable seeded/disposable evidence.

## 16. Definition of Done

- [ ] Phase 2 is `CLOSED`; P3-00 source reconciliation and plan amendment completed.
- [ ] P3-D1…D12 approved with reviewer/date, exact package/migration targets and amendments.
- [ ] P3-01…P3-13 completed in dependency order with linked fresh evidence.
- [ ] No critical action lacks loading/error/empty/pending/retry/remediation state.
- [ ] Browser/a11y/responsive/SLO artifacts are reproducible in CI/disposable profile.
- [ ] Security/privacy review has no open blocker for reset, media, assessment, Q&A, certificate or support commands.
- [ ] In-scope findings have final state, owner, test evidence, rollback and residual risk in registry/closeout.
- [ ] Full unit/integration/contract/browser/build/lint/generate/smoke gates pass; exceptions cannot waive an Exit Gate.
- [ ] Docs/ADRs/API/event/runbooks match behavior; unsupported copy/navigation is absent.
- [ ] No new service/database/framework/capability outside approved scope; no Community/AI/full reconciliation scope creep.
- [ ] No production/shared migration or package install occurred without separate explicit approval; no auto-commit.

## 17. Exit Gate

> **Post-Phase-4 disposition:** Phase 5 chỉ bắt buộc browser/a11y/actor/SLO evidence cho Product Core demo và hai hero incidents. Tiêu chí broad coverage bên dưới được satisfy hoặc re-scope có decision record; không âm thầm coi compile/unit test là closeout.

Phase 3 chỉ `CLOSED` khi reviewer confirms:

1. Visitor, Student, Instructor và Admin golden browser paths pass, including critical recovery paths.
2. No critical action lacks loading/error/empty/pending/retry state.
3. Prerecorded instructional video passes approved caption/transcript gate; keyboard/screen-reader evidence has no blocker.
4. Learner sees exact required work, receives policy-valid feedback and retries only when allowed.
5. Payment→entitlement and eligible→certificate meet approved pilot SLO on repeatable evidence.
6. Public course/certificate/Q&A/notification surfaces reflect canonical state and preserve privacy/authorization.
7. Three support incidents have deterministic, reasoned, idempotent and audited resolution commands.
8. Accessibility/responsive audit passes agreed scoped bar.
9. Phase 1/2 invariants remain green and no later-phase scope was silently pulled in.

## 18. Review record, stop conditions và transition

### 18.1 Review record

| Field | Value |
|---|---|
| Reviewer | `TBD` |
| Review date | `TBD` |
| Decision | `PROPOSED — dependency-locked` |
| Phase 2 closeout/rebase evidence | `NOT AVAILABLE at planning baseline` |
| Approved migration target/command | `NONE — planning-only` |
| Approved package changes | `NONE — browser runner requires explicit decision` |
| Amendments | `Must be completed in P3-00` |

### 18.2 Stop conditions

Dừng và quay lại review nếu:

- Phase 2 chưa closed hoặc live DTO/state khác dependency contract;
- cần new service/database/framework/package ngoài P3-D12;
- recovery không thể tránh enumeration/raw-token persistence;
- autosave/reorder có thể silent overwrite draft;
- upload UI phải claim resumable/transcode/HLS ngoài capability;
- caption gate không có approved exception policy hoặc AUTO_CONTEXT bị dùng như transcript;
- assessment UI cần legacy session/answer inference/client grading;
- Q&A mở sang Community/feed/votes/generic social moderation;
- support command cần direct cross-DB, force payment/completion/score/certificate hoặc arbitrary payload;
- browser/SLO environment không repeatable hoặc dùng real secrets/PII;
- Exit Gate bị đề nghị hạ xuống chỉ vì build/unit test pass.

### 18.3 Phase transition

Historical transition rule trước early implementation yêu cầu:

1. Phase 2 status là `CLOSED` với full Exit Gate evidence;
2. P3-00 hoàn tất và plan không còn `DEPENDENCY-LOCKED`;
3. reviewer approve scope/decisions/tests/rollback;
4. migration/package approvals được ghi riêng nếu cần.

Source hiện đã implement Phase 3 và một phần Phase 4 safe-off. Không tiếp tục dùng section này để authorize code; Phase 5 phải reconcile/re-scope residual Phase 2–4 trước khi bắt đầu AI/Agent.
