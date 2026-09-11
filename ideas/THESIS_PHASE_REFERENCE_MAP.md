# Bản đồ tham chiếu các giai đoạn khóa luận NexEdu

> **HISTORICAL REFERENCE — 2026-09-06:** Đây không phải execution plan. Dependency và phase gates hiện hành nằm tại [`../docs/roadmap/ROADMAP.md`](../docs/roadmap/ROADMAP.md); thesis authority nằm tại [`../docs/research/CHARTER.md`](../docs/research/CHARTER.md).

> **Historical reference note:** The roadmap link below was canonical only at the historical date of this document. Current dependency and phase gates are [`../docs/roadmap/ROADMAP.md`](../docs/roadmap/ROADMAP.md).

> **Historical reference note — 2026-09-06:** The Phase 5–7 sequence below is superseded by the Phase 8–19 roadmap. Keep this file only for research-artifact provenance.

> Vai trò: roadmap tham chiếu cấp cao cho toàn bộ quá trình phân tích và thực hiện khóa luận.
> Định hướng đề tài: [DETAI_reliable_assessment_and_incident_mas_thesis.md](./DETAI_reliable_assessment_and_incident_mas_thesis.md).
> Nguyên tắc xuyên suốt: **NexEdu-first, Reliability-first, Agent-second**.
> Tài liệu này mô tả `vấn đề → phân tích → quyết định → kết quả`; không phải implementation plan, task list hay bằng chứng rằng một giai đoạn đã hoàn thành.

## 1. Định hướng trung tâm của đề tài

### Điều đề tài cần đánh giá

Đề tài đánh giá liệu một workflow điều tra sự cố có agent, bị ràng buộc bởi evidence có provenance, invariant oracle và deterministic recovery, có cải thiện khả năng xác định nguyên nhân và phạm vi ảnh hưởng của learning-state incidents so với workflow không dùng LLM hay không.

Chuỗi nghiệp vụ trung tâm là:

```text
Enrollment
    ↓
Lesson Progress
    ↓
Assessment Attempt
    ↓
Completion
    ↓
Certificate
```

### Vấn đề nghiên cứu

Trong LMS microservices, local operation có thể thành công nhưng learning outcome toàn cục vẫn sai do event ordering, lost trigger, duplicate delivery, stale version, partial migration hoặc historical inconsistency. Deterministic rules có thể xác định vi phạm đã biết nhưng không phải lúc nào cũng giải thích tốt chuỗi nguyên nhân khi evidence phân tán, thiếu hoặc mâu thuẫn. LLM linh hoạt hơn trong hypothesis formation nhưng có rủi ro hallucination, unsupported claim và unsafe remediation.

Bài toán không phải “xây nhiều agent”, mà là xác định **khi nào agent tạo incremental investigation value và bằng điều kiện an toàn nào**.

### Đóng góp kỳ vọng

- Một reliability/domain model rõ cho learning outcome của NexEdu.
- Invariant oracle và ground truth độc lập với LLM.
- Benchmark incident có thể tái tạo, có causal label và expected end state.
- Evidence/recovery capabilities dùng chung cho deterministic và agent baselines.
- Controlled comparison giữa static/manual workflow, deterministic workflow, single constrained agent và optional challenger topology.
- Bằng chứng định lượng về accuracy, safety, unsupported claims, latency và cost; kết luận được chấp nhận ngay cả khi agent không thắng.

### Không phải mục tiêu của đề tài

- Generic autonomous LMS operator hoặc hệ AIOps tổng quát.
- Agent tự quyết business truth hoặc tự sửa dữ liệu bằng SQL.
- Dùng multi-agent như success criterion.
- LLM thay invariant, grading, completion hoặc authorization rule.
- MCP, vector database, knowledge graph hay fine-tuning như core contribution.
- Full CQRS, Event Sourcing, Saga hoặc framework hóa toàn bộ NexEdu.

## 2. Sơ đồ các giai đoạn

