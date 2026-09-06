# Phase 4 — Business reconciliation, observability và evidence platform (historical)

> **HISTORICAL — 2026-09-06:** This Phase 4 record is retained for provenance. Current phase authority is [`../../roadmap/ROADMAP.md`](../../roadmap/ROADMAP.md).

> **Status:** `PARTIALLY IMPLEMENTED — SAFE-OFF; EXIT GATE OPEN; IMPLEMENTATION STOPPED FOR ROADMAP REVIEW`
> **Planning baseline:** 2026-08-20 · `HEAD 2328cdd` + Phase 2/3 working tree chưa close
> **Predecessor gate:** [Phase 3](../phase-03/README.md) phải `CLOSED`
> **Historical canonical source:** [Master roadmap § Phase 4](../../discovery/06-master-roadmap.md)
> **Execution checklist:** [WALKTHROUGH.md](./WALKTHROUGH.md)
> **Post-Phase-4 review — 2026-08-25:** Phase 4 được re-scope thành research-sufficient read-only evidence/anomaly substrate. Full refund/replay execution, full dashboard/alert/canary và broad production reconciliation không còn nằm trên thesis critical path. Residual bắt buộc được chuyển vào Phase 5 foundation closure; write commands vẫn safe-off.

## 1. Mục tiêu

Phase 4 tạo nền tảng read-only để business state xuyên service có thể quan sát, giải thích và phát hiện anomaly mà không phải đoán từ log hoặc sửa DB. Bounded recovery chỉ dừng ở preview/simulation safe-off cho tới khi có approval và evidence riêng; production-grade reconciliation platform không còn là điều kiện để bắt đầu hướng khóa luận.

Kết quả cần đạt:

1. phát hiện deterministic các case missing, duplicate, delayed và contradictory trong payment→enrollment→learning→notification;
2. phát hiện completion→certificate divergence;
3. trace được hero journey bằng correlation/causation IDs và evidence có freshness;
4. replay/reconcile command idempotent, authorized, previewable và audited;
5. outbox, DLQ, Kafka lag, projection delay và SLO có metric/alert/runbook;
6. fault-injection case manifest và research-safe ground truth có thể freeze/reproduce.

Phase 4 không thay owner-domain truth bằng một “super database”. Mỗi service vẫn sở hữu schema và invariant của mình.

## 2. Điều kiện vào phase

P4-00 không pass nếu thiếu một trong các evidence sau:

- Phase 2 migrations/backfills/checksums/rollback rehearsal đã hoàn tất;
- Phase 3 bốn actor golden paths, accessibility và SLO pilot đã có evidence;
- payment event bắt buộc pin `courseVersionId`;
- completion/certificate canonical events có `eventId`, trace và outbox;
- ba Phase 3 support commands có precondition, idempotency và audit;
- residual-risk list xác định rõ case nào còn là product gap, case nào là operational anomaly.

Nếu Phase 3 chưa close, tài liệu này chỉ là planning artifact; không tạo service/schema/package/migration.

**Amendment 2026-08-20:** Product Owner approved early safe-off implementation with a dedicated `ops/evidence` service and minimum refund reconciliation scope. This supersedes the implementation prohibition above only; it does not permit migration execution, production rollout, write-command enablement, or Phase 4 closure. See [ADR-012](../../decisions/ADR-012-phase-04-safe-off-early-activation.md).

## 3. Live baseline và khoảng trống kế thừa

