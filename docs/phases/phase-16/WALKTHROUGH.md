# Phase 16 — Walkthrough thực tế

## 1. Chuẩn bị canonical data

Curator publish goal pack `Backend retry, idempotency and error reasoning` version 4 trên access container miễn phí. Learning seed upsert ba practical tasks và ba delayed-recall items cho các learner đã có enrollment. Seed không ghi projection, mastery hay achievement.

Các stable keys dùng trong pack:

- `RETRY_MENTAL_MODEL` / `RETRY_CLASSIFICATION_Q1`
- `IDEMPOTENCY_BOUNDARY` / `IDEMPOTENCY_BOUNDARY_Q1`
- `ERROR_REASONING` / `ERROR_VERIFICATION_Q1`

Mỗi lần chạy seed đều resolve published version và fail closed khi thiếu reference; không chọn course/unit đầu tiên theo thứ tự database.

## 2. Learner journey

Learner đăng nhập qua Web, chọn active pack v4 và nhận path gồm ba unit. Mỗi unit mở trực tiếp qua Course Service và entitlement thật; course completion không được dùng để hoàn tất goal.

Knowledge check trả kết quả do Learning Service chấm ở server. Khi learner gửi practical answer, submission xuất hiện trong queue của Creator reviewer. Review được lưu theo rubric snapshot và learner thấy trạng thái phản hồi sau khi client refresh canonical journey/knowledge state.

Delayed retrieval dùng item đã đến `dueAt`. Queue không đưa item Phase 7 cũ vào active pack; sau khi learner trả lời, item đó biến mất khỏi queue và next action chuyển sang delayed item canonical tiếp theo. `expectedAnswer` không xuất hiện trong public response.

## 3. Creator/Admin journey

Admin duyệt hồ sơ Creator lần đầu. Creator pending chỉ tạo/sửa draft. Creator approved mở Studio, chọn goal pack/unit từ definition selector, lưu draft và dùng `Lưu và publish`; publish không tạo hàng đợi Admin duyệt course/opportunity.

Browser evidence đã publish một opportunity có nguồn AWS Builders’ Library, mapping tới unit retry của pack v4. Public Technology page hiển thị opportunity, nguồn và link học phần. Credibility chỉ thể hiện hồ sơ Creator đã được duyệt và proof do Creator cung cấp; không biến thành bảo chứng cho mọi nội dung.

## 4. Các điểm còn mở của final acceptance

Chưa chạy đủ các scenario UI về network recovery, revoked access/content version change, cross-owner isolation, correction conflict, keyboard/200% zoom và axe/manual focus. Vì vậy walkthrough chứng minh vertical slices, không phải tuyên bố Phase 16 đã đóng.

## 7. R2/R4 implementation slice

R2 now includes a deterministic retry reasoning lab on the retry/idempotency/error-reasoning units. The lab renders a request timeline and side-effect count from a pure shared policy; it does not submit an attempt, change progress, or grant evidence.

R4 adds an idempotent development seed for three additional packs: authentication/session boundaries, SQL query reasoning, and frontend asynchronous recovery. The seed resolves the published free access course by stable slug, pins every unit to one published course version, writes versioned source references, and fails closed when the access container is missing. It creates draft versions only; Creator/Admin publish validation remains the only publication path. The first Neon run created three packs with three units each, and the second run returned `EXISTS` for all three, proving no duplicate creation.

These results establish implementation and seed repeatability only. They do not close Creator publication, authenticated browser acceptance, cross-owner isolation, or Phase 16 final acceptance.

## 5. Handoff

Sau khi R6 có đủ artifact và không còn defect chặn core journey, Phase 17 mới định nghĩa measurement/export. Formative usability (`17-U`) vẫn tách khỏi effectiveness study; AI/Agent chưa thuộc flow này.

## 6. R0/R1 correction slice

R0 tạo task registry và scenario baseline tại [TASKS](./TASKS.md), đồng thời chốt Phase 19 ở mức engineering evaluation trên fixture development. R1 đã sửa target resolution để một next action `PRACTICAL_SUBMISSION` tìm đúng task chứa submission đó; UI giữ submission tương ứng khi learner cần chỉnh sửa.

Learning Foundation Panel hiện hiển thị lỗi tải và nút thử lại, giữ nội dung khi mutation lỗi, luôn giải phóng trạng thái submitting/reviewing trong `finally`, rồi tải lại journey và knowledge state sau mutation thành công. Learning Service tách liveness khỏi readiness: `readyz` kiểm tra Neon và trả 503 khi database chưa sẵn sàng.

Slice này chưa đóng R1. Cần browser evidence cho mutation thật, retry cùng logical identity, stale goal context và recovery trước khi mở R2.
