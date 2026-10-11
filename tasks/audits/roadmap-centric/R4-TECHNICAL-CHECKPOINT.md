# R4 — Technical checkpoint

Ngày: 2026-10-11. Authority: [Master Product Plan](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md) và [R4 Implementation Plan](R4-IMPLEMENTATION-PLAN.md).

**R4 CLOSED — MY ROADMAP TECHNICAL PASS (2026-10-11). R5 chưa mở.** Đây là development evidence, không human validation, production rollout hoặc phục hồi lịch sử đầy đủ.

**Authorization bổ sung:** người dùng cho phép Agent R4 chuyển riêng Course development sang một PostgreSQL Docker local chính với persistent volume, không cần project Neon mới; authorize closure khi technical gates thực sự đạt. Năm owner Neon giữ nguyên. Đưa Course V1/V2 ra khỏi active runtime nhưng giữ recovery credentials/nguồn backup; canonical recovery được authorize, lịch sử chỉ khôi phục từ dữ liệu thật. Cutover và R4 technical acceptance hoàn tất; mục prerequisites cho project Neon phía dưới là phương án trước authorization này, không còn next action.

## Latest acceptance checkpoint — 2026-10-11

Course cutover, canonical recovery, migrations, backend integration, final production browser regression và post-test preservation/cleanup đã kiểm chứng. Các mục dưới phần **Historical implementation-start checkpoint** ghi diễn biến trước, không phải current gate status.

| Package | Current evidence | Verdict |
|---|---|---|
| WP01 | Typed refs/IDs, validation/bounds/summary/next/warnings; shared21 tests PASS | PASS |
| WP02 | Additive Learning migration; blank/clone/list/detail/privacy/all roles/receipts/concurrent replay real PASS; fixtures cleaned | PASS |
| WP03 | Real two-session CAS, invalid rollback, archive/progress/structure races, scoped parser PASS | PASS |
| WP04 | Shared canonical status/private context; template/personal first-write contention and winning receipt PASS | PASS |
| WP05 | Same-origin/expected-actor/no-store BFF; ACK-loss exact-command replay; production A→B→A actor isolation/exact pending-create recovery | PASS |
| WP06 | Editor/graph/list/reader/Continue/clone/cross-template/private/groups/relations/branch; 50/200 Axe and final production regression | PASS |
| WP07 | Owned explicit preview/cancel/mapping/coalescing/optional exact history links; source fingerprints unchanged; corrected browser rerun PASS | PASS |
| WP08 | Backend/cache/Web independent source review approved; runtime/cache/outage/races/regression/final preservation verified; final evidence review PASS | PASS |

Fresh verification:

- Shared3 files plus target tooling: **4 files/35 PASS**. Course **4 files/29 PASS**; Learning **7 files/42 PASS**; Web personal/BFF/learner/discovery **7 files/26 PASS**. Owner TypeScript, Web TypeScript/targeted ESLint and final Web build all exit0. Build records admin cookies route as dynamic; no deployment.
- Architecture/seed/tooling full suite before final setup guard: **30 files/122 PASS**. After guard: **30 files/122 PASS/1 SKIPPED**; listener fixture excluded while normal Auth owns3001. Earlier full listener test passed; sandbox EACCES attempts are recorded failures, not database defects.
- `RUN_SERVICE_SMOKE=true` full gateway suite **12/12 PASS**; six health/ready200. `R4_RUNTIME_TEST=true` latest personal runtime **8/8 PASS**, verbose exit0; combined R4/R3 integration **2 files/12 PASS**. R1 selected canonical read/auth/shared progress3PASS; editorial mutation/reset deliberately excluded.
- `E2E_SKIP_SEED=true`, retries0, final production build: maintained R1–R3 `roadmap-learner.spec.ts roadmap-experience.spec.ts roadmap-centric.spec.ts --grep-invert 'Admin form retains'`: **16/16 PASS**, exit0. Catalog crawl pacing respects unchanged Kong100/min; hydration wait fixes the drawer test race.
- R4 final production browser: all **9 main personal-roadmap.spec.ts cases PASS**, including A→B→A exact pending-create recovery/privacy, ACK loss/replay, clone/picker, private stable IDs/edit/reorder/Undo, progress/archive/restore, CAS reapply,409+failed refresh intent, Continue and50/200 Axe. Aggregate main+composer+legacy attempt exited1 with9PASS/2FAIL from old composer/legacy selectors. Corrected `personal-roadmap-composer.spec.ts personal-roadmap-legacy.spec.ts --retries=0` rerun: **2/2 PASS**, exit0. Thus11 distinct R4 scenarios passed across split runs; no single full11-case exit0 claim.