| Area | Live foundation | Gap Phase 4 phải xử lý |
|---|---|---|
| Payment/order | append-only order events, outbox, version-pinned order | chưa có cross-service convergence view, anomaly queue, full refund evidence/reconcile |
| Enrollment | idempotent Kafka consumer, pinned version | delayed/missing projection chỉ xử lý từng case, chưa có scheduled detector/SLO |
| Learning | append-only evidence, CompletionDecision, bounded reconcile | chưa có fleet scan, anomaly aging, repair outcome metrics |
| Certificate | bind CompletionDecision, lifecycle rõ | chưa có completion→certificate reconciliation queue/alert |
| Notification | eventId dedupe cho core events | delivery attempt/failure/retry evidence và domain→notification completeness còn partial |
| Kafka/outbox/DLQ | retry/DLQ utilities và admin DLQ surface có nền | replay range/preview/causation/audit/lag alert chưa thành platform |
| Support | ticket shell + ba owner commands | chưa có generic evidence timeline, freshness/partial state, anomaly ownership/assignment |
| Observability | trace header/logging có nền | metric names, SLO windows, alert thresholds, dashboards và runbooks chưa canonical |
| Research | chưa có frozen case manifest/ground truth | thiếu pseudonymization, deterministic seeding/scoring và artifact manifest |

Finding chính được kế thừa: `PAY-001`, `NOTIF-001`, `OBS-001`, phần platform của `ADMIN-001`, `TEST-001` và residual `UX-002`. Finding chỉ close khi có live evidence; plan approval không đổi registry.

## 4. Scope

### 4.1 In scope

- Payment→Enrollment→Learning→Notification reconciliation.
- Completion→Certificate reconciliation.
- Correlation/evidence read models, anomaly queue, case timeline và owner assignment.
- Metrics, SLOs, alert rules, dashboards và runbooks cho hero journeys.
- Outbox health, DLQ semantics, bounded replay và Kafka lag visibility.
- Idempotent repair commands gọi đúng owner service; command preview/precondition/audit.
- Refund evidence lifecycle tối thiểu nếu P4-D8 được approve; không làm generic accounting suite.
- Fault injection cho missing/duplicate/delayed/out-of-order/dependency-down cases.
- Research-safe dataset, frozen ground truth và reproducible artifact bundle.

### 4.2 Out of scope

- Raw cross-service DB query/editor hoặc arbitrary admin mutation.
- Một service mới sở hữu lại payment/enrollment/completion/certificate truth.
- Autonomous/AI remediation, incident summarizer hoặc MCP write tools; các phần này thuộc Phase 5+.
- Full data warehouse/BI lake, generic log platform hoặc vendor migration.
- Marketing campaign engine, recommendation, gamification và unrelated product UX.
- Chargeback/fraud engine, tax/accounting, payout redesign ngoài residual đã được approve.
- Destructive cleanup legacy columns/tables trong cùng rollout.

## 5. Nguyên tắc kiến trúc

```text
Owner services
  ├─ own DB + invariants
  ├─ outbox → versioned events
  ├─ read-only internal evidence API
  └─ bounded reconcile command API
            │
            ▼
Evidence/Reconciliation plane (non-authoritative)
  ├─ event projections + correlation index
  ├─ anomaly detector + queue
  ├─ case timeline + freshness
  ├─ command preview/orchestration
  └─ metrics/SLO/alert exports
            │
            ▼
Admin/support UI + runbooks + research harness
```

Recommended boundary là một dedicated `operations/evidence` service có database riêng. Nó chỉ giữ projection, anomaly, case và audit orchestration; không được ghi trực tiếp DB service khác. Nếu reviewer không approve service mới, cùng contract có thể đặt trong bounded ops module, nhưng ownership/invariant không đổi.

### 5.1 Evidence envelope

Mọi evidence item tối thiểu có:

- `evidenceId`, `evidenceType`, `schemaVersion`;
- `sourceService`, `sourceResourceType`, `sourceResourceId`;
- `eventId`, `traceId`, `correlationId`, `causationId` khi có;
- `occurredAt`, `observedAt`, `freshUntil`;
- `status`, `quality`, `redactionClass`;
- typed payload hash và source link nội bộ allowlisted.

Evidence projection không được tự suy diễn domain fact nếu owner API/event không xác nhận. `UNKNOWN`, `STALE`, `PARTIAL` là state hợp lệ và phải hiển thị rõ.

