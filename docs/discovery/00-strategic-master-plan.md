# NexEdu Product Acceptance, Discovery & Evidence-Gated Roadmap (superseded)

> **Current authority — 2026-09-06:** This historical strategic plan is superseded by [`../product/STRATEGY.md`](../product/STRATEGY.md), [`../product/LEARNING-MODEL.md`](../product/LEARNING-MODEL.md), [`../architecture/SYSTEM.md`](../architecture/SYSTEM.md), [`../roadmap/ROADMAP.md`](../roadmap/ROADMAP.md), [`../status/CAPABILITIES.md`](../status/CAPABILITIES.md) and [`../research/CHARTER.md`](../research/CHARTER.md). Keep this file for provenance; do not use it as current roadmap authority.

**Trạng thái:** `CANONICAL STRATEGIC MASTER PLAN`
**Ngày xác nhận authority:** 2026-08-30
**Authority:** tài liệu này là source of truth cấp dự án cho product thesis, feature evaluation, strategic roadmap và quyết định mở/đóng phase.
**Document level:** project-level plan; không phải Phase 7 hoặc bất kỳ phase/sub-phase nào.
**Implementation authority:** không tự động. Implementation chỉ bắt đầu từ phase/sub-phase plan đã được review/approve và phải trace về strategic direction trong tài liệu này.

## 0. Planning authority và mô hình phase

Đây là plan chính để phát triển NexEdu cho tới khi có một strategic master plan mới được quyết định rõ là supersede tài liệu này. Không có phase plan, task plan, evidence log hoặc roadmap lịch sử nào mới hơn và có authority cao hơn tài liệu này.

```text
Project strategic master — docs/discovery/00-strategic-master-plan.md
  └─ Phase 7 master — docs/phases/phase-07/PLAN.md
       └─ Phase 7.1 — Role-complete Pilot LMS
```

| Cấp | Source of truth | Trách nhiệm |
|---|---|---|
| Project | [`00-strategic-master-plan.md`](./00-strategic-master-plan.md) | Product thesis, evaluation framework, portfolio decisions, strategic roadmap và phase governance |
| Phase 7 | [`../phases/phase-07/PLAN.md`](../phases/phase-07/PLAN.md) | Boundary, thứ tự và lifecycle của Phase 7 |
| Phase 7.1 | [`../phases/phase-07/phase-01/PLAN.md`](../phases/phase-07/phase-01/PLAN.md) | Scope, architecture direction, implementation order, acceptance và exit gate của Role-complete Pilot LMS |

Quy tắc authority:

1. Mọi phase/sub-phase/feature mới phải trace được về problem, outcome, evidence gate hoặc directional decision trong strategic master này.
2. Phase plan được chi tiết hóa implementation trong boundary chiến lược, nhưng không được tự thay strategic thesis hoặc mở roadmap cạnh tranh.
3. Phase 7.1 là sub-phase duy nhất hiện có plan canonical trong Phase 7.
4. Các hướng roadmap khác trong tài liệu này chỉ là directional candidates; chưa có sub-phase number, directory hoặc implementation authority cho tới khi được audit riêng.
5. Các tài liệu `docs/phases/phase-01/` đến `docs/phases/phase-06/` và roadmap cũ tiếp tục là historical record nguyên trạng.
6. Artifact trong `tasks/` chỉ được làm evidence/checklist/pointer, không phải planning authority.

## 1. Product Acceptance baseline

### Product thesis và phạm vi role

NexEdu được định vị là nền tảng học công nghệ theo hành trình:

**Goal → Skill gap → Learning → Practice → Verified mastery evidence**

Chỉ phục vụ tối đa ba role:

- **Student:** đạt mục tiêu học tập và chứng minh năng lực.
- **Instructor:** thiết kế, cập nhật, hỗ trợ và đánh giá learning.
- **Admin:** vận hành marketplace, payment integrity, content quality và product safety.

Ba learning goal chính:

1. Học nền tảng có cấu trúc.
2. Học nhanh để phỏng vấn/chuyển việc.
3. Cập nhật công nghệ hoặc workflow mới.

