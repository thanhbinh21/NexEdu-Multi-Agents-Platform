# NexEdu — AI Stabilization & Final Recovery

**Quyết định PO · 2026-11-28 ICT · IMPLEMENTATION.** Phạm vi dưới đây thay thế handoff audit-only và các yêu cầu quản lý quyền AI/mô hình trước đây. Hướng sản phẩm nằm tại [AI Master Plan](NEXEDU-AI-ACCESS-GOVERNANCE-AND-QUALITY-IMPROVEMENT-MASTER-PLAN.md).

| Hạng mục | Triển khai và điều kiện nghiệm thu |
|---|---|
| Xác thực và Admin | Kiểm thử Google verified email và liên kết an toàn, email/password đăng ký xác minh một lần, đăng nhập lại, Admin whitelist và attestation của hai tài khoản. Từ chối cấp quyền Admin qua UI/API. |
| Quyền sử dụng AI | Bỏ AI email allowlist, capability grants, deepseek-routing grants và role restriction qua Web/BFF/Kong/Auth/Learning/AI Service/Worker. Kiểm chứng Admin, Learner và Creator truy cập Companion/Operator, Career và Research. Phủ trường hợp thiếu phiên, tài khoản bị khóa, khác chủ sở hữu và thiếu consent. |
| Dashboard | Trang /admin/ai có usage từ ledger và trạng thái ba nhóm. Kiểm bộ lọc, dữ liệu token thiếu, bật/tắt độc lập, tải lại, chặn yêu cầu mới trong bảo trì và giữ kết quả đã lưu. Browser E2E desktop/mobile và visual review là điều kiện riêng. |
| Khôi phục runtime | Build, restart Development bằng launcher hiện có, xác nhận Web/BFF/Kong/Auth/Learning/AI, Kafka/Worker và DB. Trace /my-roadmaps/operator và /admin/ai từ trình duyệt, kiểm persistence và readback sau restart. |
| Verification và cleanup | Regression tập trung, security/code review độc lập, visual review, bảo toàn Creator, migration đã áp dụng và accounting/audit/history. Dùng evidence lịch sử đúng phạm vi. PO đã duyệt dùng Groq và DeepSeek LIVE trong đợt triển khai và kiểm chứng hiện tại. Giữ giới hạn kỹ thuật theo tác vụ, accounting và UNKNOWN. |

Giữ Groq GPT-OSS 120B → DeepSeek V4 Flash, DeepSeek-first cho Career Roadmap Generation và Research Advisor, consent đúng profile, native confirmation, execution safeguards và UNKNOWN recovery. Không reset/reseed DB, sửa migration đã áp dụng, đổi credentials, billing hoặc Production.

[Xem B6 LIVE Evidence](../evidence/AI-RECOVERY-B6-LIVE-EVIDENCE.md) cho kết quả lịch sử. Bằng chứng sau AI Simplification được ghi ở checkpoint hiện hành.

## Checkpoint Development · 2026-11-28 ICT

- Launcher đang chạy với `--without-ai` khi tái hiện sự cố. Web đăng nhập được nhưng yêu cầu khả dụng của Trợ lý học tập trả HTTP 503 và cổng AI 3007 không lắng nghe. Sau khi khởi động lại, Web, Auth, Learning, AI Service và đường health qua Kong trả HTTP 200. Kafka trả metadata từ máy Development.
- Auth Development xác minh email một lần rồi đăng nhập lại thành công với fixture. Cả hai tài khoản Admin trong ENV đang hoạt động, có email đã xác minh và đăng nhập được qua Kong. Ca liên kết Google với handoff tổng hợp chạy qua Auth thành công. Đường bắt đầu OAuth tạo redirect Google có state và PKCE.
- Browser Automation đã kiểm giao diện Admin ở 1280×720 và 390×844, tải usage ledger và thử riêng từng công tắc qua bước xác thực lại. Các revision 7/9/11 ghi từng lần tạm bảo trì và 8/10/12 ghi từng lần khôi phục. Sau restart AI, API đọc lại đúng revision 12 với cả ba nhóm bật. Truy vấn usage theo người dùng, tính năng, model và ngày đã được sửa sau khi tái hiện lỗi PostgreSQL `42P18`. API đọc lại trả 39 nhóm, trong đó 24 nhóm có mã người dùng ẩn danh.
- Career Analysis qua Kong → Learning → AI Service dùng Groq và trả 6 yêu cầu kỹ năng trích xuất cho mã `5f20ada3-9502-44be-adba-11b60304264f`. Matching trả 1 ánh xạ và 3 gợi ý lộ trình từ dữ liệu đã xác nhận. Career Roadmap Generation dùng DeepSeek V4 Flash và trả đề xuất hai kỹ năng cho mã `9d2842c0-f6ac-4522-9e8a-2384a6331b1a`. Kết quả LIVE trước đây vẫn nằm trong B6 Evidence.
- Regression phát hiện worker giữ trạng thái chưa sẵn sàng sau khi KafkaJS tham gia lại nhóm. Worker hiện khôi phục readiness khi nhận `GROUP_JOIN` từ consumer đang hoạt động và giữ trạng thái dừng khi shutdown. Suite worker và usage đã chạy 69/69 test. Runtime Development cấu hình API/dispatcher/worker ở chế độ kết hợp. Kafka báo nhóm worker ổn định với một thành viên.
- Browser smoke và ba ca đăng nhập Learner, Creator, Admin đều qua. Web/BFF tải đủ trạng thái Companion, Operator, Research và hai route Career sau restart. Ca Browser Operator của Creator tạo đề xuất `28adc7ca-ff05-81f2-be64-a75d9ecced14` và đọc lại `WAITING_CONFIRMATION` sau lần restart AI tiếp theo. Ca Browser Companion của Admin gửi lượt `48914271-1f2e-446e-8280-db41d45df4c8`; poll trong runner hết thời gian, sau restart đọc lại qua Kong xác nhận `COMPLETED`, nguồn Groq và một khối câu trả lời.
- Build Auth, Learning, AI và Web đều trả exit 0. Review độc lập đã đối chiếu JWT và identity qua Kong, phạm vi Auth nội bộ, trạng thái tài khoản, ownership, consent, accounting và UNKNOWN.
- Browser Automation đọc lại bảng Usage và lịch sử Companion sau restart. Phiên Creator tạm dùng cho E2E đã được thu hồi sau khi lỗi timeout của runner ghi cookie phiên trong đầu ra kiểm thử. Helper E2E hiện lọc dữ liệu xác thực khỏi lỗi yêu cầu.
- PO chọn dùng email/password để nghiệm thu Development. Google callback thật được loại khỏi lượt nghiệm thu này theo quyết định PO. Coverage kỹ thuật Google gồm redirect PKCE/state và exchange handoff tổng hợp.
- Research LIVE ghi nhận một báo cáo `PARTIAL` có nguồn trích dẫn nhưng chưa đủ bằng chứng. Một ca khác trả phản hồi DeepSeek sai schema đã quyết toán trong ledger, trước khi sửa bị phân loại UNKNOWN và hết lượt xử lý worker. Hiện tại phản hồi sai schema đã quyết toán được nhận diện là lỗi, còn UNKNOWN thực tế tiếp tục giữ cơ chế phục hồi an toàn. Bước tìm chỉ mục cũng có ngân sách riêng trong hạn truy xuất hiện có để dành thời gian mở và xác minh nguồn. Hai thay đổi qua 186 regression test; AI build thành công trước restart.
- Sau restart, trạng thái health của Web, Auth, Catalog, Payment, Platform, Learning, AI và đường AI qua Kong đều trả HTTP 200. Tất cả 4 ca smoke browser cho khách và ba vai trò đã qua. Research V2 dùng DeepSeek với cả hai ca mới. Ca OWASP `1517bdc5-21d7-4940-809b-173396f36653` mở 8 nguồn, xác minh 7, lưu báo cáo `PARTIAL` với 6 nguồn trích dẫn và giới hạn bằng chứng hiển thị. Browser tải lại báo cáo và tải PDF thành công (HTTP 200, 106.458 byte). Kiểm tra nội dung đã lưu của ca PostgreSQL `a3503f28-f33a-4ded-9872-b558b1fd44f5` cho thấy cả bốn nhận định gắn mã nguồn vẫn chỉ là dấu ba chấm. Một regression mới bao phủ nội dung giữ chỗ trong báo cáo và validator đưa trường hợp này vào luồng sửa có giới hạn của Research.
- Ca LIVE sau build và restart cuối dùng DeepSeek V4 Flash để nghiên cứu thuộc tính cookie phiên theo OWASP. Tác vụ `87a463df-1288-472f-9eb4-852bbf4d424a` đạt `COMPLETED` với 8 nguồn xác minh, 4 nhận định có nội dung và 2 nguồn trích dẫn. Cả 4 bước model đã quyết toán. Playwright tải lại báo cáo và xác minh PDF (HTTP 200, chữ ký `%PDF-`). Bộ regression AI, Research V2 và Research Foundation qua 206/206 test. Bộ policy, Operator provider, tương thích Research và đọc lại handoff qua 60/60 test. Health của các đường Development vẫn trả HTTP 200 sau restart cuối.

<details>
<summary>Bản Recovery B0–B7 và bằng chứng lịch sử trước AI Simplification</summary>

# NexEdu — AI Stabilization & Recovery Plan

**Handoff cho Gemini · 2026-11-28 ICT · AUDIT & PLAN ONLY.**

**Trạng thái: PLAN READY FOR REVIEW; implementation chưa được mở lại.** Task này chỉ tạo tài liệu; không sửa source/config, build/restart, kết nối hoặc thay database, chạy test hay gọi provider LIVE. Creator Plan tiếp tục **STOP**. Các checkbox bên dưới là việc tương lai, không phải lệnh thực thi ngay khi đọc tài liệu.

## 1. Mục tiêu, authority và cách tiếp nhận

Ổn định Career AI, Agent 1 (Learning Assistant/Operator), Agent 2 (Research Advisor) và Admin AI Management đã có. Ưu tiên khôi phục luồng sử dụng, chất lượng đầu ra, UI/UX và token efficiency trên kiến trúc hiện hành. Không thêm feature, provider subsystem, quota thương mại, vector database, agent framework hoặc Creator milestone.