### 5.2 Anomaly vocabulary ban đầu

| Code | Invariant |
|---|---|
| `PAYMENT_COMPLETED_ENROLLMENT_MISSING` | paid order có event/outbox success nhưng enrollment chưa xuất hiện sau grace window |
| `ENROLLMENT_VERSION_MISMATCH` | order, event và enrollment không cùng CourseVersion |
| `ENROLLMENT_EVENT_DUPLICATE` | nhiều event cùng business key nhưng consumer outcome không idempotent |
| `COMPLETION_ELIGIBLE_CERTIFICATE_MISSING` | latest decision completed nhưng certificate chưa issued sau grace window |
| `CERTIFICATE_ISSUED_COMPLETION_MISSING` | certificate issued nhưng không có completion decision |
| `CERTIFICATE_ISSUED_FOR_INELIGIBLE_COMPLETION` | certificate issued cho decision `INELIGIBLE` |
| `CERTIFICATE_VERSION_MISMATCH` | certificate và enrollment không cùng CourseVersion |
| `OUTBOX_STUCK` | pending/processing outbox vượt age threshold |
| `DLQ_UNRESOLVED` | DLQ item chưa assigned/resolved quá SLO |
| `NOTIFICATION_FACT_MISSING` | canonical fact cần notification nhưng không có deduped delivery record sau grace window |
| `PROJECTION_STALE` | evidence read model lag vượt freshness budget |

Detector phải deterministic, versioned và có `detectorVersion`; cùng snapshot phải sinh cùng anomaly fingerprint.

## 6. Decision gates

| ID | Decision cần approve | Recommendation | Blocks |
|---|---|---|---|
| P4-D1 | Evidence plane boundary | dedicated non-authoritative ops/evidence service, DB riêng | schema/service scaffold |
| P4-D2 | Correlation contract | mandatory `event_id`, `trace_id`, `correlation_id`, optional `causation_id`; reject/quarantine malformed new events | event cutover |
| P4-D3 | Evidence freshness | typed `FRESH/STALE/PARTIAL/UNKNOWN`; không hiển thị stale projection như current truth | UI/detectors |
| P4-D4 | Reconciliation model | detect/preview/execute/verify; owner command thực thi, orchestrator không direct-write | commands |
| P4-D5 | Anomaly fingerprint | unique theo detector version + business key + invariant snapshot | dedupe/queue |
| P4-D6 | SLO windows | kế thừa pilot 99%/60s, bổ sung availability/error-budget windows sau khi đo baseline | metrics/alerts |
| P4-D7 | Replay boundary | topic/type/time range allowlist, dry-run default, max batch, idempotency, audit và kill switch | DLQ/replay |
| P4-D8 | Refund scope | chỉ lifecycle/evidence cần để reconcile access và finance; không generic ledger | refund slice |
| P4-D9 | Operator authorization | AdminGuard + capability-specific role; dual approval cho high-risk finance replay/refund | UI/API |
| P4-D10 | Retention/redaction | pseudonymize user identifiers trong research export; raw PII không vào case bundle | datasets |
| P4-D11 | Fault injection | chỉ disposable environment, explicit case manifest; không production toggle | harness |
| P4-D12 | Rollout | shadow detection → read-only UI → command preview → canary writes | launch |

## 7. API và event contracts dự kiến

### 7.1 Read APIs

- `GET /internal/evidence/orders/:orderId`
- `GET /internal/evidence/enrollments/:enrollmentId`
- `GET /internal/evidence/completions/:enrollmentId`
- `GET /internal/evidence/certificates/:certificateNumber`
- `GET /ops/api/cases/:caseId/timeline`
- `GET /ops/api/anomalies?type=&status=&age=&cursor=`

Owner evidence endpoint chỉ trả typed facts cần thiết, có freshness timestamp và internal-secret guard. Không trả raw row dump.

