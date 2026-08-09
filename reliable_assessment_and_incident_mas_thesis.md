# Đề tài khóa luận: Reliable Assessment & Incident Recovery Multi-Agent System

## Tên đề tài đề xuất

### Tiếng Việt

> **Thiết kế và đánh giá hệ Multi-Agent đáng tin cậy cho đảm bảo chất lượng đánh giá học tập và phục hồi sự cố nghiệp vụ trên nền tảng LMS Microservices**

### Tiếng Anh

> **Design and Evaluation of a Trustworthy Multi-Agent System for Learning Assessment Quality Assurance and Business Incident Recovery in a Microservices-based LMS**

### Tên ngắn

> **Reliable Assessment & Incident Recovery MAS for LMS**

---

## 1. Đề tài này thực sự nghiên cứu điều gì?

Đề tài nghiên cứu một **lớp bảo đảm thông minh có khả năng lập kế hoạch, sử dụng công cụ, duy trì trạng thái và phối hợp nhiều Agent** nhằm làm cho LMS đáng tin cậy trên hai phương diện:

1. **Đúng về mặt giáo dục:** nội dung đánh giá phải đúng kiến thức, bám learning outcome, không mơ hồ, có độ khó hợp lý và được cải thiện dựa trên dữ liệu thực tế.
2. **Đúng về mặt vận hành:** assessment, quiz submission, learning progress, certificate, payment và enrollment phải đi qua các microservice mà không tạo trạng thái mất đồng bộ hoặc bỏ sót quyền lợi của người học.

Đây không phải hai đề tài ghép cơ học. Chúng cùng giải quyết một vấn đề lớn hơn:

> **Làm thế nào để một LMS sử dụng AI có thể vừa tạo ra quyết định giáo dục đáng tin cậy, vừa vận hành quyết định đó an toàn trong một hệ thống phân tán?**

Một LMS chỉ đảm bảo vận hành nhưng phục vụ câu hỏi sai vẫn là hệ thống thất bại. Ngược lại, một assessment có chất lượng nhưng bị mất submission, không ghi nhận kết quả hoặc chặn nhầm certificate cũng là hệ thống thất bại.

Vì vậy, đề tài coi **assessment quality failure** và **operational business failure** là hai loại sự cố trong cùng một vòng đời bảo đảm chất lượng.

---

## 2. Vấn đề thực tế mà đề tài giải quyết

### 2.1 Vấn đề thứ nhất: assessment được tạo ra nhưng không được quản trị chất lượng

Một LMS có thể dùng LLM để sinh quiz rất nhanh. Tuy nhiên, việc sinh được câu hỏi không chứng minh rằng câu hỏi đó:

- Bám đúng mục tiêu học tập.
- Chỉ đo một kiến thức hoặc năng lực xác định.
- Không chứa nhiều đáp án cùng hợp lý.
- Không lộ đáp án trong nội dung câu hỏi.
- Không sai kiến thức hoặc dùng nguồn lỗi thời.
- Không trùng với item đã tồn tại.
- Có distractor hợp lý.
- Có độ khó phù hợp với nhóm học viên.
- Có khả năng phân biệt học viên đã hiểu và chưa hiểu.
- Vẫn còn giá trị sau nhiều lần sử dụng.

Nếu quy trình chỉ là:

```text
LLM sinh câu hỏi → lưu database → học viên làm → tính điểm
```

thì đây chỉ là một tính năng sinh nội dung. Hệ thống chưa có khả năng đảm bảo rằng kết quả đánh giá phản ánh đúng năng lực người học.

Hậu quả có thể xảy ra:

- Học viên trả lời đúng nhưng bị chấm sai do câu hỏi mơ hồ.
- Học viên nhận certificate dựa trên một bài đánh giá không đủ giá trị.
- Giảng viên mất thời gian kiểm tra thủ công từng câu.
- Item kém chất lượng tiếp tục được tái sử dụng.
- Dữ liệu quiz trở nên không đủ tin cậy để dùng cho adaptive learning sau này.

### 2.2 Vấn đề thứ hai: nghiệp vụ đúng nhưng có thể thất bại khi chạy qua microservices

Trong NexEdu, một quyền lợi của học viên có thể phụ thuộc vào nhiều bước:

```text
Thanh toán thành công
→ Outbox event
→ Kafka
→ Enrollment
→ Notification
→ Learning progress
→ Final quiz
→ Certificate
```

Mỗi bước có thể thành công hoặc thất bại độc lập.

Các tình huống thực tế:

- Order đã `PAID` nhưng event chưa được publish.
- Event đã publish nhưng learning-service xử lý thất bại.
- Event hết retry và đi vào DLQ.
- Enrollment đã tạo nhưng notification không được gửi.
- Quiz đã submit nhưng service khác không đọc được kết quả.
- Học viên hoàn thành khóa học nhưng certificate bị block vì quiz-service không khả dụng.
- Một retry không được kiểm soát tạo side effect trùng.
- Admin biết có lỗi nhưng không biết nguyên nhân nằm ở payment, Kafka, learning hay assessment.

Những lỗi này không chỉ là lỗi kỹ thuật. Chúng trực tiếp ảnh hưởng đến:

- Quyền truy cập khóa học.
- Điểm và lịch sử đánh giá.
- Tiến độ học tập.
- Điều kiện nhận certificate.
- Niềm tin của học viên vào hệ thống.
- Khối lượng hỗ trợ thủ công của nhà trường hoặc doanh nghiệp.

### 2.3 Vấn đề thứ ba: lỗi assessment và lỗi vận hành có thể liên kết với nhau

Đây là lý do quan trọng nhất để kết hợp hai hướng.

Ví dụ:

1. Một câu hỏi sai được publish và đã có 200 học viên làm.
2. Quality Agent phát hiện câu hỏi có hai đáp án hợp lý.
3. Đây không còn chỉ là lỗi nội dung.
4. Hệ thống phải xác định:
   - Những quiz session nào bị ảnh hưởng.
   - Điểm của học viên nào có thể sai.
   - Certificate nào đã được cấp dựa trên kết quả đó.
   - Có cần khóa item, chấm lại hay thông báo hay không.
5. Mọi action sửa điểm hoặc certificate đều có hậu quả nghiệp vụ và phải được kiểm soát.

Một hệ thống chỉ có Assessment Agent sẽ phát hiện câu hỏi sai nhưng không biết xử lý hậu quả xuyên service.

Một hệ thống chỉ có Incident Commander sẽ thấy dữ liệu bất thường nhưng không đủ năng lực đánh giá bản chất sư phạm của câu hỏi.

Hệ thống kết hợp mới có thể đi hết vòng:

```text
Phát hiện lỗi chất lượng
→ Điều tra phạm vi ảnh hưởng
→ Lập phương án khắc phục
→ Xin phê duyệt
→ Thực hiện action an toàn
→ Kiểm tra trạng thái cuối
→ Cập nhật item và audit trail
```

---

## 3. Tại sao đề tài này cần xuất hiện trong NexEdu?

### 3.1 NexEdu đã có LMS core nhưng chưa có lớp bảo đảm thông minh

Source hiện tại đã có:

- Course, chapter, lesson và transcript.
- Enrollment và lesson progress.
- Quiz session và kết quả quiz.
- Payment, outbox và order event.
- Kafka retry và DLQ.
- Certificate.
- Notification.
- Audit và support ticket.

