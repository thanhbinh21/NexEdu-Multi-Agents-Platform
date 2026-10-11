# Checklist tự test M1–M5 trên development runtime

Scope: chỉ chức năng đã implemented/accepted trong M1–M5. Đây là hướng dẫn tự test, không phải ghi nhận các bước dưới đây vừa được chạy lại. M6/M7 chưa mở. Không thử production hoặc chuyển tiền thật. Dùng `http://localhost:3000`, backend qua Kong `http://localhost:8000`.

Guest không đăng nhập. Learner, Creator, Admin dùng reusable development identities trong root ENV: `E2E_STUDENT_FREE_EMAIL`, `E2E_INSTRUCTOR_EMAIL`, `E2E_ADMIN_EMAIL`; mật khẩu lấy tại `E2E_PASSWORD`, không chép vào tài liệu/log. Creator cũng có đường vào học. Tạo nội dung thử riêng; không withdraw/sửa Foundation đã accepted. Với test cần dữ liệu lịch sử, dùng dữ liệu development đã có, không reset account để tạo demo.

Ưu tiên chạy journey M2 → M3 → M4 → M5. M1 kiểm product entry/promise và các flow LMS kế thừa. Mọi self-check, đọc bài, completion hoặc purchase đều không tự tạo mastery/VERIFIED.

## M1 — Entry và nền LMS đã accepted

- [ ] **Guest:** Home → `/learning-packs` → Pack → Unit. Đọc được nội dung miễn phí trước đăng nhập/mua Course; thấy prerequisite và phạm vi hỗ trợ.
- [ ] **Guest / Learner:** Nhập nhu cầu ngoài phạm vi supported. Hệ thống giữ intent/nói giới hạn; không biến mục tiêu thành coverage hay chứng nhận năng lực.
- [ ] **Guest:** Catalog `/courses` → Course detail. Phân biệt free/paid, outcome, điều kiện và phần hỗ trợ; không có promise job-ready/mastery vô căn cứ.
- [ ] **Learner:** Enroll Course free → lesson → lưu progress → reload/resume đúng bài. Dùng Course free development; không checkout trả tiền.
- [ ] **Learner:** Với Course/evidence đủ điều kiện đã có, làm assessment theo owner policy → xem completion/certificate → trang verify certificate. Completion/certificate không là mastery; không cần tạo giao dịch mới.
- [ ] **Guest / Learner / Creator:** Mở Community và Technology. Discussion/Tech News là reference/exploration optional; không thay Goal next action, grading hoặc knowledge state.
- [ ] **Guest:** Mở route protected → login/denial. **Learner:** không dùng được trang Admin/Creator mutation chỉ nhờ đổi URL.

## M2 — Foundation free O1–O4 v6

Pack: `/learning-packs/GOAL_PUBLIC_WEB_API_FOUNDATION`. Supported outcomes là đọc HTTP exchange, success/empty/error UI states, request race, bounded cancel/retry/reconciliation.

- [ ] **Guest:** Đọc O1, self-check sai → lời giải → đúng. Không cần account/paywall, không tạo learning evidence riêng tư.
- [ ] **Guest / Learner:** O2 kiểm success, empty, invalid JSON/schema và error; O3 chạy ví dụ race A/B và thấy kết quả cũ bị bỏ; O4 đọc rollback/unknown/idempotency/Retry-After và stop conditions.
- [ ] **Learner:** Lưu self-practice ở O1–O4 → reload thấy history đúng Unit/version/user. Kết quả là SELF_REPORTED, không mastery/VERIFIED.
- [ ] **Guest / Learner:** Mở nguồn tham khảo, attribution và prerequisite/bridge. Không coi reference link là AI processing grant hoặc independent review.
- [ ] **Admin:** Trên Pack thử riêng, tạo/sửa draft → review đúng revision → publish. Sửa sau review phải review lại; publish unreviewed/stale bị từ chối.
- [ ] **Admin + Learner:** Trên Pack thử, correction tạo version mới; learner pin/history cũ giữ nguyên. Withdraw hiển thị notice/replacement hợp lệ, không old body; restore tạo draft cần review. Admin export/recovery có sẵn.

## M3 — Goal, continuation, identity và recovery

