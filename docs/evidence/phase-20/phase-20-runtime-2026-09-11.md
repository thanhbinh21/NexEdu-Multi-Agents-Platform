# Phase 20 runtime slice — 2026-09-11

## Scope

Đây là evidence cho một vertical slice qua browser development: Admin publish content và Learner mở goal pack, học unit, làm knowledge check. Artifact không đại diện cho full Phase 20 exit gate, practical/retrieval recovery hay learning effectiveness.

- `sourceRevision`: `f0f66388850d078be6fedddb782d65485c628cd0`
- `environment`: local Web + Kong + Neon development
- `workingTree`: modified, chưa commit; xem `git status --short`
- `browser`: Playwright MCP
- `content`: `GOAL_BACKEND_RETRY_REASONING` v5
- `fixture accounts`: development Admin `phase7-admin@example.test`, Learner `phase7-student-free@example.test`

## Scenario A — Admin publish

1. Đăng nhập `/login` bằng development Admin.
2. Mở `/admin/learning-foundation`.
3. Chọn `Publish` cho `GOAL_BACKEND_RETRY_REASONING` v5.
4. Xác nhận UI hiển thị v5 `PUBLISHED` và v4 `RETIRED`.

Artifact: `.playwright-mcp/page-2026-09-10T18-27-36-490Z.yml`.

## Scenario B — Learner knowledge check

1. Đăng nhập `/login` bằng development Learner.
2. Mở `/dashboard`; active goal pin pack v5 và hiển thị ba learning units.
3. Mở unit `Retry không phải là phục hồi miễn phí` qua target `Mở phần học`.
4. Chạy interactive lab; UI ghi rõ lab không ghi vào tiến độ.
5. Bấm `Bắt đầu bài đánh giá`, chọn đáp án đúng và `Nộp bài`.
6. UI hiển thị `Kết quả: 100% · Đạt` và feedback theo criterion; không hiển thị answer key.

Artifacts:

- `.playwright-mcp/page-2026-09-10T18-29-15-058Z.yml` — active goal và exact unit links.
- `.playwright-mcp/page-2026-09-10T18-29-29-107Z.yml` — learning unit, lab, source và knowledge-check entry.
- `.playwright-mcp/page-2026-09-10T18-30-33-089Z.yml` — server-graded assessment feedback.

## Producer preconditions

Development seed chạy qua script hiện hữu sau khi content v5 được publish:

```json
{"practicalTasks":3,"delayedRecallItems":69,"learnerCount":23,"packVersion":"v5","producerDefinitionVersion":"v1"}
```

Đây chỉ là precondition data cho runtime scenarios; không được coi là practical/retrieval outcome hoặc mastery evidence.

## Verification boundary

Read-only Course verifier chạy sau Scenario A và trả `READY` cho bốn canonical packs. Runtime slice này chưa chứng minh practical submit/review, retrieval due/reschedule, correction/conflict, pinned replacement/withdrawal, double-submit recovery, cross-role isolation hay accessibility. Phase 20 vẫn `IN_PROGRESS`; các residual này thuộc P20-03/P20-04/P20-06.

## Policy correction after review

Sau khi đối chiếu requirements của flagship, policy được sửa để criteria `RETRIEVAL` không chặn trạng thái `DEMONSTRATED` trước thời điểm delayed recall. Regression test trong `packages/types/test/knowledge-state.test.ts` chứng minh objective + practical pass nhưng chưa có delayed recall trả `DEMONSTRATED`, `verified: false` và reason `DELAYED_VERIFICATION_REQUIRED`. Đây là policy evidence, chưa phải runtime learner evidence.
