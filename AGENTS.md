# Quy tắc Agent NexEdu

## Dự án

NexEdu là nền tảng học công nghệ lấy roadmap làm trung tâm, kế thừa nền kỹ thuật LMS microservices. Trước khi sửa, đọc source liên quan; source code là nguồn chuẩn cho behavior hiện tại. Giữ thay đổi đúng phạm vi và bảo toàn API contract trừ khi task yêu cầu đổi.

Trước khi thực hiện task, mọi Coding Agent và Subagent phải đọc file này, đặc biệt mục **Development Runtime**; trước khi viết/sửa test hoặc verification phải đọc thêm **Testing Environment & Evidence Policy**, cùng instruction files kế thừa trên đường dẫn tới phạm vi làm việc. Khi giao task cho Subagent, phải truyền đường dẫn policy và yêu cầu đọc trước khi làm việc. Rule cấp thư mục, skill và test plan kế thừa quyền development cùng giới hạn target, data safety và evidence gates tại đây; không tự ép dùng sandbox/mock hoặc nới lỏng safety gates. Nếu có mâu thuẫn, nêu rõ và giải quyết trước bước phụ thuộc; không tự chọn hướng cho phép lấy PASS dễ hơn.

## Quy trình

### Global User-Facing Error & Information Disclosure Policy

Đây là nguồn policy chính thức bắt buộc cho mọi Agent/subagent, mọi role và module: Auth, Payment, Creator, Learning, AI/Agent, Media, Admin và integration; áp dụng cả bugfix, UI mới, exception và API integration.

- User-Facing Message mô tả vấn đề và bước tiếp theo bằng tiếng Việt tự nhiên, nhất quán theo nghiệp vụ. Không đưa raw backend/provider error, exception, stack trace, SQL, đường dẫn server, tên môi trường, database/service/API nội bộ, readiness, provider configuration hoặc kiến trúc lên UI, toast, alert, notification và fallback.
- Technical Diagnostics dùng mã lỗi ổn định và correlation ID trong kênh có kiểm soát quyền truy cập và retention. Chỉ log metadata được allowlist/redact; không log raw exception/request/provider payload chứa secret, token, OTP, credentials, dữ liệu cá nhân hoặc nhạy cảm. Browser console cũng là bề mặt người dùng.
- Ánh xạ mã lỗi nghiệp vụ sang thông báo được duyệt; lỗi không biết dùng fallback an toàn có hướng phục hồi. Không dùng blacklist/regex làm bảo đảm duy nhất. Không truyền raw message/error data ra client. Giữ failure status, retry và idempotency; không trả success giả, ẩn control để che lỗi, bypass security/authorization/validation hoặc chỉ đổi câu chữ khi chức năng còn hỏng.
- Khi implementation/review bắt buộc kiểm tra toast, alert, validation, loading/empty/error states, notification, fallback và logs. Thêm regression tập trung khi có rủi ro disclosure. Provider thật chỉ PASS từ bằng chứng provider thật.

Luồng mặc định: Audit -> Plan -> Sprint/Implement -> Test -> Review. Bỏ qua bước không tạo giá trị cho task. Plan ngắn, giữ trong phiên; chỉ viết spec chi tiết khi work item cần contract rõ. Không mặc định tạo recap, evidence, architecture hoặc disposable-environment document. Chỉ dùng skill/tool phù hợp; không bắt buộc chuỗi skill.

### Problem-Solving First — Evidence Second

Ưu tiên khôi phục chức năng và giải quyết nguyên nhân thực tế bằng thay đổi nhỏ nhất trên kiến trúc hiện có. Trước khi đề xuất audit, test hoặc evidence mới, nêu quyết định hay rủi ro cụ thể mà bước đó sẽ giải quyết; tái sử dụng source và evidence còn hợp lệ. Khi phương án không hiệu quả, đánh giá hướng thay thế thay vì lặp cùng thử nghiệm hoặc bảo vệ kế hoạch cũ. Historical PARTIAL, thiếu evidence hoặc skipped test không tự chứng minh defect/blocker; chỉ chặn acceptance tương ứng khi boundary đó thuộc scope và là điều kiện cần cho chức năng/an toàn. Giữ debugging, TDD cho thay đổi behavior, targeted verification và independent review khi áp dụng; không gọi mock/skipped/build PASS là real integration/provider PASS. Không hạ security/authorization, data safety, uncertainty/idempotency hoặc che lỗi để đóng task. Chỉ mở rộng audit/testing khi failure hay risk mới cần bằng chứng thêm; không mặc định tạo campaign, framework hoặc tài liệu song song. Phân biệt hoàn tất development scope với production/full qualification và human validation.