```text
Giai đoạn 1 — Làm rõ vấn đề và baseline hệ thống hiện tại
                          ↓
Giai đoạn 2 — Sẵn sàng kiến trúc và cô lập phạm vi
                          ↓
Giai đoạn 3 — Lõi domain learning-state mang tính deterministic
                          ↓
Giai đoạn 4 — Phân loại incident, benchmark và ground truth
                          ↓
Giai đoạn 5 — Nền tảng evidence và recovery deterministic
                          ↓
Giai đoạn 6 — Thiết kế agent điều tra có ràng buộc
                          ↓
Giai đoạn 7 — Thí nghiệm có kiểm soát và đánh giá
                          ↓
Giai đoạn 8 — Tổng hợp, lập luận khóa luận và bàn giao
```

Logic phụ thuộc:

- Giai đoạn 1 xác định đúng hệ thống và vấn đề nghiên cứu trước khi chọn kiến trúc đích.
- Giai đoạn 2 loại hoặc cô lập accidental complexity để đề tài không đo lỗi của một baseline đang thay đổi.
- Giai đoạn 3 xác lập correctness độc lập với agent.
- Giai đoạn 4 biến các giả định về failure thành benchmark và ground truth có thể kiểm chứng.
- Giai đoạn 5 cung cấp cùng evidence/recovery surface cho mọi baseline.
- Giai đoạn 6 chỉ thêm reasoning topology sau khi tools và safety boundary ổn định.
- Giai đoạn 7 so sánh các baseline trong điều kiện công bằng.
- Giai đoạn 8 chuyển kết quả thành research claim có giới hạn, reproducibility package và product handoff.

Không giai đoạn nào được coi là hoàn tất chỉ vì có tài liệu. Điều kiện chuyển tiếp yêu cầu mức độ rõ ràng và evidence phù hợp; trạng thái thực thi được theo dõi trong plan riêng của từng giai đoạn.

## 3. Tham chiếu chi tiết theo giai đoạn

### Giai đoạn 1 — Làm rõ vấn đề và baseline hệ thống hiện tại

**Mục đích**

Xác lập NexEdu hiện đang vận hành như thế nào, learning-state incident nào thực sự có business impact và câu hỏi nghiên cứu nào đủ hẹp để đánh giá.

**Vì sao cần giai đoạn này**

Nếu baseline sai hoặc trộn current state với target state, các phase sau có thể tối ưu một kiến trúc không tồn tại, biến technical debt thành research novelty hoặc chọn scenario không thể tạo ground truth.

**Điều cần làm rõ**

- Ai là đối tượng hưởng lợi trực tiếp: operator/developer điều tra incident, người học bị sai outcome, hay cả hai với vai trò khác nhau?
- Learning outcome hiện phân tán qua những bounded context, database, event và synchronous dependency nào?
- Failure nào là known deterministic violation; failure nào có ambiguity/causal uncertainty đáng để nghiên cứu agent?
- Hero scenario nào đủ gần live code, có impact rõ và expected state deterministic?
- Thesis đánh giá investigation quality, recovery selection hay cả hai; đâu là primary outcome?
- Current documentation nào là historical snapshot, current truth hoặc target proposal?

**Quyết định chính**

- Chốt central research question và đơn vị phân tích của một incident case.
- Chọn hero scenario chính và giới hạn secondary scenario families.
- Tách product reliability work khỏi agent research contribution.
- Xác định phạm vi current architecture được freeze làm baseline.

**Mục tiêu / Kết quả kỳ vọng**

Có một problem statement, research question, scope boundary, current-system map và hero scenario nhất quán với live NexEdu.

**Điều kiện chuyển tiếp**

- Current-state claims trace được tới code/config/test hoặc được đánh dấu unknown.
- Hero scenario có business impact, causal boundary và expected end state rõ.
- Research question không mặc định agent hoặc multi-agent tốt hơn.
- In-scope/out-of-scope đủ rõ để ngăn thesis mở rộng thành generic platform.
- Các stakeholder chính hiểu cùng một định nghĩa về “incident”, “investigation” và “successful outcome”.

**Phụ thuộc**

Không phụ thuộc giai đoạn trước. Tạo nền tảng cho Giai đoạn 2 và quyết định phạm vi các giai đoạn sau.

**Các plan có thể tách sau này**

