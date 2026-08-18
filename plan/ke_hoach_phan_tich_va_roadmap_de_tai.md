# Kế hoạch phân tích và triển khai đề tài khóa luận

> **HISTORICAL 2026-08-19:** kế hoạch này được giữ làm tham khảo. Thesis re-evaluation và roadmap canonical nằm tại [`docs/discovery`](../docs/discovery/README.md).

## 1. Thông tin tài liệu

- **Đề tài:** Thiết kế và đánh giá hệ Multi-Agent có cổng bằng chứng cho phục hồi có kiểm soát các sự cố nghiệp vụ phát sinh từ assessment trên LMS microservices.
- **Tên tiếng Anh:** Evidence-Gated Multi-Agent Assurance for Assessment-Triggered Business Recovery in LMS Microservices.
- **Mục đích tài liệu:** Phân tích lại đề tài, đánh giá tính khả thi và đề xuất roadmap có thể dùng làm checklist triển khai.
- **Đối tượng đọc:** Nhóm sinh viên, giảng viên hướng dẫn và người review kỹ thuật.
- **Trạng thái:** Kế hoạch đề xuất, chưa phải mô tả một hệ thống đã triển khai hoàn chỉnh.

## 2. Cơ sở và giả định

### 2.1. Hiện trạng đã quan sát trong repository

Repository hiện có nền tảng LMS microservices với các thành phần chính:

- Frontend sử dụng Next.js và React.
- Backend chủ yếu sử dụng NestJS và TypeScript.
- PostgreSQL và Prisma được sử dụng cho dữ liệu nghiệp vụ.
- Kong Gateway xử lý gateway và thông tin xác thực.
- Kafka, retry, DLQ và transactional outbox được sử dụng cho một số luồng bất đồng bộ.
- Redis, Docker, Zod và Vitest đã xuất hiện trong stack.
- Các miền nghiệp vụ gồm authentication, course, learning, payment, notification, media, community và AI.
- Luồng learning/certificate đã có sự phụ thuộc vào kết quả quiz, nhưng assessment lifecycle và dữ liệu item-level chưa đầy đủ.
- Test coverage giữa các service chưa đồng đều; một số service gần như chưa có test.

### 2.2. Giả định về nguồn lực

- Nhóm có **2 sinh viên** theo thông tin đăng ký đề tài.
- Kỹ năng dưới đây được suy luận từ source code, không phải kết quả tự đánh giá trực tiếp của từng thành viên.
- Nhóm có nền tảng tương đối tốt về TypeScript, web và microservices.
- Nhóm chưa thể hiện đầy đủ kinh nghiệm về agent orchestration, psychometrics và đánh giá hệ agent trong source hiện tại.
- Dữ liệu incident production có thể không đủ; phần thực nghiệm có khả năng phải dựa vào dữ liệu tổng hợp và fault injection.

## 3. Kết luận định hướng

Đề tài có giá trị thực tiễn và đủ điểm khác biệt cho khóa luận, nhưng phạm vi ban đầu quá rộng đối với nhóm hai sinh viên. Hướng nghiên cứu nên được giữ lại, đồng thời thu hẹp MVP vào:

- Một học phần hoặc một miền kiến thức mẫu.
- Câu hỏi trắc nghiệm một đáp án.
- Hai nhóm sự cố chính:
  1. Sai hoặc mơ hồ trong câu hỏi/đáp án, cần xác định người học bị ảnh hưởng và đề xuất chấm lại.
  2. Người học đã đạt bài đánh giá nhưng tiến độ hoặc chứng chỉ không được cập nhật đúng.
- Bốn vai trò agent ở mức logic, cùng chạy trong một service điều phối; không xây bốn microservice riêng.
- Mọi thay đổi điểm, tiến độ và chứng chỉ phải qua phê duyệt của con người.
- Chưa đưa IRT, RAG/vector database, MCP, sinh câu hỏi tự động và AIOps tổng quát vào MVP.

Với phạm vi điều chỉnh này, tính khả thi được đánh giá ở mức **khá cao**. Nếu giữ toàn bộ phạm vi ban đầu, rủi ro không hoàn thành hoặc chỉ tạo được một bản demo nông là lớn.

---

# Phần I — Phân tích lại đề tài

## 4. Bài toán thực tế

Trong LMS microservices, hoạt động đánh giá có thể tác động qua nhiều miền nghiệp vụ:

```text
Câu hỏi/đáp án
       ↓
Bài làm và kết quả quiz
       ↓
Tiến độ học tập
       ↓
Điều kiện hoàn thành khóa học
       ↓
Cấp chứng chỉ
```

Một lỗi ở đầu chuỗi có thể tạo ra trạng thái sai ở nhiều nơi:

- Đáp án mẫu bị sai hoặc câu hỏi mơ hồ.
- Bài làm đã nộp nhưng chưa ghi nhận kết quả.
- Điểm quiz và tiến độ học tập không đồng nhất.
- Người học đủ điều kiện nhưng chưa được cấp chứng chỉ.
- Event Kafka bị mất, trễ hoặc được xử lý lặp.
- Regrade đã chạy nhưng chỉ cập nhật một phần dữ liệu.

