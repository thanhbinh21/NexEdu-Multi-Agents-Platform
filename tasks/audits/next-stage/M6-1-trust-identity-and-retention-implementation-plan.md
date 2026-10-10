# M6-1 — Trust, Identity & Retention Implementation Plan

> **STATUS: HISTORICAL EVIDENCE & TECHNICAL RESTRAINT (SUPERSEDED FOR PRODUCT DIRECTION)**  
> **Lưu ý:** Các ràng buộc bảo vệ session, phân quyền, published history và tài chính trong plan này vẫn có giá trị kỹ thuật (**STILL VALID TECHNICAL CONSTRAINT**). Định hướng sản phẩm tổng thể đã chuyển sang **Roadmap-Centric Product Direction**.

> **Implementation authorized 2026-10-08.** Current implementation/evidence/dispositions tại [M6 register §8](M6-product-optimization-register.md#8-authorized-implementation-tracking--2026-10-08). Checklist và các bảng PLANNED/NOT RUN bên dưới giữ baseline planning, không phải current acceptance. Không commit tự động, không M6 CLOSED/M7.

**Goal:** Learner/Creator/Admin dùng core với current authority; reset session, published history, referenced bytes và financial privacy được bảo vệ.

**Architecture:** Reuse guards/owner clients, Auth password/session primitive, Course transaction/lock, Media reference resolver và Payment scope. Không cross-owner DB, service mới hoặc deny history bằng cách xóa dữ liệu.

**Tech stack:** NestJS, Prisma/PostgreSQL, Kong, shared types/cache, Vitest; normal development runtime cho API acceptance.

**Spec:** [M6 register](M6-product-optimization-register.md), F01/F02/F03/F10/F22/F23/F24 tại [audit register §6](NEXTEDU-CORE-AUDIT-RESULT-REGISTER.md#6-findings-register-root-causes-no-lanes-assigned). Thay primary ownership L1 registration/reset/guards, L2 delete, L4 media/privacy, L5 TLS của plan cũ.

## 1. Vấn đề, trạng thái đích và constraints

Direct signup từng tạo CREATOR; suspended token đọc quiz history; Admin reset vẫn dùng refresh cũ; foreign Learner đọc revenue aggregate. Đây là runtime findings có phạm vi rõ. Media delete, archived Course delete và TLS verify gap có source evidence, destructive/invalid-peer reproduction chưa chạy. Không nâng source-only thành observed data loss/exploit.

Đích: account mới LEARNER cùng ID; Creator writes sau current approval; private owner operations kiểm current status; reset password và invalidation atomic; chỉ disposable never-published draft hard-delete; referenced published/retired bytes không bị xóa; revenue query actor-scoped; TLS valid được chấp nhận và invalid bị từ chối.

Giữ Gateway identity/internal-secret/scope, ApiResponse, immutable versions/signals/enrollment/evidence/orders. M6-1 cung cấp guards cho M6-2/3/4; không authorize rộng authoring/checkout. Quyền học hiện có không bị revoke chỉ vì Creator credential revoked.

## 2. Files và interfaces

| Unit | Modify / focused tests |
|---|---|
| Identity/reset | `services/auth-service/src/auth/auth.service.ts`, `src/admin/admin.service.ts`; `test/auth/auth.service.test.ts`, `test/admin/admin.service.test.ts` |
| Creator capability | `services/course-service/src/lib/auth-client.ts`, existing current-account/Creator guards; `test/lib/auth-client.test.ts`, `test/course/creator-eligibility-writes.test.ts` |
| Learning gates/scopes | `services/learning-service/src/assessment/assessment.controller.ts`, `src/coach/`, existing active-account guard; exact routes/callers trong [scope review](core-audit/learning-route-scope-review.json); legitimate owner clients |
| Course retention | lifecycle/delete sections `services/course-service/src/course/course.controller.ts`, existing publish transaction in `course-version.service.ts`; focused `test/course/course-publish-controller.test.ts` |
| Media retention | `services/media-service/src/media/media.controller.ts`, scoped Course client; `services/course-service/src/internal/internal.controller.ts`; `test/media/media.controller.test.ts` |
| Revenue | `services/payment-service/src/order/order.controller.ts`, existing Auth/current-Creator client; `test/order/revenue-analytics.test.ts`, `test/order/order.routes.test.ts` |
| TLS | `packages/cache/src/index.ts`, Auth `src/lib/redis.ts`, `src/lib/prisma-adapter.ts`, their real adapter tests |

Consumes current account/credential from Auth, exact media reference projection from Course, existing publish lock. Produces unchanged ApiResponse error semantics: malformed400, inactive/foreign403, retention/conflict409, owner authority outage503. Retention projection phải gồm lesson/resource refs PUBLISHED/RETIRED; M6-4 bổ sung new resource shapes qua cùng resolver.

## 3. Work units

### 1A. Current identity, capability và session recovery

- [ ] Update regression sai hướng TC-61046d319c8a/preapproval: credentials/direct legacy `accountType=CREATOR` vẫn LEARNER; approved same-ID allowed; unapproved/restricted/revoked denied; Auth outage fail-closed. Google creation source phải cùng policy, provider consent không chạy lại trong unit này.
- [ ] `AuthService.register` persist LEARNER, giữ compatibility input alias; `getCreatorMutationEligibility` bỏ credential-null preapproval allowance. Apply existing guard ở exact assessment/coach private entrypoints F02; dùng existing Foundation policy để thống nhất account status, không blanket cấm public reading.
- [ ] Map operation scopes cho 13 internal route instances đã có ledger; sửa legitimate Course/Payment clients cùng unit. Test shared secret/known caller/HMAC và wrong operation scope; không claim thiếu metadata là public unauthenticated exposure.
- [ ] Share owner password-change/invalidation primitive giữa public reset và Admin reset. Transaction update password + revoke refresh sessions + owner audit; no success trước commit. Không claim unexpired access JWT bị revoke tức thì nếu policy hiện không làm vậy.
- [ ] API scenario own new user qua Kong: signup/login→Admin reset→old refresh denied→new login succeeds; active→suspended old token private403→reinstate access; Creator revoke chỉ chặn Creator writes. Cleanup exact disposable actors, giữ stable development identities.

### 1B. Published Course và referenced Media không hard-delete

- [ ] Regression: ARCHIVED root từng published, old RETIRED version, enrollment signals và publish/delete race đều không mất snapshot; never-published own disposable DRAFT vẫn deletable. Test direct generic status update không bypass publish/moderation.
- [ ] Serialize root deletion với existing publish row lock/transaction; kiểm mọi prior published/retired snapshot và retained obligations, không chỉ current status. Reject409; lifecycle hide/archive/withdraw vẫn reasoned owner command. M6-4 authoring sửa cùng controller sau unit này.
- [ ] Media owner check scoped reference resolver trước provider byte/row deletion: retained lesson và JSON resource deny409, Course outage503, foreign asset403. Không thử xóa retained assets để chứng minh.
- [ ] Resolve attach/delete race bằng existing owner reservation/serialization nếu có. **Fallback đã chốt:** nếu hiện tại chỉ preflight rồi delete, SAFE-OFF destructive COURSE_CONTENT deletion; deny409 rõ ràng và giữ draft cleanup capability khác đã an toàn. Không tạo distributed lock service hoặc claim preflight race-safe. Unreferenced COURSE_CONTENT delete chỉ bật khi race contract được chứng minh trong unit.
- [ ] Runtime bounded disposable draft lifecycle và read-only retained reference checks; không disable immutable trigger hoặc xóa version đã publish làm teardown.

### 1C. Revenue privacy và TLS

- [ ] Controller regression Learner403, foreign Creator denied foreign rows, current eligible Creator chỉ own aggregate, Admin scoped allowed; malformed/oversized IDs400, authority outage503. Thực thi handler/query thật thay vì test Admin endpoint khác.
- [ ] Keep `POST api/orders/analytics/revenue` compatibility; Course ownership/current Creator xác minh qua owner client, filter actor instructorId trong Payment query. Bounded existing date/ID request; không REMOVE route khi external caller UNKNOWN.
- [ ] TLS regression trên actual config adapter: rediss hợp lệ, invalid peer từ chối; PostgreSQL require/prefer không ép `rejectUnauthorized:false`. Preserve driver/default CA semantics, không strip supported security parameters để nới validation. Không log DSN/key, đổi machine trust hoặc thêm temporary TLS infrastructure.
- [ ] Restart owners normal development sau focused checks và confirm readiness. Nếu dependency cần CA config bên ngoài, kiểm config sẵn có rồi hỏi exact missing value theo AGENTS; không revert sang insecure fallback để PASS.

## 4. Acceptance và commands — PLANNED, NOT RUN

| Gate | Assert / first check |
|---|---|
| A1 Current identity/reset | `pnpm.cmd --filter @lms/auth-service exec vitest run test/auth/auth.service.test.ts test/admin/admin.service.test.ts`; meaningful negative/direct API scenario ở 1A |
| A2 Creator/owner gates | `pnpm.cmd --filter @lms/course-service exec vitest run test/lib/auth-client.test.ts test/course/creator-eligibility-writes.test.ts`; Learning active-account/assessment scoped tests; reject stale status/wrong scope |
| A3 Retention | `pnpm.cmd --filter @lms/course-service exec vitest run test/course/course-publish-controller.test.ts`; `pnpm.cmd --filter @lms/media-service exec vitest run test/media/media.controller.test.ts`; all retained refs/history survive |
| A4 Financial privacy | `pnpm.cmd --filter @lms/payment-service exec vitest run test/order/revenue-analytics.test.ts test/order/order.routes.test.ts`; prior foreign gateway200 becomes denied, receipts unchanged |
| A5 Transport | Actual cache/Auth adapter regressions qua normal scripts M6-6 đăng ký; owner readiness với valid configured TLS; invalid-peer outcome hoặc explicit unverified limit, không claim TLS qualified từ readiness một mình |

Chạy focused failure trước correction; owner typecheck/suite liên quan sau thay đổi, broader checks khi risk/failure yêu cầu. Không chạy full inventory/provider-money/production. Đây là technical evidence.

## 5. Cleanup, review focus và handoff

Remove wrong-direction assertions/preapproval branch, duplicate reset logic nếu cùng semantics; không xóa session/audit/history của stable users ngoài scenario. Test guards phải cover foreign/inactive/outage/recovery, không chỉ DTO helper.

Review: generic status bypass; publish/delete race; media snapshot mới chưa vào resolver; scope mismatch làm legitimate producer unavailable; password invalidation không atomic; Creator revocation lẫn account suspension. Handoff M6-2/4 guard/retention response contract và M6-6 verification outcomes tại register. M6-1 có thể hoàn tất bằng explicit safe-off destructive COURSE_CONTENT deletion, nhưng không được safe-off quyền đọc đã cấp hoặc defer sensitive aggregate exposure.
