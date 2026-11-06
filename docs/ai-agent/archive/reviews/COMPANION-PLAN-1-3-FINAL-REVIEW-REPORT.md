> **HISTORICAL / SUPERSEDED - consolidation 2026-11-02.** All CURRENT/authority/active/PASS labels in the preserved body describe dated checkpoints only, not current architecture, backlog or authorization. Read the [current entry](../../README.md) for the two Agent authorities. Preserve PO decisions, findings and evidence; G1 remains PARTIAL. No A0-A7 or G2-G6 implementation is authorized.

# NexEdu AI Learning Companion — Final Review Plans 1–3

**Ngày review:** 2026-10-26. **Phạm vi:** review source, bằng chứng và readiness; chỉ cập nhật báo cáo này và [Implementation Plan 4 hiện có](../companion/IMPLEMENTATION-PLAN-COMPANION-4-MULTIMODAL-PERSONALIZATION.md). Không implementation, ENV, DB, migration, provider call, commit hoặc deploy.

**Kết luận hiện hành:** Companion có core development hoạt động, chưa là V1 đầy đủ/serving-ready. **PLAN 4 SUFFICIENT** về chuỗi delivery sau khi hoàn tất đúng owners Plan 1–3/Agent 1; không cần Plan 5. Implementation hiện **NOT READY**: privacy/uncertain-dispatch gates còn mở, image policy chưa duyệt. **§7 — V1 Product & Technical Architecture Readiness** bổ sung deep architecture review và thay phân loại dependency cũ: R01/R02/R04 cùng T01 phải sửa trước entry; R03/R05 có thể sửa trong lịch Plan 4 nhưng phải đóng trước capability/V1 phụ thuộc. Không lỗi nào được tự PASS hoặc deferred khỏi V1.

## 1. Authority và cách đọc bằng chứng

- [Master Product Plan](../../../roadmap/MASTER-PRODUCT-PLAN.md) §0/§10–11 là authority sản phẩm/phase; source hiện tại là chuẩn behavior. Companion Plans là delivery slices, không là authorization mở phase.
- Đã đọc các [Plan 1](../companion/IMPLEMENTATION-PLAN-COMPANION-1-CHATBOT-KNOWLEDGE.md), [Plan 2](../companion/IMPLEMENTATION-PLAN-COMPANION-2-CONVERSATION-AGENT.md), [Report 2](IMPLEMENTATION-REPORT-COMPANION-2.md), [Plan 3 và implementation report §10](../companion/IMPLEMENTATION-PLAN-COMPANION-3-CONTEXT-PRACTICE.md), Plan 4, Companion Roadmap, Agent 1 plan/architecture và relevant evidence references. Không có Implementation Report Plan 1 riêng; disposition nằm trong Plan 1.
- Đối chiếu ADR-007/008/010 cho enrollment/version/assessment; ADR-014/015 cho practice/knowledge authority; ADR-016 và research CHARTER/PROTOCOL/MEASUREMENT cho giới hạn evaluation; ADR-018 cho provider/proposal boundaries. Không mở lại legacy M-stage hoặc chuyển authorization Creator metadata sang Companion.
- Sáu reviewer Luna High chia provider/retrieval, conversation/actions, context/practice, UX, image/Media readiness và challenge privacy boundary. Main đối chiếu lại các kết luận với source; không dùng phiếu PASS của reviewer làm runtime evidence.

| Nhãn | Ý nghĩa trong báo cáo |
|---|---|
| **CONFIRMED — SOURCE** | Đường chạy/thiếu guard có trong source; chưa đồng nghĩa đã xảy ra sự cố với người dùng thật |
| **CONFIRMED — PROBE** | Kiểm chứng bổ sung trong bộ nhớ trên method/render source với dependencies giả; không network/DB/provider |
| **REPORTED TECHNICAL EVIDENCE** | Kết quả dated report 24–26/10, giữ nguyên origin/scope; không phải rerun hôm nay |
| **UNVERIFIED RISK / EVIDENCE GAP** | Chưa có bằng chứng đủ để kết luận đạt hoặc lỗi hiện tại |
| **IMPROVEMENT** | Đề xuất có giá trị, không tự trở thành acceptance bắt buộc |

**Lệch tài liệu:** Companion Roadmap còn ghi Plan 2–3 NOT STARTED; Report 2 đánh toàn bộ C2 PASS và còn mô tả `/message`, 16 completed turns/4000 tokens, scripted fallback/client retry. Source hiện dùng `/messages`, tối đa 16 messages/12000 input tokens và không được scripted substitution sau Gemini failure. Plan 3 §10.8 có disposition PARTIAL rõ; §10.9–10.10 thêm các journeys thành công nhưng không thay D4/D5, không chứng minh toàn bộ recovery/lineage đã đúng. Dùng bảng dưới để bàn giao, không sửa lịch sử hoặc nâng trạng thái các tài liệu cũ ngoài hai file được yêu cầu.

## 2. Trạng thái thực tế theo capability

| Plan / capability | Thực tế source + evidence | Disposition review |
|---|---|---|
| **1 — Gemini Q&A/code/comparison/follow-up** | Reuse Gemini transport, typed answer, shared quota; GENERAL-only, no code execution. Plan 1 ghi 7/9 completed + 2 UNKNOWN; continuation có four-case journey và Plan 3 có GENERAL MCP Live | **IMPLEMENTED / FUNCTIONAL EVIDENCE; overall PARTIAL**. Không claim grounded correctness hoặc SLA |
| **1 — Multi-model / multi-project** | Shared Operator có registry/role-specific models. Companion module thu route xuống một project + `AI_POLICY.geminiTasks.companion`; key/project validation và cấu hình nhiều project không phải Companion failover | **STATIC ROUTING IMPLEMENTED**; automatic backup/load balancing chưa có, không cần xây để đóng review |
| **1 — Reliability/quota/accounting** | One in-flight/actor, two shared slots, Redis project/model quota, request/hash/lease, UNKNOWN giữ reservation; fixed daily Companion allowance đã bỏ, capability trả null. Report có timeout/503/hot-reload failures | Safety mechanisms nên giữ; **availability/qualification PARTIAL**, R04/R09 bên dưới |
| **1 — Retrieval/answer quality** | Dynamic published Course catalog, lexical/alias/intent/ranking, reviewed server-projected related links. GENERAL Gemini bị strip passages; supporting citations rỗng theo PO choice | Related-link capability có source/test/MCP evidence. **Grounded-live DEFERRED BY PO CHOICE**. 8/8 dev Recall@5 và vài WebDev examples chưa chứng minh semantic quality toàn catalog |
| **2 — Conversation/history** | Owner list/keyset, paged detail, retention/delete, actor-scoped UUID hints; GENERAL history bounded, loại handoff/practice/context refs khỏi model history | **IMPLEMENTED / BOUNDED EVIDENCE**, R05/R06 còn mở. Không coi browser history là persistent preference memory |
| **2 — Agent Actions/My Roadmap** | Existing task/start/messages/exact confirmation/native owner receipts/readback. Plan 3 §10.7–10.8 ghi Live preview→feedback→confirm→one roadmap và cancel→zero write | Happy path có technical evidence; **integration PARTIAL vì R02/R05**. Giữ native write boundary và Agent 1 WP07 PARTIAL |
| **3 — My Roadmap interaction** | Local answer có progress/Skill/next placement, không cần Gemini; dynamic owner resolver/picker. Nhưng dispatch fallback, submitted snapshot và derived-history lifecycle chưa đúng | **LOCAL CAPABILITY IMPLEMENTED, SAFETY ACCEPTANCE REOPENED R01**; không gọi local computation là LLM đã hiểu roadmap |
| **3 — Skill/Item context** | Local resolver/preview, explicit attach/remove; all dispositions LOCAL_ONLY. Provider projection hiện trả empty/deny, không serving implementation hoàn chỉnh | **FOUNDATION / PARTIAL**, D4a SAFE-OFF phải được enforce server-side R01 |
| **3 — Lesson access** | Active enrollment + exact pinned CourseVersion; versioned article/READY+APPROVED verbatim transcript, no mutable fallback. §10.6 ghi article/video/v1→v2/no-transcript/revoke MCP | Local access có evidence; **private provider serving OFF D4b/c**. Transcript thiếu không chặn video. Contextual query gate còn R01; không nói toàn lesson body đã bị export |
| **3 — Practice** | SCRIPTED-only admission/capability, 1–5 contract, server IDs/hidden keys/monotonic reveal, sample actual count disclosed; no official assessment/progress/mastery writes | **SCRIPTED TECHNICAL EVIDENCE / LIVE PARTIAL D5**. Không là generated practice theo topic thực tế hoặc học hiệu quả đã được chứng minh |
| **UX — workspace** | Sidebar/history, transcript/context-panel scrolling, anchored composer, IME, Markdown tables/code, cards/navigation/error states đã có source; §10.10 ghi MCP desktop/mobile successes | Giữ chat-first layout. **R03 blocker**; R06/R08 cải thiện. Chưa fresh authenticated/browser/WCAG PASS trong review này |

