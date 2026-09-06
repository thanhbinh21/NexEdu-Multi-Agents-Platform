# Phase 7.2 — Walkthrough triển khai và exit evaluation

> **HISTORICAL — 2026-09-06:** This walkthrough records the Phase 7.2 evidence snapshot. It is not current roadmap or thesis authority; see [`../../../roadmap/ROADMAP.md`](../../../roadmap/ROADMAP.md) and [`../../../research/CHARTER.md`](../../../research/CHARTER.md).

**Ngày ghi nhận:** 2026-09-05
**Historical document relationship:** PLAN.md was the canonical Phase 7.2 plan at that time; this walkthrough records its technical evidence, handoff brief and accessibility review.
**Trạng thái:** **IMPLEMENTED — EXIT GATE BLOCKED**
**Kết luận:** technical implementation và các technical gates đã có bằng chứng pass trong scope hiện tại; Phase 7.2 chưa được đánh dấu **PASS/CLOSED** vì pilot outcome thật, calibration đủ mẫu, human screen-reader sign-off và predecessor gate của Phase 7.1 chưa hoàn tất.

## 0. Đọc nhanh

| Hạng mục | Trạng thái hiện tại | Ý nghĩa |
|---|---|---|
| Technical implementation | **PASS** | Các slice P7.2-01 đến P7.2-05 đã có implementation/test; P7.2-06 và P7.2-07 đã có phần technical tương ứng. |
| Migration/seed trên target được phê duyệt | **PASS** | Migration Phase 7.2 đã **APPLIED**, required tables và seed verification đều sẵn sàng. |
| Browser E2E qua Kong | **PASS trong scope Phase 7.2** | Full journey và role-complete surfaces đã chạy qua Web → Kong → services. |
| Automated/runtime accessibility | **PASS** | Axe, keyboard traversal, zoom runtime và accessibility tree smoke đã pass. |
| Pilot treatment/control outcome | **BLOCKED — NOT_AVAILABLE** | Target hiện có **0** experiment assignment; không được dùng fixture hoặc seed để thay participant data thật. |
| Held-out day-28 retention | **BLOCKED — NOT_AVAILABLE** | Chưa có outcome đủ điều kiện, yêu cầu tối thiểu **5** completed outcomes mỗi arm. |
| Double-score ICC/agreement | **BLOCKED — NOT_AVAILABLE** | Hiện có **0/30** independent reviewer pairs. |
| Human screen-reader review | **DEFERRED — NOT_RUN** | Không thể suy diễn human sign-off từ axe hoặc accessibility tree. |
| Overall Phase 7.2 | **IMPLEMENTED — EXIT GATE BLOCKED** | Chưa **CLOSED**; cần hoàn tất các deferred gates ở [§9](#9-cong-viec-deferred-de-dong-phase-72). |

## 1. Mục tiêu và product chain

Phase 7.2 xây learning foundation có thể giải thích, replay và kiểm chứng theo chuỗi:

    Goal
      → Target Skills
      → Evidence-aware Skill Gap
      → Curated Learning Path Projection
      → Learning + Practice
      → Mastery Evidence
      → Retrieval
      → Recommendation Policy
      → Next Learning Action

Trọng tâm là server-canonical data, versioning, evidence traceability và policy deterministic. Phase này không biến thành hệ thống “AI tự quyết định curriculum”.

### Quyết định sản phẩm và guardrail

| Chủ đề | Quyết định đã khóa |
|---|---|
| Goal | Learner khai báo mục tiêu, topic/outcome, timeframe, weekly budget, experience và implementation intention; server là canonical owner. Local storage chỉ giữ draft. |
| Skill | Skill framework và mọi published definition có version, behavioral proficiency level 0..4, owner và external reference tùy chọn. Chỉ quan hệ REQUIRES được dùng cho prerequisite DAG. |
| Skill gap | Là projection từ evidence có provenance. UNKNOWN khác FAILED và MASTERED; self-report không phải mastery proof. |
| Learning path | Curated/human-approved path, version-pinned và prerequisite-aware. Không sinh curriculum tự do bằng LLM; không prune prerequisite khi confidence thấp. |
| Practice/mastery | Dùng Evidence-Centered Design: claim → evidence → task/rubric. MasteryEvidence immutable; projection được tính lại bởi policy versioned. |
| Retrieval | Pilot dùng fixed policy ngày 1/3/7/14, held-out delayed recall ngày 28; server grading quyết định correctness; outcome item tách khỏi training. |
| Recommendation | Hard constraints trước, sau đó lexicographic ordering deterministic. Mọi action có reason code, policy version và definition versions. |
| AI lane | LLM chỉ được shadow-authoring cho mapping/item/rubric/feedback có human approval; không dùng để xác nhận gap, mastery, reviewer decision, prerequisite hoặc next action. |

## 2. Walkthrough theo domain

### 2.1 Goal và Skill Gap

1. Learner tạo hoặc cập nhật active goal qua Learning Service.
2. Server giữ một active goal duy nhất; concurrent update không được tạo nhiều active goal.
3. Goal tham chiếu target topic/outcome và các skill cần đạt.
4. Skill-gap projection tính readiness từ evidence theo precedence đã version hóa.
5. Diagnostic skill check nếu có phải dùng assessment engine cố định; không dùng IRT/CAT/BKT/DKT trước khi có evidence đủ mạnh.

### 2.2 Versioned skill language

- SkillFramework, skill definitions, level descriptors và associations được publish theo version bất biến.
- REQUIRES tạo prerequisite DAG; cycle hoặc behavioral level không rõ là publish blocker.
- Các relation khác (IS_PART_OF, RELATED_TO, EQUIVALENT_TO) không được tự động biến thành prerequisite.
- Existing mappings khi migrate phải bắt đầu ở draft; published version cần owner và evidence policy rõ ràng.

### 2.3 Curated path projection

Path projection thực hiện theo thứ tự deterministic:

1. Chọn path version đã publish phù hợp goal/topic.
2. Tính prerequisite transitive closure từ skill graph.
3. Giữ UNKNOWN và các prerequisite chưa đủ evidence; chỉ prune khi confidence đạt policy.
4. Kiểm tra entitlement, freshness, lifecycle và availability.
5. Topological ordering các unit, sau đó tính priority/blocking reason.
6. Lưu learner path snapshot với exact path/unit/skill versions để replay được.

Course Service sở hữu curated path truth; Learning Service sở hữu learner snapshot/state. Không đọc trực tiếp database của service khác.

### 2.4 Practice, review và mastery

Practice task phải có claim, HTTPS submission requirement, immutable rubric và evidence policy. Flow chuẩn là:

    Learner submits
      → server validates and stores submission
      → instructor/reviewer scores against rubric
      → revision hoặc approval
      → immutable mastery evidence
      → versioned mastery projection

Mastery state:

    UNKNOWN → INTRODUCED → PRACTICING → DEMONSTRATED → VERIFIED → STALE

Không suy ra mastery chỉ từ self-report, click, completion time, copied aggregate score hoặc LLM output. 30 submission đầu tiên cần blind double-score; gate calibration là absolute-agreement ICC (2,1) >= 0.75 và pass/fail agreement >= 80%. Sau khi đạt gate, second review vẫn bắt buộc quanh cut score, khi conflict required criterion, với evidence rủi ro cao hoặc random 20% quality audit.

### 2.5 Retrieval

Pilot retrieval policy:

- Training reviews: ngày 1, 3, 7, 14.
- Sai ở training: feedback rồi schedule lại sau một ngày.
- Missed review vẫn overdue và không tạo duplicate item.
- Held-out delayed-recall assessment: ngày 28.
- Outcome item không được dùng trong training.
- Browser không gửi isCorrect; correctness do server deterministic grading sinh ra.
- Correct answer và rationale không xuất hiện trước submission.

Đây là policy pilot cần pre-register, không phải claim về lịch tối ưu cho mọi learner. FSRS chỉ là candidate shadow mode; chỉ cân nhắc A/B scheduler sau khi đủ review history, so được workload/calibration/delayed recall và không tăng support burden.

### 2.6 Recommendation và Next Learning Action

Recommendation áp dụng hard constraints:

- authorized và entitled;
- definition đã published;
- prerequisite đã satisfied hoặc explicitly challengeable;
- freshness không blocker;
- action không vượt task state/lifecycle.

Sau đó chọn theo thứ tự lexicographic:

    NEEDS_REVISION
      → overdue retrieval
      → in-progress unit
      → eligible practical task
      → highest-priority blocking gap
      → next curated unit
      → path selection
      → goal onboarding

Response phải có action, targetType, targetId, reasonCode, blockingSkillIds, estimatedMinutes, alternatives[], policyVersion, definitionVersions và generatedAt. Explanation lấy từ structured reason templates; LLM không quyết định action.

## 3. Ownership, API và compatibility

### Course Service sở hữu

- SkillFramework và framework versions.
- Skill definitions, proficiency descriptors và graph associations.
- LearningUnit, LearningPath, immutable path versions.
- Path-item skill/evidence requirements và content freshness.

Public reads cần giữ compatibility:

    GET /course/api/skills
    GET /course/api/learning-paths?goalId=&topicKey=

Internal APIs:

    GET /course/internal/learning-path-versions/:id/snapshot
    POST /course/internal/learning-foundation/validate

Internal APIs bắt buộc x-internal-secret và trả ownership/version/freshness truth. Authoring phải đi qua draft → review → publish; không tạo thẳng PUBLISHED.

### Learning Service sở hữu

- Goal plan và active-goal constraint.
- Skill-gap/mastery projections.
- Learner path snapshot/state.
- Assessment purposes, attempts và grading.
- Practical task/submission/review.
- Retrieval schedule.
- Recommendation policy.
- Experiment assignment và typed journey events.

Public interfaces chính:

    GET  /learning/api/goal-plans/current
    POST /learning/api/goal-plans
    GET  /learning/api/skill-gaps/current
    POST /learning/api/learner-paths
    GET  /learning/api/learning-plan/current
    GET  /learning/api/mastery
    GET  /learning/api/recommendations/next

Assessment/practical APIs dùng behavior purpose-aware. Public arbitrary POST /journey-events không phải business-event boundary; event phải phát sinh từ server-owned operation. Shared types dùng learning-foundation.ts; historical phase2.ts không phải naming source cho Phase 7.2.

### Bất biến kiến trúc

- Client gọi backend qua Kong.
- Kong verify JWT và inject x-user-id, x-user-role.
- /internal/* luôn yêu cầu x-internal-secret.
- Service không truy cập database service khác.
- Response giữ ApiResponse<T> gồm success, code, message, data, trace_id.
- Kafka consumer phải idempotent; payment-critical change nếu có liên quan phải dùng outbox/retry/DLQ.

## 4. Implementation slices và trạng thái

| Slice | Đã làm | Trạng thái | Phần còn deferred |
|---|---|---|---|
| P7.2-00 Entry evidence & contract freeze | Freeze contracts, policy, ownership và evidence boundary | **PARTIAL** | Phase 7.1 predecessor, approved cohort và reviewer capacity |
| P7.2-01 Versioned skill language | Schema, versioning, DAG validation, migration/target evidence | **COMPLETE — TECHNICAL** | Không còn trong implementation scope hiện tại |
| P7.2-02 Goal & Skill Gap | Server-canonical goal, implementation intention, evidence-aware projection | **COMPLETE — TECHNICAL** | Independent pilot outcome validation |
| P7.2-03 Curated path projection | Version pinning, prerequisite closure, entitlement/freshness eligibility | **COMPLETE — TECHNICAL** | Không có blocker technical đã biết |
| P7.2-04 Practice & mastery evidence | Task/rubric/review/mastery trace, revision flow | **COMPLETE — TECHNICAL** | Real 30-pair reviewer calibration |
| P7.2-05 Retrieval | Assessment purpose, fixed scheduler, server grading, held-out collector | **COMPLETE — TECHNICAL** | Approved assignments và day-28 outcomes |
| P7.2-06 Recommendation & role-complete UX | Student Today Plan, Instructor review queue, Admin foundation surfaces, deterministic reason code | **PARTIAL — TECHNICAL** | Ba independent goal journeys |
| P7.2-07 Controlled pilot & exit evaluation | Metrics collector, integrity audit, rollback flags/contracts | **PARTIAL** | Outcome thật, Auth support-ticket comparison, screen reader, Node 24 CI |

Mỗi slice được kiểm tra narrow-first trước khi mở rộng sang service/integration/browser evidence. Không dùng seeded metrics để vượt outcome gate.

## 5. Runtime walkthrough và evidence

### 5.1 Browser E2E qua Kong

Stack runtime là Web client, Auth/Course/Learning services, Kong Gateway và Chromium Playwright. Protected journey đi qua Kong; browser token không được in vào log.

    pnpm test:e2e -- tests/e2e/phase72.spec.ts --reporter=line
    6 passed (1.1m)

Evidence gồm:

- Một full journey: goal → skill gap → versioned path → practice submission → instructor review → mastery → retrieval → recommendation → admin support metrics.
- Student, Instructor và Admin role-complete surfaces.
- Ba axe scans cho Student dashboard, Instructor practical review queue và Admin learning foundation; cả ba có violations: [].
- Runtime smoke có 12 tab moves, viewport 640px ở scale 2, accessibility tree có button/link, không có console/page error.

### 5.2 Accessibility

    pnpm test:a11y
    6 passed (28.5s)

| Kiểm tra | Trạng thái | Evidence |
|---|---|---|
| Keyboard-only | **RUNTIME_PASS** | 12 lần Tab liên tiếp đến visible interactive elements; owner nên lặp lại bằng physical keyboard trước sign-off. |
| 200% zoom | **RUNTIME_PASS** | Chromium page scale 2 ở viewport 640px, document width trong overflow tolerance. Owner nên lặp lại bằng browser zoom 200%. |
| Screen reader | **NOT_RUN** | Chưa có human NVDA/JAWS/VoiceOver session trong execution environment. Cần review focus announcements, landmark names, form labels, dynamic status và error announcements. |

Automated axe và agent-observed runtime checks không thay thế human assistive-technology review.

### 5.3 Migration và seed trên target được phê duyệt

    pnpm verify:phase72:target

Kết quả target capture gần nhất (2026-09-04T17:47:54.621Z):

- Course Phase 7.2 migration: APPLIED.
- Learning Phase 7.2 migration: APPLIED.
- Không có pendingLocal hoặc migration failed.
- Required tables đều tồn tại.
- Auth user, framework/version, path version, practical task và retrieval item đều có count 1.
- allMigrationsClean=true, allTablesPresent=true, seedPresent=true, ready=true.

Verifier còn báo hai legacyDrift đã có sẵn trên Auth/Course target: 20260527010000_add_instructor_requests và 20260528000000_add_enrollment_signals. Đây là migration history có trên target nhưng không còn trong local folder; không xóa hoặc sửa migration history để làm sạch kết quả.

### 5.4 Test và build

Evidence đã chạy:

    pnpm --filter @lms/learning-service test
    97 passed

    pnpm --filter @lms/learning-service exec tsc --noEmit
    pass

    pnpm --filter @lms/learning-service build
    pass

    pnpm build
    15 packages successful

Local runtime đang dùng Node 22.12.0, trong khi engine/CI yêu cầu Node 24; final Node 24 CI gate vẫn deferred.

### 5.5 Metrics instrumentation

Fixture instrumentation smoke:

    pnpm --filter @lms/learning-service metrics:phase7

Snapshot (2026-09-04T17:48:07.207Z) có 2 eligible enrollments:

| Metric | Kết quả | Numerator / denominator |
|---|---:|---:|
| activation_24h | 100% | 2 / 2 |
| median_time_to_practice_minutes | 1320 | 1 / 1 |
| completion | 100% | 2 / 2 |
| retention_day_7_13 | 100% | 1 / 1 |

Đây chỉ là fixture smoke để chứng minh instrumentation/canonical event query hoạt động, không phải treatment/control outcome.

Collector trên configured Learning target:

    pnpm --filter @lms/learning-service metrics:phase2

Capture gần nhất (2026-09-04T18:07:47.319Z):

    phase2 practical submissions: 7
    double-scored submissions: 0 / 30 required
    ICC/agreement: NOT_AVAILABLE (ICC null; pass/fail agreement null)
    SPACED_RETRIEVAL_V1 assignments: 0
    held-out day-28 outcomes: 0; treatment: 0; control: 0
    day-28 retention: NOT_AVAILABLE
    experiment integrity: NOT_AVAILABLE (0 assignment)
    learning support-action guardrail: PASS (delta 0 / 100 activated)
    canonical Auth support-ticket guardrail: NOT_AVAILABLE

Collector không biến sample thiếu thành pass. Không seed hoặc tự tạo reviewer/outcome rows để thay participant data thật.

## 6. Pilot evaluator và exit gate

Evaluator đã đăng ký các quy tắc sau:

- Retrieval assignment phải có một linked item do assigned user sở hữu, attempt được server grade và treatment/control arm size chênh lệch tuyệt đối không quá 1.
- User xuất hiện ở nhiều arm, item/user mismatch, thiếu item linkage hoặc non-server grading là integrity failure.
- Thiếu assignment là NOT_AVAILABLE, không phải pass.
- Day-28 là attempt DELAYED_RECALL đầu tiên tại hoặc sau assignedAt + 28 days; cần tối thiểu 5 completed outcomes mỗi arm.
- Double-score dùng independent reviewer IDs và 30 valid pairs đầu tiên; metric là ICC (2,1) absolute agreement cùng pass/fail agreement target 80%.
- Canonical support-ticket comparison thuộc Auth; Learning support-action telemetry chỉ báo cáo riêng, không được thay thế cross-service incident gate.

| Primary gate | Ngưỡng | Kết quả hiện tại |
|---|---|---|
| Goal journeys | Ba goal journey độc lập qua Kong/UI, trace được goal/gap/path/practice | **PARTIAL**: hiện có một full journey và role-complete surfaces |
| Published path truth | Target skills, levels, prerequisites, outcomes, evidence policy và fresh version references | **PASS — TECHNICAL** |
| Time-to-first-practice | Giảm ít nhất 15% so với concurrent Phase 7.1 control | **NOT_AVAILABLE**: chưa có cohort/control approved |
| Day-28 retrieval outcome | Treatment tốt hơn matched-restudy control trên held-out outcome | **BLOCKED — NOT_AVAILABLE** |
| Reviewer quality | ICC (2,1) >= 0.75, pass/fail agreement >=80%, tối thiểu 30 pairs | **BLOCKED — 0/30** |
| Support guardrail | Không tăng quá 5 incidents/100 activated learners | Learning action delta 0/100 pass; canonical Auth ticket comparison **NOT_AVAILABLE** |
| Mastery correctness | Không claim từ self-report, click, time hoặc LLM đơn độc | **PASS — POLICY/TECHNICAL** |

## 7. Rollback và compatibility decision

Safe-off flags:

- LEARNING_FOUNDATION_ENABLED=false: Learning foundation routes trả 503 ApiResponse với data: null và giữ trace_id.
- NEXT_PUBLIC_LEARNING_FOUNDATION_ENABLED=false: Web ẩn Learning Foundation panel.

Contract safe-off và metrics controller tests đã pass trong learning package (12 passed cho checkpoint contract trước đó; package hiện tại 97 passed).

Rollback runbook:

1. Đặt cả hai flag về false trong local/staging target phù hợp.
2. Restart Learning service và Web client.
3. Smoke qua Kong để xác nhận API 503 và panel bị ẩn.
4. Xác nhận additive data/migration không bị xóa.
5. Chỉ re-enable sau health check, Kong journey và accessibility suite pass lại.

Compatibility decision là RETAIN các contract cũ cho đến khi predecessor và outcome gates đóng. Không destructive retirement trong checkpoint này.

## 8. Chạy lại theo thứ tự

Khi tiếp tục verification, dùng thứ tự narrow-first sau:

    pnpm --filter @lms/learning-service test
    pnpm --filter @lms/learning-service exec tsc --noEmit
    pnpm --filter @lms/learning-service build
    pnpm verify:phase72:target
    pnpm test:e2e -- tests/e2e/phase72.spec.ts --reporter=line
    pnpm test:a11y
    pnpm --filter @lms/learning-service metrics:phase2

Sau mỗi scenario cần dừng process/service tạm thời và dọn artifacts/cache không cần thiết. Không chạy migration trên shared/production database nếu chưa có approval rõ ràng.

## 9. Công việc deferred để đóng Phase 7.2

Các hạng mục dưới đây là điều kiện đóng, không được đánh dấu pass bằng fixture:

- [ ] Phê duyệt treatment/control cohort và observation window; thu outcome thật cho time-to-practice, completion và day-28.
- [ ] Có tối thiểu 5 completed held-out DELAYED_RECALL outcomes mỗi arm; chạy lại integrity audit và so sánh retention.
- [ ] Có tối thiểu 30 valid independent double-scored submissions; tính ICC (2,1) và pass/fail agreement.
- [ ] Chạy ba goal journeys độc lập qua Kong/UI với dữ liệu traceable.
- [ ] Hoàn tất manual keyboard/zoom review bằng physical keyboard/browser zoom và human NVDA/JAWS/VoiceOver screen-reader review; ghi sign-off.
- [ ] Lấy canonical support incident baseline/pilot từ Auth support-ticket boundary; không thay bằng Learning support-action telemetry.
- [ ] Chạy final CI gate trên Node 24.
- [ ] Hoàn tất deferred legacy/payment journey của Phase 7.1 với SePay credentials thật nếu owner được cấp; không dùng credential giả.
- [ ] Sau khi các gate pass, review compatibility retirement và exit evaluation; khi đó mới đổi trạng thái sang PASS/CLOSED.

## 10. Model-quality metrics và verification cho phase sau

Model-quality metrics cần được thu thập mà không overclaim khi sample chưa đủ:

- Skill-gap projection: calibration giữa predicted readiness và later independent evidence.
- Assessment items: difficulty, discrimination, distractor behavior và exposure; không claim IRT calibration khi item/sample chưa đủ.
- Path: blocked-unit rate, prerequisite violation count và time-to-first-practice.
- Mastery: subsequent transfer success và delayed retention, không chỉ initial pass.
- Retrieval: delayed recall, reviews/learner/week và overdue burden.
- Recommendation: verified-mastery yield và time-to-practice là primary; click/accept rate chỉ secondary.
- Goal: plan-to-first-action và weekly follow-through; không dùng form completion làm outcome.

RCT/cohort design phải pre-register allocation, exclusions, attrition, observation window và analysis method theo [WWC standards](https://ies.ed.gov/ncee/wwc/Handbooks).

Verification checklist cho các phase tiếp theo:

- Contract tests cho enums, version pinning, policy snapshots và ApiResponse<T>.
- Database tests cho active-goal uniqueness, DAG cycles, immutable publication và evidence idempotency.
- API negative matrix cho role, ownership, entitlement, internal secret và adversarial references.
- Deterministic tests cho skill-gap projection, path eligibility, mastery policy, scheduler và recommendation ordering.
- Integration qua Kong: goal → gap → path → practice → review → mastery → retrieval → next action.
- Browser acceptance cho Student, Instructor, Admin; WCAG 2.2 AA, keyboard, focus, zoom và responsive.
- Experiment integrity checks cho assignment balance, contamination, answer leakage, attrition và reproducible snapshots.
- Runtime verification chạy narrow-first; cleanup Kafka/Kong/services/cache/artifacts sau từng scenario.

Nghiên cứu tham chiếu cho các quyết định hiện tại: [ETS scoring model](https://www.de.ets.org/content/ets-org/de/en/home/pasl/test-takers/scores/how-tasks-are-scored.html), [Cepeda et al.](https://pubmed.ncbi.nlm.nih.gov/19076480/), [Anki FSRS guide](https://docs.ankiweb.net/deck-options.html?highlight=FSRS), [Yahoo LinUCB study](https://arxiv.org/abs/1003.0146), [LLM item-generation field study](https://www.hks.harvard.edu/publications/assessing-quality-ai-generated-exams-large-scale-field-study) và [human–LLM grading study](https://eric.ed.gov/default.aspx?id=EJ1460419).

## 11. LLM lane, scope và stop conditions

LLM chỉ được thử ở shadow authoring mode cho skill mapping có source, draft assessment item, draft rubric criterion và draft formative feedback. Promotion cần fixed gold set, blinded human evaluation, provenance/model/prompt version, unsupported-claim/correction rate, latency/cost, PII leakage review, human approval và E3 evidence.

Ngoài scope Phase 7.2: production CAT/IRT/BKT/FSRS promotion khi chưa đủ evidence, LLM grading/mastery, community/social learning, career/marketplace expansion của Phase 7.3 và service/database/analytics platform mới.

Stop rollout nếu có một trong các điều kiện: thiếu curated path/task/item bank hoặc freshness owner; skill graph cycle; psychometric sample chưa đủ; thiếu reviewer capacity; outcome power yếu; recommendation cần bandit/RL khi chưa có safe action set; core journey phụ thuộc LLM; cần cross-service DB read hoặc service/database mới; support, accessibility, entitlement integrity hoặc review backlog vượt ngưỡng.

Phase 7.1 hiện vẫn IMPLEMENTED — EXIT GATE BLOCKED. Việc user authorize implementation Phase 7.2 là exception để triển khai, không waive predecessor dependency và không cho phép dùng seeded metrics để vượt outcome gate.

## 12. Source map

Các source chính để kiểm tra lại implementation và evidence:

- [Phase 7 master plan](../PLAN.md)
- [Phase 7.2 canonical plan](./PLAN.md)
- [Phase 7.1 plan và exit gate](../phase-01/PLAN.md)
- [Pilot evaluator](../../../../services/learning-service/src/metrics/pilot-study.ts:1)
- [Phase 7.2 metrics collector](../../../../services/learning-service/src/scripts/collect-phase2-metrics.ts:1)
- [Learning foundation seed](../../../../services/learning-service/src/scripts/seed-phase2-learning-foundation.ts:1)
- [Browser E2E journey](../../../../tests/e2e/phase72.spec.ts:1)
- [Approved target verifier](../../../../scripts/verify-phase72-target.ts:1)
- [Learning Prisma schema](../../../../services/learning-service/prisma/schema.prisma:500)

Không còn tài liệu Markdown Phase 7.2 riêng cho evidence, handoff hoặc accessibility review; các nội dung đó đã được hợp nhất trong walkthrough này. PLAN.md được giữ nguyên làm canonical plan.