```text
Giai đoạn 1
    ├── Plan: Rà soát evidence của hệ thống hiện tại
    ├── Plan: Tinh chỉnh câu hỏi nghiên cứu
    ├── Plan: Xác thực hero scenario
    └── Plan: Thống nhất phạm vi và thuật ngữ đề tài
```

### Giai đoạn 2 — Sẵn sàng kiến trúc và cô lập phạm vi

**Mục đích**

Đưa kiến trúc nền về trạng thái đủ ổn định để research artifacts không phụ thuộc vào service boundary, compatibility path hoặc failure mode sắp bị loại bỏ.

**Vì sao cần giai đoạn này**

Nếu architecture còn dịch chuyển trong khi xây domain core hoặc benchmark, ground truth sẽ bị đổi giữa experiment batches; kết quả có thể phản ánh migration debt thay vì giá trị của investigation method.

**Điều cần làm rõ**

- Assessment thuộc Learning hay còn một independent AI bounded context có lý do tồn tại?
- Course read path nào là authoritative và cache/Kafka còn vai trò gì?
- Event nào là integration event thật sự; event nào chỉ đồng bộ nội bộ không cần thiết?
- DLQ, outbox, retry và reconciliation có owner nào?
- Compatibility path nào cần giữ, trong bao lâu và bằng evidence nào mới được retire?
- Neon Serverless có đáp ứng migration, correctness và experimental reproducibility; điều kiện escalation sang local PostgreSQL là gì?

**Quyết định chính**

- Chốt service/data ownership của assessment và certificate.
- Chốt authoritative read/write path cho Course và Learning outcome.
- Chốt minimal event catalog và DLQ ownership.
- Chốt architecture target dùng cho thesis, cùng intentional debt được cô lập thay vì sửa.
- Chốt readiness bar để freeze baseline cho research.

**Mục tiêu / Kết quả kỳ vọng**

Có một target architecture ổn định, ít accidental complexity, giữ đúng database-per-service và có compatibility/rollback boundary rõ.

**Điều kiện chuyển tiếp**

- Build, test, contract và migration/config gates của baseline đạt mức đã thống nhất.
- Assessment–Learning ownership không còn mâu thuẫn giữa source, runtime và tài liệu.
- Không còn self-integration path làm sai lệch incident model được chọn.
- Event/DLQ owner và public/internal contract được xác định.
- Remaining architecture debt có owner, risk và lý do không ảnh hưởng research validity.
- Baseline được định danh để các experiment sau không chạy trên moving target.

**Phụ thuộc**

Phụ thuộc Giai đoạn 1 để biết kiến trúc nào liên quan câu hỏi nghiên cứu. Tạo nền tảng cho Giai đoạn 3 và freeze assumptions cho Giai đoạn 4.

**Các plan có thể tách sau này**

```text
Giai đoạn 2
    ├── Plan: Hợp nhất ownership của assessment
    ├── Plan: Đơn giản hóa read path của Course
    ├── Plan: Xác định ownership cho event và DLQ
    ├── Plan: Quản trị compatibility và rollback
    └── Plan: Xác thực mức sẵn sàng của kiến trúc
```

### Giai đoạn 3 — Lõi domain learning-state mang tính deterministic

**Mục đích**

Định nghĩa business truth của chuỗi enrollment–progress–assessment–completion–certificate bằng invariant, versioning, deterministic computation và safe recovery semantics độc lập với LLM.

**Vì sao cần giai đoạn này**

Không có deterministic truth thì không thể biết agent đúng hay sai, không thể tạo benchmark ground truth, và recovery sẽ biến thành model-generated mutation không kiểm toán được.

**Điều cần làm rõ**

- Invariant nào là universal, invariant nào phụ thuộc policy/product decision?
- Curriculum, assessment, grading rule và answer key được version hóa và tham chiếu thế nào về mặt domain?
- Completion là derived state, persisted aggregate hay kết hợp; nguồn authoritative là gì?
- Certificate issuance, revoke, supersede và reissue có lifecycle nào?
- Idempotency key và replay semantics của state transition/recovery là gì?
- Historical correction được biểu diễn append-only hay mutation có audit?
- Khi evidence thiếu hoặc version không xác định, oracle trả unknown, violation hay escalation?

