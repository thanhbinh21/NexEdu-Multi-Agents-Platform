# NexEdu sau Phase 7 — kế hoạch tái định hướng và nguyên tắc AI/Agent dài hạn

> **HISTORICAL AUDIT SNAPSHOT — 2026-09-06:** This document captures the earlier review narrative. The implemented Phase 8 baseline and current authority are [`docs/README.md`](docs/README.md), [`docs/roadmap/ROADMAP.md`](docs/roadmap/ROADMAP.md), [`docs/product/STRATEGY.md`](docs/product/STRATEGY.md) and [`docs/research/CHARTER.md`](docs/research/CHARTER.md). Do not use this file as a competing roadmap.

Bản này thay thế bản kế hoạch trước, giữ hướng learning foundation và bổ sung **AI/Agent là một định hướng sản phẩm có chủ đích sau khi foundation đủ tốt**, không mở thêm phase riêng.

## 1. Current Project Verdict

**Pivot trọng tâm product/thesis sang học theo goal, knowledge gap và verified understanding; giữ phần lớn technical foundation hiện có.**

NexEdu đã có nhiều nền tảng hữu ích: versioned content, enrollment pinning, assessment, completion decisions, entitlement, practical review và các learning projections. Tuy nhiên, learning journey vẫn chủ yếu gắn với course; chuỗi evidence → gap → minimal path → mastery → next action chưa khép kín.

Không thể kết luận toàn bộ Phase 1–7 đều CLOSED: documentation đang dùng nhiều hệ đánh số và scope khác nhau. Trạng thái phải tách thành:

- Implementation.
- Runtime acceptance.
- Product validation.
- Research evidence.

Audit dựa trên source, schema, UI, tests, configuration và documentation; kết quả runtime cũ chỉ là bằng chứng lịch sử. Lượt này không sửa file hoặc chạy hệ thống.

| Phase | Quyết định |
|---|---|
| **1 — Containment/product truth** | Giữ authorization, entitlement, media protection và nguyên tắc không quảng bá capability chưa có. |
| **2 — Versioned learning foundation** | Giữ definitions/evidence/versioning; mở rộng semantics xuống concept và learning unit. |
| **3 — Golden journeys** | Tái sử dụng authoring, player, assessment, Q&A và support; đổi hero journey sang đạt goal có evidence. |
| **4 — Ops/evidence** | Giữ invariant, correlation và bounded commands; optional operations boundary, không mở rộng vì thesis cũ. |
| **5 — Research readiness cũ** | Giữ nguyên tắc reproducibility/provenance; incident benchmark không còn trên critical path. |
| **6 — Agent research cũ** | Lưu research assets; không coi là treatment đã hoàn tất hoặc mặc định khôi phục. |
| **7.1 — Role-complete pilot** | Giữ các flow hỗ trợ learner, curator/reviewer và support cho pilot mới. |
| **7.2 — Learning foundation** | Giữ hướng; sửa semantic/integration gaps trước khi nghiên cứu effectiveness. |
| **7.3 — Career expansion đã có plan** | Defer subsystem riêng; interview vẫn có thể là một learning goal. |

## 2. Phase 7 / 7.1 / 7.2 Deep Review

**Phase 7 đúng về định hướng nhưng đang đánh giá technical completion quá cao.** Role completeness phải phục vụ learning loop cụ thể, không trở thành yêu cầu hoàn thiện toàn bộ LMS marketplace.

**Phase 7.1** có giá trị ở journey continuity, Instructor attention/review và contextual support. Activation, enrollment hoặc start assessment vẫn chỉ là engagement proxy; không thay thế understanding outcome.

**Phase 7.2** cần xử lý chín finding trước khi mở rộng:

| Finding | Current gap và hướng xử lý |
|---|---|
| **F1 — Minimal path** | Path item vẫn tham chiếu course/version; chưa biểu diễn unit nhỏ và loại phần đã đủ evidence. Nối prerequisite closure, freshness và budget vào runtime selection. |
| **F2 — Learner UI** | Legacy/versioned paths cùng tồn tại; topic link về course; next action chưa luôn actionable; thiếu gap journey qua UI. Hợp nhất thành một Today learning flow. |
| **F3 — Evidence immutability** | Review/mastery evidence có thể được cập nhật qua `upsert`. Cần correction/supersession có lịch sử thay vì thay evidence cũ. |
| **F4 — Confidence/mastery policy** | Gap và mastery dùng confidence/threshold chưa thống nhất; có `requiredLevel: 3` hard-code. Chuẩn achievement phải theo published definition và evidence policy. |
| **F5 — Evidence chain** | Chưa thấy production flow ghi assessment/delayed retrieval vào mastery ledger đầy đủ. Nối lại trước khi claim VERIFIED. |
| **F6 — Retrieval** | Đang có exact-string grading và scheduler riêng, khác plan reuse assessment/fixed policy. Personal flashcard không được tự trở thành assessed evidence. |
| **F7 — Research measurement** | Training/outcome separation và collector chưa nhất quán; lift dương với mẫu rất nhỏ không chứng minh effectiveness. |
| **F8 — Recommendation context** | Có truy vấn theo user thay vì active goal; enrollment mới nhất có thể được ưu tiên không đúng mục tiêu; nhiều eligibility flags được gán `true`. |
| **F9 — E2E claim** | Journey test chủ yếu gọi API qua Kong sau login; chưa chứng minh toàn bộ journey bằng thao tác UI. |

Evidence chính: [foundation controller](/F:/khoaluan_final/nexedu/services/learning-service/src/foundation/foundation.controller.ts), [learning policies](/F:/khoaluan_final/nexedu/packages/types/src/learning-foundation.ts), [browser suite](/F:/khoaluan_final/nexedu/tests/e2e/phase72.spec.ts).

**Verdict 7.2: partial learning loop, còn semantic và integration gaps ngoài các pilot gates.** Không dùng AI để che hoặc suy diễn thay những phần này.

## 3. Thesis Direction Review

**Tên đề tài đề xuất:**

> Thiết kế và đánh giá nền tảng học công nghệ theo mục tiêu và khoảng trống kiến thức, với bằng chứng hiểu biết trong bối cảnh phát triển phần mềm có AI hỗ trợ.

Đã xác nhận:

- AI/Multi-Agent không bắt buộc làm trung tâm thesis.
- Pilot ưu tiên sinh viên cuối khóa/junior đã biết code.
- Timeline, recruitment và reviewer capacity chưa chốt.

Research problem là giúp learner học đúng phần còn thiếu và chứng minh khả năng giải thích, áp dụng, debug; thay vì dùng course completion làm đại diện cho năng lực.

Contribution gồm:

- Mô hình Goal → Knowledge Claim → Evidence → Gap → Learning Unit → Verification.
- Prototype có version/provenance và quyết định giải thích được.
- Content pack, rubric, held-out tasks và protocol tái sử dụng được.
- Đánh giá feasibility và effectiveness trong phạm vi dữ liệu thực sự cho phép.

Không claim novelty chỉ vì sử dụng DAG, microservices, retrieval hoặc Agent.

**Evaluation chính:** so sánh curated path cố định với path dựa trên evidence gap, cùng goal/content pool, assessment standard và điều kiện hỗ trợ.

- Primary: held-out explanation/transfer/debugging score.
- Secondary: thời gian đạt ngưỡng, học lại nội dung đã biết, delayed retention, false-ready và reviewer workload.
- Rubric được khóa trước exposure; reviewer không biết arm.
- Cỡ mẫu và analysis được quyết định trước thu thập dữ liệu.
- Nếu recruitment không khả thi, giới hạn kết luận ở design/engineering/feasibility.
- Một kết quả âm vẫn có giá trị nghiên cứu; không đồng nghĩa được promote product.

