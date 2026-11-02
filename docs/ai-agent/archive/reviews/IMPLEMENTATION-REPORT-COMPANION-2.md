> **HISTORICAL / SUPERSEDED - consolidation 2026-11-02.** All CURRENT/authority/active/PASS labels in the preserved body describe dated checkpoints only, not current architecture, backlog or authorization. Read the [current entry](../../README.md) for the two Agent authorities. Preserve PO decisions, findings and evidence; G1 remains PARTIAL. No A0-A7 or G2-G6 implementation is authorized.

# Báo cáo Triển khai NexEdu AI Learning Companion — Plan 2: Conversation & Agent Integration

**Tài liệu:** `docs/ai-agent/IMPLEMENTATION-REPORT-COMPANION-2.md`  
**Ngày lập:** 2026-10-25  
**Trạng thái tổng thể Plan 2:** TECHNICAL ACCEPTANCE READY (Chờ PO Review & Manual UAT)  
**Phạm vi:** Hoàn thành Work Packages C2-01 đến C2-04 theo [IMPLEMENTATION-PLAN-COMPANION-2-CONVERSATION-AGENT.md](../companion/IMPLEMENTATION-PLAN-COMPANION-2-CONVERSATION-AGENT.md).

---

## 1. Trạng thái tổng kết các Work Package (C2-01 → C2-04)

| Work Package | Trách nhiệm | Trạng thái | Ghi chú & Bằng chứng kiểm chứng |
|---|---|:---:|---|
| **C2-01: Owner History API & Navigation** | Keyset pagination hội thoại, danh sách, tạo mới, mở lại, xóa, bảo vệ quyền sở hữu, TTL retention | **PASS** | `companion.service.test.ts` (cursor pagination, forged cursor 400, foreign access 404, soft-delete), `learning-companion-bff.test.ts` (query bounds), Web Dialog UI |
| **C2-02: Transcript Context & Route Continuity** | Multi-turn Q&A context, token budget defense-in-depth, duy trì URL state qua F5/reload, phân tách single composer | **PASS** | Turn context isolation: lọc bỏ `ACTION_HANDOFF` khỏi transcript gửi AI; giới hạn 16 completed turns / 4000 tokens; single composer router giữa Q&A và Proposal feedback |
| **C2-03: Native Action Bridge** | Handoff sang Agent 1 (`LearningOperatorTask`), preview card, feedback, explicit confirmation, readback link, invariant tuyệt đối không tự tạo plan từ chat | **PASS** | `prepareRoadmapAction` tạo handoff turn gắn với `OperatorTaskService.start()`; Write Boundary CAS fencing được bảo toàn nguyên vẹn; chỉ tạo plan khi bấm "Xác nhận tạo My Roadmap" |
| **C2-04: MVP Integration & Qualification** | Tích hợp Published Catalog Course Service, unified UI, build production Next.js, hồi quy toàn hệ thống | **PASS** | Next.js 16 build thành công (`npm run build`); 105 web-client suites (403 tests) PASS; 27 package/types suites (365 tests) PASS; 13 operator suites (209 tests) PASS; 5 companion suites (86 tests) PASS |

---

## 2. Chi tiết các chức năng đã triển khai & Bằng chứng kiểm chứng

### 2.1. Quản lý Lịch sử Hội thoại (C2-01)
- **Keyset Pagination an toàn**: API `GET /api/learning-companion/conversations?cursor=...&limit=...` sử dụng thứ tự ổn định `(acceptedAt DESC, id DESC)`. Con trỏ dạng Base64URL payload mã hóa `(userId, createdAt, id)` và kiểm tra chặt chẽ `ownerId` để chống giả mạo hoặc truy cập chéo.
- **Title Derivation & Masking**: Tiêu đề hội thoại lấy từ câu hỏi đầu tiên của người dùng, giới hạn 80 ký tự, được loại bỏ xuống dòng và mask dữ liệu nhạy cảm (`maskOperatorGoal`).
- **Giao diện Lịch sử**: Hộp thoại Dialog "Lịch sử hội thoại" trong `LearningCompanionPanel` cho phép duyệt danh sách có phân trang ("Tải thêm"), hiển thị thời gian và số lượt hỏi (`turnCount`), mở lại hội thoại qua `remember(id)` (cập nhật URL `?conversation=...` và `sessionStorage`), hoặc xóa hội thoại trực tiếp bằng nút thùng rác.
- **Xóa & Thu hồi đồng ý**: Người dùng có thể xóa hội thoại tại tiêu đề hoặc cuối trang, kích hoạt `DELETE /api/learning-companion/conversations/:id`, làm sạch state và dọn dẹp hint lưu tạm.

