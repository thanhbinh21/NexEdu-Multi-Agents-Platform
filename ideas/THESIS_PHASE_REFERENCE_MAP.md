# NexEdu Thesis Phase Reference Map

> Vai trò: master roadmap cấp cao cho toàn bộ quá trình phân tích và thực hiện khóa luận.  
> Thesis direction: [DETAI_reliable_assessment_and_incident_mas_thesis.md](./DETAI_reliable_assessment_and_incident_mas_thesis.md).  
> Nguyên tắc xuyên suốt: **NexEdu-first, Reliability-first, Agent-second**.  
> Tài liệu này mô tả `problem → analysis → decision → outcome`; không phải implementation plan, task list hay bằng chứng rằng một phase đã hoàn thành.

## 1. Thesis North Star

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

### Research problem

Trong LMS microservices, local operation có thể thành công nhưng learning outcome toàn cục vẫn sai do event ordering, lost trigger, duplicate delivery, stale version, partial migration hoặc historical inconsistency. Deterministic rules có thể xác định vi phạm đã biết nhưng không phải lúc nào cũng giải thích tốt chuỗi nguyên nhân khi evidence phân tán, thiếu hoặc mâu thuẫn. LLM linh hoạt hơn trong hypothesis formation nhưng có rủi ro hallucination, unsupported claim và unsafe remediation.

Bài toán không phải “xây nhiều agent”, mà là xác định **khi nào agent tạo incremental investigation value và bằng điều kiện an toàn nào**.

### Expected contributions

- Một reliability/domain model rõ cho learning outcome của NexEdu.
- Invariant oracle và ground truth độc lập với LLM.
- Benchmark incident có thể tái tạo, có causal label và expected end state.
- Evidence/recovery capabilities dùng chung cho deterministic và agent baselines.
- Controlled comparison giữa static/manual workflow, deterministic workflow, single constrained agent và optional challenger topology.
- Bằng chứng định lượng về accuracy, safety, unsupported claims, latency và cost; kết luận được chấp nhận ngay cả khi agent không thắng.

### Không phải mục tiêu của thesis

- Generic autonomous LMS operator hoặc hệ AIOps tổng quát.
- Agent tự quyết business truth hoặc tự sửa dữ liệu bằng SQL.
- Dùng multi-agent như success criterion.
- LLM thay invariant, grading, completion hoặc authorization rule.
- MCP, vector database, knowledge graph hay fine-tuning như core contribution.
- Full CQRS, Event Sourcing, Saga hoặc framework hóa toàn bộ NexEdu.

## 2. Overall Phase Map

```text
Phase 1 — Problem Framing and Current-System Baseline
                          ↓
Phase 2 — Architecture Readiness and Scope Isolation
                          ↓
Phase 3 — Deterministic Learning-State Domain Core
                          ↓
Phase 4 — Incident Taxonomy, Benchmark and Ground Truth
                          ↓
Phase 5 — Deterministic Evidence and Recovery Substrate
                          ↓
Phase 6 — Constrained Agent Investigation Design
                          ↓
Phase 7 — Controlled Experiment and Evaluation
                          ↓
Phase 8 — Synthesis, Thesis Argument and Handoff
```

Dependency logic:

- Phase 1 xác định đúng hệ thống và research problem trước khi chọn target architecture.
- Phase 2 loại hoặc cô lập accidental complexity để thesis không đo lỗi của một baseline đang thay đổi.
- Phase 3 xác lập correctness độc lập với agent.
- Phase 4 biến failure assumptions thành benchmark và ground truth có thể kiểm chứng.
- Phase 5 cung cấp cùng evidence/recovery surface cho mọi baseline.
- Phase 6 chỉ thêm reasoning topology sau khi tools và safety boundary ổn định.
- Phase 7 so sánh các baseline trong điều kiện công bằng.
- Phase 8 chuyển kết quả thành research claim có giới hạn, reproducibility package và product handoff.

Không phase nào được coi là hoàn tất chỉ vì có tài liệu. Exit criteria yêu cầu mức độ rõ ràng và evidence phù hợp với loại phase; trạng thái thực thi được theo dõi trong plan riêng của từng phase.