**Quyết định chính**

- Phê duyệt invariant catalog và vocabulary chuẩn.
- Chốt version ownership và temporal semantics.
- Chốt deterministic completion/scoring/certificate rules.
- Chốt recovery command model, precondition, authorization, audit và verification semantics.
- Chốt cách biểu diễn uncertainty mà không để agent tự tạo business truth.

**Mục tiêu / Kết quả kỳ vọng**

Có một domain model và invariant oracle đủ để tính expected state, phát hiện violation và đánh giá end state mà không cần LLM.

**Điều kiện chuyển tiếp**

- Mỗi invariant có owner, input evidence, expected outcome và failure/unknown semantics.
- Cùng một versioned input luôn tạo cùng một oracle result.
- Score/completion/certificate validity có thể recompute hoặc giải thích bằng deterministic evidence.
- Recovery semantics idempotent, policy-bound và auditable.
- Agent không cần thiết để NexEdu đạt correctness cơ bản.

**Phụ thuộc**

Phụ thuộc Giai đoạn 2 để ownership và kiến trúc ổn định. Là prerequisite trực tiếp của Giai đoạn 4 và Giai đoạn 5.

**Các plan có thể tách sau này**

```text
Giai đoạn 3
    ├── Plan: Chuẩn hóa invariant cho learning-state
    ├── Plan: Xác định versioning cho curriculum và assessment
    ├── Plan: Xác định lifecycle cho completion và certificate
    ├── Plan: Xác định recovery semantics và audit model
    └── Plan: Thiết lập invariant oracle deterministic
```

### Giai đoạn 4 — Phân loại incident, benchmark và ground truth

**Mục đích**

Chuyển failure hypotheses thành tập incident có version, tái tạo được, có causal labels, permitted evidence và machine-readable expected outcome.

**Vì sao cần giai đoạn này**

Không có benchmark độc lập thì agent dễ được đánh giá bằng demo thuận lợi, subjective impression hoặc cases đã dùng để chỉnh prompt. Không có ground truth thì root-cause accuracy và recovery validity không đo được.

**Điều cần làm rõ**

- Taxonomy nào phân biệt deterministic-known, cross-service causal, evidence-degraded và semantic cases?
- Mỗi case cần initial state, fault, causal chain, impact set, valid/invalid recovery và final oracle ở mức nào?
- Evidence nào được phép lộ cho từng baseline và evidence degradation được kiểm soát ra sao?
- Case generation là synthetic, production-like hay trace-derived; mức external validity mong muốn là gì?
- Held-out split, repeated runs và sample size nào đủ trả lời research question?
- Semantic labels có cần human annotator; nếu có, agreement/adjudication được định nghĩa thế nào?

**Quyết định chính**

- Chốt incident taxonomy và benchmark coverage.
- Chốt ground-truth schema và versioning policy.
- Chốt train/dev/held-out separation.
- Chốt primary/secondary metrics và statistical reporting approach trước khi chạy experiment.
- Chốt case nào bị loại vì không có reliable oracle.

**Mục tiêu / Kết quả kỳ vọng**

Có benchmark specification và ground-truth protocol đủ để tái tạo cases, chấm mọi baseline công bằng và phát hiện failure thay vì chỉ ghi nhận demo success.

**Điều kiện chuyển tiếp**

- Mỗi case có stable identity, reproducible initial state và causal label.
- Ground truth do deterministic oracle hoặc approved annotation process tạo, không do LLM participant tự chấm.
- Valid/invalid recovery và impact set được định nghĩa trước experiment.
- Held-out evaluation không bị dùng để thiết kế prompt/policy.
- Benchmark bao phủ cả cases nơi deterministic workflow được kỳ vọng thắng.
- Metrics, confidence interval/repetition và exclusion policy được pre-specified.

**Phụ thuộc**

Phụ thuộc Giai đoạn 3 cho invariant/oracle, đồng thời dùng architecture freeze từ Giai đoạn 2. Tạo evaluation contract cho Giai đoạn 5–7.

