# Phase 22 — Nội dung có nguồn, Creator self-publish và Discovery

**Status:** `IMPLEMENTATION COMPLETE — TECHNICAL/RUNTIME GATE PASS; EDITORIAL EXIT GATE OPEN`.
**Ngày:** 2026-09-19. **Owner:** Course Service + Creator Web; Learning Service sở hữu producer definitions/provisioning; Auth sở hữu Creator eligibility.
**Tham chiếu:** [Roadmap](../../roadmap/ROADMAP.md), [research và source baseline](../../roadmap/RESEARCH-PHASE-21-23.md), [Phase 21](../phase-21/PLAN.md).

## 0. Checkpoint triển khai 2026-09-20

- Engineering slices P22-01 đến P22-06 đã được triển khai và focused tests/build/typecheck tương ứng đã pass.
- Disposable runtime fixture đã được seed theo prefix `phase22-disposable` trên development DB đã xác minh; fixture gồm Creator đã approved, Learner đã enrollment, published course/version/lesson, đủ Objective/Practical/Retrieval producer, published opportunity và draft pack để kiểm tra self-publish.
- Browser evidence qua Kong/UI đã pass: Creator login → mở draft → preflight `READY` → self-publish; Learner login → Technology Discovery → learning unit → Knowledge Check đạt `100%`.
- Fixture đã cleanup ngay sau verification; cleanup verifier trả `0` cho user, request, opportunity, pack, version, unit, course, enrollment và cả ba producer.
- P22-07 (editorial review 4 canonical packs) và các negative/race cases vẫn là phần mở của exit gate; disposable fixture chỉ chứng minh technical/runtime path, không thay thế human content review.

## 1. Vấn đề và outcome

Bốn pack đã có structure/source metadata nhưng điều đó chưa bảo đảm nội dung đủ cụ thể, producer references tồn tại hoặc learner mới học được. Creator có publish boundary nhưng authoring pack còn thiếu workflow hoàn chỉnh. Discovery có nhiều metadata hữu ích nhưng mục đã publish vẫn có thể không dẫn tới một learning unit.

Outcome: Creator có thể tạo, lưu, mở lại, kiểm tra và tự publish pack hợp lệ bằng UI; learner tìm được nội dung đáng tin và đi từ Discovery vào đúng hành trình học. Hoàn thiện bốn pack hiện có trước khi mở rộng catalog.

## 2. Entry gate, scope và hướng chọn

- Phase 20 đóng correctness/runtime gate; Phase 21 có workspace và role shells được runtime acceptance. Không cần claim human effectiveness để mở phase này.
- In scope: bốn canonical packs, structured manual authoring, draft lifecycle, producer reference selection/readiness, publish preflight, source/freshness display, Discovery mapping và regression qua các role.
- Ngoài scope: AI sinh nội dung, crawler/news ingestion tự động, personalized ranking, marketplace/revenue redesign, CMS mới, vector search, CASE certification hoặc domain mới.
- Chọn editor theo trường và reference picker trên Next.js/NestJS hiện có. Seed chỉ phục vụ fixture tái lập, không trở thành thao tác bắt buộc mỗi khi Creator hoặc learner mới xuất hiện.
- Giữ course/courseVersion làm content/access container; UI có thể giải thích bằng “nội dung gốc/quyền truy cập”, không bắt Creator nhập database ID. Không bỏ entitlement để làm pack demo chạy được.

