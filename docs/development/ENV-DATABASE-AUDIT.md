# NexEdu Development Database V2 & Legacy Cleanup Audit

Ngày: 2026-10-11. Authority: [Master Plan](../roadmap/MASTER-PRODUCT-PLAN.md), đặc biệt §8–10. Initial audit scope was development recovery and ENV before R4 authorization; the latest R4 Course runtime state is in the dated update below. No production operation, human study or provider-money operation was authorized.

## Cập nhật runtime Course cho R4 — 2026-10-11

- Course development runtime hiện dùng database local Compose tại `127.0.0.1:5433/course_db`, được giữ trong volume hiện hữu `olms-microservices_postgres-course-data`; Course V2 và V1 recovery config không còn là active runtime target. Hai lần restart Course DB và lần stop/start có kiểm soát trong technical outage scenario giữ nguyên fingerprint MD5 của hai cột canonical JSON `5903b58d9a95e1dd6ab5f143613ca219`, revision `1`, status `PUBLISHED` và `publishedAt` `2026-10-11 09:15:51.35`.
- Course local giữ đủ 42 migrations; canonical draft/publication hash `872cf2bbca22a1c805a8e3fb4c79faf4571f21bdf880407a888a1b75916611a0` và counts 70 roadmaps, 139 Items, 366 placements, 248 relations, 213 resources, 284 sources. V2 `53000` là giới hạn truy cập recovery lịch sử, không phải target thay thế cho runtime; không reset volume hoặc chạy broad canonical reseed.
- `services/course-service/.env.example` phản ánh local development target. `.env.example` root ghi boundary Compose không có variable interpolation và giữ credentials trong owner ENV. Các con số lịch sử bên dưới tiếp tục mô tả checkpoint 2026-10-11 trước R4, không phải inventory của local Course runtime hiện tại.
- Local recovery dump độc lập trong ignored `tmp/r4-development/recovery/course-local-after-cutover.dump`:743.553 bytes, SHA256 `e3f834745d61dc885d8ae6e449c774bef45f7500709daaf2dc00cca76db12c1e`, `pg_restore --list` hợp lệ410 entries. Backup bảo toàn local schema/catalog hiện tại; không phải historical V1/V2 restore. Course/CourseVersion hiện0, không tạo IDs thay thế; nguồn recovery/credentials V1/V2 vẫn giữ nguyên.
- Đã bỏ tự động `pnpm seed` khỏi `setup`; daily/bootstrap/setup/E2E không reseed/reset canonical. Small updates dùng incremental editorial workflow. Heavy Item/personal Next links tắt prefetch để giảm tải snapshot/query ngoài thao tác người học.

## Lịch sử checkpoint checkout chính — R3 và cleanup development ENV trước R4

Phần bên dưới là checkpoint recovery trước khi tích hợp R3; các nhận định “chỉ trong worktree”, “chưa xóa local values” và “R3 PARTIAL vì UI chưa bàn giao” là lịch sử. R3 logic hiện đã tích hợp vào Web 3000 và sáu services chính, giữ các thay đổi visual của Agent UI. Acceptance hiện tại nằm ở [R3 checkpoint](../../tasks/audits/roadmap-centric/R3-TECHNICAL-CHECKPOINT.md).

