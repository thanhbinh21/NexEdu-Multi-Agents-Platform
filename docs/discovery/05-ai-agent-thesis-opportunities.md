# Product Thesis, AI/Agent Opportunities & Research Re-evaluation

> **SUPERSEDED — 2026-09-06:** This is a historical thesis/Agent re-evaluation snapshot. Current thesis direction is [`../research/CHARTER.md`](../research/CHARTER.md), current product strategy is [`../product/STRATEGY.md`](../product/STRATEGY.md), and current phase order is [`../roadmap/ROADMAP.md`](../roadmap/ROADMAP.md). Candidate Agent ideas remain research input only.

## 1. Product thesis đề xuất

> **NexEdu là nền tảng khóa học bất đồng bộ đặt độ tin cậy của learning outcome làm lõi: mọi enrollment, progress, assessment, completion và certificate đều có evidence có thể giải thích, replay và reconcile. AI hỗ trợ con người tạo nội dung và điều tra sự cố bằng proposal có provenance; AI không thay thế authorization, grading rule, payment fact hay credential decision.**

Thesis này cụ thể hơn “AI-native LMS” và khác biệt hơn một marketplace khóa học tổng quát. Nó tạo một spine chung cho product và research:

```text
Versioned learning definition
  → immutable learner evidence
  → deterministic decisions/reconciliation
  → observable incidents
  → evidence-grounded AI assistance
  → controlled multi-agent evaluation
```

## 2. Re-evaluation đề tài hiện tại

### Verdict

Hướng trong `ideas/DETAI_reliable_assessment_and_incident_mas_thesis.md` **đúng và nên KEEP**, đặc biệt các quyết định:

- reliability-first;
- deterministic baseline trước agent;
- so sánh deterministic vs single-agent vs multi-agent;
- MCP để LATER;
- không cấp certificate bằng quyết định tự do của LLM.

Nhưng cần **REPLACE phần current-state** và **narrow research question**. Tài liệu cũ mô tả 8 service, AI service riêng và 39 model; current source chỉ còn 6 service, Assessment trong Learning và 34 model. Hero incident certificate hiện không chỉ “AI unavailable”: assessment session không có creator/evidence model và completion trigger cũng thiếu.

### Research question đề xuất

> Trong một LMS microservices có deterministic invariants và read-only evidence tools, kiến trúc multi-agent chuyên vai có cải thiện độ chính xác, độ đầy đủ bằng chứng và thời gian chẩn đoán các incident learning outcome xuyên service so với rule-based detector và single-agent hay không, với giới hạn cost, latency và safety xác định?

Không nghiên cứu đồng thời “AI tutor”, “AI grading”, “AI authoring” và “autonomous remediation”. Những hướng đó là product opportunities khác và làm loãng contribution.

### Hero incident set

1. **Payment completed, enrollment missing/delayed.** Evidence: order state/history, outbox, Kafka delivery/DLQ, enrollment, course projection, notification.
2. **Learner eligible, certificate missing.** Evidence: pinned curriculum version, required lesson completions, assessment outcome/version, completion decision, certificate issuance event.
3. **Curriculum/progress mismatch after version change.** Chỉ đưa vào experiment sau khi version model tồn tại.

Không dùng payout làm hero đầu tiên vì financial write remediation tăng safety scope; có thể là held-out diagnostic case read-only.

## 3. Experimental design

### Baselines/variants

| Variant | Description | Allowed actions |
|---|---|---|
| D0 | Deterministic rules/reconciliation only | Read evidence, emit typed finding |
| A1 | One constrained agent with same tools | Read evidence, produce diagnosis/proposal |
| A2 | Multi-agent: coordinator + domain investigators + verifier | Read evidence, challenge claims, produce diagnosis/proposal |

Mọi variant dùng cùng case set, evidence availability, time budget và output schema. Agent không được query raw database tùy ý; tools là read model có authorization, bounded output và audit trail.

### Ground truth

- Fault injection hoặc seeded fixtures với known causal chain.
- Case manifest chứa expected invariant violation, causal events, allowed evidence và accepted remediation class.
- Blind held-out cases; không dùng production PII.
- Mọi artifact versioned: code SHA, schema version, prompt, model/provider, tool version, seed, timestamps.

### Metrics

Primary:

- root-cause accuracy;
- evidence precision/recall;
- unsupported-claim rate;
- safe-action/proposal compliance;
- time-to-correct-diagnosis.

Secondary:

- token/API cost;
- wall-clock latency;
- tool call count;
- robustness khi evidence thiếu/nhiễu;
- agreement/calibration và verifier catch rate.

Không tuyên bố multi-agent tốt hơn nếu chỉ tạo answer dài hơn. Phải báo confidence interval/effect size và failure taxonomy.

## 4. AI for Product Experience

### 4.1 Current truth