**Các plan có thể tách sau này**

```text
Giai đoạn 4
    ├── Plan: Xác định incident taxonomy
    ├── Plan: Thiết kế schema cho ground truth
    ├── Plan: Xây dựng benchmark corpus tái tạo được
    ├── Plan: Xác định protocol held-out và evidence degradation
    └── Plan: Chốt trước metrics và phương pháp phân tích
```

### Giai đoạn 5 — Nền tảng evidence và recovery deterministic

**Mục đích**

Cung cấp một capability surface thống nhất để inspect, evaluate, simulate, execute và verify; mọi baseline dùng cùng evidence và recovery boundary.

**Vì sao cần giai đoạn này**

Nếu agent có tools mạnh hơn deterministic baseline hoặc có privileged preprocessing, comparison không công bằng. Nếu recovery không có policy/audit boundary, experiment có thể gây end-state đúng ngẫu nhiên nhưng unsafe và không reproducible.

**Điều cần làm rõ**

- Evidence unit, provenance, timestamp/version và redaction cần biểu diễn thế nào?
- Tool nào read-only, idempotent hoặc destructive; subject/tenant/role scope là gì?
- Missing, stale, contradictory và unavailable evidence được trả về bằng contract nào?
- Simulation dự đoán state diff và kiểm tra precondition ở mức nào?
- Recovery approval, audit trail, rollback và post-verification có semantics gì?
- Capability contract cần transport-neutral đến đâu để direct runner và future MCP adapter dùng chung?

**Quyết định chính**

- Chốt evidence schema và provenance rules.
- Chốt capability taxonomy cùng authorization/safety class.
- Chốt simulation/execution/verification boundary.
- Chốt audit và policy requirements cho mọi mutation.
- Giữ MCP ở adapter decision gate; không đưa protocol field vào domain contract.

**Mục tiêu / Kết quả kỳ vọng**

Có deterministic substrate hoạt động không cần LLM, đủ để chạy static/manual và rule-based baselines cũng như phục vụ agent sau này.

**Điều kiện chuyển tiếp**

- Baseline không dùng LLM có thể inspect, evaluate và chọn/verify recovery cho known deterministic cases.
- Evidence có provenance, version và explicit missing/unknown state.
- Không participant nào bypass authorization, policy, simulation, audit hoặc verification.
- Recovery command idempotent và có machine-checkable precondition/outcome.
- Cùng capability contracts được cấp cho mọi experimental baseline.
- Core contracts không phụ thuộc MCP hay một model/provider cụ thể.

**Phụ thuộc**

Phụ thuộc Giai đoạn 3 cho domain truth và Giai đoạn 4 cho evaluation needs. Là prerequisite bắt buộc của Giai đoạn 6 và Giai đoạn 7.

**Các plan có thể tách sau này**

```text
Giai đoạn 5
    ├── Plan: Contract cho evidence và provenance
    ├── Plan: Capability đánh giá invariant
    ├── Plan: Simulation recovery và command policy
    ├── Plan: Audit và verification semantics
    └── Plan: Security cho capability và xác thực contract
```

### Giai đoạn 6 — Thiết kế agent điều tra có ràng buộc

**Mục đích**

Thiết kế agent như một reasoning participant có giới hạn: chọn evidence cần đọc, hình thành/rank hypothesis, biểu đạt uncertainty và đề xuất recovery plan để deterministic substrate kiểm tra.

**Vì sao cần giai đoạn này**

Agent được thêm quá sớm sẽ che lấp domain gaps. Agent không có constraint sẽ tạo unfair comparison, unsupported claims hoặc mutation vượt quyền. Phase riêng buộc mọi agent contribution phải dựa trên substrate đã kiểm chứng.

**Điều cần làm rõ**

- Agent tạo giá trị ở decision nào mà deterministic workflow chưa giải quyết tốt?
- Output schema cần evidence citation, confidence, alternatives và missing-evidence declaration ra sao?
- Orchestrator deterministic quản lý budget, termination, timeout và tool permission thế nào ở mức concept?
- Single agent là baseline chính hay target; challenger giải quyết failure mode cụ thể nào?
- Khi nào agent phải abstain/escalate thay vì đề xuất recovery?
- Model/provider variance được kiểm soát thế nào để topology là independent variable hợp lệ?
- MCP có tạo interoperability value thực hay chỉ tăng operational surface?

