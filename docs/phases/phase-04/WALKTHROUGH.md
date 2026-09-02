  # Phase 4 — Business reconciliation walkthrough

  > **Trạng thái:** `PARTIALLY IMPLEMENTED — SAFE-OFF; EXIT GATE OPEN; IMPLEMENTATION STOPPED FOR ROADMAP REVIEW`
  >
  > **Plan gốc:** [README.md](./README.md) · **Decision:** [ADR-012](../../decisions/ADR-012-phase-04-safe-off-early-activation.md)

  Walkthrough này là evidence checklist tại thời điểm dừng implementation sau review 2026-08-25. Nó không tuyên bố Phase 4 đã `CLOSED`; các command có side effect vẫn safe-off. Residual thesis-critical được chuyển sang Phase 5 foundation closure; phần production polish bị defer theo master roadmap mới.

  ## 1. P4-00 — Activation và database boundary

  - [x] Ghi early safe-off activation, boundary service/database riêng và refund scope tối thiểu trong ADR-012.
  - [x] Tạo `ops/evidence` service, Prisma schema additive và migration `init_evidence`.
  - [x] Apply/verify migration trên PostgreSQL disposable; xác nhận unique idempotency/indexes, sau đó xóa target tạm.
  - [ ] Reconcile lại toàn bộ P2/P3 closeout evidence trước canary/closeout.

  ## 2. P4-01 — Correlation và event envelope

  - [x] New Kafka producer envelope có `schema_version`, `correlation_id`, `causation_id` optional và vẫn parse được v1.
  - [x] Có contract test bảo vệ payload/event metadata mới.
  - [x] Learning outbox giữ nguyên Kafka partition key hiện có, nhưng phát semantic `correlation_id` theo `order_id` cho enrollment và `enrollment_id` cho completion/certificate.
  - [x] Payment→enrollment giữ `event_id` payment, và completion→certificate giữ `completion_decision_id`, làm `causation_id`: ghi cùng transaction outbox rồi publisher chuyển vào envelope; event lịch sử vẫn tương thích vì causation optional.
  - [ ] Propagate correlation/causation qua tất cả owner producer/consumer.
  - [x] Compatibility parser nhận legacy hoặc schema `1`, bắt buộc `correlation_id` cho schema `1`; malformed/future-schema event được quarantine theo hash với expiry, không persist/log raw value.

  ## 3. P4-02 — Evidence service boundary

  - [x] `/internal/evidence/ingest` được `InternalGuard` bảo vệ; source service lấy từ trusted internal header.
  - [x] Kong route `/ops` có JWT verification, rate limit và chỉ inject gateway identity vào `ops/evidence`; upstream giữ nguyên `/ops/api/...` path. Production compose có service riêng, consumer/sweep vẫn safe-off mặc định.
  - [x] Allowlist caller, redaction recursive và unique `(sourceService, eventId)` tạo idempotent ingestion.
  - [x] Unit test duplicate event, source bị từ chối, response source trust và guard registration.
  - [x] Kafka worker ingest payment/enrollment/completion/certificate envelope vào cùng idempotent boundary, nhưng safe-off mặc định; chỉ start khi có `ENABLE_EVIDENCE_KAFKA_CONSUMER=true` và `KAFKA_BROKER`.
  - [x] Kafka disposable proof: evidence consumer nhận canonical payment/enrollment/completion/certificate events, persist idempotent evidence và giữ correlation/causation; runtime tạm đã được dừng/xóa sau kiểm tra.
  - [x] Malformed Kafka event được quarantine idempotent bằng `(sourceService, topic, rawPayloadHash)`, bounded expiry worker chỉ chạy khi `ENABLE_EVIDENCE_QUARANTINE_EXPIRY=true`; `/internal/metrics` có `evidence_quarantine_active_total` và fixed-cardinality counters, không chứa raw event.
  - [ ] Chưa có owner evidence clients, retry/DLQ policy hoặc runtime proof cho quarantine expiry worker.

  ## 4. P4-03/P4-04 — Projection và anomaly detection

  - [x] Pure payment→enrollment projection có checksum deterministic khi input facts bị reorder, và typed freshness `UNKNOWN`/`PARTIAL`/`FRESH`/`STALE`.
  - [x] Pure completion→certificate projection có checksum deterministic; `INELIGIBLE` là journey satisfied, còn `COMPLETED` thiếu certificate là `PARTIAL` trong grace window.
  - [x] Persist `JourneyProjection` bằng upsert theo `(journeyType, businessKey)` trong DB riêng; migration additive đã verify trên PostgreSQL disposable.
  - [x] Safe-off Kafka worker refresh cả hai projection chỉ từ local normalized evidence; evidence dùng business journey key (`order_id` hoặc `enrollment_id`) thay vì transport correlation có thể là user key.
  - [x] Pure detector có fingerprint deterministic theo detector version + invariant snapshot cho missing/delayed payment→enrollment, `ENROLLMENT_VERSION_MISMATCH` và `ENROLLMENT_EVENT_DUPLICATE`.
  - [x] Pure detector completion→certificate bắt `COMPLETION_ELIGIBLE_CERTIFICATE_MISSING`, `CERTIFICATE_ISSUED_COMPLETION_MISSING`, certificate cho completion `INELIGIBLE` và version mismatch.
  - [x] Khi Kafka worker được bật, refresh của hai journey gọi reconciler chỉ đọc local evidence và ghi/reopen anomaly với provenance allowlisted trong DB riêng.
  - [x] Bounded anomaly sweep đọc tối đa 100 `JourneyProjection` nội bộ/lần để recheck sau grace window; mặc định safe-off, chỉ bật với `ENABLE_EVIDENCE_ANOMALY_SWEEP=true` và `DATABASE_URL`.
  - [x] Persist anomaly fingerprint/occurrence và reopen resolved fingerprint; migration đã verify trên PostgreSQL disposable.
  - [x] Resolve lifecycle và read-only queue API có `AdminGuard`, pagination giới hạn 100, freshness `FRESH`→`STALE` và provenance allowlist (không trả `snapshot`).
  - [x] Kafka disposable proof tạo hai projection FRESH hoàn chỉnh: payment→enrollment theo `order_id` và completion→certificate theo `enrollment_id`; raw projection lưu event/causation lineage, anomaly count bằng 0.
  - [ ] Chưa verify owner-service outbox/consumer integration thực tế; scheduled sweep chưa có alert hoặc production rollout evidence.
  - [x] Admin assignment lấy actor từ gateway context, cập nhật current owner và append-only assignment history trong DB riêng.
  - [x] Read-only Admin timeline API trả evidence local theo correlation/business key, không trả raw payload.
  - [ ] Operator UI, keyboard/a11y, preview/approval/execute workflow và runbook.
  - [ ] Notification, outbox, DLQ và projection-stale vocabulary/chứng minh runtime vẫn chưa triển khai.

  ## 5. Các slice chưa triển khai

  - [ ] P4-05: metrics, SLO, alert, dashboard và runbook.
    - [x] Low-cardinality evidence counters và `/internal/metrics` snapshot đã có `InternalGuard`; không sử dụng user/order ID làm label.
    - [x] `/internal/metrics` có `anomaly_open_total` và `anomaly_oldest_age_seconds` từ DB riêng, không dùng label cardinality cao.
    - [x] Payment và Learning owner services đều có `GET /internal/ops-metrics/outbox` được `InternalGuard` bảo vệ, chỉ trả `outbox_open_total` và `outbox_oldest_age_seconds` từ database của chính service.
    - [x] `ops/evidence` có collector safe-off gọi hai owner endpoint qua `x-internal-secret`, timeout 5 giây và export bốn owner gauges; chỉ bật khi `ENABLE_OWNER_METRICS_COLLECTOR=true` và đủ URL/secret.
    - [x] Scheduled anomaly sweep ghi `anomaly_sweep_completed_total` hoặc `anomaly_sweep_failed_total`, đồng thời cập nhật `anomaly_sweep_last_success_unixtime` khi trọn batch thành công; worker vẫn chỉ chạy khi feature flag safe-off được bật.
    - [x] Có runbook safe-off để triage queue, preview giới hạn, escalation và dừng consumer/sweep mà không xóa audit trail.
    - [x] Có `evidence_quarantine_active_total`, `evidence_quarantined_total` và `evidence_quarantine_expired_total` cho malformed-event compatibility boundary; không gắn user/order ID vào metric label.
    - [ ] Chưa có outbox age, Kafka lag, SLO window, dashboard, alert routing hay runbook breach tự động.
  - [ ] P4-06: outbox/DLQ/replay preview, allowlist, kill switch và audit.
    - [x] `POST /ops/api/anomalies/:id/repair-preview` là AdminGuard-protected, single-anomaly bounded preview; chỉ allowlist hai operation learning reconciliation, yêu cầu anomaly `OPEN` + evidence `FRESH`, không trả raw snapshot và luôn `executionEnabled: false`.
    - [x] Mỗi preview hợp lệ append audit actor/trace/status/allowlisted operation/fingerprint/reasons vào `RepairPreviewAudit` trong DB riêng; migration additive đã verify trên PostgreSQL disposable.
    - [x] `POST /ops/api/replays/preview` là `AdminGuard`-protected dry-run: chỉ cho phép bốn canonical topic, yêu cầu time range không quá 24 giờ, batch `1..100`, optional correlation ID, reason và idempotency key. Nó chỉ đọc evidence cục bộ đã redact, không trả payload và luôn `executionEnabled: false`.
    - [x] `ReplayPreviewAudit` lưu actor/trace/selector/candidate metadata/reason/status; unique `(actorUserId, idempotencyKey)` bảo đảm cùng actor replay preview idempotent. Additive migration đã pass trên PostgreSQL disposable, sau đó container đã được xóa.
    - [ ] Chưa có replay batch execution/approval, kill switch, DLQ policy hoặc verified owner side effect.
  - [ ] P4-07: preview → execute → verify repair orchestration.
  - [ ] P4-08: refund lifecycle/evidence/reconcile idempotent.
  - [ ] P4-09: operator queue, timeline, redaction, accessibility và least privilege UI.
    - [x] Backend queue/timeline read-only có AdminGuard, redaction và provenance/freshness allowlist.
    - [x] Admin route `/admin/anomalies` dùng Kong `/ops` để hiển thị queue, sanitized timeline và repair preview audit; không render raw snapshot và không có execute action.
    - [x] Generated `.next/dev/types` stale đã được cô lập bằng rename recoverable, sau đó Next build tái sinh artifacts; lint không có error từ UI mới.
    - [ ] Chưa có browser/a11y end-to-end evidence.
  - [ ] P4-10: fault manifest, deterministic scorer, pseudonymized research export.
    - [x] Versioned pseudonymous manifest cho missing/delayed/duplicate/contradictory payment→enrollment đã freeze checksum và scorer deterministic.
    - [x] Versioned pseudonymous manifest cho delayed/missing completion→certificate và orphan certificate đã freeze checksum `d1d22f6…a12e61`, scorer deterministic.
    - [x] `createResearchBundle` tạo artifact deterministic từ manifest đã pseudonymize, ghi source revision, frozen timestamp, scorer version, expected/actual codes và bundle checksum; API này không nhận hoặc export raw evidence payload/snapshot.
    - [x] `pnpm --filter @lms/ops-evidence-service research:bundle:phase4` yêu cầu explicit `P4_SOURCE_REVISION`/`P4_FROZEN_AT` và in artifact JSON deterministic để CI/disposable runner lưu; không tự ghi file hay truy cập production data.
    - [ ] Chưa có disposable Kafka fault harness hoặc outbox/DLQ/dependency-timeout cases.
  - [ ] P4-11: shadow, canary, rollback rehearsal.
  - [ ] P4-12: full contract/integration/security/performance/browser/load review và closeout.
    - [x] Local quality gate pass: `pnpm test` (16 tasks), `pnpm build` (15 packages), `pnpm prisma:generate:all`, `pnpm test:architecture`, disposable gateway smoke (5 pass, 6 service-dependent skip), web build và web lint (0 error; 228 warning cũ ngoài anomaly UI).
    - [ ] Chưa có migrated-stack/backfill/rollback, browser/a11y, disposable fault harness, load hoặc production/SLO observation evidence.

  ## 6. Evidence đã có

  - `pnpm build:shared` pass.
  - `pnpm --filter @lms/ops-evidence-service test` pass: 81 tests.
  - `pnpm --filter @lms/ops-evidence-service build` pass.
  - Kafka/PostgreSQL disposable runtime: sáu migration apply; evidence consumer/sweep được bật riêng, canonical events tạo hai FRESH projections hoàn chỉnh và không có anomaly. Lần publish đầu trước khi subscription ổn định bị bỏ lỡ do `fromBeginning: false`; republish với event ID mới sau khi consumer ready thành công. Toàn bộ container/network và process port `3010` đã được xóa/dừng.
  - Chín migration additive gồm `EvidenceItem`, anomaly lifecycle, `JourneyProjection`, anomaly freshness/provenance, assignment/repair/replay preview audit, replay query index và Kafka quarantine pass trên PostgreSQL disposable; shared/production database không bị truy cập.
  - `pnpm --filter @lms/learning-service test` pass: 50 tests; build và Prisma generate pass cho `OutboxEvent.causationId` additive migration.
  - `pnpm --filter @lms/payment-service test` pass: 24 tests; build pass cho owner-local outbox metrics endpoint.
  - [ ] Không thể xác nhận full learning migration chain trên database trống: migration lịch sử `20260513090000_add_outbox_events` giả định `failed_events` đã tồn tại, trong khi chain không tạo bảng này; preseed legacy table cần migration baseline history (`P3005`). Đây là predecessor closeout evidence còn mở, không sửa migration lịch sử trong Phase 4 và không truy cập shared/production DB.

  ## 7. Runbook safe-off cho anomaly queue

  Runbook này chỉ áp dụng cho queue ở trạng thái safe-off. Nó không cho phép thực thi repair, replay hay ghi vào database của owner service.

  1. Đăng nhập bằng tài khoản `ADMIN`, mở `/admin/anomalies` qua Kong; không gọi trực tiếp `ops/evidence` và không dùng database/log shell để thay đổi lifecycle.
  2. Chọn anomaly, kiểm tra `code`, `state`, `owner`, evidence provenance, timeline và freshness. Nếu evidence `PARTIAL` hoặc `STALE`, chờ evidence/sweep kế tiếp hoặc chuyển owner điều tra; không tạo repair preview như một cách khắc phục.
  3. Với missing payment→enrollment hoặc completion→certificate, kiểm tra grace window và evidence liên quan trước khi bấm **Repair preview**. Preview chỉ là đề xuất allowlisted, không gửi command tới service owner và luôn trả `executionEnabled: false`.
  4. Với duplicate, contradictory, version mismatch, certificate orphan hoặc certificate cho completion ineligible: không tự động repair. Giữ evidence/audit, gán owner phù hợp và chuyển việc cho owner service.
  5. Theo dõi `/internal/metrics` bằng kênh internal: `anomaly_open_total`, `anomaly_oldest_age_seconds`, `anomaly_sweep_last_success_unixtime` và bốn `payment_*`/`learning_*_outbox_*` gauges khi collector được bật. Dashboard, alert routing, Kafka lag và journey SLO chưa được triển khai; khi gauge tuổi anomaly/outbox tăng, timestamp sweep không tiến triển hoặc anomaly quá grace window, ghi nhận trace ID rồi báo động thủ công.
  6. Nếu cần dừng quan sát chủ động, đặt `ENABLE_EVIDENCE_KAFKA_CONSUMER=false`, `ENABLE_EVIDENCE_ANOMALY_SWEEP=false`, `ENABLE_EVIDENCE_QUARANTINE_EXPIRY=false` và `ENABLE_OWNER_METRICS_COLLECTOR=false`, sau đó restart riêng `ops/evidence-service`. Không xóa evidence, anomaly, assignment history hay audit preview/quarantine; chúng là audit trail.
  7. Khi kết thúc triage, cập nhật owner/lifecycle qua API được bảo vệ, giữ correlation/business key và trace ID trong ticket vận hành. Các bằng chứng này là đầu vào cho Phase 5 foundation closure và Phase 6/7 research handoff, không phải evidence để tự đóng Phase 4.

  ## 8. Exit Gate

  Phase 4 không tiếp tục chạy toàn bộ checkbox production-oriented. Phase 5 sẽ phân loại residual thành `CLOSE NOW`, `RE-SCOPE FOR RESEARCH` hoặc `DEFER POST-THESIS`, rồi chỉ close/re-scope Phase 4 khi migrated owner E2E, fault ground truth, operator read-only proof và rollback/safe-off evidence đạt [Exit Gate đã review](./README.md#15-exit-gate). Write-side repair/replay không được mở bởi handoff này.