## Repository Organization & Test Hygiene — Mandatory Agent Rules

Áp dụng bắt buộc cho tất cả Coding Agent, Main Agent và mọi Subagent, xuyên suốt NexEdu và không phụ thuộc loại task, khi tạo mới, chỉnh sửa, refactor hoặc kiểm thử source code.

### 1. Cấu trúc repository gọn gàng, có tổ chức

- Luôn tuân thủ cấu trúc và naming convention hiện có của NexEdu.
- Tổ chức source code theo domain, feature hoặc trách nhiệm rõ ràng; áp dụng nhất quán từ thư mục gốc đến các thư mục con.
- Không để hàng chục file hoặc folder không liên quan nằm ngang hàng nếu có thể gom nhóm hợp lý.
- Không tạo folder, abstraction, layer hoặc package mới khi chưa có nhu cầu thực tế.
- Ưu tiên sử dụng lại module, component, hook, utility và cấu trúc hiện có.
- Mỗi module cần có ownership rõ ràng; không trộn business logic, UI, infrastructure và test một cách tùy tiện.
- Với Next.js, giữ đúng App Router convention, Route Groups, URL, layout và authorization.
- Không refactor hàng loạt chỉ để thay đổi hình thức hoặc giảm số lượng folder.

**Mục tiêu:** Source code dễ tìm kiếm, dễ đọc, dễ bảo trì, ít phân tán và không over-engineering.

### 2. Test tối thiểu nhưng có giá trị

- Không tự động tạo test file cho mọi component, hook, helper hoặc thay đổi nhỏ.
- UI ưu tiên kiểm tra trực tiếp bằng browser và các test suite hiện có. Chỉ bổ sung automated tests cho hành vi quan trọng, regression có thật hoặc logic phức tạp.
- Service ưu tiên kiểm thử business rules, API contracts, authorization, data integrity và các luồng có rủi ro.
- Dataset ưu tiên kiểm chứng schema, consistency, invariants và những quy tắc dữ liệu quan trọng.
- Trước khi viết test mới, kiểm tra khả năng tái sử dụng hoặc mở rộng test hiện có.
- Không tạo nhiều test trùng lặp chỉ để tăng số lượng test hoặc coverage.
- Không viết test chỉ để chứng minh một implementation hiển nhiên.

**Nguyên tắc:** Test đủ để bảo vệ hành vi quan trọng, không biến test thành phần lớn hơn cả chức năng cần triển khai.

### 3. Quản lý test và cleanup

- Test phải nằm đúng phạm vi sở hữu: Web, Service, Package hoặc cross-system.
- Tuân thủ convention colocated test hoặc thư mục test hiện có; không phân tán tùy tiện.
- Phân biệt rõ persistent regression tests và temporary verification scripts.
- Sau khi hoàn tất công việc, dọn test tạm, script thử nghiệm, mock không sử dụng, screenshot, trace, report và artifact sinh ra trong quá trình kiểm thử.
- Rà soát test cũ; chỉ xóa khi đã lỗi thời, trùng lặp hoặc không còn giá trị, sau khi xác minh không làm mất regression coverage.
- Không xóa test còn giá trị chỉ vì đã PASS hoặc đã tồn tại lâu.
- Không tích lũy file test, fixture và artifact không còn owner hoặc mục đích rõ ràng.
- Không xóa evidence lịch sử, canonical data hoặc fixture còn được sử dụng.

### 4. Trách nhiệm của Agent

Trước khi tạo file mới, Agent phải xác định:

- Có module hoặc test hiện tại có thể tái sử dụng không?
- File nên thuộc domain hoặc thư mục nào?
- Có thực sự cần tạo folder hoặc test mới không?
- Sau khi hoàn thành, có file tạm, artifact hoặc code dư thừa cần cleanup không?

Ưu tiên thay đổi nhỏ, đúng ownership, có kiểm chứng và không ảnh hưởng các chức năng khác.

**Definition of Done:** Code được tổ chức đúng chỗ, không tạo cấu trúc thừa, test cần thiết PASS, không để lại file tạm hoặc artifact không cần thiết, không xóa nhầm test và evidence quan trọng.

Quy tắc này áp dụng cho Main Agent và mọi Subagent, không phụ thuộc vào loại task.