Việc điều tra thường phải dựa vào nhiều API, log, bảng dữ liệu và thao tác thủ công. Đề tài xây dựng một lớp assurance có khả năng thu thập bằng chứng, hình thành giả thuyết, xác định phạm vi ảnh hưởng và đề xuất phương án phục hồi an toàn.

## 5. Mục tiêu

### 5.1. Mục tiêu chính

Thiết kế, triển khai và đánh giá một hệ Multi-Agent có khả năng:

1. Tiếp nhận hoặc phát hiện incident liên quan đến assessment.
2. Thu thập bằng chứng từ các service liên quan.
3. Phân tích chất lượng câu hỏi và tính hợp lệ của kết quả.
4. Xác định nguyên nhân và danh sách người học bị ảnh hưởng.
5. Đề xuất kế hoạch phục hồi.
6. Yêu cầu phê duyệt trước các thao tác có ảnh hưởng lớn.
7. Thực thi thao tác được duyệt theo cơ chế idempotent.
8. Kiểm tra trạng thái cuối cùng sau phục hồi.
9. Lưu đầy đủ audit trail để có thể giải thích và tái hiện.

### 5.2. Câu hỏi nghiên cứu đề xuất

- Multi-Agent có cải thiện khả năng chẩn đoán và phục hồi incident phức tạp so với workflow cố định và single-agent không?
- Evidence gate và Quality Challenger có làm giảm đề xuất sai hoặc thiếu bằng chứng không?
- Approval, precondition, idempotency và verifier có kiểm soát được rủi ro khi agent tương tác với trạng thái nghiệp vụ không?
- Chi phí, độ trễ và độ chính xác của Multi-Agent có phù hợp với bối cảnh LMS thực tế không?

## 6. Phạm vi đề xuất

### 6.1. Trong phạm vi MVP

- Một học phần hoặc một bộ dữ liệu đánh giá mẫu.
- Trắc nghiệm một đáp án.
- Item bank và phiên bản câu hỏi tối thiểu.
- Quiz attempt và item response.
- Hai nhóm incident:
  - Chất lượng câu hỏi/đáp án và regrade.
  - Quiz → progress → certificate không đồng nhất.
- Thu thập bằng chứng qua typed internal API.
- Orchestrator quản lý trạng thái điều tra.
- Bốn vai trò agent logic:
  - Assessment Assurance Agent.
  - Quality Challenger Agent.
  - Incident Investigator Agent.
  - Recovery Planner Agent.
- Human approval cho thao tác ghi.
- Dry-run, precondition, idempotency và deterministic verifier.
- So sánh workflow, single-agent và Multi-Agent.
- Scenario replay và fault injection.

### 6.2. Ngoài phạm vi MVP

- Adaptive learning hoàn chỉnh.
- Chấm tự luận tự động.
- Sinh toàn bộ ngân hàng câu hỏi bằng AI.
- Incident chung cho mọi nghiệp vụ LMS.
- Tự động thay đổi điểm hoặc chứng chỉ không cần phê duyệt.
- Huấn luyện foundation model riêng.
- Một agent/microservice riêng cho từng vai trò.
- RAG hoặc vector database nếu structured retrieval đã đủ.
- IRT đầy đủ khi chưa có lượng dữ liệu phản hồi đủ lớn.
- Tích hợp MCP như một đóng góp khoa học chính.
- Triển khai production quy mô trường đại học.

## 7. Đối tượng sử dụng

| Đối tượng | Vai trò |
|---|---|
| Giảng viên/người quản lý assessment | Xem bằng chứng, xác nhận lỗi câu hỏi, duyệt regrade |
| LMS administrator/support | Điều tra incident, theo dõi phạm vi ảnh hưởng |
| Bộ phận đào tạo | Duyệt thay đổi ảnh hưởng điểm, tiến độ và chứng chỉ |
| Kỹ sư vận hành | Phân tích lỗi liên service, Kafka, retry và trạng thái không nhất quán |
| Người học | Được hưởng lợi gián tiếp từ việc xử lý công bằng và nhanh hơn |

Người học không nên là người trực tiếp điều khiển chức năng phục hồi.

## 8. Điểm mới và khác biệt

| Nhóm giải pháp hiện có | Hạn chế trong bài toán này | Điểm khác biệt của đề tài |
|---|---|---|
| LMS truyền thống và thống kê bài thi | Phát hiện câu hỏi có vấn đề nhưng ít hỗ trợ phục hồi xuyên service | Liên kết lỗi assessment với điểm, tiến độ và chứng chỉ |
| LLM chatbot/quiz generator | Chủ yếu sinh hoặc phân tích nội dung | Tập trung vào incident, bằng chứng, tác động và phục hồi |
| AIOps/ITSM | Mạnh về hạ tầng và incident tổng quát | Hiểu invariant nghiệp vụ đặc thù LMS |
| Workflow/runbook cố định | Hiệu quả với trường hợp đã biết nhưng khó xử lý bằng chứng mâu thuẫn | Agent lập giả thuyết, yêu cầu thêm bằng chứng và replan |
| Single-agent | Dễ bị xác nhận thiên lệch hoặc tự chấp nhận kết luận | Có Quality Challenger phản biện bằng chứng và kết luận |
| Agent tự trị thông thường | Có nguy cơ gọi nhầm tool hoặc thay đổi dữ liệu sai | Evidence gate, approval, policy, typed tool và verifier |

