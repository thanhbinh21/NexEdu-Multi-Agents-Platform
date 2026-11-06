# Agent Core v1 — Final Reliability & Functional Remediation Implementation Plan

> **Execution result — 2026-11-06:** W1–W4 focused regression PASS; W5 single Development campaign **TECHNICAL PASS** (READ → Compare → Select → Preview → Confirm → native CLONE → Owner receipt/readback, idempotent replay verified; 6 GENERATE / 6 COUNT_TOKENS of 12/16, 0 UNKNOWN). Defect found and fixed beyond the original F01–F09 register: multi-target search matcher false negative (combined query, root cause in public/owned roadmap search), inline passage `refId` echo in narrative, and composition progress stuck at "Chờ bạn xác nhận" after receipt. Details, IDs, screenshots and limits: [Final Handoff § Final E2E campaign](../AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md#final-e2e-campaign-2026-11-06). Not verified live: provider 503 recovery, Routing v1 3.8/3.6 (SAFE-OFF). Security/production/human validation unchanged (PENDING).

> **Execution authorization — 2026-11-06:** PO authorized W1–W5 and carry-overs, focused regression, one Development campaign (maximum 12 physically dispatched GENERATE / 16 COUNT_TOKENS total, including UNKNOWN), Browser MCP screenshots, independent Luna 6 Extra High review and this plan/Final Handoff update. This supersedes planning-only restrictions below for this execution. Preserve historical verdicts, exact-target/confirmation/receipt contracts and UNKNOWN no-redispatch. No new stage, commit/push/deploy. Execution in progress; no fresh functional PASS claimed.

> **For agentic workers:** khi được PO authorize implementation riêng, dùng `executing-plans` hoặc `subagent-driven-development` theo phương thức PO chọn; thực hiện từng work package và review trước integration. Hiện tại **RESEARCH & PLANNING ONLY — PROPOSED / NOT IMPLEMENTATION AUTHORIZED**.

**Ngày:** 2026-11-05. **Goal:** khép các lỗi trực tiếp cản Agent v1 hoàn thành một hành trình tiếng Việt từ CHAT/READ đến CLONE có receipt/readback, bằng một workstream cuối trên kiến trúc hiện có.

**Architecture:** giữ AI Service làm owner conversation/harness/provider journal; Course làm owner catalog; Learning làm owner proposal/confirmation/mutation/fence/receipt. Sửa target binding, phase projection, checkpoint và delivery/recovery trong các module hiện có; không thay bằng framework hoặc engine khác.

**Tech stack:** NestJS/TypeScript, Zod, Prisma/PostgreSQL theo từng owner, Redis admission/accounting, Gemini REST `v1beta/models/...:countTokens` và `:generateContent`, Next.js BFF/Kong, Vitest và Playwright hiện hữu. Không thêm dependency theo mặc định.

**Spec/authority:** yêu cầu PO trong task này; [Master Product Plan](../../roadmap/MASTER-PRODUCT-PLAN.md); [Architecture Standards, đặc biệt §10](../NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md#10-quyết-định-po-multi-project-capacity--2026-11-03); [Final Handoff](../AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md). Plan này là **một Final Reliability & Functional Remediation Workstream**, không A8/A9 hoặc một product roadmap mới.

## 1. Phạm vi, phương pháp và quyết định thiết kế

- Lượt hiện tại chỉ đọc source/config khai báo, tài liệu và public official documentation; chỉ ghi plan này và link trong Handoff. Không đọc DB, chạy runtime/test/build, gọi Gemini API, đổi ENV/credential/quota, migration, commit/push/deploy.
- Audit tại HEAD `bb618a86ab193a29f4cad6fe4c139223c7384528`, **có dirty source/docs từ trước task**. HEAD không đại diện toàn bộ behavior. Các sửa checkpoint, declaration và provider projection đã có được tính là baseline, không giao làm lại.
- Nguồn **S** = source đọc tĩnh; **H** = historical evidence có trong Handoff/A0–A5; **O** = tài liệu chính thức; **I** = nhận định/thiết kế kỹ thuật; **U** = chưa xác minh. S/H không được nâng thành fresh runtime PASS. Mỗi nguyên nhân dưới đây chỉ có phạm vi chứng minh tương ứng.
- Dùng [A0 ledger](A0-IMPLEMENTATION-PLAN.md#916-po-development-closure--2026-11-03), [A1/A2 ledger](A1-A2-HARNESS-AND-READ-IMPLEMENTATION-PLAN.md#68-a2-implementation-ledger--po-authorization-2026-11-04), [A3–A5 ledger](A3-A5-UNIFIED-AGENT-IMPLEMENTATION-PLAN.md#13-a3-execution-ledger--2026-11-04) và [model research](../research/LLM-MODEL-QUALITY-EVALUATION.md) làm provenance. Không viết lại verdict hoặc checklist lịch sử.
- PO đã chốt A/B tương đương, cùng phục vụ capacity và Advanced **3.8 Main → 3.6 Secondary**; Lightweight **3.5 → 3.1** vẫn là nhóm riêng theo policy đã có. Không biến A thành Chat/B thành Tool, không learner daily chat/Agent quota, không đổi nhóm âm thầm khi Advanced thiếu capacity.
- Giữ authorization, export policy, consent/profile binding, exact target/revision/hash, confirmation, owner fence, idempotency, uncertainty và retention. Không “sửa” observed-ref validation để model tự đoán ID.
- Không MCP, RAG/vector, multi-agent runtime, long-term memory, thêm tool nghiệp vụ hay redesign. Giữ capability A5 đã accepted đúng phạm vi; chỉ regression khi file chung bị ảnh hưởng.

**Quyết định của Main (đề xuất, chưa phải PO implementation approval):** ưu tiên sửa contract và state của harness hiện tại. Không chọn viết lại bằng native chat/session/tool-loop SDK ở đợt cuối: chưa có evidence lợi ích đủ bù rủi ro chuyển journal/consent/recovery. Không chọn prompt-only: không giải quyết target relevance, DTO/rendering và checkpoint lifecycle. Có thể sửa prompt như phần của contract đã được server enforce.

## 2. Architecture gap assessment

### 2.1 Đường chạy và ranh giới trách nhiệm

| Boundary | Owner và source hiện tại | Điều phải bảo đảm sau remediation |
|---|---|---|
| UI → BFF → Kong | `apps/web-client/src/components/roadmap/personal/operator/learning-companion-panel.tsx`; `src/lib/server/learning-companion-bff.ts`; `kong.yml` | UI gửi intent/context/selection; không biến model answer hoặc local storage thành quyền ghi; 202 admission khác kết quả hoàn thành |
| Kong → Learning façade → AI | `services/learning-service/src/agent-facade/{agent-facade.controller,ai-client}.ts` | trusted actor/scopes/trace và ApiResponse; timeout ở HTTP admission/status khác deadline inference của worker |
| Model quyết định | `services/ai-service/src/learning-companion/providers/ai-companion.provider.ts`; `infrastructure/llm/provider-registry.ts` | model trả một decision hợp lệ; function-call arguments chỉ là yêu cầu, không phải observation hoặc proof đã thực thi |
| Schema/dispatch | `services/ai-service/src/agent-core/tools/{capability-definitions,operator-provider-protocol}.ts`; `learning-companion/companion.service.ts` | phase allowlist + args schema + requested target + observed refs + actor/export/freshness/budget đều hợp lệ trước dispatch |
| READ execution | `integrations/course/course-public.client.ts`; `integrations/learning/remote-owner.client.ts`; `learning-companion/{course-roadmap.source,remote-companion-context}.ts` | owner trả typed page/provenance; exact request/response entity binding; persist validated observation trước provider phase kế |
| Checkpoint/context | `learning-companion/{companion.service,companion-read-continuity,companion-read-journal,companion-composition}.ts`; AI Prisma JSON hiện có | durable observations không phụ thuộc provider answer; phân biệt phase cursor, requested refs, selected action source và source freshness |
| Provider lifecycle | `capabilities/ai-capability.service.ts`; `infrastructure/llm/{provider-registry,gemini-quota.store,gemini-transport}.ts` | request/project/model pin trước dispatch, đúng COUNT/GENERATE accounting, uncertainty không retry/fallback, diagnostics riêng theo origin |
| PREPARE → confirm → effect | `learning-operator/{operator-task.service,operator-runner.service,remote-operator-write.boundary}.ts`; Learning `agent-owner/agent-owner.service.ts`, `roadmap/personal-roadmap.service.ts` | preview từ owner, exact explicit confirmation, một original command/effect; receipt/readback mới xác minh thành công |
| Result → UI/reload | `packages/types/src/{learning-companion,ai-harness,ai-service}.ts`; BFF và panel/state hiện có | show facts/candidates đúng dù thiếu composition; UNKNOWN không thành answer/success; reload chỉ lookup, không POST tự động |

Paths của AI trong bảng tính từ `services/ai-service/src/` khi không ghi đầy đủ; dùng [module map](../../../services/ai-service/README.md) cho đường cũ trong ledger. Client không đọc DB AI/Learning/Course; service không đọc DB owner khác.

### 2.2 Điều đã có và gap còn lại

- **Đã có (S/H):** registry khai báo/validate dùng chung, bounded READ loop, strict owner provenance, phase request journal, Redis project RR, durable checkpoint, composition/exact selection và native CLONE. Không phải tình huống “Agent chưa có Tool”.
- **Đã sửa trong dirty baseline (S/H):** initial `read_roadmaps` chỉ một search call; hướng dẫn omit `kind` khi tìm broad/mixed types; checkpoint giữ cho UNKNOWN và FAILED/PROVIDER_RESPONSE_INVALID. Những repair này chưa chứng minh hành trình A4 thành công.
- **Gap trọng tâm:** observed ID hợp lệ chưa đồng nghĩa đúng ID được hỏi; closure READ có thể trả GENERAL/STOP dù có data; dữ liệu search không được render độc lập; một số failure path vẫn xóa checkpoint; routing source có nhưng runtime lịch sử đi legacy/default; diagnostics chưa phân đủ network/service origins.
- **H mới nhất:** search Python có bảy candidates gồm đúng Python/Data Engineer; REFINE đọc AI/ML Engineer và Data Analyst; SYNTHESIZE STOP. Follow-up đọc đúng hai nguồn thành công rồi REFINE GENERATE 503/UNKNOWN. Đây là hai failure classes khác nhau; không quy cả hai cho model yếu hoặc quota.

## 3. Root-cause register và phương án khắc phục

Mỗi mục ghi đủ symptom, confidence, owner, giải pháp chính, thay thế, regression và acceptance. `FIX` nghĩa cần thực hiện khi được authorize, không phải đã sửa ở lượt research.

### F01 — Chọn đúng observed ID nhưng sai yêu cầu

**Triệu chứng/phạm vi:** tìm được Python và Kỹ sư Dữ liệu nhưng detail reads chọn hai roadmap khác; compare/source selection không đạt. **H xác nhận** trong Handoff “Post-repair live READ”; **S xác nhận** `companion.service.ts:1833` (`readCallFitsBudget`) kiểm observed refs và giới hạn hai detail targets, nhưng không tự ràng buộc named targets của câu hỏi mới vào `selectedRefs` trong initial lookup. Đây là relevance gap, không phải lý do bỏ quyền/observed-ref checks. Vì sao model xếp hạng sai vẫn **I**, chưa có reasoning trace đáng tin để kết luận.

**Chính:** resolve một tập `requestedRefs` sau search, khác `selectedRefs` của thao tác ghi. Tái dùng exact title/alias/ordinal matching và ambiguity policy của continuity; exact source chỉ được bind từ owner-returned displayed set + fingerprint. Hai tên rõ và duy nhất → restrict detail targets đúng cặp; nhiều kết quả/trùng tên/missing source → hỏi lại, không lấy hai kết quả đầu. `REFINE` declaration enum chỉ chứa requested-and-observed IDs và service enforce cùng tập. Alias tiếng Anh/Việt chỉ dùng alias có provenance catalog, không bảng synonym suy đoán quyền. Không hardcode Python/Data Engineer trong production.

**Thay thế:** nếu automatic binding còn mơ hồ, hiển thị danh sách read-only và yêu cầu người học chọn đúng cặp trước detail/compare. Không đổi source hoặc hạ acceptance để lấy PASS. **Dependency/risk:** W1, continuity/contract; nhầm `requestedRefs` với confirmation source sẽ tạo write authority giả. **AC:** fixture có đúng hai nguồn nằm ở vị trí bất kỳ trong bảy candidates; model đề nghị nguồn khác bị chặn trước tool dispatch, kết quả yêu cầu được đọc hoặc UI hỏi rõ; zero wrong-target Owner write.

### F02 — Declaration/decoder/executor drift hoặc hợp lệ với provider nhưng không đúng protocol

**Triệu chứng:** model yêu cầu tool nhưng bị reject/không execute; schema mismatch, args flatten/unflatten hoặc allowed tool khác phase. **H:** đã từng initial batch hai searches trái one-stream invariant; đã sửa `maxItems:1`. **S:** `capability-definitions.ts` là registry chung; `provider-registry.ts:247` project lại theo allowed tools mỗi READ request; SYNTHESIZE cố ý không có READ tools, vẫn phải có answer/clarify/stop controls. Không có bằng chứng mọi declaration “biến mất”. `operator-provider-protocol.ts:166` yêu cầu đúng một candidate/one part/function call và STOP; valid response có thêm thought part có thể bị reject (**S limitation, U tần suất runtime**).

**Chính:** một phase contract test từ executor schema → provider declaration → actual serialized COUNT/GENERATE body → decoder → dispatch. Preserve initial one search, dynamic REFINE tối đa hai calls, one stream, total bounds; declaration trình bày đúng phần server cho phép. Parse semantic parts: đúng một actionable call được allowlist; có thể chấp nhận provider-defined thought metadata/parts theo API đã chọn, không lấy text làm tool, không tự execute first call khi có nhiều calls. Schema projection chỉ bỏ keyword provider không hỗ trợ, server Zod strict không đổi. Typed diagnostics tách envelope/args/semantic/observed-ref/export/freshness failures.

**Thay thế:** giữ subset protocol hẹp đã qualified và safe-off model/protocol pair không tương thích, báo chính xác row; không chuyển sang JSON regex hoặc nới security. Nếu sau audit cần native functionResponse, phải preserve exact call ID/name/parts/signatures; không retrofit đồng thời khi stateless decision envelope đủ dùng. **Dependency/risk:** W1/W2, shared Operator/Companion consumers; silently dropping calls/thought signatures sai. **AC:** declaration tới wire không mất controls/results; one wrapper call round-trip đúng; extra thought metadata không làm mất actionable decision; unknown/multiple action/malformed args fail safely, không dispatch.

### F03 — Tool observations có nhưng phase sau không dùng/không trả grounded result

**Triệu chứng:** thành công search/detail nhưng STOP/GENERAL hoặc comparison không trả đúng facts. **S:** `provider-registry.ts:249` cố ý thay `page.data` bằng `dataOmitted:true`; facts đi qua `generation.passages`, `readView`, refs. Không phải bằng chứng mất dữ liệu trong DB. `companion.service.ts:1738–1764` cho CLARIFY/STOP kết thúc COMPLETED/GENERAL; `finishReadAnswer:2012` validate model answer rồi tạo lại deterministic fact/compare blocks. Do đó không được chẩn đoán mọi câu trả lời cuối là nguyên văn model hoặc claim deterministic blocks là model-grounded quality PASS.

**Chính:** phase packet dùng chung có requested refs, current displayed set, bounded facts cho đúng hai targets, call IDs/status/fingerprints, omissions/complete/nextCursor và citation refs. Giữ metadata projection gọn, chỉ thêm facts đã bị thiếu thực sự; không gửi toàn payload/history. Khi có đủ valid evidence cho đúng yêu cầu, model không được kết thúc bằng một GENERAL answer được tính là thành công READ. STOP/CLARIFY vẫn được phép khi thiếu/ambiguous/denied, nhưng response phải phản ánh trạng thái incomplete và giữ observations. `finishReadAnswer` dùng deterministic factual comparison theo canonical Item ID làm nền; narrative từ model chỉ được giữ nếu refs/target coverage hợp lệ, gắn nhãn kiến thức chung riêng và không bịa nguồn. Đánh giá nội dung model riêng với facts service dựng.

**Thay thế:** nếu model synthesis sai sau response đã settled, render factual source cards/compare rows từ observations với nhãn dữ liệu đã đọc; không giả là câu trả lời AI hoàn tất. Không thêm inference repair loop ngoài budget; malformed/unsupported narrative giữ failure/incomplete truthfully. Provider UNKNOWN không được dùng deterministic fallback để đổi turn thành success. **Dependency/risk:** W1/W4, disclosure và passage budget. **AC:** đúng hai requested sources, ít nhất scope và các mục/thứ tự có bằng chứng, citations mở đúng nguồn; partial page không bị diễn giải là toàn roadmap; GENERAL không đáp ứng grounded gate.

**Pagination gap xác nhận (S):** `companion.service.ts:1683–1697` thay `readView.candidates` bằng rows của trang mới, trong khi provider projection bỏ observation rows. Refs trang trước còn trong `displayedRefs` nhưng mất titles trên wire. W1 giữ bounded candidate ledger dedupe theo kind+ID, query/snapshot fingerprint, retain requested/selected entries và thứ tự hiển thị ổn định; cursor chỉ tiếp nối cùng query. Không concatenate vô hạn: vượt existing DTO/size bound thì giữ current page + pinned requested candidates, đánh dấu omission và yêu cầu narrow search, không đổi ordinal âm thầm. Regression phải chọn nguồn ở page1 sau page2 và stale cursor không làm lẫn datasets.

### F04 — Kết quả READ mất khi terminal failure hoặc qua continuity/reload

**Triệu chứng:** historical UNKNOWN mất checkpoint; các lượt mới giữ backend state nhưng client không thấy; retry có nguy cơ đọc lại hoặc sinh tác động mới. **H:** historical data đã xóa không recover được; repair chỉ bảo toàn dữ liệu tương lai. **S:** `finish():5130` giữ checkpoint cho UNKNOWN hoặc FAILED/PROVIDER_RESPONSE_INVALID; SOURCE_UNAVAILABLE/budget/cancel/other failure không thuộc nhánh này. `processTurn():4578` chỉ chọn prior completed/non-null input/result; UNKNOWN payload không tự thành history. Đây phần lớn là safety có chủ đích, không permission để replay.

**Chính:** persist validated read-state sau từng tool và sau evidence preparation, có `requestedRefs`, phase/counters và source identity; terminalization giữ bounded schema-valid checkpoint cho recoverable failures khi còn TTL, không chỉ một error string. Cancel/delete/expiry vẫn thực hiện payload policy; cancellation không resurrect. Provider request IDs và mutation recovery locators phải giữ theo journal/fence policy, không dùng payload retention ngoại lệ để giữ toàn chat. Completed-turn continuity tái resolve actor/conversation/context/fingerprint; không đưa arbitrary failed/UNKNOWN input vào prompt. Reload tái dựng từ server state, không từ client hints.

**Hai path bổ sung xác nhận tĩnh:** checkpoint save sau evidence preparation (`companion.service.ts:1731`) không truyền `selectedRefs` trong khi save sau từng tool có truyền; `saveReadCheckpoint:1872` replace state và project missing refs thành `[]`, nên failure sau đó có thể còn facts nhưng mất selection metadata. Stale-worker cleanup quanh4090 cũng clear `result` khi terminalizing sent/unknown work. W1/W3 phải giữ cùng target/selection/phase packet ở mọi save và cleanup hợp lệ, kiểm cả hai bằng focused regression; không claim hai lỗi này đã được runtime tái hiện.

**Thay thế:** khi payload hết hạn hoặc historical data không còn, giữ trạng thái/effect uncertainty và locators tối thiểu, giải thích không thể khôi phục phần nội dung; người học xem nguồn/manual flow độc lập sau khi bảo đảm không thay thế operation UNKNOWN. **Dependency/risk:** W1/W3/W4, retention/privacy và old JSON readers. **AC:** tool OK → provider timeout/schema failure/worker loss vẫn giữ kết quả và counters trong TTL; expiry/delete xóa payload; source stale/actor change chặn reuse; không retry provider UNKNOWN hoặc Owner mutation.

### F05 — Model routing đúng source nhưng không phải effective path

**Triệu chứng:** nhiều request vẫn 3.5, phase luân phiên A/B, không có routing snapshot. **H:** `agentRoutingEnabled` false/unset, eligibility thiếu trong bounded run. **S:** `ai-policy.ts:7–29` có hai nhóm, thinking profile và legacy defaults; active `providerProfile.model` vẫn 3.5. `ai-companion.provider.ts` chỉ derive routing khi effective profile enable. Việc DECIDE A, REFINE B là hai request khác nhau, không chứng minh request pin bị vi phạm.

**Chính:** W2 chốt effective policy cho từng phase/capability; composition/compare/multi-source reasoning đi Advanced 3.8→3.6, simple general chat đi Lightweight 3.5→3.1. Infer complexity từ task state/known requirements, không thêm classifier call chỉ để routing. Tái sử dụng routing algorithm/snapshot đã có; không rewrite candidate selection khi chưa thấy defect. Persist routing requirements/group/profile/terms/approval/model/project/bucket và reason trước dispatch, giữ đến settlement. A/B dùng cùng capability matrix/model config/version và per-model independent buckets theo PO; pre-pin ưu tiên Main ở cả A/B trước Secondary. Missing eligibility của một pair không disable model khác; không silently fallback từ Advanced về Lightweight.

**Thay thế:** pair unavailable/unqualified giữ off; new-work admission có safe wait/manual path. Nếu cả 3.8/3.6 chưa vận hành được, PO có thể chọn explicit temporary profile amendment dùng model đã qualified cho boundary cụ thể; không tuyên bố đã đạt policy 3.8/3.6 và không âm thầm dùng 3.5. **Dependency/risk:** qualification/terms/config giá trị thật kiểm privately ở implementation; đổi profile làm consent cũ stale là đúng. **AC:** cùng input/state cho A và B ra cùng model group/tools/export scope; RR near50/50 trên các request độc lập healthy; pinned request/count/generate cùng project/model; UNKNOWN không đổi candidate; effective matrix và planned matrix được phân biệt.

### F06 — Provider 503/500, 429, network và malformed response bị đánh đồng

**Triệu chứng:** REFINE/SYNTHESIZE 503, caller abort và invalid payload đều làm workflow dừng nhưng UI không chỉ rõ bước đã xong. **H:** đã có HTTP503 thật; chưa có evidence nguyên nhân DNS/TLS/socket trong các lượt đó. **S:** `gemini-transport.ts` có typed categories và status; `ai-capability.service.ts:985` giữ UNKNOWN và cooldown429, không retry; transport/service client generic catch còn mất origin/subcategory. HTTP503 không phải quota proof.

**Chính:** giữ dispatch certainty độc lập error class; bổ sung diagnostics allowlist origin/hop/phase/httpStatus/networkCode/abortCause/attempt+request+trace IDs/elapsed, không raw error/request/provider body. Phân Google response khỏi Kong502/504, internal503 và client schema error. Bounded connect/body/absolute deadlines, cancel/lease propagation, passive per-project/model transient health trên admission; retry/fallback theo §5. Không đổi HTTP503 thành chắc chắn NOT_SENT.

**Thay thế:** nếu platform không có proof pre-send hay tách connect/read đáng tin, giữ `TRANSPORT_FAILURE + UNKNOWN` với safe code; không invent certainty. Nếu Google outage dai dẳng, preserve state, native/manual path và pause new AI work có phạm vi; không lặp provider probes. **Dependency/risk:** W3, shared fetch/client consumers, false health isolation và retry storm. **AC:** failure matrix ở §5 được phân đúng; one failed project không disable B nếu B đủ điều kiện; shared Redis/auth failure fail-closed; zero UNKNOWN redispatch/refund.

### F07 — Tiếng Việt, serialization và giới hạn chuỗi

**Triệu chứng/phạm vi:** nhãn mojibake vẫn còn trong source. **S xác nhận mới:** AI `learning-operator/operator-tools.ts:431` default title chứa `Lá»™ trÃ¬nh` và separator `Â·`; Web `learning-companion-panel.tsx:1364` fallback source title là `Lá»™ trÃ¬nh cÃ´ng khai`. Đây là actual literal bytes đọc đúng UTF-8, có thể đi tới preview/persisted title hoặc recovery UI, không phải chỉ lỗi terminal. **H:** label “Ghi chú bối cảnh” ở Learning đã sửa; model research ghi lỗi PowerShell pipe cũ. Không suy persisted DB đều hỏng từ các literal này. Strict UTF-8 decode57 source files trong phạm vi không có invalid byte sequence; scan tìm marker chỉ để locate rồi đọc từng literal, không chứng minh mọi nội dung đúng. `fetchBounded` ghép bytes trước decode; `.slice(0, textChars)` còn trong passage/history projection. Frequency/persisted corruption vẫn **U** do không đọc DB/browser.

**Chính:** W4 sửa hai literal thành `Lộ trình`, separator ` · ` và `Lộ trình công khai`, cùng regression default-title/recovery fallback ở callers hiện hữu; không đổi title đã lưu hoặc recipe/hash của proposal cũ. Repository files UTF-8, reads/writes explicitly UTF-8; JSON UTF-8 trên service/BFF, không qua Latin-1/ASCII hoặc double-unescape. Dùng code-point-safe truncation và grapheme-aware chỗ UI cắt display text cần giữ dấu; enforce byte budgets riêng bằng TextEncoder/Buffer.byteLength. Matching tiếp tục reuse `normalizeRoadmapSearchText` (`roadmap.ts:8`, hiện NFKC/NFKD/strip marks trên bản sao); không đổi thành NFC toàn hệ thống hoặc đổi search semantics không cần thiết. Canonical IDs, user text, code, hash/idempotency payload và historical content giữ nguyên. Không global normalize JSON trước signature/hash.

**Thay thế:** nếu dữ liệu lịch sử đã hỏng mà không có original/provenance, giữ bản gốc, đánh dấu không xác minh và yêu cầu sửa theo owner review; không chạy mojibake “auto-heal” toàn DB hoặc overwrite có mất mát. **Dependency/risk:** W1/W4, hash/signature mismatch và sửa nhầm text hợp lệ. **AC:** corpus tiếng Việt có `Đ/đ`, dấu dựng sẵn/tổ hợp, emoji, code escape, newline thật và literal `\\n`; round-trip API/storage/BFF/render giữ nội dung; decoded chunks/limit không có surrogate lẻ hay U+FFFD mới; normalization không đổi command/source fingerprints. Đây là tiêu chí tương lai, không DB integrity PASS hiện tại.

### F08 — Có `readView` ở backend nhưng UI không hiện candidate/source

**Triệu chứng:** bảy candidates hiện trong BFF nhưng screenshot không có list/source links. **H xác nhận** Handoff screenshot24; **S:** `learning-companion-panel.tsx:187–193` chỉ trả selectable candidates nếu COMPLETED + composition WAITING_INPUT có fingerprint và CHOOSE; vậy ordinary READ không có composition thiếu cùng bề mặt hiển thị. Không phải redesign gap.

**Chính:** render read-only candidate/source cards từ validated server `result.readView`, độc lập action buttons. Giữ action selection ở gate composition/actor/revision/displayedSetFingerprint/WAITING_INPUT như hiện tại; render không cấp quyền chọn/ghi. Tách nhãn “đã đọc dữ liệu”, “đang tổng hợp”, “chưa hoàn tất”, “đang kiểm tra kết quả lưu” theo trạng thái thật. UNKNOWN mặc định vẫn không expose hidden checkpoint; nếu cần partial read progress, chỉ optional safe projection đã allowlist và owner-revalidate, không raw JSON hoặc raw provider message. Đợt này ưu tiên COMPLETED READ rendering và failure progress metadata tối thiểu; không mở API raw checkpoint.

**Thay thế:** không thêm progress DTO nếu chưa chứng minh cần; giữ safe failure state + links từ completed prior read, cho người học xem native sources, không trả answer giả. **Dependency/risk:** W4, BFF/DTO compatibility và việc candidate link bị nhầm là confirmation. **AC:** ordinary READ hiển thị đúng candidates và source links khi không composition; controls chưa eligible không clickable; SELECT→preview đúng exact source; error/reload không double POST, không hidden success/disclosure, keyboard/focus/dialog còn dùng được.

**Projection gap xác nhận (S):** `companion.service.ts:2322` chỉ forward `answerPurpose === CATALOG_LOOKUP`, mặc dù shared schema có `PERSONAL_ROADMAP_READ` và `finishReadAnswer` lưu purpose này. W4 giữ approved enum qua projection, phân biệt public-source READ với owned-list copy; không dùng label “đã đọc My Roadmap của bạn” cho public comparison. Bổ sung controller/projection regression cùng Web state test, không thêm public enum khi current fields đủ.

### F09 — CLONE/receipt/reload và security closure

**Triệu chứng:** Agent A4 chưa tới CLONE dù native-only CLONE đã pass; uncertainty/receipt lệch UI nếu coi model nói “đã lưu” là success. **H:** chưa có full composed journey; A5 ba approved edits có scoped evidence. **S:** native proposal/confirmation/fence/receipt đã hiện hữu; chưa có confirmed defect mới cần viết owner mutation engine. Security S1/S2 owner-deferred, S3 compromised service-auth map chưa có rejection proof theo Handoff; không dùng technical pass để xóa security blocker.

**Chính:** W5 nối exact selected ref vào existing CLONE lane và kiểm original operation receipt/readback trước completion. Existing account/context/preview/revision guards giữ nguyên. Lost ACK/owner timeout → lookup original command/proposal/receipt; cancel sau effect không được hiện “đã hủy” effect. Recovery không phụ thuộc inference enabled. Review/retest affected safety boundary, không mở một security campaign ngoài scope đã authorize.

**Thay thế:** nếu không chứng minh receipt/readback hoặc trust boundary an toàn, SAFE-OFF đúng action/serving boundary và giữ read/native authorized experience; PO có thể đóng development bằng accepted limitations nhưng không gọi full functional/security acceptance. Credential rotation và chứng minh old-key rejection chỉ khi có authorization riêng phù hợp, không do plan này tự thực hiện. **Dependency/risk:** W1–W4, owner grant stale/duplicate action hoặc restore nhầm user. **AC:** một source→một proposal/command→một plan/effect, đúng owner/source/revision, original receipt/readback khớp và reload GET-only; unresolved UNKNOWN không clone lần hai; security verdict lịch sử được giữ rõ.

## 4. FIX / ACCEPT / DEFER / SAFE-OFF matrix

| Disposition | Items | Lý do / exit condition |
|---|---|---|
| **FIX trước functional acceptance** | F01 target binding; F02 phase/wire parity; F03 requested-source grounding; pagination title loss; F08 ordinary READ rendering | Trực tiếp chặn hành trình chính. Required targets/observations được giữ và xuất đúng; một trace kiểm từng boundary |
| **FIX có phạm vi** | F04 failure checkpoint retention/continuity; F06 origin/deadline/health; F07 confirmed literals/truncation; F09 bridge regressions; bounded conversation continuity; safe partial-state projection; trace propagation; Vietnamese sample-quality gate | Gắn vào W3/W4/W5 hiện có; chỉ expose dữ liệu qua safe projection; không mở broad refactor; retention và owner effects không bị nới |
| **FIX activation/verification, ACCEPT source đã có** | F05 routing groups, model profiles, A/B pin/accounting | Không rewrite RR hoặc thinking settings đúng. Required pre-enable A/B equivalence; chưa qualify pair thì off đúng pair |
| **ACCEPT** | One-search stream, ≤2 detail entities, 3 generation slots/8 reads per READ turn; Operator8 decisions/12tools/120s; no arbitrary tool execution; stateless typed phase envelopes | Bounds có chủ đích; báo partial/narrow query khi hết, giữ counters trong composition. Không claim toàn bộ catalog từ truncated page |
| **ACCEPT có ghi limitation** | Network/provider không thể bảo đảm 100% availability; UNKNOWN conservatively charged; bounded history/payload TTL; old deleted checkpoint unrecoverable | Không hứa “không bao giờ lỗi”; đúng nghĩa reliability là không mất successful state trong retention, không tác động trùng, không nói success sai |
| **SAFE-OFF** | Unqualified/incompatible model/protocol pair; thiếu export consent; ambiguous source cho write; unsafe trust chain; unresolved original mutation | Off đúng boundary; receipt/status recovery vẫn available theo quyền. Không che control chỉ để che defect và claim completed |
| **DEFER** | New model families/Gemma, full benchmark, MCP/RAG/vector, multi-agent, long-term memory, new CRUD, redesign, optimization không ảnh hưởng flow | Ngoài v1 remediation; không A8/A9, không chuyển chúng thành backlog bắt buộc để đóng workstream |
| **ACCEPT historical verdict, không đổi** | A0 development closed/technical PARTIAL; A1/A2 PARTIAL; A3/A4 PARTIAL; A5 scoped Development PASS; security/human pending | Future evidence ghi đúng remediation scope trong Handoff, không rewrite ledger hoặc “đóng bù” stage/system gate |

## 5. Reliability contract: timeout, retry, health và recovery

### 5.1 Timeout và cancellation

**S baseline:** Companion total turn90s; Gemini per request profile90s; Operator active120s, lease30s/heartbeat5s; AI→Course/Auth/Learning owner thường8s (context read3s); Learning→AI15s; Web server API12s; Kong→Learning connect2s/read30s/retries0. Async admission trả202; các số 12/15/30 không được cộng hoặc so với90 để kết luận gateway gây provider timeout.

**I thiết kế:** giữ tổng bounds hiện có trước, không tăng timeout toàn hệ thống. Compute absolute worker deadline một lần; mỗi COUNT+GENERATE lấy `min(profile deadline, remaining turn/active deadline - 2s settlement reserve)`, mỗi owner read lấy `min(existing hop timeout, remaining budget)`; không reset full90s khi đổi phase. Nếu không còn reserve thì checkpoint và stop trước dispatch. Heartbeat tiếp tục độc lập provider await; thất bại truyền typed abortCause (lease vs user cancel vs deadline), fence stale worker và settle original attempt bằng certainty thực. Browser disconnect/status GET timeout không tự cancel accepted work hay submit lại. Parent deadline/cancel phải tới fetch/read body; không tắt TLS/validation để vượt lỗi.

### 5.2 Failure/retry decision table

| Evidence / origin | Certainty và accounting | Hành động được thiết kế |
|---|---|---|
| Local validation/consent/actor/export/budget fail trước dispatch | NOT_SENT, không provider effect | Safe failure/clarify; không retry schema lỗi. Capacity wait giữ identity/checkpoint/counters; không dùng replacement để reset budget |
| Known pre-dispatch transient dependency failure, có durable proof chưa dispatch | NOT_SENT, original pin đã persist không đổi | Tối đa một bounded dependency retry khi original work còn QUEUED/RUNNING/resumable theo authority, cùng request/project/model; lease/deadline hợp lệ, jitter250–750ms trong budget. Không reopen terminal FAILED/CANCELLED bằng generic retry; không retry COUNT/GENERATE đã sent |
| Owner/catalog GET hoặc status/receipt GET transient | Read-only; không biến thành proof mutation chưa xảy ra | Tối đa một GET retry trong hop+parent deadline, cùng query/fingerprint/IDs; recheck actor/freshness. Không retry denied/stale/schema error |
| Google429 | Rate/quota theo structured reason/Retry-After; certainty dựa journal | Scope cooldown project+model/bucket, honor bounded Retry-After. Nếu dispatched/UNKNOWN thì stop, không provider retry; thiếu quota toàn pool báo PO capacity, không learner quota |
| Google500/503 | Provider response error; source hiện tại GENERATE failure giữ UNKNOWN | Record exact HTTP/category; retain state/reservation; **không** retry/fallback request cũ. Passive cooldown chỉ ảnh hưởng independent new-work pre-pin |
| DNS/TLS/connect/socket/proxy/read-body timeout hoặc connection reset | Network code không tự chứng minh NOT_SENT; fetch đã vào dispatch có thể UNKNOWN | Allowlisted diagnostic subtype nếu biết; không log raw exception/cert/host/URL/body; lookup/reconcile, không resend |
| HTTP200 empty/malformed/invalid envelope/refusal/MAX_TOKENS/schema/semantic failure | Phân failure reason và successful HTTP riêng; usage/dispatch giữ journal thực | Không owner dispatch từ invalid output; preserve read facts nếu policy cho phép; không blind inference repair/fallback, không trả success giả |
| Gateway502/504/internal503/Auth rejection | Origin là NexEdu hop, không gán Google quota | Lookup original admitted request nếu uncertain; service health/route/auth recovery trong boundary tương ứng; no automatic POST retry |
| Owner mutation timeout/lost ACK/cancel race | Effect UNKNOWN tới receipt/proof | Original operation/command lookup + receipt/readback; không re-PREPARE/confirm/create replacement, không model quyết định effect đã xảy ra |

Các retry trên là đề xuất bounded cho safe boundaries, **không** thay current policy cho dispatched Gemini attempts. Google khuyên retry transient theo general API guidance; NexEdu giữ quy tắc uncertainty nghiêm hơn do journal/budget/side effects. Muốn đổi post-dispatch policy phải có PO/architecture amendment riêng, không nằm đợt cuối.

### 5.3 Circuit breaker và health nhỏ nhất

Tái dùng Redis cooldown/atomic admission, tách health reason khỏi quota HOLD. Đề xuất ghi `TRANSIENT_UNAVAILABLE` khi nhận confirmed500/503, cooldown30s nếu không có Retry-After, tối đa300s; 429 giữ quy tắc hiện tại. Trong cooldown chỉ skip pair đó khi chọn **request mới trước pin**; A/B model/capability vẫn tương đương. Hết cooldown = eligible để thử một **legitimate new request** qua atomic admission, không nghĩa provider healthy. Kết quả settled hợp lệ mới phục hồi health; failed half-open tái cooldown. Không background generation/health probe, hedge, rotate keys hoặc reset quota/journal. Redis/authority outage global fail-closed khác một project outage. Nếu thêm health state không thể bảo đảm atomic/scope, phương án B giữ cooldown429 hiện có và safe-stop503; diagnostics vẫn phải sửa, reliability limitation báo rõ.

`/livez`/`/readyz` chỉ kiểm service/dependencies nội bộ như contract hiện có; không gọi Gemini để làm readiness xanh. Provider capability status chỉ nói configured/eligible/admissible theo snapshot; không suy còn quota từ HTTP200 hoặc conditional ledger arithmetic.

### 5.4 Checkpoint/recovery decision table

| State | Được khôi phục | Không được làm |
|---|---|---|
| READ tool OK, chưa dispatch phase tiếp | Validated observations + request targets/source fingerprint/counters; user-driven resume nếu consent/actor/TTL còn hợp lệ và central journal chứng minh step NOT_SENT | Chạy lại tool đã có kết quả chỉ để khởi tạo state; reset budget; đổi pin đã persist |
| Provider SETTLED nhưng turn chưa nhận/finalize | Lookup chính capability request, dùng stored safe result nếu còn hợp lệ; CAS finalize cùng turn | New inference hoặc mới task để thay response bị chậm |
| Provider UNKNOWN, có read checkpoint | Giữ partial facts/backend checkpoint trong TTL và minimal safe progress; lookup original result/attempt; vẫn UNKNOWN nếu không proof mới | Synthesize/retry/switch project/model/replace turn để vượt UNKNOWN; expose checkpoint như completed answer |
| FAILED/PROVIDER_RESPONSE_INVALID hoặc recoverable dependency failure | Giữ validated completed READ state trong TTL theo explicit retention policy; diagnostic subtype | Inject raw failed payload vào history; gọi model để “sửa” ngoài budget hoặc tự nâng success |
| CLONE effect uncertain | Owner original command/proposal/receipt/readback qua recovery path hiện có, độc lập inference | Reconfirm/rewrite/clone lần hai; refund để chạy lại |
| Stale source/consent/account; CANCELLED/DELETED/EXPIRED | Safe state/locators tối thiểu theo policy; explicit new preview cho operation mới sau khi không có unresolved effect | Reuse stale grant, khôi phục payload đã xóa hoặc resurrect cancelled work |

### 5.5. Functional degradation sau lỗi phase

Provider retry/recovery và hành vi sản phẩm là hai lớp khác nhau. §5.2–5.4 quyết định request nào được retry/lookup; §12.2 quyết định phần chức năng nào còn được hiển thị khi một phase không hoàn tất.

Fallback chỉ được dùng observations đã settled và validated. Nếu provider request đã dispatch và kết thúc UNKNOWN, giữ checkpoint ở server; mặc định UI chỉ hiển thị trạng thái an toàn, không expose hidden checkpoint hoặc facts bên trong. Chỉ được hiển thị partial facts khi W4 đã triển khai một DTO/projection riêng, allowlist đúng fields, kiểm tra actor/conversation/source fingerprint và policy disclosure; không coi projection đó là completed READ.

Không khởi tạo inference mới để che UNKNOWN, không đổi provider/project/model pin của request cũ, không đi vòng Owner và không tạo side effect thay thế. Nếu không có dữ liệu đã xác minh thì trả trạng thái unavailable/incomplete, không dựng kết quả thay thế.

## 6. Research bên ngoài và cách áp dụng

Tra cứu ngày **2026-11-05**; chỉ public docs/search, không authenticated AI Studio hoặc provider API. Một số `web.open` Google docs trả unsupported `text/markdown` hoặc redirect sang AI Studio không truy cập được; kết luận bên dưới dùng official indexed extracts và official API/model pages, không giả đã đọc full redirected content. Future implementer đối chiếu lại exact API version khi qualify, không dùng page Interactions để thay contract GenerateContent một cách máy móc.

| Nguồn / loại | Kết luận áp dụng đúng phạm vi |
|---|---|
| **O — Google [Function Calling](https://ai.google.dev/gemini-api/docs/function-calling), [GenerateContent function calling](https://ai.google.dev/gemini-api/docs/generate-content/function-calling?hl=en)** | Model chọn name/args; application phải execute và trả results. Native continuation phải match IDs/name/parts và thought signatures theo protocol. NexEdu hiện dùng fresh structured phase prompts, không FunctionResponse history: chưa có căn cứ quy mất context cho thiếu signature hoặc yêu cầu migrate native chat |
| **O — Google [Models](https://ai.google.dev/gemini-api/docs/models), [3.8](https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash), [3.6](https://ai.google.dev/gemini-api/docs/models/gemini-3.6-flash), [Lifecycle](https://ai.google.dev/gemini-api/docs/deprecations)** | Public catalog có stable IDs `gemini-3.8-flash`, `gemini-3.6-flash`; public availability/lifecycle không chứng minh project quyền dùng, miễn phí, quota hoặc NexEdu protocol qualification. Ghi exact ID/version, kiểm shutdown/replacement trước activation, không auto-promote alias hoặc tự thêm model mới |
| **O — Google [Thinking](https://ai.google.dev/gemini-api/docs/thinking), [Latest model guide](https://ai.google.dev/gemini-api/docs/latest-model)** | 3.8 không hỗ trợ MINIMAL; LOW/MEDIUM/HIGH hợp lệ. 3.6 hỗ trợ MINIMAL. Source hiện dùng3.8 LOW/3.6 MINIMAL đúng; không giao sửa lỗi thinking giả. Giới hạn tokens gồm thinking phải được accounting đúng, không suy thiếu thoughts count = zero |
| **O — Google [API errors](https://ai.google.dev/gemini-api/docs/api-errors), [GenerateContent errors](https://ai.google.dev/gemini-api/docs/generate-content/api-errors?hl=en)** | 429 là nhóm rate/quota, 500 internal, 503 unavailable/overload; lỗi timeout/transport cần evidence riêng. General retry advice không thay NexEdu dispatch certainty/UNKNOWN policy. Không log raw error body để phân lỗi |
| **O — Google [Rate limits](https://ai.google.dev/gemini-api/docs/rate-limits)** | Quota theo project, không per API key; model/tier/dimension có limits riêng, RPD reset Pacific. A/B capacity là PO architecture choice trên project độc lập; không nhân quota bằng rotate key, không suy hai project phải có chức năng khác nhau. Actual limits kiểm privately ở implementation, không đoán từ source defaults |
| **O — Google [Structured outputs](https://ai.google.dev/gemini-api/docs/structured-output?lang=rest)** | JSON Schema có supported subset; syntactic output không bảo đảm semantic correctness. Enforce server Zod/ownership/ref/phase/target/freshness; projection cho provider không được trở thành nới validation |
| **O — Google SDK [HttpOptions](https://googleapis.github.io/js-genai/release_docs/interfaces/types.HttpOptions.html), [source retry implementation](https://github.com/googleapis/js-genai/blob/main/src/_api_client.ts)** | Timeout/retry config là đặc tính từng SDK/version, không proof NexEdu đang có retry. Source NexEdu dùng fetchBounded, không cài SDK để được implicit retry; nếu sau này đổi transport phải disable/audit hidden attempts trong journal |
| **Primary production guidance — [AWS timeouts/backoff/jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/), [Lambda durable idempotency](https://docs.aws.amazon.com/lambda/latest/dg/durable-execution-idempotency.html)** | Retry nhiều tầng gây amplification; timeout không proof không effect. Dùng một retry owner cho safe reads, original effect identity/fence/receipt; không copy một retry policy chung cho cả read và mutation |
| **Primary orchestration guidance — [LangGraph persistence](https://docs.langchain.com/oss/javascript/langgraph/persistence), [functional API/task replay](https://github.com/langchain-ai/docs/blob/main/src/oss/langgraph/functional-api.mdx)** | Tách thread checkpoint khỏi long-term store; reuse completed result, isolate side effects/idempotency. Áp dụng nguyên tắc vào Prisma checkpoint/native receipts hiện có, không thêm LangGraph/MemorySaver/DB khác |
| **O — OpenTelemetry JS và W3C Trace Context** ([OpenTelemetry JS](https://opentelemetry.io/docs/languages/js/), [Context Propagation](https://opentelemetry.io/docs/concepts/context-propagation/), [W3C Trace Context](https://www.w3.org/TR/trace-context/)) | OpenTelemetry JS traces/metrics đang Stable, logs Development; context propagation nối trace qua process/network boundaries. Dùng propagation hiện có trước; không bắt buộc thêm SDK nếu `trace_id`/correlation hiện tại đã đi xuyên các boundary. Browser instrumentation không phải điều kiện của campaign |
| **O — OpenTelemetry GenAI semantic conventions** ([GenAI spans](https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/gen-ai-spans.md), [Agent spans](https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/gen-ai-agent-spans.md)) | GenAI conventions hiện ở trạng thái Development; dùng làm tham khảo cho span/attribute naming, không coi là contract ổn định bắt buộc. Không capture prompt, input, tool arguments hoặc output mặc định |
| **O — Vercel AI SDK Core** ([Tool Calling](https://ai-sdk.dev/docs/ai-sdk-core/tools-and-tool-calling)) | Có Zod/JSON Schema tool inputs, step callbacks và multi-step loop qua `stopWhen`. Nếu chỉ cần typed parsing có thể nghiên cứu ở spike riêng; không để SDK tự chạy tool loop/retry vì sẽ cạnh tranh với journal, request pin, budget và dispatch certainty hiện có |
| **O — LangGraph JS** ([Persistence](https://github.com/langchain-ai/langgraphjs/blob/main/docs/docs/concepts/persistence.md)) | Checkpointer lưu graph checkpoint theo super-step/thread và hỗ trợ resume/time travel. Đây là năng lực thật nhưng có nguy cơ tạo checkpoint/thread store song song với Companion journal; không adopt nếu chưa chứng minh state machine hiện tại không đáp ứng |
| **O — Mastra** ([Storage](https://mastra.ai/docs/storage), [Workflows](https://mastra.ai/docs/workflows/overview)) | Storage có thể giữ memory, workflow snapshots, observability và long-running state. Phạm vi overlap lớn với AI conversation/checkpoint; không thêm storage owner thứ hai trong Agent v1 |
| **O — Temporal TypeScript** ([TypeScript SDK](https://docs.temporal.io/develop/typescript), [Retry Policies](https://docs.temporal.io/encyclopedia/retry-policies)) | Durable workflow/activity, worker recovery và timeout là năng lực phù hợp cho distributed workflow, nhưng Activity có retry policy mặc định. Nếu spike tương lai dùng Temporal cho Gemini/Owner calls, phải cấu hình retry rõ ràng (zero automatic retry cho operation không được phép replay), đồng thời giữ idempotency/journal ở boundary hiện tại; không coi Temporal replay là bằng chứng side effect chỉ chạy một lần |
| **O — Google ADK TypeScript** ([TypeScript Quickstart](https://adk.dev/get-started/typescript/), [ADK overview](https://adk.dev/)) | ADK có bản TypeScript với agent, tools và workflow abstractions. Chỉ là ứng viên nghiên cứu nếu có defect orchestration cụ thể; phải chứng minh tích hợp được provider routing, A/B project pin, quota accounting, session/context và Owner boundaries hiện tại trước khi cân nhắc |
| **H — [LLM Model Quality Evaluation](../research/LLM-MODEL-QUALITY-EVALUATION.md)** | Small internal checkpoint sample:3.5 valid8/8,3.6 valid8/8 nhưng expected-tool rubric6/8;3.1/3.8 chưa evaluated do availability. Không phải benchmark độc lập, autonomous trajectory hoặc proof3.8 kém. Không có independent benchmark đủ gần NexEdu để thay functional experiment; không chạy benchmark mới |

Nhận định **I** của Main: model tốt hơn giúp reasoning nhưng không sửa được candidate projection, target binding hay checkpoint lifecycle. Chỉ thay model rồi thử lại liên tục sẽ trộn nguyên nhân và tiêu budget; sửa offline contract trước, dùng một campaign để xác minh phần model thật.

## 7. File/service ownership và dependency order

Không mặc định tạo source/test file mới hoặc migration. Mở rộng các module/tests hiện hữu. Main tổng hợp architecture/review, không trực tiếp code; nếu được authorize execution, implementer theo owner làm source và Main quyết định integration. W1–W5 là IDs nội bộ của workstream này, không reopen stage/checklist cùng tên trong ledger. Source paths dưới đây là ownership map, không giao sửa mọi file nếu không cần.

| Work package | Modify/reuse | Test home hiện có / deliverable |
|---|---|---|
| **W1 — READ contract, target, observations** | AI `agent-core/tools/{capability-definitions,operator-provider-protocol}.ts`; `learning-companion/{companion.service,companion-read-continuity}.ts`; `infrastructure/llm/provider-registry.ts`; `packages/types/src/learning-companion.ts`, read contracts được import từ file đó | AI `test/learning-companion/{companion-read,companion-provider,companion-read-continuity}.test.ts`, `test/agent-core/tools/operator-provider-protocol.test.ts`; typed phase/target packet, bounded candidate retention, grounded answer |
| **W2 — Effective model routing** | AI `agent-core/policies/ai-policy.ts`; `infrastructure/llm/{provider-registry,gemini-quota.store}.ts`; `capabilities/ai-capability.service.ts`; `learning-companion/providers/ai-companion.provider.ts`; `learning-operator/providers/ai-decision.provider.ts` | AI `test/agent-core/policies/ai-policy.test.ts`, capability/quota/provider tests; effective A/B matrix và activation gate, reuse existing routing algorithm |
| **W3 — Connection, deadline, checkpoint recovery** | AI `infrastructure/llm/gemini-transport.ts`, capability service, Companion service/read-journal, Operator runner/write boundary khi bị ảnh hưởng; existing integration clients; shared `packages/nestjs-common/src/http/service-auth.ts` chỉ khi cần subtype/deadline fix | AI `test/infrastructure/llm/{gemini-transport,gemini-quota.store}.test.ts`, `test/capabilities/ai-capability.service.test.ts`, `test/learning-companion/{companion-read,companion-read-journal}.test.ts`, `test/learning-operator/jobs/agent-job-recovery.test.ts`; durable facts, bounded connections/no duplicate |
| **W4 — Encoding, DTO/BFF và UI truthfulness** | AI `learning-operator/operator-tools.ts`, Companion projection; shared schema nếu cần optional state; Web `src/lib/server/{learning-companion-bff,api-client}.ts`, `learning-companion-panel.tsx`, `learning-companion-intent.ts`, `companion-clone-state.ts` trong operator component folder | AI `test/learning-operator/operator-tools.test.ts`, Companion controller/read suites; Web BFF/panel continuity/markdown/privacy/clone-state tests; Learning `test/roadmap/personal-roadmap-structure.test.ts` chỉ nếu sửa path đó; read cards và safe states đúng |
| **W5 — Integrate exact action, one campaign, review/handoff** | Existing Companion composition/native CLONE bridge; Learning `agent-owner/agent-owner.service.ts`, `roadmap/personal-roadmap.service.ts` chỉ khi có confirmed defect; `tests/e2e/roadmap/learning-companion.spec.ts`; Handoff và plan này | Existing A4 titled E2E mở rộng tiếng Việt/model/state assertions; owner database fixture test nếu owner logic đổi; one actual campaign + scoped independent review |

**Dependency:** W1 → W2 → W3 → W4 → W5. W2 config audit và W4 static encoding inventory có thể làm song song; integration theo thứ tự này. W3 không chạy trước W1 contract ổn định; W5 live chỉ sau offline/owner/DTO gates và authorization riêng. Không cần tách thành plan A8/A9. Đổi shared contract phải có backward-compatible readers trước producers; old persisted turns vẫn đọc được, payload cũ không có requested refs không bị tự suy đoán source.

### W1 — Fix READ và tool handoff trước

**Consumes:** existing `CompanionReadDecisionInputV1`, `CompanionReadViewV1`, `AgentReadObservationV1`, request IDs do `deriveCompanionReadRequestId` sinh, authoritative owner pages. **Produces:** same READ execution path với requested-target constraints và projected evidence nhất quán; không tool hoặc write API mới.

- [ ] **1. RED:** mở rộng `companion-read.test.ts` với `binds_named_targets_before_refine`: bảy candidates, Python ở vị trí không cố định, Data Engineer ở vị trí khác; model yêu cầu detail hai nguồn còn lại → không dispatch chúng, không grounded answer sai cặp; bind đúng hoặc CLARIFY. Thêm `preserves_page_one_candidate_after_page_two` và ambiguity/stale-cursor variant trong suite hiện có.
- [ ] **2. Verify RED đúng cause:** chạy scoped Vitest ở §8; fail vì thiếu target constraint/candidate persistence, không fail do môi trường/config.
- [ ] **3. Implement nhỏ nhất:** tái dùng matcher tại `companion-read-continuity.ts`. Nếu cần export helper chung, signature đề xuất `resolveRequestedReadRefs(text: string, view: CompanionReadViewV1): { kind: 'RESOLVED'; refs: AgentRoadmapEntityRefV1[] } | { kind: 'UNRESOLVED' } | { kind: 'NOT_APPLICABLE' }`; cùng implementation phục vụ initial/follow-up, không duplicate synonym parser. Initial ordinary search không có named targets vẫn được list kết quả; chỉ compare có yêu cầu resolved pair. Store optional `requestedRefs` (max2) trong validated READ state và phase input, tách action `selectedRefs`. Preserve candidate labels/query/snapshot/order theo F03 bound.
- [ ] **4. RED→GREEN wire parity:** `companion-provider.test.ts` assert initial max1, REFINE IDs constrained, SYNTHESIZE read disabled nhưng answer controls còn; serialized bodies nhận facts/citations/requested refs giống checkpoint, COUNT request wraps đúng generation body/model. `operator-provider-protocol.test.ts` thêm one-call+thought metadata, zero/multiple actionable calls, malformed args/refusal/MAX_TOKENS cases; không execute text hoặc silently take first call.
- [ ] **5. Grounding completion:** sửa `executeReadTurn`, `prepareReadEvidence`, `finishReadAnswer` hiện có; STOP/CLARIFY với đủ evidence không được đạt grounded-success gate, vẫn truthfully incomplete. Thêm regression `model_narrative_cites_requested_pair` và `partial_rows_never_claim_complete_roadmap`; facts deterministic và narrative model được phân biệt. Không thêm provider repair loop.
- [ ] **6. Review:** schema/projection/decoder/executor đúng một contract, no cross-owner export/guessed ID, no unbounded payload. Các regression initial one-search/observed-root binding/checkpoint đã sửa vẫn pass. Task complete khi tests targeted green, không claim provider PASS.
- [ ] **7. Conversation continuity:** kiểm tra context chỉ lấy từ đúng actor/conversation và các turn đã settled, còn trong retention/consent; không inject UNKNOWN payload, checkpoint nội bộ hoặc dữ liệu conversation khác. Đây là bounded conversation memory hiện có, không phải long-term learner memory.

### W2 — Hoàn thiện routing bằng activation chính xác

**Consumes:** W1 phase/target/context requirements; existing `deriveAgentRoutingRequirements`, `resolveAgentRouting`, registry candidate order và immutable `routingSnapshot`. **Produces:** effective routing phù hợp PO và safe-off rõ từng unqualified pair, không đổi identity cũ.

- [ ] **1. RED:** mở rộng `ai-policy.test.ts`/capability test với mixed-source/compare→ADVANCED, general chat→LIGHTWEIGHT, no silent downgrade; bật policy nhưng A/B model-capability matrix lệch → không declare equivalent/ready. Phân planned/off/qualification-only/enabled, không lấy configured=true thay enabled.
- [ ] **2. Reuse source:** giữ Main-across-A/B-before-Secondary order, project-scoped holds và per-model limits; source thinking LOW3.8/MINIMAL3.6 đã đúng. Fix chỉ requirement propagation/effective activation hoặc diagnostics thiếu được chứng minh; no rewrite for style. Nếu flag off, report legacy profile reason an toàn trong controlled diagnostics, không tự pretend Routing v1 active.
- [ ] **3. Config gate tương lai:** privately verify A/B bindings, model set/eligibility/capability/terms/data rights giống nhau, actual per-model quota/bucket provenance và current-day accounting. PO đã xác nhận equivalence không hỏi lại cùng quyết định; chỉ hỏi đúng input model-specific thực thiếu sau khi kiểm config. Không reset/onboard bằng assumed-zero. Missing3.6 không tắt3.8/3.5/3.1 đã eligible. Pair chưa qualify ở một project giữ off tương đương ở cả A/B trong proposed new routing policy tới qualify, không chia capability theo project; transient capacity/health vẫn độc lập. Route/eligibility changes tạo profile/version/consent stale phù hợp, không rewrite existing requests.
- [ ] **4. GREEN/negatives:** tests pre-pin A3.8 unavailable→B3.8→A/B3.6; A HOLD không lan B; Redis/authority failure không scan tiếp; count/generate giữ same project/model; UNKNOWN/reload không select mới/refund; no learner daily scope. Tests là synthetic/unit, không live A/B evidence.
- [ ] **5. Review/exit:** snapshot đã có đủ fields thì tái dùng, không migration chỉ để thêm report. Capability public response giữ approved safe fields, model/project/quota config chỉ controlled diagnostics. Live missing-pair qualification gộp §9, không một model benchmark campaign khác.

### W3 — Bảo toàn facts và connection recovery

**Consumes:** original request/attempt IDs, W1 validated read state và same owner journal/fence. **Produces:** diagnostics có origin, parent deadline, safe read retry/health, retained successful observations không đổi uncertainty.

- [ ] **1. RED:** existing read suite thêm tool1 OK→tool2 unavailable; source unavailable sau evidence preparation; budget-before-next-phase; stale-worker/lease cleanup. Assert successful observation/counters còn khi TTL live, UNKNOWN unchanged/no new request, expired/deleted payload cleared. Không dùng generic retain-all-error blob.
- [ ] **2. Retention policy:** classify terminal reasons theo resumable read data/explicit user delete/expiry/deny; giữ bounded typed checkpoint chỉ khi owner/export/retention cho phép. Kiểm riêng `cleanupStaleWorkers`/stale-lease result-clearing path (Companion source quanh4090), không chỉ `finish()`. Writer fencing/CAS, input clearing và minimal unresolved journal không bị nới. Unreadable/invalid checkpoint fail closed.
- [ ] **3. RED:** transport/capability suites thêm429/500/503/empty malformed/body timeout/network-code allowlist/caller-vs-lease abort. Assert error origin và phase riêng với certainty; response503 sau dispatch vẫn UNKNOWN, zero retry/fallback/refund. Shared fetch tests chỉ mở rộng nếu thực sửa shared helper; không thêm transport framework.
- [ ] **4. Implement:** `remaining deadline` từ outer90s/120s, settlement reserve2s, không per-phase reset; safe retry table/cooldown ở §5. Diagnostics mới dùng stable codes và safe metadata, không `error.message` passthrough. Không ghi provider response body, raw query, key/URL/host/IP hay personal contents trong browser/server logs.
- [ ] **5. Recovery:** journal lookup trả stored result nếu settled; UNKNOWN giữ original identity/pin, lookup-only; Owner receipt/proof qua path hiện có. Default no provider retry sau dispatch, SDK/HTTP auto retry vẫn tắt. Preserve off-mode status/receipt recovery.
- [ ] **6. GREEN/review:** focused tests + schema/clock/lease edge cases; nếu owner command/recovery logic thay thì chạy affected existing owner DB tests trên verified Development target ở implementation. Không gọi unit mocks là process/provider recovery PASS.
- [ ] **7. Trace propagation:** nối cùng trace/correlation qua HTTP và async job boundary. Nếu worker chạy sau admission, truyền W3C trace context trong job metadata đã allowlist hoặc tạo span link có parent context khi dequeue; worker phải ghi dequeue/start/settlement về cùng journey. Trace context chỉ để correlation, tuyệt đối không dùng làm actor/authorization proof. Không thêm package nếu cơ chế hiện có đủ.
- [ ] **8. Memory/recovery boundary:** kiểm tra reload/follow-up chỉ khôi phục bounded settled conversation context; UNKNOWN chỉ lookup original attempt; expired/deleted/cancelled payload không được resurrect. Không tạo memory store mới.

### W4 — Encoding và UI functional integration

**Consumes:** validated `readView`/answer/status/composition hiện có, safe error codes; W1–W3 state. **Produces:** source/candidates visible khi READ đã settled; partial state chỉ qua safe projection được allowlist; reload truthful, không layout redesign.

- [ ] **1. Static inventory:** kiểm literals/prompts/descriptions/copy và all call sites được đổi bằng explicit UTF-8 read; triage mojibake theo actual bytes + intended text, không regex-only overwrite. Confirm known fixed Learning label không giao sửa lại. Corpus tiếng Việt ở F07 reuse existing tests.
- [ ] **2. RED:** mở rộng Web panel continuity test: COMPLETED READ + readView + no composition vẫn render title/source links, không action controls; UNKNOWN result hidden và safe error không expose checkpoint/provider; identity conflict xóa prior-user display. Thêm edge encoding case tại existing markdown/BFF/read suite theo owner có thay đổi.
- [ ] **3. Implement:** tách render read-only candidates khỏi `selectableComposedCandidates`; gate button giữ original composition/actor/ref/fingerprint/CAS. Safe progress/error copy tiếng Việt theo root AGENTS, no raw message or diagnostics. Fix confirmed broken literals/code-point slicing, preserve actual Markdown/code escapes và original bytes cho hashes/signatures.
- [ ] **4. GREEN + contracts:** same ApiResponse `success,code,message,data,trace_id`; optional new progress metadata chỉ khi existing DTO không đủ và không expose raw checkpoint. Old versions/tainted turns/expired source không render stale success. Typecheck affected shared/AI/Web consumers.
- [ ] **5. Browser evidence để §9:** direct MCP trên normal runtime kiểm list→source→selection→dialog→receipt→reload, loading/error keyboard focus và console/network safe scan. Không chạy browser ở lượt planning này.
- [ ] **6. Vietnamese quality:** dùng response đã có trong primary journey và General Chat để chấm rubric §12.3; không phát sinh live calls/benchmark riêng. Phân biệt encoding, static copy và generated language; không dùng model tự chấm output của chính nó.
- [ ] **7. Windows text tooling:** script/PowerShell phải đọc ghi UTF-8 tường minh; giữ newline theo repo, kiểm bytes và diff; không round-trip toàn file qua code page mặc định, không bulk auto-heal source/data.

### W5 — Tích hợp hành trình cuối và review

**Consumes:** W1–W4, native CLONE source→proposal→grant→command→receipt/readback và accepted limitations. **Produces:** một campaign record trong Handoff, screenshots chính, verdict đúng phạm vi.

- [ ] **1. Reuse A4 journey:** `tests/e2e/roadmap/learning-companion.spec.ts` đã có test `A4 READ discovery and comparison select Data Engineering into a confirmed native CLONE` (quanh1665), opt-in `E2E_A4_COMPOSED_CLONE=true`. Đổi prompts chính sang tiếng Việt tự nhiên theo §9, assert requested pair, model-authored supported narrative riêng deterministic facts, candidates visible và selected exact source; không viết runner/browser infrastructure khác.
- [ ] **2. Offline safety gate:** targeted suites ở §8 green; independent review không còn Critical/High thuộc scope; real dependency owner gate đúng boundary nếu thay owner/recovery source. Skipped tests chưa tạo evidence. Không làm live để dò schema/encoding còn fail offline.
- [ ] **3. Campaign:** chỉ chạy sau PO approve implementation + bounded provider/Development experiment envelope mới. Existing unused capacity hoặc lời authorize run cũ không tự mở run mới. Giữ historical UNKNOWN read-only, không lấy conversation đó làm experiment mới.
- [ ] **4. Independent review cuối:** đối chiếu trace/owner readback/request counts/screenshots và source deployed fingerprint; source test PASS không thay actual journey. Review affected CREATE/APPEND/A5 shared-contract regressions ở unit/contract scope, không chạy lại toàn stage live.
- [ ] **5. Handoff/cleanup:** cập nhật đúng Handoff hiện có với evidence table §9, actual counts/skips/exit codes/limits; giữ screenshots chính PO yêu cầu ở folder evidence hiện hữu, dọn scratch artifacts/fixtures do run tạo theo owner lifecycle. Không sửa historical ledgers, không commit/push/deploy.

## 8. Targeted verification plan — chỉ dự kiến, chưa chạy

Trong implementation áp dụng TDD cho behavior changes: RED đúng cause → minimal fix → GREEN → narrow independent review. Unit dùng stub/mock đúng cấp; integration/process/E2E phải dùng Development dependencies thật theo root AGENTS. Dưới đây là command dự kiến từ repo root, đọc package/config trước khi chạy, chỉ chọn file bị ảnh hưởng (không chạy toàn bộ nhóm mặc định):

```powershell
# W1: protocol and READ behavior; UNIT / CONTRACT only
pnpm.cmd --filter @lms/ai-service exec vitest run test/learning-companion/companion-read.test.ts test/learning-companion/companion-provider.test.ts test/learning-companion/companion-read-continuity.test.ts test/agent-core/tools/operator-provider-protocol.test.ts --no-file-parallelism

# W2/W3: routing, provider transport and request certainty; UNIT / CONTRACT only
pnpm.cmd --filter @lms/ai-service exec vitest run test/agent-core/policies/ai-policy.test.ts test/capabilities/ai-capability.service.test.ts test/infrastructure/llm/gemini-transport.test.ts test/infrastructure/llm/gemini-quota.store.test.ts test/learning-companion/companion-read-journal.test.ts --no-file-parallelism

# W4: use existing Web suites only where changed
pnpm.cmd --filter web-client exec vitest run --config vitest.config.ts src/lib/server/learning-companion-bff.test.ts src/components/roadmap/personal/operator/learning-companion-panel.continuity.test.tsx src/components/roadmap/personal/operator/companion-turn-privacy.test.ts src/components/roadmap/personal/operator/companion-clone-state.test.ts

# Once integrated: only affected shared/AI/Web consumers
pnpm.cmd --filter @lms/types build
pnpm.cmd --filter @lms/ai-service exec tsc --noEmit
pnpm.cmd --filter web-client exec tsc --noEmit
```

Expected unit outcome: actual tests run,0 failures, report exact skipped count; typecheck/build exit0 chỉ chứng minh type/build. Web package thật tên `web-client` và suite dùng `vitest.config.ts`; AI package là `@lms/ai-service`. Chạy Web build/scoped lint theo file UI thay khi baseline script yêu cầu; không tự full suite/full benchmark, không sửa config để tests dễ pass.

Trước bất kỳ DB fixture/mutation/future migration: read policy lại, privately verify target của **chính test/service process**, chạy sequential `node scripts/assert-development-env.mjs --service <ai|course|learning|auth> --connect` và wrapper `scripts/with-development-database.mjs` theo command/test. Không guard PASS thay integration assertion. Không migration dự kiến; nếu schema thật sự cần thay phải additive và task-scoped, không reset.

Real DB checks khi source owner/recovery đổi: reuse `services/ai-service/test/capabilities/ai-capability.database.test.ts`, `test/infrastructure/llm/gemini-quota.recovery.database.test.ts`, Learning `test/agent-owner/agent-owner.database.test.ts` theo exact opt-in hiện có. Chỉ case bảo vệ invariant thay đổi, không bật tất cả tests hoặc thay DB bằng mock. Old-writer/process-crash assertions nếu recovery code thay phải có focused real-process boundary trong cùng campaign và guards; source-unit simulation không gọi là crash recovery PASS.

**Review focus bắt buộc:** named targets sai nhưng observed; candidate page1 mất title sau page2; valid model envelope có extra metadata hoặc refusal; tool OK→lease/provider failure còn data; expired/identity-changed state không được restore; Unicode cắt gần limit; wrong-source/duplicate click/late receipt/cancel-after-commit; safe error ở toast/alert/fallback/logs. Mỗi case gắn test W1/W3/W4/W5 như trên, không tạo suite song song.

## 9. Một Functional Experiment cuối — thiết kế, CHƯA CHẠY

### 9.1 Mục tiêu, entry gates và envelope

Một campaign duy nhất, một primary conversation mới và một exact native CLONE effect. Flow bắt buộc:

`Chat → READ → Tool Execution → Grounded Result → Compare → Select → CLONE → Preview → Confirm → Owner Receipt → Readback → Reload`.

Phân biệt ba kết quả cần chứng minh: **Tool executed** bằng owner observation; **model grounded narrative** bằng chính accepted provider output đối chiếu facts; **business effect** bằng original receipt/readback. `answerOrigin=GEMINI`, deterministic compare rows hoặc screenshot riêng không thay thế hai kết quả còn lại.

**Chỉ mở sau authorization implementation/experiment riêng.** Trước run: W1–W4 green/review xong; normal services/Web của checkout hiện tại; đúng owner Development targets của process được guard; actor/consent/export/free-tier và capacity đúng profile/model được verify privately; required A/B capability/model config tương đương; fixture source hiện tại có đúng Python + Kỹ sư Dữ liệu và scope đủ trong bounded pages. Không chạy nếu model/terms/quota inputs còn mơ hồ, trust boundary không được phép hoặc dependencies boundary chưa sẵn sàng. Reuse stable Development Student; source catalog hiện có chỉ read, tạo đúng một run-owned My Roadmap mới qua native flow.

**Envelope đề xuất để PO duyệt (không phải quyền hiện tại):** ≤12 physically dispatched GENERATE và ≤16 COUNT_TOKENS cho **toàn campaign**, gồm failures/UNKNOWN/qualification calls, không refund/reset. Primary READ+compare dự kiến ≤6 GENERATE, General Chat+Context ≤2; tối đa4 GENERATE còn lại chỉ cho các missing model/project compatibility rows thực sự cần enable, qua existing restricted qualification path đã offline verified. Đây là **technical experiment budget**, không Learner usage quota. Dùng một process/run manifest tại evidence hiện có; total budget gắn run không cộng lại mỗi scenario. COUNT_UNKNOWN vẫn stop dù GENERATE chưa gửi; consumed counts ghi riêng.

Không có đủ allowance/config cho tất cả optional pairs → safe-off pairs chưa qualify, không disable cặp model chính đã qualify ở A hoặc B và không claim full four-model×capability matrix. Required Advanced3.8/3.6 fallback cho capability được bật phải có same-protocol success evidence hoặc valid prior evidence đúng version ở **cả A/B**. Nếu thiếu evidence của required3.6, verdict routing chain PARTIAL và secondary off; PO chọn phương án F05, không silently claim hoàn tất fallback. Operator pairs không được qualify chỉ bằng Companion READ, và ngược lại. A/B có cùng intended/effective capability set; pair tạm off thì off cùng pair ở cả hai tới qualify, còn transient health/quota có thể lệch theo project.

Phân phối compatibility checks nhỏ nhất: reuse successful primary requests trên3.8 A/B, General Chat/Context trên eligible Lightweight A/B; nếu còn thiếu3.6 A/B thì ưu tiên tối đa2 restricted phase requests cùng contract trước bật Secondary;3.1 A/B là tối đa2 requests còn lại **chỉ nếu cần bật**, không benchmark/rerun workload. Không intentionally exhaust Main/quota/HOLD để ép fallback; pre-pin selection order được test offline. Qualification-only pair không tự nâng ENABLED trước kết quả; nếu restricted path chưa hoạt động, W2 sửa đúng path đã có hoặc giữ off và chọn documented alternative, không direct-bypass central manager.

### 9.2 Primary journey và assertions

| Step / input tiếng Việt | Assertion và evidence bắt buộc |
|---|---|
| **1. Chat/admission.** Mở `/my-roadmaps/operator`, login stable Student, consent đúng effective profile. Không tiếp tục historical UNKNOWN conversation | UI tiếng Việt, đúng actor, create/admit một conversation; record trace/conversation IDs, deployed working-tree fingerprint; capability configured không được coi là quota proof |
| **2. READ.** “Tìm trong danh mục NexEdu hai lộ trình ‘Python’ và ‘Kỹ sư Dữ liệu’. Cho tôi biết phạm vi của từng lộ trình; chưa chọn hoặc sao chép gì.” | One broad search (không implicit ROLE_BASED), requested refs resolve từ actual candidates; tool dispatch/search/detail IDs/status/source fingerprint khớp. Đúng Python/Data Engineer dù không đứng đầu; không trộn roadmap khác hoặc private facts |
| **3. Grounded Result.** Đợi completed READ | UI hiện candidates/source links và factual scope từ đúng hai observation sets. Model trả nội dung tiếng Việt có meaning đúng request và refs được cấp. Record safe output/claim-to-source mapping trong controlled, bounded evidence; không raw provider payload/hidden reasoning. Nếu chỉ deterministic fact blocks mà model narrative không đạt, model-quality gate chưa PASS |
| **4. Compare.** “So sánh hai lộ trình vừa tìm về nội dung, thứ tự học và phần nền tảng chung; tôi mới bắt đầu và muốn hướng tới Data Engineer. Chưa sao chép.” | Reuse/revalidate exact pair/fingerprint, không đổi sang AI/ML hoặc Data Analyst. Shared/different Items đúng canonical IDs; scope/order có bằng chứng, suitability recommendation ghi rõ nhận định và giới hạn; không bịa missing curriculum hoặc mastery. Partial page có nhãn, không total-count claims sai |
| **5. Reload/optional one controlled restart trước action.** Sau completed compare, reload; nếu checkpoint/recovery code đổi, restart đúng AI worker hiện có một lần ở safe settled boundary trong cùng campaign | Same source list/context/selection readiness; no extra turns POST hoặc Gemini attempt. Restart-at-settled-boundary không chứng minh mọi crash-during-dispatch window; affected worker-loss gate cần riêng scoped real-process assertion, không rerun provider để đoán |
| **6. Select → CLONE.** “Tôi chọn ‘Kỹ sư Dữ liệu’; hãy chuẩn bị bản sao vào Lộ trình của tôi.” hoặc exact existing UI selection nếu contract yêu cầu | Current conversation/composition revision/displayedSetFingerprint bind `roadmap.data-engineer` từ real catalog. Không lấy title làm commandID, không auto-confirm; không select Python/roadmap sibling. Existing native CLONE lane, không Operator replacement task |
| **7. Preview.** Mở native preview | Owner-generated source fingerprint/title/placement scope khớp source đã chọn, Việt hóa đúng. Không effect trước confirm. Preview stale/expired/revoked chặn confirm và không quietly rebind |
| **8. Confirm.** Click exact explicit confirmation một lần; protected duplicate click assertion dùng same original identity | Một original command/proposal/effect; duplicate submit nếu existing test gọi phải trả same receipt/effect hoặc conflict đúng contract, không tạo plan thứ hai. Không confirm bằng model text/general assent |
| **9. Owner Receipt → Readback.** Đọc original receipt và owned plan qua Learning façade/owner API đúng quyền | Exact actor/source/plan/revision/document/placement counts theo current snapshot khớp receipt. UI chỉ báo lưu thành công sau proof phù hợp. Không infer success từ HTTP202, model message, preview hoặc client state |
| **10. Reload cuối.** Reload conversation và My Roadmap detail | Same plan/source/receipt và final state; no new inference/action/preview/commit POST; same command remains one effect. UI links mở đúng Owner plan, selected source/title không mojibake; safe console/network scan không disclosure |

Nếu exact source title/ID trong catalog Development thay đổi, rebind từ authoritative current source trước run và ghi mapping, không seed/patch canonical business data chỉ để match test. Prompt giữ tiếng Việt và cùng intent; không nhét ID đáp án hoặc ép model tool name trong câu người học để che lỗi hiểu yêu cầu.

**Vietnamese quality assertion trong cùng campaign:** chấm response thực tế của READ/compare và General Chat theo rubric §12.3. Không gọi thêm model để benchmark. Nếu provider dừng ở UNKNOWN thì response quality của phase đó là NOT EVALUATED, không thay bằng mock hoặc response từ request khác. Kết quả chỉ đại diện cho các mẫu đã chạy, không phải chứng nhận chất lượng toàn bộ model.

### 9.3 Smoke và lỗi provider — cùng campaign

- **General Chat:** một câu tiếng Việt đơn giản về một khái niệm công nghệ, không cần data NexEdu; answer GENERAL hợp lý, không tool mutation, không claim đã chạy code; một follow-up chỉ khi nằm trong cùng bounded prompt assertion và không mở budget mới. Không thêm nhiều benchmark questions.
- **Context:** attach explicit allowed public source vừa đọc, hỏi một topic có/không trong source; UI/provider dùng đúng current context, nói thiếu evidence nếu ngoài scope, không export private/premium/LOCAL_ONLY. Assert owner-authorized facts và source refs, không suy long-term memory.
- **Provider failure handling:** không cố gây Google503 hoặc spam request. Dùng targeted transport/service unit fault cases trước campaign cho429/500/503/network/empty/malformed/deadline/lease; ghi rõ **SYNTHETIC**, không provider acceptance. Trong browser có thể read-only reopen historical UNKNOWN để kiểm safe status/reload/no POST; đây là existing-record UI smoke, không fresh503 reproduction. Nếu lỗi thật xảy ra trong primary journey, dùng đúng turn đó kiểm checkpoint/status và stop; journey **FAIL/PARTIAL**, không thay bằng mocked success.
- **Mutation uncertainty:** extend existing deterministic owner/process scenario cho lost ACK/late receipt/replay nếu changed boundary cần chứng minh; dùng one run-owned effect hoặc existing scoped fixture do run tạo và original IDs. Không fault thêm real Gemini request. Một synthetic no-redispatch test bảo vệ code nhưng không chứng minh real owner crash window; report boundary thực đã chạy.

Default single-run command khi tương lai được authorize, opt-in values đã set privately theo test gate:

```powershell
pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/roadmap/learning-companion.spec.ts --grep '^A4 READ discovery and comparison select Data Engineering into a confirmed native CLONE$' --workers=1 --retries=0
```

Đặt `E2E_A4_COMPOSED_CLONE=true` cho đúng process theo existing harness; các provider/model qualification/smoke dùng existing controlled entry/fixture path, không thêm script runner. Không dùng root `pnpm test` vì kéo full unit/architecture/smoke/E2E; không bật CI retry cho live journey. Direct Browser MCP là đường kiểm UI/screenshots; maintained Playwright regression có thể dùng cho primary journey, không chạy lại cùng live journey bằng cả hai chỉ để chụp hình. Lấy screenshots trong **chính một run**, không tạo request thứ hai cho ảnh.

### 9.4 Screenshots, run record và cleanup

Giữ các ảnh review cần thiết trong `docs/ai-agent/evidence/agent-v1-final/`, đặt prefix mới theo run để không overwrite27 ảnh lịch sử:

1. READ completed: Vietnamese input + đúng hai source cards/links.
2. Compare: grounded text, source labels và partial-data notice nếu có.
3. Exact selection và CLONE preview trước confirm.
4. Owner success/receipt + saved-plan link sau confirm.
5. My Roadmap readback/reload đúng source và placements.
6. Provider error/UNKNOWN safe state + reload, chỉ nếu có trong run; có thể dùng ảnh lịch sử đã ghi rõ origin cho historical smoke, không fabricate fresh fault screenshot.

Screenshot không chứa passwords/tokens/headers hoặc user PII; video/trace chỉ retain khi cần và redacted/controlled. Cleanup scratch báo cáo/cache ảnh thừa; **không xóa ảnh evidence PO cần**. Business cleanup chỉ archive đúng run-created plan sau final readback/screenshot theo owner API, record IDs/archive result; unresolved UNKNOWN/operation không delete. Không cleanup stable identities, source catalog, unrelated dirty file hoặc historical receipts/quota. Cleanup failure báo đúng IDs/status, không broad delete.

Ghi một bảng campaign trong Handoff, không tạo ledger khác: command/exit/test executed+skipped, source/deployed fingerprint, verified nonsecret target identity từng owner, fixture IDs, turn→phase request→project/model/bucket→tool call/provenance→selected ref→proposal/command→receipt/readback, actual COUNT/GENERATE totals gồm UNKNOWN, screenshot links và PASS/FAIL/NOT RUN của từng gate. Diagnostics ở controlled boundary; public UI chỉ safe message/correlation ID. Current quota lấy verified capacity path, không cộng historical42/43 hoặc45/46 để suy remaining budget.

### 9.5 Stop rule và phương án B khả thi

Sai source, unauthorized/export leak, duplicate mutation, confirmation bypass hoặc false success → stop affected lane, preserve journal/fence, SAFE-OFF và sửa exact defect offline. Provider503/network UNKNOWN → stop original inference branch, giữ checkpoint/accounting, lookup-only; không lập request khác hoặc xin authorization để bypass uncertainty. Pre-pin thiếu capacity cả pool → wait hoặc PO capacity C/D/E theo Standards, không cắt lượt Learner hoặc reset quotas.

Nếu campaign không xong vì outage, vẫn bàn giao code/contract fixes đã verified và state recovery đúng; **không claim full functional acceptance**. PO có hai lựa chọn cụ thể: (A) giữ technical PARTIAL, chỉ schedule phần chưa chạy trong chính campaign record khi external state thay đổi và authorization phù hợp, không replay UNKNOWN; (B) administrative development closure với affected Agent action safe-off, manual/native roadmap workflow dùng theo quyền hiện có, ghi limitation. B không đáp ứng full Agent journey gate và không được diễn đạt là khắc phục hoàn toàn. Không chạy vô hạn để “săn PASS”; chỉ revisit khi có source fix hoặc external-state change xác định, cùng bounded budget amendment nếu cần.

## 10. Acceptance matrix và điều kiện đóng Agent Core v1

| Gate | Evidence đủ | Không được dùng thay |
|---|---|---|
| **G-TOOLS** | W1 strict protocol/wire/execution tests, phase trace thấy expected tool executed và results tới phase sau; pagination/observed/exact-target negatives | Tool name trong prompt hoặc model đề nghị tool |
| **G-GROUNDING** | Primary đúng requested pair, model-authored supported narrative có citation/target mapping, deterministic facts/canonical-ID compare đúng và source links mở được | GENERAL answer, source refs hiện diện nhưng chọn sai source, service-built facts được gọi là model quality |
| **G-ROUTING** | Effective group đúng intent/state; A/B equal model/capability/config; Main/Secondary candidates qualified đúng enabled boundary, snapshot/pin/accounting/no-retry tests và actual trace đã chạy | Public model availability, defaults3.6 quota, one3.5 response, phase A→B được gọi là in-flight fallback |
| **G-RELIABILITY** | Successful observations retained qua affected error/worker path trong TTL, typed origin/certainty, bounded timeout/health; original-request lookup; changed process/owner boundaries có real dependency evidence khi required | `/readyz=200`, mock tests được gọi là provider/process PASS, 503 được gọi quota |
| **G-CONTEXT/ENCODING/UI** | Bounded conversation continuity và actor isolation; revalidation/retention/identity cases; two confirmed mojibake literals fixed/regressed; Vietnamese round-trip changed path; ordinary READ cards; safe errors/reload/keyboard + screenshots | Strict UTF-8 decoding được gọi là mọi Vietnamese text/DB correct; terminal text dùng suy DB corruption |
| **G-VIETNAMESE** | Mỗi response thực tế được chọn trong campaign chấm theo rubric §12.3; các tiêu chí critical (đúng nghĩa, grounding, trung thực trạng thái) đạt 2/2; tổng ≥10/12 và không có critical fail. Kết quả chỉ áp dụng cho mẫu đã chạy | Một câu có dấu đúng được gọi là model quality PASS; model tự chấm output; một campaign được dùng để chứng nhận toàn bộ model |
| **G-OBSERVABILITY** | Một trace/correlation record nối được BFF → gateway/façade → AI → provider → tool → owner → async worker/checkpoint → receipt/readback; xác định được origin, phase, certainty và outcome mà không lộ payload/PII/secret | Chỉ có `trace_id` ở response hoặc `/readyz=200` được gọi là end-to-end trace; logs chứa prompt/tool result để debug |
| **G-EFFECT** | Full exact SELECT→native CLONE preview→explicit confirm→one effect→original receipt/readback→reload, no extra POST; affected authorization/idempotency preserved | Native-only fixture, proposal, model “đã lưu”, successful read-only reload |
| **G-REVIEW** | Scoped independent source+evidence review không còn Critical/High thuộc remediation; remaining limits rõ owner/disposition | Tự review được gọi độc lập, full security claim từ scoped code review |
| **G-SECURITY/HUMAN/SYSTEM** | Giữ S1/S2/S3 pending/blocker đúng Handoff; actual remediation/old credential rejection nếu được authorize riêng; human criteria PENDING; G1–G4 theo Master | Administrative scope closure hoặc Agent campaign tự đóng security/production/human/G1 |

**Development remediation complete:** W1–W5 source/contracts/focused verification/review hoàn tất, no unresolved in-scope Critical/High, no temp debris/unsafe cleanup. **Functional technical acceptance:** primary journey và required smoke gates thực chạy trên đúng Development boundary; safety assertions không failure; routing verdict ghi theo qualified rows. Không cần full suite/model benchmark và không tuyên bố zero future provider errors.

**Agent Core v1 closure:** PO review Handoff evidence/screenshots và accepted limitations; chọn rõ scoped functional technical closure khi required gates đạt, hoặc administrative development closure + SAFE-OFF khi còn limitation. Không đổi A0–A5 historical verdict thành blanket PASS, không xóa historical UNKNOWN. S1/S2/S3 chưa remediated vẫn chặn **security/unrestricted-serving closure**; explicit development-local disposition không phải security fix. Nếu không có safe serving boundary, functional development evidence cũng không authorize serving. Human/product usefulness remains **HUMAN VALIDATION PENDING**, không yêu cầu PO đóng vai learner/reviewer để unblock technical work.

Sau closure, freeze Agent feature work; chuyển trọng tâm planning/execution hệ thống về G1–G4 **theo Master Product Plan và authorization riêng**, không tự mở stage từ tài liệu này. Status R8/R9/production, provider-money operations và full G1 acceptance không đổi. Không A8/A9, không backlog qualification/optimization vô hạn.

## 11. Planning verification và giới hạn bàn giao

- Đã đọc Master/Handoff/A0–A5/model research và current dirty implementation; source claims có owner/path/line, known repaired defects tách khỏi residual gaps. Tài liệu này là đề xuất implementation, không báo cáo runtime mới.
- Điều phối sáu Luna Max tasks theo ba slot đồng thời: Harness/Tools, Routing và Provider đã trả audit; Context/Recovery đã trả audit; Encoding/UI và final independent architecture review gặp usage limit. Reviewer architecture có initial static feedback về pin/UNKNOWN/model-vs-deterministic evidence trước khi bị dừng, **chưa review toàn bản cuối**. Main tự kiểm phần còn lại; không claim independent final review đã hoàn tất. W5 giữ gate independent review trước acceptance; việc thiếu review toàn bản không che những phương án/acceptance đã xác định.
- Static encoding read57 source files xác nhận valid UTF-8 bytes nhưng tìm được hai literal mojibake; đó là bounded source check, không test runtime/DB. Không credential/private ENV inspection hoặc capacity probe ở lượt này.
- Main self-review đối chiếu toàn yêu cầu A–F với F01–F09/W1–W5: mỗi vấn đề có cause confidence/owner/fix/alternative/risk/AC; giữ một campaign/plan, planned verification không được gọi PASS. Đã sửa sai package/test path trong draft sau đọc actual package manifests: Web=`web-client`, AI policy test dưới `test/agent-core/policies/`.
- Static document checks exit0: strict UTF-8 cả plan/Handoff; mọi relative Markdown link/file tồn tại; plan không trailing whitespace; `git diff --check` exit0 cho tracked dirty tree (chỉ notices LF→CRLF, không fresh code verification). Plan/Handoff vốn untracked được kiểm riêng bằng text/link checks. `git status` giữ các source/test/config modifications có sẵn; task chỉ thêm plan và bổ sung Handoff, không dọn artifact/dirty file không thuộc task.
- Không sửa source/config/test, không migration, provider call, runtime test, DB mutation, commit/push/deploy. Các command ở §8–9 vẫn **NOT RUN**; không runtime, provider, routing matrix, security hoặc technical closure PASS mới từ việc hoàn tất tài liệu này.

### Review bổ sung cho bản UPDATED — 2026-11-05

- Đã đối chiếu bản bổ sung với bản gốc và sửa các điểm mâu thuẫn: UNKNOWN checkpoint không mặc định được expose; F07 là remediation đã xác định chứ không phải lỗi đã sửa; partial UI chỉ được bật qua safe projection có điều kiện.
- Đã làm rõ bounded conversation continuity khác với execution checkpoint và long-term learner memory; không thêm memory store.
- Đã định nghĩa ngưỡng chấm Vietnamese sample và trace propagation qua async worker; hai gate chỉ đánh giá campaign đã chạy, không chứng nhận toàn bộ model/hệ thống.
- Đã đối chiếu tài liệu chính thức về OpenTelemetry, W3C Trace Context, Vercel AI SDK, LangGraph JS, Mastra, Temporal TypeScript và Google ADK TypeScript. Các framework vẫn là reference, không phải dependency được chọn.
- Đây là review tài liệu và nguồn public; không sửa source/config/test, không chạy runtime/provider/DB, không thay đổi authorization hoặc implementation status.


---

## 12. Main bổ sung — Degradation, Memory, Vietnamese quality, Observability và SDK adoption

> Đây là phần bổ sung vào cùng Final Reliability & Functional Remediation Workstream, không phải A8/A9 hoặc W6. Các nội dung được phân bổ vào W1–W5; không tạo feature, tool, database, framework dependency hoặc quyền implementation mới. Mọi thay đổi source vẫn cần PO authorization như §1 và §9.

### 12.1. Phân định trách nhiệm: LLM hiểu ý, code điều phối, Owner bảo đảm sự thật

| Thành phần | Trách nhiệm chính | Không được giao cho thành phần này |
|---|---|---|
| **LLM** | Hiểu ý định ngôn ngữ tự nhiên; xử lý trường hợp cần diễn giải/làm rõ; viết narrative khi có evidence hợp lệ | Tự cấp quyền, tự xác nhận ID, quyết định revision/consent, tuyên bố tool đã chạy hoặc mutation đã thành công |
| **Deterministic application code** | Chọn phase theo state; quản lý budget/deadline; gọi đúng tool; resolve target bằng exact title/approved alias/ordinal từ observed candidates; validate/dedupe/paginate; compare canonical IDs; tạo status và render facts đã xác minh | Tự suy diễn facts không có trong owner data hoặc vượt qua authorization |
| **Course/Learning Owner** | Source of truth; authorization; proposal; revision/fence; confirmation; mutation; receipt/readback | Nhận model output như proof hoặc cho phép AI Service tự ghi vào database owner |
| **Conversation context** | Cung cấp bounded history/context đã settled, đúng actor/conversation, còn retention và phù hợp consent/export policy | Trở thành kho long-term learner memory mới hoặc tự đưa mọi history/checkpoint vào prompt |
| **Execution journal/checkpoint** | Lưu phase, request certainty, observations, counters, recovery locators và effect state theo owner/retention policy | Bị coi là semantic memory hoặc raw context để model tự đọc và quyết định effect |
| **UI/BFF** | Hiển thị state, source, partial result an toàn và thao tác được server cho phép | Dùng local state/model text làm bằng chứng đã lưu hoặc tự POST lại khi reload |

Nguyên tắc thực thi:

- Chỉ gọi LLM cho phần thực sự cần semantic reasoning. Không gọi thêm LLM để phân loại độ phức tạp nếu phase/task state đã đủ; không dùng LLM cho exact ID matching, deduplication, pagination, schema validation hoặc canonical comparison.
- Không đặt mục tiêu cứng “mọi yêu cầu chỉ một lần gọi LLM”. Một lần clarification hoặc grounded synthesis bổ sung có thể cần thiết. Mục tiêu là **ít lần gọi nhất nhưng vẫn đúng contract**, không phải cắt bước bảo vệ.
- Với nhiều target trong một câu, dùng READ loop/capability hiện có để lấy candidates và resolve requested targets; mọi tool call vẫn nằm trong allowlist, phase limit, budget và journal hiện có. Không tạo direct-call path hoặc composite business tool để bypass harness. `requestedRefs` phải được resolve từ owner-returned candidates và giữ tách biệt với `selectedRefs` dùng cho action.
- Exact title, approved alias và ordinal có thể resolve bằng code. Fuzzy/semantic intent không rõ phải hỏi lại; không tự chọn “hai kết quả gần nhất”.
- Model output và tool arguments luôn là untrusted input. Chỉ server/Owner mới xác nhận target, quyền và effect.

#### 12.1.1. Memory boundary của Agent v1

Agent v1 chỉ cần chứng minh **conversation continuity ngắn hạn**, không cần xây long-term memory:

1. **Conversation context:** dùng history/context đã settled của đúng conversation và actor, theo bounded history hoặc summary nếu cơ chế đó đã tồn tại, cùng consent/export policy hiện có; không yêu cầu tạo summary subsystem mới. Chỉ đưa phần liên quan vào phase tiếp theo.
2. **Execution checkpoint:** là state vận hành để resume/lookup, không phải memory để model tự diễn giải. Không inject raw checkpoint hoặc UNKNOWN payload vào prompt.
3. **Learner profile/long-term memory:** không mở thêm vector store, knowledge graph, memory service hay tự ghi nhớ facts về người học trong workstream này.
4. **Isolation/retention:** không trộn context giữa user/conversation; delete/expiry/consent change phải được tôn trọng; reload không biến UNKNOWN thành completed history hoặc replay request.

Acceptance dùng continuity tests hiện có: follow-up trong cùng conversation giữ đúng source/context đã settled; conversation khác không nhận context; UNKNOWN không được đưa vào prompt như kết quả; expired/deleted payload không được khôi phục. Nếu source hiện tại chưa có bounded conversation context đủ an toàn, chỉ tắt việc reuse context cũ và giữ single-turn/native path an toàn nếu có; ghi limitation, không tạo memory subsystem mới để kịp PASS.

### 12.2. Graceful Degradation — hỏng một phase không làm mất phần đã hoàn thành

Degradation là **giảm phần AI nâng cao**, không giảm tính đúng đắn, authorization hoặc receipt. Đây là application-level fallback, không phải tự động đổi model/project hoặc retry request đã UNKNOWN.

| Điểm lỗi | Hành vi tối thiểu được phép | Hành vi bị cấm |
|---|---|---|
| Provider unavailable trước khi có READ observation | Báo AI tạm thời không khả dụng; giữ đường native Catalog/My Roadmap nếu chức năng đó đang sẵn có | Trả lời như thể đã tìm kiếm; tự đổi model/pool sau khi request đã dispatch hoặc UNKNOWN |
| Search/detail đã settled, SYNTHESIZE lỗi | Giữ checkpoint phía server. Nếu READ đã COMPLETED và `readView`/DTO hiện có được phép hiển thị, vẫn render source cards/facts đã validate. Nếu phase provider là UNKNOWN, mặc định chỉ hiển thị safe status; chỉ expose partial facts sau khi W4 triển khai projection allowlist, revalidate actor/conversation/source fingerprint và policy disclosure | Xóa observations; expose raw/hidden checkpoint; tạo narrative không có nguồn; gọi inference mới để thay request UNKNOWN; gắn nhãn partial là completed |
| Compare narrative không đạt nhưng canonical data đủ | Chỉ khi cả hai nguồn có observations đã settled và đủ scope: hiển thị các điểm giống/khác deterministic từ canonical IDs/facts thực sự có, kèm phạm vi/partial notice; bỏ suitability/recommendation chưa có căn cứ | Gọi bảng deterministic là model reasoning; suy diễn thứ tự/độ bao phủ từ page chưa đầy đủ |
| Target mơ hồ hoặc không resolve được | Hỏi một câu làm rõ; giữ candidates/fingerprint còn hợp lệ | Chọn hai kết quả đầu, đoán ID hoặc tự thay target |
| AI lỗi sau khi user đã chọn exact source, trước effect | Chỉ tiếp tục native CLONE/Owner path nếu contract/UI hiện có cho phép độc lập với phase AI bị lỗi và source/actor/revision/consent vẫn hợp lệ; nếu không, giữ trạng thái và báo chưa thể chuẩn bị | Tạo proposal giả, bỏ preview, bypass composition gate hoặc tự xác nhận thay người dùng |
| Confirm/commit/Owner mutation | Chỉ native Owner flow: exact preview, explicit confirmation, fence/idempotency, receipt/readback | Fallback bằng API khác, bypass consent/fence, coi HTTP 202/model text là success |
| Provider GENERATE UNKNOWN hoặc Owner mutation/lost ACK | Lookup original provider request hoặc Owner command/receipt tương ứng; UI báo đang xác minh hoặc chưa xác minh được | POST lại, tạo command/proposal mới, đổi project/model để chạy lại hoặc báo đã lưu |
| Actor/consent/source/revision stale hoặc payload hết TTL | Dừng reuse; yêu cầu resolve/preview mới theo owner policy khi không còn unresolved effect | Phục hồi payload đã xóa hoặc dùng selection của user khác |

**UI state tối thiểu:** map vào DTO/status hiện có nếu đủ; chỉ thêm field khi không thể biểu đạt trung thực bằng contract hiện tại. Người dùng phải phân biệt được: đã đọc dữ liệu; đã đọc một phần; đang tổng hợp; cần làm rõ; AI tạm thời không khả dụng; đang xác minh thao tác lưu; đã lưu và có receipt. Không expose HTTP 503 hoặc raw technical error cho Learner.

Ví dụ copy theo trạng thái, chỉ dùng khi backend state chứng minh đúng:

- `Đã tìm thấy các lộ trình phù hợp, nhưng phần tổng hợp chưa hoàn tất. Bạn vẫn có thể mở từng nguồn để xem dữ liệu đã đọc.`
- `Đang xác minh trạng thái lưu. Vui lòng không gửi lại thao tác này.`
- `Chưa xác định được chính xác lộ trình bạn muốn chọn. Hãy chọn một kết quả để tiếp tục.`

Không hiển thị “đã tìm thấy” nếu search chưa settled; không hiển thị “đã lưu” nếu chưa có Owner proof.

### 12.3. Vietnamese quality — tách lỗi ngôn ngữ khỏi lỗi encoding

F07 đã **xác định và lập remediation** cho encoding/Unicode/truncation; không có nghĩa các lỗi đã được sửa hoặc runtime đã PASS. Cần đánh giá riêng bốn lớp:

1. **Byte encoding:** UTF-8, mojibake, U+FFFD, double-encoding.
2. **Unicode/display:** combining marks, normalization, code-point/grapheme truncation, byte budget.
3. **Static product copy:** label, error, loading, partial/unknown/receipt messages do source/UI định nghĩa.
4. **Generated language quality:** model dùng tiếng Việt có đúng nghĩa, tự nhiên, rõ ràng và đúng trạng thái hay không.

Rubric cho response tiếng Việt trong campaign hiện có:

| Tiêu chí | 0 — FAIL | 1 — PARTIAL | 2 — PASS |
|---|---|---|---|
| Đúng nghĩa | Hiểu sai intent hoặc đảo ý | Hiểu được phần chính nhưng thiếu/nhầm một ý | Đúng intent và phân biệt READ/compare/select/prepare/save |
| Tự nhiên, dễ hiểu | Khó hiểu hoặc dịch literal sai | Hiểu được nhưng gượng/không nhất quán | Rõ, tự nhiên, ngắn gọn vừa đủ |
| Thuật ngữ | Sai tên/khái niệm kỹ thuật | Đúng phần lớn nhưng dùng lẫn lộn | Giữ đúng proper terms; giải thích tiếng Việt khi cần |
| Dấu và hiển thị | Mojibake/mất dấu làm hỏng nội dung hoặc có ký tự thay thế | Lỗi hiển thị nhỏ không đổi nghĩa | Hiển thị tiếng Việt đầy đủ, không cắt hỏng |
| Grounding/truthfulness | Bịa facts hoặc claim không có evidence | Có claim thiếu căn cứ/partial chưa rõ | Claim bám source; nêu giới hạn khi partial |
| State/action honesty | Báo success/complete sai hoặc chỉ dẫn replay mutation UNKNOWN | State wording mơ hồ | Khớp backend/Owner state và hướng dẫn an toàn |

**Ngưỡng PASS đề xuất cho từng response được chấm:** tổng ít nhất **10/12**; ba tiêu chí critical **Đúng nghĩa, Grounding/truthfulness, State/action honesty** bắt buộc đạt **2/2**; các tiêu chí còn lại tối thiểu **1/2**. Bất kỳ false success, sai target, bịa fact trọng yếu hoặc chỉ dẫn gửi lại mutation UNKNOWN đều là critical fail bất kể tổng điểm. Người chấm phải là reviewer không phải model đã tạo response; nếu không có reviewer phù hợp thì ghi NOT EVALUATED, không tự nâng thành PASS.

W4 kiểm static copy bằng assertions trong test hiện có. W5 chấm response thực tế của primary READ/compare và General Chat đã nằm trong envelope; nếu provider dừng UNKNOWN thì mẫu đó là NOT EVALUATED, không thay bằng mock hoặc response từ request khác. Không dùng model tự chấm output của chính nó. Kết quả chỉ đánh giá các mẫu đã chạy, không chứng nhận chất lượng toàn bộ model; không thay `HUMAN VALIDATION PENDING` trong Handoff.

Với Windows/PowerShell, mọi thao tác đọc/ghi source, fixture và Markdown phải chỉ rõ UTF-8; tránh round-trip toàn file qua console/pipeline có code page mặc định. Nếu cần sửa file bằng script, giữ newline/encoding theo repo, kiểm bytes và `git diff`; không bulk replace hoặc auto-heal toàn DB/source dựa trên marker regex.

### 12.4. End-to-end observability — một trace để định vị boundary lỗi

Tái sử dụng `trace_id`/correlation hiện có trước. Nếu context chưa đi xuyên service, dùng W3C Trace Context/OpenTelemetry propagation hoặc cơ chế tương đương; không triển khai telemetry stack mới chỉ để có dashboard.

Các span/logical events cần nhìn thấy trong một journey:

`BFF admission → Kong/Learning façade → AI admission/turn → worker enqueue/dequeue → COUNT_TOKENS → GENERATE → tool dispatch → Course/Learning owner call → checkpoint persist → synthesis/result projection → status poll → Owner mutation → receipt/readback → reload GET`

**Async boundary:** nếu admission và worker chạy ở hai process/thời điểm khác nhau, truyền trace context đã allowlist trong job metadata hoặc tạo span link tới parent context khi dequeue. Ghi nhận enqueue, dequeue, worker start/settlement và original request ID. Trace context chỉ để correlation, không phải actor identity, consent hoặc authorization. Nếu trace bị sampling/drop, vẫn phải có correlation ID/journal locator để tìm event an toàn; không được tạo một trace mới khiến mất quan hệ với request gốc.

Metadata allowlist hữu ích:

- trace/request/turn/job ID; phase; capability; tool name và tool-call ID nếu có;
- provider, model ID, project alias (không phải key), routing group và request pin;
- origin/hop, HTTP status class, typed error category, network code allowlist, abort cause;
- dispatch certainty (`NOT_SENT`/`SENT`/`UNKNOWN`), attempt count, elapsed time và remaining deadline;
- tool/owner outcome, checkpoint state, receipt/readback state.

Không ghi mặc định: prompt, conversation body, user profile, tool arguments, tool results, provider response body, auth headers, API key, URL có credential/query nhạy cảm, host/IP hoặc raw exception message. Nếu cần payload để điều tra, phải có cơ chế opt-in riêng, redaction, quyền truy cập và retention được phê duyệt; không bật mặc định ở production.

Metrics chỉ dùng dimensions có cardinality thấp như provider/model alias/phase/status class/error category. Request ID, conversation ID, user ID và tool-call ID nằm trong trace/log có kiểm soát, không dùng làm metric labels.

**Adoption:** OpenTelemetry JavaScript hiện đánh dấu traces/metrics là Stable, logs còn Development; browser client instrumentation vẫn experimental. GenAI semantic conventions đang ở trạng thái Development. Dùng W3C/OpenTelemetry làm chuẩn propagation và span naming; không buộc thêm package nếu tracing hiện tại đã đáp ứng. Không capture prompt/arguments/results mặc định.

Acceptance bổ sung: từ một trace/correlation record của campaign phải xác định được phase cuối cùng settled, boundary phát sinh lỗi, tool có thực thi hay chưa, worker có nhận job hay không, observation/checkpoint có được lưu hay không, request certainty và trạng thái receipt/readback; trace không chứa dữ liệu nhạy cảm.

### 12.5. SDK/framework adoption gate — chỉ thay khi chứng minh giải quyết đúng lỗi

Kết luận hiện tại vẫn là **không thay Agent Core hoặc thêm framework trong workstream này**. Các lựa chọn sau chỉ là reference cho một spike riêng nếu sau remediation còn defect cụ thể:

| Công cụ và tài liệu chính thức | Giá trị thực tế | Vì sao chưa chọn cho final remediation |
|---|---|---|
| **Vercel AI SDK Core** — [Tool Calling](https://ai-sdk.dev/docs/ai-sdk-core/tools-and-tool-calling) | Zod/JSON Schema tool inputs, step callbacks và multi-step loop qua `stopWhen` | Loop có thể tự phát sinh inference tiếp theo. Không để SDK sở hữu tool execution/retry/journal; nếu chỉ cần schema parsing thì chỉ đánh giá lớp adapter |
| **LangGraph JS** — [Persistence](https://github.com/langchain-ai/langgraphjs/blob/main/docs/docs/concepts/persistence.md) | Checkpointer lưu graph checkpoint theo super-step/thread, hỗ trợ resume/time travel | Có thể tạo graph checkpoint/thread store song song với Companion journal; chỉ đáng thử nếu state machine hiện tại không đáp ứng |
| **Mastra** — [Storage](https://mastra.ai/docs/storage), [Workflows](https://mastra.ai/docs/workflows/overview) | Storage hỗ trợ memory, workflow snapshots, observability và long-running state | Phạm vi overlap lớn với AI conversation/checkpoint; không tạo storage owner thứ hai trong Agent v1 |
| **Temporal TypeScript** — [SDK](https://docs.temporal.io/develop/typescript), [Retry Policies](https://docs.temporal.io/encyclopedia/retry-policies) | Durable workflow/activity, timeout và worker recovery | Activity retry mặc định có thể replay call. Nếu spike tương lai dùng cho Gemini/Owner, phải cấu hình zero automatic retry cho operation không được replay, giữ idempotency/journal; không coi workflow replay là at-most-once side effect |
| **Google ADK TypeScript** — [TypeScript Quickstart](https://adk.dev/get-started/typescript/), [Overview](https://adk.dev/) | Agent, tools và workflow abstractions trong hệ TypeScript | Phải chứng minh tích hợp được central provider routing, A/B project pin, quota accounting, session/context và Owner boundaries; không bypass harness hiện có |

Không chọn framework theo số lượng tính năng. Chỉ mở spike nếu một lỗi đã tái hiện không thể sửa gọn trong kiến trúc hiện có. Spike phải chứng minh:

1. Giải quyết một defect có test/reproducer cụ thể, không chỉ làm code ngắn hơn.
2. Không tạo source of truth thứ hai cho conversation, checkpoint, quota, consent hoặc Owner effect.
3. Không có hidden retry/auto replay; mọi COUNT/GENERATE và side effect vẫn được journal/account đúng.
4. Giữ nguyên provider/project/model pin, deadline, dispatch certainty, UNKNOWN và no-redispatch.
5. Không thay đổi authorization, export policy, exact target, explicit confirmation, fence, idempotency, receipt/readback.
6. Tương thích Node/Nest/TypeScript versions hiện có; license, maintenance, security và upgrade cost được kiểm tra.
7. Có một path pilot nhỏ, đo được, rollback được; không migrate toàn Agent.

Vercel AI SDK có thể hữu ích ở lớp typed tool parsing nhưng không được bật automatic multi-step loop nếu chưa chứng minh giới hạn step, retry, journal và budget. LangGraph/Mastra/Temporal/ADK chỉ được xem xét khi có nhu cầu orchestration/durability đã chứng minh. Gemini REST hiện tại dùng các phase request riêng; không thêm native chat history/thought-signature handling trừ khi chủ động đổi sang native multi-turn FunctionResponse protocol và đã audit call IDs, parts, signatures, retry/accounting end-to-end.

### 12.6. Gắn vào workstream hiện tại — không mở thêm phase

- **W1:** target binding, exact requested refs, bounded candidate ledger, wire parity, grounded READ và bounded conversation continuity; không thêm tool nghiệp vụ/memory store mới.
- **W2:** route theo task state/capability; không thêm LLM classifier call và không âm thầm hạ model group.
- **W3:** deadline, dispatch certainty, checkpoint/recovery, origin diagnostics, async trace propagation và memory/recovery boundary; một retry owner, không hidden SDK/HTTP retries.
- **W4:** read-only/partial UI qua safe projection, safe Vietnamese copy, encoding/Unicode regression và language-quality rubric; không redesign.
- **W5:** dùng đúng một campaign đã được authorize để chứng minh READ → grounded result → compare → CLONE → receipt/readback → reload, đồng thời chấm Vietnamese sample và lấy trace. Không tạo thêm live calls để benchmark.

Các nội dung này làm rõ acceptance của W1–W5 và G-TOOLS/G-GROUNDING/G-RELIABILITY/G-CONTEXT/G-EFFECT/G-VIETNAMESE/G-OBSERVABILITY; chúng **không** thay đổi PO decision, budget, A/B policy, security status, historical verdict hoặc authorization boundary.
