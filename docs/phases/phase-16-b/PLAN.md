# Phase 16-B — Product language, information architecture và shell

## Problem
Navigation và copy còn mang dấu vết LMS/dashboard kỹ thuật, chưa nói rõ bốn trụ sản phẩm.

## Goal và technical approach
Dùng lại Next.js App Router, Tailwind, shared navbar/footer và role layouts. Chuẩn hóa public shell quanh Goal-Oriented Learning, Trusted Knowledge, Creator Credibility và Technology Discovery. Copy learner ưu tiên mục tiêu, phần còn thiếu và bước tiếp theo; route `/become-instructor` chỉ là compatibility redirect tới `/register/creator`.

## Exit gate
- Navigation có entry point rõ cho Learner, Creator và Admin.
- Public shell responsive và keyboard usable.
- Không dùng số liệu giả làm proof.
- Internal state không xuất hiện trên learner surface.

## Residual
Tên physical route/file `instructor` còn giữ cho compatibility; Creator là terminology hiển thị chính.