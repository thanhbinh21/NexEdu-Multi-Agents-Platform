# Implementation Plan: Product Foundation Audit — T2–T7

_Ngày: 25/09/2026. T1 đã hoàn thành; T2–T7 đã implement/verify theo checkpoint._

## Tổng quan

Implement toàn bộ checklist T2–T7 từ audit plan bằng cách hoàn thiện và nối capability đã có, không xây subsystem mới.

## Architecture Decisions

1. **T2 Creator Trust**: Không thêm schema/model. Thêm label nguồn (`SELF_REPORTED`, `PROOF_LINK`) vào projection hiện có (`internal.service.ts`) và cập nhật UI. Không đổi API contract hiện có.
2. **T2 Publish Quality Gate (F3)**: Thêm guard vào `validateCourseBeforePublish`: chặn ARTICLE lesson có content rỗng; không áp quota lesson/phút.
3. **T3 Semantic Coverage**: Không bắt buộc Course thường phải có claim-level mapping (Goal Pack là optional layer). Chỉ cần: outcome text không rỗng/placeholder (đã có validator), không suy mastery từ thiếu pack.
4. **T4 Discovery**: (a) Pack detail page: nếu logged-in, dùng authenticated endpoint để lấy Pack (hiện dùng public action cả khi đăng nhập). (b) Unit list: hiển thị `courseId`-gated badge thay vì link có thể thất bại. (c) Course card: thêm một outcome (nếu có) vào card description area.
5. **T4 Payment status**: Thêm polling sau khi QR hiển thị để detect khi enrollment active.
6. **T5 Recommendation scope**: Fix `nextRecommendation` endpoint: `RESUME_UNIT` candidate chỉ thêm khi enrollment khớp course thuộc pinned published pack/path của goal hiện tại. Nếu thiếu goal scope hoặc fetch lỗi thì fail-closed, không tạo recommendation; không có goalPlan thì không vào nhánh recommendation có scope.
7. **T6 Completion display**: Đã sửa ở T1 (Slice 5). Thêm: `completionPolicy.completionSummary` phải hiển thị trên detail page để Learner biết điều kiện hoàn thành thực.
8. **T7 AI non-authority**: Verify `draft-assistance.service.ts` không ghi authoritative status. Chỉ đọc, không cần code change nếu đã đúng.

## Dependency

```
T2a (Creator Trust labels) → T4 (Discovery credibility section)
T2b (Publish guard F3)     → không phụ thuộc T2a
T3 (Semantic)              → đọc audit source only; không cần code change
T4 (Discovery + Payment)   → T2a done
T5 (Recommendation scope)  → T4 done
T6 (Completion display)    → T1 done (đã có completionDecision)
T7 (AI verify)             → đọc source only
```

## Task List

### Phase T2: Creator Trust + Course Quality Gate

- [x] **T2.1** — Thêm `evidenceType` label vào credibility projection (`internal.service.ts`)
- [x] **T2.2** — Cập nhật UI instructor profile: thêm label nguồn bên cạnh mỗi loại evidence
- [x] **T2.3** — Publish guard: chặn ARTICLE lesson content rỗng trong `validateCourseBeforePublish`
- [x] **T2.4** — Build check: `pnpm --filter course-service build`, `pnpm --filter web-client build`

### Checkpoint T2
- [x] `pnpm --filter course-service build` passes
- [x] `pnpm --filter web-client build` passes

### Phase T3: Semantic Coverage Verify

- [x] **T3.1** — Đọc `completion-evaluator.ts`: xác nhận không suy mastery từ lesson watch evidence
- [x] **T3.2** — Đọc `knowledge-state.service.ts`: xác nhận UNKNOWN/INSUFFICIENT/DEMONSTRATED separation
- [x] **T3.3** — Ghi kết quả verify vào doc; KHÔNG thay đổi code nếu đã đúng

### Phase T4: Discovery + Commercial Decision

- [x] **T4.1** — Pack detail page: detect auth state, gọi authenticated pack API khi đã login
- [x] **T4.2** — Pack unit list: hiển thị badge "Cần ghi danh khóa học" cho unit có `courseId`; không dùng link `/learn/unit/` cho unit bị gated
- [x] **T4.3** — Course card: thêm first outcome (nếu `promise.outcomes` có) vào card
- [x] **T4.4** — Payment UI: thêm polling (mỗi 5s, tối đa 2 phút) sau khi QR hiển thị; khi enrollment active, redirect hoặc hiển thị trạng thái "Đã có quyền học"
- [x] **T4.5** — Build check: `pnpm --filter web-client build`

### Checkpoint T4
- [x] `pnpm --filter web-client build` passes

### Phase T5: Recommendation Scope Fix

- [x] **T5.1** — `foundation.controller.ts` `nextRecommendation`: `RESUME_UNIT` candidate chỉ add khi `activeEnrollment.courseId` khớp course thuộc pinned published pack/path; thiếu scope hoặc fetch lỗi thì fail-closed
- [x] **T5.2** — Build check: `pnpm --filter learning-service build`

### Checkpoint T5
- [x] `pnpm --filter learning-service build` passes

### Phase T6: Completion Display + Summary

- [x] **T6.1** — Course detail page: hiển thị `promise.completionSummary` nếu có (đã có trong CourseVersion data)
- [x] **T6.2** — Build check: `pnpm --filter web-client build`

### Phase T7: AI Non-authority Verify

- [x] **T7.1** — Đọc `draft-assistance.service.ts`: xác nhận proposal status không tự thành authoritative
- [x] **T7.2** — Ghi kết quả vào doc

### Checkpoint Final
- [x] `pnpm --filter course-service build` passes
- [x] `pnpm --filter learning-service build` passes
- [x] `pnpm --filter web-client build` passes
- [x] `pnpm --filter learning-service test` — 48 files, 258 tests passed
- [x] `pnpm --filter @lms/types test` — 7 files, 43 tests passed

### Verification gaps
- [ ] Full monorepo `pnpm test` chưa chạy
- [ ] Browser/runtime E2E chưa chạy
- [ ] `pnpm --filter web-client lint` đã chạy; có warnings, không ghi nhận error trong output`.

## Risks

| Risk | Impact | Mitigation |
|------|--------|------------|
| Publish guard (T2.3) breaks existing published courses | Low — guard chỉ apply tại publish time, không retrofit retroactive | Chỉ block ARTICLE khi `content` null/rỗng; existing published versions không bị ảnh hưởng |
| Pack detail auth detection cần server-side check | Medium — 'use client' page hiện tại | Dùng `authAction` server call để check; nếu fail, fallback public endpoint |
| Recommendation scope change breaks existing flow | Low — chỉ thêm filter; nếu không có goalPlan, RESUME_UNIT vẫn giữ | Chỉ filter khi `plan` tồn tại |

## Open Questions

- T4.4 payment polling: dùng `getCourseProgressAction` (đã có) để check enrollment state. Nếu success và code=200, enrollment active → stop polling.
- T2.1 schema không cần thay đổi: `InstructorRequest` đã lưu `github`, `linkedin`, `website`, `youtube` và `expertise`, `experienceYears`. Chỉ cần label ở projection layer.