- Đã bỏ 23 keys khỏi root active `.env`: 16 owner/AI/Community DB URLs, hai Redis aliases, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `NEXEDU_M2_ADMIN_PASSWORD`, `M4_CREATOR_EMAIL`, `M4_CREATOR_PASSWORD`. Owner DB/cache tiếp tục lấy từ service files. Các bản root Payment/Media/Notification URL khác owner được loại khỏi active precedence; không sửa database hoặc xóa history.
- `GEMINI_MODEL` có consumer Learning: giá trị cũ đã chuyển sang Learning owner và recovery. Owner DB/cache values được giữ nguyên trong ignored `.env.config-recovery`; V1 recovery files giữ nguyên. Không revoke provider keys.
- Đã bỏ Learning `AI_SERVICE_URL` và Web `NEXT_PUBLIC_COMMUNITY_PREFIX`/`NEXT_PUBLIC_QA_PREFIX` sau kiểm tra không còn consumer; gom sáu Web keys trùng về `.env.local`. Local ENV được nhóm theo process, database, shared contracts và providers, không thêm configuration framework.
- Giữ stable E2E identities, root Gemini/Groq benchmark compatibility, Auth Google/JWT/Redis, Cloudinary/storage, Payment sandbox/outbox và các Course/Learning AI/STT safe-off adapters. Source scan xác nhận consumer của các owner keys còn lại. Không bật AI/STT hoặc real-money operation.
- Sau restart normal development runtime: sáu `/readyz` 200, Kong/Neon smoke PASS; Course V2 endpoint giữ `ep-quiet-smoke-b3mectpw`. Compose development và production-example config validation PASS; không start production. Cloudinary read-only ping `ok`, Google capabilities 200 và OAuth start redirect 302. Provider/OAuth/storage/Payment/Notification contract tests 122/122, tooling/architecture/ENV tests 87/87 PASS.
- Không claim SMTP delivery (credentials chưa cấu hình), full Google callback, AI generation, real provider settlement hoặc purchased historical Course delivery. Course V1 quota `53000` và exact historical recovery vẫn outstanding; không broad seed/reset hoặc tạo IDs thay thế. Human usefulness/effectiveness/capacity/WTP: **HUMAN VALIDATION PENDING**.

## Đã thực hiện

- Course V2 do người dùng cung cấp đã kết nối bằng READ ONLY; ban đầu không có bảng public, dung lượng 7.716.864 bytes. Đã áp dụng đủ 42 migrations Course, không failed/incomplete; generate Prisma và build shared packages/Course thành công.
- Dùng một Course Service hiện tại tại port 3002, không thêm service/API hoặc runtime V1 song song. Development target pin đúng endpoint V2, database `neondb`, schema `public`; không suy đoán project/branch metadata.
- Khôi phục canonical dataset qua [importer](../../scripts/roadmap-centric/import.ts), Kong và owner draft → reviewer development riêng → publish. Hash `83e90fc7d270d0f1e449ee9d00bd73c48b856299775477b7528c7bc405641c01` khớp source. Giữ exact IDs: 70 roadmaps, 139 Items, 305 placements, 191 relations, 213 resources, 284 sources; public projection có 20 PREVIEW roadmaps. Draft visibility và access policy giữ nguyên.
- Sau health, migrations, canonical checks, R1 integration 4/4, R2 E2E 7/7 và R3 integration 4/4: đồng bộ Course development ENV của checkout chính và worktree R3 sang V2. Chỉ đồng bộ ENV/tooling đã review, không copy UI source, commit hoặc merge worktree. Worktree `cc1e` không có ENV/không active nên không bootstrap.
- V1 project được giữ nguyên. URL V1 được bảo toàn trong ignored recovery ENV; không xóa credentials. Dung lượng V2 checkpoint sau restore: 16.375.808 bytes; catalog state: 1.
- Invalidate chọn lọc ba cache Course/category cũ; kiểm tra còn 0 key trong đúng hai namespaces. Không flush Redis, không sửa session/media keys hoặc business rows.
- Chuẩn hóa ENV ownership và đồng bộ ba regression tests tooling vào checkout chính. Guard database từ chối hostname Neon chèn nhãn giả; 20/20 ENV tests tại checkout chính PASS. Local credentials cũ vẫn được giữ cho recovery/compatibility, không revoke.
- Nhóm Auth/Payment/Media/Notification watcher bị dừng khi tooling thay đổi; đã build và khởi động lại bằng normal `start`. Course/Learning và Web R2 của Agent UI giữ nguyên. Sáu service kiểm tra lại `/readyz` trả 200.
- Chỉ trong worktree R3: sửa hydration loading/guest và provider draft remount toàn trang lúc login. Draft reset theo actor trước khi descendants render, giữ LoginForm/navigation liên tục; independent review không còn material finding. Không chuyển source UI R3 vào checkout redesign.

**Đây là canonical recovery từ repo, không phải full migration V1.** V1 vẫn trả SQLSTATE `53000` trước khi query/export. V2 hiện có 0 Course, 0 CourseVersion, 0 LessonVersion. Không chạy broad `dev:seed`, `seed:canonical` hoặc `dev:reset`; không tạo IDs thay thế. Purchased/legacy Course delivery chưa khôi phục và không được claim PASS. READ ONLY checkpoint cuối: 15.245.312 bytes, 42 migrations finished và 0 incomplete.

## Database disposition

