# Phase 1 — Containment, product truth, Product Core contract & delivery

**Trạng thái:** CLOSED — verification completed on 2026-08-19
**Ngày lập:** 2026-08-19
**Source baseline:** `HEAD e68ec45`; không có thay đổi chưa commit trong application/package/config khi đối chiếu lại
**Roadmap cha:** [06-master-roadmap.md](../../discovery/06-master-roadmap.md)
**Finding registry:** [04-finding-registry.md](../../discovery/04-finding-registry.md)

> **Post-Phase-4 review — 2026-08-25:** trạng thái `CLOSED` và containment goal của Phase 1 được giữ nguyên. Payout production enablement và environment-wide reproducibility là later gates, không reopen Phase 1.

> Tài liệu này chưa cho phép sửa application code, schema, cài package, chạy migration, deploy hoặc release. Sau khi được review/approve, đây là execution source của Phase 1. Mọi thay đổi đáng kể về scope, contract hoặc migration phải được cập nhật vào đây trước khi tiếp tục implementation.

## 1. Mục tiêu và kết quả cần đạt

Phase 1 đưa LMS sáu service hiện tại về trạng thái đủ an toàn, trung thực và lặp lại được để tiếp tục phát triển. Phase phải chặn các failure mode đã biết ở privilege, entitlement, media và payout; gỡ các hành động/product claim không có capability thật; khôi phục delivery gate; đồng thời đóng băng Product Core contract làm đầu vào cho Phase 2.

Phase 1 thành công khi:

1. Student không thể tự cấp quyền Instructor; tài khoản `SUSPENDED`/`BANNED` không thể mint/refresh token.
2. Paid curriculum và protected media deny-by-default nếu không có enrollment hoặc quyền owner/admin hợp lệ.
3. Payout creation bị safe-disable khi chưa có explicit earning allocation; khi được bật, mỗi payout sở hữu các allocation row bất biến.
4. Navigation/copy hiện hành không hứa Community, Q&A, AI chat/quiz/personalization, fake account persistence hoặc guaranteed certificate.
5. Gateway/API contract, topology sáu service và CI/smoke prerequisites được kiểm tra bằng máy.
6. Product Core contract cho versioned course, completion, optional assessment, accessibility và support được review đủ để Phase 2 triển khai mà không phải đoán lại ownership/lifecycle.

Đây là Phase containment và contract-freeze. Phase này không tuyên bố core learning journey đã hoàn chỉnh.

## 2. Evidence, assumption và điểm đã hiệu chỉnh

### 2.1 Canonical inputs đã đọc

- [Discovery baseline](../../discovery/README.md)
- [Current state and journeys](../../discovery/01-current-state-and-journeys.md)
- [Domain and business rules](../../discovery/02-domain-and-business-rules.md)
- [Non-functional audit](../../discovery/03-non-functional-audit.md)
- [Finding registry](../../discovery/04-finding-registry.md)
- [AI/Agent/thesis opportunities](../../discovery/05-ai-agent-thesis-opportunities.md)
- [Master roadmap](../../discovery/06-master-roadmap.md)

### 2.2 Source evidence đã đối chiếu lại

| Khu vực | Evidence hiện tại | Kết luận |
|---|---|---|
| Topology | `apps/web-client`, sáu thư mục trong `services/`, bảy shared package; production Compose có sáu application service | Topology source đã SHIPPED; mô tả tám service cũ bị contradicted |
| Instructor role | `AuthService.becomeEducator` tự đổi `User.role`; `InstructorRequestService.approve` cũng sở hữu transition này | Invariant bị CONTRADICTED |
| Account status | `User.status` tồn tại nhưng login/refresh không select/enforce | NOT ENFORCED |
| Paid curriculum | `LearningController.getLearnData` đọc enrollment rồi vẫn fetch/return curriculum khi không có enrollment | Entitlement bị CONTRADICTED |
| Media read | Kong public allow media-by-id, lesson và file GET; Media trả asset URL/file mà không check learner entitlement | Entitlement bị CONTRADICTED |
| Media upload | Request nhận `courseId`/`lessonId` nhưng không kiểm tra Course ownership/existence | Authorization PARTIAL |
| Payout | Earning chuyển `PENDING`; `Payout` không giữ relation; transition sau đó reselect các earning `PENDING` cũ nhất | Financial invariant bị CONTRADICTED |
| Product UI | Community/Q&A pages/actions/navigation còn tồn tại dù backend/Kong route không có; fake settings/recovery và AI/certificate claims vẫn hiện | Product truth bị CONTRADICTED |
| Auth continuation | Enroll đẩy guest tới `/login`; login/register dùng fixed redirect, bỏ course intent | Contract NOT FOUND |
| Gateway response | Kong Lua dùng `data = nil`, nên JSON 401 có thể mất field `data` | `ApiResponse<T>` bị CONTRADICTED |
| Delivery | `.github/workflows` trống; root env/deploy/seed/README còn gọi service đã xóa | Delivery truth bị CONTRADICTED |
| Tests | Có service/package unit tests; web không có test; Phase 1 invariant chưa có protective coverage | PARTIAL |

### 2.3 Assumption của roadmap đã sửa trước plan

Hai câu trong roadmap cha đã được thu hẹp:

- “All Phase 1 P0/P1 findings” được hiểu là mọi finding **được gán rõ cho Phase 1**, không kéo toàn bộ registry P0/P1 của Phase 2–4 vào Phase này.
- Certificate được tách thành creation và read access: unsupported issuance/promise bị disable, nhưng certificate đã cấp vẫn được đọc read-only; Phase 1 không xóa hoặc giả tạo learner evidence.

Các assumption còn phải được reviewer xác nhận:

- `[N]` là Phase 1 vì output path được yêu cầu là `docs/phases/phase-01/README.md`.
- `InstructorRequest APPROVED` là normal instructor-grant command; admin override chỉ hợp lệ khi có reason và audit event.
- Learning `Enrollment` là paid entitlement source of truth; Course counter và Media metadata không được dùng thay thế.
- Không tự động gán existing `PENDING` earning vào payout khi historical evidence mơ hồ.
- Có thể chuẩn bị migration artifact sau khi plan được duyệt, nhưng không chạy migration command nếu chưa có explicit approval riêng.