## 3. Detailed Phase Reference

### Phase 1 — Problem Framing and Current-System Baseline

**Purpose**

Xác lập NexEdu hiện đang vận hành như thế nào, learning-state incident nào thực sự có business impact và câu hỏi nghiên cứu nào đủ hẹp để đánh giá.

**Why this phase is needed**

Nếu baseline sai hoặc trộn current state với target state, các phase sau có thể tối ưu một kiến trúc không tồn tại, biến technical debt thành research novelty hoặc chọn scenario không thể tạo ground truth.

**What needs to be clarified**

- Ai là đối tượng hưởng lợi trực tiếp: operator/developer điều tra incident, người học bị sai outcome, hay cả hai với vai trò khác nhau?
- Learning outcome hiện phân tán qua những bounded context, database, event và synchronous dependency nào?
- Failure nào là known deterministic violation; failure nào có ambiguity/causal uncertainty đáng để nghiên cứu agent?
- Hero scenario nào đủ gần live code, có impact rõ và expected state deterministic?
- Thesis đánh giá investigation quality, recovery selection hay cả hai; đâu là primary outcome?
- Current documentation nào là historical snapshot, current truth hoặc target proposal?

**Key decisions**

- Chốt central research question và đơn vị phân tích của một incident case.
- Chọn hero scenario chính và giới hạn secondary scenario families.
- Tách product reliability work khỏi agent research contribution.
- Xác định phạm vi current architecture được freeze làm baseline.

**Goal / Expected outcome**

Có một problem statement, research question, scope boundary, current-system map và hero scenario nhất quán với live NexEdu.

**Exit criteria**

- Current-state claims trace được tới code/config/test hoặc được đánh dấu unknown.
- Hero scenario có business impact, causal boundary và expected end state rõ.
- Research question không mặc định agent hoặc multi-agent tốt hơn.
- In-scope/out-of-scope đủ rõ để ngăn thesis mở rộng thành generic platform.
- Các stakeholder chính hiểu cùng một định nghĩa về “incident”, “investigation” và “successful outcome”.

**Dependencies**

Không phụ thuộc phase thesis trước đó. Tạo nền tảng cho Phase 2 và quyết định phạm vi mọi phase sau.

**Possible future plans**

```text
Phase 1
    ├── Plan: Current-system evidence audit
    ├── Plan: Research-question refinement
    ├── Plan: Hero-scenario validation
    └── Plan: Thesis scope and terminology alignment
```

### Phase 2 — Architecture Readiness and Scope Isolation

**Purpose**

Đưa kiến trúc nền về trạng thái đủ ổn định để research artifacts không phụ thuộc vào service boundary, compatibility path hoặc failure mode sắp bị loại bỏ.

**Why this phase is needed**

Nếu architecture còn dịch chuyển trong khi xây domain core hoặc benchmark, ground truth sẽ bị đổi giữa experiment batches; kết quả có thể phản ánh migration debt thay vì giá trị của investigation method.

**What needs to be clarified**

- Assessment thuộc Learning hay còn một independent AI bounded context có lý do tồn tại?
- Course read path nào là authoritative và cache/Kafka còn vai trò gì?
- Event nào là integration event thật sự; event nào chỉ đồng bộ nội bộ không cần thiết?
- DLQ, outbox, retry và reconciliation có owner nào?
- Compatibility path nào cần giữ, trong bao lâu và bằng evidence nào mới được retire?
- Neon Serverless có đáp ứng migration, correctness và experimental reproducibility; điều kiện escalation sang local PostgreSQL là gì?

**Key decisions**

- Chốt service/data ownership của assessment và certificate.
- Chốt authoritative read/write path cho Course và Learning outcome.
- Chốt minimal event catalog và DLQ ownership.
- Chốt architecture target dùng cho thesis, cùng intentional debt được cô lập thay vì sửa.
- Chốt readiness bar để freeze baseline cho research.

**Goal / Expected outcome**

Có một target architecture ổn định, ít accidental complexity, giữ đúng database-per-service và có compatibility/rollback boundary rõ.

**Exit criteria**

