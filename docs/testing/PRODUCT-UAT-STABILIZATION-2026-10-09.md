# NexEdu Product UAT & Stabilization sau M6 — 09/10/2026

Development UAT qua Playwright MCP trên Web → Kong → owner services và Neon development hiện có. Kế thừa [M6 register §8](../../tasks/audits/next-stage/M6-product-optimization-register.md), không audit lại codebase, thêm feature hoặc test inventory. GPT-6 Luna xhigh thực hiện các sửa lỗi và review độc lập; Main kiểm chứng browser và regression.

## FIXED

- **Activity khó hiểu:** lượt tự luyện hiển thị opaque Unit key; trạng thái PERSONALIZED chưa có nhãn. Nay dùng tên nội dung theo đúng packVersionId + unitId và “Mẫu gốc chỉ là tham chiếu”. Giữ SELF_REPORTED/affectsMastery:false; không đổi thành mastery hay điểm chính thức.
- **Mất nơi xuất phát khi mở Creator Content:** từ lộ trình riêng/Dashboard, tài nguyên mở đúng version nhưng thiếu đường quay lại. Nay giữ resource/version/anchor và returnTo tương ứng `/learning-packs` hoặc `/dashboard?resume=goal`. Whitelist cùng origin vẫn áp dụng; parser resourceKey công khai khớp schema Course owner.
- **Recovery của tài nguyên khóa:** reason đã biết hiển thị tiếng Anh khó hành động. Nay hiển thị hướng dẫn tiếng Việt về ghi danh đúng version/còn hiệu lực; reason chưa biết giữ nguyên để tránh suy diễn nguyên nhân.
- **Preflight bản nháp thiếu video:** API hoàn thành request với success:true, ready:false nhưng UI báo “Course publish preflight completed”. Nay ưu tiên blockers và hướng dẫn chọn đúng một video chính; giữ dữ liệu bản nháp và không publish. Transcript blocker đã biết cũng có hướng xử lý cụ thể.

## VERIFIED

| Vai trò/hành trình thực hiện qua MCP | Kết quả thực tế |
| --- | --- |
| Guest → Knowledge → Learning Path → login | Mở Java Unit với giải thích, ví dụ, nguồn và 5 câu luyện; login giữ catalogVersion/mode/topic/origin. |
| Learner → lộ trình riêng → học/tự luyện → Progress | Lưu/reload tên, thứ tự khối và Creator attachment; 5 câu luyện đúng cập nhật 0/4 → 1/4, chuyển bài tiếp theo. Activity dùng tên bài và phân biệt tiến trình tự luyện với mastery. Không tràn ngang ở 390px. |
| Learner → Creator Free v2 | Ghi danh qua UI, video tải/phát thực tế, completion 1/1 sau khi nút mở; PDF tải thành công. Trong lộ trình hiện “Mở tài nguyên” và mở được lesson đúng exact v2. AVAILABLE chỉ mô tả availability; quyền truy cập còn phụ thuộc entitlement. |
| Creator resource → quay lại | Browser xác nhận round trip từ editor về `/learning-packs`, từ Dashboard về `/dashboard?resume=goal`; lesson giữ resourceKey và creatorVersionId. |
| Learner → Creator Paid | Lưu được tài nguyên đang LOCKED; reason tiếng Việt, public Course focus đúng tài nguyên/version và quay lại được. Orders của scenario = 0. |
| Creator → bản nháp → reload → preflight | Fields lưu/reload đúng, mobile không tràn ngang. Thiếu video hiển thị blocker có thể xử lý, owner readback vẫn DRAFT, publishedVersionId:null. Không upload/publish nội dung mới. |
| Admin → catalog/foundation/course operations | Đọc current/retired versions và lịch sử; draft hide yêu cầu reason, hủy dialog an toàn. Không thực hiện editorial/moderation write trong vòng này. |

Review độc lập không còn finding chặn trong các delta. Giữ nguyên thay đổi đã có và các chỉnh sửa đồng thời ở home/navbar/foundation; không tính chúng là bản sửa của phiên UAT.

Checks: return-intent **70/70 PASS**; shared types build, Web `tsc --noEmit`, ESLint các file Activity/preflight/helper và diff-check PASS. Regression authoring A09/A19 **1 PASS** (14,7s), gồm draft/Paid persistence, blocked preflight và Axe/mobile. Regression “saved learning path survives” **1 PASS** (2,0 phút), gồm reload/history/resume, hai tab và CAS, remove/re-add, privacy/current-account guard, Axe/mobile và Creator resource focus/return. Hai lượt trước dừng tại assertions cũ về opaque Unit key và href thiếu returnTo; đã cập nhật assertions trong case hiện có, không bỏ invariant. Các E2E chạy với `E2E_SKIP_SEED=true`, không reset corpus.

Scoped editor ESLint vẫn có 6 errors/2 warnings đã tồn tại, ngoài delta; không claim toàn repo lint sạch.

## Cần PO đánh giá / giới hạn

- PO tự trải nghiệm để đánh giá độ dễ hiểu của nội dung/lộ trình và usefulness. Đây là **technical/development evidence**; human learning effectiveness, workload/SLA và WTP vẫn **HUMAN VALIDATION PENDING**.
- M6-6 frozen 50/200-item performance gate vẫn **NOT RUN** với corpus 21 selectable exact Units; acceptance M6 vẫn PARTIAL. Không tạo corpus giả hoặc hạ threshold.
- Không mở rộng fresh acceptance sang toàn bộ Admin editorial lifecycle, real provider checkout/refund/payout hoặc generative AI. Giữ các giới hạn SAFE-OFF và tồn đọng M6 register.
- Không có thay đổi sản phẩm/kiến trúc lớn cần PO quyết định trong các bản sửa này. M6 không đóng, M7 không mở; không commit.

## Cleanup

Task-only unpublished Course đã xóa qua owner API. Scenario learner, 1 plan, 5 practice attempts, 1 enrollment/progress, 9 journey events và 2 outbox rows đã dọn; canonical identities và fixture có sẵn được giữ. Hash verification sau cleanup: **12 nhóm original hashes preserved** (Course 52/124/54/120/294; Learning 29/33/8/12/5/2; Payment 14).

Browser đã đóng. Đã dừng 7 process runtime phiên UAT cùng Web child theo exact PID/start time; ports 3000–3006 và credential helper port 43127 đã giải phóng. Kafka/Kong chạy trước phiên vẫn healthy. Đã xóa task temporary scripts/logs/history snapshot, PDF download và browser/regression artifacts xác định của phiên; giữ artifact cũ. Hash verification sau regression cuối vẫn PASS toàn bộ 12 nhóm. Source fixes và report còn trong working tree, không commit.
