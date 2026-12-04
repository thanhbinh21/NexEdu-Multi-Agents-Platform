# UC-001 — Use case tổng quan NexEdu

Ngày đối chiếu: 04/12/2026. Hình tổng quan cho báo cáo đồ án, bố cục dọc, chức năng oval, nền trắng và nét đen theo ảnh tham khảo của người dùng. Bản sửa theo yêu cầu mới chỉ còn Learner, Admin và Creator, các nhóm chức năng bố trí quanh trục Đăng nhập. Nội dung trong ảnh mẫu chỉ là tham khảo hình thức, không phải yêu cầu chức năng NexEdu.

Nguồn chính có thể chỉnh sửa: [nexedu-usecase.drawio](nexedu-usecase.drawio). [SVG](nexedu-usecase.svg) và [PNG](nexedu-usecase.png) được sinh từ cùng nguồn hình. `build.py` tái tạo bố cục theo các nhóm vai trò, ghi draw.io rồi đọc lại XML để xuất SVG. Nếu chỉnh tay draw.io, không chạy lại builder trước khi đưa thay đổi về builder. Không gửi nội dung dự án tới renderer công khai.

## Phạm vi và ký hiệu

35 use case, ba tác nhân: Learner (Người học), Admin (Quản trị viên), Creator (Người tạo nội dung). Actor Khách và các use case riêng đăng ký/khôi phục mật khẩu được bỏ khỏi phạm vi hình theo yêu cầu tập trung ba vai trò; chức năng ứng dụng không bị thay đổi. Đây là mô hình tổng quan do người soạn tổng hợp từ source hiện tại; không phải danh sách đầy đủ endpoint, trạng thái, hay tuyên bố tất cả tính năng đã nghiệm thu runtime. Các chức năng cùng nhóm được gộp để đọc được trên một trang.

- Cả ba actor có liên kết tương tác trực tiếp tới Đăng nhập ở giữa hình. Trục xác thực gồm Xác thực danh tính → Đăng nhập → Kiểm tra phiên và quyền truy cập, với chiều mũi tên theo bảng bên dưới. Khám phá nội dung công khai không include kiểm tra phiên.
- 27 use case nghiệp vụ được bảo vệ include Kiểm tra phiên và quyền truy cập: đây là phần kiểm tra quyền truy cập luôn thực hiện, không có nghĩa luôn hiển thị lại form đăng nhập. Phiên hợp lệ được tái sử dụng; từ chối khi thiếu quyền. Chỉ khi không có phiên hợp lệ và người dùng tiếp tục thao tác qua giao diện, Đăng nhập mới mở rộng hành vi kiểm tra phiên. Đây là cách mô hình hóa hành trình nghiệp vụ tổng hợp, không tuyên bố mọi HTTP API tự mở form đăng nhập.
- Các nhóm tác nhân mô tả vai trò trong từng tương tác; không diễn đạt rằng Creator hoặc Admin bị cấm dùng chức năng công khai/học tập khi có quyền tương ứng. Hồ sơ/tài khoản là năng lực chung, chỉ nối với Người học để giảm đường chéo.
- `Mua nội dung / lộ trình Creator` include `Thanh toán`, áp dụng mua nội dung có giá và chưa sở hữu; quyền sẵn có và nội dung miễn phí không phát sinh thanh toán mới.
- `Tạo roadmap từ đề xuất AI` extend `Trao đổi với trợ lý học tập AI` khi người học yêu cầu tạo lộ trình; include `Xác nhận đề xuất trước khi lưu`. Mũi tên extend hướng tới use case cơ sở; include hướng tới chức năng bắt buộc.
- Research Advisor là năng lực riêng với trợ lý học tập; không mô hình hóa Multi-Agent như một tính năng mới. Không đưa AI trả lời Q&A bài học đã bị loại khỏi scope trở lại sơ đồ.
- Không biểu diễn các hệ thống ngoài (Google, cổng thanh toán, nhà cung cấp AI), logout, mọi chức năng lịch sử hoặc các luồng ngoại lệ trong hình tổng quan này. Có thể tách thành hình chi tiết theo phân hệ khi cần.

## Quan hệ include / extend