Nhưng hệ thống chưa có một thành phần chịu trách nhiệm nhìn toàn bộ vòng đời và trả lời:

- Assessment này có đáng tin cậy không?
- Evidence nào chứng minh nó bám learning outcome?
- Khi assessment có lỗi, ai bị ảnh hưởng?
- Một sự kiện nghiệp vụ đã đi đến trạng thái cuối đúng chưa?
- Nếu thất bại, bước nào cần retry, compensate hoặc chuyển cho con người?
- Sau khi khắc phục, làm sao chứng minh hệ thống đã trở lại trạng thái đúng?

Đề tài bổ sung đúng khoảng trống đó: **một decision and assurance layer nằm trên LMS core**, không thay thế các service hiện có.

### 3.2 `ai-service` hiện tại chưa phải AI Agent

Source hiện tại của `ai-service` chủ yếu:

- Lưu `AiQuizSession`.
- Nhận answers.
- Chấm điểm.
- Tra cứu lịch sử.
- Kiểm tra điều kiện pass.

Nó chưa có:

- Assessment planning.
- Learning outcome mapping.
- Item lifecycle.
- Tool calling.
- Persistent agent state.
- Multi-Agent review.
- Incident diagnosis.
- Controlled recovery.

Vì vậy, đề tài không thêm một chatbot bên cạnh LMS. Nó nâng cấp phần AI hiện tại từ quiz feature thành một **hệ thống bảo đảm assessment và vận hành có khả năng ra quyết định**.

### 3.3 Kiến trúc microservices hiện tại tạo ra nhu cầu thật cho Incident Recovery

NexEdu đã dùng event-driven workflow, outbox, retry và DLQ. Đây là những cơ chế reliability cần thiết, nhưng chúng chủ yếu trả lời:

- Event có được gửi lại không?
- Event có bị đưa vào DLQ không?
- Handler có được chạy lại không?

Chúng chưa tự trả lời:

- Vì sao nghiệp vụ thất bại?
- State hiện tại ở các service có nhất quán không?
- Retry có còn an toàn không?
- Có nên retry, compensate hay chuyển human review?
- Sau recovery, quyền lợi học viên đã được khôi phục đầy đủ chưa?

Incident Agent không thay thế Kafka/outbox/DLQ. Nó sử dụng chúng như tools và evidence để đưa ra kế hoạch phục hồi.

### 3.4 Assessment là khu vực phù hợp nhất để chứng minh Agentic AI

Assessment có đầy đủ đặc điểm của một bài toán Agent:

- Có mục tiêu dài hạn: đảm bảo chất lượng item bank.
- Có nhiều ràng buộc: outcome, difficulty, factuality, policy.
- Có tool: RAG, item bank, validators, statistics, service APIs.
- Có state qua thời gian: item version, review, response statistics.
- Có feedback: dữ liệu bài làm làm thay đổi quyết định.
- Có action thực tế: revise, freeze, propose retire, re-evaluate.
- Có hậu quả cần kiểm soát: điểm, certificate và quyền lợi người học.

Do đó, đây là vị trí hợp lý để Agentic AI xuất hiện, thay vì gắn Agent vào các CRUD route không cần reasoning.

---

## 4. Mục tiêu của đề tài

### 4.1 Mục tiêu tổng quát

Thiết kế và đánh giá một hệ Multi-Agent có khả năng:

> **Chủ động đảm bảo chất lượng assessment, phát hiện sự cố sư phạm hoặc nghiệp vụ, điều tra nguyên nhân, lập phương án khắc phục, thực hiện action trong phạm vi được cấp quyền và xác minh trạng thái cuối trên LMS microservices.**

### 4.2 Các mục tiêu cụ thể

1. Biến việc tạo quiz thành một assessment lifecycle có blueprint, review, version và quality evidence.
2. Phát hiện item sai, mơ hồ, trùng lặp, lệch outcome hoặc có chất lượng thống kê thấp.
3. Theo dõi assessment sau khi được sử dụng thay vì chỉ kiểm tra trước publish.
4. Phát hiện sự cố nghiệp vụ liên quan đến quiz, progress, enrollment và certificate.
5. Tự lập kế hoạch điều tra dựa trên evidence lấy từ các service.
6. Đề xuất recovery action với precondition và mức độ rủi ro rõ ràng.
7. Không cho Agent tự thực hiện action nhạy cảm nếu chưa có phê duyệt.
8. Xác minh end-state sau recovery thay vì kết luận dựa trên message của Agent.
9. Lưu audit trail cho toàn bộ plan, tool call, evidence, decision và approval.
10. Đánh giá liệu Multi-Agent có tốt hơn workflow và single-agent hay không.

---

## 5. Hệ thống có thể làm được gì?

### 5.1 Tạo assessment theo mục tiêu học tập

Giảng viên cung cấp:

- Course hoặc lesson.
- Learning outcomes.
- Số lượng câu hỏi.
- Mức độ khó.
- Phạm vi kiến thức.
- Các constraint cần tuân thủ.

Hệ thống có thể:

- Đọc course, lesson và transcript qua tool.
- Lập assessment blueprint.
- Xác định outcome nào cần được đánh giá.
- Tạo hoặc chọn item từ item bank.
- Gắn mỗi item với evidence và outcome tương ứng.
- Giải thích tại sao item được đưa vào assessment.

### 5.2 Phản biện chất lượng câu hỏi

Hệ thống có thể kiểm tra:

- Câu hỏi có đúng với nguồn không.
- Đáp án có thực sự duy nhất không.
- Có thể tạo counterexample hay không.
- Distractor có vô lý hoặc lộ đáp án không.
- Câu hỏi có chứa thông tin ngoài phạm vi bài học không.
- Câu hỏi có trùng hoặc gần trùng item khác không.
- Độ khó dự kiến có phù hợp blueprint không.

Nếu có vấn đề, Agent không chỉ báo lỗi mà còn:

- Nêu evidence.
- Xác định mức độ nghiêm trọng.
- Yêu cầu Author Agent sửa.
- Kiểm tra lại phiên bản đã sửa.
- Escalate cho giảng viên khi hai Agent không đạt đồng thuận.

### 5.3 Theo dõi chất lượng sau khi học viên làm bài

Sau khi có item responses, hệ thống có thể:

- Phân tích tỷ lệ đúng.
- Phân tích distractor.
- Phát hiện item quá dễ hoặc quá khó.
- Phát hiện item không phân biệt được năng lực.
- Phát hiện thay đổi bất thường giữa các cohort.
- Mở quality incident nếu dữ liệu cho thấy item có vấn đề.
- Đề nghị retain, revise, freeze hoặc retire item.

Quyết định cuối cùng về việc thay đổi điểm hoặc thu hồi item vẫn thuộc người có thẩm quyền.

### 5.4 Điều tra sự cố assessment

Ví dụ:

- Quiz submit thành công nhưng không có score.
- Có score nhưng certificate vẫn bị block.
- Một item lỗi đã xuất hiện trong nhiều quiz session.
- Item đã bị retire nhưng vẫn tiếp tục được phân phối.
- Assessment publish bị chạy lặp và tạo version trùng.
- Quality report đã tạo nhưng bị mất trong một bước bất đồng bộ.

Incident Agent có thể:

