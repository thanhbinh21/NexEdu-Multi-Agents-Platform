> **HISTORICAL AUDIT / REGISTER ONLY - final reconciliation 2026-10-10.**
> Current product direction, phase dependencies and next work package are defined only in [NexEdu Master Plan](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md). Old authority/status/model/backlog statements below describe their dated scope; do not resume them. Historical technical findings, acceptance limitations and closure evidence are preserved.

# Learning + Creator reconciliation audit

**Hiệu lực thiết kế:** đây là current-state evidence của audit trước; granularity hiện hành theo [Blueprint](KNOWLEDGE-FOUNDATION-BLUEPRINT.md) là Unit học phần đủ lớn. Các ví dụ/phần mở rộng ngoài bốn tầng và chất lượng Unit không là deliverable B1/B2 của lượt này.

Ngày audit: 2026-10-09 (Asia/Bangkok). Phạm vi: source tree, authority/evidence trong roadmap/registers và một truy vấn read-only tới Learning development DB. Không gọi API, không sửa dữ liệu. Human usefulness, learning/interview effectiveness, reviewer workload/SLA/WTP/rights acceptance: **HUMAN VALIDATION PENDING**, không phải technical blocker.

**PO clarification:** báo cáo giữ current-state evidence; đích thiết kế hiện hành là [Knowledge Foundation Blueprint](KNOWLEDGE-FOUNDATION-BLUEPRINT.md), ưu tiên mô hình lý tưởng và được đề xuất hợp nhất/loại bỏ schema cũ. Các compatibility/milestone suggestions bên dưới được viết trước clarification, không là yêu cầu giải quyết migration hoặc tiếp tục M-stage trong task này.

## Kết luận

Có nền để thực hiện knowledge-first mà không thêm service: Course sở hữu content/catalog đã version; Learning sở hữu personal plans, activity, assessment và evidence; Creator content là bổ sung tùy chọn theo exact version và entitlement. Tuy nhiên `Role → Skill → Module → Unit` chưa phải hierarchy/aggregate thống nhất: code có legacy `Skill`/`LearningPath`, versioned `SkillFramework`, PackVersion/Unit và catalog composition. Role/topic phần lớn là metadata, không phải một role authority hoặc occupation coverage contract.

M6 direction/implementation đã authorize và vẫn **IN PROGRESS**. M6-1–5 bounded technical DONE; M6-6 acceptance PARTIAL vì performance gate frozen 50/200-item chưa chạy; M7–M9 chưa mở. Audit này không đóng M6 hoặc authorize stage mới. (Roadmap 2026-10-09 §§1–3; M6 register §§8, 11–13.)

## Provenance và authority

- Current product status/direction: [Master Product Roadmap](../../../docs/roadmap/MASTER-PRODUCT-ROADMAP.md:3), cập nhật 2026-10-09; [M6 register](../next-stage/M6-product-optimization-register.md:127) §§8–13. Direction giữ Course-owned templates/knowledge, Learning-owned editable personal path, Creator Free/Paid optional additions theo exact version/entitlement; không service/AI/rebrand mới (roadmap lines 12–20).
- Historical boundaries: M1 §§4–10, 13, 15–16; M2 §18; M3 §17; M4 §§18–19; M5 §21. Các section lịch sử giữ evidence theo ngày, không thay status/register mới hơn.
- ADRs checked: ADR-006 immutable published CourseVersions + sole publish; ADR-007 exact enrollment/version evidence pins; ADR-008 immutable deterministic assessment; ADR-009 completion/certificate/media lineage; ADR-011 provider/payment trust; ADR-014 deterministic retrieval policy; ADR-015 claim-level knowledge state; ADR-018 AI draft/review boundary. Không cần supersede ADR để hợp nhất taxonomy. Không tìm thấy ADR-017 trong `docs/decisions`; audit không dựa vào rule ADR-017.
- Source observation: working tree ngày 2026-10-09. Register dates below are historical/fresh only as identified by their own entries; không rerun browser acceptance trong lượt này.
- **Fresh DB observation 2026-10-09:** dùng `scripts/lib/development-targets.mjs` để target-guard Learning Neon dev project `purple-silence-92746698`, branch `br-cool-wave-aomwg864`; xác nhận `neondb/public`, `BEGIN READ ONLY`, static aggregate `SELECT`, `ROLLBACK`. Counts: 29 GoalPlans (17 ACTIVE/12 ARCHIVED), 311 LearningJourneyEvents, 33 FoundationPracticeAttempts, 2 active Practical mastery rows, 100 KnowledgeStateProjection, 63 SpacedReviewItems, 4 SpacedReviewAttempts, 20 Enrollments, 8 AssessmentAttempts, 66 PracticalTasks, 3 PracticalSubmissions, 1 PracticalReview. Một GoalPlan có `personalPath`, mode KNOWLEDGE, revision 4; bốn `PERSONAL_PATH_SAVED` events. **Không có INTERVIEW personalPath trong snapshot này.** Đây chứng minh persisted development state hiện tại, không chứng minh journey/UI hoặc human value. Counts có thể thay đổi sau thời điểm đọc.

