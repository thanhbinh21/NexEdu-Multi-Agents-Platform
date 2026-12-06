# NexEdu — Observability & Technical Monitoring Demo Master Plan

> **PO FINAL DESIGN DECISION — 06/12/2026 ICT. PLAN FINALIZATION ONLY, CHƯA TRIỂN KHAI.** Một giao diện giám sát thống nhất trên Grafana, một dashboard chính với các rows có thể thu gọn; tracing qua Grafana Explore dùng Jaeger datasource. Quyết định này thay phương án bốn dashboard của bản audit đầu. Không yêu cầu người demo mở Jaeger UI hoặc Kafka UI riêng.
>
> Lượt này chỉ cập nhật tài liệu và independent review. Không sửa source/config/schema/data, chạy ứng dụng/tests/workload, provider LIVE, start/stop/restart service/container, commit/push/deploy. Quyết định thiết kế không tự cấp quyền triển khai.
>
> **For agentic workers:** Khi triển khai được authorize, dùng `superpowers:executing-plans` hoặc `superpowers:subagent-driven-development` theo phương thức đã chọn; TDD cho behavior, systematic debugging khi lỗi, verification-before-completion và independent review. Đọc lại current policy/source, giữ concurrent Admin work.

**Goal:** Demo và chẩn đoán kỹ thuật qua một Grafana entry point, dữ liệu thật, UI gọn, ít tài nguyên và ít công bảo trì; Development không cần stack giám sát.

**Architecture/stack:** Giữ sáu owner Auth/Catalog/Learning/Payment/Platform/AI, Web/BFF → Kong → owner services, Kafka/outbox; OTel SDK → Collector → Prometheus/Grafana và Jaeger. Không thêm monitoring service/database/exporter framework/Kafka UI. Telemetry best-effort, không gate business commit/readiness/execution.

**Authority:** Quyết định PO ở task finalize này; [policy](../../AGENT-POLICY.md), [Master Product Plan](MASTER-PRODUCT-PLAN.md), [G2/G3 Plan](../superpowers/plans/2026-11-11-nexedu-g2-g3-master-implementation-plan.md), [Admin & Demo Data Plan](NEXEDU-ADMIN-DASHBOARD-AND-DEMO-DATA-MASTER-PLAN.md), [ADR-019](../decisions/ADR-019-platform-service-ownership.md), [Agent Standards](../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md). AS-IS dưới đây giữ provenance audit đầu; các kết quả runtime lịch sử không được nâng thành fresh PASS.

## 1. Baseline, phạm vi và bằng chứng

Baseline **audit đầu**: checkout `F:/khoaluan_final/nexedu`, HEAD `62b86b56e9b14c927524915863b4a6b1561f2e18`. Đầu lượt audit chỉ thấy untracked `docs/roadmap/NEXEDU-ADMIN-DASHBOARD-AND-DEMO-DATA-MASTER-PLAN.md`; giữ nguyên file và mọi thay đổi đồng thời. Snapshot không phải khóa working tree: trước implementation phải kiểm lại diff và owner đang chỉnh file.

**Concurrent-work delta:** Audit đầu rồi lượt finalize tiếp tục thấy tracked edits tại Admin finance/learning/actions/components, Learning/Payment/Platform/Auth source/schema/tests và shared types. Đây là thay đổi từ công việc đồng thời, task này không tạo/sửa/revert/stage chúng. Không nói Admin implementation “chưa bắt đầu” chỉ từ audit đầu phiên. Chưa review hoặc nghiệm thu các diff đó; entry step của WP01/04 bắt buộc re-read source và phối hợp Admin owner trước shared-file edits.

| Nhãn | Ý nghĩa trong tài liệu |
|---|---|
| SOURCE | Đã đọc source/config; chứng minh implementation được viết, chưa chứng minh runtime hiện tại |
| HISTORICAL | Kết quả được ledger G2 hoặc tài liệu trước ghi nhận; không phải fresh PASS |
| RUNTIME READ | Quan sát metadata runtime read-only trong task, không workload/DB/session mutation |
| PROPOSED | Contract, file change, command hoặc acceptance sẽ thực hiện sau approval |
| UNVERIFIED | Chưa có bằng chứng phù hợp; không suy thành healthy, zero hay defect |

Runtime read-only **ở audit đầu**: `docker ps --filter label=com.docker.compose.project=nexedu --format '{{.Names}}\t{{.Status}}\t{{.Ports}}'`, exit 0, thấy Catalog Postgres, Kafka và Kong đang chạy và Docker health `healthy`; không có container observability đang chạy trong project này tại thời điểm đó. Không kiểm authenticated Grafana/Jaeger, không login, không query DB, không chạy API nghiệp vụ. Lượt finalize không probe runtime lại. Docker health không chứng minh business workflow hoặc sáu owner APIs hoạt động.

Đã đọc direction/checkpoint mới của Master Product Plan, Unified MVP Plan và Agent Standards: Media/Notification đã hợp nhất thành Platform; AI hiện hữu phải được mô tả theo runtime, còn Unified AI Hybrid là target planning, chưa là topology đã triển khai. Không biến nhãn Agent 1/2 lịch sử thành hai sản phẩm mới, không đổi serving/CPM/UNKNOWN để phục vụ demo.

**Non-goals:** Không Kubernetes/service mesh/Loki/Tempo/ELK/cAdvisor/JMX exporter, production HA/SLO/on-call, monitoring database tổng hợp, Grafana nhúng iframe, alert gửi email/Slack, provider benchmark, thay provider/credentials, Owner Apply, replay DLQ hay cleanup dữ liệu lịch sử. Không làm dashboard cho mọi metric nếu không giúp trả lời câu hỏi demo.

