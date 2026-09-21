# Phase 14–15 — Minimal path, next action và goal closure

**Status:** `IMPLEMENTED — TECHNICAL EXIT GATE PASSED; PHASE 16 READY`  
**Ngày:** 2026-09-07  
**Baseline khảo sát:** `d228bbbbdd615d869baace018fe7c7243e715187`; implementation evidence cập nhật ngày 2026-09-07 trong [README](./README.md) và [WALKTHROUGH](./WALKTHROUGH.md).  
**Authority:** [Roadmap](../../roadmap/ROADMAP.md). Một đợt triển khai, hai checkpoint bắt buộc; không renumber lịch sử.

## 1. Problem, outcome và boundary

Learner chưa có một journey thống nhất từ knowledge gap đến hành động thực hiện được. Path hiện dựa trên course-version items; recommendation có thể chọn enrollment mới nhất và snapshots ngoài active goal.

**Outcome:** từ một published goal pack, learner nhận tập learning units cần thiết, hiểu lý do giữ/bỏ/blocked, thực hiện next action và thấy goal achievement dựa trên claim evidence. Course vẫn kiểm soát content/commercial access; course completion không quyết định goal achievement.

- **Checkpoint 14:** path đúng, truy cập unit được, giải thích được coverage/prerequisite/access.
- **Checkpoint 15:** next action và goal closure dùng chính context của path; evidence, correction và goal switch cập nhật cả journey.
- **Scope:** learner đã biết code, một pack backend retry/idempotency/error reasoning. Một deterministic baseline, không tối ưu toàn cục.
- **Owner:** F1 ở checkpoint 14; F2/F8 ở checkpoint 15. F4/F5 vẫn thuộc Phase 13; defect producer trả Phase 10/11/12.
- **Không gồm:** AI/Agent, graph database, optimizer, personalization nghiên cứu, career subsystem, redesign toàn app, measurement/study Phase 17–19.

Technical closeout evidence is recorded in [README](./README.md) and [runtime evidence](../../evidence/phase-14-15/phase-14-15-runtime-2026-09-07.md). Full browser/accessibility acceptance remains the explicit Phase 16 entry gate and is not silently folded into this phase.

## 2. Source baseline và dependency thực

| Source / record | Hiện trạng có liên quan | Hệ quả cho plan |
|---|---|---|
| [Phase 13 record](../phase-13/README.md), [runtime evidence](../../evidence/phase-13/phase-13-runtime-2026-09-07.md) | Published pack và Web activation đã có evidence; runtime mới chứng minh empty state. Producer verification còn pending. | Không coi `READY` của endpoint hoặc ba claim UNKNOWN là knowledge-state gate đã đạt. |
| [Knowledge policy](../../../packages/types/src/knowledge-state.ts) | Có ba trục claim state; còn vấn đề selection evidence cũ/mới, freshness và delayed evidence exclusion. | Sửa ở owner 13 trước khi dùng để prune/đạt goal. |
| [KnowledgeStateService](../../../services/learning-service/src/foundation/knowledge-state.service.ts) | Objective/practical còn quy tổng điểm vào nhiều criteria; retrieval dùng metadata item hiện tại; fingerprint/snapshot chưa bao trùm mọi input có nghĩa. | Cần criterion-level provenance và revision đáng tin; consumer không tự xây policy thay thế. |
| [Foundation controller](../../../services/learning-service/src/foundation/foundation.controller.ts) | Goal pin pack có sẵn; legacy gap projection/path/recommendation vẫn có flow riêng. Retrieval authoring/due checks chưa đủ để tự coi mọi server-graded attempt là proof. | Giữ goal activation/access patterns; chốt producer trust trước, rồi cutover learning journey. |
| [Learning schema](../../../services/learning-service/prisma/schema.prisma) | Có GoalPlan, KnowledgeStateProjection, LearnerPathSnapshot, RecommendationSnapshot, LearningJourneyEvent. Path snapshot bắt buộc legacy pathVersionId, unique theo goal/path version. | Không giả pack ID thành legacy path ID; cần representation và revision phù hợp. |
| [Goal-pack controller](../../../services/course-service/src/goal-pack/goal-pack.controller.ts), [internal snapshot](../../../services/course-service/src/internal/internal.controller.ts) | Có unit DAG, published versions và direct unit access. Publish retire version trước; current unit/snapshot flow chỉ nhận PUBLISHED. Mapping tới producer criteria chưa được kiểm tra đầy đủ. | Pin version; retire phải hiện rõ; bổ sung action references kiểm chứng được, không match bằng mô tả. |
| [Legacy policies](../../../packages/types/src/learning-foundation.ts) | Có ordering/priority patterns; path cũ theo skill/course, cycle fallback chưa fail-closed. | Reuse kiểu pure policy; không dùng nguyên semantics cũ. |
| [Onboarding](../../../apps/web-client/src/components/learning/goal-onboarding.tsx), [foundation panel](../../../apps/web-client/src/components/learning/learning-foundation-panel.tsx) | Local selection và nhiều fetch riêng; refresh theo goal category chưa đủ khi đổi plan/pack cùng category; action target chưa thành hành trình. | Server context là authority; một surface có targets và refresh rõ. |

