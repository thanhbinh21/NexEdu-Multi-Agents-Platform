# Phase 20 content readiness — 2026-09-11

## Scope

Read-only Course Service verifier trên cấu hình Neon development hiện tại. Lệnh không migration, không SQL write, không xóa dữ liệu và không tạo learner evidence.

```text
pnpm --filter @lms/course-service verify:phase20:content
```

## Result

`READY` sau khi draft flagship version 5 được publish qua Admin UI.

| Pack | Published version | Units | Result | Reason |
|---|---:|---:|---|---|
| `GOAL_BACKEND_RETRY_REASONING` | 5 | 3 | `READY` | Version 5 được publish qua `/admin/learning-foundation`; version 4 giữ lịch sử và chuyển `RETIRED` |
| `GOAL_AUTH_SESSION_BOUNDARIES` | 1 | 3 | `READY` | Local structure/source contract đạt |
| `GOAL_SQL_QUERY_REASONING` | 1 | 3 | `READY` | Local structure/source contract đạt |
| `GOAL_FRONTEND_ASYNC_RECOVERY` | 1 | 3 | `READY` | Local structure/source contract đạt |

Seed flow `pnpm --filter @lms/course-service seed:phase9` đã tạo draft version 5 cho `GOAL_BACKEND_RETRY_REASONING`. Admin publish qua UI, không sửa trực tiếp database; dữ liệu cũ không bị rewrite hoặc xóa.

## Runtime evidence

- Playwright admin session đăng nhập bằng development Admin và publish đúng version 5 trên trang `/admin/learning-foundation`.
- Read-only verifier chạy lại sau publish:

```json
{"status":"READY","packs":[{"key":"GOAL_BACKEND_RETRY_REASONING","version":5,"unitCount":3},{"key":"GOAL_AUTH_SESSION_BOUNDARIES","version":1,"unitCount":3},{"key":"GOAL_SQL_QUERY_REASONING","version":1,"unitCount":3},{"key":"GOAL_FRONTEND_ASYNC_RECOVERY","version":1,"unitCount":3}]}
```

Artifact UI: `.playwright-mcp/page-2026-09-10T18-27-36-490Z.yml`.

Verifier được chạy lại sau producer seed lúc `2026-09-10T18:49:47.122Z`; kết quả vẫn `READY` cho bốn pack, flagship v5, 3 units.

## Boundary

Verifier chỉ chứng minh facts Course Service sở hữu: stable target claims, structured requirements, unit mapping và source URI/version. Nó không chứng minh assessment/practical/retrieval producer rows, Creator eligibility, Web/Kong runtime hoặc learner outcome.

## Handoff

Content readiness đã hoàn tất. Handoff tiếp theo là producer fixtures và Web → Kong → Learning → Neon scenarios của P20-05/P20-06; Phase 20 vẫn `IN_PROGRESS` cho tới khi các runtime/recovery gate này có evidence.
