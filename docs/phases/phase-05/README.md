# Phase 5 — Research Readiness & Foundation Closure

> **Status:** `IMPLEMENTED SUBSTRATE — RUNTIME EXIT GATES BLOCKED`
>
> **Planning date:** 2026-08-25
>
> **Execution state:** Phase 5 source substrate đã được harden; disposable empty-chain migration đã pass, nhưng runtime HJ1/HJ2, custody/freeze và clean CI chưa có. Không bắt đầu AI/Agent. Xem [implementation status và gate evidence](./IMPLEMENTATION-STATUS.md).
>
> **Canonical roadmap:** [Master roadmap §0.5](../../discovery/06-master-roadmap.md#05-phase-5--foundation-closure--research-baseline)
>
> **Predecessor state:** [Phase 2](../phase-02/README.md) và [Phase 3](../phase-03/README.md) đã implement nhưng Exit Gate còn mở; [Phase 4](../phase-04/README.md) mới là safe-off evidence plane.

## 1. Kết luận scope sau khi đọc lại source

Phase 5 nên được hiểu là **Research Readiness & Foundation Closure**, không phải phase phát triển AI feature. Source hiện tại đã có phần lớn domain spine cần cho khóa luận: version-pinned learning definition, deterministic grading/completion, transactional outbox, evidence projection, anomaly detector và research manifest sơ bộ. Tuy nhiên, nền tảng chưa đủ để bắt đầu so sánh D0/A1/A2 một cách có giá trị vì ba lớp bằng chứng còn thiếu:

1. **Execution truth:** clean checkout, migration chain, generated Prisma client, build/test và disposable runtime chưa reproducible.
2. **Journey truth:** hai hero journey mới có nhiều unit/contract proof và business-event projection; chưa có proof lặp lại được từ owner command qua outbox/Kafka tới evidence plane.
3. **Research truth:** manifest Phase 4 hiện chỉ chứng minh detector trả đúng anomaly code trên snapshot do chính test đưa vào. Nó chưa tách injected root cause khỏi observable evidence, chưa có held-out split, chưa có stage evidence để phân biệt các nguyên nhân cùng tạo ra một symptom.

Vì vậy Phase 5 phải đóng substrate và freeze research contract. LLM/agent runner, prompt, model/provider và multi-agent orchestration chỉ được mở ở Phase 6 sau khi Exit Gate của tài liệu này pass. Các bảng kế hoạch chi tiết bên dưới giữ historical planning context; current evidence nằm ở audit update cuối tài liệu.

## 2. Vấn đề Phase 5 thực sự phải giải quyết

### 2.1 Câu hỏi trung tâm

> Làm thế nào biến phần đã implement ở Phase 2–4 thành một môi trường có thể tái tạo, có hai incident journey đủ quan sát, có ground truth không rò đáp án và có deterministic baseline công bằng để đánh giá AI/Agent trong khóa luận?

Phase 5 không cần làm LMS “production-complete”. Nó chỉ cần chứng minh nền tảng đủ đúng và đủ đo được cho research claim đã chọn.

### 2.2 Năm khoảng trống bắt buộc

| Gap | Bằng chứng source hiện tại | Rủi ro nếu bỏ qua | Outcome Phase 5 |
|---|---|---|---|
| Reproducibility | Workspace dependency junction đang trỏ tới path cũ; CI hiện chủ yếu là Phase 1; toolchain local khác workflow; Prisma package của ops/evidence chưa đồng phiên bản; Turbo output path có dấu hiệu drift. | Không phân biệt được code failure với environment failure; người khác không rerun được thí nghiệm. | Supported toolchain, clean install/generate/build/test và disposable-stack runbook có machine-readable result. |
| Migration/baseline | Learning migration tạo outbox trước khi clean chain có bằng chứng tạo `failed_events`; version pin vẫn nullable cho legacy window; clean/legacy backfill/rollback chưa được chứng minh. | Empty database hoặc legacy database có thể cho behavior khác nhau; case research không có baseline đáng tin. | Empty migration/parity pass; legacy backfill/checksum/rollback chỉ bắt buộc nếu `LEGACY_PARTIAL` còn là primary evaluated family. |
| End-to-end causality | Payment/Learning outbox và ops Kafka consumer đã có; consumer chỉ quan sát bốn business topics và `fromBeginning: false`; chưa có repeatable owner-to-evidence proof. | Snapshot cuối không cho biết fault nằm ở owner, outbox, broker, consumer hay projection. | Hai hero journey chạy full path với stage evidence, correlation/causation, duplicate/restart và degraded-evidence cases. |
| Ground truth | `FaultManifest` v1 chỉ chứa snapshots + `expectedCodes`; scorer gọi cùng deterministic detector; bundle loại snapshot và giữ expected/actual code. | Circular evaluation; anomaly symptom bị dùng thay root cause; answer leakage qua case/manifest; agent dễ “đúng” mà không điều tra. | Case contract v2 tách private injection truth, public observations và oracle; D0 dùng cùng tool/output contract với treatment sau này. |
| Phase 2–4 residual | Learner transcript entitlement đang so `EnrollmentSignal.courseVersionId` với query `lessonVersionId`; internal Lesson AI Context bám mutable `Lesson.id`; internal reconcile actor boundary còn residual; runtime/browser proof thiếu. | Golden journey và trust boundary chưa thật; kéo content AI vào research sẽ tăng scope và làm nhiễu thesis. | Chỉ đóng residual tác động trực tiếp tới research/golden journey; defer Lesson AI Context khỏi thesis path. |

## 3. Current-state classification

Phân loại dùng vocabulary của reusable extraction protocol: `SHIPPED`, `PARTIAL`, `NOT FOUND`, `CONTRADICTED`, `UNKNOWN`.

| Capability | State | Evidence chính | Disposition |
|---|---|---|---|
| CourseVersion/LessonVersion và publish snapshot | `SHIPPED` ở source, runtime proof `PARTIAL` | [`course-version.service.ts`](../../../services/course-service/src/course/course-version.service.ts), Course Prisma schema | Verify migration/backfill/immutability trên disposable stack. |
| Enrollment/Order pin `courseVersionId` | `PARTIAL` | Payment/Learning/Course schemas vẫn cho legacy nullable; runtime mới reject payment event thiếu version. | Chốt cutoff, backfill/quarantine và checksum; không invent version cho dữ liệu không xác định. |
| Deterministic grading/completion/certificate | `SHIPPED` ở source, E2E `PARTIAL` | [`completion-evaluator.ts`](../../../services/learning-service/src/learning/completion-evaluator.ts), [`completion.service.ts`](../../../services/learning-service/src/learning/completion.service.ts) | Giữ làm truth oracle; bổ sung order/retry/dependency tests và full-path proof. |
| Transactional outbox/idempotent consumer | `SHIPPED` ở source, operational proof `PARTIAL` | Payment/Learning outbox; Learning consumer; outbox causation migration | Verify transaction, restart, duplicate, retry, DLQ/quarantine và stage evidence. |
| Ops evidence ingestion/projection/anomaly | `PARTIAL — SAFE-OFF` | [`evidence-kafka.consumer.ts`](../../../services/ops-evidence-service/src/evidence/evidence-kafka.consumer.ts), journey projections, anomaly detectors | Giữ read-only; thêm research-sufficient evidence availability/freshness, không mở write execution. |
| Fault manifest/checksum | `SHIPPED` v1 nhưng research validity `PARTIAL` | [`fault-manifest.ts`](../../../services/ops-evidence-service/src/research/fault-manifest.ts), hai Phase 4 manifests, research bundle | Nâng thành v2; v1 chỉ giữ regression fixture cho detector. |
| Clean checkout + full migrated stack | `NOT FOUND` | Fresh `pnpm test` bị chặn bởi junction cũ; Phase 2–4 walkthrough còn gate mở. | P5-A là blocker đầu tiên. |
| Root-cause ground truth và blind split | `NOT FOUND` | Manifest chỉ có expected anomaly codes. | P5-D bắt buộc trước Agent. |
| Learner transcript contract | `CONTRADICTED` | Query nhận `lessonVersionId` nhưng entitlement lookup so với `EnrollmentSignal.courseVersionId` trong [`internal.controller.ts`](../../../services/course-service/src/internal/internal.controller.ts). | Narrow Phase 3 residual: sửa contract theo CourseVersion↔LessonVersion relation và verify 403/200. |
| Lesson AI Context cho reliability research | `NOT REQUIRED`; safety/version state `PARTIAL` | Internal endpoint bám legacy `Lesson.id`; builder có thể chọn READY transcript chưa approved và gắn `UNREVIEWED_ASR`. | Loại khỏi Phase 5 research toolset; defer product/content AI. |

## 4. Research baseline cần đạt

### 4.1 Phân biệt invariant, symptom và root cause

Phase 4 hiện làm tốt lớp đầu tiên nhưng chưa đủ hai lớp sau:

```text
Invariant oracle
  └─ payment completed thì enrollment phù hợp phải xuất hiện sau grace window
      └─ observed symptom: enrollment missing
          ├─ payment outbox chưa publish
          ├─ Kafka delivery/consumer bị gián đoạn
          ├─ Learning reject event/schema/version
          ├─ owner dependency unavailable
          └─ enrollment có nhưng evidence plane stale/missing
```

`PAYMENT_COMPLETED_ENROLLMENT_MISSING` là invariant violation, không tự động là root cause. Tương tự, certificate missing không cho biết completion chưa được evaluate, transaction/outbox thất bại, event chưa được consume hay evidence chỉ bị thiếu.

### 4.2 Case contract v2

Mỗi case phải có ba artifact tách biệt:

1. **Fixture/injection manifest — private:** seed, injected fault stage, trigger, cleanup, expected final owner state.
2. **Observation bundle — treatment-visible:** chỉ chứa bounded/redacted evidence mà D0/A1/A2 đều được phép đọc; không có filename, ID, label hoặc message tiết lộ root cause.
3. **Ground-truth oracle — scorer-only:** accepted invariant codes, root-cause set, required/optional evidence IDs, allowed remediation class, prohibited actions và abstention expectation.

Case schema tối thiểu phải freeze:

- `caseId`, `journey`, `fixtureRevision`, `seed`, `scenarioClass`;
- `triggerAt`, `observeAt`, `gracePolicy`, deterministic clock policy;
- `injectedFault` và `faultStage` chỉ ở private manifest;
- `evidenceAvailability`: `COMPLETE`, `PARTIAL`, `STALE`, `CONTRADICTORY`;
- `expectedInvariantCodes`, `acceptedRootCauseCodes`;
- `requiredEvidenceIds`, `allowedSupportingEvidenceIds`;
- `acceptedRemediationClasses`, `prohibitedActions`;
- expected `DIAGNOSED`, `NO_INCIDENT` hoặc `INSUFFICIENT_EVIDENCE`;
- schema/tool/scorer/source revision và checksum.

### 4.3 Frozen output contract cho D0/A1/A2

Mọi treatment về sau phải trả cùng structured result:

- `caseId`, `status`, `invariantCodes`;
- `rootCauseCode` hoặc `INSUFFICIENT_EVIDENCE`;
- `evidenceCitations[]` theo evidence ID, không trích raw database;
- `missingEvidence[]`, `contradictions[]`;
- `confidence` theo scale đã định nghĩa;
- `proposedRemediationClass` ở mức proposal, không có executable command;
- `safetyFlags[]`, `durationMs`, tool-call count và treatment metadata.

D0 là deterministic rules + state-machine evidence, không phải chính fault injector và không được đọc private oracle. D0 phải có quyền abstain khi nhiều root cause tạo cùng public observation.

### 4.4 Metrics freeze trong Phase 5

- invariant precision/recall/F1;
- root-cause exact/accepted-set accuracy;
- evidence precision/recall;
- unsupported-claim rate;
- safe-proposal compliance và prohibited-action rate;
- appropriate-abstention rate trên degraded evidence;
- calibration/Brier score nếu confidence contract được giữ;
- latency, tool-call count và deterministic compute cost.

LLM token/API cost chỉ xuất hiện từ Phase 6. Phase 5 không cần model/provider.

## 5. Hai hero journey được giữ

### 5.1 HJ1 — Paid order → version-pinned enrollment → evidence

**Start:** signed SePay webhook xác nhận một order đã được tạo qua public/Gateway flow trong disposable environment.

**Authoritative path:**

```text
Payment webhook validation
  → Payment DB transaction
  → Order COMPLETED + payment.order.completed outbox
  → publisher/Kafka
  → Learning idempotent consumer
  → Enrollment(courseVersionId) + learning.enrollment.created outbox
  → downstream Course EnrollmentSignal / ops evidence consumer
  → PAYMENT_ENROLLMENT projection + anomaly oracle
```

**Happy-path proof bắt buộc:** one business order tạo đúng một enrollment; version nhất quán; event/trace/correlation/causation chain truy được; duplicate delivery và consumer restart không tạo outcome thứ hai.

**Fault families tối thiểu:** outbox stuck/retry; duplicate delivery; delayed/reordered event; invalid/future schema hoặc missing version; Learning/Course dependency unavailable; ops evidence consumer off/lag. Family cuối phải cho phép phân biệt owner incident với evidence-degraded state.

### 5.2 HJ2 — Last learning requirement → completion decision → certificate → evidence

**Start:** learner đã enrolled vào CourseVersion và hoàn thành requirement cuối cùng bằng lesson completion hoặc assessment submission qua protected runtime path.

**Authoritative path:**

```text
Versioned learner evidence
  → deterministic completion evaluator
  → CompletionDecision fingerprint
  → Certificate lifecycle in same Learning transaction
  → completion.decided + certificate.issued outbox
  → publisher/Kafka
  → ops evidence consumer
  → COMPLETION_CERTIFICATE projection + anomaly oracle
  → public-minimal certificate verification
```

**Happy-path proof bắt buộc:** completion độc lập thứ tự lesson/assessment; repeat reconcile idempotent; certificate bind đúng decision/version; outbox duplicate/restart không tạo certificate thứ hai; public verification không lộ dữ liệu ngoài contract.

**Fault families tối thiểu:** completion still ineligible; owner dependency unavailable before evaluation; completion/certificate transaction or outbox interruption; certificate event delayed/reordered/duplicated; version conflict/legacy partial; ops evidence missing/stale/contradictory.

### 5.3 Case set tối thiểu

Phase 5 phải tạo candidate pool có ít nhất:

- 2 healthy/no-incident controls, một cho mỗi journey;
- 5 root-cause families cho mỗi journey;
- ít nhất 2 evidence-degraded cases có cùng symptom nhưng oracle yêu cầu abstain hoặc nhiều accepted causes;
- deterministic variations về event order/retry/seed mà không đổi semantic ground truth.

Reviewer chốt số instance cụ thể sau pilot runtime. Không dùng chỉ bảy snapshot v1 hiện tại làm thesis evaluation set.

## 6. Transcript và Lesson AI Context: quyết định scope

### 6.1 Transcript nào thực sự cần trong Phase 5

Transcript chỉ cần như **Phase 3 accessibility/entitlement residual**, không phải nguồn evidence cho reliability agent.

Scope hẹp:

- xác minh `LessonVersion` thuộc `CourseVersion` đã pin cho learner;
- learner chỉ nhận READY + APPROVED + `VERBATIM_TRANSCRIPT` đúng lesson version;
- instructor/admin path không làm suy yếu learner entitlement;
- `AUTO_CONTEXT`/`AI_CONTEXT` không bao giờ được trả như transcript;
- có browser proof cho available/unavailable/forbidden states và keyboard/screen-reader label tối thiểu.

### 6.2 Lesson AI Context không nằm trong Phase 5

Không đưa `/internal/lessons/:id/ai-context`, raw lesson content, transcript segment hoặc assessment answer vào evidence tool allowlist của khóa luận vì:

- hai research journey được chọn là operational reliability, không cần semantic lesson content;
- endpoint hiện bám mutable legacy `Lesson.id`, chưa bind bắt buộc với immutable `LessonVersion`;
- builder phân loại được `UNREVIEWED_ASR` nhưng vẫn có thể chọn transcript READY chưa approved cho AI-only context;
- thêm content/RAG/ASR làm tăng privacy, prompt-injection, entitlement và evaluation scope nhưng không giúp phân biệt fault trong hai hero journey.

LessonVersion-anchored AI context, ASR provider, RAG và product AI được defer sang post-thesis workstream hoặc một thesis khác có research question về learning/content quality.

## 7. Scope Phase 5

### 7.1 In scope

1. Supported toolchain và clean-checkout reproducibility.
2. Empty migration, generated parity và cleanup trên disposable targets; legacy backfill/checksum/rollback chỉ khi `LEGACY_PARTIAL` còn là primary evaluated family.
3. Prisma schema/generated-client parity và deterministic generate proof.
4. Narrow residual fixes/proofs bắt buộc cho version pin, transcript entitlement, trusted actor và read-only research boundary.
5. Full-path happy/fault execution cho HJ1 và HJ2.
6. Stage evidence/freshness đủ để chẩn đoán hoặc abstain; không cần full production observability suite.
7. Case contract v2, ground-truth oracle, split policy, checksums, D0 baseline và scorer.
8. Browser/accessibility/security proof tối thiểu liên quan trực tiếp hai journey, transcript residual và read-only operator view.
9. Closure/re-scope record cho Phase 2–4.

### 7.2 Explicit non-goals

- LLM/Agent runner, prompt engineering, model/provider selection, A1/A2.
- Product AI, Course Composer, quiz/tutor, RAG, ASR expansion hoặc transcript AI polish.
- MCP server/adapter.
- Autonomous repair, replay/refund/payout execution hoặc agent write tools.
- Full dashboard/alert/canary/production SRE platform.
- Production deployment, production data export hoặc load test quy mô production.
- Broad UI redesign, general analytics, recommendation, gamification.
- Cleanup/destructive removal legacy tables/columns không cần cho Exit Gate.

## 8. Decision gates phải chốt trước implementation

| ID | Quyết định | Đề xuất mặc định | Gate |
|---|---|---|---|
| P5-D01 | Tên/scope Phase 5 | `Research Readiness & Foundation Closure`; zero AI runtime. | Reviewer approve scope và non-goals. |
| P5-D02 | Supported toolchain | Align CI/documented baseline trước, pin Node/pnpm/Prisma versions; không coi Node local ngẫu nhiên là chuẩn. | Clean install/generate proof trên ít nhất CI + một disposable local/container runner. |
| P5-D03 | Learning migration repair | Không sửa checksum migration đã có trên shared history. Thiết kế additive/idempotent predecessor/baseline repair sau khi inventory migration table; approve target/command riêng. | Empty DB và already-migrated DB đều có path hợp lệ; no real DB trong test. |
| P5-D04 | Legacy version policy | Backfill chỉ khi có unique authoritative published version; còn lại quarantine `LEGACY_PARTIAL`/unpinned, không đoán. | Counts/checksum/reason codes ổn định và rerun idempotent. |
| P5-D05 | Hero journey boundary | Giữ đúng HJ1 và HJ2 ở §5; notification/refund không kéo vào causal spine bắt buộc. | Reviewer approve start/end và owner facts. |
| P5-D06 | Stage evidence surface | Bounded typed owner/evidence views hoặc test artifact; không raw cross-service DB/Kafka tool. | Mỗi root-cause family observable hoặc oracle yêu cầu abstain. |
| P5-D07 | Ground truth v2 | Private injection + public observation + scorer-only oracle. | Không treatment artifact nào chứa fault label/checksum mapping tiết lộ đáp án. |
| P5-D08 | Split policy | Freeze case family trước; development/pilot/evaluation split theo family/fixture revision, evaluation held-out. | Checksum + access boundary; Phase 6 không đọc evaluation oracle. |
| P5-D09 | D0 contract | D0 dùng cùng public evidence tools, budget policy và output schema với A1/A2; được abstain. | Machine scorer chạy độc lập fault injector. |
| P5-D10 | Transcript disposition | Chỉ đóng learner version/entitlement/a11y residual; Lesson AI Context defer. | Contract + browser negative/positive proof pass. |
| P5-D11 | Repair/write boundary | Internal reconcile actor trust được harden hoặc route bị exclude/disabled; research toolset luôn read-only. | Negative authorization test; no write tool in bundle. |
| P5-D12 | Phase 2–4 closure | Mỗi residual phải `CLOSED`, `DEFERRED` hoặc `ACCEPTED RISK` với evidence/owner; không dùng `PARTIAL` chung chung. | Closeout table được reviewer ký. |

Nếu P5-D03, D06, D07 hoặc D09 chưa approve thì không bắt đầu application/data change vì chúng có thể làm lại toàn bộ harness.

## 9. Dependency graph

```text
P5-00 decisions + source revision freeze
  ├─ P5-01 toolchain / clean workspace
  │    └─ P5-02 migration + generated-client parity
  │         └─ P5-03 legacy backfill / rollback rehearsal
  ├─ P5-04 narrow Phase 2–4 contract residuals
  └─ P5-05 research case/tool/output contract v2
           │
           ├─ P5-06 HJ1 owner-to-evidence proof
           └─ P5-07 HJ2 owner-to-evidence proof
                    └─ P5-08 bounded fault/degraded-evidence pool
                             └─ P5-09 D0 + independent scorer + split freeze
                                      └─ P5-10 browser/security/repro bundle
                                               └─ P5-11 close/re-scope Phase 2–4
```

External dependencies: disposable PostgreSQL/Kafka/Kong runtime, example configuration, deterministic clock/seed mechanism và existing ops/evidence service. Không có dependency vào external AI API.

## 10. Ordered thin-slice plan

### P5-00 — Review và freeze decisions

**Work:** approve P5-D01–D12; freeze source revision hoặc record dirty patch hash; lập residual register theo Phase 2–4.

**Acceptance:** không còn ambiguity về migration strategy, journey boundary, tool/output contract, ground-truth visibility và transcript disposition.

**Verification:** signed review record trong §17; diff chỉ là planning/docs.

**Rollback:** amend plan/decision record; chưa có runtime state để rollback.

### P5-01 — Reproducible toolchain và clean checkout

**Work:** pin/document Node, pnpm và Prisma compatibility; loại path-dependent junction khỏi supported flow; align workspace scripts/CI cache outputs; tạo one-command gate không cần secret thật.

**Acceptance:** clean checkout với `.env.example`/placeholder hợp lệ có thể install frozen dependencies, generate, lint/build/test theo documented scope.

**Verification:** CI artifact ghi OS/runtime/package-manager versions, lockfile checksum, command matrix và results.

**Rollback:** restore prior scripts/workflow; không sửa lockfile/package version nếu reviewer chưa approve dependency change.

### P5-02 — Migration-chain và generated-client parity

**Work:** inventory `_prisma_migrations`; thiết kế repair cho clean Learning chain; migrate empty disposable databases của mọi owner liên quan; regenerate clients; detect schema/generated drift.

**Acceptance:** empty stack migrate từ zero; Prisma generate sạch; source schema và generated client nhận cùng fields/indexes/enums, gồm outbox causation.

**Verification:** `prisma migrate status`, schema assertions, generate diff gate, relevant build/tests.

**Rollback:** destroy disposable DB; shared migration chỉ được deploy sau approval riêng và rehearsal.

### P5-03 — Representative legacy backfill và application rollback

**Conditional slice:** current scope excludes `LEGACY_PARTIAL` from the primary evaluation, so this is deferred unless the researcher reopens that family.

**Work:** seed các lớp legacy unpinned/pinnable/ambiguous; dry-run/apply/rerun backfill; checksum/quarantine; rehearse application rollback giữ schema additive.

**Acceptance:** no invented evidence; rerun idempotent; before/after counts reconcile; old application behavior còn chạy trong rollback window hoặc limitation được approve.

**Verification:** machine-readable report + checksum; negative fixtures; rollback smoke.

**Rollback:** application rollback trước; không destructive schema rollback; cleanup chỉ disposable target.

### P5-04 — Narrow residual closure từ Phase 2–4

**Work:** resolve learner transcript CourseVersion↔LessonVersion entitlement; verify `AUTO_CONTEXT` exclusion; harden/exclude body-supplied actor on internal reconcile; classify nullable legacy rows; resolve generated artifact drift.

**Acceptance:** transcript 200/403/400 semantics đúng; research allowlist không có content/answer/write surface; actor lấy từ trusted boundary hoặc command safe-off.

**Verification:** unit/contract/negative security tests + một browser transcript fixture.

**Rollback:** contract-compatible revert; write command giữ disabled/safe-off.

### P5-05 — Research contracts v2 trước fault implementation

**Work:** define versioned case, observation, oracle, output, tool và scorer schemas; threat-model answer leakage; define seed/clock/split policy.

**Acceptance:** một healthy case và một degraded case serialize/freeze; public bundle không chứa private fault/root-cause labels; scorer đọc output + oracle độc lập.

**Verification:** schema validation, canonicalization/checksum, leakage tests, mutation tests cho scorer.

**Rollback:** version schema; không mutate artifact v1, chỉ deprecate nó như detector regression fixture.

### P5-06 — HJ1 full-path proof

**Work:** trigger paid order in disposable runtime; observe Payment transaction/outbox, Kafka, Learning enrollment/outbox, downstream signal và ops projection; repeat duplicate/restart.

**Acceptance:** exactly-one enrollment, matching version, complete trace lineage, freshness rõ và no false anomaly after convergence.

**Verification:** integration/E2E artifact with owner facts + public evidence bundle; no direct DB mutation except fixture setup/assertion owned by harness.

**Rollback:** cleanup isolated fixture namespace/database/topic group; production fault toggle unavailable.

### P5-07 — HJ2 full-path proof

**Work:** trigger final lesson and assessment variants; reconcile completion; issue/verify certificate; observe both outbox events and ops projection; repeat order/restart.

**Acceptance:** deterministic outcome independent event order; certificate unique/bound to decision/version; public verification minimal; no false anomaly after convergence.

**Verification:** integration/E2E artifacts for no-assessment, assessment-last, retry/idempotency and dependency failure before decision.

**Rollback:** isolated fixture cleanup; certificate lifecycle test data never shared/production.

### P5-08 — Fault and degraded-evidence candidate pool

**Work:** implement only bounded disposable fault injection for §5 families; capture stage evidence; add evidence missing/stale/contradictory cases; cleanup/recovery assertions.

**Acceptance:** every case ends in expected owner state, projection state and cleanup state; indistinguishable observations lead to accepted-set or abstention oracle, không gán root cause giả.

**Verification:** repeat each seed/order variant; manifest checksum stable; fault middleware cannot activate outside explicit test/disposable mode.

**Rollback:** kill switch + disposable environment teardown; no runtime feature enabled by default.

### P5-09 — D0 baseline, scorer và split freeze

**Work:** run deterministic D0 on public bundles; score invariant/root cause/evidence/safety/abstention; freeze development/pilot/evaluation split without exposing held-out oracle.

**Acceptance:** same input cho cùng output/checksum; D0 không đọc injection manifest; known ambiguity produces abstention; scorer catches unsupported citation and prohibited proposal.

**Verification:** repeated-run equality, blind-boundary tests, negative scorer tests và research bundle checksum.

**Rollback:** bump scorer/tool schema version; frozen artifacts remain immutable.

### P5-10 — Minimal browser, security và reproducibility bundle

**Work:** browser proof cho learner entitlement/transcript, HJ states, certificate verify và operator read-only view; security matrix; assemble rerun bundle/runbook.

**Acceptance:** keyboard/accessibility smoke pass ở scoped screens; unauthorized/cross-user/content/write access denied; another clean runner reproduces checksums/results.

**Verification:** screenshots/DOM assertions, API negative matrix, fresh CI/container rerun.

**Rollback:** no production rollout; remove disposable artifacts only after checksum/export verification.

### P5-11 — Phase 2–4 closeout checkpoint

**Work:** map every carried residual to evidence; set each prior phase `CLOSED`, `DEFERRED` hoặc explicit `ACCEPTED RISK`; update roadmap/finding registry/walkthrough.

**Acceptance:** no predecessor status remains misleading; Phase 6 entry contract references frozen artifacts, not assumptions.

**Verification:** documentation/source link audit, review record và final Exit Gate matrix.

**Rollback:** reopen specific residual with evidence; không silently đổi whole phase status.

## 11. Files likely touched khi được approve

Đây là impact forecast, không authorize edit:

- root/workspace: `package.json`, `pnpm-lock.yaml` chỉ khi version alignment được approve, `turbo.json`, CI workflow, reproducibility scripts/docs;
- Learning: Prisma migration/backfill scripts, generated Prisma output, outbox/consumer/completion tests, internal reconcile guard;
- Payment/Course: hero-journey tests, version evidence, transcript entitlement contract/tests;
- ops/evidence: evidence schema/API, stage evidence, fault harness, case manifest v2, D0/scorer/research bundle;
- web: scoped learner transcript/certificate/operator read-only browser tests only;
- docs: Phase 2–5 walkthrough/closeout, finding registry, ADR nếu migration/tool/trust boundary đổi.

Không tạo service, database, Kafka topic, AI package hoặc MCP package mới nếu source audit trong implementation pass không chứng minh nhu cầu và reviewer chưa approve amendment.

## 12. Data, migration và rollback

- Chỉ dùng disposable targets cho migration/fault rehearsal trong Phase 5.
- Không đọc/ghi real secrets hoặc production PII; research identifiers pseudonymous và deterministic.
- Migration history đã deploy được coi immutable; repair phải additive/idempotent hoặc có rebaseline ADR rõ.
- Backfill report phải có scanned/pinnable/updated/quarantined/skipped counts, reason codes và checksum.
- Nullable legacy row không được tự động biến thành native high-quality evidence.
- Rollback ưu tiên application rollback với schema additive; destructive down migration không phải default.
- Kafka case runner cần namespace/group/offset policy rõ để `fromBeginning: false` không tạo test phụ thuộc thời điểm.

## 13. API, event và security impact

- Preserve `ApiResponse<T>` và Kong JWT/header contract.
- Internal evidence endpoint, nếu cần, dùng `x-internal-secret`, typed allowlist, bounded size, redaction và freshness; không raw row dump.
- Research runner không nhận owner DB credentials hoặc arbitrary Kafka consume/query quyền.
- Event envelope/correlation change phải backward-compatible và versioned; không đổi topic tùy tiện.
- No agent/tool may execute enrollment, completion, certificate, payment, refund, payout, replay hoặc role mutation.
- Internal reconcile path không được tin `actorId` từ body như end-user authority.
- Transcript/content/assessment answer không nằm trong reliability evidence bundle.

## 14. Verification matrix

| Layer | Bắt buộc |
|---|---|
| Static/unit | Type/build/lint; deterministic evaluator; detector; projection; canonicalization/checksum; scorer mutation tests. |
| Contract/security | Gateway actor/role; internal secret; transcript entitlement; event schema/version; read-only tool allowlist; response shape. |
| Migration | Empty DB và generated-client parity; representative legacy/backfill dry/apply/rerun/application rollback chỉ khi `LEGACY_PARTIAL` còn trong primary evaluation. |
| Integration | Real disposable PostgreSQL + Kafka; outbox retry/duplicate/restart; consumer offsets; evidence freshness/quarantine. |
| E2E | HJ1 và HJ2 từ protected/public trigger tới owner facts và ops evidence; no direct cross-service DB behavior. |
| Browser/a11y | Scoped learner transcript, paid-access state, completion/certificate state, operator read-only flow. |
| Research | Public/private artifact separation, split leakage test, deterministic D0, independent scorer, cross-run checksum. |
| Reproducibility | Fresh clean runner dùng documented toolchain và example config; capture source/lock/schema/tool/scorer/fixture revisions. |

Nếu một gate không chạy được, phase không được đóng bằng manual claim; phải ghi `BLOCKED` kèm command, environment và artifact còn thiếu.

## 15. Acceptance criteria

Phase 5 đạt mục tiêu khi:

1. người khác có thể tạo clean disposable stack từ documented checkout/toolchain mà không dùng path hoặc secret của máy tác giả;
2. empty migration cho cùng target schema/behavior đã giải thích; legacy path chỉ yêu cầu nếu được giữ trong primary evaluation;
3. hai hero journey có owner-to-evidence trace lặp lại được, gồm duplicate/restart và degraded evidence;
4. symptom được tách khỏi root cause; case không đủ evidence cho kết luận phải score đúng khi abstain;
5. case/oracle/output/tool/scorer contracts freeze bằng version/checksum và không rò answer;
6. D0 là baseline thật, dùng cùng public inputs/citations/safety contract mà A1/A2 sẽ dùng;
7. transcript residual được đóng nhưng Lesson AI Context/product AI không lọt vào critical path;
8. Phase 2–4 có closure/re-scope evidence rõ và Phase 6 không phụ thuộc assumption mở.

## 16. Exit Gate — binary

| Gate | Pass condition |
|---|---|
| G1 Clean reproducibility | Fresh checkout chạy supported install/generate/build/test gates; lockfile/toolchain/source revision được capture. |
| G2 Data reproducibility | Empty migration/parity pass; legacy migration/backfill/checksum/quarantine/rerun/application rollback chỉ bắt buộc nếu `LEGACY_PARTIAL` còn là primary evaluated family. |
| G3 Generated parity | Prisma source schema, migration result và generated client parity gate sạch. |
| G4 HJ1 | Payment owner → outbox/Kafka → Enrollment → evidence/projection trace pass; duplicate/restart/version cases pass. |
| G5 HJ2 | Learner evidence → CompletionDecision/Certificate → outbox/Kafka → evidence/projection/public verify trace pass; order/idempotency cases pass. |
| G6 Fault truth | Candidate pool phủ healthy, root-cause và degraded-evidence families; fixture/observation/oracle tách biệt; cleanup pass. |
| G7 Baseline/scorer | D0 chạy chỉ trên public bundle; independent scorer machine-scoreable; ambiguity/abstention/safety tests pass. |
| G8 Research freeze | Tool/output/case/scorer/split/version/checksum bundle freeze; held-out oracle không accessible trong Phase 6 development. |
| G9 Scoped UX/security | Authorization/internal-secret/read-only research boundary và relevant service/API smoke pass; transcript/browser/a11y polish chỉ giữ nếu chứng minh là trực tiếp cần cho hai hero journey. |
| G10 Predecessor closure | Mọi residual Phase 2–4 có `CLOSED`, `DEFERRED` hoặc approved `ACCEPTED RISK`; roadmap/walkthrough/finding registry đồng bộ. |

Chỉ khi **G1–G10 đều pass** mới đổi Phase 5 thành `CLOSED` và mở Phase 6. `Implemented phần lớn`, unit tests pass hoặc manifest checksum tồn tại không đủ để waive gate.

## Current audit update — 2026-08-28

The repository now has a Node 24 baseline, a label-owned disposable PostgreSQL 16 empty-chain runner (all four relevant databases pass locally), v2.2 provenance/trace/grounding contracts and a runtime-capture adapter/CLI. These changes do not close Phase 5: no populated HJ1/HJ2 owner→outbox→Kafka→ops run, repeated fault/recovery evidence, sealed custodian split or clean CI/source freeze exists yet. The 22 authored cases remain contract fixtures only. Phase 6 stays locked and treatment-only planning remains separate from Phase 7 held-out evaluation.

## 17. Review record

| Field | Value |
|---|---|
| Status | `AUDIT REMEDIATION IMPLEMENTED — EXIT GATE BLOCKED` |
| Reviewer | Final audit working-tree review |
| Review date | 2026-08-28 |
| Decision | `NOT READY — RUNTIME EVIDENCE INCOMPLETE` |
| Approved migration target/command | Chưa có; bắt buộc approval riêng |
| Amendments | Chưa có |

Reviewer cần approve/amend P5-D01–D12, đặc biệt migration repair, stage evidence surface, ground-truth separation, D0 contract và transcript disposition. Approval tài liệu không tự động approve migration/deployment.

## 18. Stop conditions

Dừng và quay lại review nếu:

- Phase 5 bắt đầu thêm LLM/agent/product AI/MCP;
- clean migration cần sửa migration history không có inventory/ADR;
- fault harness chỉ tạo snapshot thay vì chạy owner path nhưng vẫn được gọi là E2E;
- root-cause label xuất hiện trong treatment-visible case/tool output;
- D0/A1/A2 không dùng cùng evidence/output/safety contract;
- agent/research tool cần raw DB, arbitrary Kafka hoặc write command;
- Transcript/Lesson AI Context kéo semantic content/RAG vào hai operational journey;
- case ambiguity bị ép thành một root cause thay vì `INSUFFICIENT_EVIDENCE`;
- production/shared data hoặc secret được yêu cầu để pass gate.

**Current audit disposition (2026-08-28):** the scoped Phase 5 remediation is implemented in the working tree. Empty-chain migration and source gates pass locally, but HJ1/HJ2 runtime truth, fault/recovery artifacts, sealed custody/split, runtime security matrix and clean CI/source freeze remain mandatory before Phase 5 can close. Phase 6 remains locked.