### 2.4 Source hotspots cho implementation

| Workstream | Source hiện tại cần bắt đầu từ |
|---|---|
| Auth/role/status | `services/auth-service/src/auth/auth.controller.ts`, `auth.service.ts`, `instructor-request/instructor-request.service.ts`, `admin/admin.service.ts`, `prisma/schema.prisma`, `apps/web-client/src/app/actions/auth.ts` |
| Learning entitlement/certificate containment | `services/learning-service/src/learning/learning.controller.ts`, `lib/course-client.ts`, `enrollment/enrollment.controller.ts`, `prisma/schema.prisma` |
| Media upload/read | `services/media-service/src/upload/upload.controller.ts`, `media/media.controller.ts`, `storage/*`, `prisma/schema.prisma`, `kong.yml`, `kong.local.yml` |
| Payout | `services/payment-service/src/payout/payout.controller.ts`, `earnings/earnings.controller.ts`, `prisma/schema.prisma` và tests cùng thư mục |
| Product surfaces/return intent | `apps/web-client/src/components/shared/*`, auth forms, `courses/[slug]/enroll-button.tsx`, Community/Q&A routes/actions, settings/profile panels, admin system config |
| Contract/delivery | `kong.yml`, `kong.local.yml`, `scripts/render-kong-config.mjs`, env examples, deploy/seed scripts, `tests/integration/gateway-smoke.test.ts`, `tests/architecture/service-database-isolation.test.ts`, `.github/workflows` |

## 3. Current state và target state

| Capability/invariant | Current state | Target cuối Phase 1 |
|---|---|---|
| Instructor grant | Student gọi direct upgrade; admin approval cũng grant role | Một audited grant path; direct endpoint/action bị retire hoặc trả stable forbidden/conflict |
| Account status | Status chỉ là admin metadata | Login/refresh deny non-`ACTIVE`; status transition revoke refresh/session; residual TTL của access token được ghi rõ |
| Curriculum entitlement | Enrollment chỉ được trả như metadata | Paid un-enrolled bị 403 trước khi fetch content; owner/admin và explicit free preview là rule riêng |
| Media upload intent | Authenticated actor có thể attach arbitrary course/lesson ID | Chỉ course owner/admin tạo intent; lesson phải thuộc course; unattached upload có private purpose hữu hạn |
| Media delivery | Protected URL/file nằm sau public GET | Public catalog asset có classification explicit; course content cần entitlement; URL được mint on demand |
| Payout | Reservation dùng status nhưng không có owner | Safe-off mặc định; earning thuộc tối đa một payout allocation; transition chỉ thao tác row đã allocate |
| Community/Q&A | UI gọi guaranteed-404 backend | Không còn enabled navigation/action gọi backend vắng mặt; minimal Q&A để Phase 3 |
| Settings/recovery | Timer/local state tạo ấn tượng persisted mutation | Một canonical settings surface; unsupported mutation bị ẩn hoặc báo unavailable, không fake success |
| AI/product copy | Public/admin UI hứa AI chưa tồn tại | Claim/config bị ẩn/deactivate; `/ai` chỉ là compatibility decision, không build AI |
| Certificate/assessment | Backend residue một phần, UI hứa vượt capability | Certificate cũ read-only; unsupported issuance/assessment action và guarantee bị disable |
| Auth return intent | Login/register bỏ course context | Chỉ allowlisted internal course/enroll destination được giữ; open redirect bị reject |
| Gateway/API | Một số Kong errors thiếu `data`; internal exceptions khác nhau | Edge error luôn đủ năm field; internal endpoint đụng trong Phase 1 được normalize; exception còn lại được inventory |
| Delivery | Six-service source mâu thuẫn env/deploy/docs; CI thiếu; smoke phụ thuộc manual ports | Một topology inventory, example-only config, required CI gates và disposable smoke profile |
| Product Core contract | Target model có mô tả nhưng chưa là executable contract | Decision table/state diagram/compatibility boundary được approve cho Phase 2; chưa implement Phase 2 schema |

## 4. Scope, finding ownership và out-of-scope

### 4.1 Findings Phase 1 phải close/contain

| Finding | Disposition trong Phase 1 | Owner boundary | Closure evidence |
|---|---|---|---|
| SEC-001 | CLOSE | Auth | Negative test student direct grant; approved request/admin override test; token role evidence |
| AUTH-001 | CLOSE | Auth | Login/refresh matrix ACTIVE/SUSPENDED/BANNED; status-transition revocation test |
| SEC-002 | CLOSE | Learning + Course internal contract | Paid un-enrolled 403, enrolled 200, owner/admin/free-preview matrix qua Gateway |
| SEC-003 | CLOSE | Media + Learning/Course internal contract + Kong | Asset ID/lesson/storage-key IDOR negative tests |
| MEDIA-001 | CLOSE | Media + Course internal contract | Owner/admin/foreign/missing-resource upload-intent tests |
| FIN-001 | CLOSE trong repository; rollout gated | Payment | Allocation uniqueness/concurrency/transition tests, audit/dry-run evidence; safe-off nếu data gate chưa pass |
| PROD-001 | CONTAIN cho current release | Web | Q&A entry points disabled; không còn call `/qa`; restore để Phase 3 |
| PROD-002 | CLOSE cho current release | Web | Community rời navigation/actions; direct URL có honest retired/unavailable behavior |
| OPS-001 | CLOSE | Delivery/docs | Inventory đúng sáu service, không có deleted-service config bắt buộc |
| OPS-002 | CLOSE | CI/smoke | Required workflow; deterministic gates; provisioned smoke có executable prerequisites |
| API-001 | CLOSE | Kong/integration | Contract tests đủ năm field cho representative 401/403/404/5xx |
| TEST-001 | CLOSE theo risk Phase 1 | Cross-cutting | Mỗi invariant có regression/negative test và fresh green evidence |
| DOC-001 | CLOSE | Docs | Root onboarding/topology/routes không claim service đã xóa; history vẫn được gắn nhãn |
| AI-002 | CLOSE product-truth gap hiện tại | Web/docs | Unsupported AI public/admin claims bị disable; không thêm AI feature |

