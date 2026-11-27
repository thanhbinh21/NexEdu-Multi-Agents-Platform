# NexEdu Roadmap Learning Platform

NexEdu là nền tảng học công nghệ lấy roadmap làm trung tâm, kế thừa kiến trúc LMS microservices. Người học chọn Role-based hoặc Skill-based roadmap, học kiến thức cốt lõi miễn phí và tài nguyên bổ sung, theo dõi tiến độ và tùy biến lộ trình cá nhân theo Master Plan. Runtime hiện có một web client và sáu backend service:

| Thành phần | Vai trò | Port local |
|---|---|---:|
| `apps/web-client` | Next.js web/BFF | 3000 |
| `auth-service` | Identity, role, session | 3001 |
| `catalog-service` | Catalog, course và lesson | 3002 |
| `payment-service` | Order, SePay, earnings, payout | 3003 |
| `platform-service` | Media upload and private delivery, Notification and OTP | 3004 |
| `learning-service` | Enrollment, progress, assessment, certificates and learner Roadmaps | 3006 |
| `ai-service` | Agent capabilities, AI providers and accounting | 3007 |

Client chỉ gọi backend qua Kong Gateway. Các service không truy cập database của nhau; internal HTTP cần `x-internal-secret`. Public và protected response dùng `ApiResponse<T>` với đủ `success`, `code`, `message`, `data`, `trace_id`.

## Product authority

[Final Product Direction & Master Plan](docs/roadmap/MASTER-PRODUCT-PLAN.md) là authority duy nhất cho direction, domain model, coverage, phases và next work package. Source đã có roadmap foundation; Master Plan phân biệt phần đó với target chưa triển khai. M-register, roadmap và plan cũ là historical evidence, không là backlog active. Technical acceptance không chứng minh human learning effectiveness, mastery hoặc provider settlement; kế hoạch không tự authorize implementation hoặc production operations.

## Shared Gemini configuration

Learning owns the AI credentials in the ignored `services/learning-service/.env`. Operator, Companion, Career Intelligence, and Course metadata share its project registry and persistent Redis quotas. Course requests metadata through Learning's scoped internal API; Web and other services do not receive provider keys. Each feature keeps its own consent, access, and activation checks.

The examples use `project-a` and `project-b` as illustrative local identities; confirmed Google project numbers (strings of digits) are also accepted. An identity is an accounting namespace, not proof of Google project ownership. Keep active identities stable to preserve quota accounting, and verify key-to-project mapping in AI Studio before approval. Never register two keys from the same Google project as independent quota pools.

Add Project 2's real key **only** to `services/learning-service/.env`:

```dotenv
GEMINI_API_KEY_2=your-project-2-key
```

The pending entry is already present in the single-line `NEXEDU_GEMINI_PROJECTS_JSON` array:

```json
{
  "projectId": "project-b",
  "displayName": "NexEdu Project 2 (pending verification)",
  "apiKeyEnv": "GEMINI_API_KEY_2",
  "enabled": false,
  "verified": false,
  "authorized": false,
  "freeTier": false
}
```

Before activation, replace the pending `projectId` with its confirmed, distinct Google project ID or project number (leave any active identity unchanged). Verify processing rights, Free Tier status and per-model quotas; set `verified`, `authorized`, `freeTier`, then `enabled` to `true` only when all are confirmed. Restart Learning and renew consent if its active route/profile fingerprint changes. Adding a key alone never activates a project. Disabled pending entries do not change the active route, its fingerprint or Project 1's credentials. Malformed entries, duplicate project IDs, duplicate key references or duplicate supplied keys still fail closed.

Model roles and task choices live in `AI_POLICY.geminiRoles` / `geminiTasks` in Learning's `src/modules/agent-owner/ai-policy.ts`. Projects share these choices and the same per-feature prompts/context. Models are selected before dispatch and stay fixed for that request; the registry is not a fallback chain. Companion is pinned to Primary; its model ENV override is retired. Operator preserves explicit checkpoint project affinity; otherwise each feature uses the first approved project (Companion retains its explicit project selector). Quota/service errors never rotate to another project/model, and UNKNOWN reservations remain charged with no replacement request.