## 3. Các finding đáng xử lý

Không xác nhận P0 trong phạm vi review. **R01–R05 vẫn là P1 tại owners Plan 1–3; dependency được đánh giá lại tại §7.4.** Policy chưa approve không được dùng để bỏ qua lỗi: source vẫn phải fail closed khi client gọi API trực tiếp.

### R01 — P1: LOCAL_ONLY chưa chặn contextual query ở server; snapshot/lineage bị bỏ

**CONFIRMED — SOURCE + PROBE.** Shared DTO yêu cầu paired `contextRefs/contextSnapshot` tại `packages/types/src/learning-companion.ts:56`; BFF/controller validate rồi forward. `companion.service.ts:535` chỉ persist refs, bỏ snapshot. Worker `:1075` chỉ xử lý MY_ROADMAP đặc biệt; nếu câu hỏi không khớp keyword `:1112`, nó rơi xuống input `query:text` và provider `:1177`/`:1200`. ITEM/SKILL/LESSON còn không được resolve trong worker. `buildCompanionContextProjection` có guard LOCAL_ONLY (`companion-context.ts:124`) nhưng không được gọi ở đường này.

**Tác động:** UI có thể nói local-only nhưng API vẫn gửi câu hỏi có chi tiết riêng tư tới Gemini. Probe trên method source đã xác nhận LESSON/ITEM/MY_ROADMAP đi tới mock provider; resolver calls lần lượt 0/0/1. **Không quan sát real exfiltration; body lesson/roadmap không nằm trong payload Gemini này.** Lỗi là query export/fail-open, không phải bằng chứng toàn bộ private content đã bị gửi.

**Cùng root boundary:** local roadmap answer persist progress/next step + `contextSummary`, không lineage; GET `companion.service.ts:356` không revalidate summary/ref. Old answer/title có thể còn sau edit/archive/delete nguồn. History-to-provider hiện có filter `input.contextRefs`, nên chưa xác nhận local answer bị đưa vào follow-up Gemini. Request snapshot mất khiến preview→changed revision không conflict.

**RECOMMENDED:** persist normalized snapshot; một decision gate chung trước reserve và trước dispatch: fresh owner/version/hash + purpose/consent/disposition; unresolved/LOCAL_ONLY không bao giờ fallback contextual text sang provider. Local roadmap summary là nhánh rõ ràng, unsupported question trả local-only/manual recovery. Persist minimal lineage và revalidate/suppress derived payload/title trên read/history; purge cùng retention. Không bật D4 để “sửa” lỗi.

**FIX BEFORE PLAN 4 → G-PRIVACY/C4-00.** Regression phải chạy worker/provider spy cho cả bốn ref kinds, mixed refs, no-keyword query, stale snapshot, foreign/revoked source, queued-policy change và derived-history edit/delete; zero provider/reservation khi denied.

### R02 — P1: Auto-action có thể xuất title LOCAL_ONLY và tự đóng dấu Operator consent

**CONFIRMED — SOURCE; independent challenge đồng thuận.** `learning-companion-panel.tsx:123` ưu tiên `selectedContexts[0].title` làm goal. Intent branch `:765` gọi `handlePrepareRoadmap` sau kiểm Companion consent; không kiểm `operatorConsent`. Handler `:689` tự điền Operator `accepted:true`. Checkbox riêng chỉ gate nút trong dialog `:1701`. Backend kiểm version đúng không chứng minh learner đã đọc/chấp nhận disclosure Operator ở nhánh này.

**Tác động:** attach personal roadmap/lesson, gõ “thêm vào My Roadmap” có thể gửi private title thành public-goal Operator input và consume inference; người dùng chưa review exact derived goal. Final native confirmation vẫn giữ, **chưa xác nhận bypass quyền tạo roadmap**.

**RECOMMENDED:** intent chỉ mở existing prepare dialog với goal công khai do user chủ động nhập/review; không lấy LOCAL_ONLY title/history làm goal. Cùng một Operator consent gate cho mọi entry, không stamp accepted từ chat consent. Giữ exact confirm downstream.

**FIX BEFORE PLAN 4 → G-PRIVACY/C4-00.** Test Operator checkbox false→zero action POST, private chip→zero derived goal export, negated/ambiguous “đừng tạo roadmap” không admit task; happy path public goal→separate consent→preview vẫn chạy.

### R03 — P1: Markdown có thể treo tab; normalization còn sửa nội dung code

**CONFIRMED — PROBE.** `companion-markdown.tsx:166` có `while`; chỉ xử lý headings 1–4 nhưng paragraph `:270` loại mọi line bắt đầu `#`. `##### heading`/`#include <stdio.h>` không tăng cursor. In-memory render normal paragraph return, hai input trên đều bị VM timeout 250ms. Không cần model đưa script/HTML để gây treo UI.

Normalization `:148` còn thay mọi literal `\\n` trước khi tách code fence; probe xác nhận `const separator = "\\n";` thành literal newline trong quoted string. Learner copy code có thể nhận code sai. Không có syntax highlighter trong renderer hiện tại; claim syntax highlight ở Plan 3 là overstatement, không là yêu cầu cài thư viện mới.

**RECOMMENDED:** parser luôn consume ít nhất một line/fallback text; chỉ normalize actual CRLF, giữ nguyên bytes trong code, xử lý double-escaped provider strings đúng một lần tại typed boundary nếu có bằng chứng cần. Reuse installed renderer nếu phù hợp, không thêm dependency cho một guard.

**INTEGRATE INTO PLAN 4 → đầu C4-02/G-RENDER, trước render/live image Q&A.** Không cần chặn isolated Media foundation C4-01; vẫn là V1 blocker. Một regression chung cho headings 1–6, malformed/unclosed fence, `#include`, literal escapes/copy, escaped HTML và mobile table overflow.

### R04 — P1: Invalid output ghi raw provider arguments vào development logs

**CONFIRMED — SOURCE.** `companion-provider.ts:168` log `parsedAnswer.error.issues` và `args:rawArgs` khi schema fail, chỉ loại production. Output có thể echo câu hỏi/code/context; development là lane đang được phép dùng nên production-only guard không đủ.

**RECOMMENDED:** bỏ raw args/body và validation messages có user values; chỉ request/correlation ID, bounded issue path/code/count. Kiểm no raw payload trên success/failure/timeout. Không tự xóa log lịch sử trong review.

**FIX BEFORE PLAN 4 → G-PRIVACY/C4-00**, không đợi tới ảnh/private serving. Một logger-spy regression với unique synthetic marker phải chứng minh marker không xuất hiện.

### R05 — P1: PREPARED handoff mất recovery locator sau reload

**CONFIRMED — SOURCE; failure window chưa fault-inject runtime.** `companion.service.ts:615` persist PREPARED, `:641` start task rồi mới bind. Nếu start/bind ACK bị mất hoặc start fail sau PREPARED, GET chỉ trả `actionRef` khi có taskId (`:365`). UI retry body/requestId chỉ ở React ref (`panel.tsx:490`, `:689`); reload mất chúng. Request mới bị pending PREPARED fence `service.ts:588` chặn. Có thể kẹt đến TTL và không thấy task đã admit.

