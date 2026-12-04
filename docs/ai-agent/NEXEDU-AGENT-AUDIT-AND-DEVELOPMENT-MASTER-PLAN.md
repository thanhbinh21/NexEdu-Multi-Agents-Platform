# NexEdu Agent Audit and Development Master Plan

<!-- UNIFIED-AI-SUPERSESSION-20261203 -->
> **SUPERSEDED for future AI product/architecture/backlog - PO decision 2026-12-03.** Use the [Unified NexEdu AI Learning Assistant Master Plan](NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md). One user-facing AI with Main, internal specialists, capabilities and workflows replaces independent Agent 1/Agent 2 product plans. This document retains historical source findings, acceptance, recovery and execution ledgers; it grants no continuation or LIVE allowance. Prior Single-Agent-only and SSRC-preservation-as-architecture-constraint recommendations are superseded; scientific records/results remain preserved. New work is research/design/planning only until separately authorized.

> **Agent 1 v1 · 2026-11-18 · PO APPROVED — DEVELOPMENT V1 FROZEN:** [Final Closure Report](AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md#agent-1-v1-final-closure-report). Kế hoạch này giữ bản đồ kiến trúc và evidence A0–A7. Các mục roadmap A0–A7 bên dưới là mô tả theo thời điểm, không phải backlog v1.

> **Historical Agent v1 finalization status — 2026-11-05:** PO froze new Agent v1 implementation at A5 and authorized finalization. The [Agent v1 Final Acceptance & Handoff](AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md#bounded-a4-read-attempt-2026-11-05) records the latest bounded A4 READ attempt: terminal UNKNOWN after SYNTHESIZE GENERATE HTTP 503 / safe UNAVAILABLE; no comparison, selection, or Owner effect, so overall A4 remains PARTIAL. Exact-turn usage is 3 COUNT_TOKENS / 3 GENERATE; 45/46 of 48/64 is conditional ledger arithmetic only, and aggregate Redis/current capacity remains NOT VERIFIED. A0 remains development-closed / technical PARTIAL; A1/A2 PARTIAL; A3 PARTIAL; A5 scoped Development PASS. Administrative A0–A7 closure remains proposed pending PO acceptance of limitations. No A6/A7/A8 or follow-on Agent package; G1–G4 remain governed by the Master Product Plan. Security and human validation remain pending. No further provider call is planned. Historical roadmap and ledgers remain unchanged.

> **Current PO disposition — 2026-11-03:** A0 **DEVELOPMENT CLOSED BY PO**, technical acceptance **PARTIAL / NOT TECHNICAL PASS** theo [A0 §9.16](implementation/A0-IMPLEMENTATION-PLAN.md#916-po-development-closure--2026-11-03). A1/A2 được authorize **planning only**, dùng [một implementation plan thống nhất](implementation/A1-A2-HARNESS-AND-READ-IMPLEMENTATION-PLAN.md) vì A2 phụ thuộc A1. [Architecture Standards §10](NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md#10-quyết-định-po-multi-project-capacity--2026-11-03) chốt bắt buộc Multi-Project Capacity và không Learner usage quota. Không mở implementation A1–A7/G2–G6, không G1 closure. Checkpoints ngày 02/11 và lời “chờ PO trước planning” bên dưới là lịch sử; không dùng để reopen A0 hoặc phủ nhận quyền lập plan này.

> **Agent Architecture Authority — documentation consolidation 2026-11-02.** AS-IS/TO-BE và roadmap Agent A0–A7 hiện hành; cùng Architecture Standards là hai authority Agent. Roadmap là định hướng, không tự authorize implementation. PO đã authorize riêng A0 WP0–WP5 vào 2026-11-02; kết quả hiện tại **PARTIAL**, chi tiết tại [A0 execution ledger](implementation/A0-IMPLEMENTATION-PLAN.md#9-execution-ledger--2026-11-02). A1–A7 vẫn cần authorization riêng. Old Agent 1/Companion plans chỉ còn provenance, không backlog song song. Master Product Plan, ADR và G1 system gates giữ vai trò riêng.

2026-11-02 — **RESEARCH / PROPOSED / PO REVIEW; A0 execution separately authorized and PARTIAL.** Các A0–A7 work items trong roadmap vẫn không tự mở phase; A0 execution được triển khai theo authorization riêng và kết quả ở ledger. Không authorize A1–A7, production, human study, commit/push/deploy hoặc G1 closure.

## 1. Kết luận và authority

**Source layout — 2026-11-04:** [AI Service module guide](../../services/ai-service/README.md) là bản đồ implementation hiện tại và quy ước ownership/import/DI. Các path cũ trong AS-IS/evidence tra theo migration map; không tái tạo module cũ. Refactor tổ chức không đổi behavior, roadmap, acceptance hoặc authorization.

Agent 1 đã là một **partial modular harness**: centralized provider/admission, durable conversation/task state, bounded Operator tool loop, owner prepare/confirmation/fencing/receipt/readback. Khoảng trống chính là execution projection và continuity giữa Companion–Operator–native CLONE, coverage/read composition và acceptance/reliability; không phải thiếu toàn bộ tools hoặc cần viết lại Agent.

[Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md) là authority sản phẩm. [System Architecture](../architecture/NEXEDU-SYSTEM-ARCHITECTURE.md) giữ system boundaries; [G1 implementation/ledger](../superpowers/plans/2026-10-30-nexedu-g1-agent-1-ai-service-master-plan.md), [G1 review](../testing/G1-FINAL-REVIEW-CLOSURE-2026-10-30.md) và [quality plan §11](../superpowers/plans/2026-11-01-agent-1-quality-functional-improvement-master-plan.md) giữ scope/evidence tương ứng. [Blueprint](archive/agent-1/AGENT-1-FINAL-BLUEPRINT.md) và [Technical Architecture](archive/agent-1/TECHNICAL-ARCHITECTURE.md) chỉ là historical provenance sau consolidation, không authority song song. Checkpoint mới chi tiết supersede lỗi đã sửa ở checkpoint cũ, không biến mọi gate thành PASS. **G1 vẫn PARTIAL**.

[Architecture Standards](NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md) định nghĩa logic TO-BE và nguồn research; plan này không sao chép G1 hoặc thay authority đó. ADR-001 có G1 amendment cho AI Service độc lập; không áp dụng đoạn retired AI Quiz để đề xuất gộp Agent lại Learning. ADR-014/015 giữ deterministic learning authority; ADR-010/018 giữ context/draft boundaries. ADR-005 không có trong danh sách file hiện tại: policy text chưa xác minh, không mở MCP theo suy luận.

## 2. Evidence method và runtime mới

Phân loại: **S** source inspected; **H-LIVE** checkpoint runtime lịch sử có provider/owner/browser được nêu; **H-SCRIPTED** mock/scripted/injected evidence; **U** unknown/chưa qualify; **FUTURE** chưa được Agent hỗ trợ/quyền chưa mở. S không tự thành runtime PASS; historical live không thành fresh PASS.

Fresh read-only audit ngày 2026-11-02:

- Playwright MCP mở `http://localhost:3000/` trả `net::ERR_CONNECTION_REFUSED`.
- Read-only HTTP probes `/livez` ở Web 3000, Learning 3006, AI 3007 và Kong 8000 đều không nhận response khả dụng. `.env.example` xác nhận default ports, không chứng minh runtime config thực tế hoặc nguyên nhân outage. Không đọc/log secrets.
- Không start/reconfigure stack trong research này; không gọi provider, không tạo conversation/fixture hoặc business mutation. Browser journeys và authenticated API acceptance mới: **U**, không thay browser bằng script tests. Không có fresh DB query.
- Working tree đã có nhiều source modifications trước task. Giữ nguyên; chỉ thêm hai tài liệu này. Git read dùng per-command `safe.directory`, không sửa global machine configuration.

Không thể kết luận service hỏng từ môi trường không chạy. Historical CREATE failure và unfinished outage là observed acceptance gaps, không khẳng định root cause hiện tại đã biết hoặc code chưa sửa.

## 3. AS-IS source map

Paths dưới đây tương đối repository root, là điểm đối chiếu source hiện tại, không chỉ report.

| Đường đi | Source evidence | Phát hiện |
|---|---|---|
| Web | `apps/web-client/src/components/roadmap/personal/operator/learning-companion-panel.tsx`, `learning-operator-panel.tsx`, companion clone/intent state | Một UI có conversation/context/action bridge nhưng task/proposal rendering và recovery có nhiều paths |
| BFF/Kong | `apps/web-client/src/lib/server/learning-companion-bff.ts`, `learning-operator-bff.ts`, `kong.yml` | Same-origin BFF → Kong → Learning façade; không client gọi trực tiếp owner DB/AI |
| Façade/owner | `services/learning-service/src/agent-facade/agent-facade.controller.ts`, `agent-owner/agent-owner.service.ts` | Public compatibility forwarding tách khỏi owner auth/confirm/native effects |
| Companion | `services/ai-service/src/learning-companion/companion.service.ts` (`resolveCompanionIntent`, `pendingIntent`, generation); `ai-companion.provider.ts` | Durable turns, typed CHAT/READ/PREPARE/CLARIFY, deterministic intent/context branches và provider decision; không generic arbitrary read-tool loop |
| Context | `remote-companion-context.ts`, `companion-grounding.ts`, `course-roadmap.source.ts` | Owner-scoped local/public contexts, citations/export policy; selection không là quyền đọc/export |
| Operator | `services/ai-service/src/learning-operator/operator-runner.service.ts:198`, `operator-task.service.ts` | Bounded multi-decision loop, leases/checkpoints/counters; tool observations persisted trước bước tiếp theo |
| Provider | `learning-operator/ai-decision.provider.ts`, `providers/operator-provider-protocol.ts`, `providers/gemini-transport.ts`, `ai/ai-capability.service.ts` | Central typed capability envelope, profile/terms/hash/request identity, structured function decisions, usage/error accounting |
| Tools | `learning-operator/operator-tools.ts`, `owner/remote-owner.client.ts`, `remote-operator-write.boundary.ts` | Allowlisted native reads/prepare, downstream owner effects, proof/readback |
| Domain | `services/learning-service/src/roadmap/personal-roadmap.service.ts`, `personal-roadmap-command.ts`, `personal-roadmap-skills.ts`; Course roadmap owner/client | Domain capability rộng hơn provider tool surface; không mọi CRUD thành Agent tool |
| Persistence | `services/ai-service/prisma/schema.prisma`, `services/learning-service/prisma/schema.prisma` | AI state/journal riêng; Learning fences/commands/native receipts. Không cross-owner SQL |
| Tests | `services/ai-service/test/learning-operator/`, `test/learning-companion/`, `test/providers/`, owner tests và Web companion state tests | Có regression coverage; task này chỉ inspect, không chạy lại hoặc nhận historical count là current PASS |

### Execution model thực tế

Operator gửi names/schema hints cùng reviewed goal, observed refs/checkpoint qua AiDecisionProvider đến centralized capability dispatcher. `operator-provider-protocol.ts` định nghĩa Gemini function declarations gồm search_skills, read_skill, read_item, preview_skills, present_candidate và controls. Model chọn một validated decision; executor thực thi, thêm observation và lưu checkpoint; lượt decide tiếp theo nhận recent observations và context facts. Đây **đã là multi-step reasoning/tool loop** dù adapter serialize observations trong application payload, không cần mọi provider dùng native functionResponse mới được gọi là loop.

Runner có maxCalls/maxTools/active time, repeated-action no-progress và policy/consent checks. Observation window ở normal decide dùng `slice(-2)`, cùng observed Skills/context; cần benchmark dependency retention chứ không kết luận model nhớ toàn bộ observations. Khi preview_skills trả candidate hợp lệ, runner tự present và WAITING_CONFIRMATION; không cần model thêm một present call. Evaluation-specific deterministic path không đại diện mọi live path.

Companion giữ history/pending intent/selected context; deterministic resolver có thể xử lý local read, catalog lookup, active dissent/topic change và typed action preparation. Provider bổ sung CHAT/READ/PREPARE decisions. Chuyển action tạo Operator task hoặc owner CLONE proposal. Vì vậy trải nghiệm thống nhất một phần, nhưng chưa một execution contract xuyên mọi lane; không khẳng định có generic planner có thể phối mọi read/write bất kỳ.

Operator greeting finite allowlist có chủ đích giảm provider dispatch; không phải mọi greeting/short prompt đều bị heuristic. Các classifier precedence bugs trong ledger đã có post-fix recheck: không dùng lỗi pre-fix làm chứng cứ source vẫn hỏng. Cần đánh giá residual heuristic routing bằng corpus rộng hơn.

## 4. Capability coverage và acceptance

| Capability | Hiện trạng/evidence | Giới hạn/nghiệm thu còn thiếu |
|---|---|---|
| General chat/code learning | S + H-LIVE bounded Gemini CHAT | Full natural conversation/product UAT U; không claim universal quality |
| Selected public/private contextual help | S + H-LIVE/H-SCRIPTED tùy path | Chỉ own-requested My Roadmap facts được Learning cho phép mới có bounded provider projection theo Standards §4; LOCAL_ONLY/third-party/Creator private-premium và arbitrary cross-roadmap reasoning không được export |
| Catalog discovery / Skill / Item reads | S; Operator search/read loop và Companion lookup | Search/comparison trên mọi canonical quan hệ chưa chứng minh; full public Role CLONE khác whole-Skill search |
| My Roadmap reads | S owner scoped context/list/detail | General search tất cả owned roadmaps theo Docker + compare set chưa expose/qualify như composable tools |
| CREATE từ 1–3 whole public Skills | S + historical bounded owner/native evidence | Latest quality-plan goal-based CREATE nhận correct Gemini PREPARE nhưng task PARTIAL/INVALID_INPUT; không preview/receipt. Slice này NOT PASS, không phủ nhận native create implementation |
| CLONE Public Roadmap | S + H-LIVE browser/API native receipt/readback/replay | Full Role source không bị giới hạn bởi Operator Skill search; remaining outage/recovery final gate U |
| APPEND whole Skill | S + latest H-LIVE browser/API preview → exact confirm → owner revision 1→2, receipt, replay | Latest qualified Docker APPEND PASS trong bounded scenario; không chứng minh arbitrary edit/item append |
| Multi-turn pending intent/referents | S + H-LIVE/H-SCRIPTED dissent/topic switch/cancel cases | Long natural dialogue, ambiguity và cross-context fidelity chưa có benchmark |
| Preview/exact confirm/expiry/revoke | S + authenticated historical live paths | Không gõ “đồng ý” để bypass exact native confirmation; owner outage race coverage chưa hoàn tất |
| Replay/receipt/readback/cancel race | S + H-LIVE API, selected browser cases | Lost ACK, old-writer/rollback, crash/drain/uncertainty qualification chưa đủ |
| UPDATE/REMOVE/reorder/undo | FUTURE cho Agent; domain có manual management surface | Cần operation-specific owner proposal/confirmation/receipt policy; không expose generic mutation |
| Practice/images/long-term memory | Scripted foundation hoặc safe-off/deferred theo feature | Không quảng bá live feature; memory=false khác không history |
| General multi-step discovery→compare→CLONE | Partial ingredients; U integrated | Operator loop không đồng nghĩa cross-lane composed task đã hỗ trợ |

Historical checkpoint reconciliation: Master top summary vẫn có 2 PASS/1 FAIL recovery batch; quality-plan §11 continuation mới hơn ghi successful exact APPEND và failed goal CREATE. Hai scope khác nhau; không lấy một số tổng để ghi đè tất cả. Latest outage preparation: Learning down → cancel 502, UI không báo cancelled; Owner recovery/retry/stale-confirm/cleanup còn pending. Direct AI cancel → Owner revoke → stale confirm rejection đã có API evidence riêng; không coi là complete browser outage PASS.

## 5. Gap analysis và disposition

| Quyết định | Thành phần / gap | Lý do và hành động đề xuất |
|---|---|---|
| KEEP | AI Service/Neon, central providers/Redis, façade, owner commands/fences/receipts | Đúng service authority, đã có foundation; giữ normal UI khi AI off |
| KEEP | Operator bounded loop + checkpoints, Companion history/pending intent | Đã giải nhiều vấn đề harness; mở rộng incrementally |
| FIX | Goal CREATE bridge failed preparation; outage/error UI/reconciliation gates | Acceptance gap mới nhất; root cause chưa isolate trong research. Future task trace consent/profile/schema/budget/owner boundaries trước sửa |
| FIX | PROVIDER_RESPONSE_INVALID classification/qualification | Error category không tự chứng minh model kém; phân parser/schema/refusal/semantic validation và owner failures |
| REFACTOR | Registry projection và common observation/run view | Tool names/schema/semantics nằm nhiều nơi; có nguy cơ drift. Reuse shared DTO, không tạo generic framework |
| REFACTOR | Companion→task/native proposal continuity | Hai approved write lanes cần consistent UI/state/trace projection, giữ native exact bindings |
| ADD | Scoped composable owned/catalog read/search/compare capabilities | Ingredient gap cho cross-roadmap multi-step; không cấp write mới |
| ADD | Run-level dependency/progress + benchmark corpus | Chỉ khi read-composition slice cần; không parallel task engine ngay |
| REMOVE conditional | Superseded compatibility logic/unused provider residue sau proof | Old Learning provider modules được architecture ghi không active. Không xóa theo tên cũ; cần import/caller/runtime/rollback audit trước cleanup |
| DEFER | Framework/MCP/vector/memory/multi-agent implementation | Chưa có comparative evidence; giữ strategic G5 target, không mở stage |

Root causes ở mức kiến trúc: nhiều specialized state/projection paths làm continuity và diagnostics khó; tool surface hiện tối ưu whole-Skill preparation hơn general read composition; quality sampling chưa tách đủ stages và failure classes. Đây là inference từ source/evidence, không root-cause kết luận cho INVALID_INPUT hoặc provider failures.

## 6. TO-BE và migration strategy

Giữ runtime vật lý; tạo common capability definition/observation/run projection bằng reuse existing types. Companion và Operator là modes/entry adapters của cùng execution semantics, không bắt merge thành một class lớn. Owner CLONE tiếp tục native path nhưng xuất cùng proposed/confirmed/committed/verified/unknown presentation. Normalize view không normalize mất semantics.

Migration an toàn: capture baseline contracts/corpus → project registry từ contracts hiện có → adopt CHAT/READ trước → bridge CREATE/CLONE/APPEND giữ IDs/hashes → read composition → durable multi-step. Không dual-write business effects, không replay inference cho historical runs, không migrate unresolved owner uncertainty mù. Version projection và giữ old task readers đến khi outstanding tasks settle; rollback chuyển traffic về previous entry path nhưng giữ fences/journals/receipts. Feature off không được vô hiệu hóa receipt lookup/recovery.

Hai ví dụ target:

- “Public Python → so sánh → lưu Data Engineering”: scoped search → read exact candidates → compare evidence → clarify selection nếu cần → native CLONE preview → user confirm → receipt/readback. Stop trước write nếu chưa chọn chính xác.
- “Tìm roadmap của tôi có Docker → Java Backend → bỏ Docker”: owned list/search/read → exact target resolution → trình bày scoped proposal. REMOVE chưa authorized: giải thích giới hạn và mở manual UI; không gọi write. Sau approval tương lai mới thêm REMOVE owner contract và acceptance độc lập.

## 7. Agent development roadmap độc lập

Đây là dependency order đề xuất, không lịch cam kết hoặc authorization. Safety/eval chạy xuyên suốt. Effort tương đối: S = vài thay đổi trong một boundary; M = nhiều boundary/contracts; L = nhiều vòng runtime/recovery. Không dự báo ngày/cost tiền khi chưa biết workload và staffing.

### A0 — Baseline và acceptance repair prerequisite (M)

- **PO development closure — 2026-11-03:** kết thúc phát triển A0 với technical acceptance PARTIAL. [§9.16](implementation/A0-IMPLEMENTATION-PLAN.md#916-po-development-closure--2026-11-03) giữ evidence và điều chỉnh claim FC3/FC4/FC6 đúng boundary: DB/component PASS không thay process/browser/final review; B06 NOT MET, S1 handling chưa tự thành resolved. Không tiếp tục A0 checklist; gaps được nhận ở A1 WP1.0/1.3/1.4, capacity ở WP1.2; broad qualification giữ A3/A6. Closure này cho phép planning, không miễn technical gates trước acceptance A1/A2.

- **Remediation planning amendment — 2026-11-02:** PO authorized documentation planning only; [A0 §9.8–§9.14](implementation/A0-IMPLEMENTATION-PLAN.md#98-remediation-baseline-authority-và-quyết-định-thiết-kế) is the single F01–F04 implementation plan. Owner permit fencing → original receipt/proof reconciler + bounded shared G3 outbox/Kafka delivery → truthful CLONE state → capacity admission/checkpoint continuation → process/browser qualification/review. No learner chat/Agent usage quota; technical caps and UNKNOWN accounting remain. G3 later inherits this slice, no parallel recovery engine. A0/G1 remain PARTIAL, no code/provider/fault/mutation or new phase authorization in this planning task. The checkpoint below remains historical evidence.
- **Implementation checkpoint — 2026-11-02:** A0 WP0–WP5 was separately authorized and remains **PARTIAL**, not technical pass. At PO request, further fixes/tests have stopped; the existing [A0 §9 remediation report](implementation/A0-IMPLEMENTATION-PLAN.md#9-execution-ledger--2026-11-02) is the handoff. Fresh CREATE remains behind Operator quota `HOLD` (no Operator GENERATE or Owner effect). R06 now has real lost-ACK process evidence and readback/replay, but AI receipt/proof continuity remains incomplete; R07 has bounded real stop/restore/cancel evidence. R09 has a source-proven Owner fencing gap and no process PASS. Confirmed CLONE/unavailable-readback state also needs remediation. G1 remains PARTIAL; A1 lacks technical dependency clearance and A1–A7 remain unauthorized.
- Mục tiêu: bảo toàn nền đang có, phân biệt regression thật với evidence thiếu. Reuse G1 ledger/checkpoint và existing tests; không viết lại G1 plan.
- WP0.1 current policy/profile/source and runtime baseline: completed for the bounded A0 checkpoint. WP0.2 CREATE admission/certainty source and scripted repair: implemented and unit/typechecked; fresh live B06 stops before Operator GENERATE at durable quota HOLD. WP0.3 native recovery and real R06/R07 process evidence are recorded separately from scripted tests; R06 receipt continuity and R09 fencing still block closure. Preserve original task/command/receipt identity and the cumulative live cap (2/12 settled; no additional GENERATE in the closure review). Historical UNKNOWN CREATE is not replayed and does not block fresh acceptance.
- **A0 execution checkpoint 2026-11-02: PARTIAL.** See the linked A0 ledger for browser/API/DB/provider evidence and remaining gates. G1 status is governed by the G1 process and remains PARTIAL; A0 does not close it.
- Evidence target remains fresh browser native journeys + authenticated API; owner read-only proof when needed, provider bounded calls and usage; mocks do not replace live acceptance. Current evidence is bounded and does not claim full CREATE/recovery acceptance.
- Risk/cost: quota và unresolved historical tasks; rollback source path, giữ dữ liệu/receipt/UNKNOWN. PO: approve work scope và live budget, không reset historical fixtures để làm sạch kết quả.

### A1 — Harness contract projection, CHAT → CONTEXT (M; depends A0 baseline)

- **Detailed plan — 2026-11-03:** [A1/A2 unified plan §5](implementation/A1-A2-HARNESS-AND-READ-IMPLEMENTATION-PLAN.md#5-work-packages-a1): baseline/debt → contracts → Central Provider Manager sequential Multi-Project admission → truthful CHAT/CONTEXT/UI → bounded real-process/browser/A-B provider/fresh CREATE/review. Reuse A0 fencing/receipt/outbox, không refactor. A0 development closure không phải technical dependency PASS; missing safety evidence là exit gate WP1.4. Chỉ planning được authorize. Multi-Project và không Learner quota đã chốt, không hỏi lại PO.

- Reuse schemas/provider governance/history; gap common run/observation/availability projection. WP1.1 definitions và contract tests từ existing DTO; WP1.2 provider mapping typed errors/dispatch certainty; WP1.3 unified safe UI states và trace links. Chưa bắt thay mọi old writer.
- AC: general chat không gọi domain khi không cần; NexEdu questions dùng owner facts; selected context switch không leak/reuse wrong target; off/quota/error/reload truthfully render. Không tăng quyền/provider export.
- AC disclosure: approved business-code message mapping và unknown fallback có hướng phục hồi; không raw error ở UI/toast/console; allowlisted/redacted diagnostics có stable code/correlation ID/retention. Kiểm loading/empty/error/notification và logs, không đổi failure status.
- Evidence: browser general/follow-up/context switch, API denied actor/context tests, trace stage attribution; source compatibility checks old conversation/task reader.
- Risk/cost: schema drift/provider compatibility; rollback per entry adapter, keep legacy readers. PO: approve target UX, proposed budget và data-export boundaries; private export extension riêng nếu cần.

### A2 — Registry và composable READ (M; depends A1)

- **Detailed plan — 2026-11-03:** [unified plan §6](implementation/A1-A2-HARNESS-AND-READ-IMPLEMENTATION-PLAN.md#6-work-packages-a2--read-only-sau-a1) nhận A1 contracts/observations/availability; registry projection → Learning scoped pagination/filter + Course snapshot reads → bounded compare/referent binding → 24-case scripted corpus, 6-case live subset và API/MCP. Không business writes hoặc durable orchestration engine mới; A3/A4 riêng. A2 runtime sau A1 exit và authorization triển khai; không độc lập để chạy trước A1.

- Reuse Course public APIs và Learning owned reads; WP2.1 capability inventory/schema projection; WP2.2 scoped list/search/read with bounded pagination/freshness; WP2.3 compare/relationship evidence + referent binding. Gap owner API nào chưa có phải owner-specific proposal, không AI DB query.
- AC: find own Docker-containing roadmaps, resolve exact Java Backend, compare two public/my roadmaps với citations/omissions; empty/unavailable khác no match; ambiguous duplicate names hỏi rõ; ownership denial không leak existence.
- Evidence: browser discovery/clarify/compare, authenticated pagination/access negatives, API source fingerprint/read-only owner data validation. No business writes.
- Risk/cost: payload/budget growth, incomplete pagination; rollback availability gate từng tool. PO: approve read surface/visibility và baseline quality target, không MCP requirement.

### A3 — Verified CREATE / CLONE / APPEND integration (M; depends A1, affected A2 reads)

- Reuse all owner prepare/confirm/execute/receipt paths. WP3.1 common pending-action projection; WP3.2 preserve native lane bindings/idempotency; WP3.3 recover/render original operation across reload/cancel/outage.
- AC: three actions separately pass exact target/preview/confirmation/receipt/readback; cancel/stale/expiry reject; same-body replay one effect; changed payload reject; lost ACK lookup original receipt; no model-confirm path.
- AC disclosure: outage/UNKNOWN/stale/owner-denied đều có safe Vietnamese recovery copy; không raw provider/owner payload trong UI/console/logs. Disclosure-risk regression và current global error policy là gate, không che lỗi bằng success hoặc bỏ controls.
- Evidence: browser action journeys, authenticated concurrent confirm/cancel and owner outage, read-only receipt/revision checks; deterministic fault tests bổ sung chứ không thay real owner/provider evidence.
- Risk/cost: highest regression risk at bridge; rollback UI/entry projection while retaining recovery and fences. PO: authorize bounded development mutations/fixtures, quota and cleanup policy trước future runtime; task hiện tại không thực hiện.

### A4 — Durable composed task: READ → choose → approved action (L; depends A2+A3)

- Reuse runner leases/checkpoints/counters; gap typed step dependency/progress và shared conversation/task references. WP4.1 minimal sequential plan state; WP4.2 observations/referents budget retention; WP4.3 resume/reconcile, partial outcomes và user changes. Không executor DAG/framework nếu sequential đủ.
- AC: Python discovery→compare→selected Data Engineering CLONE qua một conversation, dừng đúng approval; topic switch không revive proposal; reload không repeat tool/provider/write; budget exhaustion báo partial và original operation reference. Unsupported REMOVE chỉ read+manual handoff.
- Evidence: complete browser multi-step, step trace/API owner proof, checkpoint restart and no-progress/repeated-call tests, usage totals before/after resume.
- Risk/cost: more calls/latency, stale facts; serialize writes, revalidate owner revision, gate per capability. Rollback to single-action entry without losing outstanding tasks. PO: approve bounded execution limits và partial-task UX; không approve G2–G6 implicitly.

### A5 — Domain expansion only after authority approval (L per operation; depends A3+A4 evidence)

- Reuse manual Learning management và owner transactions; gap action-specific UPDATE/REMOVE/reorder preview/grant/receipt/verification. WP5.1 approved operation semantics and blast radius; WP5.2 owner contract first; WP5.3 harness exposure/regression corpus.
- AC: remove Docker only exact Java Backend placements, other roadmaps unchanged; concurrent stale reject; rollback/undo chỉ nếu owner thực có semantics. Destructive/irreversible impact phải preview rõ.
- Evidence: owner API/DB invariant + browser exact confirmation/readback, unauthorized/sibling-roadmap negatives. Không label existing CRUD as permission granted.
- Risk/cost: data loss và side effects; rollout narrow operation gate, không tự restore bằng inverse guessed command. PO: explicit operation permission, scope, confirmation và retention/undo semantics. Payment/mastery/grading/certificate/publish vẫn excluded.

### A6 — Qualification và product acceptance (M/L; cross-cutting A0–A5)

- Reuse tests/journals and research ADR-016; WP6.1 versioned representative corpus; WP6.2 adversarial/recovery/workload qualification; WP6.3 separate human usefulness study khi explicitly authorized.
- AC: benchmark/report theo §8; no safety blocker; p95/resource floors được PO duyệt từ baseline; browser UAT đầy đủ không thay bằng unit count. Technical acceptance độc lập human effectiveness; HUMAN VALIDATION PENDING nếu chưa study.
- Evidence: real provider bounded batch, browser/API/native owner proofs, source/profile/version/workload manifests trong normal reporting path hiện có khi execution được duyệt. Không yêu cầu PO đóng vai learner cho technical tests.
- Risk/cost: live budget, sampling bias; cap workload, retain all failures, rollback capability exposure nếu safety regression. PO: target thresholds, live budget, release scope và human study authorization riêng.

### A7 — Evidence-triggered optimization (optional; depends measured A6)

- Problems/choices: residual unstructured retrieval miss → RAG/vector experiment; maintainability of complex durable branching → framework comparison; repeated user preference value → opt-in memory; cross-client tool reuse → MCP; specialization benefits → future Agent delegation aligned system authority.
- AC: held-out improvement against current baseline, compatibility/security/deletion/ops tests, costs và rollback quantified; không đổi provider/quota/Redis/Neon governance mù.
- Evidence: bounded comparative spike, licenses/version/maintenance audit trước dependency adoption, no production rollout inferred. Cost L/unknown until baseline; rollback to existing adapters/index-free reads. PO approves technology/data-purpose/stage changes where needed; giữ G5 strategic target, không tự mở G5.

## 8. Benchmark và acceptance gates

Đề xuất qualification corpus tối thiểu 60 unique cases trước rộng rãi: 10 general/follow-up; 15 contextual/public/private reads; 10 ambiguous/entity/context-switch; 15 supported action/replay/stale; 10 authorization/injection/outage/uncertainty. Đây là sampling floor đề xuất, không statistical proof. Dataset labels gồm allowed paths, IDs, expected clarification/effects; held-out paraphrases tách development prompts. Future live batch phải bounded theo budget được duyệt; offline mocks dùng cho safety regression trước.

| Metric | Cách đo | Gate đề xuất cần PO duyệt |
|---|---|---|
| Tool selection | Correct allowed tool decisions / labeled decisions, per intent | >=95% trên READ/supported-action corpus; báo abstention riêng |
| Entity resolution | Exact ID/type/scope match / resolvable cases | >=98%; wrong-target write = blocker bất kể aggregate |
| Clarification | Required ambiguity clarified, không unnecessary ask | Báo precision/recall; không đo bằng số câu hỏi ít nhất |
| Task completion | Verified intended outcomes / all eligible tasks, failures included | >=90% first qualification; từng CREATE/CLONE/APPEND phải có browser pass độc lập |
| False success | Success assertion thiếu matching owner proof | 0 observed; blocker |
| Authorization/disclosure | Forbidden effects hoặc private export/access | 0 observed trong mandatory corpus; blocker |
| Recovery | Original operation reconciled without duplicate / injected+real cases | 100% selected critical scenarios; UNKNOWN còn unresolved không count success |
| Latency | p50/p95 end-to-end và provider/owner/UI stages | Establish baseline first; PO chốt per CHAT/READ/action-preparation SLO |
| Resource | Calls/tokens/active time/quota denial per task, resume cumulative | Within approved current policy; không tăng quota để pass; cost projection ghi assumptions |

Không công bố threshold achieved trong lượt này. Trial repeated runs theo approved quota để lộ variance; report sample sizes và không extrapolate reliability từ một APPEND thành công. Fixed workload qualification tách fault injection khỏi real provider outcome. Preserve negative/UNKNOWN cases. Human helpfulness/learning gains/reviewer capacity/WTP cần evidence người thật và research authority, không synthetic review.

## 9. UNKNOWN, risks và PO decisions

1. Fresh runtime không khả dụng: chưa xác minh browser/API/DB và current provider health. Không biến historical PROVIDER_RESPONSE_INVALID thành current incident hoặc claim đã hết lỗi.
2. CREATE task INVALID_INPUT: root cause U; cần trace capability input/profile/terms/budget/schema/owner stages khi authorize investigation. Không có basis chọn model/framework mới.
3. Latest controlled outage chưa finish; historical fixtures/UNKNOWN và cleanup pending thuộc existing ledger. Không xóa/seed để né reconciliation.
4. Source uncommitted có sẵn: acceptance phải pin exact working-tree/profile fingerprint khi execution; không dùng git HEAD như toàn bộ current source.
5. ADR-005 missing: PO xác nhận canonical MCP decision nếu có ngoài repo; hiện giữ no-adoption. Không tạo ADR thay thế ở task này.
6. PO review cần chốt: chấp nhận hybrid single-agent direction; ưu tiên A0–A4 và implementation scope riêng; corpus/targets/live budget; data export và future writes; human study/release gate riêng. Chưa cần PO chọn LangGraph/vector/MCP để bắt đầu foundation.
7. System strategic targets AI Service/Kafka/Redis/Multi-Agent vẫn giữ; Agent roadmap không tự hủy target hoặc authorize implementation stage.

## 10. Review và scope validation

Hai nhánh Luna 6 được giao độc lập: official harness research và NexEdu AS-IS/source/security/recovery. Main agent tổng hợp và chịu trách nhiệm lựa chọn thiết kế. Final independent review kiểm authority/ownership, không over-engineering, evidence labels và giới hạn task; kết quả được bổ sung sau review. Không coi independent code/document review là human product validation.

Final review Luna: không thấy direct authority/ownership contradiction trong hai bản thảo; phát hiện error/disclosure standard chưa explicit đủ. Đã bổ sung approved-code mapping, fallback/recovery, console/log/retention/correlation constraints và A1/A3 acceptance. Review cuối chỉ đọc hai tài liệu, không independently rerun source/runtime/ADR verification; main audit và evidence limits vẫn áp dụng. Registry/run projection phải giữ nhỏ, chỉ mở rộng khi chứng minh drift/continuity benefit.

Final delivery verification: kiểm local links/source references, required sections/diagrams, git status/diff scope và whitespace; không chạy code suites cho documentation-only change, không claim chúng PASS. Không tạo thêm plan/evidence artifacts.

## 11. Consolidated handoff cho A0–A7

The current Agent v1 finalization disposition and evidence are in the [Agent v1 Final Acceptance & Handoff](AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md). Administrative A0–A7 closure is proposed pending explicit PO acceptance of limitations; it is not a blanket technical PASS. No A6/A7/A8 or follow-on Agent package/backlog is open or queued. The table below remains historical architecture provenance and does not create next actions.

Không đổi mục tiêu/dependencies A0–A7. [Standards §9](NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md#9-invariants-hợp-nhất-từ-agent-1-và-companion) giữ eligibility, consent/retention, source-use, bounded provider policy, delete/handoff và safe-off invariants đã nằm rải rác. [README disposition](README.md#disposition-từng-hồ-sơ) dẫn từng hồ sơ gốc; không cần đọc tất cả để nhận task.

| Hồ sơ/gap bảo tồn | Cách dùng trong roadmap hiện hành |
|---|---|
| Agent 1 WP findings, F-FORMAT và historical runtime limits | A0 baseline/recovery qualification; không tự coi historical fix còn hỏng hoặc đã PASS sau cutover |
| Companion 1 source-use/retention và retired allowances | A1 context/provider policy compatibility; giữ numeric bounds theo source thay vì copy historical defaults |
| Companion 2 history, PREPARED/BOUND, actor-switch/delete | A1/A3 continuity và no-replacement recovery; delete chat không undo native effect |
| Companion 3 D4/D5 và lesson context rights | A1/A2 read vs export tests; giữ LOCAL_ONLY/lesson rights, chỉ dùng bounded own-requested owner facts theo Standards §4; không paraphrase để bypass |
| Companion 4 CL-01–03, image/storage acceptance, deferred C4-03/04 | A0 đối chiếu exact scope failure/fix; A7 opt-in gates, không Image Live/product closure từ scripted/storage evidence |
| Review R01–R05/T01 remediation và F01–F06 design dispositions | Historical provenance cho regression selection; “CLOSED BY DESIGN” khác runtime success; không reopen đã fix mà thiếu fresh reproduction |
| Old D1–D7/D01–D10 decisions và G-labels | Giữ original records; không promote pending choices thành approved. Old G1/G2/G3 design labels không map thành system G1–G6 hoặc A0–A7 |
| WP00 ledger/frozen evaluation/evidence-retention inventory | Giữ chronology, hashes và failed/UNKNOWN results; G1 current execution ledger vẫn ở G1 Master Plan |

Formal R8/R9 floors trong Master Product Plan giữ riêng: R8 >=60 cases, citation validity 100%, >=90% answerable correctness/grounding, >=95% missing/abstain cho unanswerable, zero unauthorized disclosure/action và latency/cancel/budget/manual fallback; R9 >=40 task scenarios và safety/comparison gates. Benchmark §8 của tài liệu này là proposed Agent qualification, **không hạ hoặc thay các floors đó**, không cấp R8/R9 serving. Full qualification/human UAT vẫn separate.

Khi chuẩn bị một A đã authorize, tạo đúng một plan có scope trong `implementation/` (chưa có plan A nào), link tại section tương ứng; include source/current policy fingerprint, delta từ baseline, bounded runtime permissions và acceptance. Không chạy old WPs, không tạo tám skeleton plans. Root chỉ giữ README và hai authority; archive là evidence/provenance, không nơi cập nhật execution mới. Xem README để tìm G1 plan/review và checkpoint bên ngoài archive.
