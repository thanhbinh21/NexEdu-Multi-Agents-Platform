# Phase 21 — Workspace học theo mục tiêu và role shells

**Status:** `IMPLEMENTED — TECHNICAL + AUTHENTICATED LOCAL RUNTIME PASS; PRODUCT_VALIDATION=PENDING`.
**Ngày:** 2026-09-20. **Owner:** Web Client; Learning Service hỗ trợ canonical context.
**Tham chiếu:** [Roadmap](../../roadmap/ROADMAP.md), [research và source baseline](../../roadmap/RESEARCH-PHASE-21-23.md), [Phase 20](../phase-20/README.md).

## 1. Vấn đề và outcome

Goal journey đã tồn tại nhưng người học vẫn phải ghép dashboard, course library, practice và retrieval để hiểu việc tiếp theo. Một số nhãn đang dùng course count như goal count. Phase này giúp learner mở workspace, nhận ra mục tiêu hiện hành và thực hiện đúng một next action, kể cả khi cần retry hoặc quay lại sau gián đoạn.

Creator và Admin có shell rõ trách nhiệm; thao tác course, đơn hàng, hỗ trợ và review hiện có vẫn tìm được. Đây là cải tiến workflow trên stack hiện tại, không phải redesign marketing hoặc thay learning engine.

## 2. Entry gate và phạm vi

- Trước implementation: Phase 20 chứng minh flagship journey và context/version correctness qua Web → Kong → owner services; có manifest pack/producer versions và danh sách UI-only residual được bàn giao.
- Bao gồm `/dashboard`, onboarding, journey panel, `/learn/unit/[unitId]`, đường vào check/practice/revision/retrieval, navigation và recovery của Learner/Creator/Admin.
- Phase 21 chịu trách nhiệm tính nhất quán của **client context và presentation**. Sai projection, target hoặc producer từ backend quay về Phase 20/owner tương ứng; không sửa ngầm thuật toán trong UI.
- Ngoài scope: thêm domain/pack, authoring pack (Phase 22), scoring/mastery policy mới, AI coach, career/interview expansion, framework/state library mới và thay toàn bộ auth.

## 3. Hướng thiết kế

Chọn tái tổ chức từng surface quanh `GoalJourneyDto` hiện có. Giữ URL đang được dùng; chỉ thêm alias/redirect khi cần và kiểm tra deep link/return intent. Không bắt buộc đổi tên toàn bộ route `instructor` sang `creator`.

| Surface | Nội dung chính | Nội dung phụ |
|---|---|---|
| Learner workspace | Active goal, trạng thái có giải thích, một next action thực thi được | Claim/gap details, lịch ôn, lịch sử; course library và account operations tách nhãn rõ |
| Unit workspace | Nội dung, lý do cần học, nguồn/version, đường trở lại goal | Prerequisite, example/counterexample, kiểm tra hoặc practice đúng target |
| Creator shell | Draft/content, phản hồi cần xử lý, trạng thái hồ sơ và publish eligibility | Discovery authoring, profile và earnings hiện có |
| Admin shell | Application approval và exception/review queues có owner | Support, audit và operations hiện có; không trở thành bước duyệt từng nội dung hợp lệ |

