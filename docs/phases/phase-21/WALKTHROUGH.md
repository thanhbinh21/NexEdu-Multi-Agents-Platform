# Phase 21 — Workspace học theo mục tiêu và role shells

**Status:** `IMPLEMENTED — TECHNICAL + AUTHENTICATED LOCAL RUNTIME PASS; PRODUCT_VALIDATION=PENDING`  
**Ngày:** 2026-09-20  
**Scope:** Web client presentation, canonical learner context, role navigation, recovery và safe deep link.

## 1. Kết quả triển khai

Phase 21 đã được triển khai trên flow hiện có, không thay đổi Learning Service policy, scoring/mastery logic hay authorization backend.

| Task | Kết quả |
|---|---|
| P21-01 | Chốt route/state matrix trong walkthrough; dashboard phân biệt course metrics với goal journey. |
| P21-02 | Learner/Creator/Admin mobile shell có `aria-expanded`, `aria-controls`, keyboard close và navigation labels rõ hơn; giữ nguyên route legacy. |
| P21-03 | Learner panel đọc `GoalJourneyDto` làm canonical state, hiển thị đúng status/reason/next action và có retry riêng cho journey/supporting panels. |
| P21-04 | Unit deep link giữ return intent an toàn về dashboard; hiển thị pack/version context và link quay lại mục tiêu. |
| P21-05 | Goal switch và request refresh reset state cũ; late response bị bỏ qua; target thiếu không fallback sang task/review khác; mutation giữ input/idempotency hiện có. |
| P21-06 | Bổ sung focus-visible/keyboard semantics cho mobile overlays và status/error announcements ở các surface đã sửa. Full WCAG/manual matrix vẫn pending. |
| P21-07 | Evidence kỹ thuật và residual owner được ghi ở phần 4–6 của file này. |

## 2. Route/state matrix

| Surface/state | Entry | Canonical action | Recovery |
|---|---|---|---|
| Learner — chưa có goal | `/dashboard` | Chọn goal trong onboarding | Retry dashboard hoặc lưu lại goal sau khi server xác nhận |
| Learner — cần published pack | `/dashboard` | Chọn pack từ `#goal-onboarding` | Không tự học tiếp bằng pack khác; retry journey |
| Learner — `LEARN_UNIT` | Journey panel | Mở đúng `targetId` tại `/learn/unit/[unitId]` | Nếu target thiếu, báo lỗi và tải lại target |
| Learner — knowledge check | Journey panel hoặc unit | Mở đúng assessment target/anchor | Không đổi sang assessment khác nếu target không có |
| Learner — practice/revision | Journey panel | Mở đúng practical task/submission | Không dùng task đang chọn làm fallback khi target server thiếu |
| Learner — retrieval/verification | Journey panel | Mở đúng retrieval item | Retry supporting panel nếu queue lỗi hoặc target chưa có |
| Learner — `WAIT_UNTIL`/`GOAL_ACHIEVED`/`BLOCKED` | Journey panel | Giải thích reason/status, không tạo hành động học giả | Hiển thị trạng thái server và giữ đường retry phù hợp |
| Creator — pending/approved | `/instructor/*` | Giữ shell và route authoring hiện có | Backend vẫn là authority cho eligibility/publish |
| Admin | `/admin/*` | Giữ shell operational hiện có | Direct URL/API authorization không do UI thay thế |

Course count, course progress và course completion hiện nằm trong nhóm `Khóa học đang học`/`Đã hoàn tất`; không còn được đặt nhãn như goal achievement.

## 3. Các thay đổi chính

