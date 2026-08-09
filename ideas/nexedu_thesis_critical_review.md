# Báo cáo phản biện đề cương khóa luận — Hội đồng đánh giá

> **Hội đồng:**
> - **GV1** — Principal Software Architect (15+ năm Distributed Systems)
> - **GV2** — AI Architect (Multi-Agent Systems, Knowledge Tracing)
> - **GV3** — LMS Domain Expert (EdTech, Adaptive Learning)
> - **GV4** — Giảng viên hướng dẫn KTPM
>
> **Đề tài xét duyệt:** "Thiết kế và xây dựng kiến trúc Multi-Agent hỗ trợ cá nhân hóa lộ trình học tập trên nền tảng LMS"
>
> **Ngày đánh giá:** 2026-06-21
> **Tài liệu tham chiếu:** [planned-flagship-project.md](file:///f:/PROJECT_HK8/nexedu/planned-flagship-project.md), [project_overview.md](file:///f:/PROJECT_HK8/nexedu/project_overview.md)

---

# PHẦN 1 — HIỂU NEXEDU

## Mục tiêu sản phẩm

NexEdu là nền tảng LMS hướng đến mô hình **course marketplace** (tương tự Udemy), cho phép:
- Giảng viên tạo, quản lý và bán khóa học trực tuyến
- Học viên mua, học, làm quiz, nhận chứng chỉ
- Admin giám sát hệ thống, duyệt giảng viên, quản lý doanh thu

NexEdu **không phải** một hệ thống adaptive learning. Nó là một **e-commerce platform cho nội dung giáo dục**.

## Kiến trúc hiện tại

| Tầng | Công nghệ | Ghi chú |
|---|---|---|
| Frontend | Next.js 15 (App Router, Server Actions, Shadcn UI) | Monolithic web client |
| API Gateway | Kong DB-less | JWT verify, rate limit, header inject |
| Backend | 8 microservices (Express/Fastify/NestJS), TypeScript | Database-per-service |
| Database | PostgreSQL (Neon Serverless) × 7 databases | auto-pause after 5 min |
| Message Broker | Apache Kafka | Transactional outbox, retry + DLQ |
| Cache | Upstash Redis | Cache-aside, CQRS read model |
| Media | Cloudinary (free tier) | Image/video hosting |
| Deploy | Docker, docker-compose, AWS Lightsail | Production demo deployed |

## Các service chính

| Service | Port | Trách nhiệm | DB |
|---|---|---|---|
| auth-service | 3101 | Đăng ký, đăng nhập, JWT, role, instructor request, support ticket | auth_db |
| course-service | 3002 | Course CRUD, chapter/lesson, category, review, instructor profile, transcript | course_db |
| learning-service | 3006 | Enrollment, lesson progress, certificate, DLQ admin | learning_db |
| community-service | 3007 | Global feed, Q&A per course | community_db |
| payment-service | 3003 | Order, VNPay, event sourcing, instructor earning, payout | payment_db |
| media-service | 3004 | Upload, presigned URL, Cloudinary | media_db |
| notification-service | 3005 | Kafka consumer, email (SMTP), notification bell | notification_db |
| ai-service | 3008 | Chat SSE (Gemini/OpenRouter), quiz generation | ai_db |

## Tính năng AI đã có

| Tính năng | Mô tả | Đánh giá thẳng thắn |
|---|---|---|
| AI Chat | SSE streaming chatbot per lesson, context từ course/lesson metadata | **LLM API wrapper** — không có reasoning, không có memory dài hạn, không có personalization |
| AI Quiz | LLM sinh quiz từ lesson context, retry + validation | **LLM API wrapper** — quiz không map vào skill model, kết quả quiz không phục vụ personalization |
| Transcript pipeline | Auto-extract context từ video (Gemini/Deepgram/OpenAI) | Hạ tầng tốt nhưng **chưa phục vụ mục đích adaptive learning** |

## Điểm mạnh

1. **Kiến trúc microservices trưởng thành thật sự:** 8 services tách biệt, database-per-service, internal API pattern với `x-internal-secret`, Kong gateway chuẩn, Kafka event-driven với transactional outbox — đây không phải prototype mà là hệ thống production-grade
2. **Event-driven pipeline hoàn chỉnh:** Payment → Order → Kafka → Enrollment → Notification → Certificate — chain hoạt động end-to-end với retry, DLQ, idempotency
3. **Pattern nâng cao đã triển khai:** CQRS (course discovery Redis read model), Event Sourcing (payment order), Circuit Breaker (payment → course), transactional outbox
4. **DevOps pipeline hoạt động:** Docker compose, AWS Lightsail deploy, health/liveness/readiness probes, Kong rate limit
5. **Khối lượng code đáng kể:** 35+ phases hoàn thành trong ~6 tháng, hệ thống có seed data, deploy script, monitoring cơ bản

## Điểm yếu

1. **Không có bất kỳ personalization nào:** Mọi học viên thấy cùng một danh sách khóa học, cùng thứ tự bài học, cùng quiz, không có gợi ý nào
2. **Không có skill model:** Không có taxonomy skill, không có prerequisite graph, không có mapping course → skill, không có mastery tracking
3. **Không có learning analytics:** Không có bảng `tracking_event`, không có clickstream, không có behavior log, không có dashboard phân tích hành vi học
4. **Quiz không phục vụ chẩn đoán:** Quiz do LLM sinh ad-hoc, không map vào skill, kết quả quiz chỉ dùng cho certificate gate (100% completion), không phục vụ diagnosis
5. **Dữ liệu toàn bộ là seed:** Không có người dùng thật, không có hành vi học thật, không có quiz results thật
6. **AI service hiện tại không liên quan đến adaptive learning:** Chat + Quiz generation là tính năng sản phẩm, không phải nền tảng nghiên cứu

## Khoảng trống nghiên cứu còn lại

| Khoảng trống | Mô tả |
|---|---|
| **Decision layer** | Hệ thống có rất nhiều data services nhưng không có tầng ra quyết định — không ai quyết định "học viên nên học gì tiếp theo" |
| **Knowledge model** | Không có biểu diễn formal nào về mối quan hệ giữa skill, course, lesson, quiz item |
| **Learner state** | Hệ thống biết "học viên đã xem lesson X" nhưng không biết "học viên đã thành thạo skill Y chưa" |
| **Closed-loop feedback** | Quiz results không quay lại ảnh hưởng learning path — hệ thống là open-loop |

---

# PHẦN 2 — XÁC ĐỊNH BÀI TOÁN THẬT SỰ

## Học viên đang gặp vấn đề gì?

| Vấn đề | Nghiêm trọng | Giải thích |
|---|---|---|
| **Không biết nên học gì tiếp** | 🔴 | Sau khi hoàn thành 1 khóa, học viên phải tự tìm khóa tiếp. Không có gợi ý. |
| **Học sai thứ tự** | 🔴 | Có thể mua khóa "Spring Boot" khi chưa biết "Java Core". Không có prerequisite enforcement. |
| **Không biết mình yếu ở đâu** | 🔴 | Quiz chỉ cho pass/fail, không chỉ ra skill nào cần cải thiện. |
| **Mất phương hướng với mục tiêu dài hạn** | 🟡 | Muốn trở thành "Backend Java Developer" nhưng không biết cần học bao nhiêu thứ, theo thứ tự nào. |
| **Nội dung không phù hợp trình độ** | 🟡 | Beginner và advanced đều xem cùng content, cùng quiz. |

## Giảng viên đang gặp vấn đề gì?

| Vấn đề | Nghiêm trọng | Giải thích |
|---|---|---|
| **Không thấy học viên đang vướng ở đâu** | 🔴 | Không có analytics cho biết lesson nào học viên hay bỏ, quiz nào fail nhiều. |
| **Không biết course quality thực sự** | 🟡 | Chỉ có avg rating — không biết retention, completion rate, skill gain. |
| **Không nhận feedback có cấu trúc** | 🟡 | Review là free-text, không có structured insight. |

## LMS hiện tại chưa giải quyết được điều gì?

NexEdu hiện tại là **content delivery platform** (giao nội dung) chứ không phải **learning platform** (hỗ trợ học). Cụ thể, NexEdu chưa giải quyết:

1. Không hỗ trợ ra quyết định học tập
2. Không chẩn đoán năng lực
3. Không có lộ trình cá nhân hóa
4. Không có prerequisite enforcement
5. Không closed-loop giữa assessment và learning path

---

## 10+ Bài toán tiềm năng

### BT1: Adaptive Learning Path Generation

**Mô tả:** Tự động sinh lộ trình học tập cá nhân hóa dựa trên mục tiêu, trình độ hiện tại, prerequisite graph, và ràng buộc thời gian.

| Tiêu chí | Đánh giá |
|---|---|
| Giá trị nghiên cứu | ★★★★★ — Adaptive learning là trọng tâm nghiên cứu EdTech hiện đại, có nền lý thuyết vững |
| Giá trị thực tiễn | ★★★★★ — Giải quyết vấn đề lớn nhất: học viên không biết học gì tiếp |
| Độ mới | ★★★★☆ — Nhiều nghiên cứu nhưng ít triển khai trên microservice architecture thật |
| Độ khó | ★★★★☆ — Cần skill graph + diagnosis + constraint solver |
| Khả năng hoàn thành | ★★★☆☆ — Nhiều thành phần, scope rộng |

### BT2: Skill Gap Diagnosis via Knowledge Tracing

**Mô tả:** Ước lượng xác suất mastery cho từng skill dựa trên quiz results, learning behavior, temporal patterns. Dùng BKT hoặc IRT làm baseline.

| Tiêu chí | Đánh giá |
|---|---|
| Giá trị nghiên cứu | ★★★★★ — BKT/IRT là nền tảng 30+ năm, có benchmark rõ |
| Giá trị thực tiễn | ★★★★☆ — Biết skill gap → học hiệu quả hơn |
| Độ mới | ★★★☆☆ — BKT đã cũ, DKT mới hơn nhưng cần data dày |
| Độ khó | ★★★☆☆ — BKT baseline không quá khó, DKT khó hơn |
| Khả năng hoàn thành | ★★★★☆ — Focused scope, 1 model + evaluation |

### BT3: Explainable Learning Recommendation

**Mô tả:** Sinh giải thích tại sao hệ thống gợi ý khóa học X thay vì Y, với evidence chain và confidence score.

| Tiêu chí | Đánh giá |
|---|---|
| Giá trị nghiên cứu | ★★★★☆ — XAI là hot topic, nhưng XAI for education ít hơn |
| Giá trị thực tiễn | ★★★★☆ — Tăng trust và acceptance |
| Độ mới | ★★★★☆ — Ít người làm XAI trên LMS microservices |
| Độ khó | ★★★☆☆ — Template + evidence selection, không cần deep ML |
| Khả năng hoàn thành | ★★★★★ — Scope nhỏ, dễ kiểm soát |

### BT4: Prerequisite Graph Construction & Enforcement

**Mô tả:** Xây dựng đồ thị prerequisite giữa skills/courses, enforce thứ tự học, phát hiện cycle.

| Tiêu chí | Đánh giá |
|---|---|
| Giá trị nghiên cứu | ★★★☆☆ — Graph modeling đã có nhiều, ít novelty |
| Giá trị thực tiễn | ★★★★☆ — Ngăn học sai thứ tự |
| Độ mới | ★★☆☆☆ — Nhiều LMS đã làm (Coursera, edX) |
| Độ khó | ★★☆☆☆ — Graph traversal + topological sort |
| Khả năng hoàn thành | ★★★★★ — Nhỏ, rõ ràng |

### BT5: Dropout Prediction & Early Intervention

**Mô tả:** Dự đoán học viên có nguy cơ bỏ khóa học dựa trên behavioral patterns, intervention recommendations.

| Tiêu chí | Đánh giá |
|---|---|
| Giá trị nghiên cứu | ★★★★☆ — Learning analytics phổ biến, có dataset công khai |
| Giá trị thực tiễn | ★★★★★ — Retention là KPI quan trọng nhất của LMS |
| Độ mới | ★★★☆☆ — Đã có nhiều nghiên cứu |
| Độ khó | ★★★☆☆ — Classification model + feature engineering |
| Khả năng hoàn thành | ★★★★☆ — Cần data, nhưng scope tập trung |

### BT6: Instructor Analytics & Teaching Insight

**Mô tả:** Dashboard phân tích hành vi học cho giảng viên: lesson nào khó, quiz nào fail nhiều, student flow pattern.

| Tiêu chí | Đánh giá |
|---|---|
| Giá trị nghiên cứu | ★★☆☆☆ — Chủ yếu là engineering, ít research contribution |
| Giá trị thực tiễn | ★★★★★ — Giảng viên rất cần |
| Độ mới | ★★☆☆☆ — Dashboard analytics đã phổ biến |
| Độ khó | ★★☆☆☆ — Aggregate queries + visualization |
| Khả năng hoàn thành | ★★★★★ — Rõ ràng, bounded |

### BT7: Personalized Quiz Generation with Skill Targeting

**Mô tả:** Sinh quiz không random mà target vào skill yếu nhất, điều chỉnh difficulty theo mastery level.

| Tiêu chí | Đánh giá |
|---|---|
| Giá trị nghiên cứu | ★★★★☆ — Computerized Adaptive Testing (CAT) có nền lý thuyết |
| Giá trị thực tiễn | ★★★★☆ — Quiz hiệu quả hơn, chẩn đoán chính xác hơn |
| Độ mới | ★★★☆☆ — CAT đã cũ, nhưng LLM-powered CAT là mới |
| Độ khó | ★★★★☆ — Cần IRT + skill mapping + LLM integration |
| Khả năng hoàn thành | ★★★☆☆ — Phụ thuộc skill taxonomy quality |

### BT8: Learning Pace Adaptation

**Mô tả:** Điều chỉnh tốc độ đề xuất nội dung dựa trên learning velocity, session patterns, retention intervals.

| Tiêu chí | Đánh giá |
|---|---|
| Giá trị nghiên cứu | ★★★☆☆ — Spaced repetition có nền, nhưng pace adaptation ít hơn |
| Giá trị thực tiễn | ★★★☆☆ — Hữu ích nhưng khó đo impact |
| Độ mới | ★★★☆☆ — Niche |
| Độ khó | ★★★☆☆ — Time series analysis + heuristics |
| Khả năng hoàn thành | ★★★★☆ — Focused |

### BT9: Course Quality Scoring & Recommendation

**Mô tả:** Scoring khóa học dựa trên multi-signal: completion rate, review sentiment, dropout rate, quiz performance, instructor response rate.

| Tiêu chí | Đánh giá |
|---|---|
| Giá trị nghiên cứu | ★★★☆☆ — Recommendation system, nhưng ít novelty cho LMS |
| Giá trị thực tiễn | ★★★★☆ — Giúp chọn khóa tốt hơn |
| Độ mới | ★★☆☆☆ — Multi-signal scoring đã phổ biến |
| Độ khó | ★★☆☆☆ — Feature engineering + weighted scoring |
| Khả năng hoàn thành | ★★★★★ — Nhỏ gọn |

### BT10: Multi-Agent Decision Layer cho Personalized Learning

**Mô tả:** Xây dựng lớp quyết định gồm các agent chuyên biệt (chẩn đoán, lập kế hoạch, giải thích) trên nền LMS microservices, với coordination protocol rõ ràng, feedback loop giữa diagnosis và planning.

| Tiêu chí | Đánh giá |
|---|---|
| Giá trị nghiên cứu | ★★★★★ — Kết hợp MAS + adaptive learning + systems architecture |
| Giá trị thực tiễn | ★★★★★ — Giải quyết toàn diện: diagnosis + planning + explanation |
| Độ mới | ★★★★★ — Ít ai triển khai MAS trên microservice LMS thật sự hoạt động |
| Độ khó | ★★★★★ — Nhiều thành phần, cần skill graph + ML + orchestration |
| Khả năng hoàn thành | ★★☆☆☆ — Rủi ro scope explosion rất cao |

### BT11: Competency-Based Progress Tracking

**Mô tả:** Thay đổi cách đo tiến độ từ "% lesson đã xem" sang "% skill đã mastered", dựa trên competency framework.

| Tiêu chí | Đánh giá |
|---|---|
| Giá trị nghiên cứu | ★★★☆☆ — Competency-based education có nền, nhưng implementation ít novelty |
| Giá trị thực tiễn | ★★★★★ — Completion ≠ Mastery là vấn đề kinh điển |
| Độ mới | ★★★☆☆ — Concept đã biết, ít triển khai trên microservices |
| Độ khó | ★★★☆☆ — Cần skill model + assessment mapping |
| Khả năng hoàn thành | ★★★★☆ — Moderate scope |

---

## Top 3 bài toán

| Xếp hạng | Bài toán | Tổng điểm | Lý do chọn |
|---|---|---|---|
| 🥇 | **BT10: Multi-Agent Decision Layer** | Cao nhất về giá trị nghiên cứu + thực tiễn + độ mới | Kết hợp BT1 + BT2 + BT3 vào một kiến trúc thống nhất. Nhưng cần kiểm chứng kỹ xem Multi-Agent có thực sự cần thiết hay không |
| 🥈 | **BT1: Adaptive Learning Path** | Cân bằng tốt giữa tất cả tiêu chí | Bài toán rõ ràng, có nền lý thuyết, đáng nghiên cứu. Câu hỏi: cần Multi-Agent hay backend đủ? |
| 🥉 | **BT2: Skill Gap Diagnosis** | Giá trị nghiên cứu cao, scope kiểm soát được | Focused, có benchmark, nhưng đứng một mình thì thiếu "output có thể hành động" |

---

# PHẦN 3 — KIỂM TRA MULTI-AGENT

## Top 1: Multi-Agent Decision Layer (BT10)

### Nếu KHÔNG dùng Multi-Agent

**Thiết kế bằng backend truyền thống:**

```
┌──────────────────────────────────────────────────────┐
│           Adaptive Learning Service (NestJS)          │
│                                                      │
│  GoalParser         → parse goal text → skill list   │
│  SkillGraphRepo     → query prerequisite graph       │
│  DiagnosisModule    → BKT mastery calculation        │
│  PlannerModule      → scoring + topological sort     │
│  ExplanationModule  → template rendering             │
│                                                      │
│  POST /api/paths/generate                            │
│  GET  /api/paths/:learnerId                          │
│  POST /api/paths/recompute    (Kafka trigger)        │
└──────────────────────────────────────────────────────┘
```

**Đánh giá:**

| Tiêu chí | Đánh giá |
|---|---|
| Có giải quyết được không? | ✅ Có — một service monolithic có thể chứa toàn bộ logic diagnosis + planning |
| Chi phí phát triển | Thấp — 1 service, 1 codebase, 1 database |
| Độ phức tạp | Thấp-Trung bình — tất cả logic trong 1 process |
| Khả năng mở rộng | ⚠️ Hạn chế — khi muốn thay đổi diagnosis model (từ BKT sang DKT), phải sửa trong monolith |
| Khả năng test độc lập | ⚠️ Hạn chế — không thể test diagnosis tách rời khỏi planner |
| Khả năng thay thế module | ⚠️ Tight coupling — BKT và Planner share cùng data model trong process |

**Điểm mạnh:** Đơn giản, nhanh hoàn thành, dễ debug.

**Điểm yếu:** Khi diagnosis logic phức tạp hơn (thêm forgetting curve, thêm behavioral signals), monolith sẽ phình ra. Không có ranh giới rõ ràng giữa "ai quyết định gì".

---

**Thiết kế bằng Rule Engine:**

```
Rules:
  IF quiz_score("java_core") < 60% THEN recommend("java_core_beginner")
  IF completed("java_core") AND NOT completed("oop") THEN recommend("oop")
  IF time_since_last_quiz("sql") > 30 days THEN recommend("sql_review")
```

**Đánh giá:**

| Tiêu chí | Đánh giá |
|---|---|
| Có giải quyết được không? | ⚠️ Một phần — rule cố định không handle uncertainty, partial mastery, hoặc tổ hợp constraints |
| Chi phí | Rất thấp |
| Vấn đề chính | Rule explosion khi số skill > 30, không có probabilistic reasoning, không adapt khi data pattern thay đổi |
| Khi nào phù hợp | Domain nhỏ (< 15 skills), logic đơn giản, không cần personalization sâu |

**Kết luận:** Rule engine **không đủ** cho bài toán adaptive learning path thật sự, vì mastery không phải binary (biết/chưa biết) mà là continuous probability, và constraint space quá lớn cho static rules.

---

**Thiết kế bằng Workflow Engine (Temporal/Conductor):**

```
Workflow: GenerateLearningPath
  Step 1: ParseGoal(goal_text) → skills
  Step 2: QuerySkillGraph(skills) → subgraph
  Step 3: GetLearnerState(learner_id) → progress, quiz
  Step 4: RunDiagnosis(state) → mastery_map
  Step 5: RunPlanner(mastery_map, subgraph, constraints) → path
  Step 6: FormatExplanation(path, evidence) → response
```

**Đánh giá:**

| Tiêu chí | Đánh giá |
|---|---|
| Có giải quyết được không? | ✅ Có — workflow engine handle sequential execution rất tốt |
| Ưu điểm so với backend | Retry, resume, durable execution, compensation |
| Vấn đề chính | Sequential pipeline — không có **feedback loop** giữa steps |
| Khi nào phù hợp | Khi luồng xử lý là linear (A → B → C → D), không có negotiation |

**Điểm yếu quyết định:** Workflow engine xử lý tốt sequential flow, nhưng adaptive learning cần **feedback loop**: Planner phát hiện thiếu prerequisite → cần Diagnosis đánh giá prerequisite đó → Planner điều chỉnh. Đây không phải linear workflow.

---

### Nếu dùng Multi-Agent

**Multi-Agent tạo thêm giá trị gì?**

| Giá trị | Giải thích |
|---|---|
| **Feedback loop tự nhiên** | Diagnosis phát hiện "mastery X = uncertain" → Planner phải quyết định include review hay assume mastery → communication protocol cần thiết |
| **Conflict resolution** | Deadline constraint xung đột với prerequisite depth → cần component đủ authority để trade-off → Orchestrator cần protocol rõ |
| **Independent evolution** | Muốn thay BKT bằng DKT? Chỉ deploy lại Diagnosis Agent. Planner không cần sửa nếu contract giữ nguyên |
| **Partial autonomy** | Diagnosis có thể proactively re-evaluate khi có quiz mới (reactive behavior) mà không cần Planner yêu cầu |
| **Testable isolation** | Test Diagnosis với mock data, test Planner với mock diagnosis output — boundary rõ ràng hơn monolith |

**Giá trị đó có đủ lớn không?**

> **GV1 (Architect):** Có — nhưng chỉ khi hệ thống thực sự implement feedback loop và conflict resolution. Nếu chỉ sequential call thì Multi-Agent = over-engineering.
>
> **GV2 (AI Architect):** Có — nếu Diagnosis Agent có probabilistic model thật (BKT/IRT), và Planner có constraint satisfaction thật. Nếu cả hai chỉ là function thì gọi nó là "agent" không tạo thêm giá trị.
>
> **GV3 (LMS Expert):** Adaptive learning path là bài toán đáng giải, dù dùng multi-agent hay không. Giá trị nằm ở output, không phải kiến trúc.
>
> **GV4 (Thesis Advisor):** Multi-Agent cho phép đề tài có **research contribution về kiến trúc** (coordination protocol, interaction pattern) bên cạnh contribution về AI (knowledge tracing, path optimization). Đây là lợi thế cho khóa luận KTPM.

**Có đang lạm dụng Multi-Agent không?**

> [!WARNING]
> **CÓ, ĐANG LẠM DỤNG Ở 3/5 AGENTS TRONG PROPOSAL HIỆN TẠI.**
>
> - **Goal Agent**: Keyword matching / NLP extraction. Không có autonomy, reactivity, proactiveness, social ability. → Function
> - **Skill Graph Agent**: Deterministic Neo4j query. → Data access layer
> - **Explanation Agent**: Template rendering. → Output formatter
>
> Chỉ **Diagnosis Agent** và **Planner Agent** thể hiện tính agent thật sự (reactive, có reasoning dưới uncertainty, có tương tác có ý nghĩa).

**Kết luận cho BT10:**

> ✅ **NÊN dùng Multi-Agent** — nhưng **CHỈ 2 agent thật** (Diagnosis + Planner) + supporting services/modules. Đổi tên 3 thứ còn lại thành service/function.

---

## Top 2: Adaptive Learning Path (BT1)

### Nếu KHÔNG dùng Multi-Agent

Một `AdaptiveLearningService` monolithic có thể:
1. Nhận mục tiêu → map sang skills (function)
2. Query prerequisite graph (database call)
3. Tính mastery (BKT model call)
4. Sinh path (algorithm call)
5. Format explanation (template call)

**Có giải quyết được không?** ✅ Có. Backend service đủ cho sequential flow.

**Vấn đề:** Khi cần recompute path vì quiz mới, service phải re-run toàn bộ pipeline. Không có cơ chế "chỉ re-run diagnosis cho skill bị ảnh hưởng rồi patch plan" — phải rebuild from scratch.

### Nếu dùng Multi-Agent

Multi-Agent cho phép **incremental recomputation**: Diagnosis Agent chỉ update mastery cho skill liên quan → gửi delta cho Planner → Planner adjust path thay vì rebuild.

**Kết luận cho BT1:**

> ⚠️ **Multi-Agent thêm giá trị ở recomputation và replanning**, nhưng nếu chỉ làm "generate path lần đầu" thì backend đủ. Multi-Agent justified khi hệ thống phải **liên tục adapt** theo learner behavior.

---

## Top 3: Skill Gap Diagnosis (BT2)

### Nếu KHÔNG dùng Multi-Agent

Một `DiagnosisService` chạy BKT model, nhận quiz results, trả mastery probabilities. Hoàn toàn hợp lý là một service độc lập.

### Nếu dùng Multi-Agent

Diagnosis **trở thành agent** khi nó có:
- Reactive behavior: tự re-evaluate khi có quiz event mới (Kafka consumer)
- Proactive behavior: flag skill đang decay (forgetting curve) mà không cần ai hỏi
- Social behavior: communicate uncertain mastery cho Planner Agent

**Kết luận cho BT2:**

> ⚠️ **Diagnosis đứng một mình thì là service đủ rồi.** Nó trở thành "agent" chỉ khi nằm trong hệ thống có Planner để tương tác.

---

## Tổng kết PHẦN 3

| Bài toán | Multi-Agent cần? | Điều kiện |
|---|---|---|
| BT10: Multi-Agent Decision Layer | ✅ CÓ | Phải có feedback loop Diagnosis ↔ Planner, không chỉ sequential pipeline |
| BT1: Adaptive Learning Path | ⚠️ CÓ ĐIỀU KIỆN | Cần nếu system phải continuously adapt; không cần nếu chỉ one-shot generation |
| BT2: Skill Gap Diagnosis | ❌ RIÊNG LẺ KHÔNG CẦN | Trở thành agent chỉ khi kết hợp với Planner |

**Kết luận chung:** Multi-Agent justified khi và chỉ khi hệ thống implement **closed-loop: Diagnosis ↔ Planner** với feedback, conflict resolution, và incremental recomputation. Nếu chỉ sequential pipeline thì over-engineering.

---

# PHẦN 4 — CHỌN ĐỀ TÀI TỐT NHẤT

## Đề tài được chọn

> **BT10: Multi-Agent Decision Layer cho Personalized Learning**
>
> Nhưng **refine lại** thành: Diagnosis–Planner Agent Architecture trên LMS Microservices, với scope kiểm soát được.

## Tại sao chọn BT10

1. **Kết hợp BT1 + BT2 + BT3** vào kiến trúc thống nhất — thay vì giải quyết từng bài toán rời rạc
2. **Tận dụng tối đa codebase NexEdu** — microservices hiện có trở thành data sources cho agent layer
3. **Có research contribution kép**: kiến trúc (coordination protocol, interaction patterns) + AI (knowledge tracing, constraint planning)
4. **Phân biệt rõ với engineering project**: có RQ, hypotheses, evaluation design, baselines
5. **Phù hợp KTPM**: trọng tâm là system design, không phải pure ML

## Tại sao loại các đề tài còn lại

| Đề tài | Lý do loại |
|---|---|
| BT1 riêng lẻ | Adaptive path không cần multi-agent nếu đứng một mình. Scope lại hẹp hơn BT10 |
| BT2 riêng lẻ | Diagnosis đứng một mình chỉ là ML model serving — không đủ scope khóa luận KTPM |
| BT3 | XAI cho recommendation — phụ thuộc vào có recommendation system trước. Không đủ scope độc lập |
| BT4 | Prerequisite graph — engineering task, ít novelty |
| BT5 | Dropout prediction — cần data thật, không tận dụng kiến trúc microservices |
| BT6 | Instructor analytics — engineering project, không phải research |
| BT7 | Adaptive quiz — niche, phụ thuộc skill model |
| BT8 | Learning pace — khó đo impact, data thiếu |
| BT9 | Course quality — quá hẹp |
| BT11 | Competency tracking — component của BT10, không đủ đứng riêng |

## Mức độ phù hợp với khóa luận KTPM

| Khía cạnh | Đánh giá |
|---|---|
| Software Engineering | ✅ Kiến trúc hệ thống phân tán, API design, coordination protocol |
| Novelty | ✅ Triển khai MAS trên microservice LMS thật, không phải simulation |
| Feasibility | ⚠️ Cần scope control rất chặt — chỉ 2 agent thật |
| Evaluation | ✅ Offline metrics + system metrics + user study — 3 lớp đánh giá |
| Industry relevance | ✅ Adaptive learning là nhu cầu thật của EdTech |

---

# PHẦN 5 — THIẾT KẾ HỆ THỐNG

## Problem Statement

### Vấn đề

Các nền tảng LMS hiện tại (bao gồm NexEdu) hoạt động theo mô hình **content delivery**: học viên tự tìm khóa học, tự quyết định thứ tự học, và không nhận được phản hồi có cấu trúc về khoảng cách kỹ năng. Hệ thống không biết học viên giỏi hay yếu skill nào, và không thể đề xuất bước học tiếp theo phù hợp.

### Nguyên nhân

1. Không có **skill model** — mối quan hệ giữa course, lesson, quiz item và skill không được biểu diễn
2. Không có **diagnosis mechanism** — quiz results chỉ dùng cho pass/fail, không phục vụ chẩn đoán mastery
3. Không có **decision layer** — tầng ứng dụng chỉ phục vụ CRUD, không có logic ra quyết định học tập
4. Không có **closed-loop feedback** — kết quả assessment không quay lại ảnh hưởng learning path

### Hậu quả

- Học viên học sai thứ tự (skip prerequisite) → hiệu quả học giảm
- Học viên không biết yếu ở đâu → lãng phí thời gian ôn lại toàn bộ hoặc bỏ qua hoàn toàn
- Giảng viên không có insight về student performance per skill → không thể cải thiện course content
- Completion rate thấp vì không có guidance

### Đối tượng sử dụng

| Đối tượng | Vai trò trong hệ thống |
|---|---|
| **Học viên** | Nhận learning path, xem skill gap analysis, theo dõi mastery progress |
| **Giảng viên** | Xem cohort mastery analytics, nhận insight về content quality per skill |
| **Admin** | Monitor agent system health, skill graph management |

## Success Criteria

### KPI đo lường

| KPI | Target | Cách đo |
|---|---|---|
| **Prerequisite violation rate** | < 10% (vs baseline > 40%) | % bước trong path mà learner thiếu prerequisite |
| **Path relevance (Precision@5)** | > 0.6 | Trong 5 khóa gợi ý đầu tiên, bao nhiêu learner thực sự hoàn thành |
| **Diagnosis accuracy (AUC-ROC)** | > 0.7 | So với ground truth quiz performance |
| **System latency (p95)** | < 3 giây | Thời gian generate path lần đầu |
| **Explanation trust (Likert 1-5)** | > 3.5 | User study questionnaire |

### Điều kiện thành công

1. ✅ Hệ thống agent demonstrably **outperform** ít nhất 1 baseline (static path hoặc rule-based) trên ≥ 1 metric
2. ✅ Diagnosis Agent có probabilistic reasoning thật (BKT/IRT), không phải threshold rule
3. ✅ Planner Agent có constraint satisfaction thật, không phải static lookup
4. ✅ Có **feedback loop** hoạt động: quiz mới → re-diagnosis → re-plan (không chỉ sequential one-shot)
5. ✅ Kiến trúc deploy được trên Docker/K8s, tích hợp với LMS services hiện có

---

# PHẦN 6 — INPUT DOMAIN

## User Data

| Dữ liệu | Ý nghĩa | Nguồn | Cấu trúc | Cách thu thập |
|---|---|---|---|---|
| `user_id`, `email`, `name` | Định danh học viên | auth-service (`auth_db.User`) | UUID, string | Đăng ký tài khoản |
| `role` | STUDENT / INSTRUCTOR / ADMIN | auth-service | enum | Đăng ký + upgrade flow |
| `created_at` | Thời gian bắt đầu sử dụng hệ thống | auth-service | timestamptz | Tự động |
| `self_declared_level` | Trình độ tự khai (beginner/intermediate/advanced) | **MỚI** — cần thêm field vào user profile | enum | Onboarding form |
| `learning_goal_text` | Mục tiêu tự do (ví dụ: "muốn trở thành backend java developer") | **MỚI** — `learning_goal` table | text | Goal setting UI |
| `hours_per_week` | Thời lượng học mỗi tuần | **MỚI** — goal setting | integer | Goal setting UI |
| `deadline_preference` | Thời hạn mong muốn | **MỚI** — goal setting | integer (weeks) | Goal setting UI |

## Learning Data

| Dữ liệu | Ý nghĩa | Nguồn | Cấu trúc | Cách thu thập |
|---|---|---|---|---|
| `enrollment` | Khóa học đã đăng ký | learning-service (`learning_db.Enrollment`) | `{learner_id, course_id, enrolled_at}` | Enrollment flow (free/paid) |
| `lesson_progress` | Tiến độ từng bài học | learning-service (`learning_db.LessonProgress`) | `{learner_id, lesson_id, is_completed, progress_percent, updated_at}` | Video player events + manual complete |
| `certificate` | Chứng chỉ đã cấp | learning-service (`learning_db.Certificate`) | `{learner_id, course_id, issued_at}` | Auto-issue khi 100% completion |
| `course_completion_percent` | % hoàn thành tổng thể | Tính toán từ lesson_progress | numeric | Aggregate query |

## Assessment Data

| Dữ liệu | Ý nghĩa | Nguồn | Cấu trúc | Cách thu thập |
|---|---|---|---|---|
| `quiz_attempt` | Kết quả quiz | **MỚI** — cần bảng riêng thay vì LLM-generated ephemeral quiz | `{learner_id, quiz_id, lesson_id, score, answers[], timestamp}` | Quiz submission |
| `quiz_item_response` | Câu trả lời từng item | **MỚI** — item-level granularity | `{attempt_id, item_id, skill_id, is_correct, response_time_ms}` | Quiz submission |
| `quiz_item_skill_mapping` | Item → Skill mapping | **MỚI** — cần xây dựng | `{item_id, skill_id, difficulty}` | Domain expert tagging |

> [!IMPORTANT]
> **Assessment Data là rào cản lớn nhất.** Hiện tại quiz do LLM sinh ad-hoc, không lưu trữ, không map vào skill. Để Diagnosis Agent hoạt động, PHẢI có:
> 1. Quiz items persistent (không ephemeral)
> 2. Item-level responses (không chỉ tổng điểm)
> 3. Item ↔ Skill mapping (cần domain expert)

## Behavioral Data

| Dữ liệu | Ý nghĩa | Nguồn | Cấu trúc | Cách thu thập |
|---|---|---|---|---|
| `tracking_event` | Event học tập chuẩn hóa | **MỚI** — tracking pipeline | `{learner_id, session_id, object_type, object_id, verb, ts, duration_ms, payload}` | Frontend event emitter |
| `session` | Phiên học tập | **MỚI** | `{session_id, learner_id, start_time, end_time, events_count}` | Session tracking middleware |

> [!NOTE]
> Behavioral Data là **nice-to-have**, không phải must-have cho MVP. Diagnosis Agent có thể hoạt động chỉ với quiz results + completion data. Tracking events nâng cao chất lượng diagnosis nhưng tốn effort xây pipeline.

## Course Data

| Dữ liệu | Ý nghĩa | Nguồn | Cấu trúc | Cách thu thập |
|---|---|---|---|---|
| `course` | Metadata khóa học | course-service (`course_db.Course`) | `{id, title, description, level, price, category, instructor_id}` | Instructor tạo |
| `chapter` | Cấu trúc chương | course-service | `{id, course_id, title, order}` | Instructor tạo |
| `lesson` | Cấu trúc bài học | course-service | `{id, chapter_id, title, type, duration, order}` | Instructor tạo |
| `review` | Đánh giá khóa học | course-service | `{course_id, user_id, rating, comment}` | Học viên submit |
| `category` | Danh mục | course-service | `{id, name, slug}` | Admin tạo |

## Skill Data

| Dữ liệu | Ý nghĩa | Nguồn | Cấu trúc | Cách thu thập |
|---|---|---|---|---|
| `skill` | Taxonomy kỹ năng | **MỚI** — skill graph store | `{id, name, domain, level, description}` | Domain expert xây dựng |
| `skill_prerequisite` | Quan hệ tiên quyết | **MỚI** | `{skill_id, prereq_skill_id, weight}` | Domain expert xây dựng |
| `course_skill_mapping` | Course → Skill | **MỚI** | `{course_id, skill_id, coverage}` | Semi-auto (LLM suggest + expert verify) |
| `lesson_skill_mapping` | Lesson → Skill | **MỚI** | `{lesson_id, skill_id, coverage}` | Semi-auto |
| `learner_skill_state` | Mastery probability | **MỚI** — Diagnosis Agent output | `{learner_id, skill_id, mastery_prob, confidence, evidence, updated_at}` | Diagnosis Agent computation |

> [!IMPORTANT]
> **Skill Data là thành phần hoàn toàn mới phải xây từ đầu.** Đây là single biggest effort trong đề tài. Cần:
> 1. Taxonomy cho 1 domain (ví dụ: Backend Web Dev, 50-100 skills)
> 2. Prerequisite graph (DAG, ~100-200 edges)
> 3. Course ↔ Skill mapping cho 30-50 courses
> 4. Quiz Item ↔ Skill mapping

## Knowledge Graph Data

| Dữ liệu | Ý nghĩa | Nguồn | Cấu trúc |
|---|---|---|---|
| `role_skill_mapping` | Role mục tiêu → Required skills | **MỚI** | `{role_id, skill_id, importance}` |
| `prerequisite_graph` | Full DAG skill → prerequisite | **MỚI** | Adjacency list hoặc Neo4j |

## External Data (nếu cần)

| Dữ liệu | Ý nghĩa | Khi nào cần |
|---|---|---|
| Public skill taxonomy (ESCO, O*NET) | Reference cho xây dựng skill model | Nice-to-have, dùng làm seed |
| Public quiz dataset (ASSISTments, EdNet) | Benchmark cho Diagnosis model | Validation, không phải production data |

---

# PHẦN 7 — OUTPUT DOMAIN

## Toàn bộ output có thể tạo ra

### 1. Personalized Learning Path

| Thuộc tính | Chi tiết |
|---|---|
| **Ai sử dụng** | Học viên |
| **Giá trị** | Biết chính xác nên học gì tiếp, theo thứ tự nào, trong bao lâu |
| **Cách đo** | Prerequisite violation rate, Precision@K, completion rate so với static path |

### 2. Skill Gap Analysis Report

| Thuộc tính | Chi tiết |
|---|---|
| **Ai sử dụng** | Học viên, Giảng viên |
| **Giá trị** | Biết rõ skill nào đã mastered, skill nào yếu, confidence level |
| **Cách đo** | Diagnosis accuracy (AUC-ROC vs ground truth), user perceived usefulness (Likert) |

### 3. Mastery Progress Dashboard

| Thuộc tính | Chi tiết |
|---|---|
| **Ai sử dụng** | Học viên |
| **Giá trị** | Visualize mastery trajectory theo thời gian, thay vì % completion |
| **Cách đo** | Engagement metrics (frequency of dashboard visits), user satisfaction |

### 4. Explainable Recommendation

| Thuộc tính | Chi tiết |
|---|---|
| **Ai sử dụng** | Học viên |
| **Giá trị** | Hiểu TẠI SAO hệ thống gợi ý khóa X — tăng trust và acceptance |
| **Cách đo** | Trust score (Likert), acceptance rate (% đề xuất được follow) |

### 5. Prerequisite Justification per Step

| Thuộc tính | Chi tiết |
|---|---|
| **Ai sử dụng** | Học viên |
| **Giá trị** | Mỗi bước trong path đi kèm lý do: "bạn cần học X trước Y vì skill A là prerequisite của B" |
| **Cách đo** | Clarity score (Likert), reduction in out-of-order learning |

### 6. Remediation Plan

| Thuộc tính | Chi tiết |
|---|---|
| **Ai sử dụng** | Học viên |
| **Giá trị** | Khi quiz kém → gợi ý cụ thể lesson/resource nào cần ôn lại |
| **Cách đo** | Post-remediation quiz improvement |

### 7. Instructor Cohort Insight

| Thuộc tính | Chi tiết |
|---|---|
| **Ai sử dụng** | Giảng viên |
| **Giá trị** | "70% học viên yếu skill SQL Joins trong khóa Database" → giảng viên biết cần bổ sung content |
| **Cách đo** | Instructor action rate (có sửa content sau khi nhận insight không) |

### 8. Competency Report

| Thuộc tính | Chi tiết |
|---|---|
| **Ai sử dụng** | Học viên (cho CV/portfolio), Giảng viên (đánh giá) |
| **Giá trị** | Báo cáo năng lực chính thức dựa trên mastery data thay vì chỉ certificate |
| **Cách đo** | External validity (employer/mentor assessment correlation) |

### 9. Progress Forecast

| Thuộc tính | Chi tiết |
|---|---|
| **Ai sử dụng** | Học viên |
| **Giá trị** | "Với tốc độ hiện tại, bạn sẽ hoàn thành mục tiêu trong ~6 tuần" |
| **Cách đo** | Forecast accuracy (predicted vs actual completion time) |

### 10. Learning Strategy Suggestion

| Thuộc tính | Chi tiết |
|---|---|
| **Ai sử dụng** | Học viên |
| **Giá trị** | "Bạn nên review skill X trước khi tiếp tục" hoặc "Bạn đang học quá nhanh, nên ôn lại" |
| **Cách đo** | Behavior change rate, mastery improvement |

---

## Phân loại MoSCoW

### Must Have (MVP — bắt buộc cho thesis defense)

| Output | Lý do Must Have |
|---|---|
| **Personalized Learning Path** | Đây là core deliverable. Không có path → đề tài không có output |
| **Skill Gap Analysis Report** | Chứng minh Diagnosis Agent hoạt động |
| **Prerequisite Justification** | Chứng minh path tôn trọng prerequisite |

### Should Have (nên có — tăng chất lượng thesis đáng kể)

| Output | Lý do Should Have |
|---|---|
| **Explainable Recommendation** | Chứng minh hệ thống transparent, phục vụ user study về trust |
| **Mastery Progress Dashboard** | Visualization cho demo, phục vụ evaluation |
| **Remediation Plan** | Chứng minh closed-loop hoạt động (quiz kém → re-plan) |

### Nice to Have (nếu còn thời gian)

| Output | Lý do Nice to Have |
|---|---|
| Instructor Cohort Insight | Valuable nhưng thuộc analytics scope, không phải agent scope |
| Competency Report | Cần external validation, khó làm trong khóa luận |
| Progress Forecast | Cần time-series model, thêm complexity |
| Learning Strategy Suggestion | Vague, khó đo, khó implement chính xác |

---

# PHẦN 8 — MULTI-AGENT DESIGN

## Nguyên tắc đánh giá: Litmus Test cho Agent

Mỗi thành phần phải trả lời 4 câu hỏi Wooldridge–Jennings:

| Property | Câu hỏi |
|---|---|
| **Autonomy** | Nó có hoạt động và duy trì state mà không cần ai ra lệnh trực tiếp? |
| **Reactivity** | Nó có phản ứng khi environment thay đổi (quiz mới, progress mới)? |
| **Proactiveness** | Nó có chủ động hành động hướng tới goal mà không cần trigger? |
| **Social ability** | Nó có tương tác với agent khác theo cách ảnh hưởng quyết định? |

---

## Agent 1: Diagnosis Agent ✅

### Agent Name
**Diagnosis Agent** (hay Learner Model Agent)

### Mission
Liên tục ước lượng và cập nhật trạng thái mastery cho từng skill của mỗi học viên, dựa trên evidence đa nguồn.

### Input

| Input | Nguồn | Khi nào |
|---|---|---|
| `quiz_item_responses[]` | Quiz submission event (Kafka) | Khi học viên submit quiz |
| `lesson_progress_update` | Learning-service event | Khi lesson completed |
| `current_skill_state` | Own persistent state (`learner_skill_state` table) | Mỗi lần re-evaluate |
| `quiz_item_skill_mapping` | Skill graph store | Lookup |
| `time_since_last_practice` | Computed from timestamps | Forgetting curve input |

### Output

| Output | Cấu trúc | Consumer |
|---|---|---|
| `mastery_update` | `{learner_id, skill_id, mastery_prob, confidence, delta, evidence[], updated_at}` | Planner Agent (qua Orchestrator) |
| `weak_skills_alert` | `{learner_id, skills_below_threshold[], trigger_event}` | Orchestrator (trigger re-plan) |
| `proactive_decay_alert` | `{learner_id, skill_id, predicted_mastery_at_T}` | Orchestrator (trigger review suggestion) |

### Tool Access
- Read: `learner_skill_state` table (own database)
- Read: `quiz_item_skill_mapping` (skill graph store)
- Read (internal API): `GET /internal/learners/{id}/progress` từ learning-service
- Write: `learner_skill_state` table
- Kafka consumer: `quiz.submitted`, `lesson.completed`

### Memory
- **Persistent state**: `learner_skill_state` table — mastery probability per skill, evidence history
- **BKT model parameters**: P(L₀), P(T), P(G), P(S) per skill — fitted offline hoặc per-domain defaults

### Decision Authority
- Quyết định mastery probability → **có thể thay đổi toàn bộ learning path** khi Planner nhận được delta
- Quyết định confidence → ảnh hưởng Planner: confidence thấp → Planner có thể include "assessment step" trước khi tiếp tục
- Quyết định decay alert → trigger review suggestion mà Planner phải xử lý

### Vì sao agent này phải tồn tại

1. **Autonomy:** Diagnosis Agent duy trì state liên tục (`learner_skill_state`) và tự update khi có event mới — không phải stateless function
2. **Reactivity:** React khi `quiz.submitted` event arrive — re-evaluate mastery cho skills liên quan
3. **Proactiveness:** Có thể proactively detect mastery decay (forgetting curve) và gửi alert mà không cần ai hỏi
4. **Social ability:** Output (mastery delta, weak skills alert) trực tiếp ảnh hưởng Planner Agent decisions

> **Litmus test: PASS.** Đây là agent thật sự, không thể thay bằng function call vì cần persistent state + reactive + proactive behavior.

---

## Agent 2: Planner Agent ✅

### Agent Name
**Planner Agent** (hay Path Optimization Agent)

### Mission
Sinh và maintain learning path tối ưu cho mỗi học viên, thỏa mãn prerequisite constraints, time budget, course availability, và skill gap priorities.

### Input

| Input | Nguồn | Khi nào |
|---|---|---|
| `skill_gap` | Diagnosis Agent output | Khi diagnosis update đến |
| `target_skills` | Goal Parser output (qua Orchestrator) | Khi learner đặt/thay đổi goal |
| `prerequisite_graph` | Skill graph store | Query khi planning |
| `available_courses` | Course-service (internal API) | Query khi planning |
| `learner_constraints` | User profile (hours/week, deadline) | Query khi planning |
| `owned_courses` | Payment-service hoặc learning-service | Query khi planning |
| `course_quality_prior` | Review aggregate | Query khi planning |

### Output

| Output | Cấu trúc | Consumer |
|---|---|---|
| `learning_path` | `{plan_id, learner_id, goal_id, version, steps[{order, course_id, target_skill, score, prereq_justification}]}` | Frontend (hiển thị cho learner) |
| `path_explanation` | `{summary, step_rationales[], evidence_used[]}` | Frontend (explanation panel) |
| `replan_notification` | `{learner_id, old_plan_id, new_plan_id, changes[], trigger_reason}` | Notification-service |
| `assessment_request` | `{learner_id, skill_id, reason: "low confidence"}` | Orchestrator → redirect về quiz |

### Tool Access
- Read (internal API): `GET /internal/courses?skills=...` từ course-service
- Read (internal API): `GET /internal/enrollment/check` từ learning-service
- Read: prerequisite graph (skill graph store)
- Write: `path_plan`, `path_step` tables (own database)
- Publish: `path.created`, `path.updated` events (Kafka)

### Memory
- **Active plans**: `path_plan` + `path_step` tables — current active plan per learner per goal
- **Plan history**: versioned plans — cho phép compare và rollback
- **Planning heuristics**: learned weights cho scoring function (optional, nâng cao)

### Decision Authority
- Quyết định thứ tự học → **core output** của toàn bộ hệ thống
- Quyết định skip/include step → ảnh hưởng learning experience trực tiếp
- Quyết định request additional assessment → gửi yêu cầu về Orchestrator → quiz service
- Quyết định trade-off khi constraints mâu thuẫn (deadline vs prerequisite depth)

### Vì sao agent này phải tồn tại

1. **Autonomy:** Duy trì active plans, tự versioning khi replan
2. **Reactivity:** React khi nhận mastery delta từ Diagnosis → adjust plan thay vì rebuild
3. **Proactiveness:** Detect khi deadline approaching nhưng plan chưa hoàn thành → adjust pace/skip optional skills
4. **Social ability:** Request assessment từ Diagnosis (qua Orchestrator) khi confidence quá thấp → **feedback loop**

> **Litmus test: PASS.** Planner không phải stateless algorithm — nó maintain plans, react to changes, và initiate communication.

---

## Module 3: Goal Parser ❌ KHÔNG PHẢI AGENT

### Tên: Goal Parser (Function/Module)

### Mission
Parse free-text goal → structured target skills + constraints

### Input
- `goal_text` (string): "Muốn trở thành backend java developer trong 3 tháng"
- `user_profile`: self-declared level, hours/week

### Output
- `target_skills[]`: ["java_core", "oop", "sql", "rest_api", "spring_boot"]
- `target_role`: "backend_java_developer"
- `constraints`: {hours_per_week: 10, deadline_weeks: 12}

### Vì sao KHÔNG phải agent

| Property | Đánh giá |
|---|---|
| Autonomy | ❌ Stateless function — nhận input, trả output, xong |
| Reactivity | ❌ Không react gì — chỉ gọi khi user submit goal |
| Proactiveness | ❌ Không chủ động làm gì |
| Social ability | ❌ Không tương tác với Diagnosis/Planner — chỉ trả kết quả |

**Kết luận:** Đây là `parseGoal()` function. Có thể dùng LLM để extract skills từ text, nhưng đó là API call, không phải agent behavior. **Triển khai như module trong Orchestrator hoặc utility service.**

---

## Module 4: Skill Graph Service ❌ KHÔNG PHẢI AGENT

### Tên: Skill Graph Repository (Data Access Layer)

### Mission
Cung cấp prerequisite graph queries: subgraph extraction, topological sort, path finding

### Input
- `target_skills[]`
- `query_type`: subgraph / shortest_path / all_prerequisites

### Output
- Prerequisite subgraph
- Candidate courses per skill
- Topological ordering

### Vì sao KHÔNG phải agent

| Property | Đánh giá |
|---|---|
| Autonomy | ❌ Database query — deterministic, stateless |
| Reactivity | ❌ Không react — chỉ respond khi query |
| Proactiveness | ❌ Không chủ động |
| Social ability | ❌ Không tương tác — trả data khi hỏi |

**Kết luận:** Đây là `SkillGraphRepository` — data access layer. Query `MATCH (s)-[:PREREQ_FOR*]->(t) WHERE t.id IN $targets` không cần agent. **Triển khai như repository class trong Orchestrator hoặc shared service.**

---

## Module 5: Explanation Module ⚠️ MODULE, KHÔNG PHẢI AGENT ĐỘC LẬP

### Tên: Explanation Formatter (Output Module của Planner)

### Mission
Format path + evidence thành human-readable explanation

### Input
- `learning_path` từ Planner
- `evidence_bundle` từ Diagnosis (mastery scores, quiz results)
- `prerequisite_chain` từ Skill Graph

### Output
- Structured explanation per step
- Summary rationale
- Optional: LLM-paraphrased natural language version

### Vì sao KHÔNG phải agent

| Property | Đánh giá |
|---|---|
| Autonomy | ❌ Không có state — format mỗi lần gọi |
| Reactivity | ❌ Không react — chỉ format khi được gọi |
| Proactiveness | ❌ Không chủ động |
| Social ability | ⚠️ Nhận data từ cả Diagnosis và Planner — nhưng chỉ là consumer, không ảnh hưởng ngược |

**Kết luận:** Explanation là **output formatting step** trong Planner Agent, hoặc module riêng trong Orchestrator. Không cần agent riêng vì không có decision-making, chỉ có presentation logic.

---

## Orchestrator (Điều phối)

Orchestrator **không phải agent** — nó là **coordination infrastructure**:

| Trách nhiệm | Chi tiết |
|---|---|
| Routing | Nhận request từ API Gateway → gọi Goal Parser → gọi Skill Graph → gọi Diagnosis → gọi Planner |
| Feedback loop | Khi Planner request additional assessment → route về quiz → wait for result → re-call Diagnosis |
| Conflict resolution | Khi Diagnosis trả "low confidence" → decide: include assessment step hoặc proceed with uncertainty |
| Audit trail | Log mọi agent interaction, evidence used, decisions made |
| Error handling | Retry, timeout, fallback khi agent fail |

---

## Tổng kết PHẦN 8

| Thành phần | Loại | Litmus Test |
|---|---|---|
| **Diagnosis Agent** | ✅ Agent | PASS — stateful, reactive, proactive, social |
| **Planner Agent** | ✅ Agent | PASS — stateful, reactive, proactive, social |
| Goal Parser | ❌ Function | FAIL — stateless, no reactivity/proactiveness |
| Skill Graph Service | ❌ Data Layer | FAIL — deterministic query, no reasoning |
| Explanation Module | ❌ Output Formatter | FAIL — no decision authority |
| Orchestrator | Infrastructure | Coordination layer, không phải agent |

**Hệ thống cuối cùng: 2 Agents + 3 Supporting Modules + 1 Orchestrator**

---

# PHẦN 9 — ARCHITECTURE

## Context Diagram

```
┌─────────────────────────────────────────────────────┐
│                                                     │
│                  NexEdu Platform                     │
│                                                     │
│  ┌─────────────────────────────────────────────┐    │
│  │        Adaptive Learning Subsystem           │    │
│  │  (Agent Orchestrator + Diagnosis + Planner)  │    │
│  └─────────────────────────────────────────────┘    │
│                                                     │
│  ┌─────────────────────────────────────────────┐    │
│  │        LMS Core Subsystem                    │    │
│  │  (Auth, Course, Learning, Payment, etc.)     │    │
│  └─────────────────────────────────────────────┘    │
│                                                     │
└─────────────────────────────────────────────────────┘
         ▲                              ▲
         │                              │
    ┌────┴────┐                    ┌────┴────┐
    │ Học viên │                    │Giảng viên│
    └─────────┘                    └─────────┘
```

**Mô tả:** NexEdu Platform bao gồm 2 subsystem chính: LMS Core (đã tồn tại, xử lý CRUD/payment/enrollment) và Adaptive Learning Subsystem (mới, chứa agents). Học viên tương tác qua web để nhận learning path, giảng viên nhận cohort insights.

---

## Container Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                     External Boundary                            │
│                                                                  │
│  ┌──────────────┐                                                │
│  │ Web Client   │ Next.js 15                                     │
│  │ (Browser)    │ Server Actions                                 │
│  └──────┬───────┘                                                │
│         │ HTTPS                                                  │
│  ┌──────▼───────┐                                                │
│  │ Kong Gateway │ JWT verify, rate limit                         │
│  └──┬───────┬───┘                                                │
│     │       │                                                    │
│     ▼       ▼                                                    │
│  ┌─────────────────────┐  ┌───────────────────────────────────┐  │
│  │ LMS Containers      │  │ Adaptive Learning Containers      │  │
│  │                     │  │                                   │  │
│  │ ┌─────────────────┐ │  │ ┌───────────────────────────────┐ │  │
│  │ │ auth-service    │ │  │ │ Agent Orchestrator (NestJS)   │ │  │
│  │ │ [NestJS :3101]  │ │  │ │ [:3009]                       │ │  │
│  │ ├─────────────────┤ │  │ │ - Goal Parser module          │ │  │
│  │ │ course-service  │ │  │ │ - Skill Graph queries         │ │  │
│  │ │ [Express :3002] │ │  │ │ - Explanation formatter       │ │  │
│  │ ├─────────────────┤ │  │ │ - Agent coordination logic    │ │  │
│  │ │ learning-service│ │  │ │ - Kafka consumer/producer     │ │  │
│  │ │ [Express :3006] │ │  │ └──────┬──────────┬─────────────┘ │  │
│  │ ├─────────────────┤ │  │        │          │               │  │
│  │ │ payment-service │ │  │ ┌──────▼───┐ ┌────▼──────┐       │  │
│  │ │ [Express :3003] │ │  │ │Diagnosis │ │ Planner   │       │  │
│  │ ├─────────────────┤ │  │ │Agent     │ │ Agent     │       │  │
│  │ │ notification    │ │  │ │[Py:3010] │ │[Py:3011]  │       │  │
│  │ │ [Express :3005] │ │  │ │BKT/XGB   │ │CSP/Graph  │       │  │
│  │ └─────────────────┘ │  │ └──────────┘ └───────────┘       │  │
│  │                     │  │                                   │  │
│  └─────────────────────┘  └───────────────────────────────────┘  │
│                                                                  │
│  ┌───────────────────────────────────────────────────────────┐   │
│  │ Data Stores                                               │   │
│  │ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────────┐  │   │
│  │ │auth_db   │ │course_db │ │learning  │ │adaptive_db   │  │   │
│  │ │(Neon PG) │ │(Neon PG) │ │_db       │ │(Neon PG)     │  │   │
│  │ │          │ │          │ │(Neon PG) │ │skill_state   │  │   │
│  │ │          │ │+ skill   │ │          │ │path_plan     │  │   │
│  │ │          │ │ graph*   │ │          │ │tracking_event│  │   │
│  │ └──────────┘ └──────────┘ └──────────┘ └──────────────┘  │   │
│  └───────────────────────────────────────────────────────────┘   │
│                                                                  │
│  ┌────────────────────────────┐                                  │
│  │ Kafka + Zookeeper          │                                  │
│  │ Topics: quiz.submitted, lesson.completed,                     │
│  │         path.created, path.updated,                           │
│  │         mastery.updated                                       │
│  └────────────────────────────┘                                  │
└─────────────────────────────────────────────────────────────────┘

* Skill graph có thể nằm trong course_db (PG adjacency table) 
  hoặc adaptive_db. Khuyến nghị: adaptive_db.
```

---

## Component Diagram (Adaptive Learning Subsystem)

```
┌────────────────────────────────────────────────────────────┐
│                  Agent Orchestrator Service                  │
│                                                            │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐ │
│  │ PathController│  │ DiagController│  │ RecomputeWorker │ │
│  │              │  │              │  │ (Kafka Consumer) │ │
│  │ POST /paths  │  │ GET /diag    │  │ quiz.submitted   │ │
│  │ GET /paths   │  │              │  │ lesson.completed │ │
│  └──────┬───────┘  └──────────────┘  └────────┬─────────┘ │
│         │                                      │           │
│  ┌──────▼──────────────────────────────────────▼─────────┐ │
│  │              Coordination Engine                       │ │
│  │                                                       │ │
│  │  1. Goal Parser (module)                              │ │
│  │     goal_text → target_skills                         │ │
│  │                                                       │ │
│  │  2. Skill Graph Client (module)                       │ │
│  │     target_skills → prerequisite_subgraph             │ │
│  │                                                       │ │
│  │  3. Data Aggregator (module)                          │ │
│  │     collect learner state from LMS services           │ │
│  │                                                       │ │
│  │  4. Diagnosis Agent Client (HTTP/gRPC)                │ │
│  │     learner_state → mastery_map → skill_gap           │ │
│  │                                                       │ │
│  │  5. FEEDBACK LOOP CHECK                               │ │
│  │     if planner needs assessment → route to quiz       │ │
│  │     if diagnosis confidence low → include assessment  │ │
│  │                                                       │ │
│  │  6. Planner Agent Client (HTTP/gRPC)                  │ │
│  │     skill_gap + graph + constraints → path            │ │
│  │                                                       │ │
│  │  7. Explanation Formatter (module)                    │ │
│  │     path + evidence → structured explanation          │ │
│  └───────────────────────────────────────────────────────┘ │
│                                                            │
│  ┌──────────────────────────────────────────────────────┐  │
│  │ Audit Logger                                         │  │
│  │ Log: agent calls, decisions, evidence, latency       │  │
│  └──────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────┘
```

---

## Data Flow Diagram

```
┌─────────────────────────────────────────────────────────────┐
│ FLOW 1: Initial Path Generation (Synchronous)               │
│                                                             │
│ User sets goal                                              │
│   │                                                         │
│   ▼                                                         │
│ Goal Parser: "backend java dev" → [java_core, oop, sql...] │
│   │                                                         │
│   ▼                                                         │
│ Skill Graph Query: [java_core, oop...] → prereq subgraph   │
│   │                                                         │
│   ▼                                                         │
│ Data Aggregator: collect from learning/course/payment svc   │
│   │                                                         │
│   ▼                                                         │
│ Diagnosis Agent: state → {java_core: 0.3, oop: 0.7, ...}  │
│   │                                                         │
│   ├─── confidence < threshold? ──► include assessment step  │
│   │                                                         │
│   ▼                                                         │
│ Planner Agent: gap + graph + constraints → ordered path     │
│   │                                                         │
│   ├─── prerequisite missing from diagnosis? ──► re-query ◄──┤
│   │    Diagnosis for that skill (FEEDBACK LOOP)             │
│   │                                                         │
│   ▼                                                         │
│ Explanation: path + evidence → structured rationale         │
│   │                                                         │
│   ▼                                                         │
│ Response to User (< 3 seconds target)                       │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│ FLOW 2: Incremental Recomputation (Async via Kafka)         │
│                                                             │
│ Quiz submitted → Kafka topic `quiz.submitted`               │
│   │                                                         │
│   ▼                                                         │
│ Orchestrator Kafka Consumer receives event                  │
│   │                                                         │
│   ▼                                                         │
│ Diagnosis Agent: re-evaluate ONLY affected skills           │
│   │                                                         │
│   ├─── mastery delta > threshold?                           │
│   │     YES → trigger Planner re-plan (incremental)         │
│   │     NO  → update state, no re-plan needed               │
│   │                                                         │
│   ▼ (if YES)                                                │
│ Planner Agent: adjust existing path (not rebuild)           │
│   │                                                         │
│   ▼                                                         │
│ Notification: "Your learning path has been updated"         │
└─────────────────────────────────────────────────────────────┘
```

---

## Agent Interaction Flow

```
┌──────────────────────────────────────────────────────────────┐
│ INTERACTION PATTERN: Diagnosis ↔ Planner Feedback Loop       │
│                                                              │
│                    Orchestrator                               │
│                        │                                     │
│          ┌─────────────┼─────────────┐                       │
│          │             │             │                        │
│          ▼             │             ▼                        │
│   ┌────────────┐       │      ┌────────────┐                 │
│   │ Diagnosis  │       │      │  Planner   │                 │
│   │   Agent    │       │      │   Agent    │                 │
│   └─────┬──────┘       │      └──────┬─────┘                 │
│         │              │             │                        │
│         │ 1. mastery   │             │                        │
│         │    results   │             │                        │
│         │─────────────►│────────────►│                        │
│         │              │             │                        │
│         │              │ 2. planner  │                        │
│         │              │    discovers│                        │
│         │              │    undiag-  │                        │
│         │              │    nosed    │                        │
│         │              │    prereq   │                        │
│         │              │◄────────────│                        │
│         │              │ "assess     │                        │
│         │              │  skill_X"   │                        │
│         │              │             │                        │
│         │ 3. diagnose  │             │                        │
│         │    skill_X   │             │                        │
│         │◄─────────────│             │                        │
│         │              │             │                        │
│         │ 4. mastery   │             │                        │
│         │    for X     │             │                        │
│         │─────────────►│────────────►│                        │
│         │              │             │                        │
│         │              │ 5. final    │                        │
│         │              │    path     │                        │
│         │              │◄────────────│                        │
│         │              │             │                        │
└──────────────────────────────────────────────────────────────┘

Pattern: REQUEST-REPLY with ITERATIVE REFINEMENT
Not: simple sequential pipeline
```

**Tại sao pattern này quan trọng:** Đây là điểm phân biệt cốt lõi giữa "Multi-Agent" thật sự và "sequential pipeline đổi tên". Nếu luồng chỉ là `A → B → C → D → response`, đó là workflow engine, không phải MAS. Feedback loop (bước 2-4 trong sơ đồ) là evidence rằng agents thực sự tương tác và ảnh hưởng quyết định lẫn nhau.

---

# PHẦN 10 — THESIS SCOPE

## Must Have (MVP — bắt buộc hoàn thành)

| Item | Độ khó | Thời gian ước lượng | Rủi ro |
|---|---|---|---|
| Skill taxonomy cho 1 domain (50-100 skills) | ★★★☆☆ | 2-3 tuần | 🟡 Chất lượng taxonomy ảnh hưởng toàn bộ |
| Prerequisite graph (DAG, PG adjacency tables) | ★★☆☆☆ | 1 tuần | 🟢 Straightforward |
| Course ↔ Skill mapping (30-50 courses) | ★★★☆☆ | 2 tuần | 🟡 Cần manual + LLM-assisted |
| Quiz item bank (persistent, skill-tagged) | ★★★★☆ | 2-3 tuần | 🔴 Thay đổi lớn từ ephemeral quiz hiện tại |
| Diagnosis Agent (BKT baseline) | ★★★☆☆ | 3-4 tuần | 🟡 BKT implementation OK, tuning cần data |
| Planner Agent (constraint solver + scoring) | ★★★★☆ | 3-4 tuần | 🟡 Algorithm OK, edge cases nhiều |
| Agent Orchestrator (coordination + feedback loop) | ★★★☆☆ | 2-3 tuần | 🟡 Integration complexity |
| API tích hợp LMS services (internal APIs) | ★★☆☆☆ | 1-2 tuần | 🟢 Pattern đã có sẵn |
| Frontend: Learning Path UI + Skill Gap View | ★★★☆☆ | 2 tuần | 🟢 Next.js đã quen |
| Evaluation: 3 baselines + offline metrics | ★★★★☆ | 3 tuần | 🔴 Cần synthetic data nếu không có user thật |
| Thesis report | ★★★☆☆ | 4-6 tuần (song song) | 🟡 Song song với development |

**Tổng thời gian Must Have:** ~20-28 tuần (5-7 tháng)

## Should Have

| Item | Độ khó | Thời gian | Rủi ro |
|---|---|---|---|
| User study (20-30 người, Likert questionnaire) | ★★★☆☆ | 3 tuần (recruit + run + analyze) | 🟡 Recruit participants |
| Explanation module (template + optional LLM) | ★★☆☆☆ | 1-2 tuần | 🟢 Straightforward |
| Mastery progress dashboard (visualization) | ★★☆☆☆ | 1-2 tuần | 🟢 |
| Kafka-driven recomputation (async path update) | ★★★☆☆ | 2 tuần | 🟡 Kafka đã có, thêm topics |
| Tracking event pipeline (basic) | ★★★☆☆ | 2 tuần | 🟡 Schema + frontend emitter |

## Nice to Have

| Item | Độ khó | Thời gian | Rủi ro |
|---|---|---|---|
| Neo4j thay cho PG adjacency | ★★★☆☆ | 2 tuần | 🟡 Thêm infra |
| DKT (Deep Knowledge Tracing) as Diagnosis upgrade | ★★★★★ | 4+ tuần | 🔴 Cần data dày, GPU |
| Instructor cohort insight dashboard | ★★★☆☆ | 2 tuần | 🟢 |
| Forgetting curve / proactive decay detection | ★★★☆☆ | 2 tuần | 🟡 |
| A/B test infrastructure | ★★★★☆ | 3 tuần | 🔴 Cần traffic |

---

# PHẦN 11 — FINAL VERDICT

## 1. Đề tài cuối cùng nên là gì?

> **"Thiết kế và đánh giá kiến trúc Diagnosis–Planner Agent cho cá nhân hóa lộ trình học tập trên nền tảng LMS microservices"**

Tên này:
- ✅ Nêu rõ 2 agent cốt lõi (không phóng đại thành "Multi-Agent system" 5-7 agents)
- ✅ Nhấn mạnh "thiết kế và đánh giá" — đây là thesis, không phải product launch
- ✅ Giữ "LMS microservices" — tận dụng thế mạnh đã có
- ✅ Focus "cá nhân hóa lộ trình" — output rõ ràng, đo được

## 2. Multi-Agent có thực sự cần thiết không?

> **CÓ — nhưng chỉ với 2 agent thật sự (Diagnosis + Planner), không phải 5 như proposal hiện tại.**

**Lý do CÓ:**
- Diagnosis Agent có stateful probabilistic reasoning (BKT), reactive behavior (Kafka events), proactive capability (decay detection)
- Planner Agent có constraint satisfaction, replanning, feedback loop với Diagnosis
- Interaction pattern giữa 2 agent là non-trivial: iterative refinement, not sequential pipeline
- Kiến trúc agent cho phép independent evolution (thay BKT bằng DKT mà Planner không cần sửa)

**Lý do KHÔNG phải 5 agent:**
- Goal Parser = stateless function (NLP extraction, no agent properties)
- Skill Graph = database query layer (deterministic, no reasoning)
- Explanation = output formatting (no decision authority)
- Gọi chúng là "agent" sẽ bị phản biện ngay bởi hội đồng

## 3. Đâu là đóng góp nghiên cứu chính?

> **Coordination protocol giữa Diagnosis và Planner agents trên nền hạ tầng LMS microservice, với feedback loop và incremental recomputation.**

Cụ thể:
- **RQ1:** Diagnosis Agent (BKT) có chẩn đoán mastery chính xác hơn threshold-based rule không?
- **RQ2:** Planner Agent với prerequisite constraint có sinh learning path phù hợp hơn (ít prerequisite violation, precision@k cao hơn) so với static/rule-based path không?
- **RQ3:** Feedback loop (Diagnosis ↔ Planner) có cải thiện path quality so với one-shot sequential pipeline không?

**RQ3 là research question quan trọng nhất** — nó là thứ phân biệt "Multi-Agent" thật với "pipeline đổi tên".

## 4. Đâu là đóng góp kỹ thuật chính?

> **Triển khai end-to-end một decision layer (2 agents + orchestrator) tích hợp vào LMS microservice đang hoạt động, với skill graph, knowledge tracing, constraint planning, và evaluation against baselines.**

Cụ thể:
- Skill graph data model + taxonomy cho 1 domain
- BKT implementation tích hợp qua Kafka events
- Constraint-based path planner trên prerequisite DAG
- Orchestrator coordination protocol
- 3-layer evaluation (offline metrics + system metrics + user study)

## 5. Kiến trúc đề xuất cuối cùng?

```
User → Kong Gateway → Orchestrator Service (NestJS)
                           │
                ┌──────────┼──────────┐
                │          │          │
           Goal Parser  Skill Graph  Explanation
           (module)     (module)     (module)
                │          │          │
                └──────────┼──────────┘
                           │
                    ┌──────┴──────┐
                    │             │
              Diagnosis Agent  Planner Agent
              (Python/FastAPI) (Python/FastAPI)
              BKT model        CSP + scoring
                    │             │
                    └──────┬──────┘
                           │
                      adaptive_db
                    (Neon PostgreSQL)
                    
Data sources (read-only via internal API):
  - course-service (courses, lessons, skill mappings)
  - learning-service (enrollment, progress, quiz results)
  - payment-service (owned courses)
  
Event triggers (Kafka):
  - quiz.submitted → re-diagnosis
  - lesson.completed → progress update
  - path.created/updated → notification
```

**2 agents (Python/FastAPI) + 1 orchestrator (NestJS) + 3 modules + 1 new database + reuse 3 existing services**

## 6. Nếu là sinh viên thực hiện khóa luận này, tôi sẽ bắt đầu từ đâu?

> **Thứ tự chính xác:**

| Bước | Việc cần làm | Tại sao bước này trước |
|---|---|---|
| **1** | **Xây skill taxonomy cho 1 domain** (Backend Web Dev: 50-80 skills, prerequisite DAG) | Đây là foundation — mọi thứ khác phụ thuộc vào taxonomy chất lượng |
| **2** | **Tạo quiz item bank** có skill tagging (50-100 items, mỗi item map vào 1-2 skill) | Diagnosis cần item-level data, không phải LLM ephemeral quiz |
| **3** | **Map course → skill** cho 30-50 courses trong domain | Planner cần biết course nào dạy skill nào |
| **4** | **Implement Diagnosis Agent** (BKT baseline, FastAPI, standalone service) | Test diagnosis isolated trước khi integrate |
| **5** | **Implement Planner Agent** (constraint solver, FastAPI, standalone service) | Test planning isolated |
| **6** | **Implement Orchestrator** (coordination, feedback loop, NestJS) | Integrate 2 agents + modules |
| **7** | **Integrate với LMS services** (internal APIs cho course, learning, payment) | Connect decision layer với data |
| **8** | **Build frontend** (learning path UI, skill gap view) | Visualization cho demo + user study |
| **9** | **Generate synthetic data** nếu chưa có user thật | Evaluation cần data |
| **10** | **Evaluate** (offline metrics vs 3 baselines + user study) | Chứng minh giá trị |

> [!CAUTION]
> **BẮT ĐẦU TỪ BƯỚC 1, KHÔNG PHẢI BƯỚC 4.**
>
> Sai lầm phổ biến nhất là nhảy vào code agent trước khi có skill taxonomy và quiz item bank. Nếu taxonomy kém, agent sẽ chẩn đoán sai, plan sai, và toàn bộ evaluation vô nghĩa. **Dữ liệu chất lượng quan trọng hơn code đẹp.**

---

> [!IMPORTANT]
> ### Lời cuối của hội đồng
>
> Đề tài này **khả thi và có giá trị** nếu thực hiện đúng cách. Thế mạnh lớn nhất là codebase NexEdu đã production-grade — rất ít khóa luận KTPM có nền tảng microservices hoàn chỉnh như vậy để xây thêm decision layer.
>
> Tuy nhiên, **rủi ro lớn nhất không phải kỹ thuật mà là dữ liệu.** Skill taxonomy chất lượng + quiz item bank có skill tagging + đủ synthetic/real data cho evaluation — ba thứ này quyết định thành bại, không phải algorithm hay kiến trúc.
>
> Đừng cố chạy nhanh vào code. Dành 3-4 tuần đầu chỉ để xây taxonomy và item bank. Phần còn lại sẽ tự nhiên dễ hơn rất nhiều.