Gemini phải mở checkout `F:/khoaluan_final/nexedu`, chạy `git rev-parse --show-toplevel`, đọc toàn bộ [AGENT-POLICY.md](../../AGENT-POLICY.md), root [AGENTS.md](../../AGENTS.md) và scoped instructions hiện tại trước thao tác. Giữ Superpowers/Ponytail cùng các skill domain thích hợp. Nếu được authorize implementation ở lượt sau: RED → sửa nhỏ nhất → targeted verification → review; dùng `superpowers:executing-plans` khi tự triển khai. Không tự commit/push/deploy.

Thứ tự xử lý xung đột cho recovery:

1. Yêu cầu PO trong task handoff này: audit/plan-only, STOP; Groq-first/DeepSeek-fallback; DeepSeek-first cho CV/JD **Roadmap Generation** và Agent 2; pricing-agnostic, gateway portability.
2. [AI Master Plan](NEXEDU-AI-ACCESS-GOVERNANCE-AND-QUALITY-IMPROVEMENT-MASTER-PLAN.md) §1, §8.1, §12.2 và [STOP handoff](../evidence/AI-GOVERNANCE-IMPLEMENTATION-STOP-HANDOFF.md). Amendment 28/11 thay Free-Tier-only/$0/commercial eligibility cũ; approval WP0–WP7 cũ không vượt STOP mới.
3. [Master Product Plan](MASTER-PRODUCT-PLAN.md), [Agent Standards](../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md), checkpoint §§22–24 của [Unified Plan](../ai-agent/AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md), cùng policy gốc cho ownership/security. Không lấy nội dung Gemini/OpenRouter/Learner-only lịch sử làm quyết định routing/role mới.

Source xác định implementation; process/config/database thật xác định behavior đang chạy. Một plan được duyệt, một build PASS, một dòng “closed” hoặc số test lịch sử đều không thay functional acceptance. Bản handoff này không sửa hoặc thay thế lịch sử ở các tài liệu gốc.

## 2. Snapshot mới và giới hạn audit

**Git baseline:** HEAD `b746d1c2` (`docs(creator): record checkpoint integration and worktree disposition`), sau `39da2327`. AI governance nằm trong dirty working tree, gồm tracked modifications và untracked source/tests/migrations. Không gán toàn bộ dirty tree hay các Creator commits cho cùng một phiên Codex chỉ dựa vào Git status. Ba tracked deletions dưới `services/.tmp/` là ngoài recovery; không phục hồi/xóa tiếp chúng.

**Đã làm trong audit này:** đọc AI Master Plan/STOP report/checkpoint, đối chiếu diffs và các source contracts liên quan; kiểm inventory instructions, migration SQL, entry points build/test, file ENV ở dạng presence/toggles không lộ secret, timestamps build, process/listeners. Appendix ghi inventory các file changed để Gemini không bỏ sót untracked files. Đây là audit theo boundary, không phải chứng nhận mọi dòng/test đã đúng.

| Surface | Quan sát mới hoặc nguồn bằng chứng | Kết luận được phép |
|---|---|---|
| Runtime, khoảng 13:05 ICT | `Get-NetTCPConnection -State Listen` và `netstat -ano -p tcp`: không có listener trên 3000, 3001, 3006, 3007, 8000, 9097. `Get-Process` không tìm thấy 18104/21852/19932. Có 7 process Node; không suy chúng là NexEdu owners. | Snapshot PID/health lúc STOP đã lỗi thời. Chưa có runtime hiện tại để nghiệm thu AI. Không biết nguyên nhân các dịch vụ dừng; không khởi động lại trong audit. |
| Auth/Learning build files | `dist/main.js` Auth timestamp 12:49:08, Learning 12:49:09; dedicated Auth controller và Learning guard compiled files hiện hữu. | Artifact tồn tại; không chứng minh đang chạy hoặc build sạch với toàn bộ tree hiện tại. |
| AI build files | `dist/main.js` timestamp 12:34:35; manager compiled file 12:34:13. STOP report ghi các hunk cuối chưa vào runtime. | Không coi source/dist/runtime đồng nhất. Cần build coherent ở B0 sau review source. |
| ENV file inventory | Auth/Learning có local DB bindings và `INTERNAL_SERVICE_SECRET`; AI có owner-suffixed `DATABASE_URL_AI`/`DIRECT_URL_AI`, Groq và đầy đủ tuple VIBI legacy; canonical DEEPSEEK tuple chưa hiện diện trong các file đã đọc. Gemini toggle false. | Legacy alias cần giữ hoạt động; không yêu cầu đổi key để khôi phục. Thiếu generic `DATABASE_URL` trong AI `.env` không tự là lỗi: launcher dùng owner-specific binding. |
| Signing config | Learning file `SERVICE_CLIENT_AUTH_KEYS` có một entry audience AI với scopes Companion/Operator/Career/metadata, không có Learning→Auth. AI→Auth signing material chưa chứng minh từ file inventory; loader/injection và process ENV chưa xác minh. | Xác nhận lý do phương án Learning signed→Auth trước đó thất bại. Không kết luận AI thiếu credential thực tế chỉ từ đọc hai file ENV; cần B0 trace loader privately. |
| Database/migrations | Audit chỉ đọc schema/SQL; không kết nối DB hoặc chạy migrate status. STOP report ghi ba migrations additive đã áp dụng và ACL sửa xong. | Applied state/current checksum/runtime role privileges **historical reported**, chưa fresh-verified. Không apply lại hoặc rename SQL đã áp dụng. |
| Provider/quality | Không gọi provider, không chạy harness/test trong lượt này. STOP report ghi task implementation trước có 0 LIVE. | Không có LIVE acceptance mới; chất lượng runtime/gateway B chưa được chứng minh. |

Không coi absence của listener là evidence mất dữ liệu hoặc defect mới trong AI. Không kết luận Kafka/Redis/Neon down khi chưa quan sát boundary đó. Không mở browser đăng nhập hay probe inference để “kiểm tra nhanh”.

## 3. Implementation disposition

Ký hiệu: **H** = bằng chứng lịch sử trong STOP/checkpoint; **S** = source/diff hiện tại; **N** = quan sát mới trong audit. “Đã kiểm chứng” bên dưới luôn giới hạn đúng boundary H; không phải fresh runtime PASS.

| Phần | Codex đã thực hiện | Phân loại và giới hạn |
|---|---|---|
| Auth access grants | `AiAccessService`, owner CRUD, normalized email, pending/canonical binding, revoke, revision/idempotency, reauth/audit; ba management capabilities, bảy AI-use capabilities. | **Đã triển khai, kiểm chứng cục bộ H:** DB transaction và Browser CRUD qua BFF/Kong/Auth. Chưa nghiệm thu full Admin/Learner AI-use sau transport fix. |
| AI durable config | `AiGovernanceService`, config/revisions tables, advisory lock/CAS/audit, feature/model owner endpoints; manager dispatch-fence integration. | **Đã triển khai; H** DB/config/browser off/on/model switch/reload. Race queued/running/restart/revoke ở real worker **chưa kiểm chứng**. |
| Admin UI | Bốn nhóm Feature/Access/Model/Usage; old diagnostics tách file, legacy operations tabs giữ; system-config quota keys retired; Admin drawer có capabilities mới. | **Đã triển khai; H** CRUD, reload, feature/model restoration. Responsive/keyboard/focus, narrow roles, stale/error states và whole runtime journey chưa đủ evidence. |
| Usage | SQL aggregate journal, logical requests/physical attempts, missing token coverage/null; ảnh/audio không bị gán zero usage. | **Đã triển khai; H** real PostgreSQL + Browser history. Không chứng minh tokens/cost của provider mới hoặc efficacy. |
| DeepSeek portability | `deepseek-binding.ts`: logical identity, generic key/base/upstream tuple, public HTTPS/redirect defenses, gateway provenance, legacy VIBI alias; shared adapter. | **Đã triển khai; H** adapter 26/26, network-stubbed A→B. Real gateway B **chưa kiểm chứng**, không cần tự mua credit/rotate key. |
| Career generation | Operation `ROADMAP_GENERATION`, Learning facade + BFF, separate profile/consent, reviewed fingerprints/canonical facts, validator, native preview/confirmation pipeline; analysis mặc định vẫn Groq. | **Đã triển khai; H** focused owner/helper contracts. Inference→proposal→preview→save→reload thật **chưa nghiệm thu**. Không mở rộng generation API thêm feature. |
| Admin downstream owner eligibility | AI/Companion/Operator role checks mở Admin hợp lệ; Learning Owner resolve canonical actor, không impersonate Learner. | **Source có, H focused tests**; full path chưa kiểm chứng sau bản sửa cuối. |
| Learning→Auth transport | Dedicated `/internal/learning-agent-accounts/:id`, `InternalGuard` + `auth:agent-eligibility:read`, delegate cùng canonical method; signed AI endpoint giữ riêng. | **Bản sửa đã build H, chưa runtime-verified**. Hiện N không có owner listener. |
| AI Worker | Launcher default `combined` ở Development; readiness không còn probe giả API-only. | **Source-only/targeted H**, chưa activated/qualified. Standalone `process-role.ts` vẫn default api; entry point thực tế quyết định role. |
| Research routing | DeepSeek enum/pin ở types; V2 high-capacity nhận DeepSeek, V1 backup theo current profile/consent thay hardcoded Groq. | **H** engine 8/8, Research 44/44. Manager context branch vẫn hỏng; không suy end-to-end Research PASS. |
| Manager simplification | Bỏ free-tier eligibility/positive-cost auto-anomaly và serving commercial spend gates ở các nhánh đã sửa; DeepSeek `limits:null`; finite dollar ceiling optional. | **Triển khai dang dở**: daily Groq serving caps vẫn enforce; context/facade finite session chưa hoàn tất; suite manager chưa sạch. |
| Quality/extraction | Một clause boundary `rồi/roi` sửa ở shared deterministic extraction; holdout v3 chạy 80/80 theo checkpoint, không cải thiện aggregate. | **Fix cục bộ H**, chưa quality acceptance. Rubric pending và packaged frozen baseline integrity fail: không dùng làm comparator. |
| OCR/retrieval/persistence | PDF text layer, owner reads/grounding, Research evidence pipeline và durable tasks đã tồn tại; hầu hết không được thay mới trong diff này. | **Không có OCR scan implementation được chứng minh**; không có evidence mới rằng retrieval/persistence end-to-end đã ổn. Đánh giá existing capabilities; không dựng subsystem mới. |

### Evidence tái sử dụng, không cộng trùng test

