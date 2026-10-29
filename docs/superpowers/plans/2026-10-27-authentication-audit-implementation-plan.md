# NexEdu — Master Authentication Audit & Implementation Plan

> **Current disposition - 2026-10-29: AUTH CORE TECHNICAL COMPLETION; FINAL GOOGLE PROVIDER MANUAL UAT PENDING.** WP01-WP07 acceptance history is retained. The latest Auth-only continuation and final UAT checklist are in **19.6**. No production acceptance, real-account linking/change, reset, commit/push/deploy is authorized.
>
> **Cách đọc lịch sử:** checkpoint 27/10 và §1–§10 dưới đây được giữ nguyên để bảo toàn evidence. Các mô tả “chưa có”, checkbox chưa tick, SMTP chưa sẵn sàng và hướng dẫn triển khai A–G trong phần đó là trạng thái/thao tác tại thời điểm audit ban đầu, không phải backlog hiện hành. Checkpoint hoàn thành ưu tiên hơn audit ban đầu; §11–§18 ưu tiên cho delta tương lai. Không chạy lại migration, seed, cấu hình email hoặc xây lại chức năng chỉ vì checkbox lịch sử chưa tick.

> **Historical disposition: IMPLEMENTATION COMPLETED & TECHNICAL ACCEPTANCE REACHED — 2026-10-27.** Hoàn thành A–G trong development; sẵn sàng cho Manual UAT; không commit/deploy. Không phải fresh acceptance ngày 29/10 hoặc chứng nhận ASVS/NIST.

### Implementation checkpoint — 2026-10-27 (Session Continuation)

- Tiếp quản và audit working tree: Bảo toàn 100% thay đổi hợp lệ của session Codex trước. Không rollback, không migrate lại database hay reset seed.
- Sửa lỗi timing jitter tại `AuthService.login`: căn chỉnh chính xác `sessionSeconds` lưu Redis với `refreshToken.expiresAt`, đưa test suite `@lms/auth-service` đạt **172/172 PASS** (15/15 test files).
- Triển khai **Development Email Redirect** theo quyết định PO:
  - Cấu hình `AUTH_DEV_EMAIL_REDIRECT=binhcodeiuh@gmail.com` tại Notification Service (được validate bởi `@lms/env-validator`, nghiêm cấm trên production).
  - Thêm `isAllowedTestIdentity` bảo vệ: chỉ cho phép chuyển hướng các test identities hợp lệ (`*.test`, `nexedu.test`, `example.com/org/net`). Tuyệt đối từ chối chuyển hướng email thật ngoài hệ thống (tránh việc developer xác minh email của người khác).
  - Bổ sung subject tag `[Dev Redirect: <original-email>]` và HTML notification banner giúp phân biệt rõ email cho từng account test trong cùng một hộp thư.
  - Kiểm chứng gửi email thật thành công qua Resend SMTP port 465 TLS cho nhiều account test khác nhau: `multitest-learner-1@nexedu.test` (messageId `<3cc669f6-6580-d839-18df-8baaf9a8ebf5@resend.dev>`) và `multitest-creator-2@nexedu.test` (messageId `<0c790566-6580-d839-18df-8baaf9a8ebf5@resend.dev>`).
  - Đã kiểm chứng email thật bên ngoài không thuộc test domain (`unowned-external-user@gmail.com`) KHÔNG bị chuyển hướng, fail-closed an toàn (HTTP 503 `AUTH_EMAIL_REJECTED`).
- Sửa lỗi timezone Postgres / driver pg trong Playwright E2E: Thay thế date object bằng SQL `now() - interval '1 minute'` để tránh lệch múi giờ UTC vs Local khi test hết hạn OTP.
- Toàn bộ Playwright E2E suites đạt **8/8 PASS**:
  - `tests/e2e/authentication-lifecycle.spec.ts`: 6/6 tests PASS (Learner/Creator OTP activation, OTP expiry & resend cooldown, password reset token invalidation, Remember Me session vs persistent cookie).
  - `tests/e2e/profile-return-intent.spec.ts`: 1/1 test PASS (Return intent bảo toàn qua login).
  - `tests/e2e/profile-auth-restore.spec.ts`: 1/1 test PASS (Session restore không bị race condition khi refresh profile).
- Bảo toàn tài khoản cũ: Kiểm chứng đăng nhập trực tiếp không cần OTP cho cả 3 tài khoản canonical `learner@nexedu.test` (STUDENT), `creator@nexedu.test` (CREATOR), và `admin@nexedu.test` (ADMIN).
- Build status: `@lms/env-validator` PASS, `@lms/notification-service` PASS, `@lms/auth-service` PASS, `web-client` (104 routes) PASS.
- Test suites: Env validator 9/9 PASS; Notification 60/60 PASS; Auth 172/172 PASS; Web client 456/456 PASS; Architecture & Gateway smoke 31/31 PASS (7 skipped intentional).

**Ngày:** 2026-10-27, Asia/Bangkok.  
**Goal:** Hoàn thiện authentication có xác minh email khi đăng ký, đăng nhập thông thường không OTP, Google OAuth/linking an toàn, password recovery hoạt động thật, Remember Me nhất quán và UI dùng tốt trên mobile.  
**Architecture:** Giữ Web Server Actions/BFF → Kong → Auth owner; Auth sở hữu identity, proof và session; Notification Service gửi email bằng Nodemailer. Không thêm service, nhà cung cấp identity, Kafka topic hoặc Notification System mới.  
**Tech stack hiện có:** Next.js 16.1.4, React 19.2.3, NestJS 11, Prisma/PostgreSQL, Redis, Zod, React Hook Form, bcryptjs, jsonwebtoken, Nodemailer 8; Vitest và Playwright. Phiên audit chạy Vitest 4.1.5 từ lockfile.  
**Spec/authority:** Yêu cầu Authentication của PO trong phiên này; [Master Product Plan](../../roadmap/MASTER-PRODUCT-PLAN.md), [ADR-011](../../decisions/ADR-011-sepay-and-google-oauth-boundaries.md), [ADR-003](../../decisions/ADR-003-narrow-kafka-scope-and-outbox-dlq.md), `AGENTS.md`. Không tiếp tục phase/M-stage lịch sử theo suy luận.

## 1. Kết luận và giới hạn audit

**Nên hoàn thiện nền tảng hiện hữu, không viết lại Auth.** Những việc cần ưu tiên là bổ sung verification lifecycle; sửa cookie/refresh của Remember Me; làm email thật và chống abuse; bảo vệ các proof còn hiệu lực khi đổi mật khẩu; sau đó hợp nhất UI và thêm toast riêng cho Authentication.

Audit đã đọc source của Web, Kong, Auth, Notification, schema/migration và ENV loader; kiểm tra ENV theo trạng thái SET/EMPTY, so sánh các giá trị liên quan bằng boolean; truy vấn chỉ đọc schema và số liệu tổng hợp từ Auth development database; kiểm tra giao diện qua Playwright MCP; chạy focused tests hiện hữu. Không in email cá nhân, mật khẩu, key, raw token hoặc connection string.

**Evidence mới trong phiên:**

| Kiểm tra | Kết quả quan sát | Giới hạn |
|---|---|---|
| Auth development DB | 23 migration records, không có migration unfinished; bảng Auth phù hợp các field đã kiểm | Không phải so sánh toàn bộ database của mọi service |
| Identity | 71 users; 2 `source_type=GOOGLE`, 2 OAuth identities; không có nhóm email trùng theo `lower(trim(email))` | Không chứng minh lịch sử từng user có/không có mật khẩu tự đặt |
| Refresh records | 230 records; 0 record có hình dạng JWT plaintext | Không xóa hoặc sửa record; không khẳng định mọi dữ liệu lịch sử luôn được hash |
| Gateway/Auth/Notification | `/health`, `/auth/readyz`, `/notification/readyz` trả 200 | Readiness không kiểm tra SMTP hoặc toàn bộ OAuth |
| Google capability | enabled, không thiếu config; callback local canonical | Chưa chạy Google consent/callback/exchange thật |
| Login mobile 390×844 | Không thấy overflow ngang tại viewport này; không có heading hiển thị có semantic heading; thiếu autocomplete | Không suy rộng thành responsive PASS |
| Register 320×568 | Logo y=24–68, card bắt đầu y=48; hai password input chỉ rộng khoảng 103px; scrollWidth=320 | Có chồng lấn và form quá chật; không tái hiện overflow ngang ở viewport đã đo |
| Forgot 320×568 | Không thấy overflow ngang; cả trang cao khoảng 1589px do public shell/footer | Chưa gửi yêu cầu recovery |
| Reset | Đã mở trạng thái thiếu token | Chưa dùng reset token thật |
| Login desktop 1280×720 | Trang mở được, không thấy overflow ngang | Chưa test zoom, keyboard ảo hoặc toàn bộ trạng thái lỗi |
| Focused tests | Auth 44/44, Notification 17/17, Web 24/24: **85 PASS / 12 files** | Chủ yếu unit/contract mock; không phải provider integration PASS |

Không có ảnh tham chiếu được đính kèm trong message hiện tại. Nhận định UI dựa trên source và browser thực tế; chưa đối chiếu pixel với ảnh ngoài phiên. Không thực hiện pentest, load test, production audit hay human validation.

## 2. Hiện trạng: đã có, chưa hoàn thiện, lỗi và cần xây mới

Các đường dẫn dưới đây tính từ repository root.

| Hạng mục | Phân loại | Bằng chứng source và nhận định |
|---|---|---|
| Email/password login | **Đã có** | `services/auth-service/src/auth/auth.service.ts:165`: normalize email, bcrypt, kiểm status/Admin allowlist, tạo session trong user lock; không yêu cầu OTP |
| Register | **Đã có nhưng thiếu verification** | `auth.service.ts:85`: tạo User ACTIVE và cấp token ngay; schema không có email verification state |
| Learner/Creator | **Đã có, phải bảo toàn** | Register nhận `LEARNER/CREATOR`; Master Plan §3 quy định Creator identity riêng, không nâng cấp/gộp Learner; credential approval độc lập với role |
| OTP verification/resend | **Cần xây mới** | Không có OTP API, UI hoặc challenge model trong Auth source/schema |
| Google login | **Đã có nền tảng tốt; real integration chưa chứng minh** | `auth/google-oauth.ts`, `auth.service.ts:587`: state/nonce/PKCE, JWKS signature, issuer/audience/expiry/email_verified, state và handoff single-use |
| Account linking | **Đã có, cần harden** | `auth.service.ts:668`: không auto-link chỉ vì trùng email; LINK yêu cầu authenticated target; unique provider subject/user; còn thiếu recent reauthentication và ràng buộc session ở callback |
| Google-only password | **Chưa có model/UI rõ ràng** | `User.password` NOT NULL; Google tạo bcrypt hash từ random secret; recovery hiện có thể đặt password nhưng không lưu `hasPassword/passwordSetAt` tương ứng |
| Forgot/reset | **Đã có core; delivery chưa hoàn thiện** | `auth.service.ts:438`: token random 32 bytes, SHA-256, TTL 15 phút, claim một lần, password update/revoke refresh/audit; gọi Notification bằng scoped internal headers |
| Reset lifecycle | **Lỗ hổng cần sửa từ source** | Request reset chưa serialize cùng user lock; confirm không vô hiệu toàn bộ reset token khác; shared password helper chưa hủy các OAuth proof/handoff đã cấp; public confirm chưa recheck ACTIVE trong lock |
| Remember Me backend | **Đã có một phần** | Login chọn DB refresh expiry 1 ngày/7 ngày; rotation giữ expiry cũ; JWT refresh mặc định vẫn 7 ngày; cookie/JWT/DB chưa cùng một contract |
| Remember Me Web | **Có lỗi source** | `app/actions/auth.ts:115` có session cookie; `lib/server/api-client.ts:107` lại luôn ghi refresh cookie 7 ngày; OAuth callback luôn persistent 7 ngày |
| Cookie | **Đã có HttpOnly; cần sửa policy** | Auth actions/BFF/Google cookie helper đều dùng production `SameSite=None`; nhiều implementation trùng nhau; refresh cookie Max-Age có thể kéo dài vượt absolute expiry backend |
| Refresh concurrency | **Chưa ổn định** | Backend CAS/lock chống dùng đôi; Auth action xử lý 409 bằng đọc cookie snapshot rồi có thể clear session; BFF xử lý khác. Đây là nguy cơ false logout, chưa phải browser reproduction trong phiên |
| Access token trên client | **Cần giảm exposure** | Actions trả token cho Redux; `AuthSessionBootstrap`, Login/Register, `BecomeInstructorForm`, `ProfileSettings` dùng token làm session marker. HttpOnly cookie không bảo vệ bản token này khỏi JavaScript |
| Session restore | **Cần harden** | `restoreSessionAction` decode JWT payload để hydrate UI, chưa verify qua owner khi token còn hạn. Kong vẫn là boundary authorization; không kết luận decode này tự cấp quyền backend |
| Logout/revocation | **Giới hạn kiến trúc hiện tại** | Logout xóa mọi refresh token của user, không chỉ thiết bị hiện tại; JWT access còn hạn không bị revoke bởi việc xóa Redis session. `getSession()` không có caller enforcement |
| Rate limit | **Đã có coarse limit, chưa đủ** | `kong.yml:48`: 100 request/phút, policy local, gom public Auth; không có limit theo account/purpose/challenge. BFF gọi Kong bằng server nên IP thấy tại Gateway có thể là Web server |
| Enumeration | **Một phần đã bảo vệ** | Forgot trả generic message; login missing user bỏ qua bcrypt, status bị trả trước compare; register trả email tồn tại; forgot SMTP đồng bộ tạo khác biệt timing |
| Mail transport | **Có lỗi về báo trạng thái** | `notification-service/src/lib/mailer.ts:21`: thiếu credentials thì skip gửi và resolve; internal reset endpoint vẫn trả 202 accepted |
| Toast | **Có sẵn nhưng không khớp yêu cầu** | `components/ui/toast.tsx`: top-right, slide từ trên, success/error/info, thiếu warning; container `w-full right-4` có nguy cơ vượt viewport nhỏ; hiện dùng toàn app |
| UI | **Cần redesign có giới hạn** | Login/Register lặp shell 55/45%, logo mobile absolute, password grid 2 cột cả mobile, dùng ScrollReveal cho form; Forgot/Reset dùng shell khác; heading và autocomplete thiếu nhất quán |

**Điểm đang đúng phải giữ:** ApiResponse gồm `success, code, message, data, trace_id`; Gateway validate JWT và xóa identity headers giả trước inject; internal endpoint dùng `InternalGuard`, scoped caller token và `notification:write`; password/refresh/session issuance dùng lock; Google unique subject; không đưa access/refresh token vào OAuth URL; không truy cập database chéo service.

Authorization cụ thể: `AdminController` gắn `AdminGuard + CurrentAccountGuard`, recheck role/status/Admin allowlist từ Auth; protected Auth avatar/Google link cũng có current-account check. Shared AuthGuard tin Gateway headers theo kiến trúc, không tự xác thực JWT: an toàn phụ thuộc service ports không public. Production Compose chỉ expose Gateway loopback và không publish Auth/Notification port; development Kong Admin API lại publish 8001 trên host. Không kết luận internet exposure khi chưa kiểm firewall/network; deployment phải giữ management/service ports private, không thay machine-wide settings trong task này.

## 3. Phát hiện security và mức ưu tiên

Mức độ dưới đây là đánh giá từ source và evidence đã nêu, không phải kết quả khai thác production.

| Ưu tiên | Vấn đề / tác động | Giải pháp trong kế hoạch |
|---|---|---|
| P0 | Tài khoản email được kích hoạt trước khi chứng minh sở hữu email | Không tạo User/session cho đăng ký mới trước OTP hợp lệ; challenge không có quyền backend |
| P0 | Brute force/password spray/email bombing chưa được bảo vệ ở owner | Atomic Redis limits theo email + purpose + challenge, coarse Gateway limit và budget gửi mail; Redis limiter không sẵn sàng thì các command nhạy cảm fail closed |
| P0 | Reset proof khác hoặc OAuth handoff trước reset còn có thể được dùng | User lock chung; claim proof, đổi password, hủy proof/session liên quan trong cùng transaction; reject inactive target |
| P0 | Remember Me sai giữa các đường refresh và OAuth | Một session/cookie contract, absolute deadline server-owned; không biến session cookie thành persistent khi refresh |
| P1 | Session còn hạn đủ để bắt đầu LINK, thiếu step-up/session continuity | Proof recent reauth 5 phút, bound user + session + purpose + Google subject; recheck callback, không tin query browser |
| P1 | Email skip gửi nhưng báo accepted; thiếu sender thật | SMTP explicit mode, strict Auth email delivery, fixed templates, timeout và trạng thái rõ; không mock âm thầm |
| P1 | Enumeration qua response, status và thời gian | Generic public errors, dummy bcrypt khi cần, không chờ SMTP trong public response, limit account kể cả account không tồn tại |
| P1 | Access token có trong Redux; restore chỉ decode | Giữ bearer tokens ở server/HttpOnly cookie; trả session projection đã được owner xác minh và marker không dùng làm credential |
| P1 | Cookie policy và CSRF | SameSite=Lax mặc định cho kiến trúc BFF cùng site; Secure ở HTTPS; host-only nếu không cần sharing; kiểm origin cho command dùng cookie |
| P1 | Reset/email/OAuth proof rò qua log, history, referer | Không log body/query chứa proof; `Cache-Control: no-store`, `Referrer-Policy: no-referrer` cho auth proof pages; URL reset cố định từ config; tắt click/open tracking email Auth |
| P1 | Email unique hiện case-sensitive | Thêm unique index `lower(trim(email))` sau duplicate preflight; không tự merge hoặc đổi owner IDs |
| P2 | Cleanup mới chỉ xóa refresh hết hạn | Mở rộng job hiện có cho challenge/reset/state/handoff hết hạn; không thêm worker |

**Giới hạn access revocation cần minh bạch:** Với JWT stateless hiện tại, logout/reset chặn refresh ngay nhưng bearer access bị đánh cắp vẫn có thể được Kong chấp nhận đến hết hạn, tối đa 15 phút theo config hiện tại. Plan cơ sở giữ kiến trúc này, cấm diễn đạt “đã vô hiệu tức thì mọi access token”; command bảo mật yêu cầu proof mới. Nếu PO yêu cầu revoke tức thì cho mọi API thì phải thêm owner-backed session/version enforcement tại Gateway/các owner, cùng failure/cache contract và regression xuyên service. Không giả vờ giải quyết việc đó chỉ bằng thêm field `tokenVersion` vào JWT. Đây là lựa chọn chính sách ở §10, không phải gate mới cho các phần độc lập.