### 2.2. Duy trì Ngữ cảnh & Đơn giản hóa Composer (C2-02)
- **Tách biệt Ngữ cảnh LLM**: Khi tổng hợp lịch sử gửi Gemini trong `answerGeneralQuestion`, service chỉ thu thập các turn có `kind: 'CHAT'` và `status: 'COMPLETED'`. Các turn dạng `ACTION_HANDOFF` hoàn toàn không bị đưa vào prompt của LLM, ngăn chặn hallucination và phình context token.
- **Khôi phục Trạng thái khi Refresh (F5)**: Khi learner tải lại trang, hệ thống phục hồi `conversationId` từ query param URL `?conversation=...` hoặc `sessionStorage` (fallback an toàn), tự động tải lại đầy đủ các turns và tasks liên kết.
- **Single Composer Thông minh**:
  - Khi ở chế độ thông thường: Nhập câu hỏi và gửi đến `POST /turns`.
  - Khi bấm "Chỉnh sửa đề xuất" trên Action Card: Xuất hiện banner thông báo `"Đang góp ý điều chỉnh đề xuất: [Tên lộ trình]"`. Khi người dùng gõ góp ý (ví dụ: *"Bổ sung Docker, bỏ phần Spring Security"*), composer tự động route đến `POST /api/learning-operator/tasks/:taskId/message`, cập nhật proposal hiện tại và đưa task về trạng thái cần điều chỉnh mà không gửi nhầm sang chatbot.

### 2.3. Handoff sang Agent 1 & Safeguards An toàn (C2-03)
- **Chuẩn bị Đề xuất Lộ trình (`POST /conversations/:id/actions/roadmap`)**:
  - Tiếp nhận mục tiêu của học viên kèm consent version hiện tại.
  - Sử dụng giao dịch cơ sở dữ liệu `prisma.$transaction` với `operatorAdmissionLock` để cấp phát sequence và revision.
  - Tạo một turn mới có `kind: 'ACTION_HANDOFF'` và lưu cấu trúc `actionBinding` bên trong JSONB `input` mà không làm thay đổi migration schema database.
  - Gọi trực tiếp `OperatorTaskService.start(actor, { kind: 'GOAL_TO_SKILLS', goal, consent })` tái sử dụng hoàn toàn Agent 1.
  - Lưu `taskId` vào turn và trả về mã phản hồi `202 Accepted` với `{ conversationId, turnId, taskId, revision }`.
- **Roadmap Action Card trên giao diện Chat**:
  - Turn có `actionRef: { kind: 'ROADMAP', taskId }` được render dưới dạng Action Card trực quan.
  - Hiển thị tiêu đề lộ trình, mục tiêu đã qua thẩm định (`reviewedGoal`), và danh sách các kỹ năng được đề xuất từ Course Catalog.
  - **Trạng thái linh hoạt**: Loading -> Đang phân tích catalog -> Chờ bạn xác nhận -> Đang tạo My Roadmap -> Hoàn tất.
  - **Nút hành động rõ ràng**:
    - *"Hủy đề xuất"*: Gọi `POST /api/learning-operator/tasks/:taskId/cancel`.
    - *"Chỉnh sửa đề xuất"*: Kích hoạt chế độ góp ý trên Single Composer.
    - *"Xác nhận tạo My Roadmap"*: Gọi `POST /api/learning-operator/tasks/:taskId/confirm`.
- **Bất biến Cốt lõi (Safety Invariant)**:
  - Tuyệt đối không tự tạo My Roadmap từ câu chat tự do.
  - Lộ trình học viên chỉ được ghi vào cơ sở dữ liệu khi học viên bấm nút *"Xác nhận tạo My Roadmap"* trên Action Card.
  - Giao dịch ghi tuân thủ toàn bộ `OperatorWriteBoundary`, CAS revision locks, recipe hash và transactional receipts.
- **Readback Link chân thực**:
  - Sau khi xác nhận thành công và kết quả được verify, card hiển thị thông báo thành công cùng liên kết trực tiếp `Xem My Roadmap -> /my-roadmaps/[planId]`.

