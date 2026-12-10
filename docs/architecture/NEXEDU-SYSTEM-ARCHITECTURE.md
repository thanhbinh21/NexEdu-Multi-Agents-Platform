# NexEdu — System Architecture Reference

> **Target Deployment Architecture & Technology Stack — 06/12/2026:** [§13](#13-target-deployment-architecture--technology-stack) là nguồn tham chiếu thống nhất cho deployment demo một tháng với 30 USD AWS Credit và cho ba góc nhìn System Architecture, Technology Stack & Connections, Deployment Architecture. Chốt một Amazon Lightsail Linux 4 GB RAM làm baseline, nâng 8 GB nếu tài nguyên thực tế không đủ; Docker Compose/Dokploy, Cloudflare DNS Free, Traefik + Let's Encrypt trước Kong; bảo toàn sáu owners và dữ liệu. Đây là lựa chọn kiến trúc dự kiến, chưa triển khai hoặc đo tải. §13 thay các đề xuất hosting/deployment cũ khi khác nhau; không thay product/domain authority hoặc bằng chứng hiện trạng.

> **Sơ đồ kỹ thuật chính thức:** [Architecture Diagram Library](../report/figures/ARCHITECTURE-LIBRARY.md). Source hiện hành đã có `UnifiedCompanionService`, Study Coach và Knowledge Analyst trong AI Service, được đối chiếu cùng checkpoint triển khai 04–05/12. Banner planning-only 03/12 bên dưới là lịch sử, không mô tả đầy đủ implementation mới. Xem ARCH-001/011/014 cho các boundary và luồng hiện tại; ARCH-016/017 tách stack / deployment TARGET; source verification không thay runtime acceptance.

**AI target update — 2026-12-03 (planning only).** PO chọn một NexEdu AI Learning Assistant với Hybrid Main/Subagents/capabilities/workflows; [Unified AI Master Plan](../ai-agent/NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md) thay Audit & Development Plan làm future AI implementation authority, [Agent Standards §11](../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md#11-unified-ai-learning-assistant--po-direction-2026-12-03) giữ target và invariants. Giữ sáu owners, AI durable journal/CPM, Kafka/outbox/workers/Redis và owner-native contracts. Các sơ đồ/status Agent cũ mô tả lịch sử; chưa đổi deployment/source/runtime, chưa xác nhận TO-BE đã phục vụ. SSRC lịch sử bảo toàn, không ép kiến trúc mới tương thích method cũ.

**Current release direction (2026-11-27).** [Service Ownership](SERVICE-OWNERSHIP.md) defines the six logical owners. [Platform ADR](../decisions/ADR-019-platform-service-ownership.md) covers separate Media and Notification workloads in the supporting owner. Older Media/Notification runtime observations are pre-cutover evidence.

**Verified Development topology.** Auth, Learning, Payment, and Platform use four Neon owner databases; Platform reuses the former Notification project. AI and Catalog use separate databases and owner roles on local PostgreSQL on the same host. The six clean baselines are applied; Phase 3 verification, retained recovery sources and release gates are recorded in the [database execution ledger](../roadmap/NEXEDU-DATABASE-ARCHITECTURE-AND-DATA-LIFECYCLE-MASTER-PLAN.md#64-execution-ledger). This corrects the recorded baseline topology, not a new architecture change, and is not production deployment approval.

> **Agent documentation consolidation — 2026-11-02:** The current Agent-specific architecture authorities are [Architecture Standards](../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md) and [Development Master Plan](../ai-agent/NEXEDU-AGENT-AUDIT-AND-DEVELOPMENT-MASTER-PLAN.md). Blueprint/Technical Architecture links below preserve dated source/evidence snapshots, not a second current Agent architecture. System ownership/strategic targets and G1 PARTIAL remain unchanged; see [Agent entry](../ai-agent/README.md).

**Final bounded acceptance ? 2026-11-01:** G1 remains **PARTIAL**. The final single-worker Playwright batch finished **2 PASS / 1 FAIL**: real native append preview ? UI confirmation ? receipt/readback/replay/duplicate/cancel PASS; bounded Gemini CHAT grounding and exact owned-roadmap Docker APPEND decisions PASS (2/2; READ already passed in the initial run). Synthetic UI recovery still FAIL: expected safe message after action 503 was not visible; behavior versus assertion is not yet isolated. Fresh Web `tsc --noEmit` also PASS after the clean-cache runtime. Earlier pending recheck/cache statements are historical; no model change is justified by this sample. Remaining crash/uncertainty, old-writer/rollback, final container/drain/outage and fixed-workload qualification evidence still prevents technical closure. Stop remediation at this checkpoint per PO direction; see G1 Final Review for exact evidence and limits. No additional live calls, new stage, commit/push/deploy or business-data reset.

> **NexEdu System Architecture Reference — FINAL**
> **Technical review & PO direction reconciliation:** 30/10/2026 · the system architecture reference, final refinement.
> **Vai trò chính thức:** blueprint định hướng toàn hệ thống, kế thừa ARCHITECTURE IDEA REFERENCE — FINAL; làm cơ sở chọn các hạng mục riêng. Không phải Implementation Plan, ADR phê duyệt hoặc product roadmap thứ hai. FINAL chốt bản tham khảo, không xác nhận target đã chạy hay cấp quyền triển khai.

## 1. Authority và giới hạn bằng chứng

[Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md), nhất là §0/§10/§11, tiếp tục là authority về product direction, phase và authorization. **Chỉ đạo PO trong lượt refinement 30/10/2026 chốt các đích kiến trúc tại §1.1** và thay cách phân loại “conditional/research” của bản the system architecture reference trước đó đối với chính các đích này. the system architecture reference ghi nhận quyết định đó, không tự trở thành ADR phê duyệt implementation hoặc thay đổi trạng thái phase. ADR hiện có bảo vệ domain invariants; source/config xác định hiện trạng, runtime mới chứng minh behavior đang chạy. Nếu ADR/source chưa phản ánh topology đích, ghi migration gap và cần formalize contract/ADR khi task triển khai được authorize; không dùng gap đó để mở lại quyết định PO.

- **CURRENT:** hiện diện trong source/config đối chiếu ngày review; không có nghĩa đã deploy production hoặc live PASS trong lượt này.
- **GAP / RISK:** vấn đề thấy trong source hoặc failure mode cần cân nhắc; ghi rõ nếu chưa đo để kết luận đang xảy ra.
- **PO STRATEGIC TARGET:** đích kiến trúc đã chốt tại §1.1; Agent thiết kế cách hiện thực hóa, không đánh giá lại vì quy mô hệ thống.
- **IMPLEMENTATION CHOICE / RECOMMENDED:** thiết kế kỹ thuật Agent được phản biện/tối ưu để đạt đích; readiness/contract/safety không dùng để phủ nhận mục tiêu.
- **FUTURE RESEARCH:** giữ để nghiên cứu/benchmark, không là backlog đã authorize.

Đợt cập nhật G1–G6 đối chiếu thêm [Agent 1 Final Blueprint](../ai-agent/archive/agent-1/AGENT-1-FINAL-BLUEPRINT.md), đặc biệt §B.6/§C.10, với source. Historical bounded PASS không được biến thành fresh acceptance; PREPARED có implementation/evidence cũ, cần regression các gaps còn lại khi G1 thực thi.

**G1 review update — 30/10/2026:** CURRENT có bảy backend owners, gồm AI Service độc lập. G1 đã có fresh development source/test/database/Redis/browser evidence và regression fixes; phạm vi chính xác, failures và phần chưa kiểm chứng tại [Final Review & Closure](../testing/G1-FINAL-REVIEW-CLOSURE-2026-10-30.md). **G1 PARTIAL**, chưa production qualification/PO UAT. Các mô tả review doc-only sau đây ghi lại lượt thiết kế trước implementation, không override source/runtime mới.

Lượt G1–G6 chỉ chỉnh the system architecture reference và lập một G1 Master Implementation Plan theo yêu cầu PO; không sửa source/ENV/database/migration, commit/deploy hoặc mở implementation. Không tạo V3/report hoặc thêm plan ngoài G1. Những lượt đọc tham khảo sau không tự authorize tạo artifact hay triển khai.

### 1.1. Quyết định PO đã chốt và quyền tối ưu kỹ thuật

| PO STRATEGIC TARGET — giữ nguyên đích | Agent được lựa chọn để hiện thực hóa |
|---|---|
| Reliable, Observable & Moderately Scalable Microservices | Đo baseline/sizing, độc lập deploy/scale, consistency/recovery/security; không giả microservices luôn nhanh hơn monolith |
| Multi-Agent workflows thực tế | G5 phối hợp Agent 1 và Agent 2 qua typed delegation/results, durable task tree/shared budgets; không yêu cầu Agent 3 |
| AI Agent Service độc lập, có ownership/migration riêng | API/worker deployment layout, contract versioning, cách chuyển tasks/history không mất receipt |
| Centralized AI Provider Management tại AI Agent Service: registry, routing, credentials, quota, usage, policies | Typed capability APIs, adapter reuse, secret delivery/rotation, routing policy và ledger schema; không trả key cho caller |
| Kafka Background AI Jobs và Event-Driven Microservices | Job granularity, topics/groups/partition keys, retry/DLQ/durable handoff; không bắt mọi chat token/request qua Kafka |
| Redis Distributed Coordination/admission/concurrency/cache | Atomic algorithms, lease/fencing, namespaces/ACL/TTL, số instances theo workload; PostgreSQL vẫn authoritative durable state |
| Giữ Notification Service và trách nhiệm hiện tại | Tối ưu delivery/retry/workers/observability trong service; không đề xuất xóa/gộp nếu thiếu quyết định PO mới |
| Giữ Media Service và Cloudinary | Hoàn thiện storage abstraction, asset binding/RBAC/private access/revoke/cleanup/delivery; không yêu cầu đổi vendor |
| Giữ Neon PostgreSQL | Owner roles/grants, pooling/transactions/migrations/backup/recovery; không buộc self-host |
| Dùng Docker cho application services và hạ tầng cần thiết, cùng Neon | Images/build/runtime configuration, network/health/worker reproducibility, resource limits; không thay DB provider |

**Cấp độ đích:** Reliable, Observable & Moderately Scalable Microservices; service ownership/independent deploy, HTTP và async contracts, idempotency/consistency/fault isolation, tracing/security, backpressure/recovery và phối hợp Multi-Agent phải có bằng chứng. Không yêu cầu hyperscale, Kubernetes, Service Mesh hoặc multi-region HA; không bỏ kỹ thuật nền tảng vì khóa luận/ít user. Microservices có thêm network/ops cost, không tự chịu tải tốt hơn monolith. Các phép đo baseline phục vụ chọn thiết kế, sizing và xác nhận lợi ích, **không là gate để phủ nhận AI Service/Kafka/Redis đã chốt**. S3/R2/self-host chỉ là upgrade tương lai có quyết định riêng, không dependency của target này. Đích kiến trúc không cấp quyền triển khai ở lượt doc-only này.

## 2. Baseline kiến trúc — CURRENT

### 2.1. Topology và data ownership

Web → same-origin Next.js BFF → Kong → owner service. Kong xác minh identity/inject header; owner vẫn kiểm role/account/resource ownership. Role hiện hành theo contract là Student/Learner, Creator và Admin; INSTRUCTOR chỉ còn compatibility/storage identifiers lịch sử. Internal API cần internal authentication/scopes, không tin actor do model/browser tự gửi.

| Owner | Trách nhiệm chính | Ranh giới phải giữ |
|---|---|---|
| Auth | Account/session, OAuth, role/Creator credential, security notification intents | Security/session decision không thuộc AI |
| Course | Canonical Role/Skill/Item catalog, resources/editorial; Course draft/published CourseVersion; Creator assistance proposals | Canonical roadmap draft/published dataset/fingerprint khác hệ immutable CourseVersion; CAS revision không tự là content version |
| Learning | Progress/cursor, PersonalRoadmap/receipts; pinned enrollment, assessment/grading/completion/certificate, retrieval/knowledge; public Agent façade và native owner APIs | Exact confirmation/fences, business mutation + native receipt/proof cùng Learning transaction; roadmap tick không là mastery/certificate |
| AI | Companion/Operator runtime/history/tasks; centralized provider registry/credentials, quota/usage journal; AI-owned local PostgreSQL database and owner role | Không đọc Learning/Course DB; HTTP owner prepare/confirm/execute/receipt/readback; DB-backed runner G1, chưa Kafka AI jobs |
| Payment | Order, provider receipts/audit, ledger/earning/refund/payout, reconciliation/outbox | Payment xác nhận financial facts; Learning sở hữu enrollment/access projection. Order + audit log không phải full Event Sourcing |
| Media | Asset metadata/binding, bytes/storage adapter, private upload/delivery/lifecycle | Course giữ content reference; AI giữ conversation authority qua Learning compatibility façade; Image Live vẫn SAFE-OFF |
| Notification | Inbox/read state, delivery status/attempts, templates/email, consumers/internal APIs | Không chỉ gửi email, không tính lại payment/enrollment/completion |

Mỗi owner có Prisma schema/migrations riêng; **chưa chứng minh credentials thực tế chặn cross-service SQL**. Có thể dùng chung managed PostgreSQL infrastructure với database/schema/role/grants riêng, không cần mỗi service một máy vật lý. Không shared tables, cross-owner SQL joins/writes hoặc shared migrations.

### 2.2. AI, Redis, Media và development topology

- **AI Service độc lập — CURRENT G1:** `services/ai-service/` sở hữu task/conversation/turn/attempt, DB claim/lease/runner và provider management. AI dùng local PostgreSQL trên cùng host với Catalog, trong database và owner role riêng. Capability memory=false không có nghĩa không lưu history.
- **Native apply giữ local atomicity trong Learning:** AgentOwnerService kiểm current actor/consent/source/exact grant/fence; native PersonalRoadmap effect + receipt + owner proof cùng transaction. AI gọi HTTP và đồng bộ qua ACK/receipt/readback, không có cross-database transaction. Feedback/revision và cancel giữ owner control epoch.
- **Provider management — CURRENT G1:** dispatch/credentials/registry/shared Redis quota/durable request-attempt accounting thuộc AI. Learning là keyless compatibility façade/client; Course giữ domain validation/proposal/CAS/Apply và dùng central capability API. Old Learning provider modules còn trong source nhưng không được AppModule đăng ký; đây là P2 residue, không second active dispatcher. Explicit provider-off fail closed; UNKNOWN không tự refund/redispatch.
- **Redis đã có vai trò thật:** Auth session, Course cache-aside/invalidation và Gemini atomic admission. Cache package dùng Redis protocol client, không tự suy Upstash REST. RedisGeminiQuotaStore dùng Lua/project-model keys cùng hash tag, minute RPM/TPM và Pacific-day RPD. Quota-store unavailable chặn generation; cache đọc có fallback DB.
- **Storage abstraction đã có:** local/Cloudinary/S3, routing theo storage-key prefix. Factory ưu tiên CLOUDINARY_URL nếu có rồi mới xét STORAGE_PROVIDER. S3 constructor chưa có custom endpoint, chưa thể khẳng định R2 dùng ngay chỉ bằng ENV. Private S3 không trả getFileUrl; bytes đi qua Media, không mặc định phát signed URL cho mọi asset.
- **Docker đã có trong config/scripts:** Compose development chứa Catalog PostgreSQL/Kafka KRaft/Kong; Dockerfile.service và production overlay có application service/worker containers. Target mở rộng cùng pattern cho AI API/workers; AI và Catalog giữ databases/roles riêng trên local PostgreSQL cùng host. Chưa chạy build/deploy hoặc kiểm DB endpoint hiệu lực. Kafka single-node/replication factor 1 trong config không phải HA.

### 2.3. Event inventory đã trace

Tên chính xác lấy từ shared Kafka contracts. Bảng không khẳng định mọi retry path đã live PASS.

| Fact/event | Producer → consumer/group hiện có | Giá trị |
|---|---|---|
| payment.order.completed | Payment outbox → Learning learning-service.enrollment-creator; Payment payment-service.earnings-writer; Notification notification-service.events.v1 | Pinned enrollment, earning projection, notification độc lập |
| payment.order.refunded.v1 | Payment outbox → Learning enrollment group | Access theo refund policy |
| learning.enrollment.created | Learning outbox → Course course-service.enrollment-count; Notification events group | Count projection và enrollment notification |
| learning.completion.decided.v1 / learning.certificate.issued.v1 | Learning outbox → Notification events group | Thông báo theo owner fact |
| learning.qa.question.created.v1 / learning.qa.answer.created.v1 | Learning outbox → Notification events group | Delivery không buộc owner request chờ |

**Source/ADR naming conflict:** ADR-007 nhắc learning.enrollment.created.v2, nhưng TOPICS.ENROLLMENT_CREATED hiện là learning.enrollment.created. the system architecture reference ghi tên wire trong source, giữ invariant payload pin course_version_id; không tự đổi topic/schema version hoặc suy ADR đã migrate consumer. Khi đổi contract cần quyết định compatibility/replay riêng.

Auth/Payment còn **notification-intent outbox gửi internal HTTP**, không phải mọi notification đi Kafka. Learning persist DLQ; Payment sở hữu failed outbox/requeue; Notification có replay handlers/API. Shared helpers không có nghĩa mọi topic cùng retry chain/quyền replay.

### 2.4. Reliability/observability baseline — chưa là qualification PASS

| CURRENT có evidence source | Gap để đạt TARGET |
|---|---|
| HTTP helpers ở Learning/Course dùng AbortController với default timeout cục bộ | Chưa propagate remaining deadline end-to-end; helper dừng timer khi fetch trả headers, không bảo đảm body parsing cũng bounded; init.signal bị override |
| Payment→Course có CLOSED/OPEN/HALF_OPEN breaker trong payment lib/http | Breaker process-local cho một dependency; chưa chứng minh half-open probe/concurrency bounds hoặc coverage mọi remote call |
| Learning/Payment có internal owner outbox counts/oldest-age metrics; Kafka envelope có trace_id/correlation_id/causation_id | Không tương đương trace spans/metrics backend. Source/dependency search chưa thấy app OTel bootstrap/OTLP exporter/context propagation; lockfile peer mentions không chứng minh instrumented |
| Learning health/livez trả process health, readyz query DB; main có SIGTERM/SIGINT cleanup; Course có dedicated consumer worker | Chưa chứng minh bounded drain/in-flight state handoff cho mọi service/worker. DB-ready không chứng minh Kafka/provider readiness của từng capability |
| Pino JSON production logger và shared logging middleware | Logger package đã đọc chưa cấu hình redact tập trung; console/raw err paths cần disclosure review, không claim logging an toàn toàn hệ thống |
| Outbox/inbox/retry/DLQ và owner idempotency đã có, Operator có DB leases và Redis Lua quota | Chưa có independent AI owner/Kafka AI jobs/durable Multi-Agent DAG; multi-replica/outage/load validation phải thực hiện khi implementation |

Các nhận xét “chưa thấy/chưa chứng minh” chỉ giới hạn source/config đã trace; không kết luận cloud runtime đã cài hay chưa cài collector ngoài repository. Source map §10 chỉ vị trí kiểm lại.

## 3. Microservices

### 3.1. AI Agent Service độc lập — CURRENT G1; full TARGET còn theo G3–G6

**Vấn đề trước cutover:** provider credentials/policy/usage từng rải trên nhiều paths và orchestration gắn Learning runtime/database. G1 đã tách các active paths; legacy source residue và phần runtime chưa đủ evidence được ghi trong final review.

**CURRENT G1:** AI Service sở hữu orchestration và Centralized AI Provider Management (§6.4/§6.5) với codebase/schema và local PostgreSQL database/owner role riêng trên cùng host với Catalog. Learning/Course/Media/Payment/Auth/Notification giữ business ownership. G1 chạy DB-backed pumps; independent worker/Kafka topology đầy đủ vẫn thuộc future target, không được suy PASS từ separation.

AI giữ conversation/turn/task/checkpoint, provider request/attempt/usage ledger, orchestration proposals/read projections. Learning giữ PersonalRoadmap, authoritative owner grant/command/receipt và learning facts. Course giữ draft proposal/source lineage, review/CAS/partial Apply/publish. Media giữ asset bytes/binding/lifecycle. “AI không là data owner” được hiểu là không sở hữu domain facts của service khác; AI vẫn sở hữu AI runtime state.

**Owner boundary hiện có:** typed remote prepare/confirm/execute/receipt/readback đã implement; không chuyển assessment/grading/certificate khỏi Learning. ADR-001 G1 amendment và ADR-018 provider amendment ghi topology mới; Course giữ domain proposal/apply. Acceptance và các giới hạn thực tế theo G1 §12/final review, không theo diagram target.

**Lợi ích/kiểm chứng:** không key ở callers, một admission authority, API/worker isolation, independent scale/deploy, Learning manual flow còn hoạt động khi AI down; đo p95/p99/pool pressure và per-capability cost.

**Rủi ro:** mất local atomicity hiện có. Learning phải giữ mutation + owner grant/command validation + receipt nguyên tử trong DB của mình; AI task/proof cập nhật từ receipt/readback theo eventual consistency. Owner kiểm actor/account/scope/consent, exact proposal revision/hash, source freshness, grant TTL/fence tại commit. Signed service request không thay current owner authorization. Lost ACK lookup/replay cùng command; cancel race có owner fence, sau commit không undo. UNKNOWN giữ reconcile, không key mới/double effect. Không biến callback transaction hiện tại thành chuỗi HTTP rồi claim nguyên tử tương đương; không shared DB/distributed SQL transaction. Migration giữ receipt/proof lineage và readback cho tasks cũ (§6.6).

### 3.2. Course, Learning, Media, Payment — RECOMMENDED KEEP

**Vấn đề:** chia theo công nghệ dễ đưa assessment vào AI, entitlement vào Media hoặc content vào Learning; remote calls có thể thành waterfall.

**Giải pháp:** giữ owners §2; bounded/batch APIs hoặc integration facts, không đọc DB nhau. Canonical dataset dùng fingerprint; Course enrollment dùng immutable version đúng contract. Learning deterministic grading/knowledge, AI hỗ trợ. Payment signature/idempotency/reconciliation theo ADR-004/011.

**Khi áp dụng:** mọi tối ưu API/data flow; AI Service là boundary đã chốt, không subject của quyết định “module hay service”. Với service khác chưa được PO chốt, ưu tiên reuse/module/batch/query optimization. **Lợi ích/kiểm chứng:** hops/tail latency, stale/revoked access negatives, DB grants và payment→access convergence. **Rủi ro:** stale projection không cấp quyền đã thu hồi; timeout không thành success; không giữ DB transaction qua provider/network call.

### 3.3. Notification Service — PO STRATEGIC TARGET KEEP

**Vấn đề:** delivery/email/inbox có failure/retry/privacy riêng, cần độc lập khỏi AI và domain transaction. Source hiện có inbox/read state, delivery attempts, auth-security email và consumers/internal intents.

**RECOMMENDED:** giữ service/database/API/consumers hiện tại; tối ưu worker resource use, delivery retry/replay/metrics trong Notification. Không gộp vào AI/Learning/Auth và không đưa consolidation vào research backlog nếu chưa có quyết định PO mới.

**Khi áp dụng:** mọi thay đổi notification/delivery phải giữ callers/templates/backlog/retention/security email. **Lợi ích/kiểm chứng:** Auth verification/reset/manual flows không phụ thuộc AI; email lỗi không rollback order/enrollment; inbox/read/retry/replay không mất dữ liệu.

**Rủi ro:** eventId unique/upsert không bảo đảm exactly-once email. Resend chấp nhận rồi crash trước SENT vẫn cần giữ attempt/UNKNOWN, idempotency key và provider reconciliation; không chạy hai sender cho cùng delivery. SMTP/Nodemailer đã được loại bỏ; Development bắt buộc redirect tới mailbox cấu hình, production từ chối sandbox sender và redirect.

### 3.4. Target architecture thống nhất — topology và trách nhiệm

Đây là **TARGET theo PO**, không current runtime và không execution plan. Tên APIs/events mới phải chốt trong contract implementation, không coi các nhãn dưới là route/topic đã có.

D1/D2 là full target, không gate hoàn thành G1: G1 tách AI với DB-backed runner và shared Redis; các job/outbox/Kafka edges chỉ bật từ G3. G2 chuẩn hóa nền tảng toàn hệ thống sau G1 nhưng baseline security/receipt/observability của G1 phải có trước cutover. D1/D2 phân biệt public ingress, internal owner/capability APIs và async facts/jobs; §2.1 giữ ownership data chi tiết. Centralization là một authority logic, không một process singleton: AI API/workers scale ngang cùng owner DB/admission; chỉ dispatch components cần provider credentials. Không thêm AI Gateway service thứ hai cạnh AI Service.

#### D1. System Context — full TARGET G3–G6, không phải current deployment

Các service/store trong hình là logical components; cụm Neon biểu diễn các DB owners cách ly, không shared tables. External providers là AI providers được approve, Cloudinary, OAuth/payment/email; đường API cụ thể vẫn theo owner contract.

```mermaid
flowchart TB
  U["Learner / Creator / Admin"] --> B["Web + Next BFF"]
  B --> G["Kong: public API identity boundary"]
  G --> AU["Auth"]
  G --> C["Course"]
  G --> L["Learning"]
  G --> P["Payment"]
  G --> M["Media"]
  G --> N["Notification"]
  G --> A["AI API / Orchestrator - TARGET"]
  C -->|"internal AI capability"| A
  L -->|"internal AI capability"| A
  A --> W["AI workers: DB runner G1; Kafka G3+"]
  A --> AD[("AI owner PostgreSQL DB - job outbox from G3")]
  W --> AD
  W --> R[("Redis admission / leases / cache")]
  W --> V["Approved AI Providers"]
  A -->|"outbox dispatcher"| K["Kafka"]
  K --> W
  P -->|"outbox facts"| K
  L -->|"outbox facts"| K
  K --> C
  K --> L
  K --> N
  AU --> D[("Other Neon owner DBs - isolated roles")]
  C --> D
  L --> D
  P --> D
  M --> D
  N --> D
  M --> CL["Cloudinary"]
  AU --> O["OAuth provider"]
  P -->|"reconciliation lookup"| SP["Payment provider"]
  SP -->|"verified webhook"| P
  N --> EM["Email provider"]
```

Mũi tên tới D nghĩa là mỗi service chỉ truy DB của mình như §2.1; D không là database dùng chung. Kafka consumers/payment self-projection được mô tả chính xác ở §2.3; hình này là overview, không inventory mọi retry topic/internal call. Redis session/cache ngoài AI tiếp tục giữ workload ownership.

#### D2. Service Communication — full TARGET G3–G6; G1 giữ HTTP + DB runner

Nét liền là HTTP/API hoặc owner SQL; nét đứt là asynchronous facts/jobs. Service identity/scopes/purpose áp dụng HTTP nội bộ; Kafka transport ACL không thay worker/owner policy.

```mermaid
flowchart LR
  subgraph Domain["Domain ownership"]
    C["Course"] --> CD[("Course DB")]
    L["Learning"] --> LD[("Learning DB / grants / receipts")]
    P["Payment"] --> PD[("Payment DB / outbox")]
    M["Media"] --> MD[("Media DB")]
    N["Notification"] --> ND[("Notification DB")]
  end
  subgraph AI["AI owner boundary - TARGET"]
    A["AI API + Orchestrator"]
    W["Specialist workers"]
    DB[("AI DB / tasks / attempts / outbox")]
    A --> DB
    W --> DB
  end
  C -->|"scoped generate / request lookup"| A
  L -->|"scoped conversation / task"| A
  W -->|"read / prepare"| C
  W -->|"prepare / confirm / execute / receipt"| L
  W -->|"authorized bytes / locator"| M
  P -. "financial facts via outbox" .-> K["Kafka"]
  L -. "learning facts via outbox" .-> K
  A -. "job dispatch via outbox" .-> K
  K -. "AI job group" .-> W
  K -. "independent groups" .-> L
  K -. "independent groups" .-> C
  K -. "independent groups" .-> N
```

Auth giữ account/credential checks, Media gọi owner access checks, Notification có HTTP intents như §2.3; không bỏ các cạnh đó khỏi contract chỉ vì summary không vẽ. Không có mũi tên AI→Course/Learning DB. Auth DB và infrastructure bỏ khỏi view này để tránh lặp D1.

### 3.5. Communication, security và process lifecycle — IMPLEMENTATION CHOICE

**Mục tiêu:** HTTP cho immediate owner query/commands; Kafka cho durable jobs/facts; tránh synchronous fan-out waterfall, retry storm và trust escalation. Database-per-service giữ theo §2; không thêm service mesh để có các guarantees này.

| Boundary | RECOMMENDED contract / recovery |
|---|---|
| Browser/BFF/Kong | Giữ ApiResponse success/code/message/data/trace_id, cookie/same-origin/CSRF controls hiện có. Kong strip spoofed identity headers rồi inject từ JWT; owner kiểm account/role/resource. Internal paths không expose qua public routing, service ports nằm private network; không dùng JWT ở Gateway như substitute owner permission |
| Service→service | Reuse InternalGuard/governance rồi tiến tới per-caller credential hoặc signed short-lived audience tokens (§6.5); deny by default scopes/purpose. Service delegation chỉ mang actor/context tối thiểu, server xác minh current owner rights, không chuyển toàn bộ user token/PII. TLS trên remote hops; cert/secret rotation không log credentials |
| Request/response | Versioned DTO/schema, strict size/field validation, bounded pagination/body parsing, stable error codes, safe Vietnamese recovery messages. Additive contracts và consumer compatibility trong rollout window; không dùng shared package release như lý do phải deploy mọi owner cùng lúc |
| Deadline | Trusted ingress/caller cấp bounded request budget; child call nhận remaining budget trừ parse/commit/response margin, không reset timeout mỗi hop. Caller-supplied deadline không thể tăng server maximum. Kết hợp disconnect/cancel signal với timeout, giữ timeout tới body read/parse xong. DB/HTTP/provider/stream limits có cùng total deadline |
| Retry | Một layer chịu retry cho một operation, exponential backoff + jitter + cap trong remaining budget; read transient có thể retry, mutation chỉ khi owner idempotency contract bảo đảm cùng key/payload. Không retry auth/validation/stale; tôn trọng Retry-After trong cap. Provider UNKNOWN/owner lost ACK đi receipt/status reconciliation, không tạo command khác |
| Breaker + bulkhead | Breaker riêng dependency/capability, CLOSED/OPEN/HALF_OPEN với bounded probes và transition metrics. Tách concurrency/queue budgets cho owner reads/writes, provider calls, email/AI/worker pools. Breaker có thể process-local; distributed quota/concurrency dùng Redis, không cần distributed breaker riêng mặc định |
| Health/readiness | Liveness chỉ process/event loop, không đánh fail vì provider outage. Readiness cho lane phục vụ mới: owner DB/schema compatibility cho HTTP commands; broker/lease/admission readiness cho AI workers. AI/provider/circuit capability status riêng; Redis/Kafka lỗi không làm chết mọi Learning manual API. Health details chỉ nội bộ, không UI fallback |
| Shutdown | Mark draining/unready → stop admission/claim → pause fetch/renew leases phù hợp → finish hoặc checkpoint in-flight trong grace budget → flush outbox/telemetry → close Kafka/Redis/DB. Không mark success khi timeout; fences/lease expiry + durable attempts bảo vệ new worker. Docker stop grace > app drain budget; repeated signals bounded/idempotent |

Mỗi hop không nhận một timeout cố định bằng nhau; tổng local time + downstream calls + backoff phải nằm trong end-to-end budget. Ví dụ minh họa, **chưa là SLO được duyệt**: request interactive có 3s không được qua ba hops mỗi hop chờ 3s; long agent job trả 202 nhanh rồi dùng active-step budget và task wall TTL riêng, không giữ HTTP chờ user confirm. Nền retry/deadline tham khảo [AWS Builders Library](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/); breaker theo [Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker). Các giá trị timeout/probe/caps phải benchmark trước quyết định config.

**Kiểm chứng:** forged identities/scopes, caller cancel trong body read, dependency chậm, circuit open/half-open concurrent probes, burst queue full và SIGTERM giữa commit/ACK. Đo end-to-end p95/error rate/resources; graceful degradation trả stale public cache chỉ trong freshness policy, còn authorization/payment/unknown-effect fail closed và manual recovery. Không cache hoặc fake success để che lỗi.


## 4. Kafka và event-driven

### 4.1. Kafka Background AI Jobs — PO STRATEGIC TARGET, triển khai tại G3

**Bounded A0 planning amendment — 2026-11-02:** PO cho phép lấy thiết kế G3 làm cơ sở cho F02 receipt/proof recovery và F04 capacity resume ngay trong đợt remediation A0. [A0 §9.8–§9.14](../ai-agent/implementation/A0-IMPLEMENTATION-PLAN.md#98-remediation-baseline-authority-và-quyết-định-thiết-kế) chọn existing task/checkpoint/journal làm logical job authority, AI-owned outbox + shared Kafka delivery/retry/failed-delivery conventions và một reconciler dùng chung manual/background. Không claim AI job pipeline đã có trong source, không thêm job engine cạnh tranh. G3 kế thừa slice này, vẫn sở hữu full Agent background transport/worker qualification; G2/G3 sequence và ownership không đổi. Các câu “chỉ bật từ G3/không Kafka AI jobs trong G1” tại snapshots/diagram bên dưới mô tả original G1 scope; bounded A0 exception này supersede timing đó riêng cho recovery/resume, không authorize full G3. **Chỉ planning**, chưa source/migration/provider/fault/mutation.

Capacity policy cho Learner CHAT/Agent: không user-based usage quota; platform chịu trách nhiệm sizing/provisioning đủ capacity. Known exhausted trước admission reject đơn giản, không tạo failed/hanging task; accepted work pause đúng pending step rồi resume cùng identity/checkpoint khi safe. Quota store/HOLD khác exhaustion, UNKNOWN dispatch giữ debit/no redispatch. Giữ concurrency/backpressure/per-task loop bounds, không dùng chúng làm chat limit; không reset quota hoặc tự mua/rotate provider. Scope/acceptance/rollback nằm tại A0 plan, không tạo backlog tại architecture reference.

**Vấn đề:** AI workflow nhiều bước cần durable dispatch, progress/checkpoints, restart/rebalance và worker concurrency ngoài Learning request lifecycle.

**RECOMMENDED:** AI API nhận authenticated capability request, ghi AI request/task + outbox cùng PostgreSQL transaction, trả request/task locator. Dispatcher publish job reference lên Kafka; AI worker group reload durable row, validate policy/expiry, CAS claim và dùng Redis distributed admission/concurrency trước inference. Kafka là transport, PostgreSQL giữ task/result/attempt authority; Redis không thay journal/receipt.

Background jobs từ G3 gồm bounded orchestration/search-read-prepare và generation dài hoặc cần recovery; từng step/capability có policy/version/attempt lineage. Cần tách logical request, Kafka delivery và provider attempt: redelivery không đồng nghĩa được dispatch provider thêm lần nữa. Với short call có thể dùng sync API cùng provider-management boundary; với background lane thì Kafka là target transport, DB polling chỉ dùng cho migration/reconcile/outbox dispatch, không là lý do bỏ Kafka.

**Điều kiện hiện thực hóa:** chốt job envelope, consumer group/partition key, deadlines/caps/lease/fencing/retry/DLQ và status API; reuse shared outbox/Kafka primitives. API/worker deploy độc lập theo cùng AI owner, không giữ transaction/partition trong thời gian chờ user confirm.

**Lợi ích/kiểm chứng:** task tồn tại khi broker lỗi sau commit, bounded queue wait/throughput, duplicate/rebalance/crash/lease expiry hội tụ, worker/provider outage không chặn manual Learning/Course.

**Rủi ro:** queue không tăng provider quota; actor/capability fairness và backlog caps ngăn một workload chiếm hết slots. Provider UNKNOWN giữ reservation, không tự retry khi delivery lặp; owner Apply vẫn exact confirm/source revalidation và receipt. Không claim exactly-once inference nếu provider không hỗ trợ. Kafka outage giữ PENDING/QUEUED có recovery trung thực, không direct-call fallback lách admission.

### 4.2. Event-Driven Microservices — PO STRATEGIC TARGET; outbox/groups/retry/DLQ là thiết kế kỹ thuật

**Vấn đề:** commit/publish crash window, duplicate/reorder và poison event. [Kafka delivery semantics](https://kafka.apache.org/41/design/design/) không cung cấp nguyên tử mặc định giữa Kafka, PostgreSQL và external provider.

**Giải pháp:** hiện thực hóa event-driven qua các facts/consumers hiện có và AI background lane, reuse primitives theo risk; PostgreSQL vẫn durable truth, không đổi hệ thống thành full Event Sourcing:

1. Mutation + outbox cùng owner transaction; publish rồi mark, chấp nhận publish lặp khi crash. HTTP intents cũng có thể dùng outbox.
2. Replica cùng logical job dùng cùng group; independent projections dùng group riêng. Learning/Notification cùng group sẽ chia việc thay vì mỗi bên nhận fact. Partitions giới hạn useful parallel consumers trong group thông thường.
3. Key theo aggregate/task cho order trong partition; retry topics vẫn có thể reorder. Dùng revision/transition guard hoặc reload owner, không giả global order/hot partition cho mọi event một user.
4. Event ID ổn định, schema version, resource/version/revision, trace/causation khi cần. Strict validate/size limits, compatibility theo replay/retention window; không mặc định gửi transcript/token/private content.
5. DB effect + processed-event marker unique theo consumer/event cùng transaction, business uniqueness bổ sung. Commit offset sau durable effect hoặc durable retry/DLQ handoff. Crash sau commit trước ACK phải replay an toàn.
6. Retry transient hữu hạn, backoff/jitter/total deadline; auth/validation/stale không retry vô hạn. Giữ event/command ID. Long inference cần heartbeat/pause hoặc durable handoff rõ, không sleep giữ partition/nhân retry nhiều lớp.
7. DLQ có consumer identity/reason code/original locator/minimal attempts, retention/access/alert/owner replay. DB + Kafka DLQ cần reconcile handoff thất bại; không ACK bỏ event sau best-effort log.

**Khi áp dụng:** critical/cross-owner facts, telemetry có thể policy nhẹ hơn được công bố. **Lợi ích/kiểm chứng:** crash-before-publish, duplicate/reorder, restart/poison; outbox age/lag/retry/DLQ depth. Replay đúng owner/group, không broadcast tới consumers đã thành công.

**Rủi ro:** PII/DLQ, replay trên state đổi, retention/backlog vô hạn. AI sở hữu failed AI jobs/outbox/DLQ/replay authorization của mình; không mặc định chuyển về Learning DLQ vì helper cũ ở đó. Shared transport/client không chuyển business replay authority. Payment-critical facts không silently drop. Debezium/CDC chỉ FUTURE RESEARCH khi outbox polling thành bottleneck đo được và connector ops đáng giá.

### 4.3. Luồng học tập có giá trị

| Định hướng | Vấn đề / giải pháp | Khi áp dụng | Kiểm chứng / rủi ro |
|---|---|---|---|
| RECOMMENDED: củng cố completion/certificate/Q&A → Notification đã có | Delivery không chặn owner, thông báo theo fact | Demo event-driven ngoài payment | Stop/start consumer, duplicate không nhân inbox; delivery không quyết grading/learning effectiveness |
| FUTURE RESEARCH: published catalog fact → external retrieval/cache consumer | Index ngoài Course stale, fact mang fingerprint/locator | Projection thật, TTL/pull không đủ | Freshness lag/rebuild/reorder; ADR-002 bỏ self-Kafka read model, không dựng lại worker Course consume chính mình |
| FUTURE RESEARCH: roadmap changed → dependent proposal invalidation | Phát hiện preview stale sớm | Có consumer/UI cần, polling không đủ | Độ trễ stale; final owner CAS vẫn bắt buộc nếu event mất; không auto-rewrite/gọi AI mỗi tick |

Event-Driven Microservices là quyết định PO đã chốt; bảng phân biệt flows đang có với lựa chọn mở rộng cụ thể. “1–2 luồng” là phạm vi demo/acceptance có thể chọn, không quota topics mới. Kafka AI lane là một phần target, không bị hạ thành optional bởi việc domain events đã có. Không đưa mọi click/chat token qua Kafka hoặc dùng full Event Sourcing cho mọi owner.

## 5. Redis

### 5.1. Quota, rate limiting và coordination — RECOMMENDED

**Vấn đề:** local counters không bảo vệ replicas; leases/timeouts có thể chạy trùng. Source đã có Lua quota/DB fences, không cần viết lại để trưng bày.

**Giải pháp:** phân biệt API rate limit theo trusted actor/IP, provider admission theo project/model, durable usage/budget/attempt journal ở PostgreSQL. Reserve atomic trước dispatch, Map chỉ bookkeeping. Current reserve input + max output là policy bảo thủ, không actual usage hoặc chính xác cách provider tính TPM; UNKNOWN không refund. Fixed-window có boundary burst; rolling/token-bucket chỉ thêm khi đo cho thấy cần.

**PO STRATEGIC TARGET:** Redis Distributed Coordination là thành phần target cho AI API/workers: shared provider admission, capability/project concurrency slots và cache. RECOMMENDED reuse Lua quota hiện có, bổ sung TTL/owner token/renew/compare-and-delete cho slot lease; owner PostgreSQL CAS/fence chặn stale worker và lưu durable task transitions. DB lease hiện có là nền migration và recovery guard, không thay thế mục tiêu Redis coordination. Lease Redis không thay unique receipt/đảm bảo exactly-once effect.

**Điều kiện hiện thực hóa:** AI API/workers dùng cùng admission authority; xác định trusted proxy/IP, keys/windows/outage behavior. Lua multi-key phải tương thích cluster hash slots/client/topology. **Lợi ích/kiểm chứng:** processes tranh quota, restart/DST/Pacific boundary, stale lease/Redis outage; quota dispatch fail closed nhưng manual learning còn chạy; đo false denial/429, không cam kết loại mọi 429 từ clients khác cùng project.

**Rủi ro:** eviction/restore/reset counter, clock skew. Fail closed khi unavailable chưa đủ: counter mất có thể bị hiểu là quota mới. Cần no-eviction, hạn chế flush/reset, monitoring/recovery bảo thủ khi mất state (reconcile journal hoặc chờ window an toàn). Session failure không được biến thành auth bypass.

### 5.2. Cache/invalidation — RECOMMENDED KEEP có freshness budget

**Vấn đề:** cache-aside/direct invalidation vẫn có stale refill race, failed invalidation/replica-local cache. ADR-002 không có nghĩa Redis bảo đảm strong read-after-write mọi replica.

**Giải pháp:** public metadata cache tái tạo được; keys theo publication fingerprint/resource revision khi phù hợp; TTL/staleness budget rõ. Invalidate sau commit, read-after-write dùng owner result/version hoặc bypass. Private cache có actor/access scope/reauthorization, không thay entitlement check. Single-flight/TTL jitter khi có stampede đo được, không mặc định cache sensitive prompt/output.

**Khi áp dụng:** hot path có DB savings/hit ratio đáng kể. **Lợi ích/kiểm chứng:** hit ratio/p95/query reduction, concurrent read/write, missed invalidation/multi-replica/revoke; DB fallback có timeout/concurrency bounds tránh stampede.

**Rủi ro:** stale refill sau DEL, key growth/SCAN cost/failure amplification. Pub/Sub không làm reliable invalidation duy nhất; TTL/version/reconcile phải bù message mất. Không thêm Streams như bus cạnh tranh Kafka chỉ để dùng Redis features.

### 5.3. Tách instances — RECOMMENDED theo workload policy

**Vấn đề:** namespace chống collision, không cách ly memory/eviction/throughput/security/failure domain. [Upstash eviction](https://upstash.com/docs/redis/features/eviction) khi bật có thể loại keys, khác TTL hết hạn chủ động theo quota window.

**Giải pháp:** chia logic session/security, coordination/quota, disposable cache qua naming/ACL/TTL/metrics. Share instance nếu no-eviction/capacity phù hợp tất cả; **tách instance** khi cache cần eviction nhưng quota/session không được mất, credential/PII isolation khác hoặc contention/blast radius có số đo. Logical DB/prefix không thay physical isolation.

**Khi áp dụng/kiểm chứng:** cache pressure không reset quota/session, independent outage/restart, latency/errors theo workload, tổng cost/connections. Xác minh plan/protocol/TLS/Lua/cluster/consistency/persistence. **Rủi ro:** nhiều instances tăng ops/cost; managed durability không có nghĩa counter không thể mất. Không tách chỉ để tăng số công nghệ.

## 6. AI architecture

### 6.1. Tool calling và Agent thực hiện thao tác — RECOMMENDED bounded workflow

**Vấn đề:** model/catalog/tool output có thể sai/prompt injection; generic Agent dễ leo quyền/ghi sai ý định.

**Giải pháp:** typed allowlisted tools, strict schemas/bounds, actor từ trusted context, source-use policy/deterministic executor. Search/read → frozen proposal → người dùng xem/chỉnh → exact confirm → owner idempotent execute → receipt/readback. Đây đã là pattern Operator; chat/tool call không là authorization.

**Khi mở rộng:** mỗi action cần owner API/scope/risk policy riêng. Read-only cũng kiểm quyền; effects bind resource/revision/payload hash/expiry, recheck account/owner tại execution. Không generic execute mở destructive/financial/publish. AI không quyết grading/mastery/entitlement/payment/certificate/publish. Multi-Agent là PO STRATEGIC TARGET (§6.7); chuyên biệt hóa Agent 2 không tự mở quyền ghi mới. MCP/open-ended action catalog/framework cụ thể vẫn là IMPLEMENTATION CHOICE hoặc FUTURE RESEARCH theo capability, không prerequisite của workflow.

**Lợi ích/kiểm chứng:** tool success khác verified owner effect; forged confirm/malicious args/foreign actor/revoked consent/role/stale source/duplicate/crash-after-commit. Manual journey còn dùng khi off. Output là data, không thực thi HTML/SQL/shell/URL tùy ý; URL fetch cần SSRF/allowlist/content bounds nếu mở.

**Rủi ro:** review fatigue/injection/stale preview; không đưa whole user token/API surface cho model. Internal credential không giả mọi user. Cancel chỉ dừng phần chưa commit; đảo effect đã commit cần owner action/confirm mới theo policy.

### 6.2. History, prompt context và long-term memory

**Vấn đề:** lưu history không làm model nhớ toàn bộ; context dài tăng cost/latency và có thể giữ source đã mất quyền.

**RECOMMENDED:** PostgreSQL giữ bounded history/turn/task/retention theo owner hiện tại trong migration (Learning) và owner đích AI sau cutover. Prompt lấy recent history/current proposal/authorized sources; summary có provenance, không biến inference thành user fact. Recheck rights/freshness khi resume. Redis không authoritative memory.

**Khi áp dụng:** đo context loss/truncation trước mở memory store. **Lợi ích/kiểm chứng:** carryover accuracy/token/latency/refresh, foreign/stale history isolation; delete conversation xử lý derived summary/index. Payload expiry khác receipt retention, cleanup không xóa proof UNKNOWN.

**FUTURE RESEARCH:** opt-in long-term preferences, typed schema, user review/edit/delete, purpose/scope/expiry/conflict policy; chỉ mở khi hơn recent-history baseline. **Rủi ro:** PII/poisoning/cross-user leak/speculative traits; human usefulness không suy từ synthetic conversations.

### 6.3. RAG / semantic retrieval / PostgreSQL — baseline trước vector

**Vấn đề:** lexical/alias có thể bỏ sót tiếng Việt/paraphrase; Companion đã grounding/source cards, Operator đã search/read/preview. Review chưa chứng minh cần vector DB.

**RECOMMENDED:** Course owner API/published fingerprint/search hiện có trước; thử alias/ranking hoặc [PostgreSQL FTS](https://www.postgresql.org/docs/current/textsearch.html) trong owner khi phù hợp. FTS không tự có semantic understanding/segmentation tiếng Việt tốt. Content retrieval cho RAG khác retrieval practice ADR-014: semantic search không cho semantic grading/sửa deterministic knowledge policy ADR-015.

Pipeline candidate: approved sources/rights/provenance → chunk theo Item/content boundary → retrieve → rights/freshness filter → bounded context → citations/no-match. IDs/hash/locators kiểm được; source ngoài là untrusted data, không tool instructions. Canonical fingerprint và pinned CourseVersion dùng đúng loại.

**Khi thêm vector:** query lỗi thật, frozen dev/held-out so baseline. Embeddings/hybrid/rerank là FUTURE RESEARCH; thử [pgvector](https://github.com/pgvector/pgvector) ở owner PostgreSQL trước standalone vector DB nếu extension/capacity/ops cho phép. AI có thể giữ rebuildable authorized index qua API/events, không content authority/đọc Course DB.

**Lợi ích/kiểm chứng:** Recall@K/Precision@K/nDCG, citation support/correctness, abstention/leakage/freshness, p95/query/embedding/reindex cost. ANN + filters có thể giảm recall; safety negatives/utility threshold freeze trước held-out, không best-of-runs.

**Rủi ro:** private text exposure qua embedding, license/stale vectors/model drift. Reauthorize trước answer, purge derived artifacts; rebuild theo generation/fingerprint tránh mixed index. Transcript fallback không là caption; video publish không bắt buộc transcript theo amendment 23/10 ADR-009/010. Không graph/vector DB/framework chỉ vì AI cần RAG.

### 6.4. Centralized AI Provider Management — PO STRATEGIC TARGET

**Vấn đề:** policy/quota/credentials phải nhất quán giữa Operator, Companion, Career, Creator metadata/draft assistance và capability/provider tương lai. Current Learning generation module đã là baseline tập trung một phần; direct Course draft-provider path còn là migration gap.

**RECOMMENDED target:** AI Agent Service là nơi duy nhất quản lý provider registry, model routing, API credentials, shared quotas, usage và provider policies. Caller dùng internal capability API, **không nhận/copy API key**, không gọi SDK/provider trực tiếp. Provider-credential centralization không bao gồm Cloudinary storage credentials, payment secrets hay Auth OAuth secrets: các secret đó tiếp tục thuộc owner tương ứng.

| AI authority tập trung | Domain ownership tiếp tục giữ |
|---|---|
| Provider/model registry: supported modality/tools/schema/context limits, eligibility/pricing/account metadata và adapter version | Course định nghĩa fields/citations/source bundle được phép, validation và proposal review/Apply; Learning quyết purpose/rights của learner context |
| Routing theo caller/capability/purpose/data class/budget/latency; select project/model trước dispatch | User consent, current actor/credential/ownership, deterministic grading/mastery/publish/entitlement giữ ở owner |
| Secret refs/versions, key rotation, permitted project identity; credential material chỉ ở dispatch components | Callers giữ service-to-service credentials của chính mình; không nắm upstream AI keys |
| Shared project/provider limits, atomic admission, per-capability budgets/fairness/concurrency/cooldowns | Product allowance tại owner như Creator 10 lượt/ngày vẫn giữ, không nhầm với provider RPM/TPM/RPD |
| Durable request/attempt/usage/reservation ledger và redacted diagnostics | Domain receipts/evidence/proposal history tham chiếu AI request ID/model/policy/usage summary, không secret/payload dump |

**Multi-capability/provider:** dùng capability profiles có version, bao gồm tool/text/image/STT/embedding nếu từng capability được authorize; registry có entry không tự bật capability. Mỗi profile khóa caller/scopes/purpose/data rights/model allowlist/schema/token/deadline/retry/cost policy. Shared provider quota theo canonical project/account/model hoặc quota pool thực tế; hai key cùng project không tạo hai quota pools. Mọi external call gồm countTokens phải có bounded admission/accounting; quota semantics theo endpoint cần xác minh, không mặc định count được miễn và cũng không gộp count thành billed inference. Có per-capability fairness bên trong pool để Creator batch không chiếm hết Companion/Operator. Giữ cấu hình/project tách registry, tránh copy module cho từng project. Runtime ENV theo owner allowlist, không chỉ blacklist các tên key đã biết.

Reuse transport/adapters khi semantics tương thích; không ép Course singleAttempt và Operator tool loop dùng cùng retry/deadline. Central routing chọn model đúng profile, caller chỉ yêu cầu capability/quality tier trong allowlist, không tự truyền model/endpoint/key tùy ý. Profile đổi không đổi policy của tasks cũ đang dở nếu chưa có compatibility disposition. Future fallback chỉ khi rights/cost/capability tương thích và attempt chắc chắn NOT_SENT hoặc failure đã được policy cho retry; UNKNOWN không replacement dispatch. Current policy không tự rotate khi lỗi, centralization không ngầm bật failover.

**Lợi ích/kiểm chứng:** code/container inventory không còn direct AI key/SDK access ở migrated callers; tất cả capabilities dùng cùng quota authority; per-purpose/model/project usage truy được bằng request ID, policy version; rotation chỉ đổi AI secret delivery. Test fairness, concurrent callers/restart/quota exhaustion, wrong-purpose denial, provider timeouts/UNKNOWN và cost per useful completion.

**Rủi ro:** AI trở thành shared dependency và tập trung secret blast radius. RECOMMENDED API/worker bulkheads, bounded deadlines, scoped caller permissions, per-capability circuit breaking và health/readiness; manual learning/authoring còn hoạt động khi AI down. Không local-key/direct-provider fallback. Fail closed cho dispatch nếu quota/credential/policy không bảo đảm; status/readback/manual recovery vẫn phục vụ khi có thể. Free Tier/pricing/provider data terms cần xác minh trước real calls; [Gemini quota](https://ai.google.dev/gemini-api/docs/rate-limits) theo project, RPD Pacific khác UTC budget day. Registry/usage estimate không chứng minh free eligibility hoặc actual billing.

### 6.5. Internal capability contract, security và durable usage — RECOMMENDED

**Vấn đề:** đổi generic prompt endpoint từ Learning sang AI mà không thêm purpose/identity/usage contract sẽ chỉ dời code, chưa đạt centralized governance.

**Contract đích** (khái niệm, chưa chốt route/DTO): request ID/idempotency key, authenticated caller, trusted delegated actor khi là user action, capability + purpose + profile version, resource/source refs + fingerprint + consent/rights disposition, bounded input/options, response schema contract và deadline. Không gửi secrets, provider URLs hoặc body actor như bằng chứng authorization. AI derive policy từ caller/capability/purpose allowlist và cross-check requested data class với policy, không tin caller tự ghi “public”. Caller chịu trách nhiệm resource rights; AI kiểm evidence/owner authorization hoặc context token/lookup tương ứng trước dispatch; private use cần purpose/consent riêng.

**Authentication/scopes:** reuse InternalGuard/governance như baseline, thêm AI caller/scope contracts có chủ đích, giữ fail closed. Current guard dùng shared internal secret + caller token/scopes (metadata scope hiện là learning:ai:metadata); nó chưa là per-service credential isolation vì các holders của shared secret có thể derive token. Target cần credentials độc lập theo caller hoặc short-lived audience-bound signed service tokens với issuer/TTL và scope policy do AI/server xác định; mTLS là lựa chọn vận chuyển nếu phù hợp. Chọn cơ chế khi implementation, không bắt triển khai IAM platform mới. Purpose không chỉ suy từ output-schema fields như metadata controller hiện tại; endpoint/capability allowlist phải ràng buộc intent/fields/scopes rõ. AI dispatch API không public qua Kong; nếu Web gọi conversation/task API của AI thì route đó có JWT/owner checks riêng, không lộ internal generation endpoint.

**Idempotency/usage:** AI persist unique caller + request ID và canonical payload/policy hash, exact replay trả cùng status/result, khác payload trả conflict. Durable journal trước external call: logical request → attempts → provider outcome/usage; guard PENDING/UNKNOWN, reserve budget và Redis capacity trước generation. PostgreSQL journal và Redis không atomic: reservation ID + pending/reserved/dispatched checkpoints và reconciler phải xử lý crash ở cả hai phía; khi không chứng minh chưa dispatch thì giữ reservation bảo thủ, không refund/retry mù. Redis keys/counters không phải actual-billing ledger; journal phân biệt counted/reserved/observed tokens, estimated cost và verified billing nếu có. Giữ provider request ID để lookup khi được hỗ trợ; status HTTP 200 không đủ chứng minh domain effect hoặc billed cost.

**Sync/async:** cùng identity/idempotency/journal/policy semantics. Sync chỉ cho bounded one-shot; timeout caller sau acceptance phải lookup cùng request ID, không tự tạo request khác. Async tạo job/outbox/Kafka với encrypted/access-controlled durable payload hoặc minimal refs, không raw prompt/PII trong event. Worker xác thực task/profile hiện hành, không nhận job event là quyền mới. Kết quả trả typed data/model/policy version/usage summary/request locator qua ApiResponse, không raw exception/key. Domain owner validate lại trước proposal/apply; revoked source/consent trước effect không được bỏ qua vì generation đã thành công.

**Kiểm chứng:** unauthorized caller, wrong scope/purpose/data class, tampered delegation, replay mismatch, crash trước/sau quota reserve/dispatch/result persist, duplicate Kafka message, actor suspended và private-source revoke. Shared internal-secret compatibility chỉ là migration window có giới hạn, không target security cuối.

### 6.6. Migration và compatibility — nguyên tắc chung; G1 có plan riêng

Các ràng buộc dưới đây áp dụng chung. [G1 Master Implementation Plan](../superpowers/plans/2026-10-30-nexedu-g1-agent-1-ai-service-master-plan.md) là plan chi tiết riêng cho G1, không authorize thực thi trong lượt lập tài liệu. Kafka transport/job outbox thuộc G3; G1 không tạo pipeline Kafka AI hoặc task tree Multi-Agent.

| Boundary hiện có | Hướng migration tới target | Bảo toàn bắt buộc |
|---|---|---|
| Learning ai-policy/GeminiGenerationService, Operator provider/quota store, Companion/Career adapters | Chuyển provider registry/routing/adapters/quota/journal vào AI owner; capability contracts thay direct provider imports | Role model policies, consent/source rights/deadline/caps; historical attempt/UNKNOWN reservations không reset |
| Course metadata → Learning internal generation | Course client chuyển sang AI internal API; Learning endpoint có thể là forwarding compatibility adapter cho caller chưa đổi | Course vẫn giữ brief/prompt intent, allowed fields, Creator rights, source snapshot/CAS/partial Apply; không tạo thêm inference khi replay |
| Course draft-assistance direct Gemini/Groq candidates | Di chuyển provider transport/credentials ra AI, profile riêng cho draft assistance, Course tiếp tục schema/citation/domain validation | Không lấy quyền metadata suy thành quyền unit assistance/STT; preserve existing proposal/usage/source lineage/allowlists |
| Operator/Companion task/conversation ở Learning | Mapping IDs/schema/lifecycle rõ, single writer theo task/cohort; chuyển AI state sang AI-owned PostgreSQL, Learning giữ domain receipt/grant/commands | History/cursor/API compatibility, exact confirmation, owner proof/readback, retention/delete, unresolved old tasks |
| Timer/DB task pump | G1 chuyển runner DB-backed sang AI và giữ durable leases/Redis admission; G3 mới chuyển transport sang Kafka jobs/outbox + consumer groups | Không hai runners cùng dispatch; task ID/attempt ID/fence giữ xuyên cutover |
| Key references hiện tại trong Learning/Course source paths | Inventory tên refs, provider/project identity, purpose/quota pool, eligibility và caller access mà không copy/log giá trị; mount secret chỉ vào AI dispatch components | Giữ separate capability permissions/projects khi source yêu cầu, không gom keys vào một unrestricted pool |

**Credentials cutover:** phân loại đường active/disabled/legacy bằng source/config inventory trong task triển khai; không suy key existence là authorization. Chuẩn bị AI secret references và least-privilege access, kiểm configuration readiness không in key. Cutover theo capability/cohort sau contract regression bằng mock và authorized runtime; direct provider path của capability đã chuyển phải disable/remove credential access, kể cả fallback. Sau khi drain pending/UNKNOWN và xác nhận không còn consumer hợp lệ, gỡ key khỏi caller ENV/container/CI scopes; rotate/revoke upstream key cũ theo provider/account policy khi task cho phép. Không revoke key còn dùng bởi capability khác hoặc xóa historical attempt/provenance để làm sạch migration.

**Quota continuity:** old/new dispatchers không được chạy độc lập với hai quota stores cho cùng project. Trong overlap cần chung atomic admission authority và pool identity, journal/attempt links giữ nguyên; nếu không chuyển counter an toàn thì pause admission/drain hoặc chờ quota window an toàn, không zero/reset counters. Imported journal không cộng usage hai lần; UNKNOWN giữ unresolved. Registry/schema changes có backward readers cho records cũ, không gọi provider để “kiểm tra lại” effect cũ.

**Ownership cutover:** domain receipts/grants kiểm tại Learning/Course transaction. AI không cần copy owner tables hoặc truy DB khác để khôi phục callback cũ. Copy AI history/state có checksums/counts/ID maps/access-retention validation, quiesce hoặc controlled replication trước đổi writer; không concurrent write song song. Tác vụ cũ có thể drain dưới owner cũ bằng compatibility API nhưng provider dispatch vẫn qua authority chung; chỉ gọi hoàn tất target khi không còn independent legacy key path.

**Rollback:** pause admission/new worker, fence pending tasks, giữ API status/receipt lookup và durable journals; rollback code đọc được records đã tạo. Có thể rollback façade/traffic routing nhưng **không phân phối key lại cho callers**, không direct-provider bypass AI; nếu AI lỗi thì degrade AI capability/manual recovery. Không rollback domain mutation bằng xóa plan/proposal hoặc reset DB. Chỉ rotate/revoke/migrate data trong task được authorize, không trong lượt doc refinement.

**Acceptance đích:** provider integration inventory không còn call/key reader ngoài AI cho capabilities đã migrate, independent AI DB credentials/grants, wrong-purpose negatives, all-capability quota contention, restart/UNKNOWN recovery, Kafka retry/DLQ/rebalance, retention/delete và native Learning/Course regression. Formalize ADR topology/provider contract gaps ở task riêng; không mở lại đích PO.

### 6.7. Agent 2 và Multi-Agent orchestration — G4/G5, không Agent 3

**LANGGRAPH SELECTED · PLANNING ONLY.** [Agent 2 LangGraph Implementation Master Plan](../superpowers/plans/2026-11-22-nexedu-agent-2-langgraph-implementation-master-plan.md) thiết kế vòng nghiên cứu thích ứng trong worker NestJS hiện có. G3/PostgreSQL/Redis, Central Provider Manager và D3 read-only handoff giữ các ranh giới dưới đây. Implementation, provider LIVE và Phase 3 closure tiếp tục theo các cổng riêng.

**PHASE 3 AUTHORIZED (2026-11-22) & APP & TECHNOLOGY ADVISOR SPECIALIZATION:** PO duyệt triển khai Agent 2 = Deep Research Agent (`research-text`, `PUBLISHER_INDEX` external read + `NEXEDU_PUBLIC` catalog read-only) và tích hợp G5 Multi-Agent Agent 1 ↔ Agent 2 trên nền tảng AI Service, G3 Kafka/outbox v2/v3, Central Provider Manager và Redis (xem [Phase 3 Execution Report (`HOLD`)](../roadmap/NEXEDU-PHASE-3-EXECUTION-REPORT.md)). PO chốt chuyên biệt hóa Agent 2 thành **NexEdu App & Technology Research Advisor** (**App Technology Blueprint**, **Technology Decision Report**, **Project-to-Skill Blueprint**) theo [Agent 2 App & Technology Advisor Plan](../superpowers/plans/2026-11-22-nexedu-agent-2-app-technology-advisor-plan.md). Phase 3 giữ D3 **read-only evidence handoff**: Agent 2 trả `ResearchResultV1` (kèm `AppTechBlueprintV1` thích ứng) có citations và limitations; `JOIN_RESEARCH` bàn giao `ResearchHandoffV1` cho Agent 1 trả lời/hỗ trợ quyết định Learner, **zero native effects** từ Research. Native CREATE của Agent 1 giữ nguyên exact confirmation, receipt/readback, idempotency và fencing.

**G4 — IMPLEMENTATION CHOICE:** Agent 2 chuyên nghiên cứu sâu theo `PUBLISHER_INDEX` đã duyệt và tham chiếu Catalog công khai đúng quyền, tool scope bounded HTTP GET/read/verify, typed evidence output gồm server-issued `evidenceId`, source refs/fingerprint/retrievedAt/rightsRef và limitations. Không sở hữu canonical knowledge, không grading/mastery/owner writes; Agent 2 là role/module/worker trong AI Service, không tạo service/model/key/queue/accounting riêng.

**G5 — RECOMMENDED:** Agent 1 làm user-facing coordinator, giao bounded research child cho Agent 2 qua `ResearchTask` + G3 `RUN_RESEARCH`, nhận `JOIN_RESEARCH` + `ResearchHandoffV1` rồi sử dụng findings đã kiểm chứng để trả lời hoặc đề xuất bước tiếp theo cho Learner. Deterministic validators/owner checks thực hiện validation; **không thêm Agent 3 review**.

| Coordination contract G5 | Guarantee |
|---|---|
| Durable tree | parentTaskId/childTaskId/stepId/agentRole/input hash/dependency/version/status/attempt/fence/deadline; parent và child đều AI-owned |
| Dispatch/join | Child + job outbox atomic; result + completion outbox atomic; idempotent parent inbox + CAS join. G3 đảm bảo job mechanics, G4 đảm bảo Agent 2 typed contract |
| Scope/budgets | Child chỉ subset tools/data của parent; aggregate calls/tokens/time/cost/slots, không reset budgets mỗi child/revision |
| Outputs | Evidence/limitations/source IDs/hash, không ghép raw chat làm owner command; thiếu required evidence thì clarify/partial, không fake success |
| Confirmation | Chỉ Agent 1/native owner executor dùng exact proposal/command; Agent 2 không tạo grant hoặc apply |
| Recovery | Resume checkpoint, skip committed child, reject late/stale/fenced outputs; parent UNKNOWN write không cho replacement; cancel không undo committed effect |

Mẫu supervisor/delegated-worker tham khảo [AWS workflow orchestration](https://docs.aws.amazon.com/prescriptive-guidance/latest/agentic-ai-patterns/workflow-orchestration-agents.html) và [AutoGen composition](https://microsoft.github.io/autogen/stable/user-guide/core-user-guide/design-patterns/mixture-of-agents.html) cho typed coordination. Baseline Node/Nest + PostgreSQL/Kafka/Redis tiếp tục phục vụ. Target LangGraph dùng cùng hạ tầng và có benchmark tính hữu ích/cost so Agent 1 baseline.

#### D3. Agent 1 → Agent 2 → Preview → Owner Effect — TARGET G5

```mermaid
sequenceDiagram
  actor U as Learner
  participant B as BFF / Kong
  participant A as AI Agent 1 / Orchestrator
  participant D as AI owner PostgreSQL DB + outbox
  participant K as Kafka
  participant S as Agent 2 Knowledge Research
  participant C as Course Owner API
  participant L as Learning Owner API
  U->>B: Public goal + current consent
  B->>A: Authenticated request + stable requestId
  A->>D: Commit parent / research child / outbox
  A-->>B: 202 task locator
  D-->>K: Dispatcher publishes research job reference
  K-->>S: Claim child / validate scope and budget
  S->>C: Authorized catalog search / read
  C-->>S: Source evidence / fingerprint
  Note over A,S: All provider calls use shared registry / admission
  S->>D: Commit typed output + completion outbox
  D-->>K: Child completion
  K-->>A: Idempotent join / CAS parent advance
  A->>L: Prepare deterministic current proposal
  L-->>A: Frozen recipe / revision / hash / preview
  A->>D: Persist WAITING_CONFIRMATION
  U->>B: Review and exact confirm
  B->>A: Revision / hash confirmation
  A->>L: Owner confirmation + execute same commandId
  L->>L: Atomic grant / effect / receipt
  L-->>A: Receipt acknowledgement
  A->>L: Receipt lookup / readback
  A->>D: Verified truthful outcome
  A-->>B: Result
```

G1 chỉ có Agent 1 và DB runner: bỏ child/delegation/Kafka edges khỏi G1 runtime; native preview/confirm/owner receipt đã bắt buộc. G3 thêm Agent 1 job transport, G4 thêm Agent 2 capability, G5 mới join/delegate. User wait không giữ worker lease; private data không được vào model chỉ vì có research worker.

**Acceptance G5:** ít nhất một typed Agent 2 output được join và ảnh hưởng lựa chọn/clarification/preview; no direct Agent 2 owner effect; crash/duplicate child/budget/cancel/lost ACK không tạo effect lặp. So cùng fixture Agent 1 baseline: source validity/coverage/proposal success, latency/tokens/tools/cost và recovery, không claim nhiều agents luôn tốt hơn.

## 7. Infrastructure

### 7.1. Media Service + Cloudinary — PO STRATEGIC TARGET KEEP

**Vấn đề:** private lessons/AI attachments có quyền/lifecycle khác public thumbnails; URL delivery không thay authorization và Cloudinary operation không atomic với Media DB.

**RECOMMENDED:** hoàn thiện abstraction hiện có quanh Cloudinary, không migration sang S3/R2 ở giai đoạn này. Giữ canonical asset ID/key/checksum/provenance/owner binding/access intent, tách public và private methods/capabilities rõ. Không expose vendor credential cho caller/browser; upload signature/capability phải scoped theo operation/type/size/expiry, không coi đó là user entitlement. [Cloudinary access control](https://cloudinary.com/documentation/control_access_to_media) cần đối chiếu plan/features thực tế trước chọn cơ chế; signed URL không mặc định đồng nghĩa expiring/revocable business grant.

**RBAC/ownership:** Media xác thực actor/service caller, owner/resource binding và purpose; public thumbnail delivery khác private attachment/premium playback. Course/Learning giữ content/conversation/access policy tương ứng, Media recheck đúng owner contract trước deliver/bind/revoke. AI service chỉ được đọc media scope được duyệt cho capability đang chạy, không dùng internal secret như toàn quyền mọi asset hoặc lấy Cloudinary key để fetch trực tiếp. Attachment ownership/context associations cần cập nhật theo AI-state migration, không dời bytes khỏi Media.

**Lifecycle đích:** admission → bytes/size/MIME validation → complete/ready → bind/use → revoke/quarantine → purge/reconcile; đây là hướng contract, không claim mọi state name đã có. Immutable object identity chống overwrite, idempotent complete/delete, incomplete/orphan TTL, reference protection, revoke và cleanup có retries/checkpoints. Transcript/caption/AI attachment retention/provenance riêng; malware scanning là lựa chọn theo threat model, không claim đã có.

**Khi áp dụng:** triển khai target Media hardening/delivery và AI integration; không cần đổi provider trước. **Lợi ích/kiểm chứng:** foreign bind/RBAC negatives, MIME spoof/oversize, interrupted upload, revoke rồi range/seek, legacy URL/cache access, orphan/duplicate cleanup; p95 playback/startup và proxy bandwidth. Không lấy một public URL chạy được làm bằng chứng private-access PASS.

**Rủi ro:** revoke không thu hồi bản đã download; capability/CDN invalidation có độ trễ cần đo/công bố. Delete DB và provider không atomic, dùng intent/checkpoint/reconciler, không xóa bytes trước references/legal-retention check. Giữ legacy keys và exact-object provenance trong recovery; không tự mass-delete assets.

### 7.2. Owner PostgreSQL databases và Docker application services — PO STRATEGIC TARGET

> **Deployment reconciliation:** [§13](#13-target-deployment-architecture--technology-stack) giữ bốn Neon owners (Auth, Learning, Payment, Platform) và local PostgreSQL databases/roles riêng cho AI và Catalog cùng host. Các đề xuất cũ mọi owner dùng Neon được thay bằng topology này; đây là hiệu chỉnh baseline hiện hữu, không phải thay đổi kiến trúc mới.

**Vấn đề:** AI owner/API/workers tăng pool/transaction load; cần environment tái lập và recovery mà không đổi DB provider.

**Database topology:** giữ Neon PostgreSQL cho Auth, Learning, Payment và Platform; AI và Catalog dùng local PostgreSQL với databases/owner roles/migration lineage riêng. Co-location không cấp quyền query chéo. Pool budget tính API replicas + Kafka workers + outbox/reconcilers của mọi owner; đặt timeout/concurrency cap, batch/index theo query plan. AI task/outbox/usage trong AI transaction, domain mutation/receipt trong owner transaction, không DB lock qua provider/remote call.

[Neon transaction pooling](https://neon.com/docs/connect/connection-pooling) có giới hạn session features: kiểm Prisma/driver/migration direct-vs-pooled endpoint và version tương thích. Migration dùng credential được cấp đúng quyền, không phát admin DB role cho app workers. Schema cutover có additive/backward compatibility cho readers cũ, verification/checksum và rollback/readback phù hợp; không sửa applied history/destructive reset để giả migration thành công.

**Docker:** application services, AI API/workers, owner PostgreSQL và hạ tầng cần thiết dùng images/Compose phù hợp, reuse Dockerfile.service/production overlay. Giữ local PostgreSQL cho AI/Catalog trên cùng host, với database/role/data ownership tách biệt; Neon vẫn là managed PostgreSQL cho bốn owner còn lại. Docker development profile tái lập app/dependencies; existing native dev commands có thể giữ để debug. Build artifacts không chứa secrets; runtime injection chỉ trao AI provider keys cho AI dispatch components, health/readiness/network/resource limits và graceful shutdown rõ cho workers. Không public internal dispatch API hoặc broker/admin ports ngoài boundary cần thiết.

**Điều kiện hiện thực hóa:** task được authorize chốt environment profile, service identities/secrets, pool/migration/readiness contract. **Lợi ích/kiểm chứng:** cùng source/lockfile build được app/worker images; startup config validation, SIGTERM/drain/rebalance, cold/warm p95/pool waits, export/import/restore drill và measured RTO/RPO theo mục tiêu môi trường. Không claim container health là DB migration/provider acceptance.

**Rủi ro:** Neon compute/storage/transfer/connection/PITR caps theo plan, scale-to-zero/region latency, shared infra failure; containers một node không tự HA/backup. Catalog và AI local PostgreSQL volume ở development vẫn cần data protection, không disposable mặc định. Backup/retention/restore và grant audits là owner responsibilities, không giao hết cho Docker.

### 7.3. Infrastructure upgrades tương lai — FUTURE RESEARCH, ngoài target hiện tại

S3/R2 hoặc vị trí database khác ngoài PostgreSQL local hiện có cho AI và Catalog chỉ nghiên cứu khi có yêu cầu/chi phí/giới hạn rõ và **quyết định PO riêng**, không phải điều kiện tiên quyết của AI Service/Kafka/Redis/Docker. Không tự đề xuất thay Cloudinary hoặc Neon của bốn owners như task kế tiếp.

| Candidate tương lai | Giá trị có thể nghiên cứu | Điều kiện/rủi ro cần giữ |
|---|---|---|
| R2/S3 cho object workloads | Storage/egress/lifecycle/IAM khi use case thay đổi | Existing S3 adapter không live PASS, R2 constructor/endpoint/signing chưa qualified; [R2 compatibility](https://developers.cloudflare.com/r2/api/s3/api/) không đủ mọi S3 features, [presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html) không thay entitlement. Không tự có transcoding tương đương Cloudinary |
| DB replicas/sharding/self-host | Capacity/compliance/cost khi Neon không đáp ứng yêu cầu đã đo | Ops backup/security/upgrade/restore, extension/export/migration compatibility; không bắt self-host chỉ để demo Docker |

Nếu được quyết định riêng sau này, migration giữ canonical refs/checksum/access classification/historical data, bounded cutover/rollback; không triển khai upgrades chỉ vì tên công nghệ xuất hiện trong the system architecture reference.

### 7.4. D5 — Deployment Topology — full TARGET; G1 không Kafka AI workers

```mermaid
flowchart TB
  U["Browser"] --> E["HTTPS entry / Kong proxy"]
  subgraph Docker["Docker application / worker network - TARGET"]
    B["Web / BFF container"]
    G["Kong - public API routing"]
    O["Auth / Course / Learning / Payment / Media / Notification APIs"]
    A["AI API / Orchestrator"]
    W["AI DB runner G1 / Kafka workers G3+"]
    X["Owner outbox / event consumers / reconcilers"]
    T["OTel Collector - proposed"]
    B --> G
    G --> O
    G --> A
    O -->|"authenticated capability API"| A
    A -->|"outbox"| X
    W -->|"owner tools"| O
    O -. "OTLP" .-> T
    A -. "OTLP" .-> T
    W -. "OTLP" .-> T
  end
  E --> B
  E --> G
  subgraph Infra["Infrastructure profile - Docker or managed as configured"]
    K["Kafka"]
    R["Redis quota / coordination / cache"]
  end
  X --> K
  K --> X
  K --> W
  W --> R
  A --> R
  O --> R
  O --> N[("Neon owner DBs - isolated")]
    A --> D[("AI owner PostgreSQL DB")]
  W --> D
  X --> N
  X --> D
  O --> C["Cloudinary / OAuth / payment / email by owner"]
  W --> P["Approved AI Providers"]
  T --> Z["Telemetry backend - implementation choice"]
```

O/X/N là nhóm biểu diễn nhiều containers/DBs: mỗi worker/API chỉ có credential DB của owner mình, không X universal worker đọc mọi DB. BFF traffic server→Kong và browser public API→Kong giữ contracts; E là logical ingress, không bắt triển khai hai gateway. Dùng DNS/service endpoints trong network, private broker/Redis/admin APIs; expose tối thiểu HTTPS entry, TLS tới managed stores/providers. Secrets runtime qua env/secret mounts được kiểm soát, không COPY vào image/build args/traces. Collector/backend không là domain service, dữ liệu telemetry có retention/access budget riêng.

CURRENT đã có Dockerfile/Compose service và workers ở production overlay; AI containers/OTel topology phía trên chưa có trong source config. Kafka/Redis có thể dùng development containers hoặc managed services theo môi trường, không ép cloud migration hay HA cluster trong blueprint. Nâng worker replicas cần cùng group, shared admission/fences và pool budget; một Docker host có single-host failure domain được công bố, không gọi moderately scalable là HA.

## 8. Reliability, consistency, observability và acceptance

### 8.1. Transaction boundaries và reconciliation — IMPLEMENTATION CHOICE

**CURRENT** có owner transactions/receipts/outbox/integration consumers; **TARGET** mở rộng các guarantees đó cho AI state/job tree và telemetry xuyên boundary, không thay PostgreSQL bằng Kafka/Redis. Local transaction giữ effect + receipt/outbox khi cùng owner; cross-owner effect không có “all-or-nothing” tự động.

| Tình huống | RECOMMENDED correctness boundary |
|---|---|
| Payment → Learning access | Payment webhook transaction/receipt/outbox theo ADR-011, Learning inbox/idempotent enrollment; eventual convergence + owner reconciliation theo ADR-004, không dựa browser return/notification |
| AI → Learning/Course write | Proposal/confirm bound exact command; owner local check/effect/receipt, AI readback/reconcile. Lost ACK không suy effect chưa xảy ra |
| AI → provider + Redis | AI journal/checkpoint + reservation identity, classify NOT_SENT/known result/UNKNOWN; không atomic DB-Redis-provider. Reconcile conservatively, không compensation bằng refund usage khi chưa biết dispatch |
| Domain content → cache/index | Fingerprint/version + TTL + invalidation/rebuild, freshness policy rõ; final access/source check bảo vệ correctness nếu event chậm |
| Media metadata → Cloudinary | Durable lifecycle intent/checkpoint/reconciler; canonical object identity/reference guards trước purge, không tin DB rollback tự hoàn tác provider upload/delete |

Saga chỉ áp dụng nếu một business workflow thật sự cần nhiều owner mutations với compensations được quyết định riêng; [AWS saga orchestration](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/saga-orchestration.html) nhấn mạnh local steps/compensations và eventual consistency, không isolation toàn cục. NexEdu default Agent prepare→single-owner effect→readback không cần saga engine/2PC. Compensation là business command có permission/idempotency/audit, không generic undo/xóa historical evidence; refund/payout/publish không được mở vì một orchestration failure.

Reconciler có owner, scan bounded theo indexed status/age, backoff, cursor/checkpoint, alert/escalation và retention; xử lý request/attempt/outbox/receipt mismatches bằng đúng owner APIs. Không cron gọi SQL DB khác, không auto-replay UNKNOWN thiếu bằng chứng. Tắt feature vẫn giữ readback/cleanup/receipt lookup có safeguards. Side effects/credentials/logging giữ Global Disclosure Policy ở AGENTS.

### 8.2. Overload protection và failure isolation

Deadline/retry/breaker/lifecycle theo §3.5; quota/concurrency/cache theo §5. Overload phải reject/defer rõ trước tạo unbounded work: ingress rate limit, per-actor/capability queue cap, bounded DB pools/worker slots và max task fan-out; HTTP 429/503 + stable recovery/retry hints theo contract. Accepted async request được persist trước 202; nếu DB không commit, không trả task thành công. Backpressure từ Kafka lag/oldest task age/provider denial không được chỉ tăng worker vô hạn.

Tách liveness/readiness/capability health; AI/provider/Notification outage không làm manual Course/Learning mất quyền thao tác. Pool bulkhead bảo vệ receipt/status/recovery khỏi generation saturation; reserve bounded capacity cho health/status nếu cần nhưng không bypass auth/admission. Cache outage fallback DB phải bounded; Redis quota/lease state không chắc chắn thì ngừng dispatch, giữ status/manual. Broker outage outbox backlog chỉ đến admission/storage cap, không nhận vô hạn.

### 8.3. OpenTelemetry và operations signals — TARGET, chưa triển khai

**CURRENT:** trace_id headers/events, Pino JSON và owner outbox metrics đã có; không claim đây là distributed tracing đầy đủ (§2.4). **RECOMMENDED:** Node/Nest HTTP/DB/Kafka manual + supported instrumentation, OTLP tới một Collector rồi backend phù hợp (trace + metrics + logs); backend/vendor là IMPLEMENTATION CHOICE, không bắt cả bộ monitoring services mới trong từng owner.

[OTel context propagation](https://opentelemetry.io/docs/concepts/context-propagation/) và [messaging span conventions](https://opentelemetry.io/docs/specs/semconv/messaging/messaging-spans/) làm nền cho HTTP/Kafka trace continuity. Thiết kế áp dụng cho NexEdu:

- HTTP inject/extract W3C traceparent/tracestate trên trusted hops, retain ApiResponse trace_id cho compatibility và mapping với active trace; incoming malformed/untrusted context phải bounded/validated. Không coi trace context là identity. Không secret/PII trong baggage.
- Persist minimal propagation context khi owner ghi outbox; dispatcher tạo producer span, Kafka headers truyền context; consumer tạo processing span/link đúng semantics. Batch/retry/long wait có span links/original context để giữ causality, không một span mở suốt thời gian đợi confirm. Preserve business request/task/event/causation IDs riêng, không lấy trace ID làm idempotency key.
- Span boundaries: BFF/Kong→owner, internal call, DB transaction/outbox dispatch, consume/claim/agent step/tool/provider, confirm/owner execute/readback/reconcile. Record safe codes/latency/status, service.version/environment; không raw SQL params/prompt/answers/private URLs/token/body.
- Structured logs gắn trace/span và stable error code; sửa redaction/allowlist trước export, kiểm console/provider/Notification lastError đường cũ. Business IDs chỉ làm controlled log/span attributes khi cần, không metric labels cardinality cao.
- Metrics: HTTP requests/errors/duration; dependency timeout/breaker/concurrency; DB connections/pool wait/transaction contention; Kafka group lag/rebalances/retries/DLQ/outbox age; AI backlog/oldest task age/active slots/step latency/UNKNOWN; Redis latency/errors/eviction/capacity denial; provider 429/errors/tokens/reservation usage; Cloudinary delivery/cleanup và notification attempts.
- Head sampling baseline + bounded error/failure retention nếu backend hỗ trợ; trace không sampled vẫn phải có durable receipt/journal và core metrics. Collector queue/export failures bounded, không chặn owner transactions; telemetry outage có alert và loss budget, không vô hạn memory/disk. Sensitive audit/financial receipt không phụ thuộc best-effort traces.

**Kiểm chứng:** một task trace qua HTTP→outbox→Kafka→Agent 2→owner receipt với source links; outage/retry có causality; telemetry-disabled product còn đúng; deliberate secret/PII fixtures không xuất log/export. OTLP wiring thành công không chứng minh tất cả spans/coverage/retention đúng.

### 8.4. D4 — Failure & Recovery Flow — TARGET

```mermaid
flowchart TB
  F["Failure / duplicate / timeout observed"] --> C{"Classify durable state"}
  C -->|"request not accepted"| A["Reject safely / same-id retry only if allowed"]
  C -->|"DB accepted, Kafka unavailable"| O["Retain outbox + cap backlog"]
  O --> K["Broker returns: dispatcher republishes same event / step ID"]
  K --> D["Consumer inbox + task CAS / fence"]
  C -->|"duplicate event"| D
  D -->|"already committed"| R["Return recorded step result / receipt"]
  D -->|"not committed"| Q{"Lease and Redis admission safe?"}
  Q -->|"Redis down / lost counter / stale lease"| H["Pause dispatch / preserve attempt + status"]
  H --> S["Restore or reconcile capacity / expire safe window"]
  S --> D
  Q -->|"yes"| W["Execute bounded step"]
  W -->|"worker crash / network timeout"| U{"Provider or owner outcome uncertain?"}
  U -->|"NOT_SENT proven"| B["Bounded retry with same logical identity"]
  B --> D
  U -->|"provider UNKNOWN"| P["Hold reservation / no replacement inference"]
  U -->|"owner lost ACK"| L["Lookup same owner command receipt + readback"]
  L -->|"receipt verified"| R
  L -->|"no proof / owner unavailable"| X["Keep UNKNOWN / reconcile / controlled escalation"]
  P --> X
  W -->|"known permanent failure"| E["Failed / partial; owner-scoped DLQ if appropriate"]
  W -->|"result committed, ACK lost"| D
```

“No receipt found” chỉ cho replay cùng idempotent owner command khi current authorization/commit semantics chứng minh an toàn; không tự cho command mới. Late worker outputs phải bị fence. DLQ không là thùng chứa để tự động gửi lại mọi UNKNOWN inference; chỉ authorized replay với evidence resolution. UI phân biệt queued/partial/unknown/confirmed effect bằng safe Vietnamese message.

### 8.5. Technical acceptance theo trụ cột

Đây là criteria cho hạng mục được authorize sau này, không báo PASS và không test plan/file mới. Số latency/throughput/concurrency/SLO phải freeze trước đo; **zero duplicate owner effects, zero unauthorized access trong bounded scenarios, không mất accepted task/fact trong failure model đã chọn** là correctness gates. Không claim physical disaster durability hoặc provider exactly-once ngoài guarantee đã kiểm.

| Trụ cột | CURRENT → gap | Acceptance/demo phù hợp |
|---|---|---|
| A. Microservices/communication | Sáu owners/BFF/Kong/InternalGuard/timeout + Payment breaker → independent AI, per-caller auth, propagated budgets/body timeout/drain | Contract/replay/role negatives, dependency slowdown/burst/shutdown; deploy API/worker cohort độc lập, backward clients còn chạy; đo p95/error/isolation |
| B. AI/Multi-Agent | Operator/Companion/local proof + partial central provider → AI owner/request ledger/task tree/specialists | No keys ở callers, wrong purpose reject; typed Agent 2 outputs join→preview→exact confirm→one owner receipt; compare single-Agent baseline, UNKNOWN restart/cancel |
| C. Kafka | Existing outbox/consumers/retry/DLQ → AI jobs/groups/child completion | Broker down sau commit, duplicate/reorder/lost ACK/rebalance, owner/group replay; no accepted-work loss theo retention model, lag/oldest age/drain time |
| D. Redis | Session/cache/Lua provider quota → shared capabilities/slots/fencing/eviction recovery | Two+ processes tranh quotas, expired lease/old worker, Redis outage/cache pressure; no budget bypass, bounded DB fallback, isolation theo workload |
| E. Reliability/observability | Receipts/reconcile/traces IDs/ops counts → OTLP spans/metrics/redaction/overload controls | D4 faults + end-to-end trace; DB pool saturation/telemetry outage, alert owner và recovery; duplicate effects/UNKNOWN inventory không bị giấu |
| F. Infrastructure | Compose/Dockerfile/Neon/Cloudinary/Notification → reproducible AI API/workers + migration/recovery | Image/config validation, private delivery/revoke/range, least DB grants/restore drill, worker SIGTERM; không migration Cloudinary/Neon |

**Measurement protocol:** cùng dataset/version/config, warmed và cold runs tách riêng, fixed request mix (read/command/chat/async), stepwise concurrency gồm ≥2 worker processes cho distributed claims, provider fixture lane và authorized live lane riêng. Ghi offered load/accepted/completed/useful throughput, p50/p95/p99/error/denial/queue wait/end-to-end time, lag/backlog/DB/Redis/CPU/RAM/cost; không chỉ accepted throughput khi phần lớn bị reject. Fault injection ghi thời điểm, window, expected invariant, recovery time và residual UNKNOWN; báo mọi runs, không best-case. So current baseline/candidate trên điều kiện tương đương; không suy microservices tự tăng hiệu năng hay fixture chứng minh learning effectiveness.

**Security/disclosure:** áp dụng [AGENTS.md](../../AGENTS.md); technical health/stack/raw backend/provider errors không render lên UI/toast. Tests dùng fixtures có nhãn development, không real money/private provider input ngoài authorization. HUMAN VALIDATION PENDING cho usefulness/learning effectiveness/reviewer workload, không chặn technical scope độc lập.

## 9. Trade-offs và giới hạn thiết kế

Quyết định cố định nằm tại §1.1; the system architecture reference không mở lại chúng. Những trade-offs Agent phải giải khi chọn implementation:

- Independent deploy/scale đổi lấy network latency, contract compatibility và ops cost; đo scoped baseline, không coi microservices tự nhanh hơn monolith.
- Provider centralization có secret/availability blast radius; dùng per-capability scopes/bulkheads và shared admission, không cấp key lại cho caller khi lỗi.
- Multi-Agent chuyên biệt hóa đổi lấy calls/cost/join complexity; bounded task tree và reusable evidence, không nhiều chatbot hoặc mỗi role một service.
- Kafka/Redis làm integration/coordination nhưng không authoritative business DB; stale cache/lease và duplicate delivery phải được owner fences/receipts/reconciliation bảo vệ.
- Cloudinary/Neon/Notification giữ nguyên; infrastructure upgrades/frameworks/vector/memory chỉ theo FUTURE RESEARCH và quyết định riêng, không dependency để đạt target đã chốt.

Các Agent sau tối ưu trong ranh giới này và roadmap §11. Strategic obstruction cần contract slice/compatibility/drain hoặc một thiết kế khác đạt cùng mục tiêu, không tự hạ AI/Kafka/Redis/Multi-Agent thành optional vì dự án nhỏ.

## 10. Source map và sử dụng lâu dài

Điểm vào đã dùng trong review; tái đọc source/config/runtime theo task, không coi snapshot này bất biến:

| Phạm vi | Nguồn |
|---|---|
| Product | [Master Plan](../roadmap/MASTER-PRODUCT-PLAN.md), [AGENTS](../../AGENTS.md) |
| Ownership/read/events/financial | [ADR-001](../decisions/ADR-001-consolidate-ai-into-learning-service.md), [ADR-002](../decisions/ADR-002-simplify-course-read-architecture.md), [ADR-003](../decisions/ADR-003-narrow-kafka-scope-and-outbox-dlq.md), [ADR-004](../decisions/ADR-004-payment-model-reframing-reconciliation.md), [ADR-011](../decisions/ADR-011-sepay-and-google-oauth-boundaries.md) |
| Version/evidence/grading | [ADR-006](../decisions/ADR-006-course-versioning-and-publish-command.md), [ADR-007](../decisions/ADR-007-enrollment-pinning-and-learner-evidence.md), [ADR-008](../decisions/ADR-008-assessment-lifecycle-and-grading-engine.md) |
| Media/context/retrieval/knowledge/draft | [ADR-009](../decisions/ADR-009-completion-decision-certificate-media-contracts.md), [ADR-010](../decisions/ADR-010-lesson-ai-context-boundary.md), [ADR-014](../decisions/ADR-014-retrieval-purpose-and-fixed-policy.md), [ADR-015](../decisions/ADR-015-unified-claim-level-knowledge-state.md), [ADR-018](../decisions/ADR-018-phase-23-safe-draft-assistance-foundation.md) |
| Topology/contracts | [Kong](../../kong.yml), [Compose](../../docker-compose.yml), [Dockerfile](../../Dockerfile.service), [production overlay](../../docker-compose.production.yml), [scripts](../../package.json), [BFF client](../../apps/web-client/src/lib/server/api-client.ts), [types](../../packages/types/src) |
| AI | [runner](../../services/learning-service/src/learning-operator/operator-runner.service.ts), [write boundary](../../services/learning-service/src/learning-operator/operator-write-boundary.ts), [tools](../../services/learning-service/src/learning-operator/operator-tools.ts), [Companion](../../services/learning-service/src/learning-companion/companion.service.ts), [grounding](../../services/learning-service/src/learning-companion/companion-grounding.ts), [policy](../../services/learning-service/src/ai/ai-policy.ts), [architecture/evidence limits](../ai-agent/archive/agent-1/TECHNICAL-ARCHITECTURE.md) |
| Central provider migration | [Learning generation controller](../../services/learning-service/src/ai/gemini-generation.controller.ts), [generation service](../../services/learning-service/src/ai/gemini-generation.service.ts), [Course internal client](../../services/course-service/src/lib/learning-client.ts), [metadata generation](../../services/course-service/src/course/creator-metadata-generation.ts), [direct draft path](../../services/course-service/src/draft-assistance/draft-assistance.service.ts), [InternalGuard](../../packages/nestjs-common/src/guards/internal.guard.ts), [scope governance](../../packages/nestjs-common/src/governance.ts) |
| Reliability/lifecycle/telemetry baseline | [Learning HTTP helper](../../services/learning-service/src/lib/http.ts), [Course HTTP helper](../../services/course-service/src/lib/http.ts), [Payment breaker](../../services/payment-service/src/lib/http.ts), [Learning health](../../services/learning-service/src/health/health.controller.ts), [Learning main/shutdown](../../services/learning-service/src/main.ts), [Course worker](../../services/course-service/src/workers/enrollment.worker.ts), [Learning ops metrics](../../services/learning-service/src/observability/operations-metrics.controller.ts), [Payment ops metrics](../../services/payment-service/src/observability/operations-metrics.controller.ts), [logger](../../packages/logger/src/index.ts) |
| Redis | [cache](../../packages/cache/src/index.ts), [quota](../../services/learning-service/src/learning-operator/gemini-quota-store.ts), [Course cache](../../services/course-service/src/roadmap/roadmap.service.ts) |
| Events | [Kafka contracts/retry](../../packages/kafka-client/src/index.ts), [Learning outbox](../../services/learning-service/src/lib/outbox.ts), [Learning consumer](../../services/learning-service/src/lib/kafka-consumer.ts), [Course consumer](../../services/course-service/src/lib/kafka-consumer.ts), [Payment outbox](../../services/payment-service/src/lib/outbox.ts), [Payment consumer](../../services/payment-service/src/lib/kafka-consumer.ts) |
| Notification | [consumers](../../services/platform-service/src/notification/notification-events.service.ts), [controller](../../services/platform-service/src/notification/notification.controller.ts), [schema](../../services/platform-service/prisma/schema.prisma), [Auth intents](../../services/auth-service/src/notification-outbox/notification-outbox.ts), [Payment intents](../../services/payment-service/src/lib/notification-outbox.ts) |
| Media/data | [storage service](../../services/platform-service/src/storage/storage.service.ts), [factory](../../services/platform-service/src/storage/index.ts), [interface](../../services/platform-service/src/storage/storage.interface.ts), [S3](../../services/platform-service/src/storage/s3.storage.ts); owner schemas trong services/{auth,catalog,learning,payment,ai,platform}-service/prisma/schema.prisma |
| Evaluation | [ADR-016](../decisions/ADR-016-engineering-evaluation-phase-19.md), [CHARTER](../research/CHARTER.md), [PROTOCOL](../research/PROTOCOL.md), [MEASUREMENT](../research/MEASUREMENT.md) |

Links kỹ thuật chính thức ở trên đã đọc để kiểm semantics, không xác minh account/plan/billing/server version NexEdu. Trang vendor thay đổi, recheck trước áp dụng; không dùng Free Tier/giá/limits cũ làm contract.

Với task cụ thể, tái kiểm source/config/runtime để chọn thiết kế và migration phù hợp, không phân tích lại các đích PO STRATEGIC TARGET. KEEP áp dụng cho owner/invariant/implementation vẫn phù hợp, không dùng để giữ AI provider trong Learning/Course thay target tập trung. Lựa chọn kỹ thuật cần owner/alternatives/readiness/measured benefit/failure-recovery/cost/migration-rollback; thay đổi đích cần PO quyết định mới. the system architecture reference không tự authorize implementation/provider calls/real money/human study/production/phase closure.

Development accounts/fixtures chứng minh correctness/permissions/recovery/performance trong phạm vi đo. Human usefulness/reviewer workload/SLA/learning effectiveness/WTP vẫn **HUMAN VALIDATION PENDING** khi chưa study được authorize; không yêu cầu người thật để hoàn thành technical task độc lập. Real settlement cần evidence riêng.

## 11. Six Implementation Groups — G1–G6 là thứ tự chính

Đây là thứ tự kiến trúc PO chốt, không phase order mới thay Master Plan và không authorization chạy source/runtime. [G1 Master Implementation Plan](../superpowers/plans/2026-10-30-nexedu-g1-agent-1-ai-service-master-plan.md) chi tiết G1; G2–G6 chỉ định hướng để tách task sau. Không yêu cầu Agent 3.

| Nhóm | Mục tiêu/phạm vi | Điều kiện bắt đầu | Nghiệm thu / ranh giới nhóm kế |
|---|---|---|---|
| **G1 — Agent 1 Completion & AI Service Separation · P0** | Hoàn thiện Text/Core residuals/PREPARED recovery; independent AI Service/database owner; provider registry/credentials/quota/usage tập trung; DB runner; minimal AB1/AB2 và baseline AB3 | Đọc Blueprint §B.6/§C.10/source; freeze eligibility/consent/bounds/evidence; chốt remote owner/security/receipt contracts trước extraction | Agent 1 core/recovery regression, compatible history/tasks/proofs, no caller AI keys, single writer/admission authority, safe cutover/rollback/Docker. **Không Kafka AI jobs, Agent 2 hoặc orchestration**; không cần full G2 để hoàn tất baseline thiết yếu của G1 |
| **G2 — Microservices Foundation · P1** | Chuẩn hóa AB1/AB2/AB3 trên owners: communication/security/deadlines/retry/breaker/consistency/reconcile/OTel/performance | G1 owner/API contracts và baseline có thể reuse; inventory toàn-system gaps | Cross-owner contracts/scopes/drain/fault isolation và end-to-end traces/metrics/load baseline; không redesign Agent 1 hoặc thêm Agent 2. Full standardization sau G1, không trì hoãn G1 auth/receipt/observability tới G2 |
| **G3 — Agent 1 Kafka Background Jobs · P1** | AI job outbox/Kafka/groups/worker pool/bounded retry/DLQ/replay, DB task/checkpoint authority | G1 independent AI + shared quota/fences, G2 communication/reliability/observability baseline | Agent 1 alone crash/rebalance/duplicate/lost ACK/Kafka outage recovery, lag/backpressure/owner replay; **chưa Agent 2** |
| **G4 — Agent 2 Knowledge Research · P1** | Dedicated role/tools/scopes/evidence schema/public NexEdu knowledge research | G1 provider/AI foundation, G2 rights/contracts, G3 worker mechanics; source-use policy cho approved data | Typed source-backed outputs/current fingerprint/no-match/limitations, own evaluation and tool scope; no owner writes/no Multi-Agent tree requirement |
| **G5 — Multi-Agent Orchestration · P1** | Agent 1 delegates Agent 2, durable tree/join/shared budgets/cancel/recovery | G3 jobs + G4 stable typed research contract, owner checks từ G1/G2 | D3 workflow có verifiable child contribution→preview→exact confirm→one receipt; no Agent 3; không nhiều chatbot không phối hợp |
| **G6 — Event-Driven, Redis & System Validation · P1/P2 tuning** | Integrated consistency/concurrency/fault/observability/scalability; refine meaningful events/cache/partition/pool/isolation | G1–G5 slices đã có scoped evidence, repeatable baselines | D4 fault matrix, multi-process admission/fencing/eviction safety, lag/backlog drain/p95/throughput/cost, no duplicates/unauthorized effects; không migrations Cloudinary/Neon mặc định |

**Dependency:** G1 → G2 → G3 → G4 → G5 → G6 là thứ tự bàn giao chính. Trong G1, minimal security/communication/owner receipt/idempotency/uncertainty thuộc AB1–AB2 phải đạt **trước tách/cutover**, baseline logs/metrics/deadlines từ đầu. Redis provider admission và DB fencing giữ đúng ở G1; G3 bổ sung distributed worker admission/concurrency/lease controls. G6 chỉ kiểm chứng/tối ưu thêm, không lần đầu triển khai các safety controls này.

### 11.1. AB1–AB6 là technical capability mapping, không sequence

| Capability bundle | Nhóm áp dụng |
|---|---|
| AB1 Boundaries/communication/security | G1 minimum cho AI/owner calls, G2 chuẩn toàn hệ thống; G3–G5 giữ contracts |
| AB2 Reliability/consistency | G1 prepare/confirm/receipt/recovery/migration; G2 chuẩn hóa; G3 jobs/DLQ và G5 tree |
| AB3 Observability/performance | G1 scoped baseline/correlation, G2 OTel/system baseline, G3–G6 verification/tuning |
| AB4 AI separation/provider management | G1 sở hữu chính; G2 hardened operation, G4–G5 reuse |
| AB5 Kafka AI jobs/Multi-Agent | Tách G3 Agent 1 Kafka, G4 research capability, G5 orchestration; không gom vào G1 |
| AB6 Event-driven/Redis/scalability | Redis admission/fences từ G1/G3; domain integration refinement và integrated acceptance ở G6 |

### 11.2. G1 handoff và scope authority

Plan duy nhất tạo trong lượt này: [2026-10-30-nexedu-g1-agent-1-ai-service-master-plan.md](../superpowers/plans/2026-10-30-nexedu-g1-agent-1-ai-service-master-plan.md). Blueprint tiếp tục là baseline/evidence Agent 1; G1 Plan quy định delta/cutover mới, không sửa lịch sử PASS/PARTIAL hay đòi làm lại toàn blueprint. G1 technical completion không tự đóng R8/R9/PO UAT, không authorize G2–G6/provider/production. Lần thực thi kế tiếp dùng work packages/gates đã chốt ở plan, không lập lại từ đầu; re-audit delta nếu source đã đổi.
## 12. Điểm PO cần quyết định thêm và default kỹ thuật

Các mục này **không mở lại** AI độc lập/central provider/Kafka/Redis/Multi-Agent/Cloudinary/Neon/Notification/Docker. Tài liệu có thể dùng ngay; số liệu/authorization phải chốt khi chọn bundle, không tự bịa SLO hoặc chặn toàn bộ technical discovery.

| Cần quyết định khi chọn scope | RECOMMENDED default để thẩm định | Ảnh hưởng |
|---|---|---|
| Workload/SLO và recovery objective | Tách interactive API/chat, async task completion và notification convergence; fixed dataset/request mix, stepwise concurrency; freeze p95/error/lag/backlog drain targets và RTO/RPO trước acceptance | Sizing pools/workers/Redis/Kafka, timeout và cost; chưa có numeric SLA cam kết trong the system architecture reference |
| Provider/cost/data-use envelope | Free-only và existing consent/purpose limits giữ nguyên cho đến khi explicit approval mới; test fixture lane trước live lane, no private-context expansion mặc định | Không tự mở paid budget/provider tools/private study/media/STT vì target hỗ trợ chúng |
| Phạm vi workflow đầu tiên và quyền action | Ưu tiên public-catalog evidence → critique → PersonalRoadmap preview/confirm; Agent 2 roles là implementation proposal, không phải product capability đã release | Owner fields/tools/source-use và human acceptance scope; không mở grading/publish/payment action |
| Môi trường rollout/data migration | Development trước; production/shared data, real-money/provider calls và downtime window chỉ theo authorization riêng | Cutover writer/cohorts/key rotation/backup/rollback, không reset data để thuận test |
| Ops ownership và telemetry retention/cost | Chọn người/role chịu alert/replay/secret rotation, least-privilege dashboards/log access, bounded retention/export | Backend/hosting lựa chọn bởi Agent trong budget; không bắt PO tự thiết kế SDK/breaker/group names |

Agent được tự đề xuất API names/DTO, OTel backend/instrumentation, worker grouping, bounded retry/circuit defaults, Redis split policy và Agent 2 role/tool implementation dựa source/budget; đưa ra concrete reviewable choice khi cần approval thay vì hỏi lại các strategic targets. Human usefulness/learning effectiveness vẫn HUMAN VALIDATION PENDING; fixture acceptance không đóng human/provider-money/production gates.

**Disposition: NexEdu System Architecture Reference — FINAL.** CURRENT → TARGET, communication/data/security boundaries, năm sơ đồ có nhãn G1/full TARGET, Agent 1–2 workflow, acceptance và G1–G6 dependencies đã được mô tả để PO đánh giá kiến trúc tổng thể rồi chọn từng bundle. Đây là bản tham khảo định hướng, chưa là ADR/implementation approval, chưa xác nhận target đã chạy hay runtime/load PASS.

## G1 execution reconciliation -> 2026-10-31

**Final stabilization continuation — 2026-11-01:** Companion must expose explicit model tool contracts for answering, reading owned My Roadmaps and proposing create/append actions. AI validates candidate IDs supplied by owner/public projections; it cannot execute a model-selected write directly. Native Skill append reuses Learning's PersonalRoadmap SAVE/CAS/idempotency and owner fence/confirmation/proof/readback boundary. Learning sends only allowlisted canonical context and safe append deltas to AI, keeping private notes/items/URLs/learning state local. Shared Redis, centralized provider authority and separate AI Neon remain unchanged. Implementation and runtime acceptance are distinct; G1 remains PARTIAL until the existing A–G gates have evidence, with no G2–G6 authorization.

This file is the sole overall system architecture authority; no separate V2/V3 document exists. Master Product Plan retains product/phase authority; ADRs retain domain invariants. G1 implementation is governed exclusively by [G1 Master Plan section 13](../superpowers/plans/2026-10-30-nexedu-g1-agent-1-ai-service-master-plan.md#13-active-g1-remediation-execution--2026-10-31), incorporating R01-R10, remediation WP0-WP4 and gates A-G. Earlier doc-only restrictions describe dated reviews, not the current PO implementation authorization.

Current G1: separate AI DB/provider authority and keyless owner fa-ades exist; technical acceptance remains PARTIAL. Redis topology must follow measured endpoint/capacity/eviction evidence; no per-service Redis mandate. Input TPM, method-specific quota and spending safety are separate; no artificial learner chat caps or quota evasion. Requested own My Roadmap context is allowed with owner authorization/minimization and purpose-specific consent, without repeated confirmation. LOCAL_ONLY protects disallowed material. G2-G6 remain roadmap targets, not opened work.

## 13. Target Deployment Architecture & Technology Stack

**Decision record — 06/12/2026 · PO update, deployment not executed.** Phạm vi là demo và bảo vệ khóa luận trong khoảng một tháng với 30 USD AWS Credit, tận dụng Neon, Cloudinary và AI Free Tier hiện có. **PO chọn một Amazon Lightsail Linux 4 GB RAM làm baseline; nâng lên 8 GB nếu tài nguyên thực tế không đủ, chưa tối ưu sizing chuyên sâu.** Giữ Docker Compose/Dokploy, GitHub Actions → GHCR → Dokploy; ưu tiên Cloudflare DNS Free trên tên miền có quyền quản lý, Traefik tích hợp Dokploy + Let's Encrypt và Kong làm API Gateway chính. Quyết định này thay phương án EC2 chạy theo giờ demo trước đó; không còn ceiling 240 giờ. Chưa đo tải hoặc xác nhận 4 GB đủ tài nguyên; chưa xác minh entitlement của credit/account.

Đây là quyết định về vị trí, công nghệ và quan hệ giữa các thành phần. Không có Deployment Master Plan, migration procedures, implementation checklist hoặc quyền tạo tài nguyên AWS trong mục này. Các snapshot cũ ở §§2–8 tiếp tục là tài liệu lịch sử khi khác baseline dưới đây; domain invariants và product direction vẫn theo §1 và Master Product Plan.

### 13.1. Baseline hiện có và giới hạn bằng chứng

| Thành phần | Hiện có, đối chiếu repository working tree ngày 06/12/2026 | Ý nghĩa đối với deployment |
|---|---|---|
| Web và backend | Next.js Web/BFF; sáu owners Auth, Catalog, Learning, Payment, AI, Platform; Platform gồm Media và Notification | Giữ các service/container riêng; một host không biến hệ thống thành monolith |
| Gateway | Kong DB-less, JWT và identity forwarding; owner kiểm role/resource ownership; internal routes có service authentication | Mọi public business API vẫn qua Kong; reverse proxy mới không thay authorization |
| Business databases | Auth, Learning, Payment, Platform dùng bốn database Neon; AI và Catalog dùng database/owner role riêng trên local PostgreSQL | Giữ bốn Neon owners; AI và Catalog cùng host PostgreSQL nhưng tách database/roles; không hợp nhất dữ liệu |
| Events và AI execution | Kafka KRaft; transactional outbox, idempotent consumers, retry/DLQ; AI có API/dispatcher/worker roles | Giữ broker và process roles; dispatcher/worker không phải domain service mới |
| Redis | Source dùng hai biến tách biệt (`REDIS_URL` cho Auth session/coordination và `CACHE_REDIS_URL` cho Catalog cache + AI quota/permits) qua External Upstash Redis TLS; không dùng container Redis local trong Compose | Redis là dependency bắt buộc qua `rediss://`; ENV thực tế nằm ngoài Git |
| Media và integrations | Cloudinary storage adapter; OAuth, payment webhook và notification/email owner flows hiện có | Tái dùng integration/account hiện hữu; không mở quyền dùng tiền thật hoặc thay vendor |
| AI providers | Central Provider Manager, provider profiles/adapters; source hỗ trợ Groq, Gemini, DeepSeek và các route tương thích; checkpoint Companion gần nhất ghi Groq | Adapter có trong source không chứng minh account đó còn Free Tier/quota. Không coi DeepSeek hoặc mọi fallback là miễn phí |
| Containerization và CI | `Dockerfile.service`, Compose base/production overlay; GitHub Actions `backend-architecture.yml` kiểm schema/type/lint/architecture | Có nền build/CI, chưa có bằng chứng pipeline publish image và CD Dokploy |
| Observability | OTel SDK/logger → Collector → Prometheus + Jaeger; Grafana dashboard `nexedu-foundation`; JSON logs và trace IDs | Giữ stack tự quản hiện có. Checkpoint Development không chứng minh stack đã chạy trên AWS |

Nguồn baseline: [Service Ownership](SERVICE-OWNERSHIP.md), [database execution ledger](../roadmap/NEXEDU-DATABASE-ARCHITECTURE-AND-DATA-LIFECYCLE-MASTER-PLAN.md#64-execution-ledger), [Compose base](../../docker-compose.yml), [production overlay](../../docker-compose.production.yml), [Dockerfile](../../Dockerfile.service), [CI hiện có](../../.github/workflows/backend-architecture.yml), [AI profile example](../../services/ai-service/.env.example), [OTel Collector](../../observability/otel-collector.yaml), [Jaeger](../../observability/jaeger.yaml), [observability reference/checkpoints](../roadmap/NEXEDU-OBSERVABILITY-AND-TECHNICAL-MONITORING-MASTER-PLAN.md). Đây là source/document audit; không đọc business data, kết nối DB, gọi provider hoặc đo tài nguyên runtime trong task này.

### 13.2. Hosting decision và phương án đã cân nhắc

| Phương án | Phù hợp và đánh đổi | Quyết định |
|---|---|---|
| **Lightsail Linux 4 GB, IPv4, 24 USD/tháng** | Một VPS, 2 vCPU, SSD 80 GB và 4 TB transfer allowance tại region tham chiếu; bill gọn. RAM chia sẻ cho toàn stack, chưa chứng minh đủ tải | **Baseline theo quyết định PO**; không coi swap hoặc cắt workers/monitoring là cách chứng minh đủ tài nguyên |
| Lightsail Linux 8 GB, IPv4, 44 USD/tháng | Thêm RAM và SSD 160 GB; vẫn giữ kiến trúc một VPS và cùng application stack | **Hướng nâng cấp khi thực đo cho thấy thiếu tài nguyên**; không phải baseline, có thể vượt 30 USD và cần dự toán lại |
| EC2 một VPS | Linh hoạt compute/storage nhưng cần quản lý riêng nhiều khoản bill | Không chọn trong định hướng hiện hành; bỏ mô hình chạy EC2 theo giờ demo |
| ECS/Fargate/EKS cùng ALB, RDS/MSK/ElastiCache | Managed orchestration/data giảm một số việc vận hành nhưng thêm chi phí, thành phần và thay đổi so với Compose/Neon hiện hữu | Không chọn trong tháng demo; cũng không cần Kubernetes để bảo toàn microservices |

Giá bundle lấy từ [Lightsail pricing](https://aws.amazon.com/lightsail/pricing/), chọn Linux/Unix có public IPv4, không dùng gói IPv6-only. Giữ build Linux amd64 phù hợp bộ image hiện hữu; chưa thêm yêu cầu ARM hoặc tối ưu sizing chuyên sâu.

**Vị trí chọn:** một Lightsail instance tại `us-east-1`, Ubuntu Server 24.04 LTS, SSD persistent 80 GB trong bundle và một Lightsail static IPv4 gắn với instance. Giữ region này làm tham chiếu giá/allowance; latency Việt Nam ↔ AWS/Neon chưa đo. Dùng Lightsail networking/firewall, không thiết kế EC2 public subnet/Security Group, EBS rời hoặc Elastic IP như stack cũ. Không tạo NAT Gateway, ALB, multi-AZ hoặc máy build thứ hai. Public ingress chỉ 80/443; SSH giới hạn operator, các cổng data/admin không mở Internet. Mạng Docker tách edge, application/data và observability; chỉ Web và Kong nối edge. “Internal network” không đồng nghĩa cấm egress của service: owner vẫn cần TLS outbound tới Neon/Cloudinary/provider/integrations.

Dokploy self-hosted cùng máy quản lý Docker Engine và application stacks bằng **Docker Compose mode**. Swarm một node có thể là nền của Dokploy control plane, không đồng nghĩa chọn Docker Stack hoặc cluster nhiều node cho ứng dụng. Dokploy có dữ liệu quản trị riêng, tách khỏi business DB; dành tài nguyên cho UI/control plane, PostgreSQL và dependency quản trị của phiên bản được pin, không tính Dokploy như một binary không overhead. [Dokploy installation](https://docs.dokploy.com/docs/core/installation), [architecture](https://docs.dokploy.com/docs/core/architecture), [Compose mode](https://docs.dokploy.com/docs/core/docker-compose).

### 13.3. Technology stack và placement được chọn

Nhãn **GIỮ** chỉ công nghệ đã có trong source/config, không hàm ý đã deploy AWS. **DỰ KIẾN** là lựa chọn của kiến trúc deployment mới.

| Layer | Technology stack | Placement / vai trò | Trạng thái |
|---|---|---|---|
| Hosting/OS/storage | Amazon Lightsail Linux 4 GB RAM, Ubuntu 24.04 LTS, SSD 80 GB, attached static IPv4, Lightsail firewall | Một VPS chứa toàn bộ compute/container và persistent local volumes; hướng nâng 8 GB khi thiếu tài nguyên | DỰ KIẾN; chưa đo tải |
| Container management | Docker Engine + Compose v2, Dokploy self-hosted | Quản lý deploy/config/health/logs; không thay service ownership | Docker/Compose GIỮ; Dokploy DỰ KIẾN |
| CI / image registry / CD | GitHub Actions → GitHub Container Registry (GHCR) → Dokploy | CI build Linux amd64 images bên ngoài VPS; CD pull image theo commit digest sau release approval, không build source trên máy demo | CI nền GIỮ; publish images và CD DỰ KIẾN |
| Domain và DNS | Cloudflare DNS Free, tên miền có quyền quản lý; baseline DNS only | Hai hostname logic `WEB_HOST` và `API_HOST` cùng trỏ Lightsail static IPv4; Cloudflare làm authoritative DNS | DỰ KIẾN; tên miền/quyền quản lý cụ thể chưa xác minh |
| Reverse proxy / HTTPS | Traefik của Dokploy + Let's Encrypt ACME HTTP-01 | Edge 80/443; redirect HTTPS, certificate lifecycle và host routing | DỰ KIẾN |
| API Gateway | Kong DB-less | Sau Traefik tại API hostname; JWT, route và identity forwarding cho sáu owners | GIỮ; ingress AWS DỰ KIẾN |
| Frontend / BFF | Next.js, React, TypeScript | Web container trên VPS; BFF gọi Kong qua Docker DNS, không đi vòng public Internet | GIỮ |
| Domain APIs | NestJS/Node.js/TypeScript và HTTP contracts hiện hữu | Auth, Catalog, Learning, Payment, Platform APIs riêng; AI API riêng | GIỮ |
| Background processing | Existing owner workers/outbox pumps; AI dispatcher + worker containers | Cùng VPS, dùng image của owner tương ứng; một replica cho mỗi role cần thiết ở baseline | Roles/logic GIỮ; placement DỰ KIẾN |
| Event transport | Apache Kafka 4.x KRaft, một broker/controller | Private Docker network, persistent volume trên SSD Lightsail; giữ topic/group/contracts hiện hữu | GIỮ; target image pin phải đối chiếu base/overlay |
| Distributed state/cache | Two External Upstash Redis TLS instances (`REDIS_URL` cho Auth coordination/session; `CACHE_REDIS_URL` cho Catalog cache & AI coordination/permits) | Managed SaaS ngoài VPS qua `rediss://`; không chạy Redis local containers trên VPS hay trong Compose; không dùng Redis của Dokploy cho nghiệp vụ | ĐÃ TÁCH 2 INSTANCES VÀ XÁC MINH DEVELOPMENT TLS |
| Relational persistence | Neon PostgreSQL + Prisma cho Auth, Learning, Payment, Platform; local PostgreSQL + Prisma cho AI và Catalog | Bốn Neon owners ngoài VPS; AI/Catalog PostgreSQL trên cùng host, với databases và owner roles riêng, persistent storage trên SSD Lightsail | GIỮ topology/ownership; host placement DỰ KIẾN |
| Media/CDN | Cloudinary hiện có, Platform Media authorization | SaaS ngoài VPS; asset metadata vẫn thuộc Platform DB | GIỮ |
| AI inference | Existing verified Free Tier profiles, ưu tiên Groq profile hiện hữu qua Central Provider Manager | Provider SaaS ngoài VPS; chỉ AI execution role được cấp credential cần thiết, không đưa key vào Web/callers | GIỮ; free eligibility/quota deployment chưa xác minh |
| Observability | OTel Collector, Prometheus, Grafana, Jaeger; JSON container logs | Cùng VPS, private observability network; dashboard chính hiện hữu, operator truy cập qua SSH tunnel | GIỮ; placement DỰ KIẾN |
| Host/cost visibility | Dokploy container metrics, Lightsail instance metrics và AWS Billing/Budgets | Theo dõi host, CPU/burst capacity, disk/memory và chi phí/credit; không dựng CloudWatch Logs/paid detailed monitoring mặc định | DỰ KIẾN |

Ứng dụng và infrastructure tiếp tục là các container riêng dù cùng một failure domain vật lý. Baseline không hứa HA, auto-scaling hay zero-downtime rollout. Worker topology giữ đúng process semantics đang có; không bật production `combined` role chỉ để giảm container. Khi cần dừng/restart phải giữ graceful drain/checkpoint và trạng thái in-flight/UNKNOWN theo owner contract, không force-stop hoặc replay jobs để làm vừa ngân sách. Không tắt capability độc lập an toàn hoặc hạ guard để tiết kiệm RAM.

### 13.4. Connections và trust boundaries

| Nguồn → đích | Kênh và trách nhiệm |
|---|---|
| DNS lookup → Cloudflare DNS; Browser → Lightsail static IPv4 / Traefik | Cloudflare DNS only trả origin IP; HTTPS traffic đi trực tiếp tới Traefik, không đi qua Cloudflare proxy/CDN |
| Traefik → Web | `WEB_HOST`, HTTP nội bộ → Next.js; các BFF `/api/*` tiếp tục do Web xử lý, không blanket-route mọi `/api` sang Kong |
| Browser → Traefik → Kong | `API_HOST`, HTTPS → HTTP nội bộ Kong; dùng cho public gateway routes hiện hữu, OAuth callback và payment webhook theo owner contract |
| Web/BFF → Kong → owner APIs | Private HTTP; Kong xác minh JWT/inject identity, owner kiểm quyền. Không route Traefik thẳng tới backend để bypass Kong |
| Owner → owner / AI capability API | Private HTTP với service authentication và owner scopes hiện hữu; internal routes vẫn bảo vệ, không trở thành public route vì đặt sau Kong |
| Outbox → Kafka → worker/consumer → owner DB | Async facts/jobs; Kafka vận chuyển, PostgreSQL giữ durable business/task/receipt truth. Giữ idempotency, retry/DLQ, fencing và uncertainty |
| Owner → Redis | Private Redis protocol; cache lỗi có fallback theo contract, coordination/admission lỗi fail closed. Cache eviction không được xóa state điều phối/session |
| Owner → DB của chính owner | SQL; Auth/Learning/Payment/Platform dùng Neon TLS với runtime pool giới hạn; AI/Catalog dùng local PostgreSQL trong private data network, database và owner role riêng. Không cross-service SQL hoặc chia sẻ owner credentials |
| Platform → Cloudinary / email provider | TLS outbound; chỉ public asset hoặc delivery được owner authorize mới tới browser, không biến private material thành public CDN URL |
| AI execution → approved provider | TLS outbound qua existing manager/admission/usage ledger; giữ consent, export rights, quota và UNKNOWN/no-replay. Không thêm paid fallback khi free quota hết |
| External OAuth/payment → public callback/webhook | Qua HTTPS ingress/Kong theo contract; giữ state/signature/idempotency và ownership. Downtime/restart có thể ảnh hưởng nhận callback/webhook; không coi một VPS là HA |
| Services/workers → Collector → stores → Grafana | Private OTLP; metrics tới Prometheus, traces tới Jaeger; Grafana query hai datasource. Logs xem qua Docker/Dokploy, không giả định đã có Loki |
| GitHub Actions → GHCR; Dokploy → GHCR | CI xuất immutable images; VPS pull artifacts. CD cần kênh quản trị đã xác thực, không public dashboard/Docker socket để nhận webhook tùy ý |

Hai hostname tránh xung đột giữa Next.js `/api` và gateway paths. Giữ URL callback/public gateway và origin/cookie scope đúng contract; mặc định cookie host-only ở Web. Domain phải có quyền quản lý DNS và, với Cloudflare Free full setup, quyền cập nhật nameservers tại registrar; chưa chốt tên cụ thể hoặc xác nhận đang sở hữu. Cloudflare DNS Free không bao gồm phí mua/gia hạn domain; ưu tiên tên miền đã có quyền quản lý, không tự mua mới. Baseline **DNS only**, chưa bật Cloudflare proxy/CDN/WAF/Tunnel hoặc thêm TLS termination tại Cloudflare. Exact hostnames và origin bindings dành cho Deployment Master Plan sau. [Cloudflare full setup](https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/), [DNS only/proxy](https://developers.cloudflare.com/dns/proxy-status/), [DNS Free billing](https://developers.cloudflare.com/dns/faq/).

**Phân định ingress:** Traefik tích hợp Dokploy sở hữu cổng 80/443, HTTPS/Let's Encrypt, certificate lifecycle và host routing tới Web hoặc Kong. Kong DB-less là API Gateway chính, sở hữu API routes, JWT verification và identity forwarding; owner tiếp tục kiểm role/resource ownership. Traefik không thay Kong và không route public business API thẳng tới service. Let's Encrypt ACME HTTP-01 yêu cầu hostname resolve đúng và port 80 hoạt động lúc cấp/gia hạn; certificate/ACME state có volume persistent. Không dùng wildcard cho baseline. [Dokploy domains/ACME](https://docs.dokploy.com/docs/core/domains).

Dokploy UI, Grafana, Jaeger UI, Prometheus, Collector, Kong Admin, Kafka, Redis và PostgreSQL không public. Truy cập quản trị qua SSH tunnel/allowlisted operator; management plane có quyền Docker tương đương host administration, tách khỏi quyền Admin của sản phẩm. Secrets là runtime configuration theo least privilege, không bake vào images hoặc commit vào Git; registry credential trên VPS chỉ cần quyền pull. Traefik giữ forwarding headers theo trusted proxy boundary; không tin identity do browser tự gửi.

### 13.5. Data preservation, Free Tier và observability

**Data:** bốn Neon owners (Auth, Learning, Payment, Platform) tiếp tục là nguồn dữ liệu hiện hành; AI và Catalog giữ các database/owner role riêng trên local PostgreSQL cùng host. Volume PostgreSQL/Kafka đang ở máy Development không tự tồn tại trên Lightsail. Đưa dataset/volume sang host được phục vụ sau này cần task bảo toàn dữ liệu riêng; không reset/reseed hoặc biến database recovery-only thành active target. Không chạy local và deployed writers cạnh tranh trên cùng dữ liệu/queue. Business records, receipts, attempts, UNKNOWN/accounting và published/version-bound evidence không phải telemetry để áp retention tùy ý.

Persistent volumes trên SSD Lightsail giữ Catalog, Kafka, Dokploy metadata, certificates và Prometheus (Redis sử dụng External Upstash ngoài VPS). Chọn Lightsail instance snapshots làm lớp bảo vệ host data, kết hợp bảo toàn recovery sources hiện hữu; snapshot cùng account không phải HA, và không chứng minh backup application-consistent/restore đã kiểm thử. Đây là đổi placement/storage platform, không thay database ownership hoặc dữ liệu. Không coi Neon Free restore window là backup dài hạn hay tự chuyển DB sang RDS. Chi tiết backup/recovery/data binding dành cho Master Plan sau.

**Free Tier:** tận dụng account có sẵn, không giả định quota mới đầy đủ. Neon compute có thể scale-to-zero; outbox/worker polling và readiness DB queries có thể giữ compute awake. Ví dụ một endpoint chạy 0.25 CU liên tục trong 744 giờ tiêu thụ 186 CU-hours; vì vậy cần tính theo hoạt động thật của từng project, không tuyên bố Neon Free đủ 24/7 chỉ dựa vào dung lượng. Tài liệu Neon đang có khác biệt giữa một số trang về storage allowance; entitlement/dashboard của project thực tế quyết định, không đóng cứng một quota GB trong kiến trúc này. [Neon pricing](https://neon.com/pricing), [Free Plan guidance](https://neon.com/blog/how-to-make-the-most-of-neons-free-plan).

Cloudinary tiếp tục dùng storage/transformation/bandwidth allowances hiện hữu; quota dùng chung không đồng nghĩa mỗi loại có một bucket miễn phí độc lập. Provider Free Tier không có cam kết availability/throughput; model/profile/account và quyền dữ liệu phải hợp lệ khi phục vụ. DeepSeek/gateway history không tự chứng minh inference miễn phí. Giữ failover giữa các routes đã được duyệt còn đủ điều kiện; không thêm/đổi provider ngoài phạm vi đó, nâng gói, nới budgets hoặc bỏ accounting khi hết quota. Health/quota tạm thời không tự thay trạng thái cấu hình ENABLED. [Cloudinary plans](https://cloudinary.com/pricing).

**Observability:** tái dùng OTel → Collector → Prometheus/Jaeger → Grafana, không thêm Grafana Cloud/Loki/Tempo hoặc Elasticsearch trong baseline. Metrics retention giữ giới hạn hiện có 7 ngày/512 MB; Jaeger hiện dùng ephemeral Badger, TTL 24 giờ nên trace có thể mất khi recreate và không được trình bày như audit store bền vững. JSON logs có rotation/disk bound là yêu cầu deployment; giữ redaction/attribute allowlist, trace/correlation IDs, không đưa prompts/keys/PII vào telemetry. Telemetry backpressure/outage không được làm business lane mất chức năng. Chỉ dùng tổng memory caps để cấu hình giới hạn, không coi đó là số đo RSS thực tế.

### 13.6. Budget envelope và giới hạn cấu hình 4 GB

Dự toán một tháng theo Lightsail Linux/Unix có public IPv4 tại `us-east-1`, không cộng thêm trial hoặc ưu đãi chưa xác minh. Bundle gồm compute, SSD và transfer allowance; không cộng lại giá EC2/EBS/Elastic IP vào bill Lightsail. Static IPv4 gắn với instance không có phí riêng. [Lightsail pricing](https://aws.amazon.com/lightsail/pricing/), [attached static IP](https://docs.aws.amazon.com/lightsail/latest/userguide/understanding-static-ip-addresses-in-amazon-lightsail.html).

| Khoản | Giả định | USD/tháng |
|---|---|---:|
| Lightsail Linux 4 GB RAM | 2 vCPU, SSD 80 GB, public IPv4 và 4 TB transfer allowance tại region tham chiếu | 24.00 |
| Lightsail static IPv4 | Gắn với instance trong suốt thời gian sử dụng | 0.00 |
| Lightsail instance snapshots | Dự phòng 80 GB-month billed snapshot storage × 0.05 USD; không phải quota miễn phí hoặc cam kết mọi snapshot chỉ chiếm 80 GB | 4.00 |
| Cloudflare DNS Free | DNS hosting trên domain có quyền quản lý; chưa tính phí đăng ký/gia hạn domain | 0.00 |
| **Subtotal** | Trước thuế, vượt transfer allowance, snapshot churn và chi phí phát sinh | **28.00** |
| **Dư địa tới 30 USD Credit** | Sai số/phát sinh; không phải quyền tự chi thêm hoặc bảo đảm bill tối đa | **2.00** |

Snapshot tính theo storage thực tế và thời gian lưu; nhiều snapshot với block thay đổi có thể vượt giả định. Bundle transfer có điều kiện theo region/traffic; allowance không làm Neon/provider/Cloudinary usage miễn phí ngoài entitlement tương ứng. Không có disk rời, load balancer hoặc dịch vụ AWS trả phí khác trong baseline. [Lightsail snapshot billing](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-faq-snapshots.html).

**Billing/availability:** Lightsail tính tiền cả khi instance running và stopped, theo giờ tới mức giá tháng; dừng máy không còn là cách tiết kiệm compute như phương án EC2 cũ. Bỏ giới hạn thiết kế 240 giờ; dự toán giữ một instance suốt tháng, có thể mở phục vụ xuyên tháng nhưng chưa cam kết availability/SLA. Static IP rời instance có thể phát sinh phí; snapshot vẫn tính phí độc lập. Billing alerts không phải hard cap. [Lightsail billing FAQ](https://aws.amazon.com/lightsail/faq/).

**AWS Credit — kết luận có điều kiện:** promotional credit có thể bù phí Lightsail khi credit đó bao phủ Lightsail và các khoản liên quan trong Eligible Services, còn hiệu lực và còn số dư. Điều khoản công khai không bảo đảm mọi loại credit áp dụng cho mọi dịch vụ; không suy từ nhãn “AWS Credit 30 USD” rằng bundle và snapshots của account này chắc chắn được bù. Chưa truy cập Billing/Credits để xác minh service applicability, expiry, balance, account restrictions hoặc thuế. Tổng 28 USD là usage estimate trước khi áp credit; chỉ có thể kỳ vọng được bù nếu entitlement thực tế bao phủ các khoản đó. Phí không eligible hoặc vượt số dư vẫn phải thanh toán. Không dựa vào trial Lightsail để chốt budget. [AWS Promotional Credit terms](https://aws.amazon.com/awscredits/).

Cloudflare DNS Free không cấp domain miễn phí; nếu cần mua/gia hạn tên miền, chi phí thuộc registrar và ngoài dự toán AWS Credit. GitHub Actions dùng included allowance; GHCR container storage/bandwidth hiện miễn phí theo policy công bố, kiểm lại trước rollout. Không đổi repo/image visibility để lấy free usage. [Cloudflare DNS FAQ](https://developers.cloudflare.com/dns/faq/), [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions), [GHCR billing](https://docs.github.com/en/billing/concepts/product-billing/github-packages).

**Giới hạn 4 GB RAM:** đây là tổng RAM của cả VPS, phải chia cho OS/Docker, Dokploy control plane và database quản trị, Traefik/Kong, Web, sáu owners/API/workers, Kafka, Catalog PostgreSQL và toàn bộ observability (Redis chạy ngoài VPS qua External Upstash TLS). Chưa đo tổng RSS/CPU, cold-start peaks, CPU burst capacity, pool/concurrency hoặc dung lượng images/data/logs; có rủi ro memory pressure/OOM, restart và latency khi nhiều tác vụ chạy cùng lúc. Build images ngoài VPS giảm tải build nhưng không chứng minh đủ RAM runtime. Disk 80 GB cũng dùng chung cho images, persistent data và telemetry. Chưa cần sizing/benchmark chuyên sâu ở giai đoạn chốt hướng; không lấy memory caps làm actual RSS hoặc swap làm bằng chứng đủ tài nguyên.

**Hướng nâng cấp:** nếu quan sát thực tế cho thấy baseline không đủ, chuyển lên Lightsail Linux 8 GB RAM theo quyết định PO, giữ nguyên stack và ownership. Đơn giá gói IPv4 8 GB là 44 USD/tháng trước snapshot/phát sinh, riêng bundle cao hơn credit 30 USD khoảng 14 USD nếu dùng trọn tháng. Nâng giữa kỳ phải tính lại thời gian sử dụng, snapshot và mọi overlap; không mặc định 30 USD vẫn đủ. Chưa nâng cấp hoặc lập quy trình migration trong task này. Không tự bỏ Kafka/Redis/workers/observability, cắt capability hoặc hạ safety guards để vừa máy. [Lightsail bundle pricing](https://aws.amazon.com/lightsail/pricing/).

Single-host outage ảnh hưởng toàn compute; bốn Neon databases, Upstash và Cloudinary vẫn ngoài host nhưng ứng dụng ngừng phục vụ. Cấu hình 4 GB là baseline PO chọn, không phải kết quả qualification hoặc cam kết đủ tải.

### 13.7. Nguồn thống nhất cho ba loại sơ đồ

| Góc nhìn | Nội dung phải lấy từ quyết định này |
|---|---|
| **System Architecture** | Sáu domain owners, Web/BFF, Kong, HTTP/event contracts, owner DB isolation và external SaaS; co-location một host không xóa logical boundaries |
| **Technology Stack** | Tám nhóm logo/tên công nghệ ở §13.3; không vẽ edges/pipeline/protocol. Quan hệ và trust boundary ở §13.4 được thể hiện có chọn lọc tại System/Deployment Architecture, không nhồi vào catalogue |
| **Deployment Architecture** | Một Lightsail Linux 4 GB/Ubuntu/Docker/Dokploy; containers/worker roles/private networks/SSD persistent/static IPv4; bốn Neon ngoài host + AI/Catalog databases riêng trên local PostgreSQL cùng host; GHCR/Actions ngoài host; Cloudflare DNS only, Traefik HTTPS trước Kong; budget/giới hạn RAM và hướng nâng 8 GB ở §13.6 |

**Consumer diagrams đã đồng bộ 06/12/2026:** [System Architecture](../report/figures/ARCH-001-system/README.md), [Technology Stack](../report/figures/ARCH-016-technology-stack/README.md), [Deployment Architecture](../report/figures/ARCH-017-target-deployment/README.md). Nguồn Draw.io, SVG và PNG 4K nằm tại thư viện; chưa chèn Google Docs.

Đây là nguồn quyết định deployment duy nhất trong System Architecture Reference, không tạo một tài liệu stack song song. [Architecture Diagram Library](../report/figures/ARCHITECTURE-LIBRARY.md) và bộ hình [presentation](../presentation/NEXEDU-TECHNICAL-DEMO-AND-DIAGRAMS.md) là consumers. Theo amendment trình bày ARCH-REFINE-003, các hình chính thức trình bày trực tiếp thành phần/công nghệ đã chốt, không gắn GIỮ/DỰ KIẾN/PROPOSED/TARGET hoặc task/checkpoint lên canvas. Trạng thái deployment, căn cứ và giới hạn runtime được quản lý riêng ở README/registry/review; hình không là evidence đã triển khai. Logical contracts vẫn phải đối chiếu source và target placement vẫn lấy quyết định §13. Không sửa/render hình hoặc Google Docs trong task chốt kiến trúc này.

Khoảng cách đã thấy cần giữ minh bạch: production overlay tham chiếu `kong.production.yml` nhưng file chưa tồn tại trong checkout tại thời điểm audit; chưa có Redis containers, ingress Traefik/Dokploy hoặc publish/CD workflow trong những file đã đọc; images Kafka ở base và overlay khác nhau. Current Compose chưa phải một deployment manifest đã được qualification. Exact image versions/digests, hostnames, effective quotas/data bindings, measured sizing và release authorization là thông tin để Deployment Master Plan giải quyết sau, không phải lựa chọn stack còn bỏ ngỏ.

**Cập nhật chuẩn hóa pre-deployment — 07/12/2026:** Đã khắc phục các khoảng cách Compose/Dockerfile nội bộ trong repo: bổ sung `redis-coordination` (`noeviction`) và `redis-cache` (`allkeys-lru`), thống nhất image Kafka (`apache/kafka-native:4.3.1`), nối mạng Kong ↔ `ai-service`, bật Observability và AI mặc định (giữ `ai-dispatcher` `AI_PROVIDER_DISPATCH_ENABLED="false"`), tối ưu `Dockerfile.service` bằng `pnpm deploy --prod` + Next.js `standalone`, và hợp nhất bộ lệnh vận hành (`pnpm dev`, `pnpm stop`, `pnpm health`, `pnpm prod:*`). Việc render `kong.production.yml` với secret thực tế, cấu hình Traefik/Dokploy trên VPS, workflow publish GHCR và đo tải/qualification trên host thực tế vẫn chưa thực hiện và giữ cho bước Production Cloud Cutover.

**Cập nhật cấu hình External Upstash Redis — 08/12/2026:** Sau kiểm chứng thực tế, đã loại bỏ toàn bộ container và fallback Redis local (`redis-coordination`, `redis-cache`, `redis-coordination-data`) khỏi `docker-compose.yml` và `docker-compose.production.yml`, chuẩn hóa sử dụng **hai External Upstash Redis TLS instance độc lập** (`REDIS_URL` cho Auth session/coordination và `CACHE_REDIS_URL` cho Catalog cache + AI admission/permits) kèm TLS keepalive `180_000ms` và ngưỡng ghi cache `512 KB` trong `@lms/cache`; đồng thời nâng bộ nhớ và worker Kong (`KONG_NGINX_WORKER_PROCESSES:-2`, `KONG_MEM_CACHE_SIZE: 64m`, `mem_limit: 512m`) để loại bỏ tình trạng OOM. Toàn bộ chi tiết đo đạc trước/sau và kết quả kiểm chứng ghi nhận trong [Master Plan Pre-Deployment Cleanup](../deployment/NEXEDU-PRE-DEPLOYMENT-CLEANUP-MASTER-PLAN.md#5-khắc-phục-runtime-regression--chuẩn-hóa-external-upstash-redis-verified).

**Verification boundary:** lượt này chỉ audit source/config/docs, nghiên cứu tài liệu chính thức truy cập ngày 06/12/2026 và kiểm tính nhất quán tài liệu. Không build/test runtime, đăng nhập cloud console, tạo VPS/DNS/certificate, kết nối DB, chuyển volume, đổi ENV hoặc gọi AI/provider. Không suy technical/production acceptance từ quyết định kiến trúc.
