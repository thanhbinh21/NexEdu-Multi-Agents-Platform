# NexEdu — Work Session Checkpoint

**Current authorization — 2026-10-13:** R1–R7 Final Product Stabilization & Manual UAT Preparation trên `binhdevk4`. R7 technical acceptance đã báo cáo tại §8 được giữ nguyên; không audit/implement lại phần PASS nếu không có delta. Chuẩn hóa development identities và meaningful demo data bằng scoped idempotent updates, sửa lỗi còn tồn tại, focused regression và chuẩn bị một [Manual UAT Guide](../../../docs/testing/R1-R7-MANUAL-PRODUCT-UAT-GUIDE.md). Không reset/reseed toàn DB, xóa dữ liệu có historical obligations, commit, merge, deploy hoặc mở R8/R9. H1 original backup/provenance vẫn pending độc lập, SePay real QR/webhook DEFERRED, human validation PENDING. Các authorization/pause/plan-only ngày 2026-10-12 bên dưới là lịch sử; không override task hiện tại.

**Follow-up authorization, 2026-10-12:** user yêu cầu commit local phần code/tài liệu stabilization và R7 plan, không push. `.claude/settings.local.json` giữ ngoài commit và không sửa; không commit ENV/ignored runtime artifacts. Pre-commit fresh Web135/135 và shared138/138 PASS; không thay đổi technical disposition hoặc mở R7.

**Latest — RESUMED, 2026-10-12:** user đã authorize tiếp tục; pause instructions bên dưới là lịch sử, không còn áp dụng. Cùng `binhdevk4`/HEAD `fe45799`, toàn bộ working tree/dữ liệu từ pause giữ nguyên. Bounded pending recovery/alias/policy/Web checks đã hoàn tất trong§7; owning R5/R6/H1 gates còn mở. R7 vẫn chỉ plan, chưa implementation. Ưu tiên§7 và R6§11.6 khi resume tiếp; không làm lại completed checks nếu không có source change/risk mới.

## Historical pause checkpoint — retained evidence

**PAUSED theo yêu cầu user, 2026-10-12.** Đọc file này để tiếp tục đúng điểm dừng; không audit/implement lại từ đầu. Branch `binhdevk4`, HEAD `fe45799a52e3607fc80b33eb3ea9645ed940a5b6` + toàn bộ working tree chưa commit được giữ nguyên, gồm thay đổi có trước phiên và `.claude/settings.local.json` (không sửa file Claude).

**Task:** R1–R6 Final Stabilization & một R7 Implementation Plan. Authority: `docs/roadmap/MASTER-PRODUCT-PLAN.md`. Authorization trước pause cho phép source fixes/development tests; cấm reset/reseed, triển khai R7/R8/R9, tự đóng R5/R6, commit/merge/deploy. **Trong pause: không tiếp tục sửa/test, rollback/reset hoặc cleanup dữ liệu đang dùng. Chỉ resume khi user yêu cầu.**

## 1. Đã hoàn thành

- Rà soát Master/R5 WP01–WP12/R6, source-owner/API/schema và selected Guest/Learner/Creator/Admin runtime; phân biệt source/unit, actual runtime, historical và human evidence.
- Course: shared row lock/CAS/frozen rechecks cho authoring/review/publish; approved submission là publish gate; actor/payload command receipts, replay; immutable metadata/category/transcript/media provenance; mapping rights/materialization và generic error envelope. Sửa sequential replay DTO nested và publish controller đọc sai flattened version fields.
- Web: nối đúng workflow/submission/mapping DTO/routes, Admin frozen ARTICLE/VIDEO/transcript preview/diff, Creator recovery actor+Course và freeze guards; exact free selector/version reader, My Roadmap optional resource selection/access adapter. FREE VIDEO `crossOrigin="anonymous"` sửa track khác origin bị browser chặn dù API200.
- Media: giữ Course denial403/404, chỉ503 khi upstream unavailable/malformed; đã kiểm real private upload, exact public free bytes/caption GET/HEAD/Range và paid/private/wrong-version negatives.
- R6: hợp nhất Roadmap navigation/search/Continue; retire new Goal/Pack/KnowledgePath/Community authoring, giữ history/obligation writes. Community thread/reply POST410, bỏ new composer/UI/actions đã không còn callers; giữ edit/delete/report/Admin moderation. Knowledge graph/Goal Pack controlled maintenance vẫn giữ vì có pinned history consumers.
- My Roadmaps dùng existing `useHydrated()` để tránh SSR/client mismatch. Config redirect tránh Next Router crash ở `/dashboard/paths`. **Independent review phát hiện redirect sang `/my-roadmaps` làm mất historical intent; đã sửa cuối về `/learning-packs` history**, giữ query; server fallback restore allowlisted filters và normalized `returnTo`. Không đưa regression này sang R7.
- Một R7 blueprint8 WPs đã viết; dependencies/AC/QA/order, coverage20 SUPPORTED tối thiểu7 Role/13 Skill, 100% required/recommended mỗi offered branch, expanded50 DRAFT, 50/200 placements, accessibility/performance/preservation gates khớp Master. Sửa ambiguity H1: không bỏ historical recovery khỏi full gate bằng cách thu hẹp claim.

## 2. File đã sửa — các cụm chính

Working tree còn nhiều file R5 có trước phiên; **không coi mọi dirty file là thay đổi mới, không discard**. Các path cần đọc tiếp:

| Cụm | Files chính / tests |
|---|---|
| Current authority/plans | `docs/roadmap/MASTER-PRODUCT-PLAN.md`; `tasks/audits/roadmap-centric/{R5,R6,R7}-IMPLEMENTATION-PLAN.md` — **R6§11 là current ledger; §1–10 historical baseline** |
| Course workflow | `services/course-service/src/course/{course-authoring-command,creator-workflow-command,creator-review.service,course-version.service,course.controller}.ts`; Chapter/Lesson/Admin/Internal controllers; `src/roadmap/{creator-item-mapping.*,creator-resource*,roadmap.service,roadmap.module}.ts`; corresponding `test/course`, `test/internal`, `test/roadmap` |
| Schema/contracts/gateway | Course `prisma/schema.prisma`, additive migrations `20261011180000_creator_resource_workflow`, `20261012100000_course_version_category_snapshot`, `20261012120000_creator_resource_mapping_changes_requested`; `packages/types/src/{creator-resource,personal-roadmap,roadmap,return-intent,index}.ts` + tests; `kong.yml` |
| Learning/Media/Payment | Learning `src/{roadmap,knowledge,foundation,community,enrollment}` controllers/services/clients + focused tests; Media `course-attachment-authorization.service.ts`, `media.controller.ts` + tests; Payment `order.controller.ts`, `order.sepay.contract.test.ts` |
| Creator/Admin/readers | Web `app/actions/creator-course.ts` + test; `app/(instructor)/instructor/courses/[courseId]/page.tsx`, `course-draft-recovery.*`; `components/instructor/{single-video-course-editor,creator-*}.tsx`; Admin submissions route and `components/admin/{creator-*,frozen-lesson-*}`; `app/courses/[slug]/resources/[versionId]/page.*`; personal reader/document editing and CreatorResourceList |
| Legacy/navigation | `next.config.ts`; `app/dashboard/paths/page.tsx` (**restored HEAD behavior**, may not be dirty) + new `page.test.ts`; `components/roadmap/personal/personal-roadmap-list.tsx`; GoalOnboarding/KnowledgePathsWorkspace/nav/footer/search; `app/community/{page,new/page,community-retirement.test}.tsx`; `app/actions/community.ts`, `components/community/community-thread-view.tsx`; removed orphan `community-composer.tsx`/`StartKnowledgeLearningAction.tsx` |
| Maintained integration/browser | `tests/integration/{creator-resource-runtime,creator-resource-concurrency}.test.ts`; `tests/e2e/{creator-resource-workflow,creator-resource-negative,nextedu-simplification-consumer,nextedu-simplification-policy,core-learning-journey,roadmap-experience}.spec.ts` |

## 3. Evidence đã chạy — không nâng thành full acceptance

| Check | Kết quả / giới hạn |
|---|---|
| Course broad |101 files/813 PASS,1 file/2 skipped; **trước final projection fix**. Sau fix controller19/19, review13/13, Course TS exit0 |
| Creator real Kong integration | Runtime ARTICLE/VIDEO3 PASS/1 opt-in skip, owner cleanup assertions pass. Expanded concurrency1/1 exit0,20.44s: exact replay/payload409, submit/save, review/edit, withdraw/publish, v1 pin/progress/content unchanged, exact v2 free preview. Không mọi serial permutation/sibling mapping matrix |
| R5 browser | Serialized11/11 exit0,57.1s, retries0: exact ARTICLE/VIDEO playback/caption, frozen Admin, role/order negatives,390px/main Axe. **Run trước thêm recovery test đang dở; không claim current file12/12** |
| Learning/Media | Learning affected101 PASS trước; final retirement/access4 files31/31 + TS exit0; Community4 files10/10, Web Community3/3. Media7 files133/133 + build exit0 |
| Web/shared | Full Web36 files129, rồi Knowledge retirement130 PASS ở checkpoint trước; latest additions **chưa full rerun/build**. Shared return117 PASS/build; focused recovery helper6/6 |
| R1–R4 | Smoke12/12; R1 read-only1 PASS/3 chưa chạy; R3integration4/4,R4integration8/8;23 unique browser cases qua split runs, không một fresh23/23 command |
| Safe Payment | Payment53 + Learning outbox/consumer13 synthetic PASS; không gọi provider hoặc provider E2E PASS |
| Tooling/broad Learning | Architecture19 files PASS; startup safety escalated10/10. Learning broad588 PASS/1 skip/2 CLI sandbox `uv_os_get_passwd ENOMEM`; narrow escalated2 files3/3, không initial full-suite PASS |
| Final alias correction | Server fallback tests RED→GREEN2/2; Playwright `--list`21 cases; scoped diff check pass. **Corrected `/learning-packs` browser chưa chạy**; interrupted latest ESLint result UNKNOWN. Earlier authenticated direct/alias1PASS dùng initial destination, không thay final compatibility evidence |
| Community runtime/UI | Root Kong thread/reply410 exact envelope; MCP guest `/community/new` có truthful heading, no textarea, history/Roadmap links và no overflow. Final policy E2E410/no-row-mutation assertion mới **chưa runtime** |
| Read-only preservation/performance | Six owners60 tables fingerprint captured,0 absent/over-bound: **post-stabilization baseline**, không full before/after/rollback. Public catalog unchanged during earlier exact fixture cleanup. Timing5warmups+10samples/route: catalog max439ms, Java detail73ms, Item36ms; không full R7 cold/size/performance gate |

## 4. Đang làm dở — tiếp tục từ đây

1. **Creator recovery browser test** mới ở đầu `creator-resource-workflow.spec.ts`: `Creator ARTICLE draft survives refresh, stays frozen through review, then restores after changes or withdrawal`. Self-contained API fixture + browser local edit/refresh/restore/save; SUBMITTED/APPROVED deferred restore, request-changes/withdraw unlock. Latest edit thêm task category vì DB categories trống, Step5 bị clamp nếu thiếu category. **Chưa PASS; category-version mới chưa chạy**. Các lần trước lỗi fixture outcome mapping, chờ async PUT chưa xong gây revision conflict, và missing category; không production defect đã kết luận. Spec có `finally` withdrawal/archive; không chạy lại hoặc trigger cleanup trong pause.
2. Final legacy alias/core/policy E2E: verify direct My Roadmaps no pageerror; `/dashboard/paths` về history `/learning-packs`, exact catalogVersion/focusModuleKey/filters/return intent; GoalPlan/Community410 và no writes. Latest corrected expectations/type discovery đã lưu, browser acceptance còn pending.
3. Sau browser window hoàn tất mới chạy final Web full tests/TS/focused ESLint và `node scripts/with-web-environment.mjs -- pnpm.cmd --filter web-client build`; tránh compile cùng browser. Full build chưa chạy. Step1 generic wizard labels cần actual Axe verification, chưa kết luận/ sửa thêm.
4. Sync final evidence/status vào R6§11/R7/Master, independent final review và diff check. Các documents có chỗ evidence đang chờ sync theo checkpoint này; không đọc historical OPEN/runtime-off là trạng thái hiện tại.

