# ADR-015: Unified claim-level knowledge state

## Status

Accepted

## Date

2026-09-07

## Context

Gap projection và mastery projection từng dùng policy khác nhau. Objective, practical review và retrieval có evidence lineage khác nhau, còn goal pack chỉ có text `targetClaims`. Điều này khiến cùng một active goal có thể nhận kết luận mâu thuẫn và làm course completion bị hiểu nhầm là mastery.

## Decision

Phase 13 dùng claim làm đơn vị đánh giá. Course Service publish structured requirements và cung cấp snapshot nội bộ; Learning Service pin snapshot vào active goal. Một deterministic `projectKnowledgeState()` diễn giải ba producer qua `KnowledgeStateService`. Achievement, evidence sufficiency và freshness được lưu riêng; self-report chỉ placement, training/personal/outcome retrieval không phải mastery proof. Projection được recompute-on-read và lưu revision theo `inputFingerprint` để correction không xóa lịch sử.

## Alternatives considered

### Giữ hai projection policy hiện tại

Rejected vì gap và mastery có thể trả kết luận khác nhau với cùng evidence.

### Dùng knowledge tracing, vector database hoặc AI để suy ra state

Rejected ở foundation vì chưa có evidence về calibration, sample hoặc product value; complexity vượt problem hiện tại.

### Đưa requirements vào Learning database bằng cách copy không version

Rejected vì Course Service là owner của published content/definition và learner phải pin version/hash rõ ràng.

## Consequences

Phase 14–15 có một knowledge-state contract để chọn unit và next action. Published pack cũ không có structured requirements sẽ fail-closed và cần curator publish version mới. Runtime acceptance, product validation và thesis evidence vẫn là các gate riêng; ADR này không cho phép AI/Agent tự quyết grading, mastery, entitlement hoặc published content.
