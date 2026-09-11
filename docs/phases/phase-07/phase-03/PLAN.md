# Phase 7.3 — Conditional Career Expansion

> **SUPERSEDED — 2026-09-06:** Career expansion is deferred and is not on the current critical path. Keep this plan as a candidate/reference only; use [`../../../roadmap/ROADMAP.md`](../../../roadmap/ROADMAP.md) for the demand gate.

## Trạng thái

- **Status:** `PLANNED — NOT IMPLEMENTED`
- **Phase:** 7.3
- **Target role pilot:** Backend TypeScript/NestJS
- **Target level:** Junior-ready
- **Owner:** Learning Foundation / Career Expansion
- **Dependency:** Phase 7.2 phải hoàn tất exit gate trước khi mở pilot production.
- **Canonical plan:** Tài liệu này là plan chi tiết của Phase 7.3; `docs/phases/phase-07/PLAN.md` vẫn là strategic master plan.

## 1. Summary

Phase 7.3 mở rộng Learning Foundation theo hướng career readiness có kiểm chứng cho **một role duy nhất: Backend TypeScript/NestJS**.

Mục tiêu là giảm thời gian từ lúc learner chọn mục tiêu `INTERVIEW` đến khi tạo được **verified career evidence** đầu tiên thông qua:

1. role readiness gap;
2. một project evidence có rubric;
3. structured interview sprint;
4. portfolio view/share có consent;
5. rules-first recommendation dựa trên skill gap và evidence hiện có.

Phase này **không cam kết việc làm**, không xây job marketplace và không xếp hạng ứng viên tự động. Pilot chỉ đánh giá learning/career-readiness outcomes, không đưa ra employment decision.

## 2. Evidence-based decisions

### 2.1 Role taxonomy và skill alignment

- Role profile nội bộ của NexEdu là canonical source cho pilot.
- Dùng O*NET Content Model và ESCO làm external crosswalk snapshot để chuẩn hóa occupation/skill terminology, không gọi live API trong learner request path.
- Mỗi role profile phải có version, owner, review date và mapping tới versioned `SkillFramework` do Course service sở hữu.
- Không mở role thứ hai trước khi role pilot đạt completion/retention guardrails.

