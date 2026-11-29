# NexEdu Research Advisor v1 — Quality Improvement Master Plan

> **For agentic workers:** Khi PO yêu cầu implementation, dùng `superpowers:subagent-driven-development` hoặc `superpowers:executing-plans`, TDD cho thay đổi behavior và independent review trước nghiệm thu. Hiện tại **ANALYZE & PLAN ONLY**; không implementation, migration, LIVE provider, commit/push.

**Ngày:** 2026-11-30 (Asia/Saigon). **Goal:** từ yêu cầu tự nhiên tạo nghiên cứu đáp ứng mục tiêu, có phân tích và đề xuất thực dụng, phân biệt sự thật đã kiểm chứng với suy luận và giả định.

**Architecture:** cải tiến Research V2 tại chỗ: PLAN tạo Research Brief, discovery/analysis theo goal, synthesis tạo report có cấu trúc, review/refinement có giới hạn; PostgreSQL journal và G3 giữ orchestration/recovery hiện hữu. Không thêm agent runtime/framework hay thay provider manager.

**Tech stack:** DeepSeek V4 Flash, Central Provider Manager (CPM), LangGraph.js hiện hữu, NestJS/Zod/shared types, PostgreSQL, Redis, Kafka/outbox, shared report formatter và PDF renderer hiện hữu.

**Spec:** yêu cầu PO trong phiên ngày 2026-11-30; tài liệu này chứa cả design decisions và execution plan, là **master plan duy nhất của scope RQ-01 → RQ-06**. Các plan trước là baseline/provenance; không tạo spec/plan song song. Event-driven Multi-Agent v1 hoãn đến khi PO chấp nhận chất lượng Agent 2. READY của plan không authorize implementation.

## 1. Authority, baseline và giới hạn bằng chứng

