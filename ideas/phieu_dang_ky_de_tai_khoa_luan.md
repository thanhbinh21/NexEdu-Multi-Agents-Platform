# THÔNG TIN ĐĂNG KÝ ĐỀ TÀI KHÓA LUẬN

## Sinh viên 1

**Họ và tên:** [ĐIỀN HỌ VÀ TÊN SINH VIÊN 1]

**Mã sinh viên:** [ĐIỀN MÃ SINH VIÊN 1]

## Sinh viên 2

**Họ và tên:** [ĐIỀN HỌ VÀ TÊN SINH VIÊN 2]

**Mã sinh viên:** [ĐIỀN MÃ SINH VIÊN 2]

## Tên đề tài

**Thiết kế và đánh giá hệ Multi-Agent có cổng bằng chứng cho phục hồi có kiểm soát các sự cố nghiệp vụ phát sinh từ assessment trên LMS microservices**

## Mô tả sơ lược về nội dung

Đề tài nghiên cứu và xây dựng một lớp bảo đảm thông minh cho hệ thống LMS theo kiến trúc microservices. Hệ thống tập trung giải quyết các sự cố bắt nguồn từ hoạt động assessment nhưng có thể ảnh hưởng trực tiếp đến quyền lợi và quá trình học tập của sinh viên, chẳng hạn như câu hỏi sai hoặc mơ hồ, kết quả quiz không nhất quán, bài làm đã được ghi nhận nhưng điểm hoặc tiến độ chưa được cập nhật, sinh viên đã đủ điều kiện nhưng chưa được cấp chứng chỉ, hoặc sự kiện nghiệp vụ bị lỗi trong quá trình xử lý bất đồng bộ giữa các service.

Hệ thống có khả năng theo dõi vòng đời assessment, phát hiện dấu hiệu bất thường, thu thập bằng chứng từ các service liên quan như course, quiz, enrollment, learning progress và certificate, xác định nguyên nhân và phạm vi sinh viên bị ảnh hưởng, sau đó đề xuất phương án xử lý phù hợp. Các phương án có thể bao gồm khóa tạm thời câu hỏi lỗi, đánh giá lại kết quả, khôi phục sự kiện thất bại, cập nhật tiến độ hoặc chuyển trường hợp có rủi ro cao cho giảng viên và quản trị viên phê duyệt. Mọi thao tác ảnh hưởng đến điểm số, tiến độ hoặc chứng chỉ đều phải đi qua cơ chế kiểm soát quyền hạn, phê duyệt của con người và kiểm chứng trạng thái cuối cùng.

Để thực hiện quá trình trên, đề tài xây dựng bốn Agent có trách nhiệm rõ ràng:

- **Assessment Assurance Agent:** phân tích mục tiêu học tập, nội dung khóa học và các ràng buộc của bài đánh giá; hỗ trợ xây dựng, kiểm tra và cải thiện assessment.

- **Quality Challenger Agent:** phản biện độc lập chất lượng câu hỏi, phát hiện nội dung sai, mơ hồ, trùng lặp, lệch mục tiêu học tập hoặc có nhiều đáp án hợp lý.

- **Technical Microservice Incident Agent (Incident Investigator):** đóng vai trò hỗ trợ kỹ thuật cho hệ thống microservices; thu thập và phân tích log, event, retry, DLQ và trạng thái nghiệp vụ từ các service liên quan, lập và kiểm tra các giả thuyết nguyên nhân, đồng thời xác định sinh viên, bài làm, điểm số, tiến độ và chứng chỉ bị ảnh hưởng.

- **Recovery Planner Agent:** lập và so sánh các phương án khắc phục, đánh giá rủi ro, tạo đề xuất hành động có cấu trúc, yêu cầu phê duyệt khi cần và theo dõi kết quả phục hồi.

Các Agent phối hợp thông qua một Agent Orchestrator, sử dụng bộ nhớ trạng thái, RAG, Tool Calling và các API nội bộ để thực hiện quá trình lập kế hoạch, thu thập bằng chứng, ra quyết định và điều chỉnh kế hoạch khi xuất hiện thông tin mới. Agent không được truy cập trực tiếp cơ sở dữ liệu của service khác hoặc tự do thay đổi dữ liệu nghiệp vụ. Những chức năng xác định như chấm điểm, kiểm tra quyền, tính toán phạm vi ảnh hưởng, idempotency và giao dịch vẫn được thực hiện bằng code và rule engine thông thường.

Điểm trọng tâm của đề tài không phải xây dựng chatbot hay chỉ sử dụng LLM để hỏi đáp. Giá trị của Multi-Agent nằm ở khả năng phối hợp nhiều vai trò có quyền hạn khác nhau để xử lý các tình huống không có quy trình cố định: hiểu bằng chứng mang tính ngữ nghĩa, lựa chọn công cụ cần sử dụng, lập nhiều giả thuyết, đánh giá phương án phục hồi, yêu cầu con người phê duyệt và xác minh rằng trạng thái nghiệp vụ của hệ thống đã thực sự được khôi phục chính xác. Kết quả nghiên cứu hướng đến nâng cao độ tin cậy của assessment, giảm thời gian điều tra sự cố và bảo vệ quyền lợi của sinh viên trong hệ thống LMS phân tán.
