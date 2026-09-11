# Phase 7.2 — High-value Learning Foundation, Research Revision

> **HISTORICAL — 2026-09-06:** Phase 7.2 plan is retained as implementation evidence. Its residuals are re-owned by the Phase 8–19 roadmap; use [`../../../roadmap/ROADMAP.md`](../../../roadmap/ROADMAP.md) for current sequencing.

## 1. Kết luận review

**Trạng thái:** `IMPLEMENTED — EXIT GATE BLOCKED`.

Implementation đã được người dùng ủy quyền trong phiên này dù exit gate của Phase 7.1 chưa đóng. Technical evidence và giới hạn kết luận được ghi tại [WALKTHROUGH.md](./WALKTHROUGH.md); việc ủy quyền implementation không tự động waive predecessor dependency hoặc pilot outcome gate.

Chuỗi sản phẩm được khóa lại thành:

```text
Goal
  → Target Skills
  → Evidence-aware Skill Gap
  → Curated Learning Path Projection
  → Learning + Practice
  → Mastery Evidence
  → Retrieval
  → Recommendation Policy
  → Next Learning Action
```

Plan cũ được thay đổi ở năm điểm quan trọng:

1. Bổ sung **Skill Gap** như một capability chính, nhưng không giả định self-assessment là năng lực thật.
2. Dùng **Evidence-Centered Design — claim, evidence, task** làm nền cho practice và mastery, thay cho một aggregate score chung.
3. Tái sử dụng assessment versioning và deterministic grading hiện có cho diagnostic/retrieval, không tạo một assessment engine song song.
4. Curated path vẫn do chuyên gia kiểm soát; cá nhân hóa bằng prerequisite DAG và skill-gap projection, không cho LLM tự sinh curriculum.
5. Retrieval dùng versioned fixed policy ở pilot; FSRS/BKT/IRT/bandit chỉ được promote khi có đủ dữ liệu và chứng minh tốt hơn baseline.

Source audit cho thấy assessment engine hiện đã có immutable `AssessmentVersion`, server-only answer key, attempts và deterministic `GradingDecision`; đây là nền tảng tốt hơn việc tạo `RetrievalItem` riêng tại [Learning schema](F:/khoaluan_final/nexedu/services/learning-service/prisma/schema.prisma:145) và [grading service](F:/khoaluan_final/nexedu/services/learning-service/src/assessment/deterministic-grading.service.ts:1).

## 2. Function, technique và quyết định

| Function | Lựa chọn đã xem xét | Technique được chọn cho NexEdu | Data bắt buộc | Fallback |
|---|---|---|---|---|
| Goal | Goal category; SMART; MCII; LLM parsing | Fixed goal taxonomy + outcome + weekly capacity + ngắn gọn “if obstacle, then action” | Goal, topic, timeframe, weekly budget, implementation intention | Chỉ goal + timeframe |
| Skill | Internal taxonomy; CASE; ESCO/O*NET; embedding clusters | Versioned internal competency framework, CASE-compatible, optional external crosswalk | Stable skill ID, level descriptors, relations, owner/version | Flat controlled taxonomy |
| Skill Gap | Self-rating; fixed diagnostic; IRT/CAT; BKT/DKT; LLM inference | Evidence-weighted deterministic projection + optional fixed blueprint skill check | Target level, evidence ledger, assessment results, confidence | `UNKNOWN`; không skip prerequisites |
| Learning Path | Static list; prerequisite graph; optimization/RL; LLM-generated path | Human-curated template + prerequisite DAG closure + topological eligibility + deterministic pruning | Gap, prerequisites, unit mappings, effort, freshness, entitlement | Curated path nguyên bản |
| Practice | Quiz; worked examples; practical task; sandbox; LLM tutor | Evidence-Centered Design; objective assessment + guided practice + authentic practical task | Skill claim, observable evidence, task, scoring policy | Existing course assessment |
| Mastery | Global pass score; weighted evidence; IRT/BKT; LLM grading | Immutable evidence ledger + versioned mastery policy projection | Skill-specific evidence requirements, rubric results, review decision | `DEMONSTRATED`, không claim `VERIFIED` |
| Retrieval | Fixed intervals; SM-2; FSRS; neural memory model | Server-graded active retrieval, versioned fixed scheduler ở pilot; FSRS shadow candidate | Correctness, timing, item/skill version, workload | Due queue không cá nhân hóa |
| Recommendation | Static priority; content/collaborative filtering; bandit/RL; LLM | Hard constraints + lexicographic policy + deterministic candidate ordering | Current goal/path/gap, due reviews, feedback, entitlement, freshness | Curator-defined next item |
| Next Action | Feed/list; AI coach; single recommendation | Một primary action có reason code và tối đa hai alternatives | Recommendation snapshot, policy version | Resume last valid unit |