| Function | Model | Reason |
|---|---|---|
| Companion knowledge Q&A, code explanations, ordinary chat | `gemini-3.5-flash-lite` (Primary) | General conversation and current GENERAL-only scope |
| Operator function calling and multi-step learning planning | `gemini-3.8-flash` (Advanced) | Agent/tool reasoning, existing owner confirmation still required |
| Career AI skill extraction from reviewed source text | `gemini-3.5-flash-lite` (Primary) | Exact UTF-16 spans need better quality than Lightweight delivered in live checks; no autonomous career decisions |
| Course creator metadata | Titles only: `gemini-3.1-flash-lite`; descriptions/mixed fields: `gemini-3.5-flash-lite` | Learning selects by requested schema before dispatch; Course sends no model default or credentials |
| Practice Coach | Deterministic native path | Private learner work has no approved provider-consent contract; no direct Gemini key path |

Quota defaults in `AI_POLICY.geminiModelLimits` are the Google AI Studio values PO confirmed for both projects on 2026-10-25, not inferred from key validity or `models.list`:

| Model | RPM | TPM | RPD |
|---|---:|---:|---:|
| 3.5 Flash-Lite | 15 | 250,000 | 500 |
| 3.1 Flash-Lite | 15 | 250,000 | 500 |
| 3.8 Flash | 5 | 250,000 | 20 |

Lower project-specific `modelLimits` may tighten these limits; overrides cannot raise the common verified ceilings. Task capacity, request/output-token bounds, timeouts, accounting weights and retention are separate internal safety policies, not Google quotas. Redis usage remains shared across all consumers and survives process restarts; no counters are reset during configuration changes. Re-verify each new project's tier and quotas before activation. [Google rate limits](https://ai.google.dev/gemini-api/docs/rate-limits), [pricing](https://ai.google.dev/gemini-api/docs/pricing), [Advanced model capabilities](https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash).

For Project 3/4 later, add `GEMINI_API_KEY_3`/`GEMINI_API_KEY_4` and append an entry with a distinct confirmed `projectId` and matching `apiKeyEnv`. Use the same explicit approval flags; no repeated model/context/prompt/timeout configuration is needed. Store the **whole array on one ENV line**. Never put API key values into the JSON, source, Web ENV or documentation.

Career uses deterministic analysis by default. Gemini is a separate opt-in requiring current Gemini consent and confirmation that the reviewed input is non-sensitive and permitted for provider processing. Old Groq consent is not valid for Gemini. The API stores usage metadata, not CV/JD text.

Learning's fixed AI policy lives in `services/learning-service/src/modules/agent-owner/ai-policy.ts`: qualified models, function/generation deadlines, token/protocol bounds, task capacity, accounting reservations, retention, consent terms and contract versions. `COMPANION_BOUNDS` remains the shared wire-contract authority for Companion bounds. The Operator and Companion loaders apply this policy; they do not reconstruct it from dozens of ENV values.

| Configuration class | Where it belongs |
|---|---|
| Secrets | Learning ENV: `GEMINI_API_KEY`, optional `_2`/`_3`, database/internal/Redis credentials. No separate Operator/Companion API key. |
| Runtime authorization | Operator: `NEXEDU_OPERATOR_ENABLED`, `NEXEDU_OPERATOR_ALLOW_APPLY`, `NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED`, `NEXEDU_OPERATOR_APPROVED_POLICY`, `NEXEDU_OPERATOR_ALLOWED_ACTORS`. |
| Runtime authorization/selection | Companion: `NEXEDU_COMPANION_ENABLED`, `NEXEDU_COMPANION_PROVIDER`, `NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED`, `NEXEDU_COMPANION_APPROVED_POLICY`, `NEXEDU_COMPANION_ALLOWED_ACTORS`; optional `NEXEDU_COMPANION_GEMINI_PROJECT_ID`. |
| Business/security policy | Capacity/storage/confirmation approvals, budget/retention approvals, consent/disclosure/version fields, accounting weights/caps and retention are one reviewed policy in code. |
| Technical constants | Calls/tools/slots, token/byte bounds, leases and deadlines are typed policy values, with existing limits preserved. PO-confirmed Google project/model quotas live in AI_POLICY; registry overrides can only tighten them. |
| Development fixtures / legacy | Evaluation batch IDs/modes/actors and fixture hashes belong to test fixtures. Old single-key aliases, provider/pricing overrides and per-student daily caps are not supported runtime ENV. |

