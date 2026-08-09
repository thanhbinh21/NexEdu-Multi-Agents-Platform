# Đề án Nghiên cứu & Kiến trúc Khái niệm: Hệ thống Học tập Thích ứng (Adaptive Learning Platform) trên NexEdu

> **Vai trò:** Product Owner & Lead Architect  
> **Phạm vi:** Tài liệu chốt định hướng đề tài khóa luận tốt nghiệp  
> **Mục tiêu:** Mô tả ý tưởng cốt lõi, giải pháp kiến trúc khái niệm, và định hướng nghiên cứu phát triển lâu dài.

---

## 1. Giới thiệu Đề tài & Ý tưởng cốt lõi

### 1.1. Tên đề tài gợi ý
**"Nghiên cứu và xây dựng hệ thống gợi ý lộ trình học tập thích ứng dựa trên kiến trúc Microservices và Multi-Agent."**

### 1.2. Vấn đề cần giải quyết (Problem Statement)
Các hệ thống quản lý học tập (LMS) truyền thống thường cung cấp lộ trình học tuyến tính (tất cả học viên học cùng một trình tự bài học). Điều này dẫn đến hai hạn chế lớn:
*   **Học viên thiếu kiến thức nền tảng** bị ngợp khi tiếp cận bài học nâng cao, dẫn đến chán nản và bỏ học giữa chừng.
*   **Học viên đã có nền tảng** phải học lại những nội dung đã biết, gây lãng phí thời gian và giảm trải nghiệm học tập.

### 1.3. Ý tưởng giải pháp (The Core Idea)
Xây dựng một **Lớp ra quyết định thông minh (Decision Layer)** tích hợp vào nền tảng LMS NexEdu hiện tại. Lớp này hoạt động như một gia sư cá nhân hóa:
1.  **Chẩn đoán năng lực liên tục (Continuous Diagnosis):** Đánh giá mức độ thành thạo từng kỹ năng cụ thể của học viên thông qua kết quả làm bài tập trắc nghiệm và tiến trình học.
2.  **Lập lộ trình động (Dynamic Planning):** Đề xuất danh sách các bài học/khóa học tối ưu tiếp theo, sắp xếp theo thứ tự ưu tiên hợp lý dựa trên mục tiêu học tập, năng lực hiện tại và các ràng buộc cá nhân (thời gian, tài chính, quyền sở hữu khóa học).
3.  **Vòng lặp phản hồi khép kín (Feedback Loop):** Hệ thống chẩn đoán và lập lộ trình tương tác liên tục. Mỗi khi học viên có hành động mới (hoàn thành bài học, trả lời câu hỏi), trạng thái năng lực được cập nhật và lộ trình học tập được tinh chỉnh tương ứng.

---

## 2. Kiến trúc Khái niệm (Conceptual Architecture)

Để đảm bảo hệ thống dễ dàng mở rộng và không bị phụ thuộc vào các dịch vụ LMS truyền thống, hệ thống được thiết kế theo mô hình **Orchestrator & Specialized Agents (Đại lý chuyên biệt)**.

```
                  ┌────────────────────────────────────────┐
                  │          LMS Core Services             │
                  │  (Course, Learning, Payment, Auth)     │
                  └──────────────────┬─────────────────────┘
                                     │ (REST API / Kafka Events)
                                     ▼
                  ┌────────────────────────────────────────┐
                  │          Adaptive Orchestrator         │
                  │  - Quản lý giao tiếp & tích hợp        │
                  │  - Điều phối luồng dữ liệu             │
                  │  - Quản lý trạng thái học tập          │
                  └───────────┬────────────────────┬───────┘
                              │                    │
          (REST API - Sync)   ▼                    ▼   (REST API - Sync)
                ┌───────────────────┐        ┌───────────────────┐
                │  Diagnosis Agent  │        │   Planner Agent   │
                │  - Chẩn đoán      │        │   - Lập lộ trình  │
                │  - Ước lượng      │        │   - Tối ưu hóa    │
                │    mastery state  │        │     các ràng buộc │
                └───────────────────┘        └───────────────────┘
```

### 2.1. Các thành phần chính và vai trò
*   **LMS Core Services (Hệ thống LMS hiện có):** Cung cấp dữ liệu thô về thông tin khóa học, lịch sử bài học và các câu trả lời trắc nghiệm của học viên.
*   **Adaptive Orchestrator (Bộ điều phối thích ứng):**
    *   Là cổng vào (Gateway) duy nhất của Decision Layer.
    *   Lắng nghe các sự kiện từ LMS (ví dụ: học viên hoàn thành bài học, nộp bài kiểm tra).
    *   Điều phối luồng dữ liệu giữa các Agent: lấy trạng thái năng lực hiện tại gửi cho Agent Chẩn đoán, nhận kết quả chẩn đoán rồi chuyển tiếp cho Agent Lập lộ trình.
    *   Lưu trữ kết quả lộ trình học tập cuối cùng để trả về cho người dùng.