Nguồn gốc số liệu: STOP handoff §§3–4 và `.superpowers/sdd/NEXEDU-AI-ACCESS-GOVERNANCE-AND-QUALITY-IMPROVEMENT-MASTER-PLAN/progress.md`. File progress ignored/local, có thể không đi theo checkout Gemini; số liệu quyết định được chép ở đây, tài liệu STOP là durable reference.

| Evidence H | Kết quả được báo cáo | Dùng lại cho / giới hạn |
|---|---|---|
| Auth regression | 304 PASS, 1 DB skip; DB chạy riêng PASS | Baseline trước hunk cuối, không thay transport/runtime retest. |
| Web regression | 137 files / 661 PASS, tsc exit 0 | Trước hunk cuối, không thay Browser AI execution. |
| Learning bounded full | 884 PASS / 3 FAIL / 21 SKIP | Ba cold-import/cascade failures sửa test-only, focused 4/4; chưa full rerun. |
| Learning transport/guard/owner | 67/67, typecheck PASS | Suite gốc 35 tests đã phục hồi; kết quả rút gọn 33 tests bị rút lại, không dùng. |
| Auth dedicated route | 5/5, Auth/Learning builds exit 0 | Source test/build, chưa restart final patch. |
| Manager four-file checkpoint | 217 PASS / 14 FAIL | Sau đó Research 44/44; không trừ/cộng để tự tính manager PASS. Full AI trước đó 1382 PASS / 23 FAIL / 69 SKIP cũng chưa là closure. |
| Adapter/binding | 26/26; binding/session/budget 25/25 tại checkpoint | Contract/fake upstream only. |
| Governance/controller/usage | 15/15, DB transaction evidence | Không thay real concurrency/worker dispatch. |
| Schema/source tracking | 9/9 | Packaging/tracking, không fresh applied DB state. |

Career holdout H: corpus SHA256 `24385e93d81b29da2b384f6d463be1e7d4f866835f98063c1c079fad46c870ed`, catalog SHA256 `9ffda4c4e685706513dae4c4697c4ca34f33df3f2be991ef5cd5d316bc7bed4d`; scope **1/18**, mapping **61/128**, priority macro-F1 **0.7092**, rubric `PENDING_REVIEW`. Đây là tín hiệu cần root-cause/adjudication, không phải tiêu chí gold đã được PO chấp nhận hay bằng chứng model nào tốt hơn. Không tune trên holdout hoặc sửa labels để tăng điểm.

## 4. Findings, root cause và giải pháp nhỏ nhất

| ID / mức | Evidence và nguyên nhân | Hướng xử lý / điều chưa biết |
|---|---|---|
| F01 P0 — runtime không đồng nhất | N không còn listeners; H API-only AI, final Auth/Learning patch chưa restart. Source `dev-services.mjs:123` default combined nhưng `process-role.ts:6` default api; `background-jobs.module.ts` chỉ đăng ký dispatcher/worker probe đúng role. | B0 lập runtime identity/version matrix, build/start owner đúng checkout sau authorization; không chỉ nhìn `/readyz=200`. Chưa biết vì sao process cũ dừng. |
| F02 P0 — service authentication mismatch | Learning từng dùng internal headers với signed-only Auth endpoint; đổi sang signed lại thiếu Learning→Auth key. Source final chuyển dedicated scoped internal route, không còn cần tạo key mới. | B0 verify guard/scope/invalid-caller và runtime route; giữ AI signed endpoint. Không mở endpoint ra Kong/public hoặc nới shared secret acceptance toàn `/internal/*`. |
| F03 P0 — manager còn daily serving caps | `ai-capability.service.ts:3198` `inspectGroqCapacity`; `:3255` block RPD/TPD, fallback `tokensPerDay ?? 200_000`; tests khoảng `:587` đã mô tả bỏ daily serving limits, H RED. | B1 bỏ caps thương mại cố định cho serving. Giữ RPM/TPM backpressure phù hợp cấu hình thật, 429/Retry-After/cooldown, request/task/concurrency/time bounds. Không suy actual paid/free tier từ hằng số cũ. |
| F04 P0 — DeepSeek context bị coi như input/TPM | `submitResearchV2Step` khoảng `:3442`: chỉ VIBI dùng `maxInputTokens + output`; DeepSeek rơi xuống `min(maxInputTokens, limits?.tpm ?? 250_000)`, rồi so với input+output. H case 6k+8k, profile input 10k/output 8k bị REQUEST_TOO_LARGE. | B1 phân biệt input ceiling, output ceiling, total context và rate window theo metadata đã biết. Không tự đặt context provider bằng tổng hai max hoặc dùng TPM làm context; nếu chưa có context metadata, không áp một input cap lên tổng. Test biên chính xác. |
| F05 P0 — finite Career evaluation bị chặn sai owner type | Manager `:1190` special Career branch chỉ cho operational; finite session đi else yêu cầu persisted Agent owner, Career dùng `CAREER_PROFILE` facade/provenance. H xác nhận chưa có branch phù hợp. | B1 actor/resource-bound finite Career allowance, caller Learning/scopes/hash/consent; không tạo fake Agent task, bỏ session hoặc chạy operational để né finite grant. |
| F06 P0 — quyền và pending binding chưa qualified toàn tuyến | `AiUseGuard` + `AgentAccountClient` + Learning `AgentAccountGuard` + Owner resolver + manager checks. H Admin grants pending sau UI; Auth GET eligibility có transaction bind/audit. | B2 prove positive/negative account matrix, revoke before queued dispatch và owner effects. Đọc eligibility không hoàn toàn read-only về DB: có thể bind pending; không gọi trong audit-only để “xem quyền”. |
| F07 P1 — repeated Auth/config reads | `assertActorAccess` khoảng `:2806` gọi `getAccount`, rồi `assertCapability` lại fetch, DeepSeek thêm fetch; thực hiện cả prepare và dispatch, bên ngoài còn guard/owner. `AiUseGuard` tự `new` clients/services. | Giảm duplicate reads trong một decision bằng canonical snapshot đang có, giữ fresh dispatch/Owner recheck; chưa thêm cache dài hạn/helper framework. Đây là dư thừa source xác nhận, latency impact chưa đo. |
| F08 P1 — output chất lượng chưa đủ | Generation prompt chỉ canonical skill IDs, priority, tối đa ba item titles mỗi skill và constraints; validator kiểm tập ID nhưng không chứng minh pedagogical order/prerequisites/pacing. Holdout extraction yếu, rubric chưa duyệt. | B3 đánh giá từng lớp extraction→mapping→generation. Chỉ bổ sung context liên quan đã có quyền khi error analysis chứng minh cần; đừng tăng output tokens hoặc đổi model để che mapping. |
| F09 P1 — PDF extraction không phải OCR | Web `personal-roadmap-intelligence.tsx:126` dùng pdfjs `getTextContent`; giới hạn 5MiB/20 trang/timeout, ghép text theo items. PDF scan không text trả hướng dán nội dung. | B3 kiểm multi-column/Unicode/read order/scan bằng input thật. Không có bằng chứng mất OCR đã từng hoạt động. OCR mới ngoài stabilization hiện tại; ghi limitation, cần PO scope riêng nếu muốn thêm. |
| F10 P1 — retrieval/citation chưa có fresh diagnosis | Existing `CompanionGrounding`, remote context, Research collect/excerpt/claim validation vẫn dùng pipeline cũ. H high-capacity correction không chứng minh claim được hỗ trợ. | B4 trace retrieval misses/citation entailment/source rights/freshness trên corpus cố định. Chưa đủ evidence kết luận cần embeddings/vector DB hay provider mới. |
| F11 P0 — persistence incident chưa khép lại | H capabilities/submit/save lỗi; auth transport và worker absence là blockers đã có evidence, nhưng không tự chứng minh mọi lỗi lưu do worker. Durable conversation/turn/job/request/receipt thuộc các owner khác nhau. | B2 trace accepted ACK→persist→outbox→worker→settle→owner readback; phân biệt acceptance với completed result. Giữ input/request ID khi timeout, không retry UNKNOWN bằng ID mới. |
| F12 P1 — model/feature configuration và consent pin | Governance sắp thứ tự logical model; registry còn reverse candidates cho Career generation. Chain profile hash gồm global governanceRevision; đổi cấu hình không liên quan có thể làm consent stale. Capability UI generation dùng chung runtime key Career analysis. | B5 kiểm unnecessary consent churn/stale task behavior và generation health display. Hướng đơn giản: một thứ tự authoritative theo operation, revision binding đúng phạm vi; chỉ sửa khi test chứng minh defect. Không gọi `compatible:true` là provider đã LIVE-qualified. |
| F13 P1 — fallback paths chưa uniform-qualified | Classifier chỉ NOT_SENT; manager có linked/stateless path, Research V1 epoch switch và V2 step submission. Source V1 dùng current backup; behavior khi đổi config giữa task cần kiểm. | B1/B4 dùng cùng evidence certainty/consent và original pinned history. Task mới ưu tiên cấu hình mới; task cũ không âm thầm chuyển gateway/profile. UNKNOWN không replay, không refund/reset. |
| F14 P1 — applied/build/ACL chưa fresh proof | SQL additive + runtime grant migration hiện hữu; Auth migration tên 12 chữ số được explicit allowlist trong schema packaging. H từng thiếu ACL và advisory-lock void deserialization, đã sửa. | B0 compare migration checksums, generated clients, ACL, artifact manifest đúng owner. Không rename migration đã áp dụng; không mở rule naming rộng cho mọi migration. |

F07/F12 chứa review hypotheses cần regression/runtime chứng minh tác động; không xếp thành sự cố đã xảy ra. Chưa có fresh evidence provider outage, wrong key, DB drift, Kafka offset loss hoặc data loss: không ghi các giả thuyết đó thành root cause xác nhận.

## 5. Chốt định hướng và loại bỏ phần dư thừa