## 2. AS-IS và đối chiếu G2

### 2.1 Tài sản phải tái sử dụng

| Surface | AS-IS SOURCE và giá trị tái sử dụng |
|---|---|
| `docker-compose.yml`, `docker-compose.observability.yml` | Jaeger, Collector, Prometheus dùng profile `observability`; overlay thêm Grafana. Cùng project `nexedu`, UI/OTLP publish loopback; bridge observability tách business network. Business infra không `depends_on` telemetry |
| Images/config | Jaeger `2.23.0`, Collector `0.165.0`, Prometheus `v3.13.2`, Grafana `13.2.5`, đều có digest cho bốn observability images. Giữ pin hiện tại; không nâng version nếu không có lỗi tương thích cụ thể |
| `observability/otel-collector.yaml` | OTLP HTTP 4318; memory limiter, attribute allowlist và batch; metrics export 9464, trace export Jaeger OTLP; queue 512 và retry tối đa 10s |
| `observability/prometheus.yaml` | Scrape một target `otel-collector:9464` mỗi 10s. Retention được đặt 7d/512MB cả config và command; volume hiện hữu external. `up=1` chỉ nói Collector exporter được scrape |
| `observability/jaeger.yaml` | Query 16686, receiver 4317; ephemeral Badger, TTL 24h. Restart có thể mất trace; không hứa trace persistence như PostgreSQL |
| Grafana provisioning | Datasource UIDs `nexedu-prometheus`, `nexedu-jaeger`; provisioning JSON, settings volume; anonymous/signup tắt, local credentials bắt buộc, không ghi credential vào plan |
| `packages/logger/src/telemetry.ts` | Preload trước application modules; service/role allowlist, private endpoint, manual spans, không auto-instrument SQL/body/headers. Export HTTP 1s, batch queue 512, shutdown/flush bounded 3s, safe one-time diagnostic |
| Shared HTTP | `packages/nestjs-common/src/middleware/logging.middleware.ts` có request-duration histogram, active-request up/down counter và errors; `src/http/dependency-metrics.ts` có attempts/failures/timeouts/retries/breaker/duration |
| Shared Kafka | `packages/kafka-client/src/index.ts` có W3C producer injection, consumer spans với **span link**, lag từ committed/high-watermark và client connectivity, retry/DLQ publish counters |
| Owner outbox | `packages/nestjs-common/src/observability/owner-outbox-metrics.ts`; Learning/Payment adapters đọc database đúng owner, không cross-owner SQL |
| Launchers | `start-dev.bat` chuyển tiếp args cho `pnpm dev:services --with-web`; `dev-services.mjs` đã hỗ trợ `--with-observability`; `package.json` có `docker:up/down:observability` |

Các giới hạn resource cấu hình của bốn container cộng lại: 2.5 GiB RAM và 2 CPU quota, **không phải số đo actual usage**. Không dùng tổng cap làm overhead. Grafana 512MiB, Collector 512MiB, Prometheus 768MiB, Jaeger 768MiB. Retention/volume là giới hạn lưu telemetry, không thay bảo vệ business data.

### 2.2 G2 đã đạt gì, chưa đạt gì

G2/G3 Plan §13.2 ghi từng có Prometheus `up=1`, HTTP observations, bảy heartbeat trước consolidation, datasource health 200, dashboard persisted qua Grafana restart, canary redaction, HTTP spans và consumer span liên kết producer ID. Đây là tài sản và bằng chứng lịch sử có giá trị; không cần dựng lại stack.

Tuy nhiên cùng checkpoint chưa chứng minh trọn HTTP→owner→Kafka trace: consumer có link nhưng producer/root không tìm thấy. Dashboard foundation version 4 có active-request query nhưng authenticated readback cuối trả 401. Các headline PASS ở §13.3 bị các checkpoint sau supersede. §13.16–13.20 giữ **G2/F6 NOT ACCEPTED**, G1 PARTIAL, G3 TECHNICAL PARTIAL; F1–F5 còn các real-boundary assertions chưa hoàn tất. F6 capabilities p50/p95 `149.86/181.77ms` vượt frozen `111.50/114.35ms`; thiếu comparator background và một số parity. Không sửa các ledger đó hoặc gọi task demo này là full G2 acceptance.

Checkpoint Agent sau này đã phục hồi và nghiệm thu một số functional flows; không dùng dòng “workers off” lịch sử để tắt serving hiện tại. Ngược lại, functional closure không tự chứng minh observability đã cập nhật theo Platform, current providers và background engine.

### 2.3 Gap analysis