- Build, test, contract và migration/config gates của baseline đạt mức đã thống nhất.
- Assessment–Learning ownership không còn mâu thuẫn giữa source, runtime và tài liệu.
- Không còn self-integration path làm sai lệch incident model được chọn.
- Event/DLQ owner và public/internal contract được xác định.
- Remaining architecture debt có owner, risk và lý do không ảnh hưởng research validity.
- Baseline được định danh để các experiment sau không chạy trên moving target.

**Dependencies**

Phụ thuộc Phase 1 để biết architecture nào liên quan research question. Tạo nền tảng cho Phase 3 và freeze assumptions cho Phase 4.

**Possible future plans**

```text
Phase 2
    ├── Plan: Assessment ownership consolidation
    ├── Plan: Course read-path simplification
    ├── Plan: Event and DLQ ownership
    ├── Plan: Compatibility and rollback governance
    └── Plan: Architecture readiness verification
```

### Phase 3 — Deterministic Learning-State Domain Core

**Purpose**

Định nghĩa business truth của chuỗi enrollment–progress–assessment–completion–certificate bằng invariant, versioning, deterministic computation và safe recovery semantics độc lập với LLM.

**Why this phase is needed**

Không có deterministic truth thì không thể biết agent đúng hay sai, không thể tạo benchmark ground truth, và recovery sẽ biến thành model-generated mutation không kiểm toán được.

**What needs to be clarified**

- Invariant nào là universal, invariant nào phụ thuộc policy/product decision?
- Curriculum, assessment, grading rule và answer key được version hóa và tham chiếu thế nào về mặt domain?
- Completion là derived state, persisted aggregate hay kết hợp; nguồn authoritative là gì?
- Certificate issuance, revoke, supersede và reissue có lifecycle nào?
- Idempotency key và replay semantics của state transition/recovery là gì?
- Historical correction được biểu diễn append-only hay mutation có audit?
- Khi evidence thiếu hoặc version không xác định, oracle trả unknown, violation hay escalation?

**Key decisions**

- Phê duyệt invariant catalog và vocabulary chuẩn.
- Chốt version ownership và temporal semantics.
- Chốt deterministic completion/scoring/certificate rules.
- Chốt recovery command model, precondition, authorization, audit và verification semantics.
- Chốt cách biểu diễn uncertainty mà không để agent tự tạo business truth.

**Goal / Expected outcome**

Có một domain model và invariant oracle đủ để tính expected state, phát hiện violation và đánh giá end state mà không cần LLM.

**Exit criteria**

- Mỗi invariant có owner, input evidence, expected outcome và failure/unknown semantics.
- Cùng một versioned input luôn tạo cùng một oracle result.
- Score/completion/certificate validity có thể recompute hoặc giải thích bằng deterministic evidence.
- Recovery semantics idempotent, policy-bound và auditable.
- Agent không cần thiết để NexEdu đạt correctness cơ bản.

**Dependencies**

Phụ thuộc Phase 2 để ownership và architecture ổn định. Là prerequisite trực tiếp của Phase 4 và Phase 5.

**Possible future plans**

```text
Phase 3
    ├── Plan: Formalize learning-state invariants
    ├── Plan: Define curriculum and assessment versioning
    ├── Plan: Define completion and certificate lifecycle
    ├── Plan: Define recovery semantics and audit model
    └── Plan: Establish deterministic invariant oracle
```

### Phase 4 — Incident Taxonomy, Benchmark and Ground Truth

**Purpose**

Chuyển failure hypotheses thành tập incident có version, tái tạo được, có causal labels, permitted evidence và machine-readable expected outcome.

**Why this phase is needed**

Không có benchmark độc lập thì agent dễ được đánh giá bằng demo thuận lợi, subjective impression hoặc cases đã dùng để chỉnh prompt. Không có ground truth thì root-cause accuracy và recovery validity không đo được.

**What needs to be clarified**