**Quyết định chính**

- Chốt agent responsibility và explicit non-responsibilities.
- Chốt structured investigation output và evidence-grounding requirement.
- Chốt single-agent baseline trước khi quyết định challenger/multi-agent.
- Chốt budget, termination, abstention và human-approval policy.
- Chốt MCP `LATER` hoặc mở adapter plan chỉ khi adoption gate đạt.

**Mục tiêu / Kết quả kỳ vọng**

Có agent investigation protocol tối thiểu, constrained và có thể so sánh; multi-agent chỉ là hypothesis cần ablation, không phải mục tiêu sản phẩm.

**Điều kiện chuyển tiếp**

- Agent không compute business truth, approve hoặc execute mutation.
- Mọi claim quan trọng trace được tới permitted evidence hoặc được đánh dấu unsupported/uncertain.
- Agent output có schema để chấm tự động bằng Phase 4 ground truth.
- Single-agent và challenger topology khác nhau ở reasoning topology, không khác tools/executor/data.
- Failure/abstention/timeout behavior được định nghĩa trước experiment.
- Không MCP dependency nếu chưa chứng minh có ít nhất một interoperability requirement phù hợp.

**Phụ thuộc**

Phụ thuộc Giai đoạn 4 cho evaluation contract và Giai đoạn 5 cho safe tool surface. Tạo experimental treatments cho Giai đoạn 7.

**Các plan có thể tách sau này**

```text
Giai đoạn 6
    ├── Plan: Protocol output điều tra và evidence grounding
    ├── Plan: Baseline single-agent có ràng buộc
    ├── Plan: Hypothesis challenger và thiết kế ablation
    ├── Plan: Budget, abstention và escalation policy
    └── Plan: Review việc áp dụng MCP nếu cần
```

### Giai đoạn 7 — Thí nghiệm có kiểm soát và đánh giá

**Mục đích**

Chạy controlled comparison để đo agent tạo giá trị ở đâu, chi phí/rủi ro gì và liệu challenger topology có incremental benefit hay không.

**Vì sao cần giai đoạn này**

Không có experiment công bằng, thesis chỉ chứng minh rằng một demo có thể chạy. Kết luận về agent hoặc multi-agent sẽ không có giá trị nếu baselines khác tools, evidence, budget hoặc recovery executor.

**Điều cần làm rõ**

- B0 manual/static, B1 deterministic, B2 single agent và B3 investigator+challenger được operationalize công bằng ra sao?
- Model version, temperature, tool budget, timeout và evidence snapshot được freeze thế nào?
- Repeated stochastic runs và run failure được xử lý ra sao?
- Primary metric nào quyết định research claim; secondary metric nào chỉ giải thích trade-off?
- Improvement nào đủ meaningful để bù latency, token cost và complexity?
- Unsupported claim, abstention, invalid recovery và destructive attempt được chấm thế nào?
- Negative/null result được diễn giải ra sao mà không đổi hypothesis sau khi thấy dữ liệu?

**Quyết định chính**

- Freeze experimental matrix và controlled variables.
- Freeze success thresholds, analysis method và reporting policy.
- Chốt ablation cần thiết cho provenance, oracle, challenger hoặc evidence degradation.
- Chốt criteria để giữ B3, chọn B2/B1 hoặc bác bỏ agent advantage.

**Mục tiêu / Kết quả kỳ vọng**

Có reproducible experimental results trả lời central RQ và sub-questions bằng accuracy, safety, calibration, latency/cost và failure analysis.

**Điều kiện chuyển tiếp**

- Mọi baseline dùng cùng benchmark split, evidence capabilities và deterministic executor.
- Experiment batch có immutable configuration và run metadata.
- Primary metrics, confidence interval và failure distribution được báo đầy đủ.
- Held-out cases chưa bị dùng trong prompt/policy tuning.
- Result bao gồm negative cases, unsupported claims, abstention và invalid remediation.
- Kết luận về multi-agent dựa trên incremental gain, không dựa trên kiến trúc mong muốn.

