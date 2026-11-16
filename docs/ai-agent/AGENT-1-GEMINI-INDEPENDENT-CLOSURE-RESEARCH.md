# NexEdu — Agent 1 Independent Comprehensive Root-Cause & Closure Research

**Date:** 2026-11-13  
**Mode:** Research Only — Independent Principal AI Systems Investigation (Zero production/test/config/runtime mutations executed)  
**Scope:** Agent 1 (`Learning Companion` + `Learning Operator`) end-to-end across Web UI (`apps/web-client`), Gateway/Auth (`packages/nestjs-common`), Owner/Façade (`services/learning-service`), AI Runtime/Provider (`services/ai-service`), shared contracts (`packages/types`), and Gemini API integration (`ai.google.dev`).  

> **Epistemic Tagging Legend Used Throughout This Report**
> - **[Observed Current Source]**: Directly verified against current repository files and line ranges inspected in this investigation.
> - **[Historical Doc Evidence]**: Reported in baseline documentation (`AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md`, `AGENT-1-ROOT-CAUSE-RESEARCH-AND-SOLUTION-PLAN.md`, `AGENT-1-TECHNOLOGY-ADOPTION-ASSESSMENT.md`, `NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md`, `AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md`, `MASTER-PRODUCT-PLAN.md`, `AGENTS.md`), especially §11–§15. Not treated as current runtime truth unless corroborated by source or runtime evidence.
> - **[External Specification]**: Verified against official Google Gemini API (`ai.google.dev`) specifications/documentation.
> - **[Inference / Hypothesis]**: Engineering inference or causal hypothesis pending controlled runtime proof.

---

## 1. Executive Verdict

**Verdict: Agent 1 is NOT yet functionally closed, and the §15 "0/6 physical Gemini calls" stoppage did NOT test any of the recent O1/O2/S01–S08/G01–G06 fixes against live Gemini.**

Three independent facts define the current state of Agent 1:

1. **The §15 fresh qualification stoppage (`0/6` physical Gemini calls) was a self-inflicted Owner admission gate defect, not a Gemini outage or quota exhaustion.**  
   **[Observed Current Source]** Both `AgentOwnerService.admit()` (`services/learning-service/src/modules/agent-owner/agent-owner.service.ts:264`) and `prepare()` (`:301`) invoke `assertPolicyReady()` (`:918-920`), which unconditionally rejects calls with HTTP 503 `UNAVAILABLE` unless `this.policy.allowApply === true` (`NEXEDU_OPERATOR_ALLOW_APPLY=true`). When the Development launcher ran Learning Service with `ALLOW_APPLY=false` (intended to protect real roadmap mutations), Owner admission blocked Operator *discovery/preparation* before any task could reach `ai-service`, Kafka outbox, or Gemini.

2. **Confirmed unresolved state-machine bugs still exist in current source code—independent of Gemini API behavior—that trap both Operator HTTP 400 and Companion HTTP 503 into unrecoverable `UNKNOWN` dead-ends:**
   - **Confirmed Defect 1 (Operator deterministic 400 `INVALID_ARGUMENT` → `UNKNOWN_OUTCOME` trap & broken `/recover`):** In `services/ai-service/src/learning-operator/operator-runner.service.ts:527-529` and `operator-task-view.ts:170-173`, an explicit Google HTTP 400 (`PROVIDER_HTTP_ERROR`, `notDispatched=false`, zero output tokens, zero Owner write) causes `OperatorRunnerService` to release the task as `status = 'PARTIAL'` with `outcome.reason = 'UNKNOWN_OUTCOME'`, projected to UI `harness.state = 'UNKNOWN'`. The web client (`apps/web-client/src/components/roadmap/personal/operator/learning-operator-state.ts:74-94`) then locks the learner panel and polls `/recover` every 15s—where `OperatorTaskService.recover()` (`operator-task.service.ts:1064, 1279-1292`) hits a permanent dead-end because `task.status === 'PARTIAL'` (not `'UNKNOWN'`) and `attempt.status === 'UNKNOWN'` (not `'FAILED'`). Meanwhile, `AiCapabilityService.recordUnknown()` (`ai-capability.service.ts:810-812`) already recognized the 4xx rejection (`rejected ? 'FAILED' : 'UNKNOWN'`) on `AiProviderRequest`, yet left `ai_provider_attempts` inconsistently anchored on `|CERTAINTY=SENT`.
   - **Confirmed Defect 2 (Companion explicit HTTP 503 → `UNKNOWN_OUTCOME` terminal freeze):** In `services/ai-service/src/learning-companion/companion.service.ts:5238-5243` (and similarly in `executeReadTurn` at `L1758-1760`), when Gemini explicitly responds HTTP 503 `UNAVAILABLE` (`notDispatched=false`, zero `usage`), `providerFailure()` sets neither `definitelyNotSent` nor `usage`, causing `finish(lease, 'UNKNOWN', 'UNKNOWN_OUTCOME', 'UNKNOWN', ...)`—classifying a synchronously rejected provider capacity error identically to an indeterminate mid-flight timeout.
   - **Confirmed Defect 3 (Companion Read incomplete schema sanitization):** While §13 introduced `projectOperatorDecodingSchema()` (`capability-definitions.ts:175-194`) to strip `additionalProperties` and numeric/string constraint bounds from Operator tool declarations, `projectCompanionReadProviderDeclarations()` (`capability-definitions.ts:213-223`) only deletes top-level `additionalProperties` per `callProperties` entry—leaving `minItems: 1`, `maxItems: maxCalls`, and any nested `additionalProperties` intact.
   - **Confirmed Defect 4 (Architectural bloat & dead duplicate code):** `companion.service.ts` is 5,589 lines; `learning-companion-panel.tsx` is 3,794 lines; `OperatorTaskService.claim()` (`operator-task.service.ts:464-487`) cross-sweeps Companion turns inside Operator claims using a shared admission lock and shared `maxSlots = 2` permit pool; and ~3,000+ lines of orphaned duplicate `agent-owner/{operator,companion}` + `agent-owner/policies/ai-policy.ts` code remain inside `services/learning-service` (unimported by `AgentOwnerModule`, yet still imported by `scripts/evaluate-learning-operator.ts`).

3. **Architectural Recommendation:** **Adopt a Hybrid Simplification + Stabilization path (targeted safety-preserving fixes + high-debt runtime pruning + freezing/quarantining non-MVP composition complexity)**—*not* a rewrite to LangGraph/Mastra/Temporal/MCP/`@google/genai`, and *not* blind continuation of surface patches on a 5,589-line god service. All correctness invariants (Owner fencing, `ServiceTokenGuard` + `UserIntent`, original receipt lookup, atomic Redis quota + PostgreSQL generation accounting, and genuine mid-flight `UNKNOWN` preservation) must remain intact.

---

## 2. Verified Baseline (`FIXED` / `PARTIAL` / `UNVERIFIED` / `BLOCKED`)

