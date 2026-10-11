> **SUPERSEDED FOR PRODUCT DIRECTION — 2026-10-10, final consolidation.**
> Target model duy nhất ở [Master Plan](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md). Body dưới là contract foundation lịch sử; source xác định behavior hiện tại, Master Plan xác định delta triển khai.

# Roadmap-centric target contract (historical)

Authority: PO direction 2026-10-10 replaces mandatory Role → Skill → Module → Unit in the active learning product. Historical baseline and evidence remain unchanged. This contract implements that direction; no M-stage closure or human validation is implied.

## Model

Canonical display content is authored and reviewed in Vietnamese before development persistence. IDs, code, technical terms and original external-resource title/language/URL metadata remain intact. NexEdu explanations, summaries, group names, relationship guidance and resource support notes are Vietnamese. No frontend translation layer substitutes for editorial processing; old immutable publications remain unchanged.

- `Roadmap`: stable ID, slug, kind `ROLE_BASED | SKILL_BASED`, title, description, local groups, placements, relationships. A skill roadmap is directly discoverable without a Role. No canonical Module layer.
- `RoadmapItem`: stable reusable knowledge identity, scope and NexEdu-authored core content. Examples and review questions are content, not graph nodes. `legacyNodeId` is provenance only, never an implicit resource bridge, prerequisite or mastery equivalence.
- A placement references one canonical item, local group, display order, `REQUIRED | RECOMMENDED | OPTIONAL`, optional alternative group and branch. One item occurs at most once per roadmap. Different roadmaps reference the same body.
- Groups are roadmap-local sections with optional parent group. Alternatives have an explicit group: choose one route, not complete all mutually alternative tools. Branches are named roadmap-local tracks; non-branch foundation is shared. Neither alternatives nor display order imply equal evidence or hard prerequisites.
- Relations reference item IDs inside that roadmap. `PREREQUISITE` points from required background to dependent item, `RECOMMENDED_BEFORE` is advisory, `BRANCH` identifies an explicitly named track. Directed prerequisites and recommended order are validated for cycles independently. Optionality and alternatives belong to placements, not duplicate items.
- `ItemContent` reuses the current coherent scope/coreIdeas/examples/reviewQuestions shape without requiring the old Unit taxonomy or question quota. Core stays free.
- Resource registry is separate: direct FREE learning sources with title/type/language/organization/URL/accessedAt/useBasis, or PREMIUM exact Creator CourseVersion selectors. An item's `resourceIds` provides N:N reuse. Creator does not own canonical items. Premium serving checks existing source lifecycle/visibility; it does not grant entitlement or return private media URLs. Historical mappings remain in the old owner APIs. Active roadmap resources require explicit canonical selectors and reviewed Vietnamese support notes; historical context is never injected into an immutable roadmap publication.

## Ownership, lifecycle and history

Course owns canonical identities and catalog draft. One global catalog revision prevents inconsistent item/structure updates. Admin can edit the whole validated draft through API/UI, independently review the exact revision, and publish an immutable snapshot. Public always reads the last publication. A correction adds a revision; it never modifies a previous publication or learner pin. Archived/removed draft IDs remain historically resolvable via snapshot; no destructive cleanup.

Learning owns `(userId, catalogRevision, itemId)` self-reported `NOT_STARTED | LEARNING | REVIEWED | COMPLETED` and `(userId, catalogRevision, roadmapId)` cursor. An Item reused across roadmaps shares progress within that revision. Progress is never mastery, grading, enrollment, certificate or entitlement. Course snapshots are fetched through InternalGuard owner API; no cross-service database access. Writes check revision/item/roadmap membership and ownership. Revision adoption is explicit, with no silent mastery/progress conversion from legacy paths.

## Sequence and acceptance plan

1. Read all requested baseline and live roadmap.sh research; record actual observations separately from NexEdu design.
2. Finalize this contract and explicit old-data dispositions.
3. Build and validate a bounded corpus and relationship coverage with primary-source verification. Reuse one body per item, avoid micro-API nodes.
4. Implement shared validation, additive Course catalog/API/publications, Learning progress/cursor, owner-safe resource resolution. Test invalid refs/cycles, stale edit/review/publish, private source eligibility, unauthorized writes and progress isolation.
5. Apply only additive migrations to verified existing development targets; import/review/publish exact corpus through owner commands. Compare historical fingerprints before/after.
6. Minimal NexEdu UI: Home → Role-based/Skill-based → Backend/Java → Item → Core/Free/Premium → progress → return/continue; Admin catalog operations. Preserve current visual tokens/components; no redesign/polish.
7. Real Web/Kong/API/Neon verification and Playwright MCP, independent subagent review, fix confirmed findings, clean bounded fixtures.

Ready for PO UAT only after all technical acceptance criteria in the PO prompt are demonstrated. Human usefulness/learning effectiveness remains `HUMAN VALIDATION PENDING`. AI Agent/JD/CV/interview/recommendation AI/new service/graph DB/security or performance projects remain outside scope.