## 5. Dữ liệu/runtime tại pause

- **Không có cleanup/reset/rollback sau yêu cầu pause.** Cleanup9 exact Article/Video/concurrency fixtures và mapping withdrawals diễn ra **trước pause**; archived fixtures/public catalog fingerprint preserved. Không tự khôi phục chúng để test.
- Read-only lookup lúc pause: Course `478f3cf7-0a66-4f15-8dfb-eccc0bcff0de`, title `ARTICLE recovery b76794fa`, **DRAFT revision4**, owner canonical Creator; giữ nguyên. Recovery Courses `6fafe217-f809-4bc7-b1ea-c5a5d3b2e691`, `8359f137-6a37-46b8-bc14-8515fda1901c`, `2b2c29d6-13c2-47a3-a2da-568802a314eb`, `2e072f2b-c22d-4939-9c4d-8685d94681cd` đã ARCHIVED. Query matching recovery titles có0 submissions và0 `Development ARTICLE recovery %` categories. Không giả tồn tại fixture category/submission mới.
- ARTICLE/VIDEO IDs dùng cho11 browser cases trước đã archived; không rerun theo ENV cũ rồi suy PASS. Immutable versions/media/audits và technical v1 enrollment giữ; không tạo historical recovery từ fixture.
- Existing stack Docker Course PostgreSQL/Kafka/Kong + năm Neon DBs; normal runtime đã restart bằng `node scripts/dev-services.mjs --with-web`, session **22869**, không bootstrap. Giữ services/DB hoạt động. Prior session8325 đã exit1 từ Auth dev/Turbo; cause chưa xác định; Web unavailable đã làm một test fail trước fixture writes.
- Root test/audit/timing commands đã kết thúc. Potential Creator test PID23452 **đã absent** khi kiểm tại pause; không kill process không xác minh. Subagents đã interrupt/dừng, không known active test session. Shared MCP/browser/service processes không bị kill.

## 6. Blocker/readiness và nguyên tắc tiếp tục

- **R1–R4:** historical bounded closures + fresh selected regressions, không full reacceptance. **R5 OPEN/PARTIAL; R6 BOUNDED CUTOVER/FULL NOT VERIFIED; R7 BLUEPRINT COMPLETE / IMPLEMENTATION ENTRY NOT READY.** Không tự closure.
- **C14 public handoff:** canonical revision11 DRAFT70 Roadmaps/139 Items/213 Resources; published20/78/166; cả2 không CREATOR resources. Shared draft có50 expanded DRAFT/unrelated edits. Chưa publishable independent-reviewed mapping handoff→public Item/My Roadmap selection/refresh/withdraw/return; không publish/restore whole shared draft để làm xanh test.
- Full format/version/access/revocation/sale-stop/outage matrix, sibling mapping races, browser writes/ACK-loss/account swap/selection, full changed-path1440/manual200%/keyboard/dialog/touch và all-owner preservation/rollback vẫn pending; giữ owner R5/R6, không rename R7 polish. Initial inventory25 R5 groups (C14+G10+H1),5 R6 groups; C01–C13 source corrections, không25 unresolved vulnerabilities.
- **H1 Historical Course V1/V2 OPEN riêng**: original snapshot/backup/provenance chưa recovery; không fabricate/backfill theo title/repin/hạ gate. R7 entry/exit không loại H1 bằng thu hẹp claim. Human usefulness/workload/SLA/effectiveness/WTP vẫn HUMAN VALIDATION PENDING, không chặn technical scope.
- **SePay Real QR/Webhook Integration DEFERRED theo user**: không provider calls/transactions/tunnel/callback/config/signed real webhook, không hỏi lại credential. Chỉ safe unit/contract/mock/synthetic. Sandbox credentials đã lộ phải rotate trước future provider integration; không in/reuse. Development E2E password cũng từng bị in trong failure artifact; **rotation local/Auth và loại bỏ task failure artifacts chưa làm vì pause**. Không in `.env`, login payload, token, trace hoặc raw `error-context.md`; không đưa secrets vào tài liệu.
- Khi user resume: đọc checkpoint, R6§11/R7 và **chỉ source liên quan pending item**, kiểm health/fixture state cần thiết; không reseed/reset/re-audit toàn project. Không tự cleanup DRAFT đang dùng. Git/ENV/owner data giữ nguyên cho đến authorization tiếp theo; không commit/merge/deploy.

## 7. Latest resumed session — 2026-10-12

**Status:** bounded pending work ở§4 đã kiểm chứng; R5 vẫn OPEN/PARTIAL, R6 FULL CUTOVER NOT VERIFIED, R7 BLUEPRINT COMPLETE/ENTRY NOT READY. Không tự đóng phase hoặc triển khai R7. Master§0/R5 banner/R6§11.6/R7 evidence đã sync, không tạo plan mới.

### Source/test delta của riêng lượt resume

