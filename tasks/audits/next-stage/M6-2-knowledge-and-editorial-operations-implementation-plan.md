# M6-2 — Knowledge & Editorial Operations Implementation Plan

> **STATUS: SUPERSEDED FOR PRODUCT DIRECTION (2026-10-10)**  
> **Authority mới:** [`docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md`](../../../docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md) & [`tasks/audits/roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md`](../roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md).  
> **Lưu ý:** Kế hoạch biên tập theo 4 tầng cũ. Target product direction đã chuyển sang **Roadmap-Centric**. Các công cụ biên tập Admin và nội dung soạn thảo được kế thừa cho Roadmap Items. Giữ lại làm **HISTORICAL EVIDENCE**.

> **Implementation authorized 2026-10-08.** Current implementation/evidence/dispositions tại [M6 register §8](M6-product-optimization-register.md#8-authorized-implementation-tracking--2026-10-08). Checklist và các bảng PLANNED/NOT RUN bên dưới giữ baseline planning, không phải current acceptance. Không commit tự động, không M6 CLOSED/M7.

**Goal:** NexEdu vận hành knowledge reusable có bài học/practice/lời giải/source qua normal Admin lifecycle; không phải catalog titles hoặc seed-only product.

**Architecture:** Course sở hữu definitions/content/catalog và sole publish; Learning sở hữu practice/formal assessment/evidence. Reuse PackVersion/LearningUnit, PlatformLearningPathVersion và existing review/version/hash; metadata hierarchy/composition đủ, không knowledge-service/graph/ontology mới.

**Tech stack:** NestJS, Prisma/PostgreSQL, Zod/shared types; Next.js/React với NexEdu components; Vitest/Playwright.

**Spec:** [M6 register](M6-product-optimization-register.md), F16/F17; [Pre-M6 §§6/12](PRE-M6-PRODUCT-AUDIT-AND-RECONCILIATION-PLAN.md#12-nexedu-knowledge-content-model--proposal-only), [Simplification §§5/6](NEXTEDU-PRODUCT-SIMPLIFICATION-AND-RECONCILIATION-PLAN.md#6-knowledge-modulecontentquizsourceprompt-model), B06/B07/B13 và [STOP checkpoint](../../../docs/testing/PRE-M6-IMPLEMENTATION-CHECKPOINT.md). M6-1 guards/retention trước expanded writes.

## 1. Vấn đề và trạng thái mong muốn

Course catalog create/edit/review/publish/withdraw APIs đã có; Web Admin actions đang đọc old `/learning-path-versions`, không normal catalog mutation caller. StudyGuide fields đã có schema nhưng editor serializer bỏ dữ liệu (pure-helper diagnostic, chưa persisted/browser reproduction). Knowledge guide/Java quizzes và catalog data source hiện có, không coi file presence là serving/qualification. Assessment expectedUpdatedAt đã xuất hiện nhưng publish DTO/action vẫn optional; checkpoint race cần hoàn thiện normal command contract.

Admin phải tạo/correct lesson, practice, source, reusable module và template bằng UI/API; distinct development Admin technical review trước publication khi owner yêu cầu. Learner thấy nội dung hữu ích và provenance, availability/coverage đúng. Seed chỉ bootstrap/export/import có guard, không đường duy nhất để thêm topic/role/path/content.

## 2. Content/owner contract đã chốt cho plan

| Public hierarchy | Owner representation | Rule |
|---|---|---|
| Domain → topic | Versioned taxonomy metadata trong catalog/content, stable keys/aliases/prerequisites | Không career role = Auth role; không bắt một topic thuộc đúng một path |
| Module | Group reusable exact PackVersion/Unit refs trong catalog composition | Shared moduleKey cùng meaning; path-specific order/prerequisite riêng; không copy body theo role |
| Lesson | Existing LearningUnit trong PackVersion | Summary, mentalModel/studyGuide, worked examples, misconceptions, sourceReferences/freshness và practiceItems; ARTICLE/VIDEO Creator vẫn domain riêng |
| Practice | Existing Foundation practice, MCQ/TRUE_FALSE/TEXT với feedback/rubric | Self-check/formative; open answer tự đối chiếu; không AssessmentAttempt/mastery/certificate giả |
| Formal assessment | Existing Learning AssessmentVersion/ItemVersion | Deterministic grading, exact publish revision, answer-key policy và immutable attempts giữ ADR-008 |
| Source | Existing typed sourceReferences/learnMore | URI, owner, content version/locator, reviewedAt, useBasis/attribution; freshness/correction là editorial responsibility |

Module reuse qua stable exact refs; không thêm mutable standalone Module aggregate trùng Pack và catalog. Nếu một module được tái dùng ở nhiều templates, Admin chọn cùng refs/module key, không nhập lại content. UI compose picker/group có thể reuse; published composition/hash giữ exact meaning từng version. Mixed-language examples phải label context, không coi Java example là universal behavior.

**Content sizing:** hướng dẫn 4–7 core ideas, 5–10 câu cho bài ngắn là editorial heuristic, không invariant toàn corpus. Existing validator 4–20 câu/module giữ compatibility; không nâng minimum lên 5 để phá accepted four-question Units. Quality là outcome coverage, useful explanation, source và examples; “field filled/count PASS” không technical editorial PASS.

## 3. Knowledge structure và research

Research trực tiếp ngày **2026-10-08**, HTTP200/title/structure/excerpt qua Playwright MCP; không login hoặc import content. Sources là căn cứ đề xuất scope, không NexEdu publish authority. Kế thừa research 2026-10-06/07 trong Pre-M6/Simplification; không research lại toàn catalog.

| Shared domain/topic | Nội dung từ lớn đến nhỏ / reuse vào role | Nguồn đã đọc và giới hạn |
|---|---|---|
| Programming/language | Types/control → functions/object model → collections/errors → async/concurrency; Java/JS examples tách version | [Dev.java Learn](https://dev.java/learn/) headings language/API/JVM/security; living latest links cần pin version khi authoring; không auto-upgrade Java SE25 corpus |
| Data structures/algorithms | Cost model → arrays/maps → sorting/search → trees/graphs → problem decomposition; shared interview foundations | [MIT 6.006 Spring 2020](https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/): course description/practice/problem resources; chưa review mọi lecture/answer |
| Web/frontend | Web standards → semantic HTML/CSS/JS → accessibility/state/async → test/performance | [MDN Curriculum](https://developer.mozilla.org/en-US/curriculum/), [Learn](https://developer.mozilla.org/en-US/docs/Learn_web_development): core/extensions và isolated skill/challenge distinction; không kế thừa marketing job-ready |
| Networking/API/security | HTTP representation/method/status → validation/error → authentication/authorization → retry/idempotency | [RFC 9110 June 2022](https://www.rfc-editor.org/rfc/rfc9110.html), [OWASP Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html): semantics/deny-by-default/per-request checks; không mọi security standard |
| Data/persistence | Relational model/constraints → query/join/aggregate → transaction → index/isolation; shared backend/system-design | [PostgreSQL 18 tutorial](https://www.postgresql.org/docs/18/tutorial.html): introductory SQL/foreign keys/transactions/window functions; deepen bằng versioned reference trước publish, không mọi DB engine |
| Systems/reliability | Process/memory → concurrency/locks → persistence/I/O → distributed failure/tradeoffs; shared backend/DevOps interview | [OSTEP v1.10](https://pages.cs.wisc.edu/~remzi/OSTEP/): virtualization/concurrency/persistence/security structure, link-to-original instruction; chưa read toàn chapters |
| Delivery/tooling | Git/environment → test/contracts → container/config → observability/recovery | Reuse prior official Docker/Spring/AWS research; exact tools/version verify trong authoring, không cloud-operation lab family |

OpenDSA Everything endpoint trả404 trong lần thử; không dùng làm đã-verified authority, MIT source thay basis algorithms. Browser cross-origin fetch ban đầu Failed to fetch; server-side MCP requests xác nhận các HTTP outcomes trên. Không coi free access là license copy: ưu tiên viết diễn giải/câu hỏi độc lập, reference-link-only; OSTEP yêu cầu link chapters gốc, không rehost. Không scrape course/quiz banks.

**Bounded content delivery:** giữ O1–O4 v6 immutable; hoàn thiện Java/backend/SQL reusable subset hiện có và ít nhất một module dùng chung giữa knowledge và interview template. Bao gồm DSA/systems trong metadata/prerequisites khi cần role; phần chưa authored hiện PLANNED, không Start giả. Không quota 10 paths/16 Units hoặc copy một syllabus nghề hoàn chỉnh. New domain body chỉ public khi đi hết normal editorial/rights/technical review; exploration không tự promote supported-live.

## 4. Files và interfaces

- Modify Course `src/catalog/learning-path-catalog.{controller,service,validation}.ts`, `src/goal-pack/goal-pack.controller.ts`, `src/foundation/foundation.controller.ts` nếu normal Admin ownership cần; existing Course schema fields giữ. Chỉ additive migration khi demonstrated metadata gap không chứa được current JSON.
- Modify shared `packages/types/src/learning-path-catalog.ts`, StudyGuide knowledge DTO trong `product-simplification.ts`, direct export/validators; không thay old `pathVersionId` domain.
- Modify Web `src/app/actions/admin/learning-foundation.ts`, `src/components/instructor/goal-pack-structured-editor.tsx`, `src/app/(admin)/admin/learning-foundation/page.tsx`; create `src/app/actions/admin/learning-path-catalog.ts` và `src/app/(admin)/admin/learning-path-catalog/page.tsx` để normal catalog operation. Link existing Admin navigation; reuse UI system.
- Modify Learning `src/assessment/assessment.dto.ts`, `assessment.controller.ts`, `assessment-attempt.service.ts`; Web `src/app/actions/assessment.ts`, `src/components/instructor/assessment-author-panel.tsx`. Không chuyển formal assessment writes sang Course.
- Tests: existing Course catalog/goal-pack suites; new focused serializer test qua normal Web discovery, Learning `test/assessment/assessment-attempt.service.test.ts`; normal browser Admin journey.

Consumes M6-1 current authority. Produces existing `LearningPathCatalogDto` + exact internal catalog/pack snapshots, normal Admin list/detail/draft read endpoints nếu thiếu, và lossless draft input. M6-3 thêm refs qua existing owner snapshot; không tin client title/coverage/provenance. Existing Admin catalog routes giữ create/versions/PUT/review/publish/withdraw, `expectedUpdatedAt` và distinct reviewer. New read/list endpoints phục vụ drafts không public hóa internal body.

## 5. Work units

### 2A. Editor fidelity và normal knowledge operation

- [ ] Regression load→unrelated edit→serialize giữ nonempty StudyGuide/coreIdeas/prompts/source/useBasis/quiz fields; legacy null fallback giữ mentalModel. Explicit clear khác omitted field; existing draft unknown compatible metadata preserve hoặc return clear validation error, không silently drop.
- [ ] Sửa editor form/DTO round-trip; Admin tạo/edit lesson/practice/source qua existing Foundation commands, preview/review exact content hash, edit sau review invalidates approval. Save stale409 giữ input; failed save không toast success.
- [ ] Admin source/quiz UI có actual fields + explanation/locator, không JSON-only seed edit là đường bắt buộc. Lesson/module ordering/prerequisites validate duplicate/cycle/dangling refs theo existing policies.
- [ ] Restrict source-confirmed legacy framework/path publish/new writes về current authorized Admin maintenance; giữ old read/pins/recovery. FoundationController/Module shared file edits tuần tự trước M6-3.

### 2B. Catalog/reuse lifecycle qua Admin

- [ ] Add draft list/detail normal owner reads nếu thiếu, caller actions và catalog page. Topic/role metadata edit trong versioned definition; pick exact modules/Units có authority/provenance, reorder sections/modules, preview knowledge/interview mode.
- [ ] Create→edit→distinct technical review APPROVED/REJECTED→publish→new version→retire previous/withdraw with reason/replacement. Reuse existing owner commands/locks; failed or lost publish response reload exact draft/version state, không auto replay bằng identity mới.
- [ ] Integration hai template reuse một exact lesson/module; change new knowledge version không silently đổi template cũ; template update phải publish composition mới. Owner snapshot lookup/thin availability giữ đúng M6-3 contract.

### 2C. Formal assessment revision và bounded corpus completion

- [ ] Existing race regression: tab A save revision R1, tab B save R2, tab A publish R1 gets409, current draft R2 chưa published. Web action gửi exact loaded revision bắt buộc; owner validate same revision transactionally.
- [ ] Normal publish request không có `expectedUpdatedAt` trả400 thay silently publish newest. Đây là planned request-validation tightening; update all repository normal callers/test contracts cùng unit, giữ immutable assessments/attempts. Legacy maintenance caller cần revision readback, không privilege bypass.
- [ ] Hoàn thiện source-backed subset qua normal Admin workflow sau 2A/2B, reuse current content và author correction/new versions khi cần. Agent nghiên cứu/technical review được phép trong execution; không yêu cầu human participant, không giả expert review/human usefulness.
- [ ] Seed/population helper chỉ idempotent bootstrap hoặc export/import của cùng owner contract; không run default reset, không populate toàn historical proposal để PASS. Sau publish, readback usable body/quiz/explanation/source và browser Guest/Learner practice; new source freshness/correction visible.

## 6. Acceptance — PLANNED, NOT RUN

- **A2.1:** Admin bình thường hoàn thành knowledge lesson/practice/source và module/catalog workflow, distinct technical review, publish/correction/withdrawal không cần sửa source/seed. Same actor self-review reject khi policy yêu cầu; wrong role403; stale409; outage retry retains state.
- **A2.2:** Guide/source/practice round-trip và exact review hash preserved qua draft/revision; published old hashes không đổi. Module reuse hai templates, no cycles/dangling refs; missing content rõ PLANNED.
- **A2.3:** Learner free content có substantive explanation/example/misconception/practice feedback/source; interview dùng shared knowledge và prompts giải thích/tradeoff, không score/hiring promise. New body quality assessed against outcomes, không counts-only.
- **A2.4:** Assessment race/omitted revision reject; correct revision publish; old attempts/grading/certificate unchanged. Learning grading ownership giữ.

First checks: `pnpm.cmd --filter @lms/course-service exec vitest run test/catalog/learning-path-catalog.service.test.ts test/catalog/learning-path-catalog.validation.test.ts test/goal-pack/simplified-java-content.test.ts`; serializer behavioral regression qua Web normal command; `pnpm.cmd --filter @lms/learning-service exec vitest run test/assessment/assessment-attempt.service.test.ts`. Web `pnpm.cmd --filter web-client exec tsc --noEmit`, focused MCP Admin workflow/390px/keyboard. Không chạy lại mọi content test hoặc population trong planning.

## 7. Cleanup, risks và handoff

Remove seed-required navigation, duplicate empty quiz editors và stale catalog-ID-as-old-path wiring sau consumer replacement. Giữ accepted corpus IDs/legacy read/rights. No hard-coded supported-live expansion hoặc historical studyGuide backfill. Published scenario retained/withdrawn/hide qua owner, không destructive cleanup.

Risks: source rights/version drift, shallow body, lossless serializer chưa tested persisted, role/topic conflation và wrong owner assessment. M6-3 consume exact read/resolve; M6-4 consume publish/provenance/reusable relation; M6-5 owns shell/ack primitive. Handoff acceptance và residual tại M6 register; không thêm document family.
