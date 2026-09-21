# Phase 23 — Walkthrough

Ngày thực hiện: 2026-09-20  
Trạng thái: `DEFER` ở P23-01; chưa mở implementation provider.

## Current execution update — 2026-09-20

Wording trạng thái đầu tài liệu là historical entry-gate snapshot. Current development run đã freeze P23-01, bật provider local và chạy P23-03 một phần; evidence và lý do giữ `DEFER` nằm trong [P23-03 report](../../evidence/phase-23/p23-03-2026-09-20/P23-03-REPORT.md). Không được xem smoke/provider success là human-reviewed promotion.

## Kết quả

Phase 23 đã được audit theo entry gate và có protocol đánh giá cố định tại [PROTOCOL.md](./PROTOCOL.md). Quyết định hiện tại là `DEFER`, vì Phase 22 chưa đóng manual/runtime gate và repository chưa có các điều kiện vận hành cần thiết cho một AI draft experiment.

Đây là disposition trung thực cho feasibility phase; không coi việc có cấu hình STT/Gemini trong Course là bằng chứng đã có AI content authoring.

## Bằng chứng đã kiểm tra

- [Phase 22 walkthrough](../phase-22/WALKTHROUGH.md): structured editor, editorial review bốn pack và browser runtime acceptance còn mở.
- [Course `.env.example`](../../services/course-service/.env.example): chỉ có transcript/STT provider settings, mặc định disabled; không có draft-assistance contract/budget.
- [Phase 23 plan](./PLAN.md): yêu cầu baseline, reviewer, source bundle, provider/model, credential, quota và cost cap trước P23-02.
- [Research Phase 21–23](../../roadmap/RESEARCH-PHASE-21-23.md): quy định thiếu điều kiện provider thì ghi `DEFER`, không cản non-AI path.

## Artifact đã tạo

- [P23-01 protocol](./PROTOCOL.md): use case, allowed fields, evaluation corpus, negative suite, rubric, promotion threshold, privacy và reopen checklist.
- [ADR-017](../../decisions/ADR-017-defer-phase-23-ai-draft.md): lý do không tái sử dụng STT provider và không xây adapter khi entry gate chưa đạt.

## Verification

Đây là documentation/decision slice nên chỉ chạy static source/config inspection. Không chạy build, test, server, browser, migration hoặc provider call; không có runtime PASS được tuyên bố.

## Handoff

Tiếp tục đường non-AI Phase 22 → Phase 24. Khi Phase 22 có manual baseline và reviewer thật, cập nhật protocol/cost cap, mở review P23-02 rồi mới triển khai một provider adapter default-off với strict schema, source validation, revision check và human Apply riêng Publish.