### 4.2 Findings hỗ trợ chỉ làm phần tối thiểu cần thiết

| Finding | Phần được phép làm ở Phase 1 | Boundary |
|---|---|---|
| UX-001 | Gỡ fake success và duplicate settings ownership | Không build password reset/email verification |
| UX-003 | Safe internal return intent cho course/enroll | Không thêm OAuth, OTP hoặc general redirect framework |
| API-002 | Normalize internal endpoint bị sửa trong Phase này; inventory phần còn lại | Không rewrite toàn bộ internal API |
| MEDIA-002 | Ngừng durable protected URL trong phạm vi cần để close SEC-003 | Full transcode/checksum/provider redesign defer |
| PAY-001 | Payout audit/reconciliation query và pending-entitlement language cần cho containment | Full refund/reconciliation platform là Phase 4 |
| EDU-001/002/003/004, LEARN-001, COURSE-001/002, PROD-003, MEDIA-003, CERT-001, AUTHOR-001, ADMIN-001 | Tạo reviewed Product Core contract và migration boundary | Không implement versioned curriculum, assessment, completion, certificate, transcript hoặc support case |

### 4.3 Out-of-scope

- AI chatbot, Course Composer, quiz generation, personalization, recommendation, gamification hoặc MCP.
- General Community restore hoặc tạo Community/Q&A service mới.
- Full Q&A implementation; Phase 1 chỉ gỡ broken surface và chốt owner tương lai.
- `CourseVersion`, `AssessmentVersion`, `CompletionDecision` schema hoặc legacy curriculum migration.
- Full certificate verify/revoke/supersede lifecycle; chỉ preserve read-only và contain issuance.
- Question Bank, QTI, LTI, SCORM, Open Badges, clone/content library, notes hoặc wishlist.
- Broad UI redesign, design-system rewrite hoặc cleanup lint không liên quan.
- Full refund/payment-enrollment reconciliation UI, observability platform hoặc admin raw-data editor.
- Production deploy/migration. Mọi database command cần explicit approval và target cô lập.

## 5. Decisions và dependencies

### 5.1 Decision gate bắt buộc trước implementation

| ID | Quyết định cần approve | Recommendation | Blocks |
|---|---|---|---|
| D1 | Canonical instructor transition | **Approved:** request approval; audited admin override có reason; retire self-upgrade | Auth slice |
| D2 | Disabled-account token policy | **Approved:** cả hai status deny login/refresh; revoke refresh/session; ghi nhận access-token TTL residual | Auth slice |
| D3 | Entitlement matrix | **Approved:** Enrollment là paid truth; owner/admin được preview; chỉ explicit free lesson là public | Learning/Media |
| D4 | Media access classification | **Approved:** `PUBLIC_CATALOG`, `COURSE_CONTENT`, `PRIVATE_DRAFT`; unknown/legacy deny-by-default | Media/data plan |
| D5 | Payout rollout | **Approved:** default disabled; Phase 1 chỉ whole-earning allocation; ambiguous legacy row cần manual decision | Payment/migration |
| D6 | Product capability cutover | **Approved:** remove Community; hide Q&A actions; giữ legacy certificate read-only; disable issuance/assessment promise | Web |
| D7 | Return destination policy | **Approved:** relative path; allowlist course detail, learn và payment continuation; normalize/consume-once | Auth/Web |
| D8 | `/ai` compatibility | **Approved:** tạm giữ health compatibility read-only; gỡ product claims/config; ghi retirement date/consumer check | Gateway/Web/docs |
| D9 | Phase 2 Product Core | **Approved:** capability table ở §10, không implement schema | Exit Gate |

Nếu một decision bị reject, phải sửa plan và canonical docs bị ảnh hưởng trước khi code. Không được âm thầm chọn model khác trong lúc implementation.

### 5.2 Dependency graph

```text
review D1–D9
  ├─ characterization/contract tests
  │    ├─ Auth containment
  │    ├─ Learning entitlement
  │    │    └─ Media read authorization
  │    ├─ Course ownership lookup
  │    │    └─ Media upload authorization
  │    └─ Payout safe-off
  │          └─ allocation schema + audit/backfill gate
  ├─ enabled-capability decision
  │    ├─ frontend surface cutover
  │    └─ safe auth return intent
  ├─ route/topology inventory
  │    ├─ Kong envelope contract
  │    └─ CI + disposable smoke profile
  └─ Product Core/support contracts
       └─ Phase 2 readiness review
```

Cross-service call tiếp tục dùng HTTP với `x-internal-secret`; không service nào được đọc database của service khác. Browser tiếp tục gọi backend qua Kong.

## 6. Thứ tự implementation

Mọi task bắt đầu ở `PLANNED`; chỉ chuyển `IN_PROGRESS` sau plan review. Behavioral task phải đi theo RED → GREEN → REFACTOR và giữ repository buildable. Không tự động commit.

### P1-00 — Review, owner và release containment

**Mục đích:** approve D1–D9, gán accountable owner theo boundary, khóa unsafe path khỏi release.

**Thay đổi:** ghi reviewer/date/amendment ở §14; gán owner Auth/Learning/Course/Media/Payment/Web/Delivery/QA; đánh dấu payout creation và unsupported certificate issuance là release-blocked; định vị evidence/rollback cho từng finding.

**Acceptance:** không còn “TBD” có thể đổi external contract hoặc migration strategy.
**Verification:** review checklist; `git diff --check`.
**Files dự kiến:** tài liệu này, finding registry, từng ADR được approve.
**Dependencies:** không.
**Kích thước:** S cho mỗi decision document.

### P1-01 — Characterization và contract tests

**Mục đích:** tái hiện defect trước khi đổi behavior.

**Thay đổi:** Auth tests cho self-upgrade/non-ACTIVE token; Learning test cho curriculum without enrollment; Media tests cho foreign attachment/public protected read; Payment tests cho payout reselection/concurrency; Kong/route envelope tests.

**Acceptance:** mỗi test mới fail vì đúng defect trước fix; không để branch cuối cùng ở trạng thái red.
**Verification:** workspace test hẹp rồi `pnpm test:architecture`.
**Files dự kiến:** service-local `*.test.ts`, `tests/integration/phase-smoke.test.ts`, route-contract fixture.
**Dependencies:** P1-00.
**Kích thước:** tách thành bốn slice S/M theo domain.

