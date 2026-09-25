# Master Roadmap & Phase Plans

> **SUPERSEDED — 2026-09-06:** This document is retained as historical Phase 0–7 planning provenance. The current product, thesis and execution authority is [`../README.md`](../README.md), especially [`../roadmap/ROADMAP.md`](../roadmap/ROADMAP.md), [`../product/STRATEGY.md`](../product/STRATEGY.md) and [`../research/CHARTER.md`](../research/CHARTER.md). Do not use the roadmap in this file to open new work.

> **Authority update — 2026-08-30:** nội dung bên dưới được giữ làm roadmap provenance của Phase 0–6. [`00-strategic-master-plan.md`](./00-strategic-master-plan.md) là strategic master plan cấp dự án; Phase 7 và sub-phase của nó được quản lý tại [`../phases/phase-07/PLAN.md`](../phases/phase-07/PLAN.md). Các forecast cũ không còn là execution authority nếu mâu thuẫn với hierarchy này.

## 0. Canonical roadmap sau review Phase 4 — 2026-08-25

> Phần này là roadmap hiện hành và thay thế phase direction cũ trong §1–§7 bên dưới. Các section cũ được giữ làm historical planning provenance; chúng không còn authorize hoặc bắt buộc Phase 5+.

### 0.1 Nguyên tắc đã chốt lại

- `Implemented` không đồng nghĩa `CLOSED`: migration, runtime, rollback và evaluation evidence vẫn là Exit Gate.
- Reliability-first được giữ nguyên; deterministic truth và ground truth phải tồn tại trước AI/Agent.
- Chỉ giữ scope tạo giá trị trực tiếp cho Product Core hoặc câu hỏi nghiên cứu khóa luận.
- Product AI và reliability agent là hai workstream khác nhau. Product AI không còn nằm trên critical path của khóa luận.
- Agent chỉ dùng read-only, bounded, redacted evidence tools và tạo diagnosis/proposal; không sở hữu payment, grading, completion, certificate hoặc recovery mutation.
- MCP, full production observability, full refund/replay automation và broad UI polish là optional/post-thesis, không phải phase bắt buộc.
- Roadmap approval không tự mở production deployment hoặc package installation. Implementation và development database theo scope task cùng `AGENTS.md`.
- Mọi idea/capability/feature mới phải qua **technology discovery** trước khi vào implementation phase; không tự xây lại capability phổ biến khi đã có solution phù hợp để reuse, adapt hoặc compose.

#### 0.1.1 Technology discovery gate

Trước khi tự xây bất kỳ capability/feature nào, planning pass phải tìm kiếm rộng và đánh giá các library, framework, open-source tool, API và managed service hiện có có thể giải quyết bài toán. Thứ tự ưu tiên là:

1. Library/tool/open-source có thể tích hợp trực tiếp.
2. API/service có sẵn, ưu tiên solution mà NexEdu đã có quyền sử dụng, subscription/quota hoặc API key phù hợp, ưu tiên các dịch vụ của Google với quyền Google Pro hiện có.
3. Chỉ tự implement phần riêng của NexEdu hoặc phần không có solution phù hợp.

Không đưa solution phải trả thêm phí hoặc tạo chi phí vận hành đáng kể vào ưu tiên hay critical path nếu có alternative miễn phí, open-source hoặc API/quota hiện có đáp ứng yêu cầu. Chi phí không được lấn át correctness, security, privacy, license compatibility, maintainability hoặc khả năng đáp ứng Exit Gate; alternative rẻ hơn nhưng không phù hợp vẫn phải bị loại với lý do rõ ràng.

Mỗi technology discovery phải ghi lại tối thiểu: bài toán/capability boundary; requirements và constraints; phạm vi và nguồn đã tìm; shortlist; mức phù hợp về chức năng, integration effort, security/privacy, license, maturity/maintenance, vendor lock-in, quota và total operating cost; quyết định cuối cùng là `REUSE`, `ADAPT`, `COMPOSE` hoặc `BUILD`; lý do loại các phương án đáng chú ý; và trigger để đánh giá lại. Verdict `BUILD` phải chứng minh không có solution phù hợp hoặc phần cần làm là NexEdu-specific, không được chỉ dựa trên preference kỹ thuật.

Gate này áp dụng cho toàn bộ roadmap và mọi feature phát sinh trong tương lai, đặc biệt Transcript/STT, AI, code generation/editing, search và data extraction. Idea chưa có discovery record và verdict được review thì chỉ ở discovery/backlog, không được đưa task implementation vào critical path.

### 0.2 Architecture direction hiện tại

