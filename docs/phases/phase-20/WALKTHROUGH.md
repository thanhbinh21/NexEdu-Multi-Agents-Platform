# Phase 20 — Walkthrough

## Mục đích

Walkthrough này ghi lại cách kiểm tra các thay đổi Phase 20 khi runtime development đã sẵn sàng. Nó không dùng focused unit test để thay thế UI acceptance.

## Scenario A — Knowledge-check retry

1. Learner mở knowledge check thuộc goal pack đang active.
2. Submit lần đầu với một criterion chưa đạt.
3. Kiểm tra feedback chỉ hiển thị grading metadata, không lộ answer key.
4. Submit attempt mới sau khi learner học lại.
5. Mở knowledge state và xác nhận evidence mới thay thế decision cũ qua lineage; lịch sử cũ vẫn truy được.
6. Xác nhận claim không còn `CONFLICT` giả chỉ vì attempt trước khác kết quả.

## Scenario B — Practical criterion boundary

1. Gửi practical review có aggregate score cao nhưng criterion bắt buộc dưới `minScore`.
2. Xác nhận claim không đạt và reason giải thích đúng criterion fail.
3. Gửi correction/review mới; xác nhận projection revision mới và evidence cũ không bị xoá.

## Scenario C — Pinned version

1. Learner activate một published pack version.
2. Creator publish version mới làm version cũ `RETIRED`.
3. Learner refresh journey; unit và action của snapshot đã pin vẫn mở được.
4. Khi snapshot bị withdraw/mất khỏi internal lookup, journey fail-closed và đưa learner tới lựa chọn pack mới.

## Scenario D — Exact action target

1. Đưa learner vào trạng thái có knowledge check tiếp theo hoặc practical revision.
2. Bấm next action từ learning surface.
3. Xác nhận route/anchor mở đúng check/task/submission, không dùng ID của loại resource khác.
4. Retry mutation và refresh; context goal hiện tại vẫn là source duy nhất.

## Scenario E — Content readiness (Course-owned check)

1. Chạy `pnpm --filter @lms/course-service verify:phase20:content` trên đúng Neon development database đã xác nhận.
2. Lưu JSON output cùng revision, database scope và thời điểm chạy.
3. Mỗi pack phải có một published version, target claim stable key, unit blueprint, structured requirement và source URI/version.
4. Nếu verifier trả `NOT_READY`, sửa qua Creator/authoring flow hoặc seed flow rồi chạy lại; không sửa trực tiếp database và không fallback sang pack khác.
5. Ghi rõ verifier này không chứng minh assessment/practical/retrieval producer rows hoặc UI runtime.

## Evidence template

Mỗi runtime record cần có `sourceRevision`, environment, user/role fixture, goal/pack/policy versions, expected, actual, artifact và residual owner. API response chỉ là evidence contract; UI gate cần screenshot/video/network trace hoặc Playwright artifact từ browser thật.

## Current result

Focused policy/service/build/typecheck verification đã đạt. Runtime evidence bổ sung:

- Admin đăng nhập qua Web và publish `GOAL_BACKEND_RETRY_REASONING` version 5 tại `/admin/learning-foundation`; snapshot ghi nhận v5 `PUBLISHED` và v4 `RETIRED`.
- Read-only verifier Course Service chạy lại sau publish và trả `READY` cho bốn canonical packs.
- Learner đăng nhập qua Web, active goal đã pin pack v5, mở đúng unit `Retry không phải là phục hồi miễn phí`, khởi động knowledge check, chọn đáp án và submit. UI hiển thị `Kết quả: 100% · Đạt`; answer key không xuất hiện trong feedback.

Các bước trên chứng minh content publish và novice learner slice qua Web → service boundary. Practical/retrieval mutation, correction/conflict, retry idempotency, replacement/withdrawal, accessibility và full recovery matrix vẫn chưa có artifact; do đó Phase 20 vẫn `IN_PROGRESS`.
