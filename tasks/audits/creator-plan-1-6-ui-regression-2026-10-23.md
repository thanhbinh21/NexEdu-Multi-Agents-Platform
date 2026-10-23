# Creator Plans 1–6 — kiểm thử development ngày 2026-10-23

Phạm vi: các hành trình quan trọng trên Web → Kong → owner services, tài khoản và nội dung development riêng. Không dùng kết quả này để đóng toàn bộ Plan 3, mở phase khác hoặc xác nhận chất lượng nội dung của người thật.

## Chạy lại

```powershell
pnpm test:creator:ui
```

Suite nằm tại `tests/e2e/playwright.creator.config.ts`: 14 tests trong 12 spec files, một worker, không lưu trace/video/screenshot/error-context sau run. Global setup chỉ xác minh development targets, không reseed database. Dùng các biến identity development hiện có; không đưa credential vào source/report. Cần Web 3000, Auth 3001, Course 3002, Payment 3003, Media 3004, Notification 3005, Learning 3006, Kong/Redis/Kafka và database development sẵn sàng. Notification chỉ cần in-app; lượt này tắt SMTP trong process.

Lượt mặc định yêu cầu metadata assistance `disabled`. Bài AI mock chạy thêm cùng spec với `E2E_CREATOR_METADATA_MODE=mock`, server Course ở mode `mock`, flag true, NODE_ENV development. Chỉ đổi environment của process để chạy phase này; không có provider adapter/call. Kết thúc phải khôi phục disabled rồi kiểm lại bài off. Không chạy hai Playwright invocations đồng thời hoặc build package dùng chung giữa browser journeys: Gateway có budget hữu hạn và watcher có thể restart service. Test tôn trọng 429/reset, không nới rate limit.

## Kết quả theo phạm vi

| Plan | Phần đã chạy | Kết quả |
|---|---|---|
| 1 | Từ Home tới đăng ký Creator riêng; hồ sơ/minh chứng; Admin reject → sửa/gửi lại → approve; role vẫn CREATOR, pending không tạo draft | PASS, 2 browser tests |
| 2 | Status/Studio entry; account/credential gating; navigation canonical Creator, tách Skill/Course; ownership giữa hai Creator ACTIVE | PASS trong application/isolation journeys; credential thu hồi kiểm thêm ở AI |
| 3 — nội dung | UI tạo/publish Skill, Course, Course ghép Skill; bài văn bản, promise, outcome mapping, public catalog và mobile | PASS, public-catalog journey |
| 3 — media | Upload thumbnail/video thật, MIME sai, hủy chooser, upload lỗi/retry; transcript thiếu/PENDING chặn publish; transcript duyệt, ghép snapshot Skill; enrolled playback/seek/206/VTT | PASS, video journey với 4 dạng SINGLE_VIDEO/SKILL/COURSE/COMPOSED_COURSE |
| 3 — bản nháp | Lưu/tải lại/autosave, phục hồi bản local, bảo toàn promise/policy/assessment draft; stale write 409 | PASS, authoring-draft journey |
| 3 — curriculum/assessment | Sắp xếp chương/bài học, xóa lesson draft; UI lưu/publish assessment riêng, Course vẫn draft và public 404 | PASS sau sửa literal reorder routes |
| 3 — lộ trình | 2 chặng/4 mục gồm Skill, Course, canonical Item và HTTPS ngoài; lưu/reload, transport error/retry, CAS conflict/so sánh/nạp server; independent Admin review, Creator publish, public/mobile/archive; referenced CourseVersion không đổi | PASS, full-path journey; basic-path journey cũng PASS |
| 3 — phiên bản/giá | Giá draft chưa đổi public offer; nội dung draft chưa đổi learner pin; UI assessment/policy/publish V2; học viên cũ giữ V1, learner mới chưa mua bị chặn | PASS; enroll trả phí chưa mua trả 402, đọc nội dung chưa enrolled trả 403; alias Instructor giữ step khi redirect |
| 4 | Learner hỏi bằng UI; notification/deep-link inbox; Creator trả lời bằng UI; FAQ tạo/sửa, stale conflict giữ input, pin; learner report → Admin hide → learner không thấy | PASS, qa-faq journey trên Q&A INCLUDED của version đã enrolled |
| 5 | Earnings mới = 0, lỗi mạng/retry; payout UI/API off; learner bị chặn earnings; checkout trả phí off, không tạo order | PASS, revenue-safety journey; không gọi provider hoặc chuyển tiền |
| 6 | Off vẫn manual authoring, generate disabled/503, proposal count/revision không đổi | PASS, metadata disabled journey, đã kiểm lại sau phase mock và Web build |
| 6 mock | Proposal/diff, unchecked defaults, cancel, atomic selected-field Apply, exact replay, changed-key selection conflict, stale/reject, network retry, allowlist/owner/credential | PASS, metadata mock journey; provider calls/tokens/cost đều 0 |

