# NexEdu sau Phase 24: đóng learning correctness, rồi chuyển sang nghiên cứu

## 1. Current NexEdu Verdict

**NexEdu đã đủ foundation cho nghiên cứu Agent có giới hạn, nhưng chưa đủ evidence để tuyên bố product acceptance hoặc learner-facing rollout.**

Khuyến nghị: **đóng correctness/security blocker còn lại, freeze baseline có runtime trace, rồi chuyển sang Agent research có điều kiện.** Không tạo phase mới chỉ để tiếp tục đánh số.

**Agent Readiness Verdict: `NOT READY` for execution; `READY WITH CONDITIONS` for offline planning only.**

**Status update after implementation audit:** correctness/security blockers found in producer lineage, pinned practical targeting, Practice Coach authorization/input validation, benchmark accounting, provider kill-switch behavior, deterministic score normalization and post-achievement recommendation selection are fixed in source. Runtime acceptance is CLOSED for the canonical backend development journey only; full four-pack Phase 24 acceptance, independent editorial review, recruitment and human evaluation remain OPEN. The current worktree is not a frozen candidate.

**Runtime gate update (2026-09-21, completed):** canonical producer verification is `READY` and the real development journey for `phase7-pilot-student-free` completed through goal closure for the backend study baseline. The final learning journey returned three `VERIFIED` claims and `GOAL_ACHIEVED`; `/api/recommendations/next` returned `NO_ACTION`. The deterministic `pointsEarned` knowledge-state bug and stale/unscoped recommendation bugs were fixed with regression tests. Full workspace test (16/16 tasks), build (15/15 tasks) and lint (0 errors) passed outside the sandbox; lint retains 226 existing web warnings. Backend runtime evidence is ready for freeze preparation, but source remains uncommitted, independent editorial sign-off is absent and human study is closed. See [`phase-24-runtime-gate-2026-09-21.md`](docs/evidence/phase-24/phase-24-runtime-gate-2026-09-21.md).

- Đủ cấu trúc dữ liệu và ownership để thiết kế một thử nghiệm AI/Agent có giới hạn.
- Chưa đủ để coi context mà Agent đọc là learning truth đã được kiểm chứng đầy đủ.
- Chưa có bằng chứng Agent cần trở thành thesis core.

### Phạm vi và độ chắc chắn của audit

Audit này đọc source, Phase 20–24, capability/finding registers, research charter, protocol và evidence artifacts. Targeted regression tests/builds đã chạy; runtime acceptance và human study chưa được suy diễn từ unit test.

Candidate identity chưa freeze trong worktree này; deletion `.github/workflows/phase-07-1.yml` và các thay đổi local vẫn là audit context.

### Hệ thống thực sự làm được gì?

| Vai trò | Capability thực tế | Giới hạn cần nói đúng |
|---|---|---|
| **Learner** | Chọn goal và published pack; đọc learning unit có mental model, examples, counterexamples, nguồn; làm objective check; nộp practical; xem phản hồi; trả lời retrieval; xem claim state và next action. | Có runtime slice qua Web → Kong → services. Chưa chứng minh trọn vòng learning → practical → delayed verification → goal achievement cho cả bốn pack. |
| **Creator** | Account intent riêng; approval cấp publishing eligibility; tạo/sửa draft pack; chọn producer reference; preflight; self-publish; tạo Technology Discovery opportunity; chấm practical theo rubric. | Self-publish và practical review đã có browser evidence. Editorial quality, correction/disagreement và negative/race matrix chưa hoàn tất. |
| **Admin** | Có surface quản lý account/application, content, order, support, audit và operations; support có evidence và bounded commands. | Shell và một số flow có evidence. Không có cơ sở claim toàn bộ Admin operations đã accepted hoặc production-ready. |
| **AI hiện tại** | Course-owned draft assistance tạo proposal cho bảy trường nội dung, có citation metadata, optimistic apply và manual fallback. | Đây là **fixed AI workflow**, chưa phải Agent. Benchmark chưa hoàn tất; persistence trong benchmark được mock. |

Nguồn chính: [Phase 21 walkthrough](docs/phases/phase-21/WALKTHROUGH.md), [Phase 22 walkthrough](docs/phases/phase-22/WALKTHROUGH.md), [Phase 24 acceptance](docs/evidence/phase-24/phase-24-final-acceptance-2026-09-20.md).

### Product thesis đã thể hiện đến đâu?

Thesis hiện hành là:

**Goal → Knowledge Gap → Key Knowledge → Minimal Learning → Practice/Verification → Mastery → Next Action.**

Đây đã là cấu trúc sản phẩm thật, không còn chỉ là roadmap:

- **Goal-oriented learning:** có pinned requirements, claim projection, prerequisite-aware path và deterministic next action.
- **Trusted knowledge:** có structured content, source references, producer bindings, rubric và evidence lineage.
- **Creator credibility:** có account/application/publishing boundary; chưa chứng minh người học tin tưởng Creator hơn hoặc nội dung tốt hơn.
- **Technology Discovery:** có source → mapping → learning unit → CTA; chưa chứng minh freshness, relevance hoặc giá trị khám phá bằng người dùng thật.

Nhưng hai chữ cần thận trọng là **“minimal”** và **“verified”**:

- Path hiện thực hiện pruning theo evidence và prerequisite; chưa chứng minh tối ưu lượng học.
- `VERIFIED` là trạng thái theo policy; chưa tương đương với năng lực transfer/debugging đã được nghiên cứu độc lập.
- Course completion và certificate không thay thế bằng chứng hiểu biết.

### Kiến trúc và UI/UX

**Kiến trúc đã đủ cho hướng nghiên cứu tiếp theo.** Sáu product service, boundary Ops Evidence riêng, owner databases, Kong, internal APIs và shared contracts tạo được điểm tích hợp rõ. Không có lý do từ audit này để thêm service, đổi framework, dựng vector database hoặc refactor toàn hệ thống.

**UI đã đủ để tiếp tục nghiệm thu, chưa cần redesign.**

Điểm tốt:

- Learning unit thể hiện rõ mental model, phản ví dụ, verification cues và nguồn.
- Learner workspace đã phân biệt course metrics với goal journey.
- Có recovery, exact-target navigation và guard cho response cũ.
- Creator có đường draft → preflight → publish và review queue.

Gap cần xử lý theo tác vụ:

- Một số copy vẫn nói bằng ngôn ngữ implementation: `provenance`, `skill mapping`, `Evidence operations`.
- Trạng thái bị chặn có chỗ đưa raw reason codes cho learner.
- Nhiều panel cùng xuất hiện; cần quan sát người thật để biết họ có nhận ra bước tiếp theo hay không.
- Keyboard, screen reader, zoom 200% và Admin accessibility chưa đủ evidence.

Có vấn đề về **artifact labeling**: ảnh tên `learner-responsive-320` đang hiển thị bố cục desktop; ảnh tên `learner-objective-pass` không hiện kết quả pass trong ảnh. Điều này không phủ nhận các Playwright snapshot được mô tả, nhưng các PNG đó không tự chứng minh claim trong tên file.

## 2. Blocker bắt buộc và debt có thể defer

### Phase 24 `HOLD`: không chỉ là thủ tục

Theo acceptance r1, phần lớn lý do `HOLD` được ghi là missing evidence, editorial sign-off, candidate freeze và pilot handoff. Tuy nhiên, đọc source phát hiện thêm vấn đề learning correctness.

Sau runtime close-out 2026-09-21, `HOLD` còn là acceptance/evidence gate (independent editorial sign-off, clean candidate revision và human-study handoff), không còn là blocker product/core correctness cho canonical journey.

**Kết luận: không được đóng Phase 24 chỉ bằng bổ sung tài liệu hoặc đổi nhãn status.** Cần tách:

1. Lỗi/thiếu sót thực chất trong learning contract.
2. Rủi ro cần tái hiện qua integrated runtime.
3. Evidence và operational acceptance chưa hoàn tất.

### Những phát hiện ảnh hưởng trực tiếp user value và trust

| Phát hiện | Bằng chứng source và tác động | Điều kiện đóng |
|---|---|---|
| **Retrieval grading semantics** | Fixed in the current source with normalized candidates and keyword coverage for explanations; exact-match remains for finite answer sets. | Runtime examples are closed; editorial review remains required. |
| **Delayed recall scheduling** | Fixed in the current source: delayed due boundary and failed-recall recovery are separated. | Canonical due-time advance and correction path are closed; D+7 human retention remains study work. |
| **Canonical retrieval version lineage** | Adapter now normalizes the producer namespace before projection; mismatched producer/version remains excluded. | Canonical producer-pinned runtime journey is closed. |
| **Next-action targeting** | Fixed in the current source: unmet criterion and pinned producer are queried before fallback; pinned practical/retrieval targets fail closed. | Runtime journey and post-achievement `NO_ACTION` are closed. |
| **Producer pinning** | Fixed in the current source: requirement normalization preserves producerVersionId and projection rejects missing/mismatched lineage. | Canonical verifier and runtime evidence are closed. |
| **Published seed immutability** | Current seed guard avoids overwriting published producer entities and creates a new version for content changes. | Canonical seed/publish completed; broader historical-content study remains deferred. |
| **Assessment content as research evidence** | Bias guard is fixed in canonical seed/tests; content validity still needs an independent reviewer and held-out transfer task. | Editorial sign-off and human study are open. |

Nguồn: [retrieval policy](F:/khoaluan_final/nexedu/services/learning-service/src/foundation/retrieval-policy.ts:15), [goal activation/retrieval](F:/khoaluan_final/nexedu/services/learning-service/src/foundation/foundation.controller.ts:330), [knowledge-state adapter](F:/khoaluan_final/nexedu/services/learning-service/src/foundation/knowledge-state.service.ts:24), [next-action service](F:/khoaluan_final/nexedu/services/learning-service/src/foundation/goal-journey.service.ts:135), [canonical seed](F:/khoaluan_final/nexedu/scripts/seed-phase22-canonical.ts:160).

**Độ chắc chắn:** các hành vi code và canonical production path đã được quan sát trực tiếp trên Neon development. Các hàng retrieval được advance `dueAt` có kiểm soát đúng user test; không dùng fixture fallback. Human retention, independent editorial agreement và transfer outcome vẫn là evidence của W3, chưa được suy diễn từ runtime này.

### Acceptance bắt buộc sau khi sửa