Operator resolves eligible Skill Roadmaps from the current published Course Catalog on each search/read/preview and owner apply. No roadmap ID ENV allowlist is needed; development fixture catalogs do not restrict runtime coverage.

The two `*_APPROVED_POLICY` values are **explicit approval gates**: Operator accepts `operator-gemini-development-v1`; Companion accepts `companion-general-v1`. Old ENV profile labels are rejected rather than reinterpreted as approval; consent/profile labels remain in code unchanged. Setting a feature switch alone is insufficient. A matching approval token acknowledges its reviewed capacity, confirmation, budget, retention and source-use contract. Provider-operation approval, actor access and Operator owner-write permission remain separate. Keep these gates empty/false until approved; local `.env` migration preserves existing grants rather than enabling new ones. Existing consent hashes/terms and UNKNOWN accounting remain unchanged.

Companion remains **GENERAL-only**: no NexEdu passages are authorized for provider use. A stale non-empty `COMPANION_APPROVED_SOURCE_USE_BASES` is rejected. Scripted development fixtures still require both `NEXEDU_COMPANION_PROVIDER=scripted` and `NEXEDU_COMPANION_SCRIPTED_MODE_APPROVED=true`; they never become a provider fallback.

Startup validates AI ENV and rejects retired/unknown Operator/Companion settings, invalid booleans and unapproved policy tokens. Remove old policy/approval/batch variables from service files **and shell/CI overrides** during migration; do not silently ignore a former disabled gate. Historical evidence profiles are not current startup instructions. To revise the approved policy, review the source policy and consent/version implications; adding ENV constants is not the extension path.

## Local development