## Owners, schemas, contracts

| Concern | Owner/source | Contract and finding |
|---|---|---|
| Course and paid learning | Course `Course`/`CourseVersion`; Learning `Enrollment` | Course stable identity + versioned curriculum (`services/course-service/prisma/schema.prisma:68-120,189-250`); Learning pins `courseVersionId` (`services/learning-service/prisma/schema.prisma:64-88`). ADR-006/007: canonical publish only; published version immutable; old enrollment/evidence cannot follow latest. Payment receipt/outbox/provider—not browser return—establishes paid entitlement (ADR-011; M4 §19.1). |
| Skill taxonomy generations | Course `SkillDomain`, `Skill`, `CourseSkill`, `SkillFrameworkVersion`, `SkillDefinition`, `SkillAssociation` | Mutable legacy skills have prerequisite keys and Course mappings (`schema.prisma:467-510`); versioned framework has descriptors/relations/mappings (`:695-795`). These are parallel generations, not proven one canonical tree. Same key/title is not evidence equivalence. |
| Foundation content | Course `GoalLearningPack`, `GoalLearningPackVersion`, `LearningUnit` | Pack has owner and `isFoundation`; version has `targetClaims`, requirements, prerequisites, sources, lifecycle/replacement; Unit stores explanatory body, examples, misconceptions, tradeoffs, practice, sources and freshness (`schema.prisma:848-939`). Admin Foundation endpoints/review/publish are Course-owned (`src/goal-pack/goal-pack.controller.ts:1391-1538,1822-1920`). M4 limits Creator-discovery relation to exact reviewed Foundation version/Unit; contribution remains optional/additional, no claim/mastery authority (M4 §19.0–19.1). |
| Role/Skill templates | Course `PlatformLearningPath` + version | Version stores title/aliases/audience/prerequisites/outcomes/technology keys/coverage/composition/content and review hashes/lifecycle (`schema.prisma:942-992`). M6-2 describes Module as composition over exact PackVersion/Unit refs; path-specific ordering/prereqs do not duplicate Unit body (`M6-2:19-32`). This is template, not learner progression. |
| Learner plans and history | Learning `GoalPlan`, `LearningJourneyEvent`, `FoundationPracticeAttempt` | GoalPlan contains nullable `catalogSelection`, additive `personalPath`, `personalPathRevision`, legacy `pathVersionId`/`packVersionId`, requirement snapshots and policy versions (`services/learning-service/prisma/schema.prisma:558-595`). Shared path DTO has KNOWLEDGE/INTERVIEW modes, exact PackVersion/Unit or Creator CourseVersion/resource refs, command ID and CAS fields (`packages/types/src/personal-learning-path.ts:1-44`). Personal revision is planning state, not published-content or evidence mutation. |
| Assessment, retrieval, knowledge | Learning | Formal assessment is a versioned Learning aggregate (`schema.prisma:148-254`; ADR-008). Retrieval grading is deterministic and attempts snapshot policy/item (ADR-014). `MasteryEvidence` and knowledge projections are distinct (`schema.prisma:747-775,899-928`; `packages/types/src/knowledge-state.ts`). Foundation self-check is explicitly not assessment/mastery (`schema.prisma:617-620`). ADR-015 derives claim state from bounded evidence, not labels, completion or path membership. |
| Creator projects/reviews | Course owns contribution/version/review/publish/lifecycle; Learning owns submission/review evidence; Auth owns identity/eligibility | Learning task/submission snapshots definition/rubric/skill refs; submission idempotency and review versions/supersession exist; mastery writes follow implemented review criteria (`learning-service/prisma/schema.prisma:642-775`; `src/foundation/foundation.controller.ts:1036-1200`). M4 §19 records a bounded technical project → revision → resubmit → approved → exact Q&A flow. It does not prove real reviewer quality/capacity; Admin cannot grade; approval is not job-ready proof.

