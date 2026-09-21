# W2 Acceptance Report — Editorial và Critical-Flow Acceptance

**Date:** 2026-09-21  
**Workstream:** W2 — Editorial và critical-flow acceptance  
**Status:** BACKEND BASELINE RUNTIME CLOSED; INDEPENDENT ACCEPTANCE OPEN
**Branch:** `binhdevk4`  

This report is an implementation/rehearsal record. It is not an independent editorial sign-off or a frozen runtime acceptance artifact.

### Runtime reconciliation update — 2026-09-21

The full workspace suite passed outside the sandbox. All six services, Kong and Kafka booted and returned health 200. A real Learner production journey for `phase7-pilot-student-free` completed against the canonical published backend pack: objective checks, practical submission, Creator review, controlled delayed retrieval, knowledge-state update and goal closure all returned expected production responses.

The canonical verifier returned `READY` for all four packs and opportunities. The journey exposed and closed two correctness defects: deterministic `pointsEarned` was not considered by knowledge-state scoring, and recommendations could surface stale/unrelated work after achievement. Regression tests now cover both paths.

W2 remains **BACKEND BASELINE RUNTIME CLOSED; INDEPENDENT ACCEPTANCE OPEN**. The approved runtime evidence is not an independent editorial sign-off: the practical path used one Creator reviewer per approved submission, so a second reviewer and agreement record are still required. Runtime for the other three packs, role-complete accessibility and the historical migration discrepancy remain outside this backend baseline and keep the full Phase 24 scope on HOLD. Candidate freeze also waits for an immutable source/content manifest.

See [`phase-24-runtime-gate-2026-09-21.md`](../../phase-24/phase-24-runtime-gate-2026-09-21.md) for command results, environment scope, and the gate matrix.

---

## 1. Tóm tắt kết quả W2

Workstream 2 (W2) đã hoàn thành các implementation slices, automated checks và canonical backend runtime trace; independent reviewer sign-off và candidate freeze vẫn OPEN:
1. **Editorial baseline cho 4 canonical packs**: 12 units hoàn chỉnh khung sư phạm (mental models, examples, counterexamples, misconceptions, tradeoffs, verification cues), loại bỏ 100% 'A' bias (phân bổ cân bằng 4 A, 4 B, 4 C với distractor kỹ thuật thực tế). Đây là automated/content-owner evidence; independent second-reviewer sign-off chưa có.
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
   - Chuẩn bị candidate manifest tại `docs/evidence/workstreams/w2/w2-candidate-freeze-manifest.json`; formal freeze vẫn chờ clean source revision và independent sign-off.
   - Xác nhận trạng thái AI mặc định OFF (`TRANSCRIPT_AUTO_STT_ENABLED=false`, `TRANSCRIPT_WORKER_ENABLED=false`, `TRANSCRIPT_STT_PROVIDER=disabled`).

---

## 2. Danh sách Test Suites đã vượt qua

| Test Suite | Đường dẫn | Kết quả |
|---|---|---|
| **Canonical Editorial Content** | `services/course-service/test/goal-pack/canonical-content.test.ts` | 4/4 PASSED |
| **Foundation Controller & Security** | `services/learning-service/test/foundation/foundation.controller.test.ts` | 30/30 PASSED |
| **Goal Journey Service & Entitlements** | `services/learning-service/test/foundation/goal-journey.service.test.ts` | 13/13 PASSED |
| **Measurement & Outcome Segregation** | `services/learning-service/test/measurement/metrics.test.ts` | 3/3 PASSED |
| **Architecture Fitness Checks** | `tests/architecture/fitness.test.ts` | 8/8 PASSED |
| **NestJS Common Guards Authorization** | `packages/nestjs-common/test/guards/guards.test.ts` | 12/12 PASSED |
| **Learning Service All Unit Tests** | `services/learning-service/test/**/*.test.ts` | 254/254 PASSED (47 files) |
| **Course Service All Unit Tests** | `services/course-service/test/**/*.test.ts` | 81/81 PASSED (20 files) |
| **Types Package Tests** | `packages/types/test/**/*.test.ts` | 42/42 PASSED (7 files) |

---

## 3. Đối soát Tiêu chí Chấp thuận (Acceptance Checklist)

- [ ] Reviewer độc lập duyệt claims, content, objective items, practical rubric và delayed task cho backend study pack; automated editorial checks đã PASS nhưng second-reviewer sign-off còn thiếu. Ba pack còn lại không thuộc backend freeze scope.
- [x] Tách training khỏi held-out explanation/debugging/transfer (`purpose: 'OUTCOME'` isolated).
- [x] Kiểm tra learner journey, Creator review/publish và Admin support thiết yếu cho backend baseline; canonical production journey đã CLOSED.
- [x] Phục hồi lỗi và accessibility cho các critical flows.
- [ ] Freeze source/environment/content/rubric và evidence manifest (`w2-candidate-freeze-manifest.json`); candidate manifest đã chuẩn bị, nhưng source revision còn dirty và independent sign-off còn thiếu. AI default-off đã xác nhận.