The six-owner candidate requires a separate approved Platform target and clean schema binding in Phase 2. Keep the existing serving release running against its original seven owners until coordinated cutover. The candidate launcher and database setup commands stop before starting infrastructure or issuing mutations. See the [checkpoint](docs/roadmap/NEXEDU-DATABASE-ARCHITECTURE-AND-DATA-LIFECYCLE-MASTER-PLAN.md#64-execution-ledger) for source provenance and verification.

Validate the candidate from this checkout with the existing local toolchain.

\`\`\`bash
pnpm install --frozen-lockfile --ignore-scripts
pnpm prisma:generate:all
pnpm build:shared
pnpm data:verify
pnpm seed:demo -- --dry-run
pnpm test:architecture
\`\`\`
```bash
# Terminal 1: infrastructure, database readiness, migrations, shared packages and backend services
pnpm dev:services
pnpm dev:services:bootstrap   # first setup or after schema/dependency changes
pnpm dev:services:daily       # daily start with lower RAM pressure

# Terminal 2: Web
pnpm dev:web

# Optional development data (idempotent)
pnpm dev:seed
pnpm dev:seed:accounts       # synchronize only stable verification accounts; keep learning fixtures

# Optional clean development reset (development targets only)
pnpm dev:reset

# Tests verify development targets; runtime suites use their own bounded fixtures
pnpm test
```

`pnpm dev:services` chạy daily mode: khởi động PostgreSQL, Kafka và Kong qua Docker Compose, kiểm tra target development rồi chạy các backend service. Auth được giám sát riêng qua `/livez`: startup grace là 45 giây; sau khi Auth đã live, outage liên tục 15 giây mới kích hoạt recovery để watch rebuild có thời gian hoàn tất. Launcher thử lại tối đa 5 lần với backoff 1/2/4/8/16 giây; bộ đếm reset sau 60 giây liên tục live. Trước khi thử lại, launcher chờ cây process Auth do nó sở hữu dừng và port 3001 được giải phóng. Lỗi dependency làm `/readyz` trả 503 không kích hoạt restart; các service khác tiếp tục chạy. Ctrl+C/SIGTERM hủy timer khôi phục và dừng các process do launcher sở hữu. Dùng `pnpm dev:services:bootstrap` sau khi pull migration/dependency. Trên Windows, chạy `start-dev.bat` để khởi động cả backend và web trong cùng terminal, hoặc `start-dev.bat --bootstrap` để chạy thêm bước bootstrap.

Nếu Auth hết lượt khôi phục hoặc không xác minh được cây process/port, launcher ghi mã lỗi an toàn cùng service, role, PID và exit metadata; không dừng process lạ đang giữ port và không tạo Auth trùng. Sau khi Auth hiện tại đã dừng, dùng `pnpm dev:auth` để chạy supervisor theo cùng guard chỉ cho Auth, không khởi động lại service khỏe hoặc Docker. Lệnh này xác minh Development DB target của Auth và port 3001, từ chối các cờ Agent/Web/bootstrap không tương thích, đồng thời hỗ trợ `--built`. Lỗi Course và service khác vẫn được cô lập; khởi động lại Course đã dừng qua wrapper Development DB, ví dụ `node scripts/with-development-database.mjs --service course -- pnpm --filter @lms/catalog-service dev`. Sau khi khôi phục, kiểm tra `/readyz` và tải lại trang bị ảnh hưởng. Failure isolation không báo toàn hệ thống đã sẵn sàng.

Nghiệm thu Agent cần [Real-Execution Parity & Usability Policy](AGENT-POLICY.md#real-execution-parity--usability-policy). Lượt finite LIVE dùng qualification runner để bind actor, provider profile, ngân sách và fixtures. Runner đưa outbox job của từng stage qua dispatcher, Kafka và worker hiện có. Giữ consumer chung dừng nếu queue còn job lịch sử ngoài scope. Chỉ bật Owner Apply khi có quyền operation riêng và exact learner confirmation.

`pnpm dev:seed` và `pnpm dev:reset` là công cụ bootstrap/reset development lịch sử, không phải bước chuẩn bị Manual UAT R1–R7. `dev:reset` xóa application tables của sáu owner rồi reseed; không chạy khi cần bảo toàn canonical data, CourseVersion, enrollment, payment hoặc progress. Task stabilization hiện tại chỉ dùng account synchronization và demo updates có phạm vi rõ, không broad seed/reset. Product direction hiện tại theo Master Plan; Goal/Pack creation đã retired.

Bộ demo R1–R7 đã được chuẩn bị tại runtime hiện tại. `node scripts/seed/development-demo.mjs` chỉ xem kế hoạch, không ghi dữ liệu; thêm `--apply` để chạy scoped updates qua owner API trên development targets đã xác minh. Giữ ignored `tmp/uat-development-demo/receipt.json` khi chạy lại: receipt giữ provenance và IDs, seed từ chối đoán khi trạng thái không khớp. Công cụ này không publish shared Roadmap draft, tạo order/settlement hoặc cấp quyền Premium. Không cần chạy lại để đăng nhập hay làm Manual UAT.

Demo datasets are available for validation. Auth administers scoped identity and Admin credentials from server configuration. The pre-cutover data recipes remain accessible in the base Git revision identified by the checkpoint. Production authorization remains separate.

Roadmap uses one canonical model at \`packages/types/src/roadmap.ts\`. \`pnpm data:export\` validates and exports the current corpus and coverage. Course, enrollment and Payment retain their exact version contracts. Agent acceptance follows the [Real-Execution Parity & Usability Policy](AGENT-POLICY.md#real-execution-parity--usability-policy).

## Baseline runtime verification commands

Reusable Learner/Creator/Admin/Independent Admin Reviewer identities use the ignored root `.env`. `NEXEDU_DEMO_PASSWORD` is the development credential for explicit account synchronization; `E2E_PASSWORD` remains a fallback and test aliases resolve to the demo value. Default emails are `learner@nexedu.test`, `creator@nexedu.test`, `admin@nexedu.test`, and `knowledge-reviewer@nexedu.test`; existing `E2E_*_EMAIL` overrides for the first three remain supported. `pnpm dev:seed:accounts` synchronizes the four stable Auth users, Vietnamese names, avatars, password hashes, roles and ACTIVE status without resetting learning data or changing stable IDs. Manual email/password login uses the Auth database and does not need E2E environment variables in the running app. Scenario-specific users remain separate. Never put credential values in tracked files or verification reports.

```bash
pnpm test:architecture
pnpm --filter @lms/auth-service test
pnpm --filter @lms/platform-service test
pnpm --filter @lms/payment-service test
pnpm --filter @lms/learning-service test
pnpm --filter web-client build
```

Prisma generation accepts valid placeholder URLs. Development uses five Neon databases (Auth, Learning, Payment, AI and Platform on the former Notification project) and Docker PostgreSQL for Catalog. Verify owner targets with `node scripts/assert-development-env.mjs --connect`; preserve the existing volume and source databases. Schema corrections after cutover use forward migrations. Database reset or reseeding is prohibited for this completion task.

Payment can run locally while SePay setup is deferred: set `SEPAY_ENABLED=false` in `services/payment-service/.env`. This mode is development-only; priced checkout and SePay webhooks return 503 while the remaining Payment APIs and database readiness stay available. The API token may be stored now without enabling the provider. To enable SePay later, remove this flag or set it to `true` and provide the complete confirmed sandbox configuration. Production cannot use the disabled mode.

### Machine-specific development database targets

Runtime credentials use an owner-specific restricted role in both `DATABASE_URL` and `DIRECT_URL`. Keep the original migration-owner credential separately in the ignored `services/<owner>-service/.env.migration.local` as `DIRECT_URL` (AI uses `DIRECT_URL_AI`). Guarded migration dev/deploy/status commands read that file, require the same approved database and a distinct role, and never pass migration credentials to the service launcher. Runtime roles have business-table DML, no schema CREATE and no migration-ledger access. Preserve these local migration credentials and their protected recovery copies.

Build the schema-only production release with `pnpm schema:release:package`; verify its manifest with `node scripts/operations/package-schema-release.mjs --verify`. Baselines are included by default; later forward migrations require an explicit reviewed `--allow-forward=<owner-service>/<timestamp_name>`. Production owner env files use `.env.production`; never copy Development connections into them. Production launch remains blocked by `scripts/operations/deploy-lightsail.sh` until the migration/target and release acceptance gates are complete. Cold local rehearsal is separate from permission to deploy.

When an explicitly authorized development setup uses different Neon endpoints, create the ignored root `development-targets.local.json`. Each owner (`auth`, `learning`, `payment`, `platform`, `ai`) may pin `endpointId` (without `-pooler`), `projectId` and `branchId`; use `null` for unknown project/branch metadata. Do not put credentials or URLs in this file. Unlisted owners retain the repository defaults. The guard still checks the exact endpoint, Neon hostname, database, schema and read-only connectivity before database commands. Course cannot be overridden and must use `127.0.0.1:5433/nexedu_catalog` with `DATABASE_TARGET_MODE=local`.

```json
{
  "auth": {
    "endpointId": "ep-your-authorized-development-endpoint",
    "projectId": null,
    "branchId": null
  }
}
```

For a fresh local Course volume, set `POSTGRES_USER=course_user`, `POSTGRES_DB=nexedu_catalog` and a matching development-only `POSTGRES_PASSWORD` under `services.catalog-postgres.environment` in the ignored `docker-compose.override.yml`. If an older override uses `services.course-db`, rename that key to `catalog-postgres` and keep its values. The PostgreSQL volume name is declared in `docker-compose.yml`. For an existing Kafka broker on a different volume, set `NEXEDU_KAFKA_DATA_VOLUME` in the local root `.env` to the volume already mounted at `/var/lib/kafka/data` before switching Compose projects. Stop the legacy PostgreSQL, Kafka, and Kong containers before starting the replacement containers on the same ports and volumes. Preserve existing development data before applying migrations.

## Documentation

Product direction, phase tiếp theo, technical invariants và historical evidence map: xem [Master Plan](docs/roadmap/MASTER-PRODUCT-PLAN.md). Source/config và fresh runtime quyết định behavior hiện tại.

Kiểm thử sản phẩm theo vai trò tại development runtime: [Manual Product UAT R1–R7](docs/testing/R1-R7-MANUAL-PRODUCT-UAT-GUIDE.md). Guide ghi các tài khoản ổn định, điểm bắt đầu, kết quả mong đợi và giới hạn đang được giữ; không cần reset hoặc seed toàn hệ thống để đăng nhập thủ công.