Product Core giữ **1 web + Kong + 6 domain services**: Auth, Course, Learning, Payment, Media và Notification.

`ops/evidence-service` là **operations/research plane riêng** và hiện là backend deployable boundary thứ bảy. Nó chỉ giữ normalized evidence, projections, anomaly/audit và research-safe artifacts; không trở thành source of truth và không đọc trực tiếp database của owner service. Tài liệu cũ nói toàn platform chỉ có sáu deployable backend là current-state drift; con số sáu chỉ còn đúng cho Product Core domain services.

Q&A tiếp tục thuộc Learning; không khôi phục general Community service hoặc `ai-service`. Product AI nếu được làm sau khóa luận phải nằm cạnh owner module hoặc proposal tooling, không mặc định tạo microservice mới.

### 0.3 Dependency roadmap mới

```text
Phase 0  Discovery & baseline freeze                         [CLOSED]
   ↓
Phase 1  Containment & Product Core contract                 [CLOSED]
   ↓
Phase 2  Versioned learning-domain foundation                [IMPLEMENTED — EXIT GATE OPEN]
   ↓
Phase 3  End-to-end golden journeys                          [IMPLEMENTED — EXIT GATE OPEN]
   ↓
Phase 4  Evidence, anomaly & safe-off operations plane       [PARTIAL — SAFE-OFF; EXIT GATE OPEN]
   ↓
Phase 5  Research readiness & foundation closure             [IMPLEMENTED SUBSTRATE — RUNTIME GATES BLOCKED]
   ↓
Phase 6  Constrained AI/Agent treatments                     [NOT STARTED]
   ↓
Phase 7  Controlled thesis experiment & handoff              [NOT STARTED]
```

Không còn Phase 8–10 bắt buộc. MCP và product AI workflows chỉ được xét như post-thesis backlog sau Phase 7 nếu có value case riêng.

### 0.4 Trạng thái và mục tiêu Phase 1–4 theo live evidence

| Phase | Trạng thái canonical | Mục tiêu/kết quả thực tế | Residual được chuyển tiếp |
|---|---|---|---|
| Phase 1 | `CLOSED — verified 2026-08-19` | Đóng containment cho authorization, entitlement, media, payout; truthful product surface; Kong/delivery baseline và Product Core contract. | Payout production enablement và environment-wide reproducibility không reopen containment scope. |
| Phase 2 | `IMPLEMENTED — MIGRATION/BACKFILL/RUNTIME EXIT GATE OPEN` | Versioned Course/Assessment, enrollment pinning, learner evidence, deterministic grading/completion, certificate lifecycle và transcript/media provenance đã hiện diện trong source. | Clean migration chain, legacy backfill/checksum, migrated-stack smoke và application rollback. |
| Phase 3 | `IMPLEMENTED — DEPENDENCY/RUNTIME EXIT GATES OPEN` | Core workflows cho Visitor, Student, Instructor và Admin/support đã hiện diện trên versioned foundation. | Phase 2 handoff, browser qua Kong, actor/redaction, accessibility/responsive và timing/SLO evidence. |
| Phase 4 | `PARTIALLY IMPLEMENTED — SAFE-OFF; EXIT GATE OPEN` | Read-only evidence/anomaly substrate, correlation/causation, projections, operator timeline, preview audit, metrics foundation và research manifests/scorer đã có. | Owner outbox→Kafka→evidence E2E, fault harness, migrated stack, observation/rollback proof. Full production reconciliation bị re-scope. |

Phase 4 dừng implementation tại review checkpoint này. Write-side repair/replay vẫn safe-off và không được mở bởi roadmap update.

### 0.5 Phase 5 — Research readiness & foundation closure

**Loại phase:** hoàn thiện nền tảng và research readiness. **Status:** `IMPLEMENTED SUBSTRATE — RUNTIME EXIT GATES BLOCKED`; xem [gate evidence](../phases/phase-05/IMPLEMENTATION-STATUS.md).

Detailed plan đã được đối chiếu với live source tại [`../phases/phase-05/README.md`](../phases/phase-05/README.md).

**Goal:** biến phần đã implement ở Phase 2–4 thành substrate reproducible, có ground truth và đủ công bằng để bắt đầu AI/Agent research.

**Scope bắt buộc:**

