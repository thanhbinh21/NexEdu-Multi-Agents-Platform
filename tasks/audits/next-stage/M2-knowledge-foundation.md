> **HISTORICAL AUDIT / REGISTER ONLY - final reconciliation 2026-10-10.**
> Current product direction, phase dependencies and next work package are defined only in [NexEdu Master Plan](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md). Old authority/status/model/backlog statements below describe their dated scope; do not resume them. Historical technical findings, acceptance limitations and closure evidence are preserved.

# M2 — Knowledge Foundation đủ dùng và duy trì được

> **Current reference reconciliation — 2026-10-04:** M2 CLOSED, O1–O4 v6 supported-live, exact promotion/versions/history và limitations giữ nguyên. [Master Roadmap §4](../../../docs/roadmap/MASTER-PRODUCT-ROADMAP.md#4-progression-và-dependency) giữ progression M1–M9: M4 closure reconciliation/NOT CLOSED; M5–M9 chưa mở. M5 AI/Agent và M7 evaluation references cũ remap thành M5 bounded AI, M6 hardening, M7 Agent decision, M8 selected Agents, M9 conditional coordination/evaluation. Các câu stage chưa authorize dưới đây giữ trạng thái đúng ngày, không override authorization mới hơn ở roadmap; không thay gate/closure M2 hoặc mở scope/study mới.

> **Historical authority note — cleanup 2026-10-02:** record này giữ audit/implementation/evidence đúng ngày và closure của stage; baseline/checkpoint cũ không phải current product state. Current progression: [Master Roadmap](../../../docs/roadmap/MASTER-PRODUCT-ROADMAP.md#authority-map), M1–M3 CLOSED, M4/M5 chưa mở. References tới tài liệu superseded đã chuyển sang phần tối thiểu còn giữ; historical acceptance/residual nằm tại M1 §16.

## CLOSED — 2026-10-01 (Product Owner promotion approved)

- **M2 CLOSED.** S1–S7 DONE; S3/S5 không reopen. Technical acceptance tại §16.1 và Product Owner approval hoàn tất toàn bộ Exit Gate §18. Không mở M3/M4/M5.
- **Product Owner decision — 2026-10-01:** Người dùng duyệt: “Tôi duyệt O1–O4 v6 là supported-live scope đầu tiên của NexEdu Knowledge Foundation theo đúng giới hạn đã ghi trong M2.” Scope là người đọc được biến/điều kiện/array cơ bản, có bridge HTTP/JS/JSON/Promise miễn phí; deterministic self-check lưu account history, không VERIFIED/mastery, không chấm cá nhân theo SLA. Coordinator đóng M2 theo quyết định này và evidence §16.1.
- **Serving:** `GOAL_PUBLIC_WEB_API_FOUNDATION`, owner `nexedu-foundation-platform`; v1/v2/v4/v5 RETIRED, v3 WITHDRAWN, v6 `0b4a8f5d-b0c4-4abc-a481-3574fe930b5b` PUBLISHED. Admin UI save/reload→review đúng content hash→publish; không seed/SQL để pass. Export mới lưu existing recovery JSON: 6 versions/23 units, không learner answer/credential. Toàn bộ unit không Course pin.
- **Fresh checks:** Xem §16.1 bên dưới. Guest v6 O1–O4 sai→đúng; learner mới v6 O1–O4 save→reload; learner cũ luyện v5 retired, giữ pin/history; withdrawn v3 chặn nội dung và replacement v6. Kong auth/privacy/duplicate/conflict/CAS và owner DB parity PASS. Course/Learning build, Web typecheck, final 6 focused files/90 tests PASS.
- **Runtime:** existing Compose/Kong/Kafka và verified Neon development targets. Web session 95484; Auth watch 29867; Course built start 41183; Learning built start 26754. Direct/Kong readiness 200. Windows watch reload EPERM nên Course/Learning dùng normal build/start. Kafka topic/TimeoutNegativeWarning còn warning, không tái hiện Auth P1011. Không migration/seed đang chạy.
- **Data:** First learner 7 attempts, goal `5ee279f7-4981-4a95-852b-7f9586d9c086` giữ v5, 4 projections UNKNOWN/verified=false. New learner 4 v6 SELF_REPORTED/affectsMastery=false attempts, không cross-user goal link. Không xóa history/regrade/chuyển mastery.
- **Files trong resume:** canonical content; structured editor locator; Unit remount/source date label; Course snapshot isFoundation/retired grading; Learning snapshot type/attempt validation; existing regression tests; recovery JSON; tài liệu này. Giữ dirty tree, không reset/revert/commit. Coordinator đã đọc/reconcile scoped subagent handoffs; không còn mutation task.
- **Closure scope:** O1 HTTP exchange, O2 success/empty/error UI states, O3 request race/context guard, O4 cancel/retry/reconciliation có giới hạn trên v6 là supported-live scope đầu tiên. Internal review không independent/expert verification, legal blanket hoặc proof human learning effectiveness; broader Web/backend production/job-ready/AI ngoài scope. M3 cần authorization riêng, chưa mở. Lượt closure chỉ cập nhật tài liệu/roadmap, không đổi code/runtime/data; dùng acceptance của cùng resume tại §16.1, không claim rerun mới.

### Historical handoff trước resume (superseded bởi record trên)

- **Pause state:** Người dùng yêu cầu dừng implementation. Lượt này chỉ cập nhật handoff; không tiếp tục slice, không thay code/data/runtime, không mở M3 và không cleanup rộng.
- **Current slice:** S7 — scoped acceptance, **IN PROGRESS**. S1, S2, S4, S6 cũng còn **IN PROGRESS**; S3 và S5 **DONE**. Không có slice nào mới hoàn thành.
- **Completed work:** Admin đã restore v3 thành v5 draft, giữ O4 correction, ghi review nội bộ đúng revision và publish v5. v4 được retire; v3 withdrawn có reason. Admin export đã được lưu thành `scripts/seed/foundation-recovery/goal-public-web-api-foundation-history.json` (5 version, **19 units**, không learner attempt/credential). Hai lần `pnpm.cmd seed:foundation` chạy thành công trên target development đã verify; lần thứ hai khôi phục `insertedVersions: []` và giữ v5 PUBLISHED.
- **Slices:** S1 boundary/runtime **IN PROGRESS**; S2 O1–O4 content/example/practice/feedback trong canonical v5 và internal review **IN PROGRESS**; S3 Admin create/edit/review/publish/lifecycle/export/reseed **DONE**; S4 guest/learner deterministic self-check **IN PROGRESS**; S5 correct/replace/withdraw/restore **DONE**; S6 old-version notice/history **IN PROGRESS**; S7 **IN PROGRESS**.
- **Files changed this resume:** `services/course-service/test/goal-pack/goal-pack.controller.test.ts` (mocks/expectation theo publish transaction hiện hành); `tests/seed/canonical-producer-contract.test.ts` (bỏ ngày/source association obsolete, kiểm nguồn RFC 9110 đúng claim O4); new `scripts/seed/foundation-recovery/goal-public-web-api-foundation-history.json`; this handoff. Implementation files và migration đã dirty từ lượt trước được giữ nguyên, không reset/revert. Lượt re-pause hiện tại chỉ sửa handoff này.
- **Latest code/data/runtime state (last observed during resume; not rechecked in this re-pause):** `GOAL_PUBLIC_WEB_API_FOUNDATION` là NexEdu Foundation-owned; DB version state đã được Admin xác nhận v1/v2 **RETIRED**, v3 **WITHDRAWN**, v4 **RETIRED**, v5 **PUBLISHED**. v5 có 4 unit O1–O4, không Course pin. v3 bookmark hiển thị withdrawal reason và link cụ thể sang v5 sau khi Course được restart. Hai migration M2 đã apply; lúc handoff trước không có migration/seed đang chạy. Web :3000, Auth :3001, Course :3002, Learning :3006, Kong :8000 từng trả READY. Course được báo đang chạy bằng `pnpm.cmd --filter @lms/course-service dev` (exec session 96296); trạng thái hiện tại chưa kiểm tra lại và không bị lượt này tác động.
- **Verification already available:** Course build PASS. Focused tests PASS: 4 files, 43 tests (`goal-pack.controller`, `canonical-content`, `canonical-producer-contract`, `foundation-practice`). Playwright: Admin restore/edit/review/publish/export; guest đọc Foundation và làm đúng O4, deterministic feedback, không lưu attempt; learner host `127.0.0.1` làm O1 sai, UI báo attempt cần xem lại; v3 bookmark chuyển notice → v5. Auth/Course/Learning `/readyz` từng trả 200. Seed output xác nhận v5 giữ nguyên. Chưa có direct DB read-only audit attempt/version parity sau các journey.
- **Work in progress / exact next step:** Khi người dùng yêu cầu resume, trước tiên kiểm tra readiness hiện tại; hoàn tất learner acceptance O1 đúng rồi reload để chứng minh attempt/progress tiếp tục; chạy guest/learner practice O2 và O3; read-only kiểm `foundation_practice_attempts` để đối chiếu attempt v3 cũ còn nguyên, attempt O1 v5 mới là self-check/không mastery, và API/DB version state khớp. Sau đó kiểm negative auth/privacy và các Exit Gate còn lại ở §18; cập nhật evidence/S1–S7 và chỉ mark CLOSED nếu toàn bộ gate đạt. Không xóa attempt đã tạo hoặc silent regrade.
- **Resume context/commands:** repo root `F:\khoaluan_final\nexedu`; khi resume, kiểm `http://localhost:3001/readyz`, `:3002/readyz`, `:3006/readyz`; nếu Course watch đã dừng, chạy `pnpm.cmd --filter @lms/course-service dev`. Build: `pnpm.cmd --filter @lms/course-service build`. Focused checks: `pnpm.cmd exec vitest run --pool=threads --maxWorkers=1 services/course-service/test/goal-pack/goal-pack.controller.test.ts services/course-service/test/goal-pack/canonical-content.test.ts tests/seed/canonical-producer-contract.test.ts packages/types/test/foundation-practice.test.ts`. Safe reseed chỉ nếu cần đồng bộ source: `pnpm.cmd seed:foundation`; script kiểm tra Neon dev targets read-only trước import/seed, không overwrite Admin-authored v5. Browser tabs trước đó: 0 Admin `localhost`, 6 withdrawn-v3 bookmark/learner host `127.0.0.1`, 8 Guest `127.0.0.2`; trạng thái tab hiện tại chưa kiểm tra.
- **Warnings:** Learner journey đã tạo một attempt sai O1 trên v5 ở `127.0.0.1`; xác minh DB trước khi tạo thêm attempt, không xóa evidence. Internal review không phải independent/expert verification; O1–O4 chưa supported-live. Course restart log có Kafka topic creation error và `TimeoutNegativeWarning`; service từng READY, cần xem log nếu readiness đổi. Admin development credential đã được xoay trước lần đăng nhập; không ghi secret. M2 **không CLOSED**; giữ nguyên working tree. Không service nào được lượt re-pause này bật hoặc dừng.

Ngày audit: **2026-09-29**. Trạng thái tại thời điểm audit: **AUDIT + PLAN; chưa implementation; M2 chưa DONE/CLOSED**.

Đầu vào: [M1 CLOSED / D01–D11](M1-product-commitment-and-platform-responsibility.md), [Master Product Roadmap](../../../docs/roadmap/MASTER-PRODUCT-ROADMAP.md). Yêu cầu audit M2 của người dùng mở phạm vi audit này; các câu “M2 chưa được mở” trong record M1 là lịch sử. Không thay quyết định M1, không tiếp tục Plan 3, không mở M3/M4/M5.

## 1. Audit conclusion

**Verdict: READY FOR M2 IMPLEMENTATION.** PD01–PD02 đã được giải quyết theo quy ước người dùng: NexEdu cung cấp và chịu trách nhiệm Foundation; một Admin/content maintainer có chuyên môn được kiêm biên soạn, review nội bộ và duy trì. Không yêu cầu reviewer độc lập, tên cá nhân, backup hoặc giờ/tuần để bắt đầu M2. Auth readiness vẫn là limitation riêng của authenticated runtime acceptance; không cần đóng Plan 3 để triển khai sau authorization.

**Đề xuất ưu tiên:** hoàn thiện một đường free “Đọc và xử lý request/response của một màn hình Web dùng JavaScript”, gồm HTTP tối thiểu, phân biệt kết quả API, request race và recovery có giới hạn. HTTP được bổ sung như nền chung và một outcome nhỏ có thể học độc lập, không mở giáo trình HTTP toàn diện. O1 là ứng viên supported-live đầu tiên; O2–O4 tiếp nối trong cùng M2. Không quảng bá toàn bộ Web path hoàn chỉnh nếu mới O1 đạt gate.

Lý do không chỉ giữ bốn Unit hiện có: nội dung hiện tại là scaffold giải thích hữu ích, chưa có đủ dữ liệu bài tập, hướng dẫn thao tác, worked solution, feedback và prerequisite để thực hiện trọn lời hứa. Cần hiện thực ownership của NexEdu độc lập Creator/Course, kiểm nguồn/quyền dùng phù hợp và hoàn thiện vòng correction/withdrawal. Đề xuất bổ sung theo gap, không lấy số Unit hay seed làm mục tiêu.

Java Core, Backend và Database là ứng viên hợp lệ dù chưa có corpus đầy đủ. Chưa đưa chương trình riêng của chúng vào M2: chưa có demand evidence đủ để ưu tiên hơn nhu cầu Web đã chọn tại M1; prerequisite/lab/editorial burden cao hơn và không trực tiếp lấp gap của đường Web ưu tiên. Không dùng thiếu reviewer riêng để loại domain. Đây là quyết định sequencing có thể xem lại, không khóa tầm nhìn vào JavaScript. Backend retry có quan hệ tốt với research nhưng không tự trở thành foundation supported-live hoặc thay study baseline.

Chưa outcome nào được audit này nâng thành supported-live. `PUBLISHED`, API `200`, producer `READY`, test PASS và `reviewedAt` không đủ. Vòng M2 mặc định là **knowledge → example → practice/test → feedback → update/correction**, do Admin/content maintainer NexEdu thực hiện. Được tổng hợp tài liệu chính thức/nguồn ngoài phù hợp, không cần tự phát minh kiến thức. Nội dung và đáp án cần được kiểm thực tế trước promotion; không cần second-reviewer sign-off. Bài làm chưa chấm phải nói rõ; không claim “independently/expert verified”.

### Quy ước được chấp thuận sau audit

Chỉ đạo trực tiếp của người dùng là mặc định xuyên suốt M2: một người có thể vừa là Admin, content maintainer và reviewer nội bộ có kiến thức/kinh nghiệm công nghệ. Đây là product assumption được chấp thuận cho đồ án, không phải suy luận từ permission hoặc fixture. Quy ước này thay yêu cầu xác nhận tên người, reviewer độc lập và capacity từng được đề xuất trong M2; giữ record M1 như lịch sử. Không hỏi lại owner/reviewer/capacity trừ quyết định sản phẩm mới như hứa chấm cá nhân theo thời hạn hoặc xác minh độc lập. Lượt làm rõ này chỉ sửa audit/plan, chưa implementation và chưa chạy lại runtime/tests.

## 2. Baseline/revision và working-tree state

- HEAD: `b57bccc4f4fbac2ff8789df45278f9fff9dece04`; baseline thực tế là **HEAD + dirty working tree**, không phải commit này riêng lẻ.
- Trước khi tạo hồ sơ M2: `git status --porcelain=v1` có **252 entries**; entries thư mục untracked không tương đương số file. Tracked diff: **188 files, 7954 insertions, 2925 deletions**. Bao gồm source, schema/migration, UI, canonical seed, tests và audit trước đó. Tất cả là thay đổi có sẵn, không phải output M2.
- Chỉ tạo và cập nhật hồ sơ này. Không sửa source/test/ENV/schema, không seed/reseed/reset/migrate, không sửa hay xóa acceptance/fixture/history, không commit. Không start/stop/restart service để làm audit pass.
- Runtime kiểm tra ngày 2026-09-29, khoảng **16:30–16:34 UTC / 23:30–23:34 Asia/Bangkok**. Process đang chạy không có build attestation gắn với HEAD; vì vậy behavior runtime được ghi riêng, không khẳng định mọi byte source được process nạp.
- Hash SHA-256 của các file trọng yếu đã đọc, để tránh dùng HEAD thay cho revision thực tế:

| File | SHA-256 |
|---|---|
| `scripts/seed/canonical-content.ts` | `6e376e87092223005f2794dd5e89119b982fd83a4248b19cfd682b19acf7e193` |
| `scripts/seed/canonical.ts` | `e214ec3bc36e6555e8bcb9b2c3f168292ce9588febfbcd061655d28a17c0e4dc` |
| `services/course-service/src/goal-pack/goal-pack.controller.ts` | `0cf6f8b51c641bb70c5426d3cb48771187bdb8fa0c654ad9ccf5a3d011ea8644` |
| `services/learning-service/src/foundation/foundation.controller.ts` | `216b069133e76070dfc95d1e9a31b2d47b09b51c53095ed8c87da210160a6d03` |

## 3. Evidence register

Nhãn sử dụng: **SOURCE** = quan sát source/schema/test; **HISTORICAL ACCEPTANCE** = kết quả của record có ngày; **CURRENT RUNTIME** = kiểm tra mới, chỉ đúng route/scenario được ghi; **PRODUCT GAP** = thiếu trách nhiệm/value hoặc chưa đủ bằng chứng; **PROPOSED** = phương án chưa được duyệt/triển khai; **UNKNOWN** = chưa có bằng chứng kết luận. Policy/ADR là contract, không là bằng chứng thực thi.

| ID | Loại / vị trí | Evidence sử dụng và giới hạn |
|---|---|---|
| E01 | Contract: [M1 §§4–15](M1-product-commitment-and-platform-responsibility.md), [Master Roadmap §§1–8](../../../docs/roadmap/MASTER-PRODUCT-ROADMAP.md) | D01–D11 giữ nguyên; M2 được xét domain mới; free path, accountability, bounded claims và continuity là điều kiện. M1 CLOSED không chứng nhận supported-live. |
| E02 | Contract: [M1 product contract (migrated)](M1-product-commitment-and-platform-responsibility.md), [M1 product contract (migrated)](M1-product-commitment-and-platform-responsibility.md), [Charter](../../../docs/research/CHARTER.md) | Audience code-literate; Course là resource/container; tự học khác evidence/verification. Charter backend riêng, effectiveness chưa được chứng minh. |
| E03 | SOURCE: [canonical-content.ts](../../../scripts/seed/canonical-content.ts), đặc biệt dòng 1–69, 140, 429 | Đã đọc toàn bộ 16 Unit thuộc năm pack trong source, gồm source refs, prerequisites, objective khi có, practical và retrieval. Đây là inventory/scaffold, không phải quality score hoặc DB inventory. |
| E04 | SOURCE: [canonical.ts](../../../scripts/seed/canonical.ts), `requirements`, `resolvePackUnitPin`, `ensureCreatorEligibility`, `ensureProducers`, `ensurePack`; [producer identity](../../../scripts/seed/canonical-producer-contract.ts) | Owner standalone lấy từ Course; practical + delayed recall được pin; immutable producer reuse; fingerprint idempotency có nhưng bỏ sót pack-level prerequisites. Seed là công cụ development, không phải editorial workflow. |
| E05 | SOURCE: [GoalPackController](../../../services/course-service/src/goal-pack/goal-pack.controller.ts), `sourceReferenceSchema`, `validateGoalPackReadiness`, draft/preflight/publish/public/authenticated reads | Draft/CAS và version publication có thật; public standalone khác Course-linked; retire khác withdrawal; không có foundation quality/rights/owner gate đầy đủ. |
| E06 | SOURCE: [Course schema](../../../services/course-service/prisma/schema.prisma), `GoalLearningPack`, `GoalLearningPackVersion`, `LearningUnit`; [internal snapshot](../../../services/course-service/src/internal/internal.controller.ts), `getGoalPackVersionSnapshot` | JSON source refs, owner ID, version và optional Course pins. Snapshot cho `PUBLISHED`/`RETIRED`. Chưa có đủ source/use-rights và correction/replacement contract; không cần thêm typed reviewer/capacity model chỉ vì schema chưa có. |
| E07 | SOURCE: [Admin page](<<../../../apps/web-client/src/app/(admin)/admin/learning-foundation/page.tsx>>), [Admin actions](../../../apps/web-client/src/app/actions/admin/learning-foundation.ts), [structured editor](../../../apps/web-client/src/components/instructor/goal-pack-structured-editor.tsx) | Admin page xem framework/path/pack/version và publish DRAFT; authoring có ở Creator surface/API. Không coi quyền API của Admin là một editorial workspace đầy đủ. |
| E08 | SOURCE: [Learning foundation controller](../../../services/learning-service/src/foundation/foundation.controller.ts), `submitTask`, `reviewSubmission`, practical disputes/queue; [Learning schema](../../../services/learning-service/prisma/schema.prisma) | Submission pin rubric/task snapshot, review/evidence supersession. Admin chỉ điều phối disputes; tác giả task mới review được. Hai reviewer độc lập chưa có đường cấp assignment. |
| E09 | SOURCE: [retrieval-policy.ts](../../../services/learning-service/src/foundation/retrieval-policy.ts), `deterministicRetrievalGrader` dòng 25, controller `submitReview`; [ADR-014](../../../docs/decisions/ADR-014-retrieval-purpose-and-fixed-policy.md) | Match normalized string/explicit variants, không semantic grading. Non-match có thể `serverGraded:false`; không diễn giải thành chắc chắn learner sai. |
| E10 | SOURCE: [GoalJourneyService](../../../services/learning-service/src/foundation/goal-journey.service.ts), [KnowledgeStateService](../../../services/learning-service/src/foundation/knowledge-state.service.ts), [knowledge-state policy](../../../packages/types/src/knowledge-state.ts) | Goal pin, producer provenance và projection history là nền cần giữ; freshness timestamp không phải expiry policy; không có bằng chứng vòng content correction đến mọi learner đã chạy. |
| E11 | SOURCE: [Unit page](../../../apps/web-client/src/app/learn/unit/[unitId]/page.tsx), [pack detail](../../../apps/web-client/src/app/learning-packs/[packKey]/page.tsx), [public list](../../../apps/web-client/src/app/learning-packs/page.tsx) | Guest đọc explanation/source; standalone CTA về dashboard/login; knowledge check trên Unit chỉ hiện khi authenticated và có `courseId`. Source reviewedAt hiển thị thành “Cập nhật”. |
| E12 | SOURCE: [Admin moderation](../../../services/course-service/src/admin/admin.controller.ts), [support service](../../../services/auth-service/src/support/support.service.ts) | Course/review moderation có reason/history/idempotency; support có sourceRoute/trace, Course/order context. Không thấy equivalent Goal Pack/Unit correction-impact command trong surface đã đọc. Không kết luận hệ thống hoàn toàn không có support. |
| E13 | Contract: [ADR-006](../../../docs/decisions/ADR-006-course-versioning-and-publish-command.md), [ADR-007](../../../docs/decisions/ADR-007-enrollment-pinning-and-learner-evidence.md), [ADR-008](../../../docs/decisions/ADR-008-assessment-lifecycle-and-grading-engine.md), [ADR-009](../../../docs/decisions/ADR-009-completion-decision-certificate-media-contracts.md), [ADR-015](../../../docs/decisions/ADR-015-unified-claim-level-knowledge-state.md) | Immutable publication, pinned enrollment, append-only decisions, certificate khác knowledge; không tự đổi chuẩn hoặc score cũ khi content đổi. |
| E14 | HISTORICAL ACCEPTANCE: [Plan 1 final register 2026-09-28 (migrated)](M1-product-commitment-and-platform-responsibility.md#16-inherited-acceptance-and-residual-boundaries), [Plan 2 final register (migrated)](M1-product-commitment-and-platform-responsibility.md#16-inherited-acceptance-and-residual-boundaries), [purchase audit (migrated)](M1-product-commitment-and-platform-responsibility.md#16-inherited-acceptance-and-residual-boundaries), [Master product authority](../../../docs/roadmap/MASTER-PRODUCT-ROADMAP.md) | Public reading, exact mappings, learner/Creator technical journeys có dated acceptance. Không mở lại closed plans, không dùng chúng làm current authenticated runtime hay editorial review. |
| E15 | HISTORICAL ACCEPTANCE / handoff: [Plan 3 residual / M1 §16](M1-product-commitment-and-platform-responsibility.md#16-inherited-acceptance-and-residual-boundaries), M1 R01–R10 | Governance từng phần đã có; Plan 3 PAUSED / NOT CLOSED. Residual chỉ nhận theo §14. |
| E16 | HISTORICAL ACCEPTANCE: [Inherited W2 acceptance / M1 §16](M1-product-commitment-and-platform-responsibility.md#16-inherited-acceptance-and-residual-boundaries), [Master product direction](../../../docs/roadmap/MASTER-PRODUCT-ROADMAP.md), [ADR-016](../../../docs/decisions/ADR-016-engineering-evaluation-phase-19.md) | W2 independent content/reviewer sign-off vẫn unchecked. W2 nói Admin review là lịch sử, hiện source E08 chặn Admin; không sửa ngược M1 để khớp W2. Human outcomes NOT_EVALUATED. |
| E17 | Contract / historical boundary: [ADR-018](../../../docs/decisions/ADR-018-phase-23-safe-draft-assistance-foundation.md), [P23 report](../../../docs/evidence/phase-23/p23-03-2026-09-20/P23-03-REPORT.md), [ADR-004](../../../docs/decisions/ADR-004-payment-model-reframing-reconciliation.md), [ADR-011](../../../docs/decisions/ADR-011-sepay-and-google-oauth-boundaries.md) | AI PARTIAL/DEFER không bù reviewer; commerce/provider acceptance không cần để chứng minh đường free này. Không chạy provider hoặc mở M4/M5. |
| E18 | CURRENT RUNTIME: §16 API/health/MCP, 2026-09-29 | Web, Kong public paths, Course/Learning readiness hoạt động; Auth readiness 503. Bốn public Web Unit 200; representative Course-linked Unit mỗi pack còn lại 403 với guest. |
| E19 | SOURCE + CURRENT CHECK: [verify-canonical.ts](../../../scripts/verify-canonical.ts), `pnpm.cmd verify:canonical` | Exit 0, năm producer preflight READY. Script dùng direct service identity headers và internal read-only preflight; **không phải authenticated Web→Kong journey, không phải full content diff/DB parity**. |
| E20 | CURRENT CHECK: [canonical content tests](../../../services/course-service/test/goal-pack/canonical-content.test.ts), [Goal Pack controller tests](../../../services/course-service/test/goal-pack/goal-pack.controller.test.ts), [retrieval policy tests](../../../services/learning-service/test/foundation/retrieval-policy.test.ts) | 51 tests: 48 pass, 3 fail; chi tiết §16. Test drift không làm mất nội dung và không chứng minh chất lượng thấp/cao. |

| E21 | Product decision: chỉ đạo người dùng sau audit, ghi tại §1/§9/§17 | NexEdu chịu trách nhiệm; Admin/content maintainer có chuyên môn kiêm review nội bộ. Không cần reviewer độc lập/capacity system; PD01–PD02 đã giải quyết. Không coi quyết định này là runtime/content-quality PASS. |

## 4. Current state và relationship

Kiến trúc liên quan: Next.js Web gọi Kong; Course Service/NestJS + Prisma sở hữu Pack/Unit/versions; Learning Service sở hữu goal pin, practical/retrieval/evidence; Auth sở hữu identity/session/support intake. Permission tự nó không chứng minh chuyên môn; riêng M2, chuyên môn của Admin/content maintainer đã được chấp thuận theo E21. Không cần service/DB/graph mới để định nghĩa trách nhiệm M2.

| Thành phần | Hiện trạng có evidence | Khoảng còn thiếu |
|---|---|---|
| Canonical corpus | E03/E04: source-controlled, năm pack; public Web có bốn standalone Unit; bốn pack chuyên biệt có Course/outcome pin. E18 khớp list/key/version hiện phục vụ. | Coverage cần đánh giá từng outcome; serving state không tự đồng bộ ngược thành reviewed source. |
| Goal Pack / Unit / Course | Pack phiên bản hóa claims/requirements; Unit ánh xạ claim/concept và optional CourseVersion/LessonVersion. Learning goal lưu pin. | Chưa tách catalog publication và platform commitment một cách có thể kiểm soát theo outcome. |
| Public discovery | E05/E18: list lọc development-only keys; guest đọc Web Unit; Course-linked có entry public nhưng nội dung cần enrollment. | Năm pack không đồng nghĩa năm free foundations. Giá/quyền Course cần kiểm riêng; 403 guest không chứng minh paid. |
| Authoring | Draft save/reload/CAS, preview/preflight/publish đã có source và Plan 2 history. | Admin foundation page không có create/edit/rights review/correction/withdrawal end-to-end. Có thể reuse editor, không xây lại authoring từ đầu. |
| Practice | E03/E04: mỗi Web claim yêu cầu practical minScore 70 và delayed recall minScore 70; không có objective Web. Practical brief/rubric chủ yếu một mô tả tổng hợp. | Guest Unit chưa có worked exercise/feedback; cần đường feedback chuẩn không phụ thuộc formal author-review. |
| Source | Title/URI/version/reviewedAt/locator được lưu và một phần hiển thị. | Không đủ quyền dùng, provenance của phần biên soạn, reviewer decision, source snapshot/version cụ thể. |
| Version/history | Publish bất biến, retire bản trước; authenticated retired Unit/snapshot vẫn đọc; review/evidence giữ supersession. | Guest old URL, replacement notice, withdrawal reason, affected learners và correction impact chưa thành workflow hoàn chỉnh. |
| Runtime | Public read + limited readiness PASS; verifier READY. | Auth readiness fail; signed-in save/practice/Admin operations và direct DB parity chưa xác minh. |

## 5. Findings/gaps

P0 = chặn supported-live vì truth/rights/continuity/cam kết cốt lõi; P1 = cần xử lý trong scope implementation tương ứng; P2 = theo dõi/defer có trigger. Các priority là mức sản phẩm, không đồng nghĩa tất cả là incident runtime đang xảy ra.

| ID / priority | Finding và evidence | Impact / acceptance tối thiểu |
|---|---|---|
| M2-F01 / RESOLVED BY PRODUCT DECISION | **Trách nhiệm/review nội bộ đã chốt.** E21: NexEdu chịu trách nhiệm; Admin/content maintainer có chuyên môn kiêm biên soạn, review và duy trì. | Không còn blocker tên người/reviewer/capacity. S2/S7 vẫn kiểm nội dung và đáp án thực tế, không tạo staffing workflow. |
| M2-F02 / P0 | **Foundation canonical vẫn phụ thuộc Creator/Course.** `resolvePackUnitPin` dùng `publisherOwnerCourseSlug: nexedu-react-hooks`; seed yêu cầu active Creator; practical `createdBy` cùng owner. | Free reading độc lập Course nhưng operation/ownership chưa độc lập. Platform nhận trách nhiệm, có quyền duy trì và tác nghiệp không cần Course/Creator thương mại tồn tại. |
| M2-F03 / P0 | **Rights chưa được chứng minh.** Source type/schema chỉ title/URI/version/date/locator; serving refs E18 cũng vậy. | Xác minh use basis từng phần original/link/quote/adapt/code/media; attribution và quyền tiếp tục phục vụ khi contributor rời đi; chưa kết luận vi phạm bản quyền. |
| M2-F04 / P0 | **Free path chưa hoàn chỉnh theo claim.** E03/E11: Web Unit đưa mô tả và verification cues, thiếu request/response samples đầy đủ, starter/task inputs, solution và feedback tại chỗ; CTA tới login/dashboard. | Đường tự học phải kết thúc được bằng bài cụ thể + feedback + giới hạn kết luận, không chỉ “tự áp dụng”. Account được phép để lưu, không thay nội dung/feedback thiết yếu. |
| M2-F05 / P1 | **Prerequisite mơ hồ và thiếu cạnh có ý nghĩa.** Web pack gộp JS/HTTP; không dạy Promise/JSON/Network panel; recovery dùng request identity nhưng chỉ khai báo UI_STATES, không khai báo REQUEST_RACE. Bốn pack khác dùng default HTTP/code-domain, kể cả SQL. | Phân biệt đầu vào code-literacy với bridge chuyên đề phải free; map prerequisites theo O1–O4, không mặc định HTTP là prerequisite SQL hoặc JS cho toàn platform. |
| M2-F06 / P1 | **Formal review không được làm ngõ cụt cho feedback chuẩn.** SOURCE E08 chỉ task author review, Admin 403; independent branch cần >=2 reviewers; E04 yêu cầu practical cho mọi Web claim. | Maintainer cung cấp practice/test + đáp án/feedback. Không cần sửa quyền chấm hoặc tạo assignment/independent-review system. Bài chưa chấm giữ trạng thái thật; không upsell/silent regrade để hoàn tất. |
| M2-F07 / P1 | **Open-ended retrieval không được chấm theo nghĩa.** E09: các expectedAnswer là câu văn dài; equivalent paraphrase có thể `serverGraded:false`. | Soạn item phù hợp deterministic checking hoặc chỉ dùng như rehearsal có solution; ghi rõ chưa chấm được, không fail kiến thức/không AI grading. Không đổi chuẩn trên attempt/version cũ. |
| M2-F08 / P0 | **Chưa có editorial correction/withdrawal/replacement workflow cho foundation.** E05/E06/E07/E12 có draft/publish và moderation Course/review, không có đủ foundation reason/impact/notification/restore. | Admin thực hiện một vòng report→restrict→correct/replace→review→publish→inform/restore bằng normal path, có audit/precondition; không sửa SQL thủ công. |
| M2-F09 / P0 | **Continuity chưa đủ cho content update.** Publish retire bản trước; public Unit query chỉ PUBLISHED; authenticated query cho RETIRED. Internal missing/unsupported snapshot dẫn PACK_RETIRED nhưng thiếu lý do/đường thay thế cụ thể. | Giữ pin/evidence, guest bookmark có safe old read hoặc notice/target rõ; unsafe withdrawn content không tiếp tục phục vụ chỉ vì pinned. Mapping/correction mới không silent regrade. SOURCE finding, chưa runtime republish. |
| M2-F10 / P1 | **Hai đường canonical/API authoring thiếu reconciliation contract.** Seed không export Admin edit; `ensurePack` fingerprint có units/title/description/producer hash nhưng không có `pack.prerequisites`; producer hash cũng không có field này. | Prerequisite-only correction có thể trả sớm bản PUBLISHED cũ. Bổ sung change detection và source↔serving review/export/import policy; không bỏ canonical source, không overwrite Admin draft. SOURCE, chưa chạy seed. |
| M2-F11 / P1 | **Attribution/freshness UI dễ tạo authority sai.** Unit hiển thị “Cập nhật” từ reviewedAt; locator/version source không được trình bày đầy đủ; chưa hiển thị trách nhiệm NexEdu/maintainer, phạm vi review nội bộ và use basis. | Phân biệt ngày xem nguồn, ngày sửa bài, source version, reviewer decision; tránh dùng date/green readiness như quality seal. |
| M2-F12 / P1 | **Reuse liên domain cần review nghĩa.** Frontend `ASYNC_REQUEST_RACE_CHECK` đáp án B nói identity “hoặc” AbortController; public Web yêu cầu guard và nói abort không đủ. SQL transaction/outbox Unit chỉ dẫn nguồn EXPLAIN; mapping Course outcome không chứng minh nguồn bao phủ nội dung. | Không auto-merge evidence theo `REQUEST_RACE` hoặc claim label; review rationale/source theo từng claim, resolve before reuse trong M2. Chưa kết luận toàn bộ frontend/SQL sai. |
| M2-F13 / P0 gate | **Authenticated runtime chưa accepted.** E18 Auth health 200 nhưng readiness 503; không có DB parity mới. | R09 phải có normal signed-in path trước gate; không fake identity thành full acceptance hoặc reseed để pass. |
| M2-F14 / P1 | **Editorial tests drift và overclaim.** E20 3 fail; test khóa quota bốn pack/12 objectives và tên “independent review acceptance” chỉ kiểm độ dài/field. Verifier E19 kiểm cấu trúc/mapping chứ không so toàn body/rights. | Thay quota/assumption obsolete bằng invariant cần thiết; tách editorial human sign-off khỏi automated tests. Không sửa trong audit. |
| M2-F15 / P2 | **Chưa có evidence nhu cầu/công duy trì so sánh domain.** Strategy/charter là hypothesis; seed/fixture không phải demand analytics. | Product Owner ghi rationale và phản hồi người dùng khi có; đo công biên tập/review trước mở breadth. Thiếu participant không chặn technical work. |

Không finding nào yêu cầu sửa ngược D01–D11. F12 là contradiction nội dung mới cần xử lý cục bộ; E16 là historical/source drift, không phải lý do mở lại M1.

## 6. Candidate outcome/domain analysis

Đánh giá định tính theo learner need/product value, prerequisite value, gap, free-path feasibility, maintainability, capacity và journey. Không có survey/production usage đủ để tạo điểm số khách quan hoặc demand ranking. Bảng là **PROPOSED product judgment**, dựa E01–E04; effort tương đối, không là capacity hiện có.

| Candidate / nhu cầu cụ thể | Giá trị và prerequisite | Gap / khả năng free hoàn chỉnh | Maintainability/capacity / journey | Quyết định M2 đề xuất |
|---|---|---|---|---|
| Web request/response: đọc và sửa behavior một màn hình API list/search | Lỗi success/empty/race/retry xuất hiện trong app nhỏ; đúng audience code-literate và validation M1. | Scaffold hiện có; thiếu worked examples, bridge JS/HTTP, task/feedback và lifecycle. Có thể đóng một vòng nhỏ không cần Course. | Admin/content maintainer NexEdu bao phủ cụm hẹp theo E21; nội dung JS thuần ít framework churn; dùng journey hiện có. | **SELECT O1–O4**, hoàn thiện chiều sâu, không claim full Web/frontend. |
| HTTP tối thiểu: đọc exchange và biết giới hạn retry | Prerequisite giá trị cho Web, Backend, Auth; có thể học không biết JS nếu đọc raw exchange. | Cần thêm method/URL/header/body/status, safe/idempotent, network vs HTTP error, body parse, origin/CORS symptom giới hạn. | Nguồn chuẩn ổn định hơn framework; workload chung với O1/O4. Không cần corpus sẵn để chọn. | **ADD ngay trong M2**, O1 độc lập + bridge O4; không HTTP server/caching/auth curriculum toàn diện. |
| Java Core: đọc/viết chương trình nhỏ có type, collection và exception | Hợp audience biết ngôn ngữ khác hoặc học Java; giá trị backend dài hạn. Không prerequisite cho Web/HTTP. | Chưa có canonical Java pack; cần Java/JDK/tooling, type/reference semantics, collections, exceptions, runnable exercise và feedback. Một outcome hẹp khả thi, nhưng không lấp gap path được ưu tiên. | Cần baseline JDK và thêm công biên soạn/kiểm ví dụ Java. Journey có thể reuse Pack/Unit nhưng content/capacity không reuse mặc định. | **DEFER domain riêng**; mở khi nhu cầu Java cụ thể + owner + free path rõ, không vì thiếu seed. |
| Backend retry/idempotency: thiết kế boundary và chứng minh không duplicate | Giá trị cao với junior Backend; liên hệ research và O4. | Corpus và lab reasoning có sẵn; thiếu runnable service/commit/failure evidence, transaction prerequisite và human grading cho design. Course-linked guest không đọc được. | Domain review sâu hơn O4; bảo vệ study freeze. Không thể suy maintainability từ rehearsal. | **DEFER outcome thiết kế Backend đầy đủ**; chỉ tuyển chọn semantics đủ cho recovery Web, tự viết free bridge có quyền dùng. |
| Database: đọc query/EXPLAIN hoặc transaction cục bộ | Giá trị cao cho người dùng Backend, prerequisite cho idempotency server; không bắt buộc để đọc Web exchange. | SQL pack đi thẳng query plan/index/transaction; cần relational model, SELECT/JOIN/NULL, dữ liệu mẫu, environment/version và source đúng. Có thể làm free mini-path riêng. | Lab/data/version và giải thích plan có chi phí biên soạn/bảo trì riêng; không dùng shared development DB làm bài phá dữ liệu cho learner. | **DEFER path riêng**, ưu tiên kế tiếp khi có nhu cầu/capacity. HTTP không là prerequisite mặc định của Database. |
| Auth/session/security | Gần Web nhưng impact sai cao; cần HTTP/cookie/session/trust boundary. | Có scaffold/MCQ nhưng chưa free path độc lập, chưa đủ review an toàn/rights. | Nội dung security cần kiểm kỹ; token/session/provider churn tăng công duy trì. Existing Course là optional resource. | **DEFER foundation security**; O1 chỉ dạy đọc 401/403, không claim thiết kế auth. |
| Git/debugging/tool literacy | Git hữu ích chung; Network panel/console đặc biệt cần cho path chọn. | Một Git Course tồn tại không chứng minh foundation Git cần mở ngay. Tool mini-guide có thể free ngay. | Network panel guide dễ giữ phạm vi; không cần mở domain Git hoặc beginner-from-zero. | **ADD tool bridge tối thiểu**, DEFER chương trình Git riêng. |

Nếu capacity chỉ đủ một outcome, release O1 đã review trước và ghi O2–O4 đang phát triển; không đổi validation M1 hoặc xóa history của các pack khác. Không gọi “Web/request-response hoàn chỉnh” cho release chỉ đọc exchange. Nếu nhu cầu thực tế/owner nghiêng Java hoặc Database, Product Owner có thể chọn lại trước S2; phải lập cùng coverage/free-path matrix, không mass-seed nhiều domain cùng lúc.

## 7. Coverage matrix và free path/prerequisite

Mọi hàng là acceptance về **nội dung cần có**, không là số Unit phải tạo. Có thể gộp/tách Unit nếu outcome và prerequisites vẫn rõ. O1–O4 chưa supported-live; “có” dưới đây chỉ SOURCE trừ nơi ghi runtime.

| Outcome | Prerequisite bắt buộc | Có hiện tại | Free content/practice/feedback còn phải cung cấp | Claim tối đa đề xuất |
|---|---|---|---|---|
| **O1 — Đọc một HTTP exchange và phân biệt status với body contract** | Biết điều kiện/giá trị/dữ liệu ở mức lập trình cơ bản. HTTP không phải điều kiện vòng tròn; dạy tại path. Tool guide miễn phí. | WEB_HTTP_BOUNDARY, MDN reference, ví dụ GET/POST bằng lời; public read 200. | Raw request + response đủ method/URL/query/header/body; bảng 200 JSON hợp lệ, 200 sai shape, 204, 404, 500, network failure; cách đọc Network panel; bài annotate exchange và worked answer giải thích từng tín hiệu. | Tự học/đối chiếu đáp án, kiểm tra hữu hạn tín hiệu. Không “hiểu mọi HTTP”, không expert-verified. |
| **O2 — Biểu diễn idle/loading/success/empty/error cho API list** | O1; JS object/array/condition, JSON parse, Promise/async-await và try/catch qua bridge free. | WEB_API_UI_STATES; brief vẽ state model và rubric tổng hợp. | Starter JS thuần, state/action table, payloads/error samples, response.ok vs parse error, refresh giữ dữ liệu cũ có nhãn, retry CTA; bài sửa false-empty và solution/diff với expected output. | Standard feedback cho tình huống đã cho; không chứng nhận thiết kế UI bất kỳ. |
| **O3 — Ngăn response cũ ghi đè intent hiện tại** | O2; async completion, request/context identity. Không cần React. | WEB_API_REQUEST_RACE; cue deferred promise A/B nhưng chưa runnable worked example tại Unit. | Timeline A-start/B-start/B-finish/A-finish; starter và controlled resolution, expected UI/context, ví dụ sai/đúng và giải thích; tình huống đổi query/context; bài tự kiểm định guard. | Thực hành trên case có expected result; practical giải thích tự do ghi chưa review khi chưa được chấm. |
| **O4 — Chọn cancel/retry/dừng theo operation và uncertainty** | O1–O3; safe/idempotent khác nhau, timeout không cho biết commit, stable intent/key, bounded attempt/deadline qua bridge HTTP miễn phí. | WEB_REQUEST_RECOVERY và AWS/AbortController refs; thiếu cạnh O3, commit/failure input cụ thể. | Matrix GET/POST: timeout trước/sau commit, abort, 429/Retry-After, 4xx terminal theo contract, budget exhausted; identity/context guard, key conflict và “không biết thì không retry mù”; given trace + worked decision/rationale. | Lựa chọn/giải thích trong contract mẫu; **không** claim thiết kế idempotent backend, distributed transaction hay production payment safety. |

### Free path chính xác được đề xuất

1. Public scope card: outcome, audience, prerequisite, giới hạn, content owner/review status, phương thức feedback và phần chưa hỗ trợ. Chọn O1 riêng hoặc path O1–O4; không cần đặt goal mới đọc được.
2. Entry self-check không chấm mastery: đọc biến/condition/object. Người thiếu nền lập trình được chỉ rõ ngoài audience hiện tại và nguồn free phù hợp; không quảng bá beginner-from-zero. Người biết ngôn ngữ khác có JS bridge nhỏ cho O2–O4, không buộc học Course JS trả phí.
3. Tool/HTTP bridge: mở Network panel, đọc URL/method/header/body/status; JS/JSON/Promise bridge trước O2; operation/side-effect/timeout bridge trước O4. Có nội dung cốt lõi tại platform; external links bổ sung, không để nguồn biến mất làm mất toàn path.
4. O1 → O2 → O3 → O4: mỗi outcome có explanation, worked example, counterexample, input bài tập, expected result, feedback/rationale và cách retry. Bài offline/read-only simulation được phép; không cần remote code execution hoặc lab service mới.
5. Bài tổng hợp miễn phí: cho màn hình search và một mutation theo contract mẫu, kèm response timeline/trace; learner phân loại state, chỉ stale update, nêu retry/stop và uncertainty. Có annotated solution/checklist, không auto-score bài design mở.
6. Kết thúc tự học: learner thấy đã xem/thử/đối chiếu phần nào, sai khác cần học lại, phần chưa được chấm và bước tiếp theo. Account để lưu tiến trình/evidence; đọc, bài mẫu, solution và phản hồi chuẩn không bị paywall. Không đổi completion thành VERIFIED.
7. Formal practical/retrieval là nhánh evidence với published requirements nguyên vẹn. Bài chưa chấm hiển thị chưa review; không hứa thời gian chấm từng bài. Nhánh này không khóa đường tự học hoặc bán bước cuối. M2 không cần reviewer assignment system mới.

Free includes report correction, nhận notice và replacement của phần nền đã hứa. Paid Course có thể bổ sung framework/project sâu/feedback cá nhân đã cam kết; không là prerequisite ẩn của O1–O4. Course-linked packs khác giữ quyền hiện hữu, không đổi chúng thành standalone hoặc chuyển rights bằng một cờ.

## 8. Source/rights/attribution analysis

| Nguồn hiện có / phần dùng | Căn cứ hiện có | Thiếu cần xác minh / xử lý |
|---|---|---|
| MDN HTTP Overview, Fetch, AbortController | URL/title, locator và nhãn `reviewed-...`; Web có date 2026-09-27. | Chưa pin revision của trang hoặc terms tại thời điểm dùng; chưa tách original explanation, trích dẫn, adaptation, code sample. Kiểm license/use terms áp dụng từng loại, attribution/changes nếu cần. Không mặc định mọi phần MDN cùng một giấy phép. |
| AWS Builders’ Library idempotent APIs | URL/title/locator, nguồn bổ sung cho O4 và chính cho Backend. | Public-readable không đồng nghĩa quyền sao chép/chuyển thể. Dùng dẫn link + diễn giải nguyên bản có provenance; xin quyền hoặc thay phần cần reuse nếu chưa có use basis. |
| OWASP Authentication/Authorization | Nguồn có tên/section cho auth. | Xác minh attribution/license/version và quan hệ claim từng section trước reuse; deferred domain không tự được endorse. |
| PostgreSQL `/docs/current/using-explain.html` | Có source locator/nhãn current-2026-09-20. | `current` thay đổi theo major; cần major/version cụ thể. EXPLAIN không tự chứng minh transaction/outbox teaching. Bổ sung nguồn transaction đúng trước promote Database. |
| React useEffect | Nguồn cho frontend Course-linked race. | React-specific behavior phải ghi scope/version; không nhập vào JS-thuần path như cùng contract. Xác minh rights trước adaptation. |
| Nội dung tiếng Việt, ví dụ, rubric và feedback do NexEdu/Contributor soạn | Source-controlled text, owner ID trong seed. | Chưa có named author, đóng góp/ủy quyền sử dụng, quyền duy trì/sửa/phục vụ sau khi rời đi. Git possession không là bằng chứng sở hữu bản quyền. |

Audit chưa kiểm legal terms/revision của các website bên ngoài; **rights UNKNOWN**, không tuyên bố license compliant hay infringement. URI, title và locator đủ để tìm nguồn, chưa đủ chứng minh source hỗ trợ mọi claim. Reviewer phải đối chiếu actual source với từng claim/example/rubric, ghi sai khác, assumption và giới hạn. Không “review” bằng cách đổi timestamp.

**PROPOSED minimum record:** resource ID/URI/title, author/publisher, source revision/edition/access date, exact locator, loại sử dụng (link/original synthesis/quote/adaptation/code/media), license hoặc permission evidence và giới hạn, attribution bắt buộc, phần đã thay đổi, content version/hash chịu ảnh hưởng, người xác minh và decision. Chọn storage sau contract; không bắt buộc legal subsystem mới. Không lưu secret/credential trong record.

Platform ưu tiên tự biên soạn lời giải, bài tập và worked feedback từ nguồn kiểm được; curate link để mở rộng; chỉ copy/adapt khi quyền cho phép. Nguồn mất link: đánh giá nội dung còn đúng hay không, sửa reference nếu chỉ đổi URL, thay nguồn có căn cứ nếu nội dung bị bác bỏ. Không xóa dấu vết nguồn cũ khỏi historical version; nếu quyền không cho tiếp tục hiển thị nội dung thì giữ metadata/history hợp lệ và tombstone thay vì phục vụ bản bị gỡ.

## 9. Foundation responsibility và review nội bộ

**Mô hình mặc định đã chấp thuận (E21): NexEdu cung cấp và chịu trách nhiệm Knowledge Foundation.** Một Admin/content maintainer có kiến thức và kinh nghiệm công nghệ có thể thực hiện toàn bộ các việc, kể cả review nội bộ nội dung mình biên soạn.

| Việc | Người thực hiện M2 | Kết quả cần có |
|---|---|---|
| Chọn/tổng hợp nguồn | Admin/content maintainer NexEdu | Nguồn phù hợp outcome, use basis/attribution rõ; phân biệt tham khảo với sao chép/chuyển thể. |
| Biên soạn kiến thức/ví dụ | Cùng maintainer | Giải thích, prerequisite, ví dụ/phản ví dụ và giới hạn đủ cho learner mục tiêu. |
| Tạo practice/test/feedback | Cùng maintainer | Input cụ thể, test/đáp án/lời giải có thể kiểm lại; không chỉ rubric hoặc verification cue. |
| Review nội bộ/publish | Cùng maintainer qua Admin tooling | Đối chiếu nguồn, tự làm bài/kiểm đáp án, sửa lỗi rồi publish đúng version. Ghi ngắn phần đã kiểm/sửa, không cần người duyệt thứ hai. |
| Update/correction/gỡ nội dung | Cùng maintainer; NexEdu chịu trách nhiệm | Nhận báo lỗi, sửa/gỡ/thay thế có reason, giữ history và chỉ dẫn learner bị ảnh hưởng. |
| Serving/version/evidence | Course/Learning services hiện có | Quyền tác nghiệp đúng scope, bảo vệ published version/pin/history. Không cần role/service mới. |

**Owner/reviewer/capacity đã đủ ở mức product assumption để triển khai M2.** Không cần tên cá nhân, chứng nhận chuyên môn, giờ/tuần, backup roster, reviewer queue/SLA automation hoặc đo throughput như entry gate. Không hỏi lại người dùng các mục này. Giữ scope nhỏ để maintainer kiểm và sửa được toàn bộ nội dung cung cấp; không tăng breadth chỉ vì dễ tạo seed.

Review nội bộ vẫn phải có việc kiểm thực tế: nội dung đúng phạm vi, ví dụ/test chạy hoặc đối chiếu được, đáp án/rationale phù hợp và vòng sửa lỗi thực hiện được. Permission, timestamp và validator không thay việc kiểm này. Bỏ các range giờ và mô hình capacity giả định của bản audit đầu vì không giúp vòng M2 hiện tại.

**Giới hạn claim:** nội dung/feedback do NexEdu biên soạn và kiểm nội bộ; không “independently/expert verified”, không mặc định chấm cá nhân mọi bài hoặc SLA phản hồi. Nếu learner nộp bài vào review flow hiện hữu, trạng thái chưa chấm phải trung thực và không chặn feedback chuẩn. Chỉ cần quyết định mới khi muốn thêm lời hứa độc lập/chuyên gia hoặc dịch vụ chấm cá nhân theo SLA.

## 10. Practice/feedback/verification tương xứng

| Hoạt động | Feedback đủ cho promise tự học | Cần người ở đâu | Điều không suy ra |
|---|---|---|---|
| Đọc/annotate HTTP exchange | Solution giải thích từng trường, status/body/network distinction, trường hợp thiếu thông tin. | Admin/content maintainer kiểm case/solution; không cần người chấm mỗi lượt đối chiếu. | Đọc trang không là evidence hiểu biết. |
| State/race/recovery exercise có input xác định | Expected state/timeline và checklist, giải thích lỗi/rationale, retry với biến thể. | Người duyệt đáp án và phạm vi; learner tự làm có thể tự đối chiếu. | Check case hữu hạn không chứng minh code production hoặc transfer. |
| Objective check nếu bổ sung | Item/rationale/version rõ; distractor hợp lý, không quota A/B/C; failed check có feedback. | Maintainer kiểm câu hỏi và rationale. | MCQ không thay practical reasoning; không cần ép Web thành Course để có check. |
| Open practical submission | Rubric có tiêu chí tách biệt, exemplar đạt/chưa đạt, evidence cần nộp, actionable feedback nếu hứa review. | Flow chấm hiện hữu nếu sử dụng; maintainer soạn rubric/đáp án chuẩn, không cần reviewer độc lập/assignment mới. | SUBMITTED/APPROVED/score>=70 không tự independent VERIFIED. |
| Retrieval | Item ngắn, answer form/variants rõ hoặc rehearsal đối chiếu solution; non-match được giải thích là chưa chấm được khi `serverGraded:false`. | Review item trước publish; review paraphrase tranh chấp nếu promise có. | Không dùng semantic similarity/AI để tự bù capacity. |
| Bài tổng hợp cuối path | Model solution + explanation, checklist đủ O1–O4 và giới hạn confidence. | Maintainer cung cấp lời giải/feedback chuẩn; chấm cá nhân mọi bài không thuộc promise mặc định. | Không chứng nhận job-ready, Backend engineer hay learning effectiveness. |

**Decision boundary:** M2 không redesign toàn assessment/recommendation. Cần chỉnh content và feedback/claim của path chọn; nếu phải thêm producer hoặc changing payload, S1 chốt contract nhỏ trước implementation. Giữ grading và evidence authority tại Learning Service. Không xóa practical/retrieval cũ, không nâng tự đánh dấu checklist thành mastery và không áp chuẩn mới ngược lên goal đã pin.

**Hai nghĩa “independent” trong SOURCE cần tách:** `reviewSubmission.independentlyVerified` đòi ít nhất hai reviewer; còn `KnowledgeStateService` chuẩn hóa practical với `verified:false` và đánh giá retrieval independence từ due/provenance/prior training. `projectKnowledgeState` có thể đưa claim thành `VERIFIED` khi demonstration criteria đạt và delayed recall đủ điều kiện, không đòi hai human reviewer. Vì vậy F06 không kết luận enum `VERIFIED` toàn hệ thống bất khả thi; nó giữ giới hạn **không hứa hai người thẩm định độc lập**; thiếu đường này không là blocker M2. Đề xuất SAFE-OFF là giữ promise chưa đủ evidence khỏi promotion, không xóa/hạ mọi historical VERIFIED hợp lệ theo policy đã pin. Solution công khai cho rehearsal cũng không được dùng lại như held-out/independent item mà không đánh giá contamination.

## 11. Editorial lifecycle

Workflow dưới đây là **PROPOSED implementation** cho mô hình một maintainer đã chấp thuận. Reuse draft/publish/CAS/history; review là tự kiểm nội bộ, không là approval nhiều cấp. Không coi trạng thái mô tả sản phẩm là enum đã tồn tại.

| Bước | Workflow tối thiểu / decision | Guard và acceptance |
|---|---|---|
| Create | Owner nhận outcome, chọn prerequisite, nguồn/quyền; soạn explanation/example/task/solution/claim limit cùng version. | Draft private; attributable author; không cần Creator Course. Export/import hoặc source review giữ canonical asset có thể phục hồi. |
| Review | Maintainer đối chiếu claim/source, làm bài mẫu, kiểm solution/rubric/feedback và gap prerequisite; ghi vấn đề rồi sửa. | Review decision gắn exact content revision; sửa sau review làm decision cũ không đủ cho version mới. Structural preflight chỉ là check riêng. |
| Publish | Maintainer kiểm nội dung/đáp án/nguồn và free path, chạy technical preflight rồi publish; chỉ mô tả supported-live khi đủ gate. | Fail giữ DRAFT; CAS chống overwrite; claim supported-live tách PUBLISHED. Mới publish không auto-upgrade learner pin. |
| Update | Tạo revision mới; phân loại editorial-only, prerequisite/claim/task/rubric hoặc access-impact; review lại phần affected. | Không sửa published content/producers tại chỗ. Metadata nhỏ vẫn lưu change reason; tránh tạo producer mới vô cớ nếu evidence contract tương đương. |
| Correct | Learner/Admin report có Unit/pack/version; owner triage, tìm source bị sai và evidence chịu ảnh hưởng; publish correction và impact decision. | Case có owner/reason/status. Correction nội dung không tự regrade; nếu kết luận cũ bị ảnh hưởng, Learning tạo decision/supersession có rationale và giữ facts cũ. |
| Replace | Liên kết version/resource thay thế, giải thích phần tương đương và phần phải học/kiểm tra lại. | Không redirect âm thầm sang claim khác hoặc Course paid. Equivalence do review nghĩa, không do trùng concept key. Learner lựa chọn chuyển có consent/audit khi cần. |
| Withdraw | Với nội dung sai nghiêm trọng/quyền dùng mất: hạn chế nội dung affected, tách khỏi discovery/promotion, trả notice và free replacement hoặc support. | Không delete pack/evidence để tạo 404 vô nghĩa; không serve unsafe content chỉ vì đã pin; giữ history/metadata trong giới hạn quyền. New study/action không trỏ tới producer bị rút. |
| Restore | Maintainer kiểm nguyên nhân đã xử lý; publish/restore version phù hợp, đóng case và thông báo. | Lặp command không nhân đôi decision/notice; không phục hồi promise bằng nút status thiếu review. |

Freshness tối thiểu: maintainer kiểm nguồn khi sửa/publish và khi có báo lỗi, errata hoặc thay đổi công nghệ ảnh hưởng ví dụ/đáp án. Giữ danh sách ngắn phần cần cập nhật nếu có gap. Không cần lịch SLA/freshness engine. Link checker/ngày kiểm không chứng minh correctness; không tự làm evidence STALE bằng TTL toàn cục.

## 12. Learner continuity/version impact

| Case | SOURCE hiện tại | Requirement cho M2 |
|---|---|---|
| Publish nội dung mới, learner cũ có goal | Pin và snapshot RETIRED vẫn được đọc; không auto-repin (E05/E10/E13). | Giữ goal/requirements/task/rubric/attempt/evidence IDs và history; bản mới chỉ cho entry mới trừ explicit migration có review. |
| Guest đã bookmark Unit cũ | Public API PUBLISHED-only; republish có thể khiến URL cũ 404. | Safe old read với notice hoặc tombstone có exact replacement/scope/reason; không bắt trả tiền/đăng ký chỉ để biết điều gì đổi. Không hứa giữ local guest progress chưa lưu. |
| Source sửa factual error | Chưa thấy foundation impact case nối content→claim→producer→learner. | Phân loại affected versions/claims, active goals và evidence; không xóa score; thêm correction decision nếu cần, giải thích cho learner đã hoàn tất lẫn đang học. |
| Prerequisite/chuẩn đánh giá thay đổi | Snapshot/version đã có; fingerprint pack prerequisites thiếu (F10). | New version và explicit impact; old achievement giữ ngữ cảnh cũ. Nếu cần kiểm tra lại thì ghi “cần kiểm tra lại theo version mới”, không sửa history thành chưa từng đạt. |
| Withdraw vì unsafe/rights | Internal snapshot loại status không hỗ trợ; UI có generic retired/withdraw/access copy. | Có reason phù hợp công khai/privacy, notice, hỗ trợ và replacement free; evidence history tiếp tục tra cứu được trong giới hạn legal/privacy. |
| Creator rời/suspended | Seed ownership và task reviewer vẫn gắn Creator; chưa có handover bền vững. | Platform-owned foundation và quyền dùng phải độc lập; Admin tiếp tục tác nghiệp với history/attribution/old IDs được giữ, không cần assignment subsystem. Nội dung không có quyền tiếp quản phải thay, không chiếm quyền tác giả. |
| Notification lỗi | Có notification/support substrate lịch sử, chưa kiểm vòng foundation. | Case/version notice đọc được ngay trên product; retry không duplicate hoặc gửi sai learner; không phụ thuộc email thành công mới biết content đã đổi. |

Continuity M2 chỉ gồm tác động do foundation lifecycle, không mở toàn M3 goal switching/identity migration/recommender. Việc protect active history/access của path chọn không được defer chỉ vì có chữ “journey”.

## 13. Admin/Creator/platform boundaries và capability disposition

Trong M2, Admin/content maintainer có chuyên môn biên soạn và review nội bộ theo E21. Quy ước này không tự đổi guard đang chặn Admin chấm learner practical hoặc chứng minh quyền dùng nguồn ngoài. Reuse editor/API cho Admin foundation: chọn version, sửa kiến thức/bài tập/đáp án, kiểm nguồn, publish, sửa/gỡ và chỉ rõ ảnh hưởng learner. Không cần phân công nhiều tầng, review board, clone Studio hoặc account type mới.

| Capability / M1 link | Disposition M2 | Phạm vi và lý do |
|---|---|---|
| Public Pack/Unit (C01) | **KEEP + IMPROVE** | Giữ guest access, thêm O1–O4 completeness và support/rights/lifecycle gates. |
| Canonical source/publisher | **KEEP + IMPROVE** | Giữ recoverable knowledge asset, tách Creator dependency, fix prerequisite fingerprint và reconcile authored revisions. |
| Admin foundation + existing structured editor (C10) | **MERGE + IMPROVE** | Reuse authoring/version engine, hội tụ editor/review/impact vào workflow platform; không duplicate nội dung. |
| Practical/retrieval/assessment (C04) | **KEEP + IMPROVE** | Cụ thể hóa bài/test/feedback, giữ evidence standard; không thêm reviewer assignment trong M2 mặc định. |
| Independent/expert verification và reviewer/capacity subsystem | **DEFER; SAFE-OFF lời hứa** | Ngoài promise M2; không xây roster, SLA hoặc multi-reviewer workflow. Giữ historical valid reviews/evidence. |
| Public/Course-linked overlap frontend | **MERGE có review** | Reuse kiến thức có rights, crosswalk explicit; không merge claim/evidence chỉ do cùng REQUEST_RACE. |
| Source metadata và “Cập nhật” label | **IMPROVE** | Tách source checked/content changed/reviewer decision/use rights. |
| Content report/support/moderation | **KEEP + IMPROVE giới hạn** | Tận dụng case/audit/precondition, thêm Pack/Unit/version impact; không tiếp tục toàn Plan 3. |
| Course/catalog/version (C05) | **KEEP** | Optional resource, giữ entitlement/history; không đổi thành knowledge authority. |
| Goal placement/state/discovery (C02/C03) | **KEEP; DEFER redesign** | Chỉ mapping/continuity liên quan content M2; personalization tổng quát thuộc M3 chưa mở. |
| Community/technology (C08/C09) | **KEEP giới hạn** | Nguồn bổ sung/báo lỗi; không dùng thread/activity làm reviewer sign-off; không mở feed/domain mới. |
| Creator account merge/marketplace/support thương mại | **DEFER** | M3/M4 authorization riêng; không prerequisite cho platform foundation. |
| Java Core/Database/Backend/Auth curricula riêng | **DEFER** | Candidate rationale §6; chỉ mở lại với nhu cầu và capacity. Không xóa resource đang có. |
| AI/Agent authoring/grading | **DEFER / giữ SAFE-OFF hiện hữu** | Không mở M5 hoặc dùng AI thay người chịu trách nhiệm. |
| Quota content/field-length tests được gọi quality/independent review | **REMOVE claim; IMPROVE tests** | Bỏ assumption obsolete trong implementation, giữ invariant quan trọng; không xóa seed/fixture/history. |

## 14. Residual R01–R10 mapping cho M2

Không copy P3-A–K thành execution backlog; mỗi phần nhận có use case và gate M2. Nguồn trace giữ theo M1 §9.

| Residual | M2 nhận gì / mức bắt buộc | Không nhận / acceptance boundary |
|---|---|---|
| **R01** credential/suspension | **Nhận phần dependency ownership**: NexEdu/Admin duy trì foundation độc lập Creator/Course; S1/S3/S7. | Không reviewer assignment/full role orchestration; account merge để M3/M4. Giữ quyền/history hiện hữu. |
| **R02** report/restrict/correct/restore | **Nhận trực tiếp, bắt buộc** cho Pack/Unit/producer ảnh hưởng O1–O4; S5/S6/S7. | Không moderation automation mọi resource. Có reason, replacement, preserve history và run-through normal path. |
| **R03** review dispute | **Nhận giới hạn claim và correction nội bộ**: maintainer xử lý lỗi nội dung/đáp án; giữ state/history bài đã chấm trong flow hiện có; S4/S5. | Không independent-review/assignment/SLA system. Không cần sửa Admin grading guard để cung cấp feedback chuẩn. |
| **R04** support facts/access | **Nhận tối thiểu** case foundation version/reading/evidence sai trạng thái; owner reads xác minh, không raw override; S5/S7. | Không generic support/payment recovery toàn hệ thống. |
| **R05** commercial settlement | **Không nhận execution**: path chọn không cần giao dịch. Giữ no-paywall và no-paid-final-review boundary. | M4; không claim provider settlement hoặc bỏ nghĩa vụ tiền thật đã phát sinh. |
| **R06** retry/reconciliation | **Nhận theo lifecycle M2**: duplicate publish/correction/notice không nhân đôi; failed impact update có recovery hiển thị; S5/S6/S7. | Không bulk replay/DLQ/auto-heal toàn stack. Direct synchronous workflow có thể đủ nếu có bounded retry/audit. |
| **R07** notification context | **Nhận tối thiểu** correction/withdrawal tới đúng learner/version, in-product status fallback; S6/S7. | Không campaign/multi-channel platform. Email delivery không thay case truth. |
| **R08** identity/ownership/privacy | **Nhận bắt buộc** Admin/content-maintainer/learner isolation, public content không lộ submission/private artifact; S1/S3/S5/S7. | Không infrastructure security audit diện rộng. Không defer protection của path active. |
| **R09** runtime readiness | **Nhận bắt buộc trước acceptance**, Auth/DB recovery handoff S1/S7; source/API/MCP boundaries giữ riêng. | Không lấy build/READY verifier thay signed-in journey; không cần đóng Plan 3. |
| **R10** vocabulary/docs/compatibility | **Nhận đúng scope M2** supported-live, dates/quality, free path, review limits và outcome-specific docs/tests; S2/S4/S7. | Không cleanup legacy route/event/column toàn repo hoặc rewrite historical acceptance. |

## 15. Proposed M2 implementation slices

**Tại thời điểm audit: READY FOR M2 IMPLEMENTATION.** M2 sau đó đã được authorize và **CLOSED ngày 2026-10-01**, sau technical acceptance §16.1 và Product Owner promotion O1–O4 v6. S0 là quy ước đầu vào đã chốt, không còn vòng hỏi staffing. Phạm vi giữ O1–O4 + HTTP/JS/tool bridges; không mở M3/M4/M5.

| Slice / priority | Dependency / scope | Acceptance criteria và verification |
|---|---|---|
| **S0 — Trách nhiệm/claim** / ACCEPTED INPUT | E21: NexEdu cung cấp foundation; Admin/content maintainer có chuyên môn kiêm biên soạn/review nội bộ. Vòng knowledge→example→practice/test→feedback→update/correction. | Không independently/expert verified hoặc chấm cá nhân theo SLA. Không hỏi lại tên/giờ/tuần; quy ước không là content-quality PASS. |
| **S1 — Boundary tối thiểu và readiness** / P0 | S0. Ownership/tác nghiệp NexEdu độc lập Creator Course; version/replacement/source metadata cần thiết; kiểm Auth config/readiness normal environment. | Giữ ApiResponse/pins/evidence; thêm model/field chỉ khi use case cần. Không reviewer/capacity engine. Auth root cause cần fresh evidence; chuẩn bị content được khi runtime chưa ready nhưng không ký runtime gate. |
| **S2 — Content/example/practice/test/feedback đủ dùng** / P0 | S0; metadata S1. O1 trước rồi O2–O4, bridges, sample inputs/code, worked solutions, test/rationale và nguồn phù hợp. | Maintainer đối chiếu nguồn, làm bài/kiểm đáp án, sửa lỗi trên revision cụ thể. Mọi coverage row có vòng free đầy đủ; không quota Unit/second-reviewer sign-off, không đổi study freeze. |
| **S3 — Admin authoring/canonical continuity** / P0 | S1, dùng S2. Reuse editor/draft/publish; ownership NexEdu, canonical asset có thể phục hồi; fix prerequisite-only change detection. | Admin create/edit/save/reload/publish không cần Creator Course; CAS/fail giữ draft/old version bất biến. Đối chiếu source/serving không overwrite authored revision; không bắt xây import/export subsystem nếu cơ chế đơn giản đủ. |
| **S4 — Free practice/feedback trên path** / P0 | S1 + S2, tích hợp S3. Bài cụ thể, test/đáp án/feedback/retry; account lưu theo promise. Giữ formal practical/retrieval và state chưa chấm. | Guest học/làm/đối chiếu không mua; không dead end chờ review. Open answer chưa chấm không bị gọi sai; reading/self-check không tạo VERIFIED. Không sửa chuẩn/attempts cũ, không reviewer system mới. |
| **S5 — Update/correct/replace/withdraw tối thiểu** / P0 | S1 + S3, content S2. Maintainer nhận báo lỗi, sửa revision/reason, gỡ phần sai/quyền dùng không phù hợp, chỉ replacement/restore. | Normal Admin→Kong→owner service thực hiện vòng sửa/gỡ/khôi phục, có history/reason và chống duplicate/conflict. Không SQL thủ công, review board/routing nhiều cấp/moderation platform mới. |
| **S6 — Continuity/notice theo version** / P0 | S4 + S5. Learner pins/history, guest old URL notice/replacement; thể hiện thay đổi ảnh hưởng nội dung/evidence. | Learner cũ giữ history, người mới thấy revision mới; không silent regrade/auto-transfer mastery; gỡ có reason/next step. In-product notice là mặc định, không yêu cầu email/multi-channel mới. |
| **S7 — Scoped acceptance** / P0 | S2–S6; Auth/DB ready cho authenticated path. Sửa test drift đúng invariant; focused checks + guest/learner/Admin journey + vòng correction. | Maintainer kiểm nội dung/examples/test/feedback, nguồn/quyền phù hợp; free path và continuity/runtime có evidence. Tách source/tests/runtime/internal content review; không staffing artifacts. Exact outcome chỉ supported-live khi §18 đạt; không tự CLOSED M2. |

S2 và chuẩn bị S3 có thể tiến độc lập sau boundary cần thiết. S5/S6 reuse versioning/support hiện có. Trọng tâm là nội dung đủ dùng và vòng duy trì thực hiện được. Domain mới, human-review SLA hoặc independent verification là scope mới, không tự mở từ plan này.

## 16. Runtime verification record

### Kiểm tra mới ngày 2026-09-29

| Check / route | Kết quả quan sát | Giới hạn |
|---|---|---|
| `GET http://localhost:3000/learning-packs` | 200; MCP list hiển thị năm pack và lời giới hạn Web validation, chưa end-to-end support. | Không proof demand/quality. |
| Kong `GET /auth/health` | 200; trace `a873b22b-a503-4d60-b527-79c5dbddd734`. | Liveness, không DB ready. |
| Kong `GET /auth/readyz` | **503**, `Auth database is not ready`; trace `71b3e957-5912-4c60-8fdb-f8d3fa30025d`. | Current blocker của Auth-dependent acceptance; error endpoint không tiết lộ root cause. |
| Course `:3002/health`, `/readyz` | 200 / 200. | Readiness query không full DB parity. |
| Learning `:3006/health`, `/readyz` | 200 / 200. | Chưa signed-in mutation/recovery. |
| Kong `GET /course/api/public/goal-packs` | 200, năm canonical keys; Web version `canonical-goal-public-web-api-foundation-v2`, bốn Unit `courseId:null`; list trace `88be7a2c-0708-49e9-aa91-e2da805e705b`. | PUBLISHED là serving state. Không inventory toàn DB hoặc supported-live. |
| Kong public Unit GET: WEB_HTTP_BOUNDARY / WEB_API_UI_STATES / WEB_API_REQUEST_RACE / WEB_REQUEST_RECOVERY | **4/4 HTTP 200**; source refs chỉ URI/title/locator/version/reviewedAt. | Không test task submission hoặc rights legality. |
| Kong public Unit GET: ASYNC_STATE_MACHINE / SQL_QUERY_SHAPE / AUTH_IDENTITY_SESSION / RETRY_MENTAL_MODEL | **4/4 HTTP 403**, yêu cầu login/enrollment. | Representative một Unit mỗi Course-linked pack; không kết luận toàn Course paid hay inaccessible cho enrolled learner. |
| MCP guest list → Web pack → HTTP Unit | Click thật thành công; outcomes/prerequisite titles/explanations/examples/source link hiện trong DOM. | Chỉ guest DOM/behavior; không responsive/visual audit. Browser size không blocker. |
| MCP HTTP Unit → “Mở bước học tiếp theo” | Đến `/login?returnTo=%2Fdashboard%3Fresume%3Dgoal`; login form hiện. | Không có login/save/submit; URL này không tự chứng minh exact Unit context đã lưu thành goal. |
| MCP console | Public pack/Unit 0 errors/0 warnings; login 0 errors/1 warning logo aspect ratio. | Không full E2E PASS. |
| `pnpm.cmd verify:canonical` | Exit **0**, READY: năm pack, năm producer preflight, bốn technology opportunity. | Đã đọc script: read APIs + internal validation POST, không seed. Direct identity headers không kiểm Auth/Kong session; không so toàn text/rights/DB. |
| Focused Vitest, command bên dưới | Exit **1**; **48 passed / 3 failed / 51 tests**, 2 files pass / 1 fail. | Structural/source-policy evidence; không editorial sign-off. |

Command đã chạy:

```text
pnpm.cmd exec vitest run --pool=threads --maxWorkers=1 services/course-service/test/goal-pack/canonical-content.test.ts services/course-service/test/goal-pack/goal-pack.controller.test.ts services/learning-service/test/foundation/retrieval-policy.test.ts
```

Ba fail trong `canonical-content.test.ts`: line 6 expected four packs, nhận five; line 40 expected 12 objective entries, nhận 16 entries gồm Web objective undefined; line 116 dereference `unit.objective.prompt` gây TypeError. Test còn khóa baseline trước standalone pack. Không sửa test/content trong audit. Không gọi những assertion độ dài và phân phối A/B/C là chứng minh validity/editorial quality.

### Auth/DB limitation và handoff

Đã kiểm tra read-only file `services/auth-service/.env` tồn tại và có `DATABASE_URL`, `DIRECT_URL`, `PORT`; không in giá trị. Readiness source thực hiện `SELECT 1` rồi trả 503 khi lỗi. **Không có evidence mới về root cause Prisma**; `P1011: No credentials are available in the security package` thuộc M1 history, không được lặp lại như chẩn đoán M2 đã tái hiện. Không cần hỏi credential mới chỉ vì readiness fail khi chưa xác định config thiếu.

Direct DB parity, schema/migration parity và authenticated Learner/Creator/Admin runtime **NOT VERIFIED**. M2 audit không sửa Auth, không bypass gateway để gọi mutation như persona, không seed/reset/migrate. S1/R09 nhận điều tra config/logs/DB và khôi phục normal development path trước acceptance; nếu thật sự thiếu external credential sau kiểm config thì hỏi người dùng theo ENV rule.

Không chạy Playwright Test runner trong lượt này vì cần giữ audit read-only và Auth chưa ready. `spawn EPERM` là limitation lịch sử M1, **không phải lỗi runner mới tái hiện ở M2**. MCP guest journey không thay cho toàn E2E suite. Không thực hiện publish/retire/correction runtime nên F08–F10 vẫn SOURCE/PRODUCT GAP; không fake lifecycle PASS.

Browser tạo năm artifact tạm của lượt này (bốn snapshot YAML, một console log); đã dọn đúng các file task tạo sau khi chép observation vào record. Không tạo account, goal, submission, order hoặc fixture; không xóa session/history có sẵn.

### 16.1 Fresh coordinated acceptance — 2026-10-01

Record này supersede UNKNOWN runtime/content của audit trước cho đúng O1–O4. Không sửa dated audit/lifecycle history.

| Slice | Current status | Evidence và giới hạn |
|---|---|---|
| S1 | DONE | NexEdu Foundation pack/Admin authoring độc lập Creator/Course. 23 unit có null Course/CourseVersion/LessonVersion pins. Learning validates owner snapshot isFoundation, exact version/unit/key/practice; retired save cần historical same-user pin. Existing Neon targets verified; readiness và migration ledger read-only PASS. |
| S2 | DONE | v6 đủ explanation→worked example→practice→feedback→next step. O1 free entry self-check/Network guide; O2 JS/JSON/Promise bridge/status/parse/schema recovery; O3 runnable deferred A/B; O4 rollback/unknown/key conflict/Retry-After/composite trace. MDN/React/AWS/RFC official sources đối chiếu, REFERENCE_LINK_ONLY/locator/attribution và ví dụ NexEdu tự biên soạn. Review nội bộ đúng content hash, không expert/legal blanket claim. |
| S3 | DONE (giữ) | Không reopen. Fresh v6 revision edit/save/reload→review→publish qua UI/Kong. Unreviewed publish 409, stale updatedAt PUT 409 giữ draft. Admin export→existing recovery JSON 6 versions/23 units; không reseed lượt này. |
| S4 | DONE | Guest v5/v6 O1–O4 sai→đúng/rationale không save/paywall. First learner v5 O1–O4 save/reload và explicit goal save. New learner v6 O1–O4 save/reload. SELF_REPORTED/affectsMastery=false; practical/retrieval requirements/producer IDs unchanged. |
| S5 | DONE (giữ) | Normal correction/withdraw/restore v3→v4→v5 đã có evidence trước resume; không reopen. Fresh v5→v6 Admin correction. Withdrawn v3 chỉ reason/notice/replacement, không old content/practice. |
| S6 | DONE | Old learner v5 notice→matching v6, history retained và retired O4 practice save/reload. Guest retired notice không private history. Withdrawn v3 “Mở nội dung thay thế v6” đi O1 v6. New discovery v6. Route đổi unit không giữ radio/result/old attempt; source remount key gồm unit + user/guest. In-product owner-derived notice là fallback, không email dependency. |
| S7 | DONE | Final MCP/Kong/API/DB acceptance và 6 focused files/90 tests PASS. Product Owner duyệt exact scope/limits và promotion O1–O4 v6 ngày 2026-10-01; supported-live trong scope này, không human learning-effectiveness claim. |

**Delegation:** `foundation_boundary` boundary/attempt validation/existing Learning tests; `content_review` canonical content rồi read-only published-v6 grade/content; `runtime_parity` readiness/verified owner DB read-only, không browser/file mutation; coordinator shared Course snapshot/type/grading, UI locator/remount, Admin review/publish/export, integrated journey/docs. Handoff task/files/behavior/verification/risk/PASS đã đọc/reconcile; agents dừng. Model/effort giữ cấu hình. Không concurrent shared-file edits.

**Direct M2 gaps sửa:** Snapshot thiếu isFoundation và attempt thiếu version/unit/practice/pin validation. Course grade từ chối safe retired unit tạo dead end cho pinned learner (regression RED 404→GREEN). Admin practical tests obsolete được sửa theo dispute-coordinator authority, giữ aggregation/conflict coverage. Unit local results cần remount khi đổi unit/account. Source editor thêm locator, date label đổi thành “Đối chiếu nguồn”. O2 không retry mù access/parse/schema errors; O3 executable race; O4 thêm rollback/key conflict/composite reasoning. Chỉ v6 thay đổi content; v5/history không rewrite/regrade.

**Runtime/checks:** Auth/Course/Learning direct readyz và Kong health/gateway readyz đều 200. Auth 19/Course 31/Learning 31 applied migrations, gồm hai M2 migrations, không unfinished/rolled-back; Prisma CLI engine-download bị proxy lỗi nên dùng direct read-only ledger, không claim CLI PASS. Initial refusal là service chưa chạy; historical P1011 không tái hiện. Windows watch EPERM xử lý bằng normal build/start; Kafka warning còn nhưng ready. Course/Learning build, Web tsc --noEmit và git diff --check PASS. Editor Impeccable detector `[]`, giữ design system.

**Exact v6 serving:** version `0b4a8f5d-b0c4-4abc-a481-3574fe930b5b`; live unit IDs O1 `f8e8fa88-dcbf-4bc3-8501-0ae9aa9a4b0a`, O2 `a40ab709-202e-409e-bfe9-df14b98865ed`, O3 `23f99d90-2ce4-4dc8-81c6-f3b33891734a`, O4 `2128409c-ed09-487b-8873-265e3913f0bb`. Publish regenerates draft unit IDs; public/export/DB match. Wrong B/A/A/A=false, correct A/C/B/C=true, rationale/version match. O2 code checked empty/success/invalid JSON/shape/204/400/401/403/408/429/500/501/network, previousItems retained. O3 B applied/A ignored/visible B. O4 trace covers confirmed commit/rollback/unknown, same-key changed payload/new logical request, Retry-After and stop conditions. Source checks support link-only/original policy, không blanket legal determination.

**Negative acceptance:** learner Admin list/draft/export 403/null; guest history 401; guest/spoof-header save denied Kong 404/no row. Unknown practice 400/no row. Matching duplicate 200 same ID; changed payload same key 409. Second learner query with first learner ID leaks zero rows. Unpinned learner retired-v5 save 409/null, trace `47bbdd72-6e7e-4a7b-b652-b0d0608761cd`, no write. Unreviewed publish/stale draft PUT 409. During restart goal save visibly failed/no goal; retry after readiness succeeded. Persona mutations use signed-in bearer through Kong, không bypass identity header.

**Independent DB parity:** post-publish snapshots 12:52:43–44Z giữ first learner active v5 goal hash `a8b5ef4e6ece4231b81dfb445abe20cb76e08aa767b2e200b106d875bbc7fd25`, requirementHash `0c09f4bf62a2c66631cef3f53f8b378cea1325ec1152adde55b6187759e2cb2f`, projection hash `3d2ec6d1b10a9f8c7a26b34358fd6d4befead60a58c85563d1b1c2e8c8987356`, six-attempt-set hash `1f9bec7848d83a365e9e0f7a42500779795aa44c5ad13149b21964f015e13873`. Snapshot 12:58:10Z only delta retired O4 `026ed019-7cf2-4d96-8409-e3db28015698`, correct C, same goal; seven-attempt hash `2b8fa4d2a34efebd7fc6414232fef67954cea0c2d3dd970169c56942b1d5a8a4`. Original six row hashes unchanged, including old v3 correct/v5 wrong. Goal/projection hashes unchanged, four UNKNOWN/MISSING/UNOBSERVED/verified=false projections.

New learner snapshot 13:02:36.694Z: `nexedu-canonical-student-new`, exactly 4 correct v6 attempts matching four live units, all goalPlanId=null, no cross-user link. IDs `47133b7f-e8fa-4e72-8546-6d53d6e97d25`, `d3c0be43-9ad1-4a19-833f-8cce69b21e59`, `16c1b7f3-a9bf-4529-bcbd-ca902650ba3e`, `a81b94d3-9fc0-40ee-88b0-aa5dd39aebca`. API SELF_CHECK/SELF_REPORTED/affectsMastery=false. Two unrelated v1 projections remain UNKNOWN/verified=false at 13:04:12.634Z. Self-reported correctness không independently graded evidence.

Final focused command 19:57 +07, 6 files/90 tests PASS:

```text
pnpm.cmd exec vitest run --pool=threads --maxWorkers=1 services/course-service/test/goal-pack/goal-pack.controller.test.ts services/course-service/test/goal-pack/goal-pack-draft.controller.test.ts services/course-service/test/goal-pack/canonical-content.test.ts tests/seed/canonical-producer-contract.test.ts packages/types/test/foundation-practice.test.ts services/learning-service/test/foundation/foundation.controller.test.ts
```

R01–R10 accepted M2 portions have scoped ownership/lifecycle/internal correction/support facts/duplicate recovery/version notice/privacy/readiness/vocabulary evidence above. R05 commercial execution M4; account merge/general discovery/personalization M3/M4; broad moderation/assignment/notification automation ngoài M2 theo §14, trigger là authorization riêng. Không yêu cầu Plan 3 CLOSED, không mở later stage. Maintainer technical journey không proof human learning effectiveness.

## 17. Risks / UNKNOWN / product decisions

| ID | Điều chưa biết / risk | Quyết định đề xuất / người nhận |
|---|---|---|
| **PD01 — RESOLVED** | Feedback/review mặc định. | E21 chốt knowledge→example→practice/test→feedback→update/correction với review nội bộ; không independently/expert verified hoặc mặc định chấm cá nhân mọi bài. Formal evidence giữ chuẩn/history. |
| **PD02 — RESOLVED** | Owner/reviewer/capacity trong đồ án. | NexEdu chịu trách nhiệm; một Admin/content maintainer có chuyên môn kiêm các việc. Không cần tên/giờ/backup/capacity subsystem; không hỏi lại trừ product promise mới. |
| U01 | License/permission/source revisions và original authorship chưa xác minh. | Owner thu evidence S2; phần không có quyền reuse phải link/viết lại/thay bằng nguồn hợp lệ; không declare compliant. |
| U02 | Demand/relative value Java vs Web vs Database và công biên tập chưa đo. | Narrow-first là product judgment, không user validation. Đo O1 effort; dùng learner questions/feedback khi có để mở breadth. |
| U03 | Auth 503 root cause/current DB parity/process revision chưa rõ. | R09/S1; không gọi P1011 lịch sử là current diagnosis. Không reset DB để sửa audit. |
| U04 | Guest retired links và full correction notification chưa exercise runtime. | Source cho thấy gap; S6/S7 cần case thật trên authorized development data, giữ history. |
| U05 | Mở rộng nội dung nhanh hơn khả năng duy trì thực tế. | Giữ scope nhỏ đủ vòng học; ưu tiên sửa lỗi/đáp án hơn breadth, không cần throughput/staffing gate. |
| U06 | Rights restriction xung đột việc giữ nội dung cũ | Giữ evidence/metadata hợp lệ nhưng chặn nội dung bị rút khi cần; reviewed replacement/notice. Không absolute promise mọi old content luôn đọc được. |
| U07 | Course/pack/producer cùng concept nhưng không tương đương claim | Không merge evidence tự động; review crosswalk/version impact trước reuse. |
| U08 | Chọn HTTP quá rộng hoặc lab/backend mới làm trượt scope | Chỉ HTTP đủ cho O1–O4; không server framework, TLS internals, distributed transactions hay production charging lab. |
| U09 | Historical docs/test naming tạo cảm giác đã expert-reviewed | Giữ dated history, ghi boundary mới; sửa living tests/labels đúng phạm vi khi implementation được phép. |

Không chặn audit hoặc technical preparation bằng thiếu participant nghiên cứu. **HUMAN VALIDATION PENDING** chỉ dùng khi tiêu chí thực sự cần người dùng/nghiên cứu; maintainer kiểm nội dung/đáp án là trách nhiệm phát hành riêng, không thể thay bằng structural test PASS.

## 18. M2 exit gate — PASS / CLOSED 2026-10-01

Một outcome chỉ được gọi **supported-live** khi tất cả điều kiện tương ứng dưới đây có evidence; gate kiểm từng outcome và cả path nếu quảng bá O1–O4 như một đường hoàn chỉnh.

- [x] Product Owner duyệt exact scope, audience, prerequisites, free/paid và feedback/verification limits; outcome ngoài scope được nói rõ. Approval trực tiếp ngày 2026-10-01 tại closure record đầu file, áp dụng O1–O4 v6.
- [x] Người đúng prerequisite đi hết free path: explanation, worked example, practice inputs, solution/feedback, bước tiếp theo, lưu tiến trình theo promise; không hidden Course purchase hoặc paid review bắt buộc.
- [x] Nguồn/use basis/attribution phù hợp; maintainer đã đối chiếu nguồn, làm ví dụ/bài tập và kiểm test/đáp án trên revision publish. Ghi ngắn việc đã kiểm/sửa, không cần independent sign-off.
- [x] E21 chốt trách nhiệm NexEdu và Admin/content maintainer có chuyên môn kiêm review nội bộ; không yêu cầu reviewer độc lập/capacity system. Đây là policy acceptance, không xác nhận content/runtime đã đạt.
- [x] Platform duy trì foundation khi không có Creator thương mại/Course owner; attribution và quyền dùng vẫn đúng khi tác giả rời đi.
- [x] Admin/operator thực hiện create→review→publish và một vòng update/correction→replace/withdraw→restore qua normal product path, không SQL/seed thủ công để pass.
- [x] Learner cũ/new learner/guest bookmark có behavior rõ khi version đổi; pin/evidence/history giữ nguyên hoặc supersession có reason; unsafe content bị hạn chế; replacement free; notification failure có status fallback.
- [x] Runtime Auth/Course/Learning cần thiết ready; guest + authenticated learner + authorized operator, negative ownership/privacy, duplicate/conflict/recovery có fresh acceptance qua Web/Kong/owner state. Direct DB parity được ghi riêng.
- [x] Focused normal tests không còn assumption obsolete trong scope; structural checks, API readiness, editorial sign-off và human outcomes không bị gộp thành một PASS.
- [x] R01–R10 phần đã nhận đạt scoped acceptance; phần deferred có owner/trigger; không cần Plan 3 CLOSED, không mở M3/M4/M5.
- [x] Product Owner quyết định promotion theo evidence ngày 2026-10-01: O1–O4 v6 supported-live scope đầu tiên theo limits đầu file/§16.1. Coordinator đánh dấu M2 CLOSED sau approval; không suy closure từ audit/technical completion riêng lẻ.

## 19. Handoff sang M3 — không mở M3

Sau M2 và authorization riêng, bàn giao cho M3: outcome/prerequisite/free-path matrix đã duyệt; support/claim limits; exact Pack/Unit/producer versions và equivalence/correction decisions; learner continuity và notice contract; runtime acceptance/limitations; persona feedback có thật và unresolved cases. M3 có thể audit broader goal/discovery/return behavior trên nền đó.

Không bàn giao seed count như coverage, published catalog như supported-live, `reviewedAt` như quality, reviewer role như capacity hoặc MCP guest navigation như full E2E. Không yêu cầu M3 sửa các blocker nội dung/rights/free path đã là exit gate M2. Account merge, general personalization, broader commercial ecosystem và AI vẫn ở stage chưa được mở.

**Audit verdict tại 2026-09-29: READY FOR M2 IMPLEMENTATION. Current disposition 2026-10-01: M2 CLOSED.** S0 accepted input, S1–S7 DONE; technical acceptance §16.1 và Product Owner approval hoàn tất Exit Gate §18 cho O1–O4 v6. Historical pause/audit records giữ nguyên dưới nhãn lịch sử. M3/M4/M5 chưa mở.
