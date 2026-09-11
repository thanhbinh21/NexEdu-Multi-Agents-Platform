# Phase 10 walkthrough — Knowledge check và objective evidence

## Learner flow

1. Learner mở một published learning unit. Web Client gọi Course Service để lấy unit definition và kiểm tra enrollment theo contract của Phase 9.
2. Nếu unit có `courseId`, trang unit gọi `GET /learning/api/assessment-attempts/knowledge-checks?courseId=...&contentUnitKey=...` qua gateway.
3. Learning Service chỉ trả các published `AssessmentVersion` có `purpose=KNOWLEDGE_CHECK` và đúng `contentUnitKey`; learner phải có enrollment hợp lệ.
4. Learner bắt đầu bằng `POST /learning/api/assessment-attempts/start`. Assessment course-completion vẫn cần pinned course version và `requiredAssessmentKeys`; knowledge check chỉ cần enrollment.
5. Server trả item prompt/choices nhưng loại `correctKey` và `rationale`. Mỗi lựa chọn được lưu qua answer revision contract.
6. Khi learner submit, server chuyển attempt sang `SUBMITTED`, deterministic grader so sánh với item snapshot đã publish và tạo `GradingDecision`.
7. Nếu purpose là `KNOWLEDGE_CHECK`, cùng transaction tạo `ObjectiveAssessmentEvidence` với concept/skill mapping, definition version, source references và provenance. Submit không gọi completion reconciliation.
8. Assessment panel hiển thị score, item feedback và evidence ID/status. Đây là objective result, chưa phải mastery.

## Authoring payload tối thiểu

Instructor tạo draft qua `POST /learning/api/assessments` với `purpose=KNOWLEDGE_CHECK`, ví dụ:

```json
{
  "courseId": "<course-id>",
  "purpose": "KNOWLEDGE_CHECK",
  "contentUnitKey": "retry-basics",
  "conceptKeys": ["retry-semantics"],
  "skillKeys": ["backend-reasoning"],
  "definitionVersion": "pack-v1",
  "sourceReferences": [{
    "title": "HTTP Semantics",
    "uri": "https://www.rfc-editor.org/rfc/rfc9110",
    "version": "2022"
  }],
  "title": "Retry knowledge check",
  "items": [{
    "itemKey": "Q1",
    "prompt": "Why can a retry be safe?",
    "choices": [{"key": "A", "text": "The operation is idempotent"}, {"key": "B", "text": "The network is fast"}],
    "correctKey": "A",
    "points": 1
  }]
}
```

Sau đó instructor publish assessment. `contentUnitKey` phải khớp `LearningUnit.key`; Learning Service không tạo foreign key cross-service và không tự nhận thay Course Service về definition.

## Regrade/correction flow

Support hoặc instructor regrade qua route hiện có. Grader tạo `GradingDecision` mới với `supersedesDecisionId`; evidence active trước đó chuyển thành `SUPERSEDED`, sau đó tạo evidence mới trỏ về evidence cũ. Record cũ không bị ghi đè, nên các phase sau có thể replay projection theo policy.

## Contract boundaries

- Course Service sở hữu concept/unit definition; Learning Service chỉ lưu cross-service `contentUnitKey` và snapshot mapping trong assessment version.
- Deterministic objective grading được phép; AI grading và practical auto-grading chưa nằm trong phase.
- Course completion, mastery, gap, retrieval và recommendation không được suy ra từ knowledge-check pass.
- `ObjectiveAssessmentEvidence` tách khỏi `MasteryEvidence`; Phase 13 mới quyết định cách diễn giải evidence theo goal và freshness.

## Verification boundary

Các test hiện tại dùng service boundary/mocks để kiểm tra contract và transaction behavior. Chưa chạy migration, seed hoặc browser E2E vì chưa xác nhận database disposable và runtime gateway trong lượt này. Khi có environment phù hợp, cần verify attempt → grading → evidence qua UI và kiểm tra retry, revoked enrollment, published-version pinning và regrade audit.