AI là bối cảnh quan trọng: nghiên cứu thực nghiệm năm 2026 cho thấy trong một nhiệm vụ học thư viện lập trình mới, AI assistance có thể làm giảm conceptual understanding và debugging; vì vậy đo “hoàn thành nhanh” là chưa đủ. Kết quả đó không chứng minh mọi hình thức AI hỗ trợ đều gây hại. [Shen & Tamkin, 2026](https://arxiv.org/abs/2601.20245)

**Định hướng Agent dài hạn không làm Agent trở lại thành điều kiện tốt nghiệp hoặc research contribution bắt buộc.**

## 4. Product và architecture foundation

| Track | Trách nhiệm |
|---|---|
| **Product** | Learning loop dùng được, giải quyết goal cụ thể; Instructor/Admin hỗ trợ đúng điểm cần thiết. |
| **Thesis/Research** | Research question, protocol, validity, evidence và giới hạn kết luận. |
| **Technical Foundation** | Correctness, ownership, provenance, compatibility, runtime acceptance. |
| **Experimental/AI** | Chứng minh incremental value của AI/Agent so với giải pháp đơn giản hơn. |

Giữ topology hiện có:

- **Course Service:** concept/skill definitions, content, units, prerequisite và curated templates.
- **Learning Service:** goal, assessment/review, learner evidence, gap/mastery/path projections, retrieval và next action.
- **Auth/Payment/Media/Notification:** domain foundation hiện hữu.
- **Ops Evidence:** optional; không làm dependency của learning journey.
- Giữ Web → Kong → owner services, internal authorization và database ownership.

Thay đổi interface tối thiểu cho learning direction:

- Path hỗ trợ unit/`LessonVersion`, giữ course reference cho entitlement.
- Target requirements lấy từ published definitions.
- Assessment dùng purpose và concept/skill mapping.
- Evidence gắn task/rubric/definition/policy version và correction provenance.
- Goal, gap, mastery, path và recommendation dùng context nhất quán.
- Giữ `ApiResponse<T>` và compatibility cho enrollment/completion/certificate.

Không tạo sẵn Agent service, vector database, generic tool platform hoặc orchestration layer để “chuẩn bị tương lai”.

## 5. Capability decisions và nguyên tắc AI/Agent dài hạn

### Capability disposition

- **Giữ:** goal, concept/skill model, evidence, assessment/practice, retrieval, actionable next step và các integrity boundaries.
- **Sửa:** course-based path, confidence/mastery semantics, evidence correction, UI continuity và measurement.
- **Đơn giản hóa:** một domain pilot, một active goal, một canonical path representation, một assessment engine.
- **Giữ hỗ trợ:** authoring, contextual Q&A, human review, support và in-app notification.
- **Defer:** career subsystem, portfolio, payout expansion, broad analytics và full ops platform.
- **Ngoài critical path:** incident-agent benchmark cũ, MCP, multi-agent topology, generic autonomous operations và infrastructure chưa có nhu cầu.

### Nguyên tắc dài hạn được bổ sung

> Khi product foundation, learning flow, data quality, goal/skill/mastery model và core journeys đã đạt acceptance phù hợp, NexEdu chủ động tìm kiếm và thử nghiệm AI/Agent tại những điểm có giá trị thực tế. Agent chỉ được triển khai khi problem, expected outcome và lợi ích so với deterministic logic hoặc workflow đơn giản hơn đã được chứng minh ở mức phù hợp.

“Foundation trước” không có nghĩa chờ toàn bộ sản phẩm hoàn hảo. Gate áp dụng cho **journey, dữ liệu và capability mà use case phụ thuộc**, kèm core integrity gates chung.

Lựa chọn kỹ thuật theo độ phức tạp cần thiết:

1. Rule/query/workflow thông thường.
2. Một LLM call hoặc workflow cố định nếu chỉ cần xử lý ngôn ngữ.
3. Một bounded Agent nếu cần chọn bước/công cụ tiếp theo theo evidence mới.
4. Multi-agent chỉ khi đã chứng minh giá trị tăng thêm so với single-agent.

Workflow nhiều bước chưa tự tạo lý do dùng Agent. Phân biệt này phù hợp với hướng dẫn thiết kế Agent của Anthropic; phần tooling cụ thể vẫn phải nghiên cứu lại khi implementation. [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents)

### Các hướng có cơ sở từ source để khảo sát sau foundation

Đây là **candidate hypotheses**, chưa phải capability đã được chứng minh hữu ích.

**A. Learner goal/gap coach, gồm hỗ trợ next-best action**

- **Problem/user:** learner không giải thích được chỗ mình mắc kẹt hoặc goal tự nhiên chưa khớp các lựa chọn cố định.
- **Vì sao có thể cần Agent:** cần hỏi bổ sung, đọc evidence liên quan, kiểm tra một giả thuyết về misconception rồi chọn bước hỗ trợ tiếp. Việc tính prerequisite, eligibility và next action cơ bản vẫn deterministic.
- **Context:** active goal, target claims, gap/evidence có version, unit catalog, learner constraints và candidate actions hợp lệ.
- **Boundary:** không tự xác nhận mastery, hạ target level, bỏ prerequisite hoặc thay goal/path im lặng; thiếu evidence phải nêu uncertainty.
- **Đo giá trị:** thời gian thoát bế tắc, downstream transfer score, recommendation relevance, false-ready và learner override; so với rule-based flow và fixed conversational workflow.
- **Entry gate:** F1/F2/F4/F8 được xử lý; có evidence về friction thật và bộ tình huống được chuyên gia đánh giá. Agent chỉ được chọn nếu hội thoại/tool use thích ứng tốt hơn workflow cố định.

**B. Practice/debugging coach và hỗ trợ review**

- **Problem/user:** learner có code chạy được nhưng không hiểu; reviewer mất thời gian tìm misconception trong lời giải tự do.
- **Vì sao có thể cần Agent:** phải đọc câu trả lời, chọn câu hỏi gợi mở hoặc evidence cần kiểm tra tiếp theo. Nếu chỉ viết lại feedback, một LLM call là đủ.
- **Context:** task/rubric đã publish, submission, hints được phép, code/test output đã có nguồn rõ và learning evidence.
- **Boundary:** ưu tiên gợi ý và yêu cầu learner giải thích; không làm hộ toàn bộ task, lộ held-out answers hoặc cấp mastery. Không chạy code/link tùy ý; MVP không cần sandbox mới.
- **Đo giá trị:** khả năng debug/transfer độc lập sau hỗ trợ, số lỗi hiểu sai còn lại, reviewer time và correction rate; không lấy submission pass rate làm primary.
- **Entry gate:** evidence chain và rubric đáng tin; training/outcome tách biệt; có benchmark misconception và giải pháp human/fixed-hint làm baseline.

**C. Instructor learner-attention assistant**

- **Problem/user:** Instructor thấy nhiều learner cần attention nhưng phải đọc nhiều attempts, Q&A và reviews để hiểu nguyên nhân.
- **Vì sao có thể cần Agent:** điều tra nguyên nhân dựa trên nhiều evidence không đồng nhất và đề xuất intervention phù hợp. Phát hiện `stalled` hay thiếu assessment không cần Agent; source đã có rule cho việc này. [Learner report](/F:/khoaluan_final/nexedu/services/learning-service/src/learning/learner-report.ts)
- **Context:** authorized cohort, activity, attempts, misconceptions, review history và Q&A có liên quan.
- **Boundary:** không suy diễn đặc điểm cá nhân/động cơ; không tự gửi tin hoặc gán nhãn năng lực; Instructor review đề xuất.
- **Đo giá trị:** thời gian đến intervention đúng, precision của attention recommendations, false alarms và kết quả learner sau intervention.
- **Entry gate:** cohort data đủ chất lượng; Instructor có bottleneck thật; attention rules và report thường đã được đo làm baseline.

**D. Instructor content-quality/freshness assistant**

- **Problem/user:** curator khó xác định nội dung, ví dụ hoặc rubric nào bị ảnh hưởng bởi thay đổi công nghệ hay lỗi học lặp lại.
- **Vì sao có thể cần Agent:** cần tìm nguồn chính thức, đối chiếu nhiều unit, truy vết ảnh hưởng và tạo đề xuất sửa. Nhắc `lastReviewedAt` quá hạn vẫn dùng rule.
- **Context:** versioned content, concept mappings, freshness metadata, official references và learner errors đã tổng hợp.
- **Boundary:** chỉ tạo draft có nguồn; không auto-publish hoặc đổi rubric đang dùng. Nguồn bên ngoài là dữ liệu không đáng tin về mặt instruction.
- **Đo giá trị:** phát hiện đúng lỗi/staleness, thời gian review tiết kiệm sau khi tính công sửa draft, citation correctness và regression sau cập nhật.
- **Entry gate:** content owner/version rõ; có reference corpus và backlog review thật. `Lesson AI Context` có thể hỗ trợ nhưng phải lọc theo chất lượng/provenance, không mặc định mọi context đều approved. [Context resolver](/F:/khoaluan_final/nexedu/services/course-service/src/lib/lesson-ai-context.ts)

**E. Admin/support evidence assistant**

- **Problem/user:** Admin phải tổng hợp ticket, enrollment, payment, completion và event history để xử lý một case.
- **Vì sao có thể cần Agent:** case mơ hồ đòi hỏi chọn nguồn cần đọc tiếp, đối chiếu mâu thuẫn và tạo proposal. Case có nguyên nhân/repair xác định vẫn dùng workflow.
- **Context:** ticket scope, authorized owner reads, timeline, freshness, invariant results và command preconditions.
- **Boundary:** khởi đầu read-only/proposal; không SQL, tự refund, regrade, cấp quyền hoặc replay. Các command nhạy cảm vẫn đi qua owner validation, quyền operator, preview và audit.
- **Đo giá trị:** time-to-correct-resolution, evidence completeness, unsupported claims, reopen rate và tổng chi phí xử lý.
- **Entry gate:** support workload chứng minh nhu cầu; owner APIs và audit ổn định; có case set thực đã khử định danh. Research read-tools hiện là boundary trên captured observation, cần đánh giá riêng trước khi nối runtime; không coi là production integration có sẵn. [Research read-tools](/F:/khoaluan_final/nexedu/services/ops-evidence-service/src/research/research-read-tools-v2.ts)

### Gate chung cho mọi Agent candidate

Mỗi proposal phải có đủ bảy nội dung: **problem, target user, lý do cần Agent, data/context, risk/boundary, measurement và entry conditions**.

Chỉ mở implementation khi:

- Journey nền và dữ liệu liên quan có current acceptance evidence.
- Có pain point thực cùng baseline deterministic/human/fixed workflow.
- Có test set và hypothesis, success/stop criteria được định nghĩa trước.
- Spike/shadow evaluation được cho phép riêng và cho thấy đủ tiềm năng để làm product pilot.
- Tool access, context scope, privacy, timeout/cost budget, audit và fallback được thiết kế.
- Có owner chịu trách nhiệm đánh giá output và xử lý incident.
- Có quyết định go/no-go cụ thể; roadmap không tự cấp quyền implementation.

Sau implementation, chỉ promote khi controlled pilot chứng minh giá trị thực. Dừng hoặc quay về giải pháp đơn giản hơn nếu lợi ích không đủ bù latency, cost, reviewer burden hoặc quality loss.

Không mặc định:

- **RAG:** chỉ khi task cần truy xuất corpus và cách lấy context hiện có không đủ.
- **MCP:** chỉ khi interoperability/tool reuse có nhu cầu cụ thể.
- **Multi-agent:** chỉ sau so sánh công bằng với single-agent.
- **Framework:** chỉ khi giảm chi phí vận hành/bảo trì thực tế.

## 6. Documentation Rewrite Plan

Cấu trúc canonical giữ như đề xuất trước:

```text
README.md
docs/
  README.md
  product/STRATEGY.md
  product/LEARNING-MODEL.md
  architecture/SYSTEM.md
  research/CHARTER.md
  research/PROTOCOL.md
  roadmap/ROADMAP.md
  status/CAPABILITIES.md
  status/FINDINGS.md
  runbooks/
  evidence/
  decisions/
  archive/
```

| Tài liệu hiện có | Disposition |
|---|---|
| Root README, web README, Auth README | Viết lại/cập nhật current product và runtime truth. |
| `docs/discovery/00-strategic-master-plan.md` | Supersede bằng strategy mới. |
| Discovery `01`–`03` | Archive baseline; chuyển invariant/residual còn đúng sang architecture/status. |
| Discovery `04-finding-registry.md` | Rebaseline, giữ finding IDs và provenance. |
| Discovery `05`, `06`, README | Archive thesis/roadmap cũ; sửa pointers. |
| Phase 1–4 plans/walkthroughs | Giữ lịch sử; chuyển residual cần thiết, không sửa quá khứ thành PASS. |
| Phase 5 plan/status/reproducibility, Phase 6 plan | Archive research direction cũ; tái sử dụng nguyên tắc và assets phù hợp. |
| Phase 7 master, 7.1, 7.2 plan/walkthrough | Sửa authority/status/claim; đối chiếu F1–F9; chuyển residual vào roadmap mới. |
| Phase 7.3 career plan | Defer/supersede; không tự động mở tiếp. |
| `ideas/*`, `plan/*` | Historical research/planning references, không còn authority cạnh tranh. |
| `tasks/*` | Execution queue/pointer hoặc evidence lịch sử với mapping numbering. |
| ADRs | Giữ provenance; bổ sung supersession/applicability khi cần; cập nhật index. |
| Scripts/E2E README | Giữ runbook, sửa commands và phạm vi evidence claims. |
| `AGENTS.md`, `CLAUDE.md` | Đồng bộ working context và pointers; không chứa roadmap cạnh tranh. |

Bổ sung nguyên tắc Agent vào:

- **STRATEGY:** chủ đích đưa AI/Agent vào sản phẩm sau foundation.
- **ROADMAP:** một hướng dài hạn có gate, không tạo phase mới.
- **CHARTER:** AI là experimental extension, không bắt buộc thesis core.
- **SYSTEM:** business truth thuộc owner services; Agent không là nguồn authority.
- **CAPABILITIES:** candidate Agent, maturity, dependency và evidence.
- **PROTOCOL/phase proposal sau này:** bảy câu hỏi và baseline cho use case được chọn.

Chưa cần tài liệu Agent architecture riêng. Chỉ tạo proposal/ADR khi một use case đủ điều kiện.

## 7. Post-Phase-7 Roadmap và verification

| Mốc | Goal/problem | Dependency | Value | Exit gate |
|---|---|---|---|---|
| **Phase 8 — Rebaseline và learning contract** | Thống nhất strategy/status, goal/concept/evidence semantics và pilot domain. | Các scope decisions được approve. | Ngăn implementation tiếp trên assumptions sai. | Canonical docs, capability matrix, content/rubric blueprint và residual disposition hoàn tất. |
| **Phase 9 — Một learning loop hoàn chỉnh** | Sửa F1–F9 liên quan, tạo journey sử dụng được qua UI. | Phase 8. | Product thể hiện đúng đề tài. | Goal → knowledge check → gap → units → practice/review → evidence → next action/goal; không cần API/DB intervention. |
| **Phase 10 — Feasibility và thesis evaluation** | Kiểm chứng usability, content/rubric và effectiveness nếu khả thi. | Phase 9 acceptance; recruitment/reviewer gate. | Có evidence thật và kết luận có giới hạn. | Protocol/readout và promote/hold/revise decision; không bắt buộc kết quả tích cực. |
| **Phase 11 — Goal/path và mastery personalization** | Giảm học thừa, false-ready, prerequisite friction và retrieval burden. | Foundation/evaluation evidence. | Tối ưu theo problem đã quan sát. | Policy thay đổi vượt baseline trên outcome đã chọn, giữ integrity và learner agency. |
| **Định hướng dài hạn AI/Agent — chưa đánh số phase** | Chủ động khai thác các candidate A–E khi có unmet need. | Relevant foundation và Agent entry gates. | Learning/support/content outcomes tốt hơn giải pháp thông thường. | Mỗi use case có proposal, evaluation và promotion riêng; không mở đồng loạt. |

Pilot ban đầu giữ phạm vi: learner đã biết code, một goal về backend command retry/idempotency/error reasoning, content units ngắn và practice thiên về explanation/debugging/verification.

Verification implementation sau này phải bao gồm:

- Goal targets, confidence, correction và mastery policy nhất quán.
- Path closure/pruning, freshness, entitlement và đổi goal.
- Assessment/practical/retrieval ghi evidence đúng version.
- Training và held-out outcomes độc lập.
- Learner/reviewer hoàn thành flow bằng UI qua Kong.
- Accessibility, compatibility, migrations và service tests phù hợp scope.
- Research assignment/exposure, missing outcomes và blind rubric review.
- Với Agent: thêm missing/stale/contradictory context, prompt injection, unauthorized tool requests, answer leakage, unsupported claims, timeout/budget và deterministic fallback.

Agent learner, Instructor hay Admin được ưu tiên theo evidence về nhu cầu và giá trị; không mặc định role nào cũng phải có Agent.

## 8. Decisions và assumptions

**Đã xác nhận trong hội thoại:**

- AI/Multi-Agent không bắt buộc làm trung tâm thesis.
- Pilot ưu tiên learner đã biết code.
- Product foundation trước, Agent sau.
- AI/Agent là hướng phát triển dài hạn có chủ đích, chưa cần phase mới.
- Không dùng Agent chỉ để thể hiện công nghệ.

**Vẫn cần approve trước implementation:**

1. Thesis/product pivot sang goal-oriented learning và verified understanding.
2. Concept/unit quyết định learning journey; course giữ content/commercial role.
3. Pilot domain backend retry/idempotency/error reasoning.
4. Rebaseline status và technical claims Phase 7 theo source.
5. Phase 8 → 9 → 10 là critical path; defer career subsystem và incident-agent benchmark cũ.
6. Canonical documentation structure và supersession mapping.
7. Mức cam kết thực nghiệm sau khi xác nhận timeline, participant và reviewer capacity.

Các candidate Agent chưa phải quyết định chọn giải pháp. Bước được cam kết dài hạn là **chủ động tìm problem, thử giải pháp đơn giản nhất, đo giá trị tăng thêm và chỉ triển khai Agent khi có bằng chứng phù hợp**.
