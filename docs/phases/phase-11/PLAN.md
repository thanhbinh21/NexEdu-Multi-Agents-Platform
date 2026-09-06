# Phase 11 — Practical verification và human review đáng tin

**Trạng thái:** `IMPLEMENTED — EXIT GATE OPEN`  
**Ngày mở:** 2026-09-06  
**Dependency:** Phase 9 learning-unit definition và Phase 10 objective evidence contract.  
**Owner chính:** Learning Service; Web Client chỉ thay đổi ở các surface cần để learner/reviewer hoàn thành task.

## Problem và outcome

Practical flow hiện đã có task, submission, review và mastery evidence, nhưng:

- reviewer correction dùng `upsert`, nên review cũ có thể bị ghi đè;
- submission không pin task/rubric definition, nên task sửa sau submit có thể làm thay đổi cách diễn giải submission cũ;
- score aggregate có thể che reviewer disagreement;
- một reviewer duyệt đã ghi `verifiedAt`, khiến review acceptance bị hiểu quá mạnh như verified mastery.

Outcome của phase là một practical task có provenance:

```text
published task/rubric version
  → submission snapshot
  → append-only reviewer decision(s)
  → disagreement/revision policy
  → evidence projection với confidence đúng
```

Review acceptance là kết quả vận hành của task. Nó không tự xác nhận mastery toàn diện.

## Boundary

### Bao gồm

- Task có definition/rubric version ổn định; submission lưu snapshot skill/rubric/version.
- Review decision append-only theo reviewer và revision, có supersession reference.
- Reviewer disagreement được hiển thị và đưa vào `REVIEW_CONFLICT` policy khi score spread vượt ngưỡng.
- Evidence chỉ tạo từ rubric snapshot của submission; evidence cũ không bị ghi đè.
- `verifiedAt` chỉ có khi policy yêu cầu đủ hai reviewer độc lập và không có conflict.
- Learner submission, reviewer queue và feedback surface đủ cho pilot task.
- Tests, migration và walkthrough.

### Không bao gồm

- Automated grading, AI review, coding sandbox hoặc multi-agent.
- Calibration study quy mô lớn, inter-rater reliability claim hoặc research effectiveness.
- Mastery projection/policy refinement của Phase 13.
- Thay đổi course completion, retrieval hoặc personalized path.

## Contract direction

### Task/rubric snapshot

- `PracticalTask.definitionVersion` và `rubricVersion` là version của published definition.
- Khi learner submit, lưu `taskDefinitionVersion`, `rubricSnapshot` và `skillKeysSnapshot` trên submission.
- Review luôn đọc snapshot; task correction tạo definition/version mới, không sửa semantics của submission cũ.

### Review lineage

- Mỗi reviewer tạo một `PracticalReview` row mới cho mỗi correction.
- `reviewVersion` tăng theo reviewer/submission; `supersedesReviewId` trỏ về decision trước.
- Decision trước giữ nguyên nội dung và chuyển `SUPERSEDED`; không dùng update để sửa score/notes/rubric result cũ.
- `PracticalSubmission` status/aggregate là projection vận hành, không phải lịch sử duy nhất.

### Disagreement policy

- Một reviewer: `APPROVED` hoặc `NEEDS_REVISION` theo score threshold; evidence confidence tối đa `MEDIUM`, `verifiedAt=null`.
- Từ hai reviewer: score spread trên 20 điểm hoặc rubric criterion spread trên 30 điểm tạo `REVIEW_CONFLICT`; task quay lại queue để xử lý.
- Hai reviewer đồng thuận và `APPROVED` mới tạo evidence có `confidence=HIGH` và `verifiedAt`.
- `APPROVED` không đồng nghĩa với mastery; Phase 13 mới diễn giải evidence theo goal, level và freshness.

## Ordered work slices

### P11-01 — Schema/migration và snapshot contract

- Additive fields cho task definition/rubric version và submission snapshot.
- Review revision/supersession/status fields; thay unique reviewer constraint bằng revision-safe constraint.
- Evidence status/supersession metadata để append-only projection.

**Acceptance:** published task cũ vẫn đọc được với default version; migration không tạo cross-service relation.

### P11-02 — Submission snapshot và learner surface

- Submit pin definition/rubric/skill snapshot trong cùng transaction.
- Learner xem đúng task version, submission status và feedback history.

**Acceptance:** sửa task sau submit không đổi rubric dùng cho submission cũ; retry tạo attempt mới có identity riêng.

### P11-03 — Append-only review và disagreement policy

- Thay `upsert` review bằng create revision + supersede prior decision.
- Tính aggregate/conflict từ active latest decision của từng reviewer.
- Queue hiển thị `REVIEW_CONFLICT`; reviewer có thể tạo correction mới.

**Acceptance:** review mới không xóa decision cũ; disagreement không bị che bởi average score.

### P11-04 — Evidence projection và feedback

- Tạo evidence từ rubric snapshot, version và active review lineage.
- Chỉ set `verifiedAt` khi đủ reviewer policy; evidence cũ giữ lịch sử khi correction.
- Không tự gọi mastery/goal completion.

**Acceptance:** mỗi evidence truy về submission/review/task version; review acceptance và verified mastery là hai trạng thái khác nhau.

### P11-05 — Verification và closeout

- Unit/controller tests cho snapshot, revision, conflict, permission và evidence lineage.
- Build/typecheck/lint; cập nhật README/WALKTHROUGH/status handoff F3/F4/F5.

**Acceptance:** technical gate có evidence; không claim calibration/effectiveness.

## Exit gate

- Submit → review → correction chạy qua UI/API boundary và giữ immutable review history.
- Rubric/task version được pin theo submission.
- Reviewer conflict có state/policy rõ và không tự sinh verified mastery.
- Evidence phản ánh active review và provenance; correction làm projection mới, giữ decision cũ.
- Automated/AI grading, mastery projection và research calibration vẫn ngoài scope.
