# Phase 16-D — Canonical development content và data

## Problem
Demo data cũ không phản ánh Goal → Key Knowledge → Practice và có thể tạo impression về credibility/outcome không có căn cứ.

## Goal và technical approach
Tái sử dụng curator/admin flow, Prisma owner database và seed script idempotent. Tạo một technology opportunity có source URL, mapping explicit tới goal/concept/unit và không tạo learner evidence, fake popularity hoặc fake revenue.

## Exit gate
- Seed lặp lại không tạo duplicate source.
- Opportunity chỉ publish khi unit mapping đã published và owner hợp lệ.
- Dataset dùng được cho learner, Creator và Admin review.
- Neon migration/seed evidence có revision và scope.

## Residual
Canonical pack lớn hơn một opportunity và cleanup policy cho fixture cần hoàn thiện trong final acceptance.