### Gate đầu vào G13 — đóng trước khi bật pruning/closure

Không audit lại toàn bộ Phase 8–12. Chỉ xử lý những dependency sau và ghi evidence vào record của đúng owner. Có thể chuẩn bị contract/fixture của 14–15, nhưng không close checkpoint 14 dựa trên projection chưa đáng tin.

| Gate | Việc cần xác nhận / sửa tại owner | Evidence để qua gate |
|---|---|---|
| G13-A — Requirement mapping | Phase 13 + Course owner: từng criterion trỏ đúng objective item/practical rubric; tách demonstration criteria khỏi delayed verification. Pack hiện có retrieval criterion cùng `requiresDelayedRecall` cần được curate lại, không tự hạ chuẩn trong consumer. | Published definition có mapping tới unit và producer thật; không có criteria rỗng/unmapped hoặc vòng phụ thuộc content → proof → content. |
| G13-B — Producer interpretation | Phase 13 đọc itemResults/criterion results và effective correction chain; không dùng điểm tổng, verifiedAt, tags rộng hoặc item metadata mới thay provenance cũ. Phase 12/13 kiểm chứng author trust, due time, delayed independence và exclusion. | Mỗi producer có positive và excluded case; mới fail không bị pass cũ che; PERSONAL/OUTCOME/learner-authored answer không làm ready. |
| G13-C — Consistency | Phase 13 sửa consistent read, fingerprint, freshness và immutable historical decision; các gap/mastery write/read hiện hành không tạo authority khác. | Cùng semantic input cho cùng revision; correction/version/freshness đổi kết quả và revision khi cần, không ghi đè snapshot cũ; concurrent goal switch không lẫn goal. |
| G13-D — Runtime | Owner 10–13 chứng minh evidence → claim-state qua Web/Kong/owner service, kể cả delayed verification có nguồn tin cậy. | Record ghi rõ producer, revision, requirement/policy, expected/actual, giới hạn fixture. F4/F5 được disposition đúng scope; không chỉ thêm unit tests rồi gọi runtime PASS. |

Nếu một gate đòi thay capability đáng kể, reopen phase sở hữu và hoàn thành nó trước. Đây không phải một nhánh knowledge engine mới trong Phase 14.

## 3. Technical approach và lựa chọn

| Phần | Reuse code/library/tool | Domain logic cần viết | Lý do / phương án không chọn |
|---|---|---|---|
| Context và persistence | NestJS, Prisma/Neon, GoalPlan, snapshot/event patterns | Versioned journey context, fingerprint, optimistic stale-context check | Không cần Redis, Kafka invalidation hoặc CQRS framework cho recompute-on-read. |
| Pack và eligibility | Course internal APIs; Learning enrollment owner; Kong/AuthGuard | Batch owner snapshots và reason codes | Không đọc chéo database; goal selection không cấp entitlement. |
| Minimal path | `@lms/types`, Map/Set, existing DAG validation patterns | Coverage, prerequisite closure, stable topological ordering, pruning | Pack curate nhỏ: DFS/Kahn đủ; graph library/database hoặc optimizer tăng complexity, không giải quyết gap dữ liệu. |
| Next action | Existing priority-policy style, attempts/submissions/reviews/retrieval | Deterministic candidate eligibility + priority + tie-break | Chưa có nhu cầu agent chọn tool hay ML ranking. |
| UI | Next.js/React, server actions, existing unit player/check/practical/review surfaces | Shared context refresh, navigation/focus, waiting/blocked explanations | Không thêm router/state-management/UI library. |
| Verification | Vitest, existing service tests, Playwright/axe | Tests theo invariant và production journey | Không tạo phase-specific server, toolchain hoặc simulated learning engine. |

