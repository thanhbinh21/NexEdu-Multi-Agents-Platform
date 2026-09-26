# NexEdu — Master Product Foundation Audit & Implementation Plan

Baseline ban đầu: source/worktree được đọc ngày 25/09/2026. Checkpoint implementation mới nhất nằm dưới đây; source hiện tại là authority, findings ban đầu chỉ dùng truy vết.

Trạng thái: plan đã được rút gọn. Đây không phải runtime evidence, approval cho product implementation hoặc acceptance closeout.

Mục tiêu: giao Agent triển khai theo dependency, không audit lại toàn hệ thống ở mỗi task. Dùng normal development environment: services hiện có, Docker/Compose, Kong, Neon development DB và Playwright MCP. Không tạo infrastructure/test harness riêng khi normal path đủ; chỉ tách resource khi cần isolation hoặc clean state mà runtime hiện có không cung cấp. Không chạy giao dịch payment thật.

## Implementation checkpoint — 26/09/2026

Master plan **chưa hoàn tất acceptance**. Source đã được triển khai rộng, nhưng runtime và database evidence còn thiếu; các finding ban đầu phía dưới là baseline lịch sử, không mặc định là trạng thái source hiện tại.

| Task | Trạng thái hiện tại | Evidence / phần còn mở |
|---|---|---|
| T0 | `PARTIAL` | Exact-target read-only gate PASS cho đủ sáu allowlisted Neon development targets; migration status PASS, sáu schema đều up to date. Course Goal Pack tests PASS 24/24; seed architecture tests PASS 9/9; Course build PASS. Chưa deploy/no-op, reset, seed hoặc verifier vì F1–F4 source gates chưa hoàn tất. |
| T1 | `PARTIAL` | Gateway, dashboard, outbox, consumer, DLQ, entitlement, refund và publish source đã đổi; chưa có normal-stack journey chứng minh event convergence, authorization và recovery. |
| T2 | `PARTIAL` | Seed yêu cầu COURSE_COMPLETION và authored outcome→lesson maps; canonical course items vẫn generic. Workload vẫn là chuỗi, chưa tách media/guided/practice với provenance. |
| T3 | `PARTIAL` | Contract đã chốt: CourseVersion publish trước; Goal PackVersion pin exact CourseVersion outcome, unit và lesson version; criteria/producer vẫn do Goal Pack/Learning sở hữu. Validator chặn wrong owner/version, stale lesson pin, duplicate/partial mapping; chưa có runtime evidence. |
| T3a | `PARTIAL` | Canonical CourseVersion seed gọi `CourseVersionService.publish`; canonical Goal Pack seed gọi `GoalPackController` publish path. Chưa chạy seed/runtime; negative publisher fixture và verifier coverage còn mở. |
| T4 | `PARTIAL` | Payment, access, refund/rebuy, earning và SePay source đã đổi. Sandbox account/provider boundary và concurrent transitions chưa được xác minh runtime. |
| T5 | `PARTIAL` | Learning, retrieval, feedback, Media authorization source đã đổi; authenticated start→practice→feedback→next action→review chưa chạy qua normal runtime. |
| T6 | `PARTIAL` | Completion/certificate reconciliation source đã đổi, có migration/schema updates; regrade/refund/rebuy/public verify và notification idempotency chưa chạy qua normal runtime. |
| T7 | `CLOSED` | Không mở Agent/MCP/AI product scope. |

### Evidence mới

- `pnpm.cmd build`: PASS, 14/14 tasks.
- `pnpm.cmd test:architecture`: PASS, 10 files, 32 tests.
- Targeted TypeScript check for canonical seed and seed verifier: PASS.
- Course unit suite không DB: PASS, 30 files, 148 passed, 2 skipped.
- Learning unit suite: 48 files/266 tests pass; 2 process tests fail trước khi gọi CLI do Node `uv_os_get_passwd returned ENOMEM`. Lỗi lặp lại khi chạy riêng với một worker.
- Full Turbo unit run với `RUN_DATABASE_TESTS=true` bị chặn ở read-only target verification. Chạy không bật DB cũng bị wrapper chặn khi Neon Course/Learning không truy cập được. Không có migration/reset/seed mutation trong lần này.
- DLQ evidence gần nhất vẫn ghi 8 `PENDING`; không replay backlog.
- SePay API host sandbox guard đã có, nhưng chưa có bằng chứng provider account/QR/webhook gắn với sandbox.
- Canonical seed hiện tạo outcome→lesson mappings có chủ đích, chỉ require một assessment `COURSE_COMPLETION`, fingerprint bao policy và verifier kiểm mapping. Seed vẫn bypass publisher; chưa chạy verifier trên DB.
- 26/09/2026: exact-target read-only gate PASS cho sáu target; `pnpm.cmd prisma:migrate:status:all` PASS, sáu schema đều `up to date`. Chưa có migration deploy/no-op, reset hay seed mutation.
- 26/09/2026: focused Goal Pack tests PASS, 24/24; seed tests PASS, 9/9; Course build PASS; strict targeted TypeScript check cho hai canonical seed PASS.
- Source checkpoint mới đổi canonical CourseVersion seed sang `CourseVersionService.publish`, và Goal Pack fixtures sang `GoalPackController` publish boundary. Runtime producer readiness/negative fixture/idempotent verifier chưa chạy.

### Exit criteria còn mở

Không được đánh dấu T0–T6 complete trước khi source gates F1–F4 hoàn tất, rồi chạy migration deploy/no-op, reset/reseed/verifier lặp lại và verification matrix qua normal services/Kong/Kafka/UI trên cùng sáu target. Gate hiện đã PASS nhưng chưa cấp bằng chứng runtime publish/seed. Không chạy payment thật hoặc replay backlog hàng loạt. Các contract/pedagogy và runtime cases còn mở được theo dõi trong [follow-up plan](nexedu-product-foundation-audit-follow-up-plan.md).

## 1. Executive findings

**Foundation tại initial audit baseline chưa đủ điều kiện đóng acceptance.** Capability chính đã có; lỗi tập trung ở contract giữa các capability, dữ liệu development và lifecycle khi retry, republish, refund, regrade.