| ID / priority | Finding, phân loại | Delta nhỏ nhất / gate |
|---|---|---|
| OBS-01 / P0 | Hai mode có đường chạy nhưng chưa được chứng minh độc lập. Default branch không tự clear inherited OTel env; thay profile không tự stop container đã bật trước đó | Explicit process-local off/on policy, kiểm env precedence và transitions; không đổi business/provider settings |
| OBS-02 / P1 | `stop-dev.bat` chỉ gọi `docker:down` cho business infra, không stop bốn observability containers; thông báo “All” không đầy đủ. Port-kill `/F` không phải graceful worker drain | Canonical graceful manager shutdown + explicit stack stop; không dùng forced port kill làm routine proof/drain |
| OBS-03 / P1 | `agent-background.json` chỉ có text “G3 … not activated”, lệch source/checkpoint mới | Hợp nhất AI panels có nguồn thật vào UID chính `nexedu-foundation`, retire placeholder riêng theo §3.1; thiếu sample hiển thị unavailable |
| OBS-04 / P1 | Foundation có RED/dependency/Kafka/outbox nhưng không đầy đủ service resource, p50/p99, health coverage hay AI metrics | Hợp nhất vào một dashboard Grafana chính, tái sử dụng queries và chỉ bổ sung metrics cần cho các rows §3 |
| OBS-05 / P1 | Kafka lag hiện cộng theo process, không group/topic; `available` là client Admin probe, không cluster health/HA. Timer 30s khởi tạo kể cả exporter tắt | Bounded group/topic contract, freshness; một sampler cho mỗi group/process scope, telemetry-off không tạo sampler/network riêng |
| OBS-06 / P1 | Chưa có OTel provider/task/queue/concurrency/quota/UNKNOWN contract đầy đủ; journal `metrics` không tự là Prometheus metrics | AI owner projection + transition instruments; không đọc AI DB từ service khác, không gọi provider để đo “health” |
| OBS-07 / P1 | HTTP manual spans và Kafka span links hiện có, chưa có fresh linked journey trên topology mới; không có auto instrumentation toàn Web/Kong/DB | Chứng minh ranh giới thật, link navigation; không vẽ span/service giả cho phần chưa instrument |
| OBS-08 / P1 | `effect` được dependency producer ghi nhưng SDK metric allowlist không giữ; Collector có `effect`. Mọi label mới cũng có thể bị strip | Đồng bộ producer → SDK view → Collector → exported labels → PromQL; regression bảo vệ redaction/cardinality |
| OBS-09 / P1 | Heartbeat không phải readiness; Collector `up` không phải mọi service healthy; gauge không có age dễ hiển thị số cũ | Owner health/readiness độc lập, expected inventory và sample age; UNKNOWN/STALE rõ |
| OBS-10 / P1 | Admin đang có kế hoạch approved riêng, cùng System/outbox/DLQ files dễ conflict | Một monitoring section trong `/admin/system`; cùng owner cập nhật shared file, không mở workspace thay thế |
| OBS-11 / P1 | Chưa có fresh outage/business-parity/resource evidence giữa hai mode; demo live AI không được authorize | Bounded no-provider HTTP + domain async scenario; AI history/read-only với freshness, provider view có thể No recent executions |
| OBS-12 / P1 | Preload coverage khác theo entrypoint: launcher demo/Docker có `--import`, Catalog/Platform import telemetry trực tiếp; Auth/Learning/Payment/AI standalone start chỉ load logger root, dynamic import telemetry ở shutdown không chứng minh export trong uptime | Kiểm startup matrix host launcher/standalone/container/API/worker; bảo đảm preload trước khi meter/spans được tạo, service identity đúng. Không sửa những entrypoint đã đúng chỉ để đồng nhất hình thức |
| OBS-13 / P2 | G2 §14.3 yêu cầu Docker log rotation 10MB ×3; Compose service definitions chưa khai báo logging options. Daemon defaults chưa kiểm | Sau approval kiểm effective log driver/options read-only; nếu chưa có bound thì thêm per-service rotation tối thiểu cho telemetry, không đổi daemon setting |
| OBS-14 / P1 verification risk | Collector transform dùng `error_mode: ignore`: statement error có thể tiếp tục payload và log lỗi, không fail-closed. Chưa quan sát leak hoặc transform failure | WP02 kiểm pinned transform failure path và diagnostics bằng owned non-secret canary; lựa chọn drop-on-transform-error cho privacy boundary sau compatibility test, không mở raw debug logging |
| OBS-15 / P1 | Admin AI `heldUnknownAttempts` hiện là all-time attempts có `dispatchState=UNKNOWN`, không chứng minh current unresolved requests | Reuse query logic nhưng tách historical attempt stock khỏi unresolved request/recovery truth; không hardcode count hoặc gọi mọi historical attempt là incident chưa xử lý |

Source anchors trọng yếu: `dev-services.mjs:18–25,176,205–212,239–243` (startup exit/preload); `stop-dev.bat:7–12` và `kill-dev-ports.mjs:68–79` (forced shutdown); `telemetry.ts:45–77` (export/SDK allowlist); `kafka-client/src/index.ts:44–115,304–325,1201–1220` (sampling/producer/consumer); `foundation.json:172–178` (`effect` query); `agent-background.json:1–24` (placeholder). Các anchor là audit snapshot, xem function names nếu code dịch chuyển.

## 3. Unified Grafana UI và metric contracts

### 3.1 Một dashboard chính

Tên hiển thị **NexEdu Technical Monitoring**, tái sử dụng `observability/grafana/dashboards/foundation.json`, UID **`nexedu-foundation`**. Giữ datasource UIDs `nexedu-prometheus` và `nexedu-jaeger`, cùng provisioning hiện có. Không tạo `service-performance.json`/`kafka-background.json` hoặc dashboard Agent độc lập. Nhóm panels bằng native Grafana rows; overview mở mặc định, các nhóm chi tiết thu gọn, lọc service/role và time range dùng chung. Default last 15m, refresh 30s; Kafka/AI snapshots lấy mẫu 30s nên phải hiện freshness phù hợp.