| Domain / Deliverable | Baseline Status | Observed Current Source & Evidence Summary |
| :--- | :--- | :--- |
| **§14 Synthetic Runtime (DB/Kafka/Redis)** | **FIXED (Synthetic Only)** | **[Historical Doc Evidence]** 5/5 actual Development DB/Kafka/Redis scenarios passed, 6 broker ACKs verified, 67/67 focused regressions passed, terminal completion bugs (`RUN_COMPANION` `leaseToken + 1` in `background-job-worker.service.ts`, `releasedCompanionTerminal` check in `background-job-recovery.service.ts:84-88`) fixed in source. Zero real Gemini calls and zero real Owner Apply executed. |
| **§15 Owner Safe-Off vs Admission Separation** | **BLOCKED (Confirmed Defect)** | **[Observed Current Source]** `AgentOwnerService.admit()` (`:264`) and `prepare()` (`:301`) enforce `assertPolicyReady()` (`:918-920`) requiring `this.policy.allowApply === true`, blocking all Operator goal admissions with HTTP 503 whenever `NEXEDU_OPERATOR_ALLOW_APPLY=false`. |
| **G01 — Operator Schema (`O2`) & Live Provider Decision** | **UNVERIFIED (Blocked by §15) + PARTIAL Source Fix** | **[Observed Current Source]** `projectOperatorDecodingSchema()` (`capability-definitions.ts:175-194`) strips `additionalProperties`, `anyOf`, `description`, numeric/string bounds (`minLength`, `maxLength`, `minItems`, `maxItems`, `minimum`, `maximum`, etc.) from Operator `parameters`. However, **0 live Gemini calls** have executed on this code due to §15. |
| **G01 — Operator HTTP 400 Attribution & Recovery (`E13`)** | **BROKEN (Confirmed Defect)** | **[Observed Current Source]** Deterministic HTTP 400 (`BAD_REQUEST`, `|CERTAINTY=SENT`) still sets Operator `learning_operator_usage_attempts = 'UNKNOWN'`, releases task as `PARTIAL` (`UNKNOWN_OUTCOME`), displays UI `UNKNOWN`, and loops `/recover` into a dead-end (`operator-runner.service.ts:527-529`, `operator-task.service.ts:1064, 1279-1292`). |
| **G06 — Companion HTTP 503 Handling & Multi-Turn SQL Quality** | **BROKEN (Attribution Defect) / UNVERIFIED (Live SQL + Follow-up)** | **[Observed Current Source]** Explicit Google HTTP 503 with zero generation falls through to `UNKNOWN` / `UNKNOWN_OUTCOME` (`companion.service.ts:5238-5243`, `1758-1760`); `retryableProviderFailure = () => false` blocks failover; `projectCompanionReadProviderDeclarations` (`capability-definitions.ts:213-223`) keeps array bounds/nested keywords. Real SQL answer + follow-up memory remain unverified against live Gemini. |
| **G02 — Grounding, Citations & Permissioned Context** | **UNVERIFIED** | **[Observed Current Source]** `COMPANION_READ` contracts exist (`packages/types/src/companion-read-contract.ts`), `assertDataPolicy` enforces fail-closed policy on AI capability dispatch (`ai-capability.service.ts`), but live grounded output with real permissioned reads and UI citation consistency has not executed post-fixes. |
| **G03 / G04 — Recovery, Multi-Process Rebalance & Real Owner Apply** | **PARTIAL (Synthetic Complete / Live Pending)** | **[Observed Current Source]** Worker lease renewal, outbox `CLAIMED` recovery, and `COMPLETE` tombstones exist in `background-job-worker.service.ts` and `background-job-recovery.service.ts`; `@Roles`/`AgentOwnerService` fences exist. Real process crash/Kafka rebalance, live `execute` readback reconciliation, and lost-ACK recovery remain unverified. |
| **G05 — Security Trust Chain (`S1`, `S2`, `S3`)** | **PARTIAL (Code Hardened / Credential Rotation BLOCKED)** | **[Observed Current Source]** `InternalGuard` (`INTERNAL_REQUIRE_SCOPED_TOKEN !== 'false'`), `ServiceTokenGuard` (method/path/requestId/bodyHash/purpose/scopes + separate `userIntent`), and `service-client-auth.config.ts` are implemented. **[Historical Doc Evidence]** S1 (shared Upstash credential), S2 (Gateway/Auth signer-verifier parity), and S3 (exposed `SERVICE_CLIENT_AUTH_KEYS`) await owner-controlled rotation & old-key rejection proof. |
| **Provider Diagnostics (`gemini-transport.ts`)** | **FIXED IN SOURCE / UNVERIFIED IN LIVE 400** | **[Observed Current Source]** `SAFE_PROVIDER_FIELD_PATH` and `providerDiagnosticCode` (`gemini-transport.ts`) log safe diagnostic codes/field paths without raw prompts/secrets. Pending live 400/503 verification. |

---

## 3. Evidence Matrix

| Issue ID | Component & Exact Source Anchor | Observed Current Source Behavior vs Gap | Evidence Source | Confidence |
| :--- | :--- | :--- | :--- | :--- |
| **§15-BLOCK** | `services/learning-service/src/modules/agent-owner/agent-owner.service.ts:264, 301, 918-920`; `policies/agent-owner.policy.ts:14-16` | `admit()` & `prepare()` call `assertPolicyReady()`, throwing `operatorError('UNAVAILABLE', 503)` whenever `allowApply` (`NEXEDU_OPERATOR_ALLOW_APPLY === 'true'`) is `false`. Blocks safe-off testing before any AI/outbox call. | Observed Source + §15 Doc | **CONFIRMED (100%)** |
| **G01-400-TRAP** | `services/ai-service/src/capabilities/ai-capability.service.ts:810-812, 132`; `providers/ai-decision.provider.ts:98-102`; `operator-runner.service.ts:429-432, 527-529`; `operator-task-view.ts:170-173`; `operator-task.service.ts:1064, 1279-1292`; `apps/web-client/.../learning-operator-state.ts:74-94` | Synchronous Gemini 4xx rejection (`CERTAINTY=SENT`, zero output) marks `AiProviderRequest='FAILED'` but `ai_provider_attempts` ambiguous, Operator throws `PROVIDER_HTTP_ERROR` (`notDispatched=false`) → `PARTIAL` (`UNKNOWN_OUTCOME`) → UI `UNKNOWN` polling `/recover` every 15s → `/recover` dead-end (`task.status !== 'UNKNOWN'`, `attempt.status === 'UNKNOWN'`). | Observed Source | **CONFIRMED (100%)** |
| **G01-SCHEMA** | `services/ai-service/src/agent-core/tools/capability-definitions.ts:175-204`; `operator-provider-protocol.ts`; `provider-registry.ts` | `projectOperatorDecodingSchema` strips `additionalProperties`, `anyOf`, and min/max bounds from Operator `parameters`. Live `generateContent` with `mode: 'ANY'` across Operator tools has not yet run on this schema projection. Also uses `parameters` (legacy subset) rather than `parametersJsonSchema`. | Observed Source + External Docs | **HIGH (Schema fix present; live efficacy UNVERIFIED)** |
| **G06-503-TRAP** | `services/ai-service/src/learning-companion/companion.service.ts:5238-5243, 1758-1760`; `ai-companion.provider.ts` | Explicit Gemini HTTP 503 (`notDispatched=false`, zero `usage`) triggers `finish(lease, 'UNKNOWN', 'UNKNOWN_OUTCOME', 'UNKNOWN', ...)` instead of bounded retryable `FAILED` (e.g., `PROVIDER_UNAVAILABLE`). `retryableProviderFailure = () => false` prohibits cross-model/project fallback. | Observed Source | **CONFIRMED (100%)** |
| **G06-SCHEMA** | `services/ai-service/src/agent-core/tools/capability-definitions.ts:213-223` | `projectCompanionReadProviderDeclarations()` strips only top-level `additionalProperties` from `callProperties`, leaving `minItems: 1`, `maxItems: maxCalls`, and any nested `additionalProperties` untouched. | Observed Source | **CONFIRMED (100%)** |
| **ROUTING-GATE** | `services/ai-service/src/agent-core/policies/ai-policy.ts:6-30, 425-426`; `ai-capability.service.ts:resolution` | `geminiTasks.operator` defaults to `gemini-3.8-flash` (`5 RPM / 20 RPD` local cap) unless `NEXEDU_OPERATOR_APPROVED_POLICY` matches `publicGoalCatalog` (`gemini-3.5-flash-lite`); `gemini-3.8-flash` `thinkingLevels` uses `'LOW'` (`MINIMAL` unsupported per Google specs); `agentRouting` cross-tier fallback stays OFF unless explicit env flags + baseline are active. | Observed Source + External Specs | **CONFIRMED (100%)** |
| **ARCH-DEBT** | `services/ai-service/src/learning-companion/companion.service.ts` (5,589L); `companion-composition.ts`; `operator-task.service.ts:464-492`; `apps/web-client/.../learning-companion-panel.tsx` (3,794L); `services/learning-service/src/modules/agent-owner/{operator,companion}` + `policies/ai-policy.ts` | ~3,000+ lines of orphaned legacy Agent 1 code in `learning-service` (unloaded by `AgentOwnerModule`, still referenced by `evaluate-learning-operator.ts`); 5.5k-line Companion god service mixing 6 concerns; cross-lane sweep & shared `maxSlots = 2` permit pool coupling Operator and Companion. | Observed Source | **CONFIRMED (100%)** |
| **G05-SEC** | `packages/nestjs-common/src/guards/internal.guard.ts`; `service-token.guard.ts`; `src/http/service-auth.ts`; `service-client-auth.config.ts` | Scoped service token & `UserIntent` guards implemented. `INTERNAL_REQUIRE_SCOPED_TOKEN !== 'false'` must remain enforced; S1 (shared Upstash token), S2 (Gateway/Auth key parity), and S3 (`SERVICE_CLIENT_AUTH_KEYS` rotation) still lack rotation proof. | Observed Source + §11 Doc | **CONFIRMED GAP (Operational/Rotation)** |

