# NexEdu learning model

**Status:** `CANONICAL`
**Owner:** Product + Learning Foundation

## Core terms

| Term | Meaning |
|---|---|
| Goal | Kết quả learner muốn đạt trong một timeframe, với target outcome và capacity rõ. |
| Knowledge claim | Điều learner phải giải thích, áp dụng hoặc kiểm chứng được để đạt goal. |
| Key knowledge | Concept, mental model, trade-off, misconception và verification cue hỗ trợ claim. |
| Learning unit | Đơn vị nội dung nhỏ có thể mở, học và đánh giá độc lập; có thể nằm trong course nhưng không bị course completion chi phối. |
| Evidence | Record có provenance tới definition, task, response, rubric và policy version. |
| Knowledge gap | Projection giữa target claims và evidence hiện có; `UNKNOWN` khác `GAP`. |
| Achievement | Mức learner đạt requirement của một published knowledge claim theo policy của goal. |
| Evidence sufficiency | Độ đủ và độ tin cậy của evidence cho một claim; không đồng nhất với achievement. |
| Freshness | Mức evidence còn phù hợp với definition/policy hiện hành; evidence cũ có thể trở thành `STALE`. |
| Mastery | Trạng thái projection từ achievement, evidence sufficiency và freshness; không phải một điểm tổng, `verifiedAt` đơn lẻ hoặc course completion. |
| Next action | Một hành động có target, reason và policy version; luôn gắn active goal/context. |
| Course | Content/commercial container; sở hữu version, entitlement và course completion riêng. |

## Required semantics

- Self-report chỉ hỗ trợ placement và tạo `LOW` confidence; không tạo mastery.
- `UNKNOWN`, `GAP`, `DEMONSTRATED`, `VERIFIED`, `STALE` phải có ý nghĩa riêng và reason hiển thị được.
- Evidence append-only về mặt lịch sử. Correction/supersession tạo record mới và giữ record cũ.
- Achievement, evidence sufficiency và freshness là ba trục diễn giải riêng; Phase 8 không gom chúng thành một enum mới.
- Published target requirements và rubric quyết định chuẩn đạt; learner không thể tự hạ target để đạt goal.
- Objective score, review acceptance, delayed verification, course completion và goal achievement là các facts khác nhau.
- Assessment, practical review và retrieval phải tham chiếu cùng evidence contract; producer nào chưa có provenance thì không được dùng để claim mastery.
- Goal achievement độc lập với course completion và certificate issuance.
- Path chỉ loại unit khi evidence/policy đủ điều kiện; prerequisite chưa chứng minh không được tự động bỏ qua.
- Recommendation không đọc context từ goal/path khác hoặc enrollment không liên quan.

## State flow

```text
Goal
  → target knowledge claims
  → current evidence / UNKNOWN
  → gap projection
  → key knowledge units
  → practice or retrieval
  → verified evidence
  → mastery projection
  → next action or next goal
```

## Ownership

- Course Service owns current skill/path definitions, published content versions and entitlement-facing course references; Phase 9 adds the published concept/unit mapping boundary.
- Learning Service owns goal, assessment attempts, practical submissions/reviews, evidence, gap/mastery projections and next actions.
- Instructor owns authored content/rubrics and human review decisions; Admin owns bounded operational decisions.
- No service reads another service database directly.

## Current implementation boundary

The repository currently has goal, skill-gap, path, mastery, practical-review, retrieval and recommendation surfaces in Learning Service. These are implementation surfaces with partial runtime evidence. The semantics above are the target contract for later phases; they do not claim that current projections already satisfy the full model.