*   **Diagnosis Agent (Đại lý Chẩn đoán - Python/FastAPI):**
    *   Nhận lịch sử làm bài kiểm tra của học viên đối với các kỹ năng.
    *   Áp dụng các mô hình xác suất thống kê để tính toán ra xác suất thành thạo (Mastery Probability) của học viên trên từng kỹ năng.
*   **Planner Agent (Đại lý Lập lộ trình - Python/FastAPI):**
    *   Nhận bản đồ năng lực hiện tại của học viên, mục tiêu đầu ra (Target Skills) và cấu trúc cây kỹ năng (Skill Graph).
    *   Tính toán thứ tự học các kỹ năng phù hợp (tuân thủ ràng buộc tiên quyết - Prerequisites).
    *   Lựa chọn các học liệu/khóa học phù hợp nhất từ kho tài nguyên dựa trên tiêu chí tối ưu (chất lượng học liệu, giá cả, trạng thái sở hữu).

---

## 3. Không gian Tri thức & Ngân hàng Đánh giá

Hệ thống hoạt động dựa trên hai tập dữ liệu nền tảng mang tính khái niệm:

### 3.1. Đồ thị Kỹ năng (Skill Graph)
Là một đồ thị có hướng không chu trình (DAG - Directed Acyclic Graph), định nghĩa mối liên hệ giữa các khái niệm kiến thức trong hệ thống.
*   **Node (Kỹ năng):** Các kỹ năng học viên cần đạt được (ví dụ: `OOP Basics`, `SQL Joins`, `REST API Design`).
*   **Edge (Mối quan hệ tiên quyết):** Mối quan hệ chỉ ra kỹ năng nào là tiền đề của kỹ năng nào (ví dụ: học viên phải hiểu `OOP Basics` trước khi học `Design Patterns`).
*   **Ánh xạ học liệu (Course-Skill Mapping):** Mỗi khóa học hoặc bài học trong LMS sẽ được ánh xạ xem nó truyền tải những kỹ năng nào trong Skill Graph với trọng số cụ thể.

### 3.2. Ngân hàng câu hỏi đánh giá (Item Bank)
Tập hợp các câu hỏi trắc nghiệm khách quan được chuẩn hóa và phân loại rõ ràng theo từng kỹ năng trong đồ thị.
*   Mỗi câu hỏi được gắn tag cụ thể với một kỹ năng duy nhất.
*   Mỗi câu hỏi đi kèm mức độ khó ước lượng ban đầu.
*   Hệ thống sẽ thu thập dữ liệu lịch sử làm bài của toàn bộ người học để tự động hiệu chỉnh độ khó và độ phân hóa của câu hỏi theo thời gian, giúp việc chẩn đoán ngày càng chính xác.

---

## 4. Nguyên lý Vòng lặp Phản hồi Khép kín (Feedback Loop)

Điểm đặc biệt của kiến trúc Multi-Agent này là sự tương tác hai chiều liên tục để tự hiệu chỉnh lộ trình học:

```
 Học viên làm bài / Học bài mới  ──>  Orchestrator nhận sự kiện
             ▲                                     │
             │                                     ▼
 Lộ trình học tập mới cập nhật        Diagnosis Agent chẩn đoán năng lực
             │                                     │
             │                                     ▼
             └───────────────────────  Planner Agent tính toán lại lộ trình
```

*   **Bước 1 - Lắng nghe chủ động:** Khi học viên hoàn thành một bài học hoặc nộp một bài kiểm tra ngắn, LMS gửi dữ liệu hành vi về Orchestrator.
*   **Bước 2 - Tái chẩn đoán (Re-diagnosis):** Orchestrator gọi Diagnosis Agent để cập nhật chỉ số năng lực của học viên đối với các kỹ năng liên quan.
*   **Bước 3 - Kiểm tra ngưỡng tái lập lịch (Re-planning Check):** Orchestrator kiểm tra xem năng lực của học viên có thay đổi lớn vượt qua một ngưỡng nhất định hay không (ví dụ: từ mức yếu lên mức trung bình, hoặc phát hiện bị hổng kiến thức nghiêm trọng). Nếu có, hệ thống sẽ kích hoạt luồng lập lại lộ trình.
*   **Bước 4 - Tinh chỉnh lộ trình (Re-planning):** Planner Agent tính toán lại chuỗi bài học tiếp theo dựa trên bản đồ năng lực mới cập nhật, giúp lộ trình luôn bám sát tốc độ tiếp thu thực tế của học viên.

---

## 5. Đánh giá tính linh hoạt và Khả năng mở rộng (Future Extensibility)

Để giải quyết lo ngại về việc hệ thống bị "cứng" hoặc khó phát triển về sau, kiến trúc khái niệm này được thiết kế với các đặc tính linh hoạt cao:

