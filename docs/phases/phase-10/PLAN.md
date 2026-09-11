# Phase 10 — Knowledge check và objective evidence đáng tin

**Trạng thái:** `IMPLEMENTATION IN PROGRESS`  
**Ngày mở:** 2026-09-06  
**Dependency:** Phase 9 — published learning pack và learning unit contract.  
**Owner chính:** Learning Service cho assessment attempt, deterministic grading và objective evidence; Course Service tiếp tục sở hữu learning-unit definition; Web Client cung cấp learner surface.

## Problem và outcome

Assessment engine hiện có thể chấm điểm server-side, nhưng mọi assessment đang được hiểu như một phần của course completion. Vì vậy kết quả chưa có purpose/mapping rõ để các phase sau dùng làm evidence cho một knowledge claim, và correction/regrade chưa tạo ra một evidence lineage độc lập.

Phase này tạo một vertical slice cho **objective knowledge check**:

```text
published knowledge check
  → learner attempt
  → server deterministic grading
  → immutable grading decision
  → objective evidence (with provenance)
  → learner feedback / evidence summary
```

Knowledge check không tự hoàn thành course, không tự cấp mastery và không cho browser quyết định correctness.

## Boundary

### Bao gồm

- Assessment version có `purpose`, concept/skill mapping, definition version và source references.
- Knowledge check được tạo/publish bằng authoring contract hiện có; published version pin đúng mapping.
- Attempt start/save/submit dùng server-side grading, giữ answer key ở server và idempotent khi retry.
- `ObjectiveAssessmentEvidence` là producer đầu tiên của evidence contract: mỗi grading decision có một record provenance; regrade tạo decision/evidence mới và đánh dấu evidence trước là `SUPERSEDED`.
- Knowledge check được phép chạy trong enrollment mà không phải là `requiredAssessmentKeys` của course version.
- Learner có thể lấy danh sách knowledge check theo `courseId + contentUnitKey`, mở attempt và xem feedback/evidence.
- Test contract, migration và documentation walkthrough/README.

### Không bao gồm

- Practical review, human rubric, retrieval scheduler, mastery/gap projection hoặc personalized path.
- Automated/AI grading, coding sandbox, LLM/RAG/Agent.
- Course completion policy redesign; assessment `COURSE_COMPLETION` giữ behavior tương thích hiện hữu.
- Suy diễn mastery từ pass score, một tổng điểm, `verifiedAt` hoặc course completion.
- Participant outcomes, retention study hoặc effectiveness claim.

## Contract direction

### Assessment purpose và published definition

- `COURSE_COMPLETION` là purpose mặc định để giữ tương thích assessment cũ.
- `KNOWLEDGE_CHECK` là objective assessment phục vụ một learning unit/knowledge claim.
- Knowledge check phải có ít nhất một `conceptKey` hoặc `skillKey`, `definitionVersion` và `contentUnitKey`; source references phải là các reference đã version hóa.
- Các mapping và references nằm trên `AssessmentVersion`, vì đây là snapshot bất biến được pin vào attempt.
- Course Service không bị tạo foreign key sang Learning Service; `contentUnitKey` là cross-service reference có kiểm tra format, còn definition authority vẫn ở Course Service.

### Evidence và correction

`ObjectiveAssessmentEvidence` không phải `MasteryEvidence`. Nó chỉ nói rằng một attempt, theo một assessment-version definition và grading decision cụ thể, đã tạo ra objective result.

Mỗi evidence giữ:

- learner, attempt, assessment version và grading decision;
- score, percentage, pass decision;
- concept/skill mapping và `definitionVersion` snapshot;
- `provenance` gồm item/decision/reference context;
- `status`: `ACTIVE` hoặc `SUPERSEDED`;
- liên kết `supersedesEvidenceId` khi correction/regrade thay thế decision trước.

Evidence cũ không bị update nội dung hoặc xóa. Regrade chỉ thêm decision/evidence mới trong transaction và đánh dấu bản trước là `SUPERSEDED`. Cùng một grading decision không được tạo evidence thứ hai.