- khôi phục clean-install/build/test reproducibility và ghi supported toolchain;
- kiểm chứng empty migration qua normal development path; chỉ dùng isolated stack nếu existing target không thể cung cấp clean state; chỉ chạy legacy backfill/checksum/application rollback nếu `LEGACY_PARTIAL` được giữ làm primary evaluated family;
- chạy hai hero journey owner→outbox/Kafka→evidence qua Kong/runtime phù hợp;
- hoàn thiện bounded fault harness cho missing, duplicate, delayed, reorder và evidence-degraded cases;
- freeze read-only evidence tool schema, invariant oracle, output schema, scorer, case split và D0 deterministic baseline;
- tách private injection truth, treatment-visible observations và scorer-only ground truth; anomaly code không được dùng thay root cause;
- chạy browser/accessibility/security proof tối thiểu cho hero journeys và operator read-only flow;
- chỉ đóng learner Transcript CourseVersion↔LessonVersion entitlement residual; loại Lesson AI Context/content/RAG khỏi thesis critical path;
- close hoặc re-scope chính thức Phase 2–4 bằng linked evidence/decision record.

**Non-goals:** product AI, LLM/agent runner, MCP, production deployment, full observability suite, refund/replay automation và broad UI redesign.

**Exit Gate:** clean checkout chạy được documented gates; empty migration reproducible (legacy path chỉ khi còn trong primary scope); hai hero journey trace end-to-end; fault manifest tái tạo cùng ground truth/checksum; D0 machine-scoreable; Phase 2–4 không còn status mơ hồ.

### 0.6 Phase 6 — Constrained AI/Agent treatments

**Loại phase:** bắt đầu AI/Agent. **Status:** `NOT STARTED — DEPENDS ON PHASE 5 CLOSED`.

**Goal:** xây các treatment nghiên cứu bị ràng buộc trên cùng evidence/tools đã freeze, không thêm AI vào Product Core truth path.

**Scope:** preregister protocol và stop criteria; xây A1 single constrained investigator trước; chỉ thêm A2 Investigator + Challenger nếu pilot cho thấy ambiguity và incremental hypothesis rõ; enforce read-only tools, evidence citations, uncertainty, budget/timeout và structured proposal; pilot trên development cases, không chạm held-out evaluation set.

**Non-goals:** Course Composer, AI quiz/tutor, autonomous remediation, raw DB/Kafka tools, agent write, model fine-tuning và MCP transport.

**Exit Gate:** D0/A1 và A2 nếu được giữ dùng cùng tool/evidence/budget/output contract; scorer và safety checks pass; treatment/config/prompt/model metadata freeze; decision record cho phép bỏ A2 nếu không có expected value.

### 0.7 Phase 7 — Controlled thesis experiment & handoff

**Loại phase:** thí nghiệm và hoàn thiện khóa luận. **Status:** `NOT STARTED — DEPENDS ON PHASE 6 TREATMENT FREEZE`.

**Goal:** đánh giá công bằng D0 vs A1 vs A2 được giữ lại, tổng hợp kết quả có giới hạn và bàn giao reproducible artifacts.

**Scope:** repeated held-out runs; root-cause/evidence/safety/calibration/cost/latency metrics; confidence interval/effect size; failure taxonomy và human sample khi cần; validity-threat analysis; reproducibility bundle; thesis claim, demo và product/research handoff.

**Exit Gate:** mọi claim trace tới frozen artifacts và scorer; negative result được báo; không tuyên bố multi-agent tốt hơn nếu incremental gain không có ý nghĩa; code/data/config/prompt/tool versions đủ để rerun experiment.

### 0.8 Scope defer/remove sau review

| Hạng mục cũ | Quyết định mới | Lý do |
|---|---|---|
| AI Course Composer, quiz draft, transcript AI polish | `DEFER — post-thesis product roadmap` | Có product value nhưng không trả lời trực tiếp research question hiện tại |
| Full refund/payout/replay automation | `DEFER/REMOVE FROM THESIS CRITICAL PATH` | Safety và production scope lớn hơn giá trị experimental |
| Full dashboard/alert/on-call/SLO production rollout | `DEFER`; chỉ giữ observation evidence tối thiểu | Production polish, không cần để so sánh D0/A1/A2 |
| MCP adapter | `OPTIONAL AFTER PHASE 7` | Không phải independent variable; native typed tools đủ cho controlled runner |
| Autonomous agent recovery | `REJECT` | Vi phạm deterministic ownership/safety boundary |
| General Community, recommendation, gamification, broad LMS breadth | `DEFER` | Không tăng thesis validity tương ứng |

### 0.9 Stop conditions và next action

Stop và review lại nếu Phase 5 bị biến thành feature phase; migration không thể tạo/reconcile historical evidence; các baseline dùng tool/evidence/budget khác nhau; agent cần raw DB/Kafka hoặc write permission; AI được dùng làm correctness fallback; A2 được giữ chỉ vì nhãn “multi-agent”; hoặc một capability mới đi vào implementation/critical path khi chưa có technology discovery và verdict `REUSE`/`ADAPT`/`COMPOSE`/`BUILD` được review.

