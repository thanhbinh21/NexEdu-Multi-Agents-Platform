# Phase 4 — Business reconciliation walkthrough

> **Trạng thái:** `IN IMPLEMENTATION — SAFE-OFF; EXIT GATE OPEN`
>
> **Plan gốc:** [README.md](./README.md) · **Decision:** [ADR-012](../../decisions/ADR-012-phase-04-safe-off-early-activation.md)

Walkthrough này là checklist thực thi và evidence hiện tại. Nó không tuyên bố Phase 4 đã `CLOSED`; các command có side effect vẫn phải safe-off cho đến khi đủ proof runtime và predecessor closeout.

## 1. P4-00 — Activation và database boundary

- [x] Ghi early safe-off activation, boundary service/database riêng và refund scope tối thiểu trong ADR-012.
- [x] Tạo `ops/evidence` service, Prisma schema additive và migration `init_evidence`.
- [x] Apply/verify migration trên PostgreSQL disposable; xác nhận unique idempotency/indexes, sau đó xóa target tạm.
- [ ] Reconcile lại toàn bộ P2/P3 closeout evidence trước canary/closeout.

## 2. P4-01 — Correlation và event envelope

- [x] New Kafka producer envelope có `schema_version`, `correlation_id`, `causation_id` optional và vẫn parse được v1.
- [x] Có contract test bảo vệ payload/event metadata mới.
- [ ] Propagate correlation/causation qua tất cả owner producer/consumer.
- [ ] Quarantine malformed event với expiry cho compatibility parser.

## 3. P4-02 — Evidence service boundary

- [x] `/internal/evidence/ingest` được `InternalGuard` bảo vệ; source service lấy từ trusted internal header.
- [x] Allowlist caller, redaction recursive và unique `(sourceService, eventId)` tạo idempotent ingestion.
- [x] Unit test duplicate event, source bị từ chối, response source trust và guard registration.
- [ ] Kafka ingestion worker và owner evidence clients.

## 4. P4-03/P4-04 — Projection và anomaly detection

- [x] Pure detector có fingerprint deterministic cho `PAYMENT_COMPLETED_ENROLLMENT_MISSING` và `ENROLLMENT_VERSION_MISMATCH`.
- [ ] Persist journey projection/checksum/freshness (`FRESH`, `STALE`, `PARTIAL`, `UNKNOWN`).
- [ ] Persist lifecycle anomaly: detect, dedupe, reopen, resolve, assign.
- [ ] Thêm completion→certificate, notification, outbox, DLQ và projection-stale vocabulary.

## 5. Các slice chưa triển khai

- [ ] P4-05: metrics, SLO, alert, dashboard và runbook.
- [ ] P4-06: outbox/DLQ/replay preview, allowlist, kill switch và audit.
- [ ] P4-07: preview → execute → verify repair orchestration.
- [ ] P4-08: refund lifecycle/evidence/reconcile idempotent.
- [ ] P4-09: operator queue, timeline, redaction, accessibility và least privilege UI.
- [ ] P4-10: fault manifest, deterministic scorer, pseudonymized research export.
- [ ] P4-11: shadow, canary, rollback rehearsal.
- [ ] P4-12: full contract/integration/security/performance/browser/load review và closeout.

## 6. Evidence đã có

- `pnpm build:shared` pass.
- `pnpm --filter @lms/ops-evidence-service test` pass: 10 tests.
- `pnpm --filter @lms/ops-evidence-service build` pass.
- `ops/evidence` migration status pass trên PostgreSQL disposable; shared/production database không bị truy cập.

## 7. Exit Gate

Chỉ chuyển Phase 4 sang `CLOSED` khi tất cả checkbox còn lại hoàn thành, các slices trong [verification matrix](./README.md#13-verification-matrix) có evidence mới, và dependency evidence Phase 2/3 được reconcile lại.