### Access và completion

- Learner phải có enrollment hợp lệ để start knowledge check.
- `COURSE_COMPLETION` tiếp tục yêu cầu version được bind trong pinned course version và sau grading mới reconcile completion.
- `KNOWLEDGE_CHECK` không yêu cầu binding trong completion policy và submit không gọi completion reconciliation.
- Attempt vẫn pin assessment version; answer key/rationale chỉ xuất hiện ở server-side grading và feedback policy.

## Ordered work slices

### P10-01 — Detailed contract và schema/migration

- Bổ sung purpose/mapping/reference fields trên `AssessmentVersion`.
- Tạo `ObjectiveAssessmentEvidence` với unique grading-decision provenance và supersession index.
- Viết additive migration; không chạy migration trên database dùng chung.

**Acceptance:** Prisma schema validate/generate được; migration chỉ thuộc Learning Service; không thay đổi public API cũ ngoài field additive.

### P10-02 — Authoring và publish guard

- Mở rộng DTO/controller để tạo `KNOWLEDGE_CHECK`.
- Validate mapping, definition version, content-unit key và source references trước khi ghi draft.
- Khi publish, trả metadata đã pin và không lộ `correctKey` trong learner projection.

**Acceptance:** knowledge check thiếu mapping/reference bị từ chối; course-completion payload cũ vẫn hợp lệ.

### P10-03 — Attempt, grading và evidence producer

- Start knowledge check không phụ thuộc `requiredAssessmentKeys`; course-completion flow giữ guard cũ.
- Grading deterministic sử dụng immutable item snapshot.
- Submit tạo evidence đúng một lần; retry trả result hiện có.
- Regrade tạo superseding decision/evidence, không ghi đè lịch sử.

**Acceptance:** attempt → decision → evidence truy vết được; mọi correctness do server quyết định; knowledge check không reconcile course completion.

### P10-04 — Learner discovery và feedback surface

- Thêm catalog query cho published knowledge checks theo course/unit key và kiểm tra enrollment.
- Dùng assessment panel hiện có cho start/save/submit/review; hiển thị evidence provenance tối thiểu.
- Gắn panel vào learning-unit page khi unit có course container.

**Acceptance:** learner mở unit, thấy knowledge check đã publish, làm bài và xem feedback; response không lộ key/rationale trước khi được phép review.

### P10-05 — Verification và closeout

- Unit/controller/service tests cho validation, access, completion boundary, idempotency và supersession.
- Build/typecheck/lint scope liên quan; `git diff --check`; kiểm tra migration/schema diff.
- Cập nhật README/WALKTHROUGH và handoff sang Phase 11/13.

**Acceptance:** technical gate có evidence; product validation/research evidence vẫn tách và chưa bị gọi là mastery/effectiveness.

## Verification strategy

Chạy tuần tự từ narrow tới broad:

1. Prisma format/validate/generate bằng engine local đã có trong workspace.
2. Test DTO và `AssessmentAttemptService`/`DeterministicGradingService` bằng mocks hiện hữu.
3. Test controller/catalog và web typecheck/lint các file thay đổi.
4. Build Learning Service và Web Client nếu không bị network-only font fetch; ghi rõ giới hạn nếu môi trường chặn network.
5. Không chạy migration, seed hoặc browser E2E vì chưa xác nhận database disposable và gateway runtime trong lượt này.

## Exit gate

- Attempt → grading decision → objective evidence có provenance, version và supersession rõ.
- Knowledge check không tự hoàn thành course hoặc cấp mastery.
- Answer key không xuất hiện trong learner payload trước review policy.
- Published definition không bị sửa trong place; correction tạo version/decision/evidence mới.
- Learner có thể thực hiện knowledge check từ learning unit qua UI.
- Phase 11 nhận evidence contract và Phase 13 nhận objective evidence producer; F5/F4 chưa được tự nhận đóng.