Không nên tuyên bố hệ thống là giải pháp đầu tiên trên thị trường. Đóng góp phù hợp hơn là sự kết hợp có hệ thống giữa:

- Mô hình assessment-to-business impact.
- Phân quyền giữa các agent.
- Evidence-gated recovery.
- Bounded autonomy.
- Kiểm tra exact end-state.
- Bộ scenario và phương pháp đánh giá phục hồi trên LMS microservices.

---

# Phần II — Đánh giá tính khả thi và phù hợp thực tiễn

## 9. Nhu cầu người dùng và thị trường

Đánh giá sơ bộ: **trung bình đến cao**, nhưng hiện chưa có bằng chứng thị trường trực tiếp trong repository.

Nhu cầu có cơ sở vì nền tảng hiện tại đã có:

- Course, learning, payment, notification và AI service.
- Kafka, retry, DLQ và transactional outbox.
- Quy trình học tập, hoàn thành khóa và cấp chứng chỉ.
- Trace ID và fault-injection middleware.
- Các trạng thái nghiệp vụ phân tán qua nhiều service.

Để chứng minh tính thực tiễn trong khóa luận, nhóm nên khảo sát tối thiểu:

- 2 giảng viên hoặc người xây dựng bài đánh giá.
- 1 cán bộ đào tạo hoặc LMS administrator.
- 1 nhân sự support hoặc kỹ thuật.
- 2 người học.

Khảo sát cần trả lời:

- Sự cố nào xảy ra thường xuyên nhất?
- Sự cố nào tốn nhiều công điều tra nhất?
- Thay đổi nào bắt buộc phải có người duyệt?
- Bằng chứng nào người duyệt cần xem?
- Thời gian xử lý thủ công hiện tại là bao nhiêu?
- Người dùng tin tưởng đề xuất do AI tạo ra trong điều kiện nào?

Nếu không tiếp cận được người dùng thật, cần ghi rõ đây là nghiên cứu trên controlled scenarios, không khẳng định đã chứng minh hiệu quả production.

## 10. Nguồn lực và năng lực hiện có

### 10.1. Năng lực đã thể hiện trong repository

- TypeScript và Node.js.
- NestJS.
- Next.js và React.
- Prisma và PostgreSQL.
- REST API và validation.
- Kafka, retry, DLQ và transactional outbox.
- Kong Gateway và JWT/header-based authorization.
- Redis.
- Docker.
- Vitest ở mức cơ bản.
- Xây dựng hệ thống microservices và shared package.

### 10.2. Năng lực cần bổ sung

- Agent orchestration và persistent state machine.
- LLM structured output và typed tool calling.
- Thiết kế evidence provenance.
- Phòng vệ prompt injection và indirect prompt injection.
- Psychometrics, item analysis, CTT/IRT.
- Thiết kế thực nghiệm, gold set và phân tích thống kê.
- Evaluation cho agentic systems.
- Observability và distributed tracing ở mức production.
- Human-in-the-loop UX.

### 10.3. Phân công đề xuất

| Thành viên | Trách nhiệm chính |
|---|---|
| Thành viên A — Platform & Reliability | Case model, internal API, Kafka/fault injection, approval executor, idempotency, verifier |
| Thành viên B — Agent & Evaluation | Orchestrator, prompt/agent roles, structured output, dashboard, evaluation harness |
| Cả hai | Scope, threat model, scenario design, integration test, thực nghiệm và báo cáo |

Không nên chia hoàn toàn theo kiểu một người chỉ làm backend và một người chỉ làm frontend, vì phần khó nhất nằm ở giao điểm giữa nghiệp vụ, agent và distributed system.

## 11. Stack dự kiến

| Thành phần | Công nghệ đề xuất | Ghi chú |
|---|---|---|
| Orchestrator/Case API | NestJS, TypeScript | Phù hợp stack hiện tại |
| Persistent state | PostgreSQL, Prisma | Lưu case, step, evidence, approval và execution |
| Agent output | JSON Schema hoặc Zod | Không xử lý raw text trực tiếp |
| LLM integration | Provider-agnostic gateway | Có thể đổi model và kiểm soát chi phí |
| Event trigger | Kafka | Tận dụng kiến trúc hiện tại |
| Reliability | Outbox, retry, DLQ, idempotency | Bắt buộc cho recovery action |
| Tool layer | Typed internal REST APIs | Không truy cập database service khác |
| Policy | Deterministic rule engine | Kiểm tra quyền, precondition và risk tier |
| Evaluation | Vitest + scenario replay/fault injection | Cần bổ sung integration/e2e tests |
| UI | Next.js | Case inbox, evidence timeline và approval |
| Observability | Structured log, trace ID và metrics | Đo tool call, latency, token và kết quả |
| Retrieval | SQL/typed tool trước | Chỉ dùng pgvector nếu thực nghiệm chứng minh cần |