---

## 4. Deep Root-Cause Findings (End-to-End Execution Trace)

Tracing the full request and state lifecycle:
`User → Web → Gateway → Learning (Façade/Owner) → AI Service → Gemini Provider → Worker/Outbox → Owner Execute → Persisted Readback → UI`

### 4.1 Finding RC-1: §15 Owner Admission Block (`ALLOW_APPLY=false` Stops Safe Inference at Entry)

- **Expected Behavior:** Setting `NEXEDU_OPERATOR_ALLOW_APPLY=false` must allow Learners to submit a goal, run Gemini tool-calling discovery/clarification/proposal preview (`prepare` / draft roadmap preview), inspect readbacks, and *only* block final confirmed roadmap mutations (`confirm` / `apply` / `execute`).
- **Actual Behavior (`0/6` Gemini Calls in §15):** Every `POST` to Learning Façade `/admit` hits `AgentOwnerService.admit()` (`agent-owner.service.ts:264`), which calls `this.assertPolicyReady()` (`:918-920`):
  ```ts
  private assertPolicyReady(): void {
    if (!this.policy.enabled || !this.policy.allowApply || this.policy.taskTtlMs <= 0)
      throw operatorError('UNAVAILABLE', 503);
  }
  ```
  `AgentOwnerService.prepare()` (`:301`) invokes the exact same `assertPolicyReady()`. Meanwhile, in `services/ai-service`, `ai-policy.ts:448-449` cleanly models `enabled` separately from `allowApply`, and `OperatorTaskService` only enforces `allowApply` at confirmation/apply boundaries.
- **Exact Failure Boundary:** `AgentOwnerService.admit()` (`services/learning-service/src/modules/agent-owner/agent-owner.service.ts:264`) and `prepare()` (`:301`).
- **Status:** **Confirmed Root Cause** (verified directly in source; explains §15 `0/6` physical Gemini calls, zero Kafka outbox records, and immediate HTTP 503 before AI dispatch).
- **Coupling Risk:** `agent-facade.controller.ts` routes Operator admissions through `AgentOwnerService`. Because Learning's dev launcher explicitly sets `ALLOW_APPLY=false` for safety while AI Service may have `enabled=true`, split-brain policy interpretation completely disables Operator discovery.

### 4.2 Finding RC-2: Deterministic HTTP 400 Attribution & `UNKNOWN_OUTCOME` Infinite Polling Trap (`E13`)

- **Expected Behavior:** When Google returns synchronous HTTP 400 (`INVALID_ARGUMENT` / schema or payload rejection) with zero generated output and zero Owner side effects, the system should:
  1. Record atomic dispatch certainty as `SENT` (wire request hit Gemini) with `0` usage tokens,
  2. Classify the Operator attempt/task cleanly as terminal `FAILED` with a safe diagnostic code (e.g., `PROVIDER_SCHEMA_REJECTED` / `INVALID_INPUT`)—**never** `UNKNOWN_OUTCOME`, and
  3. Surface an actionable non-spinning error in the UI without triggering `/recover` polling.
- **Actual Behavior (Confirmed Split-Brain Across 5 Modules):**
  1. **`gemini-transport.ts` (`parseErrorResponse`):** Receives HTTP 400 and correctly reports `dispatchCertainty = 'SENT'` with `SAFE_PROVIDER_FIELD_PATH` diagnostic metadata (`GEMINI_HTTP_400_INVALID_ARGUMENT` etc.).
  2. **`ai-capability.service.ts:810-812` (`recordUnknown`):** Detects HTTP 4xx (`![408, 499].includes(providerStatus)`) and calls `finishWithoutDispatch(row, 'FAILED', errorReason(error))` on `AiProviderRequest`, **but** the earlier `updateAttempt` / attempt tracking (`attemptDispatchCertainty` parsing `|CERTAINTY=SENT` at `:132`, `:1112`) leaves `ai_provider_attempts.dispatchState = 'UNKNOWN'` whenever the response precedes terminal accounting, creating mixed signals (`Request=FAILED`, `Attempt.outcome=|CERTAINTY=SENT`, `dispatchState='UNKNOWN'`).
  3. **`ai-decision.provider.ts:98-102`:** Throws `OperatorProviderError('PROVIDER_HTTP_ERROR', ..., status=400, ..., notDispatched=false)`.
  4. **`operator-runner.service.ts:429-432, 527-529`:** Maps `!definitelyNotSent` to `recordCapabilityRequest(lease, requestId, 'UNKNOWN', projection)` and in the `catch` block:
     ```ts
     const reason = pendingOwnerPrepareInFlight ? 'UNKNOWN_OUTCOME'
       : error instanceof OperatorProviderError && !error.notDispatched
         && ['LOCAL_QUOTA_DENIED', 'PROVIDER_HTTP_ERROR', 'UNAVAILABLE'].includes(error.code)
         ? 'UNKNOWN_OUTCOME' : code ?? 'UNAVAILABLE';
     await this.release(lease, 'PARTIAL', { reason });
     ```
     **Notice the bug:** `PROVIDER_HTTP_ERROR` with `providerStatus = 400` (`notDispatched = false`, `!pendingOwnerPrepareInFlight`) is unconditionally forced into `PARTIAL` + `UNKNOWN_OUTCOME`, alongside `LOCAL_QUOTA_DENIED` (`notDispatched=false`? Even worse if misset) and `503`.
  5. **`operator-task-view.ts:170-173` & `learning-operator-state.ts:74-94` & `operator-task.service.ts:1064, 1279-1292`:**
     `operatorTaskView()` maps `status === 'PARTIAL' && outcome?.reason === 'UNKNOWN_OUTCOME'` to `harness.state = 'UNKNOWN'`. The frontend enters `UNKNOWN` recovery mode and auto-polls `POST /recover` every 15 seconds. On the backend, `OperatorTaskService.recover()` guards on `status === 'UNKNOWN'` (`:1064`) or `attempt.status === 'FAILED'` (`:1279-1292`). Because `task.status === 'PARTIAL'` and `attempt.status === 'UNKNOWN'`, `/recover` cannot transition or clear `pendingAiRequestId`—leaving the learner trapped in an eternal `UNKNOWN` banner.
