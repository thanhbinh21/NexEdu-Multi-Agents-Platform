# NexEdu product strategy

**Status:** `CANONICAL`
**Effective date:** 2026-09-11
**Supersedes:** the product-direction sections of `docs/discovery/00-strategic-master-plan.md` and `docs/discovery/05-ai-agent-thesis-opportunities.md`.

> **Vocabulary correction (2026-09-08):** `Creator` is the canonical domain term for a person who contributes and monetizes technology knowledge. `Instructor` remains only a historical compatibility alias in source/routes; it is not the current product role. Learner, Creator and Admin are separate account intents; approval of a Creator application grants publishing eligibility and does not switch a Learner account.

## Product thesis

NexEdu là nền tảng học công nghệ giúp người đã biết code đạt một mục tiêu cụ thể bằng cách xác định phần kiến thức còn thiếu, học lượng nội dung tối thiểu cần thiết, thực hành và kiểm chứng mức hiểu biết.

```text
Goal
  → Knowledge Gap
  → Key Knowledge
  → Minimal Learning
  → Practice / Verification
  → Mastery
  → Next Action / Next Goal
```

Course vẫn tồn tại như content/commercial container. Course không còn là đơn vị quyết định toàn bộ learning journey. Concept và learning unit quyết định learner cần xem gì; entitlement và course version vẫn bảo vệ quyền truy cập và historical correctness.

## Four product pillars

| Trụ cột | Giá trị người dùng |
|---|---|
| **Goal-Oriented Learning** | Biết mình muốn làm được gì và học đúng phần còn thiếu để đạt mục tiêu. |
| **Trusted Knowledge** | Học qua mental model, ví dụ, phản ví dụ, nguồn và practice có thể kiểm chứng. |
| **Creator Credibility** | Biết đang học từ ai, Creator có proof-of-work nào và nội dung được sở hữu/cập nhật ra sao. |
| **Technology Discovery** | Biến thay đổi công nghệ có nguồn thành cơ hội học liên quan tới goal, skill và learning unit. |

AI chỉ là lớp hỗ trợ sau khi bốn trụ và learning loop đã ổn định. AI không phải nguồn quyết định learning truth.

## Audience và initial scope

- Primary learner: sinh viên cuối khóa hoặc junior đã biết code.
- Initial learning pack: backend command retry, idempotency, error reasoning và verification.
- Creator: tạo concept/unit, rubric, task và review evidence; Creator là account riêng và chỉ được publish sau lần duyệt hồ sơ đầu tiên.
- Admin: bảo đảm access, data integrity, content quality và bounded support.

Career/interview expansion không nằm trên critical path. `INTERVIEW` có thể tiếp tục là một goal category, nhưng role profile, portfolio và interview subsystem chỉ mở khi foundation chứng minh nhu cầu.

## Four tracks

| Track | Mục tiêu |
|---|---|
| Product | Learner hoàn thành learning loop có ý nghĩa; Creator/Admin hỗ trợ đúng điểm cần thiết. |
| Thesis/Research | Đánh giá thiết kế goal-oriented learning và verified understanding trong điều kiện có thể kiểm chứng. |
| Technical Foundation | Versioning, ownership, authorization, evidence provenance, compatibility và runtime acceptance. |
| Experimental/AI | Chỉ thử automation hoặc Agent khi có problem, baseline và expected outcome rõ. |

## Non-goals

Không mở rộng social/community, marketplace breadth, payout automation, generic autonomous LMS operator, knowledge graph/vector platform, MCP, multi-agent orchestration hoặc AI grading chỉ vì LMS thường có các chức năng đó.

## Long-term AI/Agent direction

AI/Agent là hướng phát triển có chủ đích sau foundation, không phải feature bắt buộc của Phase 8–19 và không phải điều kiện để thesis core hợp lệ.

Chỉ mở một Agent proposal khi proposal trả lời được: problem và target user; vì sao rule/query/fixed workflow chưa đủ; data/context và quyền truy cập; safety boundary/fallback; baseline và metrics; entry conditions. Bắt đầu bằng deterministic logic, sau đó một LLM call/workflow cố định, rồi bounded single-agent nếu cần lựa chọn bước/công cụ theo evidence mới. Multi-agent, RAG, MCP và framework không được mặc định.