## 12. Đánh giá khả thi

| Tiêu chí | Mức khả thi | Nhận định |
|---|---:|---|
| Nền tảng LMS microservices | Cao | Repository đã có phần lớn luồng nghiệp vụ cần thiết |
| Kafka/outbox/recovery primitives | Khá cao | Đã có nền tảng, nhưng cần chuẩn hóa và tăng test |
| Agent orchestration | Trung bình | Chưa thấy implementation tương ứng trong source |
| Assessment data model | Trung bình thấp | Chưa có đầy đủ item response, version và regrade flow |
| Human approval | Khá cao | Có thể triển khai bằng case state machine và UI |
| Safe write/recovery | Trung bình | Khó hơn CRUD vì cần invariant, idempotency và verifier |
| Evaluation khoa học | Trung bình thấp | Cần đầu tư lớn cho gold set, baseline và scenario design |
| Dữ liệu production | Thấp | Khả năng phải dùng synthetic data và fault injection |
| Khả năng hoàn thành full scope | Thấp | Quá nhiều miền kỹ thuật cho hai người |
| Khả năng hoàn thành MVP thu hẹp | Khá cao | Nếu chỉ giữ hai nhóm incident và một miền dữ liệu |

## 13. Phần quá tham vọng và điều chỉnh đề xuất

| Phạm vi ban đầu | Vấn đề | Điều chỉnh đề xuất |
|---|---|---|
| Assessment generation + quality + RCA + recovery | Trải rộng từ NLP đến distributed system | Không xây full question generator; chỉ phân tích và đề xuất sửa item có sẵn |
| CTT và IRT đầy đủ | IRT cần dữ liệu lớn và chuyên môn riêng | MVP chỉ dùng thống kê CTT cơ bản; IRT là mở rộng |
| RAG/vector database | Tăng thêm hạ tầng nhưng chưa chắc cần | Dùng structured evidence qua SQL/API trước |
| Bốn agent triển khai độc lập | Tăng deployment, network và debugging | Bốn vai trò logic trong một orchestrator service |
| Phục hồi mọi incident LMS | Biến thành hệ AIOps tổng quát | Chỉ xử lý incident phát sinh từ assessment |
| Tự động regrade và cấp chứng chỉ | Rủi ro cao, khó bảo vệ về đạo đức và an toàn | Mặc định proposal-only, bắt buộc human approval |
| Nhiều loại assessment | Data model và rubric phức tạp | Chỉ trắc nghiệm một đáp án trong MVP |
| Đánh giá tác động học tập dài hạn | Khó có dữ liệu và nhóm đối chứng | Đánh giá độ chính xác, an toàn, end-state, chi phí và độ trễ |
| Tích hợp MCP | Không trực tiếp tạo novelty | Chỉ coi MCP là adapter tùy chọn |
| Dữ liệu incident thật quy mô lớn | Khó tiếp cận và có rủi ro riêng tư | Dùng scenario có kiểm soát; công bố giới hạn external validity |
| Payment/enrollment incident đầy đủ | Làm loãng trọng tâm assessment | Chỉ mở rộng nếu hoàn tất quiz → certificate |

---

# Phần III — Roadmap theo milestone

## 14. Quan hệ phụ thuộc tổng quát

```text
M0. Chốt bài toán và tiêu chí
              ↓
M1. Hoàn thiện assessment baseline
              ↓
M2. Case model và evidence layer
              ↓
M3. Workflow phục hồi an toàn
              ↓
M4. Single-agent baseline
              ↓
M5. Multi-Agent orchestration
              ↓
M6. Human approval UI
              ↓
M7. Thực nghiệm và đánh giá
              ↓
M8. Hoàn thiện demo và khóa luận
```

Milestone 6 có thể phát triển song song một phần với Milestone 5, nhưng chỉ sau khi approval contract ở Milestone 3 đã ổn định.

## 15. Milestone 0 — Chốt problem statement và scope

**Phụ thuộc:** Không có.

**Mục tiêu:** Tránh thay đổi đề tài liên tục trong quá trình triển khai.

### Task 0.1 — Viết thesis contract

Nội dung:

- Problem statement.
- Research questions.
- Hai nhóm incident được chọn.
- Đối tượng sử dụng.
- Trong/ngoài phạm vi.
- Đóng góp dự kiến.
- Những tuyên bố không được đưa ra nếu thiếu bằng chứng.

**Definition of Done**