- **Exact Failure Boundary:** `OperatorRunnerService` (`operator-runner.service.ts:429-432, 527-529`), `OperatorTaskService.recover()` (`operator-task.service.ts:1064, 1279-1292`), and `AiCapabilityService` attempt state sync (`ai-capability.service.ts:810-812`).
- **Why §13's `E13` Schema Fix Is Necessary But Not Sufficient:** Even if `projectOperatorDecodingSchema()` resolves one class of 400s, *any* future HTTP 400 (oversized learner goal context, blocked safety setting, model mismatch, unsupported param) will immediately re-trigger this exact `UNKNOWN_OUTCOME` trap until the runner/recovery boundary distinguishes **deterministic pre-generation 4xx rejection** from **mid-flight uncertainty** (`timeout`, connection reset, `5xx` during partial stream, or `pendingOwnerPrepareInFlight`).

### 4.3 Finding RC-3: Companion HTTP 503 Attribution (`Wave 3`) & Non-Recovery Dead-End

- **Expected Behavior:** When Gemini returns synchronous HTTP 503 `UNAVAILABLE` ("model currently experiencing high demand") with zero generated tokens (`usage === undefined`, no tool execution, no DB mutation), Companion should clearly surface a temporary provider capacity failure (`FAILED` with safe retryable code like `PROVIDER_UNAVAILABLE` + user-friendly "Model busy, try again"), allowing the learner to retry cleanly in the UI without tainting the conversation turn as `UNKNOWN_OUTCOME`.
- **Actual Behavior (`companion.service.ts:5238-5243` & `:1758-1760`):**
  ```ts
  if (failure.definitelyNotSent) await this.finish(lease, 'FAILED', ...);
  else if (failure.usage) await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', 'SENT', undefined, failure.usage);
  else await this.finish(lease, 'UNKNOWN', record(error) && error.code === 'PROVIDER_TIMEOUT'
    ? 'PROVIDER_TIMEOUT_UNKNOWN' : 'UNKNOWN_OUTCOME', 'UNKNOWN', undefined, failure.usage);
  ```
  Because HTTP 503 is `dispatchCertainty = 'SENT'` (`notDispatched = false`) and returns no `usage`, Companion forces `status = 'UNKNOWN'`, `outcome = 'UNKNOWN_OUTCOME'`, `dispatchCertainty = 'UNKNOWN'`. Simultaneously:
  - `retryableProviderFailure = () => false` prohibits failover inside the turn.
  - `AiCapabilityService` (`:1069`) places that `(project, model)` on a **30-second Redis cooldown**.
  - On HTTP 503, per §10 safety rules, auto-failover *after* `SENT` is intentionally disallowed (`SENT` post-dispatch ambiguity rule) unless `503` is verified as synchronous server-side pre-execution capacity rejection or the user retries on a fresh turn (where Redis cooldown routes the *new* turn to the next candidate if multiple projects exist).
- **Root-Cause Nuance:** `gemini-3.5-flash-lite` / `gemini-3.8-flash` 503 errors are **upstream Google capacity/congestion events**, NOT NexEdu code bugs—but NexEdu amplifies a transient 503 into a scary permanent `UNKNOWN_OUTCOME` dead-end because `companion.service.ts` only checks `definitelyNotSent` vs `usage` and ignores synchronous HTTP status attribution (`providerStatus === 503` / `429`).

### 4.4 Finding RC-4: Worker Lease, Cross-Lane Coupling & Outbox Lifecycle

- **Observed Current Source:**
  - `BackgroundJobWorkerService` (`background-job-worker.service.ts`) runs Kafka consumer group `'ai-background-worker-v2'`, acquires Redis permits bounded to `maxSlots <= 2`, renews leases, and uses `leaseToken + 1` in `completeClaim` for `RUN_COMPANION`.
  - `BackgroundJobRecoveryService` (`background-job-recovery.service.ts:84-88`) handles `releasedCompanionTerminal` cleanly so Companion terminal completions don't double-complete.
  - **Confirmed Coupling Defect (`operator-task.service.ts:464-492`):** Inside `OperatorTaskService.claim()`, the Operator admission path acquires a shared `operatorAdmissionLock`, checks concurrency against the **same `maxSlots = 2` slot pool**, and **actively cross-sweeps `learningCompanionTurn` rows**. Meanwhile `companion.service.ts` explicitly rejects `createTurn` with `429 BUSY` when an Operator task is active (`createTurn` vs Operator mutual exclusion). While mutual exclusion per learner prevents conflicting mutations, coupling background worker `maxSlots = 2` and Operator `claim()` sweeping Companion state creates brittle cross-lane dependencies and hidden lock contention.

### 4.5 Finding RC-5: Web UI Hydration & Recovery Loop Alignment

- **Observed Current Source (`apps/web-client/src/components/roadmap/personal/operator/learning-operator-state.ts:74-94` & `learning-companion-panel.tsx:3420-3495`):**
  - The UI cleanly derives visible state from `operatorTaskView()` (`operatorVisibleStatus`) and initiates `operatorAutoPollDelay` (15,000 ms) whenever `operatorTaskNeedsRecovery` returns true (`UNKNOWN`).
  - Once RC-2 stops misclassifying HTTP 400 (`BAD_REQUEST`) as `UNKNOWN_OUTCOME`, UI recovery polling will naturally stop misfiring on deterministic client/schema rejections and only fire on genuine mid-flight `UNKNOWN` states.

---

## 5. Gemini Provider & Configuration Assessment

### 5.1 `countTokens` vs `generateContent` — Why `countTokens` Never Proved `generateContent` Validity

- **[External Specification]** Gemini's `:countTokens` endpoint tokenizes inputs (`contents`, and optionally `systemInstruction` / `tools` depending on client formatting) and checks token counts/structural basic typing, **but it does NOT compile the constrained-decoding finite-state machine (FSM)** used during `generateContent` when `toolConfig.functionCallingConfig.mode = 'ANY'` (or `'AUTO'`) is active.
- **[Observed Current Source]** In `ai-decision.provider.ts` and `provider-registry.ts`:
  - `OPERATOR` mode sends tool declarations under `mode: 'ANY'`, forcing the model to select one of 8 Operator functions on every turn (including `stop_operator` with a large reason enum and nested `reasonClaims` object schemas).
  - Even when `countTokens` returns HTTP 200, `generateContent` can fail with **HTTP 400 `INVALID_ARGUMENT`** if:
    1. The compiled grammar/FSM across all active tool schemas exceeds Google's internal state-space limit ("specified schema produces a constraint that has too many states for serving"),
    2. Schema keywords unsupported by Google's legacy `Schema` proto appear (`additionalProperties`, `anyOf` + `required` combinations, numeric/string length bounds depending on API version), or
    3. Nested `thinkingConfig.thinkingLevel` conflicts with the target model.

### 5.2 Tool Declarations: Legacy `parameters` vs Standard `parametersJsonSchema`