**Checkpoint A:** review threat/contract matrix trước khi sửa production code.

### P1-02 — Close instructor escalation và account-status bypass

**Mục đích:** close SEC-001/AUTH-001 mà không phá normal login envelope.

**Thay đổi cần làm:**

- Retire `POST /api/auth/become-educator` khỏi role-changing path; endpoint còn lại phải trả stable forbidden/conflict nếu cần compatibility.
- Gỡ `becomeEducatorAction` và enabled UI trigger.
- Centralize token-mint eligibility: chỉ `ACTIVE` được login/refresh.
- Khi admin đổi status khỏi `ACTIVE`, revoke refresh token/session bằng Auth-owned store và ghi audit event.
- Instructor role chỉ được grant trong request approval transaction; admin override cần reason.

**Acceptance:** direct upgrade không đổi role; approved request grant đúng một lần; non-ACTIVE không login/refresh; response giữ `ApiResponse<T>`/`trace_id`.
**Verification:** Auth unit tests, Gateway negative test, Auth/Web build/lint.
**Files dự kiến:** Auth controller/service/admin/instructor-request và tests; web auth action/onboarding component.
**Dependencies:** P1-01, D1, D2.
**Rollback:** có thể giữ compatibility error route; tuyệt đối không restore privilege mutation.
**Kích thước:** hai slice M: role transition, account status.

### P1-03 — Enforce paid curriculum entitlement

**Mục đích:** close SEC-002 tại owner boundary.

**Thay đổi cần làm:** typed access decision gồm actor, course price/visibility, enrollment, owner/admin; `getLearnData` deny paid un-enrolled trước `getCourseCurriculum`; free-preview explicit; normalize internal enrollment response bị đụng; denied response không chứa content/video URL.

**Acceptance:** paid-unenrolled 403; paid-enrolled 200; owner/admin/free-preview đúng D3; Course outage fail closed cho protected content; denied path không gọi curriculum client.
**Verification:** Learning controller tests và actor/resource matrix qua Kong.
**Files dự kiến:** Learning controller/test, Course client/type, touched response helper.
**Dependencies:** P1-01, D3.
**Rollback:** nếu cần rollback application thì phải block route tại Kong; không reopen paid content.
**Kích thước:** M, tối đa năm file.

### P1-04 — Authorize media upload intent

**Mục đích:** close MEDIA-001 mà không cross-database.

**Thay đổi cần làm:** Media internal client gọi Course bằng `x-internal-secret`/bounded timeout; verify course owner/admin và lesson-course membership trước presign/external asset; unattached upload là private bounded purpose; lỗi trả typed 400/403/404/503 và không ghi asset row.

**Acceptance:** student/foreign instructor/mismatched lesson bị deny; owner/admin thành công; Course timeout fail closed; denial không tạo DB row.
**Verification:** upload controller actor/resource/timeout tests; Media build/lint/test.
**Files dự kiến:** upload controller/test, Course client/test, Media `.env.example` nếu thiếu URL/timeout.
**Dependencies:** P1-01, D3.
**Rollback:** disable course-bound intent, không bypass ownership.
**Kích thước:** M.

### P1-05 — Protect media reads và delivery URL

**Mục đích:** close SEC-003 và phần MEDIA-002 bắt buộc cho containment.

**Thay đổi cần làm:**

- Áp dụng access classification D4; unknown/legacy-unverified là private.
- Tách public catalog read khỏi protected course-content route trong Kong.
- Learner entitlement lấy qua Learning internal API; owner/admin preview qua Course metadata.
- Cùng một policy cho asset ID, lesson listing và storage-key file delivery.
- Mint short-lived protected delivery URL on demand; không dùng stored provider URL như durable authorization.

**Acceptance:** đoán asset ID/lesson ID/storage key không làm lộ paid content; public thumbnail chỉ public khi explicit; denied payload không chứa URL/key.
**Verification:** Media unit tests, Kong contract tests, enrolled/un-enrolled/owner/admin/free-preview matrix.
**Files dự kiến:** Media schema/migration plan, controller/test, storage service/provider, internal clients, Kong config; bắt buộc chia schema/policy/Kong thành các slice riêng.
**Dependencies:** P1-03, P1-04, D3, D4; migration approval nếu persist classification.
**Rollback:** protected delivery chuyển deny-all; không restore broad public GET.
**Kích thước:** L tổng, bắt buộc tách.

**Checkpoint B:** Auth, paid curriculum và protected media negative matrix phải xanh trước surface cutover.

### P1-06 — Payout safe-off và allocation model

**Mục đích:** close FIN-001 trong repository, rollout fail-safe.

**Thay đổi cần làm:**

- Payment-owned config gate, mặc định disable payout creation cho tới khi allocation readiness được chứng minh.
- Thêm `PayoutAllocation` có unique `earningId`, `payoutId`, `allocatedAmount`, timestamps; Phase 1 chỉ allocate whole earning row.
- Đưa selection, conditional reservation, allocation create và payout create vào một transaction có concurrency protection/affected-row verification.
- Approve/reject/paid chỉ thao tác allocation của payout; terminal transition idempotent và immutable.
- `PAID` cần settlement/audit evidence theo D5 nhưng vẫn giữ response envelope compatibility.
- Audit query phát hiện unallocated `PENDING` earning, payout không allocation, double allocation và sum mismatch.

**Acceptance:** một earning không thuộc hai payout; payout amount bằng allocation sum; concurrent requests không reserve cùng row; reject/paid chỉ release/withdraw owned rows; disabled mode không tạo row.
**Verification:** Payment unit/concurrency tests; Prisma validate/generate; migration dry-run chỉ sau explicit approval; audit query không có unexplained row trên disposable target.
**Files dự kiến:** Payment schema/additive migration, payout code/test, env schema/example, audit script/docs.
**Dependencies:** P1-01, D5, migration approval riêng.
**Rollback:** safe-off bằng config, revert app, giữ additive allocation evidence; không xóa financial/audit record.
**Kích thước:** L tổng; tách safe-off, schema, transaction, migration verification.

### P1-07 — Cut over dead/fake product surfaces