| Mức | Finding chính | Evidence ở initial audit baseline |
|---|---|---|
| P0 | Development gate không ràng buộc target thực thi | Guard và seed có env precedence khác nhau; kiểm tên host không đủ nhận diện Neon project/branch |
| P0 | Learning không compile | `currentGaps` dùng `evidence`, `bySkill` chưa khai báo; TS18004, TS2304 |
| P0 | Fixture không hợp event schema; có orphan outbox | Payment đã publish payload thiếu trường; Learning đã publish ID không phải UUID; còn 3 pending events mất enrollment |
| P1 | Guest Pack detail bị Kong chặn | Direct Course 200, Kong 401; Playwright hiện Unauthorized; Lua pattern sai literal `-` |
| P1 | Entitlement không nhất quán theo version | Pack, playback, Media kiểm Course; GoalJourney có kiểm Course/version |
| P1 | Invalid-event, retry và DLQ không cùng contract | Payment bỏ qua invalid payload; Notification không validate; retry thiếu consumer identity |
| P1 | Refund/rebuy/earning có race và stale-event risk | Source có read trước lock, update thiếu điều kiện order hiện hành, earning không loại order đã refund |
| P1 | Publish/republish chưa giữ cùng authority | Nhánh fingerprint đã tồn tại bỏ qua đồng bộ Course aggregate; seed đi vòng publisher |
| P1 | Evidence có thể xác nhận sai knowledge state | Superseded recall vẫn được tính; raw points so với ngưỡng phần trăm; câu phủ định được grader chấm đúng |
| P1 | Completion/certificate không hội tụ sau thay đổi evidence | Regrade thiếu reconcile; INELIGIBLE không vô hiệu certificate; rebuy có thể tái dùng certificate revoked |
| P2 | Trust, workload, discovery và trạng thái UI còn bất nhất | Provenance đã có; relevance thiếu; workload ba cách biểu diễn; lỗi dashboard vẫn hiện 0/empty |

**Thứ tự điều chỉnh:** đưa fixture/event validity lên cùng nhóm blocker, trước khởi động đầy đủ worker. Nếu chỉ sửa compiler rồi restart, runtime có thể tiếp tục phát event sai hoặc thông báo từ orphan data.

### Evidence ban đầu đã thu

- Course build PASS; Payment và Notification typecheck PASS.
- Learning typecheck FAIL.
- 37 focused tests PASS trong phạm vi đã chạy; một phần test không gọi handler thật nên không chứng minh integration.
- Playwright MCP: Course listing/detail guest tải được; Pack listing tải được; Pack detail guest lỗi Unauthorized.
- Kong runtime xác nhận Lua pattern không escape `-`.
- Đọc sáu Neon DB bằng transaction read-only; đối chiếu cấu hình repository và runtime identity.
- Kafka có 16 domain topics; bốn consumer groups quan sát được đều `Empty`, không có member tại thời điểm kiểm tra.
- Không chạy giao dịch payment, seed/reset/migration hoặc full E2E trong audit.
- Web, Course, Kong, Kafka do audit khởi chạy đã dừng; browser và artifact tạm đã dọn.

### Neon development baseline đã xác minh

Tất cả dùng database `neondb`, schema `public`. Không ghi password, token hoặc connection string.

| Service | Project | Branch | Endpoint |
|---|---|---|---|
| Auth | `square-violet-23854542` | `br-flat-night-a1du0npf` | `ep-odd-dew-a1dd5hjf` |
| Course | `dawn-tooth-70396865` | `br-raspy-shadow-a1pugygt` | `ep-nameless-star-a1z0mm2l` |
| Learning | `purple-silence-92746698` | `br-cool-wave-aomwg864` | `ep-delicate-recipe-aofisngl` |
| Payment | `twilight-silence-40516889` | `br-steep-night-a1z3qqaq` | `ep-wandering-voice-a1z3qqaq` |
| Media | `falling-king-59735451` | `br-bitter-cell-a1os48o3` | `ep-crimson-cake-a1f3018y` |
| Notification | `spring-night-94402267` | `br-gentle-wind-a1rem290` | `ep-winter-frost-a1bhgaxo` |

Snapshot dữ liệu: 16 users; 11 courses, gồm 10 published; 10 published `NATIVE_V2` versions; 7 PackVersions, gồm 3 published; 15 units đều course-bound; 6 enrollments, gồm 1 revoked và không có enrollment thiếu version pin; 5 orders; 2 certificates `ISSUED`.

Đây là baseline development đã được người dùng cho phép sử dụng, không phải cơ chế xác minh ổn định mà tooling hiện tại đã có.

## 2. Contract và invariant giữ nguyên

Giữ ADR hiện có, đặc biệt ADR-003/004/006/007/008/009/011/014/015. Không tạo service, database, event-sourcing subsystem hoặc mô hình verification mới.

- Client qua Kong; protected identity do Gateway inject; `/internal/*` kiểm `x-internal-secret`.
- Mỗi service sở hữu DB riêng. Integration runtime qua API/event, không join xuyên service DB.
- Giữ `ApiResponse<T>` gồm `success`, `code`, `message`, `data`, `trace_id`.
- CourseVersion và policy đã publish giữ immutable; enrollment giữ version pin.
- Payment receipt, order transition và critical outbox phải cùng transaction.
- `PUBLISHED` của outbox chỉ nghĩa broker đã ACK, không nghĩa downstream đã xử lý.
- Learning tiếp tục sở hữu DLQ persistence; Payment tiếp tục dùng operational Order và audit events.
- Completion do reconciler quyết định; certificate có lifecycle và public verification theo ADR-009.
- Media giữ canonical reference; delivery kiểm entitlement theo version.
- Phân biệt `TRAINING`, `DELAYED_RECALL`, `OUTCOME`; thiếu evidence không được suy thành mastery.

Ba quyết định product đã chốt:

1. Native publish/republish mới phải có outcome mapping tới content/unit và evidence criterion. Không quota chapter, lesson hoặc phút.
2. Refund rồi rebuy cùng version giữ learning evidence và đánh giá lại pinned policy. Payment không tự khôi phục validity của certificate revoked; phải có transition được audit.
3. Creator Trust phân biệt reviewed, self-reported và proof link. Relevance dựa evidence hiện có; thiếu mapping phải nói rõ. Không mở fact-verification subsystem.

Legacy đã publish giữ semantics và quyền truy cập đã pin. Contract mới áp dụng tại publish/republish; không rewrite snapshot cũ để đạt readiness.

## 3. Root-cause map và finding register

Mỗi finding dưới đây gồm problem/impact, evidence, root cause/boundary/risk, capability reuse, fix/dependency và acceptance. `SOURCE` không đồng nghĩa đã tái hiện journey runtime.

### A01 — Development target gate và command safety

**Loại:** bug cần fix ngay; infrastructure contract. **Priority:** P0. **Task:** T0.