- **[External Specification (`ai.google.dev`)]**:
  - Gemini REST API (`v1beta` `FunctionDeclaration`) defines two distinct fields:
    1. `parameters`: Google's custom OpenAPI 3.0 Schema subset (`Schema` proto). Does **not** allow `additionalProperties`, `$schema`, `anyOf` in many positions, or arbitrary JSON Schema keywords; constrained decoding enforces stricter schema limits.
    2. `parametersJsonSchema`: Accepts standard JSON Schema (`additionalProperties`, `$defs`, `anyOf`, numeric constraints, etc.) directly in modern Gemini 2.x/3.x REST models, with fewer manual keyword-stripping pitfalls.
- **[Observed Current Source (`capability-definitions.ts:175-223`, `provider-registry.ts`)]**:
  - NexEdu currently emits **`parameters`** via `projectOperatorDecodingSchema(projectProviderSchema(inputSchema))` (`:203`) and `projectCompanionReadProviderDeclarations()` (`:213-223`).
  - §13 stripped `additionalProperties`, `anyOf`, `description`, `minLength`, `maxLength`, `minItems`, `maxItems`, `minimum`, `maximum`, `exclusiveMinimum`, `exclusiveMaximum`, `multipleOf`, `pattern` from **Operator** `parameters`.
  - **Unpatched Gap in Companion Read:** `projectCompanionReadProviderDeclarations()` (`:213-223`) only strips top-level `schema.additionalProperties`, leaving `minItems: 1`, `maxItems: maxCalls`, and any nested `additionalProperties` inside `calls.items.properties`—risking HTTP 400 if Gemini rejects those constraints inside `parameters` under structured/tool decoding.
- **Hypothesis on Remaining Operator 400 Risk (To Be Tested in Phase 2 Verification):** If Operator's `projectOperatorDecodingSchema()` still triggers 400 on `generateContent` during fresh Gemini verification, the two prime suspects are: (a) **combined schema breadth** (declaring all 8 tools with deeply nested arrays/reason enums simultaneously under `mode: 'ANY'`), or (b) `parameters` OpenAPI subset quirks vs `parametersJsonSchema`. Switching cleanly or reducing concurrent Operator tools/nesting must wait for one single controlled live probe after fixing §15—do not guess blindly.

### 5.3 Model Selection, Thinking Levels, Tiers, and Quota Routing

- **[Observed Current Source (`ai-policy.ts:6-30, 425-426`)]**:
  - `geminiTasks.companion` = `'gemini-3.5-flash-lite'` (`rpm: 15, tpm: 250_000, rpd: 500`, `thinkingLevel: 'MINIMAL'`).
  - `geminiTasks.operator` = `'gemini-3.8-flash'` (`rpm: 5, tpm: 250_000, rpd: 20`, `thinkingLevel: 'LOW'`), OR `'gemini-3.5-flash-lite'` when `NEXEDU_OPERATOR_APPROVED_POLICY` matches `publicGoalCatalog` (`'creator-metadata'`).
  - Fallback models defined in `agentRouting`: `gemini-3.1-flash-lite` (Lightweight) and `gemini-3.6-flash` (Advanced), **disabled by default** unless `NEXEDU_AGENT_MODEL_ROUTING_V1_ENABLED=true` AND explicit cutover/eligibility gates are met.
- **[External Specification (`ai.google.dev`)]**:
  - **`gemini-3.8-flash`**: 1M input / 64k output; supports `thinkingLevel` = `low` / `medium` / `high` (`minimal` returns an error; default `medium`). Current `ai-policy.ts:29` sets `'LOW'`, which **matches Google specs** (good).
  - **`gemini-3.5-flash-lite`**: 1M input; ultra-low-latency model with `thinkingLevel` support including `minimal`.
  - **HTTP 503 `UNAVAILABLE` vs HTTP 429 `RESOURCE_EXHAUSTED`:**
    - `429 RESOURCE_EXHAUSTED` = Project RPM/TPM/RPD rate/quota limit breached.
    - `503 UNAVAILABLE` ("This model is currently experiencing high demand") = **Upstream Google regional/shared serving capacity overload**, unrelated to project RPM counters. Google's Free Tier experiences materially higher 503 congestion during peak hours than Paid Tier 1, and Google explicitly documents exponential backoff with jitter + secondary model fallback for 503s.
- **Provider-Side Checks Codex / PO Must Execute (Cannot Be Verified From Repo Alone):**
  1. Confirm via `NEXEDU_GEMINI_PROJECTS_JSON` (without printing keys) whether configured Google Cloud projects are **Free Tier** or **Paid Tier 1** in AI Studio (`aistudio.google.com` → Usage & Billing).
  2. Verify whether `gemini-3.8-flash` Free Tier `RPD=20 / RPM=5` is sufficient for a full end-to-end Operator acceptance run (6–10 turns/calls consume 30–50% of daily RPD per project).
  3. Confirm live availability of `gemini-3.5-flash-lite`, `gemini-3.8-flash`, and `gemini-3.6-flash` on the configured API key/project (e.g., whether `NEXEDU_OPERATOR_APPROVED_POLICY` is set or unset in the running dev launcher).

---

## 6. Architecture and Simplification Assessment

We directly evaluate the 4 architectural strategies requested:

### 6.1 Concrete Debt & Complexity Inventory Observed in Current Source

1. **Orphaned Legacy Duplicate in `services/learning-service` (~3,000+ lines):**
   `services/learning-service/src/modules/agent-owner/operator/` and `companion/`, plus `services/learning-service/src/modules/agent-owner/policies/ai-policy.ts`, duplicate Agent 1 orchestration that now lives in `services/ai-service`. `AgentOwnerModule` (`agent-owner.module.ts:1-33`) does **not** import these old folders (only `companion-context.ts` and legacy eval script `scripts/evaluate-learning-operator.ts` import pieces of them). Maintaining stale parallel `ai-policy.ts` and orchestration code invites drift and developer confusion.
2. **God Service (`services/ai-service/src/learning-companion/companion.service.ts` — 5,589 lines):**
   Combines synchronous UI turns, image attachment validation, RAG/retrieval, quiz practice handling, multi-step `COMPANION_READ` loop (`DECIDE`→`REFINE`→`SYNTHESIZE`), **6-step `AgentCompositionV1` workflow** (`companion-composition.ts`: `read`→`choose`→`prepare`→`confirm`→`verify`→`report`), native clone proposals, AND cross-lane Operator triggers inside one 5,589-line class.
3. **UI Monolith (`apps/web-client/.../learning-companion-panel.tsx` — 3,794 lines):**
   Single client component mixes Companion chat rendering, Practice/SQL interactions, Composition wizards, and Operator recovery/task state.
4. **Cross-Lane Coupling (`operator-task.service.ts:464-492`):**
   `OperatorTaskService.claim()` uses shared `operatorAdmissionLock`, shared `maxSlots = 2` worker permits, and directly sweeps stale Companion turns during Operator claims.
5. **Pre-MVP Composition Overreach (`companion-composition.ts`):**
   Adds a 6-stage composition state machine inside Companion while basic Q&A + SQL follow-up (G06) and basic Operator proposal/My Roadmap handoff (G01) have not yet achieved live functional acceptance.

### 6.2 Strategy Comparison Matrix