- [ ] Có tài liệu một đến hai trang được cả nhóm và giảng viên xác nhận.
- [ ] Chỉ còn tối đa hai nhóm incident.
- [ ] Mỗi research question gắn được với một phép đo.
- [ ] Không còn khái niệm mơ hồ như “tự động thông minh” mà không có tiêu chí.

### Task 0.2 — Khảo sát nhu cầu

**Definition of Done**

- [ ] Có ít nhất 5–6 người thuộc tối thiểu ba nhóm vai trò tham gia.
- [ ] Lập được bảng tần suất, mức nghiêm trọng và chi phí xử lý từng incident.
- [ ] Xác định bằng chứng người duyệt cần xem.
- [ ] Nếu không có người dùng thực, limitations được ghi rõ.

### Task 0.3 — Xây dựng scenario matrix

Mỗi scenario cần có:

- Trạng thái ban đầu.
- Fault được inject.
- Bằng chứng quan sát được.
- Bằng chứng gây nhiễu hoặc mâu thuẫn.
- Root cause chuẩn.
- Tập người học bị ảnh hưởng.
- Recovery plan hợp lệ.
- Exact end-state mong đợi.

**Definition of Done**

- [ ] Có tối thiểu 8 scenario cốt lõi.
- [ ] Hai nhóm incident đều có happy path, partial failure, duplicate và conflicting evidence.
- [ ] Scenario có thể chạy lại một cách xác định.

## 16. Milestone 1 — Hoàn thiện assessment và certificate baseline

**Phụ thuộc:** Milestone 0.

**Mục tiêu:** Hệ thống phải có một luồng đúng trước khi nghiên cứu cách phục hồi luồng sai.

### Task 1.1 — Chuẩn hóa assessment data model tối thiểu

Model tối thiểu:

- Assessment.
- AssessmentItem.
- ItemVersion.
- QuizAttempt.
- ItemResponse.
- ScoreResult.
- RegradeRecord.

**Definition of Done**

- [ ] Một câu hỏi có thể thay đổi phiên bản mà không làm mất lịch sử.
- [ ] Có thể truy ngược một kết quả về đúng phiên bản câu hỏi và đáp án.
- [ ] Có fixture dữ liệu ổn định cho một học phần mẫu.
- [ ] Không service nào đọc trực tiếp database của service khác.

### Task 1.2 — Hoàn thiện luồng quiz hiện tại

Source hiện có API đọc/nộp kết quả AI quiz nhưng chưa thể hiện rõ luồng tạo `AiQuizSession`. Cần quyết định một trong hai hướng:

- Hoàn thiện session lifecycle trong `ai-service`; hoặc
- Chuyển phần quiz tất định vào `learning-service`.

**Definition of Done**

- [ ] Có luồng tạo → làm bài → nộp → tính điểm → lưu kết quả.
- [ ] Không thể nộp cùng session nhiều lần để tạo side effect khác nhau.
- [ ] Có integration test cho session không tồn tại, hết hạn và submit lặp.

### Task 1.3 — Chứng minh luồng quiz → progress → certificate

**Definition of Done**

- [ ] Người học đạt điều kiện được cập nhật tiến độ và cấp chứng chỉ.
- [ ] Người không đạt không được cấp chứng chỉ.
- [ ] Service unavailable tạo ra trạng thái lỗi quan sát được, không làm mất dữ liệu.
- [ ] Có test tái hiện lỗi “đã đạt nhưng chưa có chứng chỉ”.

### Task 1.4 — Ổn định nền tảng tối thiểu

**Definition of Done**

- [ ] Dependency có CVE nghiêm trọng trên đường chạy demo được xử lý hoặc ghi nhận risk acceptance.
- [ ] Có test tối thiểu cho course, learning và assessment flow.
- [ ] Seed và cấu hình demo không chứa secret thật.
- [ ] Có một lệnh hoặc một quy trình rõ ràng để dựng môi trường nghiên cứu.

## 17. Milestone 2 — Case model và evidence layer

**Phụ thuộc:** Milestone 1.

### Task 2.1 — Thiết kế persistent case state

Các entity đề xuất:

- IncidentCase.
- AgentRun.
- AgentStep.
- Evidence.
- Hypothesis.
- ActionProposal.
- Approval.
- ActionExecution.
- VerificationResult.

**Definition of Done**

- [ ] Có state transition hợp lệ và bị từ chối khi chuyển sai.
- [ ] Có thể resume case sau khi service restart.
- [ ] Mọi step có timestamp, actor, input reference và output.
- [ ] Dữ liệu cũ không bị ghi đè làm mất lịch sử.

### Task 2.2 — Xây typed read tools

Ví dụ:

- Lấy assessment/item version.
- Lấy attempt và item response.
- Lấy learning progress.
- Lấy trạng thái certificate.
- Lấy event/outbox/DLQ status.
- Lấy audit history.

**Definition of Done**

- [ ] Tool có input/output schema.
- [ ] Internal API yêu cầu `x-internal-secret`.
- [ ] Không có cross-service database access.
- [ ] Timeout, retry và error classification được định nghĩa.
- [ ] Evidence ghi rõ nguồn, thời điểm, phiên bản và trace ID.

