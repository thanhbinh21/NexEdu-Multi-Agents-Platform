# Agent 1 — Root-Cause Research, Solution Assessment & Next Stabilization Plan

<!-- UNIFIED-AI-SUPERSESSION-20261203 -->
> **SUPERSEDED for future AI product/architecture/backlog - PO decision 2026-12-03.** Use the [Unified NexEdu AI Learning Assistant Master Plan](NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md). One user-facing AI with Main, internal specialists, capabilities and workflows replaces independent Agent 1/Agent 2 product plans. This document retains historical source findings, acceptance, recovery and execution ledgers; it grants no continuation or LIVE allowance. Prior Single-Agent-only and SSRC-preservation-as-architecture-constraint recommendations are superseded; scientific records/results remain preserved. New work is research/design/planning only until separately authorized.

> **Trạng thái: RESEARCH & SOLUTION PLAN ONLY — 2026-11-13 (Chờ PO quyết định & cấp phép triển khai).**
> Tài liệu này tổng hợp kết quả nghiên cứu chuyên sâu (mã nguồn hiện hành, lịch sử kiểm thử Wave 1–3 và đặc tả Gemini `v1beta` bên ngoài) theo chỉ đạo PO ngày 2026-11-13, đặt cạnh [Agent 1 Stabilization Plan](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md) và [Technology Adoption Assessment](AGENT-1-TECHNOLOGY-ADOPTION-ASSESSMENT.md) để làm cơ sở quyết định và triển khai trực tiếp cho đợt tiếp theo.
> **Không sửa source, test, config, DB, credentials; không gọi provider/Gemini; không replay hay xóa historical UNKNOWN/outbox trong lượt nghiên cứu này.**

**Tài liệu liên quan & Authority:**
- Product authority: [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md)
- Agent architecture & Multi-Project Capacity policy: [NexEdu Agent Architecture Standards §8–§10](NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md)
- Stabilization baseline & Wave 1–3 evidence: [Agent 1 Stabilization Implementation Plan §1–§12](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md)
- Technology evaluation (giữ custom REST/Zod/Outbox v2): [Agent 1 Technology Adoption Assessment §1, §9–§12](AGENT-1-TECHNOLOGY-ADOPTION-ASSESSMENT.md)
- Historical A0–A5 handoff context: [Agent v1 Final Acceptance & Handoff](AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md)

---

## 1. Quy ước phân loại & Tóm tắt kết luận điều hành

| Nhãn phân loại | Ý nghĩa |
|---|---|
| **Confirmed root cause** | Đã xác minh trực tiếp qua source code hoặc runtime telemetry/HTTP evidence hiện hành. |
| **High-confidence hypothesis** | Giải thích khớp toàn bộ bằng chứng ủng hộ/phản bác và đặc tả Gemini `v1beta`, còn thiếu 1 probe/diagnostic cuối để chốt 100%. |
| **Unverified hypothesis** | Chưa đủ dữ liệu runtime/telemetry nội bộ (hoặc phía Google) để loại trừ hay khẳng định. |
| **External / provider limitation** | Giới hạn năng lực hoặc hành vi từ hạ tầng Google Gemini API nằm ngoài quyền kiểm soát của mã nguồn NexEdu. |
| **Application / architecture defect** | Lỗi thiết kế, lỗi xử lý trạng thái, hoặc lỗ hổng đồng bộ trong source/config của NexEdu. |

### Bảng tổng hợp kết luận