Các nguyên tắc bảo vệ public response, token single-use, giới hạn request và reauthentication tham chiếu [OWASP Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [Forgot Password](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html) và [Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html). Các TTL/limit bên dưới là đề xuất riêng cho NexEdu, không phải giá trị bắt buộc của OWASP.

## 4. Thiết kế lifecycle và contract đích

### 4.1 Account và dữ liệu cũ

Đề xuất **additive migration Auth**, không reset/reseed hoặc drop account:

- Thêm `emailVerifiedAt DateTime?`, `passwordSetAt DateTime?`, `legacyAuthAllowed Boolean @default(false)` vào User; giữ `status` cho ACTIVE/BANNED/SUSPENDED, không dùng status để gộp email verification với moderation.
- Thêm `authVersion Int @default(0)` cho ràng buộc proof, tăng trong cùng user lock khi password thay đổi hoặc logout mọi session; state/handoff/reauth proof có target user lưu snapshot version và phải so khớp khi consume. Field này bảo vệ issuance từ proof cũ, **không** được quảng cáo là access-JWT revocation ở Gateway.
- Trong migration, đánh dấu các User đang tồn tại `legacyAuthAllowed=true`; không backfill `emailVerifiedAt=now()` cho email chưa thực sự xác minh. Existing users tiếp tục login/recovery, giữ nguyên ID, role, username, password hash, purchases/enrollment và CreatorCredential.
- User mới qua OTP hoặc Google email_verified có emailVerifiedAt thật và không cần legacy exemption. Existing legacy users có thể xác minh email trong Security panel; không bắt OTP mỗi login.
- Giữ `password` NOT NULL để giảm tương thích thay đổi. Google-only user mới vẫn có random bcrypt placeholder nhưng `passwordSetAt=null`; boolean `hasPassword` phải đến từ Auth, không từ sourceType ở browser.
- Backfill passwordSetAt cho CREDENTIALS bằng timestamp lịch sử khả dụng và ghi rõ provenance là legacy. Không suy Google-only chỉ từ `sourceType=GOOGLE`: reset/admin-reset trước đây không cập nhật sourceType. Với 2 Google users hiện tại, đối chiếu password-reset audit để đánh dấu người đã tự đặt password; record chưa xác định giữ nguyên hash, cho xác nhận bằng existing password hoặc email recovery trước khi sửa metadata. Không thay password để “làm sạch”.
- Thêm một model `AuthChallenge` trong Auth, chứa ticket hash, purpose (`REGISTER`, `EMAIL_VERIFY`, `REAUTH`), normalized email, userId tùy purpose, OTP HMAC nullable cho proof không dùng OTP, attempts, resend counter/version, sessionRevision/authVersion binding, expiresAt, consumedAt và payload tối thiểu cho pending registration. Payload chỉ lưu passwordHash, name, accountType; không plaintext password/OTP/ticket. Tái dùng model này cho reauth ticket, không thêm bảng proof thứ hai.
- Bổ sung `purpose` cho PasswordResetToken, default `PASSWORD_RESET`; chỉ thêm `PASSWORD_SETUP` cho luồng đặt password lần đầu. GoogleOAuthState/Handoff thêm persistence và absolute deadline cần thiết; LINK lưu session binding/reauth reference. Các proof bị hủy khi logout/password change phải được kiểm tra lại trong transaction.
- Unique expression index trên normalized email cần SQL migration rõ ràng vì Prisma `email @unique` hiện tại không biểu đạt invariant này. Preflight duplicate trước apply; nếu có conflict về sau, báo danh sách ID bằng kênh phù hợp, không tự merge/xóa account.

### 4.2 Email registration → OTP

1. Người dùng nhập name/email/password/confirm, chọn entry Learner hoặc Creator; server chỉ chấp nhận accountType allowlist, không nhận ADMIN/status/verified flag từ client.
2. `POST /auth/register` đổi contract có chủ đích: trả **202 `ApiResponse<RegistrationPending>`**, không trả user/session. `RegistrationPending = { verificationRequired: true, challengeTicket: string, expiresAt: string, resendAvailableAt: string }`; ticket 32 random bytes, phía DB chỉ giữ hash. BFF nhận ticket rồi lưu cookie HttpOnly `authRegistration`; browser chỉ nhận maskedEmail và thời gian UI. Không đặt ticket/password trong URL, localStorage hoặc Redux.
3. OTP 6 chữ số, CSPRNG `randomInt`; TTL 10 phút; HMAC-SHA256 với `AUTH_OTP_SECRET`, bind purpose + challenge ID + code version. Không dùng SHA-256 đơn thuần cho mã có không gian chỉ một triệu giá trị.
4. `POST /auth/email/verify` nhận `{ challengeTicket, code }`. Validate + increment attempts + consume dùng transaction/row lock; tối đa 5 lần sai/challenge. Code 6 ký tự số, không tự xóa leading zero. Đăng ký thành công chỉ sau claim một lần, unique email check và create User atomic.
5. OTP hợp lệ tạo đúng một User; cấp session theo policy mặc định không ghi nhớ; BFF xóa registration cookie, hydrate session, redirect bằng safe return intent. Creator đi `/creator/apply`, không được cấp credential tự động.
6. `POST /auth/email/resend` nhận `{ challengeTicket }`: cooldown 60 giây, tối đa 3 lần/15 phút/email và 20 email Auth/ngày/email; thay code version atomically, code trước không còn hợp lệ; không kéo tuổi thọ một pending attempt quá 30 phút. Hết attempt phải bắt đầu lại form.
7. Pending attempts độc lập bằng ticket, không cho request khác ghi đè passwordHash/name/accountType của attempt đang dùng. OTP phải đi cùng ticket của browser bắt đầu attempt. Không tạo tài khoản rồi tự động gộp khi email đã tồn tại.
8. Với email đã tồn tại, register/resend dùng response công khai tương đương và ticket không có quyền; không thay account/password/status. OTP không hợp lệ trả chung `VERIFICATION_INVALID_OR_EXPIRED`. Email recovery/login hiện hữu vẫn là đường quay lại.
9. Existing legacy user muốn xác minh email dùng `POST /auth/email/verification` được bảo vệ; Auth tự lấy email/userId, tạo challenge purpose `EMAIL_VERIFY`, yêu cầu session matching khi consume; không dùng pending registration để sửa User cũ.

### 4.3 Login, Remember Me và session

- Email/password đúng → login ngay, **không OTP đăng nhập**. Account vừa đăng ký chưa xác minh chưa tồn tại dưới dạng User; quay lại pending flow, không đổi login thành OTP/MFA.
- Frontend login chỉ yêu cầu password không rỗng; không chặn legacy password ngắn hơn policy tạo mật khẩu mới. Tạo/set/reset password mới đề xuất tối thiểu 15 ký tự, không composition rule; kiểm giới hạn bcrypt 72 **UTF-8 bytes** ở server và client, không silently truncate; legacy compare không bị đổi. Giữ bcrypt cost 10 hiện tại, không thêm hash framework trong scope này.
- Remember Me mặc định **unchecked**. Checked: refresh absolute lifetime 7 ngày. Unchecked: session cookie, server absolute lifetime 24 giờ. Access JWT tối đa 15 phút; JWT/DB/cookie không vượt refresh absolute deadline. “Đóng browser là logout chắc chắn” không phải cam kết vì browser có session restore.
- Response nội bộ login/verify/exchange/refresh thêm `session: { persistence: 'session' | 'persistent', expiresAt: string }`. RefreshToken lưu persistence; JWT refresh expiry theo deadline, rotation không kéo dài lifetime. Legacy refresh records không đủ metadata được xử lý bảo thủ như session-only tới expiry cũ, không ép logout toàn bộ.
- Shared Web cookie helper được cả Auth actions, BFF và Google callback sử dụng. Persistent Max-Age tính từ `expiresAt - now`, session mode bỏ Max-Age/Expires kể cả khi refresh. Auth owner là nguồn quyết định; browser cookie authPersistence chỉ là hint, không có quyền nới deadline.
- Dùng helper refresh chung; coalesce request đồng thời trong cùng Web process. Backend vẫn single-use/CAS. Loser nhận conflict có thể retry/reload, **không clear cookies vì 409, timeout hoặc 5xx**; không replay mutation tự động. Chỉ clear khi owner xác nhận session invalid/revoked, tránh response cũ xóa session winner. Kiểm tra nhiều tab và expiry đồng thời là acceptance bắt buộc.
- BFF giữ bearer tokens ở HttpOnly cookie; Auth actions trả `{ user, sessionRevision }` thay accessToken cho browser. `sessionRevision` là hash một chiều của access token chỉ làm marker chống stale UI, không được API chấp nhận như credential. Cập nhật hết consumers, kể cả ProfileSettings và BecomeInstructorForm, giữ bảo vệ avatar ownership/account switch.
- Thêm `GET /auth/session` qua Kong và CurrentAccountGuard: xác minh access token type/signature, user status/role hiện tại; trả user projection và marker. Session restore dùng endpoint này thay vì chỉ decode token. Không trả password hash/refresh token.
- Logout giữ semantics **mọi refresh session của account** để không thêm device management; thông báo UI rõ. Trường hợp access đã hết hạn, BFF dùng refresh credential còn hợp lệ để revoke server-side rồi xóa cookies; không phải chỉ clear local. Logout idempotent và hoàn tất local khi owner unavailable, nhưng không claim server revocation nếu call thất bại.

### 4.4 Google OAuth và linking

- Giữ canonical callback `http://localhost:8000/auth/google/callback`, state TTL 10 phút, handoff TTL 2 phút, nonce/PKCE/JWKS verification và unique `(provider, subject)`.
- Lưu rememberMe trong **server-owned OAuth state và handoff**, không tin query ở callback. Login/Register Google nhận cùng policy session như email flow. Đăng ký Google mới vẫn mặc định LEARNER; Creator registration vẫn email+OTP như source hiện tại. Không tự chuyển tài khoản Google learner sang Creator.
- Trùng email với account có sẵn → hướng dẫn login bằng phương thức hiện có rồi LINK. Không auto-merge history hay gán provider vào account chỉ theo email.
- LINK cần proof recent reauthentication ≤5 phút, bind current user + session marker + purpose. Credential user dùng password; Google-only dùng Google reauth và kiểm subject hiện hữu. Không chỉ dựa vào `lastLoginAt` toàn user vì login thiết bị khác không chứng minh thiết bị hiện tại.
- Contract reauth: protected `POST /auth/reauthenticate { currentPassword }` trả nội bộ `{ reauthTicket, expiresAt }`; BFF giữ ticket trong HttpOnly cookie ngắn hạn `authReauth`. Google-only đi cùng OAuth engine với intent mới `REAUTH`, chỉ chấp nhận subject đang liên kết, không create/link identity hoặc mint login session. Callback tạo reauth ticket một lần bound session thay vì login handoff; mở rộng enum `OAuthIntent` trong migration A. LINK POST nhận ticket qua BFF, consume một lần và chuyển binding vào OAuthState; callback chỉ hoàn tất nếu authVersion/session còn khớp.
- Khởi đầu LINK bằng protected POST có origin validation; legacy GET không được tự khởi tạo linking nhạy cảm. Callback phải recheck session/proof còn hợp lệ, account ACTIVE, identity chưa thuộc user khác, không có conflict normalized email; logout/reset trong lúc provider consent phải làm LINK thất bại.
- Existing userId/role/credential/purchases giữ nguyên. Unique conflict/race trả hướng dẫn an toàn; không unlink provider, không tạo account thứ hai. Đọc authVersion và tạo handoff trong cùng user lock/transaction; exchange kiểm lại snapshot. Logout/reset vừa tăng version vừa hủy proof cũ để callback/exchange cạnh tranh không hồi sinh session.
- Thêm timeouts cho token exchange/JWKS, cache JWKS theo cache headers với refresh bounded khi kid chưa biết; không fallback bỏ signature verification. Kiểm claims theo [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect).

### 4.5 Google-only đặt password; forgot/reset/change

- Security panel đọc `GET /auth/security` → `{ emailVerifiedAt, legacyAuthAllowed, hasPassword, googleLinked }` từ owner, không suy từ UI cookie/sourceType.
- Google-only chọn “Thiết lập mật khẩu” → protected `POST /auth/password/setup` gửi email tới email Auth đang sở hữu, dùng PasswordResetToken purpose `PASSWORD_SETUP`, TTL 15 phút. Đây là proof qua email, không cần giả định user nhớ random placeholder.
- Email mở `/reset-password?token=...`; token purpose quyết định server-side. Dùng `POST /auth/reset-password` hiện hữu với `{ token, newPassword }`; sau thành công cập nhật passwordSetAt và email verification theo proof email thực nhận, không unlink Google, không đổi role/ID. Không auto-login; yêu cầu login bằng password mới hoặc Google.
- Forgot công khai dùng generic response cho account không tồn tại, inactive và Google-only; account Google-only hợp lệ có thể thiết lập password qua email recovery. Không tiết lộ provider ở response công khai.
- Có password thì Security panel cho đổi bằng currentPassword + newPassword, `POST /auth/password/change`; revalidate dưới lock, rate limit; dùng chung `updatePasswordAndRevokeSessions`. Sai currentPassword không thay gì.
- Request reset serialize theo user; reset/setup/change/admin reset cùng shared helper: claim proof, kiểm status/purpose, update hash/passwordSetAt, consume mọi recovery token còn lại, hủy OAuth state/handoff liên quan và revoke refresh trong transaction; sau đó xóa cache Redis. Hai confirm song song chỉ một thành công, không mint session từ proof cũ sau reset.
- Đổi/reset không tự ACTIVE lại banned/suspended user. Password setter không bao giờ thay email, role, identity link, CreatorCredential hoặc quyền học.

### 4.6 Chống abuse, enumeration và gửi email

- Redis Auth hiện có được dùng cho atomic counters: login thất bại **10/15 phút/email**, cooldown 15 phút; register/forgot/setup/resend chia sẻ budget **3/15 phút/email + 20/ngày/email**; verify **5 lần/challenge**. Counter không tiết lộ existence; resend cooldown 60 giây và challenge attempt cap vẫn độc lập. Key chứa HMAC normalized email, không raw email.
- Kong vẫn có coarse IP rate limit; tách public login/register/recovery khỏi refresh và health để tránh khóa mọi người do một luồng. Không tin `X-Forwarded-For` do client gửi; thiết kế IP limit theo topology proxy tin cậy. Account limiter ở Auth vẫn bảo vệ cả request qua BFF lẫn caller trực tiếp qua Kong.
- Rate limit trả 429 + Retry-After + ApiResponse có trace_id. Redis unavailable: 503 recoverable cho login/proof/send command cần limiter; không silently disable limit. Readiness phải phản ánh dependency này. Session cache optional không được bị nhầm với limiter optional.
- Throttling không đổi User.status hoặc khóa vĩnh viễn account; tránh biến brute-force protection thành account takeover/lockout command. Theo dõi quota provider dùng chung, giới hạn real integration run khoảng 10 email và dừng khi quota/suppression báo lỗi; không tự retry hàng loạt hoặc nâng gói.
- Public register/forgot trả accepted với nội dung “Nếu thông tin phù hợp, bạn sẽ nhận được hướng dẫn”. Dispatch SMTP **sau public response** trong Auth process, timeout bounded và catch được xử lý; không đưa nhánh network SMTP vào timing response. Dummy bcrypt và đường xử lý lỗi thống nhất giảm timing enumeration ở login; không claim constant-time tuyệt đối trên mạng.
- Không thêm durable email queue: challenge/recovery proof nằm trong Auth DB, process crash trước khi gửi thì user resend; đây là giới hạn rõ của phương án nhỏ. Ghi `shortcut:` cho giới hạn dispatch trong implementation; chỉ nâng cấp queue khi có yêu cầu guaranteed delivery/SLA thực tế. Không persist raw OTP/reset token trong generic notification history, audit payload hoặc outbox metadata.
- Notification endpoint chỉ nhận template payload allowlist, `InternalGuard` + `notification:write` + xác nhận caller `auth-service`. Thêm `POST /internal/email-verification` cho mã OTP; giữ `/internal/password-reset-email` và bổ sung label setup từ enum cố định, không nhận HTML/from/redirect tùy ý.
- Auth email dùng mode explicit: `AUTH_EMAIL_MODE=smtp` hoặc `mock` chỉ ở development/test. SMTP thiếu config hoặc từ chối gửi phải trả lỗi internal, không success giả. Mock response phải thể hiện simulated; không log code/token hoặc coi là real delivery. Giữ behavior notification khác ngoài scope nếu chưa có lý do đổi.
- Definitive rejection → invalidate proof phù hợp; timeout/connection loss là delivery uncertain, không tự khẳng định “chưa gửi” khi provider có thể đã nhận. Proof vẫn bị TTL/attempt controls; resend mới supersede proof cũ. Mỗi challenge version/reset record dùng Resend SMTP idempotency header khi retry cùng email.

## 5. UI/UX đích và Authentication toast

Áp dụng NexEdu light blue-glass, semantic tokens trong `globals.css`, font hệ thống và Button/Input/Form/Card hiện có; nguyên tắc `nexedu-ui-system`, `design-taste-frontend` theo ngữ cảnh form, cùng accessibility review. Không ép hero marketing/bento vào recovery hoặc OTP.

| Màn hình | Thiết kế/hành vi |
|---|---|
| Login | Logo trong document flow; một heading “Đăng nhập”; email, password có show/hide, Remember Me unchecked, quên mật khẩu, CTA, Google và register; giữ safe return intent |
| Register Learner/Creator | Shell dùng chung; field full-width trên mobile, hai password field xếp dọc; mô tả ngắn đúng role; CTA “Gửi mã xác minh”; không báo tạo account trước verify |
| OTP `/verify-email` | Heading rõ, maskedEmail, một input 6 số hỗ trợ paste/leading zero/autocomplete one-time-code; nút verify, resend countdown server-owned, đổi email quay lại form; không đòi 6 input custom |
| Forgot | Card gọn cùng auth shell, email input, accepted state không tiết lộ existence; link quay lại login và thử lại có cooldown |
| Reset/Setup | Hai password fields, show/hide, policy rõ; invalid/expired/used link có CTA xin link mới; success có nút login, không ép auto-redirect bằng timer 2,2 giây |
| Security panel | Phân biệt “Thiết lập”/“Đổi” password bằng hasPassword; Google connected/unconnected từ owner; trạng thái gửi email thật; không quảng cáo 2FA đã có |
| OAuth failure | Cancel/conflict/unavailable có hướng phục hồi; Register giữ name/email đã sanitize; không lưu password vào draft; lỗi không phá return intent |

**Layout acceptance:** mobile 320/360/390px, tablet 768px, desktop 1024/1280/1440px; thêm 568px chiều cao, landscape, 200% zoom và keyboard ảo. Auth shell dùng `min-height:100dvh`, scroll dọc tự nhiên, logo không absolute đè form; không dùng overflow-hidden để che lỗi layout. Form max khoảng 420–448px, padding 16–24px mobile, nội dung dài wrap được. Desktop chỉ giữ branding ngắn khi đủ không gian; không bắt form phụ thuộc ScrollReveal/IntersectionObserver để hiện ra.

**Accessibility:** một h1 hiển thị đúng page; label liên kết input, field errors inline/aria-describedby, focus lỗi đầu tiên; autocomplete email/current-password/new-password/one-time-code; inputmode numeric cho OTP, spellcheck off cho email/code; không chặn paste/password manager; show/hide có aria-label và không làm mất focus. Motion theo prefers-reduced-motion, contrast kiểm thực tế. Các nguyên tắc phù hợp [Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md).

**Toast chỉ cho Authentication:**

- Tái dùng renderer/event infrastructure hiện có, thêm `scope: 'auth'` và `authToast(type, title, message?)`; `warning` chỉ được mở cho auth API để không đổi contract toast của feature khác. Root container hiện hữu sống qua navigation; auth event được render ở region riêng bottom-right. Generic app toast giữ vị trí/hành vi hiện tại.
- Bốn loại Success/Error/Warning/Info với token và icon tương ứng; không dựa vào màu đơn thuần. Desktop rộng khoảng 320–360px; mobile `max-width: calc(100vw - 32px)`; bottom/right có safe-area inset; không giành focus, không che CTA khi viewport thấp.
- Slide-up bằng translateY từ dưới + opacity, 200–250ms; reduced motion bỏ chuyển động. Tối đa 3 auth toast đồng thời, dedupe cùng event; success/info 4 giây, warning/error 6 giây, pause khi hover/focus, nút đóng truy cập keyboard.
- `aria-live=polite`; validation lỗi vẫn tồn tại inline nên không phụ thuộc toast tự biến mất. Không đưa email đầy đủ, OTP, token hoặc raw provider error vào toast. Không tự cài Sonner hoặc thêm notification store/backend.
- Login/logout/verify/reset/set/change/link feedback dùng authToast; OAuth callback chuyển feedback bằng mã enum allowlist không chứa secret, UI consume một lần rồi dọn query. Không chạy lại toast liên tục khi refresh/back.

## 6. Email provider và EMAIL ENV SETUP

### 6.1 Lựa chọn đề xuất

**Chọn Resend qua SMTP**, tái sử dụng Nodemailer trong Notification Service. API key được dùng làm **SMTP password**, không cần SDK hoặc REST mail adapter. [Resend SMTP](https://resend.com/docs/send-with-smtp) quy định host `smtp.resend.com`, username `resend`; chọn port 465 TLS trực tiếp để khớp `secure: port===465` hiện có. Nếu mạng chặn 465, Agent có thể kiểm 587 + requireTLS trong cùng transport, không cần đổi provider.

| Phương án | Fit / quyết định |
|---|---|
| Resend SMTP | Ít thay đổi nhất, có API-key auth và dashboard; đề xuất mặc định cho development và triển khai nhỏ |
| Amazon SES SMTP | Tái dùng Nodemailer được nhưng cần region-specific SMTP credentials/verified identity và quota setup; chỉ ưu tiên nếu NexEdu đã vận hành SES. [AWS SES SMTP](https://docs.aws.amazon.com/ses/latest/dg/send-email-smtp.html) |
| Mailbox cá nhân/Ethereal | Không chọn làm transactional provider mặc định; Ethereal/mock không chứng minh người dùng nhận email thật |

Resend yêu cầu domain sở hữu và đã verify để gửi tới người nhận thông thường. `resend.dev` chỉ gửi test tới email gắn với tài khoản Resend; có thể dùng smoke test giới hạn nhưng không đủ acceptance multi-account. [Verified domains](https://resend.com/docs/dashboard/domains/introduction), [giới hạn resend.dev](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain). Free plan hiện niêm yết giới hạn 100 email/ngày; kiểm quota dashboard trước integration, không tự nâng gói. [Pricing](https://resend.com/pricing). Tài liệu provider được kiểm tra ngày 2026-10-27.

### 6.2 Checklist PO cần làm trước khi triển khai

- [ ] Đăng ký/đăng nhập [Resend](https://resend.com/signup); mở [Domains](https://resend.com/domains), thêm domain/subdomain mình quản lý, ví dụ `auth.<domain-cua-ban>`.
- [ ] Thêm đúng bản ghi DNS SPF/DKIM provider hiển thị; chờ trạng thái **Verified**. Nên có DMARC, không ghi đè SPF/MX hiện hữu một cách mù quáng. Chọn sender ví dụ `NexEdu <no-reply@auth.<domain-cua-ban>>`; domain này là minh họa, phải thay bằng domain thật. Không cần tạo mailbox no-reply chỉ để làm sender; receiving email không thuộc scope.
- [ ] Mở [API Keys](https://resend.com/api-keys) → Create API Key, đặt tên `nexedu-development-auth`, quyền **Sending access**, giới hạn verified domain nếu dashboard hỗ trợ. Sao chép key lúc tạo; [hướng dẫn API keys](https://resend.com/docs/dashboard/api-keys/introduction). Không gửi key qua chat/commit/tài liệu.
- [ ] Điền **chính file** `F:\khoaluan_final\nexedu\services\notification-service\.env` theo block bên dưới. Secret duy nhất cần lấy mới từ provider là key điền vào `SMTP_PASS`.
- [ ] Chuẩn bị ít nhất một mailbox test nhận mail mà mình có quyền sử dụng. Có thể dùng mailbox của Resend account cho smoke; để chạy tự động cả nhận OTP/link, cung cấp quyền đọc **test mailbox riêng** theo phương thức hiện có hoặc IMAP/app password ở bảng dưới. Không cần người thật đóng vai learner/reviewer.
- [ ] Google OAuth hiện đã đủ ENV: chỉ kiểm cấu hình Google Cloud/callback bên dưới; không tạo lại/rotate credentials đang dùng nếu không có lý do.

**File Notification thực tế:** `services/notification-service/.env`

```dotenv
SMTP_HOST=smtp.resend.com
SMTP_PORT=465
SMTP_USER=resend
SMTP_PASS=<RESEND_API_KEY_THAT>
SMTP_FROM="NexEdu <no-reply@auth.DOMAIN_THAT_CUA_BAN>"
WEB_APP_URL=http://localhost:3000

# ENV MỚI trong Plan, Agent sẽ bổ sung parser/validation khi triển khai:
AUTH_EMAIL_MODE=smtp
```

Không tạo thêm `RESEND_API_KEY` trùng secret: implementation SMTP đọc `SMTP_PASS`. Không điền vào root `.env`, Web `.env.local`, `NEXT_PUBLIC_*` hoặc `.env.example`. File local bị Git ignore. Service loader lấy `.env` theo working directory của service; shell/CI override file, cần restart Notification sau khi điền.

### 6.3 ENV đầy đủ và trách nhiệm

| File thực tế | ENV chính xác | Hiện trạng | PO chuẩn bị / Agent thực hiện khi triển khai |
|---|---|---|---|
| `services/notification-service/.env` | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` | Host/user rỗng, port có | Agent có thể điền host/465/resend theo provider đã chọn |
| Cùng file | `SMTP_PASS` | Rỗng | **PO lấy Resend API key và điền**; Agent không tự tạo real provider key |
| Cùng file | `SMTP_FROM` | Có nhưng domain `lms.local`, không dùng gửi thật | **PO chọn domain/sender và verify DNS**; Agent điền giá trị đã chọn |
| Cùng file | `WEB_APP_URL` | Chưa có; code fallback localhost | Agent điền `http://localhost:3000` cho normal development; PO cung cấp public Web URL khi có deployment riêng |
| Cùng file | `AUTH_EMAIL_MODE` | **Chưa tồn tại, sẽ thêm** | Agent đặt `smtp`; mock chỉ explicit development/test, không chứng minh integration |
| `services/auth-service/.env` | `AUTH_OTP_SECRET` | **Chưa tồn tại, sẽ thêm** | Agent tự sinh development-only random 32 bytes, lưu file này; không cần PO mua/lấy key. Không thay JWT/internal real secret |
| Cùng file | `NOTIFICATION_SERVICE_URL` | Đã có | Giữ normal local `http://localhost:3005`; Agent kiểm runtime |
| Auth và Notification `.env` | `INTERNAL_SERVICE_SECRET` | Đã có, giá trị khớp | Tái sử dụng; không rotate hoặc copy vào Web; giữ scoped caller/token policy hiện hữu |
| `services/auth-service/.env` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URL`, `WEB_APP_URL` | Đủ, callback/Web URL local canonical | **Không cần chuẩn bị mới**; nếu invalid thì PO lấy client ID/secret tại [Google Cloud Credentials](https://console.cloud.google.com/apis/credentials) của project mình |
| Cùng file | `JWT_SECRET`, `JWT_ACCESS_EXPIRY`, `JWT_REFRESH_EXPIRY`, `REDIS_URL`, `DATABASE_URL`, `DIRECT_URL` | Đã cấu hình; JWT secret khớp root Gateway config | Agent tái sử dụng; validate 15m/7d phù hợp policy, không hiển thị hoặc tự thay secrets |
| `apps/web-client/.env.local` | `GATEWAY_URL`, `NEXT_PUBLIC_GATEWAY_URL` | Đã có | Giữ `http://localhost:8000` development |
| Auth `.env` và Web `.env.local`, chỉ nếu cần | `AUTH_COOKIE_DOMAIN` | Không có | Local để trống/không khai báo; host-only. Deployment chỉ đặt nếu có nhu cầu domain sharing đã xác định |
| Root `.env` | `KONG_JWT_SECRET`, `E2E_STUDENT_FREE_EMAIL`, `E2E_INSTRUCTOR_EMAIL`, `E2E_ADMIN_EMAIL`, `E2E_PASSWORD` | Đã có cấu hình dùng chung | Giữ nguyên; tên INSTRUCTOR ở ENV là compatibility, không đổi role CREATOR. Root không chứa Resend key |
| Root `.env`, chỉ cho tự động đọc mailbox test | `E2E_AUTH_EMAIL`, `E2E_AUTH_IMAP_HOST`, `E2E_AUTH_IMAP_PORT`, `E2E_AUTH_IMAP_USER`, `E2E_AUTH_IMAP_PASS` | **Đề xuất mới, không cần cho ứng dụng gửi mail** | PO cung cấp test mailbox + read credentials nếu muốn E2E hoàn toàn tự động; Agent đặt port 993/TLS và wiring test-only khi chọn IMAP. Không dùng mật khẩu tài khoản NexEdu cho IMAP |

`E2E_AUTH_EMAIL` là mailbox nhận scenario OTP/reset, độc lập với stable development accounts; không dùng mailbox của người khác hoặc gửi hàng loạt. Có thể thay IMAP bằng inbox API chính thức đã có nếu provider mailbox hỗ trợ; Resend sending key không tự cho quyền đọc Gmail/Outlook inbox. Không cài dependency đọc inbox nếu phương thức hiện có đủ dùng.

**Sender/domain/callback:** Resend outbound SMTP không cần callback/webhook/tunnel để gửi OTP hoặc reset link. Tắt click/open tracking cho email Auth. Google OAuth vẫn cần Authorized redirect URI chính xác `http://localhost:8000/auth/google/callback`; callback Web `/auth/google/callback` là bước handoff nội bộ, không thay URI đăng ký Google. Khi deployment dùng HTTPS Gateway, cấu hình `${PUBLIC_GATEWAY_URL}/auth/google/callback` tại Google và `GOOGLE_REDIRECT_URL`; không đổi local sang URL production trong task development. Consent screen/test users phải cho phép test Google account.

### 6.4 Khi nào credentials thực sự sẵn sàng

- [ ] Các giá trị bắt buộc không trống/placeholder; verified domain khớp SMTP_FROM; key có sending permission và quota còn đủ. Agent kiểm secret bằng trạng thái, không in ra.
- [ ] Notification process đã restart và load đúng service ENV; `AUTH_EMAIL_MODE=smtp`; SMTP TLS/auth verify thành công. Verify transport chỉ chứng minh kết nối, chưa chứng minh sender/delivery.
- [ ] Gửi **một email Auth template** tới mailbox test qua Auth → internal Notification path; Resend dashboard có message ID/accepted, hộp thư thực nhận đúng sender/nội dung. Không coi chỉ 202 hoặc dashboard accepted là inbox PASS.
- [ ] OTP nhận thật dùng được một lần; reset link mở đúng Web local và đổi password thành công; code/link cũ hoặc expired/replayed bị từ chối.
- [ ] Test invalid key/sender/quota/timeout bằng bounded scenario; không rò secret, không giả success, không activate account khi OTP chưa được nhận/verify.

PO điền key + sender/domain là đủ để Agent bắt đầu gửi integration thật trong lần triển khai được yêu cầu. Nếu không có mailbox read access, Agent vẫn hoàn tất implementation/unit/API/browser technical scope và provider submission test; ghi rõ **INBOX E2E PENDING**, không gọi synthetic/mock là real delivery và không bắt PO đóng vai learner.

## 7. Implementation order, ownership và deliverables

Thứ tự: **A → B → C → D → E → F → G**. Đây là các task trong một Plan, không là các stage/phê duyệt mới. Từng task behavioral dùng chu kỳ bổ sung test quan trọng vào suite có sẵn → chạy thấy fail đúng lý do → code tối thiểu → focused tests PASS. Không tạo test cho từng component/layout thuần style.

### A. Schema, compatibility và contracts

**Files:** `services/auth-service/prisma/schema.prisma`, một migration SQL có tên theo convention dưới `prisma/migrations/`; `packages/types/src/` thêm `authentication.ts` và export từ `index.ts`; `services/auth-service/test/auth/auth.service.test.ts`, `google-auth.service.test.ts`, `test/admin/admin.service.test.ts`.

- [ ] Thêm model/field §4.1 và types `RegistrationPending`, `AuthSessionMetadata`, `AuthSecurityState`, discriminated domain errors trong `data.reason`; giữ `ApiResponse.code` là HTTP number.
- [ ] Test legacy CREDENTIALS/Google đã reset/case-conflict; pending không cấp session; Google sourceType không được dùng làm authority hasPassword.
- [ ] Preflight migration + index trên development target; preserve IDs/hashes/role/credential; apply additive migration khi triển khai, regenerate client.
- [ ] Checkpoint: duplicate normalized email không thể create cả khi race; existing account tiếp tục email/password/Google login được. Không ghi emailVerifiedAt giả.

### B. SMTP Auth delivery và cấu hình

**Depends:** A cho payload types; có thể cấu hình credentials trước A.  
**Files:** `services/notification-service/src/lib/mailer.ts`, `src/notification/notification.controller.ts`, test controller hiện hữu; `packages/env-validator/src/index.ts`, `packages/env-validator/test/auth-env.test.ts` và SMTP validation tests trong cùng package; `.env.example` của Auth/Notification; `scripts/lib/runtime-environment.mjs`, `tests/tooling/runtime-environment.test.ts`.

- [ ] Mở rộng mailer với strict Auth send, fixed OTP/setup/reset templates, plain text + HTML, safe interpolation, finite SMTP timeout, provider idempotency header; không sửa in-app notification semantics.
- [ ] Thêm `/internal/email-verification`; giữ scope notification:write, caller auth-service; validate email/code/TTL/purpose; không trả token/code trong response hoặc log.
- [ ] ENV validation cho AUTH_EMAIL_MODE và AUTH_OTP_SECRET; SMTP mode yêu cầu đầy đủ SMTP config + WEB_APP_URL. Ownership filter chỉ cho AUTH_OTP_SECRET tới Auth, AUTH_EMAIL_MODE/SMTP tới Notification; Web không nhận provider secrets.
- [ ] Test missing credentials không trả real accepted, bad payload không gửi, untrusted caller bị chặn, raw transport error được sanitize; mock explicit không được claim delivery.
- [ ] Checkpoint: normal runtime gửi được template thực tế khi ENV sẵn sàng; các credentials còn thiếu được ghi đúng tên/file, không bypass.

### C. Registration OTP, abuse và cleanup

**Depends:** A+B.  
**Files:** `auth.controller.ts`, `auth.service.ts`; thêm `auth/email-verification.service.ts` cho challenge lifecycle và `auth/auth-rate-limit.ts` cho atomic Redis limits; reuse `src/lib/redis.ts`, `auth.module.ts`, `src/cleanup/cleanup.service.ts`, `src/health/health.controller.ts`; `kong.yml`; tests Auth hiện hữu, `tests/integration/gateway-smoke.test.ts`.

**Interfaces:** `register(body, traceId)` trả pending; `verifyEmail({ challengeTicket, code }, traceId)` trả session result hoặc verified security result tùy purpose; `resendEmail({ challengeTicket }, traceId)` trả deadlines; protected verification start lấy actor từ Gateway.

- [ ] Test sai/hết hạn/replay/5 lần sai/resend cooldown/version cũ; hai verify song song; existing email và pending overwrite attack; user tamper accountType/role; Redis unavailable và concurrent budget.
- [ ] Implement exact policy §4.2/§4.6, asynchronous bounded delivery, no user/session trước verify; public endpoint allowlist theo path+method trong Kong phải cập nhật chính xác, không mở `/internal/*`.
- [ ] Cleanup job hiện có xóa proof/pending expired theo retention ngắn, giữ audit tối thiểu không secret; readiness phản ánh limiter dependency.
- [ ] Checkpoint: verify đúng tạo một account đúng role, chưa OTP không truy cập protected APIs; existing users không bị buộc OTP login.

### D. Recovery, password setup/change và proof invalidation

**Depends:** A+B+C cho rate limiting.  
**Files:** `auth.controller.ts`, `auth.service.ts`, `auth/session-security.ts`, `admin/admin.service.ts`, Auth/Google/Admin tests hiện hữu.

**Interfaces:** protected `GET /auth/security`; `POST /auth/password/setup {}`; `POST /auth/password/change { currentPassword, newPassword }`; giữ `POST /auth/forgot-password { email }` và `POST /auth/reset-password { token, newPassword }`.

- [ ] Test Google-only setup và reset vẫn login Google; credential currentPassword sai; inactive target; 2 reset requests/2 confirms race; mọi outstanding recovery/OAuth handoff vô hiệu sau password update; Admin setter cũng cập nhật password metadata và giữ permission guard.
- [ ] Implement shared lock + transaction, audit sanitized, password policy và status check; generic forgot response không phụ thuộc SMTP timing; không auto-login sau reset.
- [ ] Checkpoint: password mới login được, password cũ và refresh cũ bị reject; hết hạn/replay không sửa account; ID/role/credential/enrollment không đổi. Old access JWT residual được báo đúng §3.

### E. Remember Me, BFF cookies, restore và Google linking

**Depends:** A+C+D.  
**Files:** Auth JWT/service/controller/Google helpers; `packages/types/src/google-oauth.ts` nếu cần persistence contract; Web `app/actions/auth.ts`, `lib/server/api-client.ts`, `lib/auth/google-auth-cookie.ts`, `lib/auth/google-oauth-url.ts`, `(auth)/auth/google/callback/route.ts`, `lib/redux/authSlice.ts`, `components/auth/AuthSessionBootstrap.tsx`; `ProfileSettings.tsx`, `BecomeInstructorForm.tsx`; existing related tests.

**Interfaces:** protected `POST /auth/reauthenticate { currentPassword }`; protected `POST /auth/google/link { reauthTicket, returnTo }` trả `{ authorizationUrl, pkceCookieName, codeVerifier }` **chỉ tới BFF**, BFF ghi PKCE cookie rồi mới trả URL provider cho browser. Backend callback GET giữ canonical path; REAUTH Google start cũng cần authenticated POST với session binding. Không trả codeVerifier/reauthTicket cho client JavaScript.

- [ ] Thêm một shared server session helper dưới `apps/web-client/src/lib/auth/server-session.ts` cho cookie/refresh/session projection; reuse Google cookie serializer thay vì tiếp tục 3 policy implementation. Tests ưu tiên mở rộng `auth.test.ts`, `api-client.test.ts`, `google-auth-cookie.test.ts`, callback `route.test.ts`.
- [ ] Test unchecked qua login → restore → BFF GET → refresh → Google callback vẫn không có persistent cookie; checked deadline không trượt; concurrent refresh không logout winner; transient Auth outage không xóa session; mutation không tự replay.
- [ ] Implement session metadata authoritative, GET /auth/session, remove raw bearer token khỏi browser result/Redux và migrate mọi caller; account switch/avatar race protection phải giữ.
- [ ] Add protected POST LINK + recent reauth proof; test same-email không auto-link, subject conflict, account switch/logout/reset giữa start và callback, OAuth invalid state/nonce/audience/expiry và handoff race.
- [ ] Checkpoint: cả email và Google tuân persistence/role/return intent; refresh token không dùng như access token; client headers giả không vượt Gateway; scoped internal endpoints không public.

### F. UI, security panel và auth toast

**Depends:** C+D+E cho contracts; không tạo mock UI thay cho APIs thật.  
**Files:** `(auth)/login/page.tsx`, register routes, forgot/reset pages; `components/auth/LoginForm.tsx`, `RegisterForm.tsx`, `RegisterPageLayout.tsx`, `google-oauth-button.tsx`; `(account)/profile/panels/SecurityPanel.tsx`; `lib/schemas/auth.schema.ts`; `components/ui/toast.tsx`, root `app/layout.tsx` chỉ khi mount region cần; `globals.css` chỉ scoped motion/style cần thiết.

- [ ] Thêm `components/auth/AuthPageLayout.tsx` dùng chung thay shell lặp; thêm `(auth)/verify-email/page.tsx` và `components/auth/EmailVerificationForm.tsx`; tái sử dụng Form/Input/Button. Không tạo folder framework UI mới.
- [ ] Nối registration pending → verify, resend/change email, setup/change/recovery, capability errors và auth-only toast theo §5. Validation tiếng Việt thống nhất; preserve safe return intent và name/email draft.
- [ ] Kiểm browser MCP các breakpoint/loading/error/long text/paste/keyboard/zoom/reduced motion; sửa test heading ở `tests/e2e/profile-return-intent.spec.ts` vì assertion hiện tại phụ thuộc heading marketing cũ.
- [ ] Checkpoint: không có logo overlap/horizontal scroll/content bị clip; lỗi còn inline sau toast biến mất; các feature khác giữ toast behavior hiện hữu; không quảng cáo 2FA đã triển khai.

### G. Real integration, regression và technical review

**Depends:** A–F; SMTP credentials chỉ chặn delivery thật, không chặn code/test nội bộ.  
**Tests:** Mở rộng `tests/e2e/profile-auth-restore.spec.ts`, `profile-return-intent.spec.ts`; thêm tối đa một journey file `tests/e2e/authentication-lifecycle.spec.ts` cho register/OTP/recovery/Google/security/Remember Me khi suite cũ không phù hợp. Reuse existing development identity helpers; không tạo browser runner/stack/database riêng.

- [ ] Bounded scenario accounts qua owner APIs, riêng mailbox test; stable Student/Creator/Admin identities được reuse. Không reset account/lịch sử người dùng. Cleanup scoped pending/scenario users bằng owner policy; không hard-delete historical evidence.
- [ ] Chạy bảng acceptance §8 trên Web → Kong → owner/database thật, Google provider và SMTP/inbox thật theo khả năng credentials. Provider logs và inbox delivery là hai evidence khác nhau.
- [ ] Focused tests/builds, kiểm source diff và technical review theo `nexedu-review-baseline`; độc lập bằng subagent nếu workflow lúc triển khai yêu cầu, không yêu cầu người thật đóng learner. Không tạo report/plan thứ hai mặc định.
- [ ] Checkpoint: không còn P0/P1 trong implementation scope; limitations được mô tả chính xác, cleanup artifacts mới, không commit/deploy hoặc claim human learning/product PASS.

## 8. Acceptance criteria và các luồng phải test thật

| Luồng | Evidence bắt buộc để nhận technical acceptance |
|---|---|
| Email register Learner/Creator | Email OTP thật; chưa verify không có session; verify đúng một User; đúng role và redirect; không tự cấp CreatorCredential |
| OTP abuse/recovery | Wrong/expired/used, leading zero, paste; 5 lần sai; 60s cooldown; resend vô hiệu code cũ; 2 verify race; reload và change-email không overwrite account |
| Existing accounts | Existing credentials/Google/legacy STUDENT/Admin allowlist vẫn login; existing password không bị reset; ID/role/ownership/access dữ liệu trước-sau giữ nguyên |
| Email login | Password đúng không OTP; sai/không tồn tại/inactive không tiết lộ existence qua message/status; giữ form khi network fail |
| Google | Consent/callback/handoff thật; cancel; known provider subject; existing-email collision; LINK reauth; subject đã thuộc user khác; logout/reset/account switch giữa callback |
| Google-only password | Setup link tới inbox thật → password login được; Google vẫn hoạt động; không tạo User mới hoặc unlink identity |
| Recovery/change | Link thật đúng host; expiry/replay/concurrent reset; tokens cũ không refresh được; banned/suspended không được kích hoạt; không sửa role/credential |
| Remember Me | Unchecked/checked qua close/reopen context phù hợp session semantics, reload, 15-minute expiry hoặc bounded expiry test, BFF/API/media path, nhiều tab; deadline không gia hạn trượt |
| Session outage | Auth/Redis/SMTP unavailable, timeout và 409 không false logout/false success; local logout hoàn tất nhưng báo đúng giới hạn server revocation |
| Gateway/security | Forged identity headers, access vs refresh token type, internal scopes, public endpoint allowlist và rate-limit 429 envelope đúng; test qua Kong, không chỉ gọi service trực tiếp |
| Toast/UI/a11y | 4 variants ở bottom-right, slide-up/reduced motion, không overflow 320px; keyboard/focus/paste/contrast/zoom; non-auth toast không đổi |
| Deliverability | SMTP auth + provider accepted + mailbox thật nhận được; khẳng định PASS chỉ ở mức evidence thực chạy; không coi mock/test address là inbox thật |

**Review focus có regression owner rõ:** multi-tab cookie race (E); resend/reset cạnh tranh (C/D); Google user từng đặt password nhưng sourceType không đổi (A/D); same-account/account-switch avatar completion (E/G); long Vietnamese error + mobile keyboard/toast overlay (F/G).

### Lệnh baseline đã chạy trong audit

PowerShell hiện chặn `pnpm.ps1`; dùng `pnpm.cmd`, không đổi machine execution policy.

```powershell
pnpm.cmd --filter @lms/auth-service exec vitest run test/auth/auth.service.test.ts test/auth/google-auth.service.test.ts test/auth/google-oauth.test.ts test/auth/current-account.guard.test.ts
# 4 files / 44 tests PASS

pnpm.cmd --filter @lms/notification-service exec vitest run test/notification/notification.controller.test.ts
# 1 file / 17 tests PASS

pnpm.cmd --filter web-client exec vitest run --config vitest.config.ts src/app/actions/auth.test.ts src/lib/server/api-client.test.ts src/lib/auth 'src/app/(auth)/auth/google/callback/route.test.ts'
# 7 files / 24 tests PASS
```

### Lệnh verification khi triển khai, chưa chạy trong audit

```powershell
pnpm.cmd --filter @lms/auth-service test
pnpm.cmd --filter @lms/notification-service test
pnpm.cmd --filter web-client test
pnpm.cmd --filter @lms/env-validator test
pnpm.cmd exec vitest run tests/tooling/runtime-environment.test.ts tests/architecture/service-database-isolation.test.ts
pnpm.cmd --filter @lms/auth-service build
pnpm.cmd --filter @lms/notification-service build
pnpm.cmd --filter web-client build
```

Chạy narrow tests của task trước, rồi các suite/build liên quan trên; không mặc định chạy toàn monorepo hoặc k6 load test. Typecheck/lint hẹp trên source đổi theo script hiện có. Regenerate Prisma, validate/migrate status qua command development owner của Auth; không dùng db push thay migration. E2E dùng normal dev runtime và MCP trước; persistent journey qua `pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts` với **tên file đã chọn**, không chạy toàn suite khi không cần. `E2E_SKIP_SEED=true` khi scenario yêu cầu; kiểm global setup hiện hữu trước khi chạy. E2E artifact chỉ giữ khi được yêu cầu, không đưa secrets trong traces/network attachments.

## 9. Bảo toàn dữ liệu, rollout và giới hạn giải pháp

- Không đổi service ownership hoặc provider subject, không merge Learner/Creator, không chuyển role, không mất credential/purchases/enrollment. Không thêm 2FA/passkeys/device management/email-change/account-delete trong scope này.
- Register là breaking behavior có chủ đích từ immediate session sang pending OTP: đổi Auth API, Web action/form, fixtures/register callers và tests cùng lượt; chưa bật verification requirement khi Web mới chưa sẵn sàng. Legacy accounts tiếp tục login nhờ exemption đã ghi rõ, không giả verified.
- Migration additive và đọc tương thích trước, sau đó deploy backend/API rồi Web trong development; gỡ immediate registration session ở đúng cutover. Rollback ứng dụng phải tránh quay về bản cho register không cần verification; khi cần rollback, tạm disable registration mới, giữ login/recovery tài khoản cũ. Không dùng rollback làm đường bypass OTP.
- Giữ legacy raw-refresh compatibility tối đa một refresh lifetime sau rollout có kiểm telemetry; DB hiện không thấy raw JWT row nên có thể retire fallback sau bounded window, không xóa token hàng loạt chỉ để giảm code.
- Không đặt provider credentials trong Web, không copy real secrets giữa service; rotate key chỉ nếu phát hiện exposure thực. Test mailbox credentials cũng bị ignore và không ghi log.
- Async SMTP dispatch không có durable guarantee; resend/recovery là cơ chế phục hồi khi process restart. Refresh coalescing trong Web không phải distributed session platform; multi-replica deployment cần kiểm race riêng, vẫn không được clear cookie trên transient conflict.
- JWT access residual tối đa 15 phút là giới hạn quan trọng của phương án cơ sở; không tuyên bố instant global logout. Bảo mật nhạy cảm dùng fresh proof, session cookies và private response không cache.

## 10. Agent sẽ làm gì; PO cần quyết định/chuẩn bị gì

**Trong lần triển khai theo Plan, Agent thực hiện:** additive Auth migration; OTP/resend/rate limits và cleanup; strict SMTP templates qua Notification hiện hữu; password setup/change/reset thống nhất; harden Google/linking/proof invalidation; sửa cookie/refresh/Remember Me/restore; bỏ bearer token khỏi Redux và cập nhật callers; auth shell/OTP/security UI và auth-only toast; focused regression, normal-runtime/provider integration khi credentials sẵn sàng và cleanup scoped artifacts. Không thêm service hoặc dependency chỉ để thay thế capability sẵn có.

**PO thực sự cần cung cấp từ bên ngoài:**

1. **Domain/subdomain + sender được verify trên Resend**, và **Resend sending API key → `SMTP_PASS` tại `services/notification-service/.env`**.
2. **Mailbox test nhận email**; nếu yêu cầu hoàn toàn tự động đọc inbox, thêm mailbox read credentials test-only vào root `.env` theo §6.3. Không cần real participants.
3. Chỉ nếu cấu hình Google hiện hữu bị provider từ chối: quyền truy cập project Google Cloud để sửa callback/test users hoặc cấp lại client credentials trong `services/auth-service/.env`; hiện không có bằng chứng cần thay key.

**Các quyết định policy có default đề xuất để không chặn việc lập Plan:** Resend SMTP; Remember Me unchecked, 24h session/7d remembered; tài khoản cũ grandfathered bằng legacyAuthAllowed, không bắt verification ngay; Google signup mới chỉ Learner; logout revoke mọi refresh session như source hiện tại; JWT access có residual ≤15 phút. Nếu PO muốn thay provider, cưỡng chế xác minh lại toàn bộ user cũ, Google signup Creator hoặc revoke access tức thì mọi API, đó là thay scope/policy cần phản ánh vào task tương ứng trước khi implement phần phụ thuộc, không tự áp đặt hoặc lén mở rộng.

**Có thể Agent tự tạo/cấu hình khi triển khai:** AUTH_OTP_SECRET development-only; OTP/ticket/reset token theo CSPRNG; URL/port/mode local; bounded scenario accounts và test fixtures; không tự tạo real API key, không thay real JWT/OAuth/internal secrets.

**Disposition cuối audit:** Implementation-ready cho các task A–G với các default/policy trên. SMTP credentials hiện chưa sẵn sàng; Google real callback và inbox E2E chưa được chứng minh. Phiên này chỉ thêm tài liệu này, chưa sửa source/ENV/DB và chưa gửi email thật.

---

## 11. Current master baseline — 2026-10-29

### 11.1 Evidence, scope và mức độ tin cậy

Lượt này chỉ đọc source, migration, tests và tài liệu; nghiên cứu nguồn chính thức; chỉ sửa chính tài liệu này. Không chạy ứng dụng, gửi email, đăng nhập, chạy suite tạo fixture, truy vấn DB mới, thay ENV/runtime hoặc migration. Các số liệu DB và runtime bên dưới là **historical evidence** của cuộc điều tra 28/10, không phải snapshot mới 29/10. Chưa có fresh browser visual/accessibility acceptance. Source hiện tại vẫn có hai conditional `update()` gây lỗi. Không in hoặc sao chép credentials, token, OTP, email cá nhân vào báo cáo mới.

| Evidence | Kết luận có thể dùng | Không suy rộng |
|---|---|---|
| Checkpoint 27/10 ở đầu plan | A–G được báo cáo hoàn thành; Auth 172, Web 456, Notification 60 tests; 8 E2E PASS; SMTP accepted với test identities | Không chạy lại trong lượt này; không chứng minh inbox receipt, Google repeat-login hoặc toàn bộ ASVS |
| Source Auth/Web/Notification/Kong đọc ngày 29/10 | Capability inventory dưới đây; đường gọi/ownership và gaps có thể kiểm tra | Source tồn tại không phải runtime PASS |
| `logs/agent1-eligibility-runtime.log:1527–1540`, `1569–1582` | 28/10 00:26:57 và 00:27:53 UTC+7: `tx.user.update()` tại `auth.service.ts:898` không tìm thấy record; Web về `callback_failed` | Log không chứa đủ dữ liệu để kết luận mỗi failure thuộc ai |
| `logs/agent1-final-runtime.log:4160–4177` | 27/10 23:30:56–57 UTC+7: callback hoàn tất, exchange, token issuance và session cache | Không chứng minh login lần hai hoặc từng tài khoản bị báo lỗi |
| READ-ONLY DB audit 28/10 trong phiên điều tra trước | 4 Google identities, đều ACTIVE/email lưu trữ khớp; 3 verified, 1 chưa verified, cả 4 chưa có password metadata; predicate `id AND email_verified_at IS NULL` khớp 0 cho 3 verified; hai LOGIN states/0 handoff trong cửa sổ lỗi | Snapshot đã thay đổi được theo thời gian; không phải số liệu production; pg timestamp đã đối chiếu explicit UTC |

Đường dẫn source dưới đây tính từ root. Không tạo evidence/plan thứ hai. Những thông tin UNKNOWN phải được xác minh bằng checkpoint cập nhật tại đây khi implementation được authorize.

### 11.2 Kiến trúc, identity và nghiệp vụ hiện hành

- Next.js Server Actions/BFF → Kong → NestJS Auth → Auth PostgreSQL/Redis. Google authorization là top-level navigation qua Kong; callback provider vào Auth, Web callback exchange ở server. Notification Service gửi email qua internal scoped endpoint, không sở hữu identity. Không service nào đọc database Auth thay Auth owner.
- Một `User.id` sở hữu profile, My Roadmap, purchases, enrollments và quyền Creator; thêm phương thức login chỉ thêm identity/password của cùng user. `sourceType` không xác định khả năng đăng nhập; dùng `passwordSetAt` và identity record. Giữ `CreatorCredential` độc lập, role/ID không đổi khi link hoặc recovery. Google signup hiện tạo LEARNER; Creator đăng ký riêng theo Master Plan, không tự nâng role.
- Email/password registration → pending challenge → OTP hợp lệ → tạo user/session một lần. Login đúng password vào trực tiếp; không OTP mỗi lần. Legacy exemption không bị xóa hoặc đánh dấu verified giả. Forgot/setup dùng email link single-use; change dùng current password. Google đã chứng minh verified email không cần OTP NexEdu.
- Google identity lookup theo `(provider, providerSubject)`; unique `(provider, userId)` giữ một Google identity/user hiện tại. Trùng email chưa link → đăng nhập bằng phương thức hiện hữu hoặc recovery qua email trước, rồi recent reauth + explicit link tại Security. Không merge hai user, không đổi subject owner. Account lịch sử mất identity/không có password: UNKNOWN theo từng case, không backfill dựa riêng `sourceType`/email.
- `authVersion` + user lock bảo vệ issuance/proof sau reset/logout. Access JWT tối đa 15 phút; refresh absolute 24h/7d. Không có per-session authority hoặc instant revocation toàn hệ thống. Redis `session:<userId>` là cache, không phải danh sách thiết bị.

### 11.3 Capability inventory hiện tại — không xây lại A–G

| Capability | Trạng thái ngày 29/10 và evidence source | Delta |
|---|---|---|
| Registration + OTP + resend | **ĐÃ TRIỂN KHAI**: `auth/email-verification.service.ts`; HMAC OTP bound purpose/challenge/version, random 6 digits, TTL 10m, 5 attempts, resend 60s, age cap 30m, row lock/CAS | Giữ; kiểm regression, không model OTP mới |
| Password login | **ĐÃ TRIỂN KHAI**: `AuthService.login`; dummy bcrypt cho unknown user, ACTIVE/Admin checks, lock, direct session; E2E legacy checkpoint | Không thêm OTP login |
| Email uniqueness | **ĐÃ TRIỂN KHAI**: migration `20261027130000_authentication_lifecycle/migration.sql:103`, unique `lower(btrim(email))`; normalized lookup | Không tạo lại index hoặc merge duplicate |
| Password setup/change/reset | **ĐÃ TRIỂN KHAI**: Auth service, `session-security.ts`; random reset 32 bytes/SHA-256/15m, atomic consume; shared password update/revoke proof, authVersion và audit | Blocklist/Unicode policy delta WP02 |
| Password hashing | **ĐÃ TRIỂN KHAI, CÓ GIỚI HẠN**: bcryptjs cost 10; new passwords ≥15 JS code units, ≤72 UTF-8 bytes; legacy login không ép policy mới | Không truncate; benchmark/hashing migration chưa cần cho OAuth fix |
| Google validation/handoff | **ĐÃ TRIỂN KHAI + LỖI THỰC TẾ P1**: `google-oauth.ts`, `AuthService.completeGoogleCallback`, controller, Web callback | WP01; giữ ADR-011 |
| Explicit LINK/REAUTH | **ĐÃ TRIỂN KHAI + LỖI SOURCE**: recent proof 5m, user/version/sessionRevision binding, conflict guards; LINK update dòng 1056 | WP01; không tự link theo email |
| Cookie/Remember Me/restore | **ĐÃ TRIỂN KHAI**: `lib/auth/server-session.ts`, Google cookie helper, actions/BFF; host-only, HttpOnly, Lax, production Secure; server projection thay token trong Redux | Giữ deadlines/coalescing; current session marker không phải device ID |
| Refresh rotation/reuse | **MỘT PHẦN**: DB delete/create under lock; Redis rotated-hash marker; replay/race trả 409, fail-closed khi Redis unavailable | Không có durable family và family revoke khi confirmed reuse; WP04 |
| Logout | **ĐÃ TRIỂN KHAI theo contract cũ**: xóa mọi refresh/proof, tăng authVersion; Web clear cookies, báo serverRevoked | Per-session revoke CHƯA CÓ; residual access không phải regression mới |
| Rate limiting/enumeration | **ĐÃ TRIỂN KHAI, CHƯA QUALIFY LOAD**: `auth-rate-limit.ts`: atomic reserve 10/15m, email action 3/15m +20/day, HMAC keys, Redis fail-closed; Kong 100/min | Generic register/forgot và dummy bcrypt giữ nguyên; distributed spraying/BFF client-IP và lockout DoS cần kiểm chứng, không claim đã exploitable |
| CSRF/authorization | **ĐÃ CÓ CONTROLS**: BFF same-origin checks, Lax cookie, protected Gateway identity + CurrentAccountGuard, internal scopes | Missing Origin được Auth cho qua để nhận server calls; phải kiểm BFF/cross-site negative cases, không coi CORS là CSRF control |
| Login history/security audit | **MỘT PHẦN**: `AuditLog`, password change/reset/email verification có audit; login/refresh/logout logger và `lastLoginAt` | Chưa có user-owned history API/UI hoặc durable login/link events đầy đủ; WP03/06 |
| Active sessions/devices | **CHƯA CÓ**: `RefreshToken` không có stable session/family/device ID; Security panel chỉ mô tả logout-all | WP04/06; không render mỗi rotated token như thiết bị |
| Security notifications | **MỘT PHẦN HẠ TẦNG, CHƯA CÓ AUTH EVENTS**: Auth notification outbox + Notification `/internal/notifications` có IN_APP; verification/reset mail đã có | Không thấy enqueue sau password change/link; email hướng dẫn không phải post-change alert; WP05 |
| Privacy/retention | **MỘT PHẦN**: hash proofs; shared logging bỏ query; cleanup 03:00 xóa refresh expired, proofs hết hạn >24h | Audit/login-history/session metadata retention và alert payload cần policy; WP03–05 |
| Auth UI | **ĐÃ TRIỂN KHAI**: AuthPageLayout, Login/Register/EmailVerificationForm, Forgot/Reset, SecurityPanel; auth toast aria-live, backdrop reduced motion | Không redesign lại; sessions/history/alerts UX WP06, fresh mobile/a11y UNKNOWN |

## 12. Standards crosswalk và security findings

Đối chiếu **OWASP ASVS 5.0.0**, Authentication/Session/Forgot Password Cheat Sheets và **NIST SP 800-63B-4**; đây là gap analysis, không certification, không claim ASVS L2/AAL2. Admin cũng chưa có MFA; Google OAuth không mặc nhiên chứng minh MFA. Policy NexEdu và hạn chế legacy phải được nêu rõ thay vì tuyên bố “đạt mọi chuẩn”.

| Nhóm chuẩn | Hiện tại / gap | Disposition |
|---|---|---|
| ASVS V6.1/V6.3, OWASP Authentication: paths, abuse, safe errors | Các đường Auth có guards/limits; policy tập trung tại §11.2; chưa có source-IP assurance/load evidence | Giữ controls A–G; negative acceptance + WP03 telemetry; không thêm CAPTCHA mặc định |
| ASVS 6.2.4, 6.2.11–12; NIST §3.1.1 | Không thấy common/compromised/context password blocklist tại các password setters | **P1 Core**, WP02; không gọi external API bằng password |
| NIST §3.1.1 | JS `.min(15)` đếm UTF-16 khác Unicode code points; bcrypt 72-byte limit hạn chế passphrase Unicode | WP02 sửa count cho new writes; giữ byte guard, documented deviation; không claim full Unicode/length alignment |
| OWASP Forgot Password | Generic response, random proof/hash, TTL/single-use, revoke/proof invalidation đã có | Regression only; SMTP accepted ≠ inbox read; no auto-login after reset |
| ASVS V7.1/V7.3/V7.4 | Absolute deadlines có; chưa có idle policy/session inventory; access residual sau revoke | WP04 và PO decision; không gọi xóa refresh là immediate access logout |
| ASVS 7.5.1–2 | Reauth cho linking/change đã có; chưa có view/revoke sessions | WP04/06; không tái tạo reauth framework |
| ASVS V16.1–3, OWASP Authentication logging | Audit/password events một phần; thiếu durable login/link outcomes, privacy/retention contract | WP03 |
| OWASP Session Management | Cookie/rotation có; chưa có stable family/reuse containment hoặc session management UI | WP04/06 |
| OWASP Authentication sensitive operations; NIST §4 notifications | Hạ tầng notifications có; thiếu post-change alerts | WP05; deterministic alerts trước advanced anomaly detection |

NIST: password đơn yếu tố tối thiểu 15 ký tự; khuyến nghị cho phép tối đa ít nhất 64; Unicode đếm theo code point, có blocklist, không bắt composition/đổi định kỳ. Email verification/recovery codes không phải email OTP login/MFA. Giữ OTP đăng ký, không thêm OTP mỗi login. NexEdu chưa đặt mục tiêu NIST AAL. Bcrypt hiện giữ an toàn bằng giới hạn byte rõ ràng; đổi thuật toán/hash format chỉ sau quyết định riêng và benchmark.

Nguồn chính thức đã đọc ngày 29/10/2026:

- [ASVS 5.0.0 V6 Authentication](https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0/5.0/en/0x15-V6-Authentication.md), [V7 Session Management](https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0/5.0/en/0x16-V7-Session-Management.md), [V16 Security Logging](https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md).
- [OWASP Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [Forgot Password](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).
- [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html), [Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md).

### 12.1 Confirmed OAuth P1 — cần sửa trước các mở rộng

`auth.service.ts:898` gọi `tx.user.update({ where: { id, emailVerifiedAt: null }, ... })` dù user đã verified. New Google user tạo verified timestamp ngay và bỏ qua nhánh này lần đầu; repeat login vào existing identity và update không match → exception → controller catch → `callback_failed`. Legacy chưa verified có thể login một lần rồi gặp lỗi. [Prisma v6 update semantics](https://docs.prisma.io/docs/orm/v6/reference/prisma-client-reference) mô tả lỗi P2025 khi record không tồn tại; log thực tế ghi record-not-found, không cần suy mã error từ console browser.

Cùng mẫu ở LINK exchange dòng 1056 có thể rollback link khi target đã verified. LOGIN có runtime evidence; LINK mới source evidence. `git blame` gắn cả thay đổi cần điều tra với authentication enhancement; dòng LOGIN được thêm ở `5d604763` ngày 27/10. Không mở lại toàn bộ acceptance A–G vì regression hẹp này.

Ảnh hưởng: chặn tạo session mới, đặc biệt Google-only; không thấy path lỗi xóa user/identity hoặc ghi Learning/Course DB. Không bằng chứng data loss/takeover. Không chứng minh mọi tài khoản cũ cùng nguyên nhân. `ERR_BLOCKED_BY_CLIENT`: URL/initiator UNKNOWN; Chromium chỉ nói client chặn request, không xác định telemetry/extension cụ thể. Hai lỗi server trên độc lập với giả thuyết telemetry. Cần Preserve Network của lần lỗi để phân loại, không đổi config hay tắt validation để thử.

## 13. Kiến trúc đích tối thiểu và compatibility

Giữ toàn bộ boundary §11.2, ApiResponse<T>, các helper cookie/proof/lock/notification hiện có. P1 OAuth không cần migration/dependency/UI redesign. Các mở rộng chỉ thêm vào Auth owner và Security panel, không Auth dashboard, microservice, external identity platform hay Kafka topic mới.

**Session model chỉ cần khi triển khai WP04:** một `AuthSession` ổn định/user login, không một record/device thật. Đề xuất Auth migration additive: session `id,userId,method,persistence,createdAt,lastSeenAt,expiresAt,revokedAt`; device label từ UA đã giới hạn, không fingerprint/geolocation. `RefreshToken.sessionId` nullable FK và `consumedAt` nullable để giữ hashed predecessor đến absolute expiry; thay delete-on-rotate bằng CAS consume/create trong cùng user lock. JWT mới có signed `sid`; currentSessionId do Auth projection trả, không tin browser tự khai. Không lưu raw token vào session/history/audit.

Legacy refresh chưa có sid: trên refresh hợp lệ, gán session mới theo từng lineage hiện có; hiển thị “Phiên cũ — thiết bị không xác định”, không đoán grouping lịch sử hoặc revoke hàng loạt. Token cũ vẫn được validate theo contract cũ trong bounded window tối đa remaining lifetime; không thêm mandatory sid trước khi Web/Auth cùng tương thích. Khi rollback code, consumed predecessors phải tiếp tục bị reject; không rollback về delete-only implementation có thể chấp nhận consumed rows. Không drop schema/data. Không làm việc này trong WP01.

**Revocation contract:** refresh bị revoke ngay tại Auth; access JWT có thể còn dùng đến ≤15m ở các owners chưa enforce sid. Auth security commands kiểm current session/proof. Instant revoke cho mọi API là decision riêng về Gateway/owner enforcement, failure/cache SLA và cross-service verification; không giải quyết bằng claim sid/authVersion đơn thuần. Nếu PO không chấp nhận residual thì WP04 chưa được nghiệm thu với contract này, cần thiết kế enforcement trong chính plan trước implementation.

## 14. Implementation delta roadmap (NOT IMPLEMENTED)

Thứ tự: **WP01 → WP02 → WP03 → WP04 → WP05 → WP06 → WP07**. WP03 có thể làm sau WP01 không chờ WP02, nhưng không cần delegation trong lượt plan này. Mỗi behavioral change: mở rộng test có owner → RED đúng lỗi → sửa tối thiểu → GREEN → runtime theo scope được authorize → review. Không commit/push/deploy tự động. Không rerun A–G hoặc thêm suite cho mỗi component.

### WP01 — P1 Critical: OAuth verification update idempotent

- **Hiện tại/vấn đề:** implemented LOGIN/LINK, regression §12.1; hai caller của conditional update đã tìm đủ.
- **Sửa:** đổi đúng hai conditional `tx.user.update` thành `updateMany`; giữ `id + emailVerifiedAt:null`, email verified/match checks; zero rows vì verified là no-op, không overwrite timestamp. Không catch-all P2025, không bỏ ownership/status/allowlist/version checks.
- **Files:** `services/auth-service/src/auth/auth.service.ts`; `test/auth/google-auth.service.test.ts`; `tests/e2e/authentication-lifecycle.spec.ts` nếu mở rộng được fixture journey. Giữ public signatures `completeGoogleCallback`, `exchangeGoogleHandoff`. No API/schema/config changes.
- **RED/GREEN:** mock phải mô phỏng predicate hoặc integration với DB fixture; existing verified login hiện fail, sau fix handoff thành công; unverified cập nhật một lần; second/third login cùng user; LINK verified/repeated same-owner không exception; mismatch email không verify nhầm. Giữ conflict/inactive/replay tests. Đừng coi mock `update: vi.fn()` luôn resolve là reproduction.
- **Dependency/risk:** source/runtime đúng version; Google test account chỉ cho provider phase. Zero-row không che lỗi DB thật; downstream current-user recheck vẫn giữ. Compatibility toàn bộ IDs, role, hash, purchases/learning giữ nguyên.
- **Acceptance:** §16 OAuth/link cases; no duplicate identity/user, no P2025 tại hai điểm; new Google account login lại thành công. Không cần PO quyết định merge/config.

### WP02 — P1 Core: password policy còn thiếu

- **Hiện tại:** min15/byte cap/bcrypt/current-password checks đã có. Thiếu common/compromised blocklist và code-point length nhất quán.
- **Sửa:** dùng một owner password policy cho new registration, setup/reset/change và Admin reset; offline blocklist có nguồn/license/version rõ, tập common/compromised dài phù hợp policy và whole-password context entries. Không gọi provider bằng raw password; không composition/forced periodic rotation. Giữ legacy verification nguyên dạng, không normalize/truncate password cũ. Code-point length cho password mới, giữ 72-byte bcrypt guard; thông báo byte/character bằng tiếng Việt rõ ràng. Nếu chọn NFC cho new writes phải versioned và có migration strategy; mặc định chưa thêm normalization.
- **Files/API/DB:** reuse `auth.service.ts`, `email-verification.service.ts`, `admin/admin.service.ts`, Web `lib/schemas/auth.schema.ts` và password help; một helper/owned data asset dưới Auth chỉ vì có nhiều setters; không endpoint/migration/dependency mới. Web validation không thay owner enforcement. List asset không chứa dữ liệu người dùng.
- **Dependency/risk:** PO chấp nhận byte-cap deviation; không bump cost hoặc đổi hash format tùy tiện. Benchmark cost10 trên deployment target rồi mới đề xuất change nếu có evidence.
- **Acceptance:** RED/GREEN common long password bị chặn ở mọi setter; 14/15 code-point, emoji, spaces, leading/trailing spaces, 72/73 UTF-8 bytes đúng; rejected request không đổi credentials/revoke sessions; legacy password vẫn login được, paste/password managers hoạt động.

### WP03 — P1 Core: audit, diagnostics và privacy contract

- **Hiện tại:** `AuditLog` + password/email events và logger có; login/link/revoke/failure history còn thiếu. Không dựng logging service mới.
- **Sửa/files:** reuse `src/lib/audit.ts`, Auth service/controller, email-verification, session-security, cleanup và existing tests. Durable audit cho successful login (credentials/OTP-created/Google), link, password setup/change/reset, logout/revocation; sanitized stage/reason/traceId cho OAuth failure. Failed unknown-account attempts vào bounded structured logger với HMAC account key, không gắn vào history của một user chưa chứng minh; aggregate throttling, không tạo notification cho từng guess.
- **Contract:** eventId/action, actor/resource user, outcome/method, UTC timestamp, traceId, optional session ID sau WP04; payload allowlist, không request body/query/secret/raw UA/raw IP. `actorRole` lấy owner user thực; sửa attribution `USER_EMAIL_VERIFIED` đang literal LEARNER cho existing-account verification, không đổi lịch sử cũ. Không cho client ghi history hoặc actorId.
- **Retention proposal, PO duyệt:** user-visible Auth events 90 ngày; pseudonymous failure diagnostic 30 ngày; chỉ cleanup action allowlist mới sau retention, không xóa generic governance/audit/history cũ. Proof cleanup hiện có giữ nguyên. Không export log provider chứa token. Mask/truncate labels; account-bound history chỉ hiển thị own successful events, không biến guessed-email attempts thành account enumeration.
- **Risk/acceptance:** audit security mutation trong cùng DB transaction; rollback event cùng command, không duplicate retry; existing successful login phải có durable record hoặc fail before issuing refresh. Rate/DB failure vẫn fail-safe, lỗi public generic. Tests audit redaction, real Creator/Admin attribution, bounded retention không đụng evidence cũ. No migration required cho audit schema hiện có.

### WP04 — P1 Core foundation → P2 capability: session lineage/revoke

- **Hiện tại:** rotation hoạt động nhưng mọi known predecessor replay trả409; không xác định family bị đánh cắp. Không có login-device inventory. Đây là hardening/feature gap, chưa có runtime exploit evidence.
- **Sửa/files:** Auth `prisma/schema.prisma` + một migration additive theo §13; `auth.service.ts`, JWT/session-security/cleanup, controller; shared `packages/types/src/authentication.ts`; Web server-session/callback/actions + existing tests. Reuse user lock; không custom session framework. Gắn session cho password login, OTP registration, Google handoff và refresh; same sid qua rotation.
- **Reuse policy đề xuất:** predecessor consumed ≤10s trả409 transient để coalescing phục hồi, không cấp token mới và không revoke winner; replay sau grace với cryptographically valid predecessor và live lineage → revoke đúng family, audit + alert. Giữ predecessor hash đến expiry để detect; family expiry không trượt. Test Redis/DB disagree/transaction rollback, multi-tab và multi-replica; không chỉ check Redis marker. Grace là tradeoff cần PO duyệt, không có cách nhận diện thief tuyệt đối từ replay.
- **API qua Kong/BFF:** `GET /auth/sessions?cursor&limit` → `{items:[{id,method,deviceLabel,createdAt,lastSeenAt,expiresAt,isCurrent}],nextCursor}`; max limit50. `POST /auth/sessions/:id/revoke {reauthTicket}`; `POST /auth/sessions/revoke-all {reauthTicket}` → `{revoked:true,accessResidualSeconds:900}`. Require current account + same-origin BFF + recent proof5m bound session; CAS consume reauth ticket trong transaction. Cross-user IDs trả generic404, không đổi owner. Existing `/auth/logout` giữ logout-all contract; không tự đổi nút hiện tại thành logout-current.
- **Compatibility/risk:** §13 mandatory; `lastSeenAt` throttle ≤1 write/5m, không write mỗi page asset; retention session/consumed hashes tới absolute expiry, metadata tối đa30 ngày sau expiry/revoke theo PO policy. No physical-device claim. `sid` không tự revoke access ở services khác. Không tính raw refresh hash/token là public session ID.
- **Acceptance:** hai browser sessions A/B cùng user; rotate A giữ id; revoke B không giết refresh A; revoke current clear local cookies; all revoke + reset/logout invalidate families; race refresh/revoke một thứ tự hợp lệ; old refresh adopt không mất user data; pending OAuth/proofs không hồi sinh phiên bị thu hồi; legacy token compatibility window có end condition.

### WP05 — P2: security notifications sau thay đổi

- **Hiện tại:** outbox và Notification IN_APP có; OTP/reset instruction mail không phải security alert. Không có auth change enqueue.
- **Sửa:** enqueue `PASSWORD_CHANGED`, `PASSWORD_SET`, `PASSWORD_RESET`, `GOOGLE_LINKED`, confirmed `REFRESH_REUSE` trong Auth mutation transaction, eventId ổn định theo command/audit ID. Reuse `enqueueAuthNotificationIntent`/worker; không thêm Kafka/worker riêng. `SYSTEM` notification type dùng metadata event subtype nếu enum hiện hữu đủ, không migrate chỉ để đổi nhãn.
- **Files/API:** Auth `notification-outbox/notification-outbox.ts`, auth/session-security/service; Notification `notification/notification.controller.ts`, `lib/mailer.ts` và existing outbox/mailer tests. Existing `/internal/notifications` chỉ ghi IN_APP; không giả vờ đã gửi email. Mở rộng scoped internal contract cho allowlisted auth alert, fixed server template, trusted recipient address từ Auth; Notification chỉ nhận delivery snapshot, không đọc Auth DB. BFF không được chọn email/template/body tùy ý.
- **Delivery semantics:** IN_APP idempotent bằng eventId; email receipt state phải tách IN_APP receipt trong existing Notification delivery model nếu tái sử dụng được sau schema inspection. SMTP timeout là UNCERTAIN, không claim exactly-once hoặc tự gửi vô hạn; bounded retry/operator disposition, không rollback password/link đã commit khi mail outage. Nếu schema hiện hữu không chứa channel receipt/retry, cập nhật thiết kế additive trong chính WP này trước code, không thêm migration suy đoán.
- **Dependency/privacy:** WP03 event IDs, WP04 cho reuse event; password/link alerts độc lập family rollout. Email post-change gửi account email, không Google claim email khác; unverified legacy recipient không chứa profile/private data. No OTP/token/IP chi tiết trong alert. Reuse retention/cleanup owner và 90 ngày history proposal; không chạm evidence cũ.
- **Acceptance:** một committed change → một in-app alert; rollback không alert; replay không nhân bản; provider outage/retry không đổi command outcome; nhận email template thật qua bounded development mailbox tách biệt SMTP acceptance/inbox proof. Không thông báo mỗi login trước khi chứng minh giá trị; không “thiết bị lạ” chỉ từ UA.

### WP06 — P2: Profile → Bảo mật, lịch sử và phiên

- **Hiện tại:** Email/Password/Google cards có đủ actions cơ bản; sessions card chỉ mô tả. Giữ AuthPageLayout/Login/Register/OTP/Recovery, light blue-glass tokens và auth toast.
- **Source/API:** `apps/web-client/src/app/(account)/profile/panels/SecurityPanel.tsx`, `app/actions/auth.ts`, shared authentication types, Auth controller/service; `GET /auth/security/history?cursor&limit` own audit projection `{items:[{id,action,method,outcome,occurredAt,deviceLabel?}],nextCursor}`, max50, no raw payload/PII/tokens. Reuse existing Button, ConfirmDialog, status/empty/loading. Nếu SecurityPanel quá lớn, chỉ tách session/history section có ownership rõ dưới cùng profile/panels, không framework mới.
- **UX:** “Phương thức đăng nhập” giữ trạng thái email/password/Google; “Phiên đang hoạt động” danh sách đơn giản current badge, thời gian, trình duyệt suy ra (không khẳng định thiết bị vật lý); “Hoạt động bảo mật” paginated events. Confirm revoke, reauth rồi submit một lần, focus restore; residual ≤15m được nói rõ. Phân biệt “Đã thu hồi” với lỗi không kết nối; không success toast nếu serverRevoked=false. Không Auth dashboard, không đưa settings vào dashboard học tập.
- **Recovery UX:** cùng-email chưa link dẫn password login hoặc forgot, sau đó Security explicit link; Google-only setup bằng email proof, không yêu cầu current password giả. OTP hết hạn phải hướng dẫn bắt đầu yêu cầu mới: source resend từ chối challenge expired, nên không hứa “gửi lại” proof đã hết hạn. Preserve returnTo/name/email, không lưu password. Không claim lỗi logo/mobile lịch sử còn tồn tại khi chưa tái hiện.
- **Dependency/risk:** WP03 cho history, WP04 cho session actions, WP05 cho alerts; không hiển thị fake rows khi API chưa có. sanitize/limit device labels; Auth owner determines role, status, current session; cache private no-store, same-origin mutations.
- **Acceptance:** keyboard/paste/password managers, inline errors tồn tại sau toast, pending prevents duplicate, focus/dialog Escape/restore; 320/390/768/1280px, zoom200%, reduced motion, contrast glass; loading/empty/error/expired/session-switch. No foreign-user data sau account switch; không claim visual PASS từ source.

### WP07 — Cross-system qualification, không thêm feature

- **Dependency:** WP01–06 trong scope PO duyệt; mở rộng existing Auth/Web/Notification tests, `tests/e2e/authentication-lifecycle.spec.ts`, profile restore/return-intent và gateway architecture tests, không browser runner/DB riêng.
- **Verify:** narrow tests → owner build/shared contracts → selected E2E normal Web/Kong/Auth/DB/Redis → provider integration → independent technical review khi execution workflow yêu cầu. Không yêu cầu PO đóng vai learner để đạt technical acceptance.
- **Risk/compatibility:** read-only preflight normalized email uniqueness, legacy metadata/families, actual roles; no reset/reseed/hard-delete historical user. Bounded fixtures được authorize riêng; cleanup scoped fixtures/artifacts, giữ historical evidence. Không gọi provider nếu chưa authorize/config chưa được kiểm.
- **Deliverable:** cập nhật evidence/disposition của từng WP tại plan này: technical PASS/FAIL/UNKNOWN, provider ACCEPTED/INBOX CONFIRMED/UNKNOWN, PO UAT PENDING/PASS. Không đóng phase/deploy chỉ vì tests PASS.

## 15. PO decisions trước implementation

| Quyết định | Default khuyến nghị / hệ quả |
|---|---|
| Authorize delta scope | WP01 trước; WP02/03 core; WP04–06 cần approve additive session schema + UX/notification contracts. Lượt này chỉ plan |
| Access revocation | Giữ residual≤15m được công bố; nếu cần instant across owners, phải bổ sung enforcement design/test trước code; không claim ASVS7.4.1 đầy đủ khi còn residual |
| Session policy theo role | Giữ 24h/7d hiện tại cho compatibility; đề xuất Admin không Remember Me và idle30m ở Auth security actions, cần PO duyệt và ghi rõ chưa là global idle enforcement. Learner/Creator không áp deadline ngắn tùy tiện; không auto-kick phiên cũ bằng concurrent cap chưa có evidence |
| Refresh reuse | Approve10s grace + family-only revoke sau grace; quyết định tradeoff race vs compromise; không đổi thành global revoke tự động |
| Retention/privacy | Approve history90d, failure logs30d, session metadata30d sau termination; không raw IP/fingerprint; audit/governance cũ ngoài cleanup |
| Password policy | Approve offline list provenance/updates, Unicode code-point fix với byte-cap deviation; hash migration/breach API chưa authorize |
| Alert channels | IN_APP + email cho changes/reuse, không generic “new device” alerts; email UNCERTAIN disposition và scope provider test |
| Human/product validation | PO Manual UAT optional và tách technical; không bắt PO tuyển participant hoặc thao tác thay Agent. PENDING không chặn independent technical tasks |

Không hỏi lại SMTP/OAuth secrets theo kết luận audit ban đầu: checkpoint27/10 đã có SMTP acceptance, source có Google capability. Khi integration được authorize, tự kiểm effective config SET/EMPTY và readiness trước; chỉ hỏi giá trị thực sự thiếu, không đổi real secrets. Google UAT account cần chọn an toàn, không auto-link real user để tạo evidence.

**DEFERRED:** MFA/TOTP, passkeys, adaptive risk/geo/IP reputation, device fingerprint, SIEM mới, self-service email-change/account deletion, social providers mới, unlink Google/replacement identity và account merge. MFA deferred là risk đặc biệt Admin và giới hạn assurance, không capability đã đạt. Không thêm dependency/hash migration hoặc durable OTP mail queue nếu chưa có delivery SLA/evidence cần; process-local dispatch/resend giới hạn đã được ghi nhận. Idle/global instant enforcement không âm thầm coi hoàn thành khi deferred.

## 16. Acceptance checklist thống nhất

Các checkbox sau là acceptance **delta tương lai**, không thay checkbox/checkpoint A–G lịch sử. Mọi case ghi evidence method, date, fixture/provider, expected/actual và cleanup tại WP tương ứng.

| Nhóm | Checklist technical/E2E |
|---|---|
| Registration/OTP | Chưa OTP không user/session; leading zero; wrong/expired/old-version/5 attempts/replay/concurrent verify; resend cooldown và max-age; existing email generic; Creator role không tự credential; pending tamper bị chặn; OTP expiry recovery bắt đầu mới |
| Login/password | Credentials đúng vào trực tiếp không OTP; sai/unknown/inactive generic; Admin allowlist; legacy login nguyên dạng; blocklist mọi setter; Unicode/byte boundary; no raw bearer in Redux/action result |
| Recovery/setup/change | Eligible/unknown response shape; mailbox proof; token15m once; double submit/race; Google-only setup → cùng ID login bằng cả hai; current password sai; reset revoke proof/families; không auto-login; inactive target không đổi |
| Google new/old | New signup không OTP, một ID/identity; login lần2/3 cùng ID; existing verified/unverified; email mismatch không xác minh email khác; no duplicate enrollment/profile/My Roadmap/payment owner |
| Linking | Same-email chưa link không auto-merge; password/recovery rồi reauth5m explicit link; verified target + repeated same owner no-op metadata; subject owned elsewhere conflict; preserve ID/role/credential/data |
| Callback/security | State/PKCE cookie thiếu/sai/hết hạn/replay; nonce/signature/iss/aud/azp/iat/exp/email_verified invalid; handoff TTL2m/concurrent consume; malicious returnTo; no tokens query/log/referrer/cache; provider cancel/network recovery |
| Session continuity | Reload target giữ login; refresh giữ deadline/persistence/sid; concurrent tabs không false logout; transient503/409 không clear winner; no automatic replay mutation; cookie host-only/HttpOnly/Lax/HTTPS Secure; logout owner failure được trình bày đúng |
| Sessions/reuse | A/B isolated; current/other/all revoke đúng; foreign ID404; expired proof/session switch; logout/reset giữa OAuth start/consume; short grace409, late confirmed replay revoke đúng family; legacy adopt; refresh/revoke/rollback races; no family resurrection |
| Abuse/authorization | Redis down fail-closed sensitive commands; distributed guesses/resend budget; unknown email cũng limit; forged identity headers/refresh-as-access/internal caller/scope denied; BFF cross-origin/missing Origin; XFF spoof không trở thành trusted IP |
| Audit/alerts/privacy | Auth events durable và attributed đúng role; no raw secrets/headers/body/IP; cross-user history/session blocked; pagination bounded; UTC; cleanup allowlist bảo toàn history cũ; failed transaction không alert; duplicate/outage/UNCERTAIN SMTP rõ ràng |
| UI | Login/Register/OTP/Forgot/Reset/Link/Security cùng identity; inline errors/focus/labels/aria-live, password reveal/paste/autofill, expired/retry; mobile320/390, tablet768, desktop1280, zoom200%, reduced motion; no separate dashboard |
| Role/data safety | Learner/Creator/Admin và legacy STUDENT; banned/suspended no new session/link; Admin rejected outside allowlist; same profile/purchases/enrollments/roadmaps/CreatorCredential before/after; không direct cross-service DB access |

## 17. Evidence gates, commands và UNKNOWN register

**Technical acceptance:** actual owner/database/Redis + Web/Kong negative/positive fixtures, focused tests/build/review. Test mock chứng minh contract riêng, không chứng minh callback Google hay inbox. Tests tạo dữ liệu chỉ chạy sau authorize implementation; seed/reset không được suy từ lệnh test.

**Provider integration:** Google authorization→canonical callback→JWKS→handoff→Web cookie và repeat login với bounded provider account; SMTP accepted khác inbox confirmed. Không lấy synthetic signed claims/mocked verify làm provider PASS. Capture Network Preserve log có redaction, correlate stage/trace/time; đừng lưu codes/tokens vào report.

**PO Manual UAT:** dễ hiểu recovery/link, đọc được history/session/alert, xác nhận revoke có rõ giới hạn. **PO UAT PENDING**, không technical blocker và không human learning effectiveness evidence.

Lệnh chọn lọc khi được authorize (chưa chạy ngày29/10):

```text
pnpm --filter @lms/auth-service test
pnpm --filter @lms/auth-service build
pnpm --filter @lms/notification-service test
pnpm --filter @lms/notification-service build
pnpm --filter web-client test
pnpm --filter web-client build
pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/authentication-lifecycle.spec.ts tests/e2e/profile-auth-restore.spec.ts tests/e2e/profile-return-intent.spec.ts
```

Chạy focused file trước full owner suite; chỉ Notification khi WP05 hoặc shared contract liên quan. Đọc global setup trước E2E, reuse stable dev identities, không chạy reset seed. Không migration/build trong lượt plan-only. Mỗi schema change tương lai cần validate, additive review/backup strategy, migration status rồi mới apply trong development được authorize.

| UNKNOWN | Bước đóng khoảng trống |
|---|---|
| Danh tính người dùng và mọi lần OAuth được báo lỗi | Correlate sanitized callback logs/consented attempt; không đoán từ email cohort |
| URL/initiator `ERR_BLOCKED_BY_CLIENT` | Preserve Network lần lỗi; classify Auth navigation vs telemetry; browser hiện có không chứa capture đó |
| Fresh Google repeat-login/inbox acceptance | WP01/WP07 provider run; không login real account trong plan |
| Fresh UI/a11y/responsive | WP06/WP07 MCP khi được authorize; source-only findings không thay measurement |
| Production config/TLS/ports/JWT TTL/effective limiter multi-replica | Deployment read-only review riêng; dev/source không chứng minh production |
| Trusted client-IP và real spraying/lockout behavior | Trace proxy headers trust chain và bounded load/security scenario, không trust arbitrary XFF |
| SMTP alert retry receipt schema reuse | WP05 inspect existing Notification channel/receipt/transport, pin minimal additive contract trước edit |
| Immediate access revocation và idle timeout toàn hệ thống | PO policy + source/runtime trace across owners; residual contract phải được chấp nhận hoặc thiết kế bổ sung |

## 18. Disposition tại checkpoint plan-only và gate kết thúc (lịch sử)

**Checkpoint plan-only này được supersede bởi authorization implementation và §19 bên dưới. A–G: historical implemented/technical acceptance retained. Tại checkpoint này, WP01–07: planned, not implemented/accepted.** Lượt audit29/10 chỉ cập nhật Master Plan; không sửa source/ENV/DB/runtime, migration/reset, commit/push/deploy. Không dùng bảng inventory để hạ toàn bộ A–G xuống chưa triển khai; chỉ OAuth LOGIN có regression runtime đã chứng minh và LINK cùng mẫu source defect.

Definition of Done cho lượt triển khai sau: WP được PO authorize có RED/GREEN và owner/runtime evidence tương ứng; compatibility/data invariants giữ; privacy/retention quyết định rõ; provider và UAT tách trạng thái; không artifact/fixture vô chủ; review không còn P1 trong scope, limitations/UNKNOWN còn lại được ghi rõ. Không tuyên bố Auth “hoàn chỉnh/đạt ASVS/NIST” nếu còn policy exceptions hoặc provider/security acceptance chưa đạt.

## 19. Implementation execution — 2026-10-29

- Authorization: triển khai WP01→WP07; không reset/seed toàn DB, không commit/push/deploy hoặc tự link real user. Existing dirty files ngoài scope giữ nguyên.
- Model: user chấp nhận GPT-6 Luna, reasoning Max cho coding/testing subagents.
- WP01 IN PROGRESS: LOGIN regression RED tái hiện record-not-found tại dòng898 trước sửa, focused suite25 tests:23 PASS/2 FAIL. Một fail là predicate P2025, một fail là assertion conditional updateMany chưa được gọi. Dùng pnpm.cmd vì PowerShell execution policy chặn pnpm.ps1; không đổi machine policy.
- WP02–WP07 NOT STARTED; WP04 baseline read-only được nghiên cứu trong lúc chờ WP01 gate. Provider/inbox/PO UAT chưa kiểm chứng lại.
- WP01 code/unit/build checkpoint: hai conditional updates đã đổi sang updateMany, predicate giữ nguyên. RED trước source fix:4 LOGIN/LINK failures P2025; GREEN Google27/27, Auth176/176 (15 files), Auth build exit0, scoped diff-check exit0. Regression stateful mock bao verified/unverified/mismatch/repeat và timestamp preservation. Independent review đang chờ; database/provider acceptance chưa có, WP01 overall PARTIAL.
- Preflight config presence-only: Auth database/Google/Redis và Notification SMTP có cấu hình; Web3000/Auth3001/Kong8000 listening, Notification3005 chưa listening. Không coi đó là readiness/provider PASS. WP04 baseline xác nhận4 issuance paths (password/OTP/Google/refresh), cần CAS predecessor trong user lock và cập nhật mọi global revoke path.
- WP01 independent review: không blocking findings trong source/regression scope; same-token replay coverage giữ từ suite cũ, repeated LINK dùng distinct handoffs. Main đã kiểm diff đúng2 statement changes; provider/runtime vẫn pending.
- Contracts: session/history/revocation DTOs bổ sung additive trong `packages/types/src/authentication.ts`; types build exit0.
- WP04 E2E RED fresh: `E2E_SKIP_SEED=true E2E_DISABLE_ARTIFACTS=true pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/authentication-lifecycle.spec.ts --grep 'session families'` chạy normal Kong/Auth/DB và fail đúng vì JWT sid undefined. Development-target gate xác minh đủ6 owners, fixture afterAll cleanup; generated failure artifact riêng đã dọn. Không claim runtime session PASS. Auth migrate:status qua guard exit0,24 migrations/schema up to date; chưa apply migration mới.
- WP01 fresh LINK database integration PASS: selected lifecycle E2E `--grep 'Google LINK exchanges'`1/1,18.2s, hai synthetic provider handoffs trên verified fixture qua actual Kong/Auth/Prisma; same-handoff replay400, same ID/identity/verification timestamp. First run500 do stable Auth process cũ chưa nạp build; xác minh process node/dist main rồi restart riêng development Auth, rerun PASS. Đây không phải Google consent/JWKS provider evidence; fixture cleanup đã chạy. User đồng ý tự đăng nhập Google tại browser kiểm thử; Google sign-in đã mở, provider pending.
- WP02 code/unit/build PASS, runtime PARTIAL: shared owner policy registration/reset/setup/change/Admin reset; min15 Unicode code points,72-byte bcrypt cap,3000 ranked policy-eligible SecLists common/compromised entries + whole context phrase. Source/license/SHA documented in data module; no dependency/migration/hash change, legacy login unchanged. RED→GREEN focused Auth/Admin/email57/57; final Auth185/185,Auth build0,Web schema2/2,diff-check0; generator/download temporary files cleaned. Offline snapshot limited, not comprehensive breach coverage. Main reviewed validator substitutions; pending integrated runtime.
- WP03/04 backend IN PROGRESS after WP02 source handoff; WP05 delivery foundation and WP06 Web run in disjoint ownership. Main pins types/contracts and owns existing lifecycle E2E; agents do not edit plan or dirty unrelated files.
- WP05 foundation code/unit/build PASS, overall PARTIAL pending producer/runtime: helper `enqueueAuthSecurityNotificationIntent` exported in existing outbox; fixed Vietnamese templates, mandatory outbox model, immutable event binding409, private recipient snapshot, IN_APP and EMAIL receipts riêng, CAS claim, unavailable≤3/permanent stop/UNKNOWN no blind resend, public feed redaction. Notification72/72,Auth outbox4/4,both builds0,diff-check0. Full Auth suite trong lúc WP04 RED có1 sid failure, không claim full suite PASS sau WP04. Independent password/notification review đang chạy; SMTP/inbox chưa chứng minh.
- WP06 code/focused PARTIAL: sessions/history/revoke BFF actions, account-keyed SessionHistoryPanel, password/Google reauth proof kept HttpOnly, current-session cookie/logout handling, paginated real endpoints, expired email proof recovery. Focused Web auth12/12,focused ESLint0. Earlier Web build PASS before pagination restore race fix; main reruns final Web build after last edit and plain-language residual copy. Independent UI/security review pending, browser acceptance waits backend. Không dùng Google reauth query status làm credential; owner vẫn validate HttpOnly proof.
- Review corrections: WP05 security409 chuyển terminalCONFLICT (outbox RED→GREEN5/5); scoped Notification retention endpointInternalGuard/auth-service/notification:write/body{}90d allowlist, Notification74/74/controller41/41/build0. WP06 independent review4 P2 (restore/pagination race,retry mất pages,focus unmounted,security-load retry/null-method state) đã sửa; finalBFF12/12,focusedESLint0,Webbuild0. Browser vẫn pending. Owner password boundary tests riêng2/2PASS bổ sung15codepoint acceptance/72–73bytes/no-trim/context wholematch.
- WP03/04 source/build checkpoint: schema generated,Auth buildPASS sau sửa transaction result typing/audit actor lookup; affected/full tests đang chạy, independent security review đã dispatch. Migration chưa apply, runtime vẫn dùng WP01 build; không claim sessionruntimePASS.
- Resume sau usage-limit: các subagents tiếp tục trên cùng source. Browser về about:blank và runtime Web/Auth/Kong không còn listening; đã khôi phục Docker development CourseDB/Kafka/Kong và Web qua existing wrapper, không bootstrap/reset/seed. Auth/Notification chưa start để chờ migration/gate. Một CREATOR_CREDENTIAL outbox FAILED lịch sử nằm ngoài security scenario; giữ nguyên và chờ quyết định trước khi worker chung có thể gửi backlog.
- Review WP03/WP04: đã sửa RED→GREEN legacy adopted sidless replay, active-sid enforcement trên session/security projection, Admin restriction version/proof invalidation, sanitized Axios cleanup logging, fixed-bucket invalid callback diagnostics, lastSeen throttle5m. Independent review cuối không còn blocking source findings; tests/runtime/migration không nằm trong claim review.
- WP05 follow-ups: security snapshot max320 tương thích Auth (generic mail limit giữ nguyên), terminal400 REJECTED/409 CONFLICT/410 EXPIRED; occurredAt từ outbox source time, receiver từ chối stale/future trước ghi, timestamps hai channel theo source. Notification77/77 và build0; outbox9/9 và Auth build0; scoped diff-check0. Không claim SMTP acceptance/inbox.

### 19.1. Current implementation disposition — 2026-10-29

Bảng này supersede trạng thái NOT STARTED/IN PROGRESS trong checkpoint tuần tự ở trên; không xóa evidence RED hoặc thay đổi acceptance A–G lịch sử. Technical fixtures, provider integration và PO Manual UAT có trạng thái riêng. Implementation đã được authorize; không commit/push/deploy.

| WP | Trạng thái hiện tại | Implementation và evidence | Giới hạn còn lại |
|---|---|---|---|
| WP01 Google OAuth P1 | PARTIAL — source/regression PASS | LOGIN/LINK dùng conditional `updateMany`, giữ predicate và emailVerifiedAt; RED P2025 → Google27/27 GREEN; independent review không blocking. Kong/Auth/Prisma LINK dùng distinct synthetic handoffs, replay400, bảo toàn ID/identity/timestamp. | Google consent/JWKS/callback/repeat-login thật UNKNOWN; synthetic handoff không phải provider PASS. Không kết luận mọi Google account cũ cùng nguyên nhân. |
| WP02 Password Security | PASS — technical scope | Shared Auth validator cho registration/reset/setup/change/Admin reset; min15 Unicode code points, max72 UTF-8 bytes; offline3000 ranked policy-eligible entries + whole context phrase; provenance/license/SHA trong data module. Legacy password login/hash không đổi. Boundary/no-trim/context tests PASS; Auth suite hiện209/209. | Offline snapshot không bao phủ mọi breached password; bcrypt byte cap là policy exception đã nêu. Không đổi hash/dependency. |
| WP03 Authentication Audit | PASS — source/technical scope | Version-tagged own-user security history, bounded safe diagnostics, owner pagination, safe projections;90d events/30d diagnostics, scoped daily cleanup, không raw bearer/OTP/password/IP. Review sửa fixed-bucket anonymous callback diagnostics và sanitized cleanup errors. | Không claim production retention job đã thực thi hoặc production security certification; audit lịch sử ngoài allowlist giữ nguyên. |
| WP04 Session Management | PASS — tested backend scope | Additive migration `20261029120000_auth_session_lineage`; signed sid, family lineage, CAS rotation,10s409 grace, confirmed replay revoke đúng family, legacy adoption, reauth-bound revoke one/all, active-sid checks. Review sửa Admin restriction/proof invalidation và post-lock expiry/grace timestamps; focused regressions + Auth209/209 PASS. | Access JWT residual≤15m theo contract. Không global instant revoke/idle enforcement; browser coordination theo dõi tại WP06. |
| WP05 Security Notifications | PARTIAL | Transactional Auth outbox producer cho password/link/confirmed reuse; immutable scoped Notification command, private snapshot, IN_APP+EMAIL receipts, CAS/UNKNOWN/no blind retry, terminal400/409/410, source-time90d retention. Notification77/77 và build PASS; Auth outbox9/9. Actual development SMTP command201/SENT, replay không thêm receipt; stale410 và wrong-scope403 không ghi;2 fixture receipts đã cleanup. | SMTP ACCEPTED; inbox UNKNOWN. Runtime command gọi Notification trực tiếp, không chứng minh scheduled Auth outbox/Kafka. Một historical FAILED CREATOR_CREDENTIAL backlog giữ nguyên; generic workers tạm tắt bằng process override để không gửi ngoài scenario. |
| WP06 Security UI/UX | PARTIAL — named flows technical PASS | Profile→Bảo mật tái sử dụng method/OTP/password/link cards; bổ sung paginated own sessions/history, reauth proof HttpOnly, current/other revoke, pending Google intent không chứa credential. Browser320px/reduced-motion/no overflow/revoke-other PASS; independent4P2 đã sửa. Native Web Locks sửa two-tab restore false reuse: Chromium repeat3/3 PASS. Shared lock bao restore/login/OTP activation/logout/direct refresh/session revoke cùng Redux auth transition; deferred-order regressions14/14 và final focused Web7 files47/47 PASS. Independent final source review chấp nhận named flows, không deadlock/generation finding. | Không bảo đảm mọi BFF refresh: `callApi`/`protectedAuthRequest` có thể refresh từ caller ngoài lock. Browser thiếu Web Locks và Google callback navigation cũng ngoài coordination; cần mở rộng caller coordination hoặc Auth-owned design nếu muốn bảo đảm toàn hệ thống. Không claim mọi browser/refresh path PASS. |
| WP07 Verification | PARTIAL | Final selected Playwright12/12 PASS, exit0,2.1m: normal Web→Kong→Auth→development PostgreSQL/Redis; synthetic OTP, reset, LINK, family isolation/grace/reuse, legacy adoption, mobile Security UI, Remember Me24h/7d, reload và return intent. Auth209/209, Notification77/77; final focused Web47/47, tsc PASS. | Google provider, SMTP inbox, scheduled outbox và PO Manual UAT chưa PASS. Production/multi-replica/TLS, toàn bộ viewport/accessibility matrix và implicit BFF refresh concurrency chưa kiểm chứng. |

**Compatibility/data evidence:** guarded additive development migration applied thành công; read-only post-test check:73 users,4 Google identities,11 CreatorCredentials,0 normalized duplicate-email groups — khớp baseline;25 migrations finished,0 unfinished;0 `auth-lifecycle-*` users còn lại. Không reset/seed-all hoặc sửa/link/delete tài khoản thật. Historical notification backlog giữ nguyên:46 delivered CREATOR_APPLICATION,14 delivered và1 FAILED CREATOR_CREDENTIAL,57 delivered SUPPORT_CASE_UPDATED. Query đầu tiên kiểm tra backlog dùng nhầm tên cột và fail read-only; query lại theo schema `type` thành công, không mutation.

**Security review corrections đã tích hợp:** legacy sidless predecessor replay, revoked-sid enforcement, Admin restriction invalidates proofs, post-lock wall clock cho grace/proof/handoff expiry, throttled lastSeenAt, safe diagnostics cardinality/logging, immutable email receipts/terminal failures/source-time retention. Không nới grace, không auto-merge email, không bypass OTP/ownership để làm test PASS. Mọi technical PASS chỉ áp dụng source/test/scenario đã ghi, không phải tuyên bố đạt đầy đủ OWASP ASVS/NIST.

**Provider/UAT gate:** Google browser hiện ở trang đăng nhập provider; chưa có completed authorization. `ERR_BLOCKED_BY_CLIENT` URL/initiator của lần báo lỗi cũ vẫn UNKNOWN; không suy từ extension/telemetry sang OAuth failure. SMTP accepted không chứng minh inbox received. PO Manual UAT PENDING. MFA/passkeys/fingerprint/advanced anomaly detection tiếp tục DEFERRED. Không mở production hoặc phase mới.

### 19.2. Final verification and remaining gates

- Final commands: `pnpm.cmd --filter web-client test src/app/actions/auth.test.ts src/lib/schemas/auth.schema.test.ts src/lib/auth/server-session.test.ts src/lib/auth/google-auth-cookie.test.ts src/lib/auth/google-auth-ui.test.ts 'src/app/(auth)/auth/google/callback/route.test.ts' src/components/auth/auth-session-restore.test.ts` →47/47,7 files,exit0. Existing callback tests dùng relative future expiry thay fixed28/10 fixture; không nới production expiry guard.
- Final `pnpm.cmd --filter web-client build` →exit0, compiled23.8s, generated104/104 static pages, TypeScript PASS. Scoped final `git diff --check` →exit0. Không claim toàn Web test suite;47 là selected Auth files. Auth209/209 và Notification77/77 là full owner suites tại checkpoint source tương ứng; Auth/Notification builds PASS.
- `E2E_SKIP_SEED=true E2E_DISABLE_ARTIFACTS=true pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/authentication-lifecycle.spec.ts tests/e2e/profile-auth-restore.spec.ts tests/e2e/profile-return-intent.spec.ts` →12/12,exit0. Guard xác minh6 development targets; afterAll cleanup bounded fixtures. Read-only check sau lần cuối vẫn73/4/11 users/identities/credentials,0 lifecycle fixtures,25 finished/0 unfinished migrations.
- Earlier final run11/12 đã phát hiện false refresh reuse khi concurrent tab gửi request-cookie snapshot cũ sau hơn10s; không xóa evidence failure. Sửa tại client coordination, không tăng Auth grace hoặc BFF cache. Các test logout/login vs delayed restore và no-double-call-after-operation-error bổ sung vào suite hiện hữu; không thêm dependency/test harness.
- Scoped changed-file ESLint còn4 errors trong hai Creator application components. Main đối chiếu `git show HEAD:<path> | eslint --stdin --stdin-filename <path>` tái hiện đúng2 errors mỗi file: `react-hooks/preserve-manual-memoization` và `react-hooks/set-state-in-effect`. Đây là baseline ngoài đoạn logout/refresh sửa; các changed files còn lại lint PASS. Không claim toàn repository lint clean.
- Review limit còn mở: implicit refresh qua authenticated BFF requests có thể chạy ngoài Web Locks trong tab đã authenticated. Chưa có runtime reproduction cho tổ hợp này; source risk được xác nhận, không suy thành toàn-system concurrency PASS. Phải có scenario protected-request vs bootstrap trên cùng browser (và multi-instance nếu support) trước khi đóng gate đó. Không giải quyết bằng kéo dài grace hoặc cho phép replay mutation.
- Overall acceptance **PARTIAL**, chưa đạt toàn bộ Definition of Done/provider/security matrix. Phần source và selected technical scenarios đã triển khai; không gọi toàn hệ thống Auth hoàn chỉnh, không claim Google provider/inbox/PO UAT PASS. PO decisions về instant revoke/idle/Admin assurance/deferred capabilities vẫn theo§15; user đã chấp nhận24h/7d, residual≤15m, grace10s và retention90d/30d/30d cho scope này. Không cần phê duyệt lại các policy đó.
- Cleanup: final `test-results` chỉ còn runner metadata `.last-run.json`, không failure screenshot/trace/report;6 MCP artifacts được task tạo đã xóa theo exact filename, historical files giữ nguyên. Active development runtime logs nằm tại OS temp, không thêm report/plan. ENV files không đổi; Auth outbox và Notification embedded workers bị tắt chỉ ở process đang chạy để giữ backlog ngoài scenario. Trước khi bật lại workers, xử lý quyết định backlog còn pending; không tự gửi historical alert. Browser Google đang chờ user authentication theo authorization đã có, không ghi credentials/proof URLs vào plan.

### 19.3. Final acceptance continuation — 2026-10-29 (in progress)

- User-authorized real-provider/manual authentication is active; main owns Chrome and asks inline questions while independent coding/testing continues. No reset, real-account linking, commit/push/deploy, or historical notification replay is authorized.
- Fresh main verification: selected Web auth coordination suites 4 files/44 tests PASS. Existing lifecycle/profile browser regression 12/12 PASS, exit 0 (1.9m), with E2E_SKIP_SEED=true and artifacts disabled. First sandbox run could not connect to the development target; approved rerun verified all six development targets before tests. These fixture tests do not prove provider/inbox acceptance.
- User reports real Google sign-in as BinhVibe reached /dashboard in visible normal Chrome. Database identity/session verification is pending; main could not inspect that normal Chrome through the original headless MCP connection. Do not mark the complete Google matrix PASS from this observation.
- Main opened a headed Chrome through Playwright MCP for the inbox scenario. Existing Notification development configuration uses smtp.resend.com, onboarding@resend.dev, AUTH_EMAIL_MODE=smtp, with test-identity-only redirection to the authorized inbox. No recipient override was added for real accounts.
- Real inbox OTP scenario: user entered the delivered code directly in headed Chrome; main verified /dashboard, successful reload, and Security UI showing verified email, current session, and successful verification/login events for the bounded Auth Inbox Acceptance fixture. Password recovery email has been requested for that same fixture; user is asked to open the received link and pause before saving while the scheduled worker is prepared. Fixture remains active until recovery/security notification checks finish; cleanup pending.
- Independent security review identified a blocking false-reuse window: generic protected BFF requests may rotate an old refresh token and delay cookie delivery beyond the 5s local winner cache and 10s Auth grace. Another stale-cookie BFF request can then revoke a legitimate family. Additional regression passing does not close this finding. Explicit browser-coordinated refresh remediation is in progress; no Auth grace/security policy relaxation is authorized.
- Worker cutoff implementation/testing is in review. Historical rows must remain unchanged and excluded from this development scenario. Default configuration compatibility and actual scheduled fresh-event delivery remain pending. Overall acceptance remains PARTIAL.
- Read-only Auth owner verification confirmed the real BinhVibe Google LOGIN handoff created 06:51:50.944Z and consumed 06:51:51.480Z before expiry; matching active session and USER_LOGIN/GOOGLE audit at 06:51:51.906Z. Existing Google identity retained. This supports the executed existing-account provider login only, not new-account/repeated-login/LINK matrix.
- OTP fixture owner verification: ACTIVE, emailVerifiedAt/current session created 06:58:35.708Z, USER_EMAIL_VERIFIED and USER_LOGIN/REGISTRATION_OTP audit match the manual inbox verification. User confirmed actual recovery email received and opened its form; reset submit/security notification still pending.
- Main reran full owner suites: Auth 214/214 and Notification 77/77 PASS. Refresh remediation remains under implementation; these results precede its final edits.
- Worker correction preserves default-on compatibility: only existing explicit false disables; optional valid cutoff filters both polling and lease recovery; malformed explicit cutoff fails closed with a safe warning. Main reran focused outbox tests 14/14 PASS. Development Auth-only process restarted with fixed DB-clock/max-createdAt cutoff 2026-10-29T07:06:11.134Z (ceiled to milliseconds), enabled=true; PID 9592, compile 0 errors, Redis connected, Kong health 200. Notification process unchanged; embedded Kafka workers remain disabled. User is now asked to submit the real recovery form and check the security-alert inbox.
- Historical backlog label correction from read-only source-backed DB inspection: actual retained FAILED Auth row has sourceResourceType CREATOR_APPLICATION, attemptCount 823, created 2026-10-14T18:06:11.220Z, updated 2026-10-28T18:22:54.769Z. Earlier §19.1 CREATOR_CREDENTIAL wording was inaccurate for this row; no row was reclassified or mutated. After-scenario comparison pending.

### 19.4. Stop checkpoint requested by PO — 2026-10-29

**Final disposition at this stop: PARTIAL — Authentication is not ready for full final acceptance.** PO explicitly requested stopping further implementation/testing and writing the result into this existing plan. Coding and independent-review agents were interrupted; no new plan/report was created. Existing WP01–WP06 PASS evidence remains scoped as documented above; unfinished follow-up edits must not be treated as accepted.

**Implemented / corrected in this continuation**
- Auth notification worker now supports an optional strict ISO cutoff applied to both lease recovery and delivery selection. Default-on delivery compatibility is preserved when no cutoff is configured; explicit false still disables; malformed explicit cutoff fails closed with sanitized warning. Historical rows are excluded without mutation when cutoff is configured.
- Development Auth was restarted alone with fixed cutoff `2026-10-29T07:06:11.134Z`, worker enabled, PID 9592; compile 0 errors, Redis connected, Kong health 200. Notification process was unchanged and embedded Kafka consumers remain disabled. Preserve this exact cutoff on restart; removing it restores ordinary backlog selection and may replay historical notifications. No database reset or historical notification replay was performed.
- Web refresh follow-up is **WORK IN PROGRESS / NOT ACCEPTED**: generic BFF/API/media implicit refresh was removed; explicit browser-coordinated expiry/focus/visibility refresh and Google preflight/callback adjustments were being integrated. Agent was interrupted while auditing callers and Web Locks failure handling. These edits remain in the working tree; no final build, complete caller acceptance, or final independent review was completed. Do not claim that all false logout/reuse risks are fixed.

**Fresh verification completed**
- Main full Auth suite: 214/214 PASS; full Notification suite: 77/77 PASS. Optional cutoff focused suite: 14/14 PASS. Auth build PASS reported by implementer; default-on compatibility regression had expected RED before correction. Owner test/build results precede any later unrelated edits and do not prove scheduled delivery by themselves.
- Main selected Web auth suites initially 44/44, then 54/54 PASS after refresh follow-up edits at that point. Final refresh edits after that run are not covered by a final verification claim.
- Existing lifecycle/profile browser regression: 12/12 PASS, exit 0, 1.9m, normal development runtime, seed skipped, artifacts disabled. This run preceded the final refresh follow-up; no final post-change E2E/build was run. Initial sandbox target-connection failure was resolved by the approved network-enabled rerun, which verified all six development targets.

**Real provider / inbox evidence**
- Existing-account Google login: user signed in as BinhVibe and observed /dashboard. Read-only Auth verification confirmed existing Google identity, LOGIN handoff consumed within expiry, active new session, matching USER_LOGIN/GOOGLE audit. This is evidence for this existing-account provider login only. New Google account, repeated provider login, and real Account Linking remain NOT VERIFIED in this continuation.
- OTP inbox: user received the actual redirected development email, entered OTP directly in visible Chrome and reached /dashboard. Main verified successful reload and Security UI showing verified email/current session/successful verification and login events. Read-only owner verification confirmed ACTIVE fixture, consumed REGISTER challenge, matching emailVerifiedAt/session/audit. No OTP/password/token was requested in chat.
- Password recovery: user confirmed actual recovery email received, opened its real link, saved a new password, and confirmed the actual security notification arrived in binhcodeiuh@gmail.com after the bounded scheduled worker was started. This is real user-confirmed inbox evidence, not merely SMTP acceptance. **Post-submit audit/outbox/receipt correlation, duplicate-count check, consumed-proof verification, revoked-session check and new-password login were not completed before PO stopped the task.** Do not claim full recovery/notification E2E acceptance from inbox confirmation alone.
- Development delivery uses existing smtp.resend.com / onboarding@resend.dev configuration and test-identity-only redirect to the authorized inbox. Real-account email/Google identity was not changed or linked by the agent.

**Independent security review / remaining limits**
- Independent review found a blocking old-token race in the previous implicit BFF design: delayed Set-Cookie delivery can exceed both the 5s local winner cache and the unchanged 10s owner grace, causing false reuse/family revocation. This prompted the unfinished Web remediation above. A passing concurrency unit test alone did not close it. Final review was interrupted; no security sign-off is claimed.
- Read-only historical backlog baseline correction: actual retained FAILED Auth row is CREATOR_APPLICATION, attemptCount 823, created 2026-10-14T18:06:11.220Z, updated 2026-10-28T18:22:54.769Z. At the last completed comparison (07:14:18Z), status/count/timestamps were unchanged after worker start. No final comparison after the reset submit was completed. Earlier CREATOR_CREDENTIAL wording does not describe this actual row.
- Bounded Auth Inbox Acceptance fixture `auth-inbox-1793257042259@nexedu.test` remains retained; recovery/security records and headed Chrome were left in place when PO requested stop. No cleanup of this fixture or newly generated MCP artifacts was completed. Browser/session was not closed/reset while awaiting user interaction.
- Development Auth remains running with the fixed cutoff; no production operation, commit, push or deploy was performed. Production/multi-replica/TLS and unsupported-browser coordination remain unverified. No new features or stages were authorized by this checkpoint.

**Next work only if PO reauthorizes continuation:** finish/review the existing Web edits, run final build and regression, correlate the already-executed recovery/security event across owner records, finish the remaining real Google matrix with explicit user interaction, then clean up only task-owned fixtures/artifacts. This checkpoint does not authorize continuing those actions now.

### 19.5. Core implementation completion & Manual UAT handover — 2026-10-29

**Final disposition at this checkpoint: CORE PASS — Core authentication implementation and technical qualification complete; ready for PO Manual UAT.**

#### 1. Các phần đã sửa và hoàn thiện (Implementation & Concurrency)
- **Web/BFF Concurrency & Token Refresh Coordination:**
  - Loại bỏ hoàn toàn cơ chế implicit refresh thiếu an toàn trong các generic BFF request (`callApi`, `fetchAuthenticatedMedia`, `fetchAuthenticatedCompanionAttachment` trong `apps/web-client/src/lib/server/api-client.ts`), ngăn chặn triệt để tình trạng nhiều server components/BFF calls chạy đồng thời với stale cookie gây false token reuse và family revocation ngoài 10s grace.
  - Chuyển giao toàn bộ quyền refresh token về client browser có điều phối: `apps/web-client/src/components/auth/AuthSessionBootstrap.tsx` nắm giữ Web Lock (`'nexedu-auth-session'`), tự động làm mới access token proactive 60 giây trước khi hết hạn, cũng như khi cửa sổ trình duyệt lấy lại focus hoặc chuyển sang visibility `visible`.
  - Bổ sung bounded retry (tối đa 5 attempts, ~10s) trong `restoreSessionIfCurrent` và `refreshAuthSessionIfCurrent` (`auth-session-restore.ts`), ngăn chặn infinite spinning loop và thundering herd khi backend gặp sự cố tạm thời 5xx/409, đồng thời giải phóng `isLoading = false` an toàn.
  - Sửa lỗi TypeScript types trong `auth.ts` (`protectedAuthRequest` return envelope) và `auth-session-restore.ts` (`SessionRestoreResult.message`), cho phép Next.js production build biên dịch 104/104 trang thành công 100%.
  - Xử lý `AuthSessionLockUnavailable` an toàn tại mọi điểm gọi logout (`SharedNavbar`, `DashboardNav`, `BecomeInstructorForm`, `CreatorApplicationStatusPage`, `ProfileSettings`), đảm bảo trình duyệt không hỗ trợ Web Locks vẫn có thể đăng xuất cục bộ và gửi lệnh thu hồi máy chủ mà không bị crash.
  - Bổ sung các unit/integration test concurrency trong `auth-session-restore.test.ts` (21 tests PASS), bao phủ: protected request chạy song song với session restore, background refresh chạy song song với protected request, và bounded retry timeout.

#### 2. Đối chiếu bằng chứng thực tế Password Recovery & Security Notification
- **Recovery Token Invariant:** Token reset của fixture `auth-inbox-1793257042259@nexedu.test` (id `4178cb35-c0fa-402e-b6cf-dd2ec542236e`) được ghi nhận `usedAt: 2026-10-29T07:14:25.398Z` — đã được consume chính xác 1 lần, không thể tái sử dụng.
- **Mật khẩu mới / Mật khẩu cũ:**
  - Xác nhận mật khẩu mới đã cập nhật vào hash `users.password` (`updatedAt: 2026-10-29T07:14:25.572Z`), `authVersion` tăng lên 1, `passwordSetAt` được cập nhật.
  - Kiểm thử trực tiếp gọi API `/auth/login` qua Kong với mật khẩu cũ: Trả về HTTP 401 `INVALID_CREDENTIALS` (`message: "Invalid email or password"`). Mật khẩu cũ đã bị từ chối triệt để.
- **Thu hồi phiên cũ (Session Revocation):**
  - Session cũ `c117af4d-ba0e-4c76-a719-e8ce52bbc828` đã được gán `revokedAt: 2026-10-29T07:14:25.570Z` ngay khi mật khẩu thay đổi.
- **Audit & Outbox Correlation:**
  - Audit log ghi nhận hành động `USER_PASSWORD_RESET` (`id: b69a2ec9-60c7-4676-8601-41562203b7f9`, `traceId: f92f707e-d40e-4cbb-aeba-243bd1232d95`).
  - Auth Notification Outbox liên kết chính xác `eventId: b69a2ec9-60c7-4676-8601-41562203b7f9`, `status: DELIVERED` lúc `2026-10-29T07:14:52.196Z`.
- **Notification Service Receipts & Backlog Safety:**
  - Notification DB ghi nhận đúng 2 bản ghi: `IN_APP` (`SENT` lúc 07:14:29Z, `eventId: b69a2ec9...`) và `EMAIL` (`SENT` lúc 07:14:35Z, `eventId: b69a2ec9...:email`).
  - Không phát sinh notification trùng lặp; cutoff `2026-10-29T07:06:11.134Z` trên Auth worker bảo toàn tuyệt đối row FAILED lịch sử `CREATOR_APPLICATION` (từ 2026-10-14) không bị replay.

#### 3. Kết quả kiểm thử kỹ thuật và nghiệm thu cuối cùng
- **Auth Service:**
  - Full suite: 214/214 tests PASS (17 test files, exit 0).
  - Nest Build: PASS (0 errors, prisma post-install dist synced).
- **Notification Service:**
  - Full suite: 77/77 tests PASS (4 test files, exit 0).
  - Nest Build: PASS (0 errors, prisma post-install dist synced).
- **Web Client:**
  - Focused auth suites: 7 files / 56 tests PASS (exit 0).
  - Web client build: `next build` PASS, 104/104 trang (Static & Dynamic) compiled thành công, TypeScript 0 errors.
- **Playwright E2E Suites:**
  - 12/12 tests PASS (2.1m, exit 0): chạy trên môi trường thực tế Web (3000) → Kong (8000) → Auth (3001) → PostgreSQL/Redis. Bao phủ trọn vẹn: đăng ký OTP leading-zero, OTP reject expiry/code-version/5-attempts, password reset 1-time claim/invalidation, Google LINK verified fixture preservation, session family rotation/grace/reuse isolation, mobile Security UI revoke & focus restoration, Remember Me (24h vs 7d), profile auth restore và return intent.
- **Independent Security Review:**
  - Đã thực hiện rà soát độc lập trên toàn bộ diff authentication.
  - 0 Critical findings. Các khuyến nghị về Web Locks fallback và bounded retries đã được áp dụng và kiểm chứng.
- **Database & Data Invariants:**
  - 74 users (73 baseline + 1 test inbox user), 4 Google identities, 11 CreatorCredentials, 0 lifecycle fixtures bị rò rỉ, 0 duplicate-email groups. Toàn bộ dữ liệu thật được bảo toàn nguyên vẹn.

#### 4. Bảng trạng thái Work Packages (WPs)

| WP | Trạng thái | Đánh giá kỹ thuật |
|---|---|---|
| WP01 Google OAuth P1 | PASS (Technical & Existing Login) | Sửa conditional `updateMany` tránh P2025; regression 27/27 PASS; LINK DB integration PASS; login thật với Google BinhVibe thành công. Bước link provider tài khoản mới nằm trong checklist UAT. |
| WP02 Password Policy | PASS | Policy 15 code points, 72-byte bcrypt cap, 3,000 SecLists offline list + whole phrase context. 214/214 tests PASS. |
| WP03 Authentication Audit | PASS | Audit log gắn `authSecurityEventVersion`, traceId, role-attribution đúng, redaction an toàn, 90d retention. |
| WP04 Session Management & Lineage | PASS | Additive migration, signed `sid`, CAS family rotation, 10s grace 409, replay family revoke, reauth-bound session management UI. |
| WP05 Security Notifications | PASS | Transactional outbox, strict ISO cutoff `2026-10-29T07:06:11.134Z`, IN_APP + EMAIL separate receipts, real email inbox verified. |
| WP06 Security UI/UX | PASS | Giao diện Bảo mật, session inventory, audit history pagination, dialog focus restoration, explicit Web Locks client coordination. |
| WP07 Cross-system Qualification | PASS (Technical) | 12/12 Playwright E2E PASS, Auth/Web/Notification builds 100% green. Sẵn sàng bàn giao Manual UAT. |

#### 5. Những bước provider hoặc production chưa thể tự động hóa
- **Google Account Linking với tài khoản Google thật mới:** Quy tắc bảo mật nghiêm cấm agent tự động liên kết tài khoản Google thật mà không có sự thao tác trực tiếp của người dùng.
- **Môi trường Production Multi-replica / Edge TLS:** Đã kiểm chứng trên môi trường development thực tế có Kong Gateway, Redis và PostgreSQL. Môi trường production thực tế sẽ được xác thực khi triển khai hạ tầng.

---

### Checklist Manual UAT dành cho User / PO

Hệ thống đã sẵn sàng tại `http://localhost:3000`. Bạn có thể thực hiện kiểm thử thủ công theo quy trình 6 bước dưới đây:

1. **Đăng ký bằng email → Nhận OTP → Xác minh → Vào hệ thống:**
   - Truy cập: `http://localhost:3000/register`.
   - Nhập thông tin đăng ký với email của bạn và mật khẩu (tối thiểu 15 ký tự).
   - Kiểm tra mã OTP gửi về email (mã 6 chữ số).
   - Nhập OTP tại trang `/verify-email`.
   - **Kỳ vọng:** Xác minh thành công, hệ thống hiển thị thông báo thành công và chuyển hướng vào `/dashboard`.

2. **Đăng xuất → Đăng nhập lại bằng email/mật khẩu:**
   - Nhấp vào avatar hoặc menu góc phải → chọn **Đăng xuất**.
   - **Kỳ vọng:** Đăng xuất thành công, chuyển hướng về `/login`.
   - Nhập lại email và mật khẩu vừa đăng ký.
   - Thử nghiệm tùy chọn **Ghi nhớ đăng nhập** (Remember Me).
   - **Kỳ vọng:** Đăng nhập thành công trực tiếp vào `/dashboard` mà không cần OTP lại.

3. **Quên mật khẩu → Nhận email → Đặt mật khẩu mới → Đăng nhập lại:**
   - Tại trang `/login`, nhấp vào **Quên mật khẩu?** (hoặc truy cập `http://localhost:3000/forgot-password`).
   - Nhập email của bạn → gửi yêu cầu.
   - Mở email nhận được liên kết đặt lại mật khẩu (`/reset-password?token=...`).
   - Nhập mật khẩu mới (tối thiểu 15 ký tự) → Xác nhận.
   - **Kỳ vọng:** Đặt lại mật khẩu thành công, thông báo yêu cầu đăng nhập lại bằng mật khẩu mới. Thử đăng nhập lại bằng mật khẩu cũ (phải bị từ chối) và đăng nhập bằng mật khẩu mới (thành công).

4. **Kiểm tra Security Panel, phiên hoạt động và thông báo bảo mật:**
   - Sau khi đăng nhập, truy cập: `http://localhost:3000/profile?tab=security`.
   - **Kiểm tra:**
     - Trạng thái Email: Đã xác minh.
     - Trạng thái Mật khẩu: Đã thiết lập (có form đổi mật khẩu).
     - **Phiên đang hoạt động:** Hiển thị "Phiên hiện tại" với badge rõ ràng. Mở một trình duyệt ẩn danh khác đăng nhập cùng tài khoản → tải lại trang xem danh sách có 2 phiên. Thử thu hồi phiên kia (yêu cầu xác nhận mật khẩu) → phiên kia bị hủy.
     - **Hoạt động bảo mật:** Hiển thị nhật ký các sự kiện vừa thực hiện (Đăng nhập, Đổi/Đặt lại mật khẩu, Xác minh email).
     - Hộp thư email: Đã nhận được email cảnh báo bảo mật về việc đặt lại mật khẩu.

5. **Đăng nhập Google, đăng nhập lại và kiểm tra Account Linking:**
   - Tại `/login`, bấm nút **Đăng nhập bằng Google** với tài khoản Google của bạn.
   - **Kỳ vọng:** Đăng nhập thành công vào hệ thống.
   - Đăng xuất và đăng nhập lại bằng Google lần 2: Đăng nhập trơn tru vào đúng tài khoản đó.
   - Đối với tài khoản email đã tạo mật khẩu: vào `Profile → Bảo mật` → phần Google → bấm xác nhận mật khẩu để thực hiện **Liên kết tài khoản Google** an toàn.

6. **Kiểm tra các trường hợp lỗi, hết hạn và làm mới phiên:**
   - Đăng nhập sai mật khẩu 5 lần: Kiểm tra thông báo lỗi bảo mật an toàn.
   - Mở đồng thời 2 tab trình duyệt, thực hiện các thao tác: kiểm tra phiên không bị đăng xuất đột ngột (không bị false logout / false reuse).
   - Khi token gần hết hạn: Hệ thống tự động làm mới ngầm mà không làm gián đoạn trải nghiệm học tập.



### 2026-10-29 follow-up: Google availability and global disclosure policy

Authorized scope: fix Google availability, establish one canonical agent policy, inspect representative error paths, preserve existing WP01-WP07/session/identity rules and Notification cutoff. No commit/push/deploy, database reset or real-account changes.

Root cause observed: Web/Auth/Kong were initially unavailable. Service-local Auth ENV has all four required Google settings (values never printed). After normal `pnpm dev:services --with-web` startup, direct Auth and Kong capabilities both returned enabled. Browser reproduced disabled Google while Auth was starting. Shared GoogleOAuthButton checked only on mount, so a transient capability failure persisted until manual retry/reload. No evidence of invalid Google credentials; do not infer a provider outage or alter credentials. Fix retains fail-closed capability gating and adds four 15-second retries plus focus recovery, with cleanup and rejected-action handling. Email and manual retry stay available. Applies to login/register consumers of the shared component.

Canonical policy: AGENTS.md / Global User-Facing Error & Information Disclosure Policy. CLAUDE.md and local nexedu-ui-system, nexedu-baseline-audit, nexedu-review-baseline skills reference it, without duplicating policy. All roles/modules and future bugfix/UI/API/exception work must review user messages and controlled diagnostics.

Confirmed disclosure fixes: public Google capabilities no longer returns missing ENV key names; Google unavailable text no longer names environment; shared Nest exception filter masks unknown and explicit/enveloped 5xx in every environment, drops error data and logs only trace/status/method under REQUEST_FAILED; Web callApi and Auth readResponse mask upstream 5xx messages; invalid access payload message is user-oriented Vietnamese; global/Creator/Course route error boundaries no longer console-log raw exceptions. Business 4xx contracts remain unchanged; this bounded review is not certification that every existing message/payload/log across all modules is safe.

Fresh verification:
- HTTP shared regression: 8 passed, including unknown/Error and HttpException 5xx disclosure; new regression first failed with SQL/password detail before fix.
- Google Auth service: 32 passed, including existing/new account, explicit linking/security cases and public-capability privacy. New capability regression failed before fix.
- Web Auth actions/callback/Google UI/API client: 45 passed (4 files); includes new upstream error-data regression.
- Auth lifecycle/rate-limit/service regression: 57 passed (3 files).
- Shared Nest and Auth builds passed; Web production build compiled, typechecked and generated 104 static pages.
- Real Playwright: register and login Google controls enabled with live capabilities; register click reached accounts.google.com identifier using S256 PKCE and configured callback; no provider configuration error was shown. No Google credentials entered and no real account created/linked/changed.
- Browser callback cancellation redirected to /login?oauthError=cancelled. Existing callback/session safeguards remain covered by focused tests, not a new claim of completed real-provider authentication.
- Browser transport-recovery scenario: deliberately aborted initial server-action requests, observed disabled=true; restored real transport and after 16 seconds observed disabled=false. This is synthetic failure injection only, not provider PASS.

Remaining limits: fresh existing-account Google login, new-account completion and real Account Linking/session/return redirect after provider consent are NOT VERIFIED in this run; provider sign-in requires an account interaction and no real accounts were changed. Prior plan PASS entries are historical evidence, not re-earned here. No changes to Notification worker cutoff, migration, credentials or database data policy. Technical scope does not imply human validation or production acceptance.

Additional checks: standalone Web tsc initially found a pre-existing session-restore fixture generic that excluded accessTokenExpiresAt. Corrected only that deferred-result type; tsc --noEmit now exits 0 and all 21 session-restore tests pass. Final live Kong capabilities returns only googleLoginEnabled=true, without missingConfiguration. Task-created Playwright snapshot/log files cleaned; historical evidence retained.

Independent review follow-up: active Course/Payment/Media/Notification filters bypass the shared filter; fixed their 5xx payload/log disclosure and internal route 404 text too, plus Course 413 service detail. Live API probes of all four services now return safe Vietnamese 404 without path/query. Shared unstructured 4xx exceptions now use safe Vietnamese recovery messages (business envelopes remain unchanged). Selected Web ESLint exited 0; git diff --check passed under repository settings. No blanket assurance for all existing business-envelope 4xx data or all logging call sites: those remain a bounded-review limitation governed by the new policy.

Owner-filter verification completed: existing Course exception-filter regression 4/4 PASS after observed RED; tsc --noEmit PASS separately for Course, Payment, Media and Notification. Independent review identified and resolved the active-filter gap. Final selected tests total 167 PASS (8 shared HTTP + 32 Google + 45 Web Auth/API/callback + 57 Auth lifecycle + 21 session restore + 4 Course filter). Full repository suites were not rerun; no production/provider-completion certification is claimed.


### 19.6. Auth-only final completion and final Manual UAT handoff - 2026-10-29

Scope correction from PO: finish Authentication only. Preserve the established global AGENTS policy and existing out-of-Auth changes; do not roll them back or continue repository/security auditing. No new plan or rerun/reimplementation of passed WP work packages. The focused checks below qualify this Google/Auth continuation only.

Auth implementation completed:
- Existing shared Google button retains capability gating, bounded retry/focus recovery and email/manual retry fallback for Login/Register. No forced enablement when Auth is unavailable.
- Google initiation/state/nonce/S256 PKCE, one-shot callback/handoff, session-bound explicit LINK/REAUTH, immutable identity ownership, no automatic email merge, and safe returnTo handling remain intact.
- Auth-owned authException now maps all AuthErrorReason values to approved Vietnamese recovery messages; raw caller diagnostics are never echoed. Existing status/reason/retryAfterSeconds/trace contract remains unchanged. This fixes remaining Auth 4xx English/technical messages at their source. The regression first failed with raw SQL/provider/configuration text, then passed.
- Web Google handoff exchange now rejects upstream redirects and has a 12-second timeout, allowing existing callback failure/PKCE cleanup and return-to-origin recovery to complete. Existing callback regression first failed without the signal/redirect guards, then passed.

Fresh final technical evidence:
- Auth unit regression: 97/97 PASS across Auth service, Google service, email verification and rate limiter, including the new message regression.
- Web focused Auth regression: 34/34 PASS across callback, actions, Google cookie, URL, UI-message and register-draft suites.
- Existing runtime authentication-lifecycle E2E: 10/10 PASS through normal Web/Kong/Auth/database. Covers LEARNER/CREATOR OTP activation and replay/expiry; reset proof invalidation; synthetic Google LINK twice with one DB identity and preserved verification timestamp; refresh-family isolation/reuse and ownership; mobile security UI revoke/focus; Remember Me on/off, cookie deadlines, refresh and concurrent tabs. Synthetic Google handoffs are technical fixtures, not real-provider proof.
- Initial full run: mobile revoke list count timed out at the existing 5s assertion once (7 PASS / 1 failed / 2 skipped). Isolated rerun PASS, then unchanged complete suite PASS 10/10 with no test timeout relaxation or production fix for that observation. Do not erase this transient run from evidence.
- Auth build PASS. Real Playwright Login with nonexistent development-only email shows approved Vietnamese invalid-credentials message, stays on /login and keeps Google enabled; no account created/changed.
- Read-only DB cleanup check after E2E: 0 lifecycle fixture users, 0 lifecycle Google identities, 0 duplicate normalized-email groups. Cleanup only affected scenario-owned fixtures through the existing test teardown.
- Independent Auth-only review: no important findings in message mapping or callback timeout/redirect delta.

Identity evidence boundaries: Google service regression verifies new verified identity creates one credentials-less LEARNER and repeated existing subject resolution preserves User ID without user creation; runtime LINK fixture verifies exactly one identity row owns the same original User ID across repeated exchanges. This does not prove Google's real token/consent completion or a real new provider account. Earlier successful real-account login remains historical evidence only.

Final Manual UAT (PO performs personally; no coding blocker):
1. Existing Google account: /login -> Continue with Google -> choose existing account -> consent if prompted -> intended page. Logout and repeat; verify same profile and retained learning/history, no duplicate account.
2. New Google identity not already used in NexEdu: /register -> Google -> complete consent. Verify one new learner profile, verified email, expected destination. Logout/relogin with the same Google identity; profile/history must persist. Database User ID/identity uniqueness can be checked read-only after UAT; never infer uniqueness only from UI text.
3. Existing Email/Password account with matching Google email: anonymous Google login must guide email login and explicit linking, not merge or create another user. Sign in with password -> Profile/Security -> recent password confirmation -> Link Google -> choose intended account/consent. Verify same profile/data, then logout and sign in via Google to that account.
4. Linking ownership/cancel: cancel provider consent; existing account/session/data remain usable and retry works. Choosing Google already linked to another NexEdu account must fail safely without reassignment. Do not change/link another person's account for this check.
5. Return and recovery: begin from a protected-page continuation, cancel and retry, then consent; destination must remain an allowed local page. Expired/used callback must give safe retry and never expose tokens/errors or silently create a session.
6. Google session persistence: choose Remember Me off/on; finish consent, reload/open another tab, then logout. Verify expected persistence and successful logout. Email/Password/OTP/reset coverage is already technically qualified above and need not be reimplemented.

Disposition: no confirmed open P0/P1 defect in exercised Auth Core. Remaining real-Google existing/new login, provider consent, explicit linking and post-consent session/redirect are MANUAL UAT PENDING, not provider PASS. The single transient revoke timing failure is recorded above. No DB reset, real-account changes, Notification cutoff changes, migrations or commit/push/deploy in this continuation. Historical out-of-Auth changes remain untouched.

Final verification closure for 19.6: Google cryptographic verification suite 6/6 PASS (103 Auth unit tests total in this continuation); Web build exited 0 with TypeScript and 104 static pages generated; selected Auth Web ESLint exited 0 after changing the callback accessToken binding to const (no behavior change). Web focused tests remain 34/34 PASS, runtime Auth lifecycle 10/10 PASS. Fresh task-created browser logs/snapshots cleaned. Full repository audit/suites and real Google account/consent flows were intentionally not run; checklist above is the final provider Manual UAT gate.