Sau audit remediation 2026-08-28, Phase 5 vẫn là `IMPLEMENTED SUBSTRATE — RUNTIME GATES BLOCKED`: source/toolchain đã được harden và empty-chain disposable đã pass, nhưng HJ1/HJ2 runtime capture, fault/recovery, custody/split/freeze và clean CI còn mở. Không mở Phase 6 treatment/model/provider hoặc write path trước khi Phase 5 exit gate pass.

### 0.9.1 Current audit evidence — 2026-08-28

- Node 24 is the documented baseline (`.nvmrc`, root engines, CI); local forced generate/build/test/lint/architecture gates pass.
- `pnpm research:migration:empty` passes Payment, Learning, Course and ops/evidence from empty run-labelled PostgreSQL 16 databases with migration-history diff + Prisma validate/generate, Learning predecessor/order check and label-verified teardown (latest run `p5-migration-e84e0cbc`, report checksum `897c8506fb97154bb150dd7137cabd30ead66e57087501b09da4b14f98188ed9`).
- Research contract/tool/output/scorer/D0 revisions are v2.2 with typed provenance, claim-level grounding, immutable safety trace and shared eight-call budget.
- No populated HJ1/HJ2 owner→outbox→Kafka→ops evidence, repeated fault/recovery artifact, sealed evaluation custody, final split/manifest or clean CI run exists yet. Phase 6 remains `NOT STARTED — DEPENDS ON PHASE 5 CLOSED`; Phase 7 retains held-out execution/statistics/thesis handoff.

---

> **Historical roadmap notice:** §1–§7 dưới đây là roadmap trước review Phase 4. Khi có mâu thuẫn, §0 ở trên là canonical. Reusable phase extraction protocol tại §8 vẫn còn hiệu lực.

## 1. Historical planning principles (superseded by §0.1)

- Roadmap đi theo dependency và risk, không theo số page/feature.
- P0 security/financial/core-evidence là release blockers.
- Mỗi phase đóng một set invariants có test/reconciliation evidence.
- Không tạo service/topic/database nếu module trong owner hiện tại đủ.
- Product AI và thesis agents là hai workstream khác nhau, cùng dùng evidence substrate.
- Product Core phải chứng minh một learning loop usable/accessibile trước khi thêm breadth hoặc AI marketing.
- Migration chỉ là proposal cho tới khi được phê duyệt riêng.

## 2. Historical target architecture (superseded by §0.2)

Giữ topology **1 web + Kong + 6 services** trong horizon hiện tại:

| Boundary | Target ownership |
|---|---|
| Auth | Identity, account/instructor authorization, support/audit/config |
| Course | Stable Course + versioned curriculum/content definition, catalog/review/profile |
| Learning | Enrollment entitlement, Q&A theo course/lesson, learner evidence, assessment, completion, certificate |
| Payment | Order/payment facts, earning ledger, payout allocation/settlement, reconciliation source |
| Media | Authorized upload intent, asset processing/reference, signed delivery |
| Notification | Notification intent, per-channel delivery/read evidence |

Q&A recommendation là module trong Learning vì nó là enrolled learning interaction; không khôi phục general Community service. Quyết định này cần ADR trước implementation. `/ai` compatibility route chỉ giữ có thời hạn; không tái tạo `ai-service`.

## 3. Historical dependency roadmap (superseded by §0.3)

```text
Phase 0  Discovery & baseline freeze                         [DONE]
   ↓
Phase 1  Containment, product truth, Product Core contract & delivery
   ↓
Phase 2  Versioned learning/authoring/assessment foundation
   ↓
Phase 3  Credible Edu MVP: author → enroll → learn/practice → certify/support
   ↓
Phase 4  Business reconciliation & evidence platform
   ↓
Phase 5  [HISTORICAL] AI-native assistive product workflows
   ↓
Phase 6  [HISTORICAL] Controlled single-/multi-agent thesis experiment
   ↓
Phase 7  [HISTORICAL] MCP/interoperability decision (optional)
```

## 4. Historical phase catalogue (superseded by §0.4–§0.7)

### Phase 0 — Discovery & planning baseline

**Status:** COMPLETE by this documentation pass.

Outcome: current-state map, journey/domain/NFR audit, final Product/Edu/AI delta, finding registry, thesis re-evaluation, canonicality and roadmap. No product code changed.

Exit evidence: this `docs/discovery` set, repository/source/schema/test/runtime evidence, targeted official research and explicit remaining unknowns.

