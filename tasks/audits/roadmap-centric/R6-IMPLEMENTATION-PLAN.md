# R6 — Legacy Simplification & R5 Carry-over Implementation Plan

> **Current disposition 2026-10-13:** [checkpoint §8](WORK-SESSION-CHECKPOINT.md#8-final-r5r6-resolution--r7-implementation-session--2026-10-13) báo cáo R5–R6 current-product technical resolution và R7 WP01–WP08 implemented/technically accepted. Giữ evidence đó; §11.1–11.6 và banner ngày 2026-10-12 dưới đây là lịch sử trước resolution, không còn chỉ dẫn R7 plan-only. H1 original Course V1/V2 vẫn **PENDING ORIGINAL BACKUP/PROVENANCE**, không claim historical purchased delivery restored. SePay real QR/webhook **DEFERRED**; human validation **PENDING**. Task hiện tại là R1–R7 Final Product Stabilization & Manual UAT Preparation theo [Master §0](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md#0-đọc-đầu-tiên-authority-và-việc-tiếp-theo): chỉ sửa lỗi còn tồn tại/kiểm delta, không nghiệm thu lại các phần PASS, reset/reseed toàn DB, commit, merge, deploy hoặc mở R8/R9.

> **Current status 2026-10-12:** user đã thay task review-only bằng **R1–R6 Final Stabilization & R7 Implementation Planning**, authorize source fixes/development tests; không reset/reseed, implement R7, commit, merge hoặc deploy. **§1–10 bên dưới là baseline gap review trước stabilization**, giữ evidence/findings lịch sử; các câu `OPEN`, runtime-off hoặc implementation-not-authorized trong baseline không phải current disposition. Đọc **§11** cho correction/evidence/gates hiện tại và [R7 Plan](R7-IMPLEMENTATION-PLAN.md) cho blueprint duy nhất. SePay real QR/signed webhook/provider integration **DEFERRED** theo user; không chặn checks độc lập provider, không provider E2E PASS.

> **Cho Agent thực thi:** đọc Master Plan và toàn bộ gates bên dưới trước khi dùng `executing-plans` hoặc `subagent-driven-development`. Chỉ thực thi sau authorization mới; không tự commit theo mặc định của skill. Checklist chưa đánh dấu là công việc tương lai.

**Ngày review:** 2026-10-12. **Branch:** `binhdevk4`. **HEAD:** `fe45799a52e3607fc80b33eb3ea9645ed940a5b6` **cộng working tree R5 chưa commit**, bao gồm files untracked. Đây là baseline review; không phải SHA chứa implementation R5 đã commit.

**Goal:** một active learning model Roadmap → Item → Resource + My Roadmap, với Creator/Admin/Learner dùng cùng workflow, bảo toàn delivery, purchases và evidence lịch sử.

**Architecture:** dùng nguyên sáu owner services, Kong, Course immutable versions, Learning enrollment/access/personal composition, Payment ledger/outbox và Media protected delivery. Cut over consumers và hợp nhất logic hiện hữu; không thêm Resource service, catalog/SKU, Roadmap version registry hay migration lịch sử theo title.

**Tech stack:** NestJS/Prisma/PostgreSQL, Kong/Kafka/Redis hiện hữu; Next.js/React, NexEdu components/tokens; Vitest, maintained Playwright và Playwright MCP.

**Spec:** [Master Product Plan](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md) §3–5, §8–11, đặc biệt R6; [R5 blueprint](R5-IMPLEMENTATION-PLAN.md) §4–11 dùng làm acceptance đối chiếu, không lấy status planning lịch sử làm source runtime.

**Disposition:** review/planning hoàn tất ở tài liệu này; **R5 OPEN — NOT TECHNICALLY ACCEPTED; R6 PLANNED — IMPLEMENTATION NOT AUTHORIZED / NOT READY FOR CUTOVER**. Không đóng R5, không implement R6 trong task này. Không có R6 implementation plan cũ trong checkout; scope R6 hiện có là §10 Master Plan, được chi tiết hóa tại đây.

## 1. Kết luận và cách đếm

**25 vấn đề R5 còn mở:** **14 R5 Critical** (13 finding source/contract + 1 gate QA chưa đạt), **10 R6 Carry-over**, **1 Historical Recovery H1**. Có thêm **5 gap của scope R6 chính thức** L01–L05; không tính chúng lần nữa thành lỗi implementation R5. Đếm theo finding/nhóm nguyên nhân được gắn ID, không theo mỗi symptom hoặc test còn thiếu; đây không phải cam kết đã phát hiện mọi lỗi của repository.

- C01–C13 phải sửa/verify trong R5 trước replacement/cutover tương ứng. C14 là gate xác minh, không phải bằng chứng đã phát hiện thêm vulnerability/payment defect.
- G01–G10 được gắn thẳng vào R6 WP03–WP05/WP07–WP08; Agent triển khai R6 phải giải quyết các ID này cùng WP, không tạo đợt sửa R5 UX riêng.
- H1 giữ nguyên blocker **full historical compatibility/full R5 exit**. R6 planning và inventory không giải quyết H1; truthful unavailable không biến thành historical recovery PASS.
- L01–L05 là Legacy Simplification vốn có, nằm trong WP01–WP02/WP06–WP08; không mở rộng sang R7 full redesign/coverage hoặc R8/R9 AI.

Readiness thực tế: contracts/schema và phần owner logic đã có; source còn bypass/races/missing snapshot content, Web không nối đúng owner contracts, normal app runtime đang tắt. Không có cơ sở giữ claim “technical workflow complete; R6 readiness confirmed”. Unit/typecheck PASS ở §2 không làm thay đổi kết luận này.

## 2. Evidence mới, giới hạn và kiểm tra đã chạy

### 2.1 Fresh observations, 2026-10-12

| Evidence | Kết quả thực chạy | Giới hạn |
|---|---|---|
| Git branch/HEAD/status | `binhdevk4`, HEAD trên; source/schema/Kong/Web R5 modified hoặc untracked từ trước task | Đọc working tree, không chỉ `git show HEAD`; không reset/checkout/commit |
| Playwright MCP `/roadmaps` | `http://localhost:3000/roadmaps`: `ERR_CONNECTION_REFUSED` | Không có fresh browser journey, mobile/keyboard/Axe PASS |
| HTTP read-only | Web 3000 và app services 3001–3006 `ECONNREFUSED`; Kong 8000 `/course/api/public/roadmaps` trả 502 upstream unavailable | Không chạy mutation API hay integration suite với app services tắt; không suy đây là lỗi source handler |
| Docker Compose read-only | Kafka, Kong, `nexedu-course-postgres` healthy; Course local `127.0.0.1:5433` | Infrastructure healthy không đồng nghĩa app services healthy; không start/stop/restart trong task này |
| Course SQL `BEGIN READ ONLY` | `courses=0`, `course_versions=0`, `course_review_submissions=0`, `creator_workflow_commands=0`, `knowledge_resource_mappings=0`; `roadmap_catalog_state=1` | Không có persisted R5 workflow fixture/history để inspect; không suy chưa từng có transient run |
| Course migration ledger | 44 records: 43 finished, 1 rolled back, 0 unresolved; migration `20261011180000_creator_resource_workflow` có một rolled-back attempt và một finished attempt | Không gọi 44 migrations applied hoặc che failed attempt; không apply migration/seed |
| Learning SQL read-only | 39 migration records/38 finished/0 unresolved; 20 enrollments, 15 distinct non-null version pins, 1 revoked; 0 personal roadmaps | Course local không có version cho các pins; không repin/fabricate; chưa inspect content của từng historical pin |
| Payment SQL read-only | 18 migration records/17 finished/0 unresolved; orders: 6 COMPLETED (4 null pins), 2 PENDING, 2 EXPIRED, 1 FAILED, 3 REFUNDED (2 null pins); 1 outbox row | Null completed/refunded pins cần classify provenance/policy trong H1; không tự kết luận cả sáu là new payment bug hoặc backfill |
| Media SQL read-only | 12 media assets; 3 finished migrations/0 unresolved | Assets tồn tại không chứng minh bytes/provider access; không đọc/log credential, PII hoặc content bodies |
| Exact mapping payload reproduction | Parser source transpile in memory rồi gọi với payload Web: `MAPPING_INPUT_INVALID: Unknown fields: expectedCatalogRevision` | Pure contract reproduction, không HTTP runtime; không tạo harness/file source |

Sandbox Docker/network denial được retry bằng read-only escalation. Hai SQL attempts ban đầu dùng tên cột camelCase bị PostgreSQL `42703`, sau đó query lại đúng `course_version_id`, `revoked_at`; kết quả trên là query sửa đúng. Attempt `tsx -e` bị `uv_os_get_passwd ENOMEM`, reproduction sau dùng Node/TypeScript transpile trong memory; không claim attempt lỗi là PASS. Không ghi secrets vào output hoặc tài liệu.

### 2.2 Fresh checks

| Command/phạm vi | Exit/kết quả | Không chứng minh |
|---|---|---|
| Root `pnpm.cmd exec vitest run packages/types/test/creator-resource.test.ts packages/types/test/roadmap.test.ts packages/types/test/personal-roadmap.test.ts services/course-service/test/course/course-authoring-workflow.test.ts services/course-service/test/course/creator-review-workflow.test.ts services/course-service/test/course/creator-workflow-command.test.ts services/course-service/test/roadmap/creator-item-mapping.test.ts services/course-service/test/roadmap/creator-resource-resolution.test.ts` | 0; 8 files, 74 tests PASS | Real transactions/races, browser/API contract integration, actual paid access/history |
| Independent reviewer: existing Learning access, Payment order and Media authorization focused suites | 0; 3 files, 59 tests PASS | Provider settlement, real bytes, actor context through Kong/Web |
| Independent reviewer: existing Payment refund and Media controller focused suites | 0; 2 files, 49 tests PASS | Historical delivery/recovery; no synthetic-to-human promotion |
| `pnpm.cmd exec tsc --noEmit --incremental false`, cwd Course service | 0 | Mutable state/race correctness or truth of manually declared Web DTOs |
| Same command, cwd Web | 0 | Routes exist, real API envelope matches generic type assertion, UX works |

Independent reviewers `/root/course_review`, `/root/access_review`, `/root/ui_legacy_review` read source/contracts/tests in disjoint domains. Parent re-read material findings and reproduced mapping payload rejection. Reviewer unit results are identified separately; no reviewer ran the full R5 runtime workflow. No full build/lint/E2E/integration run claimed. Source findings below remain source evidence unless §2 says otherwise.

## 3. R5 Critical register — bắt buộc trước cutover

P0 = bypass/unauthorized decision. P1 = integrity, access, major workflow integration/regression hoặc required verification gate. Tất cả OPEN. Các giải pháp dưới đây là R5 prerequisites, **không phải R6 carry-over hoặc authorization sửa code trong task này**.

### C01 — P0: Creator publish bypass independent review (WP03/WP09)

**Evidence:** `services/course-service/src/course/course.controller.ts:2682` vẫn cho Instructor/owner; khi thiếu `submissionId`, nhánh `:2764` gọi legacy `courseVersionService.publish`. Web single-video editor `:399` và generic editor `apps/web-client/src/app/(instructor)/instructor/courses/[courseId]/page.tsx:1197` vẫn gọi direct publish.

**Impact/solution:** Creator có thể bỏ qua quyết định Admin. Chặn direct Creator publish; normal CTA là submit. Reuse sole approved publish, không thêm publish engine hoặc Admin bypass không có policy. **Dependency:** C02/C04/C05/C07. **AC:** direct Creator publish bị 403/409 dù payload hợp lệ; chỉ exact independently approved snapshot publish; current public/old pins giữ nguyên khi bị từ chối.

### C02 — P1: Legacy draft writers không serialize với submit (WP02)

**Evidence:** Course `course.controller.ts:2032` prechecks submission trước write `:2117`; Chapter `chapter.controller.ts:71` và Lesson `lesson.controller.ts:147` precheck ngoài shared Course lock. Một số dùng transaction array/revision increment nhưng không lock/recheck frozen state bên trong.

**Impact/solution:** writer đã vượt precheck có thể mutate sau submit; editor/revision bị lệch reviewed snapshot. Funnel metadata/Chapter/Lesson/reorder/remove/transcript writers qua `withCourseDraftLock`, revision/editor tracking/receipts. **Dependency:** WP01 schema existing, C08. **AC:** submit-vs-each-writer có một winner hợp lệ, stale/frozen writes 409; không lost update; published children/captions và public totals không đổi do draft edits.

### C03 — P1: Mapping edit/review/withdraw dùng captured stale row (WP04)

**Evidence:** `creator-item-mapping.service.ts:561` đọc/check status/revision/editor trước lock; `:621` lock Course/mapping nhưng không re-read. Update `:276` và withdraw `:412` cùng pattern.

**Impact/solution:** reviewer có thể approve proposal đã đổi sau preview; stale command ghi đè state/placement. Re-read dưới lock, enforce expected mapping/catalog revision + state/actor trên locked row; thống nhất lock order. **Dependency:** C08/C10. **AC:** edit-vs-review, withdraw-vs-review, hai reviews và catalog edit race chỉ một hợp lệ; stale 409; không materialize payload reviewer chưa thấy; withdraw một Item giữ sibling/free core.

### C04 — P1: Publish có thể thắng sai sau concurrent withdraw (WP03)

**Evidence:** `creator-review.service.ts:633` load/check APPROVED trước `runCreatorWorkflowCommand`; `:685` lock Course nhưng dùng captured submission và unconditional status update `:739`. `expectedRevision` không được enforce lên locked submission.

**Impact/solution:** withdrawal có thể bị overwrite thành PUBLISHED. Re-read/CAS status/revision/fingerprint dưới cùng lock, rồi activate exact snapshot. **Dependency:** C08. **AC:** withdraw-vs-publish và publish-vs-publish có một transition; stale 409; không thay pins, retire wrong version hay duplicate publication.

### C05 — P1: Snapshot và public projection bỏ reviewed metadata (WP02/WP03)

**Evidence:** `course.controller.ts:2224` lưu metadata edits của published Course trong overlay; `course-version.service.ts:267` builder dùng base title/description/level, không merge overlay/category. Approved publish `creator-review.service.ts:722` sync thumbnail/price/totals nhưng thiếu reviewed title/description/level/category.

**Impact/solution:** nội dung đã sửa không thực sự được review/publish; giá/tên giữa review và public thiếu nhất quán. Reuse `computeEffectiveCourseMetadata` trong frozen builder và bind đầy đủ metadata/category vào submission fingerprint; sync đúng snapshot khi publish. **Dependency:** C02/C04. **AC:** published Course sửa từng metadata field giữ public cũ trước publish; approved snapshot/hash/diff/public sau publish khớp các edits; slug stable; không lấy live overlay thay reviewed snapshot.

### C06 — P1: Frozen video version thiếu version-bound captions (WP03/WP08)

**Evidence:** `creator-review.service.ts:160` builder fingerprint có `servingTranscripts`, nhưng DRAFT creation `:200`–`:237` không copy LessonTranscript; legacy publish copy tại `course-version.service.ts:523`. Approved publish chỉ activate version.

**Impact/solution:** fingerprint chứa caption mà exact pinned delivery không có. Copy approved verbatim transcript vào frozen LessonVersion trong transaction, reuse existing caption policy; không update transcript của version cũ. **Dependency:** C02/C04. **AC:** submitted/published video có byte-equivalent approved captions, segment/content hashes; draft edits/remove không thay caption của purchaser v1; AUTO_CONTEXT/draft/wrong version bị deny.

### C07 — P1: Reviewed path bỏ Media readiness/provenance checks (WP03/WP08)

**Evidence:** `creator-review.service.ts:160` gọi builder trực tiếp; readiness ở `course-version.service.ts:338`–`:365` chỉ nằm trong normal preparation (asset kind/state/accessClass/Course/Lesson/uploader checks).

**Impact/solution:** submitted/published snapshot có thể tham chiếu unready/foreign media dù delivery owner fail closed. Extract/reuse readiness trong existing Course owner preparation và recheck mutable readiness cần thiết tại publish; outage fail closed, không fallback raw URL. **Dependency:** C06, existing Media contract. **AC:** foreign/wrong-type/unready/unauthorized provenance refs không submit/publish; valid owned COURSE_CONTENT draft asset ở UPLOADED/PROCESSED được submit nhưng vẫn protected trước publish; approved owned media playable/downloadable; revoked guest/auth HEAD/Range denial đúng qua Kong/proxy.

### C08 — P1: ACK-loss exact replay và concurrent receipt không được bảo đảm (WP02–WP04)

**Evidence:** mapping duplicate/state/revision checks `creator-item-mapping.service.ts:191`, `:309`, `:429`, `:578` chạy trước receipt helper; approved publish `creator-review.service.ts:654` rejects PUBLISHED trước lookup. `creator-workflow-command.ts:92` transaction recheck receipt trước lock, không explicit isolation/retry cho concurrent same-command unique conflict.

**Impact/solution:** command thành công nhưng mất ACK trả lỗi khi retry, UI không biết state thực; same-command concurrency chưa được chứng minh. Resolve authorized exact receipt trước mutable-state preconditions; giữ actor/input checks và different-payload 409; serialize/retry bounded theo existing DB pattern. **Dependency:** shared command helper/schema existing. **AC:** ACK-loss retry create/update/review/withdraw/publish trả stored result `replayed=true`, một audit row/mutation; concurrent identical commands cũng vậy; khác payload/actor không replay result trái phép.

### C09 — P1: FREE/preview exact delivery không có route/version đúng (WP05/WP06/WP08/WP11)

**Evidence:** `services/learning-service/src/roadmap/creator-resource-access.service.ts:221` chọn `/learn/.../{currentLessonVersionId}` cho mọi active enrollment; `/learn` owner `learning/learning.controller.ts:206` chọn enrollment pin. Guest FREE href ở `creator-resource-access.service.ts:219`/`:241` là `/courses/:slug/lessons/:lessonVersionId`, nhưng `apps/web-client/src/app/courses` không có lesson route. Preview descriptor `services/course-service/src/roadmap/creator-resource-resolver.ts:247`–`:271` sinh `/media/api/public/preview/:lessonId` hoặc `/preview/resource/:key`; Media controllers và public Kong allowlist (`kong.yml:660`–`:693`) không có những route này.

**Impact/solution:** v1 purchaser mở free lesson v2 nhận href OPEN nhưng learning v1 không chứa lesson đó; guest free/preview nhận descriptor trỏ vào route không tồn tại hoặc không được Gateway expose. Complete exact selector/version-aware free preview route/adapter trong Course/Media/Web hiện hữu, reuse existing delivery/provenance policies; allowlist chỉ exact reviewed published free resource/preview, không đổi ACL private assets hoặc dùng permissive public fallback. Không repin để sửa link. **Dependency:** current/retained Course manifest, C07, Kong/proxy method boundaries. **AC:** active v1 + FREE v2 selector mở đúng v2; actual guest free VIDEO/ARTICLE/RESOURCE descriptor resolve tới content/bytes/captions đúng; premium v2 vẫn denied/open-owned đúng policy; enrollment/evidence v1 giữ nguyên; guest/private/draft/withdrawn/revoked, guessed media ID và HEAD/Range không bypass owner policy. Existing protected Course delivery không regression.

### C10 — P1: Shared materialization rights/metadata không phản ánh exact source (WP04)

**Evidence:** `creator-item-mapping.service.ts:191` dedupe chỉ targetItem/sourceKey; rights lưu từng row `:247`; approval `:689` dùng rights row đó để replace shared source trong `roadmap.service.ts:82`. Cùng materialization hardcodes language vi và level ALL_LEVELS thay exact CourseVersion metadata (`:689`/`:702`), trái R5 §4.3.

**Impact/solution:** canonical provenance/useBasis thay theo approval cuối dù source chung; resource/source labels có thể khai sai ngôn ngữ/mức độ. Enforce normalized source-scoped rights dưới lock; conflict 409, context/outcomes vẫn per Item; derive title/language/level từ exact selected snapshot. **Dependency:** C03/C05. **AC:** hai Items cùng selector có rights khác bị reject trước overwrite; basis shared không đổi; selected non-vi/non-default-level metadata được materialize đúng; withdraw một target không xóa resource/rights sibling.

### C11 — P1: Creator submit/workflow/mapping Web contracts không nối owner (WP09/WP10)

**Evidence:** `apps/web-client/src/app/actions/creator-course.ts:187` POST `/api/courses/:id/submissions`, owner chỉ POST `/api/instructor/courses/:id/submissions` (`course.controller.ts:2607`); GET action `creator-course.ts:242` dùng `/submissions`, owner GET `/workflow` (`course.controller.ts:2518`). Mapping resources owner trả array legacy options (`creator-item-mapping.service.ts:90`), Web mong `{resources:[{key,selector}]}`; Creator/Admin list owner trả `{items,catalogRevision}` `:109`/`:527`, Web đọc `.mappings`. Web propose gửi `expectedCatalogRevision`, parser `packages/types/src/creator-resource.ts:298` từ chối (fresh reproduction §2).

**Impact/solution:** submit/read workflow/list resource/propose/review mapping không dùng được trên normal Web path; đây là major integration failure, không chỉ UI polish. Sửa typed BFF adapters/commands theo actual owner DTO, normalize SECTION/LESSON/RESOURCE, không đưa legacy COURSE kind vào canonical selector. Chốt nơi catalog CAS thuộc command trước thay payload. **Dependency:** C01–C08/C10 owner contracts. **AC:** Creator Web submit→state/revise→valid selector propose, Admin nhận đúng row và approve→catalog draft; không 404 do sai route, không silently empty list, strict contract tests kiểm exact envelope/payload.

### C12 — P1: Admin detail đọc sai nested envelope (WP10)

**Evidence:** `creator-review.service.ts:496` trả `{submission,liveVersion,previousSubmissions}`; `creator-course.ts:383` khai báo direct DTO; `apps/web-client/src/app/(admin)/admin/courses/submissions/[id]/page.tsx:28` set nguyên `data`; component `creator-submission-review.tsx:44`/`:53` cần direct `course/id`.

**Impact/solution:** detail/review/publish nhận undefined identity, chặn core review workflow. Define exact detail DTO và unwrap/use nested data; preserve liveVersion cho G05. **Dependency:** C04/C05/C11. **AC:** real returned detail hiện đúng submissionId/courseVersionId; Admin review/publish gửi exact ID/revision/hash; invalid/not-owned/self-review denied ở service; test không chỉ kiểm tab.

### C13 — P1: Mapping unexpected errors gửi stack ra client (WP04/WP10)

**Evidence:** `creator-item-mapping.controller.ts:139` ghép `error.name/message/stack` vào ApiResponse 503 `:140`.

**Impact/solution:** lộ internal paths/DB error detail cho client. Return bounded generic message + trace_id, log server qua existing sanitized logger; giữ domain error code, không raw stack/SQL/provider detail. **Dependency:** existing error/log policy. **AC:** injected DB/unexpected error response vẫn envelope 503, không stack/path/SQL/secret; trace xác minh nội bộ, UI retry đúng.

### C14 — P1: R5 workflow/access/payment/preservation QA gate chưa có evidence (WP12)

**Evidence:** integration `tests/integration/creator-resource-runtime.test.ts:57` gọi routes/DTO khác actual, thiếu required command/promise/content và không mapping/Learner/My Roadmap/Media; `:124` dùng nonexistent course/negative price và optional token return. E2E `creator-resource-workflow.spec.ts:56` conditional assertions; continuity chỉ login `:74`; negative `creator-resource-negative.spec.ts:48` bỏ assertion nếu thiếu cookie và `:75` catch chấp nhận page bất kỳ không có `error=500`. Runtime mới §2 đang off. Không có R5 technical checkpoint artifact để corroborate headline Master.

**Solution/dependency:** sau C01–C13, sửa maintained tests để fail setup khi thiếu actor/content, assert exact owner contract/reason/bytes/state, cleanup fixture; chạy real normal environment theo §8. Positive payment development transaction/outbox/consumer, replay/refund/revocation và full current workflow là bắt buộc, không cần real money. R5 đã yêu cầu changed-journey WCAG 2.2 AA, keyboard/focus, 390/1440/200%, 44px primary/touch actions, reduced motion và zero serious/critical Axe; đây là gate R5 còn NOT RUN, không yêu cầu mới bắt đầu ở R6. **AC:** full Creator→independent Admin→approved publish→mapping approve→independent catalog review/publish→Roadmap/My Roadmap→preview/free/premium development access→protected delivery/return có fresh evidence; required tests zero unexpected skips, exit0; critical races/replay/permission negatives, changed-journey accessibility/mobile và old development v1/v2 pins/preservation verified. H1 vẫn gate riêng, fixtures không satisfy.

C14 có hai checkpoint: critical owner/security/integration negatives verify trước consumer exposure; full integrated current/replacement browser/QA verify sau WP03–WP05 hoàn thiện carry-over, trước WP06 retire và WP08 exit. C14 vẫn là R5 gate, không mark PASS hoặc đóng R5 chỉ vì đã lên lịch trong R6; không dùng gate chưa đạt để ngăn bounded technical preparation rồi tạo vòng dependency giả.

## 4. Historical Recovery H1 — không chuyển thành carry-over

**Priority:** P1/full-exit blocker. **Evidence:** Master R4 checkpoint giữ Course V1/V2 recovery pending do upstream `53000`/missing valid backup; fresh Course DB không có Courses/Versions nhưng Learning có 15 distinct pins, Media có historical assets và Payment có historical orders (§2). Không retry/recover source V1/V2 trong task này; `53000` là historical evidence, không fresh error.

**Scope/solution:** recovery owner lấy actual export/backup/snapshot đủ provenance, khôi phục exact Course/version/children/caption/media IDs/hashes và classify 4 COMPLETED + 2 REFUNDED null pins bằng original policy/time/provider evidence. Không synthesize versions theo title, không overwrite purchases/history, không đổi pin/completion policy hay downgrade acceptance. Dependency ngoài source: valid upstream snapshot/access và authorization recovery phù hợp.

**AC:** cross-owner opaque references đối chiếu exact IDs; old purchaser active/revoked/refunded, retired/current delivery/captions/completion/price/history đúng policy; before/after historical fingerprints và real original snapshot provenance. Unavailable UI phải truthful trong lúc chờ. **Status: HISTORICAL RECOVERY PENDING — FULL R5 EXIT BLOCKED.** Nếu sau này muốn amendment scope phải PO explicit; plan này không amendment hoặc authorize operation.

## 5. R6 Carry-over register — đưa vào WPs, không đợt UX R5 riêng

Tất cả OPEN. P1 là bounded functional completion cần cho usable replacement; P2 là simplification/craft. Nếu kiểm chứng phát hiện unauthorized disclosure, payment/access leak hoặc destructive regression trong một G-ID, nâng thành R5 Critical; không giữ nó trong carry-over để đạt closure.

| ID / priority / WP | Evidence và phạm vi ảnh hưởng | Giải pháp nhỏ nhất / dependency | Acceptance criteria |
|---|---|---|---|
| G01 / P1 / WP03 | `single-video-course-editor.tsx:230` save metadata rồi Lesson qua hai actions; `:253` clear dirty trước kiểm lesson success; `setIsDirty` chỉ false (`:150`, `:253`). Recovery bar `:462` không truyền conflict/error/resolve. Generic editor `instructor/courses/[courseId]/page.tsx:588`, `:807` localStorage key course-only. Creator unsaved/partial-save/account recovery chưa khép kín; chưa chứng minh cross-account exploit | Dùng existing atomic `/draft-save`; một revision/ACK, dirty compare thật và actor-scoped memory/server recovery; giữ local edits khi 409/refresh fail. Không tạo offline sync framework. Depends C02/C08/C11 | One save atomic; failed second operation không báo saved; typing hiện dirty; navigation warn; 409 compare/refetch không mất text; logout/account swap không đọc lại private draft của actor trước; test disclosure nếu có thành Critical |
| G02 / P1 / WP03 | `instructor/courses/page.tsx:16` chỉ DRAFT/PUBLISHED/ARCHIVED; `:38` clear list lúc lỗi; `:146` error + empty/create CTA cùng lúc. Creator queue thiếu review status/retry | Separate publication/review/draft status trong existing list/action; preserve verified rows, error/retry/empty distinct. Depends C11 | SUBMITTED/CHANGES_REQUESTED/APPROVED + public-với-new-draft hiển thị đúng; outage không thành 0/new course; retry giữ filters/input; one relevant next action |
| G03 / P1 / WP03 | Generic Course editor vẫn direct publish `:1197`; `CreatorReviewPanel`/mapping chỉ wired trong single-video component, không normal ARTICLE/multi-lesson editor. `creator-review-panel.tsx:80` hardcodes CONTENT_ONLY | Một Course format-aware workflow entry; shared review/mapping controls dùng policy/preflight hiện có. ARTICLE/video/multi-lesson theo supported-format R5 table, paid assessed validators giữ nguyên; không mở policy paid multi-lesson CONTENT_ONLY. Depends C01/C05/C07/C11 | Mọi format được quảng bá có save→preview→submit/revise/status; unsupported combinations có lý do rõ; no duplicate publish controls, no forced format/policy coercion |
| G04 / P1 / WP03/WP04 | `creator-item-mapping-panel.tsx:61`, `:109`, `:120` nhập Item/outcome IDs thủ công; Admin mapping `:150` raw IDs. Lỗi owner materialization metadata thuộc C10, không carry-over | Reuse canonical Item/outcome picker; show exact selector/target/scope/context/rights preview và metadata C10 đã sửa. Depends C03/C10/C11 | Chọn Item thấy title/scope/outcomes, không cần nhớ ID; stale/out-of-scope/selector invalid giữ input; review preview có đúng metadata; no coverage credit from Premium |
| G05 / P1 / WP04 | `creator-submission-review.tsx:240` gọi frozen Diff nhưng đọc mutable course.title/price `:249`; preview `:298` chỉ summary; audit `:323` không action history; `liveVersion` owner có nhưng Web bỏ. Private preview action `creator-course.ts:247` chưa có caller | Bind exact immutable submitted/previous public renderer + bounded field/content/media diff; reuse owner preview/audit data và current components. Depends C05–C07/C12 | Reviewer thấy actual submitted title/price/content/captions/outcomes và previous public changes; preview không enroll/progress/entitle; audit biết actor/revision/hash/reason; refresh/reject/409 giữ reason |
| G06 / P1 / WP03/WP04 | Creator mapping panel chỉ propose/withdraw, CHANGES_REQUESTED chỉ badge `:326`; declared update action không được panel dùng. Admin approve feedback chưa cung cấp complete catalog review/publish handoff | Complete request-changes→edit/resubmit/withdraw; thể hiện hai gates Course publish và catalog draft→independent review→publish, reuse `/admin/roadmaps`. Depends C03/C08/C11 | Rejected/changes row sửa được qua CAS; approval chưa xuất hiện public; second catalog reviewer khác editors; exact Item xuất hiện sau publish; withdraw một placement giữ siblings/free core |
| G07 / P1 / WP05 | `creator-resource-list.tsx:94` dùng returnUrl/lessonId/sectionId, Course page `app/courses/[slug]/page.tsx:20`/`:46` chỉ returnTo/resourceVersionId/resourceKey. Roadmap drawer/full page không truyền returnContext (`roadmap-journey.tsx:405`, item page `:227`) | Một version/SECTION/LESSON/RESOURCE/return adapter trong existing `lib/creator-course-entry.ts` + return-intent; propagate drawer/full-page/personal placement context. Depends C09/C11 | Click exact selector, login/access/course/lesson/back/forward quay same Item/placement; no first-lesson/latest fallback, safe same-origin return; stable version respected |
| G08 / P1 / WP05 | Web không có caller `/learning/api/resource-access/resolve`; CreatorResourceList `:110` chỉ FREE/PREMIUM và “Xem giá và mua”, chưa owned/revoked/pending/paused/unavailable | Batched no-store owner access/public view overlay trong existing Web BFF/component, graceful optional failures/actor response guard; không tạo entitlement model mới. Depends C07/C09, existing Payment guards | Guest/free/current-owned/old-pin/revoked/sale-stop/serving-outage có đúng CTA/reason/price; owner outage không giả FREE/0; same course many Items không duplicate purchase; core/progress/My Roadmap vẫn dùng được |
| G09 / P1 / WP05 | Personal reader `personal-roadmap-reader.tsx:63` chỉ isPersonalReader, không selections/callback; save button cần callback (`creator-resource-list.tsx:151`). `resourceSelections` có ở types/Learning nhưng không Web wiring | Read/write existing personal document selections qua R4 CAS/receipt, actor/placement scope; use draft provider, không second persistence. Depends C03/C08/C09, G07/G08 | Save/un-save refresh/session retained đúng placement; duplicate/stale/foreign/private/archived rejected hoặc readonly đúng policy; removed/withdrawn resource tombstone; progress/notes/branch/pins không đổi |
| G10 / P2 / WP07/WP08 | Changed Creator/Admin resource components còn hardcoded palette và duplicated presentation; chưa có measured resource batching/performance evidence. R5 changed-journey accessibility/mobile NOT RUN được giữ ở C14, không chuyển gate sang R6 | Focused token/presentation harmonization trong changed cutover paths; batch by distinct Course/version, avoid per-card full catalog/access requests; giữ các accessibility protections C14. Depends WP03–WP05 | Semantic colors/truthful labels nhất quán; access no-store/actor isolation, bounded owner calls theo distinct versions; changed cutover UI reverify keyboard/reflow/Axe theo Q9. Không claim full R7 integrated WCAG/performance gate |

G01 atomic-save/recovery được coi là R6 completion của existing safe draft flow; bất kỳ repro mất server data hoặc unauthorized private draft phải chuyển sang Critical. G05 là complete review presentation sau C05/C12; không dùng UI diff để thay server-bound review authority.

## 6. Audit scope R6 chính thức và normal callers

| ID / priority | Current source evidence | Bounded R6 disposition / acceptance |
|---|---|---|
| L01 / P1 | `components/dashboard/dashboard-nav.tsx:60` Knowledge/Knowledge Paths/Certificate; `components/shared/shared-navbar.tsx:34` separate Creator course catalog, `:38` Community | WP02: một discovery `/roadmaps` gồm Items/related resources; một Continue/My Roadmaps. Purchased/history/certificate chuyển account entry; keep exact legacy reads. Course detail container vẫn cần, course browse không parallel curriculum |
| L02 / P1 | `instructor/page.tsx:272`, `:297` quảng bá Pack; instructor layout `:49` legacy mapping/Packs; admin layout `:75` Knowledge catalog cạnh Roadmaps | WP03/WP04/WP06: normal Creator resource + Admin Roadmap editorial entry; stop new legacy promotion/write entry sau replacement; retain support/moderation obligations, not new product pillars |
| L03 / P1 | `app/search/page.tsx:4`, `:16`, `:52`, `:80` gọi Knowledge graph/discovery v2, tabs PATH/COURSE/CREATOR/TECHNOLOGY | WP02: deterministic Roadmap/Item search trên published catalog, related optional Resource sau; giữ old query URL with truthful canonical search handoff, không title-guess mapping; no new semantic/AI search |
| L04 / P1 | `components/knowledge-learning/*Workspace.tsx`, `actions/knowledge-learning.ts`, `actions/knowledge-foundation.ts`, `actions/community.ts`, `app/learning-packs`, `app/knowledge`, `dashboard/knowledge-paths` và owner handlers vẫn tồn tại | WP01/WP06: inventory read/write caller, consumers, obligations/pins trước retire. Off normal new writes/promotions, retain necessary read/support/evidence endpoints; voluntary migration dùng existing R4 preview/crosswalk, không blanket redirect/drop tables |
| L05 / P2 | Legacy/new mapping adapters, manually duplicated DTOs `actions/creator-course.ts` vs shared types; legacy Course draft/publish actions và route handlers coexist (C01/C11); old search/renderers/tests giữ obsolete entry assumptions | WP07: delete only unreachable proven-dead UI/action/policy helpers after callers cut over; share selector/DTO/command/return logic trong owners hiện hữu. Keep protection/compatibility tests; không rewrite toàn repository hoặc merge service DBs |

**Caller/compatibility inventory bắt buộc WP01:** mỗi row có route/action → Kong method/path → owner/controller/DTO → normal callers/worker/internal consumers → writes/read/history/access obligation → replacement exact IDs → RETAIN_READ / RETAIN_OBLIGATION_WRITE / RETIRE_NEW_WRITE / REMOVE_UNREACHABLE → test/rollback owner. Unknown caller không được retire. Active import/seed/admin APIs cũng phải inventory, không chỉ sidebar links.

Course/order/enrollment/evidence/certificate/media/support obligation endpoints **KEEP**; Goal/Pack/Knowledge/Community **retire promotion/new-authoring khi không còn normal caller**, nhưng retained read/support phục vụ lịch sử giữ policy. Không chặn legitimate purchaser access, refunds/revocation/reconciliation hoặc existing evidence writes chỉ vì resource không còn quảng bá. Account/historical states dùng labels rõ thay vì coi history là lỗi model.

## 7. Work packages và thứ tự thực thi

Không có WP “sửa R5 UX” đứng riêng: carry-over IDs là deliverables bắt buộc của các WP sau. C01–C14 là prerequisites trước R6 consumer cutover, không được mark done vì chuyển sang đây. Có thể xử lý critical prerequisites trong cùng future development window nếu user authorize cả R5 corrections; vẫn ghi acceptance thuộc R5. H1 không được biến thành prerequisite đã đạt bằng fixture.

**DAG:** WP01 → WP02/WP03/WP04 → WP05 → WP06 → WP07 → WP08. WP04 runtime phụ thuộc WP03 + approved owner contracts; WP05 runtime phụ thuộc WP03/WP04. WP02 static inventory/navigation và WP03/WP04 static UX có thể chuẩn bị độc lập sau authorization, nhưng exit chỉ khi replacement/gates tương ứng đạt. Canonical publish/migrations/DB/ENV/browser integration windows tuần tự; không concurrent agents sửa shared actions/schema/Kong.

**Quy ước path:** các Web paths viết ngắn `app/`, `components/`, `lib/` ở WPs nằm dưới `apps/web-client/src/`; các source anchors service viết ngắn nằm dưới owner service nêu ở finding. Tests commands có cwd riêng. Planned changes reuse existing files; WP01 inventory chốt chính xác file/caller trước remove, không tạo component/API theo tên suy đoán.

### WP01 — Inventory, exact contracts và preservation baseline

**Owner:** Web + Course/Learning/Payment/Media maintainers. **Priority:** P1. **Scope:** L04/L05, all gates. **Depends:** Master/user execution authorization; full consumer cutover chưa được phép khi C/H1 còn mở.

**Files:** đọc actual route/action/layouts ở §6, `kong.yml`, `packages/types/src/{creator-resource,roadmap,personal-roadmap,product-simplification}.ts`, owner controllers/schema, `scripts/lib/development-targets.mjs`; cập nhật inventory ngay trong plan này, không tạo document mặc định mới.

**Consumes/produces:** actual `ApiResponse<T>` numeric code + trace_id; exact Course selectors and current/retained manifest, `PersonalRoadmapSaveInput`/CAS; produces complete route/caller/disposition table và before fingerprints. DTO rename chỉ khi inventory chứng minh cần; no service contract change by guessed Web type.

- [ ] Kiểm đúng branch/working tree/service target; verify C01–C14 fresh evidence và H1 status; không inherit PASS.
- [ ] Điền caller matrix bao gồm old URLs, notifications deep links, support/admin/internal consumers; tag obligated writes và replacement.
- [ ] Read-only owner aggregates/hash baseline Course/version/captions/media + Learning historical tables/pins/evidence + Payment order/ledger/outbox + personal publications/revisions. Exact rows sensitive không ghi docs/log.
- [ ] **Exit:** không route retire có unknown consumer; protected/history contracts có named owner/test; dependency gates rõ. H1 OPEN thì inventory complete được, **không full cutover/phase exit**.

### WP02 — One discovery và learner Home/dashboard/navigation

**Owner:** Web + existing Course read owner. **Priority:** P1. **Scope:** L01/L03. **Depends:** WP01, replacements R2–R4; consumer exit needs corrected R5 access paths if exposing Resource actions.

**Files:** `apps/web-client/src/app/{page,search/page,roadmaps/page,dashboard/page}.tsx`, `components/shared/shared-navbar.tsx`, `components/dashboard/{dashboard-nav,roadmap-continue-learning,personal-roadmap-continue}.tsx`, `app/actions/dashboard.ts`, existing roadmap catalog/search components/actions.

**Interfaces:** existing published roadmap search/read + Learning Continue/cursors/My Roadmaps; related Creator resources use WP05 adapter, not course discovery v2 as curriculum. Old `/search?q=` keeps query and offers/uses canonical search; no ambiguous ID translation.

- [ ] Add behavioral regressions for guest/repeat learner/Creator same identity: one active discovery, Continue to saved Item/context, account history reachable and owner outage distinct from empty.
- [ ] Cut normal links/search/dashboard to Roadmap/Item + My Roadmap, keep exact Course/purchase/certificate read routes; no fake counts/0 progress on unavailable.
- [ ] Verify desktop/mobile navbar, deep links, login return and Back/Forward via real browser/Kong.
- [ ] **Exit:** L01/L03 fulfilled, no Goal/Pack/Knowledge/Community promotional entry in new learning flow; purchased/history not orphaned; one search/Continue caller path.

### WP03 — Unified Creator resource workbench

**Owner:** Web Creator + Course owner existing commands. **Priority:** P1. **Scope:** G01–G04/G06 + L02 Creator. **Depends:** WP01, C01/C02/C05/C07/C08/C11 corrected and verified.

**Files:** instructor layout/home/courses/list/create/generic/single-video routes; `components/instructor/{single-video-course-editor,creator-review-panel,creator-item-mapping-panel,creator-draft-recovery}.tsx`; `app/actions/creator-course.ts`, existing `actions/instructor/{courses,curriculum,media,transcript}.ts`; owner commands only delta necessary for actual callers.

**Interfaces:** typed actor+commandId+expectedRevision adapter for existing POST `/course/api/instructor/courses/:id/draft-save`, GET `/workflow`, POST `/submissions`, private preview; mapping exact `CreatorResourceSelector`/`CreatorItemMappingDto` and current catalog revision. Stable commandId across retries, never create each retry server-side randomly.

- [ ] Pin atomic save/dirty/partial failure/409/account change regressions and each supported format review path; no tests for styling mirrors.
- [ ] Replace duplicate publish/Pack/new taxonomy steps with save→preview→submit/revise/mapping; separate current publication/draft/review statuses, use actionable queue and truthful retry.
- [ ] Wire canonical Item/outcome/selector picker and request-changes resubmit; source ownership/provenance preserved, supported-format contract unchanged.
- [ ] Verify Creator can learn with same identity; preview/edit/recovery does not mutate enrollment/progress/payment.
- [ ] **Exit:** G01–G04 Creator and G06 Creator + L02 Creator meet AC; normal supported authoring never requires Goal/Pack/Unit. Admin/legacy obligated reads remain reachable.

### WP04 — One Admin editorial queue và catalog handoff

**Owner:** Web Admin + Course editorial. **Priority:** P1. **Scope:** G04 Admin/G05/G06 + L02 Admin. **Depends:** WP01, WP03 contracts, C03–C08/C10–C13 verified.

**Files:** admin layout, `admin/courses/page.tsx`, `admin/courses/submissions/[id]/page.tsx`, `admin/roadmaps/page.tsx`, `components/admin/{creator-submission-review,creator-resource-mapping-review}.tsx`, existing roadmap editorial components + `actions/creator-course.ts`/admin actions.

**Interfaces:** correct `{submission,liveVersion,previousSubmissions}` detail; approved exact snapshot/ID/revision/fingerprint; mapping approval receipt/catalog revision; existing canonical independent review/publish. No duplicate Admin Knowledge writer for active content.

- [ ] Assert frozen snapshot/previous version diff, preview access, independent review and mapping draft/public separation through DTO and browser tests.
- [ ] Render actual content/media/caption/change audit instead of summary placeholder; preserve reasons and context on network/409/refresh errors. Custom ConfirmDialog must retain failure/reason, focus trap/restore and pending protection.
- [ ] One queue gives next action and catalog handoff; show approved-but-not-public distinctly. Keep archive/moderation/support functions obligated by existing Course policy.
- [ ] **Exit:** G04 Admin/G05/G06 + L02 Admin satisfied; review decision server-authorized against immutable source; wrong actor cannot approve/edit canonical; not bulk approve/new editorial architecture.

### WP05 — Resource access, exact return và personal selections

**Owner:** Web Learner + Learning/Course owners. **Priority:** P1. **Scope:** G07–G09. **Depends:** WP03/WP04 and C07–C09/C11, existing Payment expected-version/price guards.

**Files:** `components/roadmap/{roadmap-item-content,creator-resource-list,roadmap-journey}.tsx`, full Item page, `components/roadmap/personal/{personal-roadmap-reader,personal-draft-provider}.tsx`, `components/roadmap/personal/{personal-client,personal-document-edit}.ts`, `lib/{creator-course-entry,personal-roadmap-bff,return-intent}.ts`, `app/courses/[slug]`, `app/learn/[courseId]` and lesson/enroll actions.

**Interfaces:** one existing-entry adapter accepts exact selector + validated same-origin `returnTo`; current/owned version semantics unchanged. POST `/learning/api/resource-access/resolve` input `{requests: Array<{courseId: string; selector: CreatorResourceSelector}>}` (1–50, existing owner limit), output `ApiResponse<CreatorResourceAccessView[]>` via Kong; authenticated responses no-store/actor guard. Selections save in existing `PersonalRoadmapSaveInput.document.resourceSelections` under R4 revision/command receipt.

- [ ] Regress exact SECTION/LESSON/RESOURCE navigation, guest/login return, v1-owned/v2-free/premium, actor switch/outage, optional selection placement/save/refresh/retry.
- [ ] Wire owner overlay and current offer price; surface own-access/pending/revoked/unavailable distinctly, related resource optional alongside core, no purchase duplicate per Item.
- [ ] Save/un-save selections with R4 provider/CAS, no independent storage or canonical/progress mutation; preserve tombstones and branch/placement identity.
- [ ] **Exit:** G07/G08/G09 satisfied in Roadmap drawer/full page/My Roadmap and actual delivery; free core/progress usable when paid resources/services fail.

### WP06 — Retire new legacy flows, retained reads và voluntary migration

**Owner:** Web + affected owner services. **Priority:** P1. **Scope:** L02/L04 historical boundaries. **Depends:** WP01 inventory, WP02–WP05 replacement exits, C01–C14 addressed; H1 remains full cutover/exit blocker.

**Files:** legacy pages/actions/workspaces in §6; `services/course-service/src/{knowledge,goal-pack,catalog}`; `services/learning-service/src/knowledge/knowledge-learning.controller.ts`, `foundation/personal-path.controller.ts`, `foundation/goal-journey.service.ts`, existing project/community handlers **chỉ actual inventoried callers**; existing `services/learning-service/src/roadmap/personal-roadmap-legacy.ts` và maintained legacy test. No new migration system.

**Interfaces:** route disposition table; exact legacy pinned reads, protected delivery, refunds/evidence/support; existing voluntary preview/crosswalk/command/CAS. Ambiguous crosswalk stays unmapped with rationale, never lookup by similar title.

- [ ] For every retired new write prove callers migrated, keep explicit history/obligation exceptions; reject unsupported new creation truthfully while retaining exact referenced reads.
- [ ] Move Community/Certificate/Goal/Pack/Knowledge promotions off active surfaces; preserve purchased course/order/enrollment/certificate/source/deep links and necessary moderation/support/reconciliation writes.
- [ ] Verify legacy path voluntary preview/diff/confirm/retry/undo; no automatic migration, no mastery-from-tick, no silent pin change; failures/unavailable do not redirect to unrelated homepage.
- [ ] **Exit:** disposition table/test each changed route; no obsolete new authoring normal caller, no obligations severed, historical fingerprints unchanged. H1 pending means **full historical/cutover acceptance pending**, not resolved by unavailable fallback.

### WP07 — Remove proven dead duplication và targeted interface craft

**Owner:** Web/owner maintainers. **Priority:** P2. **Scope:** L05/G10. **Depends:** WP02–WP06 caller transitions.

**Files:** actual unused legacy actions/renderers/helpers/DTOs/test entry assertions identified WP01; `creator-course-entry.ts`, shared types/adapters, existing NexEdu UI components. No speculative service/controller split or broad barrel/library/theme rewrite.

- [ ] `rg` imports/normal/internal callers before removal; delete only unreachable code, obsolete duplicate tests, old promotion forms; retain security/pin/replay/history regressions even if UI old.
- [ ] Unify exact selector, return, supported formats, error/ACK and UI status adapters; avoid new generic workflow framework. Bound resolver calls by distinct versions/courses; no full catalog per resource/card.
- [ ] Focused token/label/control size/dialog/error/reflow cleanup on changed paths; React async batching/state actor isolation theo existing contracts.
- [ ] **Exit:** L05/G10 satisfied; no dead new-flow callers, no new model/service; targeted lint/typecheck/build green, meaningful protection tests retained; R7 full design/coverage acceptance still separate.

### WP08 — Integrated cutover QA, preservation và rollback

**Owner:** integration reviewer + owners; independent source/evidence review. **Priority:** P1. **Depends:** WP01–WP07, C01–C14 fresh verified, H1 actual gate satisfied for full phase exit.

**Files:** existing `tests/e2e/{creator-resource-workflow,creator-resource-negative,roadmap-centric,roadmap-experience,roadmap-learner,personal-roadmap,personal-roadmap-composer,personal-roadmap-legacy}.spec.ts`; actual integration suites §8; owner tests changed behavior; update this plan/Master only with measured disposition. New test filename only if existing maintained suite cannot hold relevant journey.

- [ ] Run matrix §8 with labeled technical fixtures, normal owners/Kong/current DB; inspect test assertions + exit/skips/failures, never promote conditional smoke to workflow PASS.
- [ ] Compare owner before/after fingerprints and old URL/access/history, cleanup task fixtures/assets/semantic catalog edits through owners without overwriting unrelated work; retain required audit receipts labeled development.
- [ ] Rehearse rollback consumer entry/adapters, keeping additive schema/published snapshots/personal revisions/enrollment/ledger; do not rollback by resetting DB or importing previous product model.
- [ ] Independent whole-diff/contract/browser/evidence review; resolve Critical/High security/integrity/core regression, checklist G01–G10/L01–L05 fulfilled, pending gates explicit.
- [ ] **Exit candidate:** `SINGLE PRODUCT MODEL CUTOVER VERIFIED` only when Master R6 gates + C/H1 satisfied and closure separately authorized. Technical evidence does not self-authorize R5 closure, R7, deploy, money or human validation.

## 8. QA matrix và commands cho execution tương lai

**Không command runtime dưới đây đã chạy trong task planning.** Inspect suite/global setup first: no auto seed/reset, existing data bounded; `E2E_SKIP_SEED=true` với verified stable Student/Creator/Admin identities và second independent Admin. Không hardcode/commit/log password/token. Development fixtures đủ technical actors; không hỏi PO đóng vai learner/reviewer.

| Gate / owning WP | Development scenario bắt buộc | Assertion/evidence |
|---|---|---|
| Q1 C01/C11/C12 / pre-cutover + WP03/WP04 | Creator draft/submission → Admin detail/reject/changes/revise/approve/publish; generic/ARTICLE/single video formats actually offered | Correct Kong path/envelope, exact IDs/hash, no direct publish, no self-review, frozen content/price and stale conflict; errors/reason retained |
| Q2 C02–C05/C08/C10 / pre-cutover | Real DB controlled submit/write, edit/review, withdraw/publish, identical command ACK-loss and concurrent replay, sibling mappings rights/withdraw | One winner/receipt, exact revision/fingerprint, no overwrite/public leak; conflict specific 409, no uncaught unique conflict PASS |
| Q3 C06/C07 / pre-cutover + WP04/WP05 | Draft/approved captions, media owner/type/state; guest/private/foreign/revoked GET/HEAD/Range/cache | Exact caption/body hashes, per-request access; wrong/expired provenance deny; no private URI/stack/public-cache disclosure |
| Q4 C09/G07/G08 / WP05 | Guest free, new free enrollment, own pin, own-old pin + new free/premium, sale stop, revoked/history unavailable | Target selector/version matches real delivered content; owner current expected price/version; never repin, core/progress still free |
| Q5 C14/G08 / pre-cutover + WP05/WP08 | Development paid order → transaction/outbox → Learning consume; one Course across two Items; invalid signature/amount/version/price, webhook replay/refund/revocation/retry | One purchase/enrollment according policy, expected reasons, no mutation on denied callback; safe-off provider/no bank calls; delayed owner/outbox truthful, not fake immediate unlock |
| Q6 G09 / WP05 | Optional selections save/remove/duplicate/refresh/session; archived/foreign/private placement; withdraw after save, removed/readd Item | R4 CAS/idempotency/privacy, tombstone, no cross-user reads or progress/entitlement change |
| Q7 G01–G06 / WP03/WP04 | Failed save/409/ACK-loss/refresh/session/account swap, long VN text, mapping correction and two-stage publish | Local edits/reasons preserved, actual dirty state, no private stale response; actual preview/diff/target outcomes |
| Q8 L01–L04 / WP02/WP06 | Guest/repeat learner/Creator/Admin menus/search/Continue; exact historical course/order/enrollment/certificate/path URLs, legacy obligation consumers | One discovery/Continue, no mandatory Goal/Pack/Unit; truthful unavailable with retry/history, no blanket redirect/entitlement leak; voluntary migration confirm only |
| Q9 C14/G10 / pre-cutover + WP07/WP08 | R5 changed Creator/Admin/Learner journeys trước acceptance và R6 changed cutover paths: 390×844, 1440px, 200% zoom, keyboard/tab/Escape/dialog focus, failed action, partial content/reduced motion | WCAG 2.2 AA changed journeys, zero serious/critical Axe + manual focus/reflow/contrast/touch checks, 44px primary/touch actions; independent browser network/call-count evidence; chưa phải full R7 catalog/UI acceptance |
| Q10 all / WP08 | Selected existing R1–R4 regressions, publication/personal revision/history preservation + consumer rollback | Actual exits and unexpected skips; fingerprints unchanged except task-scoped legitimate records; fixtures cleaned, no DB reset/old model restoration |
| QH H1 / recovery owner + WP08 full gate | **Actual** recovered original versions/purchaser/history/media versus exact owner refs | Original provenance/hash/IDs and delivery; generated v1/v2 scenario only Q2–Q5, never QH PASS |

Commands (PowerShell, root unless cwd specified; preserve/restore task process flags):

```powershell
# Shared and changed owner tests: actual files; add behavioral cases to these suites.
pnpm.cmd exec vitest run packages/types/test/creator-resource.test.ts packages/types/test/roadmap.test.ts packages/types/test/personal-roadmap.test.ts
# cwd services/course-service
pnpm.cmd exec vitest run test/course test/roadmap test/knowledge/resource-mapping.service.test.ts
# cwd services/learning-service
pnpm.cmd exec vitest run test/roadmap test/enrollment
# cwd services/payment-service
pnpm.cmd exec vitest run test/order/order.sepay.contract.test.ts test/order/refund-order.test.ts test/sepay/sepay.controller.test.ts test/lib/outbox.test.ts
# cwd services/media-service
pnpm.cmd exec vitest run test/media test/storage test/upload
# cwd each changed owner and apps/web-client
pnpm.cmd exec tsc --noEmit --incremental false
# root, only after suite contract corrections and running normal app environment
$env:R5_RUNTIME_TEST='true'
pnpm.cmd exec vitest run tests/integration/creator-resource-runtime.test.ts
$env:ROADMAP_RUNTIME_TEST='true'
$env:R3_RUNTIME_TEST='true'
$env:R4_RUNTIME_TEST='true'
pnpm.cmd exec vitest run tests/integration/roadmap-centric-runtime.test.ts tests/integration/roadmap-learner-runtime.test.ts tests/integration/personal-roadmap-runtime.test.ts
$env:E2E_SKIP_SEED='true'
pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts creator-resource-workflow.spec.ts creator-resource-negative.spec.ts --retries=0
pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts roadmap-centric.spec.ts roadmap-experience.spec.ts roadmap-learner.spec.ts personal-roadmap.spec.ts personal-roadmap-composer.spec.ts personal-roadmap-legacy.spec.ts --retries=0
```

Focused ESLint changed Web files and existing Web production build after integration; verify package scripts at execution. No broad `pnpm test`, bootstrap/reset/seed cascade just to achieve PASS. Use normal `pnpm dev:services`/`pnpm dev:web` when authorized runtime is needed; inspect prepare/setup scripts and env first. Missing credentials: inspect current configuration then ask actual needed external input, not pretend provider integration passed.

Browser MCP exploratory real flow supplements maintained regression; never replace it with an ad-hoc runner. Evidence per gate: command/exit/skips/failures, actual source state, role/technical fixture tag, HTTP envelope/reason/selector/version, persisted state/owner-safe hashes, network/access and cleanup. Screenshot/login/heading/build alone insufficient. Keep raw evidence via existing test outputs; no default new recap/architecture/evidence document.

**Review kế hoạch độc lập:** `/root/course_review` đối chiếu toàn plan với Master/R5/source ngày 2026-10-12. Đã sửa ba finding material: lỗi materialization metadata chuyển từ G04 vào C10; changed-journey accessibility R5 giữ C14/Q9; C07 cho phép valid owned draft media và chỉ deny sai provenance/state/type/owner. Review plan không phải code/runtime acceptance.

## 9. R5 WP01–WP12 disposition matrix

| R5 WP | Source hiện có | Open register / verdict |
|---|---|---|
| WP01 shared types/schema | Creator selectors/status/access/selections, additive workflow/mapping migration; Course schema applied | Partial source foundation; C11 integration contract drift; unit PASS limited; no destructive schema plan |
| WP02 authoring CAS/private preview | New lock/receipt/draft-save/tombstone/preview helpers; legacy writers vẫn active | C02/C05/C08; G01/G03; no aggregate concurrency/atomic Web acceptance |
| WP03 frozen review/sole publish | Submission/review/approved publish service, DRAFT snapshots | C01/C04–C08; workflow NOT PASS, immutable caption/effective metadata missing |
| WP04 Item proposals/materialization | ITEM target isolated from MODULE/UNIT; mapping review/catalog draft patch | C03/C08/C10/C11/C13; G04/G06; source multi-target isolation present, concurrency/replay incomplete |
| WP05 public projection/manifests | Published placement requirement, exact selector/current-vs-retained resolver, generic manifest | Source presence; C07 upstream readiness, G04/G08; no fresh privacy/cache/outage/runtime proof |
| WP06 access/selections | Learning endpoint + document selections/CAS validation | C09; G08/G09; owner-only tests PASS, Web selections/access unwired |
| WP07 Payment boundary | Expected-version/price guard, existing transaction/dedupe/outbox/refund policies | Focused unit evidence; C14 positive real development transaction/consumer/pins unverified; no new payment exploit concluded |
| WP08 Media/protected/captions | Owner active/pinned/provenance checks, protected Media policy | Focused unit evidence; C06/C07/C14, actual bytes/captions/Range/browser unverified |
| WP09 Creator functional UX | New review/mapping/recovery components mostly single-video, legacy publish primary | C01/C11, G01–G04/G06/G10; missing normal usable integration, no browser acceptance |
| WP10 Admin review/editorial | Queue/detail/mapping tabs/actions/components | C11/C12, G04–G06/G10; mismatched data, preview/diff incomplete |
| WP11 learner resource/context | Shared CreatorResourceList/personal reader props | C09, G07–G10; no complete overlay/save/exact return path |
| WP12 integrated QA/history | Two maintained browser files + opt-in integration file | C14/H1; conditional smoke/mismatched routes, no full workflow/preservation/rollback evidence; no phase exit |

## 10. Constraints, rollback và final readiness

- Sole product authority Master Plan; R6 này không đổi minimum coverage/support gates, không mở M-stages hoặc R7–R9. UI là focused workflow consolidation theo NexEdu light blue-glass/API/token/component contracts; không full visual overhaul hoặc marketing layout trong workspace.
- Kong verifies JWT/injects identity; protected owner checks actor/ownership; internal routes require secret. Services không query DB owner khác. `ApiResponse<T>` success/code/message/data/trace_id giữ nguyên; validation/signature/idempotency/outbox/DLQ và exact pins giữ.
- Không blanket redirect, table drop, invented history, migration mastery từ progress, second entitlement/SKU/storefront, new services/graph database, AI/Agent authority, subscription/payout/real-money operations.
- Rollback chỉ consumer routing/actions/adapters đã cutover; keep additive schema, publications, personal revisions/commands, receipts/audit, enrollment pins/payment/evidence/media. Nếu undo consumer không còn đọc schema/new records thì sửa adapter, không xóa record/restore old catalog để rollback.
- Task này chỉ review/docs/plan; không source/schema/data/ENV changes, migration/seed/reset, startup, commit/merge/deploy. Full future closure cần authorization/evidence; kế hoạch không tự cấp quyền.

**Review focus bắt buộc lúc execution:** state/revision changes sau preview; lost ACK/account change; same selector trên nhiều Items/rights; old pin versus current/free resource; legacy deep links và obligated writes sau removal. Các input classes đã gắn Q1–Q8, không để “handle edge cases” thay test.

**Readiness:** plan có scope/order/files/dependencies/AC/QA đủ để triển khai sau authorization; **R6 CUTOVER NOT READY** vì C01–C14 OPEN, replacement Web chưa usable, H1 full-exit blocker. Có thể làm preparatory inventory khi được authorize mà không claim dependency đã đạt. **R5 không CLOSED**; human usefulness/learning effectiveness/reviewer workload-SLA/WTP **HUMAN VALIDATION PENDING**, real provider settlement/operations **NOT VALIDATED / NOT AUTHORIZED**; không phải lý do bỏ technical checks bằng development accounts.

## 11. R1–R6 Final Stabilization — Current Disposition

### 11.1 Authority, authorization và cách đếm hiện tại

Checkpoint 2026-10-12 trên `binhdevk4`, HEAD `fe45799a52e3607fc80b33eb3ea9645ed940a5b6` + working tree chưa commit. User đã authorize sửa source R1–R6 và development tests. Giữ nguyên prohibition: không reset/reseed, không triển khai R7/R8/R9, commit, merge hoặc deploy. Master Product Plan là product authority duy nhất; §1–10 là lịch sử review trước các sửa đổi dưới đây.

Baseline có **25 nhóm R5**: C01–C14 (14), G01–G10 (10), H1 (1), cùng **5 nhóm R6 chính thức** L01–L05. Đây là inventory theo nguyên nhân/gate, không phải 25 vulnerabilities hoặc số lỗi còn chưa sửa. C01–C13 đã có correction trong source; verification từng acceptance khác nhau. Không ghi cả 13 là full runtime CLOSED từ unit/build. C14 còn **PARTIAL**, H1 **OPEN**; G/L có bounded implementation nhưng full R6 cutover chưa được nghiệm thu. Các lỗi mới tìm thấy trong stabilization được gắn về đúng C/G/L bên dưới, không tăng số bằng cách đếm symptom trùng.

**Trạng thái:** R1–R4 giữ historical bounded technical closures, fresh selected regressions được ghi riêng. R5 OPEN — PARTIAL RUNTIME VERIFIED. R6 BOUNDED CUTOVER IMPLEMENTED — FULL CUTOVER NOT VERIFIED. R7 BLUEPRINT COMPLETE — IMPLEMENTATION ENTRY NOT READY. Không tự đóng phase từ checkpoint này.

### 11.2 Corrections và phạm vi xác minh

| Nhóm | Source correction / owner paths | Evidence và giới hạn hiện tại |
|---|---|---|
| C01–C04, C08 | Course `course-authoring-command.ts`, `creator-workflow-command.ts`, `creator-review.service.ts`, Course/Chapter/Lesson controllers; shared Course lock, frozen/CAS recheck, approved publish duy nhất, actor/payload receipt và replay | Owner tests + real ARTICLE workflow; exact concurrent/replay commands và submit/save, review/edit, withdraw/publish pairs chạy qua Kong, no premature publication/pinv1 change. Bounded observed serial orders, không suy mọi winner/permutation hoặc mapping sibling race đã chạy. |
| C05–C07 | Exact effective metadata/category snapshot, immutable serving transcripts; media readiness/provenance trước submit/publish; additive category migration | ARTICLE frozen preview và VIDEO/caption actual bytes/GET/HEAD/Range. Không backfill historical versions; transcript draft/AUTO_CONTEXT không thành approved evidence. |
| C09 | Exact `/courses/:slug/resources/:versionId` selector page; Course/Media exact public free-preview và Kong method allowlist; Learning giữ enrollment pin, không fallback latest lesson | Guest ARTICLE/VIDEO + development v1 enrollment/progress/content và v2 FREE resolver/exact ARTICLE preview PASS, pinv1 unchanged. Wrong selector/protected negatives PASS. Original historical purchaser delivery vẫn H1; full premium/revocation/format matrix chưa suy PASS. |
| C10/C13 | Mapping source-scoped rights/metadata, locked CAS/materialization; unexpected error dùng generic envelope/trace, không stack/SQL | Owner tests và real mapping request-changes/revise/approve vào canonical draft. Sibling rights/withdraw/concurrent review full matrix chưa suy PASS. |
| C11/C12 | Web `actions/creator-course.ts` nối exact workflow/submission/mapping DTO và routes; Admin nested detail unwrap; shared return-intent thêm exact Free/Admin/Creator routes và role checks | Real Kong workflow + browser Creator queue/editor, Admin queue/detail/mapping, FREE ARTICLE exact return. Không còn dùng login/heading làm workflow PASS. |
| G01–G03/G06 | Atomic single-video save, truthful dirty/status, actor+Course-scoped recovery/retry; generic Creator dùng shared submit/review/mapping; giữ divergent local edits khi stale hoặc SUBMITTED/APPROVED, khóa restore khi frozen | Recovery helper 6 cases, Web focused/full checks; browser generic editor mobile. Independent source review clear; component/runtime freeze→unlock/ACK-loss matrix còn cần hoàn tất. |
| G04/G05 | Item/outcome picker và real target labels; immutable content/live diff; Admin native protected VIDEO preview và frozen approved transcript | ARTICLE và VIDEO Admin preview browser; preview không tạo Learning/Payment writes. Không thay editorial hash/separation-of-duties bằng UI diff. |
| G07–G09 | Version/selector/return adapter, actor-isolated no-store owner access overlay; optional My Roadmap resource selection qua Learning CAS, removal tombstone | Source/owner checks + selected exact reader return; integrated public mapping→My Roadmap selection/refresh chưa đủ evidence. |
| G10/L01–L03 | Một Roadmap discovery/search, My Roadmaps/Continue; Creator resource/Admin Roadmap entry; footer/Creator CTAs bỏ promotion legacy; mobile wizard accessible names, Admin aria-pressed; My Roadmaps chờ hydration; exact `/dashboard/paths` legacy alias về `/learning-packs` history qua config, giữ catalog query và safe return intent | Browser phát hiện hydration mismatch/Next Router crash; independent review còn phát hiện initial alias `/my-roadmaps` làm mất historical catalog context, phải sửa về truthful history. Không claim toàn site WCAG/200% zoom/performance acceptance hoặc xóa historical caller vì route legacy. |
| L04/L05 | Bounded retirement new Goal/Pack/Knowledge/Community authoring: POST GoalPlan/KnowledgePath/Community thread/reply410; bỏ new UI và orphan Community composer/actions; giữ exact history/edit/delete/report/moderation obligations | Community RED→GREEN controller2/2, Community owner10/10, Web3/3; root Kong cả2 POST410 exact envelope/no create. Learning retirement/access focused31/31 + TS exit0. Full worker/import/support caller inventory và rollback chưa đủ; không drop history hoặc blanket redirect tài sản có nghĩa vụ. |

Browser còn phát hiện caption API200 nhưng `<track>` bị chặn khác origin. FREE VIDEO thêm `crossOrigin="anonymous"`; browser xác minh native playback và track READY/cues thực. Media public preview còn trả sai503 cho Course403; giữ bounded permission403,404 và chỉ dùng503 cho outage/malformed response. Những sửa này thuộc C09/C11, không phải R7 polish.

**Caller inventory bổ sung:** Community normal new-thread/reply UI/API là confirmed L04 gap và đã retire; existing GET/PATCH/DELETE/report/Admin moderation giữ owner guards. Knowledge graph Admin draft/edit/review/publish và internal snapshot consumers (`knowledge.controller.ts`, Learning `course-knowledge-client.ts`) còn phục vụ saved Knowledge Paths ghim `graphRevision`/review history. Goal Pack restore/review/publish còn là controlled maintenance channel cho existing obligations. Không gọi các channel đó là read-only hoặc xóa theo tên legacy; full worker/import/support inventory và chứng minh không có normal second-authoring funnel vẫn thuộc L05. Course generic publish vẫn yêu cầu approved `submissionId`, không bypass editorial gate.

### 11.3 Fresh technical evidence — phạm vi và failures

**Latest resume evidence:** §11.6 bên dưới ưu tiên các kết quả trước pause trong bảng này khi cùng scope. Không thay historical VIDEO/reader evidence bằng11-case resume suite khác phạm vi.

Normal development stack: existing Docker Course PostgreSQL/Kafka/Kong, năm Neon owner databases, Web/services hiện có; không tạo stack/DB riêng. Không reset/reseed. Test identities/fixture là technical/development evidence.

| Phạm vi / command | Kết quả | Giới hạn |
|---|---|---|
| Root smoke (`vitest.smoke.config.ts`) | 12/12 PASS | Health không chứng minh workflow. |
| Course `pnpm.cmd test` | Final broad101 files/813 PASS,1 file/2 skipped; final publish projection focused19/19 + Course TS exit0 | Broad run trước final projection fix; focused check sau sửa. Skipped không tính PASS; no full runtime acceptance inferred. |
| Learning/Media affected suites | Learning 10 files/101 PASS; Media 3 files/67 PASS tại checkpoint trước final additions | Không phải full historical delivery/provider validation. |
| Shared return types | 117 PASS; types build + Web TS exit0 | Safe exact URL/role contract, không browser journey thay thế. |
| Web `pnpm.cmd test` | 36 files/129 PASS sau preview/recovery; Knowledge retirement bổ sung full Web130 PASS | Chạy final source check sau final corrections; không suy UI acceptance. |
| R1/R3/R4 maintained integration | R1 read-only1 PASS/3 không chạy; R3 4/4; R4 8/8 | R1 editorial mutations chưa fresh full rerun. |
| R2–R4 maintained browser | 23 unique cases PASS qua split runs | Không claim một fresh23/23 command. |
| R5 maintained browser | Final serialized11/11 exit0 (`--retries=0`,57.1s), sau fresh9/9 và VIDEO additions2/2 | Actual ARTICLE, video playback/caption, frozen Admin, role negatives, invalid order400 và390px/Axe. Không full workflow write/public handoff gate. |
| R5 VIDEO integration | Private real MP4 upload/complete, Course attach, caption approve, submit/review/publish, exact GET/HEAD/Range bytes/SHA-256; final narrow1/1 exit0 | Premium Course selector và media/caption GET/HEAD/Range strict403/no bytes; private/foreign/wrong-version/language negatives. Media7 files/133 PASS và build exit0; fixture không historical recovery. |
| Creator concurrent command integration | `CREATOR_RESOURCE_CONCURRENCY_TEST=true`, maintained `creator-resource-concurrency.test.ts`: final expanded1/1 exit0,20.44s tests, development v1/v2 pin/preview và3 cross-operation pairs | Exact concurrent/replay/changed-payload409; submit/save có1 winner; review/edit chỉ unlock sau review; withdraw/publish có1 winner với409 loser và exact visibility; v1 content/progress/pin unchanged. Strict owner cleanup200 + terminal status. Một observed run không chứng minh mọi winner/permutation, public handoff hoặc sibling mapping review/withdraw matrix. |
| Payment/Learning safe synthetic suites | Payment53 PASS; Learning outbox/consumer13 PASS | Unit/contract/mock/synthetic; không gọi SePay/provider, không real webhook/QR/settlement PASS. |
| Architecture/tooling | 19 files PASS; startup safety narrow rerun10/10 exit0 | Initial sandbox bind EACCES fail được ghi, không source fix; split verification. |
| Learning broad suite + measurement follow-up | Initial588 PASS/1 skipped/2 CLI failure; narrow escalated2 files/3 tests PASS | `uv_os_get_passwd ENOMEM` là sandbox process failure; không gọi initial suite toàn PASS. Database-target wrapper đã từ chối khi không verify Neon; không bypass để mutate DB. |

Failures có giá trị: initial browser continuation defects được sửa; VIDEO track thực bị browser chặn dù API200 được sửa; một final9 lượt đầu8 PASS/1 login fail khi upstream đang restart, fresh rerun9/9. Concurrency scenario phát hiện sequential replay trả nested DTO khác first/concurrent success; đã flatten stored result tại4 CreatorReview replay paths, focused unit13/13. v1/v2 scenario còn phát hiện publish projection đọc sai nested result khiến activeVersionId/number missing; sửa controller đọc flattened receipt, controller19/19 + real-Kong final1/1 + Course TS exit0. Một11-case browser run10 PASS/1 login/load timeout khi broad compile đang chạy; serialized final11/11 exit0 sau source fixes. Helper chờ URL/DOMContentLoaded rồi actual path/API assertions, không đợi full load khi stream chậm; login failure vẫn fail, password field được clear trước failure snapshot. Không xóa failed attempts hoặc tính opt-in off/skipped là proof.

**Fixture/preservation:** cleanup bổ sung9 exact task-owned Article/Video/concurrency Courses qua owner API, đúng owner/title/ID, final ARCHIVED (published: REMOVED/STOPPED). Task mappings được withdraw; published catalog fingerprint trước/sau cleanup không đổi. Immutable snapshots/media/audit và development enrollment pins giữ có nhãn technical, không hard-delete. Read-only `course-network-audit.mjs` thu được fingerprints60 bảng của6 owner DBs,0 absent/over-bound; đó là baseline sau stabilization, chưa chứng minh toàn bộ before/after task hoặc rollback. Canonical draft/published dataset SHA-256 tại revision11 lần lượt `2eb2d7d5748fea90c7be6064b91936dc34f27d84e6e686caadef7c86a89f0923` / `18a0dda78537ee7758ca96ceae12a62dd226ba5bbd1309241d1e5383f45b0f33`; không publish/restore shared draft.

### 11.4 Các gate còn mở — giữ đúng owning phase

| Gate / priority | Blocker hoặc evidence thiếu | Next authorized R1–R6 acceptance và AC |
|---|---|---|
| C14 public handoff / P1 | Canonical revision11 DRAFT có70 Roadmaps/139 Items/213 Resources; published20/78/166, cả2 không có CREATOR resources. Shared draft gồm50 expanded DRAFT và unrelated edits, không thể publish cả dataset chỉ để tạo test mapping | Owner/editor kiểm kê changes, independent review đúng hash rồi publish approved scope; actual Item/My Roadmap resources/selection/refresh/withdraw/return; free core và sibling mappings giữ nguyên. Không promote50 expanded, restore dataset hoặc hạ coverage; giữ owning R5/R6. |
| C02–C04/C08 concurrency remainder / P1 | Exact command replay và3 cross-operation pairs đã runtime PASS; sibling mapping approve/withdraw/rights và toàn bộ winner/revision permutations chưa complete | Bounded actor/revision scenarios còn thiếu, một winner/exact replay, stale/different-payload409, no duplicate receipt/publication hoặc sibling rights loss; owner cleanup. Không giữ3 pairs đã chạy thành NOT RUN. |
| C09/G08 version/access / P1 | Full old-pin/new-free/new-premium/revoked/sale-stop/outage và supported RESOURCE format matrix chưa có complete runtime evidence | Actual selectors/access reasons/bytes, preserved pins/evidence, no repin/raw URL; Payment chỉ safe synthetic theo directive dưới đây. H1 độc lập. |
| G01/G06/G09/C14 changed workflow QA / P1 | ARTICLE recovery/language/refresh/SUBMITTED+APPROVED freeze→request-changes+withdraw unlock/owner save đã PASS ở§11.6. Remaining ACK-loss/account switch/supported format/mapping two-gate/My Roadmap optional selection chưa complete | Supported authoring save→submit→changes→revise→publish; ownership/conflict/ACK-loss/account switch; selection CAS/tombstone, no silent input loss. Không giữ bounded ARTICLE recovery thành NOT RUN. |
| L04/L05/R6 exit / P1 | Bounded new-write retirement có source/tests; full normal/worker/import/operational caller inventory, all-owner fingerprints và rollback chưa verified | Inventory theo §6, no orphan purchase/history/evidence; owner-safe before/after fingerprints và consumer rollback, giữ additive data. Unknown caller không retire. |
| C14/R6 changed-path accessibility / P1 | Selected390px/Axe đã chạy; full1440/200% zoom, keyboard/focus/dialog/reduced-motion/touch matrix chưa đủ | WCAG2.2AA changed paths theo Q9, zero serious/critical Axe + manual reflow/focus/contrast; full product/performance polish giữ R7. |
| H1 / P1 separate historical blocker | Chưa có valid original Course V1/V2 snapshot/backup để khôi phục exact historical references | Original IDs/hash/provenance/delivery và purchaser/refund classification. Không synthesize, repin, backfill theo title hoặc hạ gate. **H1 OPEN**. |

**SePay Real Webhook/QR Integration — DEFERRED:** user yêu cầu không thiết lập tunnel/domain/callback hoặc provider config, không giao dịch/provider calls, không cần credential mới trong task. Sandbox credential đã lộ phải rotate trước integration kế tiếp; không ghi/in/reuse credential. Safe Payment unit/contract/mock/synthetic order, idempotency, outbox/refund/consumer checks tiếp tục độc lập. DEFERRED không technical failure của các flow độc lập và không phải provider E2E PASS.

Human usefulness/learning effectiveness/reviewer workload-SLA/WTP: **HUMAN VALIDATION PENDING**; không yêu cầu PO đóng vai learner/reviewer, không claim fixture là human evidence.

### 11.5 Next order và R7 readiness

Hoàn tất critical replay/concurrency và access format negatives → current public/editorial/My Roadmap handoff → changed-workflow/recovery/accessibility regression → full consumer/preservation/rollback inventory. H1 recovery chạy riêng khi có original evidence; không giả resolved. SePay giữ DEFERRED theo user.

[R7 Implementation Plan](R7-IMPLEMENTATION-PLAN.md) là **một blueprint thống nhất**, 8 WPs theo Master R7, valid quality register, dependencies/AC/QA và exact coverage/performance/preservation thresholds. R5/R6 functional/critical gates ở bảng trên vẫn thuộc R1–R6. **Blueprint complete; NOT READY FOR IMPLEMENTATION** khi owning gates còn chưa đạt; không triển khai R7 hoặc tự đóng R5/R6 trong checkpoint này.

### 11.6 Resumed stabilization — 2026-10-12

User resume trên cùng `binhdevk4`/HEAD `fe45799`, giữ toàn bộ working tree và paused data. Normal stack daily start `node scripts/dev-services.mjs --with-web`, không bootstrap/migrations/reset/reseed; sáu DB targets được read-only verify. Sandbox Docker denial được retry bằng lệnh development đã duyệt; không đổi global Git settings (dùng per-command `safe.directory`).

**Corrections mới, vẫn thuộc R5/R6:**

- G10/C14: generic Creator Step1 title/category/level/language có explicit label→id. Axe RED `select-name` critical trên3 selects được reproduce; giữ layout/tokens, tách category create button khỏi label. GREEN390/1440 main Axe zero serious/critical.
- G01/G06: language vào cùng actor+Course local recovery fields/fingerprint/server comparison/restore; bản local cũ thiếu language lấy saved server value. Ngừng read/write legacy Course-only language key, không xóa key/data cũ. Language-only local edit RED mất recovery → GREEN refresh/restore/freeze/unlock/authoring save/readback `ja`. Step1 basic metadata save vẫn không persist language; không claim ngược, Step2/authoring save persist actual promise.
- L05/tooling: Creator list effect dùng existing `scheduleTask` cleanup; bỏ unused Admin detail router. Initial scoped ESLint1 error/6 warnings → final0 errors/5 legacy warnings, exit0. Warning source: retained Instructor learning-packs và Instructor dashboard hooks; không disable rules/retire unknown obligated caller.
- Maintained E2E: recovery chờ Next server-action POST, không chờ browser-visible backend PUT vốn chỉ xảy ra server-side; owner revision/content readback chứng minh save. Initial harness timeout240s không phải Course save defect. Community retirement được tách khỏi historical Course support fixture, dùng stable learner và READ ONLY question+answer hashes trước/sau; giữ separate Course support assertions. Authenticated suites tắt trace/video/screenshot để không ghi credentials/tokens.

| Fresh command/scope | Kết quả thật | Giới hạn |
|---|---|---|
| `E2E_SKIP_SEED=true pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts creator-resource-workflow.spec.ts creator-resource-negative.spec.ts core-learning-journey.spec.ts nextedu-simplification-consumer.spec.ts nextedu-simplification-policy.spec.ts --grep 'Creator ARTICLE draft survives\|Admin accesses Course\|Guest reads canonical\|Non-admin student\|Non-instructor student\|Payment order creation rejects\|Public course page gracefully\|retires GoalPlan creation\|legacy paths alias preserves\|Retired Community\|Goal/Pack authoring is retired' --retries=0 --trace=off` | **11/11 PASS, exit0,59.0s, retries0** | Exact bounded ARTICLE recovery/write/freeze/unlock/language/Axe390+1440; Admin/Guest/role/order negatives; alias context; GoalPlan history unchanged; Community question+answer rows unchanged. Khác prior11-case R5 reader suite; không12/12 hoặc full C14 PASS. |
| Sau final Creator list scheduling/Admin unused router removal: workflow file `--grep 'Creator ARTICLE draft survives\|Admin accesses Course'` | **2/2 PASS, exit0,35.9s** | Creator list heading/recovery and Admin queue; selected changed-path regression, không exhaustive frontend. |
| Web `pnpm.cmd test`, latest rerun | **39 files/135 PASS, exit0** | Unit/contract evidence, không browser replacement. |
| Web `pnpm.cmd exec tsc --noEmit --incremental false`; ESLint trên existing modified + untracked Web source files | **TS exit0; lint exit0,0 errors/5 warnings** | Warning paths ghi ở trên. Final build cũng typechecks sau final source. |
| `node scripts/with-web-environment.mjs -- pnpm.cmd --filter web-client build`, final rerun | **exit0**, compiled15.9s,85 static pages generated | `/admin/roadmaps` cookies dynamic bailout được log rồi route xuấtƒ dynamic; không build failure/deploy hoặc runtime proof. |
| Payment focused7 files (order.sepay.contract/routes/refund-order, lib outbox/order-aggregate/sepay, sepay controller) | **60/60 PASS, exit0** | Mock/synthetic only, không gọi SePay thực tế. |
| `RUN_SERVICE_SMOKE=true pnpm.cmd exec vitest run --config vitest.smoke.config.ts tests/integration/gateway-smoke.test.ts` | **12/12 PASS, exit0** | Gateway/six-owner health/auth envelope, không workflow completeness. |
| Playwright MCP guest Community/new + configured legacy alias ở390×844 | Retirement heading, no textarea, width=scrollWidth390; alias→`/learning-packs` giữ topic/catalogVersion/focusModuleKey/safe return intent | Guest actual browser, không authenticated full role/accessibility gate. |

**Preservation/cleanup:** resume bounded fingerprints60 tables/six owners,0 absent/over-bound. Learning24/24, Payment13/13, Media2/2, Notification2/2 captured tables giữ count/hash; Course catalog state và migration ledger giữ nguyên. Course count tăng do recovery fixtures/snapshots; Auth users count65 giữ, aggregate hash đổi trong authenticated runs, không suy mọi Auth field unchanged. Capture đầu diễn ra sau initial recovery fixture bắt đầu, không full before-task baseline. Paused Course `478f3cf7-0a66-4f15-8dfb-eccc0bcff0de` giữ **DRAFT revision4** qua read-only exact-ID check. Initial resume timeout để lại Course `41971a2e-65f2-45d4-8ba5-3a556dc3140f`; exact owner/title/status/revision được check rồi archive bằng owner API, verified ARCHIVED. Chỉ resumed-session fixtures archive; không xóa immutable versions/audit/category references hoặc dọn paused fixture. Full all-owner historical before/after/rollback vẫn pending.

**Disposition:** R1–R4 historical closures giữ nguyên; R5 OPEN/PARTIAL, R6 FULL CUTOVER NOT VERIFIED. C14 public handoff/shared draft, personal selections, remaining access/format/concurrency/ACK-loss/account-switch matrix, full zoom/keyboard/dialog và preservation/rollback còn gate đúng owner. H1 original Course V1/V2 **OPEN riêng**, không fabricate/repin. SePay real QR/webhook **DEFERRED**. R7 blueprint8 WPs đã rà, bổ sung source interface/test-cycle map§5.1 và sửa ConfirmDialog path; **không implementation/closure/commit/merge/deploy**. Independent delta review không có Critical/High finding; không full-diff acceptance hoặc human PASS.

Final read-only cleanup check: **8/8 resumed-session recovery Courses ARCHIVED**; paused Course vẫn DRAFT revision4. Git diff check với CRLF handling exit0;5 current authority/plan/checkpoint documents không có missing relative file link. Không đổi HEAD/branch hoặc normalize/reset working tree.