| Size | Document bytes | Save ms | Detail ms | Item ms | Progress ms | Browser graph render ms |
|---|---:|---:|---:|---:|---:|---:|
| 50 | 16,767 | 727 | 455 | 138 | 968 | 1,495 |
| 200 | 66,767 | 2,209 | 547 | 154 | 1,027 | 2,640 |

These are single bounded development observations, not R7/SLA; graph measurements use final production Web build (earlier dev observations3969/6124ms). No truncation; zero serious/critical Axe in maintained size journeys at390/1440. MCP verified private stable-ID save, keyboard graph Item,390/1440/200% zoom/no overflow/reduced motion/no personal storage keys; exact fixture cleaned. Existing theme is light-only by globals.css; no dark-mode capability invented.

Real Redis + PostgreSQL:12 concurrent cold reads→published body1, TTL299; new service instance warm Redis body0 with fresh metadata each read, internal139 Items. Invalidated only exact canonical cache key. Actual Course DB outage: canonical status503/new canonical ref503/Item503; private-context200; clone command receipt replay200. Existing DB restarted in finally, exact task fixture cleaned.

Normal owners now use existing compiled `start` with Kafka/outboxes/Redis; Web uses completed build. Watch rebuilds previously caused temporary502. One isolated Learning plan GET502 at10:00:18Z during transport-loss/conflict testing had no process restart, concurrent same-plan progress200; not reproduced by3 authenticated reads after cleanup404 or30 reused-socket health probes around5s/6s all200. Keepalive/cancellation remains unproven; no speculative configuration change or root-cause-fixed claim. Expected Prisma40001 race logs map409, not process failure.

Production regression first run13PASS/3FAIL: catalog crawl exceeded Kong100/min (trace429), next page could not load; one drawer click raced hydration. Final corrected production regression16/16PASS. Heavy Item/personal RSC prefetch disabled to reduce real query traffic without altering design/navigation.

Lifecycle final audit found `setup` chained full seed: safety test RED, removed automatic seed, GREEN1PASS/9SKIPPED. Daily startup, bootstrap, setup and E2E never seed/reset/import canonical data; explicit manual tools remain. Canonical incremental edits use draft→review→publish. Rollback keeps additive personal rows/receipts/shared progress, hides entry/routes; no destructive down migration.

Independent reviewer approved final actor isolation, per-actor memory exact pending-create,409 intent refresh/reapply, archive retry, reader preservation and busy-through-refresh. Unknown command/draft recovery uses provider memory with reload warning as planned; full crash/reload persistence is not claimed, no private browser storage introduced.

Independent local recovery archive: ignored `tmp/r4-development/recovery/course-local-after-cutover.dump`,743,553 bytes,SHA256 `e3f834745d61dc885d8ae6e449c774bef45f7500709daaf2dc00cca76db12c1e`; pg_restore list validated410 TOC entries. This backs up local schema/canonical state, not unavailable historical Course data. Normalized Course/version tables0; canonical resides in catalog JSONB. Exact failed clone fixture `add8f987-371b-4287-948e-7382e1cc9c5d` matched task title and cleaned.

