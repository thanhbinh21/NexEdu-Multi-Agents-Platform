# NexEdu — Work Session Checkpoint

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