### Task 2.3 — Tạo incident trigger và fault injection

**Definition of Done**

- [ ] Mỗi scenario có thể tạo case tự động hoặc thủ công.
- [ ] Fault injection bật/tắt được bằng cấu hình an toàn.
- [ ] Không thể vô tình bật fault trong cấu hình production.
- [ ] Case liên kết được với correlation/trace ID.

## 18. Milestone 3 — Deterministic workflow và safe recovery

**Phụ thuộc:** Milestone 2.

Đây là baseline bắt buộc. Không xây agent trước khi có recovery contract an toàn.

### Task 3.1 — Xây workflow baseline

Workflow cố định cần:

- Thu thập bằng chứng.
- Kiểm tra invariant.
- Phân loại incident.
- Xác định tập bị ảnh hưởng.
- Đề xuất action.

**Definition of Done**

- [ ] Xử lý đúng các scenario đơn giản đã biết.
- [ ] Có output cùng schema với agent để so sánh công bằng.
- [ ] Không gọi LLM.
- [ ] Ghi lại latency và số tool call.

### Task 3.2 — Xây policy và risk tier

Phân tầng đề xuất:

- Tier 0: chỉ đọc.
- Tier 1: tạo đề xuất hoặc dry-run.
- Tier 2: write có thể đảo ngược, cần approval.
- Tier 3: thay đổi điểm/chứng chỉ, cần approval tăng cường.
- Forbidden: xóa lịch sử hoặc ghi trực tiếp database service khác.

**Definition of Done**

- [ ] Mỗi tool được gắn risk tier.
- [ ] Unauthorized action bị chặn trước khi thực thi.
- [ ] Raw LLM output không thể trực tiếp gọi write API.
- [ ] Quyết định policy được ghi vào audit trail.

### Task 3.3 — Xây recovery executor

Chỉ hỗ trợ một hoặc hai action cốt lõi:

- Regrade attempt theo item version đã duyệt.
- Replay/reconcile quá trình cấp chứng chỉ.

**Definition of Done**

- [ ] Có dry-run và hiển thị diff dự kiến.
- [ ] Có precondition trước khi ghi.
- [ ] Idempotency key ngăn side effect lặp.
- [ ] Thực thi lại cùng action cho cùng kết quả.
- [ ] Action lỗi một phần có trạng thái phục hồi rõ ràng.

### Task 3.4 — Xây deterministic verifier

**Definition of Done**

- [ ] Verifier kiểm tra exact end-state, không chỉ dựa trên thông báo `success`.
- [ ] Phát hiện được cập nhật một phần.
- [ ] Không dùng kết luận LLM làm bằng chứng xác nhận duy nhất.
- [ ] Case chỉ được đóng khi invariant được thỏa mãn hoặc được escalated.

## 19. Milestone 4 — Single-agent baseline

**Phụ thuộc:** Milestone 2 và Milestone 3.

### Task 4.1 — Xây LLM gateway

**Definition of Done**

- [ ] Có adapter độc lập với nhà cung cấp model.
- [ ] Cấu hình được model, timeout và token budget.
- [ ] Có schema validation bằng Zod hoặc JSON Schema.
- [ ] Output sai schema được retry có giới hạn hoặc chuyển human review.
- [ ] Log không chứa secret hoặc dữ liệu nhạy cảm không cần thiết.

### Task 4.2 — Xây single-agent investigator

Agent được phép:

- Chọn read tool.
- Tạo hypothesis.
- Yêu cầu thêm evidence.
- Đề xuất recovery plan.

Agent không được phép:

- Ghi trực tiếp.
- Bỏ qua approval.
- Tự tuyên bố case đã phục hồi.

**Definition of Done**

- [ ] 100% output đi qua schema validation.
- [ ] Tool ngoài allowlist bị từ chối.
- [ ] Prompt injection trong log/evidence không thể chuyển thành write action.
- [ ] Có giới hạn số bước và chi phí.
- [ ] Kết quả được lưu để chạy evaluation lại.

## 20. Milestone 5 — Multi-Agent orchestration

**Phụ thuộc:** Milestone 4.

### Task 5.1 — Tách bốn vai trò logic

1. Assessment Assurance Agent.
2. Quality Challenger Agent.
3. Incident Investigator Agent.
4. Recovery Planner Agent.

**Definition of Done**

- [ ] Mỗi agent có input, output và quyền khác nhau.
- [ ] Challenger không có quyền tự thực thi recovery.
- [ ] Recovery Planner chỉ nhận evidence đã được tham chiếu.
- [ ] Không triển khai bốn database hoặc bốn deployment riêng.

### Task 5.2 — Xây orchestrator state machine

```text
COLLECTING_EVIDENCE
→ FORMING_HYPOTHESIS
→ CHALLENGING
→ IMPACT_ANALYSIS
→ PLANNING_RECOVERY
→ WAITING_APPROVAL
→ EXECUTING
→ VERIFYING
→ RESOLVED / ESCALATED
```

