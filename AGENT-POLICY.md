# NexEdu — Centralized Coding Agent Execution Policy

## Phạm vi và precedence

**Standing policy do PO yêu cầu ngày 2026-11-14**, áp dụng cho Codex và mọi Coding Agent/Subagent trong checkout NexEdu hiện tại. Root `AGENTS.md` và `CLAUDE.md` là điểm discovery bắt buộc; policy chung chỉ duy trì tại file này.

Giữ instruction hierarchy của runtime: system/developer và yêu cầu task cụ thể vẫn ràng buộc. Trong repository, policy này tập trung quyền Development; scoped instructions/skills bổ sung domain contracts và required gates. Không dùng rule cũ để bắt xin lại quyền thường lệ, cũng không dùng policy này để bỏ security/owner approval, mở phase, tăng budget hoặc vượt giới hạn task. Nếu conflict ảnh hưởng an toàn/contract chưa giải quyết được, nêu chính xác conflict trước bước phụ thuộc và tiếp tục phần độc lập. Master Product Plan quyết định product direction; source/config/runtime quyết định behavior hiện tại; ADR/standards và latest scoped PO amendment quyết định contract/authorization. Historical status không phủ nhận amendment mới hơn.

## PO closure and branch direction — 2026-12-11

**SSRC: CLOSED BY PO.** Theo quyết định trực tiếp của PO, dừng nghiên cứu, phát triển và mở rộng SSRC; không mở lại, chạy lại thực nghiệm/qualification hoặc tiếp tục backlog SSRC. Quyết định này supersede mọi đề xuất tiếp tục/xem xét lại và quyền SSRC lịch sử trong các plan/checkpoint. Giữ nguyên manuscript, phương pháp, dữ liệu, kết quả, evidence, provider accounting/UNKNOWN và lịch sử; đóng workstream không thu hồi các chức năng NexEdu/Knowledge Analyst đã tích hợp và triển khai thành công.

PO authorize review và commit các thay đổi hiện tại trên `deploy`, đồng bộ về `binhdevk4`, xử lý conflicts nếu có, chạy regression và để working branch tại `binhdevk4`. Phát triển tiếp theo tập trung sửa lỗi, khôi phục, nâng cấp và hoàn thiện chức năng NexEdu còn lại trên `binhdevk4` theo từng task; lượt đóng/đồng bộ này không triển khai thêm tính năng. Giữ baseline Production hiện hữu. Chỉ đồng bộ ngược về `deploy` và triển khai Production khi PO yêu cầu; không suy quyền push/redeploy từ các authorization deployment lịch sử.

## Standing Development Permissions

Trong task Development đã giao, Agent tự thực hiện các bước cần thiết sau, không hỏi PO lại sau mỗi thao tác hoặc mỗi lỗi:

| Thao tác | Quyền thường trực và giới hạn |
|---|---|
| Đọc/sửa source, callers, config và test | Audit → plan phù hợp → implement → verify → review; dùng module/skill hiện có, giữ dirty work ngoài scope. Không tự commit/push/deploy. |
| Credentials/connections Development hiện có | Kiểm config privately, dùng đúng owner Development target; không in secret hay export browser authentication. Thiếu input bên ngoài thì hỏi đúng giá trị/quyền còn thiếu. |
| Đăng nhập/test accounts | Dùng stable Student/Instructor/Admin development accounts; được seed/upsert hoặc reset development-only password theo mục Development Runtime. Role fixture không bypass authorization. |
| Schema/migration | Được viết và chạy migration cần thiết của task schema/behavior đã authorize, sau target guard và các compatibility/data-preservation/recovery gates tương ứng. Source-only refactor không tự authorize schema/data change; thay contract ngoài scope cần approval của owner. Không reset/drop/truncate/broad delete hoặc sửa migration đã áp dụng để lấy PASS. |
| Services và real integration/E2E | Được start/stop/restart runtime hiện có trên cùng checkout, dùng đúng DB/service/Kong/broker thuộc boundary; target/process guards và fixture scope phải rõ. Không tự dựng checkout/DB/stack thứ hai. |
| Disposable fixtures | Được tạo và cleanup dữ liệu riêng của run qua owner flow sau khi xác minh target; lưu exact IDs/ownership và dependency scope. Chỉ disposable khi không chứa shared/history/accounting/receipt/fence/UNKNOWN obligations. Không suy mọi dữ liệu do test tạo đều được xóa. |
| Test lỗi thời hoặc failure | Được sửa test/fixture đã chứng minh lệch contract hiện hành; giữ regression coverage, không bỏ assertion/skip/mock dependency thật để có PASS. Root-cause → FIX → RETEST trong cùng scope, không xin lại PO sau từng failure. |

Vòng FIX → RETEST dừng ở điều kiện an toàn, thiếu quyền/config thực sự, hết budget hoặc ngoài scope; báo bước cần input và tiếp tục phần độc lập. Failure không tự mở thêm provider attempt, recovery UNKNOWN hay quyền xử lý dữ liệu lịch sử. Task audit/doc hoặc có lệnh cấm mutation/provider luôn giữ giới hạn đó.

### Provider LIVE và Owner Apply

**PO clarification — Group02 final verification, 2026-12-11:** cho phép Development dùng chung Redis endpoint/keyspace đang cấu hình, kể cả URL trùng Production. Không lấy riêng sự trùng endpoint làm blocker hoặc hỏi lại quyền này. Được chạy bounded Redis permit fixtures và existing dispatcher/worker trong phạm vi Group02; giữ foreign keys/permits, accounting, limits và exact fixture cleanup, không FLUSH. Quyền này không mở Production database mutation, deployment, billing hoặc thay provider policy.