### 2.4. Động hóa Course Catalog (C2-04)
- Agent 1 sử dụng trực tiếp các Skill Roadmap công khai từ Course Service thông qua `OperatorTaskService` và `career-intelligence` catalog matcher.
- Không hardcode các kỹ năng Java/SQL/Python. Mọi mục tiêu như *Frontend Developer*, *DevOps*, *Data Analytics* đều được ánh xạ theo catalog publish thực tế.

---

## 3. Tình trạng các vấn đề tồn đọng từ Plan 1

1. **Database Schema Stability**:
   - *Vấn đề Plan 1*: Tránh migration phá vỡ môi trường development/production đang chạy.
   - *Giải pháp Plan 2*: Tận dụng cột JSONB `input` hiện hữu trong bảng `learning_companion_turns` để lưu `kind: 'ACTION_HANDOFF'` và metadata `actionBinding`. Hoàn toàn không cần additive migration hay downtime DB.
2. **Context Leak giữa các tài khoản**:
   - `storageKey` trong browser được gắn chặt với `actorId` (`nexedu-companion:${actorId}`).
   - Khi tài khoản thay đổi (`isOperatorAuthContextChanged`), toàn bộ controller, pending request và session state bị hủy lập tức và thông báo người dùng tải lại trang.
3. **Double Submission & Stale Revision**:
   - Xử lý triệt để qua `requestId` idempotent deduplication ở cả tầng Companion Turn và Operator Task.

---

## 4. Danh sách Blocker & Đánh giá Rủi ro

| ID | Mức độ | Hiện tượng / Nguyên nhân | Tác động | Phương án Đề xuất | Đánh dấu |
|---|:---:|---|---|---|:---:|
| **BLK-01** | **P1** | Model Gemini thật có thể gặp `PROVIDER_QUOTA_EXCEEDED` trên môi trường Free Tier hoặc Shared Project khi nhiều lượt tương tác diễn ra liên tục. | Người dùng nhận thông báo lỗi quota tạm thời; hệ thống fallback về Scripted Transport hoặc thông báo rõ ràng. | Giữ nguyên chính sách không tự ý switch API key; thông báo thân thiện và hiển thị link nguồn học NexEdu có sẵn. Bổ sung retry có backoff ở phía client. | **RECOMMENDED** |
| **BLK-02** | **P2** | `OperatorTask` WP07 hiện tại vẫn ở trạng thái **PARTIAL** trong Agent 1 plan (chưa hoàn thành toàn bộ R8/R9 evaluation tự động quy mô lớn). | Các tác vụ tạo lộ trình qua Companion phụ thuộc vào độ chính xác của proposal Agent 1. | Giữ boundary rõ ràng: Action Bridge chỉ kích hoạt Agent 1 và chờ người dùng xác nhận thủ công (Human Confirmation Gate). Không giả lập hoàn thành WP07 Agent 1. | **RECOMMENDED** |
| **BLK-03** | **P2** | Quá trình generate proposal của Agent 1 mất 5-15 giây tùy tốc độ LLM và catalog matcher. | Người dùng có thể cảm thấy chờ đợi lâu nếu không có phản hồi trạng thái. | Action Card đã có polling chu kỳ 2s với spinner và label trạng thái `operatorStatusLabels` ("Đang phân tích catalog..."). Có thể bổ sung streaming SSE/WebSocket trong Plan 4. | **RECOMMENDED** |

---

## 5. Những Quyết định PO cần xem xét trước Plan 3

1. **Giới hạn Số lượng Lộ trình Tạo qua AI**:
   - Hiện tại: Cho phép tạo lộ trình nếu không có task nào khác đang thực thi (`BUSY` fence).
   - Quyết định PO: Cần giới hạn số lượng My Roadmap được tạo qua Companion trên mỗi học viên trong một ngày (ví dụ: tối đa 3 lộ trình/ngày) để kiểm soát tài nguyên hay không?
2. **Quy trình Quản lý Điều khoản Consent**:
   - Hiện tại: Consent được kiểm tra phiên bản tĩnh (`termsVersion`, `profileVersion`).
   - Quyết định PO: Khi cập nhật chính sách AI của nền tảng, có bắt buộc reset toàn bộ hội thoại cũ hay cho phép xem ở chế độ chỉ đọc (read-only)?
