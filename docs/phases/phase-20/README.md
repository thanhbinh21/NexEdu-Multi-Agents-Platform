# Phase 20 — Implementation record

**Status:** `IN_PROGRESS — policy and integration slices implemented; runtime/UI gate open`
**Effective date:** 2026-09-11
**Scope:** learning correctness, evidence lineage, pinned content lifecycle và canonical action context.

## Implemented in this cycle

- Knowledge-state policy loại decision bị explicit replacement khỏi kết quả hiệu lực.
- Freshness chỉ chặn khi criterion không còn current evidence; evidence mới không bị stale evidence cũ làm mất hiệu lực.
- Objective/practical adapters đánh dấu incomplete item/rubric provenance là không đủ proof.
- Criterion `minScore` không bị `passed=true`, `APPROVED` hoặc aggregate flag bypass.
- `DEMONSTRATED` chỉ yêu cầu các criterion OBJECTIVE/PRACTICAL đạt; RETRIEVAL chỉ là delayed verification gate để nâng lên `VERIFIED`.
- Published requirement validator kiểm tra claim thuộc target set, unit/criterion/reference duy nhất và không cho fallback reference mơ hồ.
- Knowledge-check evidence của cùng learner + assessment version tạo supersession chain xuyên các attempt.
- Pinned goal pack ở trạng thái `RETIRED` tiếp tục được dùng; missing/DRAFT snapshot fail-closed.
- Goal Journey tìm knowledge check theo unit của active pack và trả exact target.
- Pending Creator được sửa draft; Discovery draft giữ cùng identity khi publish lỗi và hỗ trợ pagination/mapped units.
- Publish course/goal-pack áp dụng `canonicalRole`, nên legacy `INSTRUCTOR` token không thể bypass Creator application eligibility; Admin vẫn là operational bypass.
- Goal activation, knowledge-check và Discovery mutations giữ input khi lỗi, giải phóng trạng thái busy và chỉ xem server result là authoritative.
- Login/register bỏ số liệu xã hội không có provenance và dùng ngôn ngữ goal/knowledge/next action.
- Course Service có verifier read-only cho bốn canonical pack; verifier chỉ kiểm tra cấu trúc/source tại Course database và ghi rõ boundary với producer/runtime evidence.
- Learning producer seed dùng content container `v5` và producer definition `v1` tương thích requirement cho 3 practical tasks và delayed-recall items; seed idempotent, không tạo projection/achievement.

## Verification hiện có

- `@lms/types`: knowledge-state focused tests pass.
- Knowledge-state regression xác nhận objective/practical đạt có thể ở trạng thái `DEMONSTRATED` trước delayed retrieval; retrieval chỉ mở gate `VERIFIED`.
- Learning Service: deterministic grading, knowledge-state và goal-journey focused tests pass.
- Learning Service build pass.
- Web Client typecheck pass.
- Web Client production build pass after replacing network-dependent Google font loading with deterministic system/local fallbacks.
- Web Client ESLint pass with 0 errors; 225 existing warnings remain and are not promoted to a Phase 20 gate failure.
- Web-only Playwright smoke pass for `/login`, `/register` và `/technology`: pages render, form validation/error state is visible, console error count is zero. Backend-unavailable fallback was observed and therefore this is not Web → Kong → Neon acceptance. Artifacts: `.playwright-mcp/page-2026-09-10T18-12-09-118Z.yml`, `.playwright-mcp/page-2026-09-10T18-12-22-716Z.yml`, `.playwright-mcp/page-2026-09-10T18-12-35-464Z.yml`.
- Admin UI publish đã được kiểm chứng qua Web → Auth/Course → Neon: `GOAL_BACKEND_RETRY_REASONING` chuyển `v5 DRAFT` thành `v5 PUBLISHED`, còn `v4` thành `RETIRED`. Artifact: `.playwright-mcp/page-2026-09-10T18-27-36-490Z.yml`.
- Read-only content verifier sau publish trả `READY` cho cả bốn canonical packs; kết quả được chạy lại sau thao tác publish và không ghi trực tiếp vào database. Artifact: `docs/evidence/phase-20/phase-20-content-readiness-2026-09-11.md`.

## Chưa đóng

Phase chưa đạt runtime exit gate. Content readiness đã đạt sau khi publish v5, nhưng vẫn còn producer definitions/runtime fixtures, Web → Kong → Neon evidence cho mutation/recovery, replacement/withdrawal matrix và full accessibility checks. Production build hiện đã tái lập được offline, nhưng build không thay thế browser/runtime acceptance. Chi tiết ở [content readiness evidence](../../evidence/phase-20/phase-20-content-readiness-2026-09-11.md). Phase 21 xử lý learner workspace/UI sau khi core runtime gate của Phase 20 đủ bằng chứng.

Historical Phase 19 `HOLD` được giữ nguyên; các thay đổi này không biến engineering evaluation thành PASS và không claim human learning effectiveness.