- **Problem/impact:** guard có thể duyệt target khác target seed thực sự ghi; reset có thể truncate toàn bộ public tables trên target không được ràng buộc.
- **Evidence:** `scripts/assert-development-env.mjs` dựa `NODE_ENV` và blacklist tên; seed ưu tiên `DATABASE_URL_<SERVICE>` từ process; `scripts/seed/reset-development.mjs` loại trừ chủ yếu `_prisma_migrations`. `tests/e2e/global-setup.ts` tự gọi seed với `--reset-runtime`.
- **Root cause/boundary/risk:** nhiều env loader và entry point mutation không cùng authority. Phạm vi gồm root scripts, service scripts, Prisma config, seed/reset, migration, backfill, DB tests và E2E.
- **Reuse/fix:** dùng scripts/env loader hiện có; chuẩn hóa resolution một lần rồi guard chính connection sẽ thực thi. So khớp service–project–branch–database–schema với baseline; kiểm endpoint trực tiếp/pooler thuộc target. Fail closed khi thiếu metadata, lệch target hoặc process override chưa được xác minh. Không log secret.
- **Dependency:** không có. **Acceptance:** mọi normal mutation entry point dùng cùng gate; target sai, URL override sai, thiếu metadata và non-development đều bị chặn trước write. Runtime read-only pass đủ sáu target; destructive workflow chỉ mở sau gate PASS.

### A02 — Migration history mismatch và live DDL drift

**Loại:** technical debt; migration/fixture problem. **Priority:** P0 trước reset/reseed. **Task:** T0.

- **Problem/impact:** migration status không pending nhưng checksum khác file hiện tại; bootstrap từ đầu và DB đang chạy có thể không tái lập cùng schema.
- **Evidence:** Auth migration `20260527020000_add_instructor_request_rejection_reason` và Learning `20260513090000_add_outbox_events` khớp SQL Git `b509379d`; Course `20260820005000_course_enrollment_signal_baseline` có checksum khớp SQL Git `9e619d91`. Course còn một attempt rolled back. Khác biệt không do LF/CRLF.
- **Root cause/boundary/risk:** lịch sử đã áp dụng khác các file hiện chứa repair/idempotent clauses. Learning DB còn `aggregate_id`, `aggregate_type`, `event_type`, `processed_at`, `error_message` ngoài Prisma model hiện tại; cả năm nullable. Chưa chứng minh các cột này gây lỗi INSERT.
- **Reuse/fix:** giữ Prisma migrations hiện có; lập đối chiếu expected/live DDL và provenance cho ba mismatch. Với development được phép reset, chuẩn hóa chain rồi reset/redeploy trên chính target đã xác minh; không sửa checksum thủ công để che drift. Phối hợp reseed toàn bộ references liên service ở A04.
- **Dependency:** A01. **Acceptance:** deploy lại từ trạng thái sạch của target development hiện có thành công; rerun no-op; checksums và expected catalog khớp; rollback history không bị coi nhầm là migration pending. Không dùng DB/branch mới.

### A03 — Learning compiler và upstream dashboard

**Loại:** bug cần fix ngay; UI/API inconsistency. **Priority:** P0. **Task:** T0, T1.

- **Problem/impact:** Learning không thể chạy từ source hiện tại; enrollment, progress, assessment, consumers, completion và DLQ owner cùng bị chặn.
- **Evidence:** `services/learning-service/src/foundation/foundation.controller.ts:429` tham chiếu `evidence`, `bySkill` chưa khai báo; typecheck TS18004/TS2304. `apps/web-client/src/app/dashboard/courses/page.tsx` có banner lỗi nhưng gán `items=[]`, tiếp tục hiện số liệu 0/empty.
- **Root cause/boundary/risk:** non-READY projection thiếu dữ liệu trong scope; UI trộn unavailable với empty. Sửa compiler chưa đủ chứng minh `/dashboard/courses` hồi phục.
- **Reuse/fix:** sửa branch theo contract gaps hiện có, giữ thiếu evidence là trạng thái rõ; chạy current build. Kiểm toàn tuyến dashboard action, Kong, Learning enrollment/progress, Course enrichment và UI. Tách loading/empty/error/stale data; có retry, không biến upstream failure thành “chưa có khóa”.
- **Dependency:** compiler có thể sửa song song A01; runtime consumers đợi A04–A06. **Acceptance:** Learning compile PASS; READY/non-READY responses hợp contract; authenticated dashboard có khóa đúng pin; outage/timeout trả lỗi đúng và phục hồi được. Không dùng stale build làm evidence.

### A04 — Seed ID, event payload và test cleanup

**Loại:** fixture problem; contract bug. **Priority:** P0. **Task:** T0.

- **Problem/impact:** dữ liệu canonical nhìn hợp lệ trong UI nhưng không đi được qua event contract; pending orphan events có thể sinh notification sai khi restart.
- **Evidence:** `scripts/seed/canonical-development.ts` tạo 10 published Course IDs dạng `nexedu-canonical-*`, không hợp UUID schema. Payment outbox đã `PUBLISHED` payload chỉ có `orderId`, `fixture`; schema thiếu 11 trường bắt buộc. Learning enrollment event đã publish ID không hợp schema. Có 2 completion events và 1 certificate event pending nhưng enrollment không còn.
- **Root cause/boundary/risk:** seed ghi trực tiếp snapshots/outbox, khác normal producer. `completion.database.test.ts` cleanup xóa theo `eventKey=userId` trong khi completion/certificate dùng enrollmentId. `scripts/verify-development-seed.ts` kỳ vọng `FAILED` dù worker retry rồi đổi `PUBLISHED`.
- **Reuse/fix:** deterministic UUID cho domain IDs có UUID contract; giữ slug/key dễ đọc và sửa mọi reference liên service. Dùng producer builder/validator thật; acceptance fixtures publish qua normal API. Tách fixture kiểm recovery khỏi seed idle; cleanup theo manifest IDs thực tạo, gồm outbox/evidence/downstream artifacts.
- **Dependency:** A01/A02 trước write; phối hợp A05. **Acceptance:** mọi publishable seed event qua schema thật; seed hai lần không nhân bản; chạy worker không làm seed verification sai; test cleanup không còn orphan pending events. Dọn dữ liệu sai có provenance, không blanket replay payload đã publish.

### A05 — Outbox không bảo vệ wire contract và recovery

**Loại:** bug cần fix; event consistency. **Priority:** P1, chặn restart worker an toàn. **Task:** T1.

- **Problem/impact:** outbox nhận JSON không hợp contract; `PROCESSING` có thể kẹt hoặc bị recovery tranh chấp.
- **Evidence:** Payment worker publish payload cast mà không validation; fixture sai đã tới broker. Recovery startup không được await; recovery chỉ ở startup, chưa có lease xử lý worker chết khi process khác vẫn sống.
- **Root cause/boundary/risk:** transaction persistence, wire validation và worker ownership chưa tạo thành contract kín. Affects Payment, Learning, consumers và trạng thái access UI.
- **Reuse/fix:** dùng outbox/schema hiện có; validate lúc enqueue và trước publish. Payload không hợp lệ phải vào trạng thái lỗi terminal có audit, không retry vô hạn. Claim hàng atomic; có lease/reclaim và retry bounded; await startup recovery. Consumer dedupe chịu được broker ACK rồi crash trước DB update.
- **Dependency:** A04/schema contract. **Acceptance:** transaction rollback không để event; broker unavailable giữ event retryable; crash/restart và hai worker không mất event; duplicate delivery không nhân business effect; malformed event không được publish như thành công.