### Phase 1 — Containment, product truth, Product Core contract & delivery

**Goal:** ngăn exploit/data loss/misleading UI và tạo một repository state có quality gate lặp lại; chưa cố tuyên bố core learning complete.

Workstreams:

1. **Trust-boundary containment:** close SEC-001/002/003, AUTH-001, MEDIA-001; add characterization/negative tests.
2. **Financial containment:** freeze unsafe concurrent payout behavior, design/implement allocation relation and transition rules with migration/reconciliation review.
3. **Product-surface truth:** remove/deactivate Community/Q&A dead navigation where backend absent; remove fake recovery/security-save claims; disable unsupported certificate issuance/assessment actions and promises until Phase 2/3, while preserving truthful read-only access to already-issued certificate records.
4. **Contract truth:** standardize Kong `ApiResponse`, inventory routes, align internal response exceptions.
5. **Delivery truth:** remove stale deleted-service env/deploy/seed references, restore CI, define repeatable smoke preconditions/profile, align README.
6. **Risk-weighted tests:** Auth/Course/Learning/Payment/Media negative paths; frontend smoke for enabled/disabled navigation.
7. **Product Core contract freeze:** approve learner outcomes, typed lesson + required/optional, assessment optionality/attempt-review policy, completion checklist, caption/transcript readiness and minimal support case commands.
8. **Journey continuity:** preserve safe course return intent across login/register and define pending-entitlement/remediation language; instrument core funnel without unnecessary PII.

Non-goals:

- no AI feature or MCP;
- no general Community restore;
- no broad UI redesign;
- no recommendation/gamification;
- no AI chatbot/Course Composer/quiz generation; remove current unsupported AI promises instead;
- no Question Bank, clone/content library, LTI/QTI/Open Badges implementation;
- no curriculum/assessment migration unless separately approved as Phase 2 preparation.

Exit criteria:

- No student self-escalation; disabled account cannot mint/refresh token.
- Unenrolled user cannot retrieve paid curriculum or protected media by any public route.
- Every payout amount is allocated to explicit earnings or payout creation is safely disabled pending migration.
- Gateway route and error contracts have automated tests.
- No visible navigation/action points to guaranteed 404 or fake persistence.
- Public copy/config no longer claims AI chat/quiz/personalization or guaranteed certificate/Q&A when capability is disabled.
- Product Core decision table states exactly which lesson types, completion rules, assessment behavior, media accessibility and support commands Phase 2/3 must implement.
- Safe return intent and golden-funnel event vocabulary are approved/tested at contract level.
- CI runs build, lint policy, unit, architecture and deterministic smoke/contract gates.
- Deployment inventory contains exactly six services; no required removed-service env.
- All findings explicitly assigned to Phase 1 have an owner, closure state, test evidence and rollback note; Phase 2 schema decisions are approved. Registry-wide P0/P1 findings assigned to later phases are not silently pulled into Phase 1.

### Phase 2 — Versioned learning-domain foundation

**Goal:** establish immutable definitions/evidence required for correctness and research.

Detailed implementation plan để review: [`../phases/phase-02/README.md`](../phases/phase-02/README.md). Trạng thái hiện tại là `PROPOSED — awaiting review`; plan không authorize code hoặc migration.

Scope:

- CourseVersion/SectionVersion/LessonVersion and publish command.
- Learning outcomes/target learner, typed lesson, required/optional and completion policy; YouTube remains VIDEO source, not a lesson type.
- Enrollment pins version; retention/version migration policy.
- Assessment optional by default; AssessmentVersion/Attempt/Answer/GradingDecision, retry/review/feedback policy and deterministic pass rule.
- CompletionDecision evidence aggregate and certificate lifecycle.
- Media/transcript contract separates storage key, delivery, verbatim caption/transcript, AI context and human review state.
- Additive migration/backfill/dual-read/cutover plan; legacy evidence labels.

Exit criteria:

- Published curriculum and assessment versions immutable/replayable.
- Historical attempt/completion can be explained from persisted evidence.
- Completion independent of event order and reconciles idempotently.
- Published course states outcomes/requirements and has a satisfiable completion policy; final assessment is required only when configured.
- Caption/transcript artifacts have access class, provenance and readiness contract; `AUTO_CONTEXT` cannot masquerade as transcript.
- Migration verification counts/checksums and rollback rehearsal pass.

### Phase 3 — End-to-end golden journeys

**Goal:** ship a narrow, honest LMS core.