Các resource đầu vào cho full-path và V1 cho version-access được tạo/publish qua owner APIs làm setup; việc authoring/recovery/review/publish lộ trình và thay đổi/publish V2 đi qua UI. Curriculum reorder/delete kiểm qua API thật; assessment đi qua UI. Video containers/chapter/lesson ban đầu dùng owner setup, thao tác upload/transcript bằng UI, phát bằng browser. Nội dung đầy đủ cho technical readiness là fixture ngắn; không phải khóa học đã được chuyên gia thẩm định.

## Lỗi tìm được và xử lý

1. **Quyền Creator chưa được đổi đồng bộ:** decorator `@Roles('instructor', 'admin')` còn tồn tại trong Course/category/chapter/lesson/profile và Media/upload, trong khi RoleGuard đã dùng CREATOR. Sửa decorator thành creator, giữ nguyên tên API/storage lịch sử. Regression đọc metadata của production controllers và chạy RoleGuard thật; không chỉ mock role string.
2. **Reorder chương/lesson trả 404:** literal `/reorder` khai báo sau `/:chapterId` hoặc `/:lessonId`, nên bị coi là ID. Chuyển nguyên handler reorder lên trước route parameter, giữ validator, ownership, lock/revision và transaction. Browser/API regression đã tái hiện RED trước sửa và PASS sau restart bản build mới.
3. **E2E dùng URL/chính sách/fixture cũ:** cập nhật đường dẫn Creator, các selector bị lẫn public cards/label động, current DTO fields và account riêng. Thêm các spec và helper bounded scenarios; Q&A trả lời qua UI thay vì dùng API thay thao tác đó.
4. **Runtime development gián đoạn:** Auth pooler mất kết nối và Nest watch restart khi build package chung gây 502. Dùng wrapper development database đã có để xác minh/direct endpoint, chuyển owner processes sang entry `start` thông thường cho lượt kiểm tra ổn định. Không sửa DB targets, không tạo stack mới. `@lms/types` dist đã cũ được build lại để return-intent dùng đúng canonical route. 429 khi dồn request được xử lý bằng budget/reset trong test; không nới Gateway.
5. **Reorder lesson chưa bind Chapter với Course được khóa:** negative regression thực tế cho thấy dùng Course A với Chapter của Course B vẫn trả 200 và tăng nhầm revision A. Thêm lookup Chapter thuộc đúng Course trong transaction trước khi update lesson; sai cặp trả 404 và rollback, không đổi revision/order của Course nào. Bài regression thật đã PASS sau fix; cũng kiểm stale reorder trả 409, revision không tăng.

## Kiểm tra kỹ thuật đã chạy

- Web: 60 files / **209 tests PASS**.
- Payment: 19 files / **176 tests PASS**, synthetic/mocked financial logic; không phải settlement thật.
- Learning focused Q&A/FAQ, assessment HTTP, Creator resource access: 4 files / **47 tests PASS**.
- Auth focused Admin/Auth và Creator application: 2 files / **31 PASS**, cùng application suite **30 PASS** ở lượt riêng.
- Media upload: **36 tests PASS**.
- Course: guard/publish **32 PASS**; metadata contract/service + draft revision/preflight **28 PASS**; lượt cuối chapter eligibility/revision/guard/playback **33 PASS**. Các nhóm Course có overlap, không cộng thành số test độc lập.
- Builds: Types, Course, Media, Web PASS. Web build còn log dynamic-server usage cho `/admin/roadmaps` khi prerender, sau đó hoàn tất exit 0; đây là warning có từ baseline, không phải build failure.
- Playwright MCP: UI Skill form native validation và mobile overflow; Q&A error/retry thực tế trở lại danh sách Course/empty state đúng; không ghi đè dữ liệu tài khoản hiện hữu.