1. Mở incident case.
2. Xác định user/course/quiz/item liên quan.
3. Thu thập state từ service-owned APIs.
4. Lập và kiểm tra nhiều giả thuyết.
5. Xác định blast radius.
6. Đề xuất recovery plan.
7. Xin phê duyệt action nhạy cảm.
8. Gọi typed recovery tool.
9. Kiểm tra end-state.
10. Tạo RCA và đóng incident.

### 5.5 Điều tra sự cố nghiệp vụ xuyên LMS

Hệ thống cũng có thể xử lý các incident có liên quan đến hành trình học tập:

- Payment thành công nhưng enrollment chưa tạo.
- Enrollment có nhưng learner chưa truy cập được course.
- Quiz pass nhưng certificate chưa cấp.
- Kafka event vào DLQ làm gián đoạn quyền lợi người học.
- Notification thất bại sau một action quan trọng.

Điểm khác biệt là Agent không được phép tự do sửa database. Nó chỉ:

- Đọc evidence qua internal API.
- Đề nghị action.
- Gọi command đã được allowlist.
- Tuân thủ idempotency và precondition.
- Chờ human approval với action có hậu quả lớn.
- Dùng Verifier độc lập để kiểm tra kết quả.

### 5.6 Xử lý sự cố kết hợp sư phạm và vận hành

Đây là năng lực nổi bật nhất của đề tài.

Ví dụ:

> Quality Agent phát hiện một câu final quiz bị sai đáp án sau khi 35 học viên đã hoàn thành khóa học.

Hệ thống có thể:

- Freeze item để không tiếp tục phân phối.
- Xác định các quiz session bị ảnh hưởng.
- Xác định kết quả nào có thể thay đổi nếu chấm lại.
- Xác định certificate nào liên quan.
- Lập nhiều phương án:
  - Bỏ câu hỏi khỏi điểm.
  - Chấm lại câu hỏi.
  - Yêu cầu assessment bổ sung.
  - Không thay đổi nếu không ảnh hưởng pass/fail.
- Đánh giá tác động của từng phương án.
- Trình giảng viên/admin phê duyệt.
- Thực hiện action qua command an toàn.
- Kiểm tra score, certificate và audit sau recovery.
- Thông báo minh bạch cho người bị ảnh hưởng.

Một chatbot không thể giải quyết đầy đủ tình huống này. Một workflow cố định cũng khó bao phủ mọi biến thể về item, cohort, score và certificate state.

---

## 6. Các Agent thực sự cần thiết

Không biến mọi module thành Agent. Hệ thống chỉ cần Agent tại những nơi có planning, uncertainty, feedback hoặc decision authority.

### 6.1 Assessment Engineering Agent

**Nhiệm vụ:**

- Phân tích learning outcomes.
- Lập assessment blueprint.
- Lựa chọn context và tool.
- Tạo hoặc sửa item.
- Đảm bảo coverage và constraint.

**Quyền hạn:**

- Tạo draft.
- Gửi review.
- Sửa draft.
- Không được tự publish.

### 6.2 Quality Challenger Agent

**Nhiệm vụ:**

- Chủ động tìm lỗi thay vì cố đồng ý với Author.
- Kiểm tra ambiguity, factuality, answer leakage và outcome alignment.
- Tạo counterexample.
- Yêu cầu evidence hoặc phiên bản sửa.

**Quyền hạn:**

- Accept.
- Reject.
- Request revision.
- Escalate cho human reviewer.

Agent này cần tồn tại độc lập vì nếu Author tự kiểm tra chính output của mình, lỗi reasoning có thể được lặp lại trong self-review.

### 6.3 Incident Investigator Agent

**Nhiệm vụ:**

- Nhận signal từ DLQ, support ticket, anomaly hoặc quality incident.
- Xác định severity và blast radius.
- Lập các giả thuyết nguyên nhân.
- Chọn tool và evidence cần kiểm tra.
- Cập nhật confidence theo observation mới.

**Quyền hạn:**

- Thực hiện read-only investigation.
- Mở incident.
- Yêu cầu thêm evidence.
- Chuyển recovery planning khi đủ confidence.

### 6.4 Recovery Coordinator Agent

**Nhiệm vụ:**

- Xây dựng recovery plan.
- Kiểm tra precondition.
- So sánh retry, compensate, freeze, regrade hoặc escalate.
- Xác định action nào cần human approval.
- Theo dõi quá trình thực hiện.

**Quyền hạn:**

- Đề xuất action.
- Gọi read tool.
- Gọi low-risk action đã được policy cho phép.
- Không tự thay đổi payment, score, certificate hoặc publish state nếu chưa được duyệt.

### 6.5 Independent Verifier Agent

**Nhiệm vụ:**

- Không tin kết luận của Author hoặc Recovery Coordinator.
- Đọc lại evidence và state sau action.
- Kiểm tra invariant và expected end-state.
- Phát hiện recovery chưa hoàn tất hoặc tạo side effect.
- Re-open hoặc escalate incident.

**Quyền hạn:**

- Xác nhận thành công.
- Bác kết quả recovery.
- Yêu cầu rollback/compensation proposal.
- Chuyển human review.

Verifier tạo ra điểm kết nối giữa hai nửa của đề tài:

- Xác minh assessment đạt chất lượng trước publish.
- Xác minh business state trở lại đúng sau recovery.

---

## 7. Những thành phần không phải Agent

Các thành phần sau nên là deterministic service hoặc tool:

- Quiz scoring.
- Item response statistics.
- IRT hoặc classical test theory calculation.
- Schema validation.
- Duplicate similarity calculation.
- Prerequisite và permission check.
- Kafka retry.
- Outbox worker.
- DLQ storage.
- Idempotency.
- Database transaction.
- Policy enforcement.
- Approval workflow.
- Audit persistence.
- Recovery command executor.
- Exact invariant checker.

LLM có thể giải thích kết quả của các module này nhưng không được thay thế chúng.

Điểm học thuật của đề tài không nằm ở số lượng Agent. Nó nằm ở việc xác định đúng:

- Phần nào cần reasoning.
- Phần nào cần deterministic guarantee.
- Phần nào cần human authority.
- Cách các thành phần phối hợp để tạo một hệ thống đáng tin cậy.

---

## 8. Workflow hợp nhất của đề tài

Hai hướng sử dụng cùng một assurance loop:

```text
Goal hoặc Incident Signal
        ↓
Thu thập evidence
        ↓
Lập kế hoạch
        ↓
Thực hiện hoặc tạo proposal
        ↓
Agent đối trọng phản biện
        ↓
Policy/Human approval
        ↓
Typed tool thực hiện action
        ↓
Independent verification
        ↓
Đóng vòng hoặc replan
```

### Với assessment

```text
Learning outcomes
→ Blueprint
→ Draft items
→ Quality challenge
→ Human approval
→ Publish
→ Item responses
→ Quality analysis
→ Revise/retain/retire
```

### Với incident

```text
DLQ/support/anomaly/quality signal
→ Incident case
→ Hypothesis
→ Tool investigation
→ Recovery proposal
→ Approval
→ Idempotent action
→ End-state verification
→ Close/re-open
```

### Điểm giao nhau

```text
Assessment quality incident
→ Xác định learner/session/certificate bị ảnh hưởng
→ Recovery proposal
→ Human approval
→ Regrade/freeze/notify
→ Verify business state
```

---

## 9. Vì sao phải dùng AI Agent thay vì workflow thông thường?

### Workflow đủ khi