Detailed plan đã được pre-plan theo yêu cầu tại [`../phases/phase-03/README.md`](../phases/phase-03/README.md), nhưng đang `DEPENDENCY-LOCKED`: chỉ được rebase/review để implement sau khi Phase 2 `CLOSED`.

Scope:

- Visitor register/recover/login, safe return-to-course, truthful catalog/detail with outcomes/completion/accessibility summary.
- Instructor approved onboarding, draft recovery/autosave, chapter+lesson reorder, typed authoring, bounded upload progress/retry, transcript review and atomic publish.
- Free/paid enroll with pending/retry UX.
- Student resume, accessible video caption/transcript, validated completion checklist, assessment start/autosave/submit/review/retry and public-minimal certificate verification.
- Restore minimal course/lesson Q&A in Learning with moderation/ownership.
- Reviews/notifications only where driven by canonical events.
- Minimal admin/support case view for paid-without-access, eligible-without-certificate and assessment dispute; commands remain deterministic/audited.

Exit criteria:

- Browser tests pass for Visitor, Student, Instructor, Admin golden paths.
- No critical action lacks loading/error/empty/retry state.
- Prerecorded instructional video meets agreed caption/transcript accessibility gate; keyboard/screen-reader audit has evidence.
- Learner can see required work, review assessment feedback and retry only according to published policy.
- Payment→entitlement and eligible→certificate SLO pilot targets meet baseline.
- Accessibility and responsive audit passes agreed bar.

### Phase 4 — Reconciliation, observability & evidence platform

**Goal:** make cross-service business state observable and repairable without guessing.

Scope:

- Payment→enrollment→earning→notification reconciliation.
- Completion→certificate reconciliation.
- Correlation/evidence read models, metrics, SLOs, alerts and runbooks.
- Expand Phase 3 support cases into cross-service evidence timelines, anomaly queues and bounded reconciliation commands.
- Outbox/DLQ semantics, replay controls and Kafka lag improvements.
- Fault-injection case harness and research-safe datasets.

Exit criteria:

- Seeded missing/duplicate/delayed cases detected deterministically.
- Operator can trace every hero journey by correlation IDs.
- Replay/repair commands are idempotent, authorized and audited.
- Experiment case manifests and ground truth freeze successfully.

### Historical Phase 5 proposal — AI-native assistive workflows

**Goal:** add AI where it reduces work without owning truth.

First candidates:

- Course Composer/command bar producing CourseVersion drafts and diffs;
- quiz + deterministic explanation drafts tied to AssessmentVersion/outcomes;
- transcript/caption cleanup + chapter proposal with timestamp provenance;
- curriculum alignment/gap proposal;
- grounded learner practice/wrong-answer explanation;
- incident evidence summary as a separate operator/research candidate.

Exit criteria:

- Proposal/diff/approval/provenance/rollback patterns work.
- Offline evaluation beats non-AI baseline on predefined value metric.
- No AI output directly mutates authorization/payment/grading/certificate.
- Cost, latency, safety and quality telemetry captured.
- Product AI and reliability-agent datasets/permissions/metrics remain separated.

### Historical Phase 6 proposal — Thesis experiment

**Goal:** evaluate D0 vs A1 vs A2 on frozen evidence tools/cases.

Scope: protocol preregistration, repeated runs, held-out cases, deterministic scorer + human sample, statistical analysis, failure taxonomy and reproducible artifact bundle.

Exit criteria: results reproducible from code SHA/config manifest; claims report accuracy/evidence/safety/cost/latency, including negative results.

### Historical Phase 7 proposal — MCP/interoperability decision

**Goal:** decide, not assume, whether MCP improves tool interoperability/research reproducibility.

Exit criteria: ADR with native-tool baseline, threat model, operational cost and a concrete interoperability benefit. No write tools in initial scope.

## 5. Historical Phase 1 plan — large to small

Đây là **next-phase plan**, không phải implementation checklist và không authorize code/migration.

Detailed implementation plan để review nằm tại [`../phases/phase-01/README.md`](../phases/phase-01/README.md). Plan đó là execution source sau khi được phê duyệt; cho tới lúc đó trạng thái vẫn là planning-only.

### Work package 1A — Release containment

- Freeze release and high-risk payout/role/content paths until guards are verified.
- Define exact actor/resource/decision table for Auth, Learning and Media.
- Capture failing tests for current bypasses before fixes.
- Deliver narrow guard/transition changes with contract compatibility.

**Verification gate:** negative authorization matrix through Kong; concurrent payout scenario; token status tests.

### Work package 1B — Product-surface cutover