**Phụ thuộc**

Phụ thuộc benchmark của Giai đoạn 4, substrate của Giai đoạn 5 và treatments của Giai đoạn 6. Cung cấp evidence chính cho Giai đoạn 8.

**Các plan có thể tách sau này**

```text
Giai đoạn 7
    ├── Plan: Freeze experimental environment
    ├── Plan: Thực thi baseline và ablation
    ├── Plan: Metrics và phân tích thống kê
    ├── Plan: Phân tích failure và case định tính
    └── Plan: Xác thực reproducibility
```

### Giai đoạn 8 — Tổng hợp, lập luận khóa luận và bàn giao

**Mục đích**

Biến kết quả thành một research argument trung thực, xác định giới hạn khái quát hóa và bàn giao các reliability artifacts có giá trị lâu dài cho NexEdu.

**Vì sao cần giai đoạn này**

Kết quả kỹ thuật tự thân chưa trả lời research question. Nếu chỉ báo success cases hoặc giữ kiến trúc phức tạp dù ablation không ủng hộ, thesis sẽ overclaim và product phải gánh research scaffolding không tạo giá trị.

**Điều cần làm rõ**

- Evidence ủng hộ, bác bỏ hoặc giới hạn từng hypothesis như thế nào?
- Agent hữu ích cho fault family/evidence condition nào và không hữu ích ở đâu?
- Threats to validity gồm benchmark realism, model variance, annotation, environment và prompt tuning bias nào?
- Artifact nào là product reliability capability; artifact nào chỉ phục vụ experiment?
- Final architecture nên giữ B1, B2 hay B3; phần nào cần loại bỏ?
- Kết quả có generalize ngoài NexEdu hay chỉ là design knowledge/context-bound evidence?

**Quyết định chính**

- Chốt thesis claims ở đúng strength của evidence.
- Chốt final recommended investigation topology.
- Chốt product/research artifact retention và deprecation.
- Chốt reproducibility package, limitations và future work.
- Chốt MCP/multi-agent status sau kết quả, không theo kỳ vọng ban đầu.

**Mục tiêu / Kết quả kỳ vọng**

Có luận văn trả lời rõ research question, reproducibility package, traceability từ claim tới experiment và một handoff không làm NexEdu phụ thuộc vào agent để duy trì correctness.

**Điều kiện chuyển tiếp**

- Mỗi major claim trace được tới pre-specified metric hoặc qualitative evidence có method rõ.
- Null/negative result và failed cases được báo trung thực.
- Threats to internal/external/construct validity được phân tích.
- Reproducibility artifact đủ để chạy lại benchmark/experiment trong environment được mô tả.
- NexEdu vẫn có invariant/oracle/recovery value khi agent bị tắt.
- Final architecture không giữ challenger, MCP hoặc complexity không được evidence hỗ trợ.

**Phụ thuộc**

Phụ thuộc kết quả Giai đoạn 7 và traceability từ toàn bộ Giai đoạn 1–6. Kết thúc đề tài và tạo input cho product/research roadmap sau này.

**Các plan có thể tách sau này**

```text
Giai đoạn 8
    ├── Plan: Tổng hợp kết quả và đánh giá hypothesis
    ├── Plan: Phân tích threats to validity
    ├── Plan: Đóng gói reproducibility và artifact
    ├── Plan: Bàn giao product và loại bỏ research code không cần thiết
    └── Plan: Viết, review và chuẩn bị bảo vệ khóa luận
```

## 4. Các cổng quyết định quan trọng

### Cổng 1 — Vấn đề và phạm vi có thể nghiên cứu

Có đủ live-code evidence để phân biệt current failure, target architecture và research contribution chưa? Hero scenario có impact và deterministic expected state không?

### Cổng 2 — Kiến trúc đủ ổn định để freeze

Assessment ownership, Course read path, event/DLQ ownership và compatibility debt đã ổn định hoặc được cô lập để không làm benchmark drift chưa?

### Cổng 3 — Correctness deterministic tồn tại không cần agent

