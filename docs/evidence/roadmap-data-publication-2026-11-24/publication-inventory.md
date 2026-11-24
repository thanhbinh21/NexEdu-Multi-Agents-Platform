# Roadmap/Skill publication inventory — 2026-11-24

## Development Owner readback

| State | Roadmaps | Items | Sources | Resources | Item-resource mappings | SUPPORTED | PREVIEW | DRAFT | Public |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Before, revision 53 | 70 | 142 | 486 | 221 | 296 | 1 | 60 | 9 | 61 |
| After, revision 54 PUBLISHED | 70 | 142 | 491 | 232 | 306 | 6 | 60 | 4 | 66 |

Catalog shape is 25 Role and 45 Skill roadmaps. PREVIEW is public; no DRAFT appears in the public projection.

## SUPPORTED — coverage evidence

| Roadmap | Requirements accepted | Outcomes accepted |
|---|---:|---:|
| `backend` | 12/12 | 63/63 |
| `backend.java` offered branch | 41/41 | 104/104 |
| `git-github` | 9/9 | 11/11 |
| `java` | 11/11 | 13/13 |
| `networking` | 9/9 | 20/20 |
| `spring-boot` | 7/7 | 12/12 |
| `sql` | 11/11 | 16/16 |

Every listed scope has zero partial outcomes. SQL remains SUPPORTED and its public route and Item Reader were read back successfully.

## PREVIEW — all 60 published public routes

`ai-ml-engineer`, `android-developer`, `angular`, `ansible`, `apache-kafka`, `apache-spark`, `api-designer`, `aspnet-core`, `aws`, `bash`, `bi-analyst`, `cicd`, `cloud-engineer`, `cpp`, `csharp`, `css`, `data-analyst`, `data-engineer`, `data-warehousing`, `database-administrator`, `deep-learning-pytorch`, `devops`, `devsecops`, `django`, `docker`, `fastapi`, `frontend`, `full-stack`, `golang`, `graphql`, `html`, `ios-developer`, `javascript`, `kubernetes`, `linux`, `machine-learning`, `microservices`, `mlops-engineer`, `mobile-developer`, `mongodb`, `mysql`, `nestjs`, `network-engineer`, `nextjs`, `nodejs`, `postgresql`, `python`, `qa`, `rag-systems`, `react`, `redis`, `rust`, `security-engineer`, `sre-engineer`, `system-architect`, `system-design`, `tailwind`, `terraform`, `typescript`, `vue`.

## DRAFT — four private in-progress routes

`ai-red-teaming`, `blockchain-developer`, `embedded-systems`, `game-developer`.

## Canonical data and apply evidence

- Content-only SHA-256: `28a91a89238ccefc7f0753a0b5e1ae82e372f0e8c8a2c388f580a57d01bc4469`.
- Final corpus: 70 Roadmaps, 142 Items, 440 Core Ideas, 216 Examples, 756 Review Questions, 491 Sources, 232 Resources, 306 mappings.
- Compared with Git `HEAD`, 12 Item records changed; Core Ideas 439→440, Examples 215→216, Review Questions 750→756. Item count remained 142. This is a source-corpus comparison; no historical item-level export of revision 53 was retained.
- The existing Owner workflow applied the exact reviewed hash using revision CAS, a separate `knowledge-reviewer@nexedu.test` review identity, then Admin publish. Final Owner readback is revision 54 PUBLISHED. Importer `--check-published` confirms the draft and published projection against the canonical hash. The current importer does not print receipt IDs, so this handoff records the workflow and readback evidence without inventing IDs.
- `pnpm data:verify`, importer validation and focused catalog/UI tests passed. Public readback: 66 catalog entries; SQL SUPPORTED with 7 Items; SQL Item Reader with 5 Review Questions and 4 resources; C++ Item Reader returned both stable resource links.
- Resource destinations: 231/232 reachable. Existing `src.official.cpp` remains HTTP 403/PENDING; original URL and mapping were preserved while accessible C++ Core Guidelines and explicitly caveated WG21 working draft sources are available.
- The approved target 21 SUPPORTED / 45–49 PREVIEW / fewer than 5 DRAFT is **not met**: actual is 6 / 60 / 4. The other candidates remain PREVIEW because the full support gates were not satisfied. No status was promoted to satisfy the numerical target.

## Browser evidence

- [Public catalog screenshot](catalog.png)
- [SQL roadmap screenshot](sql-roadmap.png)
- [SQL Item Reader screenshot](sql-item-reader.png)

Guest browser readback rendered all three routes; catalog text had no PREVIEW status label. Development only; no production deployment or learner-data mutation.