| Vấn đề | Phân loại tổng hợp | Nguyên nhân / Giả thuyết cốt lõi | Hướng xử lý khuyến nghị |
|---|---|---|---|
| **G06 — Companion `503 UNAVAILABLE` → `UNKNOWN`** | **External/provider limitation** + **Application/architecture defect** (single-shot resilience & routing lock) | Failure boundary xác nhận là `GEMINI GENERATE HTTP 503 UNAVAILABLE` sau `COUNT_TOKENS` (`2178` tokens). Về phía NexEdu: `submitCapability` chọn 1 `(project, model)`, `dispatch` bắn 1 attempt duy nhất (0 backoff, 0 fallback model) trên `gemini-3.5-flash-lite` Free Tier, đồng thời tắt `NEXEDU_AGENT_MODEL_ROUTING_V1_ENABLED=false`. | **C2 + C4** (giữ §10, mở/qualify routing sang model ổn định hơn hoặc Paid tier nếu Free Tier nghẽn + giữ draft UI khi `UNKNOWN`); hoặc **C3** nếu PO duyệt ngoại lệ retry/failover riêng cho `503`. |
| **G01 — Operator `400 INVALID_ARGUMENT` → `UNKNOWN`** | **Confirmed application defect** (diagnostic + mapping 400→`UNKNOWN`) + **High-confidence hypothesis** (wire schema bounds & FSM / legacy `parameters`) | **Confirmed:** (1) Wave 1–2 mới vá một phần, E13 mất `FIELDS` vì thiếu strip `GenerateContentRequest.` và `providerDiagnosticCode` còn bỏ sót nhiều mẫu 400 (`OTHER_REDACTED`); (2) `400` bị đẩy thành `LearningOperatorTask.status = 'UNKNOWN'` + giam reservation dù provider chưa hề suy luận. **Giả thuyết cao:** `projectOperatorProviderDeclarations` phát legacy `parameters` kèm `minLength`/`maxLength`/`minItems`/`maxItems` lồng sâu (`present_candidate` 20×20) trên 8 tools với `mode: 'ANY'`, trong khi Companion PASS vì không phát bất kỳ bound nào. | **O1 + O2** (mở rộng diagnostics + tách 400 khỏi `UNKNOWN` & release reservation + strip bounds khỏi wire `parameters`, giữ Zod check chặt ở server); dự phòng **O3** (`parametersJsonSchema`) nếu probe sau O1+O2 chỉ ra lỗi proto `Schema`. |
| **Worker / Recovery Reliability** | **Confirmed source defects (3 điểm chưa vá)** + **Missing runtime evidence** | Bản vá `releasedCompanionTerminal` (`leaseToken + 1`) đúng logic cho turn kết thúc bình thường (`38/38` unit PASS) nhưng chưa chạy qua Kafka/DB thật. Còn **3 lỗi source**: (1) `CompanionService.startBackgroundExecution` thiếu guard `UNKNOWN` khi `executionAttempts >= 3`; (2) `OperatorTaskService.claim` quét chéo `learningCompanionTurn` xóa `readCheckpoint` và lệch `boundLeaseToken`; (3) `claim()` stale-sweep xung đột `sweepStaleBindings` làm kẹt outbox `CLAIMED` vĩnh viễn khi worker crash. | **W2** (vá đồng bộ 3 điểm ngay trước khi chạy Kafka/Worker runtime acceptance). |
| **G02–G05 & Coupling** | **Systemic coupling** + **Pending runtime/security gates** | Không cần đổi sang LangGraph/Mastra/MCP/Google SDK. 4 trục liên kết gồm phễu biến mọi lỗi thành `UNKNOWN`, khóa 1 model Free Tier, 2 cơ chế stale recovery đè nhau, và G02/G06 cùng tắc ở câu trả lời thành công đầu tiên; G05 (S1/S2/S3) là cổng bảo mật độc lập. | Giữ kiến trúc custom; đóng G01/G06/Q3 theo WPs bên dưới rồi nghiệm thu G02/G03/G04 và G05 (owner riêng). |

---

## 2. Phân tích chi tiết 4 Câu hỏi Nghiên cứu & Bằng chứng

### Q1. Vì sao Companion không tạo được answer? (G06 — `COUNT_TOKENS` PASS nhưng `GENERATE` 503)