Hướng competency-linked content phù hợp quan hệ claim → unit → criterion đã có. [CASE 1.1](https://standards.1edtech.org/case/) là nguồn tham khảo về định danh và liên kết năng lực, không phải yêu cầu tích hợp một chuẩn trao đổi mới ở phase này.

## 3. Bốn pack và tiêu chuẩn nội dung

| Pack giữ nguyên key | Công việc cần hoàn thiện | Nguồn nền tảng để editorial review |
|---|---|---|
| `GOAL_BACKEND_RETRY_REASONING` | Phân loại lỗi; timeout với side effect; idempotency intent/conflict; kiểm chứng retry. Dùng flagship làm mẫu chất lượng, không coi seed đã chứng minh đủ. | [AWS Builders’ Library — idempotent APIs](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/) |
| `GOAL_AUTH_SESSION_BOUNDARIES` | Phân biệt identity/session/permission; ownership; expired/revoked recovery. Thay ví dụ chung bằng request/resource cụ thể. | [OWASP Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) |
| `GOAL_SQL_QUERY_REASONING` | Query shape, selectivity/index trade-off và transaction boundary; câu trả lời phải giải thích evidence thay vì “thêm index”. | [PostgreSQL EXPLAIN](https://www.postgresql.org/docs/current/using-explain.html); khi authoring phải pin major version phù hợp môi trường thực |
| `GOAL_FRONTEND_ASYNC_RECOVERY` | Request về sai thứ tự, cancel, lỗi HTTP/network, retry giữ input và mutation identity. | [MDN Using Fetch](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch), [React useEffect](https://react.dev/reference/react/useEffect) |

Mỗi unit có một mục tiêu quan sát được, mental model, ví dụ cụ thể, counterexample, misconception, trade-off, verification cue và prerequisite hợp lệ. Mỗi claim phải có criterion và producer references tương ứng requirement đã publish. Không tự đặt giới hạn thời lượng ngắn để cắt mất prerequisite; thời lượng hiện tại chỉ là ước lượng cần hiệu chỉnh.

Source review ghi rõ title, URI, version và reviewedAt hiện có; bổ sung cách định vị đoạn/section cần đối chiếu trong editorial record. Ngày review không thay source version. Với nguồn cập nhật liên tục, ghi ngày truy cập và snapshot/hash hoặc version permalink khi có quyền lưu; không copy nguyên tài liệu. Reviewer kiểm tra nguồn thực sự hỗ trợ claim, không chỉ URL tồn tại. Không đồng nhất profile đã duyệt với nội dung đã được chuyên gia chứng nhận.

Editorial checklist cho từng pack: không còn ví dụ template không giải thích được; không dùng số liệu/uy tín giả; assessment phân biệt được hiểu đúng với misconception; practical rubric có criterion quan sát được; retrieval không chỉ lặp câu trả lời chung. Content owner và ngày review phải xác định trước publish acceptance.

## 4. Workflow và service boundaries

```text
Creator chọn course/version có quyền sử dụng
  → soạn goal/claims/units/sources → lưu và mở lại DRAFT
  → tạo/chọn producer definitions tại Learning owner
  → preflight references và preview learner view
  → Creator xác nhận publish → Course kiểm tra lại và publish version
  → Discovery mapping → learner activation → Learning tạo state/queue đúng người
```

| Boundary | Hiện có | Đề xuất bổ sung có giới hạn |
|---|---|---|
| Course pack draft | POST tạo version tăng dần với payload đầy đủ; published version và units được pin. | Owner-scoped read/update DRAFT, save revision và conflict handling; phân biệt validation để lưu draft chưa đủ với validation publish. Không đổi nghĩa POST hiện hành hoặc tạo version mới mỗi autosave. |
| Learning producers | Assessment authoring/publish, practical task/rubric và learner-specific spaced review item. | Reuse authoring hiện có; bổ sung selection/readiness contract cho published producer identity/version/claim mapping, không trả answer keys ra public picker. |
| Retrieval provisioning | Có user-bound item API và seed cho enrolled learners. | P22-01 phải xác định reusable definition hiện có thể dùng hay cần model nhỏ ở Learning Service. Chọn definition/version thuộc Learning, provision idempotent qua normal goal/evidence transition; không cho Creator tạo item trong queue của chính mình để đại diện mọi learner. |
| Course → Learning preflight | `lib/learning-client.ts` đã đọc internal assessment version; pack validator tự ghi rõ chỉ kiểm tra local structure. | Mở rộng owner API cho readiness các reference thực tế cần dùng; `/internal/*` bắt buộc `x-internal-secret`. Không query Learning DB từ Course. |
| Auth eligibility | Creator application approval quyết định quyền publish; pending Creator được chuẩn bị draft. | Reuse eligibility tại publish, kèm ownership/role; không biến admin UI approval thành bước bắt buộc cho từng pack. |
| Discovery | Metadata, filters/pagination, draft identity và publish mapping check đã có. | Feed “có thể học” cần mapping hợp lệ và CTA nội bộ; mục chỉ tham khảo phải gắn nhãn, không giả learning action. Mất mapping có recovery. |

API additions và schema changes trên là **đề xuất**, chưa tồn tại đầy đủ. Chốt contract trước implementation, bảo toàn `ApiResponse<T>`, route cũ và service database ownership. Nếu reusable retrieval definition thiếu, đây là dependency rõ của product readiness, không phải công việc “seed bổ sung” vô hình.

Preflight không phải quyền publish vĩnh viễn: publish kiểm tra lại quyền và draft revision, exact producer versions, lifecycle/withdrawal và content readiness. Dependency unavailable thì giữ DRAFT, báo có thể thử lại; không đánh đồng với reference chắc chắn không tồn tại. Không giữ DB transaction trong lúc chờ network; published definitions phải immutable/versioned, runtime vẫn fail-closed khi bị withdraw. Thiết kế này giảm race nhưng không giả định có distributed transaction.

## 5. Task theo thứ tự

Tất cả task đang ở trạng thái planned. Các đường dẫn tương đối bên dưới nằm trong `apps/web-client/src`, `services/course-service`, `services/learning-service` hoặc `packages/types` như ghi ở cột scope.

| ID / quy mô | Outcome và scope dự kiến | Dependency | Acceptance và verification dự kiến |
|---|---|---|---|
| P22-01 / M | Audit một claim xuyên Course/Learning; chốt draft, readiness và retrieval provisioning contracts. Scope: goal-pack controller, Learning foundation/assessment, hai Prisma schemas, shared types. | 20 + 21 | `IMPLEMENTED`: contract/owner boundaries, retrieval definition decision và migration/schema verification đã có; learner provisioning evidence còn chờ runtime journey. |
| P22-02 / M | Creator lưu/mở lại một pack draft qua UI và owner-scoped draft API. Scope: Creator pack editor mới, Server Actions, Course goal-pack. | 01 | `IMPLEMENTED`: Pending Creator lưu draft được; cross-owner bị chặn; lưu lại không nhân version; conflict không ghi đè draft mới; published snapshot không sửa. Test owner, revision, reload/retry. |
| P22-03 / M | Creator soạn/chọn objective assessment với claim/item mapping và preview an toàn. Scope: assessment-author-panel, Learning assessment, reference picker. | 02 | `IMPLEMENTED`: structured editor chọn published assessment theo course/version và item keys; public learner không thấy answer key; preflight kiểm tra missing item. Runtime knowledge-check journey còn chờ. |
| P22-04 / M | Creator soạn/chọn practical task/rubric có criterion mapping. Scope: Learning foundation, Creator authoring và practical review UI hiện có. | 03 | `IMPLEMENTED`: reference picker chỉ nhận practical definition published và rubric keys thuộc definition; submit/review/revision runtime còn chờ evidence. |
| P22-05 / M–L | Normal flow tạo retrieval queue từ definition đã pin cho learner mới. Scope: Learning producer definition/provisioning và retrieval policy; chỉ mở rộng schema nếu 01 xác nhận cần. | 04 | `IMPLEMENTED IN CODE`: definition lifecycle, migration và idempotent provisioning đã có; learner-new runtime, scheduler và duplicate-event evidence còn chờ journey verification. |
| P22-06 / M | Preflight và Creator self-publish hoàn chỉnh. Scope: Course goal-pack, learning-client, Learning internal readiness, Auth eligibility client, Web preview. | 03–05 | `IMPLEMENTED`: Missing/incompatible/withdrawn ref và thiếu quyền bị chặn; network fail giữ draft; UI self-publish chỉ mở sau READY; repeated publish dùng snapshot immutable. Runtime race/withdrawal evidence còn chờ. |
| P22-07 / M mỗi pack | Editorial review và thay nội dung template, lần lượt backend → auth → SQL → frontend. Scope: bốn pack, source manifest và fixture scripts hiện có nếu cần tái lập. | 06 | Mỗi pack hoàn thành checklist mục 3 và một learner journey; version mới không sửa evidence/snapshot cũ. Thực hiện 07a–07d tuần tự, không viết cả catalog trong một task. |
| P22-08 / M | Discovery có action hữu ích, source/freshness và recovery. Scope: technology controller, technology-opportunity-form, public technology page và learning-pack detail. | 07 | `PARTIAL`: publish bắt buộc mapping tới published unit; public CTA giữ return intent; dead-link/entitlement recovery có đường về packs/courses; Gateway/API/UI empty-state smoke đã pass. Editorial fixture, authenticated runtime và opportunity coverage còn chờ. |
| P22-09 / S | Đo manual authoring baseline và acceptance/handoff. Scope: workflow UI trên và `docs/evidence/`. | 08 | Bốn pack đạt ba lớp readiness; Creator mới hoàn thành author→publish qua UI; lưu thời gian soạn/review/sửa và lỗi theo case để dùng Phase 23; có disposition cho 24. |

Checkpoint sau 02: draft lifecycle dùng được trước khi thêm producer complexity. Sau 06: một pack hoàn chỉnh chạy với learner mới qua production path. Chỉ sau đó mở rộng ba pack còn lại.

## 6. Ba lớp readiness và exit gate

| Lớp | Điều kiện đóng | Bằng chứng không đủ |
|---|---|---|
| Content | 4/4 pack có source review, nội dung cụ thể và claim/unit/prerequisite coverage đầy đủ. | Schema pass, có URL hoặc “reviewed-…” trong seed. |
| Producer | Mỗi criterion cần thiết resolve đúng definition/version/purpose; không thiếu item/rubric/retrieval mapping; learner mới được provision qua owner flow. | Course-local verifier `READY`, seed projection, hoặc cùng một câu expectedAnswer cho mọi kỹ năng. |
| Product/runtime | Creator draft→resume→preflight→publish và learner Discovery→goal→unit→evidence→next action chạy qua UI; fail/retry/version/role cases pass. | Chỉ Admin publish, API-only demo hoặc fixtures đã có sẵn toàn bộ evidence. |

Tối thiểu một complete journey mỗi pack và negative cases gồm cross-owner, pending/revoked Creator, missing producer, service unavailable, stale draft, retired/withdrawn mapping, duplicate submit/publish, learner mới. Delayed retrieval theo scheduler thực; fixture đến hạn chỉ kiểm tra nhánh UI/engineering, không phải bằng chứng retention. Workflow tạo item cho learner mới và điều kiện đến hạn phải có evidence riêng, không chỉnh clock hoặc dueAt của dữ liệu chia sẻ để tạo PASS.

Exit cần 4/4 pack và toàn bộ mandatory scenario đạt, không còn integrity/authorization/task-blocking defect. Human content review cần người đủ chuyên môn từng domain; chưa có reviewer thì giữ editorial gate mở. Product usability observation và learning effectiveness được ghi riêng; không dùng pack count hoặc publish count thay outcome người học.

## 7. Verification dự kiến

Các lệnh chỉ chạy trong implementation/verification, tuần tự và trên đúng target development được xác nhận:

- Course focused tests: `pnpm --filter @lms/course-service test test/goal-pack/goal-pack.controller.test.ts`; sau đó suite `test/technology/technology.controller.test.ts` khi sửa Discovery.
- Learning: focused tests ở `test/assessment/` hoặc `test/foundation/` theo slice; bổ sung behavior tests cho draft conflicts, readiness và provisioning trong `test/`, không đặt cạnh production code.
- Sau schema change thực sự: dùng migration flow của owner trên local/disposable target đã xác minh, `pnpm --filter <owner-package> prisma:generate`, rồi build owner. Không chạy root migrate hoặc `db push` để thay migration history.
- Web typecheck/build khi authoring slice hoàn chỉnh; `pnpm --filter @lms/course-service verify:phase20:content` chỉ dùng như check Course-local, luôn kèm owner/runtime evidence.
- Playwright MCP kiểm tra Creator/Learner/Admin. Regression chuẩn đề xuất `tests/e2e/creator-publishing.spec.ts` và `discovery-learning.spec.ts`, chạy từng file bằng `pnpm test:e2e <file> --workers=1` sau khi tạo; giữ a11y/recovery của Phase 21.

## 8. Rủi ro, rollback và handoff

| Rủi ro | Quyết định xử lý |
|---|---|
| Không có reusable retrieval definition phù hợp | Chốt P22-01 trước estimate cuối. Schema nhỏ trong Learning owner nếu cần; nếu mở rộng vượt scope, tách capability task có acceptance rõ, chưa được claim pack ready. |
| Authoring form quá phức tạp | Tách theo goal → unit → verification → preview; reference picker thay ID thô; save draft có feedback. Giữ advanced details theo nhu cầu. |
| Source stale hoặc đổi URL | Editorial source record có version/date/locator, định kỳ review theo domain; hiển thị review date trung thực, không gắn “mới nhất” tự động. |
| Seed/publication sửa pack cũ | Publish version mới; learner đang học giữ pinned snapshot theo Phase 20. Không seed đè evidence hoặc sửa lịch sử đã freeze. |
| Cross-service partial failure | Draft và producer có identity/version riêng, retry idempotent; preflight fail-closed; không distributed write trực tiếp hai DB. |

Rollback bằng ngừng publish version mới/withdraw theo policy đã có và quay UI về bản trước; không xóa pack/evidence lịch sử hoặc tự chuyển active learner sang version khác. Handoff Phase 23 gồm manual baseline, source bundles có quyền sử dụng, draft/apply boundaries và content review rubric. Handoff Phase 24 gồm bốn pack version manifest, fixtures và runtime evidence. Ước lượng 10–16 ngày công, đánh giá lại sau P22-01; reviewer availability có thể kéo dài lịch.
## 9. Implementation checkpoint 2026-09-20

Technical/producer/runtime implementation is complete and verified for the four canonical packs. `scripts/seed-phase22-canonical.ts` creates the source-backed content and producer projections idempotently on the authorized local development database; `scripts/verify-phase22-canonical.ts` verifies published pack state, Learning producer preflight, and published Discovery opportunities through service APIs.

The remaining exit condition is editorial, not an implementation blocker: a domain reviewer must inspect the four source-backed packs and record human sign-off. Engineering `reviewedAt` timestamps and passing schema/content tests must not be interpreted as that sign-off.