### Goal

Onboarding không chỉ hỏi “muốn học gì”. Nó thu thập:

- Một trong ba `LearningGoalId`.
- Topic hoặc target outcome.
- Timeframe.
- Weekly learning budget.
- Experience band.
- Một implementation intention ngắn: “Nếu gặp trở ngại X, tôi sẽ làm Y”.

Implementation intentions có bằng chứng hỗ trợ goal attainment, nhưng nghiên cứu trong MOOC cho kết quả không đồng nhất; vì vậy không biến onboarding thành bài MCII dài hoặc coi goal planning là learning outcome ([online SRL study](https://www.sciencedirect.com/science/article/pii/S0747563221002363), [implementation-intention meta-analysis](https://doi.org/10.1016/S0065-2601%2806%2938002-1)).

Server là canonical. Local storage chỉ giữ draft; draft không được kích hoạt path, recommendation hoặc analytics claim.

### Skill framework

Chọn competency framework nội bộ vì NexEdu cần skill công nghệ chi tiết và cập nhật nhanh hơn taxonomy nghề nghiệp tổng quát.

- Proficiency scale:

  - `0 — NOT_OBSERVED`
  - `1 — RECOGNIZE_EXPLAIN`
  - `2 — APPLY_WITH_GUIDANCE`
  - `3 — APPLY_INDEPENDENTLY`
  - `4 — ADAPT_JUSTIFY_REVIEW`

- Association types:

  - `REQUIRES`
  - `IS_PART_OF`
  - `RELATED_TO`
  - `EQUIVALENT_TO`

- Chỉ `REQUIRES` tham gia prerequisite calculation và phải tạo DAG không cycle.
- Framework, skills, associations và level descriptors đều có immutable published version.
- Có optional `externalUri` để crosswalk ESCO/O*NET sau này; không import toàn bộ taxonomy vào runtime.

CASE định nghĩa framework, competency items, associations và rubric semantics phù hợp cho interoperability, nhưng NexEdu chưa cần dựng CASE REST service ([CASE 1.1](https://standards.1edtech.org/case/)). ESCO và O*NET hữu ích cho career crosswalk nhưng quá rộng để làm curriculum truth cho Phase 7.2 ([ESCO API](https://esco.ec.europa.eu/en/about-esco/escopedia/escopedia/esco-api), [O*NET Content Model](https://www.onetcenter.org/content.html)).

### Skill Gap

Không biểu diễn skill chưa có evidence bằng level `0`; trạng thái đúng là `UNKNOWN`.

`SkillGapProjection` gồm:

- `requiredLevel`
- `observedLevel`
- `confidence: LOW | MEDIUM | HIGH`
- `gapStatus: UNKNOWN | GAP | READY | EXCEEDS`
- `evidenceRefs`
- `policyVersion`
- `computedAt`

Evidence precedence:

1. Self-report: `LOW`, chỉ dùng giảm onboarding friction.
2. Fixed formative diagnostic: tối đa `MEDIUM`.
3. Existing assessment evidence: `MEDIUM` hoặc `HIGH` tùy published evidence policy.
4. Authentic practical task với valid review: `HIGH`.
5. Không dùng profile text, CV hoặc LLM inference để xác nhận mastery.

Skill check là optional, non-adaptive, khoảng 8–12 objective items theo blueprint và tái sử dụng assessment engine. Learner bỏ qua diagnostic vẫn được học; hệ thống giữ prerequisite ở trạng thái chưa chứng minh thay vì tự skip.

Không dùng IRT/CAT ban đầu vì chưa có calibrated item bank và sample ổn định. Không dùng BKT/DKT vì prototype thiếu dense sequential responses và reliable skill tagging. BKT cần learned guess/slip/transition parameters và có nguy cơ tạo degenerate parameter sets nếu dữ liệu/model constraints không phù hợp ([EDM 2024 BKT research](https://educationaldatamining.org/edm2024/proceedings/2024.EDM-long-papers.2/)).

Promotion gate cho IRT/BKT:

- Item bank có đủ coverage cho từng skill.
- Có response volume do psychometric review xác nhận đủ để calibrate.
- Model vượt deterministic projection trên holdout bằng Brier/log loss, calibration và decision consistency.
- Không giảm explainability hoặc tạo unfair prerequisite blocking.
- DKT/deep model không được xem xét trước khi simpler baseline thất bại.

### Learning Path

Không tự generate path mới cho learner. Admin/content curator publish immutable `LearningPathVersion`; runtime chỉ tạo personalized projection.

Algorithm:

1. Lấy target skills và required levels của goal/path.
2. Tính prerequisite transitive closure trên `REQUIRES` DAG.
3. Giữ mọi `UNKNOWN` prerequisite; chỉ prune skill/unit khi có high-confidence evidence đủ level.
4. Lọc unit không hợp lệ do entitlement, retired version hoặc freshness blocker.
5. Topological ordering theo prerequisites.
6. Trong các unit cùng eligibility level, ưu tiên:

   - unit đang dở;
   - blocking skill gap nghiêm trọng hơn;
   - unit cover nhiều target gaps hơn;
   - phù hợp weekly budget;
   - freshness tốt hơn;
   - curator order làm deterministic tie-breaker.

Learning path graph lưu bằng relational adjacency trong PostgreSQL. Không thêm graph database. Knowledge-space/adaptive graph systems như ALEKS chứng minh prerequisite-aware adaptation có giá trị, nhưng đòi hỏi domain graph và calibrated checks sâu hơn dữ liệu NexEdu hiện có ([ALEKS knowledge-space approach](https://www.aleks.com/highered/Transition_Guide_to_ALEKS.pdf)).

LLM có thể được nghiên cứu để gợi ý prerequisite hoặc skill mapping cho curator, nhưng:

- output chỉ là draft;
- phải có source evidence;
- human phải approve;
- không auto-publish hoặc thay đổi learner path.

### Practice và Mastery

Áp dụng Evidence-Centered Design:

- **Claim:** learner có thể thực hiện skill nào, ở level nào.
- **Evidence:** observable behavior nào hỗ trợ claim.
- **Task:** activity nào tạo được evidence đó.
- **Evaluation rule:** cách chấm và uncertainty.
- **Mastery policy:** evidence nào đủ để chuyển trạng thái.

ECD phù hợp cho complex computer-science competencies và yêu cầu liên kết chặt claim–evidence–task ([ETS ECD](https://www.ets.org/Media/Research/pdf/gorin_assessment_evidential_reasoning.pdf), [ECD for computer-science assessments](https://www.frontiersin.org/journals/education/articles/10.3389/feduc.2021.695376/full)).

`AssessmentVersion` được mở rộng bằng purpose:

- `COURSE_COMPLETION`
- `SKILL_DIAGNOSTIC`
- `RETRIEVAL_TRAINING`
- `DELAYED_RECALL`

Assessment items có versioned skill mapping và evidence level. Existing course-completion semantics không thay đổi.

Practical-task policy:

- Text và HTTPS artifact/repository link cho MVP.
- Task/rubric immutable sau publish.
- Analytic rubric gồm criterion → skill → four performance levels.
- Không dùng global `score >= 70` để xác nhận mọi skill.
- Application skill mặc định cần criterion level `3/4` trở lên.
- Objective/conceptual skill mặc định cần ít nhất ba valid items đạt 80% và delayed retrieval evidence.
- Mixed skill phải thỏa cả practical và objective clauses nếu evidence policy yêu cầu.
- Cut score và clauses được version theo skill/path; không hard-code toàn platform.

Mastery states:

```text
UNKNOWN
  → INTRODUCED
  → PRACTICING
  → DEMONSTRATED
  → VERIFIED
  → STALE
```

`MasteryEvidence` là immutable. `MasteryProjection` được tính lại từ evidence và versioned policy; projection không thay thế evidence ledger.

Reviewer strategy:

- 30 submissions đầu tiên được blind double-score để calibrate.
- Gate: absolute-agreement ICC ≥0,75 và pass/fail agreement ≥80%.
- Sau khi gate pass, second review chỉ bắt buộc khi:

  - score nằm trong ±10 điểm quanh cut;
  - reviewers conflict ở required criterion;
  - evidence có risk cao;
  - submission thuộc random 20% quality audit.

Conditional double scoring giảm reviewer cost và vẫn giữ quality control; ETS cũng áp dụng additional scoring quanh passing boundary trong performance assessment ([ETS scoring model](https://www.de.ets.org/content/ets-org/de/en/home/pasl/test-takers/scores/how-tasks-are-scored.html)).

LLM không grade mastery trong Phase 7.2. Nghiên cứu hiện tại cho thấy LLM có thể hỗ trợ draft item nhưng human oversight và psychometric validation vẫn cần thiết; automated grading agreement còn không ổn định giữa task/domain ([LLM item-generation field study](https://www.hks.harvard.edu/publications/assessing-quality-ai-generated-exams-large-scale-field-study), [human–LLM grading study](https://eric.ed.gov/default.aspx?id=EJ1460419)).

### Retrieval

Pilot dùng policy versioned:

- Training reviews: ngày 1, 3, 7 và 14.
- Held-out delayed-recall assessment: ngày 28.
- Sai ở training: feedback rồi schedule lại sau một ngày.
- Missed review vẫn overdue; không tạo duplicate item.
- Correctness do deterministic grading sinh ra, không nhận `isCorrect` từ browser.
- Correct answer/rationale không xuất hiện trước submission.
- Outcome item không được dùng trong training.

Các interval trên là pilot policy cần pre-register, không được trình bày như lịch tối ưu cho mọi learner. Spacing research cho thấy optimal gap phụ thuộc retention horizon ([Cepeda et al.](https://pubmed.ncbi.nlm.nih.gov/19076480/)).

FSRS được giữ làm candidate vì đã được dùng production và tối ưu retention/workload, nhưng optimizer cần lịch sử review đủ lớn; Anki cảnh báo dữ liệu dưới vài trăm reviews có thể không phù hợp để optimize ([Anki FSRS guide](https://docs.ankiweb.net/deck-options.html?highlight=FSRS)). Promotion flow:

1. Chạy FSRS ở shadow mode trên event history.
2. So calibration, due workload và delayed recall với fixed policy.
3. Chỉ A/B scheduler khi không tăng workload/support và có expected outcome rõ.
4. Không dùng learner self-rating “Hard/Good/Easy” làm ground truth; input grade phải dựa trên server-scored response.

### Recommendation và Next Learning Action

Không dùng collaborative filtering vì cold start và click similarity không chứng minh learning value. Không dùng contextual bandit/RL ở pilot vì exploration có thể đưa ra pedagogically yếu action và reward learning còn sparse/delayed. Bandits thành công ở news recommendation chủ yếu tối ưu click reward, khác với verified mastery của NexEdu ([Yahoo LinUCB study](https://arxiv.org/abs/1003.0146)).

Policy gồm hai tầng:

1. **Hard constraints**

   - authorized;
   - entitled;
   - definition published;
   - prerequisites satisfied hoặc explicitly challengeable;
   - freshness không blocker;
   - action không vượt task state/lifecycle.

2. **Lexicographic decision**

   - resolve `NEEDS_REVISION`;
   - complete overdue retrieval;
   - resume in-progress unit;
   - perform eligible practical task;
   - learn highest-priority blocking gap;
   - start next curated unit;
   - select path;
   - complete goal onboarding.

Response:

```text
NextLearningActionDto
- action
- targetType
- targetId
- reasonCode
- blockingSkillIds
- estimatedMinutes
- alternatives[]
- policyVersion
- definitionVersions
- generatedAt
```

Recommendation explanation dùng reason templates từ structured data. LLM explanation không tạo đủ additional value để biện minh latency, cost và risk trong Phase 7.2.

## 3. Ownership, interfaces và compatibility

### Course Service

Sở hữu:

- `SkillFramework` và versions.
- Skill definitions/associations/proficiency descriptors.
- `LearningUnit`.
- `LearningPath` và immutable versions.
- Path-item skill/evidence requirements.
- Content freshness.

Public reads giữ compatibility với:

- `GET /course/api/skills`
- `GET /course/api/learning-paths?goalId=&topicKey=`

Authoring tách draft, review và publish; không tạo thẳng `PUBLISHED`.

Internal API:

- `GET /course/internal/learning-path-versions/:id/snapshot`
- `POST /course/internal/learning-foundation/validate`

Cả hai yêu cầu `x-internal-secret` và trả version/freshness/ownership truth.

### Learning Service

Sở hữu:

- Goal plan và active-goal constraint.
- Skill-gap/mastery projections.
- Learner path snapshot/state.
- Assessment purposes, attempts và grading.
- Practical task/submission/review.
- Retrieval schedule.
- Recommendation policy.
- Experiment assignment và typed journey events.

Public interfaces:

- `GET /learning/api/goal-plans/current`
- `POST /learning/api/goal-plans`
- `GET /learning/api/skill-gaps/current`
- `POST /learning/api/learner-paths`
- `GET /learning/api/learning-plan/current`
- Existing assessment-attempt APIs với purpose-aware behavior.
- Practical task/submission/review APIs.
- `GET /learning/api/mastery`
- `GET /learning/api/recommendations/next`

Public arbitrary `POST /journey-events` bị deprecate; business events chỉ phát sinh từ server-owned boundaries.

Shared types chuyển vào `learning-foundation.ts`; historical `phase2.ts` không được dùng cho Phase 7.2 naming.

## 4. Implementation order

1. **P7.2-00 — Entry evidence và contract freeze**
   - Xác nhận Phase 7.1 `PASS/CLOSED`.
   - Audit content, skill mappings, item bank, reviewer capacity và cohort size.
   - Pre-register mastery, retrieval và experiment policies.
   - Acceptance: mọi assumption được phân loại `SUPPORTED`, `NEEDS_EVIDENCE` hoặc `BLOCKER`.

2. **P7.2-01 — Versioned skill language**
   - Framework versions, level descriptors, associations và cycle validation.
   - Existing seed mappings chỉ migrate thành draft.
   - Acceptance: mỗi published skill có owner, behavioral levels và valid DAG relations.

3. **P7.2-02 — Goal và Skill Gap vertical slice**
   - Server-canonical goal; implementation intention; evidence-aware projection.
   - Optional fixed skill check bằng assessment engine.
   - Acceptance: unknown không bị coi là failed/mastered; concurrent goal updates vẫn chỉ có một active goal.

4. **P7.2-03 — Curated path projection**
   - Versioned learning units/path templates, prerequisite closure và personalized pruning.
   - Acceptance: mọi learner path pin exact versions; không skip prerequisite bằng low-confidence evidence.

5. **P7.2-04 — Practice và mastery evidence**
   - ECD task/rubric contracts, independent reviews, revision và projection.
   - Acceptance: không mastery từ aggregate copied score; evidence trace được về claim, task, rubric và reviewers.

6. **P7.2-05 — Retrieval**
   - Assessment-purpose reuse, fixed scheduler, outcome item separation.
   - Acceptance: browser không quyết định correctness; answer keys không leak; timezone/retry/duplicate-safe.

7. **P7.2-06 — Recommendation và role-complete UX**
   - Student Today Plan; Instructor review queue; Admin taxonomy/path/freshness/calibration.
   - Acceptance: reason code tái tạo được; mọi suggested action vượt hard constraints.

8. **P7.2-07 — Controlled pilot và exit evaluation**
   - Cohort assignment, metric snapshots, rollback flag và compatibility retirement decision.
   - Acceptance: chỉ close khi learning outcomes và guardrails đạt; không dùng seeded evidence để pass.

### Implementation status at the current checkpoint

| Slice | Status | Remaining work that is intentionally deferred |
|---|---|---|
| P7.2-00 Entry evidence và contract freeze | `PARTIAL` | Phase 7.1 predecessor closure, approved pilot cohort và human review capacity. |
| P7.2-01 Versioned skill language | `COMPLETE — TECHNICAL` | None trong current implementation scope. |
| P7.2-02 Goal và Skill Gap | `COMPLETE — TECHNICAL` | Independent pilot outcome validation. |
| P7.2-03 Curated path projection | `COMPLETE — TECHNICAL` | Version pinning, prerequisite closure và deterministic eligibility đã implemented/tested. |
| P7.2-04 Practice và mastery evidence | `COMPLETE — TECHNICAL` | Real 30-pair reviewer calibration. |
| P7.2-05 Retrieval | `COMPLETE — TECHNICAL` | Approved treatment/control assignments và held-out day-28 outcomes. |
| P7.2-06 Recommendation và role-complete UX | `PARTIAL — TECHNICAL` | Một full goal journey và role-complete surfaces đã có; ba independent goal journeys còn lại. |
| P7.2-07 Controlled pilot và exit evaluation | `PARTIAL` | Real outcome snapshot, canonical support-ticket comparison, human screen-reader sign-off và Node 24 CI gate. |

## 5. Metrics và acceptance

### Primary gates

- Ba goal journey hoàn tất qua Kong/UI.
- Mọi published path có target skills, levels, prerequisites, outcomes, evidence policies và fresh version references.
- Time-to-first-practice giảm ít nhất 15% so với concurrent Phase 7.1 control.
- Spaced-retrieval treatment vượt matched-restudy control trên held-out day-28 outcome.
- Rubric đạt ICC ≥0,75 và pass/fail agreement ≥80% với tối thiểu 30 double-scored submissions.
- Support incident không tăng quá 5 incidents/100 activated learners.
- Không có mastery claim dựa duy nhất vào self-report, click, completion time hoặc LLM output.

Implementation checkpoint for the registered evaluator:

- Retrieval assignments phải có một linked item owned by the assigned user, server-graded attempts và balanced arms với absolute size difference không quá `1`.
- User xuất hiện ở nhiều arm, item/user mismatch, missing item linkage hoặc non-server grading là integrity failure; missing assignments là `NOT_AVAILABLE`, không phải pass.
- Day-28 outcome là first `DELAYED_RECALL` attempt tại hoặc sau `assignedAt + 28 days`, với tối thiểu `5` completed outcomes mỗi arm.
- Double-score calibration dùng independent reviewer IDs, 30 valid submission pairs đầu tiên, ICC `(2,1)` absolute agreement và registered `80%` cut-score agreement target.
- Canonical support-ticket comparison thuộc Auth; Learning support-action telemetry được báo cáo riêng và không thay thế cross-service incident gate.

### Model-quality metrics

- Skill-gap projection: calibration giữa predicted readiness và later independent evidence.
- Assessment items: difficulty, discrimination, distractor behavior và exposure; không claim IRT calibration khi sample chưa đủ.
- Path: blocked-unit rate, prerequisite violation count, time-to-first-practice.
- Mastery: subsequent transfer success và delayed retention, không chỉ initial pass.
- Retrieval: delayed recall, reviews/learner/week và overdue burden.
- Recommendation: verified-mastery yield và time-to-practice là primary; click/accept rate chỉ secondary.
- Goal: plan-to-first-action và weekly follow-through; không dùng form completion làm outcome.

RCT/cohort design phải pre-register allocation, exclusions, attrition, observation window và analysis method theo group-design principles ([WWC standards](https://ies.ed.gov/ncee/wwc/Handbooks)).

## 6. Verification dành cho phase sau

- Contract tests cho enums, version pinning, policy snapshots và `ApiResponse<T>`.
- Database tests cho active-goal uniqueness, DAG cycles, immutable publication và evidence idempotency.
- API negative matrix cho role, ownership, entitlement, internal secret và adversarial references.
- Deterministic tests cho skill-gap projection, path eligibility, mastery policy, scheduler và recommendation ordering.
- Integration qua Kong: goal → gap → path → practice → review → mastery → retrieval → next action.
- Browser acceptance cho Student, Instructor, Admin; WCAG 2.2 AA, keyboard, focus, zoom và responsive.
- Experiment integrity checks cho assignment balance, contamination, answer leakage, attrition và reproducible snapshots.
- Runtime verification chỉ chạy trong implementation/verification phase, tuần tự và narrow-first; cleanup Kafka/Kong/services/cache/artifacts ngay sau scenario.

## 7. LLM/AI research lane

LLM chỉ được thử ở shadow authoring mode cho:

- đề xuất skill mapping kèm source;
- draft assessment item;
- draft rubric criterion;
- draft formative feedback.

Promotion cần:

- fixed gold set;
- blinded human evaluation;
- provenance/model/prompt version;
- unsupported-claim và correction rate;
- actual latency/cost;
- không PII leakage;
- human approval trước publish;
- E3 evidence cho learning hoặc authoring outcome.

Không dùng LLM để xác nhận skill gap, mastery, reviewer decision, prerequisite satisfaction hoặc next-action selection trong Phase 7.2.

## 8. Risks và stop conditions

- **Content operations:** dừng mở goal nếu chưa có curated path/task/item bank và owner freshness cho goal đó.
- **Invalid skill graph:** không publish framework có cycle hoặc behavioral levels không rõ.
- **Psychometric overclaim:** không triển khai CAT/IRT/BKT nếu item/sample chưa đủ; giữ deterministic projection.
- **Reviewer capacity:** nếu không đủ double scoring/calibration, mastery chỉ dừng ở `DEMONSTRATED`.
- **Experiment power:** không giảm threshold hoặc dùng seed để bù sample thiếu; trả `NOT_AVAILABLE`.
- **Recommendation reward:** không thử bandit/RL nếu chưa có safe action set và delayed learning reward.
- **LLM dependency:** nếu Phase 7.2 cần LLM để chạy core journey, quay lại plan review.
- **Architecture expansion:** dừng nếu cần service/database/graph store/sandbox mới hoặc cross-service DB read.
- **Guardrails:** pause rollout nếu support, accessibility, entitlement integrity hoặc review backlog vượt ngưỡng.
- **Predecessor:** Phase 7.1 chưa `PASS/CLOSED` thì Phase 7.2 vẫn chỉ là approved plan, không được mở implementation.