### 7.2 Commands

- `POST /ops/api/anomalies/:id/preview`
- `POST /ops/api/anomalies/:id/reconcile`
- `POST /ops/api/replays/preview`
- `POST /ops/api/replays/execute`
- `POST /ops/api/refunds/:id/reconcile` nếu P4-D8 pass.

Mọi write request có `reason`, `idempotencyKey`, `expectedFingerprint`, `actorContext` từ trusted gateway/session và optional approval reference. Response dùng `ApiResponse<T>` đầy đủ.

### 7.3 Event envelope

Event mới hoặc upgraded event giữ backward-compatible transition window nhưng target envelope bắt buộc:

```text
event_id, event_type, schema_version
timestamp, trace_id, correlation_id, causation_id
producer, aggregate_type, aggregate_id
data
```

Consumer lưu processed event ID hoặc domain business key phù hợp; replay không được tạo side effect trùng.

## 8. Data model dự kiến

Nếu P4-D1 được approve, ops/evidence DB tối thiểu gồm:

- `EvidenceItem`: immutable normalized observation + payload hash.
- `JourneyCorrelation`: index correlation/business keys.
- `Anomaly`: fingerprint, detector version, severity, first/last seen, state.
- `AnomalyOccurrence`: append-only detection evidence.
- `OpsCase`: assignment, status, linked support ticket.
- `RepairPlan`: preview snapshot, expected fingerprint, command type.
- `RepairExecution`: actor, reason, idempotency key, result, verification.
- `ReplayBatch`: allowlisted selector, counts, dry-run/execute state.
- `SloObservation`: low-cardinality journey timing sample.
- `CaseManifest`: fault-injection seed and expected ground truth.

Không đặt foreign key xuyên database. Resource IDs chỉ là opaque references; integrity được xác minh qua owner API/event.

## 9. Dependency graph

```text
Phase 3 CLOSED
  └─ P4-00 rebase + decisions
       ├─ P4-01 correlation/event envelope
       ├─ P4-02 evidence boundary + storage
       │    └─ P4-03 journey projections
       │         └─ P4-04 anomaly detectors/queue
       ├─ P4-05 metrics/SLO/alerts
       ├─ P4-06 outbox/DLQ/replay controls
       ├─ P4-07 bounded repair orchestration
       ├─ P4-08 refund reconciliation (conditional)
       └─ P4-09 operator UI/runbooks

P4-03…P4-09
  └─ P4-10 fault injection + research-safe data
       └─ P4-11 shadow/canary rollout
            └─ P4-12 verification + closeout
```

## 10. Ordered implementation slices

### P4-00 — Rebase và decision review

Đối chiếu Phase 2/3 closeout với live schema/routes/events/tests; cập nhật finding ownership; approve P4-D1…D12; chốt target DB/package/CI. Acceptance: không còn dependency dựa trên proposed contract.

#### P4-00 review record — 2026-08-20

**Kết quả: `BLOCKED — không mở implementation`.** Review này đối chiếu working tree tại `HEAD c34a9e4`; không chạy migration/backfill, không cài package, không tạo service/schema/package mới.

