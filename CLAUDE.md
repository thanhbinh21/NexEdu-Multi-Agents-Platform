# Quy tắc Coding Agent NexEdu

Áp dụng policy chính thức tại `AGENTS.md`, mục **Global User-Facing Error & Information Disclosure Policy**, cho mọi implementation và review; không duy trì policy trùng lặp.

Bắt buộc đọc và tuân thủ `AGENTS.md` tại root repository trước khi thực hiện task. Các quy tắc về product authority, kiến trúc, development runtime, credentials, technical acceptance và human validation trong đó áp dụng đầy đủ cho Claude/Claude Code cùng mọi Subagent. Giữ các hướng dẫn và skill hiện có trong phạm vi task.

Bộ quy tắc chung dưới đây phải được giữ đồng bộ với phần cùng tên trong `AGENTS.md`.

## Repository Organization & Test Hygiene — Mandatory Agent Rules

Áp dụng bắt buộc cho tất cả Coding Agent, Main Agent và mọi Subagent, xuyên suốt NexEdu và không phụ thuộc loại task, khi tạo mới, chỉnh sửa, refactor hoặc kiểm thử source code.

### 1. Cấu trúc repository gọn gàng, có tổ chức

- Luôn tuân thủ cấu trúc và naming convention hiện có của NexEdu.
- Tổ chức source code theo domain, feature hoặc trách nhiệm rõ ràng; áp dụng nhất quán từ thư mục gốc đến các thư mục con.
- Không để hàng chục file hoặc folder không liên quan nằm ngang hàng nếu có thể gom nhóm hợp lý.
- Không tạo folder, abstraction, layer hoặc package mới khi chưa có nhu cầu thực tế.
- Ưu tiên sử dụng lại module, component, hook, utility và cấu trúc hiện có.
- Mỗi module cần có ownership rõ ràng; không trộn business logic, UI, infrastructure và test một cách tùy tiện.
- Với Next.js, giữ đúng App Router convention, Route Groups, URL, layout và authorization.
- Không refactor hàng loạt chỉ để thay đổi hình thức hoặc giảm số lượng folder.

**Mục tiêu:** Source code dễ tìm kiếm, dễ đọc, dễ bảo trì, ít phân tán và không over-engineering.

### 2. Test tối thiểu nhưng có giá trị

- Không tự động tạo test file cho mọi component, hook, helper hoặc thay đổi nhỏ.
- UI ưu tiên kiểm tra trực tiếp bằng browser và các test suite hiện có. Chỉ bổ sung automated tests cho hành vi quan trọng, regression có thật hoặc logic phức tạp.
- Service ưu tiên kiểm thử business rules, API contracts, authorization, data integrity và các luồng có rủi ro.
- Dataset ưu tiên kiểm chứng schema, consistency, invariants và những quy tắc dữ liệu quan trọng.
- Trước khi viết test mới, kiểm tra khả năng tái sử dụng hoặc mở rộng test hiện có.
- Không tạo nhiều test trùng lặp chỉ để tăng số lượng test hoặc coverage.
- Không viết test chỉ để chứng minh một implementation hiển nhiên.

**Nguyên tắc:** Test đủ để bảo vệ hành vi quan trọng, không biến test thành phần lớn hơn cả chức năng cần triển khai.

### 3. Quản lý test và cleanup

- Test phải nằm đúng phạm vi sở hữu: Web, Service, Package hoặc cross-system.
- Tuân thủ convention colocated test hoặc thư mục test hiện có; không phân tán tùy tiện.
- Phân biệt rõ persistent regression tests và temporary verification scripts.
- Sau khi hoàn tất công việc, dọn test tạm, script thử nghiệm, mock không sử dụng, screenshot, trace, report và artifact sinh ra trong quá trình kiểm thử.
- Rà soát test cũ; chỉ xóa khi đã lỗi thời, trùng lặp hoặc không còn giá trị, sau khi xác minh không làm mất regression coverage.
- Không xóa test còn giá trị chỉ vì đã PASS hoặc đã tồn tại lâu.
- Không tích lũy file test, fixture và artifact không còn owner hoặc mục đích rõ ràng.
- Không xóa evidence lịch sử, canonical data hoặc fixture còn được sử dụng.

### 4. Trách nhiệm của Agent

Trước khi tạo file mới, Agent phải xác định:

- Có module hoặc test hiện tại có thể tái sử dụng không?
- File nên thuộc domain hoặc thư mục nào?
- Có thực sự cần tạo folder hoặc test mới không?
- Sau khi hoàn thành, có file tạm, artifact hoặc code dư thừa cần cleanup không?

Ưu tiên thay đổi nhỏ, đúng ownership, có kiểm chứng và không ảnh hưởng các chức năng khác.

**Definition of Done:** Code được tổ chức đúng chỗ, không tạo cấu trúc thừa, test cần thiết PASS, không để lại file tạm hoặc artifact không cần thiết, không xóa nhầm test và evidence quan trọng.

Quy tắc này áp dụng cho Main Agent và mọi Subagent, không phụ thuộc vào loại task.