## Global Working Rule — Technical acceptance và human/product validation

Áp dụng cho mọi Agent/subagent, M4 và các M-stage sau. Phân biệt development/technical acceptance với human/product validation:

- Khi task thuộc development, implementation, regression, E2E, runtime acceptance hoặc architecture verification, không hỏi Product Owner cung cấp người thật đóng vai learner, reviewer, Creator, support operator hoặc participant.
- Agent được tự tạo/reuse development accounts, fixtures và bounded scenarios để kiểm tra flow kỹ thuật trong phạm vi task được authorize; giữ các giới hạn riêng của task về data, historical evidence, môi trường và credentials.
- Các flow project → review → revision → Q&A, editorial workflow, support capacity và Creator contribution có thể được kiểm tra về contract, state transition, permission, recovery, UI và API bằng development scenario. Scenario phải được ghi rõ là technical/development evidence.
- Development fixture hoặc Agent-generated review không phải human validation, usefulness, learning effectiveness, reviewer capacity thực tế hoặc willingness-to-pay evidence. Không claim human PASS từ test, fixture, seed, Agent review hoặc synthetic scenario.
- Nếu spec/register yêu cầu bằng chứng người thật nhưng PO chưa explicitly authorize human study/rehearsal, ghi phần đó là `HUMAN VALIDATION PENDING` và tiếp tục hoàn thành technical scope có thể làm được.
- Thiếu người thật không phải technical failure hoặc blocker cho implementation, trừ khi capability kỹ thuật thật sự phụ thuộc input bên ngoài không thể mô phỏng hợp lệ. Kiểm tra config/input hiện có theo development rules trước khi kết luận bị chặn.
- Chỉ hỏi PO về người thật khi PO đã explicitly authorize human validation, real operational rehearsal hoặc real provider-money operation, hoặc khi quyết định đó không thể suy ra từ product spec. Spec nhắc tới human evidence tự nó không authorize tuyển người hoặc yêu cầu PO tham gia.
- Code review độc lập bằng subagent vẫn được khuyến khích. Quy tắc này giới hạn yêu cầu người thật tham gia như learner/reviewer/operator/participant, không giới hạn technical review.
- Actual human review/workload/SLA/usefulness/WTP là `HUMAN VALIDATION PENDING`; tiếp tục technical implementation/acceptance đã authorize mà không hỏi lại PO phải đóng vai reviewer/learner. M4 và các M-stage là lịch sử; phase hiện tại theo Master Plan. Technical PASS không tự authorize closure, real operations hoặc stage mới.

## Authority theo task

