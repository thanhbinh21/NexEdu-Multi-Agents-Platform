# NexEdu full-system runtime acceptance

**Ngày:** 2026-09-22  
**Revision:** `e4c1b47` + các thay đổi development chưa commit trong working tree  
**Phạm vi:** toàn bộ capability inventory; chỉ dùng development database, Kafka/Kong hiện có, seed canonical và disposable accounts. Không in hoặc thay đổi production secret.

## Kết luận

- **PRODUCT CORE: COMPLETE** cho các capability active trong product direction hiện tại.
- **FULL RUNTIME ACCEPTANCE: PASS** cho normal product path và các boundary core đã inventory. Provider ngoài, payout và ops worker được safe-off theo cấu hình; chúng không được tuyên bố active.
- **UI/UX CORE: NEEDS TARGETED FIXES**. Core surfaces pass responsive, keyboard, 200% zoom và axe checks; còn debt khu trú ở notification surfacing, terminology và lint/design polish.
- **PRODUCT EXPANSION: STOP**. Không tạo phase hoặc capability mới.
- **AI/AGENT READINESS: NOT READY**. AI provider chưa được bật và chưa có baseline giá trị, grounding, cost/latency, fallback và quyền apply/publish đủ để chuyển implementation.

Không còn P0/P1 mở trên core flow. P2 còn lại được defer rõ ràng bên dưới.

## Runtime được khôi phục và xác minh

- `pnpm docker:up` khởi động stack hiện có; Kafka (`lms-kafka`) và Kong (`lms-kong-gateway`) healthy. Không dựng infrastructure song song.
- `pnpm warmup:db` kết nối thành công cả bảy service database. `pnpm prisma:migrate:status:all` cho thấy migration của mọi service đã up to date; migration Course `20260920150000_phase23_draft_assistance` đã được deploy theo workflow chuẩn.
- `pnpm dev:services` compile không lỗi và khởi động Auth 3001, Course 3002, Payment 3003, Media 3004, Notification 3005, Learning 3006. `pnpm dev:ops-evidence` khởi động 3008 với anomaly sweep, evidence consumer và quarantine worker safe-off đúng cấu hình. Web chạy 3000.
- `pnpm test:smoke` hiện tại: **2 files, 16 tests passed** qua Gateway/service boundary.
- `pnpm seed:phase7:pilot` chạy lặp lại được và reset attempt state disposable trước mỗi lượt E2E. Không dùng seed để bỏ qua business rule.

## A. SYSTEM MAP

```text
Web/Next.js
  -> Kong JWT, route policy, x-user-id/x-user-role
     -> Auth: identity, sessions, Creator application, support identity
     -> Course: catalog, version, goal pack/unit, skill/path, Creator, discovery
     -> Learning: enrollment, progress, assessment, evidence, mastery, next action,
                 certificate, Q&A, practical review, retrieval
     -> Payment: order, webhook boundary, entitlement facts, refund, earnings safe-off
     -> Media: storage abstraction, protected delivery, attachment authorization
     -> Notification: in-app/mail boundary
     -> Ops Evidence: projections, anomalies, replay/quarantine previews

Kafka + transactional outbox:
  payment -> enrollment/notification
  learning -> certificate/notification
  Q&A -> notification
  owner events -> evidence/projection/quarantine
```

Mỗi service sở hữu Prisma schema/database riêng; `/internal/*` dùng `x-internal-secret`. Các compatibility surface đã được phân loại: `/creator` chuyển vào Instructor tree, Community chuyển Support, legacy course routes vẫn được giữ để tương thích.

## B. CURRENT PRODUCT VERDICT

