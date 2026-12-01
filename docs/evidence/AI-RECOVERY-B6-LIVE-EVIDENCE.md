# NexEdu — AI Stabilization & Recovery (B0–B6) LIVE Verification Evidence

- **Generated:** 2026-11-28 ICT
- **Evaluation Baseline (UTC):** `2026-11-28T07:10:00.603Z` (24h bounded LIVE window, concurrency `1`)
- **Workspace / Mode:** Development (`dev-services.mjs --built --with-web`), Gateway A (Groq + DeepSeek via authorized Development bindings)
- **Creator Plan Status:** `STOP` (out of scope, untouched)
- **Gateway B Portability LIVE:** `NOT VERIFIED LIVE` (contract A→B compatibility preserved; no Gateway B credentials configured)
- **PO Quality & Usefulness UAT:** `HUMAN VALIDATION PENDING` (PO to perform final product/quality review)

---

## 1. Bounded B6 LIVE Envelope & Observed Ledger Accounting

Measured directly from `ai_capability_requests` and `ai_capability_attempts` since `2026-11-28T07:10:00.603Z`:

| Metric | B6 Envelope Limit | Observed Value | Status |
|---|---|---|---|
| Physical requests (`ai_capability_requests`) | `<= 60` | **21** | PASS |
| Physical provider attempts (`ai_capability_attempts`) | `<= 60` | **21** | PASS |
| Observed input tokens (`SETTLED`) | `<= 100,000` | **51,275** | PASS |
| Observed output tokens (`SETTLED`) | `<= 40,000` | **25,029** | PASS |
| Replay of `SENT` / `UNKNOWN` requests | `0` | **0** | PASS |
| Commercial quota / billing / Free Tier changes | `0` | **0** | PASS |

### Attempt Outcome Distribution (21 Physical Requests / Attempts)
- **`SETTLED`: 18** (`11` DeepSeek `deepseek-v4-flash`, `7` Groq `openai/gpt-oss-120b`)
- **`FAILED` (1):** DeepSeek Research `PROVIDER_RESPONSE_INVALID` (`00:47:16Z`) before compact synthesis fallback (`synth-v2-compact`) & packet cap (`8`) fix.
- **`UNKNOWN` (2, never replayed):**
  1. `c4301961-f6c6-4474-af70-e682da50ff7a` (`operator-decision`, Groq `openai/gpt-oss-120b`): `GENERATE_GROQ_BAD_REQUEST_HTTP_400|ORIGIN=PROVIDER|CERTAINTY=SENT|USAGE=UNKNOWN|COST=MISSING` (`01:25:47Z`) — stopped safely at `UNKNOWN_OUTCOME` without auto-apply or replay.
  2. `99decb80-9d6c-471f-8812-672e8511004d` (`career-intelligence` `ROADMAP_GENERATION`, DeepSeek `deepseek-v4-flash`): `GENERATE_DEEPSEEK_LOCAL_DEADLINE_EXCEEDED_HTTP_NONE|ORIGIN=LOCAL_RUNTIME|CERTAINTY=UNKNOWN` (`01:45:49Z`) — exposed ~10s `DrainInterceptor` bug on `/generate-roadmap`; fixed and verified via a new UI submission rather than replaying the `UNKNOWN` `requestId`.

---

## 2. Recovery Block & Lane Verdicts