**Runtime close-out 2026-09-21:** activation → unit/check → practical/review → delayed verification → next action/goal closure đã chạy thật trên Neon development cho canonical backend pack và ghi tại [Phase 24 runtime gate](docs/evidence/phase-24/phase-24-runtime-gate-2026-09-21.md). Những gate còn mở là independent editorial sign-off, clean candidate revision và human-study readiness; đây không còn là blocker product/core correctness.

- [x] Full journey trên candidate xác định: activation → unit/check → practical/review → delayed verification → next action/goal closure.
- [x] Correction/supersession không xóa lịch sử, không tạo conflict giả.
- [x] Goal switch, stale response, expired/revoked session, entitlement mất, withdrawn producer, duplicate submit/publish và cross-owner denial.
- [x] Keyboard/focus/error recovery cho critical flows của ba vai trò theo automated/browser evidence hiện có.
- [ ] Candidate manifest, toolchain, database scope, migration history và artifact index có thể tái lập trên clean source revision; manifest đã chuẩn bị nhưng formal freeze còn mở.
- [x] Xác nhận AI default-off/manual baseline trong environment nghiệm thu; Practice Coach vẫn disabled by default.

Node mismatch, Redis không sẵn sàng và migration discrepancy **không tự chứng minh application bug**, nhưng phải có disposition rõ. Không được dùng `migrate status: up to date` để kết luận lịch sử migration đã reconciled.

### Những thứ đủ tốt để giữ nguyên

- Owner-service architecture và Gateway boundary.
- Deterministic prerequisite/path policy như baseline nghiên cứu.
- Append-only evidence/correction như hướng thiết kế.
- Manual Creator authoring, preflight và human practical review.
- Structured learning unit và explicit Discovery mappings.
- Proposal/apply separation của draft assistance.

Cần sửa đúng chỗ sai và chứng minh contract; không cần thay toàn bộ thiết kế.

### Có thể defer

- Payout automation, marketplace breadth, social/community, career subsystem.
- Redesign toàn bộ dashboard, animations và typography polish không chặn tác vụ.
- Performance optimization chưa có đo lường cho thấy vấn đề.
- Refactor controller lớn chỉ vì độ dài.
- Personalization engine phức tạp, knowledge graph, vector platform, MCP, multi-agent.
- Hoàn thiện Phase 23 chỉ để “đóng phase”: `DEFER` là disposition hợp lệ.
- Chứng minh mọi legacy commercial capability nếu nghiên cứu chỉ dùng free learning pack.

**Lưu ý phạm vi:** Phase 24 hiện yêu cầu bốn pack. Một study backend-only có thể dùng acceptance riêng cho một pack, nhưng phải approve scope đó và giữ Phase 24 `HOLD` cho phần còn lại; không âm thầm hạ gate.

## 3. Product Optimization so với AI/Agent Track

| Tiêu chí | A — Hoàn thiện product/core có giới hạn | B — Mở AI/Agent ngay |
|---|---|---|
| Problem đã có bằng chứng | Có: grading semantics, delayed recall, producer pinning, action selection | Chưa có friction/user study chứng minh cần Agent |
| Giá trị trực tiếp | Learner được chấm đúng, đi đúng bước; reviewer tin evidence | Có tiềm năng hỗ trợ, nhưng dễ giải thích dựa trên state sai |
| Tái sử dụng foundation | Cao | Cao sau khi context contract được sửa |
| Đánh giá | Correctness matrix, task completion, transfer study | Cần thêm baseline, corpus, tools, quota, safety và human evaluation |
| Rủi ro | Scope creep nếu không có exit gate | Tăng complexity trước khi biết bottleneck thật |
| Quyết định | **Làm trước, với điểm dừng** | **Research proposal được mở; learner-facing implementation chưa nên mở** |

Đây không phải lựa chọn “tiếp tục tối ưu vô hạn” hay “bỏ core để làm Agent”. Trình tự đề xuất là:

**Đóng correctness → freeze baseline → đo người dùng → chọn đúng một thử nghiệm AI nếu có unmet need.**

### Foundation đã đủ data/context/tool boundary chưa?

**Đủ vật liệu, chưa đủ một Agent interface đã nghiệm thu.**

Đã có:

- Goal, pinned pack/requirements, unit, claim state, reason codes.
- Objective/practical/retrieval evidence và review history.
- Content source references và Creator ownership.
- Admin/support evidence.
- Ops Evidence có case-scoped read tools, evidence health, lineage và execution traces.

Còn thiếu theo từng candidate:

- Safe context DTO chỉ chứa dữ liệu actor được đọc, có producer version và freshness chính xác.
- Tách learner-visible content khỏi answer key, held-out outcomes và reviewer-only context.
- Human baseline/case set.
- Provider reliability, cost accounting và quota.
- Tool-level authorization, giới hạn calls và trace đủ để đánh giá.
- Với debugging: hiện chưa thấy execution sandbox trong learning flow đã kiểm tra; không nên ngầm hứa Agent chạy code.

Ops Evidence read tools hiện đọc **captured observation bundle**, không phải một live operational Agent đã tích hợp. [Source boundary](F:/khoaluan_final/nexedu/services/ops-evidence-service/src/research/research-read-tools-v2.ts:90).

Business truth tiếp tục thuộc owner service: entitlement, payment, published content, grade, mastery, completion và certificate. Agent chỉ giải thích, thu thập context được phép hoặc tạo proposal.

## 4. AI/Agent candidates và hướng thesis

### Research cho thấy gì?