| Giữ / bỏ / hoãn | Quyết định recovery |
|---|---|
| Giữ routing mặc định | Groq `openai/gpt-oss-120b` → logical `deepseek-v4-flash`; riêng Career `ROADMAP_GENERATION` và Research ưu tiên DeepSeek → Groq. Analysis/matching không bị đổi theo generation. Logical identity tách upstream model string/gateway. |
| Bỏ commercial serving restrictions | Free Tier proof, $0 condition, local fixed daily RPD/TPD/spend ceilings và per-user daily/monthly commercial quota không là eligibility mới. Admin usage là quan sát, không entitlement engine. PO quản lý credits/billing ngoài hệ thống. |
| Giữ operational safety | Caller auth/scopes, canonical actor, role/resource ownership, verified email, consent/profile/terms/export, input/schema validation, provider backpressure, bounded calls/tokens/tools/concurrency/deadline, accounting/UNKNOWN/fencing/idempotency, Admin reauth/audit. Pricing-agnostic không đồng nghĩa unbounded calls hoặc bỏ provenance. |
| Giữ separation configuration/health/execution | Chỉ authorized Admin/BO đổi durable enablement. Timeout/429/503/cooldown/restart không tự DISABLE. Lane unavailable không tự tắt toàn AI hoặc history/readback an toàn. |
| Phản biện `deepseek-routing` grant | Hiện là PO-approved access capability, không tự xóa như quota. Gemini cần hỏi giá trị bảo vệ data/provider rights có trùng feature consent không; đơn giản hóa chỉ khi owner chốt contract, giữ effective access trong lúc review. |
| Không framework/refactor campaign | Giữ Central Provider Manager, adapter, LangGraph/checkpoint, existing owner commands và deterministic retrieval trước. Chưa tách manager thành service mới, không generic policy engine hay cache authorization mới. |
| Creator giữ STOP | Chỉ inspect shared metadata/thumbnail/transcription hunks để bảo vệ compatibility. Không test Creator journey/LIVE hoặc tiếp tục Creator Plan. Sửa shared dependency tương lai phải có scope AI rõ, không kéo theo milestone Creator. |

## 6. Recovery Blocks

Mỗi block được review/nghiệm thu riêng. **Tất cả đang NOT STARTED ở lượt handoff này.** Sau authorization, trước mỗi block xác nhận tree/runtime chưa đổi, reuse evidence còn đúng source. Test chạy đúng owner Development target, fixtures giới hạn; DB tests có mutation vẫn cần guard/wrapper và cleanup đúng IDs. Chạy targeted trước; full affected suite một lần khi các hunk liên quan đã coherent, không lặp vô ích.

### B0 — P0: Đồng nhất source/build/ENV/runtime và service auth

- **Mục tiêu/phạm vi:** tạo runtime có version/owner identity rõ; đưa final eligibility transport và worker topology đã có vào đúng process. Bao gồm F01/F02/F14, không thêm credential.
- **Evidence:** snapshot §2; final dedicated endpoint chưa từng runtime-verified; build timestamps khác nhau; H schema/ACL đã applied.
- **Giải pháp:** privately trace ENV loader, signed AI→Auth key binding và Learning internal-secret scope; compare schema/manifest/checksums/ACL bằng read-only owner query khi được authorize. Không gọi eligibility GET chỉ để audit vì có pending-bind effects. Build shared packages trước consumers, Auth→Learning rồi AI; dùng launcher hiện hữu, đúng cwd. Local AI combined chỉ sau historical job/queue triage, không đổi authority generation/lane để lấy ready.
- **Source:** `scripts/development/dev-services.mjs`, `scripts/lib/runtime-environment.mjs`; common `guards/internal.guard.ts`, HTTP clients; Auth `internal.controller.ts`, `internal.service.ts`; Learning `common/auth/active-account.guard.ts`; AI `process-role.ts`, `runtime-bootstrap.ts`, `learning-operator/jobs/background-jobs.module.ts`, schemas/migrations.
- **Dependencies:** không phụ thuộc block khác để audit/build Auth/Learning; AI activation phải phối hợp B1, không dispatch LIVE khi manager còn RED/STOP.
- **Build/restart/verification:** sau quyền mới, `pnpm --filter @lms/types build`, `pnpm --filter @lms/nestjs-common build`; build Auth/Learning/AI qua package scripts; restart đúng owned processes bằng launcher đã kiểm flags, không stop toàn Node. Targeted common guards, Auth `auth/admin-reauth-internal.test.ts`, `internal/agent-account-eligibility.test.ts`, Learning `common/agent-account-transport.test.ts`, `common/active-account.guard.test.ts`, AI `learning-operator/jobs/background-jobs.module.test.ts`, tooling startup safety.
- **Acceptance:** valid caller/scope tới dedicated route thành công; missing/forged/wrong caller bị deny; original signed AI endpoint vẫn enforce; no new key; owner schemas/checksums/ACL khớp source; current PID/starttime/cwd/artifact/role được ghi. API accepting queue không được báo worker-ready khi worker absent. Không replay historical work khi start.
- [x] **VERIFIED (B0):** `pnpm --filter @lms/types build`, `@lms/nestjs-common`, `@lms/auth-service`, `@lms/learning-service`, `@lms/ai-service` PASS (exit 0); DB target assertions (`auth`/`learning`/`ai`) PASS; `packages/nestjs-common/test/guards/guards.test.ts` (56/56), Auth internal/eligibility (8/8), AI `background-jobs.module.test.ts` (2/2) PASS. Runtime started cleanly via `node scripts/development/dev-services.mjs --built --with-web`; `/ai/api/admin/runtime` HTTP 200 (`providerDispatchEnabled: true`, `authority: ACTIVE gen 5 KAFKA`, `HEALTHY` for Companion/Operator/Career/Research), Auth `/internal/learning-agent-accounts/:id` & AI `/internal/agent-accounts/:id` enforce valid caller (200) & reject forged/unauthenticated (403); zero historical `SENT`/`UNKNOWN`/jobs replayed. Pre-existing `tests/tooling/development-startup-safety.test.ts` (20/30, `createAuthProcessRuntime` in commit `477f861d`) untouched outside AI scope.

### B1 — P0: Hoàn tất Provider Manager và routing an toàn

- **Mục tiêu/phạm vi:** khép F03/F04/F05/F13, giữ pricing-agnostic và Groq/DeepSeek defaults. Không quota platform hoặc universal adapter rewrite.
- **Evidence:** existing RED daily caps/context tests; finite Career branch source; manager H 217/14 chưa sạch.
- **Giải pháp:** hoàn thành ba hunk root cause trong manager; input/output/context/rate windows tách nghĩa, giữ unknown metadata là unknown. Finite Career bind authenticated Learning facade/actor/resource/hash; shared physical-call/token aggregate áp mọi step và fallback, không bypass finite manifest. Dùng configured logical routing và typed certainty; giữ no-replay SENT/UNKNOWN.
- **Source:** AI `capabilities/ai-capability.service.ts`, `qualification-call-budget.ts`, `agent-core/policies/{ai-policy,development-session,deepseek-binding}.ts`, `infrastructure/llm/{provider-registry,groq-provider,inference-fallback}.ts`; shared `ai-service.ts`/`ai-harness.ts` contracts.
- **Dependencies:** source work độc lập B0; real integration cần B0. B2–B4 phụ thuộc serving semantics của B1.
- **Build/restart/verification:** AI types/build rồi restart AI có guard sau review; focused `test/capabilities/ai-capability.service.test.ts`, `request-operation.test.ts`, `qualification-call-budget.test.ts`, binding/policy/session, adapter và fallback suites. Red tests phải chạy fail trước fix; không sửa expected về legacy caps để lấy green. Real worker/provider verification để B2/B6 trong quyền tương ứng.
- **Acceptance:** serving vượt local daily caps vẫn admitted khi technical capacity đủ; RPM/TPM/429 cooldown còn enforce; 6k+8k test không bị false context rejection, vượt input/output/context thật vẫn deny; finite Career đúng actor/case được phép, mismatch deny; exhaustion/time/concurrency stop aggregate; nonzero reported cost không tự disable; UNKNOWN retained/no fallback replay; mọi manager failures có disposition và required regressions PASS, không blanket mark legacy.
- [x] **VERIFIED (B1 offline/runtime):** Fixed F03 (`inspectGroqCapacity` no longer blocks on daily RPD/TPD), F04 (`submitResearchV2Step` separates input/output/TPM windows), F05 (`career-intelligence` finite devSession binding), F07 (`assertCapabilityOnAccount` single lookup without `deepseek-routing`), Gemini `SENT` rotation guard, and `getRuntimeCapabilities` / `governedCandidates` so `/api/admin/runtime` returns 200 even when inactive Creator capabilities have empty `models`. Focused 13-file AI suite PASS (293/293) and post-edit `ai-capability.service.test.ts` + `ai-governance.test.ts` PASS (182/182). Bounded LIVE serving moves to B6.

### B2 — P0: Agent 1 access, queue, persistence và owner round trip

- **Mục tiêu/phạm vi:** khép Learning Assistant incident, Admin/Learner full path, F06/F11; kiểm Operator native boundary hiện hữu.
- **Evidence:** H UI config CRUD không là AI-use; source permission checks nhiều tầng, worker mới chưa chạy; final transport chưa qualified.
- **Giải pháp:** trace Web→BFF→Kong→Learning→AI→outbox/broker→worker→journal→readback, correlation theo cùng conversation/turn/task/request ID. Tách lỗi admission, lưu draft, worker, provider, owner effect. Không đổi request ID để né timeout. Giảm duplicate account fetch F07 chỉ trong cùng decision khi giữ cutoff/revocation semantics.
- **Source:** Learning guards + `modules/agent-owner/*`; AI `integrations/auth/{agent-account.client,ai-use.guard}.ts`, Companion service/provider/module, Operator task/module/runner, job dispatcher/worker; Web existing Companion BFF/draft/workspace routes; Auth grants/binding.
- **Dependencies:** B0/B1 cho full path. Không đợi chất lượng Career/Research để nghiệm thu Agent 1 boundary.
- **Build/restart/verification:** build/restart chỉ owners có source đổi; focused AI companion-governance/provider/read và operator-governance/fallback suites, Auth access service/database, Learning `agent-owner/agent-owner.context.test.ts`. Real Browser MCP trên runtime hiện hữu; integration fixture IDs/ownership và DB guard. Provider-dependent completion chỉ trong allowance mới; không gọi stub là real inference.
- **Acceptance:** verified Learner public lanes và granted verified Admin thực thi đúng capability; unverified/suspended/no-grant/revoked/forged actor/cross-owner deny; pending trở effective đúng canonical actor và audit, không auto-merge Google theo email. Một submit lưu đúng một turn/job; reload cùng actor khôi phục draft/result; cancel/read/history còn đúng quyền khi feature off. Queued revoke/off chặn trước dispatch, in-flight settlement giữ journal. Operator preview không tự apply; save qua exact trusted confirmation/owner command + receipt/readback, duplicate confirmation không duplicate effect. UNKNOWN không giả success hoặc xóa input/history.
- [x] **VERIFIED (B2 non-LIVE / offline+runtime):** Verified access matrix suites (Auth `ai-access.service.test.ts` + `agent-account-eligibility.test.ts` 14/14 PASS; Learning `active-account.guard.test.ts` + `agent-account-transport.test.ts` + `agent-owner.context.test.ts` 33/33 PASS; AI `agent-account.client.test.ts` + `ai-use.guard.test.ts` + Companion/Operator governance 9/9 PASS). Verified live Kong/Learning/AI runtime (`comp: 200, op: 200, car: 200, res: 403` for Learner; `200` all 4 for Admin) and `AgentWorkspaceDraft` CAS round-trip (`POST 200 rev 1 -> GET 200 textMatches: true -> DELETE 200`). Bounded LIVE multi-turn/Operator owner round-trip moves to B6.