Agent không là authority cho entitlement, payment, grading, mastery, certificate hoặc published content. Write action luôn đi qua owner service, authorization, precondition, approval và audit.

Candidate sau foundation:

- learner goal/gap explanation và next-action coaching;
- practice/debugging feedback có gợi mở, không làm hộ;
- Creator attention/content-freshness synthesis;
- Admin/support evidence investigation read-only hoặc proposal-first.

Các candidate này chỉ là hypothesis. Mỗi hướng phải được đánh giá như sau trước khi mở implementation:

| Candidate | Problem / target user | Vì sao có thể cần Agent | Data/context và boundary | Đo lường / entry gate |
|---|---|---|---|---|
| Goal/gap coach | Learner không biết vì sao đang mắc kẹt hoặc nên làm gì tiếp. | Có thể hỏi bổ sung, đọc evidence liên quan và chọn bước hỗ trợ trong một phiên tương tác; prerequisite/eligibility vẫn là deterministic. | Active goal, target claims, evidence version, unit catalog và learner constraints. Không hạ target, bỏ prerequisite, tự đổi goal hoặc xác nhận mastery. | Time-to-unstuck, action relevance, false-ready và learner override so với rule workflow. Cần F1/F2/F4/F8 và friction evidence. |
| Practice/debugging coach | Learner cần gợi mở để hiểu lỗi; reviewer mất thời gian tìm misconception. | Cần đọc câu trả lời/output rồi chọn câu hỏi hoặc evidence tiếp theo; nếu chỉ viết feedback thì một LLM call đủ. | Published task/rubric, submission, allowed hints, test output và evidence. Không làm hộ, lộ held-out answer, cấp mastery hoặc chạy tool tùy ý. | Transfer/debug score, misconception còn lại, reviewer time và correction rate so với fixed hints. Cần rubric/evidence tin cậy. |
| Creator attention synthesis | Creator phải đọc nhiều attempt, review và Q&A để biết learner nào cần attention. | Điều tra nguyên nhân từ nhiều evidence và đề xuất intervention có thể cần lựa chọn theo ngữ cảnh; stalled rules cơ bản vẫn là query/rule. | Authorized cohort, attempts, review history, misconceptions và Q&A. Không suy diễn động cơ/nhãn năng lực hoặc tự gửi message. | Precision của attention recommendation, time-to-intervention, false alarm và downstream learner outcome. Cần cohort data và deterministic baseline. |
| Content/freshness assistant | Curator khó tìm unit/rubric bị stale hoặc lỗi lặp lại. | Có thể đối chiếu nhiều unit với nguồn chính thức, truy vết ảnh hưởng và tạo draft có citation; freshness date vẫn do rule kiểm soát. | Versioned content, mappings, freshness metadata, approved references và aggregated learner errors. Không auto-publish hoặc tự đổi rubric. | Citation correctness, defect/staleness precision, review time và regression sau sửa. Cần content owner/version và reference corpus. |
| Admin/support evidence investigation | Admin phải tổng hợp ticket, enrollment, payment, completion và event history cho một case. | Case mơ hồ cần chọn nguồn đọc tiếp, đối chiếu mâu thuẫn và tạo proposal; command có precondition vẫn là workflow owner. | Ticket scope, authorized owner reads, timeline, freshness và invariant results. Read-only/proposal-first; không SQL, refund, regrade, grant access hoặc replay. | Time-to-correct-resolution, evidence completeness, unsupported claims và reopen rate. Cần owner APIs, audit và case set thực. |

Mỗi candidate phải có shadow/baseline evaluation, safety review, fallback và kill criteria trước product implementation. Nếu một LLM call hoặc deterministic workflow đạt outcome tương đương, dừng ở giải pháp đơn giản hơn; không mặc định RAG, MCP, multi-agent hay orchestration framework.

## Product truth after Phase 19/20

Phase 19 giữ kết quả engineering `HOLD`; human learning effectiveness vẫn `NOT_EVALUATED`. Phase 20 đang harden learning correctness: criterion provenance, supersession lineage, pinned-version lifecycle và exact action target đã có focused implementation, nhưng flagship Web → Kong → Neon journey, content readiness và full recovery/accessibility evidence còn mở. Roadmap hiện hành là Phase 20–24; không mở Agent/AI hoặc career expansion để bù cho các gate foundation chưa đóng.
