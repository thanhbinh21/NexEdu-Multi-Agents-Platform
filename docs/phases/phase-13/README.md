# Phase 13 — Unified knowledge state

**Status:** `IMPLEMENTED — EMPTY-STATE RUNTIME ACCEPTED; PRODUCER VERIFICATION PENDING`  
**Date:** 2026-09-07  
**Plan:** [`PLAN.md`](./PLAN.md)  
**Walkthrough:** [`WALKTHROUGH.md`](./WALKTHROUGH.md)

## Implemented

- Structured `requirements` contract và Course internal snapshot cho published goal pack.
- Goal plan pin pack version/hash/snapshot; active-goal switch được serialize theo learner.
- Claim-level pure policy trong `@lms/types` với evidence sufficiency, freshness, conflict và delayed verification.
- Objective, practical và retrieval adapters trong `KnowledgeStateService`.
- Append-only projection revision bằng `inputFingerprint` và additive Neon migration.
- Canonical endpoint `GET /api/knowledge-state/current`; legacy gap/mastery trả compatibility view khi có canonical state.
- Goal onboarding chọn published pack; learning foundation hiển thị claim state và reason.

## Runtime evidence sau khi publish pack

- Curator/admin API đã tạo và publish version 2 của `GOAL_BACKEND_RETRY_REASONING` qua Kong, pin tới published `NodeJS Microservices` course version. Không sửa trực tiếp Neon và không xóa draft version cũ.
- Learner Web flow đã đăng nhập, chọn pack trong goal onboarding và lưu goal qua Web → Kong → Learning. Goal plan giữ `packVersionId`, requirement snapshot/hash và policy version.
- `GET /learning/api/knowledge-state/current` trả `200`, `READY` và ba claim ở `UNKNOWN / UNOBSERVED / MISSING / LOW`, với `MISSING_CRITERIA` và `DELAYED_VERIFICATION_REQUIRED`.
- Browser run không có console/page error và hiển thị claim-level explanation trong Learning Foundation panel.
- Bằng chứng chi tiết: [`phase-13-runtime-2026-09-07.md`](../../evidence/phase-13/phase-13-runtime-2026-09-07.md).

## Verification

- `@lms/types` knowledge-state tests: **7/7 passed**.
- Learning foundation/retrieval/knowledge-state tests: **27/27 passed**.
- Learning Service source suite excluding the repository's pre-built `dist` tests: **23 files / 121 tests passed**.
- Course goal-pack controller tests: **4/4 passed**; Course Service source suite excluding `dist`: **13 files / 40 tests passed**.
- Course Service build: **passed**.
- Learning Service build: **passed**.
- Web Client TypeScript check: **passed**.
- Course và Learning Prisma migration status sau deploy: **database schema is up to date** trên hai Neon database.
- Course internal snapshot với draft version cũ vẫn fail-closed; published version mới đã được Learning đọc thành công trong lúc activate goal.

Repository default Course Vitest command vẫn quét test JavaScript cũ trong `dist` và fail hai assertion Phase 5 do export stale; source-only suite ở trên đạt và lỗi này không phát sinh từ Phase 13.

Seed Phase 9 trước đó vẫn để lại version 1 dạng draft với reference course không phù hợp; record lịch sử này được giữ nguyên và không bị xóa. Version 2 ở trên được tạo lại bằng curator/admin API, pin đúng `NodeJS Microservices` và đã publish. Không dùng version 1 cho learner activation.

## Chưa claim

Chưa claim producer evidence đầy đủ cho objective/practical/delayed recall, full learning-loop acceptance của Phase 16, product validation, mastery validity, learning effectiveness, optimal path, retention lift hoặc AI/Agent value. F4/F5 vẫn cần evidence chain từ các producer trước khi đóng toàn bộ finding.