### A06 — Consumer invalid-event, retry và DLQ identity

**Loại:** cross-service inconsistency; bug cần fix. **Priority:** P1. **Task:** T1.

- **Problem/impact:** event sai có thể bị commit offset như đã xử lý; retry có thể phát lại tới handler đã thành công; DLQ không đủ thông tin replay đúng owner.
- **Evidence:** `services/payment-service/src/lib/kafka-consumer.ts:47` invalid validation `return`; wrapper commit sau handler. Notification destructure payload chưa validate. Shared wrapper mới parse JSON. Retry thiếu failed-handler identity; failed-event unique theo topic/eventId; replay controller chỉ gọi enrollment handler. Course còn DLQ model/UI/replay khác ADR-003.
- **Root cause/boundary/risk:** event identity bị dùng thay cho processing identity. Affects enrollment, earning, Notification, Course enrollment signal, refund, completion/certificate notification và admin recovery.
- **Reuse/fix:** thống nhất envelope/payload validation và handler registry hiện có. Invalid payload thành failure có lưu giữ; ACK chỉ sau durable failure handoff, không đánh dấu business success. Retry/DLQ mang original topic, eventId, consumer/handler identity, attempt, causation, trace. Replay dispatch đúng registered owner; không chạy lại consumer đã thành công. Hợp nhất UI/operations về Learning DLQ owner.
- **Dependency:** A05; Learning compile. **Acceptance:** malformed JSON, schema invalid, transient error, poison event, duplicate và manual replay có kết quả riêng; failure của Notification không làm nhân enrollment/earning; retry bounded rồi DLQ; terminal handler failure không chặn vô hạn các message sau.

### A07 — Guest public Pack và public allowlist

**Loại:** bug đã tái hiện. **Priority:** P1. **Task:** T1.

- **Problem/impact:** guest đọc được list nhưng detail bị Unauthorized.
- **Evidence:** Course direct 200, Kong 401; Playwright tái hiện. Lua `goal-packs` trong pattern chưa escape `-`. Public unit/opportunity nonexistent direct 404 nhưng Kong 401; instructor nonexistent 404 cả hai.
- **Root cause/boundary/risk:** allowlist ở Gateway sai ngôn ngữ pattern; không phải public controller thiếu dữ liệu. Sửa rộng quá có thể mở protected route.
- **Reuse/fix:** sửa `kong.yml` và normal renderer `scripts/render-kong-config.mjs`; kiểm mọi dynamic public pattern cùng lỗi. Dùng public projection đúng route; UI chỉ fallback theo auth semantics xác định, không fallback mọi server error.
- **Dependency:** independent source fix sau baseline; runtime cần Course/Kong. **Acceptance:** guest list/detail hợp lệ 200, nonexistent 404; protected unit/content vẫn bị chặn; trailing path, malformed key, protected sibling và forged identity headers không vượt guard. Renderer `--check` PASS.

### A08 — Pack outcomes, version entitlement, playback và Media

**Loại:** subsystem inconsistency; access contract. **Priority:** P1. **Task:** T1, T3, T4, T5.

- **Problem/impact:** outcome bị ẩn; enrolled learner vẫn thấy khóa; quyền Course có thể mở sai version hoặc pinned content bị mất khi aggregate đổi trạng thái.
- **Evidence:** `apps/web-client/src/app/learning-packs/[packKey]/page.tsx` loại claim có dấu `.`; cả 3 published packs có toàn bộ claim bị ẩn. `isGated=Boolean(unit.courseId)` bỏ qua entitlement. Internal enrollment check chỉ trả active theo Course. `services/course-service/src/lesson/lesson.controller.ts` playback đọc mutable Lesson/Course; `services/media-service/src/media/course-attachment-authorization.service.ts` cũng check Course. GoalJourney kiểm Course/version nhưng curated path từ chối retired version.
- **Root cause/boundary/risk:** metadata, entitlement, lifecycle và delivery dùng authority khác nhau. Phạm vi mở rộng tới attachment, playback, retired content, start/resume và recommendation.
- **Reuse/fix:** reuse CourseVersion, PackVersion, enrollment pin và internal check. Authorization request phải mang version khi resource có version; response trả quyết định cùng version được phép và reason. Chuyển các caller liên quan đồng bộ; không coi boolean Course là đủ. Public projection cung cấp outcome labels và outline an toàn; không trả answers/rubrics/protected bodies.
- **Dependency:** A03 cho runtime; T3 mapping cho outcome hoàn chỉnh. **Acceptance:** guest/logged-unenrolled/active/revoked/old-version có đúng CTA và quyền; enrolled old version đọc được pinned retired content, không tự mở version mới; unpublish draft không phá quyền đã pin; Media/playback failure deny access và trả unavailable riêng.

### A09 — Payment sandbox boundary

**Loại:** provider/environment blocker; missing operational contract. **Priority:** P1 trước provider calls. **Task:** T0, T4.

- **Problem/impact:** hostname sandbox chưa chứng minh tài khoản/QR không liên quan tiền thật.
- **Evidence:** host cấu hình `userapi-sandbox.sepay.vn`; credential keys hiện diện. QR dùng `vietqr.app/img` với bank account; `loadSePayConfig` chưa enforce boundary đủ chặt.
- **Root cause/boundary/risk:** API mode, webhook identity và tài khoản nhận không được bind thành một test target.
- **Reuse/fix:** mở rộng config validation và SePay integration hiện có. Test mode phải xác minh host, account identity và provider-supported sandbox capability; thiếu bằng chứng thì chặn provider flow. Giữ kiểm HMAC, timestamp, direction, account, code, amount và receipt dedupe theo ADR-011.
- **Dependency:** không chặn source/unit fixes; chặn provider acceptance. **Acceptance:** production/mismatched account bị từ chối trước tạo instructions/call; sandbox webhook thật đi qua normal endpoint. Local signed webhook tests chỉ chứng minh contract, không ghi thành provider integration PASS.

### A10 — Refund, rebuy, earning và payout ordering

**Loại:** bug source; commercial consistency. **Priority:** P1. **Task:** T1, T4.

