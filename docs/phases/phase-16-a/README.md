# Phase 16-A — Status

**Status:** `IMPLEMENTED — AUTH, CREATOR APPLICATION, ELIGIBILITY, AND CREATOR/ADMIN UI BOUNDARY ACCEPTED; FULL PUBLISH OPEN`

Phase này triển khai account boundary Learner/Creator và Creator application. Admin chỉ duyệt hồ sơ Creator lần đầu; approval không đổi role và không tạo hàng đợi duyệt từng course/unit.

## Implementation evidence

- Auth schema có canonical `LEARNER`/`CREATOR` values và migration map legacy `STUDENT`/`INSTRUCTOR`.
- Registration nhận `accountType` chỉ cho `LEARNER` hoặc `CREATOR`.
- Creator application routes có canonical aliases; approval chỉ cập nhật application status.
- Auth internal endpoint trả publishing eligibility; Course và Goal Pack kiểm tra eligibility trước publish.
- Web có `/register/creator`, `/creator/apply`, `/studio`; `/become-instructor` là compatibility redirect.

## Verification

- Auth build: pass.
- Course build: pass.
- Auth service tests: pass 6 files / 29 tests.
- Course focused tests (goal-pack/course publish): pass 13/13.
- Web Client typecheck: pass.
- Prisma validate/generate: pass with the repository-local Prisma engine; Neon auth development migration applied and status is up to date.
- Neon development smoke evidence: [`phase-16-a-runtime-2026-09-07.md`](../../evidence/phase-16/phase-16-a-runtime-2026-09-07.md) — Creator registration, pending `eligible=false`, Admin approval và post-approval `eligible=true`/`role=CREATOR` đã chạy qua Auth Service; Course publish đầy đủ còn mở.

## Product/research boundary

Đây là technical/product foundation gate. Chưa claim full browser acceptance, creator credibility quality, trending ranking, revenue validation hoặc learning effectiveness. Những claim đó cần runtime evidence và measurement riêng.

## Handoff

Phase 16 final nhận account boundary này làm prerequisite cho full UI/accessibility acceptance. Phase 17 chỉ mở khi learning loop và creator-facing operational events có measurement definition phù hợp.
