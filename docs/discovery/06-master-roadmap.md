# Master Roadmap & Phase Plans

## 1. Planning principles

- Roadmap đi theo dependency và risk, không theo số page/feature.
- P0 security/financial/core-evidence là release blockers.
- Mỗi phase đóng một set invariants có test/reconciliation evidence.
- Không tạo service/topic/database nếu module trong owner hiện tại đủ.
- Product AI và thesis agents là hai workstream khác nhau, cùng dùng evidence substrate.
- Product Core phải chứng minh một learning loop usable/accessibile trước khi thêm breadth hoặc AI marketing.
- Migration chỉ là proposal cho tới khi được phê duyệt riêng.

## 2. Target architecture direction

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

## 3. Dependency roadmap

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
Phase 5  AI-native assistive product workflows
   ↓
Phase 6  Controlled single-/multi-agent thesis experiment
   ↓
Phase 7  MCP/interoperability decision (optional)
```

## 4. Phase catalogue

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

### Phase 5 — AI-native assistive workflows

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

### Phase 6 — Thesis experiment

**Goal:** evaluate D0 vs A1 vs A2 on frozen evidence tools/cases.

Scope: protocol preregistration, repeated runs, held-out cases, deterministic scorer + human sample, statistical analysis, failure taxonomy and reproducible artifact bundle.

Exit criteria: results reproducible from code SHA/config manifest; claims report accuracy/evidence/safety/cost/latency, including negative results.

### Phase 7 — MCP/interoperability decision

**Goal:** decide, not assume, whether MCP improves tool interoperability/research reproducibility.

Exit criteria: ADR with native-tool baseline, threat model, operational cost and a concrete interoperability benefit. No write tools in initial scope.

## 5. Phase 1 plan — large to small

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
- Prepare additive migration, dry-run verification and rollback; do not execute without approval.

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

## 6. Stop conditions and change control

Stop a phase and return to architecture review if:

- a fix requires cross-service DB access;
- a new service/topic/database is proposed without measured boundary need;
- migration cannot preserve/reconcile historical evidence;
- UI must lie about persistence/availability to ship;
- AI is proposed as correctness fallback;
- contract change lacks compatibility/cutover plan;
- P0 test cannot be reproduced deterministically.

After this pass, the next authorized action is **review/approve Phase 1 scope and ADR decisions**, not implementation.

## 7. Roadmap delta verdict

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
5. Nếu roadmap/canonical docs đã drift, sửa chúng trước hoặc cùng detailed plan; ghi rõ assumption nào được hiệu chỉnh và evidence source nào dẫn tới thay đổi.
6. Tạo/update `docs/phases/phase-NN/README.md`, trong đó `NN` là số Phase có zero-padding, ví dụ `phase-02`.
7. Detailed plan tối thiểu phải có: mục tiêu; evidence/assumptions; current/target state; scope/out-of-scope; finding ownership/disposition; decision gates; dependency graph; ordered thin slices; files likely touched; data/migration/rollback considerations; API/event/security impact; testing/verification; acceptance criteria; Definition of Done; Exit Gate; review record và stop conditions.
8. Mỗi implementation task phải nhỏ, có dependency, acceptance, verification và rollback; task lớn phải tách thành independently verifiable slices và có checkpoint.
9. Planning pass không được sửa application code, chạy migration, cài package, deploy hoặc mở scope sang Phase khác.
10. Dừng ở trạng thái `PROPOSED — awaiting review`. Chỉ update `tasks/plan.md`/`tasks/todo.md` như pointer/gate nếu cần; không tạo competing roadmap.

### 8.2 Review gate

Trước implementation, reviewer phải:

- approve/amend scope, non-goals, owners và finding disposition;
- chốt mọi decision có thể đổi public contract, trust boundary, data model hoặc rollout;
- approve riêng migration target/command nếu Phase cần chạy migration;
- xác nhận tests/observability/rollback đủ để chứng minh Exit Gate;
- ghi reviewer, date, decision và amendments vào phase plan.

Nếu review làm thay đổi assumption hoặc scope, cập nhật phase plan/canonical docs trước khi code.

### 8.3 Implementation và closeout pass

1. Dùng chính detailed plan đã approve làm execution source; thực hiện task theo dependency/checkpoint, RED → GREEN → REFACTOR.
2. Sau mỗi slice, chạy narrow tests/build/lint phù hợp và cập nhật evidence; không chuyển slice khi gate còn đỏ.
3. Không tự động mở feature, migration, service, topic, database, framework hoặc cleanup ngoài scope.
4. Khi behavior thay đổi, cập nhật finding/canonical docs trong cùng slice; mọi finding phải có owner, final state, test evidence, rollback và residual risk.
5. Trước khi đóng Phase, chạy fresh full verification, review correctness/readability/architecture/security/performance và kiểm tra không có scope leakage.
6. Chỉ đổi phase status thành `CLOSED` khi toàn bộ DoD/Exit Gate pass. Sau đó mới lập detailed plan cho Phase kế tiếp bằng lại protocol này.

### 8.4 Copy-ready request contract

```text
Lấy Phase [N] từ docs/discovery/06-master-roadmap.md. Dùng Reusable phase extraction protocol trong chính tài liệu này và Phase 1 làm reference. Đọc canonical docs/findings liên quan, đối chiếu live source/schema/routes/config/tests/Git state, sửa assumption drift trước, rồi tạo/update docs/phases/phase-NN/README.md. Planning-only cho tới review; sau approval implement đúng plan đến khi DoD/Exit Gate pass, cập nhật findings/docs, đóng Phase rồi mới chuyển Phase tiếp theo. Không scope creep và không chạy migration nếu chưa được approve riêng.
```