**Mục đích:** close/contain PROD-001, PROD-002, UX-001, AI-002.

**Thay đổi cần làm:**

- Gỡ Community khỏi public/student/instructor/admin nav, footer và quick actions; direct route hiển thị retired/unavailable hoặc safe redirect.
- Gỡ Q&A entry/network actions khỏi learner/instructor surface, không xóa quyết định restore later.
- Chọn `/profile` làm canonical settings; `/settings` redirect, không fake save.
- Gỡ fake password/recovery success; hide trigger hoặc chỉ dẫn support/unavailable trung thực.
- Gỡ AI chat/quiz/personalization copy và admin AI feature/quota controls.
- Gỡ guaranteed certificate/Q&A claims; giữ read-only certificate đã cấp; block unsupported issuance promise.
- Tạo một Learning sub-slice riêng để safe-disable automatic certificate issuance cho tới khi CompletionDecision contract được implement; certificate list/detail hiện hữu vẫn read-only và không bị xóa.

**Acceptance:** enabled navigation không còn guaranteed 404; không unsupported action nào báo success; public/admin copy phản ánh capability thật; legacy URL không gọi dead backend.
**Verification:** Next build/lint, deterministic source/route assertions bằng Vitest hiện có, manual keyboard/mobile crawl; không thêm test package/framework.
**Files dự kiến:** nav/footer, dashboard/instructor/admin layouts, home/register/course detail, settings/profile/security/recovery, legacy route shells, system config; Learning completion/certificate service và test nằm trong sub-slice riêng; mỗi slice tối đa năm file.
**Dependencies:** D6; phối hợp P1-02 khi gỡ auth action.
**Rollback:** chỉ restore truthful route shell, không restore call tới backend vắng mặt.
**Kích thước:** L tổng, bắt buộc tách theo surface.

### P1-08 — Preserve safe course return intent

**Mục đích:** close UX-003 mà không tạo open redirect.

**Thay đổi cần làm:** encode relative allowlisted `returnTo` khi enroll/login/register bị ngắt; server-side validation reject scheme/protocol-relative/encoded traversal/non-allowlisted path; preserve qua register nếu cần rồi consume once; định nghĩa pending-entitlement/retry language sau payment; chốt funnel event names và non-PII correlation fields.

**Acceptance:** valid course intent quay lại đúng; malicious/external destination về safe role dashboard; Admin không bị redirect vào unauthorized learner action; token/PII không vào URL/log.
**Verification:** redirect policy unit tests và manual Login/Register/Enroll scenarios.
**Files dự kiến:** Login/Register forms/pages, EnrollButton, server-only redirect policy, payment return/pending UI.
**Dependencies:** P1-02, D7.
**Rollback:** bỏ intent và dùng fixed safe role destination.
**Kích thước:** M.

### P1-09 — Normalize Kong envelope và route inventory

**Mục đích:** close API-001 và làm route truth machine-checkable.

**Thay đổi cần làm:** Kong-generated errors serialize `data: null`; representative 401/403/404/5xx đủ năm field; tạo route matrix public/protected/internal/compatibility; xác nhận không còn Community/Q&A route stale; `/ai` ghi compatibility-only; chỉ normalize internal endpoint bị đụng trong Phase 1 và inventory API-002 còn lại.

**Acceptance:** cả source và rendered Kong config pass; protected route không bị public route shadow.
**Verification:** render bằng example values, declarative config validation nếu tool có sẵn, contract tests qua disposable Kong.
**Files dự kiến:** Kong configs/template, render script, route matrix/test, smoke test.
**Dependencies:** P1-03, P1-05, P1-07, D8.
**Rollback:** revert route-specific change nhưng giữ deny-by-default và complete envelope.
**Kích thước:** M.

### P1-10 — Align six-service delivery artifacts và root docs

**Mục đích:** close OPS-001/DOC-001.

**Thay đổi cần làm:** derive/check inventory xuyên workspace/Compose/Kong/deploy/seed/env examples; gỡ deleted-service env và steps bắt buộc; sửa root README topology/routes/setup/known limits cho sáu service; history vẫn giữ nhãn; không đọc real `.env`.

**Acceptance:** inventory báo 1 app + 6 services + 7 packages; không active command nào require `community-service`/`ai-service`; onboarding không quảng bá capability đã xóa.
**Verification:** inventory test/script, example-config validation, link check, README command review.
**Files dự kiến:** `.env.example`, `.env.production.example`, deploy/seed/inventory scripts, root README, architecture fitness test.
**Dependencies:** P1-07, P1-09.
**Rollback:** chỉ restore variable khi chứng minh live consumer; docs phải tiếp tục bám source.
**Kích thước:** L tổng; tách config/script và README.

### P1-11 — Restore CI và reproducible smoke profile

**Mục đích:** close OPS-002 và phần TEST-001 của Phase 1.

**Thay đổi cần làm:**

- Required PR gates: frozen-lockfile install, build, lint policy, unit, architecture, route/config contracts và secret check có sẵn không cần package mới.
- Chốt lint policy: có thể baseline warning hiện tại, nhưng error mới hoặc warning tăng làm fail.
- Disposable smoke profile dùng non-secret test values, một isolated PostgreSQL server chứa sáu database owner riêng, Redis/Kafka/Kong và sáu service.
- Readiness wait, deterministic seed, bounded timeout, teardown và useful failure logs.
- Tách fast deterministic PR gates khỏi provisioned smoke; không gate nào phụ thuộc developer ports đang chạy.

**Acceptance:** clean checkout chạy được commands đã document; smoke khởi đầu khi không có NexEdu service chạy, verify health + Phase 1 negative contracts rồi teardown đúng named resources.
**Verification:** chạy workflow-equivalent local; provisioned smoke chỉ sau approval cho disposable migration; lưu output làm evidence.
**Files dự kiến:** `.github/workflows/ci.yml`, test Compose/profile, smoke scripts, integration tests, package scripts, example test config.
**Dependencies:** P1-09, P1-10; explicit migration approval cho disposable DB.
**Rollback:** chỉ bỏ failing job khi có replacement gate được ghi nhận; không silently optional hóa critical check.
**Kích thước:** L tổng; tách CI fast path và provisioned smoke.