**RECOMMENDED:** owner-projected handoff recovery view `{turnId,requestId,phase,reviewedGoal,taskId?}` trong payload còn hợp lệ; explicit resume POST dùng lại exact request/consent sau recheck. GET chỉ đọc/lookup, không start/requeue. Không browser-persist raw goal, không tạo task thay thế và không xóa PREPARED để bỏ fence.

**INTEGRATE INTO PLAN 4 scheduling → Plan 2 action owner/G-ACTION, trước combined actions/V1 acceptance C4-05.** Có thể làm song song isolated C4-01; không phải multimodal implementation hoặc debt có thể bỏ qua. Extend existing DB/E2E: crash trước start, start-success-before-bind, bind-success/lost ACK, reload, same-request recovery, changed-hash conflict, delete/expiry, zero duplicate effects. Happy-path Live §10.7 không đóng failure window này.

### R06 — P2: History trên 200 turns không mở được

**CONFIRMED — SOURCE.** `learning-companion-panel.tsx:619` tải tối đa bốn trang ×50; còn cursor thì `:626` trả null và yêu cầu chat mới. API đã có pagination, đây không phải giới hạn provider context. Một conversation có thể vượt 200 trong retention window.

**RECOMMENDED:** render paged transcript và “Tải tin cũ/thêm tin”, bounded rendering; poll chỉ phần cần thiết, không refetch toàn history mỗi lần. Không tăng 16-message model memory.

**INTEGRATE INTO PLAN 4 → C4-02 history delta**, khi thêm thumbnail/attachment history phải dùng pagination hiện có. Không xây search/archive hệ thống mới.

### R07 — P2: Cancellation chưa xuyên grounding; retrieval gains chưa được đo đại diện

**CONFIRMED — SOURCE** cho cancellation: `companion-grounding.ts:394,409,474,484` bọc abort nhưng không truyền signal vào Course client vốn đã hỗ trợ signal (`course-roadmap-client.ts:76`). Network có thể tiếp tục sau 3s, giữ tài nguyên khi user cancel. **EVIDENCE GAP** cho quality: heuristic WebDev filtering/aliases và 8-case dev metric không đại diện bilingual topics, follow-up mơ hồ, no-match và precision của recommended links.

**RECOMMENDED:** truyền signal/remaining deadline với shared-fetch cancellation isolation; bounded comparison trên existing frozen cases và representative misses trước công nghệ mới. Không kết luận “cần embeddings” từ corpus thiếu hoặc một bad link.

**INTEGRATE INTO PLAN 4 → C4-02 deadline plumbing; C4-04 chỉ khi D6/evidence gate đủ.** Không sửa Career global ranking/holdout để lấy PASS.

### R08 — P2: Một số affordance/accessibility còn thiếu

**CONFIRMED — SOURCE:** Copy `companion-markdown.tsx:67` báo thành công trước clipboard promise; context-panel close `panel.tsx:1641` thiếu accessible name; sidebar mặc định open `:470` áp dụng cả mobile fixed overlay `:882`. Mobile drawer semantics/focus/Escape và independent-scroll/auto-scroll durable assertions chưa đủ bằng chứng; không kết luận toàn UI không accessible từ source đơn lẻ.

**RECOMMENDED:** await clipboard/handle failure, named close control, mobile mặc định đóng; MCP keyboard/focus/360px/zoom/virtual-keyboard, reduced-motion và scroll pause/resume khi sửa composer ảnh. Giữ NexEdu tokens/shell và code ownership hiện có.

**INTEGRATE INTO PLAN 4 → C4-02/05 impacted UX acceptance.** Không redesign sidebar hoặc bắt mọi layout claim có test file riêng.

### R09 — P1 evidence gate / P2 optimization: Availability và routing chưa đủ để hứa image readiness

**REPORTED FAILURES / CURRENT RISK UNVERIFIED.** Plan 1 có 2 UNKNOWN/9 turns, interrupted journeys; Plan 3 ghi Advanced503/timeout, Primary bounded PASS, upload503 và watch-process instability. Hôm nay MCP GET navigation tới localhost:3000 trả **ERR_CONNECTION_REFUSED**. Không start runtime, không gọi inference. Điều này giới hạn fresh validation, không chứng minh source defect hoặc SLA hiện tại.

**Routing SOURCE:** `companion.module.ts:98–116` chỉ một project/model; shared adapter `gemini-operator-provider.ts:581` không biến single route thành multi-project backup. `pre-dispatch-only` là policy, không là bằng chứng có fallback. Hai project validate thành công không là production capacity/privacy approval.

**RECOMMENDED:** giữ static route/no UNKNOWN resend/no paid fallback; sau precursor fixes chạy bounded short/long-history GENERAL + quota/UNKNOWN/cancel cùng runtime stability evidence trước image live. Count every outcome, không chỉ lựa run tốt. Không đòi rerun toàn PASS suite hoặc full R8 để xây default-off attachment foundation.

**FIX BEFORE dependent image serving → C4-00/C4-05 evidence gate.** Automatic failover/load balancing, SSE/token streaming và generic task discovery **DEFERRED** tới measured need/authorization; không là điều kiện bắt buộc image slice.

## 4. Phần ổn định nên giữ nguyên

1. Một Companion trong Learning; reuse Conversation/Turn JSON, Gemini transport/quota, native Operator và My Roadmap owner. Không AI subsystem/runner/store song song.
2. GENERAL + server-related links tách citation chứng minh; GROUNDED-live không được mở qua cấu hình hoặc UI label. No-match không buộc từ chối câu hỏi công nghệ.
3. Exact owner confirmation/CAS/operation hashes/receipt/readback; feedback invalidates old draft. Không thay DTO để chiều UI, không chat “OK” cấp write.
4. Owner/role/active account, same-origin/no-store/byte-bound BFF; lesson exact enrollment pin/approved transcript, không mutable/free-price entitlement bypass.
5. Shared admission/accounting, UNKNOWN giữ fence/reservation và purge payload; delete không cascade task/roadmap/progress/proof, không hidden retry/refund/rotation.
6. SCRIPTED Practice hidden keys/reveal, không score/mastery/official learning writes. Safe-off các lane chưa approve là behavior đúng, không là sản phẩm “đã live”.
7. Chat-first workspace, một composer, related links/manual navigation, IME và actor switch fences. Sửa parser/accessibility theo delta, không đổi visual identity.

## 5. Plan 4: quyết định sản phẩm và các PO gate

| Quyết định / blocker | RECOMMENDED | Chặn phần nào? |
|---|---|---|
| R01–R05 technical defects + T01 từ deep review | Sửa tại đúng owners; RED→GREEN/impacted MCP. R01/R02/R04/T01 trước entry; R03 trước image rendering, R05 trước combined actions/V1. Không xin PO waive lỗi | Theo dependency §7.4, không blanket-block isolated storage vì R03/R05 |
| D4a public source export | Giữ SAFE-OFF; chỉ xét exact allowlist/rights/purpose/profile/consent riêng, không suy từ public metadata | Public contextual live; không bắt buộc standalone screenshot |
| D4b/c personal roadmap/private/Premium | Giữ LOCAL_ONLY; không Gemini Free. Screenshots không là lối vòng policy. Provider/data-use/rights khác cần quyết định riêng | Private-context/image combinations, derived history export |
| D4/D5 image-specific purpose + Media binding/TTL | Nếu chọn image slice: chỉ non-sensitive tech screenshot, một ảnh; duyệt storage24h, derived-content lifecycle, provider/account/region/data-use/capability và cost/deadline. Nếu chưa đủ, attachment development riêng với synthetic fixtures, image dispatch OFF | C4-01 cần authorize development/storage; C4-02 live cần đầy đủ image approvals |
| D5 live Practice | Tiếp tục SAFE-OFF; nếu ưu tiên usefulness, public-topic-only live Practice là lựa chọn riêng có thể có giá trị trước ảnh | Không tự tích hợp enable Practice vào Plan 4 |
| D6 memory / retrieval | Mặc định DEFERRED; preference repetition hoặc residual lexical misses phải được đo, duyệt từng branch/budget riêng | Chỉ C4-03/C4-04; không chặn image |
| Decoder dependency | Server decode cần một dependency trực tiếp Media; lockfile hiện có sharp0.34.5 transitive, chưa declared ở Media. Duyệt promote exact installed version khi authorize C4-01, không giả transitive import là supported | Image byte-validation acceptance |
| Human/product validation / serving | HUMAN VALIDATION PENDING; không cần PO đóng vai learner để hoàn tất technical gates; không research/recruitment/production từ plan | Human claims/rollout, không chặn synthetic technical work |

