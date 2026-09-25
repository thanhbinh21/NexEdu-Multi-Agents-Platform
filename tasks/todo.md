# Todo — NexEdu Product Foundation Audit T2–T7

_T1 đã hoàn thành. File này track T2–T7._

## Phase T2: Creator Trust + Publish Quality Gate

### T2.1 — Creator credibility projection: thêm evidenceType label

- [x] `services/auth-service/src/internal/internal.service.ts`: thêm `evidenceType` vào mỗi proofOfWork item trong projection
- [x] Phân biệt: `SELF_REPORTED` (expertise/years/currentJob/bio), `PROOF_LINK` (github/linkedin/website/youtube), `REVIEWED` (approval context)

### T2.2 — Instructor profile UI: hiển thị label nguồn

- [x] `apps/web-client/src/app/instructors/[slug]/page.tsx`: thêm badge/label bên cạnh proof links và khai báo chuyên môn
- [x] Label: "Tự khai báo" cho expertise/years/bio; "Liên kết tự cung cấp" cho proof links; "Hồ sơ đã được xem xét" thay "đã được duyệt"

### T2.3 — Publish guard: chặn ARTICLE lesson rỗng

- [x] `services/course-service/src/course/course.controller.ts` `validateCourseBeforePublish`: thêm query lấy lesson content; chặn nếu ARTICLE lesson có `videoUrl=null` và `content` null/rỗng

### T2.4 — Build check

- [x] `pnpm --filter @lms/auth-service build` passes
- [x] `pnpm --filter course-service build` passes
- [x] `pnpm --filter web-client build` passes

---

## Phase T3: Semantic Coverage Verify (đọc source, ghi kết quả)

### T3.1 — Verify completion evaluator

- [x] Đọc `services/learning-service/src/learning/completion-evaluator.ts`
- [x] Xác nhận không suy mastery từ watch evidence đơn thuần
- [x] **Kết quả**: Clean. Completion chỉ dùng `completedLessonKeys` + `passedAssessmentKeys`.

### T3.2 — Verify knowledge state separation

- [x] Đọc `services/learning-service/src/foundation/knowledge-state.service.ts`
- [x] Xác nhận UNKNOWN/INSUFFICIENT/DEMONSTRATED/VERIFIED phân biệt rõ
- [x] **Kết quả**: Clean. States phân biệt đúng; self-report không dùng làm primary evidence.

---

## Phase T4: Discovery + Commercial Decision

### T4.1 — Pack detail: auth-aware API call

- [x] `apps/web-client/src/app/learning-packs/[packKey]/page.tsx`: thử `getGoalLearningPackAction` (authenticated) trước; nếu fail/401 fallback về `getPublicGoalLearningPackAction`

### T4.2 — Pack unit: gated badge cho course-linked units

- [x] `apps/web-client/src/app/learning-packs/[packKey]/page.tsx`: unit có `courseId` → hiển thị badge "Cần ghi danh khóa học" và disable link; unit không có `courseId` → link bình thường

### T4.3 — Course card: thêm first outcome

- [x] `apps/web-client/src/components/shared/public-course-card.tsx`: thêm `firstOutcome?: string | null` vào interface; hiển thị dưới description nếu có

### T4.4 — Payment UI: polling enrollment status

- [x] `apps/web-client/src/app/courses/[slug]/enroll-button.tsx`: poll `getCourseProgressAction` mỗi 5s sau khi QR hiển thị; khi enrollment active (success), show "Đã ghi danh" + "Bắt đầu học ngay"; timeout 2 phút

### T4.5 — Build check

- [x] `pnpm --filter web-client build` passes

---

## Phase T5: Recommendation Scope Fix

### T5.1 — nextRecommendation: RESUME_UNIT chỉ add khi enrollment phục vụ goal

- [x] `services/learning-service/src/foundation/foundation.controller.ts` `nextRecommendation`: filter `RESUME_UNIT` — resolve course IDs from pinned published pack/path scope; chỉ add khi `activeEnrollment.courseId` nằm trong goalCourseIds; thiếu scope hoặc fetch lỗi thì fail-closed, không add recommendation

### T5.2 — Build check

- [x] `pnpm --filter learning-service build` passes

---

## Phase T6: Completion Summary Display

### T6.1 — Course detail: hiển thị completionSummary từ promise

- [x] **Verify**: `completionSummary` đã hiển thị tại line 143 `apps/web-client/src/app/courses/[slug]/page.tsx`. Không cần code change.

---

## Phase T7: AI Non-authority Verify

### T7.1 — Verify draft-assistance service

- [x] Đọc `services/course-service/src/draft-assistance/draft-assistance.service.ts`
- [x] **Kết quả**: Clean. `createProposal` → `status: 'PROPOSED'` (không authoritative). `applyProposal` chỉ update 7 content fields (summary/mentalModel/examples/counterexamples/misconceptions/tradeoffs/verificationCues). Không thao tác publish, entitlement, mastery, completion. Prompt (line 114-115) explicitly cấm: "Never invent... permissions, assessment keys, or publish commands."

---

## Checkpoint Final

- [x] `pnpm --filter @lms/auth-service build` passes
- [x] `pnpm --filter course-service build` passes
- [x] `pnpm --filter learning-service build` passes
- [x] `pnpm --filter web-client build` passes

---

## Ghi chú

- Không commit tự động
- Không install package mới
- Không run migration