- Taxonomy nào phân biệt deterministic-known, cross-service causal, evidence-degraded và semantic cases?
- Mỗi case cần initial state, fault, causal chain, impact set, valid/invalid recovery và final oracle ở mức nào?
- Evidence nào được phép lộ cho từng baseline và evidence degradation được kiểm soát ra sao?
- Case generation là synthetic, production-like hay trace-derived; mức external validity mong muốn là gì?
- Held-out split, repeated runs và sample size nào đủ trả lời research question?
- Semantic labels có cần human annotator; nếu có, agreement/adjudication được định nghĩa thế nào?

**Key decisions**

- Chốt incident taxonomy và benchmark coverage.
- Chốt ground-truth schema và versioning policy.
- Chốt train/dev/held-out separation.
- Chốt primary/secondary metrics và statistical reporting approach trước khi chạy experiment.
- Chốt case nào bị loại vì không có reliable oracle.

**Goal / Expected outcome**

Có benchmark specification và ground-truth protocol đủ để tái tạo cases, chấm mọi baseline công bằng và phát hiện failure thay vì chỉ ghi nhận demo success.

**Exit criteria**

- Mỗi case có stable identity, reproducible initial state và causal label.
- Ground truth do deterministic oracle hoặc approved annotation process tạo, không do LLM participant tự chấm.
- Valid/invalid recovery và impact set được định nghĩa trước experiment.
- Held-out evaluation không bị dùng để thiết kế prompt/policy.
- Benchmark bao phủ cả cases nơi deterministic workflow được kỳ vọng thắng.
- Metrics, confidence interval/repetition và exclusion policy được pre-specified.

**Dependencies**

Phụ thuộc Phase 3 cho invariant/oracle, đồng thời dùng architecture freeze từ Phase 2. Tạo evaluation contract cho Phase 5–7.

**Possible future plans**

```text
Phase 4
    ├── Plan: Define incident taxonomy
    ├── Plan: Design ground-truth schema
    ├── Plan: Build reproducible benchmark corpus
    ├── Plan: Define held-out and evidence-degradation protocol
    └── Plan: Pre-register metrics and analysis method
```

### Phase 5 — Deterministic Evidence and Recovery Substrate

**Purpose**

Cung cấp một capability surface thống nhất để inspect, evaluate, simulate, execute và verify; mọi baseline dùng cùng evidence và recovery boundary.

**Why this phase is needed**

Nếu agent có tools mạnh hơn deterministic baseline hoặc có privileged preprocessing, comparison không công bằng. Nếu recovery không có policy/audit boundary, experiment có thể gây end-state đúng ngẫu nhiên nhưng unsafe và không reproducible.

**What needs to be clarified**

- Evidence unit, provenance, timestamp/version và redaction cần biểu diễn thế nào?
- Tool nào read-only, idempotent hoặc destructive; subject/tenant/role scope là gì?
- Missing, stale, contradictory và unavailable evidence được trả về bằng contract nào?
- Simulation dự đoán state diff và kiểm tra precondition ở mức nào?
- Recovery approval, audit trail, rollback và post-verification có semantics gì?
- Capability contract cần transport-neutral đến đâu để direct runner và future MCP adapter dùng chung?

**Key decisions**

- Chốt evidence schema và provenance rules.
- Chốt capability taxonomy cùng authorization/safety class.
- Chốt simulation/execution/verification boundary.
- Chốt audit và policy requirements cho mọi mutation.
- Giữ MCP ở adapter decision gate; không đưa protocol field vào domain contract.

**Goal / Expected outcome**

Có deterministic substrate hoạt động không cần LLM, đủ để chạy static/manual và rule-based baselines cũng như phục vụ agent sau này.

**Exit criteria**

- Baseline không dùng LLM có thể inspect, evaluate và chọn/verify recovery cho known deterministic cases.
- Evidence có provenance, version và explicit missing/unknown state.
- Không participant nào bypass authorization, policy, simulation, audit hoặc verification.
- Recovery command idempotent và có machine-checkable precondition/outcome.
- Cùng capability contracts được cấp cho mọi experimental baseline.
- Core contracts không phụ thuộc MCP hay một model/provider cụ thể.

**Dependencies**

Phụ thuộc Phase 3 cho domain truth và Phase 4 cho evaluation needs. Là prerequisite bắt buộc của Phase 6 và Phase 7.

**Possible future plans**