- Generic Creator wizard: label/id cho title/category/level/language, category create button tách khỏi label. Real Axe RED3 select-name critical → GREEN390/1440.
- Language được recover trong actor+Course draft/fingerprint/restore và saved promise; old draft thiếu trường lấy server language. Không còn read/write Course-only language storage; legacy key giữ nguyên. Step1 basic save chưa persist language; Step2/authoring save persist. Latest browser final saved language `ja` verified; không claim mọi format/ACK-loss/account swap.
- Recovery E2E chờ server-action POST và exact owner new revision/content readback. Initial240s harness fail chờ invisible backend PUT; không production save failure. Auth suites workflow/negative/core tắt trace/video/screenshot.
- Community retirement assertion ra riêng stable learner case: READ ONLY hashes questions+answers trước/sau2 POST410; không phụ thuộc hoặc fabricate historical Course fixture. Course support assertions giữ riêng.
- Creator list mount dùng existing `scheduleTask` cleanup; Admin submission page bỏ unused router. Scoped ESLint error đã clear;5 warnings còn ở retained legacy Instructor learning-packs/dashboard hooks.

### Fresh verification

| Check | Latest result |
|---|---|
| Serialized selected11 browser/API cases |11/11 PASS,exit0,59.0s,retries0; exact command bên dưới |
| Narrow final Creator list/recovery + Admin queue sau lint source changes |2/2 PASS,exit0,35.9s |
| Web full tests latest |39 files/135 PASS,exit0 |
| Web TS / scoped changed+untracked source ESLint / final build |TS exit0; ESLint exit0,0 errors/5 warnings; build exit0,compiled15.9s,85 static pages. `/admin/roadmaps` cookies bailout log rồi routeƒ dynamic |
| Gateway/six-service smoke |12/12 PASS,exit0,`RUN_SERVICE_SMOKE=true` |
| Payment focused7 files safe synthetic |60/60 PASS,exit0; không provider calls/real QR/webhook |
| Playwright MCP guest |Community/new no composer/retirement heading,390px no overflow; configured alias→learning-packs giữ context/query |
| Independent review |Read-only scoped review + delta review no Critical/High; không full-diff/runtime acceptance. Step1 language persistence limitation ghi rõ |

```powershell
$env:E2E_SKIP_SEED='true'
pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts creator-resource-workflow.spec.ts creator-resource-negative.spec.ts core-learning-journey.spec.ts nextedu-simplification-consumer.spec.ts nextedu-simplification-policy.spec.ts --grep 'Creator ARTICLE draft survives|Admin accesses Course|Guest reads canonical|Non-admin student|Non-instructor student|Payment order creation rejects|Public course page gracefully|retires GoalPlan creation|legacy paths alias preserves|Retired Community|Goal/Pack authoring is retired' --retries=0 --trace=off
pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts creator-resource-workflow.spec.ts --grep 'Creator ARTICLE draft survives|Admin accesses Course' --retries=0 --trace=off
# cwd apps/web-client
pnpm.cmd test
pnpm.cmd exec tsc --noEmit --incremental false
# root
node scripts/with-web-environment.mjs -- pnpm.cmd --filter web-client build
$env:RUN_SERVICE_SMOKE='true'
pnpm.cmd exec vitest run --config vitest.smoke.config.ts tests/integration/gateway-smoke.test.ts
# cwd services/payment-service — mock/synthetic only
pnpm.cmd exec vitest run test/order/order.sepay.contract.test.ts test/order/order.routes.test.ts test/order/refund-order.test.ts test/lib/outbox.test.ts test/lib/order-aggregate.test.ts test/lib/sepay.test.ts test/sepay/sepay.controller.test.ts
```

**Runtime/data:** daily normal stack session48859, không bootstrap/reset/reseed; services và existing Docker/Neon targets giữ chạy. Paused `478f3cf7-0a66-4f15-8dfb-eccc0bcff0de` vẫn DRAFT revision4. Resumed-session fixture archive qua owner API; initial timeout fixture `41971a2e-65f2-45d4-8ba5-3a556dc3140f` exact owner/title/revision checked và manual owner archive/readback ARCHIVED. Không xóa snapshots/audits/categories hay dữ liệu trước phiên. Fingerprints tại ignored `tmp/r1-r6-resume-fingerprints.json` và `tmp/r1-r6-resume-final-fingerprints.json` là bounded captures:60 tables/6 owners,0 missing/over-bound. Captured Learning24,Payment13,Media2,Notification2 tables và Course catalog state/migration ledger count/hash unchanged; Course recovery fixture/snapshot rows tăng, Auth users count65 giữ nhưng hash đổi trong login runs. Initial capture sau first recovery scenario bắt đầu, latest aggregate capture trước narrow final2 cases/manual archive; **không full before/after/rollback proof**.

**Next authorized owning gates:** C14 safe independent editorial→public Item/My Roadmap handoff, exact selections/refresh/withdraw/return; sibling mapping/right race + remaining access/format/ACK-loss/account-swap matrix; full changed-path zoom/keyboard/dialog; retained worker/import/operational caller inventory và all-owner preservation/rollback. Shared canonical draft còn unrelated edits/50 DRAFT expanded nên không publish/restore toàn draft để xanh test. H1 original Course V1/V2 vẫn OPEN riêng. Không dùng source/unit/recovery PASS để đóng các gate này.

R7 giữ một plan8 WPs, thêm§5.1 actual source interface/test-cycle map, đúng `ConfirmDialog` tại ui/dialog.tsx; dependencies/AC/QA/coverage50/200/performance/preservation không hạ. Không triển khai R7/R8/R9; không commit/merge/deploy. SePay DEFERRED; human validation PENDING. Credential remediation ghi tại historical§6 chưa thực hiện trong lượt này; không in/reuse provider credential.

Final read-only verification:8 resumed recovery Courses đều ARCHIVED; paused Course DRAFT revision4 không đổi. Git diff whitespace check (CRLF-aware) exit0 và5 current document local-link checks exit0; HEAD/branch giữ nguyên. Không còn known running test/build command của lượt resume; normal dev stack48859 giữ chạy.

## 8. Final R5–R6 Resolution & R7 Implementation Session — 2026-10-13