Inventory mới bằng READ ONLY, chỉ aggregate counts/dung lượng; không lấy nội dung cá nhân hoặc secrets.

| Target | Fresh checkpoint | Disposition |
|---|---|---|
| `DATABASE_URL_COURSE` V1 trước cutover | Quota `53000`, không đo được dung lượng | **ARCHIVE / KEEP recovery**: giữ project và credentials để export exact data khi truy cập được. |
| Course V2; nguồn `.env.v2`, active owner `DATABASE_URL` tại thời điểm inventory | 16.375.808 bytes, 42 migrations, canonical recovery | **ARCHIVE / KEEP recovery**: historical endpoint vẫn trả `53000`; giữ config/historical data làm recovery, không dùng làm runtime target. Course development hiện tại dùng local Compose DB theo cập nhật R4 ở trên. |
| `DATABASE_URL_LEARNING` | 15.130.624 bytes, 38 migrations | **KEEP**: enrollment/version pins, evidence/certificates, R3 progress, Q&A/community/moderation. |
| `DATABASE_URL_AUTH` | 10.821.632 bytes, 20 migrations | **KEEP**: identity/session/OAuth/support/outbox. |
| `DATABASE_URL_PAYMENT` | 9.617.408 bytes, 18 migrations | **KEEP**: order/version pins, entitlement, ledger, provider replay/outbox/payout history. |
| `DATABASE_URL_MEDIA` | 7.831.552 bytes, 3 migrations | **KEEP**: protected assets, metadata/storage và Course/lesson references. |
| `DATABASE_URL_NOTIFICATION` | 8.036.352 bytes, 4 migrations | **KEEP**: inbox/idempotency/event consumers. |
| `DATABASE_URL_COMMUNITY` | 8.134.656 bytes; 6 tables, 2 migration rows; posts 9, questions 7, answers 5, upvotes 0 | **ARCHIVE**: database lịch sử riêng, không còn service/consumer trong source repo. Chưa đủ căn cứ xóa dữ liệu. |

Không có cơ sở **CONSOLIDATE** owner schemas hoặc **REMOVE CANDIDATE** database/project. Sáu services sở hữu database riêng; contract liên service dùng API/Kafka. Config Community/AI không có consumer là remove candidates cho ENV, không phải quyền xóa project.

Community feature vẫn active trong Learning: [AppModule](../../services/learning-service/src/app.module.ts), [Community controller](../../services/learning-service/src/community/community.controller.ts), Web callers và Kong còn read/write/moderation. Không có standalone Community Service. Database Community cũ và Community feature trong Learning phải được phân biệt.

## Bảo toàn dữ liệu và recovery gaps

| Nhóm | Quyết định |
|---|---|
| Canonical Roadmaps/Items/groups/relations/branches/resources/provenance | Restore từ [dataset](../../scripts/roadmap-centric/dataset.ts) và [corpus](../../tasks/audits/roadmap-centric/CANONICAL-CORPUS.json) đã kiểm chứng, giữ stable IDs và một canonical model. |
| Draft/editorial state vận hành V1 | Chưa có export. Review/publish source trên V2 không khôi phục lịch sử chỉnh sửa hoặc state riêng của V1. |
| Course/CourseVersion/SectionVersion/LessonVersion/published content | Phải chuyển nguyên trạng từ V1 hoặc exact-ID backup hợp lệ. Chưa khôi phục; không suy từ title hoặc publish seed với IDs mới. |
| Media/uploads/transcripts | Giữ Media DB và storage; `mediaAssetId`, `courseId`, `lessonId` phải khớp exact recovery. Chưa xác minh delivery cho Course versions thiếu. |
| Learning/Payment/Auth/Notification | Không reset/xóa/migrate lịch sử; giữ external refs, pinned evidence, ledger và replay obligations. |
| Foundation recovery JSON | Nguồn exact GoalPack history giới hạn, không phải Course backup. Broad canonical seed còn ghi Learning/producers nên chưa chạy. |
| Test/seed cũ | Chỉ cleanup sau khi xác định scenario owner/dependencies. Task này không xóa business rows. |