References: [O*NET Content Model](https://www.onetcenter.org/content.html), [ESCO](https://esco.ec.europa.eu/en).

### 2.2 Structured interview

- Bộ câu hỏi, thứ tự, probing rules và rating scale phải cố định theo `InterviewQuestionVersion`.
- Mọi candidate trong cùng pilot nhận cùng competency coverage và rubric.
- Reviewer là human; không dùng LLM để tự động chấm hoặc đưa ra employment recommendation.
- Dùng rating scale 1–5 và lưu rubric result, reviewer, review version, evidence và timestamp.

Reference: [OPM Structured Interviews](https://www.opm.gov/policy-data-oversight/assessment-and-selection/structured-interviews).

### 2.3 Portable evidence và consent

- Portfolio chỉ hiển thị evidence đã được NexEdu xác minh; self-declared evidence phải được gắn nhãn riêng.
- Share link phải opt-in, token opaque, có revoke và không làm lộ user identifier.
- Data model được thiết kế tương thích với verified credential direction nhưng Phase 7.3 không triển khai full decentralized VC infrastructure.

References: [W3C Verifiable Credentials Data Model 2.0](https://www.w3.org/TR/vc-data-model/), [1EdTech Open Badges 3.0](https://standards.1edtech.org/open-badges/specifications/standards/v3p0/cert).

### 2.4 Privacy, fairness và employment boundary

- Không đưa candidate ranking, hiring decision, salary prediction hoặc automated rejection vào scope.
- Nếu sau này có employer-facing decision support, phải có legal/product review riêng vì recruitment và candidate evaluation có thể thuộc high-risk AI scope theo EU AI Act.
- Các recommendation trong phase này chỉ là learning action recommendation, có human override và audit trail.

References: [EU AI Act](https://eur-lex.europa.eu/legal-content/EN/ALL/?uri=CELEX:32024R1689), [GDPR Article 22](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679).

## 3. Goal và success criteria

### 3.1 Product goal

Giảm `time_to_first_verified_career_evidence` cho learner có mục tiêu `INTERVIEW` của role Backend TypeScript/NestJS, so sánh treatment với control theo pilot protocol đã preregister.

Verified career evidence là một trong các artifact sau được human reviewer approve:

- practical project submission đạt rubric;
- structured interview response đạt rubric;
- portfolio artifact được tạo từ evidence đã verify.

Không tính click, thời gian trong app, AI satisfaction hoặc self-reported confidence là primary education outcome.

### 3.2 Entry gate

Chỉ mở implementation/pilot khi tất cả điều kiện sau được thỏa mãn:

- Phase 7.2 exit gate đã closed hoặc có explicit approval cho controlled dependency;
- interview/career là một trong hai learning goals phổ biến nhất trong foundation evidence, hoặc E3 research chứng minh pain đủ lớn;
- có role taxonomy, skill framework, content và practical rubric cho Backend TypeScript/NestJS;
- có tối thiểu hai reviewer được calibrate;
- API/UI/security/rollback plan được review;
- không phát sinh service hoặc database ownership mới ngoài auth, course, learning và web-client hiện hữu.

### 3.3 Pilot exit gate

- Đủ mẫu feasibility: tối thiểu 20 learner activated có interview goal, phân bổ ít nhất 10 treatment và 10 control.
- Có primary outcome và guardrail data theo preregistered analysis plan.
- Có held-out day-28 retention data.
- Có ít nhất 30 submissions double-scored để tính ICC/agreement; nếu mẫu pilot nhỏ hơn, phải ghi rõ limitation và không gọi là validated quality threshold.
- Có manual keyboard/zoom/screen-reader review và browser E2E evidence qua Kong.
- Có rollback drill/decision log và migration/seed verification trên target database được phê duyệt.
- Không có critical security, privacy, accessibility hoặc data-integrity finding chưa được disposition.

## 4. Scope

### In scope

- Một role profile: Backend TypeScript/NestJS.
- Role readiness snapshot và skill gap.
- Một practical project evidence path.
- Structured interview sprint, save/resume và human review.
- Portfolio view, consented share/revoke.
- Deterministic recommendation ưu tiên learning action.
- Treatment/control pilot assignment, metrics, retention và rollback.
- Versioning cho role profile, rubric, interview pack và recommendation policy.

### Non-goals

- Job board, employer account, recruiter workflow hoặc candidate marketplace.
- Automated hiring, candidate ranking, rejection hoặc employment recommendation.
- LLM grading, emotion analysis, facial/voice profiling hoặc automated interview decision.
- Salary prediction và labor-market promise.
- Public portfolio mặc định.
- Role thứ hai trước khi role pilot đạt exit gate.
- Full W3C VC issuance/wallet/decentralized registry.
- Tạo service hoặc database mới.

## 5. Architecture và ownership

### 5.1 Service boundary

- **Course service:** sở hữu `SkillFramework`, `SkillFrameworkVersion`, `SkillDefinition`, descriptors, associations, course-skill mappings và learning-path snapshots.
- **Learning service:** sở hữu role profile, readiness, interview sprint, response/review, portfolio share, pilot assignment, recommendation snapshot và outcome events.
- **Auth service:** tiếp tục sở hữu identity/user; không thêm career profile vào auth DB.
- **Web client:** chỉ gọi backend qua Kong và dùng server actions/pattern hiện có.
- **Kong:** verify JWT, inject `x-user-id`/`x-user-role`; internal routes yêu cầu `x-internal-secret`.

Không service nào truy cập database của service khác trực tiếp.

### 5.2 Proposed learning models

Tên model có thể điều chỉnh theo naming convention hiện hữu, nhưng phải giữ ownership và versioning sau:

- `CareerRoleProfile`: role key, title, level, status, owner.
- `CareerRoleProfileVersion`: immutable version, framework version, policy version, effective dates.
- `CareerRoleRequirement`: skill key, target proficiency, weight, evidence requirement.
- `InterviewQuestionVersion`: competency, prompt, fixed probes, rubric, order, version.
- `InterviewSprint`: user, role version, assignment arm, status, started/completed timestamps.
- `InterviewResponse`: immutable response, question version, content/attachment reference, submitted timestamp.
- `InterviewReview`: reviewer, rubric result, score, notes, review version, double-score metadata.
- `PortfolioArtifact`: source evidence, verification state, visibility, display metadata.
- `PortfolioShareGrant`: owner, opaque token hash, scope, expiry/revoked timestamp, access audit.
- `CareerPilotAssignment`: learner, experiment key, arm, assignment version, eligibility and exclusion metadata.

Reuse `GoalPlan`, `PracticalTask`, `PracticalSubmission`, `PracticalReview` và `MasteryEvidence` khi semantics đã phù hợp; không tạo duplicate evidence pipeline.

### 5.3 Compatibility rules

- `GoalPlan` chỉ thêm optional `roleProfileVersionId` cho `INTERVIEW`; giữ backward compatibility cho foundation goals.
- `ApiResponse<T>` phải giữ đủ `success`, `code`, `message`, `data`, `trace_id`.
- Existing `RecommendationReasonCode` và action ordering không bị phá vỡ; career context thêm reason code additive.
- Migration dùng expand/contract, có rollback plan và không sửa migration history.

## 6. API và data flow

### 6.1 Learner routes qua Kong

Các route dùng AuthGuard và `ApiResponse<T>`:

- `GET /learning/api/career/roles`
- `GET /learning/api/career/readiness/current`
- `POST /learning/api/career/interview-sprints`
- `GET /learning/api/career/interview-sprints/current`
- `POST /learning/api/career/interview-sprints/:sprintId/responses`
- `GET /learning/api/career/interview-sprints/:sprintId/review`
- `GET /learning/api/career/portfolio`
- `POST /learning/api/career/portfolio/artifacts`
- `POST /learning/api/career/portfolio/share`
- `POST /learning/api/career/portfolio/share/:shareId/revoke`

### 6.2 Public share route

- `GET /learning/public/career-portfolios/:shareToken`
- Chỉ trả về artifacts đã publish và verified trong scope grant.
- Token được hash khi lưu; revoke/expiry phải trả 404 hoặc equivalent non-disclosing response.
- Không server-fetch arbitrary external URLs để tránh SSRF; link chỉ được hiển thị dạng outbound HTTPS.

### 6.3 Course internal contract

Thêm hoặc mở rộng internal snapshot contract để Learning lấy versioned skill truth:

- `GET /course/internal/skill-framework-versions/:id/snapshot`

Route internal phải yêu cầu `x-internal-secret`, validate response và ghi `frameworkVersionId` vào mọi readiness/recommendation snapshot.

### 6.4 Recommendation ordering

Rules-first ordering:

1. chưa chọn role → `SELECT_ROLE`;
2. có blocking skill gap → `LEARN_SKILL_GAP`;
3. chưa có practical evidence → `COMPLETE_PROJECT`;
4. chưa có interview sprint → `START_INTERVIEW_SPRINT`;
5. có evidence nhưng chưa publish/verify portfolio → `REVIEW_PORTFOLIO`;
6. đủ evidence → `VIEW_READINESS_SUMMARY`.

Recommendation phải deterministic, explainable, versioned và không được dùng để rank candidate.

## 7. Role pack: Backend TypeScript/NestJS

Role pack tối thiểu gồm các competency sau:

- TypeScript/Node.js fundamentals;
- NestJS modules, controllers, providers và dependency injection;
- REST API design, validation và OpenAPI;
- PostgreSQL/Prisma, schema và migration safety;
- testing, debugging và error handling;
- authentication/authorization và secure input handling;
- integration, observability và operational readiness;
- technical communication, trade-off và incident reasoning.

### Practical project evidence

Learner xây dựng một backend API nhỏ có:

- NestJS module/controller/service boundary;
- validation và consistent error response;
- persistence với migration;
- auth/authorization tối thiểu;
- unit/integration tests;
- OpenAPI documentation;
- logging/observability cơ bản;
- README mô tả trade-off và cách chạy.

Rubric map từng requirement về `skillKey`, target proficiency và evidence level. Submission/review dùng các model practical hiện hữu nếu đủ semantics.

### Structured interview pack

Interview sprint gồm 6 competency prompts, fixed probes và rubric 1–5, bao phủ:

- API/system design;
- NestJS/TypeScript implementation reasoning;
- data/migration failure mode;
- testing/debugging;
- security/authorization;
- communication, trade-off và production incident.

Sprint phải hỗ trợ save/resume; response sau submit là immutable; reviewer có thể yêu cầu revision nhưng không sửa trực tiếp response gốc.

## 8. Frontend và accessibility

- Thêm learner flow riêng cho role selection, readiness, project evidence, interview sprint và portfolio consent.
- Không tái sử dụng trang public recruitment `apps/web-client/src/app/careers/page.tsx` cho learner career readiness.
- UI phải support loading, empty, error, retry, draft/resume, review pending, rejected và revoked-share states.
- Implement theo WCAG 2.2: semantic headings/landmarks, keyboard-only operation, visible focus, labels/errors, contrast, zoom/reflow và reduced motion.
- Verification gồm automated checks và manual keyboard, zoom 200%/400%, screen-reader review.

Reference: [WCAG 2.2](https://www.w3.org/TR/WCAG22/).

## 9. Work breakdown

### P7.3-00 — Entry và demand audit

- Confirm Phase 7.2 exit evidence.
- Verify interview-goal demand hoặc E3 research.
- Freeze pilot hypothesis, eligibility, exclusions, control behavior và analysis plan.

### P7.3-01 — Role pack và taxonomy

- Create Backend TypeScript/NestJS role profile/version.
- Map requirements tới Course `SkillFrameworkVersion`.
- Review rubric, content freshness và reviewer ownership.

### P7.3-02 — Goal/readiness integration

- Add optional role context to `GoalPlan`.
- Compute versioned readiness/gap snapshot từ existing skill/mastery evidence.
- Add deterministic career recommendation reasons.

### P7.3-03 — Project evidence/portfolio

- Reuse practical task/submission/review/mastery evidence.
- Add verified artifact view, consented share, revoke, expiry và audit event.

### P7.3-04 — Structured interview sprint

- Implement immutable responses, fixed question pack, human review và double-scoring support.
- Calibrate reviewers trước pilot.

### P7.3-05 — Learner/Admin UX

- Build learner journey và reviewer/admin review queue.
- Add explicit states, accessibility semantics và consent copy.

### P7.3-06 — Pilot instrumentation

- Add treatment/control assignment, exposure, completion, evidence, support, retention và rollback events.
- Add privacy-safe cohort reporting and export for preregistered analysis.

### P7.3-07 — Verification và launch gate

- Run migrations/seeds on approved target database.
- Run service tests, E2E through Kong, accessibility review, security checks and rollback drill.
- Produce pilot readout and exit decision.

## 10. Pilot design và metrics

### Assignment

- Pilot cohort: learners with activated `INTERVIEW` goal and eligible Backend TypeScript/NestJS role selection.
- Treatment: career expansion flow enabled.
- Control: existing foundation/recommendation flow without career expansion UI.
- Minimum feasibility sample: 20 learners, at least 10 per arm; if smaller, report as feasibility only and do not make causal claims.
- Assignment must be sticky, auditable and versioned; exclude internal staff, duplicate accounts, missing consent and learners with prior exposure.

### Primary metric

`time_to_first_verified_career_evidence`: time from role selection/assignment timestamp to first human-approved project, interview or portfolio evidence.

Proposed success threshold: treatment median is at least 15% lower than control, with the final threshold and analysis method preregistered before exposure.

### Secondary metrics

- treatment completion rate: target at least 70%;
- day-28 retention: treatment must not be more than 5 percentage points below control;
- evidence quality: at least 30 double-scored submissions, ICC target `>= 0.75` and agreement target `>= 80%`;
- support burden delta: no more than +5 tickets per 100 learners versus control;
- portfolio consent/revocation correctness and zero unauthorized exposure;
- accessibility critical issues: zero open blockers at launch.

### Guardrails

- No job-placement or hiring claim.
- No automated candidate decision.
- No material increase in privacy/security incidents.
- No data loss or cross-tenant access.
- Roll back if critical integrity/privacy/security issue occurs, or if retention/support guardrails breach predefined stop conditions.

## 11. Security, privacy và operations

- Threat-model learner input, portfolio share tokens, reviewer authorization, IDOR, SSRF, XSS, file/link handling and audit logs.
- Apply OWASP ASVS as the application-security verification baseline.
- Enforce ownership checks on every learner/reviewer/public-share route.
- Do not log response text, private portfolio content or tokens unnecessarily.
- Hash share tokens; use expiry/revoke; rate-limit public reads and review submissions.
- Add structured events for assignment, exposure, submission, review, publication, share, revoke, rollback and recommendation version.
- Feature flags:
  - `CAREER_EXPANSION_ENABLED=false`
  - `CAREER_ROLE_BACKEND_NESTJS_ENABLED=false`
- Safe-off behavior: web hides the flow, learner APIs return an explicit disabled response without leaking data, and public share returns a non-disclosing not-found response. Additive database migrations remain reversible by deployment rollback.

Reference: [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/).

## 12. Verification plan

Implementation/verification phải chạy tuần tự, từ narrowest check đến full gate:

1. Typecheck/unit tests cho Learning và Course contracts.
2. Prisma generate và migration status trên target database được phê duyệt.
3. Seed verification: role version, skill mappings, rubric, interview pack và feature flags.
4. Service integration tests qua Kong với JWT và injected headers.
5. Browser E2E: role selection → readiness → project → interview → review → portfolio share/revoke.
6. Accessibility automated checks và manual keyboard/zoom/screen-reader review.
7. Security checks: authz/IDOR, share token, SSRF/XSS/input validation, rate limit và audit logs.
8. Pilot metric query validation, treatment/control balance, held-out day-28 retention và double-score analysis.
9. Rollback drill: disable flag, verify safe-off, preserve audit data và restore previous route behavior.
10. Full build/lint/test gates theo repository scripts khi các narrow checks pass.

Acceptance evidence phải được lưu trong phase-03 walkthrough/readout, không dùng seed hoặc source-text inspection làm substitute cho runtime evidence.

## 13. Risks và mitigations

| Risk | Mitigation |
|---|---|
| Role demand chưa đủ | Không mở pilot nếu chưa đạt entry signal; dùng E3 research trước. |
| Role taxonomy drift | Immutable role/framework versions, owner và review date. |
| Reviewer inconsistency | Calibration, fixed rubric, double-scoring và ICC/agreement gate. |
| Overclaim employment value | Product copy và metrics chỉ nói career-readiness evidence, không job guarantee. |
| Privacy leak qua portfolio | Opt-in share, opaque token hash, scope/expiry/revoke và access audit. |
| Automated hiring boundary bị vượt | Không có ranking/hiring decision; legal review cho mọi scope employer-facing tương lai. |
| Feature làm giảm retention | Treatment/control, day-28 held-out retention và kill switch. |
| Cross-service coupling | Course snapshot contract; không direct DB access; internal secret bắt buộc. |
| Accessibility regression | WCAG 2.2 automated + manual keyboard/zoom/screen-reader gate. |
| Migration rollback failure | Expand/contract, target DB rehearsal, backup/restore evidence và feature flag safe-off. |

## 14. Definition of done / close criteria

Phase 7.3 chỉ được chuyển sang `CLOSED` khi:

- implementation và API/interface review hoàn tất;
- role profile, rubric, interview pack và content mappings đã versioned;
- migration/seed đã verify trên approved target database;
- E2E browser journey chạy qua Kong với evidence;
- accessibility manual review hoàn tất, không còn critical blocker;
- pilot treatment/control đủ mẫu feasibility và có analysis readout;
- held-out day-28 retention đã được thu thập và đánh giá;
- ít nhất 30 submissions double-scored với ICC/agreement report hoặc limitation được phê duyệt;
- rollback drill và exit evaluation hoàn tất;
- không còn critical security/privacy/data-integrity issue;
- walkthrough, metrics, decision log và ADR được cập nhật;
- exit decision là `PROMOTE`, `HOLD` hoặc `ROLLBACK`, có owner và follow-up.

Nếu chỉ hoàn thành code hoặc plan nhưng thiếu outcome evidence, status tối đa là `IMPLEMENTED — EXIT GATE BLOCKED`, không được đánh dấu `CLOSED`.

## 15. Research references

- [NestJS Documentation](https://docs.nestjs.com/)
- [OpenAPI Specification 3.1](https://spec.openapis.org/oas/v3.1.0)
- [O*NET Content Model](https://www.onetcenter.org/content.html)
- [ESCO](https://esco.ec.europa.eu/en)
- [OPM Structured Interviews](https://www.opm.gov/policy-data-oversight/assessment-and-selection/structured-interviews)
- [W3C Verifiable Credentials Data Model 2.0](https://www.w3.org/TR/vc-data-model/)
- [1EdTech Open Badges 3.0 Conformance](https://standards.1edtech.org/open-badges/specifications/standards/v3p0/cert)
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/)
- [EU AI Act](https://eur-lex.europa.eu/legal-content/EN/ALL/?uri=CELEX:32024R1689)
- [GDPR](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679)

## 16. Assumptions

- Target role được chốt là **Backend TypeScript/NestJS**.
- Pilot hướng tới junior-ready learner, không phải employer certification.
- Phase 7.2 vẫn là dependency; việc tạo plan không đồng nghĩa Phase 7.2 đã closed.
- Role profile nội bộ là canonical; O*NET/ESCO chỉ là crosswalk/reference.
- Không tạo Career service hoặc database mới trong Phase 7.3.
- Các ngưỡng pilot là preregistered defaults và phải được owner/measurement reviewer approve trước khi rollout.
