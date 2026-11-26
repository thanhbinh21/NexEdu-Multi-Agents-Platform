# NexEdu V1.1–V1.2 Detailed Execution, Audit & UAT Plan

**25/11/2026 ICT · PLANNING ONLY · Baseline source `db2ac583`**

> **Cho phiên thực thi sau.** Mở từng work package được PO giao. Dùng Superpowers để thực thi, TDD khi sửa behavior, verification và review trước khi nghiệm thu. Các bước dưới đây mô tả audit và UAT. Fix plan được viết từ kết quả thực tế và phải qua PO duyệt.

**Mục tiêu.** V1.1 đưa được ba vai trò qua cùng một demo Development có thể lặp lại. V1.2 rà và hoàn thiện các bề mặt Landing, Auth và Learner đang phục vụ, ưu tiên luồng tự học roadmap và giữ đúng các hợp đồng Learner hiện có.

**Ranh giới.** Web Next.js/BFF → Kong → owner NestJS → PostgreSQL theo owner. Kiểm Redis, Kafka, outbox và worker khi journey thực sự phụ thuộc. Browser thật qua Playwright MCP cho audit/UAT, Playwright specs hiện có cho regression. Thứ tự dưới đây tổ chức công việc V1 quanh R1–R5/R7 và tương thích R6. Phase, scope và quyền thực thi tiếp tục theo [Master Product Plan](../../roadmap/MASTER-PRODUCT-PLAN.md), [V1 Completion Master Plan](../../roadmap/NEXEDU-V1-COMPLETION-MASTER-PLAN.md), [AGENTS.md](../../../AGENTS.md) và [Agent Policy](../../../AGENT-POLICY.md).

## 1. Baseline và điều kiện vào/ra

| Giai đoạn | Entry | Exit |
|---|---|---|
| **V1.1 · Development Baseline & Cross-role Demo** | PO giao mở giai đoạn và chốt phạm vi Dev demo. Xác định checkout, base URL, network boundary, runtime/owner cần dùng, actor và candidate fixture. Ghi cụ thể quyền của các bước đọc, ghi và dịch vụ ngoài. | X01 có kết quả về runtime, 3 role, auth/negative access và demo có readback. PO nhận bộ ảnh, thử walkthrough hoặc ghi disposition cụ thể. Tất cả blocker ảnh hưởng V1.2 đã xử lý hoặc có phạm vi độc lập được PO cho chạy tiếp. Chốt cohort, fixture và handoff để V1.2 tiếp tục từ ledger này. |
| **V1.2 · Landing & Learner Completion** | Dùng exit V1.1 hoặc quyết định PO cho phần độc lập. Chốt cohort và các lane Learner cần qualification. Đủ actor/fixture cho từng batch; provider, email delivery bên ngoài và commerce theo điều kiện tại §3. | L01–L11 đều có disposition kỹ thuật, evidence áp dụng và PO review. Các flow chính chạy thật từ Web đến owner, gồm return-to, auth, reader, progress/Continue và My Roadmap. Với các lane bổ trợ, dùng mức kiểm và điều kiện đóng dưới đây. P0/P1 trong scope đã đóng, P2/giới hạn có quyết định, owner và mốc xem lại. PO nghiệm thu trải nghiệm sau regression. |