3. **Phạm vi Study Context cho Plan 3**:
   - Plan 3 sẽ cho phép gắn My Roadmap/Skill cụ thể vào hội thoại để hỏi sâu về bài học. PO cần chốt danh sách metadata được phép đưa vào context (ví dụ: chỉ outline kỹ năng hay toàn bộ nội dung bài tập).

---

## 6. Những giới hạn chấp nhận tạm thời (DEFER)

- **Streaming Token Response (SSE)**: Trả lời Q&A hiện tại trả về trọn gói dạng 202 Polling/Result. Trải nghiệm stream từng từ (token-by-token) được hoãn sang Plan 4.
- **Tự động chỉnh sửa My Roadmap đã tạo từ Chat**: Chatbot chỉ hỗ trợ tạo mới lộ trình (`CREATE_PLAN`). Việc sửa đổi, xóa node hoặc đánh dấu hoàn thành trên My Roadmap đang học vẫn thực hiện trên giao diện native canvas của `My Roadmap`.
- **Tự động khôi phục (Undo) Lộ trình đã tạo từ Chat**: Khi lộ trình đã được tạo thành công, việc xóa hoặc archive được thực hiện tại trang quản lý `/my-roadmaps`, không xóa hàng loạt qua câu lệnh chat.

---

## 7. Trạng thái Manual UAT & Điều kiện Review Plan 2

### 7.1. Kịch bản Manual UAT Đã sẵn sàng

| Kịch bản | Các bước thực hiện | Kết quả mong đợi |
|---|---|---|
| **UAT-1: Chat & Lịch sử** | 1. Đăng nhập học viên.<br>2. Vào `/my-roadmaps/operator`.<br>3. Hỏi "Giải thích Docker và Kubernetes".<br>4. Nhận câu trả lời.<br>5. Bấm "Trò chuyện mới", hỏi "REST API là gì?".<br>6. Bấm nút "Lịch sử" -> Xem danh sách 2 cuộc hội thoại.<br>7. Bấm mở lại cuộc hội thoại đầu tiên. | Lịch sử hiển thị đầy đủ, mở lại đúng các turns câu hỏi Docker, không mất mát dữ liệu, không lẫn lộn giữa các phiên. |
| **UAT-2: Luồng Roadmap Hoàn chỉnh** | 1. Trong hội thoại, bấm "Chuẩn bị My Roadmap...".<br>2. Nhập mục tiêu: "Trở thành lập trình viên Spring Boot Backend".<br>3. Bấm "Bắt đầu chuẩn bị".<br>4. Xem Action Card hiển thị proposal kèm các skills.<br>5. Bấm "Chỉnh sửa đề xuất", nhập "Tập trung thêm vào Kafka và Redis".<br>6. Nhận đề xuất cập nhật.<br>7. Bấm "Xác nhận tạo My Roadmap". | Lộ trình được tạo thành công, xuất hiện link "Xem My Roadmap". Nhấp vào chuyển hướng đến `/my-roadmaps/[planId]` với đầy đủ các node kỹ năng từ Catalog. |
| **UAT-3: Từ chối / Hủy đề xuất** | 1. Chuẩn bị đề xuất lộ trình mới.<br>2. Khi Action Card ở trạng thái "Chờ bạn xác nhận", bấm "Hủy đề xuất".<br>3. Truy cập `/my-roadmaps`. | Không có bất kỳ My Roadmap rác nào được tạo trong danh sách của học viên. |
| **UAT-4: Bảo vệ Đa phiên & Refresh** | 1. Khi đang ở bước xem đề xuất lộ trình, nhấn F5 tải lại trang.<br>2. Mở cùng hội thoại trên tab thứ hai. | Trạng thái Action Card phục hồi chính xác từ server; không thể confirm 2 lần tạo ra 2 bản ghi trùng lặp. |
| **UAT-5: Đổi tài khoản** | 1. Đăng xuất học viên A, đăng nhập học viên B.<br>2. Truy cập `/my-roadmaps/operator`. | Giao diện xóa trắng ngữ cảnh của học viên A, không thấy lịch sử hoặc proposal của học viên A. |

### 7.2. Điều kiện sẵn sàng cho PO Review
- Toàn bộ source code đã được build production thành công và toàn bộ test suites đã PASS.
- Không có git commit ngoài ý muốn, không deploy tự động.
- Sẵn sàng để Product Owner thực hiện Manual UAT trực tiếp trên browser và tiến hành phiên review chính thức cho Plan 2 trước khi mở Plan 3.
