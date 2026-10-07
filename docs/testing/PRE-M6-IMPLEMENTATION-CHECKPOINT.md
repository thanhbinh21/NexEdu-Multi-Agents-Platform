# Pre-M6 implementation checkpoint — STOP

Ngày: 2026-10-07 (Asia/Bangkok). Dừng theo yêu cầu PO. Đây là checkpoint implementation, không phải plan mới hoặc acceptance/closure. Không commit, không mở M6/M7, không rollback. Frozen Pre-M6 plan không được sửa trong execution.

## Đã thực hiện

- Auth/return: Google Login/Register/link/session, capability CTA, PKCE/state/cookie, recovery và shared return intent; email/password runtime đã hoạt động. Creator APPLICATION approval tạo credential ACTIVE trong transaction; giữ credential đã REVOKED/SUSPENDED và không đổi EVIDENCE_UPDATE.
- Guest/Learner, Search/Discovery v2, Dashboard paths/activity, public shell/footer/localization và Course content-first policy đã có code. Related Courses được gate theo discovery/sale/serving và public Creator; Auth outage trả danh sách liên quan rỗng, giữ direct historical detail.
- Learning Path catalog/versioned composition, exact Foundation v6 mapping, Admin draft/review/publish/CAS và additive migrations đã triển khai. Public catalog vẫn rỗng vì population chưa chạy.
- Technology bounded feed/retention/backoff/cache/reference-aware archive đã triển khai; không tạo mastery/news authority.
- Demo population đã apply và chạy lại idempotent: 4 Creator, 6 published Courses (36 ARTICLE lessons; 4 free, 2 paid-demo), 2 published paid assessments, 4 reviewed/published contributions, 18 Community threads/32 replies. Không tạo purchase/rating/revenue/mastery. Rerun không thêm reply và giữ IDs/pins.
- Community thread/reply concurrency fix; logout vẫn xóa local session khi Auth không khả dụng. Lesson reading render nguồn/heading/list an toàn.

## Partial và chưa hoàn tất

- Knowledge source/data đã biên soạn: 16 Java/backend Units, 64 scenario quiz với giải thích/nguồn; 10 Learning Path manifests có usable references và optional demo Courses. Java Foundation v1 và 10 catalog paths **chưa population/publish**.
- `scripts/seed/pre-m6-learning-paths.ts` đang sửa dở: owner API workflow, distinct development Admin reviewer, missing-pack guard, dry-run UUID, pacing và durable checkpoint. Helper/test mới chưa được kiểm lại sau sửa; chưa dry-run/apply. Chưa có population manifest local.
- Assessment stale-revision bug chưa sửa production: tab khác có thể đổi draft giữa save và publish; regression mới đang RED (1 FAIL/15 tests). Cần exact revision từ Web command tới owner.
- Admin Support stale committed reply/status acknowledgement chưa được reconcile khi đổi ticket; chỉ có finding, chưa code fix.
- Main đã sửa public Support owner-generation/double-submit và Notification request sequencing; scoped lint PASS nhưng chưa independent re-review hoặc runtime race verification sau sửa.
- Creator/Admin UI journey mới FAIL: login Admin với `returnTo=/admin/instructor-requests/<id>` về `/admin`. Creator approved UI → Studio đã đi được; Admin detail continuation chưa PASS. Không sửa sau STOP.
- Final build, integrated journey qua catalog populated, final independent acceptance và cleanup chưa bắt đầu/hoàn tất. M1–M5 vẫn CLOSED; M6/M7 chưa mở.

## Verification hiện có

- PASS: 10 public product E2E (email return/reload/logout/wrong role; guest navigation; mobile 360/390; keyboard/accessibility; exact v6 Unit; two tabs; invalid facets/version).
- PASS: 2 demo E2E (free enrollment/exact CourseVersion/read/source/completion/reload; Creator/Community public demo surfaces). Source/lesson accessibility không có serious/critical violations.
- PASS: Course relevant suite 199 tests, 2 database tests SKIPPED; Learning/Foundation/Community/completion 153 tests; Auth 76 tests; architecture/tooling/seed/OAuth UI recovery/logout 92 tests. Các lần chạy này trước regression Assessment RED mới.
- PASS: Course/Web typecheck trước các chỉnh cuối; Auth/Learning typecheck ở lane đã bàn giao. Full Web lint 0 errors trước các chỉnh cuối; scoped Support/Notification/Creator apply lint PASS sau main fixes. Chưa final toàn bộ lint/typecheck lại.
- FAIL đã xử lý: stale Auth dependency mock trong Course draft/price tests (10 tests sau fix PASS); architecture scan timeout do generated code (92 tests sau tối ưu PASS); demo consumption assertion 5s (30s wait, rerun PASS).
- FAIL còn lại: Assessment revision regression; Creator/Admin context E2E. Population helper test chỉ chạy trước khi helper tồn tại, FAIL module resolution; chưa rerun.
- Chưa chạy: final build; `pre-m6-learning-path-data.spec.ts`; full runtime acceptance với catalog/data mới; final acceptance review sau tất cả fixes.
- Google thực tế đã thử và bị `redirect_uri_mismatch`, callback canonical `http://localhost:8000/auth/google/callback`. PO đã yêu cầu tạm bỏ case Google, dùng user/password. Không claim provider success.