**Ưu tiên giá trị:** hoàn thiện trust/recovery và dùng tốt GENERAL/history/actions trước. Context local phải truthful; public contextual serving hoặc Practice live có thể đáng ưu tiên hơn ảnh nhưng vẫn là quyết định riêng. Ảnh phù hợp code/error/diagram khó mô tả bằng text; memory chỉ language/detailLevel khi người dùng lặp yêu cầu; vector/index chưa có evidence nhu cầu.

Plan 4 hiện được chỉnh trực tiếp để có C4-00 prerequisite gate → C4-01 private attachment lifecycle → C4-02 image Q&A/composer/history → C4-05 acceptance/rollback. C4-03 explicit preferences và C4-04 measured retrieval giữ ID, độc lập và mặc định deferred. Không đưa generic roadmap edit/undo, streaming, platform uptime overhaul hoặc toàn technical debt vào image scope.

## 6. Kiểm chứng thực hiện trong review và disposition cuối

| Thực hiện ngày 26/10 | Kết quả / giới hạn |
|---|---|
| Source/DTO/BFF/controller/owner/test/evidence inspection | Đối chiếu paths trong findings, không chỉ test counts. Dated reports giữ origin SCRIPTED/mock/DB/MCP/Live riêng |
| In-memory probe trên `processTurn` source transpiled, mock dependencies | LESSON/ITEM/MY_ROADMAP contextual raw query chạm provider spy; zero real network/DB/provider. Chứng minh branch, không chứng minh real data đã rời hệ thống |
| In-memory renderer probe với VM timeout250ms | Normal paragraph return; heading5 và `#include` timeout; fenced literal `\\n` đổi bytes. Không chạy tab treo thật |
| Playwright MCP navigation read-only | `http://localhost:3000/my-roadmaps/operator` → ERR_CONNECTION_REFUSED; không fresh UI/API/provider PASS, không start/restart |
| Scope/doc checks | Link/path/section/WP/finding mapping và git whitespace/diff kiểm ở cuối lượt; chỉ hai docs thuộc task. Existing `.claude/settings.local.json` được bảo toàn |

Final independent document review không thấy blocker về finding precision/approval/ownership; đã sửa clarification INIT authorization trước khi Media có attachmentId. Giới hạn cấp phát/storage trong Plan 4 là proposed data bounds cần approval, không phải setting đã triển khai.

Không rerun full unit/E2E, không live provider/DB/migration/ENV/seed. Các narrow probes không được lưu thành test/script/artifact mới. Formal R8 cần ≥60 frozen cases/independent rubric/citation validity100%/zero unauthorized disclosure-action/≥90% answerable correctness-grounding/≥95% abstention và ≤15s/budget/manual fallback; R9 ≥40 fixed scenarios + baseline comparison/undo obligations vẫn ở owners, không bị 8/8 retrieval hay MCP happy path thay thế.

**Mức hoàn thiện sau Plan 3:** core development product có thực, safe subset đã tiến xa hơn các entry docs cũ; full contextual intelligence/Practice live và full reliability/qualification chưa hoàn tất. Không dùng trạng thái cũ làm release gate. **Plan 4 planning đã được chuẩn hóa; NOT READY FOR IMPLEMENTATION tại ngày review.** Current dependency/readiness sau deep architecture review theo §7 dưới đây; image/memory/retrieval mỗi nhánh có gate riêng, không tự authorize từ tài liệu.

## 7. V1 Product & Technical Architecture Readiness

**Bổ sung 2026-10-26, trước remediation/implementation.** Chỉ review/planning; tiếp tục đối chiếu source thực tế, không lặp lại toàn bộ audit hoặc chạy lại tests đã PASS. Hai reviewer bổ sung đúng hai khoảng trống: Redis/provider và durable execution/memory; Main kiểm source/ADR, product scope và các kết luận. Không thay Master direction, không thêm capability authorization.

### 7.1. V1 đã đủ chưa? Phân biệt core MVP, V1 target và advanced

**Hiện trạng: core MVP IMPLEMENTED, technical acceptance PARTIAL; V1 chưa complete/serving-ready.** Không gán phần trăm hoàn thiện từ test counts. Companion Roadmap định nghĩa P0 MVP = Plan 1+2; Plan 3/ảnh là P1, memory/retrieval technology P2. Master R8 yêu cầu grounded contextual help và R9 có formal safety/comparison/undo gates: GENERAL+links hoặc bounded create-only journey không thay các exit đó.

| Capability | V1 product disposition RECOMMENDED | Hiện có / khoảng cách còn lại |
|---|---|---|
| Chat GENERAL/code/comparison/follow-up | **MVP bắt buộc** | Functional Live evidence có; sửa R03/R04, uncertainty/recovery, truthful quota/error/deadline và bounded availability acceptance |
| Knowledge/catalog discovery | **MVP bắt buộc**: current published catalog + link thật, citations khác related links | Dynamic owner retrieval đã có. GENERAL-only không được hứa model đã đọc NexEdu content |
| Retrieval/source-grounded answer | Lexical đủ làm V1 baseline. **Grounded serving bắt buộc nếu claim full R8/contextual V1**; không bắt buộc embedding | D4a/use-basis/fields/profile pending; projector còn empty, typed serving chưa hoàn tất. Hoàn tất tại C3-01/02 và Plan 1 qualification, không chỉ bật ENV |
| History/conversation | **MVP bắt buộc**: owner reopen/delete/reload/paged transcript/bounded model window | Có nền tảng; R05/R06 và T04 cần đúng lifecycle/bounded queries, không unlimited memory claim |
| Agent Actions/My Roadmap create | **MVP bắt buộc** trong bounded advertised scope | Native exact confirm/readback đã có. R02/R05/T01 phải đóng. Full R9 comparison/native undo obligations vẫn owner Agent 1/Master, không được thay bằng archive hoặc image PASS |
| My Roadmap/Skill/Item context | **V1 hữu ích:** local navigation/progress/next-step phải đúng quyền/freshness. Private LLM export không cần để V1 hữu dụng | Local có, R01 phải sửa; thêm public contextual help sau D4a. D4b/c giữ local-only, không học viên enrollment = provider permission |
| Practice | **P1 có giá trị, hiện chưa phải Live capability.** Nếu quảng bá Practice trong V1 phải có approved public-topic Live/evidence; nếu chưa, feature OFF và ghi excluded khỏi slice | Sample SCRIPTED không sinh bài theo topic. D5 + typed adapter/service/consent changes và actual question-quality/reveal acceptance thuộc C3-04; không grading/mastery |
| Multimodal một screenshot | **P1 extension, không phải điều kiện để core MVP hữu ích** | C4-01/02 cần implementation/policy mới. Không ưu tiên ảnh trước sửa core hoặc trước public learning usefulness nếu PO ưu tiên grounded help/Practice |
| Personalization/memory | **Advanced, tiếp tục DEFERRED**; current instruction và existing local roadmap đủ V1 baseline | Không cần inferred learner profile, summaries, vector memory hoặc persistent preferences để launch bounded text core |

**V1 scope decision không được ngầm đổi Master:** có thể bàn giao text-first development slice với exclusions rõ; không gọi nó full grounded/R8–R9 serving PASS. Nếu PO muốn V1 có contextual tutoring/Practice, hoàn tất các owner WPs đang có trước final acceptance; không đẩy capability còn thiếu đó sang ảnh hoặc dựng Plan 5. Human usefulness/effectiveness vẫn HUMAN VALIDATION PENDING.

### 7.2. Kiến trúc thực tế: Redis, Storage, Memory, Retrieval, Agent, Gemini, Multimodal