Final preservation: independent `learning-final.json`, `payment-final.json`, `media-final.json` compared with task-start `*-before.json`: Learning19 historical tables, Payment13/13 and Media2/2 unchanged. Expected Learning changes: additive migration ledger38→39; roadmap progress-state revisions and cursor revision/timestamps from bounded owner writes/semantic restore (counts1/4 unchanged). Item progress count0 unchanged; personal_roadmaps0, personal_roadmap_commands0; Auth remaining R4 scenario users0. Do not claim every Learning hash unchanged. Legacy fixture empty review-attempt assertion proves no new conversion; historical preservation is backed by these19-table fingerprints.

Final `pnpm.cmd exec tsx scripts/roadmap-centric/import.ts --check-published` exit0 after regression: exact70 Roadmaps/139 Items/366 placements/248 relations/213 resources/284 sources/287 item-resource mappings; canonical SHA256 `872cf2bbca22a1c805a8e3fb4c79faf4571f21bdf880407a888a1b75916611a0`. Public visibility remains20 PREVIEW Roadmaps/78 Items. Final read-only Docker SQL:42 completed migrations; catalog revision1/PUBLISHED; `published_at::text = 2026-10-11 09:15:51.35`; `md5(coalesce(draft_dataset::text, '') || coalesce(published_dataset::text, '')) = 5903b58d9a95e1dd6ab5f143613ca219`, same as before two restarts/outage. A prior separator-based MD5 and Node timestamp timezone representation are different calculations, not evidence of changed canonical data.

Historical Course/CourseVersion/SectionVersion/LessonVersion recovery remains incomplete: V1/V2 returned53000 before export and no valid historical backup was found. Existing references in other owners remain unchanged; purchased historical delivery is not claimed restored. Recovery credentials retained outside active ENV; no Neon project deleted. This limits historical delivery/R5 assessment, not the verified free R4 technical flows. HUMAN VALIDATION PENDING; R5 remains PLANNED/unopened.

Final independent reviewer `/root/review_contract_cache` re-read this latest evidence section against Master Plan R4: technical acceptance PASS, no material remaining gap. Source review and evidence review are distinct; reviewer performed no new runtime tests/mutations. Closure follows the user's explicit conditional authorization. No commit, merge, deploy or R5 implementation.

## Historical implementation-start checkpoint

| Package | Source hiện có | Acceptance còn lại |
|---|---|---|
| WP01 | Typed personal model, stable refs/placement IDs, structural validation, summary/warnings | Kiểm tra source tổng thể sau tích hợp |
| WP02 | Learning-owned additive schema/migration; blank/clone/list/detail; actor-owned command receipts | Migration chưa apply; real create/idempotency/privacy/visibility |
| WP03 | CAS save/archive/restore; retained refs/origins; scoped body limit | Real two-session CAS, lifecycle races, parser runtime |
| WP04 | Shared canonical status, private/context state; separate revision domains; atomic receipt | First-write/global conflict/membership races, snapshot consistency |
| WP05 | BFF và actor-bound draft/retry/recovery implementation đang tích hợp | Web final checks; real BFF/Kong và account-swap/recovery |
| WP06 | Composer/reader/Item/Continue UI đang tích hợp, giữ visual baseline | Real persistence, graph/sections, 50/200 browser, keyboard/focus/Axe/responsive |
| WP07 | Owned legacy preview, explicit mappings, optional exact historical links | Real import/source fingerprint preservation/cancel/replay |
| WP08 | Opt-in integration suite, independent backend/cache review | Integrated runtime/E2E/concurrency/accessibility/regression; final independent review |

Migration `20261011145000_personal_roadmaps` chỉ thêm Learning tables; không đổi/xóa historical table. Prisma client generation và migration deploy đã chạy thành công trên verified Learning development target.

## Evidence đã kiểm chứng