| Option | Description | Pros | Cons / Risks | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **1. Pure Targeted Fixes** | Only patch §15 `allowApply`, 400→`UNKNOWN`, 503→`UNKNOWN`, S1/S2/S3 | Smallest immediate diff; fastest path to 1st live Gemini run | Leaves 5,589L Companion god-service, 3,000L orphaned duplicate in Learning, and cross-lane lock debt untouched; high regression velocity on every follow-up change | **Insufficient alone** |
| **2. Simplify High-Debt Components + Targeted Fixes** | Apply critical safety/state fixes + delete orphaned Learning `agent-owner/{operator,companion}` + decouple cross-lane `maxSlots`/sweeps + extract `companion.service.ts` responsibilities | Directly attacks real maintenance/regression root causes while preserving every battle-tested Kafka/Outbox/Owner/Redis safety fence | Slightly larger refactor scope if done all at once; must be phased *after* first live Gemini acceptance probe so regressions don't muddy signals | **Recommended Phase B (Immediate post-probe)** |
| **3. Narrow Agent 1 to Functional MVP** | Freeze/disable `AgentCompositionV1` & redundant Operator tool paths behind feature flags; focus exclusively on G06 (grounded SQL + follow-up) & G01 (goal → 1 clean read/clarify/proposal → Owner confirm) | Dramatically cuts schema surface (fewer `mode:'ANY'` FSM states on Gemini), halves test surface, accelerates functional closure | Temporarily defers multi-step Companion composition workflows | **Strongly Recommended alongside Option 2 (Hybrid Option 2+3)** |
| **4. Replace Core Boundary (LangGraph / Mastra / Temporal / `@google/genai`)** | Swap custom worker/outbox/REST Gemini client for external workflow engine or official SDK | Standardized abstractions in theory | Zero fix for Gemini `mode:'ANY'` FSM 400s or Google 503 capacity; `@google/genai` PoCs already broke local `countTokens` (`systemInstruction`); forces complete rewrite of Owner fencing, PostgreSQL authority epochs, and Redis atomic quota | **REJECTED** |

### 6.3 Recommended Path: **Hybrid Option 2 + Option 3 (Phased)**

1. **Do NOT replace core infrastructure** (keep NestJS, Prisma/Postgres authority epochs, Kafka outbox, Redis atomic Lua quota, direct `fetch` Gemini transport, and Owner façade).
2. **Invariants Explicitly Preserved (Non-Negotiable):**
   - Owner `AgentOwnerTaskFence` (`prepare` / `confirm` / `execute` / persisted readback),
   - `ServiceTokenGuard` (method/path/requestId/bodyHash/scopes) + distinct `UserIntent` HMAC proofs,
   - Atomic Redis quota reservation (`reserveScript`, sticky `selectProjectScript`, `cooldownScript`),
   - Original receipt / persisted state reconciliation before finalizing `SENT` unknowns,
   - Fail-closed `UNKNOWN` preservation on *true* mid-flight uncertainties (timeouts, dropped sockets, partial streams, ambiguous `5xx` with in-flight Owner mutations).
3. **MVP Narrowing (Option 3) + Debt Pruning (Option 2):**
   - Feature-gate / freeze `companion-composition.ts` multi-step workflows until Core Companion (SQL + follow-up) and Core Operator (Goal → Read → Clarify/Proposal → Confirm/Apply) pass 100% live Gemini acceptance.
   - Audit and trim Operator's simultaneous tool declarations (`capability-definitions.ts`) to the minimal MVP set required for Discovery + Proposal + Clarification + Stop (`stop_operator` reason taxonomy).
   - Delete or cleanly archive orphaned `services/learning-service/src/modules/agent-owner/{operator,companion}` and duplicate `ai-policy.ts` once `evaluate-learning-operator.ts` is pointed at `@lms/types` / `ai-service` contracts.

---

## 7. Recommended Solutions (Implementation-Ready per Issue)

### Solution S-RC1: Split Owner Admission Readiness from Owner Apply Policy (§15 Fix)
- **Files:** `services/learning-service/src/modules/agent-owner/agent-owner.service.ts`, `policies/agent-owner.policy.ts`, dev launcher scripts/env wiring.
- **Design:**
  - Replace single `assertPolicyReady()` with two explicit guards:
    - `assertAdmitReady()`: requires `this.policy.enabled && this.policy.taskTtlMs > 0` (used by `admit()` at `:264` and discovery/preview `prepare()` at `:301`).
    - `assertApplyReady()`: requires `this.policy.enabled && this.policy.allowApply && this.policy.taskTtlMs > 0` (used strictly by `confirm()`, `execute()`, and actual Owner write mutations).
  - Align dev launcher env documentation so safe-off qualification runs cleanly with `ENABLED=true`, `ALLOW_APPLY=false` up through Proposal/Preview, and `ALLOW_APPLY=true` strictly when testing Owner Apply.
- **Rejected Alternative:** Setting `ALLOW_APPLY=true` permanently in the dev launcher hides the structural boundary bug and risks accidental roadmap mutations during read-only AI testing.
- **Invariants Preserved:** Zero roadmap/DB Owner writes can occur when `allowApply=false`.
- **Rollback & Tests:** Trivial 2-method split; unit test `AgentOwnerService.admit()` succeeds when `enabled=true, allowApply=false`, while `confirm()`/`execute()` still throw `403/503` when `allowApply=false`.

### Solution S-RC2: Fix Deterministic HTTP 400 Attribution & `/recover` Dead-End (`E13` Operator)
- **Files:** `services/ai-service/src/capabilities/ai-capability.service.ts`, `services/ai-service/src/learning-operator/operator-runner.service.ts`, `services/ai-service/src/learning-operator/operator-task.service.ts`, `apps/web-client/src/components/roadmap/personal/operator/learning-operator-state.ts`.
- **Design:**
  - Define an explicit invariant boundary separating **Synchronous Provider Rejection (`providerStatus` in `[400, 404, 422]`, zero generated output, zero `pendingOwnerPrepareInFlight`)** from **Indeterminate Mid-Flight Failure (`timeout`, socket reset, partial response, `500/502/503/504`, or in-flight Owner mutation)**:
    1. In `AiCapabilityService.recordUnknown()` (`:810-812`), when `rejected === true` (`400 <= status < 500` excluding `408, 429, 499`), synchronize BOTH `AiProviderRequest.status = 'FAILED'` AND `ai_provider_attempts.dispatchState = 'SENT'` + terminal outcome reason (e.g., `PROVIDER_SCHEMA_REJECTED` / `INVALID_INPUT`, `0` billed usage) instead of leaving `dispatchState = 'UNKNOWN'`.
    2. In `OperatorRunnerService` (`:429-432, :527-529`), add explicit `isDeterministic4xxRejection(error)`: release the task with `status = 'FAILED'` (`outcome.reason = 'PROVIDER_INVALID_REQUEST'` or `'INVALID_INPUT'`), **clear** `checkpoint.pendingAiRequestId`, and do NOT map deterministic 400 into `PARTIAL` + `UNKNOWN_OUTCOME`.
    3. Keep `pendingOwnerPrepareInFlight`, `408/499/5xx`, and network/timeout errors mapped to `UNKNOWN_OUTCOME` (`harness.state = 'UNKNOWN'`) as before.
    4. Fix `OperatorTaskService.recover()` (`:1064, 1279-1292`) defensive reconciliation: if any historical/edge `PARTIAL` task has `outcome.reason === 'UNKNOWN_OUTCOME'` and its linked `AiProviderRequest.status === 'FAILED'` with zero Owner side-effect, `recover()` cleanly settles the attempt/task instead of looping forever.