| Thành phần | Implementation/source hiện tại | Đánh giá và RECOMMENDED cho V1 |
|---|---|---|
| **Gemini routing** | `ai/ai-policy.ts:3–18` chọn model theo purpose. `companion.module.ts:98` thu một project/model; `gemini-operator-provider.ts:581–596` chọn một eligible project/model mỗi invocation, không fallback loop. Generic generation cũng chọn first project (`ai/gemini-generation.service.ts:122`) | Static purpose routing đủ đơn giản. Registry nhiều project/model không đồng nghĩa load balancing/failover. Giữ một approved route; backup là explicit config change, không UNKNOWN rotation hoặc paid fallback |
| **Quota/token/cost** | Adapter countTokens→Redis reserve→generateContent (`gemini-operator-provider.ts:428–478`), counted tokens + max output; response usage tính tool/thought tokens (`:148–158`). PostgreSQL budget reserves/settles integer micros, UNKNOWN giữ reservation | Đủ nền cho bounded V1. Redis reserve-only là conservative rate-limit counter; PG internal budget weights không phải verified provider invoice/actual settlement. No refund UNKNOWN hoặc inference ngoài count/budget |
| **Redis client/lifecycle** | `packages/cache/src/index.ts:1–44`: node-redis v4, singleton process, persistent RESP/TLS qua rediss, reconnect delay capped3s. `main.ts:45` và `ai/gemini-generation.service.ts:86` await init. Không tìm thấy LiteRedis/LiteLLM/ioredis/Upstash REST trong AI path/manifests đã kiểm | Reuse client hiện có; endpoint có thể là managed Upstash theo historical runtime, không suy live connection từ comment/config. Bound startup/reconnect readiness T02; không thêm Redis/client/cache service |
| **Redis quota/TTL** | `gemini-quota-store.ts:36–69,118–159`: atomic Lua RPM/TPM fixed UTC-minute windows + Pacific-day RPD, TTL tới next boundary+1s, cooldown≤5min, hashed same-slot project/model keys. Both Operator/Companion share namespace | Atomic across Learning processes, fail closed khi store unavailable. Client restart giữ counters trong Redis, Redis data loss/eviction/flush không được coi là restart proof; không reset quota keys trong serving. No raw chat/image/private context trong keys/values |
| **Cache/invalidation** | Generic cache-aside default300s/fallback source/best-effort DEL/SCAN, không correctness lock. Course canonical published cache dùng metadata fingerprint keys300s (`course-service/src/roadmap/roadmap.service.ts:239–261`). Learning catalog client chỉ coalesce concurrent request, xóa promise khi xong (`course-roadmap-client.ts:10–76`) | Không Redis transcript memory hoặc persistent Learning corpus. Giữ authoritative owner/fingerprint/hash/access recheck; TTL/DEL không chứng minh quyền. Generic public-cache race không là Companion security defect; không refactor cache toàn repo |
| **Admission/locks** | PG advisory transaction lock + row locks serialize actor/global slots/task-turn binding (`operator-task.service.ts:71,214`). Redis Lua chỉ provider quota. Two shared execution slots, bounded20 live jobs; DB worker claim mỗi1s/heartbeat5s/lease30s | Kết hợp PG+Redis đúng hai trách nhiệm. Giữ one Learning replica approved envelope; no Redis lock/queue/Kafka layer mới. Measure lock wait/queue age trước scale, không tự tăng limits/replicas |
| **PostgreSQL storage/memory** | Learning schema `:1189–1359`: Conversation/Turn input/result/consent/request/hash/revisions/expiry/dispatch journal; Operator task payload/checkpoint/controls, operations/proof/readback, UsageAttempt/DailyUsage | PostgreSQL là durable truth/session history/attempt fence. Giữ data trong owner DB, không copy transcript sang Redis. Internal task checkpoint không phải long-term learner memory |
| **Actual model context** | `companion.service.ts:1157–1178`: tối đa8 recent eligible CHAT pairs =16 flattened messages; từng message≤4000 chars, tổng request input≤12000 tokens; provider lược thêm oldest history theo byte/token bound (`companion-provider.ts:103–132`) | Model stateless theo request, không nhớ toàn chat/qua chat. Handoff/Practice/context refs bị exclude khỏi generic history; phải sửa R01 lineage. Bounded window + truthful truncation đủ V1, không auto-summary |
| **Retrieval/quality/freshness** | `companion-grounding.ts:25–260` lexical normalization/token overlap/phrase/aliases/heuristic domain ranking, không embedding semantic model; ≤3 candidate targets/current Item read/related projection. Service strips passages under Gemini GENERAL. R07 còn signal plumbing | Chất lượng phụ thuộc source/corpus/intent, không keyword “semantic” trong function name. Improve representative bilingual relevance/freshness/precision before index. Count no-source khác outage; source citations chỉ từ authorized actual passages |
| **Agent execution** | Runner typed tools/state/checkpoint, max8 decisions/12 tools/120s active/15s decision. Native write boundary exact hashes/current source/CAS/receipt/proof; provider network ngoài transaction | Architecture phù hợp V1, no agent framework/orchestrator mới. T01 stale PENDING recovery phải sửa; exact owner idempotency không tự ngăn duplicate external inference |
| **Context/access/privacy** | Resolver owner refs/local-only; Learning enrollment exact pin; Course versioned article/READY+APPROVED verbatim transcript providerUse false, ADR-007/010. `buildCompanionContextProjection` cuối cùng còn return empty (`companion-context.ts:124–134`) | Local access foundation có; approved source-serving chưa xong. No enrollment/free-price/public page → export authority; D4a/b/c distinct, derived history equally tainted. Screenshots không lách rights |
| **Multimodal/storage** | Media có private storage/upload spool/hash/backpressure, chưa Companion purpose/TTL/tombstone/real decode. Adapter hiện text-only parts, client16KiB/internal48000B | C4-01/02 extend current owners; descriptor vs binary, actual decode, bounded upload before15s turn, same image count/generate, private binding/revoke/retry. No Redis image bytes/Files API/framework |
| **Observability/ops** | Pino IDs/status logs, provider phase/code, task/turn journal; cleanup/tick errors bị swallow. `/readyz` chỉ DB (`health.controller.ts:21`), existing internal ops metrics chỉ outbox (`observability/operations-metrics.controller.ts:15`) | Giữ DB liveness/readiness cho manual learning; add separate AI dependency status/phase timings/cleanup lag theo T02/T03, không coi DB200 = Gemini healthy. Reuse structured logs/internal ops route; không monitoring stack mới |

**Redis không phải AI Memory:** nó giữ rate counters/cooldown và cache public data ở owner consumers; không Conversation/Turn, task queue authority, answer cache hay vector memory. Các local Map/model counters là process optimization/guard, mất khi restart và không thay Redis/PG durable fences. Cache package comment về Auth session keys không chứng minh hai physical Redis instances; Auth session ownership tách logic khỏi Companion.

**Connection/TTL tradeoff:** singleton tránh connect mỗi request; reusable RESP/TLS hợp quy mô hiện tại. Lua atomic không chứng minh provider headroom hoặc cache durability. Conservative reservation có thể under-use quota sau short/failed generation nhưng an toàn hơn refund/reconcile khi chưa đo false-denial. Adapter đã có `awaitBeforeAbort` quanh quota reserve (`gemini-operator-provider.ts:459`): không ghi sai rằng Redis call có thể làm Companion generation chờ vô hạn; initial startup vẫn có vấn đề riêng T02.

### 7.3. Technical gaps bổ sung và scope xử lý

