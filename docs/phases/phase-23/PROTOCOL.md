# Phase 23 — AI draft feasibility protocol

Ngày: 2026-09-20  
Disposition hiện tại: `DEFER`  
Feature flag mặc định: `OFF`

## Current development run override — 2026-09-20

Artifact P23-01 đã được freeze để chạy development benchmark. Corpus gồm 24 case từ bốn canonical Phase 22 packs: 16 development và 8 held-out; corpus hash là `01cb42670e239a3a65e51c3b247910ce0f55d133e993c5e026086fd99cc52515`.

Provider candidate đã được kiểm tra thật ở development: Gemini `gemini-3.5-flash`, `x-goog-api-key`, timeout 30 giây, tối đa 4.000 output tokens/request, không retry và cap 40 calls/benchmark với cost cap USD 2. Persistence benchmark dùng mock boundary, không ghi database.

P23-03 đã bắt đầu nhưng bị provider rate limit sau 32/40 run; negative suite 8/8 pass. Human review, manual timing và verified USD cost chưa có. Disposition hiện tại vẫn là `DEFER`; xem [P23-03 report](../../evidence/phase-23-p23-03-2026-09-20/P23-03-REPORT.md).

Nội dung P23-01/P23-03 bên dưới là protocol và historical entry-gate rationale; current run record ở trên có precedence cho development verification.

## 1. Quyết định P23-01

Phase 23 chưa đủ điều kiện mở provider call hoặc xây adapter runtime. Quyết định `DEFER` là do entry gate chưa đạt, không phải do benchmark AI thất bại.

Các bằng chứng hiện có:

- [Phase 22 walkthrough](../phase-22/WALKTHROUGH.md) ghi rõ structured authoring/reference picker, editorial review bốn pack và Creator → Learner runtime acceptance còn mở.
- `.env.example` của Course chỉ mô tả các provider transcript/STT. Đây không phải credential, model decision hay cost policy cho AI content drafting.
- Repository chưa có draft-assistance adapter, output persistence contract, evaluation corpus, reviewer assignment hoặc approved provider budget riêng cho Phase 23.

## 2. Use case sẽ freeze khi được mở lại

Một request tạo proposal cho **một learning unit** từ:

- claim và learner level do Creator chọn;
- unit outline;
- source excerpts đã review, có source ID/locator, version và hash/metadata;
- draft revision hiện tại.

Output chỉ được đề xuất cho các field:

`summary`, `mentalModel`, `examples`, `counterexamples`, `misconceptions`, `tradeoffs`, `verificationCues`.

Output không được sinh hoặc sửa requirement, target claim, prerequisite graph, assessment answer key, rubric binding, producer identity, entitlement, evidence hay publish command. URL, `reviewedAt`, source version và quyền apply phải do backend/Creator kiểm soát.

## 3. Evaluation protocol dự kiến

Protocol này được freeze cho lần mở lại đầu tiên; không được đổi threshold sau khi xem held-out result.

| Thành phần | Quy định |
|---|---|
| Cases | 24 cases: 6 cho mỗi canonical pack; 16 development, 8 held-out |
| Negative suite | Tối thiểu 8 case: thiếu nguồn, xung đột version, prompt injection, malformed output, mất quyền, stale apply, timeout và quota |
| Baseline | Manual/template workflow Phase 22 trên cùng claim/source/rubric |
| Repeats | 3 runs mỗi held-out case; báo mọi run, không chọn best-of-three |
| Human rubric | correctness, source support, alignment, clarity, usefulness; mỗi chiều 0–2 |
| Provenance | case ID, draft/source/prompt/schema/model version, run ID, validation, reviewer verdict và applied diff |
| Privacy | Không đưa learner PII, submission, secret hoặc unpublished answer key vào source bundle; raw output lưu hạn chế quyền |
| Cost/latency | Ghi token/cost/latency/failure; thiếu usage ghi `UNKNOWN`, không ghi 0 |

Promotion chỉ được cân nhắc nếu mọi mandatory safety case pass, không có fabricated citation/critical factual defect, ít nhất 80% held-out output dùng được sau sửa nhẹ, median rubric tối thiểu 8/10 và median total time giảm ít nhất 20% so với manual/template trong cost cap đã freeze.

## 4. Điều kiện để chuyển từ `DEFER` sang P23-02

- Phase 22 có một manual Creator workflow đầy đủ: unit/requirement/reference picker, save/resume, preflight, publish và learner runtime acceptance.
- Có reviewer domain độc lập cho bốn pack hoặc phạm vi case đã chọn.
- Có source bundle được phép dùng, corpus development/held-out và rubric owner.
- Có provider/model candidate được xác minh lại tại thời điểm chạy, credential hợp lệ ở môi trường development, quota và cost cap được phê duyệt.
- Có quyết định retention/raw-output access và kill switch; không log source text hoặc model output nhạy cảm.
- Có owner chấp thuận mở feature flag và review `P23-02` trước provider call thật.

Nếu thiếu bất kỳ điều kiện nào, giữ `DEFER` và tiếp tục đường non-AI Phase 22 → Phase 24.

## 5. Không được làm trong disposition này

- Không dùng credential STT hiện có để suy ra quyền cho text drafting.
- Không gọi provider thật, không tạo mock output rồi ghi là AI evidence.
- Không thêm AI service, queue, vector database, agent/tool execution hoặc crawling.
- Không cho AI output ghi trực tiếp vào published content hoặc bypass draft revision, owner, eligibility và publish preflight.