- Mọi bước đã biết trước.
- Mỗi lỗi có đúng một runbook.
- Input có cấu trúc hoàn toàn.
- Không có uncertainty.
- Không cần chọn tool theo observation.
- Không cần thay đổi kế hoạch.

Ví dụ:

- Score quiz theo đáp án.
- Retry Kafka ba lần.
- Kiểm tra một required field.
- Mark DLQ record là resolved.

### Agent cần khi

- Không biết trước nguyên nhân sự cố.
- Có nhiều giả thuyết cạnh tranh.
- Cần đọc evidence semantic từ transcript, item, log và ticket.
- Bước tiếp theo phụ thuộc observation vừa nhận.
- Có nhiều recovery option với trade-off khác nhau.
- Cần duy trì case qua thời gian.
- Cần replan khi tool thất bại.
- Cần biết khi nào phải dừng và hỏi con người.

### Multi-Agent cần khi

- Author và Challenger có mục tiêu khác nhau.
- Investigator tối ưu tìm nguyên nhân, Recovery Coordinator tối ưu action an toàn.
- Verifier phải độc lập với Agent đã đề xuất action.
- Một Agent có quyền challenge, reject hoặc re-open quyết định của Agent khác.

Nếu hệ thống chỉ chạy:

```text
Agent A → Agent B → Agent C → trả kết quả
```

thì chưa đủ để gọi là Multi-Agent System.

Đề tài phải thể hiện được vòng phản hồi:

```text
Author ↔ Challenger
Investigator ↔ Recovery Coordinator
Recovery Coordinator ↔ Verifier
Quality incident ↔ Business recovery
```

---

## 10. Giá trị của đề tài

### 10.1 Giá trị đối với học viên

- Giảm khả năng bị đánh giá bởi câu hỏi sai hoặc mơ hồ.
- Kết quả quiz và certificate đáng tin cậy hơn.
- Sự cố quyền lợi được phát hiện và xử lý có bằng chứng.
- Có thông báo minh bạch nếu assessment bị điều chỉnh.
- Giảm tình trạng phải gửi nhiều support ticket cho cùng một vấn đề.

### 10.2 Giá trị đối với giảng viên

- Giảm thời gian kiểm tra câu hỏi thủ công.
- Nhận được evidence và phản biện thay vì chỉ nhận câu hỏi do AI sinh.
- Theo dõi item quality sau khi sử dụng.
- Phát hiện item cần sửa hoặc retire.
- Có quyền phê duyệt cuối cùng.
- Có audit trail để giải thích thay đổi điểm hoặc assessment.

### 10.3 Giá trị đối với nhà trường hoặc doanh nghiệp

- Chuẩn hóa assessment governance.
- Giảm rủi ro dùng AI thiếu kiểm soát.
- Giảm thời gian xử lý incident xuyên nhiều service.
- Bảo vệ quyền lợi học viên khi workflow phân tán thất bại.
- Tạo dữ liệu đáng tin cậy cho adaptive learning trong tương lai.
- Có khả năng kiểm toán decision và recovery.

### 10.4 Giá trị đối với NexEdu

Đề tài giúp NexEdu chuyển từ:

```text
LMS có quiz và một số AI feature
```

thành:

```text
LMS có một intelligent assurance layer
có khả năng quản trị chất lượng,
điều tra sự cố,
phục hồi có kiểm soát
và chứng minh trạng thái cuối.
```

Đây là sự mở rộng có giá trị lâu dài, không phải feature trình diễn rồi bỏ.

---

## 11. Điểm hay và tính mới của đề tài

### 11.1 Không dừng ở sinh nội dung

Phần lớn ứng dụng AI trong LMS tập trung vào:

- Chatbot.
- Sinh quiz.
- Gợi ý khóa học.
- Tóm tắt bài học.

Đề tài tập trung vào **governance, assurance và recovery**: những vấn đề xuất hiện khi AI được đưa vào vận hành thật.

### 11.2 Kết hợp hai loại trustworthiness

Đề tài phân biệt và kết nối:

- **Semantic/pedagogical correctness:** assessment có đúng và có giá trị không?
- **Operational/business correctness:** state và quyền lợi người học có được xử lý đúng không?

Đóng góp nổi bật là không xem hai loại correctness này độc lập.

### 11.3 Multi-Agent có conflict và authority thật

- Author không được tự duyệt output.
- Challenger có quyền reject.
- Recovery Coordinator không được tự xác nhận recovery thành công.
- Verifier có quyền bác và re-open.
- Human có quyền quyết định action high-impact.

Đây là coordination có ý nghĩa, không phải nhiều persona cùng viết một câu trả lời.

### 11.4 Có thể đánh giá bằng trạng thái thực, không chỉ LLM-as-judge

Đề tài có hai nhóm kết quả đo được:

**Assessment quality:**

- Outcome coverage.
- Factual defect.
- Ambiguity.
- Expert acceptance.
- Item difficulty/discrimination.

**Incident recovery:**

- Resolution success.
- Exact business end-state.
- False remediation.
- Unauthorized action.
- Recovery consistency qua nhiều lần chạy.

Do đó, đề tài không phụ thuộc hoàn toàn vào một LLM khác để chấm output của LLM.

### 11.5 Tận dụng đúng kiến trúc NexEdu

Đề tài có lý do sử dụng:

- Course/transcript làm evidence.
- Quiz session và item response làm assessment state.
- Kafka/outbox/DLQ làm operational evidence.
- Enrollment, progress và certificate làm business end-state.
- Audit/support làm trigger và history.
- Internal API làm tool boundary.

Nó không yêu cầu phá bỏ microservices hoặc cho Agent truy cập chéo database.

---

## 12. Đóng góp học thuật có thể tuyên bố

### Đóng góp thứ nhất: mô hình assurance hợp nhất

Đề xuất một mô hình coi assessment defect và distributed business incident là hai loại failure trong cùng vòng đời LMS.

### Đóng góp thứ hai: coordination protocol

Thiết kế protocol giữa:

- Assessment Engineering Agent.
- Quality Challenger Agent.
- Incident Investigator Agent.
- Recovery Coordinator Agent.
- Independent Verifier Agent.
- Human approver.

Protocol xác định rõ state, evidence, quyền challenge, approval và termination condition.

### Đóng góp thứ ba: bounded autonomy

Phân tách:

- Read-only investigation.
- Proposal.
- Low-risk action.
- Approval-required action.
- Forbidden action.

Qua đó đánh giá khả năng dùng Agent trong LMS mà không trao toàn quyền.

### Đóng góp thứ tư: evaluation đa chiều

Đánh giá đồng thời:

- Chất lượng giáo dục.
- Độ tin cậy Agent.
- Độ đúng của business state.
- An toàn.
- Chi phí và độ trễ.
- Khối lượng can thiệp của con người.

---

## 13. Câu hỏi nghiên cứu trung tâm

### RQ1

> Multi-Agent adversarial review có cải thiện chất lượng assessment so với rule workflow và single-agent self-review không?

### RQ2

> Incident planning dựa trên evidence và tool calling có khôi phục đúng business end-state tốt hơn static runbook selection không?

### RQ3

> Independent Challenger và Verifier ảnh hưởng thế nào đến defect recall, false remediation, policy violation, latency và chi phí?

### RQ4

> Một assurance loop hợp nhất có thể xử lý các sự cố vừa mang tính sư phạm vừa mang tính vận hành hiệu quả đến mức nào?