| Row | Các chỉ số cần thiết | Detail khi mở row |
|---|---|---|
| **System Health & Overview** | Availability theo owner/lane có nguồn thật, telemetry freshness/coverage, RPS, p95 và tỷ lệ 5xx | Phân biệt business readiness, process heartbeat và Collector scrape; inventory đúng sáu owner, Platform có Media/Notification lanes |
| **Microservice Performance** | CPU process, RAM RSS, request rate, p95, error rate theo service/role | Sample count, p50/p99 và active requests; dependency timeout/retry khi điều tra. Không lặp các charts overview ở cùng mức tổng hợp |
| **Kafka & Event Processing** | Client-observed broker availability, group/topic lag, outbox open/oldest age | Bảng topics đang được instrument; processed/error rate, retry/DLQ publications, failed outbox và DLQ backlog nếu owner có authoritative source. Không biến trang này thành Kafka topic editor/browser |
| **AI & Agent Operations** | Provider execution status/latency có sample, task outcomes, queue depth/age, active/capacity, authoritative quota nếu có, unresolved UNKNOWN | Current/historical coverage, UNKNOWN age và provider eligibility; không gọi inference để probe health hoặc làm đầy chart |
| **Distributed Tracing** | Hướng dẫn ngắn và nút **Mở trace trong Explore** | Mở Grafana Explore với datasource `nexedu-jaeger`, giữ time range/service; nhập trace ID khi có. Truy producer và linked consumer từ cùng Grafana interface |

UI dùng typography, units, palette và spacing nhất quán; ít stat cards ở đầu, tables cho service/consumer comparisons, biểu đồ cho xu hướng. Các row mở/đóng bằng bàn phím, trạng thái có text không chỉ màu, labels không tràn ở viewport hẹp. Không custom plugin/theme hoặc animate fake traffic. Chỉ thêm panel khi nó trả lời một câu hỏi vận hành trong bảng trên; counters security hoặc token/cost detail chưa cần panel riêng.