Invariant, versioning, scoring/completion/certificate rules và recovery semantics đã đủ rõ để hệ thống đúng khi LLM bị tắt chưa?

### Cổng 4 — Ground truth độc lập và tái tạo được

Incident cases có causal labels, impact sets, valid/invalid recovery và final-state oracle độc lập với participant đang được đánh giá chưa?

### Cổng 5 — So sánh thực nghiệm công bằng

Mọi baseline có cùng evidence, capabilities, executor, data split và budget chưa? Có hidden privileged preprocessing nào không?

### Cổng 6 — Agent có vai trò reasoning được chứng minh là cần thiết

Có class of incidents mà deterministic workflow chưa đủ nhưng vẫn có ground truth để đánh giá agent không? Nếu không, agent không nên là core treatment.

### Cổng 7 — Challenger/multi-agent có giá trị tăng thêm

B3 có cải thiện accuracy, calibration hoặc unsupported-claim rate đủ bù latency, cost và complexity so với B2 không? Nếu không, loại B3 khỏi final architecture.

### Cổng 8 — Có lý do áp dụng MCP đã được chứng minh

Có nhiều independent hosts/clients hoặc interoperability need thật, tool contracts đã ổn định và authorization model đã đủ mạnh chưa? Nếu chưa, giữ MCP ở trạng thái `LATER`.

### Cổng 9 — Evidence trả lời được câu hỏi nghiên cứu

Experiment có đủ coverage, repetition và validity để chấp nhận/bác bỏ hypotheses không? Nếu không, mở rộng evidence chứ không hạ tiêu chuẩn kết luận.

### Cổng 10 — Kết luận không vượt quá evidence

Luận văn có phân biệt correlation/diagnostic performance với causal/product generalization, báo negative results và giữ architecture tối giản theo evidence không?

## 5. Bản đồ phụ thuộc của đề tài

```text
Hiểu hệ thống NexEdu hiện tại
                ↓
Vấn đề nghiên cứu và ranh giới phạm vi
                ↓
Ownership kiến trúc và baseline freeze
                ↓
Invariant learning-state deterministic
                ↓
Domain truth theo version và recovery semantics an toàn
                ↓
Incident taxonomy và ground truth tái tạo được
                ↓
Capability evidence/recovery độc lập transport
                ↓
Baseline static và deterministic
                ↓
Điều tra bằng single-agent có ràng buộc
                ↓
Ablation challenger/multi-agent khi cần
                ↓
Thí nghiệm có kiểm soát trong điều kiện tương đương
                ↓
Đánh giá định lượng và phân tích failure
                ↓
Kết luận nghiên cứu và bàn giao cho NexEdu
```

Phụ thuộc xuyên suốt:

```text
Security / authorization / audit ───────────────┐
Observability / provenance / traceability ─────┼──> Giai đoạn 3 đến Giai đoạn 8
Reproducibility / version freeze ──────────────┤
Human approval for risky recovery ─────────────┘

MCP adapter ──> chỉ sau khi contract Giai đoạn 5 ổn định và Cổng 8 được thông qua
Multi-agent ──> chỉ sau khi có single-agent baseline hợp lệ ở Giai đoạn 6
Semantic assessment cases ──> chỉ sau khi assessment truth theo version đã deterministic
```

## 6. Cách sử dụng bản đồ này

Khi bắt đầu một phase, yêu cầu:

> “Lấy Giai đoạn X trong `THESIS_PHASE_REFERENCE_MAP.md` ra và phân tích sâu.”

Lúc đó mới tạo analysis/spec riêng cho giai đoạn, implementation scope, task breakdown và execution sequence. Plan của giai đoạn phải chứng minh điều kiện chuyển tiếp tương ứng; không được tự tuyên bố hoàn tất chỉ vì đã tạo code hoặc tài liệu.

Nếu discovery trong một giai đoạn làm thay đổi định hướng trung tâm, câu hỏi nghiên cứu hoặc thứ tự phụ thuộc, cập nhật thesis direction trước, rồi cập nhật map bằng một decision có rationale. Không sửa ngầm các giai đoạn sau để hợp thức hóa implementation đã làm.