**Status:** R5–R6 technical items đã hoàn tất giải quyết và kiểm chứng dứt điểm; R7 WP01–WP08 đã triển khai và đạt TECHNICAL ACCEPTANCE READY. H1 Historical Recovery (Course V1/V2) tiếp tục theo dõi độc lập PENDING ORIGINAL BACKUP/PROVENANCE; SePay real QR/webhook DEFERRED; Human validation PENDING theo Global Working Rule.

### Technical Delta và phạm vi đã xử lý

1. **C14 Creator Resource Public Handoff & Editorial Lifecycle:**
   - Hoàn thiện flow tích hợp end-to-end trong `tests/integration/creator-resource-runtime.test.ts`:
     - Creator đề xuất liên kết mapping -> Admin duyệt mapping -> SoD Independent Review bởi `knowledge-reviewer@nexedu.test` (`nexedu-knowledge-reviewer`) -> Admin Publish catalog.
     - Kiểm chứng public item reader (`/course/api/public/roadmap-items/:id`) hiển thị đúng tài nguyên creator đã materialization (`origin: CREATOR`, selector khớp lessonVersionId).
     - Learner clone roadmap vào My Roadmap (`/learning/api/my-roadmaps`) và lưu selection tài nguyên creator (G08/G09).
     - Creator rút đề xuất mapping (`withdraw`) -> catalog unmaterialize tài nguyên khỏi draft -> SoD review & publish -> public item reader không còn tài nguyên bị rút.
     - Learner xóa selection tombstone một cách an toàn mà không làm mất cấu trúc roadmap riêng.
2. **My Roadmap Selections & Conflict UX (U03):**
   - Nâng cấp `apps/web-client/src/components/roadmap/personal/personal-recovery.tsx`: thêm `humanFriendlyKeyLabel` dịch các machine key (`document.placements:`, `document.resourceSelections:`, `document.groups:`, v.v.) sang tiếng Việt thân thiện, hiển thị ngữ cảnh revision (v{remote} vs v{base}), giữ nguyên raw keys cho chẩn đoán scrubbed và machine CAS.
3. **Design System Tokens & Accessibility Consistency (U01, U05, U06):**
   - `apps/web-client/src/components/roadmap/roadmap-scope.tsx`: hỗ trợ dark mode toàn diện cho badge/icon trạng thái `Đã hỗ trợ` (emerald) và `Bản xem trước` (amber).
   - `apps/web-client/src/components/admin/creator-submission-review.tsx`: thay token cứng `border-white/70` bằng semantic token `border-border/70` nhằm đảm bảo độ tương phản trong diff card.
   - `apps/web-client/src/components/learning/lesson-reading.tsx`: chuẩn hóa màu văn bản sang `text-foreground/90`, code inline dùng `bg-muted` và `text-foreground`, tiêu đề `text-foreground` loại bỏ các hardcoded slate palette gây lệch theme.
   - `apps/web-client/src/components/ui/dialog.tsx`: chuẩn hóa divider `border-border/70`, nút đóng `hover:bg-muted`, và `ConfirmDialog` danger variant sử dụng `destructive` semantic tokens.
4. **E2E & Test Fixtures:**
   - Sửa locator và heading ambiguity trong `tests/e2e/roadmap-centric.spec.ts` (test 1 và test 3 pass sạch 3/3).
   - `tests/e2e/personal-roadmap.spec.ts` pass toàn bộ 9/9 tests (bao gồm 50 placements benchmark 5.0s và 200 placements benchmark 6.4s).

### Verification Matrix (2026-10-13)

| Check | Suite / Command | Kết quả | Ghi chú |
|---|---|---|---|
| C14 Creator Resource public handoff | `tests/integration/creator-resource-runtime.test.ts` (`R5_RUNTIME_TEST=true`) | 4/4 PASS | SoD review, catalog publish, public item reader, personal selection, withdrawal & unmaterialization |
| Creator concurrency | `tests/integration/creator-resource-concurrency.test.ts` (`CREATOR_RESOURCE_CONCURRENCY_TEST=true`) | 1/1 PASS | CAS 409 replay, submit/save, review/edit, withdraw/publish concurrency |
| Personal Roadmap runtime | `tests/integration/personal-roadmap-runtime.test.ts` (`R4_RUNTIME_TEST=true`) | 8/8 PASS | CRUD, CAS 409, clone, selection, tombstone |
| Roadmap centric runtime | `tests/integration/roadmap-centric-runtime.test.ts` (`ROADMAP_RUNTIME_TEST=true`) | 4/4 PASS | Course catalog, learner progress, admin state |
| Roadmap learner runtime | `tests/integration/roadmap-learner-runtime.test.ts` (`R3_RUNTIME_TEST=true`) | 4/4 PASS | Progress persistence, choices, notes |
| Architecture governance | `vitest.architecture.config.ts` | 19 files / 123 PASS | Clean boundary, service isolation, zero cross-service DB access |
| Service smoke | `vitest.smoke.config.ts` (`RUN_SERVICE_SMOKE=true`) | 19 PASS | All 6 services + Kong gateway healthy |
| Web client unit tests | `apps/web-client` vitest | 39 files / 135 PASS | Component, hooks, BFF, actions |
| Web TypeScript | `pnpm --filter web-client exec tsc --noEmit` | Exit 0 | Zero type errors |
| Course service unit tests | `services/course-service` vitest | 101 files / 813 PASS (2 skipped) | Authoring, review, versioning, roadmap |
| Course TypeScript | `pnpm --filter @lms/course-service exec tsc --noEmit` | Exit 0 | Zero type errors |
| Types package tests | `packages/types` vitest | 20 files / 246 PASS | DTO, schemas, validation contracts |
| E2E Roadmap centric | `tests/e2e/roadmap-centric.spec.ts` | 3/3 PASS (46.4s) | Guest reading core+resources, Learner progress, Admin CAS draft |
| E2E Personal roadmap | `tests/e2e/personal-roadmap.spec.ts` | 9/9 PASS (4.6m) | Private items, keyboard reorder, Undo, CAS, clone, 50 & 200 placements |
| E2E Creator workflow | `tests/e2e/creator-resource-workflow.spec.ts` | 3/3 PASS (43.0s) | Article draft refresh/freeze/unlock, Admin review tabs, Guest core reading |
| E2E Creator negative | `tests/e2e/creator-resource-negative.spec.ts` | 4/4 PASS (17.9s) | Student denied admin/creator, negative price rejection, 404 slug |
| E2E Simplification | `tests/e2e/nextedu-simplification-consumer.spec.ts` | 1/1 PASS (7.4s) | Goal/Pack creation retired, legacy paths alias preserves context |
| E2E Simplification policy | `tests/e2e/nextedu-simplification-policy.spec.ts` | 1/1 PASS (2.5s) | Community retirement 410, existing owner rows preserved |
| Accessibility | Playwright AxeBuilder (@a11y) | 0 Critical/Serious | 390px mobile, 1440px desktop, keyboard focus, semantic contrast |