#### Bằng chứng đã quan sát trực tiếp
- **Wave 3 smoke (2026-11-13, [Stabilization Plan §12.2](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#L734-L746)):** Turn `52237a8a-6e08-4309-9c51-a3bdbebb1b48`, central request `7b449822-4b5f-80fe-8811-b0bc4ef6cf85` đạt `COUNT_TOKENS SETTLED` (`2178` input tokens), ngay sau đó `GENERATE` thất bại sau `1822ms` (`remaining 79185ms`) với `GENERATE_TRANSIENT_SERVER_ERROR_503`, `GOOGLE_STATUS=UNAVAILABLE`, `ORIGIN=GEMINI`, `HTTP=503`, `NETWORK=NONE`, `ABORT=NONE`, `CERTAINTY=SENT`; accounting giữ `reserved=6` USD micros, `actual=0`.
- **So sánh lịch sử:** Lỗi `503` trên `gemini-3.5-flash-lite` từng xuất hiện tại E8/E9 (2026-11-12, project `415316540602`), `3b36149a` (SYNTHESIZE) và `f1de2d13` (REFINE `4298` tokens). Ngược lại, cùng model và payload structure đó (`functionPayload()` trong [provider-registry.ts](file:///F:/khoaluan_final/nexedu/services/ai-service/src/infrastructure/llm/provider-registry.ts#L104-L111)) đã PASS 6/6 calls ở E2E `86882753` (2026-11-06) và PASS tại E1.

#### Phân tích nguyên nhân & cơ chế
1. **External / provider limitation — Bản chất khác nhau giữa `:countTokens` và `:generateContent`:**
   - Endpoint `:countTokens` chỉ serialize và đếm token ở tầng nhẹ, không cấp phát compute GPU/TPU suy luận. Do đó `COUNT_TOKENS` PASS (`2178` tokens) chỉ chứng minh payload kích thước hợp lệ và endpoint nhận key/model, không phản ánh năng lực inference sẵn sàng của backend model.
   - Theo tài liệu Gemini API, `503 UNAVAILABLE` (*"This model is currently experiencing high demand"*) là **tắc nghẽn năng lực phục vụ tạm thời ở máy chủ Google** (khác với `429 RESOURCE_EXHAUSTED` do vượt RPM/TPM/RPD của project). Khuyến nghị chính thức của Google là exponential backoff + jitter (SDK `@google/genai@3.2.0` mặc định `attempts: 5`) và fallback model nhẹ/pool khả dụng cao hơn khi nghẽn kéo dài.
2. **Application / architecture defect — Không có khả năng chịu lỗi (single-shot dispatch) và khóa routing:**
   - [ai-capability.service.ts:486-500](file:///F:/khoaluan_final/nexedu/services/ai-service/src/capabilities/ai-capability.service.ts#L486-L500): `submitCapability()` gọi `selectProjectIndex()` và `resolveCapabilityProfile()` để **khóa cứng 1 `(project, model)` duy nhất** trước `dispatch()`.
   - [ai-capability.service.ts:770-774](file:///F:/khoaluan_final/nexedu/services/ai-service/src/capabilities/ai-capability.service.ts#L770-L774): `dispatch()` gọi `markDispatched()` rồi gọi đúng **1 lần** `this.transport.generate(...)` — không backoff, không thử lại kết nối, không fallback sang project/model thứ hai.
   - [ai-capability.service.ts:1066-1120](file:///F:/khoaluan_final/nexedu/services/ai-service/src/capabilities/ai-capability.service.ts#L1066-L1120): mọi `500`/`503` kích hoạt `recordUnknown()` đặt cooldown `30_000ms` lên `(projectId, model)` và đẩy `AiProviderRequest` sang `UNKNOWN` → [companion.service.ts:5232-5239](file:///F:/khoaluan_final/nexedu/services/ai-service/src/learning-companion/companion.service.ts#L5232-L5239) kết thúc turn thành `UNKNOWN` / `UNKNOWN_OUTCOME` và xóa input gốc (`finish()`).
   - [ai-policy.ts:7-30](file:///F:/khoaluan_final/nexedu/services/ai-service/src/agent-core/policies/ai-policy.ts#L7-L30) & [.env.example:65](file:///F:/khoaluan_final/nexedu/services/ai-service/.env.example#L65): mặc dù đã thiết kế `agentRouting` (`LIGHTWEIGHT: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']`, `ADVANCED: ['gemini-3.8-flash', 'gemini-3.6-flash']`), cờ `NEXEDU_AGENT_MODEL_ROUTING_V1_ENABLED` đang `false`, khiến Companion hoàn toàn phụ thuộc vào 1 endpoint `gemini-3.5-flash-lite` Free Tier.
3. **Thông tin còn thiếu / Unverified:** Chưa đo được tần suất `503` theo khung giờ hoặc so sánh tỷ lệ `503` giữa `gemini-3.5-flash-lite` Free Tier vs `gemini-3.1-flash-lite` / Paid Tier vì dừng sau Wave 3.

---

### Q2. Vì sao Operator không tạo được proposal? (G01 — HTTP 400 `INVALID_ARGUMENT`)

#### Bằng chứng ủng hộ & loại trừ (E13 + E14 + đối chiếu source)
- **E13 (2026-11-12):** Task `13030ce0-da14-8006-910b-fd169e34fac7`, request `965b35f2-abd2-88a3-b568-e0c34a5e74b1` đạt `COUNT_TOKENS SETTLED`, nhưng `GENERATE` nhận `HTTP 400`, `GOOGLE_STATUS=INVALID_ARGUMENT`, `DIAG=OTHER_REDACTED`, `FIELDS=[]`, `reserved=4`, parent `AiProviderRequest.status = 'FAILED'`, và `LearningOperatorTask.status = 'UNKNOWN'`.
- **E14 safe shape đã loại trừ:** `model=gemini-3.5-flash-lite`, `project=1070931697961`, `bodyBytes=5405`, `toolCount=1`, `functionDeclarationCount=8`, `allowedFunctionNamesMatch=true`, `duplicateFunctionNames=false`, `schemaBytes=1823`, `anyOfCount=0`, `parameterSchemaConflictCount=0`, `thinkingLevel=MINIMAL`, `thinkingConfigConflict=false`, `maxOutputTokens=2000`. Companion `E1` chạy thành công trên cùng model + `thinkingLevel: 'MINIMAL'` + `functionCallingConfig.mode: 'ANY'`, nên loại trừ giả thuyết xung đột `MINIMAL` + `mode: 'ANY'`.

#### Confirmed Application Defects (chẩn đoán mù + sai trạng thái `UNKNOWN`)
1. **Defect 2A — Mất diagnostic trong E13 & độ phủ `providerDiagnosticCode` còn thiếu:**
   - Tại thời điểm E13, `SAFE_PROVIDER_FIELD_PATH` chưa loại bỏ prefix `GenerateContentRequest.` nên mọi `fieldViolations[].field` từ Google bị drop (`FIELDS=[]`). Wave 1–2 đã thêm `.replace(/^GenerateContentRequest\./u, '')` và bổ sung vài mẫu nesting/thinking/non-empty object vào `providerDiagnosticCode` ([gemini-transport.ts:90-124](file:///F:/khoaluan_final/nexedu/services/ai-service/src/infrastructure/llm/gemini-transport.ts#L90-L124)).
   - Tuy nhiên `providerDiagnosticCode()` (`108-124`) mới match chuỗi hẹp (`'too many states'`, `'too much branching'`, `'should be non-empty for object type'`, regex `Unknown name "..." at ... .parameters...: cannot find field.`). Mọi message `INVALID_ARGUMENT` khác của Google (ví dụ lỗi `pattern`, `exclusiveMinimum`/`exclusiveMaximum`/`multipleOf`, lỗi `functionCallingConfig`, lỗi `Schema` không dùng đúng cụm từ trên) vẫn bị che thành `OTHER_REDACTED`.
2. **Defect 2B — Biến lỗi `HTTP 400` (`FAILED`) thành Task `UNKNOWN` + giam reservation:**
   - [ai-capability.service.ts:810-812](file:///F:/khoaluan_final/nexedu/services/ai-service/src/capabilities/ai-capability.service.ts#L810-L812): khi gặp `400`, `recordUnknown()` đã ghi `ai_provider_attempts.dispatchState = 'UNKNOWN'` (`1112`) và giữ nguyên reservation, sau đó dòng `812` chỉ đổi `AiProviderRequest.status` sang `'FAILED'`.
   - [ai-decision.provider.ts:99-112](file:///F:/khoaluan_final/nexedu/services/ai-service/src/learning-operator/providers/ai-decision.provider.ts#L99-L112): chỉ kiểm tra `TRANSIENT_SERVER_ERROR` (`5xx`); với `400`, `dispatchState` đọc ra vẫn là `'UNKNOWN'` (`notDispatched = false`) nên ném `OperatorProviderError('UNAVAILABLE', ..., false)`.
   - [operator-runner.service.ts:527-528](file:///F:/khoaluan_final/nexedu/services/ai-service/src/learning-operator/operator-runner.service.ts#L527-L528): thấy `!error.notDispatched && code === 'UNAVAILABLE'` nên đẩy `LearningOperatorTask` thành `UNKNOWN` (`UNKNOWN_OUTCOME`). Như vậy **100% lỗi `400 INVALID_ARGUMENT` (provider từ chối payload trước khi chạy model) bị biến nhầm thành lỗi bất định `UNKNOWN`**.

#### Hai Giả thuyết độ tin cậy cao nhất cho nguyên nhân `400 INVALID_ARGUMENT`
- **H1 (High-confidence) — Nổ không gian trạng thái Constrained-Decoding FSM / độ phức tạp `parameters` khi `mode: 'ANY'`:**
  - `systemInstruction`, `contents`, `generationConfig`, `toolConfig` của Operator và Companion cùng đi qua `functionPayload()` ([provider-registry.ts:104-110](file:///F:/khoaluan_final/nexedu/services/ai-service/src/infrastructure/llm/provider-registry.ts#L104-L110)). **Khác biệt cấu trúc duy nhất** nằm ở `tools[0].functionDeclarations`.
  - Tất cả Companion initial tools ([provider-registry.ts:38-69](file:///F:/khoaluan_final/nexedu/services/ai-service/src/infrastructure/llm/provider-registry.ts#L38-L69)) **không phát bất kỳ ràng buộc `minLength`/`maxLength`/`minItems`/`maxItems`/`minimum`/`maximum` nào**.
  - Trái lại, 8 tool của Operator (`search_skills`, `read_skill`, `read_item`, `preview_skills`, `present_candidate`, `ask_user`, `reply_to_user`, `stop_operator` tại [operator-runner.service.ts:378](file:///F:/khoaluan_final/nexedu/services/ai-service/src/learning-operator/operator-runner.service.ts#L378)) được sinh bởi `projectProviderSchema()` ([capability-definitions.ts:112-171](file:///F:/khoaluan_final/nexedu/services/ai-service/src/agent-core/tools/capability-definitions.ts#L112-L171)), giữ nguyên toàn bộ `minLength`, `maxLength`, `minItems`, `maxItems`, `minimum`, `maximum` từ Zod schema xuống `parameters`. Đặc biệt `present_candidate` ([capability-definitions.ts:35](file:///F:/khoaluan_final/nexedu/services/ai-service/src/agent-core/tools/capability-definitions.ts#L35), [learning-operator.ts:43](file:///F:/khoaluan_final/nexedu/packages/types/src/learning-operator.ts#L43)) lồng `reasonClaims` (`maxItems: 20`) → `{ text (minLength:1, maxLength:500), sourceRefs (minItems:1, maxLength:20, items minLength:1/maxLength:200), locators (maxItems:20, items minLength:1/maxLength:200) }`, kèm `ask_user` (`maxLength:500`) và `reply_to_user` (`maxLength:1000`). Với `functionCallingConfig.mode: 'ANY'`, Gemini phải biên dịch cả 8 schemas thành FSM suy luận bị ràng buộc; các mảng lồng + range lớn là tác nhân kinh điển gây `400 INVALID_ARGUMENT` (*"constraint that has too many states for serving"*).
- **H2 (High-confidence) — Tính nghiêm ngặt của legacy `parameters` (`Schema` proto) so với `parametersJsonSchema`:**
  - `projectOperatorProviderDeclarations` (`189-198`) dùng `parameters` và chỉ strip `additionalProperties` (`175-187`), trong khi phát các kiểu lowercase và JSON Schema keywords (`minLength`, `maxLength`, `minimum`, `maximum`, `minItems`, `maxItems`, `exclusiveMinimum`, `exclusiveMaximum`, `multipleOf`, `pattern` — xem [capability-definitions.ts:127-158](file:///F:/khoaluan_final/nexedu/services/ai-service/src/agent-core/tools/capability-definitions.ts#L127-L158)). Theo đặc tả Gemini API `v1beta`, `parameters` ánh xạ tới OpenAPI 3 `Schema` proto (nhiều ràng buộc có thể bị từ chối hoặc áp ngưỡng chặt hơn trên một số model như `gemini-3.5-flash-lite`), khác với `parametersJsonSchema` nhận chuẩn JSON Schema.
- **Khoảng trống thông tin:** Chưa chạy lại 1 fresh Operator request trên mã `gemini-transport.ts` sau Wave 1–2 nên chưa có `DIAG` + `FIELDS` từ bản đã vá prefix `GenerateContentRequest.`.

---

### Q3. Worker / Recovery đã đủ đáng tin cậy chưa?

#### Đánh giá bản sửa mới nhất (`releasedCompanionTerminal`)
- **Đúng cho trường hợp mục tiêu (`background-job-recovery.service.ts:73-82`):** `CompanionService.finish()` tăng `leaseToken + 1` khi kết thúc turn; `afterRun()` mới chỉ nới chấp nhận đúng `leaseToken + 1` cho `RUN_COMPANION` khi khớp đồng thời `ownerId`, `conversationId`, `target.id`, `targetRevision`, `writerGeneration`, `workerSlot == null`, `leaseUntil === null`, `matchesInspectionSnapshot`, và `(UNKNOWN + UNKNOWN_OUTCOME + dispatchState in ['SENT','UNKNOWN']) || isSafeFailure`. Fencing không bị nới lỏng bừa bãi.
- **Thiếu runtime evidence:** Đạt `38/38` unit tests (mock Prisma/deps), nhưng chưa kiểm chứng chạy qua Kafka broker/worker/DB thực tế. Outbox `95f1f8fe` vẫn đang `CLAIMED` từ bản build cũ (không đụng theo boundary).

#### 3 Khuyết tật / Hazard source CÒN TỒN TẠI
1. **Defect 3A — `CompanionService.startBackgroundExecution` mất chốt bảo vệ `UNKNOWN` ở attempt `>= 3` ([companion.service.ts:4601-4613](file:///F:/khoaluan_final/nexedu/services/ai-service/src/learning-companion/companion.service.ts#L4601-L4613)):**
   Khi `outbox.executionAttempts >= 3`, Companion ép ngay `turn` sang `status: 'FAILED', reason: 'UNAVAILABLE'` và outbox sang `DEAD_LETTER` **mà không kiểm tra `turn.dispatchState !== 'NOT_SENT'` hay journal**. Trong khi đó `OperatorTaskService.startBackgroundExecution` ([operator-task.service.ts:565-583](file:///F:/khoaluan_final/nexedu/services/ai-service/src/learning-operator/operator-task.service.ts#L565-L583)) đã được Wave 1–2 vá `hasUnresolvedDispatch` để giữ `UNKNOWN` + `COMPLETE`. Nếu worker Companion crash sau `dispatch()` rồi bị retry tới lần 3, hệ thống sẽ ghi đè `FAILED` lên một request có khả năng đã gửi sang Gemini.
2. **Defect 3B — `OperatorTaskService.claim()` quét chéo `learningCompanionTurn` làm mất `readCheckpoint` ([operator-task.service.ts:444-460](file:///F:/khoaluan_final/nexedu/services/ai-service/src/learning-operator/operator-task.service.ts#L444-L460)):**
   Hàm này chứa một stale sweep cho `learningCompanionTurn` (`workerSlot != null, leaseUntil <= now`) và ở dòng `454` gán `result: Prisma.DbNull` ngay cả khi `uncertain` — xóa sạch `readCheckpoint` (trái với `CompanionService.claim:4488-4503` bảo tồn `{ readCheckpoint }`), đồng thời tăng `leaseToken` mà không đụng tới outbox.
3. **Hazard 3C — Xung đột giữa `claim()` stale-sweep và `sweepStaleBindings()` làm outbox kẹt `CLAIMED` vĩnh viễn:**
   Cả `CompanionService.claim()` (`4480-4506`) và `OperatorTaskService.claim()` (`419-460`) đều tự tăng `target.leaseToken` và xóa `workerSlot`/`leaseUntil` trên row mục tiêu khi thấy lease hết hạn, **nhưng không unbind `aiAgentJobOutbox`**. Khi `BackgroundJobRecoveryService.sweepStaleBindings()` ([background-job-recovery.service.ts:214-215](file:///F:/khoaluan_final/nexedu/services/ai-service/src/learning-operator/jobs/background-job-recovery.service.ts#L214-L215)) chạy sau đó, nó gặp điều kiện `target.leaseToken !== current.boundLeaseToken` và `return 'NONE'`, **bỏ mặc job kẹt ở `CLAIMED` vĩnh viễn**. *(Ngoài ra, rollback khi `bindBackgroundJob` fail tại `companion.service.ts:4537` dùng `revision: { decrement: 1 }`.)*

#### Thiếu sót runtime G03
Chưa có runtime test sau sửa cho chuỗi: Kafka delivery (`ai.background.jobs.v2`) → `BackgroundJobWorkerService.handle` → worker crash/stale lease → `sweepStaleBindings` → recover không mất `UNKNOWN` / không double execution; và chưa chạy fresh Owner Apply + lost-ACK/readback trên topology hiện tại.

---

### Q4. Vấn đề hệ thống & Liên hệ G01–G06

- **4 khớp nối hệ thống rõ rệt:**
  1. **Phễu ép mọi lỗi về `UNKNOWN` (G01 + G04 + G06):** Lỗi `400` deterministic cũng bị đẩy thành `UNKNOWN_OUTCOME` như `503` hoặc mất kết nối, khiến UI Operator hiện trạng thái bất định / nút dừng (`G04`) và khóa recovery không cần thiết.
  2. **Khóa 1 model Free Tier + 0 failover (G01 + G06):** `NEXEDU_AGENT_MODEL_ROUTING_V1_ENABLED=false` khóa cứng toàn bộ vào `gemini-3.5-flash-lite` (1 attempt), nên nghẽn `503` hoặc kén schema `400` ở model này đánh gục cả Companion lẫn Operator.
  3. **Hai luồng stale recovery chạy song song (`Q3 + G03`):** Legacy inline stale-sweep trong `claim()` phá vỡ invariant `boundLeaseToken` của Outbox v2 `sweepStaleBindings`.
  4. **Chuỗi chặn G02/G06 & cổng độc lập G05:** G02 (chất lượng ngữ nghĩa/citation thật) phụ thuộc G06/G01 tạo được ít nhất 1 output thật; G05 (S1/S2/S3 security remediation) là cổng vận hành riêng, không làm 400/503 nhưng chặn phục vụ mở rộng.
- **Đánh giá lựa chọn công nghệ:** Giữ nguyên REST `gemini-transport.ts`, Zod, `AiCapabilityService` và Outbox v2 (đồng nhất kết luận [Technology Adoption Assessment §9–§10](AGENT-1-TECHNOLOGY-ADOPTION-ASSESSMENT.md)). Không đổi sang LangGraph/Mastra/MCP/@google/genai SDK vì không giải quyết FSM `400` nếu wire schema còn nguyên, lại tăng rủi ro mất kiểm soát `CERTAINTY=SENT` và Redis Lua quota fencing.

---

## 3. So sánh các giải pháp khả thi (Effectiveness · Complexity · Risk · Compatibility)

### G06 — Companion `503 UNAVAILABLE`
| Phương án | Mô tả | Effectiveness | Complexity | Risk | Compatibility |
|---|---|---|---|---|---|
| **C1** | Giữ nguyên hiện tại, thử gọi lại vận may | Thấp | Không có | Cao (`UNKNOWN` lặp lại) | Không giải quyết gốc |
| **C2 (Khuyến nghị mặc định)** | Tách lỗi kết nối `NOT_SENT` thuần + Bật/qualify `agentRouting` (`NEXEDU_AGENT_MODEL_ROUTING_V1_ENABLED=true`) dùng model ổn định hơn (`gemini-3.1-flash-lite` / `3.8-flash`) hoặc Paid tier theo PO | Cao | Trung bình | Thấp | **100% tuân thủ §10** |
| **C3 (Cần ngoại lệ PO)** | Backoff + jitter / đổi project-model (tối đa 1–2 lần) **chỉ khi `HTTP 503 UNAVAILABLE`** | Rất cao | Trung bình | Trung bình (cần sửa ngoại lệ §10 vì sau send) | Cần sửa [Standards §10](NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md#L224) |
| **C4 (Bổ trợ UX)** | UI giữ draft câu hỏi cũ + nút gửi turn mới (`turnId` mới, không replay `UNKNOWN`) | Cải thiện UX, không tăng tỷ lệ Google PASS | Thấp | Thấp | 100% tương thích |

### G01 — Operator `400 INVALID_ARGUMENT` → `UNKNOWN`
| Phương án | Mô tả | Effectiveness | Complexity | Risk | Compatibility |
|---|---|---|---|---|---|
| **O1 (Bắt buộc)** | Mở rộng `providerDiagnosticCode` + Sửa mapping không đẩy `HTTP 400` thành `UNKNOWN` (release reservation, task `FAILED`/`NOT_SENT` rõ ràng) | Cao (chẩn đoán trúng + hết khóa `UNKNOWN`) | Thấp | Rất thấp | Chuẩn hóa đúng semantics |
| **O2 (Khuyến nghị)** | Strip `minLength`, `maxLength`, `minimum`, `maximum`, `exclusiveMinimum`, `exclusiveMaximum`, `multipleOf`, `minItems`, `maxItems`, `pattern` trong `projectOperatorProviderDeclarations` (`parameters`); giữ Zod strict validation ở executor | Rất cao (tránh FSM explosion, giống 100% Companion đang chạy) | Rất thấp (~15 dòng) | Thấp (executor Zod giữ chặt validation) | Tối ưu nhất với `v1beta` hiện tại |
| **O3 (Dự phòng)** | Đổi `parameters` → `parametersJsonSchema` trong `projectOperatorProviderDeclarations` & `functionPayload` | Cao cho keyword JSON Schema; vẫn có nguy cơ FSM nếu giữ `20×20` | Thấp | Trung bình (cần verify `countTokens` + model) | Cần probe 1 lần sau O1 |
| **O4** | Đổi `mode: 'ANY'` sang `AUTO` hoặc ép Operator dùng `gemini-3.8-flash` | Trung bình | Thấp | Cao (`AUTO` trả text hỏng parser; `3.8-flash` RPD=20) | Kém an toàn hơn O2 |

### Q3 — Worker / Recovery
| Phương án | Mô tả | Effectiveness | Complexity | Risk | Compatibility |
|---|---|---|---|---|---|
| **W1** | Chỉ giữ bản vá `releasedCompanionTerminal` hiện có | Thấp | Không | Cao (còn 3 lỗi khi crash/exhaust) | Thiếu an toàn |
| **W2 (Khuyến nghị)** | Vá 3 điểm: (1) `hasUnresolvedDispatch` trong `CompanionService.startBackgroundExecution`; (2) bỏ stale sweep `learningCompanionTurn` khỏi `OperatorTaskService.claim()`; (3) bỏ stale sweep cục bộ trong `claim()` hoặc đồng bộ release `aiAgentJobOutbox` + giữ `readCheckpoint` + kiểm rollback `revision` | Rất cao | Thấp–Trung bình | Thấp | 100% khớp Outbox v2 |

---

## 4. Kế hoạch Work Packages đề xuất cho đợt tiếp theo (Sau khi PO duyệt)

> Các WP dưới đây được thiết kế gọn nhẹ (tái sử dụng tối đa modules & test suites hiện có), chỉ thực thi khi PO cấp phép chính thức.

### WP-RC1 — Operator Diagnostics, `400 ≠ UNKNOWN` & Wire Schema Clean (`O1 + O2`)
- **Targets:**
  - `services/ai-service/src/infrastructure/llm/gemini-transport.ts` (`SAFE_PROVIDER_FIELD_PATH:90`, `providerDiagnosticCode:108-124`)
  - `services/ai-service/src/capabilities/ai-capability.service.ts` (`dispatch` catch `rejected` tại `810-812`)
  - `services/ai-service/src/learning-operator/providers/ai-decision.provider.ts` (`91-113`), `operator-runner.service.ts` (`527-528`)
  - `services/ai-service/src/agent-core/tools/capability-definitions.ts` (`omitLegacySchemaAdditionalProperties:175-187`, `projectOperatorProviderDeclarations:189-198`)
- **Thay đổi:**
  1. Bổ sung nhận diện lỗi Google `INVALID_ARGUMENT` (`thinkingBudget`/`thinkingLevel`, `functionCallingConfig`, `pattern`, numeric/string constraint keywords) và allowlist field path tương ứng.
  2. Khi provider trả `400` deterministic rejection (`![408, 499]`): đánh dấu attempt `NOT_SENT`, giải phóng budget reservation, và map ở `AiDecisionProvider` → `OperatorRunnerService` thành failure rõ ràng (không đẩy `LearningOperatorTask` thành `UNKNOWN`).
  3. Tại `projectOperatorProviderDeclarations`, strip `minLength`, `maxLength`, `minimum`, `maximum`, `exclusiveMinimum`, `exclusiveMaximum`, `multipleOf`, `minItems`, `maxItems`, `pattern` khỏi wire `parameters`, giữ nguyên toàn bộ schema rules ở `inputSchema` Zod của `parseOperatorProviderCall`.
- **Offline Tests (RED → GREEN):** Extend `gemini-transport.test.ts`, `operator-provider-protocol.test.ts`, `ai-capability.service.test.ts`, `ai-decision.provider.test.ts` (fake 400 không tạo `UNKNOWN`, release reservation, 8 Operator tools strip bounds đúng).

### WP-RC2 — Khép 3 lỗ hổng Worker / Outbox v2 Recovery (`W2`)
- **Targets:**
  - `services/ai-service/src/learning-companion/companion.service.ts` (`claim:4480-4540`, `startBackgroundExecution:4601-4613`)
  - `services/ai-service/src/learning-operator/operator-task.service.ts` (`claim:419-460`)
  - `services/ai-service/src/learning-operator/jobs/background-job-recovery.service.ts` (`sweepStaleBindings:179-245`)
- **Thay đổi:**
  1. Bổ sung kiểm tra `dispatchState !== 'NOT_SENT'` và `usageJournal` trong `CompanionService.startBackgroundExecution` (`>= 3`): nếu unresolved → `UNKNOWN` + `outbox.COMPLETE`, giữ `readCheckpoint`, không ép `FAILED`/`DEAD_LETTER`.
  2. Gỡ stale-sweep `learningCompanionTurn` khỏi `OperatorTaskService.claim()` (`444-460`) để chấm dứt xóa nhầm `readCheckpoint` và tách biệt ownership.
  3. Đồng bộ hóa stale lease recovery: hoặc gỡ inline stale-sweep trong `claim()` để `BackgroundJobRecoveryService.sweepStaleBindings()` xử lý thống nhất, hoặc nếu giữ sweep trong `claim()` phải unbind đồng bộ `AiAgentJobOutbox` trong cùng transaction; đồng thời rà `revision: { decrement: 1 }` ở rollback `4537`.
- **Offline Tests (RED → GREEN):** Extend `background-job-recovery.service.test.ts` và Companion/Operator background job unit suites cho case `executionAttempts >= 3` khi `dispatchState='UNKNOWN'/'SENT'`, và case lease expiry → `sweepStaleBindings()` thu hồi sạch không kẹt `CLAIMED`.

### WP-RC3 — Companion `503` Resilience & UX Draft Safety (`C2 + C4`, hoặc `C3` nếu PO duyệt)
- **Mặc định (`C2 + C4`):** Chuẩn bị qualification/cấu hình bật `NEXEDU_AGENT_MODEL_ROUTING_V1_ENABLED` để sử dụng model dự phòng ổn định hơn trong `ai-policy.ts`; bảo đảm lỗi pre-connect `NOT_SENT` không rơi vào `UNKNOWN`; cập nhật UI Companion (`learning-companion-panel.tsx`) giữ lại nội dung câu hỏi vừa gõ cho phép learner bấm gửi lượt mới (`turnId` mới) khi lượt trước kết thúc `UNKNOWN`.
- **Nếu PO chọn `C3`:** Cập nhật ngoại lệ §10 cho `HTTP 503 UNAVAILABLE` trước, sau đó triển khai bounded backoff + jitter (hoặc failover project/model không lỗi) tối đa 1–2 lần trong `AiCapabilityService.dispatch()`.

---

## 5. Chiến lược kiểm chứng trên hệ thống hiện tại (Không replay historical requests)

1. **Tầng 1 — Offline Unit & Guarded DB Verification (không gọi Gemini):**
   - Chạy toàn bộ regression vừa mở rộng tại `@lms/ai-service` và `web-client` (`vitest`, `tsc --noEmit`, `build`).
   - Chạy `operator-recovery.database.test.ts` (với `with-development-database.mjs --service ai` và run-owned IDs tự cleanup) để verify transaction/outbox state thật trên Postgres Dev.
2. **Tầng 2 — Controlled Runtime Worker/Kafka Window (G03 — không phụ thuộc Gemini):**
   - Bật `auth`, `course`, `learning`, `ai-service` (API + Dispatcher + Worker kết nối Kafka thật), dùng fake/scripted transport tạo **run-owned fixture mới**:
     (a) Case kết thúc `UNKNOWN`: xác minh `afterRun()` (`releasedCompanionTerminal`) chuyển fresh outbox từ `CLAIMED` sang `COMPLETE`, **không** kẹt như `95f1f8fe`.
     (b) Case worker timeout/mất heartbeat: xác minh `sweepStaleBindings()` thu hồi outbox sạch sẽ sang `RETRY_WAIT`/`DEAD_LETTER`/`COMPLETE` không bị `leaseToken !== boundLeaseToken` chặn.
     (c) Case Owner Apply + lost ACK + readback (khi PO cấp phép 1 run-owned fixture riêng).
3. **Tầng 3 — Bounded Fresh Provider Smoke (G01, G06, G02 sơ bộ):**
   - Sau khi Tầng 1–2 PASS, chạy với tài khoản dev & ID mới hoàn toàn (giữ nguyên mọi historical `UNKNOWN`):
     - **1 fresh Operator goal** (không Apply): mục tiêu đạt tool call (`search_skills`/`read_skill`) + `ask_user`/`present_candidate` + `GET /tasks/{id}` readback. Nếu vẫn trả `400`, `O1` sẽ thu được `DIAG` + `FIELDS` chính xác ngay trong 1 lần thử rồi dừng (nếu là `Schema` keyword thì kích hoạt `O3` `parametersJsonSchema`).
     - **2 fresh Companion turns** (1 câu SQL tổng quát + 1 follow-up cùng hội thoại) qua full Kafka → Worker pipeline: xác minh nhận được answer tiếng Việt đúng yêu cầu, không kích hoạt progress tạo roadmap sai, và outbox chuyển `COMPLETE`.

---

## 6. Quyết định & Authorization cần từ PO cho bước tiếp theo

- [ ] **Quyết định 1 — Chính sách `HTTP 503 UNAVAILABLE` (§10):**
  - *Phương án A (Giữ chặt §10):* Không retry/failover sau `SENT` khi gặp `503`; phê duyệt mở & qualify **Model Routing / Model dự phòng (`C2`)** (hoặc Paid tier / Project bổ sung nếu Free Tier `gemini-3.5-flash-lite` tiếp tục nghẽn) + **UX giữ draft (`C4`)**.
  - *Phương án B (Ngoại lệ hẹp `C3`):* Cho phép retry có backoff + jitter / đổi project-model tối đa 1–2 lần **duy nhất cho `HTTP 503 UNAVAILABLE`** (vẫn cấm tuyệt đối với timeout/network drop/`429`).
- [ ] **Quyết định 2 — Hướng xử lý `400` Operator:**
  Phê duyệt triển khai **`O1 + O2`** trước (tách `400` khỏi `UNKNOWN`, mở rộng diagnostic, strip min/max bounds trên wire `parameters` giống Companion) hay yêu cầu chuyển thẳng sang **`parametersJsonSchema` (`O3`)**.
- [ ] **Quyết định 3 — Phê duyệt phạm vi thực thi kế tiếp:**
  1. Cấp phép thực hiện code fixes offline cho **WP-RC1**, **WP-RC2** và phần được chọn của **WP-RC3** (kèm unit + guarded DB tests + independent review).
  2. Sau khi offline PASS, cấp bounded runtime allowance mới cho **Tầng 2 (Kafka/Worker G03)** và **Tầng 3 (fresh Operator/Companion smoke — 1 goal + 2 turns)**.
  3. Xác nhận tiến độ xử lý riêng **G05 (S1/S2/S3 credential disposition & rotation)** qua owner bảo mật tương ứng.