### Data flow and trust boundaries

```mermaid
flowchart LR
  A[Course: free Foundation Packs and Units] --> B[Course: versioned role/skill templates]
  C[Creator: reviewed exact-version resources] --> D[Learning: access and availability resolution]
  A --> D
  B --> E[Learning: GoalPlan and personal revisions]
  D --> E
  E --> F[Practice, assessment, retrieval]
  F --> G[Learning: evidence and claim projection]
  H[Course: published CourseVersion] --> I[Learning: enrollment pins exact version]
```

Không đọc DB owner khác trong runtime; dùng owner API/internal snapshot qua Kong. Course quyết định content/review/publish, Learning quyết định grading/evidence, Payment quyết định receipt/entitlement, Auth quyết định identity/eligibility. Giữ `ApiResponse<T>`.

## Gaps and reconciliation decisions

1. **Role entity chưa tồn tại.** `roleKey`/audience/topic không phải Auth role (`LEARNER`/`CREATOR`/`ADMIN`), occupation coverage hay hiring promise. Nếu taxonomy cần thiết trong M6, dùng metadata/relations versioned dưới Course owner, stable IDs, lifecycle và explicit mapping; JD tương lai chỉ tạo proposed mappings/uncovered skills với provenance, không khẳng định suitability/mastery.
2. **Module chưa là content aggregate.** Dùng versioned composition trỏ tới exact existing Units; thứ tự/prerequisite có thể path-specific. Không nhân bản body hoặc ép một global order.
3. **Foundation ownership đã có nhưng cần giữ ranh giới.** `isFoundation`/platform owner phân biệt platform content với Creator. Unit vẫn có optional Course provenance fields; M4 discovery có exact relation scope hẹp. Không xóa provenance để đạt Course independence: phải độc lập về ownership, rights, free serving và không phụ thuộc Course entitlement.
4. **Mapping semantics phải rõ.** `conceptKey`, `targetClaims`, `skillKeys`, association hoặc tên giống nhau không chuyển evidence. Mapping revision cần exact source/producer version, explicit relation và review; unmapped/stale phải hiển thị unknown, không auto-credit history.
5. **Personal path đã thay target selection-only.** M6 register §4 row (`M6-product-optimization-register.md:90-104`) nói M6-3 supersede Simplification §5.1 target, nhưng giữ `catalogSelection` schema-v1 compatibility. Source hiện có `personalPath` additive. Không repurpose legacy `LearnerPathSnapshot.pathVersionId`; edit không đổi enrollment, requirements, attempts, mastery, completion/certificate.
6. **Review/Interview là hai experience trên shared knowledge.** Template có thể dùng cùng exact Unit refs; interview prompt/practice có contract riêng. Deterministic retrieval, Learning assessment/evidence authority và Creator optional locked resources giữ độc lập. Label Interview không hứa job readiness.
7. **Creator contribution/project là evidence lane riêng.** Giữ exact version/author/reviewer/attempt/answer, permissions và lifecycle. Synthetic review chỉ là technical evidence; human review/workload/SLA/usefulness/WTP pending. Purchase không tạo mastery.
8. **Không reconcile bằng cách rewrite commerce/history.** Giữ enrollment pins, orders/receipts/outbox, entitlement/revocation, completion/certificates và mismatch lịch sử. M4/M6 checkout/refund confirmation/payout giữ SAFE-OFF/unauthorized theo register; không tuyên bố production settlement.

## Exact supersede and compatibility candidates

