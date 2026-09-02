# Reliability-First NexEdu — Thesis Direction

> Trạng thái: thesis direction đã chốt để làm kim chỉ nam.
>
> Ngày đánh giá lại: 2026-08-14.
> Nguyên tắc: **NexEdu-first, Reliability-first, Agent-second**.
>
> **Current-state correction 2026-08-19:** thesis charter này vẫn ACTIVE, nhưng Section 2 là historical snapshot trước AI/Community retirement. Tại checkpoint đó Product Core có 6 backend services và Assessment nằm trong Learning. Baseline và research question đã hiệu chỉnh nằm tại [`docs/discovery/05-ai-agent-thesis-opportunities.md`](../docs/discovery/05-ai-agent-thesis-opportunities.md); không dùng các số liệu 8 service/39 model bên dưới để lập kế hoạch mới.
>
> **Post-Phase-4 correction 2026-08-25:** sáu service chỉ còn mô tả Product Core domain plane; `ops/evidence-service` là operations/research deployable boundary thứ bảy. Thesis direction vẫn ACTIVE, nhưng phase order hiện hành nằm tại [master roadmap §0](../docs/discovery/06-master-roadmap.md#0-canonical-roadmap-sau-review-phase-4--2026-08-25): foundation closure trước, constrained Agent sau, held-out experiment cuối; Product AI và MCP không thuộc critical path.

## 1. Executive decision

NexEdu chưa nên bắt đầu bằng việc xây một hệ multi-agent tổng quát. Trước hết, hệ thống phải có một lõi deterministic đúng và kiểm chứng được cho chuỗi nghiệp vụ:

`Enrollment -> Lesson Progress -> Assessment Attempt -> Completion -> Certificate`

Luận văn sẽ nghiên cứu **giá trị tăng thêm của agent trong điều tra sự cố learning-state liên service**, trên một nền tảng đã có invariant, oracle, audit trail, replay-safe recovery và benchmark có ground truth. Agent được dùng để thu thập bằng chứng, hình thành/đối chiếu giả thuyết và đề xuất recovery plan. Agent không được tự ý sửa dữ liệu bằng SQL, không thay thế business rule, và không phải điều kiện để NexEdu vận hành đúng.

### Tên đề tài đề xuất

**Design and Evaluation of Evidence-Grounded Agentic Investigation for Learning-State Incidents in a Reliability-First Microservices LMS**

Tên tiếng Việt:

**Thiết kế và đánh giá phương pháp điều tra sự cố trạng thái học tập dựa trên bằng chứng và tác tử AI trong hệ LMS microservices ưu tiên độ tin cậy**

### Luận điểm trung tâm

Với cùng một tập công cụ quan sát và recovery deterministic, một workflow điều tra có agent có thể cải thiện khả năng xác định nguyên nhân và phạm vi ảnh hưởng của các sự cố learning-state mơ hồ so với workflow cố định, mà không làm giảm tính đúng đắn, khả năng kiểm toán và an toàn của quá trình khôi phục.

## 2. Current-system findings from source code

Đây là trạng thái **hiện tại**, không phải kiến trúc mong muốn.

- Monorepo có một Next.js web client, Kong Gateway, tám backend service và bảy shared package.
- Tám service hiện tại: Auth, Course, Learning, Payment, Media, Notification, Community và AI.
- Prisma schema hiện có 39 model trên tám database riêng. Riêng `ai-service` chỉ có một model `AiQuizSession` và sáu route kể cả health.
- Learning sở hữu `Enrollment`, `LessonProgress`, `Certificate`, `OutboxEvent` và `FailedEvent`, nhưng chưa có aggregate/versioned record cho course completion.
- `learning-service` gọi đồng bộ `ai-service` để kiểm tra final quiz trước khi cấp certificate. Việc cấp certificate chỉ được kích hoạt trong luồng hoàn thành lesson.
- Không thấy producer tạo `AiQuizSession`, không thấy UI gọi quiz API, không có model item response, assessment version hay immutable grading evidence.
- `ai-service` không gọi model provider, không có Kafka consumer/producer, nhưng vẫn khởi tạo Redis và khai báo nhiều provider/context configuration chưa được source sử dụng.
- Course phát event catalog qua Kafka rồi chính Course consume để cập nhật Redis read model; các mutation đồng thời invalidate cache trực tiếp. Publish không dùng transactional outbox.
- Payment và Learning dùng transactional outbox cho các event nghiệp vụ quan trọng. Consumer paid-enrollment có kiểm tra idempotency bằng business key và unique constraint.
- Notification nhỏ nhưng có boundary vận hành hợp lý: email provider, event consumption và failure isolation.
- Media nhỏ nhưng có boundary storage/upload độc lập. Community là optional bounded context tương đối nhất quán.
- Course, Learning và Payment đồng thời có Nest `PrismaService` và singleton Prisma trong `lib`, làm ownership/lifecycle kết nối khó theo dõi.
- Test coverage không cân đối: Course và AI không có test script; Learning chủ yếu có health/Kafka tests, chưa bảo vệ invariant enrollment/progress/completion/certificate.
- Không có CI workflow được track trong repository.
- Một số response nội bộ chưa giữ đủ `ApiResponse<T>` gồm `success`, numeric `code`, `message`, `data`, `trace_id`.

### Reliability gaps có ý nghĩa nghiên cứu

1. Nếu học viên hoàn thành toàn bộ lesson trước rồi mới pass quiz, không có trigger rõ ràng để cấp certificate.
2. Completion được tính động từ progress và `totalLessons` lấy qua HTTP; chưa gắn với curriculum version bất biến.
3. Score chỉ lưu tổng hợp, chưa thể recompute từ câu trả lời + assessment version + grading rule.
4. Certificate có uniqueness nhưng chưa có lifecycle rõ cho revoke/supersede/reissue.
5. Retry/DLQ hiện tập trung vào event delivery; chưa có end-to-end invariant oracle và reconciliation cho learning outcome.
6. Course self-Kafka read model tạo thêm failure mode nhưng không tạo boundary tích hợp thật sự.

## 3. Re-evaluation of the previous agent-first idea

### Điều giữ lại

- Phạm vi assessment/learning outcome có business impact rõ, đủ sâu cho khóa luận và gắn trực tiếp NexEdu.
- Evidence-grounded investigation, impact analysis, simulation và verification là hướng đúng.
- Benchmark incident có ground truth và controlled experiment có giá trị nghiên cứu cao hơn một chatbot demo.
- Tách reasoning khỏi mutation là yêu cầu an toàn đúng.

### Điều phải thay đổi

- Không mặc định multi-agent tốt hơn. Phải đo `Fixed Workflow` vs `Single Agent` vs `Investigator + Challenger`.
- Không xây agent orchestration trước khi có invariant, typed tools, deterministic oracle và replay-safe recovery.
- Không biến lỗi do core system thiếu thành lý do để thêm agent. Lỗi xác định được bằng rule phải được phòng ngừa/reconcile bằng code deterministic.
- Không xem MCP, vector database, knowledge graph hay LLM provider là đóng góp bắt buộc.
- Không dùng “autonomous recovery” làm thông điệp chính. Recovery mutation phải là command có policy, audit, dry-run và approval phù hợp.

### Điều loại khỏi thesis core

- Generic autonomous LMS operator.
- Agent tự sinh/chấm quiz trong production.
- Full AIOps platform, generic observability platform hoặc generic workflow engine.
- Fine-tuning/foundation-model research.
- Xây protocol/tool framework riêng cho mọi service.
- Full CQRS/Event Sourcing/Saga/DDD tactical framework.

## 4. Final problem definition

Trong LMS microservices, trạng thái learning outcome bị phân tán qua payment, enrollment, content, progress, assessment và certificate. Một request có thể thành công cục bộ nhưng end state toàn cục vẫn sai do message duplication, lost trigger, stale version, partial migration, external dependency hoặc historical data inconsistency.

Các rule deterministic phát hiện tốt vi phạm đã biết, nhưng khó xếp hạng nguyên nhân khi nhiều bằng chứng mâu thuẫn, dữ liệu thiếu, hoặc lỗi chỉ xuất hiện qua chuỗi causal liên service. Ngược lại, LLM có thể suy luận linh hoạt nhưng dễ hallucinate, overreach và đưa remediation không kiểm chứng.

Bài toán nghiên cứu là xác định liệu agent bị ràng buộc bởi evidence/tool contracts có tạo ra lợi ích đo được trong **điều tra** mà vẫn giữ recovery deterministic, auditable và safe hay không.

## 5. Reliability-first domain model

Trước khi xây agent, NexEdu cần formalize tối thiểu các invariant sau:

| ID | Invariant bắt buộc |
|---|---|
| INV-01 | Mỗi user chỉ có một enrollment hiệu lực cho một course; paid enrollment phải truy được về verified completed order, free enrollment chỉ hợp lệ khi course published và giá server-side bằng 0. |
| INV-02 | Lesson progress phải thuộc đúng enrollment/course và chỉ được tính cho lesson thuộc curriculum version áp dụng. |
| INV-03 | Mỗi assessment attempt tham chiếu đúng một immutable assessment version; mỗi item response thuộc attempt đúng một lần. |
| INV-04 | Persisted score phải bằng deterministic recomputation từ version, response và grading rule; correction là append-only, không sửa lịch sử im lặng. |
| INV-05 | Completion chỉ hợp lệ khi toàn bộ required lessons của curriculum version hoàn tất và assessment requirement tương ứng đã pass. |
| INV-06 | Certificate chỉ hợp lệ khi completion hợp lệ; issuance idempotent; revoke/reissue/supersede có lịch sử. |
| INV-07 | Event processing idempotent theo event ID hoặc business key; replay cùng input không đổi end state. |
| INV-08 | State mutation và outbox event quan trọng được ghi trong cùng transaction. |
| INV-09 | Mọi recovery command có actor, reason, evidence reference, before/after state, trace ID và verification result. |
| INV-10 | Không service nào đọc trực tiếp database của service khác trong runtime. |

### Deterministic capabilities phải có trước agent

- `inspect_learning_state(subject)` trả evidence typed, versioned, có provenance.
- `evaluate_invariants(snapshot)` trả violation code và expected state.
- `recompute_score(attempt_id)` dùng đúng immutable assessment version.
- `compute_completion(user_id, course_id, curriculum_version)` là pure/domain function có test.
- `simulate_recovery(plan)` trả predicted diff, precondition và risk.
- `execute_recovery(command)` idempotent, policy-checked, audited.
- `verify_recovery(command_id)` đọc lại end state và đánh giá invariant.

Những capability này là application/domain services của NexEdu. Chúng phải hoạt động không cần LLM và là cùng một substrate cho mọi baseline trong thí nghiệm.

## 6. Agent architecture after the core is trustworthy

### Minimum viable research architecture

```text
Incident Case / Operator
          |
          v
Investigation Orchestrator
          |
          +--> Deterministic Evidence Tools (read-only)
          +--> Invariant Oracle (deterministic)
          +--> Recovery Simulator (deterministic)
          |
          +--> Investigator Agent
          +--> Optional Challenger Agent
          |
          v
Structured Finding + Evidence Graph + Ranked Hypotheses
          |
          v
Policy / Human Approval
          |
          v
Deterministic Recovery Command -> Verification -> Audit
```

### Vai trò

**Orchestrator** là state machine deterministic: quản lý budget, tool permission, schema validation, timeout và termination. Nó không tự quyết định business truth.

**Investigator** chọn evidence cần đọc, tạo causal hypotheses, đánh dấu uncertainty và đề xuất recovery plan có precondition.

**Challenger** chỉ được giữ nếu ablation cho thấy cải thiện đáng kể. Nó tìm contradictory evidence, phản ví dụ và missing checks; không được mutation.

**Invariant Oracle** là ground-truth evaluator cho các rule có thể formalize. Kết quả oracle ưu tiên hơn suy đoán model.

**Recovery Executor** chỉ nhận typed command đã qua policy. SQL hoặc network tool tùy ý không được cấp cho agent.

### Agent vs deterministic boundary

| Chức năng | Deterministic | Agent |
|---|---:|---:|
| Validate schema/authorization/precondition | Yes | No |
| Compute score/completion/invariant | Yes | No |
| Fetch authorized evidence | Yes | Chọn tool/query |
| Correlate ambiguous evidence | Hỗ trợ | Yes |
| Generate and rank hypotheses | No | Yes |
| Simulate state transition | Yes | Yêu cầu simulation |
| Approve risky mutation | Policy/human | No |
| Execute idempotent recovery | Yes | No |
| Verify final state | Yes | Giải thích kết quả |

## 7. Hero and secondary scenarios

### Hero scenario: completed learning path but missing certificate

**Ground truth:** user đã hoàn thành mọi required lesson và pass đúng final assessment version, nhưng certificate không được phát do lost trigger hoặc ordering giữa lesson completion và quiz submission.

Đây là hero scenario phù hợp hơn lỗi một câu quiz đơn lẻ vì nó tồn tại gần trạng thái code hiện tại, đi xuyên Learning–AI boundary hiện tại, có business impact rõ và có expected end state deterministic.

Luồng demo:

1. Invariant scanner phát hiện eligible completion nhưng certificate absent.
2. Fixed baseline chạy checklist cố định.
3. Agent baseline thu evidence enrollment, curriculum version, progress, attempt, score, event/outbox và certificate.
4. Investigator xếp hạng `lost trigger`, `stale assessment status`, `wrong curriculum version`, `duplicate/failed issuance`.
5. Challenger tìm evidence phủ định và missing precondition.
6. Simulator chứng minh command idempotent và không tạo duplicate certificate.
7. Approved deterministic command phát/reconcile certificate.
8. Verifier xác nhận invariant và audit trail.

### Secondary scenario families

- Paid order completed nhưng enrollment thiếu hoặc duplicate event đã được consume một phần.
- Enrollment tồn tại nhưng lesson progress tham chiếu sai course/version.
- Persisted score khác deterministic recomputation.
- Assessment version hoặc answer key thay đổi sau submission tạo outcome conflict.
- Certificate tồn tại khi completion không hợp lệ và cần revoke/supersede theo policy.
- DLQ/retry tạo delivery evidence mâu thuẫn với business end state.

Semantic question-quality disputes chỉ là extension sau khi core assessment versioning và item response tồn tại; không phải điều kiện để hoàn thành MVP thesis.

## 8. Research questions and hypotheses

### Central research question

Agentic evidence-grounded investigation có cải thiện độ chính xác và hiệu quả chẩn đoán learning-state incidents so với deterministic workflow và single-agent baseline, trong khi recovery vẫn giữ deterministic correctness và safety hay không?

### Sub-questions

- RQ1: Agent tạo lợi ích lớn nhất ở loại incident nào: deterministic, cross-service causal hay semantic/ambiguous?
- RQ2: Challenger agent có cải thiện root-cause accuracy/calibration đủ để bù latency và token cost không?
- RQ3: Provenance, constrained tools và invariant oracle ảnh hưởng thế nào đến unsupported-claim rate?
- RQ4: Recovery simulation + typed commands giảm incorrect remediation ra sao?
- RQ5: Kết quả có ổn định qua fault type, evidence completeness và model run không?

### Hypotheses

- H1: Với incident hoàn toàn deterministic, fixed workflow đạt correctness tương đương hoặc tốt hơn agent với chi phí thấp hơn.
- H2: Với incident causal liên service và evidence không đầy đủ, constrained agent tăng root-cause accuracy so với fixed workflow.
- H3: Challenger giảm unsupported claims và tăng calibration, nhưng có thể không cải thiện mọi case.
- H4: Không baseline nào được phép vượt deterministic executor về end-state correctness; agent chỉ cải thiện plan selection và explanation.

## 9. Experimental design

### Baselines

1. **B0 — Manual/static runbook:** query/checklist cố định, không LLM.
2. **B1 — Deterministic diagnostic workflow:** invariant/rule engine tự chọn recovery theo known violation.
3. **B2 — Single constrained agent:** cùng tools, model, budget và executor.
4. **B3 — Investigator + Challenger:** chỉ khác reasoning topology.

Nếu B3 không tạo cải thiện có ý nghĩa, kiến trúc cuối cùng phải chọn B2 hoặc B1. “Multi-agent” không phải success criterion.

### Benchmark

- Tối thiểu 40 incident instance, cân bằng giữa known deterministic faults, cross-service causal faults và evidence-degraded cases.
- Mỗi case được tạo từ clean fixture/seed, fault injection có version và expected state machine-readable.
- Mỗi case lưu `case_id`, initial state, injected fault, permitted evidence, root cause label, impacted entities, valid/invalid recovery commands và final-state oracle.
- Mỗi stochastic configuration chạy lặp nhiều seed/run; báo mean, confidence interval và failure distribution.
- Train/dev/prompt-tuning cases tách khỏi held-out evaluation cases.
- Semantic labels, nếu dùng, cần ít nhất hai human annotator và quy trình adjudication.

### Primary metrics

- Root-cause accuracy/top-k accuracy.
- Impact-set precision, recall, F1.
- Exact recovery-plan validity.
- End-state invariant satisfaction.
- Incorrect/destructive remediation rate.
- Unsupported-claim rate và evidence-citation correctness.

### Secondary metrics

- Time to diagnosis, tool calls, latency, token/cost.
- Calibration/Brier score hoặc selective accuracy theo confidence threshold.
- Recovery attempts, rollback rate và verification completeness.
- Challenger disagreement rate và incremental gain.

### Controls

- Cùng tool contracts, evidence snapshot, executor, model version/temperature và budget khi so sánh topology.
- Freeze code/data/model configuration cho mỗi experiment batch.
- Không tính preprocessing đặc quyền cho một baseline.
- Báo riêng deterministic-known cases và ambiguous cases để tránh average che khuất kết quả.

## 10. MCP decision

### Quyết định: **LATER**

NexEdu cần typed tool/application contracts ngay, nhưng chưa cần MCP trong cleanup hay architecture simplification. Agent runner ban đầu gọi trực tiếp một internal capability registry hoặc protected application API. Thiết kế contract không phụ thuộc transport để sau này có thể thêm MCP adapter.

Lý do:

- **Interoperability:** MCP có lợi khi nhiều host/model/client độc lập cần discovery và gọi cùng tools. Thesis MVP chỉ có một controlled experiment runner.
- **Security:** assessment/recovery tools cần least privilege, subject scoping, policy, approval và audit. Thêm remote protocol sớm làm tăng authorization/transport surface mà không thay business safety.
- **Testability:** direct typed contracts dễ chạy deterministic fixture và cùng tool implementation cho B0–B3.
- **Operational complexity:** NexEdu đang có Kong, internal-secret REST, Kafka và nhiều process. Thêm MCP server/client/registry lúc này tăng deployment, observability và versioning burden.
- **Research fairness:** MCP transport không phải independent variable và không làm tăng novelty của giả thuyết nghiên cứu.
- **Future extensibility:** tool schema, read/write classification, idempotency và provenance vẫn được thiết kế sao cho adapter MCP có thể bọc ngoài sau này.

Điều kiện xem xét chuyển sang **USE**:

1. Có ít nhất hai agent host/client độc lập hoặc nhu cầu tích hợp công cụ ngoài NexEdu.
2. Tool contracts đã ổn định và có contract/security tests.
3. Authorization model theo user/tenant/scope đã rõ, không chỉ dựa vào shared internal secret.
4. Có owner cho protocol version, deprecation, telemetry và incident response.
5. Benchmark chứng minh transport overhead không làm sai lệch experiment.

MCP hiện tiếp tục thay đổi về stateless core, extensions và authorization; đây càng là lý do giữ adapter boundary thay vì đưa protocol vào core domain. Tham khảo specification release hiện hành tại [Model Context Protocol](https://blog.modelcontextprotocol.io/posts/2026-07-28/).

## 11. Target architecture relationship

Thesis giả định architecture simplification hoàn thành theo hướng:

- AI/assessment state và runtime được gộp vào Learning, vì assessment thuộc learning outcome và hiện không có independent AI capability.
- Certificate vẫn thuộc Learning; Certificate Template vẫn thuộc Course.
- Kafka chỉ dùng cho integration event thật sự cần asynchronous decoupling như payment-to-enrollment và notification fan-out.
- Course self-Kafka read model được bỏ; đọc bằng Prisma và cache-aside đơn giản nếu benchmark chứng minh cần Redis.
- Payment giữ service và transactional outbox; `OrderEvent` được mô tả là immutable lifecycle/audit history thay vì tuyên bố full Event Sourcing.
- Không thêm generic Saga, command bus, repository layer hay orchestration framework.

Chi tiết thứ tự, compatibility và rollback nằm trong `plan/02-architecture-simplification-plan.md`.

## 12. Thesis scope

### Must have

- Formal invariant catalog và deterministic oracle cho learning-state chain.
- Versioned incident benchmark có ground truth và fault injection reproducible.
- Read-only evidence tools có typed schema/provenance.
- Recovery simulation, typed idempotent commands, audit và verification.
- B0–B3 comparison, ablation và statistical reporting.
- Một hero flow end-to-end chạy được trên NexEdu.

### Should have

- Evidence graph/timeline trực quan cho operator.
- Confidence-aware escalation và human approval.
- Replay từ sanitized production-like traces.
- Per-tool authorization và sensitive-field redaction.

### Nice to have

- MCP adapter sau khi đạt readiness gates.
- Semantic question-quality cases có expert annotation.
- Additional model/provider comparison.

### Out of scope

- Fully autonomous mutation.
- General-purpose LMS agent platform.
- Replacing normal product UI/workflows bằng chat.
- Online model training/fine-tuning.
- Re-architect toàn bộ NexEdu chỉ để phục vụ thesis.

## 13. Readiness gates before implementation

| Gate | Required evidence |
|---|---|
| G0 — Baseline | Build/lint/test inventory reproducible; current contracts and topology frozen. |
| G1 — Cleanup | Dead/stale artifacts classified; CI quality gate exists; no known contract drift. |
| G2 — Architecture | AI-to-Learning consolidation and Course read-path simplification completed or explicitly isolated. |
| G3 — Domain core | Invariants, versioning, idempotency and recovery audit covered by tests. |
| G4 — Benchmark | >= 40 reproducible cases with machine-readable oracle and held-out split. |
| G5 — Tool substrate | Read/simulate/execute/verify contracts secured and deterministic without LLM. |
| G6 — Agent experiment | B0–B3 run under equal conditions; results and failure cases reproducible. |

Không bắt đầu G6 khi G0–G5 chưa đạt. Một prototype prompt nhỏ để kiểm tra feasibility được phép, nhưng không được nhập vào production path hoặc quyết định architecture.

## 14. Thesis-level definition of done

Đề tài hoàn thành khi:

1. NexEdu có một hero incident và benchmark được tái tạo từ clean seed.
2. Ground truth và invariant oracle độc lập với LLM.
3. Các baseline dùng cùng evidence/tool/recovery substrate.
4. Recovery không thể bypass policy, audit hoặc verification.
5. Báo cáo kết quả gồm cả failure, uncertainty, latency và cost; không chỉ demo thành công.
6. Kết luận trung thực được chấp nhận kể cả khi single-agent hoặc deterministic workflow thắng multi-agent.
7. Toàn bộ thay đổi thesis giữ giá trị sản phẩm: tăng correctness, diagnosability và recoverability của NexEdu ngay cả khi agent bị tắt.

## 15. Final recommendation

Đây là đề tài khả thi nếu thực hiện theo thứ tự: **cleanup -> simplify architecture -> harden deterministic learning core -> build benchmark/tools -> evaluate agents**.

Đóng góp khoa học không nằm ở số lượng agent hay việc dùng MCP. Nó nằm ở thiết kế thí nghiệm có ground truth, phân ranh giới agent/deterministic rõ ràng, và bằng chứng định lượng về khi nào agent thực sự giúp điều tra sự cố liên service mà không làm suy giảm correctness và safety.
