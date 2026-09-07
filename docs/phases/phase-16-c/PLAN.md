# Phase 16-C — Creator credibility và trusted authoring

## Problem
Hồ sơ Creator chưa cho learner đủ căn cứ chọn người tạo nội dung; publishing boundary cần tách khỏi Admin duyệt từng nội dung.

## Goal và technical approach
Dùng lại Auth `InstructorRequest` physical model, internal auth client, Course ownership checks và deterministic content validation. Application layer gọi domain là Creator; public profile chỉ trả proof-of-work đã được Creator công khai và hồ sơ đã approved. Không tạo composite score hoặc AI ranking.

Admin chỉ approve/request changes/suspend Creator application. Creator đã approved tự publish resource của mình khi version, unit mapping và references hợp lệ.

## Exit gate
- Learner xem trạng thái hồ sơ đã duyệt và proof links công khai.
- Pending Creator chỉ tạo/sửa draft.
- Approved Creator publish được nội dung hợp lệ của chính mình.
- Creator không truy cập resource của Creator khác.

## Residual
Report/moderation policy, full ownership isolation và revenue evidence còn thuộc final Phase 16.