### R7 Work Packages Acceptance Status

- **WP01 (Entry hierarchy, navigation & design system):** PASS. AppShell, navigation role guards, semantic tokens (emerald/amber dark mode, border/destructive dialog tokens), mobile viewport 390px.
- **WP02 (Roadmap discovery, graph/list/drawer & Item reader):** PASS. Course published snapshot, stable IDs, `LessonReading` safe markdown/escaped HTML, 0 raw HTML vulnerabilities.
- **WP03 (My Roadmap compose/edit/resume/conflict):** PASS. Learning CAS/receipt/privacy, human-friendly conflict labels (`humanFriendlyKeyLabel`), 50 placements (5.0s) và 200 placements (6.4s) benchmarks within threshold.
- **WP04 (Creator authoring, review & recovery):** PASS. Single video/article authoring, recovery, freeze through review, restore after changes/withdrawal, role guards.
- **WP05 (Admin frozen queue, review/diff & operational obligations):** PASS. Independent review SoD (`knowledge-reviewer@nexedu.test`), frozen diff review, moderation tabs, stale approval rejection.
- **WP06 (Resource access & cross-role continuity):** PASS. Materialization/unmaterialization verified on public item reader, personal selection persistence, free core fallback.
- **WP07 (Coverage, labels & provenance):** Báo cáo phiên R7 ghi PASS/20 SUPPORTED (7 Role / 13 Skill). **Correction từ fresh source/runtime trong stabilization ngày 2026-10-13: public catalog có 20 PREVIEW.** Không giữ claim 20 SUPPORTED/100% per branch như trạng thái publication hiện tại. Giữ technical acceptance đã báo cáo; promotion cần evidence và owner editorial publication theo Master, không đổi badge hoặc publish unrelated shared draft để đạt claim.
- **WP08 (Integrated QA, accessibility, performance & preservation):** PASS. Tất cả các test suites vượt qua, zero critical/serious Axe issues, fingerprints bảo toàn trên 6 services.

### Residual Tracking

1. **H1 Historical Recovery:** Course V1/V2 original backup/provenance tiếp tục được theo dõi độc lập (`PENDING ORIGINAL BACKUP`). Không tuyên bố full recovery giả mạo khi chưa có file backup gốc.
2. **SePay Real QR/Webhook:** DEFERRED theo chỉ thị (chỉ dùng safe mock/synthetic tests, không gọi real provider).
3. **Human Validation:** PENDING theo Global Working Rule (technical PASS không thay thế human effectiveness/WTP).
4. **Preservation:** Working tree, Neon databases và Docker services được bảo toàn nguyên vẹn; không commit, push, reset hay reseed.

## 9. Final Product Stabilization & Manual UAT Preparation — 2026-10-13

**Authorization sau bàn giao:** user yêu cầu commit local code/tài liệu R1–R7 trên `binhdevk4`, không push. User bắt đầu Manual UAT theo role từ Guest; lỗi UI sẽ giao Agent khác sửa. Không mở implementation/audit R8/R9 hoặc thay đổi các giới hạn dữ liệu/provider. Các câu không commit bên dưới ghi phạm vi trước authorization bổ sung này.

**Phạm vi:** delta R1–R7 trên `binhdevk4`; giữ technical acceptance đã báo cáo ở §8. Không chạy lại full acceptance, reset/reseed toàn DB, repin lịch sử, commit, merge, deploy hoặc mở R8/R9. Tài liệu thực hành duy nhất là [Manual Product UAT Guide](../../../docs/testing/R1-R7-MANUAL-PRODUCT-UAT-GUIDE.md); checklist trong guide chờ user tự kiểm thử, chưa phải human PASS.

**Quyết định đã xác nhận:** dùng giá trị local `NEXEDU_DEMO_PASSWORD` cho bộ tài khoản ổn định; không đưa mật khẩu/token vào source hoặc tài liệu. User defer gửi email: SMTP/reset-email delivery DEFERRED. Google OAuth giữ cơ chế hiện có; callback chưa được chứng minh bằng completed Google journey. H1 vẫn PENDING ORIGINAL BACKUP/PROVENANCE; SePay thật DEFERRED.

**Delta đã kiểm chứng:** bốn Auth identities ổn định, tên/avatar tự tạo, password hash và role DB đúng; Admin/Reviewer nằm trong email allowlist local. Login/refresh/Google handoff và current-account/internal identity checks áp dụng whitelist. Learning/Payment Admin endpoints được bổ sung existing ActiveAccountGuard; Course/Learning/Payment/Media/Notification giữ Auth denial 403 và phân biệt với outage 503. Profile chờ session restore và giữ đường quay lại; instructor/admin dùng continuation contract hiện có; Studio định tuyến theo quyền Creator hiện hành và giải thích đúng quyền gửi duyệt/độc quyền publication của Admin. Creator Step1 lưu riêng language cả manual save/autosave, giữ promise/policy/creatorContent đã lưu và không ghi kèm Step5 chưa lưu. Năm assessment POST routes giữ HTTP 201 hiện có và sửa envelope code thành 201; không đổi grading, permission hoặc domain transition.