- Chưa có learner-facing AI chat, quiz generator hay personalization flow trong web client.
- Learning chỉ có submit/history/status cho `AssessmentSession` đã tồn tại; không có create-session path.
- Course đã có `LessonTranscript`, `TranscriptJob`, multi-provider STT worker, `AUTO_CONTEXT` và manual/retry actions. Đây là **AI/content substrate partial**, chưa phải product experience vì action không có UI consumer và learner player không có transcript/caption.
- Homepage/register/Admin config đang quảng bá hoặc cấu hình AI trước capability; AI-002 yêu cầu remove/deactivate claims trong Phase 1, không yêu cầu build chatbot.

### 4.2 Top opportunities theo user value

Đây là value ranking, không phải implementation order. Mọi item vẫn đứng sau deterministic substrate tương ứng.

| Rank | Opportunity | User/Problem | MVP artifact | Guardrail | Earliest timing |
|---:|---|---|---|---|---|
| 1 | **AI Course Composer / command bar** | Instructor phải biến nhiều video/text thành structure + metadata thủ công | Draft CourseVersion: title, outcomes, sections, lesson mapping, missing-content flags | Structured plan + preview/diff + approval; không publish | Post-thesis product roadmap |
| 2 | **Assessment + explanation draft** | Instructor thiếu thời gian tạo practice tốt; learner không có feedback loop | Draft AssessmentVersion items, answers, deterministic rationale và coverage map theo outcome | Instructor approve; score rule deterministic; quality/evidence checks | Post-thesis product roadmap |
| 3 | **Transcript/caption/chapter assistant** | Accessible media và maintenance tốn công | Corrected timed transcript/caption + chapter proposal với confidence/provenance | Human review; không gọi `AUTO_CONTEXT` là transcript | Phase 3 substrate / post-thesis AI polish |
| 4 | **Grounded practice và wrong-answer explanation** | Learner cần luyện/hiểu sai ở đúng lesson | Ephemeral practice set hoặc explanation trích dẫn CourseVersion/Transcript segment | Entitlement; no answer leakage; label AI; measure learning lift | Post-thesis product roadmap |
| 5 | **Curriculum alignment/gap checker** | Outcomes, content, assessment dễ lệch nhau | Proposal map outcome→lesson→assessment và explicit gaps | Không tự sửa/publish; show unsupported inference | Post-thesis product roadmap |
| 6 | **Q&A summarize/draft reply** | Instructor lặp lại câu trả lời | Draft reply + duplicate/theme summary | Consent/moderation; instructor owns final response | Later, after Q&A restore |
| 7 | **Study progress explanation/suggestion** | Learner không biết nên học gì tiếp | Explanation từ deterministic completion/evidence | Không infer ability from thin data; no high-stakes recommendation | Later |

Course Composer prompt ví dụ:

> Tôi vừa upload 6 video. Tạo draft khóa React beginner, chia section hợp lý, đề xuất metadata, learning outcomes, transcript review queue và quiz draft.

Execution contract:

```text
Prompt
  → Intent (typed, actor-scoped)
  → Structured Plan
  → Allowed Read/Proposal Actions
  → Domain Validation
  → Preview/Diff + unresolved assumptions
  → Human Approval
  → Deterministic Domain Commands
  → Audit/Provenance
```

LLM không trực tiếp sửa DB. Typed internal action layer đơn giản hơn MCP và đủ cho product workflow ban đầu.

### 4.3 Value test

Mỗi AI feature chỉ graduate nếu tốt hơn non-AI baseline trên metric gắn với task:

- authoring: time-to-draft, accepted proposal rate, edit distance, publish-blocker rate;
- transcript/caption: word/timestamp error, human review time, accessibility acceptance;
- assessment: outcome coverage, item defect rate, instructor acceptance, learner transfer/retention;
- learner explanation: correctness/citation coverage, helpfulness và learning gain—not answer length;
- cost/latency/failure/opt-out luôn được báo cùng quality.