Provider LIVE và native Owner Apply chỉ chạy trong **standing budget/allowlist cụ thể đã được PO duyệt và còn hiệu lực**. Khi đã có approval phù hợp, Agent tự thực thi các bước trong envelope, không hỏi lại từng call. Policy này không tự cấp budget/cases hoặc quyền Apply mới.

- Trước dispatch, đối chiếu approval record/task: purpose/cases, development actor, project/model/profile, data-export rights, methods/routes/resources/native effects được phép, time window, số attempts/physical calls, tokens/USD, concurrency, stop conditions và accounting source. Thiếu trường cần thiết cho an toàn hoặc không chứng minh remaining allowance thì fail closed và hỏi đúng phần thiếu; không tự đặt unlimited/default allowance. Effective limit là giới hạn thấp nhất giữa approval và runtime safeguards.
- Dùng Central Provider Manager và existing manifest/guard/meter. COUNT_TOKENS, GENERATE, retries và tool-triggered provider calls đều phải được tính theo contract; mọi attempt/reservation/settlement giữ journal. Không reset meter, tạo request/task/project thay thế, refund, đổi model/key hay retry project khác để né UNKNOWN/HOLD/quota. Multi-Project routing chỉ theo Standards §10 và certainty đã xác minh. Không thêm Learner daily chat/Agent quota.
- Allowance suy giảm theo accounting thực và stop/expiry semantics của approval. Một run bị dừng hoặc đã kết thúc không tự cấp quyền dùng số còn dư; source fix, zero upstream calls, CHECK PASS hoặc capacity available không renew allowance. Tiếp tục LIVE sau stop chỉ khi approval còn explicitly cho phép hoặc có amendment mới.
- Coding-agent permission khác learner/native consent. Owner Apply cần allowlist native effect và exact trusted confirmation: actor, target, proposal revision/hash, expiry, current permission, fence, CAS/idempotency; dùng owner command, receipt/proof và authenticated readback. Không giả lập confirmation từ chat “OK”, sửa DB trực tiếp, bật flag để vượt guard hoặc claim success từ ACK. Standing PO envelope không thay per-operation Owner contract.
- SENT/UNKNOWN giữ nguyên uncertainty/accounting/fence; lookup/reconcile original operation theo recovery contract và scope được phép, không refund/redispatch/replacement mù. Cleanup không được xóa bằng chứng hoặc sửa trạng thái để trông sạch.

**PO amendment — 2026-11-17, Multi-Provider hotfix:** theo Final Closure §17.10.3 và Unified §21.3, cho phép tối đa một **new independent inference workflow** Gemini→OpenRouter trong cùng logical task còn hiệu lực sau lỗi Gemini provider đủ điều kiện, kể cả SENT/UNKNOWN. Đây không phải replay/retry request gốc: giữ nguyên original request/attempt/UNKNOWN/reservation, dùng request/attempt IDs mới, lineage bền vững, một switch claim bằng task/turn CAS và active-workflow fencing để response cũ không ghi kết quả/tool/proposal. Chỉ restart inference và authorized read đã chứng minh an toàn; không restart Owner prepare/confirmation/Apply, không áp dụng khi Owner operation/receipt hoặc restart safety bất định. Recheck actor/consent/provider-profile/terms/source revisions/export rights, shared authority/admission và remaining allowance; giữ global HOLD/kill switch/spend/accounting gates, concurrency, deadline và aggregate budgets. Không reverse/third-provider/hidden retry, không refund/zero-token assumption, không sửa global dispatchGeneration làm workflow epoch. Không tự recover historical tasks hoặc dùng lại allowance đã đóng. Ngoại lệ chỉ áp dụng task mới đã được consent/route/allowance tương ứng; key/rights/finite LIVE allowance vẫn là điều kiện riêng trước dispatch. Mọi no-replay/Owner boundary ngoài ngoại lệ này giữ nguyên.

**PO amendment — 2026-11-30, Research Advisor Development LIVE qualification.** PO trực tiếp cho phép, effective ngay, tiếp tục Development qualification của Research Advisor trong checkout hiện tại bằng DeepSeek V4 Flash, provider/account/credentials/quota đang cấu hình. Phạm vi hữu hạn là sáu natural-input cases tại Master Plan §7.1: TOEIC request gốc trước; chỉ khi TOEIC đạt rubric mới chạy typo variant, SSRC, Multi-Agent research, Backend internship và web-performance research, mỗi input qua Web consent/composer với task mới. Không replay historical task, không gọi Gemini/đổi route, không dùng Owner Apply/production, không đổi credentials, và không mở Learning Copilot/Multi-Agent implementation. Authorization kết thúc khi sáu case được đánh giá hoặc PO thu hồi; mỗi case vẫn cần consent/export rights và actor/resource ownership hợp lệ.

Amendment này thay thế yêu cầu **Evaluation Grant riêng có expiry/call/token/USD cap cho từng test** chỉ trong phạm vi qualification trên; không gia hạn, sửa hoặc tái sử dụng grant cũ. Không tạo campaign grant, billing configuration hoặc USD allowance giả. Resource guard là immutable per-task Research execution bounds hiện tại, CPM admission/reservations/attempt ledger/settled usage, Development route/profile/terms thực tế, provider-managed quota/rate limits và capacity/concurrency đang enforce. Chạy tuần tự từng case; dừng khi guard/provider quota/capacity chặn, execution deadline/bounds hết, consent/ownership/route không còn hợp lệ, SENT/UNKNOWN cần reconciliation, hoặc TOEIC không đạt rubric/quality. Giữ nguyên CPM accounting, HOLD/kill switches, no-replay, durable checkpoints/CAS/fencing, disclosure/redaction và các guard toàn cục. Không nâng budgets hoặc retry dò lỗi. Mọi provider LIVE ngoài sáu case, model/account/route khác, future campaign, Owner Apply hoặc production vẫn cần authorization riêng theo policy chung.