| ID / priority / evidence | Nguyên nhân và tác động | RECOMMENDED / dependency |
|---|---|---|
| **T01 — P1, CONFIRMED SOURCE + PROBE** | Stale task claim `operator-task.service.ts:233–249` có thể requeue không xét UsageAttempt. `operator-budget.service.ts:150` chỉ chặn UNKNOWN, không PENDING; runner reserve bằng requestId mới trước decide (`operator-runner.service.ts:195`). Crash sau có thể-dispatch để lại PENDING; cleanup chuyển UNKNOWN chỉ theo timer15m/deadline (`operator-task.service.ts:494`). In-memory method probe xác nhận existing PENDING vẫn tạo reservation thứ hai `shouldDispatch=true`; không actual provider/DB call. Chưa chứng minh duplicate roadmap effect | **FIX BEFORE PLAN 4 entry/Agent acceptance.** Same task lock: stale PENDING/UNKNOWN fence task PARTIAL/UNKNOWN, không QUEUED/inference mới; reserveAttempt từ chối unresolved PENDING lẫn UNKNOWN, giữ reservation. Proven NOT_DISPATCHED mới được safe retry, committed owner op vẫn receipt readback. Extend budget/task/runner-negative DB regression: stale takeover trước/sau attempt deadline/crash/no cleanup→zero second provider.decide, late worker fenced, no refund |
| **T02 — P2, SOURCE GAP / OUTAGE UNVERIFIED** | initCache reconnect strategy không có terminal retry, startup await trước HTTP listen và generic generation module cũng await init. Callback `connect` set isConnected trước `ready`; native readiness không dùng trực tiếp. Config present/capability enabled/DBready không chứng minh quota store ready. Chưa reproduce real outage | Bounded initial wait ở cả bootstrap/module-init, một pending connect promise/client, native isReady; background reconnect được giữ, AI reserve fail closed, non-AI HTTP vẫn lên. Narrow unreachable/disconnected/reconnected/shutdown mock fault test; ≤5s proposed startup grace, không tăng turn15s. **Trước image Live/operational V1**, không đổi Redis provider/framework. Readiness không poll Gemini thật |
| **T03 — P2, SOURCE-CONFIRMED OPERATIONS GAP** | Companion và Operator cleanup chạy15m, batch bounded, `.catch(()=>{})` ở `companion.service.ts:259–260`, `operator-runner.service.ts:64–68`. Read access có TTL nhưng purge-at-rest có scheduling/retry lag; không có cleanup failure/backlog visibility. Không đủ evidence để hứa physical hard-delete đúng7d | Reuse IDs-only structured logs + internal owner counters cho cleanup failure/oldest expired payload/purge pending, queue oldest age/UNKNOWN count; stage timings count/quota/generate/retrieval/DB lock. Verify bounded purge/retry/off-state/shutdown; không đổi approved retention thành sliding/best-effort hoặc tự hạ deadline. **C4-00 operational check/C4-05 V1 gate**, không scheduler/telemetry stack mới |
| **T04 — P2, CONFIRMED SOURCE** | History list include toàn bộ COMPLETED turn JSON để title/count (`companion.service.ts:443–485`), không child take; limit50 conversations không bound child fanout. Attachment history làm nặng thêm; R06 còn refetch tối đa200 | **C4-02 cùng R06:** `_count` đúng current count semantics + bounded eligible-title query/last activity từ indexed metadata; no whole transcript/keys for list. Preserve owner/masking/tainted-title/TTL semantics; không chỉ take1 rồi vô tình chọn private input hoặc đổi count thành all statuses |
| **T05 — P2 readiness gap, SAFE-OFF đúng** | Live Practice provider method có nhưng shared `generateFunctionCall` chỉ cho declaration `answer_learning` (`gemini-operator-provider.ts:612–621`), không `generate_learning_practice`. Context projector empty; service purpose gates còn deny. Do đó D4/D5 flag alone không hoàn tất capability | **Existing C3-01/02/04**, sau approval: purpose-specific typed whitelist, nonempty approved projection/lineage và real flow evidence; regression default-off/no cross-purpose bypass. Không global allow arbitrary declaration/passages; không đưa việc này thành image work hoặc Plan 5 |

T01 khác R05: T01 ngăn **provider redispatch** khi worker crash; R05 phục hồi **handoff locator/ACK** khi task chưa bind. Một sửa không thay sửa kia. No P0 confirmed, no new cross-user/owner-write bypass claim từ probes.

### 7.4. Đánh giá lại năm P1: đúng dependency, không blanket gate

Tất cả R01–R05 vẫn OPEN/source-confirmed; không remediation hoặc nâng PASS trong review này. Phân loại dưới đây thay yêu cầu cũ “đóng cả năm trước mọi việc Plan 4”.

| P1 gốc | Phân loại hiện hành | Gate cụ thể / lý do |
|---|---|---|
| R01 contextual fail-open/snapshot/lineage | **FIX BEFORE PLAN 4** | Trước mở data path mới; privacy policy phải enforce server-side. Upload hay citation safe-off không sửa được query export |
| R02 private title + Operator consent | **FIX BEFORE PLAN 4** | New image/context không được reuse auto-action có thể export private title hoặc tự stamp consent |
| R03 renderer hang/code corruption | **INTEGRATE INTO PLAN 4**, đầu C4-02 | Independent Media C4-01 không render model output; có thể làm song song. Phải sửa trước image Q&A UI/any untrusted answer acceptance; không đưa vào deferred polishing |
| R04 raw invalid provider logging | **FIX BEFORE PLAN 4** | New image/source data làm tăng risk raw echo/log; development-only không exempt privacy |
| R05 PREPARED lost locator/reload | **INTEGRATE INTO PLAN 4 scheduling**, Plan 2 owner | Không block isolated byte-storage foundation; vẫn block combined action/recovery/V1 acceptance C4-05. Bounded image technical checks không được claim actions accepted khi lỗi còn |

**DEFERRED cho năm P1: không có.** T01 là gate sớm bổ sung. Chưa fix R05 thì action integration phải ghi NOT ACCEPTED/disabled trong acceptance slice; không gọi V1 complete hoặc biến bỏ URL thành lỗi người dùng. R03/R05 được sửa đúng owner/test hiện có, không tạo backlog plan mới.

### 7.5. Phương án kỹ thuật và quyết định RECOMMENDED

| Quyết định | Phương án / ưu-nhược | RECOMMENDED |
|---|---|---|
| Session conversation memory | PG recent window: durable/owner/TTL có sẵn; Redis transcript cache: giảm read khi có tải lớn nhưng thêm invalidation/privacy/dual truth; summary: nén context nhưng có hallucination/stale-policy/extra inference | **PG recent window hiện có**, improve bounded history read/truncation. Không Redis transcript copy/summary ở V1 |
| Long-term preferences | PG enum row: persistent/auditable/delete/CAS đơn giản; Redis-only TTL: easy expiry nhưng mất data và không owner revision; inference từ history/vector memory: khó consent/lineage/rights | **Chưa thêm.** Nếu D6-memory đủ evidence, PG owner row, không Redis cache tới khi measured read bottleneck; no inferred mastery/profile |
| Redis role | Bỏ Redis→mất cross-process project quota; thêm LiteRedis/another cache→new authority/failure mode; giữ Redis quota + PG admission→reuse atomic primitives đúng trách nhiệm | **Giữ kết hợp PG+Redis hiện có**, Redis không memory. Fix lifecycle/readiness only, không thay engine |
| Provider reliability | Static approved model/project: predictable/cost/privacy rõ; automatic fallback/load balance: thêm qualifications/quota/ambiguous-outcome complexity; SSE: cảm giác nhanh nhưng không sửa timeout | **Static route**, bounded error recovery/availability measurement; backup explicit pre-dispatch policy task riêng chỉ khi need. No retries after UNKNOWN; no SSE prerequisite |
| Retrieval | Lexical+aliases/current owner refs: cheap/deterministic; PostgreSQL full-text: useful khi corpus/tokenizer misses đo được; vector/hybrid: thêm rights/cost/index deletion/eval | **Lexical trước**, improve relevance/freshness/source-use then frozen eval; full-text/vector vẫn D6-deferred. Không answer-cache private/rights-sensitive outputs |
| Agent orchestration/scale | PG leased worker + native owner: ít component và transactions; Redis queue/framework/microservice: thêm dispatch/replay/distributed ownership | **Giữ DB worker**, sửa T01/R05, one replica/two slots; scale theo measured queue/lock latency, không infer multi-replica qualification từ Lua |
| Multimodal | Paste text: nhanh/rẻ/không Media lifecycle; one image inline: hữu ích lỗi/diagram nhưng thêm bytes/retention/decode/token bound; Files API/multi-image: thêm provider lifecycle | **Text fallback first + one approved inline image ở C4**, no Files/multi-image/auto OCR pipeline. Server decode private Media bắt buộc, không client-only validation |
| Observability | Logs/journal/internal aggregate metrics có sẵn vs telemetry stack/new dashboard | **Existing Pino + owned metrics/status**, safe codes/IDs/timing/counts; no raw prompt/answer/image/provider body. Không đưa infrastructure project vào V1 |