- **Problem/impact:** late event có thể tạo earning sau refund, revoke nhầm rebuy hoặc đưa earning đang payout về trạng thái sai.
- **Evidence:** refund đọc order trước lock rồi transition; earning dùng revenue split hiện hành thay event snapshot và không loại order REFUNDED. Learning reactivation thay order/version trên enrollment; refund update theo enrollment ID sau lần đọc trước. UI coi mọi 409 là đã mua.
- **Root cause/boundary/risk:** thiếu transactionally checked transition theo order hiện hành; financial/access projections không cùng event precedence. DB hiện chưa có refunded order với AVAILABLE earning: race là source finding, chưa tái hiện runtime.
- **Reuse/fix:** lock/reread hoặc compare-and-set trong transaction; business transition kiểm expected current state/order. Earnings dùng accepted split snapshot và đối chiếu refund/payout lifecycle hiện có. Duplicate/stale event trở thành audited no-op. Refund response phân biệt ghi nhận hoàn tiền với tiền đã thực trả; không tự thêm provider transfer. UI phân biệt active, revoked, conflict, payment pending và access syncing.
- **Dependency:** A05/A06; A09 cho provider run. **Acceptance:** refund/rebuy cùng version giữ evidence, late completion/refund của order cũ không đổi entitlement mới; concurrent refund chỉ một effect; earning/payout không hồi AVAILABLE sai; pending payment không được coi là active access.

### A11 — Published authority, price và republish

**Loại:** inconsistency; bug source. **Priority:** P1. **Task:** T1, T3a, T4.

- **Problem/impact:** published response có thể không đồng bộ Course status/price; listing, detail, quote và learning nhìn khác package.
- **Evidence:** DB hiện 0 price mismatch. Tuy nhiên `CourseVersionService.publish` trong `services/course-service/src/course/course-version.service.ts` nhánh fingerprint tồn tại, gồm reactivation, return sớm trước aggregate synchronization. Published price edit guard đã có.
- **Root cause/boundary/risk:** idempotency của snapshot bị nhầm với idempotency của publish command; cache/projection chưa chắc hội tụ.
- **Reuse/fix:** publish transaction luôn bảo đảm current published pointer, Course projection và version lifecycle nhất quán, kể cả fingerprint cũ. Public commercial reads lấy published authority; order giữ accepted version/price/split, không tự đổi sau republish. Invalidate cache theo published transition.
- **Dependency:** A03/A04 cho runtime; phối hợp A10 và T3a. **Acceptance:** publish lại cùng nội dung idempotent; unpublish/edit/restore/republish hội tụ; listing/detail/checkout cùng quote mới; order cũ và enrolled pin giữ nguyên; FREE↔PAID không cấp/thu quyền ngoài contract.

### A12 — Quality, outcome mapping và workload

**Loại:** missing product contract đã chốt; implementation gap. **Priority:** P1. **Task:** T2, T3, T3a.

- **Problem/impact:** text outcome và snapshot có assessment chưa chứng minh nội dung/evidence phục vụ promise.
- **Evidence:** whitespace content đã bị guard; rich-text `<p><br></p>` vẫn qua kiểm chuỗi. Seed đi vòng publisher. Tất cả snapshot lessons hiện required; workload chia thành duration, promise text và unit minutes.
- **Root cause/boundary/risk:** readiness, semantic coverage và completion policy chưa dùng cùng mapping.
- **Reuse/fix:** reuse Goal Pack/Unit, requirement, producer preflight và CourseVersion. Native publish phải có mỗi outcome map tới nội dung/unit và criterion có producer hợp version; reject missing producer, dangling/wrong-version mapping, rich-text không dùng được và required media chưa READY. Readiness trả structured reasons. Workload phân biệt thời lượng media, estimate hoạt động required và optional; không ép tổng bằng nhau.
- **Dependency:** T2 quyết định đã chốt; T3 cung cấp mapping; A11 publish atomicity. **Acceptance:** package một/nhiều unit, FREE/PAID đều publish được nếu đủ contract; thiếu mapping/content bị chặn qua mọi entry point; failed publish không đổi serving version; legacy giữ pin và hiển thị giới hạn thay vì giả nhận đạt chuẩn mới.

### A13 — Assessment, retrieval và superseded evidence

**Loại:** bug cần fix; semantic contract inconsistency. **Priority:** P1. **Task:** T3, T5.

- **Problem/impact:** evidence sai hoặc đã bị thay thế vẫn nâng knowledge state; learner nhận feedback và next action sai.
- **Evidence:** `packages/types/src/knowledge-state.ts` dùng delayed recall pass từ tập evidence gốc, không phải tập effective sau supersession. Pure policy tái hiện recall fail mới thay pass cũ nhưng state vẫn VERIFIED/HIGH. Objective adapter so raw `pointsEarned` với `minScore` phần trăm. Grader thật trong `services/learning-service/src/foundation/retrieval-policy.ts` chấm “do not encrypt sensitive data” đúng cho “encrypt sensitive data”.
- **Root cause/boundary/risk:** normalization, supersession, purpose và lineage không được áp dụng cùng một lần trước policy. `dueAt` thiếu bị coi đủ delayed; version mapping dựa prefix fixture; fingerprint thiếu producerVersionId.
- **Reuse/fix:** chuẩn hóa evidence theo criterion scale 0–100 với max points/provenance; thiếu denominator thì UNKNOWN. Tính mọi signal từ cùng effective evidence set; thêm policy/producer version vào identity. Delayed evidence phải có timing chứng minh đủ điều kiện. Thay prefix mapping bằng lineage thật. Keyword overlap chỉ làm feedback hỗ trợ; không đủ cấp authoritative pass. Reuse exact accepted answers cho deterministic grading; free-text chưa có rubric phù hợp không nâng mastery.
- **Dependency:** A04 fixture; T3 mapping. **Acceptance:** below/equal/above threshold, superseded pass→fail, wrong version, missing timing, missing denominator, negation và duplicate đều cho state đúng; practice không tự thành outcome evidence. Không thêm AI grader để che lỗi.

### A14 — Start/resume/recommendation và UI state

**Loại:** subsystem inconsistency; regression risk. **Priority:** P1/P2. **Task:** T4, T5.

- **Problem/impact:** next action có thể lấy submission khác goal hoặc đề xuất resource không có quyền.
- **Evidence:** một số RESUME scoped theo goal nhưng NEEDS_REVISION đọc submission toàn user; due candidates đặt `entitled=true`. Pack UI gate theo courseId; dashboard và enroll UI có các lỗi state đã nêu.
- **Root cause/boundary/risk:** recommendation candidate chưa được lọc thống nhất theo goal/version/access và effective evidence.
- **Reuse/fix:** dùng GoalJourney, knowledge projection và entitlement decision hiện có. Candidate phải cùng goal/version, còn quyền và phục vụ missing requirement; stale request không ghi đè route hiện tại. Hiển thị reason, feedback, next step và retry đúng authority.
- **Dependency:** A08/A13; T3 semantic contract. **Acceptance:** start/resume/practice/review không lẫn goal; revoked/wrong-version candidate bị loại; upstream failure không bị diễn giải là hết việc hoặc hoàn thành; browser back/navigation nhanh không giữ state Pack trước.

### A15 — Completion và certificate lifecycle

**Loại:** bug source; lifecycle inconsistency. **Priority:** P1. **Task:** T1, T6.

