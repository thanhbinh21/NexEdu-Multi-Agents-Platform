# ADR-012: Kích hoạt sớm Phase 4 ở chế độ safe-off

## Status

Accepted

## Date

2026-08-20

## Context

Phase 2 và Phase 3 chưa đạt Exit Gate, nhưng Product Owner đã yêu cầu tiếp tục Phase 4 và xác nhận boundary `ops/evidence` service có database riêng, bao gồm refund reconciliation tối thiểu. Các phase trước vẫn phải được hoàn tất để Phase 4 có thể đóng.

## Decision

Cho phép implementation Phase 4 theo lát additive và safe-off:

- `ops/evidence` chỉ sở hữu projection, anomaly, case và audit orchestration; không đọc/ghi database của owner service.
- Schema/migration chỉ được tạo additive; không chạy migration, backfill, deploy hoặc enable write command trong quyết định này.
- Ingestion, detection và UI bắt đầu ở shadow/read-only. Replay, repair và refund execution phải mặc định disabled, bounded, authorized và audited.
- P4-D1 và P4-D8 được Product Owner xác nhận. Các D2–D7 và D9–D12 giữ recommendation trong Phase 4 plan, nhưng bất cứ thao tác write/production enable nào vẫn cần evidence tương ứng trước khi bật.

## Alternatives Considered

### Chờ Phase 2/3 `CLOSED`

- Pros: Baseline event/data đã được chứng minh đầy đủ.
- Cons: Trì hoãn khả năng xây evidence platform và shadow detection.
- Rejected: Product Owner yêu cầu bắt đầu Phase 4 ngay.

### Đặt reconciliation logic trực tiếp vào owner services

- Pros: Không cần service mới.
- Cons: Coupling cross-domain tăng, không có nơi non-authoritative cho case/anomaly/audit.
- Rejected: Không phù hợp boundary P4-D1 đã xác nhận.

## Consequences

- Phase 4 không được đánh dấu `CLOSED` chỉ nhờ implementation này.
- Mọi evidence trước khi Phase 2/3 closeout phải hiển thị freshness/partial state, không được trình bày là domain truth.
- P2/P3 closeout cần được rerun/reconcile trước P4 canary write và Exit Gate.
