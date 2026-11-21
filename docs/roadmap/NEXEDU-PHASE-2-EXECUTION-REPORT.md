# NexEdu · Phase 2 Execution Report

**Development · 2026-11-21**

**`PHASE 2 CLOSED — FUNCTIONAL DEVELOPMENT MVP`.** Companion LIVE comparison/follow-up, Operator clarification/preview/edit/reload và exact Owner CREATE đã được xác minh trên Development. Quyết định `STOP OPTIMIZATION — ACCEPT CURRENT MVP PERFORMANCE` vẫn áp dụng cho F6. [Checkpoint nghiệm thu chức năng](#agent-1-functional-acceptance-checkpoint--2026-11-21)

Phase 2 tập trung vào chất lượng một Skill, độ tin cậy của Agent 1 và bằng chứng còn thiếu của G1–G3. [Plan và checkpoints](../superpowers/plans/2026-11-21-nexedu-phase-2-detailed-implementation-plan.md) · [Strategy](NEXEDU-POST-AGENT-1-STRATEGY.md)

| WP | Disposition | Handoff |
|---|---|---|
| WP0 · Baseline & Authorization | **DONE** | Source, snapshot, target guards và authority đã đối chiếu. |
| WP1 · SQL Catalog | **DONE** | Historical CP0 snapshot; superseded by the final completion checkpoint below (revision 53 SUPPORTED and verified). |
| WP2 · Cross-Roadmap | **DONE** | Pairing và regressions được kiểm trong Development. Provider acceptance theo WP3. |
| WP3 · 503 và latency | **PARTIAL** | 503/fallback safety và timing đã triển khai. Matched performance delta và LIVE còn mở. |
| WP4 · Foundation | **PARTIAL** | Một số boundary Kafka/Redis/ingress đã kiểm. G1/G3 PARTIAL, G2 NOT ACCEPTED. |
| WP5 · Agent 2 | **NOT TRIGGERED** | Pilot SQL không để lại repeated residual đủ mở feasibility. |
| WP6 · Review & Handoff | **DONE** | Historical CP0 snapshot; final independent review and reruns are recorded in the final completion checkpoint below. |

## CP0 · Baseline và quyền

- Branch `binhdevk4` tại `a4f2b4d89ccaf44d3b6a7b85e991feeb0a135107`, khớp remote branch. Cây tracked tại HEAD khớp `main` tại `ccc769d93a0e3e055cc6e435e863e8f0919a865f`. Baseline working tree có 16 file modified, 2 session files đã xóa và 4 path untracked. Phase 1 benchmark 24 ca giữ nguyên. SHA-256 của fixture là `63279a4b6dd5548df8d4047bdd9e245469f077798226affd4ca7968297171765`, của manifest là `6b04e63b779c0b38bb017300587182c3ca3e5721e6852728866510895d3e8651`.
- Catalog owner read-only qua guard Course Development trên `course_db`. Final acceptance read-only transaction ngày 2026-11-21 xác nhận revision `51 · PUBLISHED`, thời điểm publish `2026-11-20T19:52:37.977Z`. Draft, reviewed và published dataset cùng hash `f947ea312c76db0df184a8c04d04f046302e57ada8bf33d01bd74edb3b6cbf47`. Hash tính bằng canonicalization của owner trên public projection đọc qua Kong là `d021a76ed8311e587ad3d2daf14a51900efe668a24521770b6f77db286ed0fa7`. SQL là `PREVIEW` ở cả draft và published, cùng 7 stable Item IDs. Public detail trả HTTP 200 với 7 Items. Timestamp đã lưu trong CP0 trước đó chênh 7 giờ so với readback owner hiện tại; nguyên nhân của chênh lệch chưa được xác minh.
- Runtime dùng checkout hiện tại, existing Compose Kafka/Kong/Course, Web và owner services. `assert-development-env --connect` xác nhận 7 target Development ở chế độ read-only. AI profile `SAFE_OFF`. PO phê duyệt Development implementation và fixture verification. Exact shared Catalog publish/restore, fresh finite LIVE, Native Owner Apply, security/credentials và G3 shared operations có approval riêng.
- Kế thừa [Phase 1 execution report](NEXEDU-PHASE-1-EXECUTION-REPORT.md). Denominator chuẩn là 7/12 Research quyết định grounded, R12 abstention và bốn Research UNKNOWN. Arm B v2 đã đóng allowance.

### Ranh giới runtime đã quan sát

Web/BFF → Kong → Learning → AI API ở `SAFE_OFF` trả HTTP 200 và envelope `ApiResponse<T>` cho capabilities của Student, `enabled: false`, `Cache-Control: private`. Cùng route cho guest trả HTTP 401. Signed AI → Course owner read trả fingerprint public `d021a76e…`. Search tiếng Việt và tiếng Anh quan sát được đúng `roadmap.sql` và `roadmap.postgresql`. Hai detail trả 7 và 3 Items, stable IDs và cùng fingerprint. Đây là evidence thật cho quyền đọc/catalog projection, với kết quả inference ở checkpoint riêng.

## CP1 · Catalog SQL

Candidate `roadmap.sql` giữ nguyên 7 Item IDs và 11 scope outcome IDs. Nội dung tiếng Việt nêu rõ quan hệ giữa data modeling, query cơ bản và các phần schema, giao dịch, tối ưu, truy vấn an toàn. Thêm prerequisite từ SQL tới schema evolution và parameterization, cùng liên kết học sâu tới PostgreSQL. Ví dụ phụ thuộc PostgreSQL dùng nhãn dialect. Ví dụ backfill giải thích placeholder minh họa phải được bind theo cú pháp driver đang dùng. Corpus candidate giữ PREVIEW.

| Coverage trong candidate | Items và cách kiểm |
|---|---|
| Relational model | `data-modeling-fundamentals` bao phủ entity, khóa, cardinality, anomalies và trade-off chuẩn hóa. |
| SELECT, NULL, JOIN, GROUP BY | `sql` bao phủ logic ba giá trị, grain, khóa JOIN và lọc trước/sau aggregation. |
| Subquery, CTE, Window | `sql-advanced-queries` yêu cầu grain trung gian, PARTITION/ORDER/frame. |
| DDL/DML, constraints, migration | `sql-schema-evolution` và `sql-transactions` nêu compatibility, constraint và expand/backfill/contract. |
| Transactions, isolation | `sql-transactions` bao phủ atomicity, COMMIT/ROLLBACK và isolation khi có concurrency. |
| Index và EXPLAIN | `sql-query-plans` bao phủ estimate/actual, read/write cost và workload phù hợp. |
| Binding và identifier allow-list | `sql-safe-queries` phân biệt tham số giá trị và identifier động. |

Canonical manifest có 11 required families, 16 mapped outcomes và 15 FREE/REVIEWED resources trong phạm vi này. Editorial check đối chiếu coverage và dialect với [roadmap.sh SQL](https://roadmap.sh/sql), [PostgreSQL 18 Tutorial](https://www.postgresql.org/docs/18/tutorial.html), [PostgreSQL License](https://www.postgresql.org/about/licence/) và [OWASP SQL Injection Prevention](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html). Dùng liên kết tham khảo cùng nội dung/diễn giải của NexEdu. SQL engine administration và distributed database nằm ngoài scope.

- Playwright maintained R2/R3 **4/4, 0 skipped**, trên Web/Kong/Catalog/Learning Development với `E2E_SKIP_SEED=true`. Bao phủ guest graph/drawer/mobile 390 px, focus/Escape/browser history, login-return và UI progress unavailable synthetic, Frontend required-choice Continue, và SQL reader → Item → lưu tiến độ → Dashboard next Item/saved cursor. SQL kiểm link trực tiếp PostgreSQL JOIN, readback owner và restore các trường trước run bằng CAS. Các locator theo nhãn hiện tại và Frontend fixture theo Item thực được công bố.
- Playwright MCP guest SQL tại desktop 1280px và mobile 390×844 kiểm Item drawer → full Item → quay lại đúng anchor SQL, focus bằng bàn phím, link tài liệu trực tiếp và không tràn ngang. Anonymous progress trả 401 như contract.
- `pnpm data:verify` xác nhận candidate hash `8500374d11ee419a68524df94937794f26e42d1a5d28125e296f71e9bbd99ce6`, 70 roadmaps, 142 Items, 486 sources, 221 resources và 296 mappings. Canonical tests 6/6, Catalog owner service/controller 22/22. Một bản clone SQL đặt SUPPORTED chỉ trong validator đạt structural checks.
- Gate chuyển badge cần approved exact revision, độc lập editor/reviewer và readback cache/projection/Continue trên bản đã publish. Shared revision 51 quan sát được công bố PREVIEW. Exact publish/restore vẫn chờ quyền.

## CP2 · Agent 1 so sánh xuyên Roadmap

- Kết quả search của Course xác lập cặp public duy nhất bằng observed canonical IDs, loại entity và fingerprint. Khi model REFINE chỉ chọn một vế của cặp đã được xác minh, Companion đọc nốt vế còn lại trong cùng bounded group. Hai detail cùng snapshot và citations bám đúng hai vế. Search batch chỉ gộp các query distinct với cùng kind/status/limit và không có cursor. Group không tương thích dừng trước owner read.
- Câu hỏi Item dùng ID hoặc tên được quan sát trong Catalog. Hai Item cần detail evidence ở đúng Roadmap. Output phân biệt Item, prerequisite đã thấy, endpoint còn thiếu và scope conflict có căn cứ. Alias chưa quan sát, trùng tên hay nguồn thiếu có đường làm rõ hoặc abstention. Model narrative cấp roadmap không xuất hiện trên ca Item pair chưa xác minh. Câu hỏi scope/outcome thông thường giữ behavior so sánh Skill, kể cả khi hai Roadmaps dùng chung Item `sql`.
- Prompt 16 KiB có regression cho cả COUNT_TOKENS và GENERATE, giữ hai requested refs và target của cả hai passages sau compaction. Fixture Phase 2 riêng có cặp SQL/PostgreSQL, ca Item và holdout alias Go. Suite thêm ca thiếu một vế kiểu R12. Frozen Phase 1 benchmark giữ nguyên. Historical Arm A chỉ có assertion cho một số case.
- SHA-256 của fixture Phase 2 là `cfd15fea3c770a7a899e7be5af899aef25fe8610aaf283b67adefceb079972cf`. [Fixture Phase 2](../../services/ai-service/test/qualification/fixtures/phase2-cross-roadmap-pair-v1.json)
- Signed-adapter live stack evidence ở CP0 chứng minh Course selection và revision. Kết luận inference của path mới dựa trên fixtures và regression. Full provider-backed comparison với fresh case cohort chờ CP3 grant.

## CP3 · A2 latency, 503 và accounting

### Baseline lịch sử từ Development journal

Đọc owner AI qua `with-development-database --service ai` trong transaction `READ ONLY`. Cửa sổ report Arm B v2 `04:59:41.835Z–05:41:23.052Z` ngày 21-11, Gemini, caller `ai-service`, Companion/Operator. Nối 12 lượt Companion có đủ ba pha của actor benchmark bằng request IDs trong `usageJournal` và owner-resource hash. Cửa sổ chứa các lần chuẩn bị trước bản vá Phase 1. Thiếu ánh xạ chính thức từng case với trace đủ các boundary và browser timing. Bảng dùng nearest-rank, với sample nhỏ và đơn vị ms.

| Boundary từ rows thật | n | p50 | p95 |
|---|---:|---:|---:|
| Companion `acceptedAt → updatedAt`, 3 pha, `COMPLETED` | 8 | 32.744 | 37.424 |
| Companion `acceptedAt → updatedAt`, 3 pha, `UNKNOWN` | 4 | 38.335 | 93.411 |
| DECIDE · COUNT_TOKENS settled | 12 | 1.828 | 2.387 |
| DECIDE · GENERATE settled | 12 | 2.867 | 48.007 |
| REFINE · COUNT_TOKENS settled | 12 | 1.782 | 2.485 |
| REFINE · GENERATE settled | 12 | 3.510 | 7.943 |
| SYNTHESIZE · COUNT_TOKENS settled | 12 | 1.386 | 2.096 |
| SYNTHESIZE · GENERATE settled | 8 | 4.017 | 4.369 |
| SYNTHESIZE · GENERATE unknown | 4 | 5.474 | 9.164 |

Khoảng `created_at → settled_at` của provider attempt gồm thời gian admission/settlement của attempt. `updatedAt` của turn là mốc lưu hiện có. Cả hai khác wall clock browser. Mẫu này xác nhận 53 COUNT_TOKENS settled, 48 GENERATE settled và 5 GENERATE UNKNOWN, với 189.990 input tokens, 5.226 output tokens, 276 µUSD reserved và 150 µUSD observed. Tổng 106 attempts gồm 14 lần trước bản vá và 92 lần chính thức theo report. Chi phí theo case thành công và delta Phase 2 chưa có cohort ghép cặp.

### Thay đổi và bằng chứng

- HTTP 503 có thể xác nhận request vật lý đã gửi trong khi kết quả GENERATE và usage còn UNKNOWN. Companion trước đây có thể ghi `SENT` vào fallback source journal và chặn đường backup đã claim. Projection nội bộ phân biệt hai trạng thái. Companion journal giữ UNKNOWN và reservation khi settle/reconcile/claim, với cả journal legacy INITIAL và READ SYNTHESIZE. Central attempt giữ physical certainty. Fallback regression bao phủ cả `SENT` và `UNKNOWN` của Gemini, ID backup riêng, original reservation còn nguyên, reload và resume chỉ cho backup chưa gửi đã được chứng minh.
- Source fingerprint được xác thực lại qua Course ngay trước khi đánh dấu dispatch backup, trong read cap và deadline gốc. Regression đổi fingerprint sau primary 503 xác nhận zero backup calls và original UNKNOWN. Ca này kiểm tra source guard và backup state bằng fixture; process crash/rebalance có suite WP4 riêng.
- Reuse cooldown 500/503 của Central Provider Manager. Kết quả UNKNOWN của request cũ không tạo dispatch mới khi lookup/replay cùng ID. Web hiển thị lý do an toàn và đường dẫn tới Kho Roadmap cho turn UNKNOWN hoặc UNAVAILABLE.
- Local timing dùng monotonic clock cho primary/backup inference, public READ và public evidence theo pha, chỉ ghi timing, phase, boundary và correlation IDs. Existing admission/dequeue/start/settle và provider journal là nguồn ghép các mốc còn lại. Thiếu bằng chứng đủ để chọn bỏ REFINE nên giữ pipeline hiện hành.
- Phase 2 LIVE `0` calls, `0` tokens, `0` provider spend phát sinh. Delta performance và real-provider acceptance còn mở, fallback giữ mặc định tắt. Phần ledger historical ở trên là chỉ đọc.

## CP4 · G1, G2, G3

| Gate | Evidence lần này | Residual và owner |
|---|---|---|
| **G1 PARTIAL** | Kong ingress và startup source guards 37/37. Health Kong, Auth qua Kong và Auth trực tiếp đều 200 sau restart scoped của Auth. Signed Course public projection, authenticated Companion capabilities và anonymous 401 đã quan sát. | Security owner giữ S1 Redis ACL và S2 Auth/Gateway trust disposition. S3 giữ evidence đã đạt đúng scope và phần credential/intent/replay proof còn mở. Effective deployment/network isolation và full A–G còn yêu cầu qualification. |
| **G2 NOT ACCEPTED** | Database isolation, Kafka contract và deployment contract 22/22. Latest F6 candidate 5+30 run `b26da376-314e-460d-9920-e82adfca75ad` completed with no measured failures, provider calls or cleanup failures. | F1–F5 còn thiếu full topology/observability/outage evidence. All three latest p95 values exceed numeric 120% frozen-baseline limits; WP0 `SAFE_OFF` versus candidate `INFERENCE_READY` profile makes matched comparison unverified. F6 remains NOT ACCEPTED. Historical §13.4 remains provenance; latest evidence and residuals are in the final checkpoint. |
| **G3 TECHNICAL PARTIAL** | G3 dispatch/recovery/transport/worker source suite 136/136. Guarded real DB/Redis/Kafka delivery suite 5/5 gồm concurrent duplicate admission, duplicate và post-result redelivery, stale pre-dispatch lease, foreign due-row isolation và retry publish có giới hạn. Provider là synthetic. Run-owned DB fixtures cleanup và table-hash postcondition đạt. Redis permits 3/3 real. Admin Replay controller 2/2 unit. | J4/J5/J10 cần provider, Operator result/proposal và exact Owner receipt/readback phù hợp. Admin Replay có authenticated runtime proof và scope riêng. J9 cần restore/rebalance/cutover gate đúng worker topology. |

`background-worker.runtime.test.ts` đã thử hai lần qua AI Development DB guard. Lần đầu dừng ở precondition Kafka groups idle khi app stack đang chạy. Sau khi dừng app processes do Phase 2 khởi động, lần hai dừng trước fixture creation vì có 4 hội thoại `ACTIVE` đã hết hạn payload. Final acceptance rerun phát hiện 7 conversation ở trạng thái đó và tái hiện cùng precondition trước fixture creation. Kiểm tra source xác nhận test chỉ gọi `BackgroundJobWorkerService.onModuleInit`, không gọi `CompanionService.onModuleInit` hoặc `cleanupExpired`. Harness bỏ điều kiện cấm toàn bộ expired ACTIVE conversations, giữ kiểm tra không có Operator task/Companion turn đang chạy, Prisma guard chặn ghi vào record ngoài fixture, và hash toàn bộ bảng xác nhận dữ liệu lịch sử không đổi. Rerun real Development DB/Kafka/Redis exit 0, **5/5 assertions passed**, fixture cleanup, Kafka commit và Redis permit checks đạt, outbound/provider calls `0`, bảng giữ nguyên hash baseline. Đây là synthetic-provider worker delivery/recovery evidence, không phải provider, replay hoặc J1–J10 acceptance. Records cũ được giữ nguyên.

G2 §13.9 chỉ là exception cho Development G3. Rollback vận hành giữ SAFE_OFF hoặc dừng/drain runtime đúng owner. J9 chỉ mở khi có restore có fencing và generation/epoch monotonic. Giữ broker offsets, receipts, reservations và original UNKNOWN. [G1 ledger](../superpowers/plans/2026-10-30-nexedu-g1-agent-1-ai-service-master-plan.md) · [G2/G3 ledger](../superpowers/plans/2026-11-11-nexedu-g2-g3-master-implementation-plan.md)

## CP5 · Feasibility của Agent 2

WP5 **NOT TRIGGERED**. Các thiếu sót phát hiện ở pilot SQL có thể xử lý qua canonical scope, prerequisite, dialect labels, validator và independent editorial review. Chưa có repeated semantic coverage residual mà các cơ chế hiện tại bỏ sót. **G4 Knowledge Research NO-GO** và **G5 NO-GO cho use case đó** theo evidence hiện có.

Mục tiêu Multi-Agent vẫn ở roadmap. Điều kiện đánh giá lại là một trách nhiệm độc lập có coordination làm thay đổi quyết định thực tế, bộ 12 case gồm nhiều scope/failure modes và holdout, ít nhất 3/12 quyết định có cải thiện ròng sau khi so với workflow editorial, validator, Agent 1 + tools và công cụ tìm kiếm phù hợp. Cần cost/latency/failure budget, owner/source rights, dispositions G1–G3 và PO approval trước G4. G5 còn cần kết quả thực nghiệm và ablation trong cùng budget. [Strategy §§2–3](NEXEDU-POST-AGENT-1-STRATEGY.md)

## CP6 · Verification và quyết định tiếp theo

| Check độc lập | Kết quả |
|---|---|
| `pnpm --filter @lms/types build`, `pnpm --filter @lms/ai-service build`, `pnpm --filter @lms/catalog-service build`, `pnpm --filter web-client build` | Exit 0. Web compile, TypeScript và static generation 111/111. |
| `pnpm --filter @lms/ai-service exec vitest run --maxWorkers=2 --silent=passed-only` | Exit 0, 1.047 passed, 56 opt-in skipped. Database/Redis/process runtime flags giữ false trong run offline này, kết quả real-stack ở CP4. |
| Web continuity, RoadmapJourney, editor helpers và Companion BFF Vitest | 42/42. |
| Shared Types roadmap và return-intent Vitest | 15/15. |
| Focused Companion grounding/continuity/read và Course public client | 233/233. |
| Catalog canonical/owner tests và Playwright R2/R3 | 6/6 canonical, 22/22 owner unit, 4/4 Playwright. Xem CP1 cho MCP và readback. |
| Guarded AI runtime worker và Redis | Delivery/dependencies 5/5 với synthetic provider, Redis permits 3/3, và final worker-runtime rerun 5/5 trên Development DB/Kafka/Redis sau sửa harness precondition. |

Full AI unit regression phát hiện snapshot byte size của Operator đã cũ sau khi Catalog có scope chi tiết hơn. Hai size tăng cùng 521 bytes, với 7/7 native Item IDs, 0 scope-only Items disclosed và 7 paged Items như trước. Đã cập nhật đúng byte expectation. Operator tools rerun 16/16. Focused Web ESLint còn lỗi có ở HEAD trong `InlineTurnWorkflowLoader` do đọc `pendingCmd.current` trong render, cùng hai cảnh báo unused. Lượt thêm recovery link có build, typecheck và Vitest green. Inline Owner workflow giữ nguyên.

### Independent review

| Finding | Xử lý |
|---|---|
| Gộp public search làm mất filter/cursor khác nhau. | Guard trên mọi call trước merge. Ca status/cursor khác nhau và query trùng không dispatch. |
| Item pair trùng tên hoặc thiếu evidence có thể hiển thị model narrative cấp roadmap. | Suppress narrative và giữ clarification. Kiểm ca cùng Item ID trong truy vấn scope bình thường, scope output bounds và prerequisite endpoints còn thiếu. |
| Legacy fallback journal dùng physical SENT trước reconciliation dù central outcome UNKNOWN. | Dùng cùng outcome-aware projection khi tạo V3 claim. Test kiểm source certainty ở thời điểm backup dispatch. |
| SQL backfill placeholder có thể bị hiểu là cú pháp thực thi. | Ghi rõ placeholder minh họa và yêu cầu bind theo driver. Review source rights xác nhận external direct reference và scope public. |
| E2E temporary preflight log chứa stable actor ID. | Xóa preflight và log. Giữ regression CAS, restore assertions và aggregate evidence. |

Reviewer độc lập kiểm lại code và assertions sau các bản sửa. Ca roadmap tiếng Việt, max-valid scope, prerequisite endpoint thiếu và suppression của model narrative đều có regression. Review recheck ghi nhận không còn material blocker trong phạm vi source đã triển khai. App processes do Phase 2 khởi động đã dừng. Compose Development đang giữ các containers ban đầu.

### Các quyết định còn mở

1. Catalog owner chốt exact candidate snapshot và revision. Nếu khác published, duyệt bản PREVIEW, kiểm R2/R3 và readback đúng bản này. Bước SUPPORTED cần review đúng draft mới và proof các public/Agent projections. Rollback qua Catalog owner từ snapshot đã xác nhận, với exact approval và kiểm CAS/stable IDs cho learner progress.
2. Cấp finite grant mới nếu cần nghiệm thu provider, 503 fallback thật hoặc latency trước/sau. Chốt cohort/profiles/source rights, calls/tokens/USD, concurrency/deadline và stop-on-UNKNOWN. Giữ SAFE_OFF hoặc tắt lane fallback khi grant chưa có, hết hạn hay dừng. Rollback bằng targeted source changes, giữ journals, lineage và reservations.
3. Security/Platform owners chốt S1/S2/S3 và G2 workload có comparator hợp lệ. AI/Learning owners chốt scoped replay/readback, điều kiện an toàn cho worker-runtime harness và J9 fenced restore. Historical conversation state và receipts được giữ cho owner flow.

## Final completion checkpoint · 2026-11-21

**Disposition: IMPLEMENTATION COMPLETE — ACCEPTANCE PENDING.** Technical work that fits the current Development authorization is complete and verified where listed; required provider and foundation acceptance gates remain open. This checkpoint supersedes the prior pending text in CP1 and the earlier final checkpoint.

| WP | Status | Final disposition |
|---|---|---|
| WP0 | DONE | Git/runtime baseline and exact Development Catalog state were checked; prior uncommitted changes and rollback snapshots were preserved. |
| WP1 | DONE | SQL was independently reviewed and published through the Catalog owner workflow as SUPPORTED at revision 53. Owner/public/API/projection evidence and a post-publication Reader → Progress → Continue E2E are recorded below. |
| WP2 | DONE | Cross-roadmap pair binding, same-snapshot evidence, Item disambiguation, stale-source checks and abstention regressions remain green from CP2/CP6. |
| WP3 | PARTIAL | Offline 503/UNKNOWN/accounting regressions remain verified. Fresh Gemini LIVE grant is absent. Post-change 5+30 candidate completed with no provider dispatch; all route p95s exceed numeric limits and runtime-profile parity to WP0 SAFE_OFF is unverified, so F6 is NOT ACCEPTED. |
| WP4 | PARTIAL | G1 remains PARTIAL, G2 NOT ACCEPTED, and G3 TECHNICAL PARTIAL. The 5/5 guarded synthetic worker run is inherited; Admin Replay, native Owner receipt/readback, J9 fenced restore and remaining owner/topology gates are not claimed. |
| WP5 | NOT TRIGGERED | No repeated content gap remained after SQL corrections and independent editorial review. Agent 2/G4/G5 stay NO-GO for this use case. |
| WP6 | DONE | Independent adversarial review found no blocking code defect; its cleanup-rate-limit caveat is recorded below, the focused E2E rerun passed after restoring the stopped Development Catalog service, and documentation discrepancies were reconciled. |

### WP1 — SQL SUPPORTED publication and readback

- Catalog owner workflow advanced the exact candidate from published PREVIEW revision 51 to PREVIEW revision 52, then to PUBLISHED/SUPPORTED revision **53** after independent editorial GO. Revision 52 owner hash: `3fe501553180685f8ac9e13df3d9ff8d15a07e37dc3205c4bf5192081469e06a`; revision 53 owner hash: `ba17cae0083819737f9aed6698eb8a0b68c38e4259e235bede56824e89d7e96a`. Revision 53 changed only `roadmap.sql.status` relative to the reviewed revision 52 candidate; unrelated Catalog rows were unchanged.
- Canonical dataset verification: `pnpm data:verify` passed with hash `dafb78106ca0d0b871599f4d387ac0be56d21f59d403e69e5b133c2eaca30197`, 70 roadmaps, 142 Items, 486 sources, 221 resources and 296 mappings. SQL covers 11 required families, 16 outcomes, seven stable Items and 15 FREE/REVIEWED linked resources. Source prose/assets are not copied; linked source rights remain represented as references rather than a redistribution-license claim.
- Public Catalog list/detail read revision 53 as SUPPORTED with all seven stable SQL Item IDs. Signed AI→Course projection fingerprint `52a3fcd99790bc64d160665a09ceee73869830645ed595c49cdf3daad14b60ad` matched the canonical projection, SUPPORTED status and IDs; provider calls: 0.
- R2/R3 against the exact content candidate before badge promotion passed 4/4, including desktop/mobile public SQL, Item drawer/full Item, focus/history and PREVIEW status. After revision 53 publication, `pnpm exec playwright test --config=tests/e2e/playwright.config.ts tests/e2e/roadmap/roadmap-learner.spec.ts --grep='R3 SQL reader progress saves and Continue distinguishes next Item from saved cursor' --workers=1 --retries=0` passed **1/1** on SUPPORTED, including progress restore by CAS. The final BFF clone-preview test passed **1/1** using the same config/file and `--grep='R3 learner can read and cancel an owned clone preview through the BFF'`; Playwright emitted no separate run ID. Two attempts before recovery were blocked by auth-navigation timeout and a `503` because Catalog service at `localhost:3002` was stopped. Course Development target was revalidated (`127.0.0.1:5433/course_db`, read-only verification), only Catalog service was restarted through `with-development-database.mjs`, and the focused journey passed after recovery. Test source SHA-256: `386C624F06CE4B8EF61474438817C11C516A6BB669F8AF4A7F8D69BA44A26A56`. Browser desktop/mobile checks had no horizontal overflow; anonymous progress returned the expected 401.
- Rollback is available from preserved Development Catalog snapshots under `services/.tmp/phase2/`; a restore remains a new owner revision and requires exact current-revision approval. Stable Item IDs and learner progress remain protected.

### WP3 — F6 candidate measurement and provider boundary

The first final-window candidate `a8f9b3a9-6471-4877-b4df-a6060b33073a` completed the 5+30 workload but showed a capabilities p95 regression. After discovering the Development Catalog owner was stopped, it was restored using the validated Course target and the SQL clone-preview E2E passed 1/1. A stable-stack rerun `a81a5470-e6fc-4483-964b-0475c7a2a6ad` again completed 5 warmups + 30 measured requests per route with no provider dispatch and cleanup failures `[]`. Source tracing then found readiness queried the same runtime authority twice; a focused regression failed at 2 reads, passed at 1, and this duplicate read was removed without changing authority/quota checks. AI capability tests passed 122/122 and AI build exited 0. The post-change candidate `b26da376-314e-460d-9920-e82adfca75ad` is the current F6 evidence: 5+30 per route, zero measured failures/timeouts, provider calls 0, cleanup failures `[]`. Command for all candidate runs: `$env:E2E_G1_PERF_PHASE='candidate'; $env:E2E_SKIP_SEED='true'; $env:E2E_DISABLE_ARTIFACTS='true'; pnpm exec playwright test --config=tests/e2e/playwright.config.ts tests/e2e/roadmap/learning-companion.spec.ts --grep='G1 fixed-workload baseline and candidate use the approved 5\+30 route sample' --workers=1 --retries=0`. Against the frozen baseline and 120% limits in the G2 ledger:

| Route | Baseline p50/p95 ms | Candidate p50/p95 ms | 120% limit p50/p95 ms | Result |
|---|---:|---:|---:|---|
| capabilities_get | 92.92 / 95.29 | 775.85 / 951.83 | 111.50 / 114.35 | FAIL |
| owner_detail_get | 332.06 / 340.47 | 354.57 / 687.52 | 398.47 / 408.56 | FAIL |
| native_preview | 251.67 / 445.51 | 284.82 / 559.24 | 302.00 / 534.61 | FAIL |

The Playwright workload command itself exited 0 because all samples and teardown completed; that does **not** make F6 performance acceptance pass. Latest values exceed numeric limits on p95, but comparability is not established: the frozen WP0 checkpoint recorded AI `SAFE_OFF`, while a read-only post-run capability check reported `INFERENCE_READY` on `companion-general-live-dev-v1@b2a7c3e2522ce9a85d0ff01cbae0a676`. This is an observed threshold miss, not a valid matched-profile regression claim; F6 remains **NOT ACCEPTED** until the same runtime profile/topology is compared. The duplicate authority read was removed, but did not materially improve measured latency. Current source hash for `ai-capability.service.ts` is `2B5DA70DCCFCB8242D12EFC9B169D5A54EBE362AE4C9DD19A0A9410FF5C2F640`, and the fixed test source hash is `8281BAC5DAE1965E0AB8436A75336ADFA4C1EA51C959B135373116C0A4905548`. All three routes' latest p95s exceed numeric limits; obtain an equivalent-profile run and phase trace, then investigate Development DB/Redis/owner latency before any behavior trade-off. Preserve readiness freshness and do not waive p95. Earlier candidate failures from Kong 429 and Operator-page polling were addressed by parking the browser on `about:blank` and retrying only exact owner-scoped cleanup after 429. No gateway limit was raised.

No Phase 2 Gemini LIVE request was sent. Required new grant: named Development actor(s), exact Google project/model/profile and cases, source/export rights, start/end time, concurrency, call/token/USD caps, deadline, and stop-on-UNKNOWN/503 rules. Original UNKNOWN rows, reservations and provider journals were not retried, replayed or modified. Provider cost/tokens for this Phase 2 run: zero.

### WP4 — G1/G2/G3 residuals

- **G1 PARTIAL:** S1–S3 security/owner dispositions, effective network/ingress isolation and full topology evidence remain open. Development route/source checks and health evidence do not replace these owner gates.
- **G2 NOT ACCEPTED:** F1–F5 still lack the required complete runtime boundary evidence. Latest F6 candidate data has numeric p95 misses on all three routes; WP0 SAFE_OFF versus candidate INFERENCE_READY means profile parity is unverified. F6 remains NOT ACCEPTED. Reopening F6 did not waive F1–F5.
- **G3 TECHNICAL PARTIAL:** guarded worker delivery/recovery 5/5 with synthetic provider is inherited and remains within its asserted scope. It does not exercise process SIGKILL/rebalance. Historical expired conversations were preserved. No authenticated Admin Replay was executed because no exact eligible run-owned DEAD_LETTER target plus scoped authorization was established. J9 Kafka→Database fenced restore exists in current source. Shared lane rollback/cutover and Native Owner effects remain gated.
- No credentials/security operation, privileged replay, Owner effect, transport cutover, production operation, commit, push or deploy occurred.

### Independent review and final handoff

Independent adversarial review found no blocking code defect. It confirmed the F6 numeric threshold misses and the exact owner-scoped cleanup behavior. One residual remains: sustained 429s on both BFF cancellation and the direct Gateway fallback can leave the test-owned READY proposal until expiry; this is a test cleanup reliability limitation, not a broad or historical mutation risk. The final focused E2E rerun passed 1/1 after the stopped Catalog owner was restored, and the report/plan/ledger discrepancies were reconciled; WP6 is DONE for review and handoff, while Phase 2 acceptance remains pending the separately listed gates.

Remaining acceptance blockers are precise: (1) a runtime-profile-matched F6 comparison meeting frozen 120% p50/p95 limits across all three routes, after phase tracing and Development DB/Redis/owner latency investigation; (2) a fresh finite Gemini grant for provider-backed quality/503/cost acceptance; (3) G1 security/platform owner decisions and required network evidence; (4) G2 F1–F5 runtime qualification; and (5) G3 real worker crash/rebalance evidence, exact Admin Replay authority and eligible target, native Owner receipt/readback authority, and an approved J9 fenced restore/cutover boundary. There is no remaining Catalog publication step.

## Development MVP closure attempt · 2026-11-21

**Phase 2 OPEN.** WP0/WP1/WP2/WP6 remain inherited and SQL remains SUPPORTED at Catalog revision 53. WP5 remains NOT TRIGGERED. This checkpoint supersedes the earlier F6 profile comparison and WP4 evidence summary where it supplies fresh results.

### WP3 · SAFE_OFF benchmark and Agent 1 regression

- The workload now requires `E2E_G1_PERF_AVAILABILITY` and checks stable availability, reason and profile version during all capabilities warmups and samples. An `INFERENCE_READY` expectation against the disabled Development API failed at the first sample with `SAFE_OFF` and archived its owned plan. Fresh pre-fix run `5a219e8d-9b0c-4eba-80df-7bb469a8cdf5` verified `SAFE_OFF` / `OFF` / null version, with all 5+30 requests on each route, 0 failures/timeouts, and full fixture cleanup. Owner detail and native preview were within both frozen numeric limits. Capabilities still missed both limits.
- Source tracing found two consecutive Auth requests in the Learning Agent guard even with AI dispatch off. Auth `/session` now projects a boolean from the same current user row used for active-account validation. Learning validates the bearer response against gateway ID and role, requires a verified Learner and falls back to the existing signed account lookup when an older Auth response omits the field. Revocation and account status checks still run against Auth on each request. RED reproduced the missing projection and redundant lookup. Auth session suite 46/46, Learning account-guard suite 35/35 after the malformed-field regression, and both owner builds exited 0. Independent review verified bearer/current-account validation, mixed-version fallback and test scope.
- Focused AI regression 394/394, zero skips, covered cross-roadmap grounding, 503 fallback, UNKNOWN/accounting, capacity policy and J9 unit guards. The independently approved provider run needed for live quality, recovery and latency is NOT VERIFIED. This continuation generated zero inference requests and did not replay historical UNKNOWN.

Post-fix run `e90a46db-c607-4e19-82df-c02ff0cc3fb4` exited 0, 1/1, zero skips. All 105 requests were successful with no timeout. Test-owned plan `7c19a326-5f6c-4c1c-a091-e1b6bd6bdcfb` was archived and preview `195bd554-4eba-445c-a97e-27d1f7c85da3` cancelled, with cleanup failures `[]`. Both current runs used the same seven guarded Development targets and `SAFE_OFF` / `OFF` / null version. The task restarted the existing stack with loopback binding enabled for supported owner services before the post-fix run. The diagnostic pre-fix run excluded preview JSON decoding from timing; the post-fix run restored the frozen harness boundary. The frozen WP0 record establishes the same availability state; exact topology and Auth/DB latency parity with WP0 cannot be reconstructed from that record.

| Route | Frozen 120% limits p50/p95 ms | Fresh pre-fix p50/p95 ms | Fresh post-fix p50/p95/p99 ms | Post-fix numeric result |
|---|---:|---:|---:|---|
| capabilities_get | 111.50 / 114.35 | 263.40 / 295.78 | 207.22 / 272.16 / 296.48 | FAIL p50 and p95 |
| owner_detail_get | 398.47 / 408.56 | 356.51 / 376.57 | 357.23 / 434.41 / 434.88 | FAIL p95 |
| native_preview | 302.00 / 534.61 | 262.68 / 293.63 | 264.89 / 299.39 / 545.67 | Within limits |

**F6 NOT ACCEPTED.** The Auth change removes one request and capabilities p50 improved by 56.18 ms in the fresh window. Capabilities remains over the frozen p95 even with inference off. The remaining source path includes bearer/current-account verification in Auth and a signed Learning→AI read. Enabled inference adds runtime authority, daily spend and Redis quota reads. The prior `INFERENCE_READY` sample is retained as a separate profile observation. Phase-level runtime attribution of the residual and the required background-throughput comparator remain NOT VERIFIED.

Command: `$env:E2E_G1_PERF_PHASE='candidate'; $env:E2E_G1_PERF_AVAILABILITY='SAFE_OFF'; $env:E2E_SKIP_SEED='true'; $env:E2E_DISABLE_ARTIFACTS='true'; pnpm exec playwright test --config=tests/e2e/playwright.config.ts tests/e2e/roadmap/learning-companion.spec.ts --grep='G1 fixed-workload baseline and candidate use the approved 5\+30 route sample' --workers=1 --retries=0`. Post-fix workload SHA-256 `3645F07F4A418386362CD1897215FA10D8731B4767B6B16DE1AEDA7B5B518B3B`.

### WP4 · Development foundation checks

- **F1 PARTIAL.** `pnpm exec vitest run --config vitest.smoke.config.ts tests/integration/foundation-runtime.test.ts --maxWorkers=1` exited 0, 6/6. It covers real HTTP sockets for headers/body deadlines, abort, backoff, half-open and lost ACK against a controlled server. Owner-service fault qualification has a separate scope.
- **F3 PARTIAL.** On Development Web/Kong/Auth/Learning/Course, the maintained manual-outage test passed 1/1 after stopping the task-owned AI API, with Companion capabilities HTTP 503 and successful native plan create/read/UI, then owner-scoped archive. The maintained `access-recovery.spec.ts` Scenario 3 passed 1/1 through Kong with the expected 403 for a foreign plan reference. These are selected route assertions. S1/S2/S3 and effective deployment isolation remain open.
- **F2/F4/F5 PARTIAL** on inherited evidence. Worker process SIGKILL/rebalance is **NOT VERIFIED**. The inherited integrated synthetic worker tests cover scoped delivery, recovery and duplicate handling. Native Owner effect/receipt/readback and Admin Replay need their own authorization. J9 has dry-run, drain and generation/CAS code plus unit coverage. Shared-lane restore/rebalance remains **NOT VERIFIED**.
- Selected Development topology evidence after restart: seven owner `/readyz` checks returned 200. OS listener inspection confirmed loopback-only binding for Kong, Auth, Catalog, Learning and AI. Payment, Media and Notification showed wildcard binds; effective off-host reachability and deployment isolation remain unverified. No firewall/ACL, credential or shared runtime authority setting was modified.
- J9 negative runtime proof: guarded read-only AI owner query observed `ACTIVE / KAFKA / generation 5`. `pnpm --filter @lms/ai-service ai:background:restore --generation 5 --dry-run` returned `AUTHORITY_NOT_READY`, `ready:false`, `restored:false`, CLI exit 2 (pnpm wrapper exit 1), as required for a non-FROZEN authority. Positive restore, generation advance and worker rebalance remain unverified at runtime.
- **Proposed backlog for Development MVP:** a wider real-owner fault matrix, collector-outage dashboards and production topology qualification can follow the core workflow once scoped by the owners. Risks are reduced visibility into rare owner transport and infrastructure failure modes. Preserve authentication, authorization, owner isolation, durability, replay safety and fenced recovery as acceptance requirements for each lane that serves work. Keep unqualified or privileged lanes off until the relevant proof and authority exist.

## Final bounded Development MVP verification · 2026-11-21

- **Capabilities.** The prior Auth/Learning improvement is retained. Auth now filters the signed, non-revoked, unexpired session as part of the same owner query that reads the current account. The route still runs its current-account guard, validates the bearer and actor, and retains token behavior for legacy tokens without a session ID. The regression observed the separate session read before the change and verifies the signed session predicate after it.
- **Owner detail and progress.** Learning now reads the owned plan, shared progress revision and only that plan's canonical item statuses in one parameterized SQL statement. Both joins bind to the plan owner and the plan must belong to the requesting actor. A single PostgreSQL statement preserves a consistent snapshot. Existing write/CAS and Catalog grounding paths remain in use.
- **J9.** RED reproduced a restore that could advance generation while Operator waited for input or exact confirmation. Old-generation commands then reject, leaving those live tasks stranded. Restore now uses the same live status set as Operator admission and refuses the generation/lane change with `DRAIN_REQUIRED`. This is a source fix on the existing fence. Live shared cutover requires separate authority. For any later authorized rehearsal, quiesce admission and drain interactive tasks before freezing, then require the exact-generation restore check.

Fresh baseline `1e11d3fd-d8e4-4d7b-a043-028037d81ad4` used the previously built source and the maintained 5+30 test on the current seven-owner Development stack, with the explicit `SAFE_OFF` tuple and loopback enabled on supported services. The candidate used the same launcher arguments/profile/targets/workload after rebuilding Auth and Learning. This fresh pair measures the incremental changes; the frozen WP0 thresholds remain the F6 gate.

Candidate `c4a92525-9d29-44a5-8e6f-e7143cefcd93` completed 105 successful requests with no timeout and `cleanupFailures=[]` on the fixture-owned plan and preview. Both commands used the CP3 invocation with `E2E_G1_PERF_AVAILABILITY=SAFE_OFF`, one worker and no retries. The comparator used `E2E_G1_PERF_PHASE=baseline`. Each test exited 0, 1/1, zero skips.

| Route | Fresh baseline p50/p95 ms | Candidate p50/p95/p99 ms | Frozen p50/p95 limit ms |
|---|---:|---:|---:|
| Capabilities | 210.01 / 280.96 | 157.14 / 424.45 / 506.63 | 111.50 / 114.35 |
| Owner detail | 361.41 / 510.00 | 149.52 / 260.53 / 464.19 | 398.47 / 408.56 |
| Native preview | 271.52 / 340.15 | 262.07 / 487.95 / 707.68 | 302.00 / 534.61 |

Auth session and current-account suites 51/51, Learning personal-roadmap service/controller and authorization 97/97, AI restore and recovery 70/70 with zero skips. Auth, Learning and AI builds exited 0. The RED tests observed the excess round trips and the missing waiting-state fence. Independent source review checked session binding, SQL owner/item predicates and the J9 lock/CAS, with no material finding.

The maintained real Development canonical My Roadmap journey passed 1/1 via `pnpm exec playwright test --config=tests/e2e/playwright.config.ts tests/e2e/roadmap/my-roadmap-stabilization.spec.ts --grep='A Follow canonical' --workers=1 --retries=0` with `NODE_ENV=development`, `E2E_SKIP_SEED=true` and artifacts disabled. It confirmed clone Item identity, status after reload, full completion readback, and desktop/mobile accessibility assertions on the guarded Web/Kong/Auth/Learning/Course path. The first run exposed an outdated native-select action and a generic DB env override in fixture cleanup. Both were corrected for the rerun. The guard refused cleanup before writes on the first run. That exact Development fixture (owner `nexedu-scenario-47a3db8bfb79fd42458f73a3738ee767`, plan `b438bd53-32d0-4ba0-b00e-119f06c32e8d`, revision 1, no progress rows) was identified read-only. Its confirmed clone proposal and command receipt were preserved.

**Adjusted Development MVP boundary.** Essential serving scope is public Catalog/Reader/Continue, manual My Roadmaps, current-account authorization, owner-isolated and consistent readback, and truthful capability/503 behavior. Agent inference/workers were disabled for the serving checks. Gemini LIVE quality, Kafka process failover, privileged Admin Replay, native Owner effects and positive J9 cutover are **NOT VERIFIED** for those lanes. Keep their separate authority and safety gates before enabling them. The broader controlled fault/collector matrix and production topology qualification are **DEFERRED** for this MVP slice, at the cost of incomplete rare-fault and telemetry coverage. Full G1 remains PARTIAL, G2 NOT ACCEPTED and G3 TECHNICAL PARTIAL.

Post-review candidate repeat `06ccfdff-01af-4ed7-914f-932e99b3ebc6` exited 0 with 1/1 test, zero skips, 105 successful requests, zero timeouts and `cleanupFailures=[]`. Plan `04b0370c-c359-4a77-a127-919e90e7f396` was archived and proposal `7291814c-f330-4f74-8297-93a9249d7ffc` cancelled. Availability was `SAFE_OFF / OFF / null` throughout. Results in ms, p50/p95/p99: capabilities `149.86 / 181.77 / 448.43`, owner detail `153.73 / 297.40 / 533.57`, preview `270.20 / 335.61 / 653.30`. Owner detail and preview met both frozen thresholds in both candidate runs. Capabilities improved from the fresh baseline in the repeat, but both candidates exceeded the frozen p50 and p95 limits. The two candidate p95s show tail variability. The fresh baseline/candidate pair controls the current runtime profile/topology and does not replace WP0.

Post-review J9/recovery re-verification passed 70/70. The rebuilt CLI returned `AUTHORITY_NOT_READY` on guarded Development `--generation 5 --dry-run`, with CLI exit 2 and no restore. Waiting-state and monotonic CAS evidence remains at unit level. Workload hash `3645F07F4A418386362CD1897215FA10D8731B4767B6B16DE1AEDA7B5B518B3B`; Auth session hash `9CEA265B93755B6606B5AF7B2C7F293D9660B288621FC408B030F6644B66A93E`; owner snapshot hash `6A48CB8AC5B7FE2CB042CBFDA774846FC1890DDBB73A790CA5DF6DFAC82DDE55`.

**Phase 2 OPEN. F6 is the remaining mandatory gate in the adjusted scope.** Capture the Auth current-account and session spans plus Learning→AI timing on the same `SAFE_OFF` sample to localize capabilities p95. Retain bearer, actor, role, revocation and verified-email enforcement while resolving the measured bottleneck, then rerun the existing workload against the frozen limits. Privileged or disabled lanes remain independently gated. No Gemini LIVE, privileged effect, historical UNKNOWN replay, shared cutover, commit, push or deploy occurred.

## F6 optimization decision record · 2026-11-21

**PO APPROVED · `STOP OPTIMIZATION — ACCEPT CURRENT MVP PERFORMANCE`.** PO chấp nhận độ trễ đã đo cho public Catalog/Reader/Continue, manual My Roadmaps, current-account authorization, owner-isolated progress và capability/503 trung thực. Quyết định này thay yêu cầu tiếp tục tối ưu trước khi đóng Development MVP ở checkpoint trên. Capabilities **149,86 / 181,77 ms** p50/p95 vẫn vượt **111,50 / 114,35 ms**. Owner detail và native preview đạt hai ngưỡng trong cả hai candidate mới. Mẫu đầu của capabilities có p95 **424,45 ms**, nên độ trễ đuôi vẫn là giới hạn cần ghi nhận.

**Căn cứ dừng.** Cặp đo mới kiểm soát stack/profile/workload hiện hành. WP0 có sáu owner chạy vì Notification không bind, cặp mới có bảy. Ảnh hưởng của khác biệt topology và background throughput chưa xác minh. Source xác nhận Auth còn hai lượt Prisma nối tiếp. Chưa có timing quy phần trễ có thể bỏ cho từng request. `SAFE_OFF / OFF / null` bỏ qua AI readiness và provider quota/dispatch. Chuyển hợp nhất Auth session/account snapshot sang backlog của Auth owner với điều kiện trace chứng minh lợi ích đủ lớn và regression xác nhận giữ revocation, role và freshness. [Audit và kế hoạch backlog](../superpowers/plans/2026-11-21-nexedu-phase-2-f6-optimization-plan.md)

F6 và G2 giữ **`NOT ACCEPTED`**, G1 **`PARTIAL`**, G3 **`TECHNICAL PARTIAL`**. Inference và worker serving tiếp tục tắt trong MVP này. Các lane provider, security, native Owner effect, replay và cutover giữ gate riêng. [G2/G3 ledger §13.18](../superpowers/plans/2026-11-11-nexedu-g2-g3-master-implementation-plan.md#1318-final-bounded-development-verification--2026-11-21)

## Final Development MVP closure · 2026-11-21

Checkpoint lịch sử cho Catalog, manual My Roadmaps và provider-off checks. Xem quyết định nghiệm thu hiện hành ở cuối báo cáo.

**`PHASE 2 CLOSED — DEVELOPMENT MVP SCOPE`.** Checkpoint đạt dựa trên các lượt chạy Development đã ghi nhận và kiểm tra lại source/regression của những chức năng trong phạm vi. Quyết định PO chấp nhận giới hạn latency chỉ áp dụng cho Development MVP. WP0/WP1/WP2/WP6 giữ kết quả đã ghi, WP3/WP4 còn phần provider/foundation qualification, WP5 `NOT TRIGGERED`.

| Chức năng trong phạm vi | Điều kiện an toàn và bằng chứng |
|---|---|
| Public Catalog, SQL Reader và Continue | SQL `SUPPORTED`, revision 53, theo publish và owner/public readback đã ghi. Public route đọc projection đã publish. Draft/review/publish có Admin và current-account guard, kiểm revision và tách editor/reviewer. R3 sau publish 1/1 xác nhận progress và saved cursor/Continue, anonymous progress trả 401, restore fixture theo CAS. Closure kiểm lại Catalog và canonical regression. |
| Manual My Roadmaps và progress | Web BFF bảo vệ mutation theo same-origin và trả private `no-store`. Kong kiểm JWT và gắn actor. Learning kiểm current account/role, bind query và command vào owner, giữ cấu trúc snapshot, revision/CAS và idempotency. E2E canonical clone → reload → completion 1/1 và foreign-plan denial 403 qua Kong 1/1 là evidence đã ghi. Manual path vẫn tạo/đọc được khi AI unavailable. Đây là thao tác learner qua Learning owner như thường lệ. |
| Capability và recovery | Learning đối chiếu bearer/actor/current role và Learner đã xác minh email ở Auth. Auth kiểm ownership, revocation và expiry đối với session có `sid`. AI owner trả capability `SAFE_OFF / OFF / null` trong lượt đã ghi, guest 401 và outage 503 an toàn. BFF/owner giữ envelope và response private. Inference và worker serving nằm ngoài profile nghiệm thu. |

**Giới hạn auth hiện hành.** Manual My Roadmaps và Catalog progress dùng JWT còn hiệu lực, kiểm trạng thái/role tài khoản hiện tại và ownership. Chúng chịu giới hạn JWT stateless sau thu hồi phiên tới khi access token hết hạn theo hợp đồng Auth. Capability có kiểm tra session hiện hành đối với bearer có `sid`, với behavior legacy được giữ. [Auth revocation policy](../superpowers/plans/2026-10-27-authentication-audit-implementation-plan.md)

**Xác minh lượt closure.** HEAD `a4f2b4d89ccaf44d3b6a7b85e991feeb0a135107` cùng dirty tree hiện hữu. SHA-256 của harness, Auth session và Learning owner snapshot khớp checkpoint trước. Các lệnh Vitest sau đều exit 0, tổng 324 tests thực chạy, 0 skips. Đây là kiểm tra unit/source. Kết quả browser/API ở bảng trên lấy từ checkpoint Development đã ghi. Kiểm tra listener và Compose lúc closure chỉ thấy Kong ở cổng app/gateway, cùng PostgreSQL Catalog, Kafka và Kong trong Compose. Closure dùng evidence runtime đã lưu, giữ nguyên trạng thái service và dữ liệu.

| Command | Test đạt |
|---|---:|
| `pnpm --filter @lms/auth-service exec vitest run test/auth/auth.service.test.ts test/auth/current-account.guard.test.ts --maxWorkers=1` | 51 |
| `pnpm --filter @lms/learning-service exec vitest run test/auth/active-account.guard.test.ts test/roadmap/personal-roadmap.service.test.ts test/roadmap/personal-roadmap.controller.test.ts test/agent-facade/agent-facade.controller.test.ts --maxWorkers=1` | 119 |
| `pnpm --filter @lms/catalog-service exec vitest run test/roadmap/roadmap.service.test.ts --maxWorkers=1` | 17 |
| `pnpm --filter web-client exec vitest run --config vitest.config.ts src/lib/server/personal-roadmap-bff.test.ts src/lib/server/learning-companion-bff.test.ts src/components/dashboard/personal-roadmap-continue.test.tsx --maxWorkers=1` | 20 |
| `pnpm --filter @lms/ai-service exec vitest run test/learning-companion/companion.controller.test.ts test/learning-companion/companion-provider.test.ts test/learning-operator/jobs/background-transport-activation.test.ts --maxWorkers=1` | 66 |
| `pnpm exec vitest run tests/architecture/service-database-isolation.test.ts tests/tooling/development-startup-safety.test.ts tests/tooling/deployment-runtime-contract.test.ts tests/seed/roadmap-catalog.test.ts --maxWorkers=1 --testTimeout=30000` | 51 |

### Backlog và điều kiện mở lại

| Hạng mục và owner | Điều kiện mở lại |
|---|---|
| Auth `/session` · Auth/Learning | Có scoped PO decision và trace từng request trên cùng `SAFE_OFF` profile/topology/workload. Cận lợi ích của lượt đọc có thể bỏ phải đủ cho cả p50 và p95. Candidate giữ revocation, role, freshness, legacy, contract và rollback, qua review độc lập. [F6 Optimization Plan](../superpowers/plans/2026-11-21-nexedu-phase-2-f6-optimization-plan.md) |
| G1 `PARTIAL` · Security/Platform | Owner disposition S1–S3 và evidence effective ingress, network và signed boundary trên topology dự định sử dụng. Kết quả loopback của các owner đã đo vẫn giới hạn trong Development. |
| G2/F6 `NOT ACCEPTED` · Foundation/Platform | Scope được PO mở riêng và có real-owner fault/lifecycle, isolation, observability/collector và compatibility cho phần còn thiếu của F1–F5. Full F6 cần workload 5+30 đạt frozen limits, comparability với WP0 và no-provider background throughput comparator. |
| G3 `TECHNICAL PARTIAL` · AI/Learning/Ops | Có scoped authority, eligible run-owned fixtures và safety proof cho real-process crash/rebalance, authenticated Admin Replay, Native Owner receipt/readback và positive J9 fenced restore. J9 cần exact generation và drain gồm task chờ input/confirmation. Giữ UNKNOWN/journal/reservations và fences. |
| Agent 1 provider qualification · AI/Provider owner | Fresh finite grant gắn actor, case, project/model/profile, quyền export, deadline, cap calls/tokens/USD và stop conditions. Cần real output/reload và settlement evidence cho quality/503/cost. Inference, workers, fallback và privileged lanes giữ off hoặc gated trong MVP. |

**Giới hạn bàn giao.** F6 còn tail variability và thiếu phase attribution. Full fault/telemetry, deployment/production isolation và provider/privileged acceptance còn ngoài phạm vi. Fixture legacy nêu ở checkpoint canonical cùng receipt được giữ theo report. Lượt closure chỉ có các kiểm tra được liệt kê và cập nhật tài liệu, với 0 provider calls. Phase 3 và Agent 2 không được mở theo quyết định này.

## Agent 1 functional restoration · 2026-11-21

Checkpoint lịch sử trước hai grant LIVE và exact Owner CREATE của lượt nghiệm thu cuối.

**`PHASE 2 FUNCTIONAL ACCEPTANCE PENDING`.** PO yêu cầu nghiệm thu Agent 1 theo baseline hoạt động thực tế. Giữ `STOP OPTIMIZATION — ACCEPT CURRENT MVP PERFORMANCE` cho F6. F6/G2 `NOT ACCEPTED`, G1 `PARTIAL`, G3 `TECHNICAL PARTIAL`. Các gate đó giữ scope riêng. Latency chưa đạt F6 và chất lượng câu trả lời chưa tối ưu không phải lý do hạ scope đã hoạt động.

| Capability | Baseline và disposition |
|---|---|
| Companion chat, persisted history, multi-turn | Phase 1 Arm B v2 và handoff v1 có Gemini outputs thật, persistence, SQL citations và ordinal follow-up trong những ca đã ghi. Phase 2 `SAFE_OFF` giữ history/readback và chặn gửi mới. Lượt chạy bình thường `pnpm dev:agent` cũng đọc profile local đã reset `SAFE_OFF` sau khi Phase 1 đóng grant. Profile này hết hạn và launcher đi vào nhánh fail-closed. |
| Catalog READ/grounding | Phase 1 có exact lookup, ordinal follow-up và cross-roadmap citations thật, cùng các ca 503/UNKNOWN. Phase 2 có regression pairing và source rights. LIVE ở lượt mới cần đúng project, profile và các snapshot công khai đã được kiểm quyền. |
| Operator | Phase 1 và v1 có `GOAL_TO_SKILLS`, clarification, Catalog search/read, `WAITING_CONFIRMATION` và preview/reload. Freeze hiện hành công bố CREATE; triển khai giữ nguyên exact confirmation và Owner receipts. Preview có thể kiểm khi `allowApply=false`. |
| Native workflows | Manual CLONE/preview/progress là Learning owner flows, có evidence Development trong báo cáo. V1 history có CREATE đã commit với exact confirmation và receipt/readback, cùng Companion-origin CLONE và APPEND/A5 lịch sử trong scope riêng. Handoff v1 ghi APPEND/A5 không exposed ở Operator hiện công bố. Chưa có fresh Owner Apply grant. Không chạy lại effect và không coi manual CLONE là bằng chứng cho Companion-origin CLONE. |
| Optional/privileged lanes | OpenRouter fallback có lịch sử HOLD/UNKNOWN và nằm ngoài hai grant mới. Admin Replay, shared cutover và production giữ authority riêng. Historical UNKNOWN, journals, receipts và fences được bảo toàn. |

**Nguyên nhân đã xác nhận.** `SAFE_OFF` vừa là profile đo F6, vừa là lựa chọn của `pnpm dev:agent` khi profile local hết hạn. Tắt lần này bắt nguồn từ việc grant Phase 1 kết thúc; chưa thấy F6 hoặc G2 trực tiếp khóa inference. Env riêng AI có Companion/Operator và hai Gemini routes cấu hình. Profiling read-only qua loader xác nhận hai profile đúng phiên bản. Runtime boot ban đầu chỉ có Compose; fresh guarded startup dựng lại Web/Auth/Catalog/Learning/AI trên loopback. Authority của AI là `ACTIVE / KAFKA / generation 5`; actor canonical là `STUDENT` theo alias được hỗ trợ, ACTIVE, đã verified email và khớp test identity.

**Regression đã sửa.** `pnpm dev:agent` từng chọn `combined` ngay cả với `SAFE_OFF` hoặc expired. Kafka dispatcher/consumer được định tuyến theo process role, độc lập với provider dispatch flag. RED xác nhận cả hai path chọn sai role. Launcher nay dùng `api` cho provider-off readback và giữ `combined` cho profile LIVE/CREATE được cấp quyền. Startup diagnostic nêu yêu cầu grant còn hiệu lực. Unit/tooling và smoke trên guarded Development đã kiểm lại. Cấu hình `.env`, grant đã đóng, provider/owner gates và DB schema giữ nguyên.

Niêm yết scope trước khi chạy. `AGENT-POLICY.md` hiện yêu cầu bằng chứng, phân loại và PO approval khi đổi availability theo kế hoạch. Chỉ tạm dừng ngay trong lane cần bảo vệ security, dữ liệu, quyền hoặc duplicate/UNKNOWN. [Quy tắc bảo toàn chức năng](../../AGENT-POLICY.md#bảo-toàn-chức-năng-đã-hoạt-động) · [Agent 1 v1 handoff](../ai-agent/AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md) · [Phase 1 LIVE](NEXEDU-PHASE-1-EXECUTION-REPORT.md#32-grant-scope--provider-accounting-của-arm-b-v2-live)

### Fresh Development verification

- `RIGHTS` browser preflight **1/1** trên Web/Kong/Auth/Learning/AI/Catalog thật. SQL và PostgreSQL đều `readable` và `ELIGIBLE`. Trước bind, xác minh actor không có Operator task hoặc Companion turn đang hoạt động. AI/Learning/Web/Kong listen loopback. AI `/readyz` 200, Kong protected route thiếu bearer 401, AI internal thiếu service proof 403. Dùng runtime Kafka/Redis hiện hữu.
- Hai grant riêng của PO cùng actor `nexedu-canonical-student-free`, project `1070931697961`, Gemini `gemini-3.5-flash-lite`, Companion `companion-general-live-dev-v1@b2a7c3e2522ce9a85d0ff01cbae0a676`, Operator `part2-gemini-free-v1@12aa9f0a8efdffdb939198d62a161c94`. Mỗi grant tối đa 12 COUNT + 12 GENERATE, 144.000 input/36.000 output, 200 µUSD và 45 phút, với một ca chạy tại một thời điểm. Browser-live runtime bind một lần, pin actor/routes/time/caps, dùng group Kafka riêng và loại job cũ. Exact case list được giữ bởi runner tuần tự trên loopback. Generic `dev:agent:profile` checksum chỉ xác nhận cấu trúc và integrity. Quyền đến từ PO. Apply và OpenRouter fallback đều off.

| Grant | Kết quả và durable accounting |
|---|---|
| `ab06d1e7-215f-4fcd-a112-288320b9f07c`, bind `14:05:23.617Z` | Chat SQL `00252a7b-a43e-4c90-9a6c-79ef3ef01459` trả `COMPLETED / GEMINI / GROUNDED` với SQL source. Central `43e342ce-5587-8ec8-bd74-49a6971ec6ef` settled COUNT+GENERATE **2/24**. COUNT 1.339 input tokens, GENERATE 1.339 input/354 output, **3 µUSD observed**, 5 µUSD reserved. Lượt Playwright LIVE exit 1 vì selector chọn thẻ Catalog. Dừng grant. Readback chỉ đọc với selector cùng turn **PASS**, UI và kết quả lưu khớp sau reload. |
| `1cc0ec3c-fbdd-4b4c-886c-d9bc76f7ba70`, bind `14:09:27.894Z` | Ca so sánh SQL/PostgreSQL `d7e310a5-eb41-4486-82c8-200c299c0917` thành `UNKNOWN / SENT`. Central `c88e8213-959b-87f6-8793-cd2c47862647` COUNT settled 1.949 input. GENERATE được gửi và Google Gemini trả **HTTP 503 `UNAVAILABLE`**. Tổng **2/24** accounted calls, 5 µUSD GENERATE reservation, actual usage/cost của attempt UNKNOWN chưa rõ. Playwright LIVE exit 1 và grant STOP. Follow-up/Operator chưa admit. Không sử dụng lại allowance còn dư, không replay, refund, retry, đổi project hoặc bật fallback. |

**Checks.** AI focused Vitest **402/402**, Web BFF/continuity **41/41**, Web TypeScript và builds AI/Learning/Auth/Catalog exit 0. Operator fixture snapshot +2 bytes vì `projectSkill` trả trạng thái SQL `SUPPORTED` thay `PREVIEW`; giữ các assertions disclosure, Item IDs và số lượt đọc. Guest workspace smoke **1/1** trên bốn viewport. Guarded `READBACK` + `SAFE_OFF` **2/2**. `UNKNOWN_READBACK` **1/1** xác nhận history và thông báo không tự gửi lại vẫn đúng sau reload. Manual owner CLONE preview/read/cancel **1/1**, fixture `CANCELLED`, không confirm. Independent source review xác nhận API-only fallback và sự phân biệt giữa actual PO authorization với profile checksum. Review cũng phát hiện exact Owner grant từ shell có thể làm Learning từ chối khởi động khi Apply off. SAFE_OFF nay bỏ biến grant đó ở child launcher. Kiểm tra regression bao phủ cả explicit SAFE_OFF lẫn expired profile. Tăng timeout của bài LIVE để chứa đủ các poll, với giới hạn runtime vẫn do grant thực thi. Browser evidence dùng Learner Development có thật. Human/product validation có phạm vi riêng.

**Gate còn thiếu.** Chờ project sẵn sàng sau 503 và grant độc lập nếu PO mở ca mới. Đề xuất dùng lại actor, project/model và hai profile nêu trên, concurrency 1, tối đa 45 phút, 12 COUNT + 12 GENERATE, 144.000 input/36.000 output, 200 µUSD. Chỉ gửi case mới cho cross-roadmap compare/follow-up và Operator clarification/preview, dừng ở UNKNOWN/429/503, hết cap, sai scope hoặc mất proof. Riêng exact Operator CREATE hoặc native effect khác cần owner operation grant, actor/target/recipe/revision pin, trusted confirmation và receipt/readback. Đối chiếu Companion-origin CLONE và historical APPEND/A5 với phạm vi PO muốn phục hồi trước khi bật lane ngoài published profile. Không mở Agent 2, Phase 3, production, replay hay cutover.

**Bàn giao runtime.** Sau hai grant STOP, tiến trình LIVE riêng đã dừng. Web và bốn owner Development phục vụ readback trên loopback, AI chạy `api` với provider dispatch và Apply tắt do grant đã đóng. Tooling launcher regression cuối **25/25**, 0 skips. Giữ conversation SQL đã settle, turn `UNKNOWN` và journal gốc. Không thay `.env`, không chạy migration, commit, push hay deploy.

## Agent 1 functional acceptance checkpoint · 2026-11-21

**`PHASE 2 CLOSED — FUNCTIONAL DEVELOPMENT MVP`.** Đóng theo functional baseline đã công bố trước Phase 2. Hai grant Gemini độc lập của PO dùng Learner `nexedu-canonical-student-free`, project `1070931697961`, model `gemini-3.5-flash-lite`, Web/BFF → Kong → Learning → AI và Catalog/Redis/Kafka hiện hữu. Grant A giới hạn Companion, grant B giới hạn Operator tại admission, capability pipeline, dispatcher và worker. PO cấp riêng một grant cho exact Owner CREATE.

| Phạm vi | Kết quả hiện tại |
|---|---|
| Gemini SQL chat, Catalog grounding, reload và native manual CLONE | Giữ bằng chứng checkpoint trước, gồm preview/read/cancel và 468 regression tests. |
| Companion so sánh SQL/PostgreSQL → follow-up → reload | **PASS LIVE.** Hội thoại `32cc0d2a-ce13-401e-a12f-607a872ac761`, turns `eb7c30e2-7e59-4022-80f2-312a7987b5d3` và `bd7a9ef1-84c7-466e-9750-249fb3d652ef`, `COMPLETED / GEMINI / GROUNDED`. Hai nguồn SQL/PostgreSQL xuất hiện ở cả hai lượt. Nội dung hiển thị và API readback khớp sau reload. Grant A dùng 2 COUNT + 2 GENERATE, 4.489 input/1.171 output tokens cho GENERATE, 7 µUSD, tất cả `SETTLED`. |
| Operator clarification → SQL preview → edit/reload | **PASS tại các boundary đã chạy.** Grant B đưa task `571600bf-cc8e-8ee0-84c3-7fdd75dc5b88` từ `WAITING_INPUT` rev 2 đến `WAITING_CONFIRMATION` rev 4, giữ Skill SQL, dùng 2 COUNT + 2 GENERATE, 3.325 input/75 output tokens cho GENERATE, 6 µUSD, tất cả `SETTLED`. Browser assertion ban đầu dùng tên heading cũ. Đường Web thật đã mở editor, sửa tên, cập nhật, rồi tải lại proposal rev 2 với cùng Skill SQL. Bước edit dùng số lần gọi provider bằng 0. Learning Owner đã thu hồi proposal rev 1, giữ rev 2 `PREPARED`. |
| Gemini 503 trước đó | **PASS recovery.** Browser đọc lại conversation và hiển thị thông báo lượt sẽ không tự gửi lại, kể cả sau reload. Request `c88e8213-959b-87f6-8793-cd2c47862647` giữ đúng một COUNT đã settle và một GENERATE `UNKNOWN / SENT`, reservation 5 µUSD, observed cost `NULL`. Grant A mới dùng cuộc hội thoại và request IDs riêng sau khi cooldown qua. |
| Native Owner CREATE | **PASS real effect.** Một click xác nhận Web nhận HTTP 202 cho task rev 6, proposal rev 2, control epoch 2, operation `6c5f50aa-c78c-8d6f-8f1e-54f444c6cf0a`. AI `COMPLETED`, Learning `COMMITTED`, command `4cecda53-5ef5-83e0-b8f8-56bfaec78284` có đúng một native `CREATE` receipt, commit proof và Owner readback. Web GET, mở và reload My Roadmap `e02ba31f-2f4e-4ced-80f1-cbf888cbdddd` rev 1. Title và thứ tự canonical placements khớp proposal. AI journal ghi 0 provider attempts, 0 jobs ngoài exact task trong grant, chỉ một Owner command commit. Historical readback command `454a394e-93c0-8b3a-9438-187208959639` pass riêng. |

**Verification.** AI build exit 0. Hai lượt regression cho grounding/Operator/grant và capability/dispatch/worker lần lượt 226/226 và 199/199, có test grant chạy ở cả hai lượt. Test capability khóa lane đối diện trước khi đọc journal hoặc gọi transport. Browser readback cho 503 và historical CREATE pass lại. Independent review phát hiện dispatcher và worker cần dùng cùng lane scope với admission. Bản sửa chuyển lane từ job kind vào cả hai đường. Review xác minh Owner cần profile đang cấu hình để kiểm freshness của proposal. Cùng exact grant marker trên AI và Learning giữ profile đọc được, khóa physical provider dispatch và giới hạn native write đúng tuple. Browser dùng Learner thật. Các lượt chat và clarification gửi qua BFF bằng session của browser, còn edit/confirm dùng UI controls.

**Phạm vi còn lại.** F6/G2 `NOT ACCEPTED`, G1 `PARTIAL`, G3 `TECHNICAL PARTIAL`. Điều kiện mở lại F6 và Auth `/session` giữ tại optimization plan. Functional closure bám freeze v1 do PO đã duyệt trước Phase 2. Companion-origin CLONE và Agent APPEND/A5 có evidence lịch sử với phạm vi riêng và chưa được nối vào browser profile v1 tại thời điểm freeze. Native manual CLONE giữ evidence riêng. Latency, chất lượng phản hồi, full qualification, human validation và production readiness giữ các gate riêng. [Phạm vi v1](../ai-agent/AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md)

**Runtime bàn giao.** Các phiên hữu hạn đã dừng sau khi có bằng chứng. Web, Learning và AI trên loopback tiếp tục phục vụ history/readback. Playwright kiểm lại task vừa hoàn tất và My Roadmap sau khi gỡ grant Apply, đạt 1/1. Inference mới cần grant Development hợp lệ. Owner Apply cần quyền exact mới cho từng effect. Các phiên verification giữ nguyên `.env`, provider/fallback policy, 503 UNKNOWN và grants lịch sử.