RQ4 là câu hỏi tạo ra bản sắc riêng cho đề tài kết hợp.

---

## 14. Những gì đề tài không tuyên bố

Đề tài không nên tuyên bố:

- Thay thế hoàn toàn giảng viên.
- Tự động quyết định điểm trong mọi trường hợp.
- Tự động thu hồi certificate.
- Tự động sửa payment.
- Phát hiện mọi loại sự cố LMS.
- Đảm bảo assessment có giá trị tâm lý đo lường chỉ bằng dữ liệu synthetic.
- Multi-Agent luôn tốt hơn single-agent.
- LLM có thể thay thế transaction, rule engine hoặc statistical model.

Đề tài phải sẵn sàng kết luận rằng một số task chỉ cần workflow. Đây là dấu hiệu của nghiên cứu nghiêm túc, không phải thất bại.

---

## 15. Phạm vi khái niệm để đề tài vẫn là một đề tài duy nhất

Đề tài không xây một AIOps platform tổng quát cho mọi hệ thống.

Phạm vi trung tâm là:

> **Đảm bảo assessment và các business workflow trực tiếp ảnh hưởng đến quyền học, kết quả đánh giá và certificate của người học trong NexEdu.**

Các incident phù hợp:

- Assessment item defect.
- Quiz generation/publish failure.
- Quiz submission/scoring inconsistency.
- Quiz pass nhưng certificate bị block.
- Payment/enrollment failure làm học viên không thể tham gia assessment.
- Kafka/DLQ failure làm mất bước nghiệp vụ liên quan.
- Regrade hoặc item retirement ảnh hưởng nhiều learner.

Các incident nằm ngoài trọng tâm:

- Server CPU chung.
- Network infrastructure toàn tổ chức.
- Media CDN optimization.
- Marketing analytics.
- Generic Kubernetes remediation.
- Payout hoặc finance investigation không liên quan learning journey.

Giới hạn này giúp hai hướng kết hợp theo cùng một thesis problem thay vì trở thành hai sản phẩm riêng.

---

## 16. Tuyên bố giá trị cốt lõi

### Một câu

> Hệ thống giúp NexEdu không chỉ tạo assessment bằng AI, mà còn chứng minh assessment đó có chất lượng, phát hiện khi nó hoặc workflow liên quan thất bại, khắc phục hậu quả có kiểm soát và xác minh rằng quyền lợi học viên đã trở lại trạng thái đúng.

### Dành cho hội đồng

> Điểm mới của đề tài không nằm ở việc dùng nhiều LLM. Điểm mới nằm ở kiến trúc phối hợp các Agent có mục tiêu và quyền hạn khác nhau để bảo đảm đồng thời tính đúng đắn sư phạm và tính nhất quán nghiệp vụ trong một LMS microservices đang hoạt động.

### Dành cho doanh nghiệp hoặc trường đại học

> Đây là lớp kiểm soát giúp tổ chức đưa AI vào assessment mà không đánh đổi chất lượng, khả năng kiểm toán và độ tin cậy vận hành.

---

## 17. Kết luận lựa chọn đề tài

Đề tài đáng làm vì nó giải quyết một khoảng trống thực tế mà chatbot hoặc quiz generator không xử lý:

- Ai đảm bảo nội dung đánh giá đúng?
- Ai theo dõi chất lượng sau khi sử dụng?
- Ai phát hiện người học bị ảnh hưởng khi item sai?
- Ai điều tra khi workflow xuyên microservices thất bại?
- Ai đề xuất cách khắc phục?
- Ai kiểm tra action đã thực sự đưa hệ thống về trạng thái đúng?

Assessment Lifecycle Assurance cung cấp **chất lượng giáo dục**.

Incident Commander cung cấp **độ tin cậy vận hành**.

Hệ thống kết hợp tạo ra **trustworthy LMS assurance**:

```text
Đúng nội dung
+ Đúng quy trình
+ Đúng quyền lợi người học
+ Có evidence
+ Có kiểm soát con người
+ Có khả năng phục hồi
```

Đó là lý do đề tài này cần xuất hiện trong NexEdu và có giá trị vượt ra ngoài phạm vi một khóa luận.

---

## 18. FINAL DECISION — Đề tài duy nhất được chọn

Các phần trước là quá trình khám phá và phản biện. Từ đây, chỉ sử dụng **một tên đề tài chính thức** sau:

> **Thiết kế và đánh giá hệ Multi-Agent có cổng bằng chứng cho phục hồi có kiểm soát các sự cố nghiệp vụ phát sinh từ assessment trên LMS microservices**

Tên tiếng Anh:

> **Design and Evaluation of an Evidence-Gated Multi-Agent System for Controlled Recovery of Assessment-Triggered Business Incidents in LMS Microservices**

### 18.1 Vì sao đây là lựa chọn tối ưu nhất?

Đây là lựa chọn duy nhất đáp ứng đồng thời các tiêu chí của khóa luận:

| Tiêu chí | Đánh giá |
|---|---|
| Vấn đề thực tế trong NexEdu | **Có** — assessment lỗi và workflow payment/enrollment/quiz/certificate không nhất quán |
| Agent tạo giá trị hơn workflow | **Có điều kiện rõ** — Agent chỉ tham gia semantic diagnosis, impact analysis, planning và replan |
| Không phát minh lại thứ đã có | **Có** — không nghiên cứu lại item statistics, generic RCA hay chatbot |
| Tính mới | **Có khả năng bảo vệ** — kết nối assessment defect với learner/business recovery và evidence gate |
| Học thuật | **Cao** — có MAS coordination, bounded autonomy, recovery-validity và ablation |
| Khả thi | **Có** nếu giới hạn vào assessment-triggered incidents, không làm AIOps tổng quát |
| Demo | **Rất trực quan** — một item lỗi dẫn đến impact analysis, approval, recovery và verification |
| Giá trị sản phẩm | **Cao** — bảo vệ chất lượng đánh giá và quyền lợi học viên |

### 18.2 Không chọn tên “Assessment Lifecycle Assurance MAS” đơn lẻ