| Block / Lane | Primary Model / Fallback | Verification Scope & Result | Verdict |
|---|---|---|---|
| **B0** Transport, DBs, Builds | N/A | `@lms/types`, `@lms/nestjs-common`, `@lms/auth-service`, `@lms/learning-service`, `@lms/ai-service` builds exit 0; `guards.test.ts` (56/56), Auth internal/eligibility (8/8), AI `background-jobs.module.test.ts` (2/2) PASS; `/ai/api/admin/runtime` HTTP 200, internal auth endpoints enforce valid caller (200) & deny forged/unauthenticated (403) | `VERIFIED` |
| **B1** Provider Manager & Routing | Groq `openai/gpt-oss-120b` → DeepSeek `deepseek-v4-flash` (default); DeepSeek-first for Research & Career `ROADMAP_GENERATION` | Fixed daily cap false-blocks (`inspectGroqCapacity`), Research V2 input/output/TPM window separation, `career-intelligence` finite devSession binding, `governedCandidates` / `markDispatched` schema alignment, and `careerTimeoutMs` (`35_000ms`) for DeepSeek. Post-final-edit AI policy & capability suite (`ai-policy.test.ts` + `ai-capability.service.test.ts`): **197/197 PASS** | `VERIFIED` |
| **B2** Access & Agent 1 Persistence | N/A | Simplified product-capability eligibility (`ai_access_grants` + `NEXEDU_ADMIN_EMAIL_ALLOWLIST`), Kong capability matrix (`learner`: `200/200/200/403`, `admin`: `200`x4), `AgentWorkspaceDraft` CAS round-trip (`POST 200 rev 1 -> GET 200 -> DELETE 200`) | `VERIFIED` |
| **B3/B6** Career AI — CV/JD Analysis & Matching | **Groq** `openai/gpt-oss-120b` (fallback DeepSeek) | Fixed pre-dispatch client lock (`personal-roadmap-intelligence.tsx`) on deterministic `422`. LIVE UI `/my-roadmaps/intelligence` (`learner@nexedu.test`): `POST /api/roadmap-intelligence/analyze` **200**, `1,341` in / `2,149` out, `latency_ms: 7084`, `SETTLED`; `Định hướng: Backend Developer`, 5 stages, matched evidence spans + flagged `Redis`/`CI/CD` gaps | `VERIFIED LIVE` |
| **B3/B6** Career AI — `ROADMAP_GENERATION` | **DeepSeek** `deepseek-v4-flash` (fallback Groq) | Fixed `DrainInterceptor` (`packages/nestjs-common/src/lifecycle/drain.ts`) giving `POST /api/roadmap-intelligence/generate-roadmap` & `/learning/api/roadmap-intelligence/generate-roadmap` `45_000ms` instead of `10_000ms` parent clip, plus DeepSeek `careerTimeoutMs` (`35_000ms`). Post-final-edit `drain.test.ts` + `ai-provider-client.test.ts` (**25/25** PASS) & Career suites (`27/27` + `4/4` PASS). Unauthorized `learner@nexedu.test` rejected (`503 FORBIDDEN`, 0 LLM calls). Authorized LIVE (`admin1@example.invalid`): `412` in / `144` out, `latency_ms: 3671`, `SETTLED`, 2 stages (`Nền tảng SQL`, `Kiểu dữ liệu nâng cao trong PostgreSQL`), saved (`planId: 7ff9bed3-1880-4001-b576-bf6282746278`), reload-persisted, cleanly archived (`revision: 2`) | `VERIFIED LIVE` |
| **B4/B6** Agent 2 — Research Advisor | **DeepSeek** `deepseek-v4-flash` (fallback Groq) | Enabled `NEXEDU_RESEARCH_GRAPH_ENABLED=true` & `NEXEDU_RESEARCH_V2_ENABLED=true`; capped excerpt packet to `8`, compacted V2 synthesis prompt & added `synth-v2-compact` retry on `PROVIDER_RESPONSE_INVALID`. Research PDF/Graph/Safety/Task suites (4 files, **54/54** PASS). LIVE UI `/research` (`admin1@example.invalid`): task `9b1b895b-d616-4128-9d04-449092cc9a61`, 4 settled steps (`18,343` in / `5,825` out; `9,158` cached input on `synth`), 5 OWASP/RFC `SUPPORTED` findings (`ev-7fa0f5ed50b5`, `ev-051db9a3e51f`, `ev-760e80d938bb`, `ev-b1b13a12aee7`, `ev-1a562210fe98`), honest `UNKNOWN` benchmarks, reload-persisted, `/report.pdf` HTTP `200` (`%PDF-`, 104,292 bytes) | `VERIFIED LIVE` |
| **B2/B6** Agent 1 — Learning Companion | **Groq** `openai/gpt-oss-120b` (fallback DeepSeek) | LIVE UI `/my-roadmaps/operator?conversation=72eaefea-ad93-42a0-b15d-0a0b1544caf3` (`learner@nexedu.test`): Turn 1 (`610` in / `134` out, `2,607ms`, `/roadmaps/sql` card) & Turn 2 (`707` in / `152` out, `3,057ms`, `/roadmaps/sql` card — responded in English to Vietnamese prompt), reload-persisted (`2 lượt trao đổi`) | `VERIFIED LIVE` |
| **B2/B6** Agent 1 — Operator | **Groq** `openai/gpt-oss-120b` (fallback DeepSeek) | LIVE UI `/my-roadmaps/operator` (`learner@nexedu.test`): transient Groq HTTP `400` on `b378501d-baed-8429-adab-9f83968d75eb` stopped at `UNKNOWN_OUTCOME` (no auto-apply/replay); fresh task `b67a2fd1-76f1-8f8f-bba8-afc12cf4c31a` (`/create-roadmap Học SQL nền tảng`, `1,369` in / `113` out, `2,602ms`, 5 tool steps → `WAITING_CONFIRMATION` preview `MySQL` + `PostgreSQL`, 4 items) → explicit confirm (`"Xác nhận và lưu lộ trình"`) → `COMPLETED` (`OWNER_READBACK_VERIFIED`, `planId: a32edb8b-b3a1-4620-8261-a2d1d14936dd`), readback verified & archived (`revision: 2`) | `VERIFIED LIVE` |
| **B5/B6** Admin AI Management | N/A (Usage aggregates LIVE ledger) | `/admin/ai` 4 tabs verified (`1280x800` & `375x812`, `overflowX: false`, 0 console errors), simplified product-capability Allowlist CRUD (`b5-e2e-check@example.invalid` added/edited/revoked with Admin reauth & audit banner), honest Usage missingness (`Chưa đủ dữ liệu`), filtered LIVE usage (`2026-11-28 \| Research Advisor \| DeepSeek V4 Flash \| 13 \| 45.495 \| 19.974`), feature-off cutoff (`Research Advisor` toggled off → `availabilityState: "BLOCKED"` & `/research` submit disabled while saved report `9b1b895b-...` remained readable → restored enabled) | `VERIFIED LIVE` |