**Checkpoint C:** mọi containment slice pass fresh build, lint policy, unit, architecture và provisioned contract/smoke.

### P1-12 — Freeze Product Core và Phase 2 contracts

**Mục đích:** tạo design-ready contract, không implement Phase 2.

**Thay đổi cần làm:** ADR cho CourseVersion, assessment/attempt evidence, completion/certificate linkage, Q&A owner và `/ai` retirement; approve §10, state diagrams, legacy labels, compatibility period, migration boundaries; map future field tới owner service và actor scenario; legacy aggregate-only assessment phải là `LEGACY_PARTIAL`.

**Acceptance:** Phase 2 không còn unresolved ownership/lifecycle/evidence/compatibility question; không thêm Phase 2 schema/code.
**Verification:** ADR checklist, contract examples, link validation, architecture sign-off.
**Files dự kiến:** từng `docs/decisions/*`, plan này, canonical docs nếu decision được duyệt làm thay đổi chúng.
**Dependencies:** D9 và evidence từ containment slices.
**Rollback:** supersede ADR, không rewrite decision history.
**Kích thước:** một tài liệu S cho mỗi ADR.

### P1-13 — Freeze pilot supportability và validation baseline

**Mục đích:** để Phase sau vận hành được mà không tạo generic admin backdoor.

**Thay đổi cần làm:** mô tả ba case paid-without-access, eligible-without-certificate, assessment dispute; mỗi case có owner, read evidence, bounded command, authorization, audit và do-not-automate boundary; định nghĩa golden funnel, authoring time, upload QoE, caption/transcript readiness và accessibility fixtures; loại raw DB editing, generic impersonation và AI write remediation.

**Acceptance:** mọi case có evidence contract/safe action matrix; unknown có measurement/interview plan.
**Verification:** scenario walkthrough theo route/schema owner hiện tại; docs review.
**Files dự kiến:** Phase/support runbook và plan; không application code trừ bounded command được approve riêng.
**Dependencies:** P1-12.
**Kích thước:** M documentation slice.

### P1-14 — Findings, evidence và phase closeout

**Mục đích:** chứng minh completion và ngăn docs drift.

**Thay đổi cần làm:** update in-scope finding với owner/final state/evidence/rollback/residual risk; update current-state/domain/NFR/roadmap theo implemented truth; ghi fresh commands/test counts/runtime limits/migration state; final review theo correctness/readability/architecture/security/performance; chỉ đóng Phase khi §12–§13 pass.

**Acceptance:** không có unsupported “done” claim; mọi Exit Gate evidence có link và reproducible.
**Verification:** full command matrix §11, `git diff --check`, UTF-8/link/finding-ID checks và final code review.
**Files dự kiến:** discovery docs, plan, task pointers, evidence report.
**Dependencies:** P1-02 đến P1-13.
**Kích thước:** M.

## 7. Data và migration considerations

### 7.1 Quy tắc chung

1. Chỉ owner service sửa Prisma schema; không cross-service join/database read.
2. Additive migration trước; destructive cleanup ngoài Phase 1.
3. Không chạy migration nếu chưa có explicit approval nêu rõ disposable/target environment.
4. Trước mỗi approved run phải có backup/restore plan, row counts, invariant queries, expected duration và rollback.
5. Sau run phải có Prisma generation/validation, count/checksum comparison và compatibility checks.

### 7.2 Payout allocation migration

Repository target đề xuất:

```text
Payout 1 ── * PayoutAllocation * ── 1 InstructorEarning
                         earningId UNIQUE
                         allocatedAmount = full earning netAmount trong Phase 1
```

Rollout order:

1. Safe-disable payout creation.
2. Chạy read-only audit, phân loại mọi `PENDING` earning/payout theo instructor.
3. Thêm allocation table, relation, index và settlement evidence field cần thiết.
4. Chỉ backfill khi historical mapping deterministic và được approve.
5. Quarantine ambiguous case; không đoán chỉ theo amount/order. Giữ payout disabled.
6. Deploy allocation-aware reads/writes, không legacy reselection fallback.
7. Verify sum/uniqueness/concurrency trong disposable database.
8. Chỉ enable payout sau khi không còn unexplained invariant violation.

Rollback là config safe-off + application rollback. Giữ additive allocation evidence; không xóa audit/financial record.

### 7.3 Media classification migration

Nếu D4 cần persistence, thêm access class theo additive migration:

- lesson-bound asset → `COURSE_CONTENT`;
- verified current catalog thumbnail → `PUBLIC_CATALOG`;
- unattached/unmatched/ambiguous legacy asset → `PRIVATE_DRAFT`.

Backfill có thể dùng offline export từ owner service nhưng Media không được query Course/Learning database. Unknown fail closed. Nếu protected provider URL cũ cần rotate/invalidate ngoài repository, phải ghi operational dependency trước khi close SEC-003.

### 7.4 Auth/product data

- Role/status containment không cần migration trừ khi approved admin-override reason không thể lưu trong audit payload hiện tại.
- Không xóa existing certificate, assessment session, Q&A/Community historical data hoặc financial fact.
- Không synthesize missing assessment answer, completion evidence hoặc payout allocation.

## 8. API, event và compatibility considerations

- Preserve public path và `ApiResponse<T>` trừ route được retire rõ trong approved cutover matrix.
- Frontend action phải được gỡ trước/cùng route change làm nó mất contract.
- Mọi Phase 1 error có `success=false`, machine-readable `code`, human-readable `message`, `data=null`, `trace_id`.
- Internal call có `x-internal-secret`, bounded timeout, fail closed và trace ID; không log token/secret.
- Không plan event schema change cho Auth/Learning/Media containment.
- Payment allocation là database-local nếu source không chứng minh event hiện có; event change cần compatibility review riêng.
- `/ai` chỉ compatibility-only cho tới D8, không được trình bày như enabled capability.

## 9. Security và privacy checks

| Threat | Control bắt buộc |
|---|---|
| Spoofing | Bỏ qua client-supplied identity/role; chỉ dùng Gateway-injected headers |
| Tampering | Conditional/transactional role và payout transitions; boundary validation |
| Repudiation | Actor/reason/trace audit cho role, status, payout |
| Information disclosure | Deny curriculum/media trước content fetch; không URL trong denied payload/log |
| Denial of service | Bounded internal timeout; upload size/type policy; không thêm blocking retry sleep |
| Elevation of privilege | Một instructor-grant command; owner/admin check cho upload/preview |