Next.js `revalidatePath` dùng được để invalidation route ở server, nhưng không thay việc cập nhật selection/state của React sau mutation. Plan yêu cầu explicit context refresh và bỏ response cũ ở client. [Next.js documentation](https://nextjs.org/docs/app/api-reference/functions/revalidatePath).

## 4. Contracts đề xuất

Các tên mới dưới đây là thiết kế cần triển khai, không phải API đã tồn tại. Giữ envelope `ApiResponse<T>` và kiểu `code` hiện có; backend protected routes qua Kong, internal routes dùng `x-internal-secret`.

### 4.1. Một context cho toàn journey

Context chứa `goalPlanId`, `packVersionId`, requirement hash/version, knowledge-state revision, path-policy version và path revision. Journey response bổ sung action-policy version, evaluatedAt và thời điểm cần refresh tiếp theo nếu có due/freshness boundary.

- Đề xuất `GET /api/learning-journey/current`: trả context, claim summary, path decisions, next action hoặc waiting/blocked reason, achievement decision.
- Knowledge-state service vẫn là authority của claim state; journey chỉ tiêu thụ result, không tính lại mastery.
- Recompute-on-read với batch queries. Owner network calls ở ngoài Neon transaction; đọc Learning inputs nhất quán, kiểm tra lại active goal/context trước lưu. Context đổi giữa chừng thì retry hữu hạn hoặc trả stale-context, không gắn result goal cũ vào goal mới.
- Fingerprint path bao gồm requirement/knowledge revision, unit mappings, eligibility/lifecycle và policy inputs ảnh hưởng quyết định. Due time/expiry có refresh boundary; không cache vô hạn chỉ vì chưa có evidence mới.
- Command thay đổi journey nhận expected context/revision và idempotency key theo pattern hiện có. Client không gửi computed readiness, target standards hoặc achievement boolean.
- Chỉ truyền evidence references/reasons cần hiển thị; không đưa answer key, raw responses hoặc reviewer notes riêng tư vào journey DTO.

### 4.2. Owner và persistence

| Owner | Thay đổi có giới hạn |
|---|---|
| Course | Published unit/prerequisite/claim mapping và references tới check/task/verification definition. Internal metadata snapshot không gọi ngược Learning để tính entitlement. Validate references tại publish/preflight qua owner API nếu khác service; không distributed DB join. |
| Learning | Goal context, knowledge interpretation, learner evidence, path/action projections, unit engagement/resume và achievement decision history. Evidence producer vẫn giữ ownership hiện hành. |
| Web | Render result, thực hiện action, yêu cầu refresh; không tính confidence, prune hoặc mark goal achieved. |

Mở rộng `LearnerPathSnapshot` bằng explicit representation cho goal-unit path và các version/revision refs. Legacy `pathVersionId` chỉ có nghĩa với legacy representation; sửa constraint phù hợp, không nhét pack UUID hoặc sentinel vào field đó. Lưu immutable snapshot theo semantic revision; current pointer không phải nơi ghi đè lịch sử.

Unit engagement lưu opened/resume/acknowledged theo learner/goal/unit version, chỉ phục vụ điều hướng. Không tạo mastery evidence từ việc bấm “đã đọc”. Achievement decision có history, source context và evidence refs; current achievement có thể thay đổi khi correction làm mất đủ chuẩn. Trạng thái active goal và achievement là hai việc riêng: goal đạt vẫn hiển thị cho đến khi learner chủ động chuyển goal.

Migration dùng flow Prisma hiện có, theo đúng owner Neon database. Không cần giữ semantics dữ liệu dev cũ; vẫn giữ API thương mại/completion và migration history. Schema/route cụ thể được rà lại ở slice đầu, không mở service mới.

### 4.3. Lifecycle và eligibility

- Default: pack version đã pin bị RETIRED/không còn hợp lệ → `PACK_RETIRED`/blocked và đề nghị chọn published version rõ ràng; không tự đổi sang latest. Historical explanation còn đọc được.
- Kiểm tra published course/version, unit ownership/version và current enrollment/access từ owner. Network failure là `ELIGIBILITY_UNAVAILABLE`, không giả `NOT_ENTITLED` hay cho phép truy cập.
- Action route kiểm tra lại quyền tại thời điểm thực thi. Snapshot không phải access token; revoked access giữa render và click phải bị chặn.
- Paid/unenrolled flow trỏ tới enrollment/checkout hiện có khi phù hợp; không tự enroll qua goal activation. Pilot có thể dùng free published dev container đúng nội dung để không phụ thuộc payment provider.
- Không đặt TTL tùy ý cho content/skill. Freshness dùng published requirement và owner lifecycle; thiếu mapping/config được giải thích là blocked.

## 5. Policy của checkpoint 14

1. Resolve active pinned goal và published unit graph; validate missing references/cycles trước projection.
2. Lấy canonical claim states. Map requirements tới units bằng stable keys; không text matching, không suy claim từ course completion.
3. Xác định units cần cho claims chưa demonstrated và closure của prerequisite knowledge. Prerequisite ngoài target claims vẫn phải có mapping/proof rõ; không coi tập mapping rỗng là “đã biết”.
4. Unit chỉ được bỏ phần instruction khi **tất cả coverage liên quan của unit** đã `DEMONSTRATED` hoặc `VERIFIED`, sufficient và current, không conflict. Unit phủ nhiều claims mà còn claim thiếu thì giữ. Self-report, UNKNOWN, STALE, INSUFFICIENT không cho phép skip.
5. Demonstrated có thể bỏ học lại instruction nhưng vẫn giữ action delayed verification theo requirement. Goal achievement không được suy từ path instruction rỗng.
6. Prerequisite chưa chứng minh phải nằm trong path trước dependent unit. Phân biệt thứ tự dạy với hard knowledge gate; gate chỉ áp dụng khi có published criterion/action thực hiện được trước đó. “Đã đọc” không chứng minh prerequisite.
7. Topological ordering với tie-break ổn định theo curated order và stable key. Cycle/missing prerequisite fail-closed có reason; không fallback arbitrary ordering.
8. Budget/capacity chia sessions/workload, không xóa required knowledge. Thiếu estimate thì báo unknown workload, không invent phút học chính xác.
9. Trả mọi keep/skip/blocked decision cùng requirement/evidence/prerequisite/access reason. Blocked unit không biến mất khỏi gap hay achievement.

“Minimal” ở đây là loại instruction thừa theo coverage/policy trong một pack curate; không claim nghiệm tối ưu toàn cục hoặc ít thời gian học nhất. Nếu cần chọn giữa nhiều alternative units vượt curated priority, defer hypothesis optimization sau baseline.

## 6. Policy của checkpoint 15

Tạo candidate từ cùng goal/path/context, rồi lọc eligibility trước priority. Mỗi action có loại, stable target, goal context, reason, due/wait metadata và route có thể thực hiện. Tie-break deterministic; không dùng enrollment mới nhất.

| Tình huống | Next action / behavior |
|---|---|
| Goal chưa pin hoặc pack invalid | Chọn/rebind pack có chủ đích; không recommend course ngẫu nhiên. |
| Có revision được yêu cầu cho claim đang cần | Mở đúng submission/review feedback để revise. |
| Có verification đủ điều kiện và đã due | Mở đúng verification item; OUTCOME và PERSONAL không vào mastery action. |
| Có retrieval TRAINING đến hạn và liên quan goal | Đưa vào review workload hữu hạn, không để overdue backlog chặn mãi required learning. |
| Có unit instruction cần học | Resume unit đang học còn relevant, hoặc unit eligible đầu theo path. |
| Unit đã acknowledged nhưng proof thiếu | Mở đúng check/practical task; không lặp “resume unit” vô hạn. |
| Submission đang chờ reviewer | `WAIT_REVIEW` cho claim đó; tiếp tục action độc lập khác nếu có. |
| Demonstrated, verification chưa due | `WAIT_UNTIL` với thời điểm/reason; cho học action độc lập, không tạo VERIFIED sớm. |
| Không có eligible action nhưng còn missing/conflict | `BLOCKED`/needs review với lý do và recovery phù hợp; không coi goal hoàn tất. |
| Mọi required claim đạt published achievement standard | Hiển thị achievement explanation và lựa chọn next goal; không tự chuyển goal. |

Priority mặc định: revision → due verification → phần retrieval training trong budget → instruction/check/practical theo path. Hard block áp dụng đúng phạm vi; một task chờ review không chặn unit độc lập. Chốt cap workload đơn giản trong policy version; không cần ranking research.

Default pack: demonstration = đủ objective/practical criteria; achievement cuối cần VERIFIED khi requirement yêu cầu delayed verification. Thiếu điều kiện verification thì báo chưa đủ, không tự đổi thành demonstrated-only. Correction/stale/conflict làm achievement hiện hành chuyển cần bổ sung evidence, giữ quyết định lịch sử. Không có side effect vào certificate, course completion hoặc entitlement.

## 7. Ordered implementation slices

Mỗi slice theo research phần còn chưa rõ → implement nhỏ → verify. Danh sách file là khu vực dự kiến, không yêu cầu chia theo file.

| Slice / dependency | Công việc và file chính | Acceptance / verification phải chạy khi implement |
|---|---|---|
| J00 — G13 | Re-audit đúng gates mục 2; sửa/verify tại owner và cập nhật Phase 13 record. | Criterion evidence, delayed trust, correction và consistent revision đã có proof; không mở pruning trước gate. |
| J01 — sau J00 | Curate pack/action mappings, prerequisite knowledge, achievement requirements; Course goal-pack/internal controllers và owner seed/authoring. | Published pack đủ instruction/check/task/verification references; learner mới mở trực tiếp từng unit được với entitlement thật. |
| J02 — sau J01 | Shared journey contracts/policies trong `packages/types/src`; Learning schema/service orchestration, snapshot revisions và batch eligibility. | Same context deterministic; missing owner data fail-closed; concurrent goal switch không lưu nhầm snapshot. Schema/client/migration nhất quán. |
| J03 — sau J02 | Minimal path policy + unit direct access/lifecycle; tests riêng dưới package/service `test/`. | Matrix unknown/demonstrated/partial/conflict/stale/multi-claim/prerequisite/cycle/budget; mỗi quyết định có reason. |
| J04 — sau J03 | Path UI và engagement/resume trong foundation panel, onboarding, existing server actions/unit player. | Hai learner khác evidence thấy path khác; click mở đúng unit; đọc không đổi mastery; path/access/error states dùng UI được. **Checkpoint 14.** |
| J05 — sau checkpoint 14 | Candidate resolver, typed action targets, waiting states và achievement decision history trong Learning. | No eligible ≠ achieved; waiting không starvation; correction invalidates achievement; course completion không thay đổi. |
| J06 — sau J05 | Hợp nhất Web journey, refresh sau check/submit/review/retrieval; same-category goal switch, stale response rejection, retry context. | Evidence mới cập nhật state/path/action; browser back/resume và đổi pack cùng goal không hiện snapshot cũ. |
| J07 — sau J06 | Cutover legacy path/recommendation/gap entry points trong learning journey; compatibility views đọc canonical hoặc trả explicit unsupported context. | Không còn legacy UI/policy quyết định song song trong flow mới; callers thương mại không bị đổi contract ngầm. |
| J08 — sau J07 | Focused integration/UI regression, closeout và handoff 16. | Hoàn thành checkpoint 15 và exit gate chung; defect capability sửa ngay tại owner, không chuyển sang 16 để đóng sớm. |

Direct unit route hiện có: `apps/web-client/src/app/learn/unit/[unitId]/page.tsx`. Check/practical/review/retrieval dùng action/surface hiện hành và bổ sung target selection/deep-link khi thiếu; không tạo link giả tới route chưa tồn tại. Onboarding chỉ commit lựa chọn sau server success, không tự chọn pack đầu tiên thay learner.

## 8. Dev/test data và verification

### Chuẩn bị dữ liệu được phép

User đã cho phép seed và sửa/xóa dữ liệu **chỉ phục vụ dev/test** đang cản current flow, không cần giữ compatibility với semantics dev cũ. Khi implement:

1. Xác định đúng Neon project/branch/database của từng owner bằng metadata không chứa secrets; nếu target shared ngoài phạm vi được phép thì dừng phần mutation đó.
2. Lập manifest IDs, quan hệ/cascade, mục đích và cleanup trước mutation; không chạy broad reset/seed-all để “làm sạch”. Dùng seed entry point hiện có hoặc owner authoring APIs với scope rõ.
3. Seed definitions/content đúng backend domain có thể là system content dùng lâu dài. Learner attempts/reviews/achievement fixtures phải đánh dấu technical fixtures; không thành participant outcome.
4. Có thể sửa/xóa dev rows cũ có IDs xác định. Không xóa migration history; không đọc/ghi chéo database từ runtime service. Không điền sẵn path/knowledge/achievement mong muốn để chứng minh engine hoạt động.
5. Sau setup, core transitions được thực hiện qua owner APIs và Web; cleanup chỉ ephemeral test IDs. Giữ system seed có owner/version, không xóa content đang được dùng để demo.

Fixture matrix: novice UNKNOWN; demonstrated một phần; đủ demonstration/chờ delay; due delayed verification; newer failure/correction; reviewer conflict; stale requirement; no/revoked access; cùng goal category khác pack; learner khác; all required claims verified. Positive evidence phải có lineage hợp lệ, không chỉ cột score/verifiedAt.

### Checks dự kiến, chưa chạy trong lượt lập plan

- Policy Vitest: invariants mục 5–6, tie-break, no empty-coverage skip, correction, false-ready guard, waiting và stale context.
- Service tests/integration: tenant/learner isolation, published requirement authority, repeated mutation/idempotency, concurrent activation, immutable revisions, access recheck, owner unavailable. Kiểm tra cùng evidence/context cho gap/mastery/path không mâu thuẫn.
- Prisma validate/generate/migrate status/deploy chỉ ở Course/Learning có thay schema, trên đúng dev Neon target; không chạy all-service migration mặc định.
- Build/typecheck/lint package bị sửa tuần tự, từ shared types → affected owner service → Web. Chọn source-test config đúng repository; không dùng stale `dist` tests làm chất lượng source và không âm thầm bỏ failure.
- Playwright qua Web → Kong: activate → unit → check → practical submit/reviewer review → refreshed knowledge/path/action. Due-delayed fixture chứng minh final verification riêng; không giả thời gian browser là thời gian server.
- API tests chỉ bổ trợ authorization/contract; không gọi chúng là UI acceptance. Full cross-journey matrix thuộc [Phase 16 plan](../phase-16/PLAN.md).

## 9. Exit gate, risks và closeout

**Checkpoint 14:** G13 đạt; unit path dùng canonical claim state; prerequisites không mất; budget không cắt target; direct access/lifecycle đúng; keep/skip/blocked có explanation; UI có runtime evidence.

**Checkpoint 15 / exit chung:** learner thực hiện được learn → check/practice/review → knowledge update → next action; wait/due/correction/goal switch đúng context; goal closure có claim-level proof độc lập course completion; legacy authority đã cutover; không còn blocker integrity/access/capability trong scope.

Rủi ro chính và cách xử lý:

- **False skip/false achievement:** gate G13, conservative pruning, criterion provenance; không fallback điểm tổng khi dữ liệu thiếu.
- **Race giữa owner snapshots:** recheck active context và access lúc action; transient failure có retry hữu hạn; không giả distributed atomicity.
- **Lỗi mapping/content:** block với owner/action rõ; sửa definition thành published version đúng, không patch client requirement.
- **Scope phình do producer defect:** reopen owner 10–13, ghi handoff; không dựng pipeline evidence thứ hai.
- **Migration/cutover lỗi:** dừng journey write bị lỗi, giữ historical records và giải thích unavailable; rollback code/schema theo migration đã review, không fallback sang unsafe readiness policy hoặc reset toàn DB.

Khi close tạo `README.md` execution record và `WALKTHROUGH.md` trong thư mục này; cập nhật F1/F2/F8, capability register, roadmap và source/evidence links. Ghi riêng implementation, runtime acceptance, product validation, research evidence. Product/research không tự PASS vì fixture UI chạy được. Phase 14 có checkpoint record nhưng chỉ một closeout của đợt 14–15; không cần duplicate plan.

**Mở khóa:** Phase 16 sau exit gate chung. Closeout không tự cấp quyền triển khai phase sau.

## 10. Decisions cần duyệt cùng plan trước implementation

1. Giữ Phase 13 producer/consistency gate thực; sửa đúng owner trước khi bật pruning và achievement.
2. Dùng current/sufficient DEMONSTRATED để bỏ instruction đã chứng minh; final achievement theo published verification requirement, không theo empty path.
3. Pack retired → blocked và explicit rebind; không tự nâng version. Active-goal selection độc lập achievement history.
4. Một journey context và representation goal-unit snapshot; deterministic policy, reuse stack, cutover legacy learning flow có kiểm tra callers.
5. Dùng scoped Neon dev seed/cleanup theo quyền đã cấp; system content giữ được, fixture outcomes không là research evidence.

Đây là defaults đề xuất để duyệt cả plan, không cần xin phép từng function hoặc từng lệnh dev/test đã được ủy quyền.