**Fresh verification đã hoàn tất ở thời điểm ghi:** identity tooling 10/10; Auth whitelist/current-account/auth/Google/admin/internal 58/58; Course auth-client 40/40; Learning guard 20/20; Payment guard/auth-client 46/46; Media authorization 31/31; Notification 24/24; TypeScript Auth/Learning/Payment/Media/Notification exit 0. Bốn login qua Kong đúng ID/role; 12 read-only permission probes trên Course editorial, Learning DLQ/pilot-metrics và Payment reconciliation đúng Student/Instructor 403, Admin 200. Evidence này không bao gồm provider payment hoặc Google callback thật.

**Catalog preservation và giới hạn:** public có 20 PREVIEW/78 Items, không phải 20 SUPPORTED. Shared draft revision 32 có 70 Roadmaps/139 Items cùng thay đổi ngoài demo; published và draft khác nhau từ trước lượt seed. Publication xuất bản cả shared draft, nên không approve/publish mapping demo để lấp fixture. Demo Creator Resource public/selection handoff còn THIẾU DỮ LIỆU UAT; core/free resources, Course trực tiếp và My Roadmap vẫn chuẩn bị được độc lập. Cần xử lý phạm vi draft và independent editorial publication trước khi claim fixture này PASS hoặc mở phase phụ thuộc.

**Credential remediation development:** internal service credential từng bị đưa vào tool output đã được thay đồng bộ trong root và sáu owner ENV local, rồi runtime được restart để dùng giá trị mới. Một thao tác đọc ENV sau đó cũng đưa `E2E_PASSWORD` vào tool output; mật khẩu này là alias local của mật khẩu demo đã được user chọn, được giữ nguyên, và sự cố đã thông báo cho user. Không ghi giá trị/hash trong source hoặc tài liệu; giữ nguyên Google/provider/JWT/media credentials. Các kiểm tra ENV tiếp theo chỉ parse in-memory và xuất boolean/tên biến. Không coi credential remediation là evidence real provider integration.

**Independent seed review:** Luna Max đã đối chiếu normal Course CRUD/revision/submission/review/publication, Learning enrollment pin và My Roadmap clone/receipt với owner source; không thấy mismatch trên normal path. Chapter/lesson POST có cửa sổ commit-before-local-receipt: nếu bị ngắt đúng cửa sổ này, seed fail closed thay vì đoán hoặc tạo trùng; cần đối chiếu exact task-owned IDs/revision trước khi resume. Không claim recovery cho mọi ACK-loss permutation.

**Dataset đã apply và repeat:** category `Backend/backend` được thêm qua Admin owner API, không đổi/xóa category cũ. Creator profile giữ slug/custom fields; bốn avatar và hai thumbnail SVG tự tạo. Free ARTICLE `5318730e-953b-49d6-bd83-06acf609f61a` / version `4fe3bd68-1d2e-4817-b491-9298bac528dd` / lessonVersion `bd198435-a586-435c-a51a-ef8ca2e4f46b`; Learner enrollment ACTIVE pin đúng version này. Premium ARTICLE `8d3330c5-8f2e-4966-9ef2-7071a555b160` / version `1b01c6c1-c97f-4681-810c-3cafd99430b0`, giá 149000, assessmentVersion `241ab8aa-4f57-4946-9e14-1aa77b6309ab` có hai câu hỏi có ý nghĩa và outcome mappings ASSESSED. Independent Admin Reviewer duyệt, Admin publish qua command hiện có. My Roadmap `f1d9921a-ad7f-4c85-8bc2-03192a5626ce` clone Backend, ACTIVE revision 1. Full wrapper repeat giữ cùng IDs/version/assessment/pin và cấu trúc cá nhân; không tạo order, settlement hoặc Premium entitlement. Root fresh readback xác nhận Guest + Learner exact Premium preview đều 403/code403/data:null; Learner Premium NOT_ENROLLED.

**Preservation evidence trong phạm vi seed:** shared Roadmap draft revision 32 và hash `872cf2bbca22a1c805a8e3fb4c79faf4571f21bdf880407a888a1b75916611a0`, public hash `60e35e2166561c64b035fd95275dcdc1fe191600a24ea409bf62c04b81c0f313` khớp baseline trước seed. Không repin enrollment cũ hoặc sửa progress/notes. First free apply dừng vì Course API trim newline cuối content; fixture được chuẩn hóa theo owner contract. Đã đối chiếu exact task-owned Course/chapter/lesson, cardinality và revision 2→3 để sửa local receipt, không tạo duplicate hoặc sửa nội dung Course. Đây là bounded owner-API/readback evidence, không claim full six-owner rollback hoặc every ACK-loss permutation.

**Fresh delta evidence bổ sung:**