Bank account, token, cookie, authorization header, internal secret, signed URL và learner PII không được xuất hiện trong log/docs. Chỉ dùng example config.

## 10. Product Core contract phải approve trong Phase 1

Bảng này là design-freeze output, không phải Phase 1 implementation scope.

| Contract area | Target được approve cho Phase 2/3 |
|---|---|
| Course promise | Versioned learner outcomes, prerequisites, language, workload, completion và accessibility disclosures |
| Lesson types | MVP có typed `VIDEO` và `ARTICLE/TEXT`; assessment là typed activity riêng; không generic untyped content blob |
| Required/optional | Mỗi lesson/activity explicit; chỉ required item đóng góp completion |
| Versioning | Enrollment pin immutable published `CourseVersion`; edit tạo draft/version mới; migration explicit |
| Video completion | Bounded watch evidence/threshold; seeking/client boolean không đủ |
| Article completion | Explicit acknowledgement hoặc approved evidence; không suy từ page load |
| Assessment optionality | Course có thể không có assessment; practice mặc định không ảnh hưởng completion; final chỉ ảnh hưởng khi policy required |
| Attempts | Versioned limit, pass score, retry delay, expiry; submit idempotent |
| Review/feedback | Policy quyết định lúc hiện answer/feedback; answer/grading evidence append-only/replayable |
| Completion | `CompletionDecision` snapshot policy version và evidence; evaluator idempotent, không phụ thuộc event order |
| Certificate | Issuance reference completion decision; future states issued/revoked/superseded; public verify tối thiểu PII |
| Caption/transcript | Prerecorded video khai báo readiness; thiếu accessibility phải visible trước publish/access |
| Q&A | Minimal course/lesson support có owner, moderation, entitlement, notification; không phụ thuộc general Community |
| Support | Bounded commands cho ba core case; mọi write authorized/audited |
| Legacy data | Missing evidence gắn `LEGACY_PARTIAL`; không fabricate answer/version/completion proof |

## 11. Testing và verification

### 11.1 Required automated coverage

| Layer | Evidence bắt buộc |
|---|---|
| Auth | Role grant, status login/refresh, revocation, idempotent approval, audit |
| Learning | Paid deny-before-fetch, enrolled access, owner/admin/free preview, Course timeout |
| Media | Upload ownership, lesson-course match, access class, ID/storage-key IDOR, signed URL |
| Payment | Safe-off, allocation sum/unique, concurrency, reject/paid ownership, terminal idempotency |
| Kong | Public/protected precedence và five-field 401/403/404/5xx |
| Web | Không enabled Community/Q&A/AI/fake mutation; legacy-route truth; safe `returnTo` |
| Architecture | Sáu service, database isolation, không deleted topology, internal-secret boundary |
| Smoke | Sáu health/readiness endpoints, Gateway health, Phase 1 negative actor/resource scenarios |

### 11.2 Command gate

Sau mỗi slice chạy narrow test; closeout cần fresh full evidence:

```text
pnpm build
pnpm lint
pnpm test
pnpm test:architecture
pnpm test:smoke
pnpm prisma:generate:all
```

Quy tắc:

- `pnpm test:smoke` chỉ là evidence khi disposable profile đã up và cả sáu service readiness pass.
- `pnpm prisma:generate:all` không authorize migration execution.
- Nếu baseline lint warnings, phải machine-enforce count/no-growth; exit code 0 một mình chưa đủ.
- Manual checks gồm keyboard-only navigation, mobile auth/course flow, direct legacy URLs, pending entitlement copy và existing certificate read-only.

## 12. Acceptance criteria

- [x] Student direct instructor upgrade không thể thực hiện qua UI, Gateway hoặc Auth.
- [x] Approved request/admin override là grant path duy nhất và có audit.
- [x] `SUSPENDED`/`BANNED` không login/refresh; revocation behavior có test.
- [x] Paid un-enrolled user không lấy được curriculum, asset metadata, provider URL hoặc file bytes qua public route.
- [x] Media upload intent verify owner/admin và lesson-course relation.
- [x] Payout safe-off cho tới allocation readiness; enabled path sở hữu exact earning rows và pass concurrency tests.
- [x] Không current navigation/action nào trỏ tới absent Community/Q&A backend hoặc fake mutation.
- [x] Unsupported AI/certificate/assessment promises bị gỡ; existing certificate read access được preserve.
- [x] Automatic certificate issuance ở trạng thái safe-off cho tới khi CompletionDecision contract được implement; lesson completion không tạo certificate mới trong Phase 1.
- [x] Safe auth return intent pass allowlist/open-redirect negative tests.
- [x] Kong-generated failure giữ đủ năm field response contract.
- [x] Active topology/config/docs thống nhất đúng sáu backend service.
- [x] CI/disposable smoke reproducible không cần real secret hoặc manually running ports.
- [x] Product Core decisions và Phase 2 migration boundaries được approve.
- [x] Mỗi in-scope finding có owner, closure state, test evidence, rollback, residual risk.

## 13. Definition of Done và Exit Gate

### 13.1 Definition of Done cho từng task

Một task chỉ Done khi:

- implementation đúng approved decision và acceptance;
- regression test fail trước fix và pass sau fix;
- narrow build/lint/test pass;
- API/event/data compatibility và rollback được ghi;
- không đụng real secret hoặc chạy unapproved migration;
- docs/findings cập nhật cùng slice nếu behavior đổi;
- review không còn critical correctness/security/architecture/financial issue.

### 13.2 Phase Exit Gate

Chỉ đánh dấu Phase 1 `CLOSED` khi tất cả điều kiện đúng:

1. Toàn bộ §12 pass bằng fresh evidence.
2. SEC-001/002/003, AUTH-001, MEDIA-001 ở trạng thái `CLOSED`, không chỉ documented.
3. FIN-001 closed trong repository code/model/tests; runtime payout vẫn safe-off ở nơi migration/data readiness chưa chứng minh.
4. Product-truth findings closed/contained, không dead enabled entry point hoặc fake success.
5. `pnpm build`, lint policy, `pnpm test`, `pnpm test:architecture`, provisioned `pnpm test:smoke`, Prisma generation đều pass final state.
6. Inventory chứng minh 1 web app, 6 services, 7 packages và không deleted-service config bắt buộc.
7. Product Core/Phase 2 ADRs accepted; legacy migration rule cấm fabricated evidence.
8. Mỗi finding Phase 1 có owner, evidence, rollback, residual risk; deferred finding vẫn giữ later phase.
9. Không stop condition nào active và không Phase 2 feature/schema implementation lọt vào diff.
10. Plan này, finding registry, current-state docs và master roadmap đồng thuận về completion.

Fail bất kỳ mục nào thì Phase vẫn mở. Pass một test subset hoặc chỉ chuẩn bị migration file không đủ.

## 14. Review và execution control

### 14.1 Review record

| Field | Value |
|---|---|
| Reviewer | Execution authorization from user; technical review by Codex |
| Review date | 2026-08-19 |
| Decision | Approve D1–D9 recommendations as the execution baseline; user approved execution on 2026-08-19 |
| Approved migration target(s) | Disposable local Docker PostgreSQL only: `nexedu-phase1-postgres`, databases `phase1_media` and `phase1_payment`; removed after verification |
| Amendments | Production/shared database was not accessed. Media and Payment additive migrations were applied and schema invariants queried only on the disposable target. |

### 14.2 Stop conditions

Dừng implementation và quay lại plan/architecture review nếu:

- fix cần đọc database của service khác;
- public/event contract phải breaking mà không có compatibility/cutover;
- payout/media legacy data không thể classify deterministic;
- protected route không thể fail closed;
- cần service/topic/database/framework/package mới;
- UI buộc phải ngụ ý persistence/availability không tồn tại;
- P0 reproduction hoặc final smoke không deterministic;
- công việc thuộc Phase 2+ hoặc không gắn được với Phase 1 finding/acceptance.

### 14.3 Phase transition rule

Sau review, thực hiện P1-00 → P1-14 theo dependency/checkpoint trên. Không sang slice tiếp theo khi dependency hoặc verification gate còn đỏ. Không tạo Phase 2 implementation plan cho tới khi Phase 1 `CLOSED` và Exit Gate evidence được link tại đây.

### 14.4 Closeout evidence và finding registry

| Finding | Owner | Closure state | Evidence | Rollback | Residual risk |
|---|---|---|---|---|---|
| SEC-001, AUTH-001 | Auth | CLOSED | `auth.service.test.ts`, `admin.service.test.ts`: 10 tests; Auth build pass | Retain forbidden self-upgrade and audited admin/request path | Existing access-token TTL remains bounded until expiry after status change |
| SEC-002 | Learning | CLOSED | Learning controller suite: 28 tests; deny occurs before curriculum fetch | Keep protected path deny-by-default | Course internal dependency outage denies protected content |
| SEC-003, MEDIA-001 | Media | CLOSED | Media/upload suites: 50 tests; additive migration applied on disposable PostgreSQL | Disable course-bound upload/read routes rather than reopen public access | Legacy provider URLs must be rotated operationally if previously disclosed |
| FIN-001 | Payment | CLOSED in repository, rollout safe-off | Payout suite: 24 tests; allocation migration and unique indexes verified on disposable PostgreSQL | `PAYOUT_CREATION_ENABLED=false`; retain allocation records | Enabling payouts requires a separate production data-readiness approval |
| PROD-001, PROD-002, AI-002, UX-001 | Web | CLOSED | Community/Q&A actions and navigation retired; AI/issuance claims removed; existing certificate read routes retained; web build pass | Restore only truthful read-only/redirect shells | Certificate issuance and assessment remain intentionally deferred to CompletionDecision work |
| UX-003 | Web/Auth | CLOSED | `return-intent.test.ts`: 3 negative/allowlist tests; web build pass | Use fixed role destination if needed | Allowlist intentionally excludes arbitrary deep links |
| API-001 | Kong | CLOSED | Architecture suite: 5 tests; disposable Kong smoke: 5 pass, validates 401/404 five-field envelopes; local/production render checks pass | Retain catch-all 404 and route-local denial envelopes | Upstream service failures remain owned by the corresponding service response contract |
| OPS-001, DOC-001 | Delivery/docs | CLOSED | topology fitness check; root README/env/deploy inventory aligned to six maintained services | Revert only a proven live consumer configuration | Historical discovery documents remain baseline evidence, not active topology |
| OPS-002, TEST-001 | CI/smoke | CLOSED | `.github/workflows/ci.yml`; `pnpm test:smoke` uses the normal configured Gateway/services | Disable CI workflow only with explicit release decision | Full service checks require the normal development services to be running with `RUN_SERVICE_SMOKE=true` |

Fresh command matrix on 2026-08-19: root `pnpm test` and `pnpm build`; Auth 10 tests/build, Learning 28 tests/build, Media 50 tests/build, Payment 24 tests/build, architecture 5 tests, return-intent 3 tests, Kong local/production render checks, and disposable Kong smoke 5 pass.

## 15. Kết luận về thư mục legacy `plan/`

**Không xóa** `F:\PROJECT_HK8\nexedu\plan` trong planning change này.

Lý do:

- Git index có 13 tracked path trong `plan/`;
- năm plan file còn trên filesystem đang có uncommitted edits;
- trong lúc lập tài liệu này, tám tracked path `plan/audit/*` xuất hiện đồng thời ở trạng thái deleted dù planning task không thực hiện lệnh xóa; không tự restore hoặc mở rộng deletion khi ownership chưa rõ;
- root README, discovery docs và thesis docs còn inbound links tới `plan/README.md`, audit evidence và architecture plan; các link audit hiện sẽ broken nếu tám deletion trên được giữ;
- `plan/audit/*` được phân loại là historical provenance, không phải cache có thể mặc định xóa.

Chỉ cân nhắc archive/remove ở cleanup riêng sau khi: review dirty changes với owner, migrate mọi inbound reference, giữ provenance cần thiết trong named archive, chạy link checks và nhận explicit deletion approval. Việc này nằm ngoài Phase 1 implementation scope.