### Product Acceptance Report

| Journey | Status | Runtime/source evidence | UX và business gap | Priority |
|---|---|---|---|---|
| Authentication/role access | PARTIAL | Login qua Kong thành công cho ba role; chưa có full browser/session-expiry evidence | Chưa đủ bằng chứng pilot security/recovery | P1 |
| Catalog/course detail | PASS | Public catalog runtime hoạt động | Discovery vẫn course-first | P1 |
| Purchase/order history | BROKEN | `/payment/api/orders/my` bị route `:id` bắt trước, trả 404 | Student không xem được giao dịch; giảm trust | P0 |
| Enrollment | BROKEN | Enrollment tồn tại nhưng không có usable pinned `CourseVersion` | Đã mua/đã enroll nhưng không học được | P0 |
| Learning player | BROKEN | Năm enrollment runtime đều trả 409 khi vào learning | Hero journey bị chặn hoàn toàn | P0 |
| Progress | BROKEN | Enrollment hiển thị 100% trong khi canonical progress trả rỗng | Trạng thái mâu thuẫn, analytics không đáng tin | P0 |
| Assessment | PARTIAL | Versioned assessment và tests tồn tại; chưa chạy được current journey | Legacy quiz và versioned assessment cùng tồn tại | P0 |
| Completion | BROKEN | Có deterministic decision ở source nhưng current data không nhất quán | Không xác định được learner thật sự hoàn thành | P0 |
| Certificate | PARTIAL | List/verify và masked public identity hoạt động; issuance mới chưa chứng minh end-to-end | Credential chưa có complete evidence chain | P0 |
| Q&A | PARTIAL | Lesson/course Q&A đọc được; Instructor inbox tồn tại | Chưa có prioritization/SLA; community đã retire | P1 |
| Notification | PARTIAL | In-app read và tests pass; email/preferences chưa được chứng minh | Re-engagement và operational delivery chưa đáng tin | P1 |
| Instructor author/publish | PARTIAL | Source/tests có publish guard và assessment binding | Internal version mechanics còn phức tạp | P1 |
| Instructor learners/gradebook | PARTIAL | Source/tests có report/CSV; thiếu browser acceptance | Chưa giúp Instructor phát hiện learner mắc kẹt | P1 |
| Instructor earnings | PASS | Read workflow runtime hoạt động | Refund/reversal cần giải thích rõ | P1 |
| Instructor payout | DEFER | Chưa đủ operational/compliance evidence | Không mở khi business chưa vận hành payout thật | P3 |
| Admin read workflows | PASS | Users/stats/orders/history hoạt động | Dashboard thiên về system metrics hơn learner health | P1 |
| Admin refund/reconciliation | PARTIAL | Source/tests có nhưng chưa chạy mutation runtime | Incident vẫn có thể cần developer | P0 |
| Browser/a11y acceptance | MISSING | Chưa có full E2E qua Kong | Chưa đủ chuẩn pilot thực tế | P1 |
| `ops-evidence` research stack | DEFER | Nhiều source/tests nhưng safe-off và chưa tạo learner value | Maintenance cost lớn hơn product value được chứng minh | P3 |

**Verdict:** `NOT ACCEPTED FOR PILOT`. Phase sản phẩm mới không được mở trước khi mọi P0 đạt runtime browser evidence.

---

## 2. Feature Evaluation Framework

### 2.1 Evidence levels

- **E0 — Idea:** giả thuyết hoặc trend, chưa có evidence.
- **E1 — External signal:** benchmark/vendor/market evidence nhưng chưa gắn với NexEdu.
- **E2 — Triangulated:** local product gap cộng với ít nhất hai nguồn độc lập hoặc user signal.
- **E3 — Validated MVP:** prototype/concierge test/usability test cho thấy expected outcome.
- **E4 — Pilot outcome:** production-like pilot đạt learning và business guardrails.

Feature mới chỉ được đưa vào implementation roadmap khi đạt tối thiểu **E2**. Feature có AI, automated assessment, sandbox hoặc risk ≥4 phải đạt **E3** trước khi product implementation.