**Agent PO policy — 2026-11-03:** Đọc [Agent Architecture Standards §10](docs/ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md#10-quyết-định-po-multi-project-capacity--2026-11-03) và [A1/A2 implementation plan](docs/ai-agent/implementation/A1-A2-HARNESS-AND-READ-IMPLEMENTATION-PLAN.md) khi làm Agent/provider capacity. Multi-Project Capacity là quyết định bắt buộc: tận dụng hai Gemini Projects, HOLD/quota/recovery scope từng project, UNKNOWN không retry project khác; không Learner chat/Agent daily quota. Toàn pool thiếu capacity báo PO bổ sung C/D/E, không âm thầm cắt lượt Learner. A0 development đã đóng theo PO, technical PARTIAL tại [A0 §9.16](docs/ai-agent/implementation/A0-IMPLEMENTATION-PLAN.md#916-po-development-closure--2026-11-03); A1/A2 hiện planning only, không tự triển khai hoặc mở stage. Authority chi tiết nằm trong Standards, không diễn giải lại từ numeric limits/archive cũ.

Đọc đầu tiên `docs/roadmap/MASTER-PRODUCT-PLAN.md`: đây là authority duy nhất cho product direction, canonical model, coverage, implementation phases và trạng thái tương lai. Phase tiếp theo và work package lấy từ chính Master Plan; không tiếp tục M-stage hoặc Phase 1–8 cũ theo suy luận. `MASTER-PRODUCT-ROADMAP.md`, product direction/master plan/target model cũ và M-register chỉ là lịch sử; các banner superseded ưu tiên hơn phát biểu authority trong body lịch sử. Không nạp toàn bộ ADR vào default context; dùng authority map trong Master Plan theo phạm vi. Plan không tự authorize implementation/stage/production operation. Source/config và runtime mới quyết định behavior hiện tại; nếu lệch target/ADR, nêu conflict trước khi đổi contract.

- Idea/problem, scope hoặc dependency: `nexedu-baseline-audit`; bắt đầu từ Master Plan duy nhất. M1/M2/M3 và các audit cũ chỉ đọc khi cần historical evidence cụ thể, không dùng làm hướng sản phẩm song song. Nếu skill còn trỏ roadmap cũ, theo redirect tới Master Plan.
- UI: `nexedu-ui-system`, `apps/web-client/components.json`, `apps/web-client/src/app/globals.css`, component và route/layout liên quan. Nạp `design-taste-frontend` cho mọi task có bố cục hoặc style UI và phối hợp với `nexedu-ui-system` cùng skill UI/design/accessibility phù hợp. Taste Skill hiện tập trung vào landing page, portfolio và redesign; dùng nguyên tắc phù hợp theo ngữ cảnh ở dashboard, bảng dữ liệu và UI nhiều bước, không ép các cấu trúc marketing như AIDA/hero/bento vào đó. Khi có xung đột, source API/token, identity và component contract của NexEdu được ưu tiên. Dùng global Impeccable/design/accessibility skills theo nhu cầu; dùng `shadcn` từ thư mục `apps/web-client` và `vercel-react-best-practices` cho React/Next.js. Ưu tiên component NexEdu hiện hữu rồi shadcn, compose/customize, cuối cùng mới custom mới. Source API/token NexEdu ưu tiên hơn ví dụ upstream; shadcn không thay visual identity.
- Publish/version, enrollment/evidence, assessment: ADR-006, ADR-007, ADR-008 trong `docs/decisions/` và source Course/Learning owner tương ứng.
- Completion/certificate, media/transcript/caption: ADR-009, ADR-010 và source Learning/Course/Media tương ứng.
- Payment/entitlement/OAuth, Kafka/outbox/DLQ/service ownership: ADR-004, ADR-011, ADR-003, ADR-001/002; `kong.yml`, owner-service schema/source và `packages/types`.
- Retrieval, knowledge/mastery, AI draft: ADR-014, ADR-015, ADR-018; `packages/types/src/knowledge-state.ts`, Learning foundation và Course draft-assistance source. AI/Agent không sở hữu grading, mastery, payment, entitlement, certificate hoặc publish decision.
- Review/acceptance: `nexedu-review-baseline`; baseline đã thống nhất, source, test và runtime mới. Claim evaluation/thesis cần ADR-016 và `docs/research/{CHARTER,PROTOCOL,MEASUREMENT}.md`; technical PASS không chứng minh human learning effectiveness hoặc real provider settlement.

Repo-local skills nằm tại `.agents/skills`; global skills/MCP không duplicate ở repo. Skill upstream `react-best-practices` có tên discovery `vercel-react-best-practices`. Không sửa cấu hình, hook hoặc workflow riêng của Claude/Claude Code trong task Codex. Khi người dùng yêu cầu đồng bộ quy tắc chung, được cập nhật `CLAUDE.md` cùng `AGENTS.md`.

## Development Runtime

Coding Agent làm việc như Developer của NexEdu, trực tiếp trên repository/working tree, Development Database thật và tài nguyên development hiện có của **chính project checkout hiện tại**. Dùng normal development path: service hiện có, Docker/Compose, Kong và approved Development DB của từng owner (Neon hoặc local theo cấu hình được duyệt).

- **Quyền development thường lệ:** được đọc/sửa source, chạy command/build/test, start/stop/restart service, chạy migration và thao tác development cần thiết để hoàn thành task đã giao; không xin phép lại cho từng bước trong phạm vi đó. Được kết nối **READ/WRITE** Development DB thật bằng cấu hình/credentials hiện có sau khi xác minh đúng owner/DB target theo policy bên dưới. Quyền READ/WRITE bao gồm thao tác dữ liệu cần thiết của task, không chỉ query read-only; giữ validation, authorization, owner isolation và bảo vệ dữ liệu hiện có.
- **Execution environment:** sandbox chỉ giới hạn process/tool đang chạy, không phải môi trường development mặc định hoặc nơi bắt buộc làm mọi việc. Khi sandbox không truy cập được DB/service, chủ động dùng terminal/runtime development có quyền phù hợp trên cùng checkout qua cơ chế cấp quyền hợp lệ. Phân biệt authorization làm task đã có với technical permission của tool/OS/network: không hỏi lại scope đã được giao; nếu thực sự thiếu technical permission, báo rõ resource/action và quyền còn thiếu, yêu cầu cấp đúng quyền. Không bypass security, tắt guard/TLS hoặc đổi credentials để vượt giới hạn.
- **Một môi trường development:** không tự tạo clone/checkout/worktree, database, service stack hoặc môi trường thứ hai để thay thế NexEdu đang sử dụng, kể cả để tránh sandbox restriction hay lấy test PASS. Khởi động lại các service/containers hiện có không phải tạo stack mới. Chỉ tạo checkout/worktree riêng khi người dùng explicitly yêu cầu; branch trong checkout hiện tại không tự cấp quyền dựng môi trường khác.
- **Giới hạn dữ liệu và phạm vi:** xác minh Development target trước mọi DB mutation/migration. Không reset database, drop/recreate schema/database hoặc xóa dữ liệu có sẵn; chỉ cleanup fixture do chính test/run tạo, theo **Testing Environment & Evidence Policy**. Migration phải thuộc task và bảo toàn dữ liệu hiện có; không dùng migration reset làm setup/cleanup. Không tác động Production. Hỏi trước khi đổi machine-wide setting hoặc làm việc ngoài phạm vi task; nhãn development/shared không tự cấp thêm quyền. Task chỉ audit/doc hoặc có lệnh cấm test/mutation vẫn giữ nguyên giới hạn đó.

ENV / Credential rule: Khi integration bị chặn bởi ENV, API key, OAuth credential, webhook secret hoặc provider config, Agent phải tự kiểm tra config hiện có trước. Nếu vẫn cần giá trị bên ngoài thì hỏi người dùng trực tiếp; không tự bỏ qua integration chỉ vì lý do bảo mật. Development/test credential được phép cập nhật và sử dụng để test. Không commit, log hoặc ghi secret vào tài liệu. Chỉ đánh dấu BLOCKED sau khi đã hỏi mà chưa có credential/config phù hợp.

Reusable development test identities: Maintain stable Student/Instructor/Admin development accounts for common verification flows. The Agent may create or update local development/test ENV values, generate or reset development-only passwords, and seed/upsert these accounts idempotently without asking for approval. Reuse these identities across Playwright/manual regression runs; create scenario-specific users separately and clean them up afterward. Never modify production/shared credentials without approval, and never hard-code, commit, log or document secrets. Root local `.env` uses existing `E2E_STUDENT_FREE_EMAIL`, `E2E_INSTRUCTOR_EMAIL`, `E2E_ADMIN_EMAIL`, `E2E_PASSWORD`; synchronize with `pnpm dev:seed:accounts`.
## Test và Browser

### Testing Environment & Evidence Policy

Đây là nguồn policy testing chính thức cho toàn repository, mọi Coding Agent/Subagent, instruction cấp thư mục và skill; `CLAUDE.md` dẫn chiếu thay vì duy trì bản sao. Phải áp dụng trước khi thiết kế test, chọn command/runtime hoặc đưa ra kết luận verification.

- **Đúng cấp kiểm thử:** unit test được dùng mock/stub khi phù hợp. Integration, database, real-process, E2E và acceptance tests phải chạy đúng Development DB/service thực tế của NexEdu theo boundary và yêu cầu kiểm thử. Không thay DB/service/broker thuộc boundary đang nghiệm thu bằng SQLite, in-memory database, sandbox DB, container DB mới, mock API hoặc fake response để lấy PASS. Fixture riêng được tạo qua flow thật trên đúng Development target là dữ liệu kiểm thử hợp lệ, không phải evidence giả. Test synthetic/mocked dùng để bổ trợ phải ghi rõ nhãn/phạm vi và không thay kết quả integration/E2E/real-provider bắt buộc.
- **Sandbox/access failure:** áp dụng mục **Development Runtime** để chuyển execution context hợp lệ khi sandbox bị chặn (ví dụ CONNECT `EACCES`), giữ nguyên Development target/credentials và guard. Không suy sandbox/worktree/terminal/container là DB target hoặc môi trường nghiệm thu riêng. Nếu thực sự thiếu quyền/config, báo rõ bước chưa kiểm chứng và yêu cầu cấp quyền/input cần thiết; hoàn tất phần độc lập, không fallback DB giả/mock, hạ gate hoặc tuyên bố PASS.
- **Guard trước mutation:** kiểm config privately, xác minh approved owner Development target bằng `scripts/assert-development-env.mjs --service <owner> --connect`; dùng wrapper `scripts/with-development-database.mjs` cho DB commands phù hợp. Xác minh target thực tế của chính test process/service, không chỉ shell khác; `NODE_ENV=development`, tên DB hoặc `/readyz=200` riêng lẻ không đủ. Nếu guard thất bại hoặc identity chưa rõ, dừng mutation. Không hard-code URL/secret vào test/tài liệu, không bypass owner isolation, không truy cập Production để testing/verification.
- **Fixture và cleanup có giới hạn:** tạo fixture riêng, ghi nhận IDs/ownership của mỗi run và chỉ cleanup dữ liệu do run đó tạo, bằng lifecycle/owner API hiện có khi phù hợp. Reuse stable development test identities theo mục trên; không cleanup account/fixture có sẵn hoặc dữ liệu không xác định được ownership. Không reset/reseed toàn DB, truncate, broad delete, drop schema hoặc xóa business data/receipts/history/evidence có sẵn để chạy test. Cleanup thất bại phải báo IDs và trạng thái an toàn, không mở rộng phạm vi xóa.
- **Evidence đúng môi trường:** PASS chỉ cho assertion thực sự chạy trên đúng môi trường/boundary yêu cầu. Ghi command, exit code, số test thực chạy/skipped, target identity đã xác minh (không secret), source/runtime version và giới hạn evidence trong báo cáo/ledger hiện có. Mock/unit PASS, skipped/disabled tests, guard PASS hoặc build PASS không chứng minh integration/E2E/process/provider PASS. Thiếu evidence phải ghi chưa kiểm chứng/PARTIAL hoặc trạng thái blocker phù hợp; không gắn nhãn PASS có điều kiện.
- **Gate của agent/review:** trước chạy test, chốt cấp kiểm thử, required real dependencies, verified Development target và fixture/cleanup scope. Trước kết luận, đối chiếu evidence với đúng gate; reviewer không chấp nhận PASS thiếu môi trường/target evidence. Task chỉ audit/doc hoặc cấm test/mutation không tự authorize kết nối DB, chạy test hay thay dữ liệu từ policy này.

Giữ ít test nhưng bảo vệ behavior, invariant và API contract quan trọng. Chỉ xóa test khi đã xác minh lỗi thời, trùng lặp hoặc không còn giá trị và không làm mất regression coverage; test nằm ngoài normal test path không tự nó là lý do để xóa.

Dùng Playwright MCP có sẵn trong phiên để kiểm tra UI/runtime trực tiếp. Giữ @playwright/test cho regression journey lâu dài. Không tạo ad-hoc browser runner hoặc temporary infrastructure khi MCP và development runtime đã đủ. Dọn test data và artifact do task tạo.

Chạy check liên quan hẹp nhất trước; chỉ mở rộng khi risk hoặc lỗi cần thêm bằng chứng. Thiếu human participant không chặn technical development; ghi HUMAN VALIDATION PENDING chỉ khi tiêu chí thật sự cần con người.

## Kiến trúc

- Client gọi backend qua Kong. Kong xác minh JWT và inject x-user-id, x-user-role.
- Protected route tin identity header do Gateway inject. Route dưới /internal/* yêu cầu x-internal-secret.
- Validate input không tin cậy; kiểm tra actor/resource ownership ở service và signature/idempotency cho payment webhook.
- Service không đọc database của service khác. Mỗi service sở hữu Prisma schema và migration.
- Kafka consumer phải idempotent. Payment-critical event dùng transactional outbox, retry và DLQ khi phù hợp.
- API response giữ ApiResponse<T>: success, code, message, data và trace_id.
- Backend refactor rules, owner map và feature disposition: [Backend Architecture Standards](docs/architecture/BACKEND-ARCHITECTURE-STANDARDS.md), [Service Ownership](docs/architecture/SERVICE-OWNERSHIP.md), [Feature Disposition Register](docs/architecture/FEATURE-DISPOSITION-REGISTER.md). Chúng chỉ áp dụng trong scope refactor đã được authorize và không thay authority sản phẩm của Master Plan/ADR.

## Secrets và Git

Không in, tự tạo hoặc thay thế real secret. Không commit tự động. Có thể tạo branch trong checkout hiện tại khi task cần; checkout/worktree riêng chỉ khi người dùng explicitly yêu cầu theo mục **Development Runtime**. Giữ nguyên dirty working tree không thuộc task.