- Decide enabled capability manifest for current release.
- Remove/redirect dead Community/Q&A surfaces without pretending data exists.
- Remove fake account settings/recovery actions; use honest unavailable state only where necessary.
- Remove unsupported AI chat/quiz/personalization copy and inert AI config; do not replace it with another unimplemented promise.
- Preserve allowlisted return-to-course intent through authentication and define paid-entitlement pending/retry states.
- Consolidate duplicate settings ownership.

**Verification gate:** route crawl/navigation test has no guaranteed 404 or fake mutation.

### Work package 1C — Delivery and contract baseline

- Generate/validate six-service inventory across package, compose, Kong, scripts and env examples.
- Restore CI quality gates; separate unit/architecture from provisioned smoke.
- Normalize Kong error response and add route contract matrix.
- Make smoke prerequisites explicit and reproducible without real secrets.

**Verification gate:** clean checkout + example config can run documented gates; CI status required.

### Work package 1D — Financial model decision

- Produce approved PayoutAllocation schema/transition ADR and data-state audit query plan.
- Decide handling of existing PENDING earnings/payouts and bank-data protection.
- Prepare additive migration, dry-run verification and rollback. Planning-only request thì không execute; implementation task dùng Neon development target. Production/shared migration cần explicit approval.

**Verification gate:** invariant tests prove no earning can belong to two payouts or exceed available amount.

### Work package 1E — Phase 2 design freeze

- Approve CourseVersion, AssessmentVersion/Attempt and CompletionDecision contracts.
- Approve Product Core capability table: learning outcomes, MVP lesson types, required/optional, assessment optionality, review/retry policy, transcript/caption readiness and course detail disclosures.
- Define legacy data labels, migration boundaries and compatibility period.
- Resolve Q&A owner ADR and `/ai` compatibility retirement policy.

**Verification gate:** capability contracts, state diagrams, migration plan and acceptance scenarios reviewed before implementation begins.

### Work package 1F — Pilot supportability and validation baseline

- Define three actor-centered cases: paid-without-access, eligible-without-certificate, assessment dispute.
- Specify allowed read evidence and bounded commands; reject raw DB editor/generic impersonation.
- Define funnel, authoring time, upload QoE, accessibility and AI value metrics; no AI feature is enabled yet.
- Prepare browser/mobile/keyboard/screen-reader validation fixtures for video, text, transcript and assessment.

**Verification gate:** each case has owner, evidence contract, safe action matrix and audit requirement; remaining product unknowns have a measurement/interview plan.

## 6. Historical stop conditions and change control

Stop a phase and return to architecture review if:

- a fix requires cross-service DB access;
- a new service/topic/database is proposed without measured boundary need;
- migration cannot preserve/reconcile historical evidence;
- UI must lie about persistence/availability to ship;
- AI is proposed as correctness fallback;
- contract change lacks compatibility/cutover plan;
- P0 test cannot be reproduced deterministically.

After this pass, the next authorized action is **review/approve Phase 1 scope and ADR decisions**, not implementation.

## 7. Historical roadmap delta verdict

- **Reliability-first:** giữ nguyên.
- **Phase 1:** có thay đổi—thêm Product Core contract, AI/product-claim containment, safe auth return intent, pilot supportability và validation baseline. Không kéo full assessment/media/AI implementation vào Phase 1.
- **Phase 2:** mở rộng từ data versioning sang learning/authoring/assessment/media contracts có usability và accessibility semantics.
- **Phase 3:** trở thành credible Edu MVP, bao gồm practice-feedback-retry, learner captions/transcript và minimal support casework; không chỉ “golden API path”.
- **Phase 5:** ưu tiên AI theo user value nhưng vẫn sau substrate; Course Composer/assessment/caption trước generic chatbot. Incident agent vẫn theo dependency research riêng.
- **Phase 6/7:** giữ thesis experiment và MCP LATER; không đưa agent write vào roadmap.

Baseline đủ để chuyển sang **Phase 1 review**, chưa đủ để implementation tự động bắt đầu. Review phải chốt owner/acceptance/ADR và xác nhận phạm vi migration riêng.

## 8. Reusable phase extraction protocol

Khi cần lấy một `Phase N` từ master roadmap để phân tích/triển khai, phải dùng quy trình dưới đây thay vì lập plan trực tiếp từ phase catalogue. [Phase 1 detailed plan](../phases/phase-01/README.md) là reference implementation cho format và mức chi tiết.

### 8.1 Planning pass — bắt buộc trước code