- **Rejected Alternative:** Converting HTTP 400 into `NOT_SENT` or deleting/hiding historical attempts (violates §10 auditability invariants: the HTTP request *did* hit Google's wire!).
- **Tests:** Focused test injecting Gemini HTTP 400 on `OPERATOR`: verify `AiProviderRequest.status='FAILED'`, `OperatorTask.status='FAILED'` (NOT `'PARTIAL'`), `harness.state='FAILED'`, `operatorTaskNeedsRecovery === false`, zero 15s polling loop.

### Solution S-RC3: Clean Companion HTTP 503 Handling + `COMPANION_READ` Full Schema Projection
- **Files:** `services/ai-service/src/learning-companion/companion.service.ts`, `services/ai-service/src/agent-core/tools/capability-definitions.ts`, `services/ai-service/src/agent-core/policies/ai-policy.ts`.
- **Design:**
  1. In `companion.service.ts:5238-5243` (and `:1758-1760`), distinguish synchronous `503 UNAVAILABLE` / `429 RESOURCE_EXHAUSTED` with zero generated output (`error.code === 'PROVIDER_UNAVAILABLE' || error.code === 'PROVIDER_RATE_LIMITED'`) from `PROVIDER_TIMEOUT` / transport ambiguity: transition turn to retryable-by-user `FAILED` with reason `'PROVIDER_UNAVAILABLE'` (`dispatchCertainty = 'SENT'`, `usage = 0`) rather than `'UNKNOWN_OUTCOME'`. Keep `PROVIDER_TIMEOUT` and dropped connections as `'UNKNOWN'` / `'UNKNOWN_OUTCOME'`.
  2. Fix `projectCompanionReadProviderDeclarations()` (`capability-definitions.ts:213-223`) to apply recursive `projectOperatorDecodingSchema()` (or equivalent strict recursive stripper removing nested `additionalProperties` and unsupported bounds) across `callProperties` instead of deleting only top-level `additionalProperties`.
  3. **Respect §10 Failover Rule:** Do NOT turn on post-`SENT` automatic cross-model failover inside the same attempt. Instead, rely on `AiCapabilityService` 30s Redis project cooldown so a *fresh* learner retry routes cleanly when backup projects exist, and verify whether PO approves Paid Tier 1 + multi-project `NEXEDU_GEMINI_PROJECTS_JSON` + explicit `NEXEDU_AGENT_MODEL_ROUTING_V1_ENABLED` baseline.
- **Tests:** Unit/integration test mocking HTTP 503 on Companion turn → verifies clean `FAILED` (`PROVIDER_UNAVAILABLE`), clean retryability on next message, and recursive stripping in `projectCompanionReadProviderDeclarations()`.

### Solution S-RC4: Complete Security Rotation Gates (`S1`, `S2`, `S3`)
- **Files:** Environment/KMS secrets (`Upstash Redis`, `Kong`/Gateway JWT+HMAC keys, `SERVICE_CLIENT_AUTH_KEYS`), `packages/nestjs-common/src/guards/internal.guard.ts`.
- **Design:** Audit startup checks to assert `INTERNAL_REQUIRE_SCOPED_TOKEN !== 'false'` in non-local/staging/prod, rotate S1/S2/S3 credentials with dual-verification test proving old tokens fail `401/403`, and remove legacy unscoped `INTERNAL_SERVICE_SECRET` acceptance once all internal callers emit scoped `ServiceTokenGuard` proofs.

### Solution S-RC5: Phase-B Structural Cleanup (Post-Live Probe)
- **Design:**
  1. Decouple `OperatorTaskService.claim()` cross-sweeps from Companion (`operator-task.service.ts:464-487`), giving Companion and Operator independent bounded worker slot quotas or a neutral shared infrastructure coordinator.
  2. Decompose `companion.service.ts` (5,589L) into focused units (`CompanionTurnService`, `CompanionReadOrchestrator`, `CompanionPracticeHandler`) and freeze `companion-composition.ts` behind a disabled MVP flag.
  3. Remove orphaned `services/learning-service/src/modules/agent-owner/{operator,companion}` and `policies/ai-policy.ts` after updating `scripts/evaluate-learning-operator.ts` to import active contracts.

---

## 8. Implementation Blueprint for Codex (Sequenced Work Packages)

| WP | Priority | Scope & Key Files | Dependencies | Done Criteria / Tests |
| :--- | :--- | :--- | :--- | :--- |
| **WP-1** | **P0 (Blocker)** | Split `assertAdmitReady()` vs `assertApplyReady()` in `agent-owner.service.ts`; fix dev launcher `ALLOW_APPLY=false` expectation vs admission | None | Operator `POST /admit` succeeds when `ENABLED=true, ALLOW_APPLY=false`; `confirm`/`execute` fail closed with 503/403 |
| **WP-2** | **P0 (Blocker)** | Fix Operator 400→`FAILED` (not `UNKNOWN_OUTCOME`) + `/recover` reconciliation (`ai-capability.service.ts`, `operator-runner.service.ts`, `operator-task.service.ts`) | None | Synthetic 400 test yields `FAILED` (zero `/recover` loop); timeout/503-in-flight still preserves `UNKNOWN` |
| **WP-3** | **P0 (Blocker)** | Fix Companion 503→`PROVIDER_UNAVAILABLE` (`companion.service.ts:5238-5243, 1758-1760`) + recursive schema stripping in `projectCompanionReadProviderDeclarations()` (`capability-definitions.ts:213-223`) | None | Synthetic 503 test yields `FAILED` (`PROVIDER_UNAVAILABLE`); `projectCompanionReadProviderDeclarations` contains zero nested `additionalProperties`/bounds |
| **WP-4** | **P0 (Gate)** | **Controlled Live Gemini Preflight & Schema Smoke** (max 2–4 requests, after WP-1..3 + PO AI Studio check): verify 1 Companion SQL turn + 1 follow-up, and 1 Operator goal → tool decision | WP-1, WP-2, WP-3, PO Check | Real Gemini returns HTTP 200 valid SQL answer, follow-up memory, and valid Operator function call; capture exact payload diagnostics if any 400 remains |
| **WP-5** | **P1 (Security & Owner)** | S1/S2/S3 secret rotation + old-key rejection test; enforce `INTERNAL_REQUIRE_SCOPED_TOKEN !== 'false'`; real Owner `prepare`/`confirm`/`execute`/readback test with `ALLOW_APPLY=true` | WP-4, PO Auth | Old credentials return 401/403; real Owner mutation + readback verified in dev DB |
| **WP-6** | **P2 (Debt / Maintainability)** | Freeze `companion-composition.ts`; decouple Operator claim cross-sweep of Companion (`operator-task.service.ts:464-487`); delete orphaned `learning-service/agent-owner/{operator,companion}` + `policies/ai-policy.ts`; split `companion.service.ts` | WP-4 passing | Zero duplicate `ai-policy.ts`; eval script compiles cleanly; full synthetic + regression suites pass |

---

## 9. Fresh Verification Strategy (Safety-Gated)

**Rule 0 (Immutable Audit Preservation):** Never mutate, replay, refund, or delete historical `UNKNOWN` records or `COMPLETE` outbox tombstones from §14/prior runs. Use fresh unique `requestId` / learner IDs / correlation prefixes for all new runs.

### Stage 1: Offline Preflight (Synthetic, Zero Gemini Calls)
1. Validate env consistency:
   - Learning Service: `NEXEDU_OPERATOR_ENABLED=true`, `NEXEDU_OPERATOR_ALLOW_APPLY=false` (Phase 1 safe-off) or `true` (Stage 4 Owner test), `NEXEDU_AI_INTERNAL_TOKEN` / `ServiceTokenGuard` aligned, `INTERNAL_REQUIRE_SCOPED_TOKEN !== 'false'`.
   - AI Service: verify `NEXEDU_GEMINI_PROJECTS_JSON` parses cleanly with >=1 active project, inspect `NEXEDU_OPERATOR_APPROVED_POLICY` (`publicGoalCatalog` vs default `gemini-3.8-flash`), and verify Redis/Kafka/Postgres health.
2. Run focused synthetic unit/integration tests covering **WP-1, WP-2, WP-3** (mocked 400, mocked 503, mocked timeout ensuring timeout STILL produces `UNKNOWN`, and `ALLOW_APPLY=false` admitting Operator tasks while rejecting `confirm`).

### Stage 2: Minimal Real Gemini Canary (Capped Budget, Safe-Off `ALLOW_APPLY=false`)
- **Operator Canary (1 Goal):** Learner enters 1 concrete My Roadmap goal → verify physical Gemini call count `>= 1` (`generateContent`), valid tool call decision parsed (`parseOperatorProviderCall`), tool read executed safely, meaningful Clarification or Proposal returned to UI & persisted readback, and Owner Apply **not** invoked (`ALLOW_APPLY=false`).
  - *If HTTP 400 occurs:* Inspect safe `SAFE_PROVIDER_FIELD_PATH` + `providerDiagnosticCode` logs, confirm UI immediately shows clean `FAILED` (NOT `UNKNOWN` polling loop), and evaluate switching Operator tool declarations from `parameters` to `parametersJsonSchema` or reducing active tools before retrying.
- **Companion Canary (2 Turns — SQL + Follow-Up):**
  - Turn 1: Learner asks a focused SQL question (e.g., `INNER JOIN` vs `LEFT JOIN` with permissioned course context) → verify HTTP 200 answer is accurate, grounded with citations, UI & DB match.
  - Turn 2: Learner asks follow-up referencing Turn 1 ("Give an example using the table from my previous question") → verify context retention, grounded answer, clean persisted readback.

### Stage 3: Process Fault & Multi-Turn Stress (Synthetic / Local Fault Injection)
- Restart `ai-service` worker mid-lease and trigger Kafka consumer group rebalance; verify stale lease recovery, outbox `COMPLETE` tombstone deduplication, and zero duplicate Gemini dispatches.

### Stage 4: Controlled Owner Apply & Security Acceptance (PO-Authorized)
- In an isolated dev learner workspace with `NEXEDU_OPERATOR_ALLOW_APPLY=true`: execute `admit → prepare → confirm → execute → persisted readback` on a non-production roadmap, plus 1 cancellation & 1 lost-ACK recovery test (`AgentOwnerTaskFence` + original receipt check).
- Run security negative suite after S1/S2/S3 rotation verifying old Upstash/Gateway/`SERVICE_CLIENT_AUTH_KEYS` credentials fail `401/403`.

---

## 10. PO Decisions Required Before Proceeding Past Safeguards

| # | Decision Area | Why PO Authorization Is Needed | Decision Options |
| :--- | :--- | :--- | :--- |
| **1** | **Google Gemini Billing Tier & Quota Capacity** | Current Free Tier `gemini-3.8-flash` (`5 RPM / 20 RPD`) & peak-hour 503 congestion make multi-turn Operator qualification brittle. Codex cannot inspect AI Studio billing/project tier without PO access. | **A)** Upgrade 1+ Gemini projects in `NEXEDU_GEMINI_PROJECTS_JSON` to Paid Tier 1 + share quota telemetry; **B)** Approve `NEXEDU_OPERATOR_APPROVED_POLICY=creator-metadata` to route Operator onto `gemini-3.5-flash-lite` (`15 RPM / 500 RPD`) for MVP; **C)** Keep Free Tier `3.8-flash` with capped canary runs (`<= 6 calls/day`). |
| **2** | **Enable Controlled Model Routing (`agentRouting`)** | Enabling `NEXEDU_AGENT_MODEL_ROUTING_V1_ENABLED=true` requires explicit baseline/eligibility config and cost sign-off across model tiers. | **Yes** (approve backup fallback on fresh turns after 30s cooldown) vs **No** (single pinned model per task). |
| **3** | **Real Owner Apply Window (`ALLOW_APPLY=true`)** | Research and safe-off qualification deliberately keep `ALLOW_APPLY=false`. Real `confirm`→`execute` acceptance mutates test roadmap state in Postgres. | Authorize specific isolated dev user/workspace IDs and time window for Stage 4 `ALLOW_APPLY=true` testing. |
| **4** | **Credential Rotation Execution (`S1`, `S2`, `S3`)** | Rotating Upstash (`S1`), Gateway/Auth (`S2`), and `SERVICE_CLIENT_AUTH_KEYS` (`S3`) requires secret manager / infrastructure owner access and coordination across services. | Authorize rotation maintenance window and confirm whether legacy `INTERNAL_SERVICE_SECRET` fallback can be disabled (`INTERNAL_REQUIRE_SCOPED_TOKEN=true`). |
| **5** | **MVP Scope Freeze (`AgentCompositionV1`)** | Freezing `companion-composition.ts` multi-step workflows narrows user-facing feature scope in exchange for faster reliability closure on SQL Companion + Roadmap Operator. | Confirm whether MVP launch covers **Companion SQL + Follow-up** & **Operator Goal → Read → Clarify/Proposal → Apply** only, deferring `AgentCompositionV1` to post-V1. |

