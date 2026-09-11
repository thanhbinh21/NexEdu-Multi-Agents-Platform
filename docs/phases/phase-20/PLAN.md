# Phase 20 — Learning correctness và hành trình cốt lõi

**Status:** `IN_PROGRESS`
**Owner:** Learning Service, shared learning policies, Course goal-pack contract và learner journey.
**Scope:** development Neon và Web → Kong → owner services. Không đổi Phase 19 historical result thành PASS.

## Problem và outcome

Một learner có thể gửi nhiều lần knowledge check, practical review hoặc retrieval nhưng knowledge state, path và next action chưa luôn dùng cùng một quyết định hiệu lực. Content version cũng có thể được publish lại trong lúc learner đang học. Phase này tạo một flagship journey có thể giải thích được:

```text
Goal → unit → knowledge check/practice → feedback → knowledge state → next action
```

Outcome cần nhìn thấy: lần thử mới thay thế quyết định cũ theo lineage hợp lệ; evidence thiếu provenance không làm learner ready; pack đã pin vẫn tiếp tục phục vụ learner cho đến khi bị withdraw; action mở đúng target.

## Technical approach

- **Reuse:** `projectKnowledgeState`, `projectGoalPath`, `resolveGoalNextAction`, `KnowledgeStateService`, assessment/review/retrieval persistence, Prisma/Neon, Zod, `ApiResponse<T>`, Kong và Server Actions.
- **Custom deterministic logic:** effective evidence selection, criterion coverage, supersession lineage, freshness, pinned-version lifecycle, target resolution và idempotent mutation context.
- **Không thêm:** AI/LLM, Agent, rule-engine framework, graph database, queue hoặc state-management framework mới.

Giữ owner database và internal API boundary. Frontend không tự tính mastery/gap; server trả canonical context.

## Ordered tasks

### P20-01 — Evidence decision lineage

- Link knowledge-check evidence mới với evidence đang `ACTIVE` của cùng learner + published assessment version, kể cả khi là attempt mới.
- Giữ evidence cũ để audit và chỉ đánh dấu `SUPERSEDED` trong transaction.
- Giữ conflict khi có disagreement thực sự; không dùng điểm cao nhất hoặc tổng điểm để xoá conflict.
- Criterion có pinned refs nhưng thiếu item/rubric result phải bị loại rõ ràng.

**Artifact:** policy tests và service tests cho retry pass/fail, correction, incomplete coverage.

### P20-02 — Published pass-condition precedence

- Criterion `minScore` là hard boundary; `passed=true`, `APPROVED` hoặc aggregate score không được bypass.
- Distinguish `DEMONSTRATED` với delayed `VERIFIED`; training/personal/outcome không cấp proof.
- Giữ reason code và excluded evidence để UI có thể chuyển thành presentation copy.

**Artifact:** regression cho mâu thuẫn boolean/score và missing score.

### P20-03 — Pinned content lifecycle

- Goal đã activation tiếp tục đọc snapshot `PUBLISHED` hoặc `RETIRED` đã pin.
- `DRAFT`, missing snapshot hoặc explicit withdrawal fail-closed và đưa learner tới lựa chọn pack mới.
- Không tự đổi `requirementVersion` hoặc `requirementHash` khi có publish version mới.

**Artifact:** journey tests cho publish replacement, retire và withdrawal.

### P20-04 — Canonical journey context

- GoalJourney chỉ chọn retrieval, practical task và knowledge check theo active goal/pack unit và target cụ thể.
- Mutation refresh lại context từ server; response của goal cũ không được ghi đè goal hiện tại.
- `LEARN_UNIT`, `KNOWLEDGE_CHECK`, `PRACTICAL_TASK`, `PRACTICAL_SUBMISSION` và `RETRIEVAL_ITEM` phải có target đúng loại.

**Artifact:** service/UI contract tests, deep-link checks và stale-context regression.

### P20-05 — Flagship content readiness

- Dùng backend retry/idempotency/error-reasoning pack hiện có; không fallback sang course/unit đầu tiên.
- Trước activation/publish, kiểm tra claim → unit → producer references theo published version.
- Seed (nếu cần) qua curator/Creator flow, idempotent và không seed projection/achievement để làm pass.

**Artifact:** content readiness report và fixture manifest.

### P20-06 — Runtime verification và closeout

- Chạy focused tests, build/typecheck và Web → Kong → Neon cho learner journey.
- Ghi source revision, environment, pack/policy versions, expected/actual và artifact path có thể truy cập.
- Cập nhật `TASKS.md`, `README.md`, `WALKTHROUGH.md`, capabilities/findings và roadmap.

## Exit gate

Phase 20 chỉ đóng khi:

1. Fail → retry → pass cập nhật state đúng và không tạo conflict giả.
2. Correction/disagreement giữ lịch sử và có projection revision mới.
3. Total score, `verifiedAt`, self-report, training/personal/outcome và thiếu reference không tạo false-ready.
4. Pinned retired pack vẫn tiếp tục học; withdrawn/missing pack có recovery rõ.
5. Action mở đúng unit/check/task/submission/retrieval item và luôn thuộc active goal.
6. Flagship journey chạy qua UI; retry không duplicate.

Phase 20 không claim learning effectiveness, path optimality, AI value hoặc Phase 19 closeout. Residual producer bug quay về Phase 10/11/12; UI-only defect chuyển Phase 21.