---

## 3. Redacted Representative LIVE Outputs

### 3.1 Agent 2 Research Advisor (`deepseek-v4-flash`, Task `9b1b895b-d616-4128-9d04-449092cc9a61`)
- **Query:** `"So sánh HttpOnly Session Cookie và Stateless JWT theo chuẩn OWASP cho web app quy mô nhỏ."` (`TECH_DECISION`, `vi`)
- **Redacted Summary Output:**
  > *"OWASP coi cookie (RFC 6265) là cơ chế trao đổi session ID được dùng rộng rãi nhất, hỗ trợ expiration và ràng buộc chi tiết; HttpOnly/Secure nên bật và có thể cưỡng chế bằng WAF. OWASP JWT Cheat Sheet nói JWT 'stateless' cho session bị phản đối, và nếu dùng phải có denylist theo jti/iss, TTL ngắn, Token Status List, DPoP/mTLS. Với web app nhỏ: ưu tiên session cookie HttpOnly+Secure+SameSite, không dùng JWT trong localStorage."*
- **Grounded Evidence Refs:** `ev-7fa0f5ed50b5` (OWASP Session Management Cheat Sheet), `ev-051db9a3e51f` (OWASP XSS Prevention Cheat Sheet), `ev-760e80d938bb` (OWASP JWT Cheat Sheet), `ev-b1b13a12aee7` (RFC 9110), `ev-1a562210fe98` (RFC 8705).
- **PDF Parity:** `GET /api/learning-research/tasks/9b1b895b-d616-4128-9d04-449092cc9a61/report.pdf` returned `200`, `%PDF-` header, `104,292` bytes.

### 3.2 Career AI — CV/JD Analysis (`openai/gpt-oss-120b`, `756af2f1-c147-4f7b-a15a-ba893b03d43c`)
- **Input:** Sample Backend Developer CV + JD mentioning Node.js, TypeScript, NestJS, PostgreSQL, Docker, Redis, CI/CD, Kafka.
- **Redacted Output:** `documentAssessment.valid = true`, `inferredRole.title = "Backend Developer"`, `25` grounded spans (`priority: MUST/NICE/UNSPECIFIED`, `negated` attributes), `5` stage suggestions (`Core Language & Runtime`, `Backend Frameworks & API Design`, `Data Storage & Access`, `Containerization & CI/CD`, `Messaging & Asynchronous Processing`).

### 3.3 Career AI — Personal Roadmap Generation (`deepseek-v4-flash`, `33749903-77e1-4748-a7d7-909e9eaec70d`)
- **Input:** Selected catalog skills `SQL` (`roadmap.sql`) + `PostgreSQL` (`roadmap.postgresql`), schedule constraints `4` weeks / `6` hours/week.
- **Redacted Output:**
  - Stage 1: `Nền tảng SQL` → `SQL` (`canonical.sql`)
  - Stage 2: `Kiểu dữ liệu nâng cao trong PostgreSQL` → `Kiểu dữ liệu nâng cao trong PostgreSQL: JSONB, Arrays và Full-Text Search` (`canonical.postgresql-advanced-types`)
  - Saved via UI confirmation modal to Personal Roadmap (`7ff9bed3-1880-4001-b576-bf6282746278`), verified across page reload, and archived (`revision: 2`).