Retrieval practice có evidence cải thiện long-term retention và transfer, nhưng điều đó chỉ biện minh cho **practice/feedback loop**, không tự động biện minh cho AI generation. Xem [Roediger & Karpicke, 2006](https://doi.org/10.1111/j.1467-9280.2006.01693.x) và [Butler, 2010](https://pubmed.ncbi.nlm.nih.gov/20804289/).

## 5. Agent for Reliability Research

Reliability Agent là research workstream, không phải assistant trong learner/instructor UI.

| Opportunity | Research/operator value | Required deterministic substrate | Risk | Timing | Mode |
|---|---|---|---|---|---|
| Incident evidence summarizer | Giảm evidence collection/support handoff; baseline cho A1 | correlation view, typed evidence, SLO/reconciler | hallucinated causality | Phase 6 | READ_ONLY |
| Single-agent investigation A1 | So sánh với D0 trên same tools/cases | frozen case harness/ground truth | overclaim/evidence omission | Phase 6 | READ_ONLY |
| Multi-agent investigation A2 | Kiểm tra specialized investigator + verifier có tăng evidence quality không | A1 baseline, fixed budgets, verifier/scorer | cost/latency/coordination illusion | Phase 6 | READ_ONLY |
| Remediation proposal | Classify approved remediation class, không execute | typed commands, rollback/precondition model | unsafe recommendation | After thesis baseline | PROPOSAL |

Dependency order cho research vẫn là **deterministic detector/reconciliation → evidence tools → D0 → A1 → A2**. Không ưu tiên multi-agent chỉ vì output dài hoặc “agentic” hơn.

### 5.1 Ideas rejected/deferred

| Idea | Verdict | Rationale |
|---|---|---|
| Generic always-on chatbot | **REJECT for MVP** | Không gắn user task/artifact, dễ tạo text hơn là learning value; current marketing claim phải remove |
| AI quyết định score/pass/completion/certificate | **REJECT** | Domain truth phải deterministic, replayable và appealable |
| AI execute payment/refund/payout/role actions | **REJECT** | Financial/authorization impact cao; bounded deterministic commands + human authority |
| Auto-grade free text | **DEFER research** | Cần rubric, calibration, bias/appeal/evidence trước; không phải credible MVP blocker |
| Recommendation/personalization | **DEFER** | Chưa có consent/event quality/retention baseline; simpler search/resume/progress trước |
| AI thumbnail là first AI feature | **DEFER** | Cosmetic value thấp hơn course structure/assessment/caption; image rights/provenance scope |
| MCP cho Product Command Bar | **REJECT now** | Native typed action interface nhỏ hơn, dễ scope/audit; MCP chỉ xét interoperability later |
| Autonomous incident remediation | **OUT OF SCOPE** | Thesis giữ read-only/proposal; no write authority |

## 6. AI-native architecture principles

AI-native ở NexEdu nên được hiểu là:

1. **Artifact-native:** AI tạo proposal gắn với CourseVersion/AssessmentVersion/IncidentCase, không trả text rời rạc.
2. **Evidence-grounded:** mọi claim trỏ tới evidence ID/version; không có evidence thì trả `INSUFFICIENT_EVIDENCE`.
3. **Human authority:** instructor/admin approve diff; deterministic service thực hiện command.
4. **Provenance:** model/prompt/tool/input/output/version/cost được lưu cho audit và research.
5. **Reversible:** AI proposal không mutate canonical state; accepted command có rollback/compensation plan.
6. **Least privilege:** tool access scoped theo actor, course, case và purpose.
7. **Evaluation before expansion:** feature chỉ graduate nếu vượt baseline theo metric đã chốt.

Suggested logical components (không mặc định là microservice):

```text
AI Proposal module
  ├─ provider adapter
  ├─ prompt/artifact version registry
  ├─ policy + redaction
  ├─ proposal/diff persistence
  └─ evaluation telemetry

Incident Research harness
  ├─ case manifest + fault injector
  ├─ bounded read tools
  ├─ D0/A1/A2 runners
  ├─ verifier/scorer
  └─ experiment report exporter
```

Ban đầu nên đặt module cạnh owner domain hoặc trong research tooling, không tạo `ai-service` chung chung.

Product proposal data và research experiment data phải tách retention/access policy. Guidance của UNESCO nhấn mạnh human-centred pedagogical validation; NIST AI RMF yêu cầu xác định rõ human–AI roles/oversight và đo lường rủi ro xuyên lifecycle. Xem [UNESCO Guidance for GenAI in Education and Research](https://www.unesco.org/en/articles/guidance-generative-ai-education-and-research) và [NIST AI RMF](https://airc.nist.gov/airmf-resources/airmf/5-sec-core/).

## 7. MCP gate

Giữ ADR-005: **MCP LATER**. MCP chỉ đáng dùng khi cần standardized tool discovery/transport cho research runner hoặc external investigator. Không dùng MCP để “làm hệ thống AI hơn”.

Go criteria:

- Phase 5 foundation closure pass và Phase 2–4 residual đã close/re-scope có decision record.
- Read-only tool contracts ổn định, scoped authorization và audit đầy đủ.
- Evidence resources bounded, versioned, redacted.
- Threat model prompt injection/data exfiltration hoàn tất.
- Native function/tool interface đã có baseline để so sánh.
- Có use case interoperability cụ thể vượt chi phí vận hành MCP.

No-go:

- expose raw DB/Kafka/admin command;
- write tool cho payment, role, grading, certificate;
- tool dùng shared internal secret như end-user authority;
- use MCP trước khi case harness/metrics tồn tại.

Nếu go, MCP server chỉ là adapter trước evidence APIs; domain services vẫn là source of truth.

## 8. Research validity threats

- **Data leakage:** case/prompt chứa answer hoặc commit labels.
- **Non-equivalent tools:** A2 có nhiều evidence hơn D0/A1.
- **Model drift:** provider/model thay đổi giữa runs.
- **Prompt overfitting:** optimize trên evaluation cases.
- **Synthetic-only validity:** seeded faults không đại diện production.
- **Cost blindness:** multi-agent accuracy tăng nhỏ nhưng cost/latency tăng lớn.
- **Judge bias:** LLM-as-judge không có deterministic rubric/human sample.

Mitigation tương ứng phải nằm trong experiment protocol; thesis không bắt đầu data collection trước khi protocol freeze.
