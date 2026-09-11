# Phase 10 — Knowledge check và objective evidence

**Status:** `IMPLEMENTED — EXIT GATE OPEN`  
**Date opened:** 2026-09-06  
**Dependency:** Phase 9 — published learning pack và learning-unit contract.  
**Detailed plan:** [`PLAN.md`](./PLAN.md)  
**Walkthrough:** [`WALKTHROUGH.md`](./WALKTHROUGH.md)

## Implemented slice

- Assessment version có purpose rõ ràng: `COURSE_COMPLETION` (tương thích legacy) hoặc `KNOWLEDGE_CHECK`.
- Knowledge check được map tới `contentUnitKey`, concept/skill keys, definition version và versioned source references.
- Learner có thể discovery published knowledge checks theo course/unit; attempt vẫn giữ answer key ở server và deterministic grading dùng immutable item snapshot.
- Knowledge check không cần nằm trong `requiredAssessmentKeys` và submit không gọi course-completion reconciliation.
- `ObjectiveAssessmentEvidence` được tạo theo từng grading decision, giữ provenance và tạo record mới với `SUPERSEDED` khi regrade.
- Learning unit page đã hiển thị các knowledge check đã publish và dùng assessment panel hiện có cho start/save/submit/review.

## Verification hiện có

- Prisma schema `validate` và `generate` đã chạy bằng local Prisma engine.
- Learning Service build thành công.
- Assessment tests: **4 files / 30 tests passed**; test mới bao phủ DTO contract, access/completion boundary, feedback gating và evidence supersession.
- Broader Learning Service suite (excluding the pre-existing `load-local-env` worker-sensitive file): **21 files / 102 tests passed**. The full default worker run remains blocked by that test's `process.chdir()` requirement in the current Vitest worker environment.
- Web Client TypeScript và lint cho các file thay đổi thành công.
- Web Client production build vẫn bị chặn bởi môi trường không có network để tải Google Fonts trong `layout.tsx`; đây là failure ngoài các file Phase 10, không phải TypeScript/lint error.
- `git diff --check` không phát hiện whitespace error; cảnh báo LF/CRLF là cảnh báo line-ending hiện hữu của working tree.

## Gate và residual

Phase 10 chưa đóng exit gate vì chưa chạy migration trên database disposable và chưa có runtime evidence qua Web → Kong → Learning Service. Đây là thiếu evidence, không phải kết luận capability hỏng.

Phase 11 nhận evidence contract cho practical review. Phase 13 nhận objective evidence producer để diễn giải knowledge state; Phase 10 không claim mastery, gap closure, course completion hoặc learning effectiveness.
