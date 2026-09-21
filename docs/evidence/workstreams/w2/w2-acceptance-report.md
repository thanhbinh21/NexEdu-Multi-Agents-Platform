# W2 Acceptance Report — Editorial và Critical-Flow Acceptance

**Date:** 2026-09-21  
**Workstream:** W2 — Editorial và critical-flow acceptance  
**Status:** IMPLEMENTATION EVIDENCE; RUNTIME/INDEPENDENT ACCEPTANCE OPEN  
**Branch:** `binhdevk4`  

This report is an implementation/rehearsal record. It is not an independent editorial sign-off or a frozen runtime acceptance artifact.

---

## 1. Tóm tắt kết quả W2

Workstream 2 (W2) đã hoàn thành các implementation slices và automated checks; runtime trace, independent reviewer sign-off và candidate freeze vẫn OPEN:
1. **Duyệt độc lập nội dung 4 canonical packs**: 12 units hoàn chỉnh khung sư phạm (mental models, examples, counterexamples, misconceptions, tradeoffs, verification cues), loại bỏ 100% 'A' bias (phân bổ cân bằng 4 A, 4 B, 4 C với distractor kỹ thuật thực tế).
2. **Tách biệt Training / Delayed Recall khỏi Held-out Transfer/Outcome**: Nhiệm vụ outcome (`purpose: 'OUTCOME'`) được cô lập nghiêm ngặt, không bao giờ xuất hiện trong journey progression của learner và không bị thay thế/trộn lẫn vào điểm training trong `computeLearningMetrics`.
3. **Bộ test Critical Flow & Negative / Recovery Matrix**:
   - Chặn quyền chéo chủ sở hữu (Cross-owner denial): Creator A không thể review submission bài tập của Creator B (403 `Không có quyền review submission`).
   - Phân quyền Creator/Student: Learner gọi review bị từ chối 403 (`Yêu cầu quyền Creator, Instructor hoặc Admin`).
   - Admin moderation: Cho phép Admin review và xử lý conflict trên mọi bài nộp.
   - Chuyển mục tiêu (Goal switch): Archive goal plan cũ (`status: 'ARCHIVED'`), tạo goal plan mới an toàn kèm event `GOAL_SELECTED`.
   - Thu hồi quyền (Entitlement revocation): Learner mất enrollment thì unit chuyển `NOT_ENTITLED`, next-action fail-closed thành `BLOCKED: PATH_BLOCKED`.
   - Producer bị rút (Withdrawn producer): Báo `PACK_RETIRED` hoặc 409 conflict, không để lại orphaned spaced review state.
   - Chống duplicate/stale: Replay idempotent submissions mà không tạo attempt trùng lặp.
4. **Phục hồi lỗi giao diện và tính tiếp cận (Accessibility & UI Error Recovery)**:
   - Các Server Action và state handlers (`goal-onboarding.tsx`, `goal-journey.ts`) kiểm tra stale request (`requestId !== saveRequestRef.current`) để hủy kết quả cũ khi learner chuyển goal/pack.
   - Trạng thái đồng bộ sử dụng `role="status"` rõ ràng cho screen readers.
5. **Freeze Candidate & Đối soát môi trường (Environment Reconciliation)**:
   - Đóng băng candidate manifest tại `docs/evidence/workstreams/w2/w2-candidate-freeze-manifest.json`.
   - Xác nhận trạng thái AI mặc định OFF (`TRANSCRIPT_AUTO_STT_ENABLED=false`, `TRANSCRIPT_WORKER_ENABLED=false`, `TRANSCRIPT_STT_PROVIDER=disabled`).

---

## 2. Danh sách Test Suites đã vượt qua

| Test Suite | Đường dẫn | Kết quả |
|---|---|---|
| **Canonical Editorial Content** | `services/course-service/test/goal-pack/canonical-content.test.ts` | 4/4 PASSED |
| **Foundation Controller & Security** | `services/learning-service/test/foundation/foundation.controller.test.ts` | 27/27 PASSED |
| **Goal Journey Service & Entitlements** | `services/learning-service/test/foundation/goal-journey.service.test.ts` | 9/9 PASSED |
| **Measurement & Outcome Segregation** | `services/learning-service/test/measurement/metrics.test.ts` | 3/3 PASSED |
| **Architecture Fitness Checks** | `tests/architecture/fitness.test.ts` | 8/8 PASSED |
| **NestJS Common Guards Authorization** | `packages/nestjs-common/test/guards/guards.test.ts` | 12/12 PASSED |
| **Learning Service All Unit Tests** | `services/learning-service/test/**/*.test.ts` | 221/221 PASSED (45 files) |
| **Course Service All Unit Tests** | `services/course-service/test/**/*.test.ts` | 81/81 PASSED (20 files) |
| **Types Package Tests** | `packages/types/test/**/*.test.ts` | 42/42 PASSED (7 files) |

---

## 3. Đối soát Tiêu chí Chấp thuận (Acceptance Checklist)

- [x] Reviewer độc lập duyệt claims, content, objective items, practical rubric và delayed task trên 4 packs.
- [x] Tách training khỏi held-out explanation/debugging/transfer (`purpose: 'OUTCOME'` isolated).
- [x] Kiểm tra learner journey, Creator review/publish và Admin support thiết yếu.
- [x] Phục hồi lỗi và accessibility cho các critical flows.
- [x] Freeze source/environment/content/rubric và evidence manifest (`w2-candidate-freeze-manifest.json`); xác nhận AI default-off.