- **Problem/impact:** certificate có thể vẫn valid sau evidence mất eligibility; rebuy/reconcile có thể phát issued event cho certificate còn revoked.
- **Evidence:** `services/learning-service/src/learning/completion.service.ts` đã áp dụng Course minPassScore. Regrade không gọi reconcile; INELIGIBLE return trước xử lý certificate. Decision dedupe theo fingerprint nhưng readers dùng evaluatedAt; certificate lookup theo decision có thể trả revoked. Certificate number deterministic có risk uniqueness khi tạo decision mới.
- **Root cause/boundary/risk:** immutable evaluation identity bị dùng thay current lifecycle state; trigger chưa đầy đủ. Affects progress, profile, public verification, Notification và refund/rebuy.
- **Reuse/fix:** dùng CompletionDecision, reconciler, certificate statuses và audit/outbox hiện có. Grade/regrade, evidence change, refund/revoke, rebuy và manual recovery đều reconcile đúng enrollment revision. Serialize/CAS theo enrollment để stale evaluation không ghi đè mới. INELIGIBLE vô hiệu certificate đang issued; eligible decision mới supersede chứng chỉ cũ. Cùng decision đủ điều kiện sau rebuy chỉ reissue qua audited transition; event dedupe phân biệt transition, không chỉ decision.
- **Dependency:** A10/A13 và T3a policy; lỗi trigger có thể sửa sớm. **Acceptance:** mọi thứ tự lesson/grade/regrade hội tụ; điểm dưới/bằng/trên ngưỡng đúng; refund làm verify invalid; payment đơn độc không làm valid; rebuy cùng version giữ evidence, reconcile rồi mới reissue; retry không nhân certificate/notification hoặc va chạm số chứng chỉ.

### A16 — Creator Trust, discovery, hooks và chất lượng test

**Loại:** product gap, tooling debt, test problem. **Priority:** P2; test validity hỗ trợ P0/P1. **Task:** T0, T2, T4.

- **Problem/impact:** learner chưa thấy relevance cụ thể; test PASS dễ bị hiểu quá mức; findings hook cũ có thể làm lệch ưu tiên.
- **Evidence:** `REVIEWED`, self-reported fields và proof links đã tồn tại; không còn đúng khi nói provenance hoàn toàn thiếu. Notification tests gọi mock Prisma trực tiếp thay handler. Payment outbox tests không kiểm wire schema. Repo hook/config cũ đã bị cleanup; chưa tái hiện hook failure hiện hành. `dev:services:daily` cấu hình concurrency 3 cho 6 persistent tasks; dry-run PASS nhưng chưa chứng minh cả sáu service cùng chạy.
- **Root cause/boundary/risk:** evidence provenance, product claims và test/runtime proof bị trộn. Port cleanup kill theo port chưa kiểm repository ownership; readiness chưa phản ánh đầy đủ dependency.
- **Reuse/fix:** expose relevance từ evidence hiện có, ghi rõ “chưa có mapping” khi thiếu. Thay tests mô phỏng bằng actual registered handlers và normal contract fixtures. Không khôi phục hook đã xóa; chỉ xử lý failure còn tái hiện với effective config. Startup dùng đủ concurrency và quản lý PID thuộc repo; readiness phản ánh dependency thiết yếu theo role.
- **Dependency:** T2 cho wording; A01/A04 cho DB tests. **Acceptance:** profile/course không biến reviewed thành fact-verified; tests fail khi handler thật lỗi; dev command khởi chạy đủ service; không kill process ngoài repo; hook trạng thái được ghi theo evidence mới.

## 4. Master implementation plan theo dependency

Giữ T0–T7 và T3a hiện có. Các work item bên dưới là phần mở rộng task, không tạo Phase mới. Các mục triển khai và exit criteria vẫn OPEN trừ những quan sát audit được ghi rõ là đã xác minh.

### T0 — Khôi phục baseline có thể kiểm chứng

**Thứ tự bắt buộc:**

1. Sửa env resolution và exact-target gate A01; kiểm read-only đủ sáu service.
2. Sửa Learning compiler A03; chạy typecheck và focused branch tests.
3. Chốt event fixtures/builders A04 cùng enqueue validation A05 trước mở worker.
4. Chuẩn hóa migration chain A02 trên target development hiện có; reset/redeploy/reseed theo gate, không tạo target mới.
5. Dọn malformed/orphan fixture state có provenance; validate seed toàn bộ references, version pins và wire schemas.
6. Sửa cleanup tests, startup ownership, readiness và test path. Sau đó mới chạy full services/E2E có mutation.

**Exit:** current source compile; target guard bảo vệ mọi normal write workflow; migration/seed tái lập được; không còn malformed publishable fixture hoặc orphan pending test event; runtime readiness và test command không báo PASS giả.

### T1 — Đóng lỗi public, upstream và integration cấp thiết

- Sửa public Kong patterns và negative authorization checks A07.
- Sửa dashboard unavailable/empty và reason-specific 409 handling.
- Hoàn thiện outbox validation/claim/recovery A05.
- Hoàn thiện consumer validation, retry identity, DLQ/replay A06.
- Sửa version authorization dùng chung cho Pack, playback, Media A08.
- Sửa publish early-return consistency A11.
- Sửa refund/rebuy stale transition và completion trigger rõ ràng A10/A15; chưa đóng toàn lifecycle khi T4/T6 chưa đạt.

**Exit:** public routes đúng; authenticated dashboard hồi phục; malformed/duplicate/retry không mất event hoặc nhân effect; protected resource không được cấp quyền chỉ vì cùng courseId.

### T2 — Cố định product contract và wording

Các quyết định đã chốt tại mục 2 là mặc định triển khai, không mở lại từng task.

- Trust nói đúng reviewed/self-reported/proof; relevance dựa evidence hiện có.
- Native publish bắt buộc outcome–content/unit–criterion–producer coverage.
- Required activities phải phục vụ policy; supporting activities không âm thầm tăng điều kiện completion.
- Workload tách media duration và estimate học/thực hành, có provenance.
- Certificate diễn đạt policy đã đạt trên version cụ thể, không tuyên bố xác minh năng lực nghề nghiệp tổng quát.
- Legacy không bị rewrite hoặc revoke chỉ vì thiếu contract mới.

**Exit:** API/UI/publish acceptance dùng cùng định nghĩa; hard-block và warning không lẫn nhau. Không còn quyết định product thiết yếu đang chờ cho các workstream này.

### T3 — Hoàn thiện semantic mapping và evidence contract

- Nối CourseVersion, PackVersion, outcome, claim, unit, criterion và producer version bằng capability hiện có.
- Loại fixture-prefix lineage; validate ownership/version consistency.
- Chuẩn hóa score, effective evidence, supersession, purpose và timing A13.
- Public outcome projection dùng labels có nghĩa; private evidence/rubric giữ đúng boundary.
- Fingerprint bao gồm inputs có thể đổi kết quả policy.