- Shared tests: `pnpm.cmd exec vitest run packages/types/test/personal-roadmap.test.ts packages/types/test/roadmap.test.ts packages/types/test/roadmap-return-intent.test.ts --exclude '**/tmp/**'`: exit 0, 3 files / 21 tests.
- Course: từ `services/course-service`, `pnpm.cmd exec vitest run test/roadmap test/knowledge/resource-mapping.service.test.ts`: exit 0, 4 files / 28 tests ở lần kiểm tra mới nhất.
- Architecture/seed/tooling trước checkpoint: 29 files / 117 tests PASS; không chứng minh fresh R1–R3 runtime regression.
- Learning: từ `services/learning-service`, `pnpm.cmd exec vitest run test/roadmap`: exit 0, 7 files / 39 tests sau progress projection/client checks; `pnpm.cmd exec tsc --noEmit`: final rerun exit 0. Direct dependency Express 5.2.1 được khai báo và offline lockfile install đã chạy.
- Course bổ sung regression cache namespace pooled/direct/new target và publish invalidation: `pnpm.cmd exec vitest run test/roadmap/roadmap.service.test.ts`: exit 0, 10 tests. Redis thật chưa acceptance.
- Web checks tiếp tục được cập nhật sau integration; agent report không thay thế final verification.
- Web regression learner-state/api-client: 2 files / 9 tests, exit0; BFF policy/stream-byte/expected-actor tests3/3 và changed-file ESLint exit0.
- Canonical importer validation-only `pnpm.cmd exec tsx scripts/roadmap-centric/import.ts`: exit0 (sandbox Node userInfo bị ENOMEM; lệnh được phép chạy ngoài sandbox, không DB writes). Canonical hash `872cf2bbca22a1c805a8e3fb4c79faf4571f21bdf880407a888a1b75916611a0`;70 roadmaps (25role/45skill),139 items,366 placements,248 relations,213 resources,284 sources. Raw corpus file SHA256 `c475e6e0e6ca830b4c2d0c67f175e681f9ca864bcece20b8029bfebbb7bd81e7`; hai hash khác purpose, không thay thế nhau.
- Opt-in R4 runtime suite khi không bật flag: 8 tests SKIPPED, **không PASS**. Bổ sung isolated actor first-write template/personal race, structure/archive/membership rollback và exact legacy source hash preservation; chưa thực thi trên DB.
- Web normal development runtime tại `localhost:3000`: Playwright MCP mở `/my-roadmaps`, guest thấy lời nhắc đăng nhập và navbar return intent `/login?returnTo=%2Fmy-roadmaps`. Đây chỉ là guest/browser smoke; chưa chứng minh CRUD hoặc accessibility gate.
- Independent backend/cache review không phát hiện material contract/cache race còn lại; thiếu direct dependency `express` đã được sửa sau review. Web review tìm thấy plan-switch draft/actor scope, group ordering, orphan choice và unknown-response retry defects; đang sửa, chưa final acceptance.
- Normal Learning startup đã connect DB, chạy outbox/Kafka/DLQ và listen3006 với quyền development; sandbox startup trước đó lỗi EACCES nên không tính runtime failure của DB. HTTP guest401, malformed JSON400, body540KB413 được kiểm tra; service dừng sau smoke. KafkaJS `CreateTopics` log xuất hiện khi toàn bộ topics đã có, normalize thành false; read-only metadata xác nhận16 platform topics có healthy leader/replica/ISR, consumers join/running. `TimeoutNegativeWarning` tái hiện trong KafkaJS2.2.4 metadata read vì `throttledUntil=0 - Date.now()`; Node clamp1ms, không thấy consumer failure. Không đổi Kafka library hoặc disable worker để claim normal PASS.
- Real Web BFF requests: missing/wrong Origin và cross-site trả403; JSON body525KB trả413; đều envelope numeric code/null data và `Cache-Control: no-store, private`. Browser guest JSON trả401, wrong Content-Type trả400. Browser tự kiểm soát Origin nên negative Origin checks chạy bằng Node fetch tới BFF thật, không coi attempted browser header override là403 evidence.
- Playwright MCP `/my-roadmaps/new` tại390×844: `scrollWidth=390`, auth return intent đúng, không thấy personal/roadmap keys trong local/session storage. Chưa phải authenticated flow hoặc Axe gate.