### 2.2 Education-first scorecard

Mỗi dimension chấm từ 1–5.

Positive value:

- **UV — User Value:** giải quyết pain có thật cho target role.
- **EV — Education Value:** cải thiện mastery, retention, transfer hoặc learning agency.
- **MR — Modern/Relevance Value:** phù hợp nhu cầu học công nghệ hiện tại, không chỉ theo trend.
- **DIF — Differentiation:** tạo khác biệt có ý nghĩa và khó thay bằng generic tool.

Cost:

- **CX — Complexity:** độ khó product/engineering/UX.
- **DEP — Dependency:** mức phụ thuộc dữ liệu, capability hoặc bên thứ ba.
- **MC — Maintenance Cost:** content, moderation, operations và technical upkeep.
- **RK — Risk:** education, safety, privacy, cost, credential hoặc platform risk.

Công thức:

```text
Value Score =
  30% UV + 40% EV + 15% MR + 15% DIF

Cost Score =
  35% CX + 20% DEP + 25% MC + 20% RK

Value/Cost Index = Value Score / Cost Score
```

### 2.3 Promotion rules

| Classification | Điều kiện |
|---|---|
| **MUST HAVE** | E2+, Value ≥4.0, Index ≥1.60, risk đã có mitigation; hoặc là core integrity/compliance blocker |
| **SHOULD HAVE** | E2+, Value ≥3.6, Index ≥1.30, có dependency owner và measurable outcome |
| **EXPERIMENTAL** | Evidence dưới E2, Index 0.90–1.29, risk ≥4 hoặc outcome còn bất định |
| **DEFER/REJECT** | Index dưới 0.90, không có education outcome riêng, maintenance cao hoặc chỉ chạy theo trend |

Mỗi feature phải có:

- Problem.
- Target role.
- Expected outcome.
- MVP nhỏ nhất.
- Scorecard.
- Evidence level.
- Success metric và kill criteria.

Không dùng số lượt click, thời gian sử dụng hoặc AI response satisfaction làm primary education evidence.

---

## 3. Feature portfolio assessment

Score được ghi theo:

`UV/EV/MR/DIF | CX/DEP/MC/RK → Value, Cost, Index`

### 3.1 Đủ điều kiện implementation roadmap

| Feature | Problem → role → expected outcome | MVP nhỏ nhất | Score và evidence | Quyết định |
|---|---|---|---|---|
| Goal onboarding | Student không biết nên học foundation, interview hay new-tech → chọn được goal trong phiên đầu | Ba goal cố định, target timeframe và experience level; không dùng AI | `5/4/4/2 \| 1/1/1/1 → 4.00, 1.00, 4.00`; E2 | **MUST HAVE** |
| Topic learning overlay | Student phải học cả course để lấy một topic → giảm time-to-first-value | Topic page deep-link tới lesson hiện có; entitlement vẫn course-based | `5/5/5/4 \| 2/2/2/2 → 4.85, 2.00, 2.42`; E2 | **MUST HAVE** |
| Curated learning paths | Một curriculum không phù hợp mọi goal → có sequence phù hợp mục tiêu | Instructor/Admin compose path từ topic/lesson hiện có; không copy content | `5/5/5/3 \| 2/2/2/2 → 4.70, 2.00, 2.35`; E2 | **MUST HAVE** |
| Spaced retrieval | Course completion không đảm bảo retention → learner nhớ và vận dụng lâu hơn | Review queue từ câu hỏi đã review, không dùng generation | `4/5/4/3 \| 2/2/2/2 → 4.25, 2.00, 2.13`; E2 | **MUST HAVE** |
| Practical task/project MVP | Quiz không chứng minh khả năng làm việc → tạo verified evidence | Task brief, rubric, text/link/file submission và manual Instructor review | `5/5/5/4 \| 3/2/3/3 → 4.85, 2.80, 1.73`; E2 | **MUST HAVE** |
| Content freshness metadata | Tech content nhanh lỗi thời → learner biết độ mới và Instructor biết việc cần review | `lastReviewedAt`, owner, technology version, stale status và change note | `4/4/5/3 \| 2/2/3/2 → 4.00, 2.25, 1.78`; E2 | **MUST HAVE** |
| Skill taxonomy/map v1 | Course không thể biểu diễn prerequisite hoặc skill gap → tạo shared language cho paths và evidence | 3–5 domains, controlled skill list, prerequisite và outcome mapping; chưa cần graph visualization | `5/5/5/3 \| 3/3/4/3 → 4.70, 3.25, 1.45`; E2 | **SHOULD HAVE** |
| Rules-first recommendation | Learner không biết học gì tiếp theo → có next-best-action giải thích được | Rule theo goal, prerequisite, mastery, freshness và entitlement | `4/4/4/2 \| 2/3/2/2 → 3.70, 2.20, 1.68`; E2 sau skill/path data | **SHOULD HAVE** |
| Interview sprint | Learner cần lấp gap nhanh thay vì học cả stack → rút ngắn preparation path | Một role pilot, curated topics, timed practice và project rubric | `5/4/5/4 \| 3/3/3/3 → 4.45, 3.00, 1.48`; E1 hiện tại | **CONDITIONAL SHOULD**; chỉ promote khi goal data đạt E2 |