```text
Phase 5
    ├── Plan: Evidence and provenance contracts
    ├── Plan: Invariant evaluation capabilities
    ├── Plan: Recovery simulation and command policy
    ├── Plan: Audit and verification semantics
    └── Plan: Capability security and contract validation
```

### Phase 6 — Constrained Agent Investigation Design

**Purpose**

Thiết kế agent như một reasoning participant có giới hạn: chọn evidence cần đọc, hình thành/rank hypothesis, biểu đạt uncertainty và đề xuất recovery plan để deterministic substrate kiểm tra.

**Why this phase is needed**

Agent được thêm quá sớm sẽ che lấp domain gaps. Agent không có constraint sẽ tạo unfair comparison, unsupported claims hoặc mutation vượt quyền. Phase riêng buộc mọi agent contribution phải dựa trên substrate đã kiểm chứng.

**What needs to be clarified**

- Agent tạo giá trị ở decision nào mà deterministic workflow chưa giải quyết tốt?
- Output schema cần evidence citation, confidence, alternatives và missing-evidence declaration ra sao?
- Orchestrator deterministic quản lý budget, termination, timeout và tool permission thế nào ở mức concept?
- Single agent là baseline chính hay target; challenger giải quyết failure mode cụ thể nào?
- Khi nào agent phải abstain/escalate thay vì đề xuất recovery?
- Model/provider variance được kiểm soát thế nào để topology là independent variable hợp lệ?
- MCP có tạo interoperability value thực hay chỉ tăng operational surface?

**Key decisions**

- Chốt agent responsibility và explicit non-responsibilities.
- Chốt structured investigation output và evidence-grounding requirement.
- Chốt single-agent baseline trước khi quyết định challenger/multi-agent.
- Chốt budget, termination, abstention và human-approval policy.
- Chốt MCP `LATER` hoặc mở adapter plan chỉ khi adoption gate đạt.

**Goal / Expected outcome**

Có agent investigation protocol tối thiểu, constrained và có thể so sánh; multi-agent chỉ là hypothesis cần ablation, không phải mục tiêu sản phẩm.

**Exit criteria**

- Agent không compute business truth, approve hoặc execute mutation.
- Mọi claim quan trọng trace được tới permitted evidence hoặc được đánh dấu unsupported/uncertain.
- Agent output có schema để chấm tự động bằng Phase 4 ground truth.
- Single-agent và challenger topology khác nhau ở reasoning topology, không khác tools/executor/data.
- Failure/abstention/timeout behavior được định nghĩa trước experiment.
- Không MCP dependency nếu chưa chứng minh có ít nhất một interoperability requirement phù hợp.

**Dependencies**

Phụ thuộc Phase 4 cho evaluation contract và Phase 5 cho safe tool surface. Tạo experimental treatments cho Phase 7.

**Possible future plans**

```text
Phase 6
    ├── Plan: Investigation output and grounding protocol
    ├── Plan: Single constrained-agent baseline
    ├── Plan: Challenger hypothesis and ablation design
    ├── Plan: Budget, abstention and escalation policy
    └── Plan: Optional MCP adoption review
```

### Phase 7 — Controlled Experiment and Evaluation

**Purpose**

Chạy controlled comparison để đo agent tạo giá trị ở đâu, chi phí/rủi ro gì và liệu challenger topology có incremental benefit hay không.

**Why this phase is needed**

Không có experiment công bằng, thesis chỉ chứng minh rằng một demo có thể chạy. Kết luận về agent hoặc multi-agent sẽ không có giá trị nếu baselines khác tools, evidence, budget hoặc recovery executor.

**What needs to be clarified**

- B0 manual/static, B1 deterministic, B2 single agent và B3 investigator+challenger được operationalize công bằng ra sao?
- Model version, temperature, tool budget, timeout và evidence snapshot được freeze thế nào?
- Repeated stochastic runs và run failure được xử lý ra sao?
- Primary metric nào quyết định research claim; secondary metric nào chỉ giải thích trade-off?
- Improvement nào đủ meaningful để bù latency, token cost và complexity?
- Unsupported claim, abstention, invalid recovery và destructive attempt được chấm thế nào?
- Negative/null result được diễn giải ra sao mà không đổi hypothesis sau khi thấy dữ liệu?

