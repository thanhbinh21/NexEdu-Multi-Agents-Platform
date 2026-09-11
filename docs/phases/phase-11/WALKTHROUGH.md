# Phase 11 walkthrough — Practical review lineage

## Submission snapshot

1. Instructor publish task với `definitionVersion`, `rubricVersion`, `skillKeys` và rubric.
2. Learner submit qua `POST /learning/api/practical-tasks/:taskId/submissions`.
3. Learning Service đọc task definition hiện tại và ghi `taskDefinitionVersion`, `rubricVersion`, `skillKeysSnapshot`, `rubricSnapshot` vào submission cùng transaction.
4. Task correction sau đó không thay đổi cách review submission cũ.

## Reviewer decision

1. Instructor mở queue `GET /learning/api/instructor/practical-reviews/queue`.
2. Mỗi review tạo một row mới với `reviewVersion`; nếu reviewer đã review trước đó, row mới trỏ `supersedesReviewId` và row cũ chuyển `SUPERSEDED`.
3. Active decision của từng reviewer được dùng để tính aggregate score và rubric result.
4. Nếu score spread trên 20 hoặc criterion spread trên 30 khi có ít nhất hai reviewer, submission chuyển `REVIEW_CONFLICT`. Queue giữ submission để reviewer xử lý tiếp.
5. `APPROVED` với một reviewer vẫn chỉ là evidence confidence `MEDIUM`. Chỉ hai reviewer độc lập đồng thuận mới tạo evidence `HIGH` và `verifiedAt`.

## Evidence lineage

Evidence source ID chứa submission, review ID và skill. Evidence mới giữ `supersedesEvidenceId`, còn evidence cũ chuyển `SUPERSEDED`; nội dung score/rubric/version cũ không bị update.

Evidence snapshot chứa task definition version, rubric version, review revision, aggregate rubric, reviewer count và disagreement spread. Phase 13 mới quyết định evidence này đóng góp thế nào vào mastery/gap theo active goal.

## Safety boundary

- Review acceptance không tự hoàn thành course hoặc goal.
- Một reviewer không được gọi là verified mastery.
- Không có automated grading, AI review, sandbox hoặc Agent.
- Runtime migration/E2E chưa chạy trong môi trường hiện tại vì compose không có PostgreSQL và Docker daemon không sẵn sàng.