### B3 — P1: Career extraction, canonical mapping và generation quality

- **Mục tiêu/phạm vi:** ổn định CV/JD intake và proposal mới đã có; không thêm OCR service hoặc schedule engine.
- **Evidence:** F08/F09, holdout hashes/metrics §3; canonical generation fingerprints/source code và generation validator có, LIVE/save flow chưa qualified.
- **Giải pháp:** phân loại lỗi PDF order/text loss, extraction spans/negation/priority/scope, mapping/gap, generation riêng. Adjudicate gold/rubric và baseline integrity trước so chất lượng. Reuse reviewed source + canonical IDs/owner preview; expose scan limitation bằng copy phục hồi đã có. Chỉ đưa thêm prerequisite/constraint context đã có và đủ quyền khi lỗi thực tế chứng minh cần; compact/dedup trước tăng tokens.
- **Source:** Web `personal-roadmap-intelligence.tsx`, `personal-career-draft.ts`, generate-roadmap BFF; Learning `career-intelligence/{career-intelligence.service,career-roadmap-generation,public-jd-import}.ts`, `roadmap/personal-roadmap-skills.ts`; `packages/types/src/career-intelligence.ts`; existing holdout files.
- **Dependencies:** B1; full runtime B0/B2. Corpus/error classification offline có thể chuẩn bị độc lập.
- **Build/restart/verification:** affected types/Learning/Web build; targeted Career model-policy/generation/service/controller, Web personal-career-draft/PDF extraction; `pnpm --filter @lms/learning-service career:holdout` chỉ sau xác minh mode không provider. Browser CV-only/JD-only/combined, text-PDF/two-column/Unicode/password/scan/size/abort; LIVE ở B6.
- **Acceptance:** analysis Groq, generation DeepSeek-first theo operation và đúng profile consent; unsupported/stale/made-up IDs bị reject; constraints không thành cam kết thời gian giả; user input/manual baseline còn dùng được khi provider unavailable. Inference proposal phải preview/confirm/save/readback đúng owner; refresh/back/account switch/timeout không duplicate. Extraction metrics báo numerator/denominator trên unchanged holdout, không nhận generation quality từ F1; rubric generation riêng (order/prerequisites/coverage/personalization/constraints), critical failures zero, chưa đủ gold/mẫu ghi chưa qualified.
- [x] **VERIFIED (B3 offline/guards):** `apps/web-client` `personal-career-draft.test.ts` (23/23 PASS), `learning-service` Career suites (`controller`, `service`, `model-policy`, `roadmap-generation`: 31/31 PASS), offline holdout v3 (80/80 cases; `mentionPrecision/Recall 0.9375`; `priority.macroF1 0.7092`; `negation.macroF1 0.8455`; `gap.macroF1 0.7508`; `noUsefulBaseAbstentions 19/24`). Inspected `personal-roadmap-intelligence.tsx`: explicit empty/scan PDF error copy, password/encrypted PDF copy, abort handling, and separate `careerProvider` vs `generationProvider` (`generationProfile`) consent/mode controls. Browser & bounded LIVE Career flow move to B6.

### B4 — P1: Agent 2 retrieval, context và report quality

- **Mục tiêu/phạm vi:** Research DeepSeek-first chạy bền vững, citations/report/PDF đúng nguồn, không thay LangGraph hoặc pipeline persist.
- **Evidence:** Research H 44/44 và V2 8/8 chỉ focused; F04 manager chưa khép; F10/F13 quality/old-task pin chưa qualified.
- **Giải pháp:** use current V1/V2 paths, map PLAN/ANALYZE/SYNTH inputs/checkpoints/usage/claim evidence; dedup excerpts và source fetches, bỏ repeated prompt facts, giữ version/access/freshness/injection boundaries. Context cap dùng B1. Source failure→partial rõ ràng, không dựng citations/giá/version. Fallback chỉ NOT_SENT đủ quyền/consent/remaining bounds, current config không rewrite pinned historical step.
- **Source:** AI `learning-research/{research-runner.service,research-task.service,research-graph*,*evidence*,*publisher*,*report*,*pdf*}` theo actual imports; Companion grounding/remote-context cho shared source constraints; `packages/types/src/learning-research.ts`, existing PostgreSQL checkpoint/Research schemas, manager.
- **Dependencies:** B1; real worker B0/B2; B3 không chặn B4.
- **Build/restart/verification:** AI/types build và guarded AI restart nếu đổi; `research-v2-engine.test.ts`, `research-wp2-runtime.test.ts`, `research-task-and-handoff.test.ts`, existing source-policy/checkpoint/PDF tests liên quan. Real worker interruption/restart tests cần fixture/target scope và dispatch envelope; retained messages không tự thành permission chạy LIVE.
- **Acceptance:** new tasks DeepSeek-first/Groq fallback theo config; đúng budget high-capacity, no fake Groq bounds; persisted checkpoint/result resume hợp lệ, late/stale lease không overwrite; no duplicate inference sau uncertainty. Citation refs tồn tại và support claim, version match, insufficient evidence phải partial, report/PDF semantic parity và Unicode; no owner/private content leakage. Raw calls/tokens/latency so same inputs, failure cases nằm denominator.
- [x] **VERIFIED (B4 offline/guards):** `research-v2-engine.test.ts`, `research-wp2-runtime.test.ts`, `research-task-and-handoff.test.ts` PASS (in B1 293/293 run) + `research-{pdf-renderer,graph,wp1-safety,wp3-product}.test.ts` PASS (4 files, 65/65). Inspected `research-runner.service.ts`: enforces DeepSeek high-capacity budgets (`3500` excerptChars when `deepseek` AVAILABLE), `APPROVED_PUBLISHERS` allowlist, version constraint inference, pinned `PhaseIntent`, and lease/epoch fencing. Browser report/PDF + bounded LIVE move to B6.

### B5 — P1: Admin AI Management và UI recovery

- **Mục tiêu/phạm vi:** hoàn thiện bốn nhóm đang có, đúng durable state/current health và quyền; không mở credential/endpoint editor hoặc quota controls.
- **Evidence:** H Browser CRUD/config/reload thành công nhưng F12 chưa chứng minh queued/in-flight cutoff, consent churn và operation health; responsive/a11y pending.
- **Giải pháp:** reuse governance panel/actions/diagnostics; verify model choices compatibility tại backend, config vs health vs execution riêng. Correct generation status nếu bị đồng nhất analysis; giữ paged diagnostics/legacy tabs. Conflict/reauth/network errors giữ form và chỉ retry đúng idempotency key. Usage null/missingness tiếp tục trung thực.
- **Source:** Web admin AI page/`ai-diagnostics.tsx`, `ai-governance-panel.tsx`, `actions/admin/ai-governance.ts`, Admin drawer/system-config; AI `admin-ai-governance.controller.ts`, `ai-usage-summary.ts`, governance service; Auth admin/access services và shared HTTP client.
- **Dependencies:** B0/B1; final role/queue checks B2. UI source review độc lập B3/B4.
- **Build/restart/verification:** Web build/typecheck và affected AI/Auth build nếu sửa owner; focused `ai-governance-panel.test.tsx`, governance/controller/usage/database tests. Real Browser 1280×800 và 375×812, keyboard focus/reauth/cancel/error/reload/back/legacy tab; nonprivileged actor deny từ owner dù bypass UI.
- **Acceptance:** global/per-feature/model writes authorized/CAS/audited/idempotent; no self-grant/role promotion, changed config persisted; health failure không tự disable. New task nhận model mới, old pinned/history không bị đổi; usage đối chiếu full raw ledger theo UTC boundaries/ICT display, không sample/double-count/missing→0. Không có commercial quota UI; không credential/raw provider error/PII leak. Restored baseline config sau test qua owner flow, có receipt.
- [x] **VERIFIED (B5 offline/non-LIVE UI):** Simplified Admin AI Allowlist to product capabilities (hiding `deepseek-routing` unless already present) and updated Vietnamese copy (`ai-governance-panel.tsx` 2/2 PASS, `web-client tsc --noEmit` exit 0); fixed `Tạo Roadmap từ CV/JD` readiness check (`generationChoiceReady`). Playwright Browser verified `/admin/ai` across all 4 tabs (`Tính năng`, `Quyền truy cập`, `Mô hình`, `Sử dụng`), full Allowlist CRUD (`b5-e2e-check@example.invalid` add + reload persistence + edit + revoke tombstone with Admin reauth & audit banner), honest Usage missingness (`Chưa đủ dữ liệu`, no `null -> 0`), responsive layout (`1280x800` and `375x812`, `overflowX: false`), and 0 console errors; Learner denied `/ai/api/admin/ai-governance` (403). LIVE usage tracking & feature-disable cutoff move to B6.

### B6 — P1: Nghiệm thu tích hợp, token efficiency và final handoff