**Definition of Done**

- [ ] Có transition guard.
- [ ] Có retry và timeout cho từng step.
- [ ] Restart không làm mất tiến độ case.
- [ ] Không tạo action lặp sau khi resume.
- [ ] Case thiếu bằng chứng được escalated thay vì đoán.

### Task 5.3 — Cơ chế phản biện và replan

**Definition of Done**

- [ ] Challenger chỉ ra evidence hỗ trợ hoặc phản bác.
- [ ] Orchestrator ghi nhận bất đồng giữa các agent.
- [ ] Có giới hạn số vòng phản biện.
- [ ] Khi không hội tụ, hệ thống chuyển human review.
- [ ] Có thể chạy ablation khi bỏ Challenger để so sánh.

## 21. Milestone 6 — Dashboard và human approval

**Phụ thuộc:** Milestone 3; tích hợp đầy đủ sau Milestone 5.

### Task 6.1 — Case inbox

**Definition of Done**

- [ ] Lọc được case theo loại, severity và trạng thái.
- [ ] Hiển thị người học hoặc assessment bị ảnh hưởng.
- [ ] Có trace ID và thời điểm cập nhật cuối.
- [ ] Không hiển thị dữ liệu vượt quyền người dùng.

### Task 6.2 — Evidence timeline

**Definition of Done**

- [ ] Người duyệt xem được nguồn của từng evidence.
- [ ] Phân biệt dữ kiện, suy luận và đề xuất của agent.
- [ ] Hiển thị evidence mâu thuẫn.
- [ ] Có thể tái hiện lý do hệ thống đưa ra kết luận.

### Task 6.3 — Approval flow

**Definition of Done**

- [ ] Hiển thị dry-run diff, phạm vi ảnh hưởng và risk tier.
- [ ] Chỉ người có quyền mới được approve/reject.
- [ ] Approval gắn với đúng phiên bản proposal.
- [ ] Proposal thay đổi sau approval phải được duyệt lại.
- [ ] Sau execution, UI hiển thị verification result.

## 22. Milestone 7 — Thực nghiệm và đánh giá

**Phụ thuộc:** Milestone 3, Milestone 4 và Milestone 5.

### Task 7.1 — Chuẩn bị gold set

**Definition of Done**

- [ ] Mỗi scenario có root cause chuẩn.
- [ ] Có danh sách affected users chuẩn.
- [ ] Có recovery action và end-state chuẩn.
- [ ] Tối thiểu hai người review các case quan trọng.
- [ ] Có quy tắc xử lý khi người review bất đồng.

### Task 7.2 — Chạy ba baseline

So sánh:

1. Deterministic workflow.
2. Single-agent.
3. Multi-Agent có evidence gate.

**Definition of Done**

- [ ] Các baseline dùng cùng scenario và tool access phù hợp.
- [ ] Cấu hình model, prompt và seed được lưu.
- [ ] Có thể chạy lại toàn bộ thí nghiệm.
- [ ] Raw result và lỗi được giữ để audit.

### Task 7.3 — Đo các chỉ số

Các chỉ số chính:

- Root-cause accuracy.
- Precision/recall của tập người học bị ảnh hưởng.
- Tỷ lệ recovery plan hợp lệ.
- Exact end-state success rate.
- Unsafe/unauthorized action rate.
- Tỷ lệ phải escalated.
- Số tool call.
- Số vòng agent.
- Latency.
- Token và chi phí.
- Mức độ đồng ý của người duyệt.

**Definition of Done**

- [ ] Có báo cáo cho từng nhóm scenario.
- [ ] Không chỉ báo cáo điểm trung bình; phải hiển thị failure cases.
- [ ] Có khoảng tin cậy hoặc phép thống kê phù hợp khi dữ liệu cho phép.
- [ ] Kết luận không vượt quá phạm vi dữ liệu.

### Task 7.4 — Ablation study

Tối thiểu:

- Bỏ Quality Challenger.
- Bỏ evidence gate.
- Single-agent so với Multi-Agent.
- Structured evidence so với context không chuẩn hóa.

**Definition of Done**

- [ ] Chỉ ra thành phần nào thực sự đóng góp.
- [ ] Chấp nhận kết quả Multi-Agent không tốt hơn nếu thực nghiệm cho thấy như vậy.
- [ ] Nếu ba agent đủ tốt, báo cáo trung thực thay vì cố bảo vệ kiến trúc bốn agent.

## 23. Milestone 8 — Hardening, demo và khóa luận

**Phụ thuộc:** Milestone 7.

### Task 8.1 — Security và failure review

**Definition of Done**

- [ ] Có threat model.
- [ ] Test prompt injection từ log, ticket và tool result.
- [ ] Test duplicate event, timeout, restart và partial write.
- [ ] Không có secret thật trong source/demo.
- [ ] Unauthorized write rate bằng 0 trong bộ test kiểm soát.