| Mục kiểm tra | Bằng chứng source hiện tại | Kết luận |
|---|---|---|
| Predecessor gate | Phase 2 và Phase 3 đều được ghi `IMPLEMENTED — EXIT GATE PENDING` tại [`tasks/plan.md`](../../../tasks/plan.md); [Phase 3 walkthrough](../phase-03/WALKTHROUGH.md) còn thiếu migrated runtime, browser/a11y và SLO evidence. | `P4-00` không pass; Phase 3 chưa thể `CLOSED`. |
| Event/correlation contract | [`KafkaEventEnvelope`](../../../packages/kafka-client/src/index.ts) hiện có `event_id`, `event_type`, `timestamp`, `trace_id`, `data`; chưa có `schema_version`, `correlation_id` hay `causation_id`. | P4-D2 chưa thể approve/cut over. |
| Version-pinned evidence | `Order.courseVersionId` và `Enrollment.courseVersionId` vẫn nullable trong Prisma schemas. Runtime mới có pin version, nhưng migration/backfill/checksum/rollback proof của Phase 2 vẫn open. | Thiếu P4 entry evidence về payment version pinning và dữ liệu legacy. |
| Owner foundations | Learning đã có `CompletionDecision`, `Certificate`, outbox/DLQ và các command support; Notification dedupe theo `eventId`; `InternalGuard` đã kiểm tra `x-internal-secret`. | Đây là foundation để kế thừa, không phải evidence/anomaly plane. |
| Evidence/reconciliation plane | Không có service/module runtime tên evidence, anomaly, replay batch hay repair execution. Support UI hiện chỉ là casework Phase 3. | P4-D1, D3–D12 chưa được quyết định/approve; không được scaffold trước gate. |

**Source/documentation mismatch cần xử lý trước P4 repair commands:** route admin của Learning ghi đè `actorId` từ gateway context, nhưng hai internal reconcile handlers vẫn đọc `actorId` từ request body. Điều này chưa vi phạm public wrapper hiện tại, nhưng chưa thỏa nguyên tắc Phase 4 là không tin `actorId` trong body cho bất kỳ repair command nào. Cần đóng trong Phase 3 hardening/rebase, kèm negative test cho internal caller.

**Thứ tự mở khóa bắt buộc:**

1. Hoàn tất migration/backfill/checksum/rollback và migrated-stack evidence để đóng Phase 2.
2. Rebase/verify lại Phase 3, gồm browser, accessibility, SLO và actor/redaction evidence; sau đó mới chuyển Phase 3 sang `CLOSED`.
3. Có reviewer phê duyệt rõ ràng P4-D1…P4-D12, nhất là boundary, replay/refund, retention/redaction và authorization.
4. Rerun P4-00 trên source/contract đã close; chỉ khi đó mới bắt đầu P4-01 theo dependency graph.

Không slice P4-01…P4-12 nào được thực thi bởi review record này.

**Activation amendment:** The Product Owner subsequently authorized safe-off implementation under ADR-012. The blocker finding remains valid for Phase 4 exit/rollout; it is not a claim that Phase 2/3 are closed.

**Migration evidence:** `ops/evidence` initial additive migration was generated and applied successfully on a disposable local PostgreSQL target on 2026-08-20. The target was removed after schema/unique-index verification; no shared or production database was accessed.

### P4-01 — Correlation và event envelope

Chuẩn hóa envelope/type schemas, propagate correlation/causation qua Payment, Learning, Course, Notification; compatibility parser có expiry; malformed event quarantine. Verification: producer/consumer contract tests và trace continuity qua hero journeys.

### P4-02 — Evidence service boundary

Scaffold service/module đã approve, Prisma schema additive, internal guards, evidence ingestion idempotent và redaction policy. Acceptance: duplicate event tạo một EvidenceItem; service không có credential/query tới owner DB.

### P4-03 — Journey projections

Xây payment→enrollment→learning→notification và completion→certificate projections; owner evidence clients bổ sung missing fact; state freshness/partial rõ. Acceptance: cùng event set cho cùng projection checksum bất kể thứ tự hợp lệ.

### P4-04 — Deterministic anomaly detection

Implement vocabulary §5.2, grace window, detector version/fingerprint, dedupe/reopen/resolve transitions và assignment queue. Acceptance: seeded missing/duplicate/delayed/contradictory cases có expected anomaly chính xác, no false auto-repair.

### P4-05 — Metrics, SLO và alerts

Instrument end-to-end latency, outbox age, lag, anomaly age, repair duration/success, evidence staleness; dashboard và alert routing. Không dùng user/order ID làm metric label. Acceptance: synthetic breach tạo alert đúng runbook; healthy baseline không alert storm.