- [`goal-journey.ts`](../../../apps/web-client/src/lib/goal-journey.ts) gom logic identity của snapshot, safe return path, unit href và status copy.
- [`learning-foundation-panel.tsx`](../../../apps/web-client/src/components/learning/learning-foundation-panel.tsx) tách load journey khỏi các panel phụ, dùng cleanup guard cho request cũ, retry độc lập và canonical target resolution.
- [`goal-onboarding.tsx`](../../../apps/web-client/src/components/learning/goal-onboarding.tsx) bỏ qua response pack/goal đã stale và bảo vệ mutation cạnh tranh bằng request identity.
- [`dashboard/overview/page.tsx`](../../../apps/web-client/src/app/dashboard/overview/page.tsx) thêm retry dashboard, guard response cũ và anchor onboarding.
- [`learn/unit/[unitId]/page.tsx`](../../../apps/web-client/src/app/learn/unit/[unitId]/page.tsx) validate `returnTo`, hiển thị pinned pack/version và quay lại workspace an toàn.
- Dashboard/Creator/Admin navigation bổ sung semantics cho menu mobile và keyboard close.

Không thêm dependency, không sửa schema/migration, không thay đổi API contract `ApiResponse<T>` hay role authorization.

## 4. Verification evidence

Các lệnh đã chạy tuần tự:

| Check | Kết quả |
|---|---|
| `pnpm exec vitest run --config vitest.smoke.config.ts tests/integration/phase21-goal-journey.test.ts` | PASS — safe return intent, traversal rejection và journey context identity |
| `pnpm --filter @lms/types build` | PASS — refresh workspace type exports cần cho web build |
| `pnpm --filter web-client exec tsc --noEmit` | PASS |
| `pnpm --filter web-client lint` | PASS |
| `pnpm --filter web-client build` | PASS — route `/learn/unit/[unitId]` được build thành công |

Web local smoke qua Playwright MCP:

1. Mở `/dashboard` khi chưa đăng nhập → redirect về `/login`.
2. Mở `/learn/unit/unit-1?returnTo=https%3A%2F%2Fevil.example` khi session không hợp lệ → hiển thị `Session expired`, link quay về `/dashboard`, không điều hướng ra host ngoài.
3. Console error count trong smoke: `0`.

Evidence authenticated/responsive mới nhất: [`phase-21-runtime-2026-09-20.md`](../../evidence/phase-21/phase-21-runtime-2026-09-20.md).

Server local và browser tab đã được dừng/đóng sau smoke. Không chạy Learning Service focused test vì slice này không sửa backend mapping/policy.

## 5. Chưa thể claim từ evidence hiện tại

- Authenticated local evidence qua Web → Kong → owner services đã có cho Learner, Creator pending/approved và Admin; evidence chi tiết nằm trong artifact ở trên.
- Chưa chứng minh runtime race giữa hai goal trên fixture thật, mutation offline/double submit, revoked entitlement, withdrawn pack hoặc session re-auth.
- Đã smoke responsive/keyboard ở 320/768/1280 px; zoom 200%, screen reader và automated `@a11y` matrix đầy đủ vẫn chưa claim.
- `PRODUCT_VALIDATION=PENDING`; chưa có formative sessions với learner/Creator/Admin.
- Phase 21 technical/runtime gate đã pass trên local fixture; Phase 20 owner gate và product validation vẫn là dependency/residual riêng, không được gộp thành product acceptance.

## 6. Handoff và residual owner

- Web Client owner: chạy authenticated browser matrix và accessibility checks khi Phase 20 runtime fixture/gateway sẵn sàng.
- Learning Service owner: tiếp tục evidence cho target availability, withdrawal/replacement và producer/runtime correctness; UI không tự sửa các thiếu hụt này.
- Product/Research owner: thực hiện formative validation riêng, không gộp observation này vào engineering pass.

Rollback theo từng surface bằng revert các file Web Client tương ứng; không cần rollback schema, migration hoặc learning evidence.

## 7. Current completion checkpoint — 2026-09-20

- Goal chưa pin pack đã được sửa để mở editor, load published canonical packs và lưu pack qua server authority; regression smoke tăng lên 3 tests.
- `.glass-panel` sidebar positioning conflict đã được tách bằng `glass-shell-panel`; menu dashboard có `Escape` close và state semantics.
- Web typecheck, lint, production build và authenticated Playwright evidence đều pass; lint còn warning cũ nhưng không có error.
- `PRODUCT_VALIDATION=PENDING` vẫn giữ nguyên cho đến khi có formative sessions thực với người dùng.
