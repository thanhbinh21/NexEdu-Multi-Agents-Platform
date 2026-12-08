# UC-001 — Use case tổng quan NexEdu

Cập nhật trực tiếp ngày 07/12/2026 vào [tệp Drive hiện hành](https://app.diagrams.net/#G1GvbEY5UyUwE5PAU69g71ntMLhD827U6R) theo yêu cầu người dùng. Nguồn local: nexedu-usecase.drawio; PNG/SVG xuất native từ nguồn này. Chưa chèn hoặc sửa Google Docs.

## Mô hình hiện hành

Giữ 40 ID UC gốc, chuẩn hóa tên bằng động từ và bổ sung các hành vi liên quan: tổng 53 use case. Bảy vai trò: Khách, Người dùng có tài khoản (trừu tượng), Learner, Creator, Admin, Google, SePay. Chỉ giữ một hình actor Người dùng có tài khoản, gộp hai hình lặp và chuyển các association về actor này. Learner/Creator/Admin và Google còn tham chiếu cùng vai trò ở các khu vực; data-actor xác định vai trò, không phải vai trò mới.

Learner/Creator/Admin khái quát hóa về Người dùng có tài khoản; chỉ kế thừa năng lực tài khoản chung. Không suy kế thừa quyền nghiệp vụ giữa ba vai trò. Theo yêu cầu mới nhất của người dùng, đã khôi phục 35 include tới Đăng nhập. Hiện có 53 association, 3 generalization, 43 include, 5 extend (104 quan hệ). Đăng nhập kiểm tra/tái sử dụng phiên hợp lệ và chỉ yêu cầu đăng nhập khi chưa có phiên. Giữ nguyên các quan hệ nghiệp vụ và 53 use case.

Include: Đăng nhập → Xác thực danh tính; Liên kết Google → Xác thực danh tính Google; Áp dụng đề xuất AI → Xác nhận đề xuất; hai luồng xuất bản → Kiểm tra điều kiện xuất bản; Mua lộ trình trả phí → Tạo đơn hàng và Thanh toán; Yêu cầu nghiên cứu từ hội thoại → Nghiên cứu công nghệ.

Extend: Áp dụng đề xuất → Trao đổi AI khi chọn áp dụng; Yêu cầu nghiên cứu → Trao đổi AI khi có yêu cầu; Tải báo cáo → Nghiên cứu khi báo cáo sẵn sàng; Trả lời bằng mẫu → Trả lời câu hỏi khi chọn mẫu; Báo cáo FAQ → Xem FAQ khi chọn báo cáo. Điều kiện nằm trên hình và data-condition.

Tách Làm/nộp bài đánh giá và Xem chứng nhận; bổ sung Nộp bài thực hành/xem phản hồi và Creator kiểm tra/phản hồi. Không nối giả include giữa các lượt tương tác bất đồng bộ.

## Nguồn và kiểm chứng

report-usecases.json và web-usecases.json là snapshot đối chiếu trước lần sửa, không phải bộ sinh hình hiện hành. Quy tắc Content/Path, FAQ và thực hành theo docs/roadmap/MASTER-PRODUCT-PLAN.md. Hành vi bài nộp theo services/learning-service/src/modules/learning/creator-practice-submission/creator-practice-submission.controller.ts; quyền Creator theo services/auth-service/src/auth/creator-access.service.ts. Hình không thay thế nghiệm thu runtime.

Validator: 0 lỗi cấu trúc, 0 chồng hình, 0 đường xuyên hình; còn 31 cảnh báo đường giao nhau. Giao điểm không biểu thị nối nghiệp vụ. Đã xem ảnh native và sửa nhãn/đường dài; không tuyên bố đọc được toàn hình khi thu nhỏ trên A4.

Drive được đọc lại sau cập nhật: nội dung giống chính xác nguồn local, SHA256 00c9405493b9a4c99b90c1a203c7e4014612074c16a6426752460d48b24aa7ab. Giữ cùng ID/tên/vị trí/chia sẻ, không thay code sản phẩm hoặc DB.

build.py chỉ xuất PNG/SVG từ nguồn hiện hành, không dựng lại mô hình cũ. Chạy: python -X utf8 docs/report/figures/UC-001-nexedu-overview/build.py "C:/path/to/draw.io.exe". Khi không truyền tham số, dùng portable renderer hiện có trong TEMP của tác vụ sơ đồ lớp.