### P4-06 — Outbox, DLQ và replay controls

Chuẩn hóa retry metadata, poison-event quarantine, replay preview, allowlisted selector, max batch, pause/kill switch và audit. Acceptance: replay cùng batch không duplicate side effect; unauthorized/arbitrary topic denied; partial failure resume an toàn.

### P4-07 — Bounded repair orchestration

Mở rộng ba Phase 3 commands thành detect→preview→execute→verify; expected anomaly fingerprint ngăn stale write; owner service giữ transaction/invariant. Acceptance: already-reconciled là safe success; stale preview bị chặn; mọi execution có actor/reason/trace/result.

### P4-08 — Refund reconciliation (conditional)

Chỉ chạy nếu P4-D8 pass. Formalize refund lifecycle, provider callback/idempotency, order/access consequences, financial evidence và anomaly detector. Không client/admin tự set refund success. Acceptance: duplicate callback/retry không refund hoặc revoke access hai lần; finance/access facts converge.

### P4-09 — Operator evidence UI và runbooks

Anomaly queue, filters, severity/age/freshness, correlation timeline, payload redaction, preview/approval/execute/verify states và audit link. Runbook theo từng anomaly code. Acceptance: operator xử lý seeded case không mở DB/log shell; keyboard/accessibility và least-privilege pass.

### P4-10 — Fault injection và research-safe datasets

Disposable harness inject missing, duplicate, delay, reorder, dependency timeout, outbox stuck và DLQ poison event. Freeze case manifest, expected ground truth, code SHA/config, pseudonymized export và deterministic scorer. Acceptance: rerun cùng manifest cho cùng ground truth/checksum.

### P4-11 — Shadow và canary rollout

Chạy detector shadow/read-only, đo false positive; mở UI read-only; enable preview; canary từng command/actor; monitor error budget; rollback flag độc lập. Không enable bulk replay/refund cùng lúc. Acceptance: zero unauthorized write, anomaly precision đạt threshold đã approve, rollback rehearsal pass.

### P4-12 — Full verification và closeout

Chạy unit/integration/contract/fault/browser/build/lint/generate/smoke/load gates; security/performance/code review; update ADR/findings/runbooks/SLO report; record residuals cho Phase 5/6. Phase chỉ close khi §13–§15 pass.

## 11. Security, privacy và abuse cases

- Internal evidence APIs yêu cầu `x-internal-secret`; user-facing ops routes yêu cầu gateway identity + AdminGuard/capability.
- Không tin `actorId` trong request body; actor lấy từ trusted auth context và được owner command ghi audit.
- Replay/refund/high-risk repair cần allowlist, bounded batch và optional dual approval.
- Timeline redact email/token/provider secrets/raw answer key theo role.
- Signed source links short-lived; không expose raw storage key hoặc internal topology ra public UI.
- Case export pseudonymize stable theo dataset, không dùng production PII.
- Detector/replay input chống IDOR, injection, unbounded scans và high-cardinality metric abuse.
- Audit append-only; operator không được sửa/xóa failed execution evidence.

## 12. Migration, rollout và rollback

Migrations additive; không drop legacy artifacts trong Phase 4. Trình tự:

1. deploy schema/service safe-off;
2. ingest shadow và backfill projection từ bounded event/read sources;
3. compare counts/checksums/freshness;
4. enable detectors read-only;
5. enable UI;
6. enable command preview;
7. canary command execution;
8. expand theo anomaly type.

Rollback:

- tắt detector/consumer/command flag độc lập;
- dừng replay batch bằng kill switch;
- giữ evidence/audit rows để điều tra;
- owner services tiếp tục hoạt động độc lập;
- rollback app binary nhưng giữ additive schema;
- không “rollback” bằng sửa/xóa domain facts đã hợp lệ.

## 13. Verification matrix