## Course quota và Network Transfer

Read-only connect V2 `ep-quiet-smoke-b3mectpw` và V1 recovery `ep-nameless-star-a1z0mm2l` đều lỗi PostgreSQL `53000` trước query. V2 Network Transfer **8,56 GB** do người dùng xác nhận; không phải đo lại từ provider API. Không có Neon account/API metrics trong config đã kiểm tra, nên chưa xác định quota/headroom V1 hoặc tỷ lệ từng query trong tổng transfer.

Auth, Learning, Payment, Media, Notification connect read-only thành công. Availability không chứng minh còn quota. `scripts/course-network-audit.mjs` dùng owner-pinned targets, read-only transaction, bounded counts/DB-side aggregate hashes và sanitized errors; không tải historical bodies ra client. Không so sánh hash khác thuật toán với checkpoint cũ.

Nguồn khuếch đại source đã xác định: Course roadmap snapshot trước đây trả full draft và published mỗi lần đọc. Compact corpus khoảng 1.452.507 bytes; hai copies tối thiểu khoảng 2.905.014 bytes/request. Khoảng 2.947 reads có thể đạt 8,56 GB; đây là estimate, **không phải attribution chính xác**.

Tối ưu đã thực hiện:

- Snapshot đọc metadata nhỏ trước; published body dùng existing Redis cache-aside TTL 300s, memory cache và coalesced loads. Key tách DB target/schema và publication fingerprint. Fresh metadata probe giữ consistency; DB outage không dùng stale fallback. Local publish invalidates previous key.
- Premium resource mapping chỉ select identity/serving/ownership metadata cần thiết, tránh lesson/content bodies.
- Personal list chỉ select metadata, không tải document/learningState cho collection.
- Canonical progress queries chỉ select rows thuộc Item IDs của requested roadmap hoặc union current visible catalog cho history; removed Item progress vẫn giữ trong DB. Không reset hoặc xóa shared status.
- Course development `TECH_RADAR_ENABLED=false`; transcript worker/auto STT đã disabled trong config. Không vô hiệu payment-critical/learning outbox.
- Migration SQL nhỏ không cho thấy bằng chứng runaway transfer; quota attribution vẫn cần Neon usage breakdown theo thời gian/endpoint và request/query counts.

## Safe recovery prerequisites trước Docker authorization (historical)

Chưa tìm thấy database dump/backup trong workspace. Canonical corpus bảo toàn stable Roadmap/Item IDs nhưng **không phải full historical Course backup**. V1 historical Course/CourseVersion/LessonVersion chưa được recovery đầy đủ theo `docs/development/ENV-DATABASE-AUDIT.md`; references trong Learning/Payment/Media không cho phép suy ra hoặc tạo lại lịch sử.

Khi project mới sẵn sàng, đặt local development values tại `services/course-service/.env`: pooled `DATABASE_URL`, direct `DIRECT_URL`, `NEON_PROJECT_ID`, `NEON_BRANCH_ID`. Không gửi secrets qua chat/tài liệu. Cần thêm nguồn đọc/export thật từ V1/V2 hoặc backup đã xác minh; project trống chưa đủ.

Trình tự chuyển được authorize nhưng chưa thực hiện:

1. Xác minh target mới đúng development project/branch/endpoint và old targets được giữ nguyên. Kiểm tra dump manifest/schema/migration ledger/record hashes, exact IDs và FK dependencies.
2. Export/recover dữ liệu thật từ V1/V2 theo provenance; không overwrite conflict âm thầm và không lấy canonical corpus làm historical substitute. Đối chiếu immutable version IDs với enrollment, payment, certificate và media references qua từng owner.
3. Restore vào target mới, apply pending additive migrations phù hợp ledger, kiểm tra exact IDs/counts/hashes/FKs. Nếu thiếu historical source, ghi partial recovery và giữ blocker tương ứng.
4. Chỉ khi dữ liệu được xác minh mới cập nhật pin Course trong `scripts/lib/development-targets.mjs` và ENV/runtime. Restart normal Course service; giữ năm owner targets khác.
5. Kiểm tra cache namespace/invalidation, bounded workload/usage, full R4 gates và R1–R3 regression. Không xóa V1/V2, revoke credentials, reset hoặc seed lịch sử thay thế.

