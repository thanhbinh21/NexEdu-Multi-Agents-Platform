# Runtime evidence — Phase 17 Neon/dev verification

**Date:** 2026-09-10  
**Status:** `RUNTIME EVIDENCE — FIXTURE ONLY`  
**Environment:** development Neon databases, Docker Kong/Kafka, local Web and service processes  
**Scope:** authenticated API smoke, browser journey, measurement capture/report, and code-level verification

## Boundary

Đây là bằng chứng runtime trên dữ liệu phát triển. Nó xác nhận đường chạy và provenance của instrumentation; không phải participant outcome, formative usability result hoặc learning-effectiveness result. Không có dữ liệu production/shared được sửa trong lượt này.

## Runtime topology

| Component | Runtime evidence |
|---|---|
| Kong | `http://localhost:8000`, health routes trả HTTP 200 |
| Auth Service | local port 3001, health trả HTTP 200 |
| Course Service | local port 3002, health trả HTTP 200 |
| Learning Service | local port 3006, health trả HTTP 200; Prisma kết nối Neon thành công |
| Web Client | local port 3000, các trang learner render qua Web |
| Database | Neon development endpoints hiện có; migration status của Auth (12), Course (22) và Learning (22) đều up to date |

Giá trị connection string không được ghi vào artifact. Local runtime dùng pooled Neon endpoint đã có trong cấu hình development và `channel_binding=disable` để tương thích TLS của môi trường Windows runtime.

## Authenticated API evidence

- Learner login qua Kong thành công với role `LEARNER`.
- `goal-plans/current`, `skill-gaps/current`, `knowledge-state/current`, `learning-journey/current` và `recommendations/next` đều trả `success: true`.
- Sau khi pin goal vào published pack version hiện hành, learning journey trả `READY`, có path và next action thuộc goal hiện tại.
- Course API trả canonical goal pack, course list và technology opportunities.
- Enrollment development được tạo qua route hiện hữu để learner mở được content container.
- Practical submission qua route production hiện hữu tạo submission thành công.
- Retrieval review được server grade; gửi lại cùng idempotency key trả lại kết quả cũ với `replayed: true`, không tạo attempt trùng và không lộ `expectedAnswer`.

## Browser evidence (Playwright MCP)

Đã kiểm tra qua Web → Kong → service owner:

1. Đăng nhập learner và render dashboard.
2. Mở danh sách learning pack và canonical backend retry/idempotency/error-reasoning pack.
3. Mở pack detail với ba learning units.
4. Mở unit detail sau khi enrollment; trang hiển thị mental model, ví dụ/phản ví dụ, misconception, trade-off, verification cues, knowledge check và references.
5. Dashboard hiển thị active goal, ba unit, claim state và retrieval/practical surfaces.
6. Browser console không có application error; chỉ còn HMR WebSocket reconnect noise của Next dev server.

Phần submit retrieval/practical bằng UI trong lần chạy này không tạo mutation ổn định; cùng các mutation đó đã được xác nhận qua API route thật. Vì vậy chưa ghi nhận full UI mutation acceptance.

## Measurement capture/report

Capture dùng manifest/population fixture với source revision `WORKTREE-2026-09-10`, cutoff rõ ràng và population class `FIXTURE`. Bundle được capture từ Neon và report command tự kiểm tra hash trước khi tính metrics.

| Artifact | Result |
|---|---|
| Goal plans | 1 |
| Evidence records | 4 |
| Effort intervals | 2 |
| Outcome observations | 0 |
| Manifest SHA-256 | `25143c98aff7c0d0e51b51d6ae6d95b8f270e5ff58b008e3c6b1e7fa88a673` |
| Population SHA-256 | `85ca49fc8e94e15b6b89ce413dc449d30eb503fe6dc576a7e0ad0d15a818a512` |
| Records SHA-256 | `0adcfe86d0bd78bfb35f2d270b152a8a203032e7912bd6c1642687ea4ece4151` |

Report status:

- Journey coverage: `AVAILABLE`, fixture denominator 1, missingness `MISSING_AFTER_WINDOW`.
- Learning workload: `AVAILABLE`, mean khoảng 1 phút active effort.
- Verification rate: `NOT_AVAILABLE`, vì bundle chưa cấu hình outcome specification.
- Held-out transfer: `NOT_AVAILABLE`.
- Reviewer effort: `NOT_INSTRUMENTED`.

Các report này chỉ chứng minh instrumentation và missingness behavior trên fixture; không được dùng để gọi positive lift, retention hoặc effectiveness.

## Code verification

- `@lms/types`: 5 test files, 31 tests passed.
- Learning measurement/observation focused suite: 19 test files, 58 tests passed.
- Learning Service full suite với `--pool=forks --maxWorkers=1`: 45 test files, 188 tests passed.
- Learning Service build: passed.
- Web Client `tsc --noEmit`: passed.

Lần chạy full suite với Vitest `--pool=threads` làm hai test dùng `process.chdir()` fail do runner limitation; chạy lại bằng `--pool=forks` đạt 188/188. Đây là khác biệt cấu hình test runner, không phải regression của source.

## Residual và handoff

- Full UI mutation acceptance cho practical/retrieval chưa đạt trong artifact này.
- Reviewer correction/disagreement, revoked access, content version change, offline recovery và toàn bộ accessibility matrix chưa được chạy đủ.
- Outcome specification chưa có nên Phase 17 chưa thể cung cấp outcome denominator thực.
- Dữ liệu là fixture/dev; không có participant hoặc human-study evidence.
- Phase 17 vẫn cần closeout theo measurement contract khi outcome definitions và runtime UI mutation evidence đủ.
- Phase 18 technical/readiness gates và Phase 16 final acceptance vẫn mở; không dùng artifact này để đóng các gate đó.