Fresh inventory references: Learning có 20 enrollments trỏ 11 Course / 15 CourseVersion; 12 completion decisions trỏ 6 CourseVersion; 5 certificates trỏ 4 CourseVersion; 13 resume states trỏ 13 LessonVersion; 38 Questions trỏ 12 Course / 2 CourseVersion. Payment có 14 orders trỏ 10 Course / 5 CourseVersion. Media có 12 assets trỏ 7 Course / 4 Lesson. Counts từng bảng không phải unique union. ADR-006/007/011 bảo vệ immutable published IDs, pinned access/evidence và historical replay; không thể tái tạo đầy đủ từ references rời rạc.

## ENV architecture và precedence

| Boundary | Nguồn cấp thực tế và ranh giới |
|---|---|
| Root development | Ignored `.env`: Kong rendering, orchestration/shared defaults, integration/E2E identities/endpoints. [Root example](../../.env.example) không còn yêu cầu duplicate DB/provider credentials. Root không tự inject toàn ENV vào services. |
| Owner services | `services/<owner>-service/.env`; `main.ts` import local loader đầu tiên, đọc CWD `.env`, shell/CI thắng file. Pnpm workspace chạy đúng owner CWD. DB/provider secrets thuộc owner. |
| Prisma/tooling | Schema dùng `DATABASE_URL`/`DIRECT_URL`. [Resolver](../../scripts/lib/development-targets.mjs) kiểm tra development/exact endpoint/database/schema trước write. Bounded command chọn owner-specific shell URL, generic override, rồi owner file; startup gate dùng owner files. Child được inject verified URL và lọc credentials sibling. |
| Compose development | [Compose](../../docker-compose.yml) chạy Kafka/Kong; root ENV chỉ phục vụ interpolation/rendering, không inject toàn root. Không đổi stack của Agent UI. |
| Compose production source | Selected `.env.production` và owner `env_file`; shell thắng interpolation file; explicit `environment` thắng container `env_file`. Course HTTP/worker dùng cùng owner file. Web không nhận backend env_file. Chỉ validate config, không deploy/restart production. |
| Frontend | Next đọc `apps/web-client/.env.local`; shell/CI thắng file. `GATEWAY_URL`/`AUTH_COOKIE_DOMAIN` server-only; `NEXT_PUBLIC_*` public và baked tại build. [Web example](../../apps/web-client/.env.example) tách rõ hai nhóm. Normal `dev:web` lọc inherited DB/provider/test credentials trước Next. |
| Tests | Identity helper chỉ nạp `NODE_ENV`, `GATEWAY_URL`, `E2E_*` và hai password aliases. Không nạp whole root DB/provider/Kong secrets. Playwright `E2E_START_WEB` đi qua normal `dev:web`; tests vẫn gate owner DB targets. |
| Worktrees | ENV ignored theo từng checkout; root sở hữu redesign, `9dbb` sở hữu R3. Đồng bộ config/tooling có kiểm tra concurrent modifications, không merge/copy presentation files. |

Turbo mặc định strict ENV mode; không claim mọi shell secret bị truyền xuống services. Confirmed gaps đã sửa: helper whole-root load và DB-command child giữ sibling credentials. `.dockerignore` loại local ENV khỏi image, Next config không inject secrets. Không phát hiện đường expose DB credentials ra browser trong source/runtime đã kiểm tra.

## Cleanup inventory

