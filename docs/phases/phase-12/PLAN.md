# Phase 12 — Retrieval capability

**Trạng thái:** `IMPLEMENTED — EXIT GATE OPEN`  
**Ngày mở:** 2026-09-07  
**Dependency:** Phase 10 objective evidence contract. Phase 11 practical review không phải technical prerequisite.  
**Owner chính:** Learning Service; Web Client chỉ cập nhật retrieval feedback surface.

## Problem và outcome

Retrieval hiện có server grading và scheduler nhưng purpose còn suy ra từ nhiều field, attempt chưa snapshot policy đầy đủ, retry chưa bắt buộc idempotency key, và feedback trả về chưa cho learner biết correctness/next due rõ ràng.

Outcome của phase:

```text
due item → learner response → server grading → typed feedback → next due time
```

Training, personal flashcard, delayed recall và held-out outcome được phân biệt bằng purpose. Attempt là retrieval evidence producer; Phase 13 mới diễn giải attempt thành knowledge state.

## Technical approach và reuse decision

| Capability | Reuse | Custom logic | Quyết định |
|---|---|---|---|
| Persistence | `SpacedReviewItem`, `SpacedReviewAttempt`, Prisma/PostgreSQL | Purpose và policy snapshots | Không mở service hoặc queue mới |
| Validation | Zod trong Learning Service | Purpose và idempotency validation | Giữ cùng contract validation |
| Grading | Server-side grading pattern của Assessment và normalizer hiện hữu | `deterministicRetrievalGrader` pure function | Retrieval text answer khác choice assessment; chưa dùng semantic/AI grading |
| Scheduling | `nextReviewState` legacy | `fixed-v2` pure policy 1/3/7/14 ngày | Legacy `fixed-v1` vẫn đọc được, không rewrite history |
| API/UI | `ApiResponse`, AuthGuard, server actions, existing panel | Typed grading metadata và feedback rendering | Không thêm UI/state framework |
| Future option | FSRS/`ts-fsrs` được giữ làm candidate | Không cài trong phase này | Chỉ mở sau baseline metrics và held-out evaluation |

## Contract

### Purpose

`SpacedReviewItem.purpose` gồm `PERSONAL`, `TRAINING`, `DELAYED_RECALL`, `OUTCOME`.

Legacy mapping trong migration:

1. `outcomeItem = true` → `OUTCOME`.
2. `cohortId IS NOT NULL` → `DELAYED_RECALL`.
3. Còn lại → `TRAINING`.

Các attempt lịch sử cũng nhận `purpose`, `itemVersion` và `schedulerVersion` từ item tương ứng; vì vậy attempt của item `fixed-v1` không bị ghi lại thành `fixed-v2`.

`PERSONAL` chỉ được tạo với `sourceType = PERSONAL`. Outcome không xuất hiện trong training queue.

### Attempt provenance

Attempt lưu `purpose`, `itemVersion`, `schedulerVersion`, `graderVersion`, `attemptType` và `serverGraded`. Attempt append-only; item correction không sửa attempt cũ.

### Grading và scheduler

- `deterministic-v1`: trim, lowercase, normalize whitespace và exact normalized comparison.
- Thiếu answer key tạo `serverGraded=false`; không suy ra correctness từ browser.
- `fixed-v2`: incorrect `+1 day`; correct lần lượt `+1`, `+3`, `+7`, `+14 days`.
- Delayed recall và outcome ghi attempt nhưng không chạy training scheduler.
- Legacy `fixed-v1` tiếp tục dùng compatibility policy để bảo toàn lịch sử.

### Idempotency và response

Review request mới yêu cầu `x-idempotency-key` theo pattern `[A-Za-z0-9._:-]{8,128}`. Replay trả kết quả cũ và không tạo attempt thứ hai.

Response vẫn giữ `ApiResponse<T>` và data có dạng:

```ts
{
  item: PublicReviewItem,
  grading: {
    isCorrect: boolean,
    serverGraded: boolean,
    attemptType: 'TRAINING' | 'DELAYED_RECALL' | 'OUTCOME',
    graderVersion: string,
    schedulerVersion: string,
    nextDueAt: string | null,
    replayed: boolean
  }
}
```

`expectedAnswer` không xuất hiện trong public response.

## Implementation slices

### P12-01 — Schema/migration

- Thêm purpose cho item.
- Thêm purpose/item/scheduler snapshots cho attempt.
- Backfill legacy purpose; giữ `fixed-v1` values cũ.

### P12-02 — Pure policy

- Tách deterministic grader.
- Tách `fixed-v2` scheduler.
- Giữ compatibility function cho `fixed-v1`.

### P12-03 — API transaction

- Validate idempotency key.
- Classify purpose server-side.
- Ghi attempt và cập nhật item trong cùng transaction.
- Trả typed feedback và không expose answer key.

### P12-04 — Learner surface

- Cập nhật action/DTO.
- Hiển thị purpose, policy, correctness, attempt type và next due.
- Không thêm dependency frontend.

### P12-05 — Verification/closeout

- Policy, controller, migration/schema và Web checks.
- Runtime Web/Kong → Learning chạy trên Neon database đã cấu hình; trước migration phải kiểm tra đúng service target và migration status.
- Cập nhật capability/finding handoff sang Phase 13.

## Exit gate

- Due item → response → server grading → feedback → next schedule chạy qua UI.
- Browser không thể tự quyết định correctness.
- Retry idempotent không tạo duplicate attempt.
- Attempt có purpose/item/policy provenance.
- Training, personal, delayed recall và outcome tách biệt.
- Scheduler version được pin; answer key không bị expose.
- Không claim FSRS superiority, retention lift, mastery validity, effectiveness hoặc AI value.