| Capability lớn | Hiện trạng sau validation | Bằng chứng chính | Disposition |
|---|---|---|---|
| Identity, session, role và ownership | Active; login, role boundary, cross-owner path chạy qua Kong | Pilot S1–S5/I1/I2/A1/A2; smoke; auth/architecture tests | KEEP |
| Course/content/version/publish | Active; content version và publish/moderation hiện diện trên UI và API | Pilot I1/A2; Phase 72 role surfaces; persisted seed/version data | KEEP |
| Goal → gap → minimal learning → evidence → mastery/next action | Active; journey thực sự persisted và đọc lại đúng | Phase 72 goal journey qua Kong; practical review, mastery evidence, retrieval và recommendation | KEEP |
| Assessment, practical review, retrieval | Active; negative assessment và retry pass, review approval tạo evidence | Pilot S4; Phase 72 practical/retrieval flow; 255 learning unit tests | KEEP |
| Commerce/access/refund/revocation | Active cho development fixture và access boundary | Pilot S2/A1/S5; Phase 18 acceptance 5/5; revoked enrollment fixture | KEEP |
| Certificate/completion | Active; certificate detail xác minh được sau pass | Pilot S4 certificate URL/detail; completion fixture | KEEP |
| Creator/Admin operations | Active; queue, publish, learner report, support, moderation, audit surfaces pass | Pilot S3/I1/I2/S5/A1/A2; Phase 72 role surfaces | KEEP |
| Media/protected delivery | Active; ownership/admin role normalization đã sửa | 53 media tests; uppercase `ADMIN` regression; runtime service startup | KEEP |
| Notification/Q&A/support | Q&A/support path pass; dashboard notification surfacing chưa nối đủ | Pilot S3/S5 và Q&A axe pass; không có notification bell trên dashboard | IMPROVE |
| Kafka/outbox/retry/DLQ | Worker/consumer/outbox startup và contract/idempotency gates pass; optional ops workers safe-off | smoke, service logs, architecture/unit suites | KEEP |
| Technology discovery/provenance | Active, bounded, source/goal mapped | canonical/Phase 22 fixtures; Phase 18 responsive technology surface | KEEP |
| AI-assisted capability | Code/provider gates tồn tại nhưng provider runtime safe-off | deterministic/fallback tests; không có provider credential/value baseline | DEFER |

## C. SYSTEM-WIDE FINDINGS

### P0

Không tìm thấy P0 sau lượt runtime/E2E cuối.

### P1 đã đóng

1. **Mastery evidence bị mất khi Knowledge State projection đã `READY`.** `GET /learning/api/mastery` return sớm với evidence rỗng dù evidence đã persisted. Đã đổi thứ tự truy vấn và giữ evidence/bySkill; regression controller test và full learning suite pass.
2. **Assessment answer có race giữa save và submit.** Người học có thể submit trước khi lựa chọn được persist. `AssessmentPanel` nay khóa lựa chọn/submit trong lúc save, giữ revision và rollback lỗi; pilot S4 negative → retry → pass chạy lại được.
3. **Media admin role không nhận canonical uppercase Gateway role.** Chuẩn hóa `userRole.toUpperCase() === 'ADMIN'`; regression và 53 media tests pass.
4. **Pilot fixture không có published pack version cho goal journey.** Seed đã bổ sung foundation pack/version và E2E truyền pinned `packVersionId`; Phase 72 full suite pass.

### P2 còn lại / defer

- Dashboard chưa hiển thị notification bell/list dù notification service và Q&A event path tồn tại. Q&A thread và support resolution vẫn chạy; defer targeted notification surfacing, không thêm capability mới.
- 226 lint warnings là cleanup debt (unused imports/hooks), không tạo correctness defect.
- Community và `/creator` là compatibility/retired redirects; không mở lại thành social/Creator subsystem mới.
- Payout creation, anomaly sweep, evidence consumer và quarantine expiry worker safe-off theo development config; không tuyên bố chúng là active product flows.

## D. CAPABILITY GAP MAP

| Quyết định | Nhóm | Lý do |
|---|---|---|
| KEEP | Identity, content/version, learning evidence, mastery/next action, commerce/access, certificate, Creator/Admin, media, support/Q&A, discovery | Đã có owner, data authority và normal path có runtime evidence. |
| FIX | Notification surfacing, lint/terminology/shared polish | P2 khu trú; không chặn core learning/commerce. |
| IMPROVE | Goal onboarding, loading/error/empty recovery, terminology | Tăng comprehension và trust bằng targeted fixes. |
| MERGE | Creator vocabulary với Instructor compatibility tree | Giảm hai mental model nhưng giữ public/API compatibility. |
| DEFER | AI/Agent implementation, payout automation, social/community expansion, generic recommendations | Chưa có nhu cầu/measurement/provider evidence tương ứng. |
| REMOVE | Community như pillar active | Source đã chủ động chuyển Community về Support; giữ redirect tương thích. |
| ADD | Không add capability lớn | Acceptance của core đã đủ; thêm feature lúc này sẽ mở rộng vô căn cứ. |

## E. DEVELOPMENT WORK REMAINING

Product core không còn nhóm correctness bắt buộc trước khi dừng expansion. Chỉ còn P2/debt có acceptance hữu hạn:

1. Notification surfacing: khi làm riêng, phải chứng minh event → notification projection → learner UI, retry và read state; không đưa vào roadmap phase mới.
2. Targeted UI cleanup: xử lý lint/terminology/shared empty-error states theo từng surface, giữ axe/keyboard/responsive gates hiện có.
3. Ops/provider activation chỉ làm khi có credential, owner và acceptance case cụ thể; hiện giữ safe-off.

## F. NEXT DIRECTION

Chọn **STOP PRODUCT EXPANSION**. Không thêm capability sản phẩm và không chuyển sang AI/Agent implementation trong lượt này. Nếu sau này nghiên cứu AI, phải bắt đầu bằng một task bounded, deterministic baseline, source/permission boundary, fallback, cost/latency measurement và stop criteria riêng.

## G. STOP CONDITION

| Điều kiện | Kết quả |
|---|---|
| Không còn P0/P1 trên core authorization, entitlement, learning truth, versioning/event boundaries | PASS |
| Capability active có normal Web → Kong → owner service → DB → UI evidence | PASS; safe-off/provider surfaces được ghi rõ |
| Negative/recovery/integration checks cho core invariant | PASS: assessment retry, revoked access, cross-owner role, Q&A/support, certificate, stale fixture reset |
| Learner, Creator và Admin hoàn thành core work qua product path | PASS: pilot 13/13, Phase 72 6/6, Phase 18 5/5 |
| Không còn essential capability thiếu theo product direction | PASS |
| P2 có impact/workaround/disposition rõ | PASS |

Đủ điều kiện tuyên bố **STOP PRODUCT EXPANSION**. Human learning effectiveness vẫn là `HUMAN VALIDATION PENDING`, không phải blocker của development acceptance.

## Validation record

- `pnpm test:smoke`: **16/16 passed**.
- `pnpm --filter @lms/learning-service test`: **47 files, 255 tests passed**.
- Phase 18 acceptance: **5/5 passed**.
- Phase 7.2 browser/Kong/accessibility: **6/6 passed**.
- Phase 7.1 pilot browser journeys: **13/13 passed** (S1–S5, I1–I2, A1–A2, N1, login/Q&A axe and viewport checks).
- `pnpm --dir apps/web-client lint`: 0 errors, 226 existing warnings.
- `pnpm --dir apps/web-client build`: Next.js compile/typecheck/static generation passed, 68 routes generated.
- `pnpm test:architecture`, shared/workspace builds and Prisma generation: passed in the audit run.

The latest clean pilot run used only disposable Phase 7 accounts and seeded IDs; no password or secret is part of this report.

## Retest bổ sung để đóng development/runtime acceptance (2026-09-22)

- Docker Desktop engine đã được khôi phục theo workflow hiện có sau lỗi pipe `dockerDesktopLinuxEngine`; `pnpm docker:up` chạy lại thành công. Không tạo stack hoặc infrastructure riêng. Bảy database development warm up thành công và toàn bộ migration status báo up to date.
- Lượt `pnpm test` đầu tiên chỉ bị timeout ở test process CLI `metrics-learning` trong ngưỡng 5 giây khi workspace đang tải; chạy trực tiếp CLI hoàn tất đúng lỗi mong đợi trong khoảng một giây. Đã tăng timeout riêng của test lên 15 giây, chạy lại toàn workspace: **16 task thành công, 255/255 learning tests và toàn bộ test package pass**.
- Runtime browser acceptance mới nhất: **Phase 7.2 6/6**, **Phase 7.1 pilot 13/13**, **Phase 18 5/5**. Các chuỗi đã đi qua Web → Kong → owner service → database/event → UI gồm goal/learning/next-action, role/ownership, course publish, order/access/refund, assessment retry/certificate, Q&A/support và admin revoke/recovery.
- Trong lượt pilot đầu tiên, S4 gặp một lần lỗi upstream không ổn định tại login của paid learner sau khi S1–S3 đã pass; targeted S4 pass và full pilot chạy lại trên seed sạch pass **13/13**. Không tái hiện được lỗi deterministic trong lần chạy xác nhận; ghi nhận như runtime flake cần theo dõi, không mở rộng thành feature hay đổi business rule.
- `pnpm test:architecture`: **8/8**; Web lint: **0 errors, 226 warnings**; Web production build/typecheck/static generation: **68 routes** thành công; `git diff --check` không phát hiện whitespace error.

Lượt retest này không nghiên cứu, thiết kế hoặc triển khai AI/Agent, MCP, RAG hay capability sản phẩm mới. Kết luận giữ nguyên: core development đủ để người dùng tự kiểm tra thủ công; chỉ còn P2/debt và các quyết định product chưa cần tự động sửa.
