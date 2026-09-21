# Phase 24 candidate manifest — r0

> Historical r0 snapshot. The current backend study baseline is tracked in [`docs/evidence/workstreams/w2/backend-study-baseline-manifest.json`](../../evidence/workstreams/w2/backend-study-baseline-manifest.json); this r0 document remains a historical Phase 24 record and must not be read as the current freeze decision.

```yaml
candidateId: phase24-candidate-2026-09-20-r0
candidateStatus: NOT_FROZEN
acceptanceDecision: HOLD
createdAt: 2026-09-20
sourceCommit: 36e0ea1e4e23d5b9d3762677715444623e97b79d
workingTree: dirty
```

## 1. Source và working tree

Candidate dùng `HEAD` ở trên nhưng **không phải release snapshot**. Working tree có thay đổi liên quan Phase 21–24; mọi runtime evidence tương lai phải tạo revision mới nếu code/content/config thay đổi.

Các nhóm path liên quan đã được inventory:

- Phase 21: `docs/phases/phase-21/`, `docs/evidence/phase-21/phase-21-runtime-2026-09-20.md`, `tests/integration/phase21-goal-journey.test.ts`, goal journey/learning foundation/dashboard/layout files dưới `apps/web-client/src/`.
- Phase 22: `docs/phases/phase-22/`, `scripts/phase22-canonical-content.ts`, `scripts/seed-phase22-canonical.ts`, `scripts/verify-phase22-canonical.ts`, disposable seed/cleanup scripts, Creator editor/action dưới `apps/web-client/src/`, Course goal-pack/technology/learning-client files và tests, Learning assessment/foundation/course-client/retrieval-definition files, migration `services/learning-service/prisma/migrations/20260920120000_phase22_retrieval_definitions/`.
- Phase 23: `docs/phases/phase-23/`, `docs/decisions/ADR-017-defer-phase-23-ai-draft.md`.
- Shared/roadmap: `package.json`, `docs/decisions/README.md`, `docs/phases/README.md`, `docs/roadmap/ROADMAP.md`, `docs/roadmap/RESEARCH-PHASE-21-23.md`.
- Phase 24: `docs/phases/phase-24/`.

Files outside these groups cũng đang dirty/untracked theo `git status`; không được coi là excluded silently. Trước freeze phải chụp lại full `git status --short` và quyết định path nào thuộc candidate.

## 2. Toolchain và environment identifier

| Field | Value | Status |
|---|---|---|
| Node | `v22.12.0` | `OPEN` — root engine yêu cầu `^24.0.0` |
| pnpm | `8.15.0` | Recorded |
| Lockfile SHA-256 | `6DDC48A640294BFC24C24B2E9687F6346865FAC8BEBA388237F87A04A3AAEE72` | Recorded |
| Browser version | Chrome `153.0.0.0`, Playwright MCP | Recorded for runtime slice |
| Course DB | Neon development, database `neondb`, service-owned | Target classified, cleanup boundary chưa freeze |
| Learning DB | Neon development, database `neondb`, service-owned | Target classified, cleanup boundary chưa freeze |
| Gateway/services | Course `3002`, Learning `3006`, Auth `3001`, Web `3000` đã chạy cho runtime slice; Kong `8000` có sẵn | Partial runtime evidence; Redis fallback warning |
| Secrets | Không ghi vào manifest | Required |

Migration status read-only tại thời điểm checkpoint:

- Course: `22 migrations found`; schema `up to date`.
- Learning: `24 migrations found`; schema `up to date`.

Historical Course migration discrepancy từ Phase 22 vẫn nằm trong registry vì migration status không chứng minh repository history đã được reconcile.

## 3. Content baseline

Canonical pack scope là bốn pack Phase 22, mỗi pack dự kiến version `1`, source review timestamp trong source manifest là `2026-09-20`:

| Pack key | Previous Phase 22 record | Fresh r0 verifier |
|---|---|---|
| `GOAL_BACKEND_RETRY_REASONING` | `PUBLISHED / producer READY / opportunity PUBLISHED` | `READY`; objective UI slice `100%` |
| `GOAL_AUTH_SESSION_BOUNDARIES` | `PUBLISHED / producer READY / opportunity PUBLISHED` | `READY`; objective UI slice `100%` |
| `GOAL_SQL_QUERY_REASONING` | `PUBLISHED / producer READY / opportunity PUBLISHED` | `READY`; objective UI slice `100%` |
| `GOAL_FRONTEND_ASYNC_RECOVERY` | `PUBLISHED / producer READY / opportunity PUBLISHED` | `READY`; objective UI slice `100%` |

“Previous record” là historical reference, không phải fresh acceptance evidence. Không ghi version ID/database IDs vào đây khi chưa có verifier output đã được sanitize và gắn candidate.

Fresh runtime evidence của r0 bao phủ service verifier, Discovery list, objective check đầu tiên mỗi pack, một retrieval correction flow, disposable practical submission → Creator review và responsive smoke. Practical/retrieval/recovery cho từng canonical pack, failure injection, cross-owner và role-complete accessibility chưa chạy; candidate vẫn `NOT_FROZEN`.

## 4. Freeze rule

Candidate chỉ được chuyển `FROZEN` khi:

1. upstream Phase 20–22 close evidence và editorial sign-off đã có owner/date;
2. toolchain/reproduction rule đã chốt;
3. target DB, fixture prefix, account ownership và cleanup boundary đã được review;
4. full scenario manifest không còn precondition mơ hồ;
5. source/config/content hash và service/browser versions được chụp lại.
