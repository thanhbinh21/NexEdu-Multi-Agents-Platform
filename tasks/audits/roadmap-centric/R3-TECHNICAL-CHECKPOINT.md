# R3 — Learner Experience technical checkpoint

2026-10-11. **R3 CLOSED — LEARNER JOURNEY TECHNICAL PASS.** Authority: [Master Plan](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md), [ENV/database audit](../../../docs/development/ENV-DATABASE-AUDIT.md). Development runtime hiện có, Web 3000, Kong và sáu owner services; Course V2 giữ nguyên.

## Behavior đã kiểm chứng

- Shared stable-ID progress giữa roadmaps; local placement skip và private notes không lan context/actor, không giả COMPLETED. Required denominator trung thực khi unresolved choice hoặc chưa đặt mục tiêu.
- Lựa chọn/lưu/bỏ nhánh, chuyển nhánh giữ shared state; draft qua drawer/full Item và login-return giữ đúng Item/view/choices. Core/resources vẫn đọc được khi guest hoặc Learning lỗi.
- Continue và saved cursor độc lập trên Home/dashboard. Dashboard giữ persisted choices, bỏ lịch sử actor cũ ngay khi đổi tài khoản, request bind expected actor và có retry.
- Atomic revision CAS, two-tab 409, network failure/retry và giữ local edits; ownership/input validation và ApiResponse contract được kiểm qua runtime.

## Evidence

- `R3_RUNTIME_TEST=true RUN_SERVICE_SMOKE=true pnpm exec vitest run --config vitest.smoke.config.ts tests/integration/roadmap-learner-runtime.test.ts tests/integration/gateway-smoke.test.ts --maxWorkers=1`: **16/16 PASS**, final sau E2E, 62.52 giây. Sáu `/readyz` 200 sau cleanup/restart.
- Maintained R3 browser scenarios: **6/6 PASS** trên checkout chính: draft navigation, status/skip/notes + accessibility, two-tab CAS/network, login-return/outage, Continue/cursor/denominator, dashboard actor change. Loading-choice/save/clear regression PASS. Evidence từ các lượt chạy có phạm vi khác nhau, không claim một combined run 7/7: lượt cuối chạy ba regressions **3/3 PASS**, 2.1 phút. Lượt trước có timeout loading-choice và một upstream login failure; hai case đã chạy lại PASS sau sửa button text/timeout và kiểm runtime. Không bật retry tự động để che failure.
- Focused contract/state/Learning owner và seed tests **146/146 PASS**; Web `tsc --noEmit`, focused dashboard/journey ESLint PASS. Learning/types build PASS; migration status up-to-date, không apply/reset DB trong lượt tích hợp này.
- Tooling/architecture/ENV **87/87 PASS**; provider/OAuth/storage/Payment/Notification contracts **122/122 PASS**. Compose development/production-example config validation PASS; Cloudinary read-only ping `ok`, Google capability/start 200/302.
- Playwright MCP kiểm trực tiếp guest core/resources, drawer/full-page/login-return, mobile 390px không horizontal overflow. Authenticated flows dùng maintained Playwright tests. Independent reviewer `/root/r3_review` không còn material R3 source findings sau sửa dashboard; review read-only, không tự chạy lại tests.

## ENV và giới hạn

23 root keys loại khỏi active configuration; DB/cache recovery values giữ trong ignored recovery file, `GEMINI_MODEL` chuyển về Learning. Bỏ unused Learning AI endpoint/Web Community-Q&A prefixes, gom duplicate Web config; giữ identities, provider compatibility và safe-off adapters. Không revoke provider keys, không xóa lịch sử/database hoặc broad seed/reset. Chi tiết inventory ở ENV audit.

**HUMAN VALIDATION PENDING:** usefulness, learning effectiveness, reviewer capacity/SLA và WTP. Không claim purchased historical Course delivery (V1 quota/recovery còn outstanding), SMTP delivery, full Google OAuth callback, AI generation hoặc real provider settlement. R7 visual acceptance chưa thực hiện; public catalog vẫn PREVIEW.

**R4 dependency R3 READY; R4 PLANNED, chưa mở.** Không commit, merge hoặc deploy. Historical Course recovery theo dõi riêng; không biến thiếu human participant thành technical blocker R3.
