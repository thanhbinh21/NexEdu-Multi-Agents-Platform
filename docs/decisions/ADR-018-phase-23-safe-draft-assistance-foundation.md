# ADR-018: Phase 23 safe draft-assistance foundation

## Status

Accepted for implementation; provider evaluation remains `DEFER`.

## Date

2026-09-20

## Context

Phase 23 cần thử nghiệm một proposal cho một learning unit từ source excerpt mà Creator đã review. Phase 22 đã có draft/version contract và preflight, nhưng chưa có provider budget, credential, reviewer assignment hoặc corpus đủ để tuyên bố AI feasibility.

Entry disposition ban đầu là `DEFER`: provider call cần corpus, reviewed sources, reviewer, credential/model/quota và approved budget riêng; implementation default-off không tự cấp quyền chạy evaluation. Cần một implementation slice có thể ship an toàn mà không làm đường manual authoring phụ thuộc AI.

## Decision

Triển khai foundation trong Course Service với các ranh giới sau:

- `DraftAssistanceProposal` được lưu tách khỏi `LearningUnit`; proposal có source bundle metadata/hash, schema/prompt version, provider/model, usage và trạng thái review.
- API chỉ chạy qua Web → Kong → Course, kiểm tra owner/role, DRAFT status, optimistic `updatedAt` và source bundle phải pin vào source reference của unit.
- Model output chỉ được phép bảy field nội dung: `summary`, `mentalModel`, `examples`, `counterexamples`, `misconceptions`, `tradeoffs`, `verificationCues`.
- Source citations phải tham chiếu source ID do server derive; provider không được cấp URL, quyền apply, assessment, requirement hoặc publish command.
- Creator có diff/review, chỉnh sửa, Reject hoặc explicit Apply vào DRAFT. Publish vẫn là thao tác riêng qua Phase 22 preflight.
- Feature flag `DRAFT_ASSISTANCE_ENABLED=false` và provider `disabled` là mặc định. Credential draft assistance tách khỏi credential STT.
- Gemini adapter chỉ là provider implementation được cấu hình riêng; không dùng credential STT suy ra quyền, không retry vô hạn, không log source excerpt/raw model payload.
- Migration/deployment status phải kiểm tra ở owner schema và development runtime; record thiết kế 2026-09-20 không chứng minh trạng thái apply hiện tại.

## Alternatives Considered

### Giữ hoàn toàn tài liệu DEFER

- Ưu điểm: không thêm schema/API/UI.
- Nhược điểm: không đóng được implementation contract, không kiểm tra được revision/source/safety boundary.
- Bị loại: foundation default-off cung cấp giá trị engineering mà không giả mạo benchmark AI.

### Gọi provider thật ngay và dùng STT credential hiện có

- Ưu điểm: có thể có demo nhanh.
- Nhược điểm: sai data-policy boundary, chưa có cost cap/reviewer/corpus và dễ biến demo thành evidence giả.
- Bị loại: không đạt entry conditions của quyết định này.

### Tạo AI service/queue/vector database mới

- Ưu điểm: mở rộng được sau này.
- Nhược điểm: tăng attack surface, latency và operational scope cho một one-call experiment.
- Bị loại: giữ adapter trong Course Service theo baseline Phase 23.

## Consequences

Manual authoring và publish Phase 22 không bị phụ thuộc migration/provider khi flag tắt. Khi đủ credential, quota, cost cap, reviewer và corpus, team có thể bật provider ở development, chạy P23-03 benchmark, rồi mới quyết định mở rộng UI rollout. Hiện tại chưa có cơ sở để `PROMOTE_LIMITED`.

## Frozen benchmark boundary — migrated 2026-10-02

Historical P23-01/P23-03 protocol `p23-01-freeze-2026-09-20`: 24 cases (16 development + 8 held-out), 3 repeats mỗi held-out, 8 negative cases; cùng claim/source/rubric với manual/template baseline. Rubric correctness/source support/alignment/clarity/usefulness, mỗi chiều 0–2. Report mọi run, không best-of-three; source/prompt/schema/model/run/reviewer lineage bắt buộc, không PII/submission/secret/answer key.

Historical development override đã authorize Gemini `gemini-3.5-flash`: 30s timeout, 4,000 output tokens, 40-call cap, USD 2 cap, no retry; persistence mock, không DB write. [Report và raw bundle](../evidence/phase-23/p23-03-2026-09-20/P23-03-REPORT.md) ghi 32/40 runs, 9 successful, 23 failed (21 rate-limit), 8/8 negatives PASS; human review/manual timing/verified USD cost missing. Disposition vẫn PARTIAL/DEFER, không diễn giải là chưa từng gọi provider.

Frozen promotion criteria: all mandatory safety cases PASS, no fabricated citation/critical factual defect, ≥80% held-out outputs usable after light edit, median rubric ≥8/10, median total time ≥20% lower than manual/template within approved cost cap. Không đổi threshold theo held-out results. Mọi tiếp tục provider/evaluation cần authorization và revalidation credential/quota/budget/reviewer; cleanup không mở M5 hoặc feature rollout.
