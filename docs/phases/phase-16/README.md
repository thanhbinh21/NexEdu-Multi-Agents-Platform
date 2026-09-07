# Phase 16 — Implementation record

**Ngày cập nhật:** 2026-09-08  
**Source identity:** `HEAD 8c7e760fc01d13c9cd68a6b323dadb2221e46e30` + working tree đang có thay đổi từ các phase 16-A…G và đợt R1–R5.  
**Environment:** development, Web → Kong → Auth/Course/Learning → Neon; không dùng PostgreSQL local.  
**Status:** `IMPLEMENTED — R6 FINAL ACCEPTANCE OPEN`

Tài liệu này ghi execution record của kế hoạch [Phase 16](./PLAN.md). Nó không biến các kết quả lịch sử thành một PASS mới và không mở Phase 17.

## Trạng thái theo checkpoint

| Checkpoint | Kết quả implementation | Runtime/product evidence hiện có | Residual / owner |
|---|---|---|---|
| R1 — baseline và documentation | Đã cập nhật strategy, finding correction, canonical pack/status ownership và phase index. | Dated records trong `docs/status` và file evidence này. | Cần review links/authority lần cuối; Documentation owner. |
| R2 — canonical learning pack | Seed idempotent pack v4, free access container, 3 units, 3 knowledge checks, 3 practical tasks và delayed items. Không seed projection/achievement. | Chạy seed hai lần không tạo bản sao; pack v4 được publish qua curator/admin flow; unit mở được bằng learner UI. | Giữ lại system content; fixture learner ngoài run có cleanup residual. |
| R3 — evidence interpretation | Objective/practical/retrieval adapters diễn giải theo criterion, pinned provenance, correction và delayed due snapshot. | Unit tests 31/31 foundation; knowledge check, practical review và delayed retrieval đã đi qua UI ở các scenario pilot. | Full mixed-criterion/conflict/version matrix vẫn cần chạy trong R6; F4/F5 chưa đóng toàn bộ. |
| R4 — Creator và Discovery | Pending Creator được lưu draft; approved Creator tự publish; selector dùng published pack/unit; list có owner scope và pagination. | Admin duyệt hồ sơ; approved Creator publish opportunity qua Studio; public `/technology` hiển thị opportunity mapped tới unit. | Chưa chạy đủ owner-isolation và archive/hide recovery matrix; Phase 16 final. |
| R5 — learner journey/UI | Learner surface dùng goal/path/claim/action server; refresh sau submit/review/retrieval; legacy course-path surface không còn render trong flow canonical. | Goal rebind, direct unit, knowledge check, practical submit/review và delayed retrieval chạy qua browser. Queue/action hiển thị item đúng pack. | Accessibility, network recovery, revoked access, stale version và concurrent-goal matrix còn mở. |
| R6 — final runtime acceptance | Chưa đóng. | Có evidence cho các vertical slices và seed/provenance; chưa đủ UI01–UI15. | Owner Phase 16; chỉ xử lý integration defects sau khi capability owner đã đạt gate. |

## Technical changes trong đợt này

- `KnowledgeStateService` không còn dùng tổng điểm assessment/practical để cấp claim; objective và rubric được đọc theo criterion.
- Retrieval evidence dùng `itemVersion`, `purpose`, `sourceId`, `dueAt`, grader/scheduler provenance và loại delayed item chưa đủ điều kiện.
- `SpacedReviewAttempt.dueAt` được snapshot bằng migration `20260908010000_phase16_delayed_due_snapshot` trên Learning Neon dev.
- Retrieval queue và practical-task list được giới hạn theo requirement skills của active goal; training/personal/outcome không cạnh tranh với delayed verification canonical.
- Seed Phase 16 dùng stable keys và free course `phase7-pilot-free-course`; thiếu published pack/unit không fallback sang course khác.
- Course discovery seed pins published pack version `4`, resolves the canonical `RETRY_MENTAL_MODEL` unit key, and fails closed when that version or mapping is absent; it does not select the latest/first available content.
- Creator Studio tách draft/publish, chọn pack/unit từ definition API và giữ cùng draft khi publish validation thất bại.

## Verification evidence

- `@lms/types`: 31 tests passed; knowledge-state policy gồm delayed due/independence checks.
- Learning foundation: 31 tests passed; controller queue, idempotency, provenance, goal journey và criterion interpretation đều được kiểm tra.
- Learning Service build passed sau migration/schema update.
- Course technology/admin tests: 10 tests passed; Course Service build passed.
- Auth Service: 6 files, 29 tests passed; Web Client typecheck passed.
- Course và Learning Prisma schemas validated sau migration owner tương ứng.
- Neon seed `seed:phase16` chạy thành công với `practicalTasks: 3`, `delayedRecallItems: 69`, `learnerCount: 23`, `packVersion: pack-v4`.
- Browser evidence: goal rebind → unit → knowledge check; practical learner submit → Creator review; due retrieval answer → next canonical retrieval item; Creator draft/publish → public technology opportunity.

## Claim boundaries

- Đây là implementation/runtime readiness evidence, chưa phải product validation hay learning-effectiveness result.
- Không có claim về retention lift, optimal scheduling, mastery validity, personalization, AI/Agent hoặc thesis outcome.
- R6 chỉ được close sau khi matrix có artifact cho recovery, authorization/isolation, version/revocation và accessibility. Thiếu artifact giữ trạng thái mở.

## Handoff

R6 phải hoàn tất trước khi mở Phase 17 measurement. F4/F5/F9 giữ owner hiện hành; defect producer trả về Phase 10/11/12/13, defect path/action trả về 14–15, defect integration mới thuộc Phase 16.
