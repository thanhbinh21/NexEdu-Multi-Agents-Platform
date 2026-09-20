# Phase 23 — Implementation walkthrough

Ngày: 2026-09-20  
Implementation status: `FOUNDATION COMPLETE / PROVIDER EVALUATION DEFERRED`

## Current provider/evaluation update — 2026-09-20

- Key mới đã được xác nhận ở local development; provider call dùng `x-goog-api-key`, không đưa secret vào URL/log.
- Model chạy benchmark: `gemini-3.5-flash`; timeout `30s`; output cap `4000`; feature flag local đang bật để phục vụ evaluation.
- Provider smoke qua `DraftAssistanceService`: thành công với 7 fields và 1 citation; mock Prisma persistence, không ghi DB.
- P23-01 corpus/protocol đã freeze tại [benchmark manifest](../../evidence/phase-23-p23-03-2026-09-20/manifest.json).
- P23-03 đã ghi 32/40 runs: 9 thành công, 23 lỗi do quota/provider; negative suite 8/8 pass. Human review và cost/time evidence chưa có, nên disposition vẫn `DEFER`.
- Tiếp tục bằng `pnpm exec tsx scripts/phase23-benchmark.ts resume` sau khi quota reset; không thay corpus/model/threshold giữa chừng.

## Đã triển khai

### Course Service

- Thêm strict contract tại `src/draft-assistance/draft-assistance.schema.ts`.
- Thêm `DraftAssistanceService` với:
  - feature kill switch mặc định OFF;
  - provider-neutral boundary và Gemini structured-output adapter;
  - source ID/hash derive từ URI, version, locator;
  - source bundle phải khớp source reference của unit;
  - output allowlist bảy content fields;
  - kiểm tra owner, DRAFT status và `updatedAt` trước generation/apply;
  - timeout, rate-limit, invalid/refusal/manual fallback;
  - idempotency theo request ID;
  - apply transaction có optimistic revision check;
  - reject proposal không làm thay đổi draft.
- Thêm API:

  - `GET /course/api/creator/draft-assistance/config`
  - `POST /course/api/creator/goal-pack-versions/:versionId/units/:unitId/draft-assistance`
  - `GET /course/api/creator/draft-assistance/:proposalId`
  - `POST /course/api/creator/draft-assistance/:proposalId/apply`
  - `POST /course/api/creator/draft-assistance/:proposalId/reject`

### Persistence

- Thêm model `DraftAssistanceProposal` tách khỏi authored `LearningUnit`.
- Thêm migration `20260920150000_phase23_draft_assistance`.
- Migration chưa apply vào DB hiện tại vì `services/course-service/.env` trỏ tới Neon remote, không phải disposable local database.

### Creator UI

- Thêm Draft Assistance panel trong goal-pack editor.
- Creator chọn unit, claim, learner level, outline và dán source excerpt đã review.
- Proposal hiển thị metadata/citation và cho phép chỉnh sửa trước `Apply to DRAFT` hoặc `Reject`.
- UI luôn giữ `Publish` riêng và tiếp tục yêu cầu Phase 22 preflight.
- Khi config OFF, UI hiển thị manual fallback và không gọi provider.

## Safety boundary

- Không sinh hoặc sửa requirement, target claim, assessment answer key, rubric binding, prerequisite, entitlement, producer identity hay publish command.
- Không browser-call provider trực tiếp.
- Không lưu raw excerpt/model payload trong proposal; chỉ lưu metadata/hash và normalized fields.
- Không dùng lại `GEMINI_API_KEY` của transcript/STT; draft assistance dùng `DRAFT_ASSISTANCE_GEMINI_API_KEY` riêng.
- Không bật provider trong development khi chưa freeze reviewer, corpus, quota, cost cap, retention và data policy.

## Verification

Đã chạy:

- Course Service draft-assistance tests: `2 files, 7 tests passed`.
- `pnpm --filter @lms/course-service build`: passed.
- `pnpm --filter web-client build`: passed.
- Prisma Client generate: passed.

Không chạy migration vì DB target hiện tại là Neon remote và chưa được xác nhận là disposable. Không gọi provider thật vì feature flag vẫn OFF và credential Phase 23 chưa được cung cấp.

## Disposition / handoff

Implementation foundation đã hoàn tất. Feasibility disposition vẫn là `DEFER`, không phải `PROMOTE_LIMITED`, cho đến khi P23-03 có development/held-out corpus, human review, negative suite, cost/latency evidence và các promotion threshold trong [PROTOCOL.md](./PROTOCOL.md).

Manual Phase 22 → Phase 24 vẫn là đường production được hỗ trợ.