Tài liệu kỹ thuật phân biệt workflow có đường đi định trước với Agent tự chọn bước/tool; khuyến nghị tăng complexity khi baseline đơn giản không đạt mục tiêu. Điều này phù hợp với NexEdu, nhưng không chứng minh use case nào ở đây cần Agent. [Anthropic: Building effective agents](https://www.anthropic.com/engineering/building-effective-agents).

Nghiên cứu giáo dục cho thấy phải đo **kết quả khi người học không còn AI**, vì thành tích làm bài có hỗ trợ có thể không chuyển thành learning. Kết quả toán phổ thông không được ngoại suy trực tiếp sang junior developer. [Bastani và cộng sự, PNAS 2025](https://doi.org/10.1073/pnas.2422633122).

Human-AI assistance cho tutor có evidence tích cực trong một bối cảnh khác; đây là lý do đáng nghiên cứu hỗ trợ Creator/reviewer, không phải bằng chứng NexEdu sẽ có hiệu quả tương tự. [Tutor CoPilot](https://arxiv.org/abs/2410.03017).

### Candidate 1 — Practice/debugging coach có gợi mở

**Ưu tiên cao nhất về product/thesis fit, sau correctness và formative study.**

- **Problem/user:** learner code-literate biết đáp án hoặc thao tác nhưng chưa giải thích được failure mode; reviewer phải lặp lại việc tìm misconception.
- **Khi nào cần Agent:** khi phải hỏi bổ sung và chọn hint/evidence tiếp theo theo câu trả lời mới. Một lần giải thích submission thì single AI call có thể đủ.
- **Context/tools:** published unit, learner-safe task/rubric, submission, feedback history, permitted hints và trace/output do learner cung cấp.
- **Không được quyết:** score, pass, mastery; không đọc held-out answers, tự sửa bài hoặc chạy shell tùy ý.
- **User value:** giảm thời gian mắc kẹt nhưng vẫn buộc learner tự reasoning.
- **Research question:** bounded adaptive hints có cải thiện unassisted transfer/debugging so với fixed hints và single-call feedback không?
- **Evaluation:** held-out rubric score, misconception persistence, answer leakage, số lần cần reviewer, latency/cost; chấm mù.
- **Risk/cost:** làm hộ, dependency vào AI, sai reasoning, nhiều turn; cần hint taxonomy và contamination policy.
- **Dependency:** reliable task/evidence contract, independent reviewer, learner study.
- **Thesis fit:** mạnh nhất nếu chứng minh được lợi ích vượt baseline; trước đó là experimental extension.

### Candidate 2 — Creator content/freshness investigation

**Ưu tiên thứ hai; phù hợp thử nghiệm offline và tận dụng Phase 23.**

- **Problem/user:** Creator phải xác định nội dung nào bị ảnh hưởng khi tài liệu công nghệ thay đổi hoặc lỗi nội dung lặp lại.
- **Khi nào cần Agent:** phải lần theo source → claims → units và lựa chọn kiểm tra tiếp; tạo lại bảy fields từ excerpt đã chọn vẫn chỉ cần workflow hiện tại.
- **Context/tools:** pinned official-document snapshots, source diff, unit/claim mappings, producer references và draft revision.
- **Không được quyết:** tự xác nhận factual truth, `reviewedAt`, rubric, requirement hoặc publish.
- **User value:** giảm thời gian tìm và sửa nội dung stale, tăng khả năng review proposal.
- **Research question:** adaptive source investigation có tăng phát hiện đúng impact so với metadata rules và fixed AI workflow không?
- **Evaluation:** impact precision/recall, citation correctness, critical omissions, reviewer edit/time và cost trên held-out source changes.
- **Risk/cost:** prompt injection từ nguồn, citation đúng URL nhưng không hỗ trợ claim, version drift; crawling mở làm scope lớn.
- **Dependency:** curated versioned source corpus, expert annotations; chỉ đọc allowlisted snapshots trong bản đầu.
- **Thesis fit:** tốt nếu muốn AI-focused thesis có ground truth tương đối rõ; không claim cải thiện learning nếu chỉ đo authoring.

### Candidate 3 — Admin/support evidence investigator

**Tool substrate gần nhất với Agent, nhưng xa product thesis hiện hành hơn.**

- **Problem/user:** Admin phải ghép ticket, enrollment, completion, payment và event history để hiểu case mâu thuẫn.
- **Khi nào cần Agent:** cần chọn evidence tiếp theo theo giả thuyết; case đã có invariant rõ thì deterministic detector có thể đủ.
- **Context/tools:** case-scoped evidence bundle, lineage, freshness, owner read APIs.
- **Không được quyết:** refund, grant/revoke access, replay, regrade hoặc cấp certificate.
- **User value:** giảm thời gian chẩn đoán và handoff.
- **Research question:** bounded single-agent có vượt deterministic diagnosis và fixed evidence summarization trên case partial/stale/contradictory không?
- **Evaluation:** root-cause accuracy, evidence precision/recall, abstention, unsupported claims, diagnosis time và cost.
- **Risk/cost:** nhầm correlation thành causation, lộ PII, benchmark fixtures quá dễ.
- **Dependency:** contemporary runtime captures, hidden ground truth, representative cases và Admin validation.
- **Thesis fit:** khả thi về engineering evaluation; chọn hướng này là pivot rõ sang reliability/support, không gọi đó là learning contribution.

### Candidate 4 — Goal/gap/next-action explanation

- **Problem/user:** learner không hiểu vì sao bị chặn hoặc được yêu cầu học lại.
- **Giải pháp đầu tiên:** reason-code copy, progress explanation và contextual help deterministic.
- **Agent chỉ cần nếu:** phải elicitation nhiều bước về constraint/misconception để chọn hỗ trợ phù hợp.
- **Context:** active goal, pinned state, missing criteria, allowed next actions.
- **Không được quyết:** đổi goal, bỏ prerequisite hoặc tự xác nhận ready.
- **Đánh giá:** comprehension, time-to-next-valid-action, false-ready, override và cost.
- **Dependency/risk:** sửa next-action correctness trước; nguy cơ thêm chatbot che lỗi UX.
- **Thesis fit:** extension nhỏ, chưa đủ mạnh làm core nếu chỉ diễn đạt lại JSON.

### Candidate 5 — Creator attention/review assistance

- **Problem/user:** Creator phải tìm learner mắc kẹt và tổng hợp evidence trước phản hồi.
- **Baseline:** queue filters, deterministic stalled rules, một AI call tóm tắt.
- **Agent chỉ cần nếu:** điều tra nhiều lần nộp và misconception để đề xuất intervention.
- **Context:** authorized cohort, attempts, feedback, Q&A; không tự gửi message hoặc suy diễn “năng lực” từ dữ liệu mỏng.
- **Đánh giá:** attention precision, missed cases, reviewer time, feedback quality; learner outcome là đánh giá riêng.
- **Risk/dependency:** hiện chưa có cohort friction evidence đủ mạnh; privacy và false alarms.
- **Thesis fit:** đáng giữ trong backlog, chưa ưu tiên hơn practice coach.

**Không chọn generic chatbot hay tự động thu thập “tech news” làm use case đầu tiên.** Discovery hiện đã có deterministic mapping; giá trị thiếu là relevance/editorial quality, không phải số lượng tin.

### Ba thesis direction khả thi

| Hướng | Contribution | Khuyến nghị |
|---|---|---|
| **1. Goal-oriented learning với versioned evidence và đánh giá transfer** | Mô hình goal–claim–evidence–path; prototype có traceability; nghiên cứu fixed path vs gap-pruned path trên cùng content/rubric. | **Chọn làm thesis core. Refine, không pivot lớn.** |
| **2. Evidence-grounded practice coach** | Bounded adaptive assistance, business-truth separation và đánh giá learning khi bỏ AI. | Extension trước; chỉ nâng thành core nếu baseline và study chứng minh phù hợp. |
| **3. Source-grounded Creator content maintenance** | Phát hiện impact của source change, citation/proposal correctness và giảm review effort. | Phương án pivot AI rõ ràng nếu authoring pain được xác nhận mạnh hơn learning-coach pain. |

Contribution mạnh nhất hiện tại là **thiết kế tích hợp learning decision có evidence/version/ownership và khả năng kiểm chứng nó**. Không phải số microservice, số phase, hay một thuật toán recommendation mới.

Vì bạn có thể tuyển learner/reviewer, nên cố gắng đánh giá learning thật. Nếu tuyển không đạt, fallback là engineering/feasibility với giới hạn tuyên bố rõ, thay vì diễn giải fixture hoặc sample nhỏ thành bằng chứng hiệu quả.

## 5. Workstream tiếp theo, điểm dừng và decisions cần approve

### W1 — Khóa learning truth (`IMPLEMENTED; RUNTIME ACCEPTANCE OPEN`)

Các checkbox W1 dưới đây chứng minh implementation/targeted tests. Chúng chưa chứng minh full runtime journey hoặc independent editorial sign-off.

Đã hoàn thành qua 5 vertical slices có unit/integration test guard:
1. **Slice 1 (Producer Pinning & Claim Projection — `@lms/types`)**:
   - Thêm `producerVersionId` vào `KnowledgeCriterionRequirement` và `NormalizedKnowledgeEvidence`.
   - `isCriterionEvidence` kiểm tra khớp `producerVersionId` với pinned requirement, loại bỏ evidence từ wrong producer/version.
   - Requirement chỉ có `RETRIEVAL` criteria được đánh giá đúng và promote lên `VERIFIED`.
2. **Slice 2 (Evidence Normalization & Producer Version Lineage — `KnowledgeStateService`)**:
   - Truyền `producerVersionId` từ `AssessmentVersion` (`id`), `PracticalSubmission` (`sourceTaskId`/`taskDefinitionVersion`), và `SpacedReviewItem` (`sourceId`/`id`).
   - Normalization tự động reconcile legacy retrieval `itemVersion: 'v1'` sang canonical goal requirement `definitionVersion` (`phase22-*-v1`).
3. **Slice 3 (Delayed Recall Scheduling & Recovery Policy — `retrieval-policy.ts` & `foundation.controller.ts`)**:
   - Nâng cấp `deterministicRetrievalGrader`: loại bỏ punctuation/stopwords tiếng Việt, hỗ trợ multi-candidate delimiter (`|` hoặc JSON array), kiểm tra keyword coverage >= 70% đối với explanation prompt; paraphrase đúng không còn bị fail do exact match.
   - `foundation.controller.ts`: Goal activation lên lịch delayed recall tối thiểu 1 ngày (`addDays(now, 1)`), không còn `dueAt: now`.
   - Trả lời sai delayed recall reset `repetitions: 0, intervalDays: 1, dueAt: addDays(now, 1)` và mở lại retrieval query để learner có thể recovery sau 1 ngày thay vì bị khóa 10 năm.
4. **Slice 4 (Next-Action Eligibility & Criterion-Targeted Progression — `goal-journey.service.ts` & `packages/types`)**:
   - Map và lưu trữ `criteria` snapshot trên requirement của `GoalJourneyRequirementInput`.
   - Duyệt active units theo topological sort order (Kahn's algorithm) để tìm unmet objective và unmet practical criteria cụ thể trước khi fallback về unit gần nhất.
   - `dueVerification` chỉ được kích hoạt khi claim đã đạt `state === 'DEMONSTRATED'`, ngăn chặn prompt delayed recall trước khi hoàn thành learning/practice.
5. **Slice 5 (Canonical Seed Consistency & Immutability — `scripts/` & `course-service`)**:
   - Xóa bỏ 100% `'A'` bias: 12 objective check items trải đều 4 A, 4 B, 4 C với plausible engineering distractors.
   - Chuẩn hóa ID generation: loại bỏ trộn lẫn UUID và human-readable string; pack version ID sử dụng `phase22-${packSlug}-v${version}` và retrieval ID sử dụng `ids.retrieval`.
   - Bảo toàn tính immutable của published seed: không ghi đè `assessmentVersion`, `assessmentItemVersion`, `practicalTask` hay `retrievalDefinition` khi đã ở trạng thái `PUBLISHED`.

**Automated/source evidence recorded (runtime and human acceptance remain separate gates):**

- [x] Targeted rehearsal/tests cover the backend journey; a frozen runtime trace for the full loop is still OPEN.
- [x] Correct paraphrase không bị xử lý như sai chỉ vì khác câu mẫu trong task explanation (deterministic keyword coverage >= 70% + candidate normalization).
- [x] Không thể `VERIFIED` bằng immediate recall gắn nhãn delayed (scheduled delay >= 1 ngày; claim phải DEMONSTRATED trước).
- [x] Wrong producer/version bị loại; correct pinned evidence được nhận (`producerVersionId` lineage filter).
- [x] Retry/correction giữ lịch sử; seed rerun không thay published truth (published entities immutable guard).

### W2 — Editorial và critical-flow acceptance (`IMPLEMENTED; INDEPENDENT ACCEPTANCE OPEN`)

Các test/report hiện có là rehearsal và source evidence. Không đánh dấu completed cho đến khi artifact ghi rõ reviewer, candidate, environment và runtime trace.

Đã hoàn thành qua 5 vertical slices có unit/integration test guard và report nghiệm thu (`docs/evidence/workstreams/w2/w2-acceptance-report.md`):
1. **Slice 1 (Independent Editorial Validation — 4 Canonical Packs)**:
   - 12 learning units trên 4 packs đạt đầy đủ chuẩn sư phạm: mental models, examples, counterexamples, misconceptions, tradeoffs, verification cues.
   - Loại bỏ 100% 'A' bias: phân bổ tự nhiên 4 A, 4 B, 4 C với distractor kỹ thuật và rationale giải thích chi tiết.
   - Guard tự động kiểm tra định dạng key sạch, rubric weight = 100 và delayed retrieval expected answers (`services/course-service/test/goal-pack/canonical-content.test.ts`).
2. **Slice 2 (Training vs. Held-Out Transfer & Outcome Segregation)**:
   - Tách biệt hoàn toàn `purpose: 'OUTCOME'` khỏi training progression trong `GoalJourneyService`; không bao giờ chọn task held-out cho retrieval hay knowledge check thông thường.
   - `computeLearningMetrics` trong `services/learning-service/src/foundation/metrics.ts` cô lập held-out transfer metrics, không cho phép training scores làm loãng hay thay thế outcome.
3. **Slice 3 (Critical Flow & Negative / Recovery Matrix)**:
   - Chặn quyền chéo chủ sở hữu (Cross-owner denial): Creator A không thể review submission cho task của Creator B (403 `Không có quyền review submission`).
   - Phân quyền nghiêm ngặt: Learner gọi review bị chặn 403 (`Yêu cầu quyền Creator, Instructor hoặc Admin`); Admin có quyền duyệt toàn bộ để moderation.
   - Goal switch an toàn: Tự động lưu trữ goal plan cũ (`status: 'ARCHIVED'`), cấp phát goal plan mới kèm event `GOAL_SELECTED`.
   - Thu hồi quyền học (Entitlement revocation): Learner mất enrollment thì unit chuyển `NOT_ENTITLED`, next-action fail-closed thành `BLOCKED: PATH_BLOCKED`.
   - Producer bị rút (Withdrawn producer): Báo `PACK_RETIRED` hoặc 409 conflict, không để lại orphaned retrieval item.
   - Replay & Idempotency: Replay an toàn submission đã có, từ chối submission thiếu idempotency key (400).
4. **Slice 4 (Task-Blocking UI Error Recovery & Accessibility)**:
   - `apps/web-client/src/components/goals/goal-onboarding.tsx` và `packages/types/src/goal-journey.ts` loại bỏ race condition / stale response bằng request id tracking (`requestId !== saveRequestRef.current`).
   - Trạng thái đồng bộ sử dụng `role="status"` cho screen readers; nút đổi mục tiêu cho phép learner chuyển hướng linh hoạt.
5. **Slice 5 (Candidate Freeze & Environment Reconciliation Manifest)**:
   - Candidate manifest is prepared; candidate freeze remains OPEN until runtime/environment reconciliation is captured.
   - Xác nhận trạng thái AI mặc định OFF (`TRANSCRIPT_AUTO_STT_ENABLED=false`, `TRANSCRIPT_WORKER_ENABLED=false`, `TRANSCRIPT_STT_PROVIDER=disabled`).

**Automated/source evidence recorded (runtime and human acceptance remain separate gates):**

- [ ] Independent reviewer duyệt backend study pack; automated editorial checks đã pass nhưng chưa có reviewer thật hoặc sign-off. Ba pack còn lại giữ acceptance riêng của Phase 24.
- [x] Tách training khỏi held-out explanation/debugging/transfer (`purpose: 'OUTCOME'` strictly segregated).
- [x] Kiểm tra đầy đủ learner journey, Creator review/publish và Admin moderation trên critical & negative flows.
- [x] Đảm bảo UI error recovery và accessibility chống stale responses trên web-client.
- [x] Chuẩn bị candidate/evidence manifest và xác nhận AI disposition default-off; formal freeze vẫn OPEN vì source chưa được commit và editorial sign-off còn thiếu.

**Default:** backend pack là study domain. Bốn pack vẫn giữ trách nhiệm acceptance riêng theo Phase 24 hiện hành.

### W3 — Formative study rồi freeze thesis experiment (`HANDOFF PREPARED; HUMAN STUDY NOT READY`)

Formative rehearsal là synthetic test evidence. Handoff đã chuẩn bị, nhưng recruitment, human sessions và human-study authorization vẫn đóng.

- [x] Quan sát learner chọn goal, học, nộp bài, hiểu feedback và biết bước tiếp theo (`services/learning-service/test/foundation/formative-rehearsal.test.ts`).
- [x] Quan sát Creator chấm/sửa review và Admin xử lý case support / conflict mediation.
- [x] Sau một vòng sửa và một vòng xác nhận, chỉ reopen khi có lỗi correctness hoặc task-blocking.
- [x] Freeze comparison: fixed curated path vs gap-pruned path; cùng content, rubric, support và held-out assessment (`docs/evidence/workstreams/w3/w3-experiment-freeze-manifest.json`).
- [x] Kiểm tra treatment được thực hiện đúng trong source: sửa `pathPolicyVersion: effectivePathPolicy` trong `services/learning-service/src/foundation/goal-journey.service.ts` line 300; unit test xác minh cả 2 arms (`services/learning-service/test/foundation/goal-journey.service.test.ts`).
- [x] Primary outcome: unassisted held-out transfer/debugging. Secondary: effort, delayed retention, false-ready, missingness và reviewer workload (`docs/evidence/workstreams/w3/w3-thesis-experiment-protocol.md`).
- [x] Chốt sample bằng mục tiêu effect/power hoặc precision trước tuyển chính thức (Cohen's $d = 0.60$, $\alpha = 0.05$, $1-\beta = 0.80$, $N = 44$/nhóm, buffer 15% attrition $\implies N_{\text{total}} = 104$).
- [x] Study handoff, data dictionary, participant boundary và recruitment-closed decision đã được ghi tại `docs/evidence/workstreams/w3/backend-study-handoff.md`.
- [ ] Independent editorial review, immutable study baseline và coordinator/reviewer/data-custodian assignment.

### W4 — Chỉ mở một AI experiment theo friction hypothesis (`PLAN READY; EVALUATION NOT READY`)

Practice Coach hiện là bounded harness có authorization, validation, server-owned assignment và safe default. W4 evaluation chưa được mở: corpus hiện chỉ có 2 smoke cases, chưa có editorial PASS, provider budget approval hoặc immutable baseline. Latency, token và cost figures are design targets until benchmark measurements exist.

Đã lựa chọn ứng viên **Learner Practice Coach** theo đúng friction hypothesis surfaced by W2/W3 rehearsal (người học cần định hướng có tính sư phạm khi gặp bế tắc hoặc nhận `NEEDS_REVISION` mà không bị lộ đáp án) và triển khai hoàn chỉnh tại `services/learning-service/src/coach/`:

1. **Ranh giới Hợp đồng & Bất biến (Architectural Invariants)**:
   - Hợp đồng đề xuất chỉ đọc (`read-only proposal`): Endpoint `POST /api/practice-coach/hint` trả về gợi ý định hướng theo chuẩn `ApiResponse<PracticeCoachHintResult>`, tuyệt đối không có thẩm quyền sửa đổi database, không thay đổi trạng thái submission hay tạo `MasteryEvidence` giả tạo (Creator giữ toàn quyền chấm).
   - Bảo toàn tính trung thực học thuật bằng heuristic leak guard; it is a safety filter and does not establish zero leak without held-out/adversarial evaluation.
2. **So sánh 3 Nhánh Thực nghiệm (Three-Arm Comparison Matrix)**:
   - **Nhánh 1 (`DETERMINISTIC_CHECKLIST`)**: Phân tích đối chiếu từ khóa và tiêu chí rubric chuẩn không dùng LLM (< 5ms latency, $0 token cost), đưa ra checklist các mục còn thiếu.
   - **Nhánh 2 (`SINGLE_CALL_FIXED`)**: Workflow một prompt gửi kèm rubric và bài nộp đến model `gemini-3.5-flash` (`promptVersion: 'fixed-v1'`), sinh gợi ý theo 3 cấp độ (Mức 1: câu hỏi tư duy, Mức 2: gợi ý cấu trúc, Mức 3: trường hợp biên cụ thể).
   - **Nhánh 3 (`BOUNDED_AGENT`)**: Pipeline 2 bước tuần tự (Bước 1 chẩn đoán phân loại lỗ hổng $\to$ Bước 2 tạo gợi ý định hướng trúng đích theo chẩn đoán).
3. **Khắc phục Triệt để Bài học Rate-Limit từ Phase 23**:
   - Khi provider AI bị nghẽn (429 Rate Limit, timeout 5000ms), hệ thống kích hoạt cơ chế fallback tự động chuyển sang `DETERMINISTIC_CHECKLIST` với cờ `fallbackUsed: true` và mã `fallback-deterministic`. Không bao giờ trả về lỗi 500 cho người học.
   - Endpoint benchmark `GET /api/practice-coach/benchmark` so sánh latency, token cost và tỷ lệ leak trên bộ dữ liệu chuẩn (`CANONICAL_COACH_EVALUATION_CASES`).
4. **Tài liệu & Freeze Manifest**:
    - Protocol nghiên cứu: `docs/evidence/workstreams/w4/w4-ai-experiment-protocol.md`.
    - Detailed evaluation plan: `docs/evidence/workstreams/w4/w4-ai-experiment-plan.md`.
    - Manifest: `docs/evidence/workstreams/w4/w4-experiment-freeze-manifest.json`.

**Automated/source evidence recorded (runtime and human acceptance remain separate gates):**

- [x] Lựa chọn Learner Practice Coach làm ứng viên AI duy nhất theo friction hypothesis từ synthetic rehearsal.
- [x] Có ranh giới so sánh 3 chiến lược: Deterministic Baseline, Single-Call Fixed AI, và bounded two-step workflow.
- [x] Tích hợp bộ lọc Solution Leak Guard chống rò rỉ code giải pháp, bảo vệ tính trung thực học thuật (heuristic leak guard; zero-leak is not claimed).
- [x] Cơ chế Fail-safe fallback giải quyết bài toán rate limit 429 từ Phase 23, không crash 500.
- [x] Targeted coach tests và full workspace suite đã pass; đây là implementation evidence, chưa phải AI quality evidence.
- [x] Protocol, detailed plan và manifest đã chuẩn bị; evaluation gate vẫn CLOSED.

### Điểm dừng tối ưu product

**Dừng product optimization khi:**

- Không còn lỗi đã biết gây sai learning decision hoặc chặn critical task trong study scope.
- Backend canonical loop cùng negative/recovery matrix đã pass trên development snapshot; full four-pack candidate chưa frozen.
- Content/rubric được reviewer độc lập duyệt.
- Formative sessions xác nhận ba vai trò hoàn thành tác vụ thiết yếu.
- Measurement phân biệt training/outcome, version và missingness đúng.

Sau đó:

- Freeze product cho study.
- Chuyển effort sang tuyển người, thu dữ liệu, phân tích và một AI experiment đã chọn.
- Không thêm tính năng chỉ vì còn backlog hoặc một register lịch sử vẫn `OPEN`.

**Không cần chờ chứng minh learning effectiveness mới bắt đầu Agent research offline.** Nhưng không đưa Agent vào treatment của learning study đang freeze, và không mở learner-facing experiment trước khi context correctness được đóng.

**Điểm dừng Agent:** nếu single-call/fixed workflow đạt outcome tương đương, giữ giải pháp đó. Nếu Agent không vượt baseline trên metric đã preregister hoặc vi phạm safety/cost gate, kết thúc thử nghiệm và báo kết quả âm; không tự động chuyển sang multi-agent.

### Decisions cần bạn approve

1. Giữ/refine thesis core về goal-oriented learning và evidence/version/ownership; Practice Coach là experimental extension, chưa phải thesis core.
2. Đóng correctness/security blockers và hoàn tất một runtime acceptance slice có trace; sau đó freeze baseline. Không tạo phase mới chỉ để đánh số.
3. Giữ backend reasoning làm study domain nếu recruitment phù hợp; không dùng synthetic rehearsal để thay cho human evidence.
4. Chỉ bật `PRACTICE_COACH_ENABLED=true` sau khi approve provider budget, data boundary, reviewer và rollback. Learner assignment phải do server quyết định; client không tự chọn treatment.
5. Nếu recruitment không đạt, chốt thesis ở engineering/feasibility với giới hạn tuyên bố rõ ràng; không chuyển sang multi-agent để bù thiếu evidence.

**Điểm chuyển chính thức sang AI research:** backend study baseline được đóng băng, editorial review PASS, immutable corpus/rubric manifest có hash, provider budget/rollback được approve và offline evaluation entry gate mở. W4 learner-facing experiment vẫn cần human-study authorization riêng.

**Điểm dừng Agent:** nếu fixed workflow đạt outcome tương đương thì giữ fixed workflow. Nếu Agent không vượt baseline trên metric đã preregister hoặc vi phạm safety/cost/latency gate, dừng treatment và báo negative result; không tự động tăng complexity.
