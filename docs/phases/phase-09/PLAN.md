# Phase 9 — Detailed implementation plan: Key Knowledge và Learning Units

**Trạng thái:** `IMPLEMENTATION IN PROGRESS`  
**Ngày mở:** 2026-09-06  
**Dependency:** Phase 8 — canonical baseline đã đóng.  
**Primary owner:** Course Service cho published content definition; Web Client cho curator/learner surfaces. Learning Service tiếp tục sở hữu enrollment, learner evidence và completion.

## Problem và outcome

Learning flow hiện vẫn bắt đầu từ course/lesson. Phase 9 tạo một goal pack đầu tiên cho backend retry/idempotency/error reasoning, trong đó learner có thể mở từng learning unit trực tiếp và đọc đúng key knowledge cần cho goal mà không phải hoàn thành toàn course.

Outcome quan sát được:

1. Curator tạo được một draft pack version gồm target claims và các learning units.
2. Pack chỉ được publish khi mọi unit có nội dung, prerequisite hợp lệ, assessment/rubric blueprint và source reference có version/freshness.
3. Learner xem được published pack và mở trực tiếp từng unit qua UI.
4. Nếu unit gắn với course version trả phí, Course Service kiểm tra enrollment qua Learning Service trước khi trả content đầy đủ.
5. Published version bất biến ở runtime; chỉnh sửa tạo version/draft mới, không sửa content learner đang tham chiếu.

## Boundary

### Bao gồm

- Course Service schema và migration cho `GoalLearningPack`, `GoalLearningPackVersion` và `LearningUnit`.
- Curator API tạo/list/publish pack version trong `foundation` owner boundary hiện có.
- Learner API list/detail published pack và direct unit detail.
- Source/reference metadata, freshness, prerequisite và assessment blueprint ở mức content contract.
- Web Client actions, admin governance surface tối thiểu và learner pack/unit pages.
- Seed script tùy chọn cho pack retry/idempotency/error reasoning khi đã có published course version phù hợp.
- Tests cho validation, publish guard và API projection ở service scope.

### Không bao gồm

- Personalized path, gap/mastery, next action hoặc recommendation ranking.
- Evidence, grading, practical review, retrieval và course completion semantics.
- Taxonomy/domain mở rộng nhiều chủ đề.
- Authoring platform mới, rich text editor mới, Agent/LLM/RAG/MCP.
- Thay đổi Learning Service schema hoặc entitlement policy.

## Contract direction

### Pack và version

- `key` ổn định, uppercase slug-like; `GoalLearningPack` giữ identity và owner.
- `GoalLearningPackVersion` pin `version`, `status`, `goalId`, target claims, prerequisites, source references và `publishedAt`.
- Chỉ một published version mới nhất được learner list; draft/retired vẫn có thể xem qua curator API.
- Published version không được update/delete; correction phải tạo version mới.

### Learning unit

Mỗi unit thuộc đúng một pack version và có:

- `key`, `title`, `order`, `conceptKey`, `summary`;
- mental model;
- examples và counterexamples;
- misconceptions;
- trade-offs;
- verification cues;
- prerequisite keys;
- assessment/rubric blueprint;
- source references có `title`, `uri`, `version` và ngày review/freshness;
- optional `courseId`, `courseVersionId`, `lessonVersionId` để reuse content/player và entitlement.

Các mảng có cấu trúc giữ ở JSON vì Phase 9 chỉ cần contract content nhỏ, chưa cần taxonomy/authoring subsystem tổng quát. API trả JSON đã validate; không cho browser tự quyết định publish hoặc access.

### Ownership và access

- Course Service là authority cho published pack/unit definition.
- Learning Service là authority cho enrollment/access state; Course Service chỉ gọi internal enrollment check, không đọc learning database.
- Learning evidence và completion không được tạo từ việc mở unit.
- Unit không gắn course chỉ được publish khi curator explicitly đánh dấu public/free policy trong contract; vertical slice mặc định yêu cầu course version đã publish.

## Ordered work slices

### P9-01 — Schema và migration (verified baseline)

- Additive models, indexes và foreign keys trong Course Service were already present in the Phase 8 repository baseline; this slice verifies that the generated client and migration contract match the Phase 9 content boundary.
- Generate Prisma client; không chạy migration against shared database trong lượt này.
- Migration SQL phải pin status strings và cascade/restrict giống ownership.

**Acceptance:** schema validate/generate được; model không tạo cross-service relation; migration có thể review độc lập.

### P9-02 — Curator pack lifecycle

- `POST /api/goal-packs` tạo pack + draft version + units.
- `GET /api/admin/goal-packs` list draft/published versions của owner/admin.
- `POST /api/goal-pack-versions/:versionId/publish` validate claims, units, prerequisites DAG, sources và linked published course versions.
- Reject update/delete published version.

**Acceptance:** curator có thể tạo draft và publish chỉ khi guard đạt; lỗi trả `ApiResponse<T>` và không để version partial.

### P9-03 — Learner read contract

- `GET /api/goal-packs` trả published pack summaries.
- `GET /api/goal-packs/:key` trả published version và unit summaries.
- `GET /api/learning-units/:unitId` trả unit detail sau access check; direct read không yêu cầu course completion.

**Acceptance:** learner thấy unit trực tiếp; unauthorized/unenrolled paid access bị từ chối; response không lộ draft hoặc internal ownership fields.

### P9-04 — Web surfaces

- Server actions và DTO types.
- Admin learning-foundation surface hiển thị pack versions và publish action; không xây editor tổng quát.
- `/learning-packs/[packKey]` hiển thị claims/prerequisites/unit list.
- `/learn/unit/[unitId]` hiển thị mental model, examples/counterexamples, misconceptions, trade-offs, verification cues, sources và link về course/player khi có.

**Acceptance:** curator publish và learner mở unit qua UI bằng gateway path; trạng thái loading/error/access được thể hiện rõ.

### P9-05 — Seed và verification

- Seed pack backend retry/idempotency/error reasoning chỉ khi tìm được published course/version; nếu không có fixture phù hợp, giữ script fail-closed với message rõ.
- Unit contract tests, controller tests và static/type checks.
- Cập nhật Phase 9 README/WALKTHROUGH và capability/finding handoff; không claim F1–F9 closed.

**Acceptance:** test evidence ghi rõ technical behavior; runtime/product/research status vẫn tách riêng.

## Exit gate

- Curator tạo và publish được một pack version hợp lệ.
- Learner mở từng published unit qua UI mà không cần hoàn thành toàn course.
- Mỗi target claim có ít nhất một unit và assessment/rubric blueprint.
- Prerequisite không cycle, không tham chiếu key thiếu; linked published references có version và freshness.
- Paid access không bypass entitlement; không có cross-service DB access.
- Không có personalized path, Agent hoặc authoring platform mới lọt vào implementation.
- Evidence/assessment/mastery chưa được suy diễn từ unit open.

## Verification và residual

Implementation chạy check hẹp theo từng slice, sau đó service test/build/typecheck nếu dependency hiện hữu cho phép. Migration chỉ apply khi exact database được xác nhận là local disposable; nếu không, chỉ kiểm tra schema/generate và ghi migration pending.

Phase 10 nhận unit claims và assessment blueprints để tạo knowledge check/evidence producer. Phase 14 mới được phép dùng unit/prerequisite để tạo unit-based path. Phase 9 không đóng F1, F4, F5 hoặc F8.