Automatic item generation bằng nhiều Agent đã được công bố trong năm 2026, bao gồm cả pilot response, CTT/IRT và revision loop.[Multi-agent automated item generation based on large language models](https://openurl.ebsco.com/contentitem/doi%3A10.30191/ets.202604_29%282%29.sp02?id=ebsco%3Adoi%3A10.30191%2Fets.202604_29%282%29.sp02&sid=ebsco%3Aplink%3Acrawler) Một công trình khác đã áp dụng Multi-Agent và Evidence-Centered Design cho assessment alignment.[Developing a Multi-Agent System to Generate Next Generation Science Assessments](https://arxiv.org/abs/2602.18451)

Moodle cũng đã có facility index, discrimination index, phát hiện broken question và regrade.[Moodle Quiz Statistics Report](https://docs.moodle.org/310/en/Quiz_statistics_report)

Vì vậy, “Agent sinh câu hỏi và phân tích psychometric” không còn đủ mới.

### 18.3 Không chọn “LMS Operations Incident Commander” tổng quát

Generic incident triage, investigation và resolution đã xuất hiện trong sản phẩm ITSM thương mại như ServiceNow.[ServiceNow Agentic AI in Incident Management](https://www.servicenow.com/docs/r/yokohama/it-service-management/now-assist-for-it-service-management/using-agentic-ai-workflow-im.html) Trong nghiên cứu, MicroRemed, LATS-RCA và R2Act đã đi sâu vào microservice RCA và remediation.[MicroRemed](https://arxiv.org/abs/2511.01166), [LATS-RCA](https://arxiv.org/abs/2605.03505), [R2Act](https://arxiv.org/abs/2607.04623)

Do đó, “Agent đọc log và chọn runbook” cũng không còn là contribution đủ mạnh.

### 18.4 Điểm mới còn lại và được chọn

Đề tài tập trung vào khoảng giao nhau:

```text
Assessment defect hoặc quiz anomaly
        ↓
Xác định learner/session/score/certificate bị ảnh hưởng
        ↓
Điều tra nguyên nhân qua LMS services
        ↓
Lập recovery plan có evidence, blast radius và rollback
        ↓
Human approval khi có high-impact action
        ↓
Thực hiện typed action
        ↓
Xác minh exact business end-state
```

Trong phạm vi literature search hiện tại, tôi chưa tìm thấy một hệ thống thực nghiệm cụ thể giải quyết đầy đủ chuỗi **assessment quality defect → educational impact → cross-service business recovery**. Đây là một khoảng trống khả dĩ, không phải bằng chứng tuyệt đối rằng chưa từng có ai làm; trước khi viết đề cương chính thức vẫn phải thực hiện systematic literature review.

---

## 19. Bài toán thực tế được giải quyết

### 19.1 Assessment có thể đúng về kỹ thuật nhưng sai về giáo dục

Một câu hỏi có thể:

- Sai đáp án.
- Có nhiều đáp án hợp lý.
- Không bám learning outcome.
- Có distractor vô nghĩa.
- Quá dễ hoặc quá khó.
- Không phân biệt được người hiểu và chưa hiểu.
- Đã bị phát hiện lỗi nhưng vẫn tiếp tục được sử dụng.

NexEdu hiện có quiz session và scoring, nhưng chưa có closed-loop assurance để quản lý item quality từ trước khi publish đến sau khi có response.

### 19.2 LMS có thể xử lý đúng từng service nhưng sai ở business journey

Payment, enrollment, quiz, progress và certificate có state riêng. Một service có thể “healthy” trong khi toàn bộ learner journey bị hỏng.

Ví dụ:

```text
payment = PAID
learning enrollment = missing
quiz = submitted
certificate = blocked
```

Đây không phải lỗi mà một chatbot trả lời “hãy thử lại” có thể giải quyết.

### 19.3 Assessment defect có thể tạo business incident

Nếu một item sai đã được sử dụng:

- Ai đã làm item đó?
- Điểm của ai bị ảnh hưởng?
- Có learner nào pass/fail sai không?
- Certificate nào dựa trên score đó?
- Có cần freeze item không?
- Regrade có làm thay đổi certificate không?
- Thông báo cho ai?

Đây là bài toán liên kết chất lượng giáo dục với consistency của business state.

---

## 20. Giá trị mang lại

### Đối với sinh viên

- Giảm nguy cơ bị đánh giá bởi item sai hoặc mơ hồ.
- Giảm lỗi mất điểm, mất progress hoặc bị block certificate do sự cố hệ thống.
- Có quy trình xử lý minh bạch khi assessment bị điều chỉnh.

### Đối với giảng viên

- Có trợ lý kiểm tra chất lượng item theo learning outcome và evidence.
- Không phải tự truy vấn nhiều service khi có quiz/certificate incident.
- Có proposal, evidence và impact report để phê duyệt.
- Theo dõi item sau khi đưa vào sử dụng, không chỉ trước publish.

### Đối với nhà trường/doanh nghiệp

- Assessment có governance và audit trail.
- Giảm thời gian xử lý support case phức tạp.
- Giảm rủi ro dùng AI tạo nội dung không kiểm soát.
- Bảo vệ quyền lợi học viên trong hệ thống phân tán.
- Có nền tảng để mở rộng sang competency, accreditation và adaptive learning.

### Đối với NexEdu

Đề tài biến NexEdu từ:

```text
LMS có quiz và AI feature
```

thành:

```text
LMS có assurance layer biết:
- đánh giá có đáng tin không;
- learner nào bị ảnh hưởng;
- cần thu thập evidence nào;
- recovery nào hợp lệ;
- khi nào phải hỏi con người;
- hệ thống đã thực sự trở lại trạng thái đúng chưa.
```

---

## 21. Vì sao thực sự cần AI Agent?

### Không cần Agent cho các phần deterministic

Các phần sau phải dùng code/rule/statistical engine:

- Chấm điểm.
- Tính facility/discrimination/IRT.
- Kiểm tra schema.
- Tính blast radius theo quan hệ dữ liệu.
- Idempotency.
- Kafka retry.
- Outbox.
- Transaction.
- Permission.
- Invariant check.
- Command execution.

Đây là nguyên tắc chống “gán Agent cho mọi thứ”.

### Cần Agent cho các phần có uncertainty và cần planning

Agent có giá trị khi phải:

- Đọc và hiểu evidence semantic từ lesson, item, transcript, log và support ticket.
- Lập nhiều giả thuyết nguyên nhân.
- Chọn tool tiếp theo dựa trên observation trước.
- Phân biệt lỗi nội dung với lỗi state.
- So sánh freeze, regrade, compensate, retry hoặc escalate.
- Dự đoán hậu quả của từng action.
- Replan khi tool fail hoặc evidence mâu thuẫn.
- Ghi nhớ incident case qua nhiều bước và nhiều thời điểm.

R2Act cho thấy chẩn đoán đúng không đồng nghĩa với recovery action hợp lệ; đây là lý do đề tài đặt trọng tâm vào evidence gate và end-state verification, không chỉ RCA.[Can LLMs Really Recover Microservice Failures?](https://arxiv.org/abs/2607.04623)

### Vì sao Chatbot không đủ?

Chatbot có thể:

- Trả lời câu hỏi.
- Tóm tắt log.
- Giải thích quality report.

Chatbot không tự giải quyết đầy đủ:

- Xác định cohort bị ảnh hưởng.
- Chọn action dựa trên state nhiều service.
- Chờ approval.
- Thực hiện typed recovery command.
- Resume sau crash.
- Xác minh score/certificate đã đúng.
- Re-open case nếu verification thất bại.

### Vì sao Workflow thông thường không đủ?

Workflow cố định phù hợp với:

```text
Retry event 3 lần → đưa vào DLQ
```

Nhưng không phù hợp với:

```text
Item sai đã ảnh hưởng 35 learner,
nhưng chỉ 8 learner bị thay đổi pass/fail,
và chỉ 2 certificate cần review.
```

Trường hợp này yêu cầu semantic reasoning, impact analysis, lựa chọn action và replan.

---

## 22. Các Agent sẽ được xây dựng

Để giữ đề tài khả thi, chỉ xây **bốn Agent nghiệp vụ thực sự**. Không tách mỗi function thành một Agent.

### 22.1 Assessment Assurance Agent

**Trách nhiệm:**

- Đọc learning outcome và assessment constraint.
- Lập blueprint.
- Tạo/chọn item draft từ item bank và course context.
- Gắn evidence source cho item.
- Đề xuất revision khi Challenger reject.

**Không được phép:**

- Tự publish.
- Tự đổi đáp án đã được phê duyệt.
- Tự sửa điểm hoặc certificate.

### 22.2 Quality Challenger Agent

**Trách nhiệm:**

- Kiểm tra factuality, ambiguity, answer leakage và outcome alignment.
- Tìm counterexample.
- So sánh item với item bank.
- Challenge output của Assessment Assurance Agent.
- Reject, request revision hoặc escalate.

Agent này độc lập với Author để tránh self-review tạo đồng thuận giả.

### 22.3 Impact & Diagnosis Agent

**Trách nhiệm:**

- Nhận quality incident, DLQ, support ticket hoặc anomaly signal.
- Thu thập evidence qua internal tools.
- Xác định nguyên nhân có khả năng nhất.
- Xác định learner/session/score/certificate bị ảnh hưởng.
- Tính mức độ và blast radius.
- Chuyển case cho Recovery Planner khi đủ confidence.

Agent này không được phép sửa state.

### 22.4 Recovery Planner Agent

**Trách nhiệm:**

- Đề xuất các recovery option.
- So sánh retry, freeze, regrade, compensate hoặc human review.
- Kiểm tra precondition, risk, blast radius và rollback.
- Tạo action proposal dạng schema.
- Chờ human approval với high-impact action.
- Theo dõi action và yêu cầu replan nếu verification thất bại.

### Các thành phần không phải Agent

- Orchestrator.
- Policy engine.
- Statistical engine.
- Impact graph query.
- Invariant checker.
- Typed tool gateway.
- Approval service.
- Outbox/Kafka executor.

Orchestrator chỉ điều phối; nó không được gọi là Agent.

---

## 23. Kiến trúc tổng thể

```text
                        ┌─────────────────────────┐
                        │ Student / Instructor UI │
                        │ Admin / Support UI       │
                        └────────────┬────────────┘
                                     │
                                Kong Gateway
                                     │
                    ┌────────────────▼────────────────┐
                    │ Agent Orchestrator / Case API   │
                    │ - run state machine              │
                    │ - policy & approval               │
                    │ - idempotency                     │
                    │ - audit/evaluation trace          │
                    └──────┬─────────┬─────────┬───────┘
                           │         │         │
              ┌────────────▼─┐ ┌─────▼─────┐ ┌─▼────────────────┐
              │ Assessment   │ │ Quality   │ │ Impact &         │
              │ Assurance    │ │ Challenger│ │ Diagnosis        │
              │ Agent        │ │ Agent     │ │ Agent            │
              └──────┬───────┘ └─────┬─────┘ └──────┬───────────┘
                     │               │              │
                     └───────────────▼──────────────▼
                           Recovery Planner Agent
                                      │
                             Human Approval Gate
                                      │
                            Typed Tool Gateway
              ┌───────────────────────┼──────────────────────┐
              │                       │                      │
       Course internal API     Learning API            Payment API
       lesson/transcript       quiz/progress/          order/outbox/
       item context            certificate/DLQ          event state
              │                       │                      │
              └───────────────────────┼──────────────────────┘
                                      │
                          Notification / Audit APIs

 Kafka events ───────► Orchestrator triggers
 DLQ events ─────────► Incident cases
 Agent DB ───────────► run, step, memory, evidence, approval
 RAG/pgvector ───────► course context, policy, runbook, history
 LLM Gateway ────────► structured reasoning calls
 Deterministic tools ► stats, invariants, idempotent commands
```

### Quy tắc kiến trúc bắt buộc

- Agent không truy cập database service khác.
- Agent chỉ gọi service-owned internal API.
- Raw LLM text không được đi thẳng vào write command.
- Mọi write có schema, permission, precondition và idempotency key.
- Payment, score, certificate và regrade high-impact luôn cần approval.
- Verifier deterministic kiểm tra exact end-state sau action.
- Log, support ticket và tool result được coi là untrusted input.
- Agent run phải resume được sau crash.

---

## 24. Công nghệ dự kiến

| Thành phần | Lựa chọn | Vai trò |
|---|---|---|
| Backend/orchestrator | NestJS + TypeScript | Phù hợp monorepo và pattern hiện tại |
| Agent state | PostgreSQL + Prisma | Persistent run, step, observation, decision, approval, item/incident version |
| LLM | Provider-agnostic LLM Gateway | Semantic review, hypothesis, planning, explanation |
| Structured output | JSON Schema/Zod | Chặn raw text đi vào command |
| RAG | PostgreSQL `pgvector` hoặc vector store tương thích | Course context, policy, runbook, incident history |
| Retrieval metadata | Source id, version, hash, timestamp | Provenance và audit |
| Tool Calling | Typed internal API tools | Đọc/đề xuất/thực hiện trong boundary của service |
| MCP | **Chỉ dùng như adapter nếu cần** | Chuẩn hóa tool interface; không tuyên bố là novelty |
| Message queue | Kafka hiện có | `quiz.submitted`, assessment events, DLQ và trigger/resume |
| Reliability | Outbox, retry, DLQ, circuit breaker | Đảm bảo event/action delivery |
| Memory | DB-backed case memory | Không phụ thuộc chat context hoặc prompt history |
| Policy | Rule/policy engine | Risk tier, approval, forbidden actions |
| Assessment analysis | CTT/IRT/statistical module | Difficulty/discrimination; không dùng LLM |
| Observability | Structured logs, trace id, metrics | Evidence cho Investigator và evaluation |
| Evaluation | Scenario replay + fault injection | So sánh workflow, single-agent và MAS |

### MCP có bắt buộc không?

Không.

MCP có thể giúp chuẩn hóa tool contract, nhưng:

- Nó không làm hệ thống trở thành Agent.
- Nó không phải contribution nghiên cứu.
- Không nên thêm MCP chỉ vì đang là xu hướng.

Nếu typed internal APIs hiện tại đủ rõ, có thể dùng adapter nội bộ thay cho MCP.

### Vector database có bắt buộc không?

Không cần một hệ vector database riêng ngay từ đầu.

Với NexEdu, lựa chọn hợp lý là:

- PostgreSQL + `pgvector` trong Agent DB nếu dữ liệu nhỏ.
- Chỉ tách vector database khi scale hoặc latency yêu cầu.

RAG là công cụ grounding, không phải trung tâm đề tài.

---

## 25. Contribution khoa học chính thức

Đề tài không tuyên bố phát minh model LLM hoặc thuật toán RCA mới. Contribution nằm ở hệ thống và evaluation:

1. **Assessment-to-business impact model:** liên kết item, quiz session, learner, score, progress và certificate.
2. **Evidence-gated recovery protocol:** chỉ cho phép action khi đủ evidence, risk và rollback information.
3. **Multi-Agent coordination:** Assessment Assurance, Challenger, Diagnosis và Recovery Planner có state/authority khác nhau.
4. **Bounded autonomy:** tách read, proposal, approved write và forbidden action.
5. **Recovery-aware evaluation:** đo exact end-state và valid recovery, không chỉ root-cause accuracy hoặc text quality.
6. **LMS microservices scenario set:** fault/quality scenarios phản ánh payment, Kafka, quiz, enrollment và certificate journey.

---

## 26. Tự phản biện như hội đồng

### Câu hỏi 1: “Multi-Agent item generation đã có năm 2026. Đề tài của em mới ở đâu?”

**Câu trả lời cần có:**

> Em không claim item generation là novelty. Các công trình gần đây và Moodle item statistics được dùng làm baseline/tool. Novelty của em là xử lý hậu quả của assessment defect trên learner/business state và evidence-gated recovery xuyên microservices.

### Câu hỏi 2: “Tại sao không dùng workflow?”

**Câu trả lời cần có:**

> Các bước deterministic như scoring, retry, invariant và transaction vẫn dùng workflow. Agent chỉ xử lý semantic diagnosis, evidence selection, impact reasoning, recovery option và replan khi tình huống không biết trước. Thực nghiệm sẽ so sánh trực tiếp workflow, single-agent và MAS.

### Câu hỏi 3: “Tại sao không dùng ServiceNow hoặc một AIOps platform?”

**Câu trả lời cần có:**

> Generic ITSM incident management đã có sản phẩm. Đề tài không xây lại ITSM; nó nghiên cứu domain-specific recovery cho learner assessment, trong đó end-state gồm score, progress, enrollment và certificate—những state mà ITSM generic không hiểu.

### Câu hỏi 4: “Ground truth của recovery là gì?”

**Câu trả lời cần có:**

- Có fault scenario với root cause đã biết.
- Có action space hợp lệ/không hợp lệ.
- Có expected end-state.
- Có invariant và rollback condition.
- Có expert review với case semantic.
- Có database state comparison sau replay.

### Câu hỏi 5: “Nếu chỉ có synthetic incident thì kết quả có đáng tin không?”

**Câu trả lời cần có:**

> Synthetic data chỉ dùng để kiểm soát scenario và lặp lại thực nghiệm. Em không tuyên bố hệ thống đã chứng minh production efficacy. Em sẽ ghi rõ external validity limitation và bổ sung một số replay từ fault injection trên NexEdu.

### Câu hỏi 6: “LLM đóng góp gì nếu rule engine đã làm được mọi thứ?”

**Câu trả lời cần có:**

> Rule engine xử lý invariant và safety guarantee. LLM xử lý semantic evidence, hypothesis, plan và trade-off. Nếu một task có thể giải quyết hoàn toàn bằng rule, đề tài không gọi task đó là Agent.

### Câu hỏi 7: “Bốn Agent có phải quá nhiều không?”

**Câu trả lời cần có:**

> Đây là bốn role có authority khác nhau. Không tách Author, Planner, Explainer và Formatter thành các Agent riêng. Nếu ablation cho thấy Diagnosis và Recovery không cần tách, hệ thống sẽ giữ single-agent ở phần đó và báo cáo trung thực.

### Câu hỏi 8: “Nếu Agent đề xuất regrade sai thì sao?”

**Câu trả lời cần có:**

- Không auto-regrade high-impact.
- Có approval.
- Có dry-run.
- Có expected version và idempotency.
- Có rollback/proposal.
- Có verifier kiểm tra score/certificate.
- Có audit và thông báo.

### Câu hỏi 9: “Đề tài có chứng minh học viên học tốt hơn không?”

**Câu trả lời cần có:**

> Không trong phạm vi khóa luận nếu không có controlled learner study. Đề tài đo assessment validity, defect reduction, recovery validity, fairness và system reliability; không overclaim learning gain.

### Câu hỏi 10: “Tại sao không chỉ chọn Assessment hoặc chỉ chọn AIOps?”

**Câu trả lời cần có:**

> Chọn riêng Assessment sẽ bỏ qua hậu quả business khi item lỗi. Chọn riêng AIOps sẽ mất domain educational value. Đề tài nghiên cứu chính xác điểm giao nơi assessment defect biến thành learner/business incident.

---

## 27. Điểm yếu và rủi ro

### Điểm yếu học thuật

- Novelty là systems/protocol integration, không phải algorithmic novelty.
- Một số thành phần assessment và RCA đã có prior work mạnh.
- Khó chứng minh “first” nếu không systematic review rộng.

**Cách khắc phục:** tuyên bố contribution hẹp, có baseline rõ và không claim item generation/RCA là phát minh mới.

### Điểm yếu dữ liệu

- NexEdu chưa có item-level response và skill mapping đầy đủ.
- Dữ liệu incident production có thể ít.
- Synthetic data không đại diện hoàn toàn cho trường thật.

**Cách khắc phục:** một domain/môn học cố định, item bank nhỏ, fault injection có kiểm soát, expert gold set và báo cáo limitation.

### Rủi ro scope

- Sinh item, psychometric, RCA, regrade, certificate và AIOps có thể thành quá nhiều.

**Cách khắc phục:** assessment-triggered incidents là trọng tâm; không xây generic incident platform, không xây adaptive learning, chatbot hoặc full automatic grading.

### Rủi ro an toàn

- Prompt injection từ log/ticket/course content.
- Agent gọi nhầm write tool.
- Recovery tạo duplicate side effect.
- Regrade/certificate action gây ảnh hưởng học viên.

**Cách khắc phục:** typed tools, policy tiers, approval, idempotency, dry-run, audit, redaction, timeout, replay và independent invariant checking.

### Rủi ro Agent không thực sự cần thiết

Nếu scenario đều có runbook cố định, hệ thống chỉ là workflow.

**Cách khắc phục:** thiết kế scenario có:

- Evidence mâu thuẫn.
- Nhiều root-cause hypotheses.
- Nhiều recovery options.
- Tool failure.
- Impact khác nhau giữa learner.
- Cần replan và escalation.

Đồng thời phải chấp nhận kết luận rằng một số bước không cần Agent.

---

## 28. Quyết định chính thức

**Đề tài được chọn duy nhất là:**

> **Evidence-Gated Multi-Agent Assurance for Assessment-Triggered Business Recovery in LMS Microservices**

Đây không phải:

- Chatbot.
- Quiz generator.
- Generic AIOps.
- Moodle statistics clone.
- ServiceNow clone.
- Workflow có nhiều tên Agent.

Đây là nghiên cứu về một lớp assurance có khả năng:

```text
Phát hiện assessment/business anomaly
→ Hiểu evidence
→ Lập kế hoạch
→ Phối hợp Agent
→ Đề xuất recovery an toàn
→ Xin quyền khi cần
→ Thực hiện typed action
→ Xác minh exact end-state
```

Nếu sinh viên không thể xây được assessment-to-business impact mapping và expected end-state dataset, **không nên bắt đầu đề tài này**. Khi đã xây được hai nền tảng đó, đây là lựa chọn có giá trị nhất cho NexEdu vì nó tạo ra research problem thật, product value thật và lý do sử dụng Agent thật.

---

## Documentation Result

**Document type:** Tài liệu định nghĩa, phản biện và chốt chính thức đề tài khóa luận.  
**Changed files:** `ideas/reliable_assessment_and_incident_mas_thesis.md`.  
**Sources inspected:** source hiện tại của quiz service, quiz schema, learning/certificate flow, Kafka topics, payment/learning outbox, retry/DLQ, báo cáo chiến lược trước đó và literature 2025–2026 về educational assessment MAS, microservice RCA/remediation và agentic ITSM.  
**Assumptions:** đề tài tập trung vào assessment-triggered incidents trực tiếp ảnh hưởng learning journey; human approval được giữ cho mọi action high-impact; literature search hiện tại là targeted review, chưa phải systematic review đăng ký trước.  
**Validation:** đã chốt đúng một đề tài; phân biệt Agent với workflow/deterministic module; không mô tả Agent như tính năng đã được triển khai; không chứa secret; không thêm roadmap phase.