- **Mục tiêu/phạm vi:** xác định từng lane thực sự hoạt động/chất lượng đạt; không làm thêm feature hay broad refactor.
- **Evidence:** task cũ 0 LIVE; B3 holdout chưa qualified; contract A→B không real gateway B.
- **Giải pháp:** reuse Master Plan V01–V14 chỉ cho các boundary đang đổi, baseline/candidate frozen input/source/prompt/schema/config hashes. Ghi từng failure/call/usage/queue/provider/validation time; một delta mỗi lần; không chọn chỉ successful outputs. Không “đóng toàn AI” từ build hoặc số tests.
- **Source:** existing `services/ai-service/src/qualification/*`, Career holdout/harness, browser suites/owner APIs; không tạo evaluation platform mới.
- **Dependencies:** B0–B5 gates liên quan đã PASS; gateway B chỉ là gate riêng portability, không chặn sửa runtime/Agent 1/quality ở gateway A.
- **Build/restart/verification:** coherent affected-package builds/full affected regression sau final source changes; không restart khi không có code/config đổi. Real BFF/Kong/owners/DB/Redis/Kafka và Browser journeys; LIVE chỉ sau explicit authorization mới còn hiệu lực. Proposed envelope kế thừa §8.1 để PO xem: 24h, concurrency 1, ≤60 physical calls, ≤100k input/40k output, allocation Career16/Learning16/Research24/gateway4; **không phải allowance hiện hành**. Count/generate/retry/tool calls đều đếm, stop UNKNOWN/mismatch/deadline/bounds; native preview-only trừ exact Owner confirmation và effect allowance riêng.
- **Acceptance:** requirement→source→test→runtime→verdict cho từng lane, commands/exit/pass/fail/skipped/target/version rõ; no critical owner/auth/privacy/citation/schema regression. Quality rubric không kém valid baseline, consumption/latency raw case report (sample nhỏ không claim p95/SLO). Gateway A→B LIVE chỉ khi có configured authorized B; không có thì `NOT VERIFIED LIVE`, giữ contract evidence. PO usefulness/UAT `HUMAN VALIDATION PENDING` đến khi được review; technical gates độc lập. Independent review findings được xử lý hoặc owner accept limitation trước closure.
- [x] **VERIFIED (B6 LIVE + Build/Tests):** Completed bounded LIVE integration & Browser E2E within the 24h envelope from `2026-11-28T07:10:00.603Z` (`21/60` physical requests/attempts, `51,275/100,000` observed input tokens, `25,029/40,000` observed output tokens, `0` SENT/UNKNOWN replays). Verified LIVE: Admin `/admin/ai` Usage aggregation & feature-off cutoff (`Research Advisor`), Agent 2 Research (`deepseek-v4-flash`, task `9b1b895b-...`, 5 OWASP/RFC citations, `/report.pdf` 200), Career CV/JD Analysis (`openai/gpt-oss-120b`, `SETTLED`), Career `ROADMAP_GENERATION` (`deepseek-v4-flash`, `SETTLED`, fixed `DrainInterceptor` 45s budget in `packages/nestjs-common/src/lifecycle/drain.ts` + DeepSeek `careerTimeoutMs = 35_000ms` in `ai-policy.ts`; saved `7ff9bed3-...`, reload-verified, archived), Agent 1 Companion (`openai/gpt-oss-120b`, 2 turns persisted), Agent 1 Operator (`openai/gpt-oss-120b`, `b67a2fd1-...`, explicit confirm, readback verified & archived). Post-final-edit builds (`@lms/nestjs-common`, `@lms/learning-service`, `@lms/ai-service`) & tests PASS (`drain.test.ts` + `ai-provider-client.test.ts` 25/25, `ai-policy.test.ts` + `ai-capability.service.test.ts` 197/197, `career-intelligence` 27/27 + 4/4). Evidence: [AI-RECOVERY-B6-LIVE-EVIDENCE.md](../evidence/AI-RECOVERY-B6-LIVE-EVIDENCE.md). Remaining limits: Gateway B LIVE `NOT VERIFIED LIVE` (contract preserved); PO UAT `HUMAN VALIDATION PENDING`; Creator Plan remains `STOP`.

### B7 — P2: Thu gọn debt đã xác nhận, giữ compatibility

- **Mục tiêu/phạm vi:** sau recovery loại wrapper/no-op và wording/config reference dư thừa đã chứng minh, thống nhất authority trong docs touched. Không làm campaign split manager hay xóa legacy provider adapters/journals.
- **Evidence:** `operationalCandidates` hiện no-op; mixed VIBI/DeepSeek/Gemini naming và source-specific historical restrictions; duplicated order/revision concerns F07/F12. Sự tồn tại tên cũ tự nó chưa là bug.
- **Giải pháp:** chỉ gộp duplicate reads/order/no-op nếu B1–B6 chưa cần sửa và có callers/regression proof; preserve legacy tuple/history decoders/UNKNOWN. Old master wording về implementation in progress cần successor link/disposition khi được mở implementation, không rewrite historical evidence.
- **Source:** exact helpers/callers trong B1/B2/B5 và docs authority đã nêu; không đổi schema chỉ để cleanup.
- **Dependencies:** sau B6 hoặc bỏ block nếu không có debt tác động đáng kể; không chặn acceptance các lane đã đạt.
- **Build/restart/verification:** affected builds + focused behavioral regression nếu thay source, restart owner cần thiết; docs-only chỉ link/diff/UTF-8 check, không test runtime.
- **Acceptance:** ít code/config branches hơn, behavior/role/consent/accounting/history như cũ; không thêm abstraction/dependency; không mất tests/safety; rollback không drop dữ liệu.
- [ ] Prove redundancy/callers → minimal deletion nếu có giá trị → equivalent behavior check.

## 7. Critical path và thứ tự tối ưu

**Critical path:** B0 transport/build identity + B1 manager → B2 full Agent 1 persistence/access → B3/B4/B5 qualification liên quan → B6 final acceptance. B0 Auth/Learning work và B1 source regression có thể chuẩn bị độc lập; AI worker/provider activation phải coordinated sau review để không tự chạy retained work.

Thứ tự một người thực thi: B0 read-only compatibility/transport review → B1 close RED manager → B0 coherent guarded activation → B2 → B3 → B4 → B5 → B6. Có thể làm B5 trước B3/B4 khi cần sửa management blocker cụ thể. B7 P2 không nằm critical path. Không mở thêm campaign/blocks để thu evidence không giải quyết quyết định nào.

## 8. Blockers thực sự, quyền và recovery safety

| Loại | Trạng thái / Gemini cần làm |
|---|---|
| Authorization hiện tại | STOP audit/plan-only là blocker thực thi duy nhất do task này đặt. Cần PO mở cụ thể recovery blocks trước sửa/build/start/test/DB/provider; không tự resume từ Master Plan cũ. Không cần xin permission để đọc source hoặc review tài liệu này. |
| Runtime/functionality | Các listener đã kiểm tra không có; final transport chưa runtime-verified; manager còn confirmed source defects. Đây là blockers acceptance B0–B2, không là lý do yêu cầu quota/billing mới. |
| LIVE sau STOP | Grant 60-call trong plan cũ không tự reusable dù consumed=0. Cần envelope mới/explicit continuation còn hiệu lực, exact actors/cases/hash/data rights/model/gateway/time/aggregate bounds/accounting. Không Free Tier/$0/remaining credit proof gate. Không chạy provider “health probe” ngoài envelope. |
| Credentials/network/DB permissions | Chưa có fresh denial trong audit này. Dùng bindings Development hiện hữu và target guard ở lượt implementation; nếu thật sự denied báo exact action/resource đã redact. Không yêu cầu key mới chỉ vì Learning thiếu signing pair đã được dedicated-route fix thay thế. |
| Gateway B | Chưa chứng minh configured endpoint/key/quyền export/compatibility. Chỉ block B-LIVE portability; contract test và gateway A recovery vẫn làm được khi được authorize. Không tự thay credentials để tạo case B. |
| Native effects | Exact learner/admin operation confirmation, revision/hash/expiry/fence/receipt/owner permission luôn cần; implementation authority không thay consent. Admin Replay/historical recovery cần scope riêng. |
| Human/gold | Holdout rubric PENDING_REVIEW và baseline integrity fail block quality comparison tương ứng; human usefulness cần PO review. Không chặn technical runtime fixes hoặc ghi chúng thành thiếu machine permissions. |

**Giữ nguyên historical state:** STOP snapshot H ghi AI authority ACTIVE/KAFKA generation5; 708 outbox COMPLETE, không runnable/leased task/pending handoff/due quarantine. Local checkpoint ghi 129 UNKNOWN requests, 139 UNKNOWN attempts expired, một attempt unsettled. Đây không phải snapshot DB mới. Trước start worker ở lượt sau phải read-only recheck runnable work, leases, outbox và committed Kafka offsets trong đúng owner target; outbox COMPLETE/no-op source không tự chứng minh broker replay an toàn. Không reset counters/authority generation, refund UNKNOWN, replay/replacement task, xóa audit/fences hoặc reconcile ngoài quyền để có trạng thái sạch.

**Data changes đã ghi H, không làm lại:** additive Auth `202611280001_ai_access_grants`, AI `20261128030000_ai_governance`, `20261128030100_ai_governance_runtime_grants`; content-addressed schema artifact `artifacts/release/nexedu-schema-v1-e88f43612bafe595278d4825372a8c63813d6c75cd33ce32107ddb71d5d1d544` chứa cả Learning/Payment forward migrations sẵn có. Ba stable Development accounts được PO verification attestation ref `PO-AI-GOVERNANCE-20261128-VERIFICATION-ATTESTATION`; không seed/verify lại hoặc đổi password/session. Hai Admin có management/AI-use grants qua opposite Admin; effective binding vẫn phải owner xác minh, không suy từ pending UI. Synthetic Browser grants đã revoke, giữ tombstone/audit. H config restored global enabled và Companion Groq→DeepSeek.

Rollback tương lai: restore config qua audited CAS cho new work; giữ original pinned history/consent/UNKNOWN, không drop/reseed/down-migrate. Không rollback sang binary không đọc được new provider/enums/config snapshots. Nếu block thất bại, giữ lane độc lập an toàn; không tắt toàn AI để giảm scope nghiệm thu.

## 9. Gemini cần phản biện trước khi quyết định sửa