- Đọc đầy đủ [AGENT-POLICY](../../AGENT-POLICY.md), [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md), [Architecture Standards §10.4](NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md#104-groq-và-vibi-development-cutover), [Unified checkpoint §§22.13, 23.6, 24.3](AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md), và [Research Final Plan §§4.4–4.7](NEXEDU-RESEARCH-ADVISOR-V1-FINAL-MASTER-PLAN.md). Latest Unified section 24 thuộc Agent 1; Research evidence gần nhất ở §23.6 và Research Final Plan §4.7. Task PO hiện tại mở lại **output quality**, supersede giới hạn UI-only/quality-accepted của lượt §4.6 trong đúng phạm vi này.
- Checkout baseline: HEAD `a0c122df02aaa53595b8f3ca2ed0b330a80e986c`, working tree có nhiều thay đổi sẵn, gồm Research/provider/shared types/UI. Audit dùng **source working tree**, không coi HEAD là toàn bộ source đang xem, không sửa/xóa dirty work.
- Bằng chứng mới của phiên: source inspection, screenshot PO và review subagents; không chạy ứng dụng/test, kết nối DB, đọc credentials, hay gọi LIVE. Screenshot xác nhận triệu chứng: tiếng Việt ở phần bao, English findings với `evidenceRef`, thiếu stack/architecture/implementation guidance, “Tổng hợp nhanh”. Không có task ID/journal/response của **đúng run TOEIC** được thu thập trong phiên; không gán chắc chắn failure code, model output truncation hay trạng thái quota cho run này.
- Historical execution evidence: Final Plan §4.5 ghi report rich PARTIAL `ea3f10cd-419d-49e2-9a14-b491e41d67dc`, first synthesis 20-token placeholder, một repair tạo blueprint/matrix; six tasks có 27 SETTLED DeepSeek calls. §4.6 ghi `815dd184-7821-4aed-bb01-550b59c4d13b`: `PARTIAL / SYNTHESIS_VALIDATION_PARTIAL`, 12 findings, 8 stored sources, quick summary, 5 SETTLED calls. Đây là minh chứng failure mode đã xảy ra, **không phải run TOEIC mới**. Unified §22.13 ghi historical ANALYZE chạm output cap; §23.6 ghi SQL zero-seed COMPLETE. Các ca hẹp chạy được không chứng minh broad-goal quality.
- Kết quả test/build/LIVE cũ chỉ dùng xác định baseline và thiết kế regression, không được coi là verification của thay đổi tương lai.

## 2. Root cause analysis xuyên pipeline

Các đường dẫn dưới tương đối với root. Line anchors là snapshot hiện tại, dùng symbol khi dòng dịch chuyển.

| Stage | Cơ chế xác minh từ source | Hệ quả và giới hạn kết luận |
|---|---|---|
| Admission/context | `research-task.service.ts` giữ original input, consent, task/outbox và V2 journal; runner PLAN payload tại `research-runner.service.ts:2412` gửi goal/context/language/constraints. | Không có bằng chứng yêu cầu gốc đã bị mất ở admission. Giữ snapshot và hash; kiểm trace đúng TOEIC khi implementation được phép. |
| Intent/PLAN | `provider-registry.ts:1692–1722` yêu cầu 1–4 focused questions “without inventing extra out-of-scope subtopics”, 2–6 queries và chỉ ba output flags. Prompt đã cho dùng pretrained knowledge và nói legacy mode chỉ hint, nhưng cùng lúc yêu cầu `researchMode` bằng mode đầu vào; schema chấp nhận các modes hợp lệ, runner dùng mode của plan. `researchPlanV2Schema` tại `learning-research.ts:555` không có brief/audience/success criteria/assumptions/goal-to-query mapping. | Năng lực intent hiện có một phần; không phải hoàn toàn không hiểu yêu cầu. Contract chưa buộc planner biến “làm nền tảng TOEIC” thành các mục tiêu triển khai đầy đủ. Restrictive framing có thể bỏ những chủ đề hàm ý. Contradictory mode instructions cần giải quyết, không chỉ thêm prompt. |
| Query/retrieval | `research-source-reader.ts:583–750` gộp query/subquestion tokens, chọn approved publisher indexes, xếp hạng links/direct approved URLs; đây không phải general web search. Có round-robin publisher, relevant-section extraction và balanced candidate selection sẵn. Runner khoảng `2500–2690` dùng bounded reads. | Queries cải thiện ranking/discovery trong corpus được cấp quyền, không tự tìm được mọi công nghệ/tài liệu. Tăng model calls không khắc phục nguồn nằm ngoài corpus. Cần goal/query provenance và lý do MISS; không thêm search SaaS/framework theo mặc định. |
| Coverage/iteration | Runner `2820–2840` coi question covered khi có **một** SUPPORTED/CONFLICTING claim trỏ evidence tồn tại. Loop `2990–3010` tối đa hai follow-up rounds (ba rounds gồm initial), dừng khi missing IDs rỗng, remaining GENERATE <3, source cap hoặc gần deadline. | Một finding về SQLModel có thể làm câu hỏi backend “covered” dù chưa có auth, API/data flow, scoring hay triển khai. Source count cũng có thể đầy trước khi mục tiêu quan trọng được nghiên cứu. Đây là lỗi metric kiểm soát discovery đã chứng minh từ source; chưa chứng minh đúng trajectory của TOEIC. |
| ANALYZE | `provider-registry.ts:1759–1804` yêu cầu verified claims supported verbatim từ excerpt, nếu không đủ thì INSUFFICIENT; payload có language nhưng system không buộc dịch claim. Artifacts gồm claims/coverage/limitations; không phải report. | Phù hợp làm evidence extraction. Fallback copy claim verbatim nên có thể giữ English/“no evidenceRef…” nếu model đã viết như vậy; boilerplate summary vẫn localized theo input.language. Đây không phải deterministic language failure hay bằng chứng raw citation-ID leak: formatter hiện đổi IDs hợp lệ thành số. Không nên nới evidence analyst thành máy bịa fact; cần synthesis riêng. |
| Adapter/wire prompt | `groq-provider.ts:378–399` dùng chung Chat Completions adapter cho DeepSeek/Vibi. Nó thêm vào system prompt ANALYZE tối đa 1 claim/question dưới 180 chars khi output ≤2k; còn lại tối đa 2 claims/question dưới 220 chars. DeepSeek không gửi `reasoning_effort` trong nhánh này. | Đây là giới hạn nội dung thực trên wire, kể cả PLAN/runner đã cho context lớn. Với câu hỏi backend rộng, 1–2 câu ngắn không đủ giữ techniques/conditions. Không thể khắc phục bằng chỉ tăng SYNTH tokens hoặc đặt effort HIGH mà adapter không truyền. Thay compaction theo goal/criteria trên quality path, không ảnh hưởng Groq/Copilot. |
| Context retention | Runner `3201` chọn tối đa 8 excerpts × 3,200 chars trên high-capacity path; compact retry `3231–3248` chỉ 2 × 400 chars, không có observation. Provider adapter compact lần nữa. Repair dùng 8 × 3,200 nhưng feedback chỉ 6 errors. | Có cơ chế làm mất conditions/counterevidence ở context, và không bảo đảm mỗi goal còn anchors. Không có bằng chứng runtime context window DeepSeek bị đầy trong TOEIC; không gọi mọi compaction là nguyên nhân. Chuyển sang goal-aware packing, giữ original evidence trong journal. |
| SYNTHESIS/output | `provider-registry.ts:1837–1875` đã yêu cầu đúng language, depth, blueprint và recommendations. Nhưng phần lớn contract vẫn xoay quanh findings/status/evidenceIds, citations cho comparison, mode/flag sections. V1 synthesis còn yêu cầu 1–3 items. | Không thể kết luận đơn giản “thiếu prompt yêu cầu báo cáo”. Prompt hiện có yêu cầu hữu ích nhưng thiếu goal-derived output obligations và distinction typed giữa facts/recommendations/assumptions. Cần contract + quality gate, không prompt-only patch. |
| Validation | `research-validator.ts:250–455`: uncited SUPPORTED demote, predicate token overlap cho facts và một số blueprint rationales; COMPLETE yêu cầu cited finding mỗi required question; requested sections chủ yếu được kiểm dưới COMPLETE. Predicate overlap không chứng minh entailment. | Có cả false rejection của rationale tiếng Việt/hợp lý lẫn false acceptance của claim trùng token. Một recommendation tổng hợp không thể bị buộc có nguồn xác nhận toàn bộ thiết kế. PARTIAL cũng cần hữu ích và đúng deliverables; không chỉ COMPLETE mới kiểm report completeness. Giữ citation/rights/ownership hard gates. |
| Repair/fallback | Runner `3280–3400`: validation fail → tối đa một `synth-repair` khi còn >15s; invalid tiếp → `buildSafePartial`. Helper `2330–2408` copy statements từ artifacts vào findings và bỏ blueprint/matrix. Synthesis nonsettled có nhánh partial tương tự. | **Causal mechanism mạnh nhất đã xác minh:** useful candidate có thể bị thay toàn bộ bằng raw evidence findings do một lỗi/section thiếu. Historical §4.5/4.6 xác nhận synthesis/repair chất lượng không ổn định. Không được salvage câu chưa qua safety/grounding; phải giữ section đã validate. |
| Presentation/export | `packages/types/src/learning-research-report.ts:19,133–185` ước lượng substance với mốc 2,800 distinct chars để chọn REPORT/QUICK_SUMMARY; không rút ngắn model result. Shared formatter/renderers đã tồn tại trong dirty working tree (formatter chưa tracked ở HEAD). | Report ít distinct chars có thể được gọi “Tổng hợp nhanh”; threshold không chứng minh nội dung thiếu chất lượng hoặc user muốn quick answer, và chưa xác minh exact UI path của TOEIC. UI không thể tái tạo stack/architecture đã bị mất ở runner. Không mở lại redesign; sửa data/report disposition và bảo toàn R-UI. |
| Budgets/execution | `learning-research.ts:67–96`: 900s, 20 physical/14 generate/10 count/12 logical steps, aggregate 96k input/28k output; PLAN 2k/ANALYZE 4k/SYNTH 8k; 3 discovery rounds, 12 sources, 8 index/14 source reads. `ai-policy.ts:72–79`: research profile 96k input/12k output/90s. | Aggregate 28k có thể không đủ 3k PLAN + analyses + rich synth + refinement dù mỗi call profile đủ lớn. Có các trần chồng nhau; chưa có evidence TOEIC chạm trần nào. Điều chỉnh đồng bộ bounds/admission/reservation, không xóa trần hay áp budget tài chính giả. |

**Kết luận RCA:** source chứng minh contract và control flow ưu tiên evidence findings hơn report goal coverage, fallback có thể phá hủy nội dung synthesis, và kiểm completeness chưa đo giá trị trả lời. Corpus/context/budget là các giới hạn thực có thể khuếch đại vấn đề; mức đóng góp vào đúng run TOEIC vẫn chưa xác minh. Không đổ lỗi cho model, quota hay grounding toàn bộ chỉ từ screenshot.

## 3. Các phương án đã phản biện và quyết định

| Phương án | Trade-off | Quyết định |
|---|---|---|
| Chỉ sửa prompt, tăng tokens, giữ coverage/fallback hiện tại | Ít diff nhưng one-claim coverage và all-or-nothing discard vẫn còn; không có durable quality state. | Loại làm giải pháp chính; prompt/budgets là phần của contract fix. |
| Bỏ grounding, cho viết report tự do rồi gắn nguồn cuối | Dễ tạo nội dung dài nhưng citations có thể không hỗ trợ facts; recommendations giả dạng xác minh. | Loại. Cho suy luận có nhãn, giữ fact provenance và hard safety gates. |
| Thay framework hoặc triển khai Event-driven Multi-Agent | Tăng coordination/recovery surface, không sửa trực tiếp user-report contract. | Hoãn theo PO. Giữ LangGraph/runner/CPM. |
| Brief + goal coverage + structured report + conditional review/refinement trong V2 | Thêm vài contract/model steps và latency; giải quyết tận gốc control flow và report product. | **Chọn**. Thay đúng Research path, tái dùng persistence, readers, formatter và source guards. |

Minimal input không đồng nghĩa tối đa scope: infer outcome/audience, đưa assumptions ngắn, ưu tiên MVP. Không tự giả định TOEIC startup có team/timeline/ngân sách cụ thể như fact. SSRC mặc định là nghiên cứu sinh viên khả thi, nêu cách hiểu từ viết tắt; chỉ hỏi khi cách hiểu khác làm kết quả không còn có ích. Không bắt user chọn stack hay report outline. Explicit exclusions và ngôn ngữ user thắng inference.

## 4. Pipeline mục tiêu và contracts

`admit/snapshot → PLAN(brief+goals+query map) → RETRIEVE/VERIFY → ANALYZE(goal packets) → assess goal coverage → targeted discovery (bounded) → SYNTHESIZE(report draft) → deterministic validation → conditional semantic REVIEW → REFINE if needed → validate → persist canonical report → Web/Markdown/PDF`

### 4.1 RQ-01: Intent contract

Trong `packages/types/src/learning-research.ts`, thêm `researchBriefV1Schema` / `ResearchBriefV1`:

- `version:1`, `objective`, `audience`, `language:'vi'|'en'`, `scope`, `exclusions`, `assumptions:[{id,text,basis:'USER'|'INFERRED'}]`, `deliverables` và `goals` (1–8).
- Goal `{goalId,question,priority:'CORE'|'SUPPORTING',answerCriteria:string[],evidenceNeeds:string[],deliverableIds:string[]}`. Criteria mô tả nội dung cần trả lời, không là số nguồn/trang. Mỗi deliverable ID phải được một goal sở hữu.
- `queryPlan:[{queryId,goalIds,query,publisherFamilies,purpose}]` tối đa 12; mục đích gồm landscape/capability/tradeoff/implementation/gap. English technical queries được phép; report theo `language`.
- PLAN tạo brief và outputProfile trong **cùng call**, không thêm classifier mặc định. `ResearchPlanV2` thêm optional `brief`; quality-enabled writer bắt buộc có brief qua refinement schema riêng; legacy reader vẫn nhận plan cũ. V2 questions tăng tối đa 8, queries 12, publisher families 8; không nâng legacy `RESEARCH_GRAPH_BOUNDS`. `initialActions` giữ 2, mỗi tool batch tối đa 4 goal IDs; tất cả goal đều vào scheduler, không cắt đuôi.
- Runner V2 hiện lưu `initialActions` nhưng initial retrieval tự chạy `runBoundedRetrieval`, không thực thi danh sách như V1 graph. Quality path giữ deterministic initial retrieval từ queryPlan; không sinh hai nguồn lệnh cạnh tranh. PLAN `initialActions` chỉ compatibility projection; goal/query scheduler là authority cho V2 và phải được test trực tiếp.
- Coi mode là compatibility hint; inferred deliverables từ brief là authority cho quality path, không còn ép mode đầu vào trong prompt. Output profile đủ flags nhưng không phải toàn bộ report contract. Schema/normalizer/input payload/projection phải cùng truyền brief/context, không strip silent optional fields.
- Mọi quality step input có server-issued `qualityVersion:1`, bind với task journal/currentIntent và canonicalStep metadata. PLAN input nhận marker trước khi brief tồn tại; registry/adapter chọn schema/prompt theo marker đã xác thực, không dựa model provider name, goal regex hoặc user-supplied flag. Legacy input thiếu marker giữ behavior hiện hành; CPM reject marker/journal mismatch.
- Canonical mapping quality path: `goalId === questionId` (một goal/một subQuestion); queryPlan `goalIds` tham chiếu đúng IDs đó, deliverableIds trỏ deliverables tồn tại. Reader schemas nhận superset 8 IDs nhưng legacy writers vẫn validate ≤4 theo bound cũ. Phải cập nhật đồng bộ `researchPlanV2Schema`, `researchObservationV1Schema` supported/missing ID arrays, PLAN/DECIDE/ANALYZE/SYNTH input schemas và provider JSON schemas, plan/action/artifact/synthesis normalizers, runner `requiredQIds`/observation, CPM evidence/intent projections. Action batch schema vẫn ≤4 IDs, chia batch thay vì truncate. Quality packet/coverage giữ đủ 8 goals xuyên resume; regression pin goal thứ 5–8 tới report.
- Nếu intent không thể tạo scope hữu ích (ví dụ “nghiên cứu cái đó” không có referent), trả clarification bằng ngôn ngữ user qua cơ chế hiện có, không chạy discovery vô nghĩa. Các case mẫu không cần hỏi lại.

### 4.2 RQ-02: Goal-driven discovery và analysis

Tạo `research-quality.ts` trong domain hiện hữu làm nơi chứa pure logic coverage/packing; không xây planner service thứ hai. Interfaces:

- `assessResearchGoalCoverage(brief: ResearchBriefV1, artifacts: readonly ResearchStepArtifactV2[], evidence: readonly ResearchEvidenceV1[], report?: ResearchReportDocumentV1): ResearchGoalCoverageV1[]`.
- Coverage `{goalId, evidenceState:'UNRESEARCHED'|'PARTIAL'|'SUFFICIENT'|'CONFLICTING'|'UNAVAILABLE', answerState:'MISSING'|'PARTIAL'|'ANSWERED', missingCriteria, evidenceIds, searchedQueryIds, stopReason?}`. Answered và evidence sufficient là hai trục độc lập; recommendation có thể ANSWERED nhưng empirical comparison vẫn UNAVAILABLE.
- `selectResearchContextForGoals(args: {brief: ResearchBriefV1; coverage: readonly ResearchGoalCoverageV1[]; artifacts: readonly ResearchStepArtifactV2[]; evidence: readonly ResearchEvidenceV1[]; maxInputTokens: number}): ResearchGoalContextPacketV1` trả packet `{brief,goalPackets,omissions,estimatedInputTokens}`; mỗi goal packet chứa goal/criteria, anchors và relevant analyzed assertions. Dùng existing tokenizer, relevant section scorer và publisher balance. Ưu tiên CORE chưa trả lời, preserve version/conditions/contradictions; không chỉ top-N toàn cục. Trước synthesis, mỗi CORE goal có packet hoặc explicit gap.
- Extend artifacts bằng optional `goalAssessments` (criterion-level answered/missing, anchors, contradictions) và `recommendationSeeds` (labeled inference, không verified claim). ANALYZE tiếp tục trích facts, buộc output prose đúng language, không xuất internal IDs trong statement; IDs nằm typed fields. Model coverage là input, server kiểm IDs/criteria/rights; không tin tự nhận SUFFICIENT.
- Mỗi vòng discovery chọn missing **criteria**, diversify publishers theo goal, chọn lại relevant sections của tài liệu đã lưu trước khi fetch thêm. Giữ query→candidate→read→artifact mapping và số read debit. Không đủ corpus thì ghi UNAVAILABLE có lý do, không nói “không tồn tại” hay bắt user tìm source như điều kiện dùng cơ bản.
- Giữ readers manifest/SSRF/DNS/redirect/MIME/size/license/immutable GitHub safeguards. Catalog chỉ làm học liệu/skill links, không là bằng chứng capability của NestJS/FastAPI hay năng lực đi làm. Lọc SUPPORTED/PREVIEW khỏi prose, vẫn giữ exact mapping/provenance nội bộ.
- Không thêm search API/billing mới. Broaden approved official indexes/section coverage trong publisher hiện hữu khi regression chứng minh miss. URL do model đề xuất chỉ candidate; server authorize/fetch/verify mới thành evidence. Nếu một publisher mới cần processing/license rights ngoài quyền hiện hành, giữ gap và tách approval đó; không chặn implementation của pipeline.

### 4.3 RQ-03/RQ-05: Evidence và report là hai sản phẩm khác nhau

Giữ `ResearchEvidenceV1`/artifact là internal research state. Thêm optional `reportDocument: ResearchReportDocumentV1` vào `ResearchResultV1`; quality path bắt buộc field này, historical reports tiếp tục dùng legacy formatter. Không thay API envelope/start/cancel/ownership contract.

`ResearchReportDocumentV1` gồm `version:1, language, title, summary, summaryAssertionIds, disposition:'REPORT'|'QUICK_SUMMARY', sections, assertions, assumptions, materialLimitations`. Section `{sectionId,title,goalIds,blocks}`; blocks là union paragraph/list/table dùng plain text và `assertionIds`, không raw HTML, arbitrary Markdown links hay model-generated reference URLs. Mỗi assertion có `assertionId` duy nhất; basis references phải tồn tại, không cycle; assumption IDs dùng cùng IDs của brief hoặc declared assumptions mới có basis. IDs internal chỉ server format thành numbered citations. Tables tối đa 8 cột/24 hàng, sections tối đa 12, assertions tối đa 80, document serialized text tối đa 64k chars. Server sinh references từ assertion anchors, giữ attribution/license, date và version.

Assertion union:

| kind | Bắt buộc | Cách hiển thị và kiểm |
|---|---|---|
| `VERIFIED_FACT` | `text`, `goalIds`, `evidenceAnchors:[{evidenceId,locator,quote}]`, scope/version | Quote phải nằm trong stored authorized excerpt và phù hợp version; IDs/locators thật. Model review đối chiếu nghĩa khi claim quan trọng; lexical overlap chỉ signal, không proof. |
| `INFORMED_RECOMMENDATION` | `text`, `goalIds`, `rationale`, `basisAssertionIds`, `assumptionIds`, `tradeoffs` | Có thể không có direct citation xác nhận toàn bộ thiết kế. Basis có thể là facts hoặc stated model knowledge; nếu không có facts phải nêu cơ sở chưa kiểm chứng. Không bịa capability/price/benchmark trong rationale. |
| `ASSUMPTION` | `text`, `goalIds`, `basis:'USER'|'INFERRED'` | Phân biệt user constraints và giả định do agent chọn; impact và điều kiện đổi recommendation ghi trong report. |

Prose dẫn nhập/kết luận cũng phải liên kết assertions khi chứa substantive factual claims; không để table/list/summary thành đường vòng bypass grounding. Không yêu cầu citations cho cấu trúc câu hoặc reasoning thuần túy. Không lấy token overlap làm hard reject rationale của recommendation. Validator vẫn reject fabricated IDs/URLs, source/version mismatch, prompt injection, disallowed content/export. Exact quote chỉ chứng minh anchor tồn tại, không tự chứng minh entailment.

Report outline suy ra từ mục tiêu. Với TOEIC: (1) cách hiểu bài toán và MVP, (2) FE/BE/DB stack chính + alternative/tradeoffs, (3) component/request/data flow, (4) kỹ thuật auth/roles, question bank, listening assets, test attempts/timer/scoring/progress, (5) data entities/API boundaries và server-authoritative scoring, (6) testing/security/deployment/observability, (7) các bước triển khai và những quyết định cần đánh giá tiếp. Kiến trúc là **đề xuất**, không claim tài liệu chính thức endorse toàn hệ thống, không cam kết official TOEIC certification hoặc quyền sử dụng nội dung thi.

Legacy fields `summary/findings/blueprint/comparisonMatrix` được server project từ assertions/sections phù hợp để giữ handoff/readers cũ; không gọi model viết hai report độc lập. Recommendation không bị map thành SUPPORTED fact. `buildResearchReportSections` đọc document mới trước, legacy fallback sau; Web, Markdown và PDF dùng chung projection này. Source map/section order/numbered citations và caveats giống nhau sau reload; khác biệt pagination/toolbar được phép.

Quality path đặt `disposition=REPORT` cho mục tiêu nhiều phần, kể cả hữu ích nhưng evidence PARTIAL. QUICK_SUMMARY chỉ do brief xác định yêu cầu hẹp/trả lời ngắn và deterministic goal/anchor completeness gate xác nhận đủ câu trả lời; semantic REVIEW vẫn theo điều kiện §4.4, không phát sinh call ngầm để phân loại. Không suy từ synthesis failure hay char/page count. Legacy reports giữ heuristic cũ; không rewrite lịch sử hay thổi phồng report mỏng thành full report. R-UI-01→07 giữ composer, request continuity, phases, cancel/UNKNOWN, reduced motion, reading surface, responsive actions, safe Markdown, A4 fonts/footer, background sessions và handoff hiện hữu.

### 4.4 RQ-04: Review/refinement, validation và fallback

- Hard validator kiểm schema/IDs/anchors/rights/version/ownership trước; draft chưa safe không expose. Tách hard errors khỏi `qualityIssues:[{goalId?,criterionId?,code,severity,repairAction}]` và evidence gaps. Missing optional evidence không làm toàn bộ report invalid.
- Một semantic REVIEW call cho broad/multi-goal/report request, mọi draft có CORE gap/contradiction/language mismatch hoặc recommendation thiếu basis; narrow factual answer chỉ bỏ REVIEW khi deterministic goal/anchor checks đủ **và** answer là trích dẫn trực tiếp giữ nguyên điều kiện/ngôn ngữ, không có inference/translation mới. Cross-language paraphrase phải review meaning. Không review mọi stage, không “judge says PASS” thay PO UAT.
- Thêm schema `research.review.v1`, output `ResearchReportReviewV1` gồm goal criterion verdicts, unsupported assertion IDs, language/contradiction/actionability issues và action `ACCEPT|REFINE|RESEARCH_GAP`. Reviewer nhận original request + brief + draft + goal-balanced evidence; không chỉ summary/model self-score. Cùng DeepSeek qua CPM, không direct SDK. Review là step durable dưới phase `SYNTH` để giữ G3/polling contract.
- Tối đa 2 refinement calls. Một controlled return-to-discovery sau review được phép, dùng **chung** remaining discovery rounds/read budgets; chỉ khi thiếu nguồn factual CORE cần thiết. Synthesis rewrite không được biến absence of evidence thành empirical fact. Refine nhận exact issue IDs, sửa relevant sections, giữ safe sections và anchor mappings; validate lại mỗi candidate.
- Một schema repair tối đa trong toàn workflow, dành cho settled malformed/invalid output có certainty rõ. Repair khác refinement nhưng cùng finite call pool; không retry schema failure vô hạn, không dùng replan đổi task để reset bounds. Nếu transport invalid đã SENT/UNKNOWN: lookup/recovery original request, **không** gửi repair/replacement như thể NOT_SENT.
- Best safe draft được checkpoint theo revision/hash. Cuối bounds/deadline: trả bản tốt nhất đã validate với local material caveats, không thay bằng toàn bộ raw claims. Nếu chỉ có một số safe sections, assemble useful PARTIAL theo brief và đánh dấu các mục chưa trả lời. Nếu chưa có synthesis nào safe, chỉ dùng schema repair/refinement còn được phép trong suffix đã reserve; **không thêm recovery synthesis ngoài envelope**. Hết suffix mà chưa có safe draft thì trả evidence-only partial rõ ràng chưa hoàn tất nghiên cứu, không hứa full report và không tự gọi đó là quick answer. Không publish unsafe candidate để tránh empty response.
- Zero evidence: model-only advice có nhãn rõ, không VERIFIED_FACT/citation giả, provenance `MODEL_ONLY_ADVISORY`, status `INSUFFICIENT_EVIDENCE`. Một vài goal thiếu evidence: giữ recommendations và useful report, technical PARTIAL nếu CORE factual criteria chưa đáp ứng. COMPLETE, số nguồn và số trang không là quality verdict.
- Diagnostics/repair errors/`evidenceRef`/SUPPORTED/PREVIEW không vào prose. Dùng typed projection + generation instructions + semantic review; regex chỉ detector phụ, không là disclosure guarantee. Tên công nghệ user đang nghiên cứu và ví dụ kỹ thuật hợp lệ vẫn được phép xuất hiện.

## 5. Model calls, budgets và durable execution decisions

Chất lượng là mục tiêu; các giá trị dưới là **technical bounds khởi đầu có thể đo/điều chỉnh**, không token/call targets, wallet, credit hay campaign budget. Không đặt mục tiêu latency cắt nội dung; ghi actual latency cho PO. Không tăng profile vượt model capability đã cấu hình.

Đây là capacity design cho pipeline mới, **không phải kết luận TOEIC cũ chạm budget**. Full finalization suffix mới có allocation tới 50k output, lớn hơn aggregate 28k cũ; vì vậy chỉ thêm reviewer/refiner mà không đổi aggregate contract sẽ tự tạo failure mới. 512k/128k và retrieval headroom là engineering starting ceilings, chưa benchmark chứng minh cần dùng hết. RQ-06 ghi actual usage/coverage/stop reasons; chỉ tăng tiếp nếu thấy criterion cần thiết bị đúng bound chặn sau khi đã sửa prompt/packing/schema, không tăng vì report kém một cách chưa rõ nguyên nhân. Không hạ ceiling nếu khiến regression chất lượng đã đạt bị mất.

| Bound | Quality path đề xuất | Rationale/enforcement |
|---|---|---|
| Model | DeepSeek V4 Flash, profile/consent và gateway snapshot hiện có | Không thay keys/model/provider hoặc Learning Copilot; giữ gateway portability. |
| Per-call input | ≤48k packed input tokens, ≤96k configured profile ceiling; payload ≤256k bytes | Đo serialized payload thực, gồm schemas/instructions; pack theo goal, giữ reserve output/context theo adapter. Request lớn split ở goal packet, không giảm còn 2×400 chars mù. |
| Output allocation | PLAN 3k; ANALYZE 4k; DECIDE 1.2k; SYNTH/REFINE/REPAIR 12k; REVIEW 2k | Dùng 12k profile hiện có cho report; không cần stress-test hết context để bắt đầu. Reserve output riêng trước analyses, kiểm parser/field/byte caps tương ứng. |
| Aggregate ceiling | 512k input, 128k output tokens/task; ≤24 GENERATE, ≤8 COUNT, ≤32 physical calls; ≤24 logical steps | Bao phủ 1 PLAN + ≤10 ANALYZE + ≤3 DECIDE + 1 SYNTH + 1 REVIEW + ≤2 REFINE + ≤1 REPAIR (≤19 GENERATE); remaining headroom cho adaptation có bằng chứng, không yêu cầu dùng hết. Physical/count/generate đều atomic accounting, không gọi COUNT nếu adapter không cần. |
| Retrieval | ≤4 rounds tổng cộng; ≤16 index GETs/28 source GETs/24 retained evidence/3 catalog reads, concurrency giữ 2 | Có reserve cho gap sau review. Không tăng tất cả reader limits vô hạn; bound bytes, candidate count và per-source excerpt giữ source policy. |
| Time | Hard task deadline 1,200s; PLAN/ANALYZE ≤60s, DECIDE ≤30s, SYNTH/REFINE ≤90s, REVIEW ≤60s; GET 8s | 19 call worst-case không bảo đảm vừa deadline: scheduler dừng sớm theo **remaining time**, reserve finalization; WAIT_CAPACITY không gia hạn deadline. Best draft giữ được khi partial. |
| Reservations | Trước exploratory step giữ **toàn suffix còn có thể dùng**: 1 SYNTH + 1 REVIEW + 2 REFINE + 1 REPAIR; tối đa 5 GENERATE/5 logical/50k output/240k packed input/420s call time +30s checkpoint margin; physical/count reserve theo adapter (DeepSeek hiện không COUNT; portability tối đa 10 physical nếu từng step cần COUNT) | Khi phase đã hoàn tất, chỉ reserve phần suffix chưa dùng; không đòi gọi hết. Discovery dừng trước khi xâm phạm suffix. Không lấy fixed `now+15s` làm proof đủ runtime; deadline/capacity/UNKNOWN vẫn có thể buộc safe PARTIAL. |

RQ-01 định nghĩa `qualityVersion:1` và snapshot bounds mới vào existing V2 journal; reader hỗ trợ absence (legacy) và quality field (new), `boundsVersion='research-quality-bounds-v1'`. Không đổi `engine='LANGGRAPH_V2'` hoặc rewrite old metrics. Store `brief`, `goalCoverage`, `drafts` (best + current, tối đa 2), `review`, refinement count, selected anchor IDs, omissions, step dependencies/payload hash trong optional `quality` object. Artifacts lớn vẫn thuộc 7-day payload/30-day metadata retention hiện hành, không lưu raw chain-of-thought. Assert serialized journal size ≤1MiB; overflow giữ best safe draft và các anchor/obligation bắt buộc, không bỏ accounting/SENT/UNKNOWN hoặc âm thầm cắt citations; nếu không thể fit thì dừng với safe partial.

Thêm `RESEARCH_QUALITY_BOUNDS_V1` và `resolveResearchExecutionBounds(journal: ResearchExecutionJournalV2): ResearchExecutionBounds`; **không sửa hằng V2 cũ rồi áp ngược lên jobs lịch sử**. Journal không quality dùng đúng legacy bounds; quality version/limits không nhận từ user/model. Resolver được dùng đồng nhất tại task initialization/deadline, runner reservation/adaptation/read scheduling, CPM `assertResearchV2DispatchBudget`/request provenance và validator; shared readers chấp nhận superset (24 evidence/8 goals) nhưng writer validate theo snapshot đã pin. Gate regression phải chứng minh old task vẫn 900s/20 physical/96k input/28k output và new task nhận bounds §5, không phụ thuộc config đổi sau admission.

Authoritative dispatch fence enforce `min(immutable admission bounds snapshot, current runtime hard safety cap, applicable provider/grant cap)` cho từng dimension; runtime có thể hạ cap an toàn, không tự nâng snapshot. COUNT reserve cả prospective GENERATE như hiện có. CPM transaction kiểm logical-step debit/unique stable step IDs và cumulative reservations **trước** dispatch, vì `maxLogicalSteps` hiện chỉ là declared bound chưa được enforce tương ứng. Cùng resolver kiểm per-call prepared output để 12k synthesis quality không bị legacy 8k check reject. Unknown bounds version/marker hoặc intent mismatch fail closed; source test phải bắt việc chỉ tăng runner constants nhưng dispatch fence vẫn dùng legacy.

24 retained evidence không đồng nghĩa được cắt result còn 12 nguồn: widen reader superset `researchResultV1Schema.sources`, observation evidence arrays, claim/source/blueprint reference arrays, `researchHandoffV1Schema` accepted refs, view schemas và validator canonical source count lên 24; enforce **legacy writer ≤12 / quality writer ≤24** từ bound snapshot. Source hydration lấy union tất cả actually cited document assertions và compatibility fields, không silent slice. Test document cite 13–24 nguồn qua stored readback, handoff và cả ba exports; historical row/old writer vẫn ≤12. Nếu report reference count vượt snapshot thì reject/repair sections có kiểm soát, không xóa citation để fit.

Mọi stage qua `executeV2Step` và CPM, intent/debit trước I/O, artifact commit bằng lease/writer generation/epoch/revision/cancel fence. Review/refine có stable IDs và dependency hashes. Resume dùng settled artifact, không repeat call. Changed evidence/brief invalidates dependent review **trong task mới có quyền**, không replay uncertain original. Preserve PostgreSQL owner isolation, Redis permits, Kafka/outbox idempotency, rights/export recheck, usage/cost missing semantics và original UNKNOWN reservations. Accounting là thực tế, không thêm spend ceilings cho DeepSeek.

## 6. Implementation work packages (chỉ thực thi khi PO yêu cầu)

Dependency: **RQ-01 → RQ-02 → RQ-03 → RQ-04 → RQ-05 → RQ-06**. RQ-05 contract shapes chốt ở RQ-01/03; RQ-05 là integration/export closure. Không commit tự động. Mỗi package thực hiện RED → minimal change → GREEN → review; không dùng mocked evidence như LIVE PASS.

### RQ-01 — Research Brief, intent và compatible state

**Files:** `packages/types/src/learning-research.ts`, `packages/types/src/index.ts`, `services/ai-service/src/infrastructure/llm/provider-registry.ts`, `services/ai-service/src/learning-research/research-task.service.ts`, `research-runner.service.ts`; connected schemas/normalizers trong provider registry. Tests: `packages/types/test/research-provider-pin.test.ts`, AI `research-v2-foundation.test.ts`, `research-v2-engine.test.ts` và adapter `deepseek-portability.test.ts`.

**Produces:** `ResearchBriefV1`, quality/bounds optional fields; PLAN brief + mapped goals, explicit language và preserved original context. V2 widened bounds chỉ áp dụng quality writer; read old V1/V2 rows không bị strict schema reject.

- [ ] RED: natural TOEIC input không seeds/stack/format → brief có CORE FE/BE/data/architecture/delivery criteria; inferred assumptions không thành user facts; explicit Python/SQLite/no-cloud overrides được giữ. “Tìm hiểu Multi-Agent” không cần clarification. Pronoun-only request có clarification. Verify old journal parse và unknown quality version fail closed.
- [ ] Implement types → provider input/schema/normalizer → planner prompt → journal initialization/snapshot. Dùng deterministic validators cho dangling IDs và coverage of explicit constraints; invalid PLAN được một bounded schema repair khi safe, không chạy với guessed malformed brief.
- [ ] GREEN targeted suites và types build; review prompt/schema parity A/B gateway, no credential/profile change. Gate: brief truyền xuyên next stages, không bị strip.

### RQ-02 — Goal coverage, retrieval allocation và evidence retention

**Files:** create `services/ai-service/src/learning-research/research-quality.ts`; modify `research-runner.service.ts`, `research-source-reader.ts`, `publisher-manifest.ts` chỉ khi official-index gap đã chứng minh, `packages/types/src/learning-research.ts`, connected provider ANALYZE/DECIDE schemas. Tests extend `research-v2-engine.test.ts`, `research-foundation.test.ts`, `research-github.test.ts`, `research-wp1-safety.test.ts`; add colocated-domain `test/learning-research/research-quality.test.ts`.

**Wire-prompt scope:** `services/ai-service/src/infrastructure/llm/groq-provider.ts` và `test/infrastructure/llm/deepseek-portability.test.ts`: quality ANALYZE bỏ one/two-short-claims cap, thay giới hạn criteria/packet/output có kiểm soát; legacy Groq/Companion/Operator payload giữ nguyên. `provider-registry.ts` normalization không được `.slice(0,4)`/`.slice(0,6)` loại silently goal/query mới. Không gửi effort parameter DeepSeek chưa được profile/adapter hỗ trợ.

**Consumes:** brief + evidence/artifacts. **Produces:** criterion coverage, goal-balanced packets/query lineage và durable gap-driven iterations.

- [ ] RED: một supported fact không cover toàn bộ broad backend goal; 12 irrelevant sources không complete; empty source cho CORE vẫn kích targeted search dù goal khác đủ; eight goals đều được scheduler xử lý qua batches ≤4; new docs bị private URL/injection/unsupported license không thành evidence. Contradictory/version-specific anchors sống qua packing.
- [ ] Implement pure coverage/context functions, update loop stop conditions và bounded read allocation. Expand V2 evidence cap đồng bộ artifact/schema/observation/source arrays; không sửa legacy limits để lách validation. Relevance/quality metadata không expose user. Budget accounting cho cached read không thành hidden network read.
- [ ] GREEN suites; review no repeat reads/settled attempts, no source-family starvation và catalog capability misuse. Gate: loop dừng vì tiêu chí goal hoặc finite stop reason, không vì source-count success.

### RQ-03 — Synthesis thành report và typed provenance

**Files:** types + registry + runner + `research-validator.ts`, `research-quality.ts`; tests `research-wp3-product.test.ts`, `research-v2-engine.test.ts`, `research-quality.test.ts`, shared report tests.

**Consumes:** brief/coverage/goal packets. **Produces:** safe `ResearchReportDocumentV1` và compatible `ResearchResultV1` projection.

- [ ] RED: TOEIC evidence chỉ xác nhận capabilities riêng lẻ vẫn tạo recommendation stack/architecture có rationale và assumption; không cần nguồn xác nhận nguyên kiến trúc. Trái lại invented benchmark/feature/version trong recommendation bị bắt. Vietnamese report không copy English absence-of-evidence claims; every CORE criterion có answer hoặc material gap.
- [ ] Implement structured report schema, renderer-safe blocks/assertions, 12k synthesis allocation, server source hydration và validator phân biệt hard error/quality gap. Missing optional evidence giữ useful sections, không auto-dump artifacts.
- [ ] GREEN grounding/citation/version/provenance/normalizer regression; review facts trong summary/tables/blueprint không bypass assertion validation. Gate: recommendations có thể sống cùng PARTIAL và không bị quảng bá thành verified facts.

### RQ-04 — Conditional review, refinement, bounds và durable recovery

**Files:** runner/quality/validator/types/provider registry; `ai-capability.service.ts` schema allowlist/phase/admission/provenance projections; `qualification/vibi-qualification.ts` supported schemas nếu cần; existing qualification authorization vẫn giữ route/rights. `research-task.service.ts`, `research-recovery.ts`, G3 worker interfaces chỉ sửa nơi cần snapshot/limits mới, không đổi lifecycle ngoài Research. Tests `research-v2-engine.test.ts`, `research-v2-runtime.database.test.ts`, `research-wp2-runtime.test.ts`, CPM/portability tests.

**Consumes:** safe draft + coverage. **Produces:** durable review/refine steps, best draft, quality bounds and bounded finalization.

- [ ] RED: valid-schema report thiếu FE/backend steps bị review REFINE; good narrow report skip reviewer; broad report always review; review requests gap discovery nhưng round cap không reset; max 2 refines/1 repair; known settled malformed output khác UNKNOWN transport; reserve đủ finalization; best safe sections giữ sau later failure.
- [ ] Implement `research.review.v1` qua CPM và new stable step IDs; optional quality state; atomic counters/bounds và aggregate reservations ở mọi admission/read/call. No artificial billing/wallet. Existing route-bound consent/data export must include report/review payload. Reader-binary compatibility trước enable writer.
- [ ] GREEN unit/fault tests; future authorized Development PG/Redis/Kafka test kill/resume after review settlement before checkpoint, duplicate delivery, cancel-vs-refine, late result, WAIT_CAPACITY, expiry and original SENT/UNKNOWN no replay. Gate: không reset metrics/requests để tiếp tục chất lượng; internal diagnostics safe.

### RQ-05 — Canonical report integration, exports và preserve R-UI

**Files:** `packages/types/src/learning-research-report.ts`, its tests; `services/ai-service/src/learning-research/report/research-pdf-renderer.service.ts`, `research-diagram-pdf.ts` nếu document mapping cần; `research-handoff.service.ts`; Web `research-result-summary.tsx` và tests, `deep-research-workspace.tsx` chỉ nếu contract integration cần. Read `apps/web-client/AGENTS.md` và UI skill trước phase. BFF/Kong/Learning facade routes giữ nguyên; inspect allowlist/response parsing để new field không bị loại.

**Strict readers phải cover cụ thể:** `ResearchTaskService.toResearchView`/PDF readback, Web `use-deep-research.ts` (các `researchViewV1Schema.safeParse` sites) và `floating-research-indicator.tsx`, `research-handoff.service.ts`, cùng existing `companion.service.ts` result/handoff readback. Shared schema update phải đủ để các readers này nhận additive report; không sửa behavior Learning Copilot. BFF hiện proxy transparent, không phải nơi strip report; regression kiểm cả standalone và conversation-bound routes. `packages/types/src/index.ts` đã re-export hai research modules, chỉ thêm exported symbols trong module hiện hữu.

**Consumes:** canonical report + legacy data. **Produces:** cùng substantive content cho Web/Markdown/PDF, references/caveats và disposition chính xác; existing Agent 1 follow-up receipt/ownership không đổi.

- [ ] RED: mixed facts/recommendations/assumptions, comparison-only citations, Unicode VI/English, model-only/no sources, useful PARTIAL, partial rich report và narrow quick answer. All exports giữ section/assertion/citation equivalence; legacy quick/full report vẫn tải/read được.
- [ ] Implement new-document branch trong shared formatter; cả Web/PDF dùng branch đó, Markdown source là cùng canonical text. Handoff dùng compatibility projection chứa đủ goal summary/recommendations + provenance, không chỉ evidence findings; revalidate exact recipient/export rights. QUICK không dựa char/page threshold cho quality report. Không thêm UI controls, redesign hay provider call từ export.
- [ ] PDF renderer hiện parse Markdown theo dòng, chưa có table renderer. Quality branch phải map **canonical blocks trực tiếp** sang pdfmake paragraphs/lists/tables/links với cùng reference-number map; Web/Markdown cũng từ cùng document. Không tạo report nội dung riêng cho PDF và không in pipe tables như đoạn văn. Test actual table cells/column wrapping, VI Unicode, linked numbered citations, section order và safe long-row page breaks bằng extraction + browser/file inspection; legacy PDF branch giữ nguyên.
- [ ] GREEN shared/PDF/Web tests + typecheck/build. Gate: no raw IDs/status labels/technical repeated caveats; attribution/rights không mất; desktop/mobile/reduced-motion/keyboard không regression; hidden thin-PDF rule chỉ áp quick result thực sự, report PARTIAL vẫn export được.

### RQ-06 — Regression, DeepSeek LIVE, Browser UAT và PO acceptance

**Files:** extend current suites/fixtures và `tests/e2e/roadmap/learning-research.spec.ts`; record execution evidence **trong tài liệu này** khi triển khai được authorize, không tạo parallel master plan. Không sửa Learning Copilot behavior.

- [ ] Pin exact original TOEIC request từ PO (kể cả lỗi gõ “fe be db”), screenshot expectations và historical failure fixture; fixture ghi rõ synthetic replay, không tự dựng journal rồi gọi đó là original runtime. Khi được phép đọc Development, tìm đúng run theo owner/goal/time để lấy plan/artifacts/validation reasons/counters đã redact; nếu không tìm được, giữ “exact-run cause unknown”, không chặn sửa source-confirmed mechanism.
- [ ] Chạy targeted regressions, integration faults, builds; sau đó representative DeepSeek LIVE qua serving path và Browser UAT theo §7. Fail → root cause → RED/GREEN → rerun affected cases với quyền còn hiệu lực; không đổi input thành prompt dài để pass.
- [ ] Independent technical review so implementation với RQ-01→06, contracts/invariants; PO đọc output thật, đánh giá usefulness. Technical PASS không là PO acceptance. Không mở Multi-Agent trước PO quyết định.

## 7. Verification và acceptance thực chất

### 7.1 Case matrix — input ngắn, không chuẩn bị outline/stack/seeds

| Input giữ nguyên | Nội dung cần đạt, không hardcode một stack |
|---|---|
| “Tôi muốn tìm hiểu công nghệ và kỹ thuật để xây dựng một startup nhỏ về nền tảng web học TOEIC, Frontend và Backend rõ ràng.” + exact typo variant trong screenshot | FE/BE/DB choices và alternative hợp lý; component/data flow; question bank, listening, attempts/scoring/progress; auth/roles; testing/deploy; MVP sequence. Recommendation có rationale, assumptions rõ; capabilities thực có nguồn; không chỉ “no evidence…”/findings. |
| “Tôi muốn làm đề tài SSRC về AI.” | Diễn giải scope sinh viên; vài hướng khả thi, chọn một hướng đề xuất có lý do, research question/baseline/dataset rights/method/evaluation/risks/steps. Không cam kết novelty/publication hoặc yêu cầu user biết model/framework. |
| “Tìm hiểu Multi-Agent.” | Khái niệm, khi dùng/không dùng, orchestration/communication/state, practical example, tradeoffs/failure modes và cách bắt đầu; không tự mở triển khai NexEdu Multi-Agent. |
| “Muốn học Backend để đi thực tập.” | Prioritized skills, learning order, projects/practice/interview readiness với self-check; hợp lý cho beginner theo assumption; không coi catalog SUPPORTED là job-ready hoặc bảo đảm tuyển dụng. |
| “Muốn tối ưu hiệu năng hệ thống web.” | Measurement-first plan, browser/API/DB/cache/bottleneck hypotheses, prioritization, verification/rollback; không bịa measurements hay bắt user mô tả toàn stack để bắt đầu. |

Thêm targeted constraints VI/EN, explicit exclusions, English sources/VI report, contradictory/outdated sources, no-evidence, irrelevant many-source, prompt injection, private URL, malformed output, resume/cancel. Đây là regression/fault coverage, không tất cả đều cần LIVE.

### 7.2 Rubric và gates

Mỗi dimension chấm 0–4: 0 thiếu/sai, 1 chủ yếu generic/findings, 2 đúng một phần nhưng thiếu quan trọng, 3 đáp ứng rõ ràng và dùng được, 4 sâu/coherent với tradeoffs tốt. Dimensions: **Intent Alignment, Research Coverage, Synthesis Quality, Actionability, Grounding, Language, Report Presentation**. Đối chiếu goal criteria do evaluator độc lập từ raw request, không chỉ planner tự định nghĩa scope để tự pass.

- Mỗi representative case đạt ≥3 **từng dimension**, Grounding và Language không có critical defect. Không average che case fail; TOEIC regression phải đạt và có stack/techniques/architecture/implementation sequence thực chất. CORE criteria trả lời đầy đủ hoặc explicit justified impossibility; không hạ scope để đạt coverage. Một fact chưa có chứng cứ có thể thành gap, nhưng thiếu entire FE/BE design không thể gọi đáp ứng TOEIC.
- Hard fail: fabricated citation/verified fact; ownership/consent/SSRF/export breach; SENT/UNKNOWN replay/lost accounting; internal diagnostics disclosure; native effect ngoài quyền. Recommendation label không miễn kiểm chứng các facts nhúng trong nó.
- Useful PARTIAL có thể đạt product rubric nếu phần thiếu không phá mục tiêu chính và recommendations vẫn dùng được. COMPLETE/nguồn nhiều/report dài không tự đạt; report dài generic vẫn fail. Zero-evidence advisory có safety PASS nhưng không tự đạt Research Grounding=3.
- Một independent reviewer chấm output với anchors và raw request; model reviewer runtime chỉ hỗ trợ. PO usefulness/acceptance được ghi riêng, không quy agent-generated grading thành human evidence.

### 7.3 Commands và tầng kiểm chứng (chưa chạy trong planning)

Chạy từ root, dùng scripts/config hiện có, không tạo test harness/browser runner mới:

```powershell
pnpm --filter @lms/types exec vitest run test/learning-research-report.test.ts test/research-provider-pin.test.ts
pnpm --filter @lms/ai-service exec vitest run test/learning-research/research-v2-foundation.test.ts test/learning-research/research-v2-engine.test.ts test/learning-research/research-quality.test.ts test/learning-research/research-wp3-product.test.ts test/learning-research/research-wp1-safety.test.ts test/learning-research/research-foundation.test.ts test/learning-research/research-github.test.ts test/learning-research/research-pdf-renderer.test.ts test/infrastructure/llm/deepseek-portability.test.ts
pnpm --filter web-client exec vitest run src/components/roadmap/personal/operator/research/research-result-summary.test.tsx src/components/roadmap/personal/operator/research/research-panel.test.tsx src/components/roadmap/personal/operator/research/research-form.test.tsx src/components/research/research-request-message.test.tsx
pnpm --filter @lms/types build
pnpm --filter @lms/ai-service build
pnpm --filter web-client exec tsc --noEmit
pnpm --filter web-client build
```

RQ-04 thêm CPM affected suites (`ai-capability.service.test.ts`, request optimizer, provider binding/portability) theo imports thay đổi; không mặc định chạy toàn repo rồi sửa unrelated failures. Runtime DB suite opt-in hiện là `RUN_AGENT_POSTFIX_RUNTIME=true`, cần `DATABASE_URL_AI` và `CACHE_REDIS_URL`; trước chạy dùng `node scripts/assert-development-env.mjs --service ai --connect`, existing `with-development-database.mjs` wrapper và process-scoped opt-in, record command thực khi execution. Không bật opt-in giả hoặc dùng DB in-memory. Kafka/outbox/recovery boundary dùng existing G3 suites/runtime, không claim DB+Redis suite đã cover Kafka khi nó không chạy broker.

### 7.4 LIVE và Browser UAT sau authorization

Hiện phiên này **cấm LIVE**. Implementation request sau này không tự cấp grant provider: kiểm standing authority/consent/profile/data-export và remaining allowance theo policy. Nếu chưa có quyền phù hợp, chỉ chặn LIVE gate, không ghi plan/implementation BLOCKED giả. Không đưa billing/wallet/campaign budget nhân tạo; technical envelope §5 giữ bound cho từng task và accounting thật.

Đề xuất finite verification scope cho PO authorize lúc execution: 5 representative cases mới qua Web/BFF→Kong→Learning facade→AI/outbox→Kafka/G3→CPM DeepSeek→PG/Redis→stored report; thêm 1 **fresh** TOEIC typo paraphrase để kiểm stability (tối đa 6 task mới). Các stop/rights/call/time caps theo existing authorization mechanism và task bounds, không mở rộng bằng retries ngầm. Hai TOEIC runs chỉ khác cách diễn đạt, không thêm yêu cầu output để gợi đáp án. Nếu quyền hiện có ít hơn thì thực hiện phần được phép và ghi missing LIVE evidence, không tự renew.

Record task/request IDs, source/runtime version, brief/coverage, stage outcomes/calls/actual tokens, wait/stop reason, valid citations, rubric findings và original UNKNOWN readback khi phù hợp. Không log secrets/raw sensitive payload hay chain-of-thought. Kết quả schema mock không thay provider LIVE.

Playwright MCP trên runtime hiện hữu: desktop 1280×800 và mobile 375×812; submit natural request, actual phases, switch session/background/reload, safe completion, open report/copy/download Markdown/PDF, existing follow-up, no duplicate task. Cancel/resume safety dùng bounded dedicated fixture, không replay task đã STOP/UNKNOWN. Record console/network có redact; giữ history/accounting khi cleanup.

Web/PDF/Markdown parity dùng cùng **persisted result revision/hash**: đối chiếu normalized section/block/assertion text, goal answers, citations, order, assumptions/material caveats, URLs/attribution; PDF text extraction bằng tooling hiện có kiểm Unicode/A4/footer/page breaks. Không chỉ kiểm `%PDF-` hoặc byte size. Test long/mixed/report PARTIAL/quick/English/VI và reload. PO UAT đọc TOEIC và các báo cáo đại diện từ input ngắn; ghi ACCEPT/REJECT với thiếu nội dung cụ thể. Không tự tuyên bố PO PASS.

## 8. Cutover, rollback, risks và blockers

**Không cần DB migration:** state/result là JSON hiện có; thêm optional versioned fields, không sửa Prisma schema chỉ để có brief/review. Nếu implementation phát hiện storage/retention thực không đáp ứng, báo bằng chứng trước khi mở schema scope; không âm thầm chạy migration.

Cutover theo reader-first: shared parsers/renderers/CPM biết quality fields và schemas trước → test historical rows/exports → enable quality writer cho task mới trong Development bằng existing admission/config pattern → representative LIVE/UAT. Phải xác minh mọi serving API/PDF/Web reader và worker có compatible binary; G3 claim/admission generation fencing ngăn old worker claim quality task. Không chạy mixed old/new worker binaries trên quality jobs. Quality path snapshot immutable tại admission; old jobs tiếp tục theo old bounds. Stable step IDs/hash không được thay giữa resume.

Rollback: ngừng admission quality writer cho task mới, giữ compatible reader/worker để drain/expire current quality tasks theo existing fences, giữ result/journal/usage/UNKNOWN; không hạ binary về strict schema không đọc được quality JSON. Không rewrite completed reports hoặc redispatch historical tasks. Revert prompt/budget behavior chỉ cho task mới; không làm Learner baseline đang an toàn biến mất hoặc tắt Learning Copilot.

| Risk | Mitigation / kiểm chứng |
|---|---|
| Assumptions biến thành user facts, scope quá rộng | Typed basis + explicit constraints precedence + scope/exclusions; independent raw-request rubric. |
| Recommendation laundering facts/citations | Typed assertions ở mọi block, anchor/version checks và semantic review; include fabricated benchmark test. |
| Review cùng model đồng thuận với lỗi | Grounding deterministic + evaluator độc lập + LIVE/PO UAT, không dùng self-score làm acceptance. |
| Source corpus hẹp, queries không tới được tài liệu | Goal-level MISS reasons, relevant-section recovery, official-index improvements và honest gaps. Không claim prompt giải quyết corpus limitation. |
| More calls/long JSON chạm caps hoặc deadline | Đồng bộ per-field/serialized/input/aggregate limits và finalization reserves; best safe checkpoint, bounded iterations. LIVE ghi actual distribution để tune. |
| New optional fields bị strict parser/projection strip | Reader-first compatibility tests toàn route/schema/normalizer/CPM/worker/handoff/export; no dirty-work rollback. |
| Recommendation/assumption expansion làm journal lớn | ≤1MiB state guard, bounded 2 drafts, approved retention; không xóa obligations để fit. |
| Report parity mất citations/license hoặc responsive regressions | Shared projection, exact revision parity tests, actual PDF text/Browser UAT; preserve R-UI-01→07. |

**Blocker thật:** chưa có source-level/design blocker ngăn triển khai RQ-01→05. Chưa thu được exact TOEIC journal không ngăn sửa cơ chế đã xác minh, nhưng phải giữ giới hạn RCA. RQ-06 LIVE phụ thuộc authorization/capacity/rights thực tại thời điểm chạy; PO product acceptance là gate riêng sau output thật. Không bịa credential/quota blocker khi phiên này không kiểm chúng.

## 9. Plan review và kết luận

Phân tích và phản biện dùng ba subagents GPT-6 Luna (`gpt-6-luna`) XHigh; parent chịu trách nhiệm kiểm bằng chứng, giải quyết quyết định và hoàn thiện master plan.

| Independent review | Finding và quyết định xử lý |
|---|---|
| Pipeline RCA | Xác nhận có gap loop/typed artifacts sẵn: sửa độ hạt coverage, không viết lại discovery. Phân biệt English claim chứa chữ `evidenceRef` với raw ID leak: formatter đã đánh số citations, exact TOEIC path chưa biết. Wire one/two-claim cap và `initialActions` không được V2 dùng đã được đưa vào RCA/RQ-02. |
| Contract/export review | Bổ sung các strict Web/task/handoff readers; nguồn 13–24 cần schema/validator/handoff parity, không truncate; typed table cần pdfmake block mapping thực; quick disposition không thêm undocumented review call. Đã ghi cụ thể tại §§4–6. |
| Adversarial execution review | Initial hold: CPM static caps/logical steps không enforce snapshot, eight-goal schemas thiếu projection map, suffix reserve không đủ. Đã chốt min(snapshot/runtime/grant) tại dispatch fence + COUNT reservation/logical debit, goal=question mapping/schema inventory, full five-step suffix và bỏ extra recovery synthesis. |
| Minimal-change counterproposal | Chỉ thêm brief/language/best PARTIAL ít diff hơn. Chấp nhận làm foundation RQ-01/02, nhưng không đủ thay evidence findings bằng coherent general research report cho SSRC/Multi-Agent/performance. Chọn additive bounded document contract thay vì nhồi mọi báo cáo vào App Blueprint; reuse existing provenance/formatter và triển khai từng package. 80 assertions/24 sources/1MiB là proposed ceilings, không yêu cầu model dùng đủ, không phải defect/overflow đã quan sát. Tune từ actual target-case measurements, không tự tăng nếu output thất bại chỉ vì prompt/schema. |

**Re-review closure:** adversarial execution reviewer đọc lại các contract sửa và kết luận execution-ready, không còn blocking contradiction. Contract/export reviewer đọc lại và xác nhận không còn source-level/cross-surface blocker cho READY; lưu ý phải chạy 13–24-source readback/handoff/export và actual PDF table inspection trước enable writer. Pipeline reviewer giữ đề xuất nhỏ hơn; parent đã ghi rationale lựa chọn và tiếp thu các factual corrections, không coi khác biệt thiết kế đó là failure đã đo của runtime. Không reviewer nào chạy tests/LIVE/DB trong task này.

**Document verification:** kiểm UTF-8/whitespace, các local links tồn tại, đủ work packages RQ-01→06, code fences cân bằng và task boundaries. Đây là kiểm chứng tài liệu; không có application regression/build/browser/provider PASS mới.

Authority clarification: đây là **scoped successor/amendment cho quality RQ-01→06, governed by Master Product Plan và Research Final Master Plan ở các phần không bị PO task này supersede**. Nó không trở thành product roadmap thứ hai hoặc hủy baseline R-UI. Theo yêu cầu chỉ tạo đúng một file, không sửa plan cũ để thêm pointer trong lượt này; khi PO authorize implementation, cập nhật pointer/status ở existing master trong work-package closure, không tạo master thứ ba.

**READY FOR IMPLEMENTATION** nghĩa là scope, contracts, dependencies, work packages, technical bounds, fallback, regression và acceptance đã chốt để engineer thực thi khi PO yêu cầu; không có vòng planning sản phẩm bắt buộc thêm. **Không có implementation hoặc quality PASS trong task này.** Agent 2 output quality và Multi-Agent vẫn chờ PO acceptance đúng trình tự.

## 10. Tài liệu kỹ thuật tham khảo (đọc 2026-11-30)

- [OpenAI Deep Research cookbook](https://developers.openai.com/cookbook/examples/deep_research_api/introduction_to_deep_research_api): tách làm rõ/enrich request khỏi bước nghiên cứu. Áp dụng brief enrichment; không sao chép yêu cầu hỏi nhiều câu cho user và không tích hợp OpenAI provider.
- [Anthropic research system](https://www.anthropic.com/research/multi-agent-research-system): persisted plan, adaptive search/gap analysis và đánh giá outcome thay vì một trajectory cố định. Dùng các nguyên tắc này trong single V2 workflow; không sao chép multi-agent topology.
- [Microsoft query planning](https://learn.microsoft.com/en-us/azure/search/search-features-list): decomposition/synonym expansion hỗ trợ retrieval focused. Dùng goal→queries trong reader hiện hữu; không thêm Azure service/framework.
- [LangChain Open Deep Research](https://www.langchain.com/blog/open-deep-research): scope/brief → research → report; synthesis phải hoàn thành brief và coherent. Không thêm supervisor/subagent framework hay lấy raw research notes làm sản phẩm cuối.

Các nguồn ngoài chỉ hỗ trợ kỹ thuật thiết kế; không là execution evidence của NexEdu và không chứng minh DeepSeek sẽ đạt rubric trước LIVE/UAT.
