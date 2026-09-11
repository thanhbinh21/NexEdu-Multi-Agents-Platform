# Phase 13 walkthrough — Goal requirements → evidence → knowledge state

## 1. Publish requirement definition

Instructor tạo pack version với `requirements[]`. Mỗi claim có `claimKey` ổn định, mô tả, concept/skill/unit mapping, criteria theo producer và điều kiện delayed recall/freshness. Course Service chỉ cho consumer nội bộ đọc version `PUBLISHED`; draft hoặc retired không được dùng để activate goal.

## 2. Activate goal

Learner chọn goal và published pack trong Goal Onboarding. Learning Service gọi internal snapshot trước transaction, kiểm tra pack cùng `goalId`, rồi archive active plan cũ và tạo plan mới trong transaction. Plan giữ `packVersionId`, requirement version/hash/snapshot và policy version; request không được gửi required level hay pass condition thay cho published definition.

## 3. Normalize evidence

- Objective evidence lấy grading decision, definition version, concept/skill mapping và trạng thái effective.
- Practical evidence lấy review lineage, score, rubric/task version và trạng thái active; `APPROVED` không tự thành `VERIFIED`.
- Retrieval chỉ map khi source/skill/unit mapping explicit. `DELAYED_RECALL` có thể verify; `TRAINING`, `PERSONAL` và `OUTCOME` bị ghi reason code và không nâng mastery.

Adapter không đọc database của service khác. Course snapshot đi qua internal API; evidence nằm trong Learning database owner.

## 4. Project claim state

`projectKnowledgeState()` chạy deterministic trên requirements và normalized evidence:

- `DEMONSTRATED` cần toàn bộ criteria formal pass.
- `VERIFIED` cần demonstrated và delayed recall độc lập với training.
- Không có formal evidence là `UNKNOWN`; thiếu criterion là `INSUFFICIENT`.
- Pass/fail cùng criterion tạo `CONFLICT`; evidence quá freshness window tạo `STALE`.
- Self-report chỉ tạo context placement, không tạo proof.

Projection lưu evidence refs, excluded evidence, missing criteria, reason codes và `inputFingerprint`. Cùng fingerprint không tạo row trùng; fingerprint mới tạo revision mới để correction vẫn giải thích được quyết định cũ.

## 5. Read path và UI

`GET /api/knowledge-state/current` recompute-on-read bằng batch queries, upsert revision và trả claim projections. `/api/skill-gaps/current` và `/api/mastery` chỉ là compatibility views khi canonical state sẵn sàng. Web hiển thị pack/version, trạng thái từng claim và reason; path ranking/next action vẫn thuộc nhóm Phase 14–15.

## 6. Verification boundary

Đã xác minh policy, service adapters, controller regression, build, generated Prisma client và Neon migrations. Curator/admin đã publish pack đúng qua API hiện hữu; Web đã chọn pack, Learning đã pin requirement snapshot và knowledge-state `READY` đã được đọc qua Kong. Runtime này mới bao phủ empty-state vertical slice. Objective/practical/delayed-recall producer evidence vẫn là residual của Phase 10–12 và phải được bổ sung trước khi claim F4/F5 đã đóng.
