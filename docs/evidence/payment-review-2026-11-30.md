# Rà soát Payment và phục hồi Development — 2026-11-30

**Kết quả cuối 2026-12-01: chương trình đã chạy lại trên sáu DB mới; smoke API 13/13, Payment unit 250/250 và cả ba hành trình Payment/UI/DLQ E2E đều PASS. Đối chiếu sau cutover xác nhận toàn bộ 197 bảng / 15.522 dòng trong DB nguồn vẫn nguyên vẹn. Không nghiệm thu tiền thật/provider settlement.**

## Kết quả thực thi trên máy hiện tại — 2026-12-01

### Giao dịch SePay Test Mode do người dùng thực hiện — sau bộ E2E

Người dùng yêu cầu tạo đơn rồi tự thanh toán trên SePay Test Mode. Đã tạo đơn `c3b10c74-ec61-4da0-a810-7919aab6b071`, 3.000 VND, mã `NEX7E980D647CE97BE92DFCB0BE2F8EEE` cho Learner demo; mở checkout bằng Playwright MCP và xác minh QR tải thật (naturalWidth 360). Không gửi callback hợp lệ synthetic cho đơn này.

Tunnel `nexedu-sepay.asse` có sẵn nhưng ban đầu host connection 0; bật bằng `devtunnel host nexedu-sepay.asse`, cổng Kong 8000, giữ URL `https://329cdggh-8000.asse.devtunnels.ms/payment/api/sepay/webhook`. Probe thiếu chữ ký đi qua URL public nhận đúng HTTP 401, không xác nhận thanh toán. Tunnel sau bật có 1 host connection. Sau đó app nhận callback chữ ký hợp lệ cho giao dịch `56113`, order **COMPLETED**, một provider receipt 3.000 VND, earning HELD 2.100 VND, hai outbox payment/earning PUBLISHED, một manifest và hai PATH_ORDER entitlements pin đúng version. Platform có PAYMENT_SUCCESS, EARNING_HELD và hai ENROLLMENT_CREATED ở trạng thái SENT. UI hiển thị đã mở khóa; bấm Vào học từ vùng đã có quyền mở reader thật và thấy nội dung bài học.

Đây là giao dịch Test Mode của người dùng với callback nhận từ ngoài qua tunnel, khác bộ callback synthetic trong automated E2E. Không claim chuyển tiền ngân hàng LIVE hoặc provider settlement production. Bằng chứng chi tiết và screenshot QR/unlocked UI được giữ private trong cutover directory. Tunnel đang chạy để nhận callback/retry, không sửa cấu hình credential/provider hay DB cũ.

Đã tạo `nexedu_auth`, `nexedu_catalog`, `nexedu_learning`, `nexedu_payment`, `nexedu_platform`, `nexedu_ai` trên đúng hạ tầng/endpoint Development hiện có; không reset/drop DB cũ. `prisma migrate deploy` exit 0 cả sáu owner (Learning gồm baseline và forward migration). Không copy ledger migration cũ.

| Owner | Dòng business chuyển | Đối chiếu retained fields |
| --- | ---: | --- |
| Auth | 6.789 | SHA-256 khớp |
| Catalog | 3.317 | SHA-256 khớp; một resource mapping chuyển có validation |
| Learning | 1.815 | SHA-256 khớp |
| Payment | 878 | SHA-256 khớp, gồm năm alias tên cột provider-neutral |
| Platform | 2.520 | SHA-256 khớp, gộp Media và Notification |
| AI | 6 | SHA-256 khớp, giữ state/counter/quota nguồn |

Một dòng `knowledge_graph_state` đã retire chỉ giữ ở DB nguồn/backup theo hướng sản phẩm hiện hành; các ledger cũ cũng được giữ ở nguồn. Các bảng retired khác không có dòng cần chuyển. AI baseline tạo sẵn một authority row; importer ban đầu từ chối DB không rỗng, rollback. Sau kiểm tra chỉ có đúng seed mặc định và ledger baseline, đã dùng compare-and-set thay seed bằng nguyên row nguồn trong transaction, rồi đối chiếu hash; không xóa row hay reset accounting.