| Layer | Bằng chứng bắt buộc |
|---|---|
| Domain | detector fingerprints, transitions, freshness, repair preconditions |
| Contract | event envelope/version compatibility, ApiResponse, internal guard negatives |
| Integration | real owner APIs/outbox/Kafka on disposable stack, duplicate/order permutations |
| Migration | empty + representative legacy data, backfill checksum, rerun idempotency |
| Security | actor/resource matrix, replay/refund abuse, redaction, secret/PII scan |
| Reliability | broker/service outage, poison event, retry exhaustion, restart/resume |
| Performance | bounded scan/replay, projection lag, query indexes, no high-cardinality metrics |
| Browser/a11y | anomaly queue/timeline/preview/execute keyboard and screen-reader paths |
| Research | frozen manifest, deterministic scorer, pseudonymization and SHA/config bundle |
| Rollback | consumer/command kill switch, app rollback with additive schema |

## 14. Definition of Done

> **Post-Phase-4 disposition:** checklist này giữ implementation provenance. Phase 5 không bắt buộc hoàn thành mọi production-oriented item; mỗi mục còn mở phải được phân loại `CLOSE NOW`, `RE-SCOPE FOR RESEARCH` hoặc `DEFER POST-THESIS` bằng linked decision evidence.

- [ ] P4-D1…D12 có quyết định và ADR cần thiết.
  - [x] P4-D1 và P4-D8: dedicated `ops/evidence` boundary và refund scope tối thiểu được ghi trong ADR-012.
  - [ ] P4-D2–D7, P4-D9–D12: chưa có decision/ADR/evidence đủ để close.
- [ ] Không service nào đọc DB service khác.
  - [x] `ops/evidence` chỉ có database/schema riêng; không có credential/client tới owner database.
  - [x] Public admin route đi qua Kong `/ops`; không tạo frontend-to-service direct path.
  - [ ] Chưa có architecture/integration verification mới cho toàn bộ service matrix.
- [ ] Hai hero journey trace được end-to-end bằng correlation/causation.
  - [x] New Kafka envelope đã có field correlation/causation backward-compatible và contract test.
  - [x] Disposable Kafka/PostgreSQL proof đã trace payment→enrollment và completion→certificate vào hai FRESH evidence projections với correlation/causation lineage.
  - [ ] Chưa propagate qua toàn bộ owner producer/consumer hoặc prove end-to-end journey từ owner-service outbox/consumer thực tế.
- [ ] Seeded missing/duplicate/delayed/contradictory cases được phát hiện deterministic.
  - [x] Detector thuần có test cho payment→enrollment missing/delayed, version mismatch (contradictory) và duplicate; fingerprint gồm detector version, code, business key và snapshot.
  - [x] Payment→enrollment projection có checksum deterministic khi reorder và typed freshness.
  - [x] Unit test thuần và frozen pseudonymous manifest có completion→certificate missing-after-grace/certificate thiếu completion; projection checksum deterministic khi reorder.
  - [ ] Chưa có integration matrix cho notification, outbox và DLQ hoặc Kafka fault harness.
- [x] Anomaly queue có freshness, evidence provenance, owner và lifecycle.
  - [x] `Anomaly`/`AnomalyOccurrence` có fingerprint, dedupe/reopen/resolve lifecycle; read-only queue API có `AdminGuard`, pagination, freshness/provenance allowlist và không trả raw snapshot.
  - [x] Admin assignment lấy actor từ gateway context, lưu current owner và append-only assignment history trong DB riêng.
  - [x] Admin timeline chỉ trả sanitized local evidence theo correlation/business key.
  - [x] Operator UI có queue/timeline/preview audit qua Kong `/ops`, không có execute action.
  - [ ] Chưa có browser/a11y end-to-end evidence.