## Fresh Docker/runtime checkpoint (2026-10-11)

- Course active target duy nhất: PostgreSQL16 Docker `127.0.0.1:5433/course_db`, public schema, volume `olms-microservices_postgres-course-data`. Volume đã xác minh trống trước deploy; 42 Course migrations applied, status up to date.
- Explicit canonical draft import → independent development account Review → Publish → `--check-published` đã chạy. Direct read-only draft/published hash đều `872cf2bbca22a1c805a8e3fb4c79faf4571f21bdf880407a888a1b75916611a0`, exact canonical counts/IDs từ corpus. Đây là canonical recovery, không historical Course recovery.
- Active Course ENV/resolver dùng local; năm owner Neon giữ nguyên. V1/V2 credentials giữ trong ignored recovery files ngoài active runtime. Không xóa project/credential cũ.
- Learning additive migration applied exit0. Có38 checked-in migrations; database ledger có39 rows gồm historical record, không đồng nhất hai counts.
- Architecture/seed/tooling fresh suite:30 files/121 tests PASS exit0 trước lần chỉnh target-log/Compose wait cuối; focused development-target tests14PASS sau chỉnh. Startup ownership fixture dùng port3001 xung đột với Auth đang chạy, cần kiểm tra lại khi dừng runtime có kiểm soát.
- R4 real integration với `R4_RUNTIME_TEST=true`:8/8 PASS exit0 sau sửa clone ID-domain/dense order và Prisma raw-query SQLSTATE40001/40P01 thành409. First run5FAIL/3PASS là failed evidence.
- R1–R3/gateway targeted integration:3 files,12PASS/8SKIPPED exit0; excluded canonical editorial mutation/reset scenarios.
- Learning freshness: bỏ60s TTL snapshot/item cache tại authorization boundary; chỉ coalesce request đang chạy. Course giữ fresh metadata + Redis/memory published-body cache. Learning7files/42tests và tsc PASS sau sửa.
- Browser latest6-case suite chưa PASS toàn bộ:4PASS/2FAIL do Kong502 upstream prematurely closed connection tại POST create. Previous run phát hiện StrictMode activeRef, reader locator và graph status contrast; đã sửa,50-node mobile/desktop Axe PASS.200-node và full final rerun còn lại.
- Authenticated Playwright MCP: private editor save revision2 giữ stable private UUID, keyboard Enter mở Item,390/1440 và200% zoom không horizontal overflow, không personal/roadmap keys trong local/session storage. Fixture exact-ID đã cleanup. Đây là technical evidence.
- Independent review tìm thấy progress409 refresh/reapply, reader retry error clearing, editor archive exact-key retry/read ordering và create actor-cache clearing; đang sửa, chưa final disposition.
- Bounded after fingerprints: Payment13/13 và Media2/2 tables giống baseline; Learning19 historical tables giống baseline. R3 progress revisions/cursor timestamps đổi do owner writes/restore; Items count trở về0. Cần final recapture sau tất cả browser tests.
- Runtime502 đang điều tra;3 bounded idle6.5s probes đều201, chưa chứng minh keepalive là root cause. Learning listener từng biến mất/phục hồi khi watch; cần captured normal runtime logs trước claim stability.

R4 vẫn IN PROGRESS; chưa MY ROADMAP TECHNICAL PASS. Không commit, merge, deploy hoặc mở R5. HUMAN VALIDATION PENDING cho usefulness/effectiveness/capacity/WTP; không chặn technical work độc lập.