- [ ] **Guest → Learner:** Explore Foundation → login/save nhu cầu → chọn supported scope. Không bắt mua Course hoặc khai Goal mới được đọc bài.
- [ ] **Learner:** Dashboard hiển thị một next action chính, lý do và đúng Unit/version; mở bài và quay lại đúng nhu cầu. Self-practice cập nhật continuation nhưng không tự nâng mastery.
- [ ] **Learner:** Đổi/archive Goal → xem history → trở lại. Pin, attempts và evidence cũ còn; không tự ghép evidence từ concept label tương tự.
- [ ] **Learner:** Xem resource alternatives: exact version, free/paid/access và unavailable rõ. Khác version cần lựa chọn rõ; Course mapping thiếu/version sai không được quảng bá là grounded.
- [ ] **Learner:** Báo lỗi/mất quyền từ đúng learning context → `/support`; **Admin:** xem facts/reply → **Learner:** đọc resolution và quay về đúng nội dung. Không raw override quyền học.
- [ ] **Learner + Admin:** Trên development account/scenario riêng, restriction/recovery giữ pin/history; resource/private media mất quyền phải bị chặn khi đọc, restore theo owner recovery mới cho đọc lại. Không dùng account chính để test destructive restriction.
- [ ] **Learner → Creator + Admin:** `/creator/apply` → reject/resubmit hoặc approve. Giữ cùng user ID, học/history/access; Creator vào lại learning workspace được. Không tạo account thứ hai để có Creator capability.
- [ ] **Learner:** Notification/notice dẫn đúng destination hoặc canonical fallback. Khi service unavailable, UI báo lỗi/retry, không giả empty/completed hoặc mời mua lại quyền đã có.

## M4 — Creator public contribution và additive technical flow

- [ ] **Creator:** `/instructor/learning-packs` → tạo public contribution không cần Course → điền authorship/rights/source, nội dung và lifecycle metadata; save/reload đúng draft.
- [ ] **Creator + Admin:** Review đúng content/revision và relation với Foundation. Publish qua owner command riêng; chưa review/stale revision/thiếu quyền bị từ chối.
- [ ] **Guest / Learner:** Đọc contribution đã publish, provenance và giới hạn. Contribution không có Foundation practice authority; từ exact reviewed relation quay lại đúng need/version.
- [ ] **Creator + Admin:** Trên contribution thử, correction/publish giữ version cũ; withdraw hiện notice không body; restore thành draft, không tự giữ review cũ. Mất response/reload phải phục hồi command đúng, không nhân đôi publish.
- [ ] **Guest / Learner:** Báo lỗi contribution → **Admin:** case/support disposition → quay về đúng context. Lỗi transport giữ input để retry.
- [ ] **Learner + Creator:** Trên Course/project development có quyền reviewer, submit → NEEDS_REVISION → attempt mới → APPROVED → Q&A/answer. **Admin:** không thể grade thay Creator reviewer; attempt cũ giữ history; approval này không tự tạo mastery.
- [ ] **Creator + Admin:** Trên scenario account riêng, revoke Creator credential chặn contribution writes nhưng giữ lawful owned read và independent learning; account recovery không mất history.
- [ ] **Learner / Creator / Admin:** Pending order/earnings/recovery reads vẫn có. Development checkout/refund confirm/payout bị tắt; không QR/CTA mời chuyển tiền. Chỉ kiểm trạng thái OFF, không thực hiện tiền thật.

## M5 — Deterministic search và AI SAFE-OFF

- [ ] **Guest / Learner / Creator:** /search?q=HTTP → Course/Unit/Pack/eligible Creator; thử alias, filter, pagination và empty result; exact version link đúng.
- [ ] **Creator:** /instructor/learning-packs → draft Unit → hỗ trợ AI đang tắt, không có generate CTA; manual editor save/reload hoạt động. Publish qua owner command riêng và review M4.
- [ ] **Admin:** /admin/learning-foundation → draft Unit thử → review field baseline với rights/processing confirmations. Excerpt processing review chỉ có owner API POST /course/api/admin/goal-pack-versions/:versionId/units/:unitId/ai-source-review. Không bật lại AI.
- [ ] **Learner:** Exact Unit hiển thị AI chưa khả dụng; đọc bài, nguồn, self-check hoạt động. Assistance trả DISABLED/READ_UNIT, attemptCount0 kể cả bật nhầm flag.
- [ ] **Creator / Learner:** Không auto Apply/Publish hoặc tạo grading/mastery/evidence từ AI; manual authoring/reading tiếp tục hoạt động.

Không nằm trong checklist: semantic/vector search; private Admin AI; learner generative Q&A đang REJECT; paid service/capacity expansion, real settlement/refund/payout, human effectiveness/WTP study, Agent, M6/M7. Historical provider/evaluation failures không được gọi PASS. Production AI chưa qualified; human validation vẫn PENDING.