### 3.2 Experimental/Research backlog

| Feature | Problem → role → expected outcome | MVP/research nhỏ nhất | Score và promotion gate | Trạng thái |
|---|---|---|---|---|
| Short diagnostic | Student có thể học lại kiến thức đã biết → placement tốt hơn | 10–15 câu cho một skill domain, learner được override | `5/4/5/3 \| 3/3/3/4 → Index 1.34`; cần E3 về placement accuracy | **EXPERIMENTAL** |
| Mastery challenges | Learner thiếu repetition/feedback → practice thường xuyên | Một weekly challenge, không XP/leaderboard | `4/4/4/3 \| 3/3/3/3 → 1.28`; cần retention lift | **EXPERIMENTAL** |
| Instructor learning analytics | Instructor không biết ai mắc kẹt → intervention sớm | Một report: stalled learners, missing evidence, unanswered Q&A | `4/4/4/3 \| 3/3/3/3 → 1.28`; cần chứng minh giảm intervention time | **EXPERIMENTAL** |
| Trend Brief → learning | Tech news không tạo learning action → chuyển trend thành skill/practice | Admin-curated brief có source/date/skill/path/practice | `3/3/5/4 \| 2/3/4/3 → 1.19`; cần test click-to-learning và mastery | **EXPERIMENTAL** |
| Prompt/AI workflow practice | Learner dùng AI nhưng thiếu verification skills → làm việc với AI an toàn hơn | Tool-agnostic task yêu cầu prompt, test, critique và final explanation | `4/4/5/4 \| 3/3/4/4 → 1.20`; cần rubric reliability | **EXPERIMENTAL** |
| Grounded AI tutor | Learner cần hỗ trợ tức thời → nhận hint mà không mất learning agency | Một course, content-grounded, hint-first, citation, abstention | `5/4/5/3 \| 4/4/5/5 → 0.97`; cần E3 learning-lift experiment | **RESEARCH** |
| AI author/update assistant | Instructor tốn thời gian cập nhật content → giảm draft/update time | Draft change summary và suggested edits; không tự publish | `4/3/5/3 \| 4/4/4/4 → 0.90`; cần đo acceptance/edit rate | **RESEARCH** |
| AI-generated practice | Cần thêm practice items → tăng coverage có kiểm soát | Sinh draft từ outcome; expert review trước khi vào item bank | `4/4/5/3 \| 4/4/5/5 → 0.90`; cần item-quality pilot | **RESEARCH** |
| Adaptive path | Static path không phù hợp mọi learner → sequence cá nhân hóa | Offline recommendation experiment trên mastery data | `5/4/5/4 \| 5/5/5/5 → 0.89`; chưa đủ data | **RESEARCH/DEFER** |
| AI mock interview | Student cần luyện reasoning/communication → feedback nhanh hơn | One-role structured interview với fixed rubric và human sampling | `4/3/5/3 \| 4/3/4/4 → 0.95`; cần bias/reliability evaluation | **RESEARCH** |
| Agent workflow labs | Learner cần biết sử dụng coding agents → thực hành delegation và verification | Một repo task có requirement, tests và review checklist | `4/4/5/4 \| 4/4/5/5 → 0.93`; cần chứng minh transfer | **RESEARCH** |
| Universal coding playground | Một số topic cần execution → feedback runtime | Chỉ feasibility spike cho một topic không thể dạy bằng project repo | `4/4/5/2 \| 5/5/5/5 → 0.77` | **DEFER** |