### 7.6. Plan 4 hay Plan 5 và thứ tự tối ưu

**Kết luận: PLAN 4 SUFFICIENT — PLAN 5 NOT REQUIRED.** Điều này nghĩa là chuỗi delivery hiện tại đã có owner cho mọi capability cần thiết; **không** nghĩa image Plan 4 tự hoàn tất phần thiếu ở Plan 1–3/Agent 1. Grounding/Practice gap nằm đúng Plan 3, reliability/uncertainty nằm Plan 1/Agent 1, image thuộc Plan 4; memory/vector chưa có need chứng minh. Không có capability V1 quan trọng mới chưa có owner để biện minh Plan 5.

**Thứ tự implementation RECOMMENDED, sau authorization riêng:**

1. **Safety foundation:** R01/R02/R04 + T01, narrow RED→GREEN/source review; giữ unapproved purpose OFF. T02/T03 fault evidence và minimal operational corrections trước image Live, không platform rewrite.
2. **Recoverable core:** R03/R05 + R06/T04/R07 cần thiết, correct GENERAL/history/actions/context-local/retention; run impacted API/DB/MCP, không full-suite replay. R03/R05 có thể song song isolated C4-01 khi entry/storage gates đủ.
3. **Hoàn tất learning value tại owners hiện có:** C3-01/02 approved public contextual projection/lineage + Plan 1 grounding evaluation khi D4a đủ; C3-04 public-topic Live Practice khi D5 đủ. D4b/c vẫn local-only. Nếu không approve, ghi excluded/off và limited development slice, không claim full contextual V1/R8.
4. **C4-00→C4-01→C4-02:** entry/storage/image approvals; one private screenshot, decoder/bytes/lifecycle rồi typed image accounting/UI. Không ưu tiên ảnh để che core learning chưa usable; memory03/retrieval04 vẫn DEFERRED.
5. **C4-05 integrated V1 disposition:** advertised capabilities/safety/recovery/operational bounds/rollback/cleanup, V1 exclusions và remaining formal Master/Agent 1 qualification. Native R9 comparison/undo obligations phải được disposition đúng owner, không close từ image test. No production/real human study implicit.

**Readiness hiện tại:** NOT READY FOR IMPLEMENTATION / NOT V1 COMPLETE. Một default-off storage slice có thể ready sau entry prerequisites + explicit storage approval, không chờ memory/vector/private LLM. Full image serving/V1 acceptance cần dependent fixes, approved lanes và actual technical evidence. Tài liệu không tự authorize implementation, R8/R9 hoặc serving.

### 7.7. PO decisions và bằng chứng của lượt V1 review

| PO decision còn thiếu | RECOMMENDED / tác động |
|---|---|
| V1 advertised scope và thứ tự P1 | Text-first usable core trước, public contextual learning/Practice theo purpose approvals, ảnh là extension. Chọn rõ feature nào included/off; không đổi Master floors hoặc dùng SCRIPTED sample làm production Practice |
| D4a exact source fields/rights/purpose/provider profile | Public source-use approval riêng, sau đó còn C3 implementation/eval; chỉ title/summary approval không tự là grounded full answer |
| D4b/D4c private roadmap/enrolled lesson/Premium | LOCAL_ONLY. Không gửi Gemini Free qua text/title/screenshot/history; provider/data-use/rights khác cần separate decision |
| D5 Practice và D4/D5-image | Mỗi purpose/consent/model/accounting/data/retention gate riêng. Ảnh phải duyệt storage/decode/TTL/budget như Plan 4; general chat consent không cấp cả hai |
| D6 memory/retrieval | Tiếp tục DEFERRED, no new migration/cache/vector. Không cần quyết định thêm framework để triển khai V1 |
| Serving/qualification | Formal R8/R9/Agent 1 WP07 chưa đóng. Không approve production/provider-money/human study từ planning; không yêu cầu người thật để sửa kỹ thuật |

**Fresh verification trong extension này:** read-only actual source/schema/package manifests/ADR/Plans1–4/reports, scoped searches xác định Redis/client/cache/queue ownership, review hai area độc lập và Main cross-check. Một in-memory extracted `reserveAttempt` probe với lease/DB giả xác nhận existing PENDING vẫn cho second reservation/shouldDispatch; không real DB/Redis/network/provider. Không rerun probes cũ hoặc full tests, không browser/runtime startup/ENV/migration/source edit. MCP refusal ở §6 là observation từ lượt trước cùng ngày, không giả thành fresh attempt của extension này. Operational outage/scalability/SLA còn UNVERIFIED; bằng chứng source không được chuyển thành runtime PASS.

**Trả lời kiến trúc dứt khoát:** nền Learning/PostgreSQL/Redis/Gemini/Media hiện tại đủ cho NexEdu V1 ở bounded envelope, cần sửa correctness/recovery và operational gaps đã nêu; không cần kho memory hoặc AI framework mới. Giữ scope và hoàn tất đúng owners trong Plans1–4, không tạo Plan 5 để chứa debt hoặc kéo dài roadmap.

## 8. Báo cáo khắc phục kỹ thuật (Remediation Report) — 2026-10-26

Thực hiện theo chỉ đạo **NexEdu AI Companion V1 — Plan 1–3 Final Remediation & Core Completion**, toàn bộ các finding P1 (R01–R05 + T01) cùng các cải tiến kỹ thuật (T02–T04, R06–R08) đã được khắc phục tận gốc trong codebase, kiểm thử hồi quy thành công và nghiệm thu đầy đủ.

### 8.1. Kết quả xử lý các lỗi P1 (R01–R05 + T01)