**Bằng chứng kế thừa.** Audit 25/11 đã xác nhận browser guest và Catalog qua Kong, SQL SUPPORTED có 7 Items, public 6 SUPPORTED/60 PREVIEW, Admin delta 30 unit + 2 SQL CTE, architecture suite mặc định còn 1 timeout. Ledger 24/11 ghi revision 54 và 4 DRAFT private. Phase 1/2 có bằng chứng R3 và manual My Roadmap theo ca, Phase 3 §10 chấp nhận Agent 2 Development và giữ Phase 3 HOLD. Dùng các kết quả này chọn delta và fixture. Khi source/fixture/topic/topology thay đổi hoặc cần acceptance mới, chạy lại đúng assertion liên quan. [Audit baseline](../../roadmap/NEXEDU-V1-COMPLETION-MASTER-PLAN.md#2-hiện-trạng-sản-phẩm) · [Publication inventory](../../evidence/roadmap-data-publication-2026-11-24/publication-inventory.md) · [Phase 1](../../roadmap/NEXEDU-PHASE-1-EXECUTION-REPORT.md) · [Phase 2](../../roadmap/NEXEDU-PHASE-2-EXECUTION-REPORT.md) · [Phase 3](../../roadmap/NEXEDU-PHASE-3-EXECUTION-REPORT.md)

**Hợp đồng phải giữ.** Canonical Role/Skill/Item publication thuộc Course/Catalog. Learning giữ progress, enrollment pin, revision/owner và grading/completion. Auth sở hữu identity/session; Media lưu và bảo vệ assets; Payment sở hữu receipt/order; Notification sở hữu inbox/delivery. AI giữ task/provider/usage, Learning giữ native effect. Creator self-publish nếu đủ quyền, Admin hậu kiểm; người học đã có quyền đọc theo snapshot và policy. Dùng latest amendments khi tài liệu cũ nói khác. [Service ownership](../../architecture/SERVICE-OWNERSHIP.md) · [System architecture](../../architecture/NEXEDU-SYSTEM-ARCHITECTURE.md) · [ADR](../../decisions/) · [Unified Agent 1 checkpoint](../../ai-agent/AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md#214-rs-1--rs-2--rs-3-completion-checkpoint--codex-handoff--2026-11-18--pending-codex-review) · [Agent Standards](../../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md)

## 2. Functional inventory và dependency

**12 Major Flows.** X01 là demo mỏng V1.1. L01–L11 là V1.2. Route groups dưới `apps/web-client/src/app/` tổ chức source, bảng dùng URL browser. Server Actions trong `app/actions`, BFF trong `app/api`; hai loại đều thuộc boundary Web trong test matrix. Các dòng tương thích kiểm redirect, reuse dữ liệu và old-link contract trong phạm vi còn được phục vụ.

| ID · phạm vi | Entry và inventory chức năng | Owner · dependency |
|---|---|---|
| **X01 · V1.1 demo xuyên vai trò** | `/` → `/roadmaps/sql`/Item → `/login` → progress/Continue. Creator entry `/studio` → `/creator/studio/learning-paths/[pathId]`. Admin `/admin` → `/admin/courses?tab=creatorPaths` → `/admin/courses/creator-paths/[pathId]`. Hai workspace dùng cùng Creator Path mẫu, gắn với public `/creator-paths/[slug]`. | Web/Kong/Auth/Course/Learning. Media khi preview cần asset. Notification/AI/Payment chỉ là dependency nếu case được mở. |
| **L01 · chính · khám phá** | Landing, shared nav/footer/account entry, CTA, `/roadmaps` tìm/lọc Role/Skill, `/search` alias về Catalog, `/about`, `/careers`, `/privacy`, `/terms`. Handoff đến Creator, hỗ trợ, CV/JD và AI. | Web + Course published catalog. Bắt đầu sau X01; public branch có thể audit trước protected cases. |
| **L02 · chính · danh tính, session, hồ sơ** | `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, Google callback, return-to, logout, remember-me/restore, `/profile` và alias `/settings`, hồ sơ/avatar, security history, Google link/reauth, password setup/change, revoke sessions. `/register/creator`, `/contribute`, `/contribute/status`, `/creator/apply`, `/creator/application`, `/creator/request-access`, `/become-instructor` chỉ kiểm entry/eligibility/redirect. | Web/Kong/Auth; Notification khi gửi mail, Media nếu upload, Google theo lane. X01 login mẫu rồi L02 đào sâu. |
| **L03 · chính · roadmap và Item Reader** | `/roadmaps/[slug]`, graph/list, nhánh/recommendation/prerequisite, deep link, drawer và `/roadmaps/[slug]/items/[itemId]`, nội dung tiếng Việt, review questions tự học, free resources, keyboard/back. | Course publication + reader projection; Learning optional progress. L01. |
| **L04 · chính · progress, Continue, dashboard** | Roadmap state, skip/note/local draft, lưu/reload, branch và saved cursor; `/dashboard`, `/dashboard/overview`, `/dashboard/activity` và shortcut `/dashboard/roadmaps`. Tổng hợp My Roadmap/Creator links giữ theo owner. | Learning + Course; L02/L03. Analytics/observations kiểm khi caller hiện hành và cần thiết. |
| **L05 · chính · My Roadmap** | `/my-roadmaps`, `/new`, `/[id]`, `/[id]/items/[placementId]`, `/dashboard/my-roadmaps` alias. Tạo, clone/preview/cancel, composer add/remove/reorder, edit/notes, save, archive/restore, search/filter, history/progress và old links. | Learning PersonalRoadmap + Course sources; L02/L03/L04. Agent proposals thuộc L11. |
| **L06 · bề mặt bổ trợ còn phục vụ · CV/JD** | `/my-roadmaps/intelligence`, entry từ Catalog/My Roadmap, CV/JD text/PDF và public JD URL theo UI, trích xuất → review mentions → match/filter/gaps → confirm composition hoặc yêu cầu Skill support theo capability. | Learning Career Intelligence, Course catalog lookup; AI/provider chỉ với thao tác thực sự dispatch. L05. |
| **L07 · bổ trợ · học nội dung Creator** | `/creator-paths[/slug]`, `/creators[/slug]`, `/courses` alias, `/courses/[slug]` và `/courses/[slug]/resources/[versionId]`; `/dashboard/creator-paths`, `/dashboard/courses` alias; `/learn/[courseId]` và lesson route. Access/manifest, Free enrollment, resume/lesson progress, quiz/practice, review, Q&A/FAQ; chứng chỉ `/dashboard/certificates`, `/certificates/[id]`; order/history/recovery `/dashboard/orders`. | Course + Learning, Media; Payment/Notification/Kafka theo nhánh. L02, X01 fixture. Creator authoring/Admin finance sâu ở V1.3/V1.4. |
| **L08 · bổ trợ/tương thích · học và ôn tập** | `/knowledge[/nodeId]`, `/learn/unit/[unitId]`, dashboard `/knowledge-paths[/pathId][/review]`, `/learning-packs[/packKey]`, `/dashboard/paths` alias. Knowledge/Unit/resources, retrieval/review, deterministic practice, hiện hữu legacy plan/Pack, project/evidence hoặc coach chỉ tại caller/flag được xác nhận. | Course canonical/compat và Learning knowledge/foundation/retrieval; L02/L03. Provider gate cho coach nếu có dispatch. |
| **L09 · bổ trợ/tương thích · hỗ trợ, inbox và cộng đồng** | `/support`, `/help` alias, `/dashboard/support`, Skill support request, notification bell/inbox/preference, `/dashboard/qa` và `/qa/[questionId]` nối L07, `/community`, thread/user profile, group alias, legacy new/dashboard Community. | Auth support, Learning Q&A/Community, Notification, owner Skill support. L02 và L07 cho entitlement. |
| **L10 · bổ trợ · Xu hướng công nghệ** | `/technology`, `/technology/[slug]`, search/filter/list, nguồn, return-to và link context học khi có. Creator/Admin ingest/authoring chỉ lưu phụ thuộc. | Course Technology ingestion/public projection; L01/L03. |
| **L11 · tích hợp · AI Workspace đã đóng scope** | `/my-roadmaps/operator`, Companion/Operator/Research, deep link/context, history/draft, consent, attachment, task/result/preview, PDF và read-only handoff đã có. | Web/BFF → Kong → Learning façade → AI; Course, Media, Redis/Kafka khi đúng lane. Native effect thuộc Learning. L02/L03/L05. |

**Kiểm phủ trước khi chạy.** Đối chiếu `git ls-files apps/web-client/src/app`, [Next redirects](../../../apps/web-client/next.config.ts), [public nav](../../../apps/web-client/src/components/shared/shared-navbar.tsx), các action và BFF theo dòng trên. Rà alias `/instructor/:path*`, `/instructors/:path*`, `/creator/status`, entry `/creator` và các old links có caller, theo flow tương ứng. Với mỗi entry mới kể từ baseline, ghi route/component, owner, `current | conditional | compatibility | out-of-scope`, case ID hoặc lý do loại. Kiểm điều khiển xuất hiện bên trong Reader, lesson, profile, support và AI Workspace dù URL giữ nguyên. Sự hiện diện của route trong source cần được đối chiếu với menu, role và flags của Development trước khi xếp bề mặt là đang phục vụ. Cập nhật case hiện có trong ledger trước khi thêm spec.

| Lane ngoài L01–L05 | Mức kiểm trước khi đề xuất sửa · điều kiện chặn |
|---|---|
| L06 · CV/JD | Smoke entry và fallback khi caller hiện hành còn dẫn tới. Chạy composition sâu nếu PO giữ flow đó trong V1.2 và có fixture/quyền. Thiếu grant không chặn manual My Roadmap. |
| L07 · Creator consumption | Kiểm Free/pinned learner access và các nghĩa vụ đang phục vụ. Thiếu proof quyền học, version hoặc no-leak chặn phần bị ảnh hưởng. Paid Test Mode, authoring và moderation/nghiệp vụ finance sâu theo scope riêng. |
| L08 · practice/knowledge/Pack | Kiểm practice đang cung cấp, links đã lưu và history access. Kiểm sâu retrieval/path writes khi có caller hợp lệ và scope. Retired create có thể `DEFER` sau khi chứng minh guidance/readback. |
| L09 · support, inbox, Community | Kiểm hỗ trợ và notification có route hiện hành, cùng quyền và scope. Community compatibility chỉ kiểm read/redirect/nghĩa vụ còn lại. Delivery ngoài scope có disposition riêng. |
| L10 · technology | Read/return/source smoke cho các entry đang phục vụ. Ingest/refresh và mở rộng feed để `DEFER` khi ngoài phạm vi. |
| L11 · AI integration | Kiểm Web integration, history và recovery theo capability đã chốt. Hồi quy user-blocking hoặc safety của tính năng đang phục vụ đi vào triage. LIVE qualification và Owner effects giữ gate riêng. |

## 3. Chuẩn bị Development cho phiên thực thi

### 3.1 Các bước setup theo dependency

1. Ghi revision, dirty delta, base URL và PID/containers có sẵn. Dùng cùng checkout, Compose project và approved Development owner. Kiểm `git status --short --branch`, `docker compose ls`, `docker compose ps` và ports trước khi khởi động gì. Kiểm privately config/flags cần thiết, không chép ENV values vào evidence.
2. Chốt dependencies theo batch. X01 và L01–L05 cần Kong, Auth, Catalog, Learning, Web cho protected flow. Redis chạy theo lane thực tế (Auth sessions, Course cache); Media khi có protected content/avatar; Notification và Kafka khi kiểm inbox/delivery hoặc entitlement/projection; AI API và worker chỉ khi cần scope tương ứng. Liveness owner, `/readyz`, route qua Kong và một business read là ba tín hiệu riêng. AI dùng internal health/boundary hiện có, không dùng public `/ai/readyz` làm gate.
3. Trước wiring hoặc test cần DB, dùng `node scripts/assert-development-env.mjs --service <owner> --connect` và `node scripts/with-development-database.mjs --service <owner> -- <command>` theo policy. Kiểm target của process thật và migration status theo owner khi có schema delta. Dùng `pnpm dev:web` cho Web, `pnpm dev:services:daily` khi toàn bộ roles/worker nó khởi tạo thuộc scope, hoặc `pnpm docker:up` cho infra thiếu theo đúng project và wrapper khởi động riêng owner. `--bootstrap` có migration/generate, chỉ dùng khi có dependency và quyền tương ứng. Không dừng process có sẵn để giải phóng port theo giả định. Nếu port/readiness lỗi, xác minh PID, upstream và target, ưu tiên khôi phục đúng dependency. [Launcher](../../../scripts/development/dev-services.mjs) · [README](../../../README.md)
4. Với Playwright maintained suite, đọc config, globalSetup và hooks/fixtures của test chọn. Global setup hiện chạy guard `--connect` chung. Kiểm prerequisite đó riêng với dependency nghiệp vụ của từng case. `E2E_SKIP_SEED=true` là cấu hình giữ fixture và không triệt side effects trong từng spec. Dùng PID Web đang chạy, workers 1. Nếu setup gate chưa đạt, ghi BLOCKED cho suite và tiếp tục case browser/read-only hợp lệ. [Playwright config](../../../tests/e2e/playwright.config.ts) · [Global setup](../../../tests/e2e/global-setup.ts)
5. Kiểm role/actor bằng login thật với browser contexts độc lập; thêm case logout/actor switch có chủ đích trong cùng context. Smoke readback có thể dùng resource đã publish được owner xác nhận. Tiến độ, session revocation và order thử chỉ chạy trên fixture được phép.
6. Với `development-demo-readonly.spec.ts`, kiểm receipt ignored `tmp/uat-development-demo/receipt.json` privately và đối chiếu course/lesson/version/plan, publication, owner và entitlement hiện tại trước khi chọn case. Suite skip khi thiếu receipt. Receipt cũ/sai hoặc không có case chạy được thì ghi BLOCKED hoặc PARTIAL đúng phần, dùng fixture hiện hành xác minh qua MCP nếu có. `E2E_SKIP_SEED=true` không xác minh provenance hoặc freshness.

**Mẫu probe khi thực thi.** Trên topology local mặc định, ghi status và thời gian của Web `http://localhost:3000/`, Kong `http://127.0.0.1:8000` với `/auth/readyz`, `/course/readyz`, `/learning/readyz` rồi một business read Course là `/course/api/public/roadmaps/sql`. Route protected đi qua session thật trên Web để xác nhận S/C/A. Wrapper owner dùng token selector `course` và package `@lms/catalog-service`; Auth/Learning dùng selector `auth`/`learning`. Chỉ mở Media/Notification/Payment theo case. Nếu worker sẽ chạy, kiểm nhánh startup, queue/backlog và quyền tiêu thụ trước khi bật. Ghi expected `200` cho read chọn và lower-level guard; 401/403 theo role test, 5xx trên readiness/projection cần trace và phân loại theo dependency. Kiểm network/private ingress bằng config và bằng chứng vận hành được phép.

### 3.2 Actor, dữ liệu và quyền theo lane

| Ký hiệu fixture | Dữ liệu cần xác minh trước test | Ghi/cleanup và giới hạn |
|---|---|---|
| **G, S, S2, C, A** | Guest; stable verified Student; Student thứ hai cho deny; Creator ACTIVE/current credential; Admin. Reviewer độc lập chỉ nếu cần editorial workflow đúng scope. Kiểm hiện trạng account trước khi dùng. | Reuse identity ổn định đã có. Auth case thay password/revoke/đăng ký dùng disposable account hoặc session do case tạo. `pnpm dev:seed:accounts` có ghi Auth, chỉ dùng khi scope cho phép và guard đã đạt. Không seed/reset toàn Development. |
| **RD** | Published SQL, một Role và nhánh đủ evidence do PO chọn, một PREVIEW public, một DRAFT chỉ dùng locator đã duyệt, staged data cho empty/no-match. Ghi status/revision/checksum theo owner. | Catalog read-only cho flow chính. Progress/notes/branch writes dùng learner-owned disposable state. Không đổi published status để chạy UAT. |
| **MR, CV** | My Roadmap mới và bản archive/history đã được chỉ định, có source references và notes; CV/JD tiếng Việt tổng hợp, case empty/ambiguous, file an toàn và dữ liệu không có PII thật. | Native CRUD của learner trong scope không phải AI Owner Apply. CV/JD xác định trước bước parse local và bước inference. Inference chỉ theo grant riêng. Cleanup chỉ exact owner IDs và contract đã xác nhận. |
| **CP, KC** | Một Free Creator Path/Course/Skill với public + owned manifest, draft cùng owner C, pinned version, media/caption mẫu, QA và certificate eligible nếu cần; knowledge/review fixtures theo flags thực tế. | X01 dùng draft/public view read-only. L07/L08 lifecycle test dùng case được giao riêng. Đọc protected/pinned bằng entitlement đúng, không cấp tay qua DB. Paid/order có lane riêng. |
| **SC, TR, AI** | Ticket, notification, thread hoặc Tech item có provenance; actor-owned history/result/PDF hoặc trạng thái safe read đã được phép xem ở Workspace. | Không broadcast, refresh ingest, replay, tạo AI task/attachment hay dispatch ngoài scope. Các tác vụ ghi Learning/Auth/Notification bình thường dùng fixture được phép và cleanup theo owner. Giữ receipts, UNKNOWN và immutable history. |

**Kiểm authorization trước execution.** V1.1/V1.2 dùng read-only và scoped Development writes theo policy và nhiệm vụ được giao. Bất kỳ ca email ngoài môi trường được phép, OAuth thật, Media storage side effect ngoài fixture, finance/SePay Test Mode, provider LIVE, native Owner Apply, replay, chỉnh credential hoặc environment cần đối chiếu scope/quyền riêng trước bước thực thi. Nếu thiếu quyền: giữ phần độc lập, record actor/operation/boundary còn thiếu, hỏi đúng input sau khi kiểm config hiện có. Agent 1 Always-On trong scope đang duyệt, Agent 2 đã được PO chấp nhận Development; L11 không đổi flags/tắt worker chung để tạo test state. Quyền vận hành tách khỏi evaluation grant. Với LIVE cần finite actor/case/route/profile/rights/deadline/calls/tokens/cost/concurrency/stop rules, accounting và exact native consent/receipt riêng. Phase 2 CLOSED, Phase 3 HOLD. [Agent Policy](../../../AGENT-POLICY.md#provider-live-và-owner-apply) · [ADR-011](../../decisions/ADR-011-sepay-and-google-oauth-boundaries.md)

**Run record.** Ghi `runId, revision/diff, baseUrl alias, time ICT+UTC, actor alias, target đã guard, process roles, fixture ID/revision + chủ sở hữu/link bảo mật, quyền theo operation, command/exit, cleanup plan/result`. Với từng mutation, ghi expected owner transition/readback trước khi chạy. Cleanup case đã tạo theo owner flow, kiểm trạng thái kết thúc và ghi lại nếu bị chặn. Dừng riêng lane sai quyền, sai target, nguy cơ duplicate/data loss hoặc dispatch ngoài grant.

## 4. Detailed test matrix

Mỗi case dưới đây có một expected result được dùng cho cả baseline audit và regression. Điền actual, artifact và disposition khi thực thi. Với lỗi downstream, ưu tiên bằng chứng outage đã có hoặc failure mode được tạo trong lane test được duyệt. Mô phỏng ở browser chỉ chứng minh cách UI phản hồi. Mọi case đối chiếu role, envelope/status, owner readback cần thiết và disclosure. Nếu payload là file/stream, kiểm contract tương ứng. Bộ ảnh và điều kiện visual chung ở §5.

**Checklist kỹ thuật dùng cùng từng flow.** Xác định route/component, BFF/action, owner command/read và phiên bản dữ liệu. Với state changes, kiểm validation, actor/ownership, concurrent retries và persistence theo contract của flow. Với integration thật, ghi producer/consumer hoặc cache key scope, thời gian từ owner fact đến readback và lỗi phục hồi quan sát được. Ghi existing regression nào chứng minh assertion, phần thiếu và lý do cần thêm test. Chỉ đo/triage khi thấy luồng chậm, request lặp hoặc ảnh hưởng đến tính đúng, có route/cold-warm/sample và evidence. Candidate code dư hoặc legacy cần caller và history proof trước khi đề xuất bỏ. Mỗi mục không áp dụng ghi lý do ngắn trong case record.

### X01 · Development baseline và demo xuyên vai trò

| Case · actor | UI/E2E và expected | Technical verification |
|---|---|---|
| X01.1 · G → S, RD | Mở Landing → SQL → một Item; dùng CTA tiến độ từ Item để đăng nhập. Sau login quay về đúng Item/view, lưu status fixture, reload rồi mở Continue trong dashboard. Guest vẫn đọc public, trạng thái cá nhân xuất hiện cho đúng S. | Guard DB và owner readiness; GET published qua Kong; xác minh 401 khi guest đọc private progress và revision/S cursor sau save. Tải lại từ browser context S khác. UI không chặn đọc nếu progress unavailable. Nếu chưa được phép ghi, dùng saved fixture cho readback và giữ save PENDING. |
| X01.2 · C, CP | Đăng nhập Creator → Studio → draft + published của mẫu; Learner mở public resource tương ứng. Đổi vai trò hoặc logout giữa lượt. | Auth current role/credential, Catalog owner/projection cùng resource/revision, draft private, BFF không giữ cache actor cũ. Chỉ xem trạng thái, preview hợp quyền; self-publish và authoring sâu thuộc V1.3. |
| X01.3 · A, S, G | Admin mở home và moderation detail/queue tương ứng. Thử Admin/Studio khi guest và role không phù hợp. So dashboard role links sau account switch. | Route guards và owner denial bằng session đúng role; check readback ID/revision, no leaks; route safe redirect/copy. Nếu dashboard 503, trace owner lỗi và kiểm widget khác còn đọc. Admin actions/finance sâu thuộc V1.4. |

**Pass X01.** Chuỗi trên có browser evidence, fixture alias chung và readback, status cho từng boundary, lựa chọn local fallback cho blocker, ảnh X01 tại CP1. Dùng [development demo](../../../tests/e2e/development-demo-readonly.spec.ts), [workspace navigation](../../../tests/e2e/workspace-access-and-navigation.spec.ts), [studio entry](../../../tests/e2e/studio-entry-access.spec.ts), [SQL learner](../../../tests/e2e/roadmap/roadmap-learner.spec.ts) theo case đã đọc. Chẩn đoán kiến trúc timeout bằng command targeted và ghi rõ lần default/isolated; evidence đó không thay owner isolation.

**Bắt buộc bổ sung bằng MCP cho X01.2–X01.3.** Từ fixture CP đã xác minh, C mở `/creator/studio/learning-paths/[pathId]` trong context Creator, ghi path alias, draft revision và published revision bằng readback hợp lệ. Trong context S/G mở public slug, đối chiếu published revision/fields. A mở moderation detail của cùng path ID trong context Admin và đối chiếu trạng thái, không bấm lệnh ghi. Chụp ảnh sau khi đối chiếu. Các spec readonly và role guard hiện có cung cấp một phần evidence của X01. CP1 cần kết quả dương ở cả C và A, hoặc ghi blocker cụ thể.

### L01 · Landing, điều hướng và discovery

| Case · actor | UI/E2E và expected | Technical verification |
|---|---|---|
| L01.1 · G/S | Landing CTA → catalog, Creator và AI entry; navbar, mobile sheet, account menu/footer và pages giới thiệu/pháp lý. Back/refresh giữ active destination; copy giải thích học miễn phí, progress, điều kiện quiz/chứng chỉ đúng bề mặt thực tế. | Trace `(public)/page.tsx`, shared navbar/footer, role links và destination. Entry ẩn theo role có route gate tương ứng nếu protected. Không dùng view counts hoặc metadata làm claim chất lượng. |
| L01.2 · G, RD | Tìm SQL và Role/Skill, chuyển tab/filter/sort nếu UI cung cấp, thử tiếng Việt/dấu, query trống/dài và không có kết quả; clear query giữ filters phù hợp, reload URL, Back và `/search?q=...` về Catalog. | `actions/roadmap.ts` → Catalog public projection. Search alias giữ `q` đã trim và giới hạn 160. Đối chiếu list vs detail, DRAFT không public, PREVIEW public và không gắn nhãn công khai theo amendment 24/11. Kiểm cache public freshness bằng revision hiện tại; danh sách không chứa private hoặc unpublished fields. |
| L01.3 · G | Quan sát loading, no-match, lỗi thực và retry public listing; CTA vẫn dễ tìm, menu đóng/tái focus ở mobile. | Đo một lượt cold/warm theo route và số requests; tách dev compile. Triage nguyên nhân nếu việc tải lặp/đợi làm cản luồng. |

**Pass L01.** Điều hướng và filter không mất state đã cam kết, catalog status khớp owner, CTA/copy rõ với PO, screenshot L01. [Public catalog journeys](../../../tests/e2e/roadmap/roadmap-experience.spec.ts) · [Navigation reconciliation](../../../tests/e2e/navigation-reconciliation.spec.ts) · [Master coverage](../../roadmap/MASTER-PRODUCT-PLAN.md#6-coverage-điều-kiện-được-tuyên-bố-hỗ-trợ)

### L02 · Auth, return-to và hồ sơ

| Case · actor | UI/E2E và expected | Technical verification |
|---|---|---|
| L02.1 · G/S/C/A | Email/password login, lỗi required/email/sai password, remember-me on/off, mở protected deep link và nested return-to profile/roadmap, reload và logout/Back; check role destinations và context switch. | Auth owns session/role, Web cookies HttpOnly và expected flags theo env, Kong identity/active-role, private no-store theo route. Unsafe/out-of-scope destination về safe default. Verify session rotate/revoke/expiry theo policy, kể cả access JWT còn TTL ở lane stateless đã công bố. |
| L02.2 · disposable unverified actor | Register → pending → verify OTP → active; resend cooldown, expired/used/sai code; forgot/reset, email cũ dùng đúng account, retry lại từ đầu nếu hết hạn. Creator entry yêu cầu đúng điều kiện, không tự cấp ACTIVE credential. | Dùng controlled Development delivery, không chụp OTP/reset URL. Kiểm Auth single-use/cooldown/rate limit, phản hồi recovery không lộ account, reset không tạo role mới và state Auth/Notification khớp. Delivery bên ngoài chỉ khi có scope. |
| L02.3 · S | Profile tab, edit/avatar, security state, password setup/change, security history/cursor, revoke other/all, confirmation cancel và focus return; Google capability on/off, sign-in/link/re-auth và cancel nếu lane được giao. | Auth session ownership, expected actor, Media proof khi avatar liên quan, OAuth state/PKCE/nonce/single-use và token/cookie handling theo ADR-011. Kiểm internal Dev fixture/contract riêng với real Google callback; thiếu quyền/config ghi tình trạng đúng lane. |

**Pass L02.** Các credential/session/redirect được xác minh đúng actor và policy; PO duyệt message, return-to, confirmation mobile. Dùng [Auth lifecycle](../../../tests/e2e/authentication-lifecycle.spec.ts), [Profile return intent](../../../tests/e2e/profile-return-intent.spec.ts), [Profile restore](../../../tests/e2e/profile-auth-restore.spec.ts), [Access recovery](../../../tests/e2e/access-recovery.spec.ts) sau khi kiểm DB helper và fixture scope.

### L03 · Roadmap detail, graph/list, reader và nguồn

| Case · actor | UI/E2E và expected | Technical verification |
|---|---|---|
| L03.1 · G, RD | Mở SQL và Role branch. Toggle graph/list, zoom/pan nếu có, chọn node/branch bằng chuột và phím; URL view/drawer, refresh, Back và close trả focus hợp lý. Graph/list chỉ khác cách trình bày. | Course snapshot, stable placements/edges và visible Items khớp giữa views; prerequisite là hướng dẫn, verified branch/coverage không suy từ số Item. Chỉ branch đã public truy cập được. |
| L03.2 · G/S | Mở drawer → trang full Item → quay lại đúng ngữ cảnh. Đọc headings, code, examples/review questions, link free resources. Kiểm Item có/thiếu nội dung tùy chọn và source unreachable. | Kiểm mapping canonical Item/placement/links và source rights, route bad/mismatch trả safe 404/empty. HTTP lỗi Course phân biệt với not-found khi contract định nghĩa. So loader/response và message để xác minh V1-03. |
| L03.3 · S | Mở detail khi owner progress chưa sẵn sàng; core reader vẫn đọc được, nhánh thao tác cho feedback/retry thích hợp. | Xác nhận dependency Course vs Learning; route override nếu dùng chỉ ghi UI evidence. Kiểm graph lớn/read requests và DOM reflow tại narrow width. |

**Pass L03.** Dùng được trên desktop/mobile bằng chuột và phím, nguồn mô tả đúng đoạn nội dung, disclosed coverage đúng owner. [Roadmap experience](../../../tests/e2e/roadmap/roadmap-experience.spec.ts) · [Roadmap learner](../../../tests/e2e/roadmap/roadmap-learner.spec.ts)

### L04 · Progress, Continue và activity dashboard

| Case · actor | UI/E2E và expected | Technical verification |
|---|---|---|
| L04.1 · S, RD | Đổi status, note/skip và vị trí trong tab Item, mở full Reader rồi quay lại; lưu và reload. Đối chiếu next recommended và saved cursor khi mở Continue. Dashboard mới có empty start, sau save có activity đúng. | `/api/roadmap-progress` BFF → Learning mutation/readback. Scope actor + roadmap/placement, optional state khác dữ liệu đã lưu, CAS revision, completion denominator theo branch. Roadmap tick không tạo mastery/certificate. |
| L04.2 · S/S2 | Hai tab edit, stale save rồi retry giữ draft; đồng thời mất mạng/owner unavailable theo lane được phép, re-auth rồi tiếp tục. Account switch không thấy note/history của S. | DB owner readback phiên mới và version conflict có expected revision; kiểm no persistent duplicates/false success, private no-store và delete/restore fixture đúng policy. |
| L04.3 · S | Dashboard shortcuts/separate Creator/My Roadmap cards, empty/tải/sync/error/retry, text dài và activity list responsive. | Đọc nguồn dashboard aggregate theo từng owner; một dependency lỗi không biến trạng thái thành zero. Kiểm trace link và alias `/dashboard/roadmaps`. |

**Pass L04.** Trạng thái đã lưu khớp owner sau reload/context khác, stale write không ghi đè, Continue có ý nghĩa với PO. [Roadmap learner R3](../../../tests/e2e/roadmap/roadmap-learner.spec.ts) · [Core learning](../../../tests/e2e/core-learning-journey.spec.ts)

### L05 · My Roadmap thủ công và quản lý vòng đời

| Case · actor | UI/E2E và expected | Technical verification |
|---|---|---|
| L05.1 · S, MR/RD | Tạo manual và clone preview từ roadmap; cancel một preview, confirm mẫu khác nếu có quyền; thêm/xóa/reorder placements, ghi note, đọc Item, save/reload và Continue. | Learning PersonalRoadmap là owner. Xác minh source refs/authorized import, idempotency, cancel tạo zero plan, revision khớp và notes/progress giữ theo stable ID. AI Owner Apply là lane L11. |
| L05.2 · S/S2 | Danh sách search/filter, quản lý tên, archive/restore, reload deep link/legacy route. Tên trùng ACTIVE sau chuẩn hóa có message/đường sửa, restore va chạm có hướng xử lý. | Đối chiếu Learning list/list filters, history và uniqueness theo owner. Foreign actor không đọc/write/archive; archive không xóa historical references. |
| L05.3 · S | Two-tab stale revision, submit lặp, source item bị unavailable, leave/reenter unsaved composer. | Kiểm CAS và private write guards, stable error mapping, retained draft/receipt. Keyboard controls reorder và confirmation, mobile action bar không che nội dung. |

**Pass L05.** Mỗi command tạo đúng transition và readback, người học sửa được lỗi có thể phục hồi. [Composer](../../../tests/e2e/roadmap/personal-roadmap-composer.spec.ts) · [Stabilization](../../../tests/e2e/roadmap/my-roadmap-stabilization.spec.ts) · [Legacy](../../../tests/e2e/roadmap/personal-roadmap-legacy.spec.ts)

### L06 · CV/JD và gợi ý lộ trình

| Case · actor | UI/E2E và expected | Technical verification |
|---|---|---|
| L06.1 · G/S, CV | CTA Catalog → Intelligence, login-return, nhập CV/JD tổng hợp hoặc upload dạng UI hỗ trợ, xem/edit kết quả, match Skill/filter domain/gap, quay lại và sử dụng kết quả theo CTA có thật. | Trace `/api/roadmap-intelligence` và Learning Career Intelligence/Course lookup. Xác định input/data lifecycle, authority và bước provider trước khi submit. Verify đúng source IDs, owner readback cho plan được tạo có quyền. |
| L06.2 · S, CV | Empty/ambiguous mentions, scan-only/over-limit PDF, no-match, thay domain và retry. Nếu có URL import, dùng nguồn public fixture được duyệt, lỗi phải giữ phần text đã review. Unsupported Skill chỉ informational/support, không giả lập lesson/quiz/completion. | Validate theo boundary của từng nguồn, kiểm fresh result không trộn request/actor và retry sau mất ACK chỉ tạo một My Roadmap. Không dùng CV/JD thật hoặc export ngoài grant. Ca gated giữ trạng thái theo scope và dùng BFF/unit cho assertion riêng. |

**Pass L06.** Kết quả/cảnh báo đúng input, CTA usable và phân biệt match/no-match. [Career Intelligence E2E](../../../tests/e2e/roadmap/career-intelligence.spec.ts) · [CV/JD refinement](../../testing/CV-JD-INTELLIGENCE-REFINEMENT-REPORT.md)

### L07 · Learner access, lesson, assessment, Q&A và chứng chỉ Creator

| Case · actor | UI/E2E và expected | Technical verification |
|---|---|---|
| L07.1 · G/S/S2, CP | Browse Creator Path, Content/Skill/Course/detail/profile, versioned Free preview. Kiểm hai entry riêng: Creator Path registration → pinned manifest và Free Course enrollment → pinned lesson. Vào dashboard rồi resume. G/S2 thiếu quyền thấy guidance; kiểm nội dung đã ẩn với người có quyền trước đó và discovery mới. | Course published immutable version, Learning enrollment/pin/idempotency/entitlement, Media binding token/stream/caption. Kiểm enroll lặp, stale version/409 và không có active version. Public preview đúng selector và version. |
| L07.2 · S, CP | Lesson navigation, playback/reading, resume/completion, practice/self-check/solution và assessment result theo loại lesson. Reload, media unavailable, incomplete/duplicate attempt. Kiểm certificate eligibility và verify cert page fixture. | Learning grading deterministic, evidence/completion/issue theo pinned version. Media không cấp entitlement, resume khác completion. Check retry/readback; nếu event delivery thuộc case thì kiểm outbox/consumer chỉ một logical effect. |
| L07.3 · S/S2, CP | Course review, FAQ, Q&A list/detail/report phù hợp trạng thái, hiển thị support terms. Đưa vào empty/unavailable và stale/not entitled. Review/Q&A write chỉ với fixture được phép. | Learning Q&A owner theo enrollment, FAQ/review policy theo owner mà action gọi; Notification chỉ delivery của event. Deny actor ngoài enrollment; fail không lộ nội dung riêng. |
| L07.4 · S/S2 | Đọc order history/continue entry với order fixture và kiểm paid gate trong UI; nếu lane finance đã mở mới thử quote/order/Test Mode. Free path vẫn dùng trong demo. | Payment receipt/order authority, Learning quyền truy cập, Kafka/outbox chỉ khi kiểm paid fulfillment dưới scope được duyệt. Browser redirect không cấp access, một purchase không tạo duplicate grants. Settlement/refund/payout/DLQ sâu thuộc V1.4. |

**Pass L07.** Học liệu Free và owned/versioned đọc đúng, progress và quyền học không sai; những trạng thái trả phí đang phục vụ có disposition rõ. [Development demo readonly](../../../tests/e2e/development-demo-readonly.spec.ts) · [Version access](../../../tests/e2e/creator/creator-version-access.spec.ts) · [QA/FAQ](../../../tests/e2e/creator/creator-qa-faq-workflow.spec.ts) · [ADR-006–011](../../decisions/)

### L08 · Knowledge, Practice/review và legacy paths

| Case · actor | UI/E2E và expected | Technical verification |
|---|---|---|
| L08.1 · G/S, KC | Knowledge catalog/detail → Learning Unit, source/rationale và linked content, practice question/answer khi hiện, report missing/invalid link. Lesson shortcuts mở và trả focus, outdated alias có route phù hợp. | Course Knowledge/Unit public reads, Learning owner state khi ghi. Kiểm free materials và context; quiz tự học không được đồng nhất grading chính thức. |
| L08.2 · S/S2, KC | Dashboard Knowledge paths → review, due/empty/recall, submit answer/review → history/reload; stale attempt/retry. Exercise project/evidence/coach nếu thấy caller đang hoạt động và đúng scope. | Learning authorized path, deterministic retrieval/grading, immutable attempts, policy version và idempotency; cross-owner deny. Giữ publisher snapshot Course. Provider action nếu có đi lane riêng. |
| L08.3 · G/S | Learning Pack/history và old links, read-only guidance, return-to, access hồi phục, retired create CTA không đưa vào bước hỏng. | Trace compatibility reads rồi xác minh historical IDs/readback, feature/config và no-new-write kỳ vọng. Ghi owner nếu cần cleanup sau, không xóa dữ liệu hay mở lại legacy creation. |

**Pass L08.** Current callers và compatibility contracts có disposition, dữ liệu lịch sử còn truy cập đúng vai trò, practice/review status trung thực. [Knowledge learning](../../../tests/e2e/knowledge-learning.spec.ts) · [References](../../../tests/e2e/knowledge-learning-references.spec.ts) · [Lesson shortcuts](../../../tests/e2e/lesson-shortcuts-dialog.spec.ts) · [ADR-014](../../decisions/ADR-014-retrieval-purpose-and-fixed-policy.md) · [ADR-015](../../decisions/ADR-015-unified-claim-level-knowledge-state.md)

### L09 · Support, notification và Community compatibility

| Case · actor | UI/E2E và expected | Technical verification |
|---|---|---|
| L09.1 · G/S, SC/RD | Support/help từ Reader hoặc dashboard, return đúng context. Tạo ticket hoặc yêu cầu hỗ trợ Skill theo control thật và scope, xem own status, thử validation/duplicate và retry. | `actions/support` → Auth support tickets; `/api/skill-support-requests` → Learning PersonalRoadmap controller. Actor/context chỉ từ dữ liệu tin cậy. Readback trạng thái không lộ requester khác; không gửi PII. |
| L09.2 · S/S2, SC | Bell, unread/list/mark read/mark-all, preference reminder, empty/error, nav đổi actor. QA dashboard nối đúng thread có quyền. | Notification owns delivery/read/unread và retry. Đối chiếu per-actor detail/status, token/expected actor và readback sau reload. Kafka contract chỉ cho event-driven case có nguồn; không tự broadcast. |
| L09.3 · G/S | Community list/filter/thread và public author, old group link, trạng thái new posts đã ngừng và dashboard alias về support. Kiểm report/management controls còn hiện trong đúng scope. | Learning Community read/public allowlist, owner/permissions cho actions còn chạy, private Q&A không trở thành public discussion. Không khôi phục đăng bài để test redirect. |

**Pass L09.** Tìm được đường hỗ trợ, status và privacy đúng, empty/failure không làm người học nhầm. [Community learning bridge](../../../tests/e2e/community-learning-bridge.spec.ts) · [Support recovery](../../../tests/e2e/pre-m6-admin-support-recovery.spec.ts)

### L10 · Tech discovery

| Case · actor | UI/E2E và expected | Technical verification |
|---|---|---|
| L10.1 · G/S, TR | Vào feed, đổi filter/search, mở detail, đi tới nguồn/roadmap hoặc quay lại. Kiểm long title/tag, source/date và story/reading flow ở màn hẹp. | `actions/technology.ts` → Course `/api/technology-opportunities`. Check publication/visibility, source provenance, returned result/filter order và trusted outbound URLs theo policy. |
| L10.2 · G/S | Không có kết quả, source cũ/down, detail missing và owner unavailable. Phân biệt trạng thái và giữ return-to. | Verify not-found vs failed load, stale/freshness theo policy, trace safe. Dùng readback trên data đã ingest; refresh/scheduler/retention mutation cần scope riêng. |

**Pass L10.** Feed/detail đúng trạng thái và đường đi, lỗi không thành kết quả giả. [Technology controller](../../../services/catalog-service/src/modules/technology/technology.controller.ts) · [Public feed](../../../apps/web-client/src/app/(public)/technology/page.tsx)

### L11 · AI Workspace integration và hồi quy frozen capabilities

| Case · actor | UI/E2E và expected | Technical verification |
|---|---|---|
| L11.1 · G/S/S2, AI | Từ Landing/Reader/My Roadmap mở Workspace, kiểm mode/shortcut, auth và back, draft/history/deep link, consent hiển thị theo capability, account switch. Existing attachment/task/result đúng actor và trường hợp missing/expired có recovery. | Web BFF → Learning façade → AI owner, actor/consent, private no-store, Media nếu đọc attachment. Verify readback/capability concrete; tránh thao tác tạo turn/task/upload có dispatch khi chưa có quyền. |
| L11.2 · S, AI | Đọc Companion history, Operator preview/edit/readback trong phạm vi fixture, Research result/citations/Markdown/PDF và tham chiếu handoff. Verify PARTIAL/UNAVAILABLE/failure copy theo evidence, manual My Roadmap vẫn vào được. | Agent 2 handoff read-only/source rights, result/lineage đúng actor; test PDF Unicode, nằm trong scope case và download contract. Không finalize nếu state UNKNOWN. Đọc lại task cũ chỉ chứng minh read/render, không làm mới qualification. |
| L11.3 · S, quyền riêng | Chỉ khi có grant thực tế, chạy một case impacted đã chốt. Nếu scope cần effect, extra gate exact confirmation và Owner receipt/readback. | Check contract tại BFF/admission, AI job outbox/worker/Kafka/Redis/journal và Learning owner theo boundary; HTTP 202 là admission. Giữ Always-On, no-replay và stop condition, ghi rõ lane nào chưa xác minh. |

**Pass L11.** Workspace read/recovery giữ được luồng học, draft và task đúng actor, các gate ngoài quyền giữ disposition. Dùng [Unified workspace](../../../tests/e2e/roadmap/agent-unified-workspace.spec.ts), [Actor isolation](../../../tests/e2e/roadmap/learning-operator-actor-isolation.spec.ts), [Research](../../../tests/e2e/roadmap/learning-research.spec.ts) theo từng test đã thẩm định. Tách SAFE_OFF UI test khỏi trạng thái vận hành hiện hành.

## 5. Visual audit và bộ ảnh PO

**Vòng kiểm tại mỗi flow.**

- Dùng Playwright MCP hoặc browser tool hiện có. Mở đúng route, actor, fixture và state sau thao tác (reload nếu cần chứng minh persisted). Check kết quả ngay trên UI và technical evidence trước khi chụp. Chụp một trạng thái điển hình và thêm trạng thái khác khi thể hiện một quyết định hoặc lỗi riêng.
- Dùng **D = 1280×800**, **M = 390×844**. Kiểm thêm 320 px khi có graph, drawer, composer, form hoặc content code dễ tràn. Thử **T = 768×1024** nếu breakpoint thay layout thực tế. Dùng 200% zoom và keyboard ở các bước chính. Chỉ chụp thêm ảnh 320/T khi có layout hoặc issue khác biệt.
- Trước khi chụp, kiểm reading order, active nav/return, spacing/typography/contrast, overflow/long text, sticky actions và touch targets. Tab/Shift+Tab, Enter/Escape, focus return sau drawer/dialog, label/described errors, heading/landmarks và aria-live cho feedback. Ghi số đo document width khi có nguy cơ overflow; horizontal scrolling của graph/code/table phải có chủ đích và không làm tràn trang. Dùng axe hiện có cho regression trọng yếu, giữ manual check. Đối chiếu AppShell, tokens và shared components. [UI system](../../../.agents/skills/nexedu-ui-system/SKILL.md) · [Global styles](../../../apps/web-client/src/app/globals.css)
- Ghi visual verdict `PASS | FAIL | BLOCKED | NOT APPLICABLE` và lý do theo ảnh/case. Ảnh thiếu hoặc chỉ có happy state không xác nhận toàn bộ flow. Chụp lỗi thật đã xảy ra nếu ảnh có giá trị; UI fault injection chỉ ghi ở technical evidence, không thay ảnh runtime thực của state được yêu cầu. Nếu flow không thể chạy, đánh dấu `BLOCKED`, dẫn status/trace đã làm sạch, dependency/owner và điều kiện mở lại. Trạng thái độc lập đã chạy có thể giữ ảnh mang nhãn `PARTIAL`.
- Dùng dữ liệu tổng hợp và alias. Không chụp credential, OTP, OAuth/reset query, private prompts/CV, tài liệu cá nhân, internal logs hoặc account thật. Ưu tiên cắt viewport/quay lại state không có dữ liệu nhạy cảm. Nếu phải che ảnh, ghi đã redacted trước khi đưa vào pack. Với suite có secret-bearing steps, dùng `E2E_DISABLE_ARTIFACTS=true` để tắt auto trace/video/screenshot và chụp state an toàn thủ công. Không xuất session, cookie hay HAR chứa header. Giữ ảnh được PO dùng trong khu vực Development đã duyệt, dọn ảnh tạm và giữ link các artifact cần nghiệm thu.

### Screenshot/visual review matrix

**Bắt buộc khi flow chạy được và state áp dụng.** D+M nghĩa là hai ảnh. State recovery, empty, confirmation và kết quả chỉ thêm khi chứng minh hành vi có ý nghĩa. Dùng lại ảnh nếu hai flow thật sự chia sẻ cùng case/state/revision, ghi cross-reference trong manifest.

| Flow | Bộ ảnh giá trị cao | Visual focus · PO checkpoint |
|---|---|---|
| X01 | `sql-continue-saved` D+M, `creator-studio-sample` D, `admin-moderation-sample` D | Cùng mẫu nhìn được ở các vai trò, close/relogin và nav rõ ràng. **CP1** |
| L01 | `landing-primary-cta` D, `landing-mobile-menu` M, `catalog-filtered` D+M | Hierarchy, copy, thao tác filter và active nav. **CP2** |
| L02 | `login-validation` D+M, `profile-security` D. Thêm `session-revoke-confirmation` M nếu case chạy | Label, actionable error, mật khẩu che, reset status và focus return. **CP2** |
| L03 | `roadmap-graph` D, `roadmap-list` M, `item-reader-resources` D+M | Graph/list usable, drawer/title/link/width, Reader có nguồn nhìn rõ. **CP2** |
| L04 | `item-progress-saved` M, `dashboard-continue` D, thêm `progress-conflict-recovery` M nếu có safe evidence | Trạng thái đã lưu vs draft, Continue và activity, recovery giữ note. **CP3** |
| L05 | `my-roadmap-composer` D+M, `my-roadmap-restore-result` hoặc `archive-confirmation` D | Reorder, sticky buttons, confirmation ngay ngữ cảnh và plan state. **CP3** |
| L06 | `cvjd-review-matches` D+M hoặc `cvjd-empty-recovery` nếu lane chỉ chạy tới đây | Input thật của runtime với dữ liệu tổng hợp, selected Skill và lỗi actionable. **CP4** |
| L07 | `creator-path-access` D, `lesson-protected-reader` D+M; thêm result/certificate hoặc access-denied nếu hữu ích | Preview vs entitlement, player/caption, assessment hoặc completion context. **CP4** |
| L08 | `knowledge-unit-resources` D, `review-result` M hoặc `legacy-history` M khi chỉ có retained lane | Link nguồn, question/result và history/compat guidance chính xác. **CP4** |
| L09 | `support-status` D, `notification-menu` M; thêm Community archive/read-only state khi có issue | Private status, unread, hỗ trợ đúng đường và legacy guidance. **CP4** |
| L10 | `tech-feed-filtered` D, `tech-detail-source` M | Clear filters, long title, back/link sources và content hierarchy. **CP4** |
| L11 | `workspace-history-or-result` D+M; thêm `workspace-recovery` M nếu có hợp lệ | Consent/status, citations/PDF entry, task state và lối thủ công. **CP4** |

**Tổ chức artifact.** Dùng thư mục ignored `tmp/v1-uat/<runId>/<phase>/<flowId>/<caseId>__<width>x<height>__<state>__<shortsha>.png`. Ví dụ `tmp/v1-uat/20261125-01/v1.1/X01/X01.1__390x844__sql-continue-saved__db2ac583.png`. Nếu browser tool lưu tạm ở đường dẫn mặc định, chỉ copy ảnh đã duyệt vào pack. Mỗi flow một mục trong index của run, có link tương đối đến ảnh, test case, issue và quyết định. Index phải mang đi cùng evidence pack khi PO review, theo nơi lưu được duyệt.

| Trường manifest mỗi ảnh | Nội dung |
|---|---|
| Identity | Run, phase, flow, case, revision, timestamp, viewport, browser, actor alias |
| State | Route đã bỏ query nhạy cảm, fixture alias, bước vừa làm, mô tả ngắn và expected vs actual |
| Evidence | File/link, functional result, visual verdict, API/readback hoặc trace ID đã làm sạch, issue ID/feedback ID |
| Review | `PO pending / accepted / changes requested / deferred`, thời điểm, lý do và người quyết định |

## 6. Execution strategy và checkpoints

Trình tự theo dependency. Trong mỗi batch chốt từng flow, sau đó gom review thành một checkpoint để PO mở gọn. PO review là gate để viết fix plan cho flow đó. Source audit và read-only case độc lập có thể tiếp tục khi chờ phản hồi. Sau khi PO duyệt fix plan, triển khai và regression theo scope, cập nhật ảnh chỉ cho màn hình bị tác động.

| WP · thứ tự | Các bước sẽ thực thi và đầu ra | Checkpoint và acceptance |
|---|---|---|
| **WP0 · Preflight** | [ ] Chốt source snapshot, target, permission, actor, fixture và owner dependencies (§3). [ ] Đọc hooks/test names và khóa case selection. [ ] Run readiness + business GETs có quyền, ghi blockers. | **CP0** Agent handoff runtime matrix và fixture plan. Ready hoặc blocker có owner và exact next action. Dùng checkpoint này cho phiên đầu. |
| **WP1 · V1.1** | [ ] X01 theo G → S → C → A; kiểm negative access và readbacks. [ ] Làm visual checklist, chụp pack X01 và đưa PO walkthrough. [ ] Sau PO review, triage và lập fix plan blocker đã xác nhận. [ ] Chờ PO duyệt trước khi sửa, rồi replay ca ảnh hưởng. | **CP1** PO thử cross-role demo, chọn cohort/resource và các blocker cần sửa. V1.1 exit theo §1. |
| **WP2 · V1.2 entry và reader** | [ ] L01 guest/discovery, L02 identity/account, L03 graph/reader, kết hợp alias/return-to và keyboard. [ ] Handoff ảnh CP2 và hỏi đúng các quyết định copy/navigation. [ ] Fix plan theo issue đã chốt; chạy lại changed journeys sau sửa. | **CP2** PO review Landing, Catalog, auth/return-to và Reader. Precondition cho progress/mutation cases. |
| **WP3 · V1.2 learner state** | [ ] L04 save/reload/Continue và account isolation. [ ] L05 My Roadmap manual/editor/archive/restore. [ ] Kiểm CAS/idempotency, xác minh fixture postconditions. [ ] Handoff screenshots và review. | **CP3** PO kiểm progression/Continue và composer; technical gate cho data integrity. |
| **WP4 · V1.2 integrations và compatibility** | [ ] L06–L11, ưu tiên Free/owned lesson access và các bề mặt Learner hiện hành. [ ] Audit compatibility và scoped readback trước lane gated. [ ] Ghi firm disposition cho thiếu quyền/fixture. [ ] Gom ảnh theo flow, PO quyết định phụ nào bắt buộc. | **CP4** PO review các tích hợp/bề mặt phụ và các giới hạn cần duyệt. Agent/finance qualification giữ disposition riêng. |
| **WP5 · Kết thúc V1.2** | [ ] Trên revision sau fixes, chạy lại X01 + đoạn L01–L05 bị tác động và regression chọn lọc cho L06–L11. [ ] So fixture cleanup, readback, role boundaries, UI/visual delta. [ ] Đối chiếu issue/PO status và bàn giao. | **CP5** PO nghiệm thu V1.2 trên evidence cập nhật, chốt exception hoặc trả issue về đúng WP. Giữ output có thể tiếp tục V1.3/V1.4. |

### Test batches và lệnh mục tiêu cho phiên sau

Các lệnh dưới đây là lựa chọn theo scope đã duyệt. Rà `beforeAll/afterAll`, seed/login, DB helper, network/third-party, `RUN_*` và fixture obligations của case trước khi chạy. Nếu case viết ngoài envelope, tách hoặc chọn đoạn safe bằng browser. Kiểm match `--list` trước khi thực thi. Playwright config chạy guard chung; nếu resource phụ chặn cả suite, tiếp tục manual browser test đủ boundary và không suy suite PASS. Dùng exact **test title** hoặc tên file đã đối chiếu, tránh broad glob.

| Batch | Lệnh hoặc lựa chọn hiện có | Điều kiện và kết quả cần lưu |
|---|---|---|
| WP0 · public data/architecture | `pnpm data:verify`; khi điều tra timeout, `pnpm exec vitest run tests/architecture/service-database-isolation.test.ts --testTimeout 60000` | Source-only, ghi exit/count và timing. Lần extended timeout có nhãn diagnostic; phiếu owner/network/DB grants theo evidence riêng. |
| WP1 · cross-role | `pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/development-demo-readonly.spec.ts tests/e2e/studio-entry-access.spec.ts --workers=1`; chọn case SQL và chạy bước MCP bắt buộc cho Creator → Learner public → Admin tại X01.2–X01.3. | Đặt `E2E_SKIP_SEED=true` trong process và kiểm receipt theo §3.1. Identity login/refresh có effect session. Progress write chỉ trong case fixture được phép. |
| WP2 · guest/auth/reader | `pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/roadmap/roadmap-experience.spec.ts --grep 'R2 guest graph' --workers=1`; chạy riêng `--grep 'R2 discovery'`, a11y hoặc [Profile return](../../../tests/e2e/profile-return-intent.spec.ts) theo lane. | Khi cần triage auth source trước, `pnpm --filter web-client exec vitest run src/app/actions/auth.test.ts`. Chỉ bật DB fixture của auth lifecycle cho case được phép, readiness/callback chưa đủ proof delivery. |
| WP3 · learner state | Lọc `tests/e2e/roadmap/roadmap-learner.spec.ts` theo `R3 SQL reader progress saves` và `R3 two tabs`. Trong [personal-roadmap.spec.ts](../../../tests/e2e/roadmap/personal-roadmap.spec.ts), xem case `R4 canonical preview does not create`, `R4 editor preserves private stable IDs` và `R4 CAS conflict retains draft`. | Kiểm ID/progress baseline trong từng case. Lưu revision/CAS, cursor, actor isolation, retry state và cleanup. Không dùng case lịch sử có fixture/approval riêng để thay ca mới. |
| WP4 · adjunct/Agent | Chọn case từ L06–L11. Với AI guest dùng `pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/roadmap/agent-unified-workspace.spec.ts --grep 'guest smoke' --workers=1`. | SAFE_OFF/draft case có thể ghi/xóa draft. Operator/Research specs có dispatch và native flows. Bundle finance spec có order/synthetic callback/refund; tách ngoài baseline. Dùng MCP view/readback cho lane có quyền đọc. |

**Phân công.** Codex tự xác minh route, hợp đồng, guard, owner data, regression, visual checklist và ảnh thực tế. Có thể dùng subagents độc lập cho UI/UX, business và backend theo repo policy, giao checkout/instructions và giới hạn scope trước. Một agent điều phối browser, data writes và run record để tránh đụng fixture hoặc budget. Gộp findings trùng nguyên nhân, kiểm lại source/evidence trước khi chốt. PO trực tiếp thử journeys, xác nhận copy/UX, phạm vi, ngoại lệ và acceptance. PO UAT không thay owner readback; technical PASS không thay PO product decision.

## 7. Issue, feedback và acceptance

**Vòng đời mỗi flow.** Source Audit → Runtime/E2E Test → Technical Verification → Visual Inspection → Screenshots → PO Review → Issue Analysis → Detailed Fix Plan → PO Approval → Implementation → Regression → Acceptance. Giữ kết quả audit và lần sau gắn thêm vào cùng flow thay vì khởi tạo lại.

| Loại finding | Khi ghi | Ví dụ seed từ baseline, xác minh lại theo case |
|---|---|---|
| `CONFIRMED BUG` | Expected từ contract khác actual, có repro an toàn hoặc source chứng minh rõ trong phạm vi và evidence cụ thể | Nếu L04 stale save làm mất note hoặc account đổi hiển thị history sai, ghi actual/readback và owner. |
| `UX ISSUE` | Hành vi kỹ thuật có nhưng khó hiểu, thiếu đường tiếp tục hoặc có vấn đề visual/a11y | V1-02 copy Landing về assessment/certificate; kiểm lại actual copy ở L01. |
| `PRODUCT GAP` | Kỳ vọng chưa chốt hoặc bề mặt hiện tại lệch hướng sản phẩm đã chốt | V1-04 target coverage và cohort; CV/JD/Tech hiện hữu nhưng không là product pillar. |
| `TECHNICAL RISK` | Điều kiện có thể làm sai boundary hoặc flaky evidence, chưa xác nhận product defect | V1-03 đường chuyển error message, V1-05 network boundary, V1-08 default test timeout. |
| `NOT YET VERIFIED` | Evidence chưa chạy hoặc lịch sử không đủ cho boundary hiện tại | Protected role journey trên HEAD, callback Google, notification delivery hoặc worker replay cần scope tương ứng. |

**Ưu tiên.** P0 cho lỗi an toàn, quyền hoặc hỏng/mất dữ liệu chặn demo. P1 cho chức năng trong scope không hoàn thành hoặc state sai làm ảnh hưởng trực tiếp đến journey. P2 cho cải tiến giới hạn có workaround/PO disposition. Case status dùng `PLANNED | PASS | FAIL | PARTIAL | BLOCKED | DEFER`. Mỗi kết quả ghi level `SOURCE | UNIT | MOCKED UI | DEV INTEGRATION | BROWSER E2E | LIVE | PO UAT` tương ứng với assertion. Với case không áp dụng do classification, ghi lý do và coverage còn giữ. Giữ mức ưu tiên và disposition riêng để thiếu evidence không tự thành bug.

**Ledger duy nhất cho mỗi run.** Dùng cùng index đã nêu ở §5. Mỗi dòng case chứa `FlowID / CaseID / RunID / revision / actor / prerequisite / expected / actual / level + status / evidence IDs / owner / next step`. Ảnh có ID riêng trong manifest. Feedback mẫu:

`FB-001 · L04.1 · run 20261125-01 · IMG L04.1/... · PO quan sát Continue mở Item khác sau reload · expected/actual · ISS-001 · Learning/Web · P1 · pending triage`

Agent tái hiện đúng fixture hoặc mẫu tương đương, ghi first/last observed revision, safe repro và rủi ro. Nếu cùng root cause, link nhiều FB/cases vào một ISS và giữ nguồn gốc từng feedback. PO quyết định `accept / changes requested / defer` trên flow hoặc ISSUE có owner, rationale và revisit date. Ghi lại case retest, evidence sau sửa và actor người nghiệm thu. Khi tiếp tục phiên khác, đọc index và lấy case tiếp theo có prerequisite đạt. Cập nhật revision và chỉ invalidate evidence nếu delta chạm nó.

**Từ UAT sang fix plan.** Mỗi fix plan dẫn `ISS → Case → evidence → owner/routes/callers → expected contract → minimal change → TDD/fixture → acceptance/regression → rollback`. Ghi effects và migration nếu thật sự cần. PO review scope/nghiệp vụ và phê duyệt trước sửa. Khi verify, ghi command/exit/assertions/skips, readback và ảnh updated. Với lỗi chưa rõ nguyên nhân, lập bước diagnostic hẹp và giữ trạng thái pending; thay đổi UI copy không đủ nếu lỗi upstream vẫn còn.

## 8. Rủi ro, quyết định PO và đề xuất mở đầu

| Điều cần chốt | Đề xuất và hệ quả |
|---|---|
| Demo V1.1 và scope quyền | Mở **WP0 → CP0**, dùng Development hiện có và stable accounts. Chọn SQL và một Free Creator sample có draft/published provenance. Duyệt specific learner progress fixture và actor thứ hai nếu cần negative test. Creator/Admin chỉ read/smoke. |
| Cohort và navigation | SQL + một Role branch đủ evidence. Quyết định target 21 SUPPORTED là release gate hay editorial milestone song song. Source navbar có Creator/AI top-level; đối chiếu với IA target Master §3 trong PO review, ghi mismatch, giữ chức năng hiện có cho tới quyết định. |
| CV/JD, Tech, Knowledge và Community | L06/L10 kiểm các bề mặt đang phục vụ và ranh giới use, ưu tiên core. Master §8 giữ Community/history, hợp nhất Goal/Pack/Knowledge, CV/JD và trend/radar ngoài active product direction. Chốt mức smoke/retained vs deeper qualification. Không thêm capability, promotion hoặc cắt bỏ bề mặt theo suy đoán. |
| Lanes có quyền riêng | Duyệt khi cần real Google/email, provider-bound CV/JD, LIVE Agent, native Owner effect, Test Mode commerce hoặc đổi môi trường. Lấy Free/owned flow và AI readback làm baseline. Giữ quyền vận hành Agent và gate Phase 3. |
| Shared blockers | V1-01 startup/readiness/guide, V1-05 trusted ingress, V1-08 timeout. Xác minh đúng process/target, ad hoc retries có lý do và tách unrelated suite failure. Nếu thiếu dependency, giữ case độc lập, không tạo stack thứ hai hoặc hạ evidence. |
| Visual acceptance và handoff | Duyệt D/M mặc định, 320 và tablet theo reflow thực tế, vị trí private share của evidence pack. Chốt người review CP1–CP5 và ngưỡng phản hồi/hiệu năng cho flow có ảnh hưởng sau baseline CP0. |

**Checkpoint nên bắt đầu là CP0.** Giao riêng việc chuẩn bị runtime, roadmap SQL/Role, Creator resource và quyền cho X01. Khi ready, Codex chạy X01, gửi ảnh CP1 và walkthrough PO. Dữ liệu từ CP1 quyết định fix plan đầu tiên và thứ tự các case V1.2. Phiên planning hiện tại ghi source inventory và kế hoạch dựa trên ba audit độc lập theo bề mặt và một lượt phản biện chung. Toàn bộ case trong matrix còn ở trạng thái `PLANNED`.

---

## 9. Checkpoint CP5 — V1.1–V1.2 Technical Closure (25/11/2026)

- **Trạng thái kỹ thuật**: **V1.1–V1.2 Technical Implementation & Verification COMPLETED** trên working tree sau sửa cuối (`db2ac583` + `ISS-001`–`ISS-016`); **PO visual & product acceptance giữ Pending**.
- **Ledger & Review Pack**: [EXECUTION-LEDGER.md](../../../tmp/v1-uat/20261125-01/EXECUTION-LEDGER.md) · [PO-REVIEW-PACK.md](../../../tmp/v1-uat/20261125-01/PO-REVIEW-PACK.md) (32 ảnh `L01`–`L11`, `X01` + hướng dẫn PO dùng thử).
- **Tổng kết 35 cases**: **28 PASS** · **5 PARTIAL** (`L02.2`, `L02.3`, `L06.2`, `L07.1`, `L07.3`) · **2 `BLOCKED`** (`L07.4` SePay Test Mode, `L11.3` LIVE AI / Owner Apply).
- **Kết quả CP5 sau sửa cuối**: `web-client` typecheck/eslint 0 lỗi; `web-client` unit **135/135 files (660/660)** pass; `tests/architecture` **6/6 (39/39)** pass; `pnpm data:verify` pass; E2E `authentication-lifecycle` **10/10**, `development-demo-readonly` **4/4**, `my-roadmap-stabilization` **3/3**, `personal-roadmap-composer` **2/2**, `access-recovery` non-S5 **5/5**, `roadmap-learner` **8/8**, `personal-roadmap` **8 pass + 1 skip + test 4 replay pass (34.5s)**, `roadmap-experience` **12 pass + 1 skip** (`7.7m`), `verify_l07_l09.mjs` **PASS**.
- **Bước tiếp theo cho PO**: Mở [PO-REVIEW-PACK.md](../../../tmp/v1-uat/20261125-01/PO-REVIEW-PACK.md) duyệt 32 ảnh và chạy walkthrough Development trước khi chốt mở **V1.3 Creator** / **V1.4 Admin & Finance**.
