# ADR-018: Phase 23 safe draft-assistance foundation

## Status

Accepted for implementation; provider evaluation remains `DEFER`.

## Date

2026-09-20

## Context

Phase 23 cần thử nghiệm một proposal cho một learning unit từ source excerpt mà Creator đã review. Phase 22 đã có draft/version contract và preflight, nhưng chưa có provider budget, credential, reviewer assignment hoặc corpus đủ để tuyên bố AI feasibility.

ADR-017 giữ disposition `DEFER` và cấm gọi provider thật khi entry gate chưa đủ. Cần một implementation slice có thể ship an toàn mà không làm đường manual authoring phụ thuộc AI.

## Decision

Triển khai foundation trong Course Service với các ranh giới sau:

- `DraftAssistanceProposal` được lưu tách khỏi `LearningUnit`; proposal có source bundle metadata/hash, schema/prompt version, provider/model, usage và trạng thái review.
- API chỉ chạy qua Web → Kong → Course, kiểm tra owner/role, DRAFT status, optimistic `updatedAt` và source bundle phải pin vào source reference của unit.
- Model output chỉ được phép bảy field nội dung: `summary`, `mentalModel`, `examples`, `counterexamples`, `misconceptions`, `tradeoffs`, `verificationCues`.
- Source citations phải tham chiếu source ID do server derive; provider không được cấp URL, quyền apply, assessment, requirement hoặc publish command.
- Creator có diff/review, chỉnh sửa, Reject hoặc explicit Apply vào DRAFT. Publish vẫn là thao tác riêng qua Phase 22 preflight.
- Feature flag `DRAFT_ASSISTANCE_ENABLED=false` và provider `disabled` là mặc định. Credential draft assistance tách khỏi credential STT.
- Gemini adapter chỉ là provider implementation được cấu hình riêng; không dùng credential STT suy ra quyền, không retry vô hạn, không log source excerpt/raw model payload.
- Migration được tạo nhưng chưa apply vào Neon development target hiện tại vì target không phải disposable local database.

## Alternatives Considered

### Giữ hoàn toàn tài liệu DEFER

- Ưu điểm: không thêm schema/API/UI.
- Nhược điểm: không đóng được implementation contract, không kiểm tra được revision/source/safety boundary.
- Bị loại: foundation default-off cung cấp giá trị engineering mà không giả mạo benchmark AI.

### Gọi provider thật ngay và dùng STT credential hiện có

- Ưu điểm: có thể có demo nhanh.
- Nhược điểm: sai data-policy boundary, chưa có cost cap/reviewer/corpus và dễ biến demo thành evidence giả.
- Bị loại: vi phạm ADR-017 và Phase 23 protocol.

### Tạo AI service/queue/vector database mới

- Ưu điểm: mở rộng được sau này.
- Nhược điểm: tăng attack surface, latency và operational scope cho một one-call experiment.
- Bị loại: giữ adapter trong Course Service theo baseline Phase 23.

## Consequences

Manual authoring và publish Phase 22 không bị phụ thuộc migration/provider khi flag tắt. Khi đủ credential, quota, cost cap, reviewer và corpus, team có thể bật provider ở development, chạy P23-03 benchmark, rồi mới quyết định mở rộng UI rollout. Hiện tại chưa có cơ sở để `PROMOTE_LIMITED`.
