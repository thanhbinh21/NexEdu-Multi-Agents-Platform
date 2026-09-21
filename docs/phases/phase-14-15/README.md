# Phase 14–15 — Implementation record

**Status:** `IMPLEMENTED — TECHNICAL EXIT GATE PASSED; PHASE 16-A HANDOFF`
**Ngày:** 2026-09-07  
**Plan:** [PLAN.md](./PLAN.md)  
**Walkthrough:** [WALKTHROUGH.md](./WALKTHROUGH.md)

## Kết quả đã triển khai

- Thêm pure policy trong `@lms/types` để tính unit path theo goal pack: prerequisite được sắp xếp deterministic, cycle fail-closed, unit đã có claim evidence phù hợp được `SKIP`, unit cần học là `KEEP`, unit thiếu entitlement/lifecycle/definition là `BLOCKED`.
- Thêm policy resolve next action dùng cùng path và knowledge-state context. Các action hiện có gồm học unit, revise practical, delayed verification, retrieval due, chờ verification và goal achieved.
- Learning Service đọc active `GoalPlan`, published pack snapshot qua Course internal API, canonical knowledge state, enrollment và các queue producer hiện có để trả `GET /api/learning-journey/current` trong envelope `ApiResponse<T>`.
- Không tạo database/schema/framework mới. Reuse NestJS, Prisma/Neon, Course internal API, `@lms/types`, existing retrieval/practical records và server action patterns.
- Learning Foundation panel hiển thị action, reason, context revision, từng unit với `KEEP/SKIP/BLOCKED` và link tới unit. Action retrieval/practical có anchor tới surface hiện hữu; đổi goal/pack refresh lại journey.
- Các loader của learner và admin foundation chạy độc lập theo từng request; lỗi một capability phụ không làm mất path/knowledge/action surface còn lại.
- Sửa mapping goal save để gửi `implementationIntention` đúng contract Learning Service hiện hành.

## Evidence

- Detailed runtime record: [`phase-14-15-runtime-2026-09-07.md`](../../evidence/phase-14-15/phase-14-15-runtime-2026-09-07.md).
- Runtime API qua Kong với fixture Neon dev: published pack `Backend retry, idempotency and error reasoning · v2` được pin vào active goal; `GET /learning/api/learning-journey/current` trả `READY`, action `RETRIEVAL_DUE`, 3 units và `pathRevision` deterministic.
- Playwright MCP flow lịch sử đã xác nhận chọn pack, refresh goal và anchor retrieval; regression UI hiện được giữ ở Phase 16 vì full role journey còn phụ thuộc fixture/producer evidence.
- Journey thực tế hiển thị `DELAYED_VERIFICATION_DUE`, context revision `a1cbb506…`, ba unit `KEEP` và link mở unit. Click `Mở ôn tập` đưa browser tới `#retrieval-practice`.
- Console sau flow không có error. Trước khi sửa, runtime đã phát hiện `freshnessAt` bị diễn giải sai thành expiry và chặn toàn bộ unit; implementation đã bỏ global TTL, chỉ chặn `STALE` do published policy.
- Không dùng API client để thay cho UI acceptance; fixture hoặc dữ liệu cũ không bị xóa trong lượt này.

## Verification

- `pnpm --filter @lms/types build`: passed.
- `pnpm --filter @lms/types exec vitest run test/goal-journey.test.ts --pool=threads --maxWorkers=1`: **9/9 passed**.
- `pnpm --filter @lms/learning-service build`: passed.
- `pnpm --filter @lms/learning-service exec vitest run test/foundation/goal-journey.service.test.ts test/foundation/knowledge-state.service.test.ts test/foundation/foundation.controller.test.ts --pool=threads --maxWorkers=1`: **21/21 passed**.
- `pnpm --filter web-client exec tsc --noEmit`: passed.
- Targeted Web ESLint cho panel, admin foundation và learning actions: passed, **0 errors**.
- `pnpm verify:phase72:target`: migrations clean, Phase 7.2 seed present trên configured Neon dev targets.

## Giới hạn và handoff

- Đây là read-time deterministic baseline; chưa lưu learner path snapshot/goal-achievement history mới và chưa thay thế toàn bộ legacy course catalogue surfaces.
- Full Web → Kong → service acceptance, accessibility, recovery và producer evidence vẫn thuộc Phase 16; technical close của 14–15 không phải product-validation hoặc learning-effectiveness claim.
- `READY`/`GOAL_ACHIEVED` không được dùng làm mastery hoặc learning-effectiveness claim; Phase 13 vẫn là authority của knowledge state.
- Phase 16 nhận phần runtime acceptance toàn journey. Nếu phát hiện defect producer hoặc knowledge interpretation, trả về Phase 10–13 thay vì đóng nhờ Phase 16.
