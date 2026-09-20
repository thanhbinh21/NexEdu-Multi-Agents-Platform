# Phase 21 — Runtime evidence (2026-09-20)

## Phạm vi

Đây là evidence engineering trên local development environment, chạy qua Web client → Kong → owner services. Không dùng production data và không ghi secret vào artifact.

## Authenticated role matrix

| Role / fixture | Runtime evidence | Kết quả |
|---|---|---|
| Learner `phase7-student-free@example.test` | `/login` → `/dashboard`; goal `FOUNDATION` chưa pin pack mở được editor; danh sách trả về 3 canonical published packs; chọn pack SQL và lưu qua Server Action; journey đổi khỏi `NEEDS_PUBLISHED_PACK` sang action server trả về (`RETRIEVAL_DUE`, CTA `Mở ôn tập`). | PASS |
| Creator approved `phase7-instructor@example.test` | `/login` → `/instructor`; shell hiển thị `Creator Studio`, authoring navigation và CTA tạo course. | PASS |
| Creator pending `phase21-pending-20260920@example.test` | Đăng ký disposable local account → `/studio`; direct `/instructor` vẫn mở draft-capable Creator shell. Publish eligibility tiếp tục do backend quyết định, không do UI guard. | PASS |
| Admin `phase7-admin@example.test` | `/login` → `/admin`; shell hiển thị `Điều hướng quản trị`, application/content/support/operations navigation. | PASS |

Mật khẩu fixture không được ghi trong file này. Disposable pending account được giữ trong local DB để có thể tái sử dụng cho evidence; không phải production account.

## Responsive và keyboard smoke

- 320px: learner sidebar là fixed drawer, `main` bắt đầu tại x=0 và chiếm toàn bộ content width (`clientWidth=305` do scrollbar); không còn layout bị đẩy sang x≈304 khi drawer đóng.
- 768px và 1280px: sidebar chuyển sang sticky layout, main có width hợp lệ lần lượt khoảng 449px và 961px.
- Mobile dashboard menu: `aria-expanded` phản ánh trạng thái, `aria-controls="dashboard-navigation"` trỏ đúng sidebar, Tab tới toggle button và `Escape` đóng menu về `aria-expanded=false`.
- Stable authenticated smoke không ghi nhận console application error. Một số HMR WebSocket error xuất hiện khi đổi dev bundler/restart server trong lúc kiểm tra; đây là nhiễu tooling, không phải lỗi request/runtime của app.

## Automated/static gates

| Check | Result |
|---|---|
| `pnpm exec vitest run --config vitest.smoke.config.ts tests/integration/phase21-goal-journey.test.ts` | PASS — 3 tests |
| `pnpm --filter web-client exec tsc --noEmit` | PASS |
| `pnpm --filter web-client lint` | PASS — 0 error; 226 existing warnings |
| `pnpm --filter web-client build` | PASS |
| `git diff --check` | PASS — chỉ có cảnh báo line-ending của worktree |

## Fixes hoàn tất trong lượt này

1. Goal đã lưu nhưng chưa có `packVersionId` không còn bị thu gọn thành summary; learner có thể pin published pack từ `#goal-onboarding`.
2. `packVersionId` từ current goal plan được giữ trong client selection để compact/editor state phản ánh đúng server.
3. `.glass-panel` không còn ghi đè positioning của role shell sidebar nhờ `glass-shell-panel` responsive rule.
4. Learner dashboard mobile menu đóng được bằng `Escape` ngay cả khi focus vẫn ở toggle button.

## Residuals

- `PRODUCT_VALIDATION=PENDING`: chưa có formative sessions với learner, Creator và Admin.
- Chưa claim full WCAG 2.2 AA, screen-reader pass, zoom 200% hoặc automated `@a11y` matrix cho toàn bộ role shells.
- Redis local không chạy; Auth/Course/Learning services fallback không cache. Kafka có warning topic creation trong local infra; không chặn các flow đã kiểm tra.