### 5.1. Dễ dàng thay thế thuật toán bên trong Agent
Mỗi Agent hoạt động độc lập và chỉ giao tiếp qua API. Điều này cho phép bạn thay đổi thuật toán cốt lõi bên trong Agent mà không làm ảnh hưởng đến phần còn lại của hệ thống:
*   **Với Diagnosis Agent:** Giai đoạn đầu có thể sử dụng mô hình xác suất đơn giản như BKT (Bayesian Knowledge Tracing). Về sau, dễ dàng nâng cấp lên IRT (Item Response Theory - Lý thuyết ứng đáp câu hỏi) hoặc DKT (Deep Knowledge Tracing - sử dụng mạng Neural tuần hoàn LSTM/Transformer) để chẩn đoán đa kỹ năng đồng thời.
*   **Với Planner Agent:** Ban đầu có thể dùng thuật toán Heuristic/Greedy kết hợp sắp xếp topo đơn giản để tìm lộ trình. Sau này có thể thay thế bằng các bộ giải CSP chuyên dụng (Constraint Satisfaction Problem), thuật toán di truyền (Genetic Algorithm), hoặc Học tăng cường (Reinforcement Learning) để tối ưu hóa lộ trình với nhiều ràng buộc phức tạp hơn.

### 5.2. Tính độc lập của lớp lưu trữ tri thức (Database-free for Agents)
Các Agent là **Stateless**. Chúng nhận dữ liệu đầu vào qua tham số API, xử lý thuật toán và trả về kết quả ngay lập tức. Toàn bộ phần dữ liệu trạng thái được Orchestrator quản lý và lưu trữ.
*   Điều này giúp các Agent cực kỳ nhẹ, dễ dàng scale (chạy nhiều bản sao song song) khi số lượng học viên tăng đột biến.
*   Cấu trúc Skill Graph có thể được lưu trữ dạng bảng quan hệ thông thường trong SQL ở giai đoạn nghiên cứu, và dễ dàng chuyển dịch sang Graph Database (như Neo4j) khi quy mô đồ thị lên tới hàng ngàn kỹ năng mà không cần sửa code logic của Agent.

### 5.3. Khả năng tích hợp mở rộng
Decision Layer không can thiệp trực tiếp vào cơ sở dữ liệu hay nghiệp vụ bán hàng/đào tạo của LMS. Nó chỉ đóng vai trò là một dịch vụ tư vấn (Recommendation Service). Nếu sau này bạn phát triển thêm các dịch vụ khác như chat hỗ trợ học tập (AI Mentor) hay gợi ý nhóm học tập (Study Group Recommendation), các dịch vụ này chỉ cần gọi API của Orchestrator để lấy thông tin năng lực hiện tại của học viên để cá nhân hóa tính năng của họ.

---

## 6. Kế hoạch Nghiên cứu & Thực nghiệm khóa luận

Đề tài khóa luận sẽ được triển khai theo các giai đoạn nghiên cứu khoa học rõ ràng:

### Giai đoạn 1: Xây dựng Đồ thị Kỹ năng mẫu và Ngân hàng Câu hỏi
*   Lựa chọn một lĩnh vực đào tạo cụ thể làm ngữ liệu thử nghiệm (ví dụ: *Lập trình Backend Web* hoặc *Lập trình Hướng đối tượng*).
*   Thiết lập Skill Graph mẫu bao gồm các nút kỹ năng và mối quan hệ tiên quyết.
*   Xây dựng bộ câu hỏi đánh giá mẫu tương ứng để làm dữ liệu kiểm thử cho thuật toán.

### Giai đoạn 2: Thiết kế và Phát triển các Module cốt lõi
*   Xây dựng Orchestrator đóng vai trò đầu mối điều phối.
*   Hiện thực hóa mô hình chẩn đoán năng lực (Diagnosis Component) dựa trên lý thuyết chẩn đoán nhận thức.
*   Hiện thực hóa mô hình lập lộ trình (Planning Component) giải quyết bài toán sắp xếp thứ tự học liệu tối ưu dưới các điều kiện ràng buộc.

### Giai đoạn 3: Thực nghiệm và Đánh giá (Evaluation)
Đánh giá tính hiệu quả của giải pháp thông qua hai phương pháp:
1.  **Đánh giá mô phỏng (Offline Replay Simulation):** Sử dụng các tập dữ liệu giả lập (synthetic data) hành vi học tập của học viên để kiểm tra độ chính xác của thuật toán chẩn đoán và tính hợp lệ (không vi phạm ràng buộc tiên quyết) của lộ trình học tập được gợi ý.
2.  **Đánh giá thực tế (User Study - Khảo sát người dùng):** Cho một nhóm học viên trải nghiệm hệ thống và đánh giá mức độ hài lòng về tính cá nhân hóa của lộ trình học tập được gợi ý so với lộ trình tuyến tính truyền thống.