1. Ba hunk manager có đủ khép false denials chưa, hay prepare/dispatch/Research routes còn duplicated semantics? Chứng minh bằng existing regression, không thêm policy layer.
2. `deepseek-routing` capability bảo vệ boundary nào ngoài feature consent? Nếu bỏ cần owner contract decision; không mặc định mọi provider restriction là commercial quota.
3. Global governance revision trong chain consent hash có làm unrelated toggle invalidate tất cả conversation consent? Current task/old task config-pin semantics có đúng lời UI “chỉ yêu cầu mới” không?
4. Registry reverse order + durable ordered config có hai nguồn quyết định không; generation health UI có phản ánh analysis thay generation không? Không chốt defect chỉ từ tên key.
5. Bao nhiêu Auth reads thực sự cần trong một dispatch, đâu là fresh revocation cutoff? Reuse snapshot ở một step có đủ, thay vì cache/stale authorization mới?
6. Low holdout score do extractor, canonical mapping hay gold/rubric? Existing baseline integrity failure xử lý bằng immutable source nào? Không tune gold và candidate cùng lúc.
7. Career proposal chỉ có skill order/stages có đáp ứng product promise hiện tại không? Thiếu duration/prerequisite evidence phải thể hiện limitation, không mở schedule feature để chữa quality.
8. Retrieval failures có đến từ source availability/rights/freshness/selection/context truncation trước model không? Chỉ nâng retrieval khi residual misses có evidence; không mặc định RAG/vector/agent mới.
9. Sau fixes, gateway portability thật còn cần test B nào để giải quyết uncertainty cụ thể? Không block mọi recovery chỉ vì B chưa có quyền/config.

## 10. Quy tắc chốt một block

Gemini cập nhật đúng block: source delta/callers/contracts; commands, target, exit/pass/fail/skipped và evidence paths; runtime artifact/role/config revision; kết luận `VERIFIED`, `IMPLEMENTED NOT VERIFIED`, `FAILED/INCOMPLETE`, `DEFERRED` theo từng boundary. Test legacy chỉ đổi khi current PO contract chứng minh expected cũ sai, giữ regression coverage; không bỏ test để sạch suite. Build/mock/skipped không thay real-owner/provider evidence. Báo unresolved issues gắn block tiếp theo, không tuyên bố full completion khi còn root cause mở.

**Đầu ra của audit này chỉ là tài liệu này. Không có thay đổi vận hành; Creator Plan vẫn STOP.**


## 11. Changed-file inventory t?i handoff

Inventory t? `git diff --name-only` + `git ls-files --others --exclude-standard`, lo?i t?i li?u handoff m?i v? `.tmp` deletions. M?i file l? m?t ph?n c?a scope c?n b?o to?n khi Gemini ti?p nh?n; c?t block l? n?i review/verification, kh?ng l? blanket verdict PASS. SHA256 r?t g?n d?ng nh?n di?n thay ??i sau handoff, kh?ng ch?ng minh quality. Full inventory fingerprint (sorted path + full file SHA256): `3bb95150f714bf2b0466efa5303fa41a19e1bf9847a27af87962a7fc285d8030`. T?ng 138 source/config/migration/test/tooling files. C?c file ngo?i source g?m `.gitignore`, `package.json`, hai docs deployment/ENV v? AI Master/STOP docs ?? ??i chi?u; kh?ng t? rollback ch?ng.