| Nguồn → đích (chiều mũi tên) | Quan hệ | Ý nghĩa / điều kiện |
| --- | --- | --- |
| 27 chức năng cần bảo vệ → Kiểm tra phiên và quyền truy cập | include | Luôn kiểm tra phiên và quyền tương ứng; không áp dụng cho khám phá công khai |
| Đăng nhập → Xác thực danh tính | include | Mọi đăng nhập thành công phải xác thực danh tính; bao quát email và OAuth ở mức tổng quan |
| Đăng nhập → Kiểm tra phiên và quyền truy cập | extend | Extension point: yêu cầu xác thực; chỉ khi chưa có phiên hợp lệ, không áp dụng cho lỗi thiếu quyền dù đã đăng nhập |
| Mua nội dung / lộ trình Creator → Thanh toán | include | Chỉ mô hình hóa giao dịch mua có giá, chưa sở hữu; đăng ký miễn phí là use case khác |
| Tạo roadmap từ đề xuất AI → Trao đổi với trợ lý học tập AI | extend | Extension point: yêu cầu tạo roadmap; hội thoại bình thường không bắt buộc tạo roadmap |
| Tạo roadmap từ đề xuất AI → Xác nhận đề xuất trước khi lưu | include | Tạo roadmap theo đề xuất phải nhận xác nhận của Learner trước khi ghi |
| Tải báo cáo nghiên cứu → Nghiên cứu công nghệ với Research Advisor | extend | Extension point: báo cáo đã sẵn sàng; người học tùy chọn tải về sau khi báo cáo sẵn sàng |

Tổng cộng 30 include, 3 extend và 31 association. Include trỏ từ use case cơ sở tới hành vi được dùng bắt buộc; extend trỏ từ hành vi mở rộng tới use case cơ sở. Không dùng include để chỉ thứ tự trước/sau, không phân loại thêm/sửa/xóa thành extend một cách mặc định. Hình tổng quan không tách toàn bộ CRUD thành oval riêng.

## Đối chiếu nguồn

| Nhóm | Nguồn hiện hành |
| --- | --- |
| Hướng sản phẩm roadmap-centric; core miễn phí, Creator Content, Path | `docs/roadmap/MASTER-PRODUCT-PLAN.md`, phần 1 và 3 |
| Xác thực, đăng ký, khôi phục | `apps/web-client/src/app/(auth)/{login,register,forgot-password,reset-password}/page.tsx` |
| Phiên, quyền, đăng nhập khi thiếu phiên | `apps/web-client/src/lib/auth/server-session.ts`, `apps/web-client/src/app/actions/auth.ts`, `apps/web-client/src/components/auth/LoginForm.tsx`, `apps/web-client/src/app/(creator)/creator/(workspace)/layout.tsx`; identity qua Kong và owner authorization theo `AGENT-POLICY.md` |
| Roadmap công khai | `apps/web-client/src/app/(public)/roadmaps/[slug]/page.tsx`, `apps/web-client/src/components/roadmap/roadmap-journey.tsx` |
| Tiến độ và My Roadmap | `apps/web-client/src/app/(learning)/my-roadmaps/`, `apps/web-client/src/app/(learning)/dashboard/(study)/roadmaps/` |
| Học nội dung, thực hành, Q&A | `services/learning-service/src/modules/learning/learning.controller.ts`, các route `api/learn/:courseId`, `api/lessons/:lessonId/progress`, `api/creator/qa-templates`; `apps/web-client/src/components/learning/lesson/qa-panel.tsx` |
| Mua nội dung và Path, đơn hàng, doanh thu, đối soát | `services/payment-service/src/order/order.controller.ts`, `services/payment-service/src/earnings/earnings.controller.ts` |
| Creator | `apps/web-client/src/app/(creator)/creator/(workspace)/studio/`, các nhóm `(content)` và `(operations)` |
| Admin | `apps/web-client/src/app/(admin)/admin/`, các nhóm `(people)`, `(content)`, `(finance)`, `(operations)` |
| Trợ lý AI và xác nhận Owner | `apps/web-client/src/app/(learning)/my-roadmaps/operator/page.tsx`, `docs/ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md`, `docs/ai-agent/AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md`, checkpoint mới nhất §24 |
| Research Advisor | `apps/web-client/src/app/(learning)/research/page.tsx`, `apps/web-client/src/components/research/deep-research-workspace.tsx` |
| Tải báo cáo tùy chọn khi sẵn sàng | `apps/web-client/src/components/research/floating-research-indicator.tsx` |

## Kiểm chứng hình

XML được kiểm tra bằng `drawio-skill/scripts/validate.py --score`: không lỗi cú pháp/cấu trúc và không warning. Đã rà lại ba actor, số lượng quan hệ, chiều ba extend và include không có chu trình; xem PNG để kiểm tra chữ, font, nhãn và đường nối. Validator chỉ kiểm tra hình học các edge có waypoint; kết quả không thay kiểm tra trực quan hay kiểm tra UML ngữ nghĩa. Các đường nét đứt giao nhau trong vùng hội tụ không biểu diễn liên kết tại giao điểm. Máy không có draw.io CLI; PNG được render local từ SVG đọc từ XML bằng Chromium hiện có, không phải native export của draw.io. Browser MCP đang bị phiên khác chiếm dụng nên chỉ bước render ảnh tài liệu dùng Chromium riêng; không khởi động hệ thống ứng dụng hoặc môi trường Development khác. Không chạy test ứng dụng, gọi provider hoặc thay dữ liệu để tạo hình. Chưa chèn vào Google Docs: `LOCAL_ONLY`.