1. Xác định chính xác `Phase N`, goal, workstreams, non-goals, dependencies và exit criteria từ tài liệu này.
2. Đọc toàn bộ canonical discovery docs, finding registry, ADR còn hiệu lực và findings liên quan tới Phase đó.
3. Đối chiếu lại live source, schema, routes, config, tests và Git state; không dùng tài liệu khác làm bằng chứng rằng capability đã shipped.
4. Phân loại từng assumption/current-state claim là `SHIPPED`, `PARTIAL`, `NOT FOUND`, `REMOVED`, `CONTRADICTED` hoặc `UNKNOWN`.
5. Với mỗi capability/feature mới, thực hiện technology discovery theo §0.1.1 trước khi thiết kế implementation: tìm rộng library/framework/open-source tool/API/managed service; đánh giá shortlist; ghi rõ verdict `REUSE`, `ADAPT`, `COMPOSE` hoặc `BUILD`, cost/quota/license/security/privacy/integration trade-off và lý do. Không tạo implementation task khi verdict chưa được review.
6. Nếu roadmap/canonical docs đã drift, sửa chúng trước hoặc cùng detailed plan; ghi rõ assumption nào được hiệu chỉnh và evidence source nào dẫn tới thay đổi.
7. Tạo/update `docs/phases/phase-NN/README.md`, trong đó `NN` là số Phase có zero-padding, ví dụ `phase-02`.
8. Detailed plan tối thiểu phải có: mục tiêu; evidence/assumptions; current/target state; scope/out-of-scope; finding ownership/disposition; technology discovery record và verdict cho capability mới; decision gates; dependency graph; ordered thin slices; files likely touched; data/migration/rollback considerations; API/event/security impact; testing/verification; acceptance criteria; Definition of Done; Exit Gate; review record và stop conditions.
9. Mỗi implementation task phải nhỏ, có dependency, acceptance, verification và rollback; task lớn phải tách thành independently verifiable slices và có checkpoint.
10. Planning pass không được sửa application code, chạy migration, cài package, deploy hoặc mở scope sang Phase khác.
11. Dừng ở trạng thái `PROPOSED — awaiting review`. Chỉ update `tasks/plan.md`/`tasks/todo.md` như pointer/gate nếu cần; không tạo competing roadmap.

### 8.2 Review gate

Trước implementation, reviewer phải:

- approve/amend scope, non-goals, owners và finding disposition;
- xác nhận technology discovery đủ rộng, so sánh đúng các alternative khả dụng và approve verdict `REUSE`, `ADAPT`, `COMPOSE` hoặc `BUILD`; `BUILD` phải có justification rõ;
- chốt mọi decision có thể đổi public contract, trust boundary, data model hoặc rollout;
- approve riêng migration target/command nếu Phase cần chạy migration;
- xác nhận tests/observability/rollback đủ để chứng minh Exit Gate;
- ghi reviewer, date, decision và amendments vào phase plan.

Nếu review làm thay đổi assumption hoặc scope, cập nhật phase plan/canonical docs trước khi code.

### 8.3 Implementation và closeout pass

1. Dùng chính detailed plan đã approve làm execution source; thực hiện task theo dependency/checkpoint, RED → GREEN → REFACTOR.
2. Sau mỗi slice, chạy narrow tests/build/lint phù hợp và cập nhật evidence; không chuyển slice khi gate còn đỏ.
3. Không tự động mở feature, migration, service, topic, database, framework hoặc cleanup ngoài scope.
4. Không tự implement capability phổ biến trái với technology discovery verdict; nếu evidence, pricing/quota, license hoặc constraints thay đổi, dừng slice và đưa decision quay lại review trước khi đổi từ reuse/adapt/compose sang build hoặc ngược lại.
5. Khi behavior thay đổi, cập nhật finding/canonical docs trong cùng slice; mọi finding phải có owner, final state, test evidence, rollback và residual risk.
6. Trước khi đóng Phase, chạy fresh full verification, review correctness/readability/architecture/security/performance và kiểm tra không có scope leakage.
7. Chỉ đổi phase status thành `CLOSED` khi toàn bộ DoD/Exit Gate pass. Sau đó mới lập detailed plan cho Phase kế tiếp bằng lại protocol này.

### 8.4 Copy-ready request contract

```text
Lấy Phase [N] từ docs/discovery/06-master-roadmap.md. Dùng Reusable phase extraction protocol và Phase 1 làm reference. Đọc canonical docs/findings liên quan, đối chiếu live source/schema/routes/config/tests/Git state và sửa assumption drift. Với capability/feature mới, làm technology discovery khi lựa chọn chưa rõ; ưu tiên solution hiện có. Tạo detailed phase plan chỉ khi cần handoff hoặc contract. Chỉ dừng sau plan khi request planning-only; với implementation task, workflow và development authority theo `AGENTS.md`.
```