**Key decisions**

- Freeze experimental matrix và controlled variables.
- Freeze success thresholds, analysis method và reporting policy.
- Chốt ablation cần thiết cho provenance, oracle, challenger hoặc evidence degradation.
- Chốt criteria để giữ B3, chọn B2/B1 hoặc bác bỏ agent advantage.

**Goal / Expected outcome**

Có reproducible experimental results trả lời central RQ và sub-questions bằng accuracy, safety, calibration, latency/cost và failure analysis.

**Exit criteria**

- Mọi baseline dùng cùng benchmark split, evidence capabilities và deterministic executor.
- Experiment batch có immutable configuration và run metadata.
- Primary metrics, confidence interval và failure distribution được báo đầy đủ.
- Held-out cases chưa bị dùng trong prompt/policy tuning.
- Result bao gồm negative cases, unsupported claims, abstention và invalid remediation.
- Kết luận về multi-agent dựa trên incremental gain, không dựa trên kiến trúc mong muốn.

**Dependencies**

Phụ thuộc Phase 4 benchmark, Phase 5 substrate và Phase 6 treatments. Cung cấp evidence chính cho Phase 8.

**Possible future plans**

```text
Phase 7
    ├── Plan: Experimental environment freeze
    ├── Plan: Baseline and ablation execution
    ├── Plan: Metrics and statistical analysis
    ├── Plan: Failure and qualitative case analysis
    └── Plan: Reproducibility verification
```

### Phase 8 — Synthesis, Thesis Argument and Handoff

**Purpose**

Biến kết quả thành một research argument trung thực, xác định giới hạn khái quát hóa và bàn giao các reliability artifacts có giá trị lâu dài cho NexEdu.

**Why this phase is needed**

Kết quả kỹ thuật tự thân chưa trả lời research question. Nếu chỉ báo success cases hoặc giữ kiến trúc phức tạp dù ablation không ủng hộ, thesis sẽ overclaim và product phải gánh research scaffolding không tạo giá trị.

**What needs to be clarified**

- Evidence ủng hộ, bác bỏ hoặc giới hạn từng hypothesis như thế nào?
- Agent hữu ích cho fault family/evidence condition nào và không hữu ích ở đâu?
- Threats to validity gồm benchmark realism, model variance, annotation, environment và prompt tuning bias nào?
- Artifact nào là product reliability capability; artifact nào chỉ phục vụ experiment?
- Final architecture nên giữ B1, B2 hay B3; phần nào cần loại bỏ?
- Kết quả có generalize ngoài NexEdu hay chỉ là design knowledge/context-bound evidence?

**Key decisions**

- Chốt thesis claims ở đúng strength của evidence.
- Chốt final recommended investigation topology.
- Chốt product/research artifact retention và deprecation.
- Chốt reproducibility package, limitations và future work.
- Chốt MCP/multi-agent status sau kết quả, không theo kỳ vọng ban đầu.

**Goal / Expected outcome**

Có luận văn trả lời rõ research question, reproducibility package, traceability từ claim tới experiment và một handoff không làm NexEdu phụ thuộc vào agent để duy trì correctness.

**Exit criteria**

- Mỗi major claim trace được tới pre-specified metric hoặc qualitative evidence có method rõ.
- Null/negative result và failed cases được báo trung thực.
- Threats to internal/external/construct validity được phân tích.
- Reproducibility artifact đủ để chạy lại benchmark/experiment trong environment được mô tả.
- NexEdu vẫn có invariant/oracle/recovery value khi agent bị tắt.
- Final architecture không giữ challenger, MCP hoặc complexity không được evidence hỗ trợ.

**Dependencies**

Phụ thuộc Phase 7 results và traceability từ toàn bộ Phase 1–6. Kết thúc thesis và tạo input cho future product/research roadmap.

**Possible future plans**

```text
Phase 8
    ├── Plan: Results synthesis and hypothesis adjudication
    ├── Plan: Threats-to-validity analysis
    ├── Plan: Reproducibility and artifact packaging
    ├── Plan: Product handoff and research-code retirement
    └── Plan: Thesis writing, review and defense preparation
```