**Exit:** truy được từng outcome tới content và evidence; thiếu/sai/stale/superseded evidence cho kết quả xác định; không suy mastery từ activity hoặc keyword overlap.

### T3a — Enforce tại mọi publish boundary

- Dùng cùng readiness evaluator cho controller/service/publish command.
- Enforce content usable, required media READY, mapping và producer readiness.
- Publish transaction giữ version/pointer/projection nhất quán, kể cả fingerprint đã tồn tại.
- Fixture acceptance đi qua publisher thật; failed publish giữ nguyên serving version.

**Exit:** mọi negative case bị chặn qua normal route; package hợp lệ một/nhiều unit publish được; republish không đổi quyền/evidence của learner đã pin.

### T4 — Discovery, preview và commercial lifecycle

- Đồng bộ listing/search/detail với published authority; kiểm cache sau republish.
- Course/Pack detail trình bày outcomes, workload, Creator relevance và access CTA.
- Phân biệt giá Course với lesson preview; preview không bị mô tả thành quyền truy cập toàn Course.
- Đóng A09/A10: sandbox gate, pending/access syncing, refund, rebuy, earning/payout reconciliation.
- Order cũ giữ accepted quote/version; UI không dùng browser return hoặc HTTP 409 chung làm payment authority.

**Exit:** learner thấy cùng package/giá/quyền trên mọi surface; payment/access converge qua event thật; provider acceptance chỉ PASS khi sandbox boundary được xác minh.

### T5 — Learning, retrieval, feedback và next action

- Start/resume dùng pinned version và missing requirement.
- Practice/review giữ purpose và evidence authority.
- Recommendation lọc goal/version/access; revision không lấy nhầm submission.
- Delivery/media/transcript giữ ADR-009; lỗi dependency không mở quyền hoặc giả completion.

**Exit:** journey start → unit → practice → feedback → next action → review có lineage; revoked, retired, wrong-version và stale responses được xử lý đúng.

### T6 — Completion/certificate hội tụ

- Đóng trigger, ordering, current decision và certificate transition A15.
- FREE/PAID cùng policy đạt cùng chuẩn evidence.
- Regrade xuống điểm, refund/revoke và rebuy phản ánh ngay qua API/UI/public verify sau reconciliation.
- Kiểm notification chỉ phát cho transition hợp lệ; replay không tạo certificate/notification trùng.

**Exit:** cùng final evidence/access state luôn cho cùng completion validity bất kể thứ tự event; history còn audit được; public certificate không còn stale validity.

### T7 — Giữ dormant

Không mở Agent/MCP/AI product scope. Chỉ xem xét lại khi foundation tương ứng đã đạt acceptance và còn problem cụ thể mà capability hiện có không giải quyết.

### Việc có thể song song

| Nhánh | Có thể làm song song | Gate trước integration |
|---|---|---|
| T0 compiler | T0 target gate; T1 public Kong | Không mở worker trước fixture/event gate |
| T1 Gateway/UI errors | T1 outbox/consumer; T2 contract projection | Dùng cùng API contracts đã chốt |
| T3 mapping | T4 commerce transaction fixes | T3a publish và T6 cần cả hai contract |
| T4 Trust/discovery | T5 evidence policy | Chốt labels/lineage từ T2/T3 |
| Focused unit/contract tests | Source changes độc lập | DB seed/reset, migration và runtime acceptance chạy tuần tự |

Một coordinator sở hữu mutation trên shared development runtime. Không cho hai workstream đồng thời reset/seed hoặc thay consumer offsets.

## 5. Verification matrix bắt buộc

Mỗi scenario integration thu tối thiểu request/trace ID, version/order/enrollment/event identity phù hợp, owner state, downstream state và UI cuối. Chỉ lưu non-secret evidence.

| Boundary | Positive | Negative | Retry/duplicate | Stale/republish/revoked/failure |
|---|---|---|---|---|
| DB gate | Sáu identity đúng | Sai branch/database/schema, env override | Gate lặp lại ổn định | Metadata unavailable phải fail closed |
| Migration/seed | Deploy và seed canonical | Invalid ID/payload/reference | Seed hai lần không nhân dữ liệu | Checksum drift rõ; cleanup không orphan |
| Compiler/runtime | Current build boot | Non-READY gaps | Restart đúng PID ownership | Dependency down không readiness PASS giả |
| Kong/public | Guest list/detail | Protected sibling, malformed path, forged identity | Cache/reload đúng | 404 khác 401; upstream failure giữ lỗi |
| Pack/access | Active đúng version | Guest/non-enrolled không lấy protected body | Repeated entitlement check | Retired pinned được đọc; revoked/new version bị chặn |
| Media/preview | Preview và entitled delivery | Private attachment, wrong version | URL hết hạn lấy lại đúng quyền | Unpublish/republish không phá pinned access; service down deny |
| Publish | Một/nhiều unit, FREE/PAID | Empty rich text, missing mapping/producer/media | Same fingerprint idempotent | Reactivate retired; failed publish không đổi serving version |
| Price/order | Listing/detail/quote khớp | Invalid amount/version | Create/reconcile idempotent | Draft edit/republish không đổi accepted order |
| Provider | Sandbox webhook đúng | Sai HMAC/time/account/code/amount | Provider transaction duplicate | Late callback, outage; real-payment boundary bị chặn |
| Refund/rebuy | Refund rồi rebuy cùng version | Invalid transition | Concurrent refund; duplicate events | Old order event không revoke/grant order mới |
| Earning/payout | Accepted split đúng | Refunded order không AVAILABLE | Duplicate completed event | Refund khi allocated/withdrawn dùng lifecycle hiện có |
| Outbox | Commit rồi publish | Invalid wire payload | Broker retry, ACK/crash duplicate | Worker chết, expired lease, multi-worker claim |
| Consumer/DLQ | Mỗi owner xử lý đúng | Invalid JSON/schema | Retry đúng handler; replay idempotent | Poison message không mất; failed owner khác không ghi đè |
| Assessment/evidence | Điểm dưới/bằng/trên ngưỡng | Wrong version, missing denominator, negation | Regrade/retry không nhân evidence | Superseded PASS→FAIL; missing delayed timing |
| Knowledge/next action | Đúng goal/requirement | Cross-goal evidence không được dùng | Projection rebuild hội tụ | Stale version/access không sinh recommendation sai |
| Completion | Đủ lesson và assessment | 100% lesson nhưng chưa đạt policy | Thứ tự lesson/grade khác nhau | Regrade mất eligibility; latest decision không stale |
| Certificate | Eligible issue/verify | INELIGIBLE không valid | Reconcile/reissue không trùng | Refund revoked; rebuy cần audited re-evaluation; superseded invalid |
| UI/API | Data đúng envelope/state | Unauthorized/forbidden/unavailable khác nhau | Retry và navigation nhanh | Không đổi error thành empty/completed; stale response bị loại |
| Creator/workload | Provenance và estimate rõ | Thiếu relevance không tự verified | Profile refresh giữ provenance | Evidence mới sau approval không tự reviewed |