AI tutor research phải tuân theo grounded, hint-first và teacher-control vì general chatbot có thể cải thiện output nhưng không cải thiện learning. [OECD Digital Education Outlook 2026](https://www.oecd.org/en/publications/oecd-digital-education-outlook-2026_062a7394-en.html)

Prompt/agent practice phải dạy verification, debugging và security, không dạy “Vibe Coding” như mục tiêu độc lập; developer survey cho thấy trust và debugging cost vẫn là vấn đề lớn. [Stack Overflow Developer Survey 2025](https://survey.stackoverflow.co/2025/ai)

### 3.3 Reject backlog

| Feature | Score | Lý do |
|---|---:|---|
| Generic technology news feed | Index `0.55` | Clickbait/content treadmill; không có direct education outcome |
| Full social/community | Index `0.43` | Network/moderation cost cao; Q&A hiện tại chưa chứng minh nhu cầu social |
| Leaderboard-first gamification | Index `0.60` | Tối ưu vanity engagement, dễ gây gaming và discouragement |
| Blockchain credential | Index `0.29` | Không giải quyết gap verification hiện tại |
| Autonomous AI grading/certification | Không chấm promotion | Credential và education risk không chấp nhận được |
| Reliability multi-agent platform | Không chấm promotion | Không giải quyết learner/Instructor/Admin problem trong product scope |

---

## 4. Over-engineering decisions

### Roadmap cũ

- Thu hồi trạng thái product-level `CLOSED` của Phase 5–7.
- Source/tests/smoke health không thay thế hero-journey evidence.
- Không mặc định giữ Phase 8–9.
- Reliability-agent/thesis experiment không nằm trên product critical path.

### `ops-evidence`

- **Giữ:** owner outbox/idempotency và tối đa hai critical journey projections:
  - payment → enrollment;
  - completion → certificate.
- **Simplify:** read-only anomaly detection/repair preview cho critical financial/credential incidents.
- **Archive khỏi product runtime:** case pool, scorer, split, custody, freeze manifests và treatment research.
- `ops-evidence-service` không được là startup dependency của web smoke hoặc learner journey.
- Nếu dependency audit chứng minh owner services và existing metrics đủ đáp ứng hai projections, sunset service bằng ADR riêng.

### Các capability cần gộp/bỏ

- Một canonical progress/completion source.
- Versioned assessment là canonical; legacy quiz có sunset date.
- Không khôi phục community; giữ course/lesson Q&A.
- Một default certificate template; defer customization.
- Defer payout automation đến khi finance workflow thật tồn tại.
- Bỏ fake streak dựa trên `lastAccessedAt`.
- Không xây skill graph visualization trước skill taxonomy và user-navigation test.

---

## 5. Evidence-gated roadmap mới

### North-star metric

**Weekly Goal-Aligned Mastery Learners:** số learner mỗi tuần tạo ít nhất một verified mastery evidence thuộc goal đang theo đuổi.

Guardrails:

- Payment-to-learning success.
- Completion/certificate integrity.
- Time-to-first-practice.
- Knowledge retention.
- Weekly learner retention.
- Instructor update/review effort.
- Content freshness.
- Refund/support incident rate.
- AI factual/safety errors.

### Entry baseline — Product Truth & Acceptance Recovery

**Problem:** Core journey đang broken.

**Capabilities:**

- Order history route.
- Enrollment/CourseVersion backfill và pinning.
- Canonical progress, completion và certificate truth.
- Versioned assessment migration.
- Payment/refund/entitlement reconciliation.
- Tách safe-off services khỏi startup dependency.
- Disposable runtime acceptance dataset.

**Outcome:** paid/free learner journey hoạt động và các role không cần manual DB intervention.

**Exit gate:**

- Không còn P0 `BROKEN`.
- Free và paid hero journeys PASS bằng browser qua Kong.
- Retry, duplicate webhook, refund và negative authorization PASS.
- Dashboard/API/certificate thống nhất.
- Không cần developer sửa dữ liệu để hoàn thành workflow.

### Phase 7 — Evidence-gated Product Evolution

**Phase master:** [`../phases/phase-07/PLAN.md`](../phases/phase-07/PLAN.md).

Phase 7 đưa Core LMS tới một sản phẩm học công nghệ hiện đại, nhất quán và có evidence thực tế. Phase này tổ chức theo sub-phase được phân tích just-in-time; hiện chỉ Phase 7.1 có plan canonical và việc hoàn tất 7.1 không tự động mở phần tiếp theo.

#### Phase 7.1 — Role-complete Pilot LMS

**Plan canonical:** [`../phases/phase-07/phase-01/PLAN.md`](../phases/phase-07/phase-01/PLAN.md).

**Problem:** Các workflow tồn tại nhưng chưa đủ browser/UX/operational evidence.

**Capabilities:**

- Student orders, learning, assessment, completion, certificate, Q&A và notification states.
- Instructor publish guard, learners, gradebook và Q&A triage.
- Admin order/refund/support/content-quality workflows.
- Accessibility, responsive và product analytics.

**Outcome:** pilot ba role vận hành qua UI.

**Exit gate:**

- Critical browser E2E PASS cho ba role.
- Không có critical/serious accessibility issue.
- Instructor/Admin workflow không cần API hoặc DB.
- Baseline activation, first-practice, completion, retention và support metrics được ghi nhận.

### Directional candidate — High-value Learning Foundation

Hướng này được giữ trong master để bảo toàn strategic roadmap, nhưng chưa được gán sub-phase number, chưa có plan riêng và chưa có implementation authority.

Chỉ chứa feature hiện đã vượt implementation gate.

**Capabilities theo thứ tự dependency:**

1. Goal onboarding.
2. Skill taxonomy v1.
3. Topic learning overlay.
4. Curated learning paths.
5. Practical task/project MVP.
6. Spaced retrieval.
7. Content freshness metadata.
8. Rules-first recommendation sau khi có mastery/path data.

**Outcome:** learner có thể học theo goal/topic và tạo mastery evidence sớm hơn.

**Exit gate:**

- Ba goal journeys hoạt động nhưng không yêu cầu adaptive AI.
- Mọi path có skill, prerequisite, outcome và evidence mapping.
- Time-to-first-practice cải thiện ít nhất 15% so với baseline Role-complete Pilot LMS.
- Spaced-review cohort cải thiện delayed recall so với control.
- Practical-task rubric đạt mức agreement được định nghĩa trước giữa reviewers.
- Không tăng support incidents quá 5%.

### Directional candidate — Conditional Career Expansion

Hướng này chưa phải unconditional implementation commitment, chưa được gán sub-phase number và không được mở trước một planning audit riêng.

**Entry gate:**

- Interview/career là một trong hai goal có demand cao nhất trong learning-foundation evidence trước đó.
- Ít nhất 20% activated learners chọn goal này hoặc user research E3 chứng minh pain mạnh.
- Đủ content, skill taxonomy và practical rubric cho một target role.

**Candidate capabilities:**

- Interview sprint cho một role.
- Role readiness gap.
- Project evidence/portfolio view.
- Rules-first career recommendation.

**Outcome:** giảm thời gian từ goal selection đến verified interview/job evidence.

**Exit gate:**

- Pilot đạt expected outcome đã pre-register.
- Không đưa claim “job guarantee”.
- Không mở role thứ hai trước khi role pilot đạt retention và completion guardrails.

### Experimental/Research Lane — Không nằm trong committed implementation phases

Các experiment chạy độc lập, có hypothesis và kill criteria:

1. Short diagnostic.
2. Mastery challenges.
3. Instructor learning analytics.
4. Trend Brief → learning.
5. Prompt/AI-assisted workflow practice.
6. Grounded AI tutor.
7. AI author/update.
8. AI-generated practice.
9. AI mock interview.
10. Adaptive path.
11. Agent workflow labs.
12. Topic-specific playground feasibility.

Một experiment chỉ được promote khi:

- Evidence tăng lên E3.
- Scorecard được tính lại với actual cost.
- Index đạt implementation threshold.
- Primary learning outcome đạt.
- Guardrails không suy giảm.
- Có owner cho maintenance/content quality.

Nếu không vượt gate, experiment bị dừng hoặc giữ trong research backlog; không tự động chuyển thành sub-phase tiếp theo.

### Planned domain/interface direction

Không thay đổi API/schema trong lượt này. Khi capability được promote:

- `Course` tiếp tục là commercial/entitlement container.
- Minimum concepts: `Skill`, `LearningUnit`, `LearningPath`, `GoalPlan`, `MasteryEvidence`, `PracticalTask`, `Submission`, `ContentFreshnessRecord`.
- Chỉ tạo `TrendBrief`, diagnostic hoặc AI contracts sau khi experiment đạt promotion gate.
- Course/content concepts thuộc existing Course domain; goal/progress/mastery/practice thuộc existing Learning domain.
- Không tạo service, database, vector store hoặc sandbox infrastructure mới trước khi scorecard và evidence chứng minh cần thiết.
- Giữ Kong/JWT/internal secret, service-owned database và `ApiResponse<T>`.

### Acceptance and experiment test plan

- Browser E2E qua Kong cho ba role.
- Paid journey: success, cancel, retry, duplicate webhook, refund và reversal.
- Learning: resume, progress, assessment retry, completion và certificate.
- Negative matrix: role, ownership, direct-service và internal-secret boundaries.
- Accessibility: automated checks cộng keyboard/manual review.
- Education experiments: pre-test/post-test hoặc delayed recall, transfer task và completion guardrails.
- AI experiments: fixed gold set, human-reviewed rubric, unsupported-answer rate, abstention, safety, cost và learning outcome.
- Feature scorecard phải được cập nhật sau pilot bằng actual complexity, dependency và maintenance cost.

### Assumptions đã khóa

- **Runtime handoff (2026-08-29):** local Kafka chạy KRaft single-node (`apache/kafka-native:4.3.1`), không có ZooKeeper và không có Kafka UI trong default runtime. Production dùng `apache/kafka:4.3.1` với cùng topology KRaft; replication factor/min ISR của development là `1`.
- **Gateway/acceptance:** Kong vẫn là gateway bắt buộc cho local smoke và browser acceptance; không chuyển verification sang direct-service để né Kong. Default Compose chỉ khởi động Kafka và Kong.
- **Execution discipline:** mọi phase tuân Global Working Rule trong `AGENTS.md` và `CLAUDE.md`: làm tuần tự, narrow test trước broad verification, cleanup process/container ngay khi xong, và kiểm soát RAM/CPU để tránh OOM.
- **Historical execution handoff:** ghi nhận Phase 2 của roadmap trước đây vẫn đang thực thi dở với các exit-gate metrics tại thời điểm chụp; dòng này được giữ làm provenance và không tạo một sub-phase Phase 7 mới.
- Chọn **Education-first weighting**.
- Chỉ có Student, Instructor và Admin.
- Vietnam-first, technology sources có thể global.
- Course vẫn là commercial container trong giai đoạn đầu.
- Không dùng trend hoặc differentiation để bù cho Education Value thấp.
- Feature chưa đạt evidence gate nằm trong Experimental/Research backlog, dù có Value Score cao.
- Current remote databases không được coi là disposable.
- Tài liệu này không cho phép implementation code, schema, migration, package, service/database/infrastructure/dependency; thay đổi hiện tại chỉ tổ chức planning authority.