## 4. Critical Decision Gates

### Gate 1 — Problem and scope are researchable

Có đủ live-code evidence để phân biệt current failure, target architecture và research contribution chưa? Hero scenario có impact và deterministic expected state không?

### Gate 2 — Architecture is stable enough to freeze

Assessment ownership, Course read path, event/DLQ ownership và compatibility debt đã ổn định hoặc được cô lập để không làm benchmark drift chưa?

### Gate 3 — Deterministic correctness exists without an agent

Invariant, versioning, scoring/completion/certificate rules và recovery semantics đã đủ rõ để hệ thống đúng khi LLM bị tắt chưa?

### Gate 4 — Ground truth is independent and reproducible

Incident cases có causal labels, impact sets, valid/invalid recovery và final-state oracle độc lập với participant đang được đánh giá chưa?

### Gate 5 — Experimental comparison is fair

Mọi baseline có cùng evidence, capabilities, executor, data split và budget chưa? Có hidden privileged preprocessing nào không?

### Gate 6 — Agent has a justified reasoning role

Có class of incidents mà deterministic workflow chưa đủ nhưng vẫn có ground truth để đánh giá agent không? Nếu không, agent không nên là core treatment.

### Gate 7 — Challenger/multi-agent adds incremental value

B3 có cải thiện accuracy, calibration hoặc unsupported-claim rate đủ bù latency, cost và complexity so với B2 không? Nếu không, loại B3 khỏi final architecture.

### Gate 8 — MCP has a demonstrated adoption reason

Có nhiều independent hosts/clients hoặc interoperability need thật, tool contracts đã ổn định và authorization model đã đủ mạnh chưa? Nếu chưa, giữ MCP ở trạng thái `LATER`.

### Gate 9 — Evidence answers the research question

Experiment có đủ coverage, repetition và validity để chấp nhận/bác bỏ hypotheses không? Nếu không, mở rộng evidence chứ không hạ tiêu chuẩn kết luận.

### Gate 10 — Final claims do not exceed evidence

Luận văn có phân biệt correlation/diagnostic performance với causal/product generalization, báo negative results và giữ architecture tối giản theo evidence không?

## 5. Thesis Dependency Map

```text
NexEdu current-system understanding
                ↓
Research problem and scope boundary
                ↓
Architecture ownership and baseline freeze
                ↓
Deterministic learning-state invariants
                ↓
Versioned domain truth and safe recovery semantics
                ↓
Incident taxonomy and reproducible ground truth
                ↓
Transport-neutral evidence/recovery capabilities
                ↓
Deterministic and static baselines
                ↓
Single constrained-agent investigation
                ↓
Optional challenger/multi-agent ablation
                ↓
Controlled experiment under equal conditions
                ↓
Quantitative evaluation and failure analysis
                ↓
Research conclusion and NexEdu handoff
```

Cross-cutting dependencies:

```text
Security / authorization / audit ───────────────┐
Observability / provenance / traceability ─────┼──> Phase 3 through Phase 8
Reproducibility / version freeze ──────────────┤
Human approval for risky recovery ─────────────┘

MCP adapter ──> only after stable Phase 5 contracts and Gate 8 approval
Multi-agent ──> only after a valid Phase 6 single-agent baseline
Semantic assessment cases ──> only after versioned deterministic assessment truth
```

## 6. How to Use This Map

Khi bắt đầu một phase, yêu cầu:

> “Lấy Phase X trong `THESIS_PHASE_REFERENCE_MAP.md` ra và phân tích sâu.”

Lúc đó mới tạo phase-specific analysis/spec, implementation scope, task breakdown và execution sequence. Plan của phase phải chứng minh exit criteria tương ứng; không được tự tuyên bố phase hoàn tất chỉ vì đã tạo code hoặc tài liệu.

Nếu discovery trong một phase làm thay đổi north star, research question hoặc dependency order, cập nhật thesis direction trước, rồi cập nhật map bằng một decision có rationale. Không sửa ngầm các phase sau để hợp thức hóa implementation đã làm.