---

## 11. Final Recommendation and Stop Conditions

### Immediate Split: What Codex Can Implement Now vs What Must Wait for PO

- **Codex Can Implement Immediately (Safe Source Fixes + Tests — Zero Provider Calls):**
  1. **WP-1:** Decouple `assertAdmitReady()` from `assertApplyReady()` in `AgentOwnerService` + fix dev launcher env semantics.
  2. **WP-2:** Fix synchronous 4xx attribution in `AiCapabilityService`, `OperatorRunnerService`, and `/recover` in `OperatorTaskService` so HTTP 400 lands cleanly in `FAILED` (never `UNKNOWN_OUTCOME`).
  3. **WP-3:** Fix synchronous HTTP 503 attribution in `companion.service.ts` (`PROVIDER_UNAVAILABLE` vs `UNKNOWN_OUTCOME`) + recursive schema stripping in `projectCompanionReadProviderDeclarations()`.
  4. **WP-6 (Non-behavioral cleanup):** Point `evaluate-learning-operator.ts` to active contracts and remove orphaned legacy `learning-service/agent-owner/{operator,companion}` + duplicate `ai-policy.ts`.
- **Blocked Pending Explicit PO Action:**
  - Any live Gemini qualification run (WP-4) until PO confirms AI Studio project tier, RPD headroom, and authorizes capped live canary budget.
  - Real `ALLOW_APPLY=true` Owner mutation tests (WP-5) and S1/S2/S3 secret rotations.

### Explicit Stop Conditions (Do Not Guess Past These Boundaries)
1. **STOP immediately** if WP-4 live canary triggers **2 consecutive HTTP 400s** on Operator `generateContent` — inspect `SAFE_PROVIDER_FIELD_PATH` diagnostics and compare `parametersJsonSchema` vs trimmed tool count before spending additional quota.
2. **STOP immediately** if Gemini returns **HTTP 503 across `>= 2` independent turns** spaced >30s apart on Free Tier — escalate to PO for Tier 1 upgrade or `publicGoalCatalog` (`gemini-3.5-flash-lite`) approval rather than loosening timeout/retry invariants.
3. **STOP immediately** if any test produces an unexpected `UNKNOWN` state with `pendingOwnerPrepareInFlight=true` — inspect Postgres outbox and Owner readback manually; never auto-retry, cancel, or mutate historical `UNKNOWN` rows.
