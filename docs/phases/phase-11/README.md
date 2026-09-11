# Phase 11 — Practical verification và human review

**Status:** `IMPLEMENTED — EXIT GATE OPEN`  
**Date opened:** 2026-09-06  
**Dependency:** Phase 9 learning-unit definitions và Phase 10 evidence contract.  
**Detailed plan:** [`PLAN.md`](./PLAN.md)  
**Walkthrough:** [`WALKTHROUGH.md`](./WALKTHROUGH.md)

## Implemented slice

- Practical task có `definitionVersion` và `rubricVersion`; submission pin task definition, rubric và skill snapshot.
- Reviewer correction tạo `PracticalReview` revision mới, trỏ về decision trước và đánh dấu bản trước `SUPERSEDED`.
- Active reviewer decisions được aggregate theo reviewer; score/criterion spread lớn tạo `REVIEW_CONFLICT` và vẫn nằm trong queue.
- Evidence được tạo từ rubric snapshot, review revision và submission version; evidence trước không bị ghi đè.
- Một reviewer chỉ tạo evidence confidence `MEDIUM` và không set `verifiedAt`; `verifiedAt`/`HIGH` chỉ xuất hiện khi hai reviewer độc lập đồng thuận.
- Instructor queue hiển thị task version và disagreement metadata.
- Reviewer queue giữ lại `NEEDS_REVISION` và `REVIEW_CONFLICT` sau khi submit review; chỉ loại khỏi surface khi decision là `APPROVED`.

## Verification hiện có

- Prisma format/validate/generate và Learning Service build: đạt.
- Foundation controller tests: **11/11 passed**.
- Learning Service broader suite (loại test `load-local-env` vốn yêu cầu `process.chdir()` trong worker): **21 files / 104 tests passed**.
- Web Client typecheck và lint các file thay đổi: đạt.
- Chưa chạy migration hoặc Web → Kong runtime do chưa có database disposable/runtime stack.

## Gate và residual

Phase 11 chưa đóng exit gate cho tới khi submission → review → correction được verify qua runtime UI/API với migration đã apply trên database disposable. Technical behavior đã có test evidence; chưa claim reviewer calibration, mastery validity hoặc learning effectiveness.

Phase 13 nhận review/evidence lineage để diễn giải knowledge state. Phase 16 nhận full learner/reviewer journey acceptance.