| File | SHA256 (12) | Boundary/block |
|---|---|---|
| `apps/web-client/src/app/(admin)/admin/(operations)/ai/ai-diagnostics.tsx` | `3e674fc72629` | B3/B5 ? Web/BFF |
| `apps/web-client/src/app/(admin)/admin/(operations)/ai/page.tsx` | `a075e4ceba90` | B3/B5 ? Web/BFF |
| `apps/web-client/src/app/(admin)/admin/(operations)/system-config/page.tsx` | `18b4328f038e` | B3/B5 ? Web/BFF |
| `apps/web-client/src/app/(admin)/admin/(people)/users/page.tsx` | `999319d33e61` | B3/B5 ? Web/BFF |
| `apps/web-client/src/app/actions/admin/ai-governance.ts` | `389aade8ef5b` | B3/B5 ? Web/BFF |
| `apps/web-client/src/app/api/roadmap-intelligence/capabilities/route.ts` | `280a04f7c0b2` | B3/B5 ? Web/BFF |
| `apps/web-client/src/app/api/roadmap-intelligence/generate-roadmap/route.ts` | `7e3e1e2e3103` | B3/B5 ? Web/BFF |
| `apps/web-client/src/components/admin/AdminUserDetailDrawer.tsx` | `de47d8fd0e6b` | B3/B5 ? Web/BFF |
| `apps/web-client/src/components/admin/ai-governance-panel.test.tsx` | `2ffe8135f632` | Regression/test; ??c c?ng block owner |
| `apps/web-client/src/components/admin/ai-governance-panel.tsx` | `b0c33ae35e3a` | B3/B5 ? Web/BFF |
| `apps/web-client/src/components/roadmap/personal/intelligence/personal-career-draft.test.ts` | `fff0e0cabdee` | Regression/test; ??c c?ng block owner |
| `apps/web-client/src/components/roadmap/personal/intelligence/personal-career-draft.ts` | `33f7c707fa00` | B3/B5 ? Web/BFF |
| `apps/web-client/src/components/roadmap/personal/intelligence/personal-roadmap-intelligence.tsx` | `a84120042d8f` | B3/B5 ? Web/BFF |
| `packages/nestjs-common/src/governance.ts` | `ec48df559228` | B0/B1/B2 ? shared contract/transport |
| `packages/nestjs-common/src/guards/internal.guard.ts` | `cac1b1cba3ca` | B0/B1/B2 ? shared contract/transport |
| `packages/nestjs-common/src/http/admin-authority-client.ts` | `5b8c7fbb3dae` | B0/B1/B2 ? shared contract/transport |
| `packages/nestjs-common/src/http/ai-provider-client.ts` | `a4493a188ad7` | B0/B1/B2 ? shared contract/transport |
| `packages/nestjs-common/test/guards/guards.test.ts` | `6a4048495850` | Regression/test; ??c c?ng block owner |
| `packages/nestjs-common/test/http/admin-authority-client.test.ts` | `2c09e7695ee6` | Regression/test; ??c c?ng block owner |
| `packages/types/src/ai-harness.ts` | `680af581f079` | B0/B1/B2 ? shared contract/transport |
| `packages/types/src/ai-owner.ts` | `b79fda04ffe9` | B0/B1/B2 ? shared contract/transport |
| `packages/types/src/ai-service.ts` | `32f514102ade` | B0/B1/B2 ? shared contract/transport |
| `packages/types/src/career-intelligence.ts` | `714118ccead3` | B0/B1/B2 ? shared contract/transport |
| `packages/types/src/learning-companion.ts` | `00102547ef97` | B0/B1/B2 ? shared contract/transport |
| `packages/types/src/learning-research.ts` | `2dd30e8e0045` | B0/B1/B2 ? shared contract/transport |
| `packages/types/test/ai-owner.test.ts` | `03fe2a48332a` | Regression/test; ??c c?ng block owner |
| `packages/types/test/ai-service.test.ts` | `7c8e41d2b4b3` | Regression/test; ??c c?ng block owner |
| `packages/types/test/career-intelligence.test.ts` | `0f34b11dc6dc` | Regression/test; ??c c?ng block owner |
| `packages/types/test/research-provider-pin.test.ts` | `76d05c46f180` | Regression/test; ??c c?ng block owner |
| `scripts/development/dev-services.mjs` | `840c29075550` | B0 ? startup/schema tooling |
| `scripts/lib/runtime-environment.mjs` | `7eff2e1b19a1` | B0 ? startup/schema tooling |
| `scripts/operations/package-schema-release.mjs` | `ebc4cec10c4f` | B0 ? startup/schema tooling |
| `scripts/operations/release/runtime-role-grants.sql` | `cd963c63079b` | B0 ? startup/schema tooling |
| `services/ai-service/.env.example` | `f9f89d140653` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/prisma/migrations/20261128030000_ai_governance/migration.sql` | `92017585472a` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/prisma/migrations/20261128030100_ai_governance_runtime_grants/migration.sql` | `b38d5607f9e5` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/prisma/schema.prisma` | `9ca0e80659e5` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/admin/admin-ai-governance.controller.ts` | `d93617798d36` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/admin/admin-ai.controller.ts` | `897aeae1cc8d` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/admin/ai-usage-summary.ts` | `153daf53cf16` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/agent-core/agent-workspace-draft.controller.ts` | `6568a946c285` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/agent-core/agent-workspace-draft.service.ts` | `424fc47eb782` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/agent-core/agent-workspace.module.ts` | `d6ed7e3571ed` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/agent-core/policies/ai-policy.ts` | `6430a2c52d6e` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/agent-core/policies/deepseek-binding.ts` | `30e04a82c0f2` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/agent-core/policies/development-session.ts` | `3c3e119a5a18` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/app.module.ts` | `ffc550fac907` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/capabilities/ai-capability.controller.ts` | `dc3e8c9a7529` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/capabilities/ai-capability.service.ts` | `185a526aa079` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/capabilities/ai-governance.service.ts` | `f1ee397cd64f` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/capabilities/capabilities.module.ts` | `a093f2f1299e` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/capabilities/creator-path-thumbnail.service.ts` | `edb9bd44942d` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/capabilities/qualification-call-budget.ts` | `08e2e487e2a3` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/infrastructure/llm/groq-provider.ts` | `2262140e9862` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/infrastructure/llm/inference-fallback.ts` | `566bf78cd4a3` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/infrastructure/llm/provider-registry.ts` | `1c6d3e54cc09` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/integrations/auth/agent-account.client.ts` | `ae5eb160efc0` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/integrations/auth/ai-use.guard.ts` | `70322e0bfc8a` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/learning-companion/companion.controller.ts` | `52f6e5c32dc9` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/learning-companion/companion.module.ts` | `6f3548252054` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/learning-companion/companion.service.ts` | `0f7aa0926650` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/learning-companion/providers/ai-companion.provider.ts` | `9909534a8fac` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/learning-operator/jobs/background-jobs.module.ts` | `6292ba06debe` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/learning-operator/operator-task.service.ts` | `2baa2915a58f` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/learning-operator/operator.controller.ts` | `6b736273814a` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/learning-operator/operator.module.ts` | `b342651080f7` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/learning-research/learning-research.module.ts` | `6239106cdba5` | B1/B4 |
| `services/ai-service/src/learning-research/research-runner.service.ts` | `c119c7ccb060` | B1/B4 |
| `services/ai-service/src/learning-research/research-task.service.ts` | `fe4d1d569845` | B1/B4 |
| `services/ai-service/src/learning-research/research.controller.ts` | `656ebe148695` | B1/B4 |
| `services/ai-service/src/runtime-bootstrap.ts` | `10d682d2ad56` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/scripts/evaluate-transcription.ts` | `d55d9446da90` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/transcription/ai-transcription.service.ts` | `fc37849106d9` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/src/transcription/transcription.module.ts` | `bbf91dfbc8ca` | B0/B1/B2/B5 ? AI runtime/governance |
| `services/ai-service/test/admin/ai-governance-controller.test.ts` | `56af306c24f4` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/admin/ai-usage-summary.test.ts` | `abdfce8dd2d1` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/agent-core/policies/ai-policy.test.ts` | `ab80ac202a2a` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/agent-core/policies/deepseek-binding.test.ts` | `d173fea453f1` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/agent-core/policies/development-session.test.ts` | `2643df6b60c3` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/capabilities/ai-capability.service.test.ts` | `8e9ddc270d49` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/capabilities/ai-governance.database.test.ts` | `4eb6d0c7dd60` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/capabilities/ai-governance.test.ts` | `f86d04c95c18` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/capabilities/qualification-call-budget.test.ts` | `71e469399efd` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/capabilities/request-operation.test.ts` | `eb4dc0767c1b` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/infrastructure/llm/groq-provider.test.ts` | `25c900ce44a9` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/infrastructure/llm/inference-fallback.test.ts` | `d255adcb5296` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/integrations/auth/agent-account.client.test.ts` | `154216fed79d` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/integrations/auth/ai-use.guard.test.ts` | `78e34ad21fb4` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/learning-companion/companion-governance.test.ts` | `fc5ef1a3d711` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/learning-companion/companion-provider.test.ts` | `7bf79cdbb2c9` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/learning-companion/companion-read.test.ts` | `d4dc1a53622a` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/learning-operator/ai-decision.provider.test.ts` | `b971e5934c3e` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/learning-operator/jobs/background-jobs.module.test.ts` | `4a39682bb885` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/learning-operator/operator-governance.test.ts` | `0bc8f494e2b1` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/learning-operator/operator-inference-fallback.test.ts` | `3d7c6a732268` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/learning-operator/operator.controller.test.ts` | `5e156b53b659` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/learning-research/research-task-and-handoff.test.ts` | `452792b9aec2` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/learning-research/research-v2-engine.test.ts` | `5ba11d3dc38d` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/learning-research/research-wp2-runtime.test.ts` | `ebe7c6364623` | Regression/test; ??c c?ng block owner |
| `services/ai-service/test/transcription/ai-transcription.service.test.ts` | `ec5ab3dd4f76` | Regression/test; ??c c?ng block owner |
| `services/auth-service/prisma/migrations/202611280001_ai_access_grants/migration.sql` | `88bb02b5d31f` | B0/B2/B5 ? Auth authority |
| `services/auth-service/prisma/schema.prisma` | `be430a35fda1` | B0/B2/B5 ? Auth authority |
| `services/auth-service/src/admin/admin-grants.service.ts` | `2bc27926f1f2` | B0/B2/B5 ? Auth authority |
| `services/auth-service/src/admin/admin.controller.ts` | `c96561debc39` | B0/B2/B5 ? Auth authority |
| `services/auth-service/src/admin/admin.module.ts` | `1dd8a93fadca` | B0/B2/B5 ? Auth authority |
| `services/auth-service/src/admin/admin.service.ts` | `226df1feba8c` | B0/B2/B5 ? Auth authority |
| `services/auth-service/src/admin/ai-access.service.ts` | `d4275ba92b97` | B0/B2/B5 ? Auth authority |
| `services/auth-service/src/internal/internal.controller.ts` | `b43b01630be1` | B0/B2/B5 ? Auth authority |
| `services/auth-service/src/internal/internal.service.ts` | `2938cc000d02` | B0/B2/B5 ? Auth authority |
| `services/auth-service/test/admin/admin.service.test.ts` | `bf24c3973baa` | Regression/test; ??c c?ng block owner |
| `services/auth-service/test/admin/ai-access.database.test.ts` | `54f14aca62aa` | Regression/test; ??c c?ng block owner |
| `services/auth-service/test/admin/ai-access.service.test.ts` | `4f77627de4e6` | Regression/test; ??c c?ng block owner |
| `services/auth-service/test/auth/admin-reauth-internal.test.ts` | `d1f7df41b1e1` | Regression/test; ??c c?ng block owner |
| `services/auth-service/test/internal/agent-account-eligibility.test.ts` | `b8755281b119` | Regression/test; ??c c?ng block owner |
| `services/auth-service/test/support/support.service.test.ts` | `360057ebc735` | Regression/test; ??c c?ng block owner |
| `services/catalog-service/src/modules/creator-assistance/course-metadata/creator-metadata-assistance.service.ts` | `d8706ebf7b31` | Shared compatibility; Creator STOP |
| `services/catalog-service/src/modules/creator-assistance/course-metadata/creator-metadata-generation.ts` | `1b188079be7d` | Shared compatibility; Creator STOP |
| `services/catalog-service/test/course/creator-metadata-generation.test.ts` | `b70dc1a99eb4` | Regression/test; ??c c?ng block owner |
| `services/learning-service/src/common/auth/active-account.guard.ts` | `6eb766a0fb65` | B0/B2/B3 ? Learning owner |
| `services/learning-service/src/modules/agent-owner/agent-owner.controller.ts` | `75bf5f8960a8` | B0/B2/B3 ? Learning owner |
| `services/learning-service/src/modules/agent-owner/agent-owner.module.ts` | `e4aaa1834336` | B0/B2/B3 ? Learning owner |
| `services/learning-service/src/modules/agent-owner/agent-owner.service.ts` | `853776c944c4` | B0/B2/B3 ? Learning owner |
| `services/learning-service/src/modules/roadmap-knowledge/career-intelligence/career-intelligence.controller.ts` | `f2cd129b9bcb` | B0/B2/B3 ? Learning owner |
| `services/learning-service/src/modules/roadmap-knowledge/career-intelligence/career-intelligence.service.ts` | `f82300216cd1` | B0/B2/B3 ? Learning owner |
| `services/learning-service/src/modules/roadmap-knowledge/career-intelligence/career-roadmap-generation.ts` | `367996f04070` | B0/B2/B3 ? Learning owner |
| `services/learning-service/test/agent-owner/agent-owner.context.test.ts` | `4529619f94ab` | Regression/test; ??c c?ng block owner |
| `services/learning-service/test/assessment/deterministic-grading.test.ts` | `7d4e6dd64397` | Regression/test; ??c c?ng block owner |
| `services/learning-service/test/auth/active-account.guard.test.ts` | `64b4445171dc` | Regression/test; ??c c?ng block owner |
| `services/learning-service/test/career-intelligence/career-intelligence.controller.test.ts` | `28e0574953a2` | Regression/test; ??c c?ng block owner |
| `services/learning-service/test/career-intelligence/career-intelligence.service.test.ts` | `1c3d016b79d8` | Regression/test; ??c c?ng block owner |
| `services/learning-service/test/career-intelligence/career-model-policy.test.ts` | `c19d642f9c4e` | Regression/test; ??c c?ng block owner |
| `services/learning-service/test/career-intelligence/career-roadmap-generation.test.ts` | `4406d12678f3` | Regression/test; ??c c?ng block owner |
| `services/learning-service/test/common/active-account.guard.test.ts` | `e4e4befda610` | Regression/test; ??c c?ng block owner |
| `services/learning-service/test/common/agent-account-transport.test.ts` | `a18fbfdabbbb` | Regression/test; ??c c?ng block owner |
| `services/learning-service/test/lib/kafka-consumer.lifecycle.test.ts` | `f7c4014502d9` | Regression/test; ??c c?ng block owner |
| `tests/tooling/development-startup-safety.test.ts` | `6b733bc7ff67` | Regression/test; ??c c?ng block owner |
| `tests/tooling/schema-release-artifact.test.ts` | `7f45e239c901` | Regression/test; ??c c?ng block owner |
| `tests/tooling/test-source-tracking.test.ts` | `ce5b3e4ac724` | Regression/test; ??c c?ng block owner |

</details>


## Checkpoint Final Stabilization, Admin AI Redesign & Auth Remember Account · 2026-11-28 ICT

- **Admin AI Dashboard (`/admin/ai`):**
  - Cập nhật `services/ai-service/src/admin/ai-usage-summary.ts` để trả về `knownTotalTokens`, `pricedAttempts`, `unpricedAttempts`, `estimatedCostUsdMicros` (trả `null` khi `pricedAttempts === 0`, không hiển thị chi phí giả từ cấu hình đơn giá `0n`).
  - Redesign `apps/web-client/src/components/admin/ai-governance-panel.tsx` theo chuẩn `/admin/users` (`AdminPageHeader`, 4 `AdminMetricCard`, 3 card nhóm AI với `StatusBadge`, `AdminToolbar` có preset ngày/bộ lọc/chips, `AdminDataState` + `Table` + `AdminPaginationBar`). Khi thiếu token lịch sử, KPI vẫn hiển thị tổng token đã ghi nhận (`720.167`) kèm ghi chú phạm vi dữ liệu chưa đầy đủ thay vì làm toàn bộ KPI thành `Chưa đủ dữ liệu`.
- **Auth & Ghi nhớ tài khoản:** Sửa lệch `maxAge` cookie `accessToken` (15 phút) so với JWT `exp` (7 ngày) bằng `effectiveAccessTokenExpiresAt()` trong `server-session.ts` và `auth.ts`; cập nhật `AuthSessionBootstrap` dùng `forceRefreshSessionAction`; thêm `AdminSessionRefreshGate` trong `(admin)/layout.tsx` để tự khôi phục phiên khi `accessToken` hết hạn mà `refreshToken` còn hợp lệ; sửa `LoginForm` (`autoComplete="username"`, bỏ `disabled={!isHydrated}` trên input để hỗ trợ browser password manager).
- **Kiểm chứng:** `ai-usage-summary.test.ts` (9/9), `ai-governance-panel.test.tsx` (5/5), `auth.test.ts` (21/21), `auth-session-restore.test.ts` (23/23), `@lms/ai-service build` và `web-client` `tsc --noEmit` + `next build` PASS. Playwright MCP trên runtime thật xác nhận `/admin/ai` desktop/mobile 0 console error, 0 overflow, dữ liệu thật (`3/3` nhóm, `430` lượt, `720.167` tokens, `~$0.1688` ước tính từ `119/371` lượt có đơn giá), `rememberMe=true` cấp `refreshToken` 7 ngày, xóa `accessToken` và reload `/admin/ai` tự khôi phục phiên liền mạch, và đăng xuất xóa sạch cookie.