**Consolidation rollout (sau approval):** chuyển nội dung hữu ích vào `foundation.json`, retire source placeholder `agent-background.json`. Provisioner `observability/grafana/provisioning/dashboards/dashboards.yaml` hiện `disableDeletion: true`, nên xóa JSON chưa đủ xóa dashboard đã provision. Chỉ trong lần migration WP03, tạm dùng `disableDeletion: false` cho đúng provider NexEdu; trước reload/restart Grafana xác nhận source inventory chỉ retire UID `nexedu-agent-background`, không thiếu source dashboard nào khác. Sau authenticated readback xác nhận exact placeholder đã được retire và dashboard khác còn nguyên, **khôi phục `disableDeletion: true`, áp lại cấu hình và verify guard trước khi kết thúc WP03**; không để chính sách xóa tự động tồn tại lâu dài. Nếu gián đoạn/chưa chứng minh được inventory, khôi phục guard và giữ WP03 chưa hoàn tất. Giữ Grafana settings/data, không broad API delete hoặc xóa volume. Dashboard chính là monitoring entry hiện hành; link cũ do repo quản lý chuyển về UID chính. Đây là migration một lần, không thêm compatibility dashboard hoặc công việc cấu hình mỗi lần demo. [Grafana provisioning](https://grafana.com/docs/grafana/latest/administration/provisioning/)

### 3.2 Reuse metrics trước, thêm đúng phần còn thiếu

| Nguồn hiện hữu | Contract cần giữ / delta tối thiểu |
|---|---|
| Shared `logging.middleware.ts` | `http.server.request.duration` histogram s; `http.server.active_requests` up/down; `http.server.request.errors` counter. Errors gồm abort/5xx; tính 5xx ratio từ status của duration, không coi mọi error là 5xx |
| Shared `dependency-metrics.ts` | `nexedu.http.dependency.{attempts,failures,timeouts,retries,breaker_open}` + duration; sửa SDK allowlist thiếu `effect`, không nhân đôi wrapper/instruments |
| Logger preload | `nexedu.service.process_heartbeat`; thêm native `nexedu.process.cpu.time` counter s và `nexedu.process.memory.rss` gauge bytes. CPU rate×100 là % một core, RSS không là container/host RAM |
| Existing owner readiness | Export cached kết quả check thật đang dùng ở owner thành `nexedu.service.ready` gauge0/1 và last-success/evaluated timestamp; reuse lần đánh giá từ startup/basic-status flow, không duplicate DB checks hoặc thêm health service. Chưa được evaluate/gauge cũ là Unknown/Stale; heartbeat không đủ kết luận ready. Off không chạy metric-only health loop |
| Shared Kafka client | `kafka.consumer.offset_lag`, `kafka.broker.available`, retry/DLQ publish counters; bổ sung finite consumer_group/topic và last-success snapshot time. Không coi Admin connectivity là broker HA hoặc lag tổng process là per-group lag |
| Owner outbox recorder + Learning/Payment adapters | `nexedu.owner.outbox.{open,pending,processing,failed,oldest_age,publish_failed}`; open/oldest hiện gồm FAILED. Publish counter khác backlog; zero chỉ từ successful empty query, query fail/stale không reset về zero |
| AI owner data | Reuse `src/admin/{admin-ai.controller,ai-usage-summary}.ts`, CPM request/attempt journal, task/outbox/permit abstractions. Tạo projection/instruments trong AI owner, không query AI DB từ BFF hoặc owner khác |

AI instruments mới chỉ cho các panels đã chọn: `nexedu.ai.queue.depth`, `.queue.oldest_age`, `.execution.active`, `.capacity.limit`, `.capacity.in_use` gauges; `.task.terminal` counter với outcome completed/failed/cancelled; `.provider.attempts` counter và `.provider.duration` histogram; `.provider.unknown` unresolved request gauge, `.unknown.oldest_age`; quota gauge chỉ khi authoritative source có value/unit/window. Không tạo task engine, state store hoặc quota policy mới. Không cần task-duration/token/cost panels riêng trong MVP này.

**Metric correctness:** counter tăng tại transition thật, không backfill bằng replay history; histogram duration giây, aggregate buckets giữ `le`, không average percentiles. p95 mở mặc định, p50/p99 ở detail; sample ít phải hiện count và mô tả descriptive. Missing/stale/no executions hiển thị rõ, không `or vector(0)`, fabricated samples hoặc seed telemetry. Mỗi panel description giữ map instrument → type/unit → labels → exported series đã scrape → PromQL → source/owner. Tên OTel đề xuất chưa phải tên Prometheus đã verify.

**UNKNOWN/quota:** `heldUnknownAttempts` ở Admin AI hiện đếm attempt history có dispatchState UNKNOWN; không dùng làm current-unresolved count. Projection phải dedupe request, đối chiếu authoritative request/reconciliation truth; thiếu certainty trả unknown/null, không sửa original journal/reservations hoặc tự reconcile/replay. Giữ historical stock riêng khi cần giải thích. Quota/cost thiếu nguồn trả unavailable/null, không 0 hay unlimited; không thêm learner daily quota. Không có provider calls mới thì provider row ghi “Chưa có lượt thực thi trong khoảng này”, không claim provider reliability LIVE.

**Freshness/cardinality:** thêm `nexedu.telemetry.snapshot.last_success` Unix seconds từ lúc owner query thành công, không lấy scrape timestamp làm owner freshness. OTel callbacks đọc cache; snapshot I/O 30s, no overlap, timeout ≤2s (Kafka sampler hiện 5s giữ tới khi kiểm chứng giảm an toàn). Chỉ thêm finite labels thực dùng vào cả SDK view và Collector: effect, consumer_group, topic, provider_alias, state; budget ≤256 combinations/instrument/process hiện có. Nếu multiple replicas cùng service/role thì bounded launch slot, không PID/UUID; dedupe shared group lag/permit limit, không cộng duplicate snapshots. Không thêm dimensions cho tương lai.

### 3.3 Distributed tracing trong Grafana

Jaeger tiếp tục là trace backend; người demo dùng Grafana Explore, không bắt mở Jaeger UI 16686. Verify datasource/query/span-link navigation trong Grafana thực tế; nếu linked consumer chưa bấm mở được thì hỗ trợ mở trace ID trong cùng Explore, ghi limitation. Datasource chỉ traces, không tự tạo RED/service-health metrics từ traces chưa có spanmetrics source. [Grafana Jaeger datasource](https://grafana.com/docs/grafana/latest/datasources/jaeger/)

HTTP spans hiện manual ở backend middleware/dependency wrappers. Kafka consumer tạo trace root mới và **link** đến producer, không parent-child cùng trace ID. Nghiệm thu query được cả hai segments và đúng link; không yêu cầu một trace ID xuyên mọi hop. Web/BFF/Kong/SQL/native provider spans chỉ được claim khi thật sự instrument. Outbox HTTP causality cần durable context hiện hữu; chưa có thì ghi gap, không biến demo plan thành schema/event redesign hoặc full G2 trace-qualification gate.

## 4. Hai chế độ và startup/shutdown đơn giản

| Contract | Development mặc định | Observability Mode |
|---|---|---|
| Lệnh chính | `pnpm dev:services --with-web` | **`pnpm dev:services --with-web --with-observability`** |
| Stack | Không cần Collector/Prometheus/Grafana/Jaeger | Bật đủ bốn containers cùng Compose project `nexedu` |
| Backend telemetry | Explicit process-local off; không kế thừa endpoint/preload làm bật export ngoài ý muốn | Explicit enable, private OTLP endpoint, service/role đúng; preload trước app imports |
| Metric-only work | Không timer/Admin Kafka samples/DB metric queries/export | Bounded cached snapshots và export; không ảnh hưởng business commit |
| Admin monitoring section | **Disabled**, không monitoring probes/query/polling | KPI thật + freshness + một nút mở Grafana dashboard chính |
| Business/status cơ bản | Giữ hoạt động và authority hiện hữu | Giữ như Development |

Một lần setup local Grafana credentials hiện có, không sửa `.env` mỗi lần. Windows `start-dev.bat` đã chuyển tiếp flags nên không cần launcher khác. Giữ `webRuntimeEnvironment` lọc backend NODE_OPTIONS/OTel; chỉ allowlist exact monitoring non-secret config keys cho Web khi cần. Standalone/API/worker entrypoint nào thiếu preload chỉ sửa sau current-source matrix; không broad-rewrite startup.

**Startup isolation:** start required business infra trước; optional telemetry startup có wait/timeout hữu hạn, failure không `process.exit` trước business spawn. Báo Observability Mode chưa sẵn sàng nhưng business tiếp tục; không báo healthy/demo ready giả. Grafana credential/config lỗi chỉ block telemetry lane. Không thêm business `depends_on` telemetry hoặc đưa collector vào business readiness. Giữ SDK queue512/export1s/flush3s bounds hiện hữu, redacted one-time diagnostics; telemetry có thể drop khi quá tải, business event/receipt thì không.

**Tắt/chuyển mode:** dùng graceful shutdown manager sở hữu process, không hot-toggle SDK; khởi động lại bằng lệnh tương ứng khi có cửa sổ an toàn. Tắt bốn telemetry containers bằng existing named-stop `pnpm docker:down:observability` không dừng business. Default clean start không bật stack; nếu còn stack từ phiên demo trước, stop riêng hoặc canonical full shutdown đã sửa, không âm thầm kill trên start. Mode off trong Admin phản ánh trusted launch intent; port unreachable khi intent on là Unavailable/Partial, không Disabled. Stack-only stop khi SDK on là fault case, chưa gọi đó là minimal-resource Development tới khi process restart off.

`stop-dev.bat` cần dùng process ownership/graceful drain, chỉ force khi owned process thực sự không drain và có bounded escalation; không kill listener theo port vô điều kiện. Full stop phải xử lý cả stack đã bật, giữ volumes/network/offsets, không `down -v`. Không điều khiển Docker/socket hoặc start/stop từ Admin UI. Không thay business worker/CPM/provider enablement để tiết kiệm telemetry overhead. Không dùng `--bootstrap` trong demo thường vì có migrations/warmup.

## 5. Admin System: section nhỏ, một entry point

Phối hợp [Admin Master Plan WP09](NEXEDU-ADMIN-DASHBOARD-AND-DEMO-DATA-MASTER-PLAN.md) đang triển khai: Admin owner giữ business status/lane availability, outbox/DLQ summary và owner recovery links; plan này thêm monitoring section. Không đổi navigation, không clone Grafana hoặc duplicate `/admin/dlq` commands. Working tree đang có nhiều concurrent source/schema edits; re-read final System/actions/types trước shared-file change, một implementer giữ shared files. Không sửa Admin Master Plan hay data cleanup trong task này.

```text
Hệ thống                                       [Làm mới]
Khả năng phục vụ / công việc cần xử lý          [Admin WP09]
Giám sát kỹ thuật
  Disabled                                     [khi intent off]
  Hoạt động | Gián đoạn | Chưa xác định          [khi intent on]
  Lượt truy cập/phút · Thời gian phản hồi 95% · Tỷ lệ lỗi
  Cập nhật lúc … / dữ liệu trễ …
  [Mở giám sát kỹ thuật]                        [duy nhất Grafana]
```

Khi **Disabled**, section không tự refresh, không gọi Prometheus/Grafana/Jaeger/Collector hay AI/owner metric snapshots và không đọc cache KPI cũ như current; không render missing metrics thành lỗi. Basic business/status actions vẫn chạy theo contract Admin riêng. Không ẩn các controls nghiệp vụ để che monitoring unavailable. Khi intent on nhưng stack down, giữ partial/unknown, KPI nullable/stale, không fallback probe vô hạn. Một request on mount/manual refresh, không thêm polling Admin; Grafana phụ trách live dashboard refresh30s.

**Contract implementation dự kiến:** `apps/web-client/src/app/actions/admin/technical-monitoring.ts::getAdminTechnicalMonitoringAction(): Promise<ApiResponse<AdminTechnicalMonitoringDto>>`, DTO ở existing `actions/admin/types.ts`; System page tại `src/app/(admin)/admin/(operations)/system/page.tsx`. Mọi invocation dùng `getServerAdminSession()` kiểm current ADMIN role trước dữ liệu/cache. Sau đó đọc trusted process-local monitoring intent: off trả Disabled ngay; intent thiếu trả Unknown, không suy từ port hoặc client query. Chốt một non-secret launch key `NEXEDU_MONITORING_MODE=development|observability`, launcher set và Web env helper allowlist key này; standalone thiếu key fail-safe Unknown/no probes. Không tạo fine-grained grant/endpoint/admin-service mới.

Chỉ khi on: fixed server-side Prometheus queries cho ba KPI và freshness/coverage; health probes tối thiểu cho monitoring status, không query mọi metric/owner mỗi lần refresh. Cache sanitized data15s sau per-call Admin verification, không cache auth. Mọi probe no-redirect, body stream cap64KiB, timeout1s/probe/overall2s sau Auth check, concurrency≤4, không retry. Reuse bounded helper nếu đủ contract, nếu không private function nhỏ trong action; không dùng `callApi` unbounded `response.text()` cho monitoring probes. Public health routes không thay Admin authorization. Basic owner status tiếp tục fixed Kong routes và owner auth hiện có, không bypass qua direct DB.

Link duy nhất tới fixed allowlisted Grafana `/d/nexedu-foundation/...`, giữ datasource/query URLs ở server config; không client-supplied URL/PromQL/host, không credentials trong URL/browser. Local default port3031 chỉ dùng cùng máy; không mở public internet. Anonymous access vẫn tắt, Grafana login một lần; không iframe/token relay. Collector health13133 chưa host-publish: dùng freshness/probe reachable thực tế, thiếu evidence không báo full stack healthy. Trace backend availability kiểm qua Jaeger datasource/Grafana path phù hợp, không buộc người dùng mở công cụ khác.

UI tuân `nexedu-ui-system`/`ui-layout`, semantic tokens và components sẵn có; desktop KPI cùng hàng, mobile xếp dọc, một primary link, keyboard/focus và safe Vietnamese errors. Không trả raw readiness body, infrastructure URLs, provider configuration, exception/SQL hoặc secrets ra Admin; technical diagnostics ở kênh có kiểm soát/redaction. Dashboard runtime health không là authorization/settlement authority.

## 6. Năm work packages cần thiết (chưa thực thi)

Không có WP audit mới độc lập: kiểm current revision/dirty paths, owner handoff và fixture scope là entry step của từng WP. Mỗi behavior change áp TDD RED→GREEN tại test hiện hữu; config/UI kiểm contract và runtime đúng boundary. Không tự commit. Dependency: **WP01 → WP02 → WP03 → WP05** và **WP01+WP02 → WP04 → WP05**; WP03/04 độc lập khi metric/mode contracts ổn định.

| WP / priority | Files và deliverable | Kiểm chứng cần thiết |
|---|---|---|
| **WP01 Startup/shutdown — P0** | `scripts/development/dev-services.mjs`, `scripts/lib/runtime-environment.mjs`, `stop-dev.bat`, package scripts khi cần; logger/Kafka telemetry gate. Explicit off/on + Web intent key, one-command demo, bounded optional startup, owned drain/stop. Compose chỉ chỉnh nếu có gap thực | Extend `tests/tooling/development-startup-safety.test.ts`, logger telemetry/Kafka tests: inherited env, disabled no metric timers/network, missing Grafana config không chặn business, role preload, ownership/drain, named-stop không mất volumes |
| **WP02 Essential instrumentation — P1** | Logger native CPU/RSS; common HTTP metrics/allowlists; Kafka group/topic/freshness và processing counters nếu thiếu; Learning/Payment outbox; AI owner projection qua existing CPM/jobs/permit sources; Collector allowlist | Producer→SDK→Collector→scrape→PromQL khớp type/unit/labels; zero/stale/duplicate/UNKNOWN regressions; no-provider actual samples; bounded snapshot failure không block business; canary redaction cả transform failure path |
| **WP03 Unified Grafana — P1** | Chỉ `foundation.json` là dashboard chính; retire `agent-background.json` và reconcile đúng NexEdu file provisioner một lần, sau đó restore deletion guard true; giữ datasources, không thêm dashboard/plugin/Kafka UI | Authenticated Grafana readback, đúng năm rows, collapse/filter/time/units/No data, không leftover placeholder và `disableDeletion: true` đã khôi phục; Explore Jaeger query và producer/consumer link trong Grafana; settings/UID ổn định sau restart |
| **WP04 Admin section — P1** | System page/actions/types + new action và focused test theo §5, handoff với Admin WP09; dùng mode key WP01 | Current-role authorization trước cache; Disabled/no intent không probe hoặc poll; on partial/timeout/oversize/redirect/SSRF; safe KPI/freshness + duy nhất link Grafana; desktop/mobile/keyboard states |
| **WP05 Runtime/demo acceptance — P1** | Reuse existing owner outbox/Kafka tests và E2E journeys; cập nhật runbook/evidence trong tài liệu này, không campaign/report/framework mới | Hai mode, actual HTTP/event telemetry và Explore, whole-stack + Collector outage continuity, matched overhead, exact fixture cleanup, independent review không unresolved P0/P1 của scope này |

WP02 record sites cần đọc trước edit: `packages/logger/src/telemetry.ts`, `packages/nestjs-common/src/{middleware/logging.middleware.ts,http/dependency-metrics.ts,observability/owner-outbox-metrics.ts}`, `packages/kafka-client/src/index.ts`; AI `src/admin/{admin-ai.controller,ai-usage-summary}.ts`, `learning-operator/jobs/{agent-job-outbox.service,background-job-worker.service,background-worker-permit.store}.ts`, task services và provider settlement callsites theo current module README. Snapshot AI chỉ đọc owner DB/Redis abstraction hiện hữu; không sửa schema/accounting. Không duplicate durable truth cho monitoring.

Giữ giới hạn privacy đã audit: Collector `error_mode: ignore` chưa chứng minh fail-closed nếu transform lỗi; WP02 verify pinned config rồi chọn drop-on-redaction-error nếu cần, business vẫn độc lập. Log rotation chỉ bổ sung per telemetry service nếu daemon/effective config chưa có bound10MB×3, không đổi machine-wide Docker setting. Không mở full fault matrix, HA/security certification hoặc optimization F6 backlog.

## 7. Demo runbook và runtime acceptance

**Chỉ chạy sau implementation authorization.** Dùng đúng checkout/project/Development targets, kiểm existing sessions/active jobs, không takeover historical runnable work. Có consent/ownership cho fixture, không provider LIVE, không external email/webhook/real money, không replay DLQ/UNKNOWN. Nếu chưa có safe non-financial async fixture, block đúng event lane và ghi rõ, không fake counters hoặc mở rộng quyền. Unit mocks hỗ trợ safety tests, không thay real telemetry/business evidence.

1. Clean Development bằng `pnpm dev:services --with-web`: business/status cơ bản hoạt động; monitoring section Disabled, không metric-only samplers/probes/export hay bốn telemetry containers do launcher bật.
2. Graceful chuyển phiên khi an toàn; **một lệnh** `pnpm dev:services --with-web --with-observability` khởi động NexEdu + bốn telemetry containers. Không edit config lặp lại, không `--bootstrap`. Trong Admin mở nút giám sát duy nhất; Grafana login bằng local credentials hiện có.
3. Tạo HTTP reads thật qua Web/Kong/owner: tối đa hai routes, concurrency1, 5 warmups +30 requests/route cách1s. Chọn route public catalog/roadmap và authorized owner read hiện hữu, freeze exact path ở đầu WP05; không chat/research/count-tokens/Generate. Trong cùng dashboard mở lần lượt Overview → Performance → Kafka → AI rows.
4. Tạo tối đa3 in-app non-financial events từ lifecycle fixture đúng owner đã xác minh không external delivery/provider; quan sát outbox/group/topic/processing thật. Mở trace từ tracing row vào **Grafana Explore**, query HTTP span và producer/linked consumer. Thiếu durable HTTP→outbox context ghi đúng gap, không fabricated span.
5. Kiểm lỗi giám sát: stop Collector rồi whole optional stack bằng named-services trong cửa sổ kiểm thử được phép; lặp read và safe owner write/event/readback để chứng minh continuity/no loss/duplicate. Khôi phục intended state. Không stop shared DB/Kafka/business process để tạo lỗi demo; service-error drill chỉ dùng owned isolated seam nếu có, nếu không ghi chưa verify. 4xx invalid input không là 5xx diagnosis proof.
6. Quay Development bằng graceful restart off: Admin Disabled/no monitoring queries, business/status cơ bản vẫn chạy. Không Docker controls/hot toggle trong UI, không xóa volumes/offsets/receipts/history. Cleanup chỉ exact disposable fixtures của run qua owner flow.

**Đo overhead gọn:** matched A Development off, B Observability on, C exporter unreachable; cùng host/source/worker/provider eligibility, không đổi SAFE_OFF giữa hai phía. Mỗi lượt idle60s và cùng bounded HTTP sample; đo actual CPU/RSS processes + telemetry container resources10s/lần, startup/drain, failures/timeouts và p95. Không double-count Docker VM/container/process, không lấy tổng memory caps làm actual usage. Ngưỡng demo đề xuất: 0 business failures/timeouts thêm do telemetry, 0 lost/duplicate effects, B p95≤120% A, bounded memory/queue/timers khi outage, telemetry shutdown≤3s; repeat một lần chỉ nếu host noise làm mẫu không so được, không infinite optimization. Đây không là frozen F6 benchmark/production SLO.

### Acceptance checklist

- [ ] Một dashboard chính với năm rows ở §3; một Grafana entry từ Admin, tracing trong Explore/Jaeger datasource, không required Kafka UI/Jaeger UI riêng hoặc dashboard rời.
- [ ] Default off không bật stack và không metric-only work; on một lệnh, không cấu hình lặp; optional telemetry startup/outage không gate business.
- [ ] Admin Disabled/no-intent branch thực sự không monitoring probes/queries/polling/cache KPI giả; basic business/status không bị tắt theo.
- [ ] Các panels đã chọn có real samples/provenance/freshness hoặc No data/Unknown đúng semantics; CPU/RSS/process, availability vs heartbeat, topic lag vs backlog, quota/UNKNOWN không bị diễn giải sai.
- [ ] Auth/SSRF/redaction/cardinality/owner isolation/CPM/idempotency/fencing giữ nguyên; không provider dispatch do workload/sampler hoặc historical UNKNOWN mutation.
- [ ] Real Grafana provisioning/Explore readback, mode parity/outage/bounded overhead và UI states đã verify trên existing Development boundaries; command/exit/tests/skips/target identity/fixture cleanup ghi rõ, không lấy build/unit PASS thay E2E.
- [ ] Independent source/runtime review không unresolved P0/P1 trong scope technical demo. Full G2/G3 qualification, production monitoring/HA/on-call, provider reliability LIVE và human usefulness không thuộc acceptance này.

Chạy checks hẹp từ manifests/configs hiện hữu, không root `pnpm test` nếu kéo theo DB/provider workload ngoài scope. Trước integration/E2E phải verify actual Development owner/test-process targets theo policy. Không tạo schema migration, framework đo tải hoặc telemetry dataset mới chỉ để demo.

## 8. Independent review và readiness

**Provenance:** Bản audit đầu có ba subagents model kế thừa (Luna không có trong allowlist), đã phản biện lifecycle, metrics và Admin security; các findings SOURCE/HISTORICAL ở §1–2 được giữ. Phương án bốn dashboard khi đó đã bị quyết định PO hiện tại thay thế, không còn backlog triển khai. Runtime snapshot chỉ là lịch sử audit đầu, không có fresh runtime verification trong lượt finalize.

**Final independent review:** Reviewer độc lập xác nhận plan đáp ứng unified UI, năm rows, Grafana Explore/Jaeger, Disabled/no-query, auth-before-cache/bounded probes, missing/stale/UNKNOWN và continuity/scope limits. Một P1: để `disableDeletion: false` lâu dài làm mất guard của shared provider. Tác giả đã sửa §3.1/WP03 thành migration một lần cho exact UID, mandatory restore `true` + verification, incomplete khi guard chưa được khôi phục. Không thêm service/tool/capability. Reviewer chỉ review tài liệu/config liên quan; không kiểm lại implementation metrics/Admin auth hoặc chạy test/runtime.

**Readiness: READY FOR IMPLEMENTATION AUTHORIZATION.** Thiết kế PO đã chốt; năm WPs đủ rõ cho phạm vi demo, finding P1 của independent review đã được xử lý trong plan. Entry gates kỹ thuật còn cần kiểm lúc bắt đầu: current Admin source/handoff, actual metric series/trace capability và safe async fixture. Chúng không authorize thêm provider calls, schema redesign hoặc full G2/G3. Chưa IMPLEMENTED/DEMO ACCEPTED, chưa có quyền chạy triển khai trong lượt này.

- [x] Cập nhật trực tiếp một plan: unified dashboard/rows, một-command mode, Admin Disabled/no-query, năm WPs và runtime acceptance gọn.
- [x] Independent review cuối, xử lý P1 provisioning safeguard; giữ giới hạn chưa kiểm implementation/runtime.
- [x] Document verification: links nội bộ hợp lệ, đúng năm WP rows, không WP00 cũ, fences cân bằng/không trailing whitespace; chỉ ghi file plan trong task này, concurrent source/config/data giữ nguyên.
- [ ] Implementation/runtime evidence — chưa chạy; cần authorization riêng.

## 9. Technical references

Nguồn đã tra ở audit đầu ngày06/12/2026; lượt finalize kiểm thêm official Grafana provisioning và Jaeger datasource docs dẫn tại §3. Không là fresh runtime evidence; giữ pinned versions và stack hiện có, không nâng dependency chỉ để theo latest docs.

- [Docker Compose profiles](https://docs.docker.com/compose/how-tos/profiles/): profile chọn optional services; bỏ cờ không tự stop container đã chạy.
- [OTel JS v3.1.1 exporter](https://github.com/open-telemetry/opentelemetry-js/blob/v3.1.1/experimental/packages/exporter-trace-otlp-http/README.md): bounded queue/export timeout, reuse current SDK.
- [Collector transform v0.165.0](https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/v0.165.0/processor/transformprocessor/README.md): error-mode failure-path cần privacy verification.
- [Prometheus histograms](https://prometheus.io/docs/practices/histograms/), [OTel sensitive data](https://opentelemetry.io/docs/security/handling-sensitive-data/): đúng aggregation và allowlist/redaction tại source/pipeline.
