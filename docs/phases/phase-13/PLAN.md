# Phase 13 — Unified knowledge state

## Problem

Gap và mastery hiện được tính bởi hai policy khác nhau, trong khi objective assessment, practical review và retrieval có provenance riêng. Vì vậy cùng một goal có thể nhận kết luận khác nhau, và course completion hoặc một điểm tổng dễ bị hiểu nhầm là mastery.

## Goal và boundary

Phase 13 tạo một projection claim-level cho **active goal**. Published pack quyết định requirements; Learning Service giữ snapshot của requirements và diễn giải evidence. Phase này không chọn path, không xếp hạng next action, không dùng knowledge tracing, vector database, AI hay Agent.

## Technical approach

- Course Service giữ `GoalLearningPackVersion.requirements` dạng JSON versioned. Internal snapshot route chỉ trả pack đã `PUBLISHED`, được bảo vệ bởi `InternalGuard`/`x-internal-secret`.
- Goal activation pin `packVersionId`, `requirementVersion`, `requirementHash` và immutable `requirementSnapshot` trong Learning Service. `pg_advisory_xact_lock` serialize việc đổi active goal theo learner; entitlement vẫn do owner hiện hữu quyết định.
- `@lms/types` cung cấp pure `projectKnowledgeState()`. Policy tách ba trục achievement, evidence sufficiency và freshness; chỉ objective/practical và delayed recall được xem là formal proof. Self-report là placement, TRAINING/PERSONAL/OUTCOME retrieval là practice/held-out history.
- `KnowledgeStateService` dùng NestJS + Prisma/Neon hiện có, batch query ba producer và recompute-on-read. Projection append-only theo `inputFingerprint`; cùng input được upsert idempotent, input mới giữ revision cũ.
- API mới là `GET /api/knowledge-state/current`; `skill-gaps/current` và `mastery` trả compatibility view từ canonical state khi goal đã pin requirements. Response vẫn giữ `ApiResponse<T>`.
- Web dùng server action hiện có, cho phép chọn published pack khi lưu goal và hiển thị claim state, reason code, revision và trạng thái cần verification trong `LearningFoundationPanel`.

## Slices

1. Structured requirements, internal pack snapshot và additive migrations.
2. Pure claim policy và tests cho unknown, demonstrated, verified, conflict, stale và excluded evidence.
3. Active-goal pinning và atomic switch.
4. Producer adapters, canonical projection và compatibility views.
5. Goal onboarding/learning surface và API tests.

## Exit gate

- Published target requirements là authority; client không tự đặt pass condition.
- Ba producer đi qua cùng claim policy; correction/supersession không làm mất history.
- `UNKNOWN`, `INSUFFICIENT`, `DEMONSTRATED`, `VERIFIED`, `STALE`, `CONFLICT` không bị gom thành một readiness flag.
- Không dùng tổng điểm, `verifiedAt` đơn lẻ hoặc course completion để suy diễn mastery toàn diện.
- Cùng goal/version/evidence cho cùng projection; revision mới truy được về input fingerprint cũ.
- UI hiển thị canonical result và lý do; technical runtime evidence phải chạy qua Web → Kong → owner service → Neon trước khi close.

## Current residual

Seed Phase 9 hiện tạo một draft pack có requirements; pack chưa được curator publish nên chưa có runtime evidence cho goal activation/knowledge-state qua UI. Product validation và thesis evidence vẫn `NOT_AVAILABLE`; Phase 14–15 chỉ mở sau khi gate này được xác nhận.