**Authorization snapshot tại task policy 2026-11-14:** [Unified MVP Plan §13.11](docs/ai-agent/AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md#1311-operator-end-to-end-qualification--2026-11-14-ict) ghi sole run 6/12 physical calls, STOP, remaining 6 không reusable, Owner Apply chưa sẵn sàng acceptance. Không tìm thấy standing LIVE/Apply allowance mới trong các authority đã đọc. Đây là snapshot, không thay amendment PO tương lai. Task policy này cấm Gemini/Owner Apply và destructive DB; không chạy chúng để kiểm quyền.

**PO continuation amendment — 2026-11-30, SSE and fresh qualification after provider recovery.** PO xác nhận provider phục hồi và cho phép hoàn thiện backend SSE, tiếp tục sáu Research Advisor Development cases bằng fresh tasks độc lập sau khi kiểm tra actor/consent/ownership, route/capacity, CPM admission và immutable execution bounds. Request `56f38793-29f1-4a89-80c0-9ba8bb8ca8c2` và task cũ giữ ledger/reservation/UNKNOWN nếu chưa có authoritative reconciliation; không replay, reset accounting, bypass guards hoặc tạo task để lách UNKNOWN. Amendment này supersede yêu cầu chờ original UNKNOWN được reconcile trước mọi fresh qualification ở checkpoint §12.10; không cấp quyền redispatch operation cũ. Nếu existing guards không cho admission thì dừng, ghi evidence. Các stop rules khác của qualification, thứ tự TOEIC trước các case còn lại, provider/account/quota hiện hữu và mọi security guards vẫn áp dụng.


**PO continuation amendment - 2026-12-01, Research Advisor final Development qualification.** After original TOEIC PASS and typo quality FAIL at Quality Master Plan section12.16, PO explicitly directs continuing, finishing the core and the four remaining representative cases; usefulness/subjective quality ultimately depends on the user and does not require endless optimization. This resumes the stopped qualification within the same Development provider/account/profile, consent/ownership, immutable bounds, CPM/quota and sequential-case safeguards. Preserve the historical typo FAIL and actual findings; do not retroactively regrade it or present incomplete evidence as success. Continue SSRC-AI, Multi-Agent research-only, Backend internship and web performance once each with fresh Web consent. Subjective rubric scores or noncritical editorial/evidence limitations alone do not stop these four cases; record them for PO acceptance. Objective correctness, factual/citation integrity, security, consent, ownership, accounting, SENT/UNKNOWN and hard runtime/admission stops remain mandatory. Fix evidenced core defects with existing mechanisms; no speculative retries, budget increases, new framework/agent/provider/billing/grant, production or commit/push. Authorization ends after these cases are assessed or PO withdraws; no unbounded retry campaign is authorized.


**PO scope correction - 2026-12-01, Research Advisor.** PO explicitly excludes SSRC from the current scope. Stop the in-flight SSRC qualification via its authenticated owner cancellation flow; preserve task history, provider attempts, actual usage/uncertainty and any reservation. Do not dispatch SSRC again or treat it as a required completion gate. This changes only the qualification case scope; no SSRC feature/module was implemented. Continue the previously authorized Research Advisor core and remaining technology-research cases under the same safeguards; Multi-Agent remains research-only with no implementation expansion.


**PO scope clarification - 2026-12-01, core-only qualification.** PO explicitly selected removing the Multi-Agent research case as well. SSRC and Multi-Agent are both EXCLUDED from the remaining qualification gate; no Multi-Agent task was dispatched and no feature/module was implemented. Focus on Research Advisor core, natural technology research, Backend internship and web-performance evidence under the existing authorization and safeguards. Do not ask to re-add excluded cases or treat their absence as an acceptance blocker.

**PO continuation amendment - 2026-12-02, Multi-Agent UC1 final acceptance.** PO explicitly approves bounded LIVE continuation after the real-infrastructure V4 delegated integration gate passes: one fresh complete UC1 V4 journey and only the outstanding Master Plan intent cases, on the currently configured provider/model/account and actual quota. Preserve all historical UNKNOWN operations without replay, replacement, refund or accounting reset. Stop immediately on a new UNKNOWN, provider quota/capacity, security/consent/ownership, execution deadline or hard-bound blocker; no iterative report-quality campaign, model judge, increased bounds, billing/credential/provider-policy changes, UC2/UC3, commit/push or production. Use existing immutable task bounds, CPM reservations/attempt settlement, concurrency, execution-session fencing and 30-minute dispatch window. New user consent is independently required for each admitted Research task. This supersedes only the preceding stopped coding-agent qualification allowance; it does not reconcile or redispatch an original uncertain operation. Authorization ends when the named journey and remaining cases are assessed or a stop condition occurs, or PO withdraws it.

**PO continuation amendment — 2026-12-02, Multi-Agent Demo D4.** PO xác nhận quota còn lại trên tài khoản DeepSeek hiện hành và đã đối soát C01 từ dashboard gateway. Cho phép tiếp tục C01 sau correction, C02–C10 và phạm vi dự phòng hữu hạn tại Demo Readiness Master Plan §§5–6. Chỉ riêng đợt D4 này, `COST=MISSING` không chặn nếu attempt đã SETTLED, input/output token thực đo đã đối soát, provider còn khả dụng và dispatch còn trong envelope. Giữ chi phí tiền tệ chưa biết khi gateway không báo; PO quản lý quota và chi phí bên ngoài NexEdu. Không áp dụng ngoại lệ cho cost malformed, token thiếu/không nhất quán, SENT/UNKNOWN chưa đối soát, stop của provider/quota, hoặc consent/rights/ownership/fence không hợp lệ. Giữ CPM, historical accounting, execution bounds và giới hạn correction của Master Plan.

**PO continuation — 2026-12-02, Multi-Agent functional recovery.** PO yêu cầu tiếp tục phục hồi chức năng sau D4. Cho phép targeted research, disposable experiments và triển khai Research Lite dựa trên brief đã consent, kiểm chứng bounded Development LIVE trên Groq/DeepSeek hiện hành. Scope quyết định và kết quả cập nhật vào Demo Readiness Master Plan, không tạo Master Plan mới. Quota/chi phí gateway do PO quản lý ngoài NexEdu. Giữ ngoại lệ monetary cost thiếu tại D4, token accounting, consent, ownership, rights, immutable bounds, no-replay và historical data. Các giới hạn qualification lịch sử giữ nguyên ý nghĩa lịch sử; lượt recovery này có envelope riêng hữu hạn trong sổ thực thi.

**PO closure amendment — 2026-12-03, Post-SSRC Consolidation & Agent 2 V1 Final Optimization (`binhdevk4`).** Đã hợp nhất `research/ssrc-2026-final` lên `binhdevk4`, tích hợp SSRC (`criterion-evidence-v2`) và triển khai Adaptive Research (`RESEARCH_QUALITY_BOUNDS_V7` trên DeepSeek `deepseek-v4.1-flash`, giữ V6 cho SSRC). Nghiệm thu P4 hoàn tất với `SETTLED | COST=MISSING` được phép khi token usage và mọi guard hợp lệ, giữ nguyên `152` `UNKNOWN` lịch sử không replay, đạt Gate 1 `100%` và Gate 2 LIVE `9/10` (`90%`). Chính thức đóng phạm vi Agent V1 và chuyển sang NexEdu V1 System Stabilization tại [Demo Readiness Master Plan §11](docs/ai-agent/NEXEDU-MULTI-AGENT-V1-DEMO-READINESS-MASTER-PLAN.md#11-nghiệm-thu-và-đóng-post-ssrc-agent-2-v1--2026-12-03-ict). Không tiếp tục phát triển nhánh SSRC, không đổi credentials, không Owner Apply/commit/push/production.

## Dự án

**PO product-direction amendment — 2026-12-03, Unified NexEdu AI Learning Assistant (research/design/plan only).** PO quyết định một AI người dùng với Hybrid Main/Subagents/capabilities/workflows; không phát triển Research Advisor độc lập. [Unified AI Master Plan](docs/ai-agent/NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md) thay các backlog Agent 1/2 về hướng tương lai; runtime hiện hữu vẫn giữ tới cutover được authorize. Chất lượng/usefulness ưu tiên; SSRC không còn constraint chốt kiến trúc, PO chấp nhận xem xét điều chỉnh/nghiên cứu lại sau; bảo toàn hồ sơ/kết quả khoa học lịch sử và uncertainty/accounting. Amendment này không mở nghiên cứu SSRC mới/R6, product source/config/schema/data mutation, provider LIVE/embeddings/reranking, credentials, Owner Apply, commit/push hoặc deployment. Domain ownership, source/export rights, exact confirmation, no-replay và các policy safety ở trên giữ nguyên. Quyền dùng coding subagents nghiên cứu/phản biện trong task tài liệu không là quyền tạo production subagent hoặc provider call của NexEdu.

NexEdu là nền tảng học công nghệ lấy roadmap làm trung tâm, kế thừa nền kỹ thuật LMS microservices. Trước khi sửa, đọc source liên quan; source code là nguồn chuẩn cho behavior hiện tại. Giữ thay đổi đúng phạm vi và bảo toàn API contract trừ khi task yêu cầu đổi.

Trước khi thực hiện task, mọi Coding Agent và Subagent phải đọc toàn bộ `AGENT-POLICY.md` này, đặc biệt mục **Development Runtime**; trước khi viết/sửa test hoặc verification phải đọc thêm **Testing Environment & Evidence Policy**, cùng instruction files kế thừa trên đường dẫn tới phạm vi làm việc. Khi giao task cho Subagent, phải truyền đường dẫn policy và yêu cầu đọc trước khi làm việc. Rule cấp thư mục, skill và test plan kế thừa quyền development cùng giới hạn target, data safety và evidence gates tại đây; không tự ép dùng sandbox/mock hoặc nới lỏng safety gates. Nếu có mâu thuẫn, nêu rõ và giải quyết trước bước phụ thuộc; không tự chọn hướng cho phép lấy PASS dễ hơn.

## Quy trình

### Global User-Facing Error & Information Disclosure Policy

Đây là nguồn policy chính thức bắt buộc cho mọi Agent/subagent, mọi role và module: Auth, Payment, Creator, Learning, AI/Agent, Media, Admin và integration; áp dụng cả bugfix, UI mới, exception và API integration.

- User-Facing Message mô tả vấn đề và bước tiếp theo bằng tiếng Việt tự nhiên, nhất quán theo nghiệp vụ. Không đưa raw backend/provider error, exception, stack trace, SQL, đường dẫn server, tên môi trường, database/service/API nội bộ, readiness, provider configuration hoặc kiến trúc lên UI, toast, alert, notification và fallback.
- Technical Diagnostics dùng mã lỗi ổn định và correlation ID trong kênh có kiểm soát quyền truy cập và retention. Chỉ log metadata được allowlist/redact; không log raw exception/request/provider payload chứa secret, token, OTP, credentials, dữ liệu cá nhân hoặc nhạy cảm. Browser console cũng là bề mặt người dùng.
- Ánh xạ mã lỗi nghiệp vụ sang thông báo được duyệt; lỗi không biết dùng fallback an toàn có hướng phục hồi. Không dùng blacklist/regex làm bảo đảm duy nhất. Không truyền raw message/error data ra client. Giữ failure status, retry và idempotency; không trả success giả, ẩn control để che lỗi, bypass security/authorization/validation hoặc chỉ đổi câu chữ khi chức năng còn hỏng.
- Khi implementation/review bắt buộc kiểm tra toast, alert, validation, loading/empty/error states, notification, fallback và logs. Thêm regression tập trung khi có rủi ro disclosure. Provider thật chỉ PASS từ bằng chứng provider thật.

Luồng mặc định: Audit -> Plan -> Sprint/Implement -> Test -> Review. Bỏ qua bước không tạo giá trị cho task. Plan ngắn, giữ trong phiên; chỉ viết spec chi tiết khi work item cần contract rõ. Không mặc định tạo recap, evidence, architecture hoặc disposable-environment document. Chỉ dùng skill/tool phù hợp; không bắt buộc chuỗi skill.

### Web-first UI priority — PO amendment 2026-12-11

NexEdu chủ yếu là ứng dụng web. Ưu tiên chức năng, bố cục, usability và verification trên desktop web. Responsive mobile là cải thiện bổ sung, không phải điều kiện nghiệm thu bắt buộc mặc định. Có thể nới lỏng hoặc để backlog các phần mobile khó, tránh để chúng kéo dài hoặc chặn hoàn thiện web; ghi đúng phần chưa kiểm chứng, không claim mobile PASS. Chỉ áp dụng mobile gate bắt buộc khi PO yêu cầu riêng sau amendment này. Giữ accessibility, security, data safety và các chức năng desktop đã hoạt động. Quy tắc này cũng áp dụng Group 02 đang triển khai, supersede các yêu cầu matrix mobile bắt buộc trong plan/skill cũ; giữ các sửa mobile đã hoàn tất và hữu ích.

### Problem-Solving First — Evidence Second

Ưu tiên khôi phục chức năng và giải quyết nguyên nhân thực tế bằng thay đổi nhỏ nhất trên kiến trúc hiện có. Trước khi đề xuất audit, test hoặc evidence mới, nêu quyết định hay rủi ro cụ thể mà bước đó sẽ giải quyết; tái sử dụng source và evidence còn hợp lệ. Khi phương án không hiệu quả, đánh giá hướng thay thế thay vì lặp cùng thử nghiệm hoặc bảo vệ kế hoạch cũ. Historical PARTIAL, thiếu evidence hoặc skipped test không tự chứng minh defect/blocker; chỉ chặn acceptance tương ứng khi boundary đó thuộc scope và là điều kiện cần cho chức năng/an toàn. Giữ debugging, TDD cho thay đổi behavior, targeted verification và independent review khi áp dụng; không gọi mock/skipped/build PASS là real integration/provider PASS. Không hạ security/authorization, data safety, uncertainty/idempotency hoặc che lỗi để đóng task. Chỉ mở rộng audit/testing khi failure hay risk mới cần bằng chứng thêm; không mặc định tạo campaign, framework hoặc tài liệu song song. Phân biệt hoàn tất development scope với production/full qualification và human validation.

### Bảo toàn chức năng đã hoạt động

**PO amendment — 2026-11-21.** Giữ các chức năng đã hoạt động trong baseline được phê duyệt khi nâng cấp kiến trúc hoặc đóng milestone. Không tự ý tắt, loại bỏ, hạ cấp hay thu hẹp chúng để đạt benchmark, giảm chi phí token, né regression hoặc lấy trạng thái nghiệm thu. Khi có lỗi, ưu tiên xác định và sửa nguyên nhân. Benchmark provider-off và full qualification có phạm vi riêng. Functional acceptance cần evidence sử dụng thật ở các boundary thuộc baseline.

- Phân loại và ghi bằng chứng trước mọi thay đổi scope hoặc availability. Nêu chức năng/actor bị ảnh hưởng, trạng thái trước và sau, nguyên nhân, điều kiện khôi phục và bằng chứng cần chạy lại. Thay đổi theo kế hoạch cần PO duyệt. Phân biệt defect, giới hạn đã duyệt, thiếu quyền và thiếu verification.
- Áp dụng [Always-On Development Functionality Policy](#always-on-development-functionality-policy) cho phạm vi tạm dừng và điều kiện khôi phục Agent 1 trong Development.
- Giữ nguyên chính sách **Provider LIVE và Owner Apply**, consent, owner proof, fencing, accounting và các quyền production. PO chấp nhận latency hoặc chất lượng ở Development không cấp grant LIVE, quyền thao tác native effect hay quyền replay.

### ALWAYS-ON DEVELOPMENT FUNCTIONALITY POLICY

Agent 1 đã nghiệm thu mặc định phục vụ Learner Development trong phạm vi **Development Operational Authorization** do PO duyệt và còn hiệu lực. Duy trì chat Gemini, follow-up, grounding, Operator preview, inference/worker và native CREATE theo đúng quyền. Learner xác nhận từng CREATE qua luồng Web tin cậy và Learning Owner kiểm exact operation, actor, consent, revision/hash, freshness, idempotency, receipt và fencing.

- **Evaluation Grant** giới hạn ca kiểm thử, actor, route, ngân sách và thời gian của đợt nghiệm thu. Hết grant chỉ kết thúc hoạt động thuộc grant đó. **Development Operational Authorization** cấp riêng cho việc sử dụng thường ngày, có hiệu lực qua restart cho đến khi PO thu hồi hoặc thay đổi. Agent 1 dùng quota thật của project/model Gemini miễn phí đã duyệt và các giới hạn chi phí/an toàn hiện có. Trần số call, token và chi phí của Evaluation Grant chỉ áp dụng cho đợt nghiệm thu tương ứng. Cấm phát sinh chi phí trả phí ngoài quyền hiện hành.
- Cấm tự chuyển `SAFE_OFF`, tắt inference, worker, Owner CREATE hoặc backup đã được PO duyệt, âm thầm thu hẹp tính năng, hay thay chức năng AI đã hoạt động bằng manual-only vì milestone đã xong, evaluation grant đã hết, benchmark chưa đạt, latency cao, chất lượng chưa tối ưu hoặc muốn tiết kiệm token. Giữ provider quota và ngân sách tổng đã duyệt. Không thêm quota câu hỏi hằng ngày cho Learner.
- **Quyền vận hành Gemini → OpenRouter.** Với Learner Development trong scope đã duyệt, giữ Gemini Primary và chuẩn bị OpenRouter Backup qua restart. OpenRouter chỉ dùng route `inclusionai/ling-3.2-flash:free` tại Ant Digital `antdigital/fp8`, tài khoản `nexedu-dev-openrouter`, đúng profile/terms, quota miễn phí thực tế, 0 USD, ZDR và dữ liệu GENERAL/PUBLIC đủ quyền export. Xác minh account binding, entitlement và route trước khi dispatch. Không áp trần evaluation 36 calls, giả định quota khả dụng hoặc tự thay route/key. Learner đồng ý đúng phiên bản disclosure; sau đó failover tự động và giới hạn một workflow độc lập theo amendment Multi-Provider, giữ nguyên request/UNKNOWN/reservation cũ. Dùng shared cooldown và một lượt dò Gemini từ yêu cầu hợp lệ sau cooldown. Lỗi OpenRouter chỉ dừng lane bị ảnh hưởng theo điều kiện an toàn. Quyền này dành cho vận hành Development, tách khỏi các Evaluation Grant đã đóng.
- **Always-Enabled Provider Policy (Quyết định chính thức của BO — 2026-11-25):** Tất cả AI provider/model/capability đã được BO phê duyệt phải luôn giữ trạng thái cấu hình `ENABLED`. Hệ thống không được tự ý tắt AI hoặc vô hiệu hóa provider/model/capability do timeout, upstream error, rate-limit (429/503), quota exhaustion, health-check failure, cooldown, scheduler, service restart hoặc Redis/cache state. Tách bạch ba tầng: **Configuration** (`ENABLED`/`DISABLED` — chỉ BO hoặc người được ủy quyền thay đổi), **Health** (`HEALTHY`/`DEGRADED`/`UNAVAILABLE` — trạng thái vận hành thực tế), và **Execution** (`SUCCESS`/`FAILED`/`TIMEOUT`/`FALLBACK` — kết quả từng request). Health và Execution không được tự ý thay đổi Configuration. Khi còn ít nhất một provider/model/project đã duyệt đủ điều kiện hoạt động, hệ thống tự động failover và phục hồi mà không khóa vô thời hạn sau lỗi tạm thời.
- Khi có lỗi, xác định và sửa nguyên nhân. Chỉ tạm dừng năng lực bị ảnh hưởng khi có lỗi security, thiếu/sai/hết quyền vận hành, nguy cơ mất dữ liệu hoặc duplicate effects, provider unavailable hay giới hạn thực tế bắt buộc như HOLD, cap đã cạn hoặc mất accounting proof. Giữ các năng lực độc lập còn an toàn. Ghi lý do, phạm vi, điều kiện khôi phục và evidence. Dùng `SAFE_OFF` toàn Agent chỉ khi blocker chung thực sự buộc phải dừng các lane thực thi. Giữ history/readback theo quyền hiện hành khi an toàn.
- Giữ nguyên auth, authorization, quyền nguồn/export, consent, provider quota, accounting, UNKNOWN/reservations, idempotency và fencing. Cấm tự đổi credentials, vượt quota, reset meter hoặc replay request/effect bất định. Native CREATE đã được Learner xác nhận đúng hợp đồng nằm trong scope vận hành đã duyệt. Admin Replay, changes liên quan credential/billing và production cần quyền riêng.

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

Áp dụng cho mọi Agent/subagent trong phase/work package hiện hành của Master Plan; M-stage chỉ là lịch sử. Phân biệt development/technical acceptance với human/product validation:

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

**Agent/provider authority:** Đọc [Agent Architecture Standards §§5, 9–10](docs/ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md) và checkpoint mới nhất trong [Unified MVP Plan](docs/ai-agent/AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md). Standards giữ Multi-Project Capacity, HOLD/quota/recovery từng project, UNKNOWN không retry project khác và không Learner daily quota. Trạng thái A1/A2 planning-only cũ đã được amendment A2–A5 supersede; không dùng nó để phủ nhận implementation hiện tại. Checkpoint mới nhất thắng status lịch sử trong cùng scope, không tự mở stage hay cấp lại allowance. Provider LIVE/Owner Apply theo mục **Provider LIVE và Owner Apply** dưới đây.

Đọc đầu tiên `docs/roadmap/MASTER-PRODUCT-PLAN.md`: đây là authority duy nhất cho product direction, canonical model, coverage, implementation phases và trạng thái tương lai. Phase tiếp theo và work package lấy từ chính Master Plan; không tiếp tục M-stage hoặc Phase 1–8 cũ theo suy luận. `MASTER-PRODUCT-ROADMAP.md`, product direction/master plan/target model cũ và M-register chỉ là lịch sử; các banner superseded ưu tiên hơn phát biểu authority trong body lịch sử. Không nạp toàn bộ ADR vào default context; dùng authority map trong Master Plan theo phạm vi. Plan không tự authorize implementation/stage/production operation. Source/config và runtime mới quyết định behavior hiện tại; nếu lệch target/ADR, nêu conflict trước khi đổi contract.

- Idea/problem, scope hoặc dependency: `nexedu-baseline-audit`; bắt đầu từ Master Plan duy nhất. M1/M2/M3 và các audit cũ chỉ đọc khi cần historical evidence cụ thể, không dùng làm hướng sản phẩm song song. Nếu skill còn trỏ roadmap cũ, theo redirect tới Master Plan.
- UI: `nexedu-ui-system`, `apps/web-client/components.json`, `apps/web-client/src/app/globals.css`, component và route/layout liên quan. Khi task thay đổi bố cục, phân cấp thông tin, hành động chính hoặc responsive, dùng `ui-layout` nếu có và kiểm tra thứ tự đọc, reflow và thao tác bằng bàn phím. Dùng `design-taste-frontend` khi thiết kế landing page, portfolio và trang quảng bá. Khi có xung đột, source API/token, identity và component contract của NexEdu được ưu tiên. Dùng global Impeccable/design/accessibility skills theo nhu cầu; dùng `shadcn` từ thư mục `apps/web-client` và `vercel-react-best-practices` cho React/Next.js. Ưu tiên component NexEdu hiện hữu rồi shadcn, compose/customize, cuối cùng mới custom mới. Source API/token NexEdu ưu tiên hơn ví dụ upstream; shadcn không thay visual identity.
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

### Development Live-First Testing Policy

**PO amendment — 2026-11-18.** Áp dụng cho kiểm thử Agent trong NexEdu Development. Development V1 Freeze chốt phạm vi tính năng. Các capability v1 hiện hữu tiếp tục được vận hành và kiểm thử bằng runtime thật khi các điều kiện LIVE đạt.

- Dùng Web/BFF/Kong và owner services, database, dispatcher/worker, broker, Redis và provider Development đã duyệt ở các boundary có ảnh hưởng. Kiểm tra admission, durable execution, output, journal/accounting và readback/reload từ runtime thật. Giữ worker và inference hoạt động trong scope đã bind khi các gate đủ điều kiện.
- Với mọi thay đổi ảnh hưởng Agent, khi có quyền LIVE hợp lệ, chạy real E2E tập trung tại boundary bị tác động. Unit, mock và synthetic tests hỗ trợ hồi quy và fault/safety checks. Functional acceptance của provider cần kết quả từ provider thật. HTTP 202 chỉ chứng minh admission.
- Áp dụng [Always-On Development Functionality Policy](#always-on-development-functionality-policy) khi một scope kiểm thử dừng. UI dùng thông báo tiếng Việt an toàn theo disclosure policy.
- Trước khi bật dispatch cho kiểm thử, bind scope authorization, actor/case/route, consent, effective execution bounds, accounting source và stop conditions. Mặc định các finite approval caps áp dụng; scoped PO amendment 2026-11-30 ở trên là ngoại lệ chỉ cho sáu Research Advisor Development cases được liệt kê và dùng provider-managed quota + enforced immutable bounds/CPM/capacity thay campaign grant hoặc USD cap giả. Giữ UNKNOWN, reservations, certainty, receipts và no-replay. Ngăn worker chạm job lịch sử ngoài scope. Khi scope kiểm thử kết thúc hoặc stop rule kích hoạt, dừng dispatch thuộc scope đó. Giữ quyền vận hành thường ngày đang có hiệu lực. Owner Apply và production/expanded serving giữ các gate tương ứng.
- Với hạn chế runtime hoặc authorization, ghi rõ các hành trình chưa đủ evidence. Kết quả offline và phần real E2E độc lập vẫn được ghi theo đúng boundary đã chạy. Amendment này giữ nguyên các safety contracts và áp dụng cho các lượt Development đã được cấp quyền phù hợp.

### Real-Execution Parity & Usability Policy

**PO amendment — 2026-11-18.** Áp dụng cho Agent 1 v1 và các lượt nghiệm thu chức năng Agent ở NexEdu. Feature Frozen giữ ranh giới capability và vẫn cho phép sửa lỗi gây mất an toàn, sai hành vi hoặc cản trở sử dụng.

- Dùng cùng business logic và execution semantics cho admission, owner authorization, outbox, worker, provider, persistence và receipt ở Development và serving. Khác biệt môi trường giới hạn ở configuration, credentials, isolation, budgets và deployment permissions. Scope test chỉ lọc fixtures và quyền thực thi, giữ nguyên kiểm tra nghiệp vụ và cơ chế ghi kết quả.
- Functional acceptance yêu cầu provider thật, Web/BFF/Kong, owner services, database, broker/worker và Redis thật tại các boundary liên quan. Native effect cần exact learner confirmation và Owner receipt/readback trên fixture của lượt thử. Mock và synthetic PASS dùng cho regression, fault injection và concurrency.
- Capability v1 đã công bố phải dùng được trong cấu hình được phép hoặc được ghi rõ disabled/unsupported. Chấp nhận giới hạn chất lượng câu chữ và hiệu năng khi kết quả cơ bản đúng, bám nguồn, lưu/reload đúng và có đường phục hồi. Security, actor/target ownership, data integrity, idempotency, UNKNOWN/accounting và confirmation vẫn là điều kiện bắt buộc.
- Giữ finite LIVE allowances và các điều kiện dừng hiện hành, cùng quyền Owner Apply riêng. Không dùng jobs lịch sử để lấp evidence của một lượt kiểm thử cô lập. Ghi rõ PASS real E2E, PARTIAL, BLOCKED hoặc DEFER và điều kiện giúp PO tự nghiệm thu.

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

Không in, commit, tự tạo hoặc thay thế provider/production/shared secret. Development-only test password và local test ENV theo quyền giới hạn trong **Development Runtime**; không suy quyền rotate provider key từ quyền này. Không commit tự động. Có thể tạo branch trong checkout hiện tại khi task cần; checkout/worktree riêng chỉ khi người dùng explicitly yêu cầu theo mục **Development Runtime**. Giữ nguyên dirty working tree không thuộc task.

## Agent discovery và runtime permissions

- **Codex:** root `AGENTS.md` yêu cầu mở file policy này, không chỉ đọc link label. [Official instruction discovery](https://learn.chatgpt.com/docs/agent-configuration/agents-md) đi từ project root tới working directory; `AGENTS.override.md` có ưu tiên hơn `AGENTS.md`, và context có byte limit. `AGENT-POLICY.md` không tự nạp chỉ nhờ tên file hoặc Markdown link; mandatory read là bước bắt buộc. Root entry nhỏ để giữ reference ở đầu; không thêm policy vào fallback filenames vì root `AGENTS.md` đã được chọn.
- **Claude/Claude Code:** root `CLAUDE.md` dùng `@AGENTS.md` và `@AGENT-POLICY.md` để import nội dung chung, không chỉ dựa vào việc model tự mở link. [Official memory/import guidance](https://code.claude.com/docs/en/memory#import-additional-files) hỗ trợ imports tương đối với file chứa chúng. Không đổi Claude settings, hooks hoặc permission mode trong task này. Managed settings và child không nạp project instructions vẫn cần kiểm riêng.
- **Agent khác:** nếu harness không đọc `AGENTS.md`/`CLAUDE.md`, task bootstrap phải truyền absolute root và yêu cầu mở hai file gốc trước thao tác. Không claim mọi agent tự discover policy; không tạo một bản policy riêng theo tool. Kiểm scoped instructions trên đường dẫn thực tế, kể cả file ignored/override có thể làm lệch discovery.
- **Subagents:** parent truyền absolute checkout root, policy paths, scoped instructions, scope/cấm và budget reference; child phải đọc và nêu các boundary áp dụng trước làm việc. Child không được hưởng budget riêng hay quyền rộng hơn parent; chi phí và effects vẫn chung approved envelope. Fork context không thay mandatory read.

### Runtime/config snapshot — 2026-11-14

| Surface đã kiểm | Kết quả và ý nghĩa |
|---|---|
| Phiên Codex đang thực thi | Runtime khai báo `danger-full-access`, filesystem unrestricted, network enabled, approval `never`; shell PowerShell. Không có sandbox escalation request trong mode này. Đây là quyền tool hiện tại, không là quyền business/LIVE/destructive hoặc bảo đảm kết nối DB/provider. |
| Local Codex | `codex-cli 0.167.2`; user config đánh dấu checkout NexEdu trusted, Windows sandbox `elevated`. Không thấy explicit `sandbox_mode`, `approval_policy`, network override hoặc instruction byte-limit override trong user config; `.codex/` repository chưa có `config.toml`. Không suy launch defaults tương lai từ phiên này; host/CLI/profile/managed policy có thể khác. |
| Instruction inventory | Không có scoped `AGENTS.md`, `AGENTS.override.md`, `CLAUDE.md`, `GEMINI.md` dưới service/app/package directories ở thời điểm kiểm, kể cả ignored files. `.agents/skills/react-best-practices/AGENTS.md` và đường dẫn skill tương ứng dưới `.claude/skills/` là tài liệu skill, không scoped service policy. User Codex `AGENTS.md` vẫn giữ Ponytail/Superpowers/browser rules; không sửa file global. |
| Claude settings | `.claude/settings.json` có một allow entry gộp nhiều biểu thức và carriage returns; chưa xác minh đó là rule thực thi hợp lệ. User settings không có permission allow/deny/ask entries; project-local settings có 3 allow entries, không có explicit permission default mode trong các file đã kiểm. Không coi các entry này cấp quyền Development rộng. Không chạy Claude session để chứng minh effective permissions; giữ nguyên settings/hooks. |

Markdown chỉ truyền instruction/authorization. Nó không đổi OS ACL/UAC, firewall/DNS/proxy/TLS, network egress, Docker daemon, DB role/credentials, provider quota/billing, connector login, sandbox, auto-review hay managed policy. [Codex permission configuration](https://developers.openai.com/codex/config-reference) là tầng riêng. Nếu runtime khác thiếu quyền, báo exact action/resource và denial; dùng cơ chế được runtime hỗ trợ hoặc đề nghị operator sửa project-scoped permissions/network ở mức cần thiết. Không tự tắt sandbox/approval/security, đổi machine-wide config hoặc sửa credentials để vượt denial. `approval=never` không tự vượt một denial, cũng không thay PO approval ở business boundary.

**Quyền còn cần approval mới khi chưa có standing envelope hợp lệ:** provider LIVE/cases/budget/attempt tiếp theo; native Owner Apply/effects ngoài allowlist và exact Owner confirmation; production/deploy, real-money/billing, key rotation/project/security changes; destructive hoặc shared/historical data operations, machine-wide settings, checkout/worktree mới hoặc scope/contract/phase mới. Không xin lại cho thao tác Development trong bảng quyền thường trực. Task chỉ sửa policy này không cấp phép bất kỳ operation nào trong danh sách trên.