Runtime role của sáu DB đều: zero role memberships, không CREATE schema, không SELECT `_prisma_migrations`; read-only target guard exit 0 đủ sáu owner. Runtime/migration credentials tách riêng; giữ nguyên credential AI runtime cũ, không rotate secret cũ. ENV trước bind và toàn bộ manifest/report nằm trong thư mục private ignored. Cấu hình identity test giả được giữ khi bind; `pnpm dev:seed:accounts` exit 0 trên target mới, Auth khởi động sync 2 Admin, revoke 0.

Khởi động bằng `pnpm dev:services --built`, dùng volume PostgreSQL/Kafka hiện có; Kong reload cấu hình sáu owner. Web hiện có tiếp tục phục vụ. Lượt smoke quá sớm gặp Auth/Platform chưa listen (3 FAIL/10 PASS); sau khi đủ service, `RUN_SERVICE_SMOKE=true pnpm exec vitest run tests/integration/gateway-smoke.test.ts --maxWorkers=1` **13/13 PASS**, exit 0.

Lượt E2E đầu **3 FAIL**: hai fixture DLQ còn tạo Course theo contract Creator cũ (403), checkout assert manifest bằng helper đòi 200 ngay khi projection chưa xuất hiện (404). Đã giữ legacy helper cho callers khác, thêm fixture Content ARTICLE theo owner flow hiện hành và sửa poll manifest chấp nhận 404 tạm thời, vẫn đòi đúng sourceOrderId trước khi tiếp tục. Không đổi quyền production hay hạ business assertion.

Lượt E2E chạy lại trên DB/Kong/Kafka thật: Admin replay thành công **PASS** (46,3 giây), synthetic Kafka retry/DLQ **PASS** (1,6 phút). Checkout đi qua callback/fulfillment/reader nhưng gặp selector tên trang cũ; đã đối chiếu source, cập nhật đúng heading hiện hành “Nội dung Creator của tôi” và chạy lại riêng ca đó: **1/1 PASS**, exit 0 (1,6 phút, tổng lệnh 1,7 phút). Cả ba hành trình cuối cùng đều PASS, không skipped; không claim một lượt suite ba ca exit 0 vì lượt hai có 2 PASS/1 FAIL và lượt cuối chỉ chạy lại ca còn lỗi.

Retry case chứng minh hai retry 30 giây, DLT của hai consumer, failed-event/audit, Admin replay FAILED_AGAIN, không order/earning/entitlement sai. Replay thành công kiểm reader và reload Learner, Catalog signal và Platform notification. Checkout kiểm UI quote transport failure/recovery, concurrent order requests chỉ có một đơn, duplicate callback, manifest/entitlement pin đúng version, chuyển next/prev giữa Content, mở từ dashboard, Creator sửa Path không đổi snapshot đã mua, báo giá phần nội dung mới, free/shared registration không nhân đôi enrollment hoặc tạo order, refund/reference idempotent, thu hồi quyền paid Content và vẫn giữ quyền free Content độc lập.

Fixture audit/history được giữ; account/course/path riêng được suspend/archive qua owner lifecycle. Sau lượt cuối đã kiểm tra và suspend thêm hai account riêng còn ACTIVE từ lượt fail sớm bằng Auth owner API; không xóa dòng. Ba order mới trong task được giữ: hai COMPLETED từ các lượt test dừng trước refund, một REFUNDED từ lượt PASS cuối; không xóa receipt/audit/earning/entitlement để làm sạch bằng chứng. IDs nằm trong private cutover manifest `payment-post-cutover-orders.private.json` và cleanup manifest.

Chạy lại Payment unit **29 files / 250 tests PASS**, seed-identity regression **12/12 PASS**, Web `tsc --noEmit` exit 0. Các kết quả unit không thay thế runtime/provider acceptance. Thêm vào checkout E2E ba callback bị từ chối (thiếu HMAC, sai chữ ký, timestamp cũ có chữ ký hợp lệ) phải HTTP 401 và order vẫn PENDING trước callback valid.