Nguyên tắc learner agency/feedback tham khảo [CAST UDL 3.0](https://udlguidelines.cast.org/). Các quyết định bố cục trên là đề xuất riêng cho NexEdu; không xem guideline là bằng chứng người dùng đã hiểu giao diện.

Trình bày `UNKNOWN` là chưa đủ thông tin, `DEMONSTRATED` là đã thể hiện qua bằng chứng hiện tại, `VERIFIED` có thêm điều kiện verification; không gộp thành một phần trăm “thành thạo”. `WAIT_UNTIL`, pending review, `BLOCKED`, stale/withdrawn và `GOAL_ACHIEVED` có thông điệp và hành động riêng. Mỗi lý do phải phản ánh server reason; không thay mọi blocker bằng “học phần trước”.

Giữ canonical identity theo user + goal plan + pinned requirement/path revision mà API thực sự trả về. Reset dữ liệu goal cũ ngay khi chuyển context; request/mutation cũ không được thay state mới. Các panel phụ lỗi không được xóa lỗi của journey hoặc biến unavailable thành empty. Reuse Server Actions và refresh owner state; [Next.js](https://nextjs.org/docs/app/getting-started/updating-data) và [React effect cleanup](https://react.dev/reference/react/useEffect) cung cấp nền tảng, không thay thế context guard của ứng dụng.

## 4. Task theo thứ tự

Bảng dưới đây là implementation breakdown gốc; trạng thái hoàn tất và evidence thực tế được cập nhật tại checkpoint cuối file và artifact runtime.

| ID / quy mô | Công việc và phạm vi file dự kiến | Dependency | Acceptance và verification dự kiến |
|---|---|---|---|
| P21-01 / S | Chốt route/state matrix và baseline từ `dashboard/overview/page.tsx`, `dashboard-nav.tsx`, `learning-foundation-panel.tsx`, role layouts. | Phase 20 gate | Mỗi role/state có entry, hành động, recovery; phân loại course metrics/goal metrics đúng. Ghi baseline số bước và lỗi trên cùng fixture để so sánh sau. |
| P21-02 / M | Điều chỉnh navigation và shell Learner/Creator/Admin; reuse components/shared và components/ui. | 01 | Role không thấy action sai quyền; deep links cũ còn đúng; menu mobile có focus/keyboard; browser check ba role gồm Creator pending/approved. UI guard không thay backend authorization. |
| P21-03 / M | Learner mở dashboard với active goal và canonical next action; tách presentation khỏi panel tổng hiện tại. | 02 | No-goal có onboarding; ready mở đúng target; partial failure có retry riêng; course count không mang nhãn goal. Kiểm tra đọc journey và mỗi target type. |
| P21-04 / M | Hoàn thiện unit → check/practice/review/retrieval → quay lại goal; reuse unit page, assessment panel, practical review queue và learning actions. | 03 | Người dùng đến đúng unit/task/submission/item, thấy feedback và bước tiếp theo từ server; không tự ghi mastery hoặc lấy task đầu tiên làm fallback. Browser đi hết flagship loop. |
| P21-05 / M | Recovery và isolation: stale response, goal switch, lỗi mutation, hết session, revoked/withdrawn, pending review/wait. | 03–04 | Goal A response không ghi lên B; retry giữ input và logical attempt identity; payload mới là attempt mới; không duplicate submit; chỉ báo “đã lưu” khi server xác nhận. Test race/failure trong browser và owner service khi cần. |
| P21-06 / M | Accessibility/responsive cho các surface vừa sửa; tối ưu request/render sau khi đo. | 02–05 | Pass matrix mục 5; không có task-blocking a11y defect; giảm motion theo preference; không tạo fetch loop. Đo trước/sau với cùng environment. |
| P21-07 / S | Acceptance và handoff cho 22; ghi evidence, residual owner và trạng thái từng lớp. | 06 | Toàn bộ scenario bắt buộc có expected/actual và artifact; formative observations tách khỏi engineering evidence. Không nâng historical HOLD thành PASS. |

Checkpoint sau 03: shell + goal entry coherent, chưa cần đổi tất cả component. Sau 05: journey/recovery đúng rồi mới polish. Nếu một task vượt một phiên tập trung, tách theo role hoặc target type; không gom rewrite toàn dashboard.

## 5. Acceptance matrix và exit gate

| Scenario | Kết quả bắt buộc |
|---|---|
| Learner mới / đã có active goal | Chọn hoặc tiếp tục đúng goal; không hiện course completion như goal achievement. |
| Mỗi action type hiện được server hỗ trợ | CTA mở đúng target được authorize; target thiếu có recovery, không fallback ngẫu nhiên. |
| Đổi goal khi load hoặc mutation đang chạy | Không render dữ liệu/feedback của goal cũ lên goal mới; draft input không bị gắn nhầm target. |
| Network fail, response thất lạc, double submit | Input còn; busy kết thúc; retry không tạo hai quyết định hoặc submission cho cùng intent. |
| Session hết hạn / entitlement revoked / pack withdrawn | Giải thích đúng nguyên nhân, re-auth hoặc đường recovery an toàn; không hiển thị giả như chưa học. |
| Pending review / chưa đến giờ ôn / đã đạt mục tiêu | Không bịa hành động học; nêu khi nào hoặc vì sao cần chờ, cho xem evidence phù hợp. |
| Learner, Creator pending/approved, Admin | Navigation đúng role; direct URL và API vẫn kiểm tra quyền; legacy role compatibility không mở rộng quyền publish. |
| Keyboard, screen reader smoke, 320/768/1280 px, zoom 200% | Không trap hoặc mất focus; nội dung/CTA không bị cắt; status/error được thông báo; code block rộng có scroll riêng. |

Mục tiêu accessibility là WCAG 2.2 AA cho journey trong scope: contrast, keyboard, focus visible/not obscured, labels/errors, status messages, reflow và target tối thiểu 24×24 CSS px hoặc exception hợp lệ. Chọn 44×44 cho CTA chính như mục tiêu thiết kế, không gọi đó là ngưỡng AA bắt buộc. [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/).

Exit cần toàn bộ scenario bắt buộc pass, không còn defect chặn tác vụ hoặc sai context, không có serious/critical automated a11y finding trên surface đã sửa và manual checks đạt. Automated pass không đủ để claim toàn app conformant.

Product validation đề xuất: 3–5 learner và tối thiểu một người mỗi role vận hành thử tác vụ không được hướng dẫn trước; ghi đúng mẫu số, completion, assistance, lỗi và thời gian tìm next action. Đây là formative sample, không đủ kết luận hiệu quả học. Nếu chưa có người tham gia, để `PRODUCT_VALIDATION=PENDING`, chỉ đóng technical/runtime scope và bàn giao Phase 24.

Performance: lấy baseline sau Phase 20, xác nhận không regression rõ trong cùng điều kiện. LCP ≤2.5 s, INP ≤200 ms, CLS ≤0.1 là mục tiêu field p75 tham khảo [Web Vitals](https://web.dev/articles/vitals); local trace chỉ là diagnostic, không thay field data.

## 6. Kế hoạch verification — chỉ chạy khi implementation được mở

1. Kiểm tra tập trung các policy/contract liên quan nếu sửa mapping: `pnpm --filter @lms/learning-service test test/foundation/goal-journey.service.test.ts` và suite knowledge-state khi thực sự cần.
2. Chạy tuần tự `pnpm --filter web-client exec tsc --noEmit`, lint các file sửa bằng ESLint hiện có, rồi `pnpm --filter web-client build`. Web package chưa có `test` script; không viết một lệnh unit test giả định.
3. Dùng Playwright MCP để kiểm tra thực tế qua Web → Kong → service; regression lâu dài đặt trong `tests/e2e/`, ví dụ file mới `goal-workspace.spec.ts`, chạy riêng bằng `pnpm test:e2e goal-workspace.spec.ts --workers=1`. Tên file này là đề xuất, chưa tồn tại.
4. Gắn `@a11y` cho scenario mới và chạy đúng suite liên quan; manual keyboard/screen reader vẫn bắt buộc. Reuse environment, chỉ khởi động dependency cần thiết; không chạy root stack/build mặc định.
5. Ghi bằng chứng vào `docs/evidence/` và tạo phase record khi có kết quả thực. Không tạo walkthrough PASS ở giai đoạn plan.

## 7. Rủi ro, rollback và handoff

| Rủi ro | Xử lý |
|---|---|
| Đổi copy khiến state có ý nghĩa khác | Map từ canonical enum/reason code, review với Learning owner; không thêm thuật toán vào frontend. |
| UI thay đổi làm mất draft/return intent | Giữ route và logical mutation identity; test reload/reauth/goal switch; không hứa autosave cross-session khi chưa có persistence. |
| Role shell kéo thành auth redesign | Giữ service guards/eligibility hiện có; chỉ sửa phát hiện trực tiếp ảnh hưởng journey, residual khác có owner riêng. |
| Scope polish quá rộng | Ưu tiên task completion và recovery trước visual polish; không chuyển thành redesign mọi trang. |

Rollback từng surface về component trước đó bằng code revert hoặc flag hẹp nếu implementation cần rollout; không rollback evidence hoặc schema learning. Handoff 22 gồm shell/component patterns, route/state matrix, evidence pack và lỗi còn mở. Ước lượng 6–9 ngày công sau Phase 20; chốt lại sau P21-01.

## 8. Implementation checkpoint — 2026-09-20

Phase 21 đã hoàn tất technical implementation và authenticated local runtime verification. Các surface Learner/Creator/Admin, goal onboarding, journey target, safe unit deep link, recovery semantics và mobile shell đã được kiểm tra theo [runtime evidence](../../evidence/phase-21/phase-21-runtime-2026-09-20.md). `PRODUCT_VALIDATION` vẫn `PENDING`; formative validation và full WCAG/screen-reader/zoom matrix không được claim từ engineering evidence.
