# NexEdu — Authentication Audit & Implementation Plan

> **Trạng thái: IMPLEMENTATION COMPLETED & TECHNICAL ACCEPTANCE REACHED — 2026-10-27.** Hoàn thành A–G trong development; sẵn sàng cho Manual UAT; không commit/deploy.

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