Các lệnh E2E cuối dùng `E2E_DISABLE_ARTIFACTS=true` và config `tests/e2e/playwright.config.ts`. Lượt hai chạy ba file `tests/e2e/admin/admin-payment-dlq-replay.spec.ts`, `tests/e2e/admin/admin-payment-kafka-dlq.spec.ts`, `tests/e2e/creator/creator-path-bundle-checkout.spec.ts`; lượt cuối chạy riêng file checkout. Dùng browser Chromium thật, một worker, không retry tự động; video/trace/screenshot tắt để không lưu browser authentication. Playwright MCP `/login` cũng render, console 0 errors/1 logo warning; không dùng quan sát login shell thay bằng chứng hành trình đã đăng nhập trong maintained E2E.

Sau toàn bộ cutover/test, `verifySourcesUnchanged()` chạy lại read-only: **197 bảng / 15.522 dòng / toàn bộ hash nguồn unchanged**, exit 0. Runtime vẫn giữ sáu process owner, Web, Kong, Redis và volume PostgreSQL/Kafka hiện có. Không commit/push. Subagent GPT-6 Luna chạm usage limit trong bước cuối; main tiếp tục thực thi và review trực tiếp, không đổi model subagent để né giới hạn.

Không chạy nguyên suite finance cũ: reconciliation test scan/upsert findings phạm vi toàn cục; payout test dùng selectors/reauth contract lỗi thời và cleanup xóa accounting/history. Payout settlement/provider-money chưa nghiệm thu; callback Test Mode và refund reference synthetic không chứng minh SePay/ngân hàng settlement thật. Agent/provider LIVE không được dispatch trong task này.

## Inventory và chuẩn bị cutover — lịch sử

Người dùng xác nhận: tạo bộ DB mới, chuyển dữ liệu, giữ nguyên DB cũ để phục hồi, sau đó chạy lại chương trình và test Payment/UI/backend/DLQ. Chỉ dùng các endpoint Development và hạ tầng hiện có; không tạo project cloud hay stack thay thế.

Đã hoàn thành bảy bản sao lưu nguồn: Auth 6.824 dòng/20 bảng, Catalog 3.376/61, Learning 1.871/66, Payment 899/20, Media 252/2, Notification 2.284/7 và AI 16/21. Số dòng gồm cả ledger migration cũ. Mỗi nguồn có native PostgreSQL custom dump, kiểm tra danh mục bằng `pg_restore --list`, metadata và NDJSON lossless với SHA-256 từng bảng. Đây chưa phải bằng chứng restore thử toàn bộ dump. Các snapshot được lấy tuần tự khi các cổng owner không có listener; cần đối chiếu lại hash nguồn trước import để phát hiện writer khác.

Backup, cấu hình cũ và credential được giữ trong thư mục ignored `secrets/development-owner-cutover-20261130/`, ACL riêng tư. Không đưa chúng vào báo cáo hay Git. AI runtime role không có quyền đọc ledger; đã dùng credential migration Development hiện có, cùng endpoint nguồn, để hoàn thành backup đầy đủ. Không nới quyền runtime cũ. Toàn bộ DB nguồn còn nguyên.

Đã đọc lại **197 bảng / 15.522 dòng**, đối chiếu schema và SHA-256 từng bảng: toàn bộ nguồn **unchanged**, exit 0. Catalog có một resource mapping hợp lệ trong cả canonical draft/published; Learning có 295 journey events với trường legacy `goal_plan_id` đều null. Các outbox Payment/Learning đều PUBLISHED và notification đã DELIVERED; không có pending/claimed cần replay. AI không có attempt/reservation/job chờ; giữ nguyên authority và các request đã settled.

Người dùng tiếp tục yêu cầu tạo Admin mới rồi xác nhận seed dữ liệu fake. Đã cấu hình hai email Gmail synthetic cho hai canonical Admin Development fixtures trong ENV local, giữ mật khẩu Development hiện có và email mock; chưa seed DB trước khi import hoàn tất. Không đổi Gmail-only contract. Khi seed cập nhật email/thông tin xác thực của fixture, helper hiện thu hồi active sessions và refresh tokens, tăng `authVersion`; regression RED trước sửa, GREEN **12/12** trong `tests/tooling/development-identities.test.ts`. Unchanged identity giữ nguyên phiên/version. DB nguồn và backup vẫn giữ tài khoản cũ.