| Candidate | Disposition | Basis |
|---|---|---|
| `NEXTEDU-PRODUCT-SIMPLIFICATION-AND-RECONCILIATION-PLAN.md` §5.1 selection-only product target | **Superseded as product target only** bởi M6-3 editable `GoalPlan.personalPath`; giữ nguyên historical record. | M6 register §4 row; M6-3 §§1–3; current M6 implementation status. |
| M6-3 §§2–5 wording “proposal/planned/not run” | **Historical checkpoint only**, current result lấy từ M6 register §8+ và roadmap 2026-10-09 khi bounded work đã được ghi DONE. Không rewrite evidence cũ. | M6 register §§8, 11–13; roadmap current status. |
| Legacy `LearnerPathSnapshot.pathVersionId`, `LearningPathVersion*`, `GoalPlan.catalogSelection` | **Keep compatibility/read/history**; không đổi ID namespace, xóa table/API hay v1 dispatch. | M6-3 §§2,6; M6 register §5; Learning schema. |
| Legacy `Skill`/`CourseSkill` và newer `SkillFrameworkVersion`/`SkillDefinition` | **Coexist until explicit consumers/data reconciliation**; không chọn canonical theo tên và không xóa. | Course schema has both; M6 direction uses versioned template metadata + exact content refs, not migration authorization. |
| `GoalLearningPack`/`LearningUnit` | **Keep as content owner and compatibility surface.** Không thay bằng Role/Skill/Module/Unit body store mới. | M2 O1–O4 v6 closure; M6-2 ownership; schema. |
| CourseVersion, Enrollment, assessment/retrieval/practical evidence, completion/certificate and Payment history | **Keep immutable/history semantics.** Future bridge must be additive, versioned, explicit, owner-resolved. | ADR-006/007/008/009/011/014/015; M4/M6 constraints. |
| Creator contribution and project/review/Q&A history | **Keep separate lane and provenance.** Không merge thành Foundation, formal assessment or human validation. | M4 §19 accepted DEVELOPMENT scope and M6 human-validation boundary. |

## Bounded milestones

1. **Taxonomy compatibility map:** inventory role/topic/skill/module/claim producers/readers, legacy writes, M2 accepted corpus, migrations and owner APIs. Choose canonical identifier and explicit old-key mapping; list collisions/unmapped values without backfill. Exit: ownership matrix, no inferred equivalence/history mutation.
2. **Canonical free content and templates (Course):** keep PackVersion/LearningUnit as body; use PlatformLearningPathVersion as exact ordered composition. Add only missing versioned Role/Skill/Module metadata/relations, stable IDs, provenance/hash/review/lifecycle. Admin uses normal UI/API. Exit: Foundation publish/serving does not require Creator ownership or entitlement; old versions still resolve.
3. **Evidence mapping (Learning):** map claims to exact assessment/retrieval/practical producer definitions through reviewed mapping versions. Keep self-practice separate. Exit: deterministic projection, exact lineage, stale/unmapped behavior and history-preserving correction.
4. **Personal Review/Interview paths:** extend existing GoalPlan CAS/history model; two modes share exact Units where appropriate; interview prompts have explicit evidence contract. Creator resources remain optional and access-checked; no order/grant side effect. Retain 50/200 gate as current M6-6 outstanding criterion.
5. **JD future:** deferred contract only. Untrusted JD may propose mapped/unmapped skills and provenance for user review; no AI/Agent/service or automatic path mutation/mastery in this audit. Separate authorization required if selected later.
6. **Creator and integrated acceptance:** preserve M4 project/review/Q&A permissions and exact lineage. Technical scenarios are allowed; mark synthetic evidence as development. Human validation remains pending. Current M6 closure still requires registered dispositions/performance acceptance and PO closure.

### Technical acceptance for future authorized work

- Source/types/schema/API owner alignment, additive migrations, exact versions and no cross-service DB access.
- Permission, entitlement, lifecycle, stale CAS/retry/unknown response, withdrawn content and outage recovery negatives.
- Same exact Unit used in KNOWLEDGE and INTERVIEW; personal edits preserve prior attempt/evidence hashes and do not alter template hash, Course pin, grade, completion or certificate.
- Deterministic practice/retrieval/assessment mapping; supersession/reprojection; self-check does not become mastery.
- Creator exact-version and revoked-entitlement cases; no order/grant; project/review/Q&A boundary and Admin denial.
- If implemented, normal Web → Kong → owner API/development DB. No production/provider/settlement action. Fixture evidence remains technical only.

## Limitations

This audit inspected source and dated records, plus Learning development aggregate counts. It did not test UI/API journeys, inspect row-level history, review catalog rights/editorial quality or freshly replay historical M2–M6 browser evidence. DB counts are a point-in-time development snapshot, not acceptance. No human or production/provider conclusion is made.