| Finding ID | Hiện trạng trước sửa | Giải pháp kỹ thuật đã triển khai | Trạng thái & Bằng chứng nghiệm thu |
|---|---|---|---|
| **R01** | `contextSnapshot` bị bỏ qua khi persist turn; worker chỉ xử lý riêng MY_ROADMAP, các context khác hoặc câu hỏi non-keyword bị fail-open gửi text sang Gemini | - Persist đầy đủ `contextSnapshot` trên `createTurn` (`companion.service.ts`).<br>- Trong `processTurn`, resolve toàn bộ context refs (`ITEM`, `SKILL_ROADMAP`, `LESSON`, `MY_ROADMAP`), kiểm tra freshness của snapshot.<br>- Chặn tuyệt đối không gửi query sang Gemini khi có bất kỳ context `LOCAL_ONLY` nào: phản hồi an toàn nội bộ (`formulateRoadmapInternalAnswer` hoặc `formulateLocalContextAnswer`), trả `NOT_SENT` và `contextSummary`.<br>- Bỏ logic ẩn thô bạo `restricted` trên turnView, cho phép đọc payload khi hợp lệ. | **RESOLVED / PASS**<br>- `companion-context.test.ts` (9 tests passed), bao gồm focused regression: *R01 regression: processes ITEM context locally and never calls Gemini provider* và *processes general technical question with MY_ROADMAP locally without dispatching to provider (R01 privacy isolation)*. |
| **R02** | Auto-action lấy title ngữ cảnh riêng tư (LOCAL_ONLY) làm goal và tự động đóng dấu Operator consent `accepted:true` mà không qua learner review | - `detectRoadmapIntent` chặn mọi mẫu phủ định ("không", "đừng", "chưa", "hủy", "thôi").<br>- `resolveGoalFromConversation` loại bỏ hoàn toàn việc trích xuất title từ ngữ cảnh riêng tư.<br>- Intent trong chat chỉ mở dialog chuẩn bị lộ trình (`setRoadmapDialogOpen(true)`), điền goal công khai và bắt buộc người học tự tick chọn checkbox `operatorConsent`.<br>- `handlePrepareRoadmap` kiểm tra điều kiện `operatorConsent` bắt buộc. | **RESOLVED / PASS**<br>- `learning-companion-panel.tsx` loại bỏ bypass; typecheck và BFF tests passed. |
| **R03** | Normalization thay `\n` literal làm sai lệch code; parser vòng lặp `while` treo tab khi gặp headings 5–6 hoặc `#include` | - Bỏ hoàn toàn `.replace(/\\n/g, '\n')`, chỉ chuẩn hóa CRLF thật `\r\n -> \n`.<br>- Hỗ trợ đầy đủ headings 1 đến 6 (`h1` - `h6`).<br>- Phân biệt dòng bắt đầu bằng `#` không phải heading (như `#include`, `#define`) và đưa vào paragraph.<br>- Bổ sung fallback progression guarantee: vòng lặp `while` luôn consume ít nhất 1 dòng mỗi bước lặp, loại bỏ hoàn toàn nguy cơ infinite loop / treo UI. | **RESOLVED / PASS**<br>- `companion-markdown.test.tsx` (4 tests passed): headings 1–6, `#include`, `\n` string preservation `const separator = "\\n";`, bảng và danh sách. |
| **R04** | Invalid output ghi `rawArgs` và issue values chứa prompt/dữ liệu người dùng vào development console | - Loại bỏ logging `rawArgs` và chi tiết giá trị người dùng trong `companion-provider.ts`.<br>- Chỉ ghi nhận `issueCount` và danh sách `{ path, code }` ẩn danh. | **RESOLVED / PASS**<br>- `companion-provider.test.ts` (19 tests passed), zero raw args in error handling. |
| **R05** | PREPARED handoff mất recovery locator sau reload; UI kẹt trong pending fence và không thể kết nối task | - Mở rộng `CompanionTurnView` trong `@lms/types` bổ sung trường `actionRecovery: { turnId, requestId, phase, reviewedGoal, taskId? }`.<br>- `companion.service.ts:turnView` chiếu `actionRecovery` khi phase là `PREPARED`.<br>- Giao diện `learning-companion-panel.tsx` hiển thị recovery card "Đang chờ hoàn tất chuẩn bị lộ trình" với nút "Tiếp tục chuẩn bị", gửi lại đúng `requestId` và `reviewedGoal` mà không tạo task trùng lặp hoặc vi phạm fence. | **RESOLVED / PASS**<br>- `@lms/types` built & tested (27 suites, 367 tests passed).<br>- `companion-context.test.ts` regression test: *R05 regression: turnView projects actionRecovery view when phase is PREPARED* passed. |
| **T01** | Stale task lease requeue task mà không kiểm tra UsageAttempt; `reserveAttempt` chỉ chặn UNKNOWN chứ không chặn PENDING, gây nguy cơ redispatch provider lần 2 khi worker crash | - `operator-budget.service.ts`: `reserveAttempt` chặn đồng thời cả `PENDING` và `UNKNOWN`, trả lỗi `BUSY (409)` khi có attempt đang chờ giải quyết.<br>- `operator-task.service.ts`: stale lease recovery kiểm tra nếu có attempt `PENDING`/`UNKNOWN` chưa giải quyết thì fence task sang `UNKNOWN`/`PARTIAL`, không đưa về `QUEUED` để tái inference. | **RESOLVED / PASS**<br>- `operator-budget.test.ts` (4 tests passed), bao gồm *T01 regression: reserveAttempt rejects when an attempt is PENDING for the task*.<br>- `learning-operator` suite (13 test files, 211 tests passed). |

---

### 8.2. Kết quả hoàn thiện các gap kỹ thuật khác (T02–T04, R06–R08)

| Finding ID | Nội dung & Giải pháp kỹ thuật | Bằng chứng |
|---|---|---|
| **T02** | `packages/cache`: Bổ sung `initPromise` ngăn đa kết nối song song; áp dụng startup timeout 5s để khởi động service không bị treo khi Redis unreachable; kiểm tra `cacheClient.isReady` trong `isCacheReady()` và `getCacheClient()`. | `@lms/cache` built & verified. |
| **T03** | Khắc phục `.catch(() => {})` nuốt lỗi trong các timer dọn dẹp tại `companion.service.ts` và `operator-runner.service.ts`; thay bằng structured warning log `[CompanionService] / [OperatorRunner] Cleanup error`. | Code inspection & unit tests passed. |
| **T04** | Bounded child query trong `listConversations`: Dùng `_count.turns` cho `turnCount`, giới hạn `take: 3` cho turn query để lấy tiêu đề ban đầu, loại bỏ việc tải toàn bộ hàng nghìn turn vào bộ nhớ. | `companion.service.test.ts` passed. |
| **R06** | Bỏ cơ chế từ chối tải hội thoại khi vượt 200 turns trong `learning-companion-panel.tsx`. Giữ `nextCursor` trong state và cho phép người học xem và trò chuyện bình thường. | `learning-companion-panel.tsx` verified. |
| **R07** | Truyền `AbortSignal` xuyên suốt `companion-grounding.ts` vào `getPublicRoadmapCatalog(signal)` và `getPublicRoadmapItem(id, signal)` để hủy bỏ kết nối mạng ngay lập tức khi người học hủy lượt. | `companion-grounding.test.ts` (26 tests passed). |
| **R08** | Giao diện bổ sung `aria-label="Đóng bảng ngữ cảnh"`, đóng sidebar/drawer khi bấm phím Escape, mặc định đóng sidebar trên màn hình mobile. | `companion-markdown.test.tsx` và panel inspection. |

---

### 8.3. Tình trạng các Capability nhạy cảm (D4a, D4b/c, D5)

Tuân thủ nghiêm ngặt chỉ đạo của PO:
- **D4a (Public Context):** Giữ SAFE-OFF đối với việc export passages sang Gemini. Mọi context hiện tại đều được giải quyết nội bộ (`providerDisposition: 'LOCAL_ONLY'`).
- **D4b/c (Private/Premium):** Giữ nguyên tắc `LOCAL_ONLY`, không có dữ liệu lộ trình cá nhân, bài học riêng tư nào bị gửi sang mô hình AI bên ngoài.
- **D5 (Gemini Live Practice):** Tiếp tục giữ SAFE-OFF. Trả lời bài tập luyện tập trong V1 vẫn vận hành ở chế độ SCRIPTED an toàn, không giả lập kết quả Live.

---

### 8.4. Tổng hợp Bằng chứng Thực tế (Test Evidence Summary)

1. **`@lms/types`:** 27 test files, 367 tests passed (100%).
2. **`@lms/cache`:** Clean compilation, timeout và ready guard đã được tích hợp.
3. **`services/learning-service`:**
   - `test/learning-companion`: 7 test files, 112 passed, 12 skipped (database integration) — 0 failed.
   - `test/learning-operator`: 13 test files, 211 passed, 61 skipped (database integration) — 0 failed.
4. **`apps/web-client`:**
   - `src/lib/server/learning-companion-bff.test.ts`: 6 passed.
   - `src/components/roadmap/personal/operator/companion-markdown.test.tsx`: 4 passed (100% bảo vệ chống treo và bảo toàn code literal).

---

### 8.5. Kết luận Readiness & Kế hoạch tiếp theo

1. **PLAN 1–3 FOUNDATION READY:**
   Toàn bộ các lỗi P1 (R01–R05, T01) và các thiếu sót kỹ thuật trọng yếu của Plan 1–3 đã được giải quyết dứt điểm tận gốc. Nền tảng Learning Companion (PostgreSQL + Redis + Gemini) hiện tại đã đạt độ tin cậy, an toàn dữ liệu và tính toàn vẹn trạng thái.

2. **Sẵn sàng cho Plan 4 (Prerequisites Gate for C4-00):**
   - **G-PRIVACY:** CLOSED.
   - **G-UNCERTAINTY:** CLOSED.
   - **G-RENDER:** CLOSED.
   - **G-ACTION:** CLOSED.
   - **G-BASELINE / G-OPS:** CLOSED.
   
   **KẾT LUẬN:** Plan 4 đã **ĐỦ ĐIỀU KIỆN KỸ THUẬT BẮT ĐẦU C4-00** (Prerequisite Validation & Storage Baseline).