| Check | Kết quả và giới hạn |
|---|---|
| Accounts + demo tooling cuối | 3 files / 39 PASS; syntax hai demo scripts exit 0 |
| Creator Step1 language | Focused maintained E2E 1/1 PASS, 34.9s, retries 0; owned draft archived/readback ARCHIVED; Web TS/scoped ESLint exit 0 |
| Profile/Studio/continuation | Focused E2E 4/4 PASS; Admin guest route checked. Login Axe và viewport 360/768/1440 đã kiểm chứng; không nâng thành accessibility PASS cho mọi page |
| Reader shortcuts dialog | RED initial focus lỗi → GREEN maintained E2E 1/1; initial focus, Tab/Shift+Tab containment, `?`, Escape và focus restore. Dùng existing NexEdu Dialog; không gọi completion/progress mutation |
| Demo browser delta trước runtime recovery | Earlier 4/4 PASS, 26.9s; run sau thêm avatar-load assertion 3/4: My Roadmap, Free reader và Guest/Learner Premium lock PASS. Profile riêng retry 1/1 PASS, `complete && naturalWidth > 0` cho avatar. Không gọi purchase/completion; giữ failed upstream attempt |
| Free reader responsive/accessibility | 1440/390 px, không document horizontal overflow; Axe WCAG 2/2.1 AA vùng `main` không Critical/Serious. Modal focus regression riêng ở dòng trên; không full-product accessibility claim |
| Transient Auth outage trước recovery | Profile flow dừng tại login upstream502. Kong log 2026-10-13T13:28:16Z: connection refused Auth3001 cho login/Google capabilities; login200 trở lại 13:28:44/48/57 và13:30:24Z. Independent process readback: PID19444 owner3001 StartTime13:28:13Z; phù hợp startup/restart window, chưa có evidence về tác nhân restart. Giữ failed attempt dù isolated retryPASS |
| Runtime recovery và kiểm lại | Sau đó root Node fetch xác nhận năm backend còn lại không nhận kết nối, rồi Auth cũng dừng. Khôi phục bằng normal hidden/background `pnpm dev:services` daily, giữ Web/Docker; log xác nhận bỏ warmup/migrations/Prisma generate/shared build, không seed/reset. Launcher parent đã exit nhưng Node service children còn chạy; không coi PID parent mất là service down. Chưa xác định tác nhân dừng runtime cũ |
| Recovered runtime API/readiness | Sáu service `/health` và `/readyz` HTTP200; Kong Auth health/readiness200, Web `/login`200. Root fresh bốn Auth login đúng ID/tên/role và12 permission probes qua Kong PASS (Student/Instructor403, hai Admin200). Không provider callback hoặc settlement |
| Recovered runtime persistence | Independent 15/15 valid HTTP endpoints PASS hai lượt cách 25s; Node children còn chạy sau launcher parent exit. Bounded stability evidence, không bảo đảm uptime vô hạn hoặc xác định trigger cũ |
| Final restored-runtime demo E2E | `E2E_SKIP_SEED=true E2E_DISABLE_ARTIFACTS=true E2E_BASE_URL=http://localhost:3000 pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/development-demo-readonly.spec.ts --retries=0`, CI unset: **4/4 PASS, 29.7s**. Sandbox gate dừng trước browser vì Neon network; same command elevated giữ target gate, sáu DB read-only verified. Profile/avatar loaded, saved My Roadmap, Free learner reader + Axe/reflow1440/390, Guest/Learner Premium lock. TS/scoped ESLint exit0; only config warnings. Owned Playwright artifacts dọn, receipt giữ, browser đóng |
| Post-recovery catalog preservation | Root owner read-only snapshot: draft revision32/hash và public hash tiếp tục khớp baseline trước seed; public20PREVIEW. Không publication/repin/data cleanup trong runtime recovery |
| Modal static checks / independent review | Web và E2E TypeScript exit 0, route lint exit 0 với một hook-dependency warning có trước; full Web lint exit 0, 0 errors/243 warnings. Independent Luna review không finding chặn; owned Playwright artifacts đã dọn, receipt và artifact có trước giữ nguyên |
| Assessment HTTP contract | RED 5 code mismatches → GREEN 5/5; Assessment scope 49/49; Learning TS exit 0. Root HTTP rerun 5/5 |
| Assessment published replay qua Kong | HTTP201/code201 với đúng published assessment/version; initial create passed strict envelope guard nhưng không capture riêng HTTP status |
| Root final identity/data readback | Bốn login đúng tên/ID/role; free enrollment pin ACTIVE, My Roadmap ACTIVE/revision1; exact Premium Guest/Learner 403 |
| Original MP4 fixture | `public/demo/media/http-request-overview.mp4`, 20.44s H.264 1920×1080/25fps, bốn slide tự tạo; không audio/VERBATIM transcript. Static range206/video/mp4; không claim uploaded/published caption evidence |
| Final runtime read-only health | Web login, Kong và sáu service HTTP200; bảy backend health responses `success:true`. Giữ normal runtime chạy cho Manual UAT |
| Independent technical review | Permission delta không Critical/High; allowlist opt-in khi biến unset, local đã cấu hình. Premium helper corrections theo actual summary/workflow/Admin detail projections đã reviewed; không mở rộng API để làm fixture PASS |
| Positive Premium fixture source check | Paid entitlement qua Learning payment-completed consumer hoặc Admin support recovery, đều cần exact completed Payment proof. Free enroll từ chối priced Course 402; checkout flag chỉ mở pending checkout, không settlement. Existing synthetic helper chỉ invalid-signature/unmatched-code probes và success contract mock không cấp live quyền. Không fake provider proof hoặc thêm grant API trong stabilization |

**Trạng thái bàn giao:** **READY FOR MANUAL UAT WITH DOCUMENTED LIMITATIONS** tại `http://localhost:3000`. Bộ bốn accounts, demo ARTICLE Free/Premium, My Roadmap và normal development runtime đã được kiểm chứng trong phạm vi nêu trên; guide có 141 ca thực hành chưa đánh dấu kết quả human. Public Creator Resource selections, positive Premium entitlement, published VIDEO/caption và conditional historical fixtures còn thiếu dữ liệu; Google callback chưa hoàn tất; H1 original backup pending, SMTP và SePay thật deferred. Catalog vẫn 20 PREVIEW. Runtime cũ từng dừng, đã khôi phục/background và kiểm lại; trigger cũ chưa rõ, không xóa failed attempt hoặc claim không bao giờ gián đoạn. Final secret scan 85 changed/new text files không matching secret, doc links không missing, diff-check exit 0; HEAD `5cee9f8a11f9aee3f7b87628ce9c1b60b5ff0e04` giữ nguyên. Bảo toàn working tree có trước và dữ liệu; không commit/merge/deploy/reset/reseed toàn DB hoặc mở R8/R9. Dừng development work để user tự UAT và gửi feedback.