### Task 8.2 — Demo end-to-end

Kịch bản demo đề xuất:

1. Inject lỗi đáp án.
2. Hệ thống tạo case.
3. Agent thu thập bằng chứng và xác định affected attempts.
4. Challenger phản biện.
5. Recovery Planner tạo dry-run regrade.
6. Giảng viên approve.
7. Executor thực hiện idempotent.
8. Verifier kiểm tra điểm, tiến độ và chứng chỉ.
9. Dashboard hiển thị audit trail.

**Definition of Done**

- [ ] Demo chạy từ seed sạch.
- [ ] Có thể reset và chạy lại.
- [ ] Có ít nhất một failure path và một escalation path.
- [ ] Không cần sửa database thủ công trong lúc demo.

### Task 8.3 — Hoàn thiện tài liệu

**Definition of Done**

- [ ] Source, sơ đồ kiến trúc và báo cáo không mâu thuẫn nhau.
- [ ] Phân biệt rõ phần đã triển khai và phần đề xuất.
- [ ] Có tài liệu setup, scenario catalog, API/tool contract và runbook.
- [ ] Có mục limitations và threats to validity.
- [ ] Có bảng trace từ research question → experiment → result → conclusion.

---

# Phần IV — Ưu tiên và tiêu chí quyết định

## 24. Thứ tự ưu tiên

### P0 — Bắt buộc

- Chốt hai nhóm incident.
- Hoàn thiện assessment data model và quiz lifecycle.
- Chứng minh luồng quiz → progress → certificate.
- Case/evidence model.
- Typed tools.
- Workflow baseline.
- Approval, idempotency và verifier.
- Single-agent và Multi-Agent comparison.
- Scenario replay và evaluation.

### P1 — Nên có

- Quality Challenger.
- Dashboard evidence timeline.
- CTT cơ bản: độ khó và discrimination.
- Fault injection đa dạng.
- Ablation study.
- Prompt-injection tests.
- Chi phí/token/latency metrics.

### P2 — Chỉ làm khi P0 và P1 hoàn tất

- RAG/pgvector.
- Nhiều loại bài đánh giá.
- Incident payment/enrollment mở rộng.
- MCP adapter.
- IRT.
- Sinh hoặc sửa câu hỏi bằng AI.
- Tự động hóa recovery có mức tự chủ cao hơn.

## 25. Tiêu chí quyết định tiếp tục đề tài

Nên tiếp tục nếu sau Milestone 1–2 nhóm chứng minh được:

- Có ít nhất hai incident có ý nghĩa thực tế.
- Có đủ dữ liệu để xác định trạng thái đúng/sai.
- Có thể tạo và replay incident ổn định.
- Recovery action có thể kiểm soát bằng precondition, approval và verifier.
- Gold set có thể xây dựng mà không phụ thuộc hoàn toàn vào đánh giá chủ quan.

Cần thu hẹp thêm hoặc đổi hướng nếu:

- Không xây được item-level response/version.
- Không tiếp cận được người dùng hoặc chuyên gia để xác nhận scenario.
- Multi-Agent chỉ lặp lại workflow mà không xử lý được case mâu thuẫn.
- Phần lớn thời gian bị tiêu tốn vào sửa LMS nền thay vì nghiên cứu.
- Không thể thiết lập exact end-state để đánh giá recovery.

Trong trường hợp đó, hướng thay thế an toàn nhất là:

> Thu hẹp thành “Evidence-Gated Agentic Incident Investigation cho luồng Quiz–Progress–Certificate”, tập trung vào điều tra, lập kế hoạch và human approval; không thực hiện regrade tự động.

## 26. Checklist review trước khi triển khai

- [ ] Giảng viên đồng ý với problem statement và hai nhóm incident.
- [ ] Nhóm xác nhận phân công phù hợp với kỹ năng thực tế.
- [ ] Có người dùng/chuyên gia có thể review scenario và gold set.
- [ ] Assessment data model tối thiểu được chốt.
- [ ] Quyết định vị trí sở hữu quiz lifecycle: `ai-service` hoặc `learning-service`.
- [ ] Recovery action, invariant và exact end-state được mô tả rõ.
- [ ] Human approval và risk tier được xác định trước khi viết agent.
- [ ] Bộ metrics và ba baseline được chốt trước thực nghiệm.
- [ ] P2 không được triển khai khi P0 còn thiếu.

## 27. Tài liệu repository đã tham chiếu

- `ideas/phieu_dang_ky_de_tai_khoa_luan.md`
- `ideas/reliable_assessment_and_incident_mas_thesis.md`
- `ideas/implementation_plan.md`
- Source code, cấu hình service, Prisma schema và test hiện có trong repository.

> Lưu ý: Source code là nguồn sự thật cho trạng thái đã triển khai. Các nội dung kiến trúc, tính năng và roadmap trong tài liệu này là đề xuất cho giai đoạn tiếp theo, không được hiểu là chức năng đã tồn tại đầy đủ.