- [ ] Repair/replay idempotent, authorized, bounded, previewed, audited và verified.
  - [x] Có repair preview AdminGuard-protected, allowlisted theo một anomaly; actor/trace/status/fingerprint/reasons được append audit trong DB riêng. Endpoint không có execute action.
  - [x] Có replay preview AdminGuard-protected chỉ đọc evidence cục bộ, allowlist bốn canonical topic, bắt buộc time range ≤24 giờ và batch ≤100; `(actorUserId, idempotencyKey)` được audit/unique, không trả raw payload và luôn safe-off.
  - [ ] Chưa có approval, replay batch execute/verify, kill switch, DLQ policy hoặc refund reconciliation.
- [ ] Outbox age, Kafka lag, anomaly age và journey SLO có dashboard/alert/runbook.
  - [x] `ops/evidence` có low-cardinality counters cho evidence outcome và internal snapshot được bảo vệ.
  - [x] Có evidence counters và anomaly open-count/oldest-age low-cardinality qua internal metrics.
  - [x] Malformed-event boundary có active quarantine gauge và fixed-cardinality quarantine/expiry counters; raw Kafka values không vào metrics/audit store.
  - [ ] Chưa có outbox/Kafka/journey metrics đầy đủ, dashboard/alert/runbook hoặc SLO observation window.
- [ ] Fault-injection manifest và research-safe ground truth freeze/reproduce được.
  - [x] Manifest payment→enrollment pseudonymous (missing/delayed/duplicate/contradictory) có canonical SHA-256 freeze và deterministic scorer.
  - [x] Research bundle thuần chỉ chứa pseudonymous manifest checksum, scorer result, source revision/frozen timestamp/scorer version và bundle checksum; raw evidence payload/snapshot không thuộc output contract.
  - [x] Runner `research:bundle:phase4` buộc caller cung cấp source revision/frozen timestamp và chỉ in artifact JSON deterministic; CI/disposable harness mới quyết định nơi lưu bundle.
  - [ ] Chưa có disposable Kafka/outbox/DLQ/dependency-timeout harness hoặc full ground truth.
- [ ] Full test matrix pass; migrations/backfills/rollback có evidence.
  - [x] Chín migration additive của `ops/evidence` đã apply/verify trên PostgreSQL disposable; targeted service tests/build và shared build pass.
  - [x] Local workspace quality gate pass: `pnpm test` (16 Turbo tasks), `pnpm build` (15 packages), Prisma generate toàn bộ services, architecture fitness và disposable gateway smoke (5 pass, 6 service-dependent skip); web lint có 0 error nhưng còn 228 warning cũ ngoài anomaly UI.
  - [ ] Chưa có full migrated-stack, backfill/rollback, fault/browser/load matrix.
- [x] Finding registry và Phase 5–7 handoff được cập nhật.
  - [x] Registry ghi checkpoint safe-off và roadmap handoff cho foundation closure, constrained agent treatments và controlled thesis experiment.
  - [ ] P4-12 closeout vẫn chưa thể hoàn tất trước external/runtime gates.

## 15. Exit Gate

Phase 4 không tự tiếp tục implementation để đạt production-grade gate cũ. Phase 5 quyết định close/re-scope Phase 4 khi đồng thời:

1. hai hero journey được trace owner→outbox/Kafka→evidence trên disposable migrated stack;
2. research-required manifests/faults được detect deterministic và tái tạo cùng checksum;
3. operator read-only evidence flow pass authorization/redaction/browser proof tối thiểu;
4. consumer/sweep safe-off và application rollback được diễn tập, không mất audit evidence;
5. repair/replay execution vẫn disabled hoặc có decision riêng cho đúng một bounded research-needed command;
6. mọi item production-only còn lại được ghi `DEFER POST-THESIS`, không bị báo sai là completed.

Build/unit test xanh nhưng thiếu migrated-stack, owner E2E hoặc fault ground truth không đủ để close/re-scope Phase 4. Full alert routing, generalized replay/refund và production canary không còn là mandatory Phase 4 Exit Gate.