## Runtime, data và evidence

- Normal launcher `node scripts/dev-services.mjs --with-web` đang chạy (session 53402); health cuối Web3000/Auth3001/Course3002/Learning3006 đều 200. Kong8000 và Docker infrastructure được giữ. Không seed/migration/background population đang chạy; mọi worker đã STOP.
- Không có temporary catalog/discovery feature flag cần restore được xác định. Các route public allowlist mới trong `kong.yml` là implementation hợp lệ, giữ nguyên. E2E dùng `E2E_SKIP_SEED=true` trong process để tránh reset; trace/video/screenshots tắt cho auth journeys.
- Giữ demo data và manifest `scripts/fixtures/pre-m6-demo-manifest.json`. Giữ baseline `scripts/fixtures/pre-m6-history-local.json`; không overwrite. Task artifacts/diagnostics chưa cleanup.
- History verify sau demo population: hashes gốc của pack/Course/section/lesson versions, practice/assessment attempts, completion decisions, certificates, mastery evidence và orders giữ nguyên. **Một mutable GoalPlan** `5ee279f7-4981-4a95-852b-7f9586d9c086` lệch baseline; `timestampOnly=UNDETERMINED`. Không rollback timestamp/hash hoặc claim toàn bộ history PASS. Current pin v5 `c91169a3-df25-476f-8545-ff688e4d0752`; baseline chỉ hash, chưa có old full row để kết luận.
- Secret scan gần nhất: 2290 files, 0 matches. Một historical browser artifact đã redact credential bytes trước STOP, metadata giữ nguyên. Không ghi secret vào checkpoint/source. Không rotation hay cleanup lớn sau STOP.

## Files để tiếp tục

- `services/course-service/src/catalog/`, Course Prisma migrations/schema; `packages/types/src/learning-path-catalog.ts`; `src/scripts/data/{java-backend-foundation,java-backend-core,learning-path-manifests,pre-m6-learning-path-population}.ts`.
- `scripts/seed/pre-m6-{demo.mjs,learning-paths.ts}`; demo/history manifests; `scripts/pre-m6-{history,secret-scan}.mjs`.
- Auth Google/Creator approval source và tests; Community service/concurrency tests; Technology feed/retention/cache source/tests.
- Web `app/actions/auth.ts`, `app/support/page.tsx`, `app/dashboard/support/page.tsx`, `components/shared/notification-bell.tsx`, `components/learning/lesson-reading.tsx`, Creator apply/profile, Dashboard/catalog/discovery components.
- `services/learning-service/test/assessment/assessment-attempt.service.test.ts` chứa RED regression mới. Pending owner: assessment DTO/controller/service; Web assessment action/panel.
- `tests/e2e/pre-m6-{product-journey,demo-consumption,learning-path-data}.spec.ts`. Working tree có nhiều thay đổi/evidence lịch sử trước task; không blanket restore/delete.

## Exact resume step

1. Đọc checkpoint này và source/test đang partial; không audit hoặc lập plan lại. Chạy focused population helper regression bằng `pnpm.cmd --filter @lms/course-service exec vitest run test/scripts/pre-m6-learning-path-population.test.ts`, sửa script còn dở, rồi guarded dry-run `pnpm.cmd exec tsx scripts/seed/pre-m6-learning-paths.ts` trước owner apply. Không seed/reset.
2. Sửa Assessment publish exact expected revision và Admin Support stale acknowledgement; kiểm main Support/Notification fixes. Sửa Admin return intent vừa FAIL, regression hẹp.
3. Publish Java Foundation + 10 catalog paths qua draft → distinct Admin technical review → publish; verify readback/idempotent IDs/pins. Chạy Learning Path data journey và integrated acceptance.
4. Dừng normal watch trước build trên Windows để tránh dist lock/runtime taskkill, build/check rồi restart normal runtime. Final independent review/history-qualified verification/secret scan/cleanup an toàn sau đó. Google vẫn deferred theo PO; không tự mở stage hoặc commit.

**STOP: không có work item nào tiếp tục sau checkpoint này.**