Media giữ nguyên thư mục bytes cũ qua `LOCAL_UPLOAD_DIR=../media-service/uploads` tính từ service Platform. Có 246 asset metadata, 203 local files khớp kích thước DB, 39 local objects thiếu đều PENDING với URL upload hết hạn; không thấy thiếu file của nội dung uploaded/processed trong nhóm kiểm tra. Có 205 file thực tế, gồm hai file không được các row nguồn tham chiếu. Đây là size/read-only inventory, chưa claim file SHA hay browser delivery PASS.

## Phạm vi và nguồn

Yêu cầu: phục hồi chương trình sau khi pull `main`, rà soát Payment, kiểm thử backend, UI, retry/DLQ và cung cấp bằng chứng phục vụ báo cáo. Không thực hiện thanh toán tiền thật, production, reset/xóa dữ liệu hoặc replay sự kiện lịch sử.

Checkout: `D:/DoAnTotNghiep/NexEdu-Multi-Agents-Platform`. Trong lượt làm việc, người dùng pull từ `298330d8` tới `e0369d18` (merge PR #48). Kết quả trước và sau thay đổi source phải phân biệt; kết quả lịch sử không thay kết quả chạy lại trên phiên bản mới.

Contract: `AGENT-POLICY.md`, `docs/decisions/ADR-003-narrow-kafka-scope-and-outbox-dlq.md`, `ADR-004-payment-model-reframing-reconciliation.md`, `ADR-011-sepay-and-google-oauth-boundaries.md` và checkpoint Phase 3 Development Closure Continuation ngày 2026-11-28 trong database master plan.

## Luồng Payment đối chiếu từ source

Learner tạo checkout qua Web server action → Kong xác thực actor → Payment kiểm Course/version hoặc quote Creator Path, tính giá từ dữ liệu owner, tạo order PENDING và hướng dẫn Test Mode. Browser/redirect không có quyền xác nhận thanh toán. Chỉ webhook raw-body HMAC hợp lệ, timestamp phù hợp, đúng chiều tiền vào, tài khoản nhận, mã đơn và số tiền mới được xử lý xác nhận.

Payment khóa aggregate và ghi receipt duy nhất theo provider/transaction ID, order completion, order events, earning hold, webhook audit và outbox trong transaction của chính Payment. Worker chuyển event tới Kafka; Learning cấp entitlement/version/manifest theo consumer idempotent, rồi phát enrollment event để Catalog/Platform cập nhật projection/notification. UI phải phân biệt đã thanh toán với đã có quyền học và chỉ mở reader khi Learning xác nhận quyền.

Webhook HTTP 200 `{ success: true }` là acknowledgement cho SePay, không tự chứng minh order đã COMPLETED: giao dịch sai tài khoản hoặc không khớp đơn cũng có thể được ACK và đưa vào audit/reconciliation. Test thành công phải đọc lại order, receipt và entitlement thay vì chỉ assert HTTP 200.

Lỗi publish outbox do Payment quản lý; lỗi xử lý integration event sau retry do Learning lưu trong DLQ. Admin replay phải tới đúng consumer owner, giữ audit và kiểm tra postcondition trước khi báo phục hồi thành công. Vì không có distributed transaction giữa các owner, receipt/order COMPLETED và entitlement có thể tạm thời chưa đồng thời xuất hiện; outbox, retry, DLQ và reconciliation xử lý khoảng lệch này.

Đây là mô tả implementation/contract sau đọc source, chưa tự chứng minh real execution của từng bước trên máy hiện tại.

## Chẩn đoán đã xác nhận

1. Shared package build bị cũ: source `@lms/nestjs-common` đã xuất `readRuntimeSystemConfig`, `verifyAdminCapability`, `consumeAdminReauthProof` nhưng `dist` trên máy chưa có. Import module Payment trước bootstrap tái hiện `SyntaxError: Named export 'consumeAdminReauthProof' not found`. Lượt unit Payment đầu có 33 lỗi tại cùng dependency, không phải 33 lỗi nghiệp vụ độc lập.
2. Notification cũ thiếu export `createDirectAdminNotificationSchema` từ bản build cũ của `@lms/types`. Đã build lại `types` và `nestjs-common`, exit 0; import module Payment sau sửa thành công. Course và Learning từng phục hồi health HTTP 200 qua Kong bằng watcher hiện hữu. Health không chứng minh payment end-to-end.
3. Sau pull, source hiện hành là sáu owner, có Platform thay Media/Notification, schema Payment dùng các cột provider-neutral. Cấu hình local vẫn là bảy owner và Prisma client cũ. Các kiểm tra target theo source mới từ chối cấu hình này; chưa được dùng cho test ghi dữ liệu trên source mới.
4. Truy vấn chỉ đọc trên đúng endpoint lấy từ từng `.env` Development cho thấy Auth/Learning/Payment/AI/Media/Notification hiện chỉ có `neondb` và `postgres`; PostgreSQL local chỉ có `course_db` và `postgres`. Chưa thấy các database `nexedu_*` trên những endpoint đang cấu hình. Payment đang có `orders.vnp_txn_ref`, chưa có `orders.payment_code`.
5. Đã chạy `pnpm install --frozen-lockfile --ignore-scripts`, exit 0, đồng bộ dependency theo lockfile mới. `pnpm prisma:generate:core` và `pnpm prisma:generate:ai` exit 0, sinh client Prisma 6.19.3 cho cả sáu owner, không kết nối/mutate database. Web chạy lại bằng wrapper hiện hữu với Next.js 16.4.6; `GET /login` HTTP 200. Trang login render được chưa chứng minh đăng nhập hoặc payment thành công.
6. `pnpm build:shared` exit 0 cho cả bảy shared packages theo thứ tự dependency. Đã tạo ignored `services/platform-service/.env` từ 28 cấu hình còn phù hợp của Media/Notification; giữ shared internal secret hiện có, bỏ SMTP/Gmail đã retire, giữ email mock và không gán URL database cũ. Platform cùng các worker của nó vẫn chưa bật trên máy này vì chưa có target mới. ENV nguồn được giữ nguyên; đây là cấu hình chờ bind, không phải Platform-ready evidence.

Không tạo database, đổi schema, reset, seed lại toàn bộ hoặc xóa dữ liệu trong các bước chẩn đoán trên. Các target đã từng được guard xác minh trước pull không tự trở thành target hợp lệ sau pull.

### Tạm dừng process có target không tương thích

Sau khi cập nhật shared/Prisma, watcher cũ có thể tự khởi động code mới nhưng vẫn đọc `.env` trỏ vào schema cũ. Để tránh ghi dữ liệu sai, đã xác minh path, PID/start time và dừng riêng hai nhánh Payment (`20188 → 29168 → 12036`, cổng 3003) và Catalog (`15352 → 17524 → 24964`, cổng 3002). Hai lần dừng đều exit 0 và kiểm tra sau đó không còn process/listener tương ứng. Learning watcher `16124` đã tự thoát trước đó, cổng 3006 trống, không có thao tác kill Learning. Supervisor `14932`, Web, Kong, Kafka, PostgreSQL và các nhánh không liên quan được giữ nguyên. Không đổi provider configuration hoặc secret.

Đây là tạm dừng do target guard/schema không tương thích, không phải thu hẹp chức năng để đạt benchmark. Điều kiện khôi phục: có target hiện hành được người dùng chốt, xác minh database/schema/ACL và cấu hình owner; khởi động bằng runtime hiện có, rồi kiểm tra lại API, UI, worker và payment/DLQ theo đúng boundary.

Kiểm tra tiếp thấy AI watcher `21264` cũng chạy code mới với cấu hình legacy. Sau khi xác minh đúng checkout, `Nest --watch` và start time, đã dừng nhánh này cùng các child được quan sát (`13952`, `28232`) để ngăn tự khởi động lại trên target sai. Lệnh terminate thành công; lần đọc CIM ngay sau terminate còn thấy object tạm thời, lần kiểm tra tiếp không còn các PID đó và cổng 3007 trống. Không có bằng chứng xác nhận graceful drain nên không claim drain PASS; không sửa journal/reservation, không replay. Snapshot cuối chỉ thấy các cổng 3000, 8000, 9092, 5433 trong nhóm được kiểm tra; supervisor cũ không còn được quan sát sau khi các nhánh kết thúc, không có lệnh kill supervisor.

## Ma trận tại checkpoint trước cutover — lịch sử

| Nhóm | Nội dung cần chứng minh | Trạng thái |
| --- | --- | --- |
| Khởi động | Đúng dependency/Prisma client, owner target, Web và Kong tới sáu owner | Shared + sáu owner build PASS; Web login render 200; runtime DB-bound chưa nghiệm thu |
| Checkout | Giá/version do server xác định, quote còn hạn, tạo đúng một order, owner-only read/continue | Trong full Payment unit 250/250 PASS; real UI chờ target |
| Webhook | Raw HMAC, timestamp, chiều tiền, tài khoản, code, số tiền nguyên; không trust redirect | Trong full Payment unit 250/250 PASS; callback qua runtime mới chưa chạy |
| Atomicity/idempotency | Receipt, completion, earning, audit, outbox; duplicate không nhân đôi business effect | Unit PASS; actual DB transaction/receipt/entitlement chưa nghiệm thu |
| Fulfillment | Order hoàn tất khác entitlement; đúng version/manifest, reload UI, learner mở bài học | Chưa chạy trên target mới |
| Retry/DLQ | Ba lần xử lý, hai retry bền vững cách 30 giây; invalid payload và không cấp quyền sai | Unit regression PASS; real Kafka chờ target |
| Replay/requeue | Đúng owner/role, trạng thái/audit, postcondition và chống duplicate | Unit regression PASS; UI chờ target |
| Finance liên quan | Earning, reconciliation, refund/payout trong giới hạn Development, không giả nhận tiền thật | Chưa nghiệm thu đầy đủ |

## Kiểm thử ban đầu và giới hạn

| Lệnh | Kết quả quan sát | Giới hạn |
| --- | --- | --- |
| `pnpm --filter @lms/payment-service test` | Exit 1; 29 files, 240 tests: 207 PASS, 33 FAIL | Lượt đầu trước khi đồng bộ dependency; không phải kết quả nghiệm thu cuối |
| `pnpm --filter @lms/kafka-client test` | Exit 0; 17/17 PASS | Unit; không chứng minh Kafka runtime |
| `pnpm exec vitest run tests/architecture/sepay-gateway-contract.test.ts` | Exit 0; 2/2 PASS | Static gateway contract; không phải public webhook E2E |
| Learning DLQ/consumer subset qua package test script | Exit 0; 5 files, 26/26 PASS | Lượt trước khi xác minh target mới; unit/fixture, không claim real DB/Kafka acceptance |
| `pnpm --filter @lms/payment-service test -- test/order/order.sepay.contract.test.ts test/order/creator-path-order.test.ts` | Exit 0; 2 files, 42/42 PASS | Unit sau sửa trên `e0369d18` + local diff; owner-config/Auth HTTP được mock có chủ đích |
| `pnpm --filter @lms/payment-service test` — lượt chạy lại hiện tại | Exit 0; 29 files, **249/249 PASS** | Unit trên source hiện hành + local diff sau đồng bộ dependency; không thay cho real DB/Kafka/UI |
| `pnpm --filter @lms/kafka-client test` — lượt chạy lại hiện tại | Exit 0; 1 file, **17/17 PASS** | Unit trên toolchain hiện tại; không claim broker runtime |
| `pnpm --filter @lms/<owner>-service build` lần lượt Auth, Catalog, Learning, Payment, Platform, AI | Cả **6/6 lệnh exit 0** | Nest compile và copy Prisma client; không chứng minh DB schema/ACL, auth hoặc runtime nghiệp vụ |
| `pnpm --filter @lms/platform-service run test test/notification/notification-events.service.test.ts --maxWorkers=2` | Exit 0; 1 file, **17/17 PASS** | Projection payment/enrollment/earning/payout và duplicate notification; Prisma/Auth/email mocked |
| `pnpm --filter @lms/payment-service run test test/order/creator-path-order.test.ts --maxWorkers=2` | Exit 0; 1 file, **11/11 PASS** | Thêm coverage Catalog tạm unavailable: quote chưa bị tiêu thụ, không tạo order, phục hồi tạo đúng một order |
| `pnpm --filter @lms/payment-service run test --maxWorkers=2` — kết quả cuối | Exit 0; 29 files, **250/250 PASS**, không skipped | Lượt chạy sau toàn bộ thay đổi Payment; unit/mock, không phải real DB/Kafka/UI |
| `pnpm --filter web-client exec tsc --noEmit` sau Next typegen | Exit 0 | Web source typecheck; không phải UI journey |
| Playwright MCP fresh `/login` | Form render, HMR connected, 0 console errors; 1 logo aspect-ratio warning | Web shell không đăng nhập; không có payment/Kong journey |
| `pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/admin/admin-payment-dlq-replay.spec.ts tests/e2e/admin/admin-payment-kafka-dlq.spec.ts tests/e2e/creator/creator-path-bundle-checkout.spec.ts --list` | Exit 0; nhận diện **3 test / 3 file** | Chỉ discovery/parse; **0 test E2E được thực thi**, chưa có fixture DB được tạo |

Các lệnh build đã chạy tuần tự: `pnpm --filter @lms/auth-service build`, `pnpm --filter @lms/catalog-service build`, `pnpm --filter @lms/learning-service build`, `pnpm --filter @lms/payment-service build`, `pnpm --filter @lms/platform-service build`, `pnpm --filter @lms/ai-service build`. Lần gọi Platform test bằng alias `pnpm test` kèm worker option bị pnpm từ chối trước Vitest; lệnh `run test` ở bảng là lần thực chạy thành công, không có assertion bị bỏ qua để sửa lỗi CLI.

Hai regression checkout mới đã RED trước sửa vì response khi `sepay_enabled=false` chứa thông tin provider/configuration. Đã đổi ba response thông báo sang hằng thông báo an toàn sẵn có; giữ HTTP 503, chặn tạo order và không thay đổi gate thanh toán.

Coverage bổ sung: Creator Path DLQ dispatch đúng earnings owner, từ chối owner/topic sai, không lộ lỗi nội bộ khi replay thất bại; outbox giữ event identity qua các lần publish lỗi cách 30 giây, dừng tự động sau lần thứ ba (tick thứ tư không publish), invalid payload không được publish, manual requeue kiểm domain precondition và compare-and-set trạng thái FAILED.

Phân biệt bộ đếm: Payment outbox `retryCount=3` là ba lần publish thất bại; Kafka consumer `x-retry-count=2` sau hai retry tương ứng tổng cộng ba lần xử lý (lần đầu + hai retry). Không dùng hai bộ đếm này như cùng một metric. DLQ fixture được seed thủ công cũng không chứng minh số lần xử lý tự động.

Web TypeScript lần đầu sau pull phát hiện generated `.next/types/validator.ts` cũ còn tham chiếu 20 route đã bị xóa trên main. Đã sinh lại route types bằng Next.js hiện hành và chạy lại TypeScript exit 0; không khôi phục route đã retire và không hạ typecheck để lấy PASS.

## An toàn của bộ E2E — checkpoint chuẩn bị trước cutover

Suite finance cũ có thao tác stop/start `catalog-postgres`, gọi retention prune Payment outbox theo phạm vi toàn cục và cleanup audit/history. Không chạy nguyên trạng trên runtime của người dùng. Đã chỉnh các test liên quan để dùng fixture riêng, giữ receipt/audit/history cần bảo toàn và không gây outage dùng chung.

Bộ test đã được chỉnh và review thành ba boundary riêng, cả ba chỉ mới qua discovery/parse, **NOT RUN** trên DB:

- `tests/e2e/creator/creator-path-bundle-checkout.spec.ts`: quote/order từ UI, local signed Test Mode callback + duplicate, manifest/version, reader và refund. Thay shared database outage bằng một lần abort transport của quote server action để kiểm tra lỗi hiển thị, không tạo order/stale action và phục hồi; đây là fault injection ở UI, không giả response backend. Coverage backend Catalog-unavailable được giữ bằng unit riêng, lần đầu không tạo order/không tiêu thụ quote, lần sau phục hồi đúng một order.
- `tests/e2e/admin/admin-payment-kafka-dlq.spec.ts`: sự kiện Kafka synthetic schema-valid, CourseVersion DRAFT của run, hai consumer Learning/Payment earnings, hai retry 30 giây và DLT/failed-event, không entitlement/order/earning; Admin replay thất bại phải giữ audit và không cấp quyền. Path/order reference là synthetic; không có callback/provider payment trong ca này.
- `tests/e2e/admin/admin-payment-dlq-replay.spec.ts`: Learning DLQ fixture được seed có chủ đích, Admin replay thành công, đọc lại enrollment/outbox/Catalog signal/Platform notification và learner reader/reload đúng version. Không gọi global TTL prune, không xóa audit/history; resource IDs được annotation và account/course được suspend/archive qua owner khi kết thúc.

Phân biệt trong báo cáo cuối: signed webhook tự tạo là synthetic SePay callback; service/database/Kafka thật chỉ chứng minh các boundary thực chạy. Không gọi callback synthetic là SePay-originated/provider settlement. Nếu dùng DLQ seeded để test UI replay, phải ghi rõ khác với sự kiện tự đi qua retry tới DLQ.

## Kế hoạch trước cutover — đã được thực thi, xem kết quả ở đầu báo cáo

- Chốt target Development đúng schema mới hoặc phương án chuyển dữ liệu được người dùng cho phép; ghép cấu hình Media/Notification cần thiết vào Platform, giữ ENV riêng của các owner khác.
- Source-only dependency/client repair, các regression Payment, review, sáu owner builds và Web typecheck đã hoàn tất; không cần lặp lại nếu source không đổi. Chỉ mở lại bước này khi có thay đổi/failure liên quan trong quá trình bind target và real E2E.
- Chạy hành trình Payment/UI/Kafka/DLQ/replay trên runtime và target đã guard xác minh; ghi lệnh, số test, IDs fixture, kết quả, dữ liệu giữ lại và giới hạn.
- Cập nhật tài liệu này bằng kết quả cuối; chỉ ghi PASS cho các assertion thực sự chạy thành công.

### Hai phương án trước khi người dùng duyệt phương án 2 — lịch sử

1. Nếu nhóm đã có database của release mới: nhận cấu hình owner đúng quyền, xác minh từng endpoint/database/schema/role và schema baseline trước khi bind. Không cần tạo DB hoặc di chuyển dữ liệu local cũ.
2. Nếu dùng dữ liệu Development trên máy hiện tại: cần phạm vi chuyển dữ liệu được duyệt riêng. Phương án review gồm sao lưu và kiểm inventory của bảy nguồn hiện có; tạo đúng các target `nexedu_auth`, `nexedu_catalog`, `nexedu_learning`, `nexedu_payment`, `nexedu_platform`, `nexedu_ai` trong hạ tầng đã chọn; thiết lập runtime/migration role và ACL theo release; chuyển dữ liệu owner theo mapping giữ nguyên ID/receipt/order/ledger/audit và hợp nhất nguồn Media/Notification vào Platform; đối chiếu tính toàn vẹn trước cutover; đổi ENV/Kong/process sang target mới; chạy regression thực và giữ toàn bộ nguồn cũ để phục hồi. Chưa thực thi provisioning, thay quyền, import hay cutover này. Không thể thay bằng thao tác sửa pathname URL, `db push`, `migrate reset` hoặc seed rỗng để lấy PASS.