**F6:** chỉ đóng sau guest Pack qua Kong, public outcome và protected access cùng PASS.

**F7:** chỉ đóng sau transition/republish/quote tests, không dựa vào snapshot DB không drift.

**F10:** chỉ đóng sau reconciler → API → UI → certificate, có regrade và threshold cases.

**F11:** chỉ đóng sau active/revoked/refund/rebuy, delayed event và timeout recovery qua normal runtime.

## 6. Phạm vi mở rộng ngoài findings ban đầu

| Finding xuất phát | Boundary mở rộng bắt buộc |
|---|---|
| Development gate | Env precedence, raw service scripts, E2E auto-reset, backfill, port ownership |
| Seed lỗi | UUID contract, publisher bypass, worker retry, verifier stability, orphan cleanup |
| Payment outbox | Validation lúc enqueue/publish, lease, broker ACK/crash, consumer dedupe |
| Invalid consumer | Offset semantics, retry recipient, DLQ identity, manual replay, Notification tests |
| Public Pack | Kong Lua patterns, outcome projection, UI filter, protected siblings |
| Pack entitlement | Playback, Media attachment, retired version, curated path, recommendation |
| Superseded evidence | Score scale, timing, producer lineage, fingerprint, retrieval negation |
| Completion | Regrade trigger, latest decision authority, certificate numbers, refund/reissue, public verify |
| Migration checksum | Historical SQL, live catalog, nullable legacy columns, reproducible deploy |
| Dashboard upstream | Compile dependency, server action envelope, Course enrichment, error/empty/stale UI |

## 7. Assumptions cũ bị evidence bác bỏ hoặc thu hẹp

- “Public controller đã mở nên guest Pack hoạt động”: sai; Kong vẫn trả 401.
- “Published outbox chứng minh downstream thành công”: sai; malformed payload đã được broker nhận.
- “Canonical seed phản ánh normal product contract”: sai; IDs/payload không hợp schema và snapshots đi vòng publisher.
- “Cleanup test đã xóa hết”: sai; còn ba pending orphan events.
- “Delayed recall pass tồn tại là đủ VERIFIED”: sai; pass đã superseded vẫn bị tính.
- “Keyword overlap đủ xác minh câu trả lời”: sai; câu phủ định đã được chấm đúng.
- “Không có pending migration nghĩa history sạch”: sai; ba checksum mismatch và Learning có DDL ngoài model.
- “Creator provenance hoàn toàn thiếu”: không còn đúng; reviewed/self-reported/proof đã có.
- “Whitespace content vẫn qua publish”: không còn đúng; `.trim()` đã chặn. Rich-text empty còn gap.
- “Giá hiện đang lệch trong DB”: không được xác nhận; snapshot hiện không drift. Transition risk vẫn tồn tại.
- “F10 chưa kiểm Course minPassScore”: không còn đúng; guard đã có. Regrade/lifecycle vẫn thiếu.
- “Dashboard nuốt lỗi hoàn toàn”: không chính xác; có banner lỗi, nhưng đồng thời hiện số liệu 0/empty.
- “Hook failure lịch sử còn active”: chưa có evidence mới sau cleanup; không đưa lại hook đã xóa.
- “Turbo concurrency 3 chắc chắn đã làm startup fail”: chưa kết luận; dry-run PASS, full persistent runtime chưa được chứng minh.

## 8. BLOCKED/UNKNOWN và điều kiện bàn giao

| Trạng thái | Phần chưa thể đóng | Điều kiện mở |
|---|---|---|
| `BLOCKED` | Neon migration status/deploy no-op, reset/reseed và seed verifier | Exact-target read-only connect lại PASS cho sáu development targets; dùng đúng targets đã allowlist |
| `BLOCKED` | Authenticated Learning/dashboard và full E2E qua Kong | Neon target gate PASS; canonical seed/publisher path hợp lệ; normal stack healthy |
| `BLOCKED` | SePay provider payment/refund/rebuy acceptance | Có bằng chứng account, QR và webhook thuộc provider sandbox; không chạy giao dịch thật |
| `BLOCKED` | Hai Learning CLI process tests | Node subprocess chạy được; hiện fail trước CLI vì `uv_os_get_passwd returned ENOMEM` |
| `UNKNOWN` | Canonical seed qua publisher thật và cleanup immutable legacy snapshots | Thiết kế seeding qua service publisher; chạy reset/reseed/verifier hai lần sau target gate |
| `UNKNOWN` | Course outcome ↔ Goal Pack unit/criterion/producer lineage | Chốt contract liên service theo follow-up; negative cases cho wrong-version/dangling producer |
| `UNKNOWN` | Workload media vs learning/practice estimate có provenance | Hoàn tất contract và projection/API/UI theo follow-up |
| `UNKNOWN` | Refund/rebuy race, late earning trong concurrent runtime | Controlled concurrent journeys trên normal development DB, kèm delayed event |
| `UNKNOWN` | Retry/DLQ convergence | Consumer groups active; kiểm valid, poison, retry identity, owner isolation và idempotent replay; đọc backlog trước/sau, không replay hàng loạt |
| `UNKNOWN` | Media delivery/transcript xuyên provider | Asset phù hợp; chạy version-pinned access, expiry và failure qua normal runtime |
| `UNKNOWN` | F7 republish, F10/F11 completion/certificate lifecycle | Republish/quote matrix và reconciler→API→UI→public certificate verify PASS, gồm regrade/refund/rebuy |
| `UNKNOWN` | Full startup với daily concurrency 3 | Normal dev command chạy đủ service và dừng theo đúng PID ownership |
| `UNKNOWN` | Chất lượng sư phạm sâu của nội dung seed | Review authored outcome→lesson→assessment item/rubric alignment; không suy từ structural mapping |
| `UNKNOWN` | Effective hook failure ngoài repo | Chỉ điều tra khi có lỗi/config session hiện hành cụ thể |

Product principles trong mục 2 đã được chốt. Contract chi tiết cho mapping Course↔Goal Pack và workload provenance vẫn cần phân tích; không tự suy ra từ các field hiện có. Các việc đó nằm trong follow-up plan.

**Điều kiện hoàn tất master implementation:** T0–T6 đạt exit criteria theo phạm vi, verification matrix có evidence mới, không còn P0/P1 chưa xử lý hoặc chưa ghi blocker cụ thể. Agent triển khai dùng finding register và dependency trên; chỉ tái-audit phần source thay đổi hoặc evidence mới mâu thuẫn baseline, không audit lại toàn hệ thống ở mỗi task.