| Keys/modules | Disposition và tác động |
|---|---|
| Owner DB URLs, Auth JWT/Google OAuth/session Redis, shared Kong/internal/Kafka | **KEEP**. Không revoke/reset real secrets; shared internal secret giữ API contract. |
| Course/Media cache Redis; Media local/Cloudinary/S3/delivery secret; Notification SMTP | **KEEP** runtime hoặc optional compatibility; không chuyển vào frontend. |
| Payment SePay/sandbox parity, checkout/refund/payout gates, reconciliation/outbox | **KEEP**, real-money safe-off giữ nguyên. Không gọi provider tiền thật. |
| Course STT/draft assistance/OpenAI/Deepgram/Gemini/Groq; Learning practice coach | **KEEP safe-off / DEFER promotion**. Có adapter/historical consumers, không coi là dead code hoặc bật provider. |
| `AI_SERVICE_URL`, `GEMINI_FALLBACK_MODEL`, `NEXT_PUBLIC_COMMUNITY_PREFIX`, `NEXT_PUBLIC_QA_PREFIX` | **REMOVE CANDIDATE config**: không active consumer tìm thấy. Đã bỏ unused frontend declarations khỏi example; chưa xóa shared local values. |
| Root `DATABASE_URL_AI/COMMUNITY`, `DIRECT_URL_AI/COMMUNITY` | **REMOVE CANDIDATE config**; historical DB/data vẫn giữ. Không xóa credentials/project. |
| Root owner DB/Redis duplicates | Normal runtime lấy owner files; examples đã chuẩn hóa. Local compatibility copies giữ lại, chưa tự xóa credentials. |
| `M4_CREATOR_*`, `NEXEDU_M2_ADMIN_PASSWORD` | Candidate obsolete aliases. `E2E_*`, `NEXEDU_DEMO_PASSWORD`, `NEXEDU_P2_TEST_PASSWORD` còn normal seed consumers nên **KEEP**. |
| Root Gemini/Groq credentials cho frozen benchmark | **KEEP historical compatibility**: benchmark/recovery scripts còn đọc credential file riêng/root; không sửa frozen runner để di chuyển keys, không rerun provider benchmark. |
| Goal/Pack/Knowledge/Path, assessment/mastery/certificates, Community/Q&A/old URLs | **MERGE/REMOVE active direction**, **KEEP compatibility/history** theo Master Plan. Không retire API/module/table trong recovery task. |
| Enrollment/transcript workers; owner outbox/Kafka retry/DLQ | **KEEP** active jobs. Safe-off/provider label không chứng minh dead code. |

Các examples được bổ sung ownership, frontend public/server distinction, optional Learning provider credential và Payment sandbox/process flags. Credential values không có trong source, Git hoặc báo cáo. Lỗi Vitest import CRLF tại hai frozen benchmark runners trong worktree được khắc phục bằng restore exact byte representation từ canonical checkout; không thay source semantics/protocol/historical evidence.

## Verification và giới hạn acceptance

- Course migrations 42/42; shared/Course build và generate PASS; sáu `/readyz` trả 200; Kong/Kafka healthy.
- Canonical validation/import/review/publish/public-projection check PASS; public Java API giữ PREVIEW, legacy Course list trả truthful empty thay vì cached V1 rows.
- Fresh final integration: **R1 4/4 và R3 4/4 PASS** qua Kong/Neon sau learner E2E, tổng 8/8 (198 giây). Kiểm Draft/access/editorial independence, stable IDs, actor isolation, invalid inputs, atomic CAS, branch-local context và public resume history; development mutations được khôi phục sau scenario. R1 timeout ban đầu do duplicate sequential shared Item reads đã sửa bằng dedup và concurrency tối đa 4, giữ assertions.
- R2 maintained E2E 7/7 PASS trên worktree R3 Web 3010; browser MCP xác minh public deep link, Vietnamese core/resources, drawer và 390px không overflow. Root redesigned Web 3000 cũng đọc catalog V2 được.
- `test:architecture` 117/117 và R3 focused tests 26/26 PASS; tooling 53/53, Roadmap/ENV loader 13/13 PASS. Hai provider R3 typecheck/lint PASS, focused draft/learner state 9/9. Compose development và base + production overlay với `.env.production.example` `config --quiet` PASS; Web wrapper chạy Next CLI thật PASS. Không claim production boot/deployment từ config validation.
- R3 learner E2E **5/5 PASS** trên Web 3010 sau sửa provider: draft qua route, status/local skip/private notes, multi-tab CAS và network recovery, login-return/outage, Continue/Resume và truthful required denominator. Targeted login-return/Continue 2/2 cũng PASS. Final integration chạy tuần tự sau E2E để tránh cùng actor mutation. **R3 vẫn PARTIAL ở final UI integration** vì Agent UI chưa bàn giao. Không claim historical Course delivery hoặc human validation PASS.

## Community / irreversible cleanup cần duyệt riêng

1. Retire promotional/new-write callers khi R6 được authorize và replacements đủ; giữ Q&A/moderation obligations hiện tại.
2. Export standalone Community nguyên IDs/content, checksum và thử restore; xác minh external consumers ngoài repo trước archive.
3. Xác định retention/access owner; archive config/database. Không dùng counts nhỏ để quyết định xóa.
4. Chỉ trình danh sách cụ thể để duyệt xóa project/history/business tables sau backup/restore verification. Task này không thực hiện xóa irreversible.

Không commit, merge hoặc deploy. Không đổi Master Plan direction. Course historical recovery và integration R3 với UI cuối vẫn phải được theo dõi riêng.