### 3.4 Agent 1 Companion & Operator (`openai/gpt-oss-120b`)
- **Companion Turn 1 (`bac65918-14a0-4bf7-80aa-abf340e123dc`):** *"INNER JOIN chỉ trả về các bản ghi mà có giá trị khớp ở cả hai bảng, còn LEFT JOIN (LEFT OUTER JOIN) trả về tất cả các bản ghi từ bảng bên trái và các bản ghi khớp từ bảng bên phải; nếu không có khớp, các cột của bảng phải sẽ chứa NULL."* (+ `/roadmaps/sql` card).
- **Companion Turn 2 (`498dc301-dd0e-4200-bcb2-aec6bfe75cb5`):** *"Use LEFT JOIN ... IS NULL when you need to find rows in the left table that have no matching rows in the right table (i.e., the 'anti-join' case)..."* (+ `/roadmaps/sql` card; responded in English to Vietnamese prompt).
- **Operator (`7aafd818-4c38-4383-a4b5-d29bb45e8e74` / Task `b67a2fd1-76f1-8f8f-bba8-afc12cf4c31a`):** Tool `preview_skills` proposed `"Học SQL nền tảng"` (`roadmap.mysql`, `roadmap.postgresql` → 4 items), held at `WAITING_CONFIRMATION` until explicit user click `"Xác nhận và lưu lộ trình"`, then settled to `COMPLETED` (`OWNER_READBACK_VERIFIED`, `planId: a32edb8b-b3a1-4620-8261-a2d1d14936dd`) and cleanly archived (`revision: 2`).

---

## 4. Simplifications Kept, Scope Decisions & Residual Observations

1. **Simplifications Executed:**
   - Admin AI Allowlist simplified to product capabilities (hiding `deepseek-routing` unless already present) while keeping `Feature Management`, `Model Management`, and `Usage Overview` intact without billing/quota/wallet UI.
   - Kept existing Groq/DeepSeek architecture, LangGraph checkpoints, Prisma schemas, and pricing-agnostic accounting; no OCR subsystem, vector DB, or provider framework added.
   - `B7` cleanup omitted per PO directive because P0–P1 core stability and verification are complete and no critical debt blocks operation.
2. **Fixes Applied During Recovery:**
   - `services/ai-service/src/capabilities/ai-capability.service.ts`: `governedCandidates` usage in `evaluateCapabilityRoutes`, `markDispatched` schema compatibility, daily cap unblock (`inspectGroqCapacity`), Research V2 window separation, finite Career devSession binding.
   - `services/ai-service/src/agent-core/policies/{ai-policy.ts,development-session.ts}` & `services/learning-service/src/modules/agent-owner/agent-owner.service.ts`: relaxed stale single-actor operational lock; aligned DeepSeek `career-intelligence` timeout to `35_000ms`.
   - `services/ai-service/src/learning-research/research-runner.service.ts`, `research-task.service.ts`, `groq-provider.ts`, `provider-registry.ts`, `services/ai-service/.env`: enabled Graph + V2, capped evidence packet at `8`, compacted prompts, added `synth-v2-compact` fallback.
   - `apps/web-client/src/components/roadmap/personal/intelligence/personal-roadmap-intelligence.tsx` & `apps/web-client/src/components/admin/ai-governance-panel.tsx`: cleared client unresolved lock on deterministic `400`/`422`/`429` pre-dispatch rejections; simplified Allowlist capabilities & readiness state.
   - `packages/nestjs-common/src/lifecycle/drain.ts` & `packages/nestjs-common/test/lifecycle/drain.test.ts`: extended `45_000ms` dependency budget to `POST /api/roadmap-intelligence/generate-roadmap` and `/learning/api/roadmap-intelligence/generate-roadmap`.
3. **Outside-Scope Pre-Existing Observations (Not Introduced or Modified by AI Recovery):**
   - `tests/tooling/development-startup-safety.test.ts` (20/30 failing on `createAuthProcessRuntime` from commit `477f861d`).
   - Navigating to public homepage `/` hit a pre-existing SSR icon error (`ReferenceError: FileCode2 is not defined` at `apps/web-client/src/app/(public)/page.tsx:297`).
   - Minor UX note for PO UAT: Companion Turn 2 answered a Vietnamese follow-up in English (`498dc301-dd0e-4200-bcb2-aec6bfe75cb5`).