## Giới hạn còn mở

- Plan 3 vẫn **TECHNICAL ACCEPTANCE PARTIAL**: suite chọn các hành trình quan trọng, không chứng minh toàn bộ acceptance matrix, historical buyer recovery/H1, mọi premium/multi-path/unavailable case, full keyboard/assistive-technology matrix hay mọi combination media/assessment.
- Plan 4 chưa được coi là bao phủ mọi biến thể policy theo giá/version/revocation chỉ từ một INCLUDED journey. Numerical earnings/refund/payout ledger trong lượt này có unit/contract evidence; browser mới kiểm zero earnings và safe-off, không dựng giao dịch tiền để làm đẹp dashboard.
- P6.3 provider evaluation/API calls chưa được authorize; không bật adapter cũ, không đo chất lượng gợi ý/time saved. **HUMAN VALIDATION PENDING** cho usefulness, creator experience, learning effectiveness, workload/SLA và WTP.
- Task fixtures được archive/suspend qua owner APIs; version/enrollment/command receipts và media đã bind có thể được giữ theo owner retention policy. Không bypass retention, hard-delete lịch sử hoặc xóa dữ liệu cũ. Recovery riêng cho các run bị gián đoạn đã đối chiếu **40 identity fixture**, archive thêm **4 Course** và suspend thêm **2 identity ACTIVE** còn sót; chỉ nhận prefix task + thời gian tạo + owner ID khớp, không đụng account cũ. Các lượt thành công tự cleanup trong finally.
- Không commit/push/deploy. Working tree trước task có nhiều thay đổi Plan 5/6 và role migration; được bảo toàn.

## Disposition cuối

**14 kịch bản mặc định đều có lượt PASS; cùng spec metadata có thêm 1 lượt mock PASS.** Kết quả được chạy theo các nhóm hẹp và rerun phần từng lỗi; không claim một invocation full suite 15/15 liên tục. Các failed/interrupted runs trước đó được dùng để tìm lỗi và không tính là PASS. Lượt cuối off + version-access **2/2 PASS (59.4s)**; mock **1 PASS** trong nhóm mock + version-access trước đó; sau fix ownership reorder, focused browser **1/1 PASS (16.8s)**. Course build cuối PASS; Web build PASS trước lượt off/version-access cuối.

Không còn lỗi tái hiện trong các hành trình đã liệt kê sau sửa. Những acceptance chưa có đủ bằng chứng vẫn giữ ở mục giới hạn; Plan 3 không chuyển thành COMPLETE. Course runtime kết thúc với flag false, mode disabled; transcript provider disabled, Payment vẫn safe-off, Notification SMTP off. Development services/Web được để chạy để tiếp tục dùng; không để lại provider mode mock.

Read-only cleanup audit cuối: **46 identity fixture đã kiểm tra, 0 ACTIVE; 0 Course fixture chưa archive** trong các prefix/owner của task. Không còn `error-context.md` trong test-results. `git diff --check` pass; working tree vẫn dirty (202 status entries, gồm cả thay đổi có sẵn), không commit/push hoặc reset dữ liệu.

File chính: `tests/e2e/playwright.creator.config.ts`, helper `tests/e2e/helpers/creator-scenario.ts`, các spec mới `creator-path-full-ui`, `creator-metadata-assistance`, `creator-revenue-safety`, `creator-version-access`; cập nhật các spec application, authoring, isolation, curriculum/assessment, catalog, video, Q&A/FAQ và basic path. Source fixes ở Course/category/chapter/lesson/profile và Media/upload role decorators; Chapter/Lesson literal route order và Lesson reorder Course–Chapter validation. Guard regression ở `services/course-service/test/course/creator-authoring-role-guard.test.ts`, Media upload regression trong test controller hiện hữu.
