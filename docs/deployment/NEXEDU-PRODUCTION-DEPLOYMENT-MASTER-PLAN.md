# NexEdu Production Deployment Master Plan

> **SSRC - CLOSED BY PO (11/12/2026).** Stop SSRC research, development, expansion and pending SSRC qualification/LIVE/demo work under the [PO decision](../../AGENT-POLICY.md#po-closure-and-branch-direction--2026-12-11). Earlier SSRC continuation or reopening proposals below are historical. Preserve scientific records, evidence/accounting and existing integrated NexEdu behavior. Continue NexEdu development on `binhdevk4`; sync back to `deploy` and deploy Production only when PO requests.

> **CURRENT — 10/12/2026: P0–P6 / G6 PASS — PUBLIC GO-LIVE.** PO explicitly approved P6 after §8.14. Web/API are public over HTTPS; temporary P4/P5 egress fences removed. Existing 4GB/no-monitor/SePay Test Mode/provider/consent/CPM/accounting controls retained. Final evidence §8.15; operations guide §9.

> **IMPLEMENTATION RESUMED — PO09/12/2026:** sự cố C đã xử lý; tiếp tục P1/P2 từ Ledger§8. Chỉ dùng nhánh `deploy` kế thừa `binhdevk4`, PO authorize commit/push nhánh này và Actions build/publish7 GHCR images. Không force-push hoặc push vào `binhdevk4`; P1–P6 tiếp tục cùng `deploy`. P3 stop writers/data cutover/migration, LIVE/money và public go-live vẫn cần xác nhận/quyền riêng.
> **Authorization lịch sử:** PO đã authorize P1/P2 ngày09/12/2026. P3 dừng local writers/cutover/apply migration phải PO xác nhận trước; commit/push, LIVE calls, giao dịch thật và public go-live vẫn cần quyền riêng. Evidence mới nhất ở execution ledger §8.
> Khi được giao implementation: dùng Superpowers executing-plans/subagent-driven-development, TDD cho sửa hành vi, review và verification-before-completion; Ponytail giữ thay đổi nhỏ nhất. Không tự commit/push.

**Goal:** chạy toàn bộ nghiệp vụ NexEdu trên VPS 4GB hiện hữu, kế thừa local đang hoạt động; Codex làm kỹ thuật, PO phối hợp dashboard khi cần.

**Authority:** [System Architecture §13](../architecture/NEXEDU-SYSTEM-ARCHITECTURE.md#13-target-deployment-architecture--technology-stack), [Cleanup Plan](NEXEDU-PRE-DEPLOYMENT-CLEANUP-MASTER-PLAN.md), [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md), [AGENT-POLICY](../../AGENT-POLICY.md). Quyết định PO mới thay yêu cầu giữ monitoring luôn bật, nghiên cứu RAM8GB và tạo cấu hình/credentials Production riêng ở bản plan trước. Domain/security/data invariants giữ nguyên.

## 1. Quyết định và evidence P0

- Giữ Lightsail `nexedu-production`, Singapore, IPv4 `${VPS_HOST}`, 2CPU/4GB/SSD80GB; domain `nexedu.click`, iNET + Cloudflare Free. Singapore thay tham chiếu us-east-1 cũ.
- Docker/Dokploy Compose, Traefik trước Web/Kong, sáu owners Auth/Catalog/Learning/Payment/AI/Platform, Kafka KRaft, Catalog PostgreSQL16 và đầy đủ jobs/workers hiện hữu. Năm Neon owners, hai External Upstash TLS, Cloudinary và integrations dùng nguyên tài nguyên/credentials local.
- **Khởi chạy không monitoring stack trước**; giữ business logs/audit, AI governance/accounting. Có thể bật full monitoring bằng cùng stack sau khi ứng dụng chạy được. Không cắt nghiệp vụ hoặc security controls.
- Build ngoài VPS, đích GitHub Actions → GHCR → Dokploy. Manual Run workflow/Deploy trên dashboard được chấp nhận, không cần tự động hóa mọi bước.
- Không nâng gói, bật billing, thêm resource/credentials/provider. Không dùng tổng memory caps làm blocker trước deployment. Chỉ đề xuất giải pháp khác nếu có evidence thiếu tài nguyên thật.

### 1.1 SSH và inventory đã kiểm chứng

Lúc **09/12/2026 10:37 UTC / 17:37 ICT**, SSH từ Codex bằng key `${VPS_SSH_KEY}`, user `${VPS_USER}`, host `${VPS_HOST}` thành công; giữ BatchMode và StrictHostKeyChecking. Không sửa key, credentials hoặc firewall. Timeout cũ là lịch sử; PO đã bật lại VPS, chưa có host logs chứng minh duy nhất nguyên nhân timeout là stopped.

| Surface | Evidence read-only |
|---|---|
| OS/CPU | Ubuntu24.04.5 LTS, kernel7.0.0-1014-aws, x86_64, `nproc=2` |
| RAM | `free -m`: total3832MiB, used473MiB, available3358MiB; swap0 |
| Disk | root77GB, used2.1GB, available75GB; NVMe80GB |
| State | uptime12 phút, load0.08/0.02/0.01, failed systemd units0, NTP synchronized; không reboot-required marker |
| Tools/quyền | Git/curl có; `sudo -n true` PASS |
| Docker/Dokploy | `docker` không trên PATH; `/var/lib/docker` và `/etc/dokploy` absent theo probes |
| Ports/firewall | SSH22 IPv4/IPv6, DNS loopback; không listener80/443/3000; UFW inactive. Lightsail firewall dashboard chưa đọc |
| Exit status | Inventory đầu exit1 vì phép test directory cuối trả absent; follow-up explicit probes exit0 xác nhận sudo/CPU/paths/NTP |

**Access P0: PASS.** Không còn yêu cầu PO sửa SSH/firewall vì timeout cũ. Đây chưa là application capacity/deployment PASS.

Local baseline: HEAD `a299283633f555999a2e9c39f7963ef57eb10bb8` có dirty changes hiện hữu; record candidate/diff trước build, không reset/stash/commit hộ. Lần audit trước `gh auth status` chưa login và DNS A trả ba IP `103.*`; recheck ở implementation, không coi snapshot cũ là hiện trạng vĩnh viễn.

### 1.2 Kế thừa, không làm lại

Cleanup §§2–5 đã ghi ENV loader, Dockerfile pnpm deploy/standalone, Kafka image alignment, hai Upstash tách endpoints, keepalive/payload guard, Kong512MiB/2 workers/cache64m và Development regression/runtime evidence. Giữ fixes này. Redis local trong Cleanup §3 là lịch sử, §5.5/source mới hơn thắng.

Gap còn thật: images/ingress/host chưa deploy; `kong.production.yml` chưa render nhưng **renderer đã có**; deploy script fail-closed do thiếu production migration entrypoint; schema release allowlist chưa theo đủ migrations. Không viết lại renderer/ENV loader hoặc mở cleanup campaign mới.

## 2. ENV hiện hữu và runtime modes

### 2.1 Kế thừa cấu hình, chỉ đổi deployment values

Đã kiểm privately presence/tên biến có giá trị, không in secrets:

| Nguồn | Cấu hình hiện hữu |
|---|---|
| `.env`, `apps/web-client/.env.local` | Shared internal/Kong secrets và Web config |
| `services/auth-service/.env` | DB/directURL, Redis, JWT/internal/OTP, Google clientID/secret/redirect |
| `services/catalog-service/.env` | Catalog DB/directURL, Redis cache, owner integrations |
| `services/learning-service/.env` | Learning DB/directURL, service auth |
| `services/payment-service/.env` | Payment DB/directURL, SePay token/account/secrets/test-mode config |
| `services/platform-service/.env` | Platform DB/directURL, CloudinaryURL/provider, Resend key/sender |
| `services/ai-service/.env` | AI DB/directURL, Redis, service keys, Groq/DeepSeek/transcription keys và provider routing/flags |

Không yêu cầu PO cung cấp lại các giá trị này. Presence không chứng minh credential valid; Codex kiểm runtime theo quyền khi implementation. Giữ nguyên account/model/profile/consent policy, không clone Neon/tạo Redis/rotate keys.

`.env.production` nếu Compose yêu cầu chỉ là **bản kết xuất runtime kế thừa** từ local, không là hệ thống config song song. Giữ owner-specific values và precedence; dùng `AUTH_ENV_FILE`, `COURSE_ENV_FILE`, `PAYMENT_ENV_FILE`, `LEARNING_ENV_FILE`, `PLATFORM_ENV_FILE`, `AI_ENV_FILE` hiện có. Compose shared interpolation lấy đúng Redis/JWT/internal values local; không để defaults ghi đè config đang hoạt động. Không gộp mọi secrets rồi cấp cho mọi container; dispatcher không nhận provider keys chỉ vì dùng chung AI env_file.

| Giá trị bắt buộc thích nghi | Trên VPS |
|---|---|
| `NODE_ENV` | `production`; không dùng development để né validator |
| `APP_ORIGIN`, `WEB_APP_URL`, `CORS_ORIGIN` | `https://nexedu.click` tại service dùng biến tương ứng |
| `PUBLIC_GATEWAY_URL`, Web `NEXT_PUBLIC_GATEWAY_URL` | `https://api.nexedu.click`; public Web URL phải đúng lúc build |
| Web server `GATEWAY_URL` | `http://kong:8000` |
| `GOOGLE_REDIRECT_URL` | `https://api.nexedu.click/auth/google/callback`; Auth exchange xong chuyển về Web `/auth/google/callback` |
| Internal hosts | Docker DNS auth3001/catalog3002/payment3003/platform3004/learning3006/ai3007 theo overlay; Kafka `kafka:29092`; Catalog `catalog-postgres:5432`, giữ DB name/user/password |
| `MEDIA_PUBLIC_BASE_URL` nếu dùng | `https://api.nexedu.click/media`; giữ `STORAGE_PROVIDER=cloudinary` thay fallback s3 của overlay |
| Cookie/paths/networks | HTTPS Secure, giữ host-only cookie nếu source flow đủ; không tự mở domain rộng. Bind paths/volumes trên VPS |
| Monitoring | Mode nhẹ `OTEL_SDK_DISABLED=true` cho APIs/workers; full=false và endpoint `http://otel-collector:4318` |

Sau approval, chuyển files qua SSH/SCP mã hóa vào thư mục chỉ operator đọc, mode600. Không in content, truyền secret qua command arguments/CI logs, commit Git hoặc bake images. Chỉ nhờ PO khi thiếu/hết quyền thật sự hoặc cần đăng ký URL mới.

**SePay — incompatibility thực tế cần xử lý:** local `SEPAY_WEBHOOK_MODE=test`; `packages/env-validator/src/index.ts:269–279` yêu cầu Live config trước bootstrap khi ngoài development, còn `services/payment-service/src/lib/sepay.ts` yêu cầu live/non-sandbox. `main.ts` có catch quanh loadSePayConfig nhưng không quanh startup env validator, nên không suy Payment sẽ start được với test mode. Codex kiểm live-compatible values hiện có trước; không đổi mode/account sang live mù, tắt validator, bỏ Payment hoặc lấy key mới mặc định. Nếu chỉ có sandbox config, báo chính xác field thiếu và PO chốt phương án trước full-stack startup; sửa hỗ trợ sandbox ở production runtime nếu PO chọn cần review/TDD riêng. Host/images/network vẫn chuẩn bị song song, không chờ dashboard này mới bắt đầu.

### 2.2 Hai modes hiện hữu: reuse semantics, không chạy development launcher trên VPS

| Mode | Source/command | Hành vi |
|---|---|---|
| Có monitoring | `pnpm dev` | Full infra + Collector/Prometheus/Jaeger/Grafana, SDK enabled mặc định |
| Không monitoring | `pnpm dev:ssrc` = `node scripts/development/dev-services.mjs --without-monitoring` | Compose chỉ start CatalogPG/Kafka/Kong, backend/Web/AI roles vẫn chạy; SDK disabled |
| Health local tương ứng | `node scripts/development/health-check.mjs --without-monitoring` | Bỏ Prometheus/Grafana probes, giữ Web/Kong/sáu APIs |

Evidence: `package.json`, `scripts/development/dev-services.mjs:103,161–165,203–218`, health-check và README mode descriptions. Đây là **Development modes**, launcher set NODE_ENV=development/target guards/host-port checks; không gọi nguyên `pnpm dev:ssrc` trên VPS.

Production adaptation nhỏ nhất trong existing Compose/deploy path: chọn services rõ ràng + map `OTEL_SDK_DISABLED`; không thêm config system hoặc launcher mới. Danh sách nhẹ từ overlay: `catalog-postgres kafka kong auth-service catalog-service course-enrollment-worker payment-service platform-service learning-service ai-service ai-dispatcher ai-worker web-client`. Đối chiếu delta jobs/transcription/embedded roles lúc implementation để không bỏ worker hoặc chạy trùng. Dokploy/Traefik control plane độc lập với selection này.

**Gap worker đã xác minh, phải sửa trong P1:** overlay đặt `COURSE_EMBEDDED_WORKERS=false` nhưng chưa có standalone transcription service. Thêm binding `course-transcription-worker` vào existing production overlay, tái dùng Catalog image/env và entrypoint có sẵn `node /app/dist/infrastructure/jobs/transcription.worker.js` (source `services/catalog-service/src/infrastructure/jobs/transcription.worker.ts` tự đặt standalone mode). Đưa service này vào **cả danh sách nhẹ và full**, startup/readiness/resource checks; không viết lại worker hoặc bật lại toàn bộ embedded Catalog jobs gây trùng enrollment consumer. Kiểm media/audio dependencies trong image theo existing transcription contract. Đây là gap production process binding, không phải cắt/thiết kế lại nghiệp vụ.

Base monitoring services hiện không có profiles. Vì vậy mode nhẹ không dùng `compose up -d` không chỉ định service. Full→nhẹ cần **stop đúng** `otel-collector prometheus jaeger grafana` đã chạy, giữ volumes; `up` danh sách nhẹ không tự stop chúng. Nhẹ→full thêm bốn services, bật SDK và Collector endpoint. Có thể map binary mode vào script hiện hữu, không tạo tầng config khác.

Monitoring off chỉ bỏ metrics/traces backend/dashboards. **Giữ JSON logs/redaction/rotation, business/payment audit, outbox/DLQ/idempotency, CPM admission/quota/permits, token/attempt accounting, UNKNOWN/reservations, consent/ownership/receipts/fences và auth controls.** `packages/logger/src/telemetry.ts` tôn trọng SDK disabled, không thay durable audit DB.

Admin System Monitoring hiện probe Grafana/Prometheus và label observability dù targets vắng. Codex cần sửa nhỏ để phản ánh mode không monitoring bằng trạng thái rõ ràng trong UI, không báo business outage hoặc giả metrics PASS; giữ authorization. Đây là runtime-mode adaptation, không redesign UI. Health script local không phù hợp private backend ports trên VPS: kiểm readyz trong container network và HTTPS qua Kong, không mở ports để tiện test.

### 2.3 Sizing thực dụng trên4GB

Khởi chạy mode nhẹ trước, quan sát `free`, `docker stats`, cgroup OOM/restart counters, disk và latency sau mỗi tầng/smoke. **Không benchmark campaign hoặc phép cộng caps trước deployment.** Gate thật: business services/roles ready, focused journeys chạy được, không OOM/restart loop/5xx do resource/disk exhaustion. Giữ Kong fix, bounded concurrency/pools hiện hữu, build ngoài host.

Nếu có failure thực tế: Codex tìm process/knob gây áp lực, sửa nhỏ/retest trong4GB. Không cắt nghiệp vụ/governance; chỉ trình giải pháp khác kèm số đo nếu vẫn không ổn, không tự nâng gói. Full monitoring là lựa chọn vận hành sau initial startup, không là gate nghiệm thu mode nhẹ.

## 3. PO–Codex: dashboard actions khi thật sự cần

Codex chịu trách nhiệm source/config/scripts, Docker/Dokploy/Traefik/Kong, migration, CI/CD, deploy, tests/browser/logs, root-cause→fix→retest và rollback trong scope đã duyệt. PO không sửa YAML, chạy Docker hoặc viết scripts. Không bắt PO đi qua mọi dashboard trước khi bắt đầu.

| Thời điểm | PO truy cập/chọn | Fields và values | Codex kiểm chứng/tiếp tục |
|---|---|---|---|
| **Đầu tiên** | Review plan trong chat | Approve implementation giữ4GB/mode nhẹ, reuse local ENV; local chỉ dừng writers ở cutover. Production data tests và LIVE scope theo quyền được duyệt | Bắt đầu P1/P2 song song; chưa tự gọi provider hoặc dừng local ngay |
| DNS song song build | [Cloudflare](https://dash.cloudflare.com/) → `nexedu.click` → DNS → Records | A `@`=`${VPS_HOST}`, A `api`=`${VPS_HOST}`, Proxy=DNS only, TTL=Auto. Review conflicting A/AAAA, giữ records mail. Chỉ nếu delegation thiếu: [iNET](https://inet.vn/) → domain → Nameservers, nhập đúng hai NS Cloudflare hiển thị | Codex kiểm authoritative NS/A/AAAA/CAA, propagation/TLS HTTP-01; không cần API token |
| AWS khi cần xem budget/state | [Lightsail](https://lightsail.aws.amazon.com/) → Singapore → `nexedu-production` → Networking; [Billing](https://console.aws.amazon.com/billing/) → Credits | Giữ Running/staticIP hiện hữu, HTTP/HTTPS như đã mở. Không đổi SSH/firewall khi không có lỗi. Chỉ xem credit balance/expiry/eligible services, không bật paid features | SSH/sudo đã đạt; Codex tự cài/config sau approval, không nhờ PO thao tác Linux |
| GitHub trước publish nếu access thiếu | [Repository](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform) → Settings → Actions → General; Actions tab | Giữ visibility; allow workflow repo. Workflow Codex chuẩn bị dùng contents:read/packages:write. PO login browser theo device flow do Codex mở hoặc bấm Run workflow tại ref Codex nêu | Codex build/publish bảy images/lấy digests. Remote workflow cần source đã lên GitHub; commit/push cần quyền riêng, nếu chưa có Codex chuẩn bị diff và nhờ PO tích hợp qua UI, không bỏ qua gate |
| Dokploy sau cài host | Browser `http://localhost:13000` qua SSH tunnel Codex mở tới host3000; xác nhận tunnel ở đúng máy PO | PO trực tiếp tạo/login admin, không gửi password chat; project=NexEdu, environment=production, Compose=nexedu; Web domain=`nexedu.click`, target `web-client:3000`; API domain=`api.nexedu.click`, target `kong:8000`, HTTPS | Codex cung cấp/config networks/labels/compose. Dokploy dùng host3000 nên bỏ Web host publish3000 hoặc đổi binding; Traefik vẫn target container3000. PO bấm Deploy khi Codex xác nhận data gates đủ |
| GHCR pull nếu cần auth | Dokploy → Registry/registry fields | Server=`ghcr.io`, image path/digest Codex lấy từ build; reuse existing auth. Chỉ khi private pull thiếu quyền thật Codex nêu đúng package/read permission rồi nhờ PO | Codex pull-check trên VPS; không mặc định tạo PAT hoặc webhook tokens |
| OAuth trước browser smoke | [Google Cloud](https://console.cloud.google.com/) → project đang dùng → Google Auth Platform → Clients → current Web client | Authorized redirect URI=`https://api.nexedu.click/auth/google/callback`; origin=`https://nexedu.click` nếu flow yêu cầu. Giữ local callbacks; Audience/domain chỉ sửa nếu Google yêu cầu | Codex kế thừa clientID/secret, đổi runtime URLs; kiểm state/PKCE/cookies/redirect về Web |
| Resend chỉ khi sender chưa dùng được | [Resend Domains](https://resend.com/domains) → current sender domain | Giữ current key/sender. Nếu cần `nexedu.click`, Add domain, rồi Cloudflare nhập name/type/value **đúng records Resend cấp**; Codex đưa bảng cụ thể khi dashboard trả, không bịa DKIM/SPF | Codex kiểm DNS/sender và một email test khi có quyền; không đòi key mới |
| SePay config incompatible | [SePay](https://my.sepay.vn/) → current account → Webhooks/Tích hợp Webhooks → NexEdu | URL=`https://api.nexedu.click/payment/api/sepay/webhook`, method POST, signed secret/account giữ hiện hữu nếu compatible; local đang test nên mode/API/account cần khớp source contract trước Payment bootstrap. Codex chỉ rõ missing fields sau private check | Codex kiểm startup validation, signature/timestamp/idempotency/receipt; không tự bật LIVE, đổi token hay chuyển khoản thật |
| Cloud DB/cache/media chỉ khi lỗi | [Neon](https://console.neon.tech/), [Upstash](https://console.upstash.com/), [Cloudinary](https://console.cloudinary.com/) → exact resource đang bind local | Không tạo resource/clone DB/đổi key; PO chỉ kiểm paused/quota/permissions theo error và resource identity Codex đưa privately | Codex tự map ENV/verify authorized connectivity; không hỏi lại connection strings. Redis Auth và cache+AI permits giữ noeviction, không FLUSH |
| AI khi thiếu quota/right/LIVE allowance | Dashboard provider hiện hành, ví dụ [Groq](https://console.groq.com/), [Google AI Studio](https://aistudio.google.com/), [DeepSeek](https://platform.deepseek.com/) hoặc existing gateway | Giữ account/model/keys/routes/profile; PO xem quota/terms khi cần, approve bounded LIVE smoke/serving scope riêng, không tăng billing | Codex chạy consent/CPM/worker/accounting theo quyền; reuse key không cấp quyền LIVE và không thử inference ở phase plan |
| Sau smoke | Review concrete summary trong chat | Approve public serving/effects còn cần quyền, release/cutover scope và accepted limitations | Codex mở traffic, theo dõi, tự fix/rollback trong scope; không lặp nhiều approval checkpoints |

NS/DKIM records, registry digest, resource IDs và secret-dependent fields phải lấy từ dashboard/artifact thật. Codex chuẩn bị bảng field/value đầy đủ ở thời điểm đó, PO chỉ nhập/bấm, không tự thiết kế kỹ thuật. Google AI Studio nếu dùng persistent session vẫn đọc `C:/Users/iambi/.codex/browser/GOOGLE-AI-STUDIO.md`, PO tự login, không export auth.

## 4. Execution P0–P6 theo critical path

**P0 access DONE → P1 artifacts và P2 host/DNS song song → P3 exclusive data handover → P4 startup nhẹ → P5 focused smoke/rollback check → P6 serving.** Không chờ full monitoring hoặc automated CD/webhook hoàn chỉnh mới chạy được.

### P0 — Xác minh đầu vào

- [x] SSH/read-only inventory/sudo/ports/RAM/disk, không sửa key/firewall.
- [x] Private ENV presence inventory và đối chiếu monitoring modes/SePay mismatch từ source.
- [ ] Khi approve: record candidate ref + dirty diff/config delta, current writers/process inventory. Không reset/stash/commit hộ thay đổi có sẵn.

**G0:** access PASS; implementation approval là điều kiện mutation, không hỏi lại RAM/credentials/SLO campaign.

### P1 — Images/config kế thừa (song song P2)

- [x] Reuse Dockerfile/overlay/loader; thêm mode selection vào existing deploy path, map SDK disabled và Admin monitoring state theo §2.2. Giữ jobs/transcription/embedded roles hiện hành.
- [x] Bind `course-transcription-worker` theo §2.2, dùng existing Catalog entrypoint/image; entrypoints/audio tooling đã smoke; runtime readiness và approved transcription journey thuộc P4/P5 trước claim Creator transcription ready, không gọi LIVE khi chưa có quyền.
- [x] Kết xuất ENV runtime từ local, chỉ đổi bảng §2.1; role-specific secrets, AI dispatcher không có provider keys. Validate required fields privately, gồm Payment mode compatibility.
- [x] Reuse `node scripts/operations/render-kong-config.mjs production` rồi `production --check`; source Kong JWT/internal/identity contract giữ nguyên. Validate merged Compose, không dump secret output.
- [x] Build Linux amd64 Web+sáu services ngoài VPS; smoke native dependencies/Prisma/generated paths; publish GHCR immutable commit tag/resolved digests. AI roles cùng image; enrollment worker dùng Catalog image. Minimal manual workflow/Deploy đủ cho lần đầu.
- [x] Reconcile schema release migrations/allowlist, reuse `scripts/operations/package-schema-release.mjs` và package/verify commands. Runtime Dockerfile loại Prisma assets nên migration dùng schema release artifact/tooling riêng, không thêm secrets vào image. Artifact đã verify trên VPS; owner ledger/grants còn thiếu ở Catalog/AI xử lý trong P3. Không pending thì không apply lại.
- [x] Thay blocker `scripts/operations/deploy-lightsail.sh` bằng sequence an toàn tối thiểu sau khi production migration target path đã rõ; không bypass Development guard để chạy Production. TDD cho script/behavior mới, reuse regression/tooling tests; không lặp cleanup đã đạt.

**G1 P1/P2 preparation PASS (evidence §8.5), final Backend CI PASS; G3 vẫn bắt buộc trước writers. G1 trước start app:** images pull được, env/config/Kong hợp lệ, schema artifact sẵn, Payment config compatible; không cần full automated CD.

### P2 — Host/ingress (song song P1 và PO DNS/OAuth)

- [x] **Codex đầu tiên khi approve:** chốt working-tree/config delta, recheck SSH target, cài Docker/Compose/Dokploy pinned release nếu vẫn thiếu. Review installer, không sửa key/firewall hoặc nâng system packages không cần thiết.
- [x] Một Compose project ổn định/private app-data networks, explicit edge chỉ Web/Kong; admin qua SSH tunnel. Resolve host3000 Dokploy/Web conflict; Traefik target container ports. Data/admin ports không public kể cả Docker bypass UFW.
- [x] Secrets directory/permissions, volumes/paths/ACME state; chưa nối active app writers trước G3. PO DNS, Codex kiểm NS/cert challenge/TLS; route chưa có backend trước P4 ghi đúng trạng thái.
- [x] Registry login/pull và existing Codex Compose prepare path sẵn; Dokploy control plane/UI qua SSH tunnel. Chưa tạo/start NexEdu app từ UI hoặc vận hành stack thứ hai; không cần webhook token.

**G2:** host foundation/management private/SSH còn hoạt động; DNS/TLS đạt trước HTTPS go-live. Không start data writers để thử ingress.

### P3 — Backup và chuyển một nơi chạy

- [ ] Giữ4 Neon owner URLs,2 Redis endpoints và Cloudinary hiện hữu; verify owner/role identities privately. Catalog và AI hiện cùng PostgreSQL local nhưng database/role riêng, đều cần chuyển host, giữ database/user/password/IDs và cross-owner references.
- [ ] Inventory media references/Cloudinary assets; local uploads còn dùng phải backup/mount persistent; không để overlay fallback s3 hoặc container-local storage làm mất assets khi recreate.
- [ ] Sau khi host/images sẵn mới chốt cutover với PO. Codex dừng admissions/worker/writers local qua lifecycle hiện có, drain bounded, record outbox/offsets/pending tasks. Không chạy local/VPS đồng thời trên shared DB/Redis/providers; không reset permits/UNKNOWN/reservations.
- [ ] Consistent Catalog và AI pg_dump+grants/checksum, giữ source original/off-host copy trước migration/cutover. Bảo vệ Neon history/receipts/accounting, không restore cloud DB nếu vẫn dùng target cũ. Kafka preserve quiesced volume/clusterID/offsets hoặc chứng minh reconciled handover nếu broker mới; không bắt đầu queue trống cho nhanh, không copy live logs/PG directory mù.
- [ ] Restore Catalog và AI lên VPS và kiểm IDs/counts/owner invariants/media references. Lần restore cutover là evidence thật, không bắt dựng thêm rehearsal stack. Nếu pending migration: apply verified schema release một owner/lần, grants đúng role; không reset/down-migrate/reseed. Nếu không pending chỉ verify.

**G3 trước active writers:** backup/checksums/restore readback đạt, bindings/queue đúng, local writers đã dừng/fence, schema/grants đủ. Không yêu cầu paid snapshot/DR campaign để bắt đầu nhưng không bỏ data protection.

### P4 — Start nhẹ, đo thực tế

- [ ] Start CatalogPG/Kafka, chờ DB/broker metadata ready (không chỉ TCP), rồi APIs/dependency readiness, background jobs/enrollment/AI dispatcher-worker và Web/Kong.
- [ ] Kiểm embeddedWorkersEnabled Payment/Learning, Platform notification/email và existing transcription roles; role=api không đồng nghĩa không có effects. Không thêm worker trùng embedded consumer.
- [ ] Chặn dispatch/effects **chưa có quyền Production** bằng guards hiện hữu trong bootstrap; dispatcher dispatch=false vẫn có thể publish jobs. Không đổi provider configuration ENABLED hoặc tắt Development ngoài approved cutover. Mở authorized lanes trước serving acceptance, không để capability disabled im lặng.
- [ ] SDK disabled, không start bốn monitoring services; JSON logs và private readiness + HTTPS/browser. `free`/stats/OOM/restarts/disk sau từng tầng; root-cause→fix→retest trên4GB.

**G4:** đầy đủ business APIs/roles ready, không duplicate writers/unintended effects, không OOM/restart loop; monitoring absent không fail gate.

### P5 — Focused smoke và rollback check

- [x] HTTPS browser home/catalog, login/logout/Google cookies, Student/Creator/Admin permissions, learning data/progress, media, creator workspace. Scoped fixture writes theo approval; synthetic evidence không chứng minh human usefulness.
- [x] JWT/ownership/internal route/spoofed headers checks, Kong ingress và service auth, no secret/error disclosure. Code regressions kiểm trên đúng Development boundary trước release; Production smoke trong scope được duyệt.
- [x] Một scoped event journey: outbox→Kafka→consumer→persisted readback, worker health/no duplicate effects; reuse historical fault tests khi không đổi boundary.
- [x] Integration smoke OAuth/media/email/SePay/AI theo quyền riêng. Không tự chuyển khoản hoặc gọi provider; AI consent→CPM→worker→result/reload/SSE và usage ledger cần bounded LIVE approval. Chưa có quyền ghi NOT VERIFIED, không giả PASS/full serving.
- [x] Giữ current + compatible previous digests/config, kiểm rollback command/image availability. Deploy đầu chưa có previous VPS image: recovery là source data còn nguyên + exclusive handback local sau reconciliation, không bịa previous release. Restart/persistence checks phù hợp scope; full chaos/load/DR campaign để sau.

**G5 trước public serving:** focused functionality/security/data integrity PASS, không resource failure thật, critical integration evidence/authority đủ. Payment incompatibility hoặc thiếu AI serving rights phải giải quyết trước claim toàn bộ NexEdu ready; không tự cắt tính năng để đóng gate.

### P6 — Mở phục vụ rồi tối ưu

- [x] PO review concrete smoke/release summary và approve serving/effects còn cần quyền; Codex mở traffic, theo dõi/fix/rollback trong scope, không hỏi sau mỗi command/lỗi.
- [x] Record digests, changed ENV names (không values), checksums/bindings/pending UNKNOWN/rollback; log rotation, resource/restart/disk/cert checks. Không hứa Grafana alerts khi không chạy stack.
- [ ] OPTIONAL / DEFERRED theo PO — Full monitoring khi cần: start4 services, enable SDK/endpoint, kiểm metrics/traces; có thể quay về mode nhẹ không đổi audit/governance. Giữ retention, Jaeger ephemeral traces không là durable audit store.

**G6:** public DNS/TLS/readiness/browser serving PASS đúng mode, không competing local writers, PO acceptance recorded. Chat session không là on-call daemon24/7; automated checks thực tế cần cấu hình trên host, PO báo lỗi để Codex tiếp tục xử lý.

## 5. Phân loại bắt buộc và backlog

| Mốc | Bắt buộc | Đưa sau mốc này |
|---|---|---|
| Bắt đầu chuẩn bị deployment | PO implementation approval; access đã PASS; reuse ENV/4GB/mode nhẹ | Toàn bộ dashboards, upgrade research, sizing campaign, automatic CD |
| Start business stack | Images/env/network/Kong; Payment compatible; backup/restore Catalog/queue handover; exclusive writers; schema/grants | Full monitoring, new resources/keys, rehearsal stack |
| Public go-live | DNS/TLS, focused smoke/auth/integrity, critical integrations có quyền/evidence, không resource failure thật, rollback/data recovery path | Formal SLA/p95, full chaos/DR exercise, paid snapshots/alert integration |
| Post-deployment backlog | Monitoring theo nhu cầu, deeper performance/load profiling, scheduled backup/restore drills/alerts, auto-CD/webhook, hardening không bắt buộc | Không được trì hoãn auth/secret validation, signature/idempotency, audit/governance, known critical security fixes hoặc data backup dưới nhãn hardening |

## 6. Failure handling và rollback

- App/config failure: logs redacted, freeze affected admissions/jobs, restore previous compatible image/config nếu có; readiness/authenticated readback rồi mở lại. Không đổi DNS cho routine rollback.
- Resource failure thật: cgroup/OOM/stats tìm process/knob, sửa nhỏ/retest4GB; không upgrade/cắt nghiệp vụ tự động. Monitoring off không đồng nghĩa audit off.
- Migration/data failure: giữ write freeze/source backup, không reset/down-migrate/restore đè live data mù; image rollback phải schema-compatible. Recovery reconcile new writes và actual RPO.
- Queue/provider uncertainty: preserve outbox/offsets/attempts/UNKNOWN/reservations/receipts/fences; không FLUSH/seek-earliest/blanket replay/refund-replace operation bất định.
- Quay về local: stop/fence VPS writers/consumers trước, reconcile Catalog/new writes/queue/shared Neon/Redis rồi handback độc quyền. Source data nguyên không cho phép bỏ writes mới trên VPS.
- Không `docker compose down -v`, prune volumes, broad delete/reseed hoặc đổi credentials để chữa lỗi. Security/data corruption/duplicate effects dừng lane bị ảnh hưởng, giữ lane độc lập an toàn.

## 7. Bước tiếp theo và evidence boundary

**PO đầu tiên:** approve implementation theo plan này; dashboard đầu tiên có thể làm song song là Cloudflare DNS với records ở §3. Không cần cung cấp lại credentials hoặc xử lý SSH cũ.

**Codex đầu tiên khi authorize:** chốt current candidate/config delta và triển khai P2 Docker/Compose/Dokploy trên VPS đã inventory, song song P1 artifacts/ENV kế thừa. Đến P3 mới dừng local writers/chuyển data. Nếu GitHub publish thiếu quyền, báo đúng action cần PO, không dừng toàn bộ host preparation.

Nghiên cứu nền tảng đã thực hiện ở lượt trước, không làm lại/không nâng versions theo latest: [Dokploy](https://docs.dokploy.com/docs/core/installation), [Compose](https://docs.dokploy.com/docs/core/docker-compose), [Docker merge](https://docs.docker.com/reference/compose-file/merge/), [Docker firewall](https://docs.docker.com/engine/network/packet-filtering-firewalls/), [GHCR](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images), [Neon pooling](https://neon.com/docs/connect/connection-pooling), [Upstash eviction](https://upstash.com/docs/redis/features/eviction). Account/credit/quota thực tế quyết định, không bật paid features từ plan.

**Verification:** SSH read-only inventory PASS; local ENV chỉ kiểm privately presence/names và nonsecret modes/URLs. Không DB/provider test, install, chuyển secrets, render ENV/Kong, build/runtime tests, migration/restore/deploy hoặc LIVE calls. Chỉ sửa tài liệu này; chưa claim Production readiness.

Independent static review bằng GPT-6 Luna High đã đối chiếu hai modes và phản biện bản final; gap standalone transcription binding được bổ sung ở §2.2/P1. Review tài liệu không thay runtime verification.

## 8. Execution ledger — P1/P2 ngày09/12/2026

**Baseline thực thi:** HEAD `4c5057e608d0f65a7f1ae868d5149f9d9c85975a`, working tree sạch lúc bắt đầu (khác snapshot planning cũ). Không commit/push bởi Codex. P1/P2 làm song song theo yêu cầu PO; chưa P3.

| Phase/gate | Actual progress/evidence | Trạng thái |
|---|---|---|
| P0 | Recheck SSH/sudo/host; RAM available3357MiB, disk74GB trước cài; access giữ nguyên | PASS |
| P1 runtime | Production-only monitoring profiles, SDK off + Web mode binding, standalone Catalog transcription worker, Catalog image ffmpeg/ffprobe, seven image overrides, private Dokploy edge/Traefik labels; Development full mode không đổi | Implemented, focused tests PASS |
| P1 config | `.env.production` +6 owner files kế thừa local, dispatcher ENV đã lọc provider keys; DIRECT_URL_AI của dispatcher alias runtime credential để thỏa validator mà không cấp migrator credential. Kong renderer production/check PASS; Compose config quiet PASS cả local và VPS | PASS configuration-only |
| P1 schema | Explicit29 forward migrations; package + verify PASS. Artifact `nexedu-schema-v1-5cb110f7420a05850880e869b68ae0b0e23d47d2a25de4542c9a75a976c2b386`; giữ baseline/grants/manifest hashes. Migration entrypoint explicit P3/owner/expected-target, Prisma rồi verified runtime ACL qua psql | Source/tests prepared; chưa DB execution |
| P1 deployment command | Default prepare chỉ render/config/pull; start cần `P3_CUTOVER_APPROVED=true`, không tự migration. Off-mode stop monitoring theo exact Compose ownership labels, không cần đọc missing Grafana credential file | Focused tests PASS |
| P1 images | Auth/Catalog build thành công ngoài VPS; offline image smoke syntax Auth và Catalog transcription/ffmpeg/ffprobe PASS, network none. Learning compile xong nhưng build failed ở runtime COPY với Docker Desktop RPC EOF/WSL VHDX error | PARTIAL; chưa7/7 |
| P1 CI/GHCR | Manual workflow7 images + schema artifact, GITHUB_TOKEN, immutable SHA tags/digests; Web URL fallback api.nexedu.click. Chưa push/publish/remote workflow vì quyền GitHub/commit-push riêng | PREPARED / PENDING |
| P1 SePay | Giữ existing test-mode sandbox: sửa validation tách explicit payment mode khỏi NODE_ENV; sandbox HTTPS host/account/confirmation/test-secret guards giữ nguyên, Development không cho LIVE và prod LIVE giữ guards | Unit/typechecks PASS, chưa provider calls |
| P2 install | Docker28.5.0, Compose5.8.1, Dokployv0.31.8, Traefikv3.8.0; Dokploy + control-plane PostgreSQL1/1, HTTP ingress default404; chưa application containers | PASS foundation |
| P2 management | Installer pinned SHA256 `7dcd32bd869f970a610f1562d244ea59bc478072963eaa52772c66c4bf55fc04`; upstream kept, reviewed copy bỏ public3000 publish. SSH tunnel localhost13000 tới Dokploy task private gateway; HTTP200, PO xác nhận tạo/login admin | PASS; task IP có thể đổi khi recreate, tunnel cần refresh |
| P2 tools | Nodev24.24.0 tarball checksum verified, pnpm8.15.0 theo workspace, Prisma6.19.3 và psql16 client có sẵn để vận hành scripts sau này; không execute migration | PASS tooling |
| P2 files | Runtime ENV/Kong transferred SSH tới `/opt/nexedu`, directories700/files600; deployment scripts/Compose/schema artifact transferred; remote renderer --check, Compose config --quiet và Prisma version PASS | PASS; không app start |
| P2 DNS/TLS | PO lưu2 A records và gửi screenshot. Authoritative trace vẫn `catba.vclouddns.com`/`haiphong.vclouddns.com`; screenshot Cloudflare pending và3 root A cũ103.* cùng tồn tại | PENDING delegation/cleanup; chưa certificate/app HTTPS acceptance |
| P3–P6 | Không dừng local writers, không restore/cutover, không migrate/grant DB, không LIVE/provider/money/go-live | NOT STARTED |

**Kiểm thử:** deployment+runtime contracts17/17 PASS; schema runner/ACL17/17 PASS theo subagent (stub-only, không DB); Admin monitoring5/5 + TypeScript PASS; SePay config/webhook28/28, env-validator19/19 + TypeScript PASS. Full `pnpm test:architecture` lần đầu240/243,3 failures:2 launcher regressions và1 Windows Auth process-capture race. Root-cause independent review xác nhận launcher mất Docker-AI reuse/--without-ai trong rewrite cũ; đã restore, mocked launcher10/10 PASS. Auth isolated2/2 PASS; full retest còn1 source-string bounded-concurrency assertion đang điều chỉnh theo filtered host-service list. Không tuyên bố broad suite PASS trước kết quả cuối.

**Rulings:** reuse local credentials là yêu cầu PO explicit, không rotate/tạo credentials mới theo generic review recommendation. Giữ shared target và exclusive-writer cutover gate. Dokploy tự tạo internal metadata secrets lúc installation mới không thay bất kỳ business/provider credentials hiện hữu. Prisma migration success một mình chưa đủ: runtime ACL step đã được bổ sung theo independent review, failures propagate, password chỉ trong temp pgpass600 và cleanup.

**Blocker build ngoài VPS:** Docker Desktop local WSL stopped/RPC error khi build Learning; ổ C còn khoảng8–34MB theo probes (Docker data VHDX khoảng36.6GB). Không có evidence VPS thiếu RAM. Không xóa/reset Docker data, không prune volumes/images hoặc đổi máy build sang VPS4GB; đang kiểm recovery hiện hữu và phần build cache có thể xử lý an toàn. Auth/Catalog image PASS không là GHCR final-release PASS.

**PO checkpoints đang cần:** Cloudflare Overview cung cấp2 assigned nameservers rồi cập nhật iNET và bỏ đúng3 root A103.*; GitHub commit/push/publish cần quyền tương ứng sau concrete changes/review. Dokploy account checkpoint đã hoàn tất; chưa bấm Deploy NexEdu. Trên host xuất hiện một hello-world sample sau thao tác UI; Codex giữ nguyên, không suy đó là NexEdu runtime.

**Safety evidence:** đến checkpoint này không application process nào được Codex start trên VPS, không DB migration/ACL/cutover/LIVE calls. No-monitor mode giữ business audit/CPM/governance. Các checklist P1/P2 chưa được đánh dấu toàn bộ hoàn tất vì images/GHCR/DNS/TLS còn pending.

### 8.1 Final technical checkpoint trước GitHub publication permission

- Full `pnpm test:architecture` retest cuối: **24 files /249 tests PASS**. Hai launcher regressions đã sửa bằng existing behavior (same-checkout Docker AI reuse và --without-ai); source-string bounded-concurrency assertion được bảo toàn với filtered launch list. Auth process fixture isolated2/2 và broad retest PASS; không bỏ/skip assertions để lấy PASS. Task-specific test temp dùng ổ F do C gần đầy, không đổi system-wide TEMP.
- Schema migration suite **18/18 PASS** sau sửa review: TLS preflight trước bất kỳ child process, weak modes bị từ chối; absent sslmode được normalize require cho Prisma. Verified ACL chạy sau Prisma, failure propagate; migration credentials qua temp pgpass600 được cleanup, child env allowlisted. Đây là stub/unit evidence, không là migration/ACL runtime PASS.
- SePay inherited `.env.production` đã qua **pure startup validator** với NODE_ENVproduction + existing confirmed Test Mode, không network. Prod sandbox giữ exact host/account/confirmation/test-secret; Live guards và webhook signatures giữ nguyên. Không cần PO gửi keys mới để sửa runtime compatibility này.
- Admin off mode dùng `mode=disabled`, không gán nhầm Development; kiểm role trước shortcut/cache, không probe absent monitoring targets. Action5/5 và Web typecheck PASS. Deployment contracts + command tests17/17 PASS; broad suite đã bao phủ chúng.
- Remote syntax/renderer/Compose config validation PASS sau transfer final scripts. Không start business services. PO Dokploy login đã xác nhận; UI chỉ qua SSH tunnel, không public3000.
- P3 **migration prerequisites mới phát hiện từ static ENV**, chưa query DB: cả6 runtime/direct URL pairs cùng username, nên distinct-role ACL guard fail-closed nếu gọi runner; Catalog PostgreSQL hiện chưa có TLS migration setup. Không tạo role/credentials hoặc hạ guard để vượt. Khi PO authorize P3 cần kiểm trạng thái schema thật/pending migrations và giải quyết đúng phần cần áp dụng; không suy mọi DB phải migrate lại hoặc tự redesign database trước P1/P2.
- DNS authoritative đang ở VCloudDNS; screenshot Cloudflare pending, PO đã được hướng dẫn bỏ3 root A103.* và cung cấp2 assigned Cloudflare NS để cập nhật iNET. Chưa yêu cầu cấp cert khi delegation chưa đúng.
- Docker Desktop local recovery bằng supported start/restart đã thử nhưng backend/WSL không phục hồi; không force-kill toàn WSL, reset VHDX, prune volumes/images hay xóa personal files. C chỉ còn vài chục MB, Docker data VHDX~36.6GB; local Docker-dependent runtime chưa thể xác minh phục hồi. Hướng tiếp tục build đúng kiến trúc là GH Actions, cần quyền GitHub publication; không đem build sang VPS4GB để né lỗi.
- Candidate source review accepted theo phạm vi đã kiểm; secret-value scan của diff/new source PASS với41 existing secret values, actual runtime files vẫn Git-ignored. **Chưa commit/push/publish GHCR**, chưa GitHub authentication mới. Workflow manual sẽ dùng GITHUB_TOKEN, emit7 lowercased digest references/artifacts, không cần thêm provider/API credentials.

**Quyền đang chờ:** commit source/config/tests/docs P1/P2 lên nhánh riêng `deployment/nexedu-production-p1-p2`, push origin và cho chạy manual image-release workflow để build/publish7 GHCR images. Đây không bao gồm app start/cutover/P3, LIVE hoặc public go-live. Nếu PO chọn tự tích hợp source qua GitHub UI, Codex cung cấp diff/artifacts và tiếp tục verify sau khi workflow có thể chạy.

### 8.2 PO pause và xử lý ổ C —09/12/2026

PO yêu cầu dừng deployment, fix ổ C rồi báo cáo tài liệu trước khi làm phần khác. Không có approval commit/push/GHCR; không tiếp tục VPS/deployment.

- Root cause observed: ổ C chỉ còn vài chục MB, Docker Desktop WSL/VHDX bị lỗi trong build; không là evidence thiếu RAM VPS.
- Dọn bằng package-manager commands: npm cache clean và pnpm prune cache cũ trên C; giữ pnpm store active trên F. C thu hồi khoảng1GB ban đầu.
- Khôi phục Docker Desktop sau khi xác minh WSL VM đã stopped và chỉ dừng đúng hung Docker binaries thuộc `C:/Program Files/Docker/Docker/`. Docker28.4.0 hoạt động lại; không reset/unregister distribution hoặc xóa VHDX.
- Docker reports build cache19.49GB. Dọn6.614GB old cache và12.69GB reclaimable build cache tiếp theo bằng buildx, không system/image/volume prune. Images IDs và volume names trước/sau giống nhau (14 images,68 volumes); không chạy business tests hoặc provider calls.
- `fstrim` Docker data filesystem đã chạy; non-sparse VHDX không trả space về C ngay, nên cần compact offline. Docker đã dừng; exclusive-open check đúng `C:/Users/iambi/AppData/Local/Docker/wsl/disk/docker_data.vhdx` PASS trước compact.
- PO cho thực hiện bước UAC; elevated DiskPart launched lúc21:43 ICT với script chỉ `select vdisk` exact path, `compact vdisk`, `exit`. Không format/clean/delete. Source VHDX trước compact36,596,350,976 bytes. Log/status ở `.superpowers/disk-cleanup/compact-result.log` / `compact-status.json` (local ignored).
- Checkpoint đang chờ: DiskPart tới98%, chưa có completion/status; ổ C khoảng1.05GiB trống. Chưa claim đã fix hoàn toàn, chưa start Docker trong lúc compact; sau completion phải verify daemon/images/volumes và actual free C rồi mới đóng mục này. Deployment vẫn PAUSED kể cả disk fix xong, chờ PO yêu cầu tiếp tục.
- Sau hơn18 phút ở98% với rất ít disk I/O và không giảm kích thước VHDX, theo yêu cầu PO xử lý tiếp, đã gửi Ctrl+C tới console riêng của đúng DiskPart13568/parent18372 (identity verified), không TerminateProcess/force reboot. DiskPart và parent đã thoát nhưng exclusive-open check VHDX vẫn locked sau10 giây; không mount/start Docker hoặc retry compact. C còn khoảng1.2GiB; chưa có compact success. Bước operator tiếp theo: lưu công việc, Windows Restart thông thường để giải phóng residual lock, rồi Codex kiểm Docker/data trước khi chọn recovery tiếp. Không coi process exit là data-integrity PASS; chưa verify post-cancel images/volumes vì VHDX còn khóa.
- **Post-restart verification09/12/2026 22:07 ICT:** Windows boot22:04, không còn DiskPart, Docker VHDX exclusive-open PASS; size vẫn36,596,350,976 bytes nên compact chưa thu hồi host space. C free1.71GiB. Khởi động lại Docker Desktop bằng supported CLI thành công, engine28.4.0; đối chiếu toàn bộ14 image IDs và68 volume names trước/sau khớp, Catalog PostgreSQL container tự restart và healthy. Không đọc/sửa business records hoặc start AI/provider runtime. Đây là engine/inventory/health evidence, không chứng minh row-level DB integrity hoặc full NexEdu readiness.
- Không retry compact sau lần kẹt. Read-only cache scan thấy khoảng0.8GiB Chrome/Edge cache có thể tái tạo; automatic tool policy chặn lệnh targeted recursive cache deletion dù path guards đã chuẩn bị, nên chưa xóa browser cache và không thử bypass. Không sửa cookies/history/passwords, personal files hoặc Docker volumes. Disk emergency/daemon failure đã phục hồi nhưng free C vẫn thấp, **không tiếp tục local Docker builds**. Có thể dọn thêm qua Windows Settings → System → Storage → Temporary files, chỉ chọn cache/temp đã review, không chọn Downloads; hoặc PO quyết định phân bổ storage sau. Deployment tiếp tục PAUSED.
- **PO explicit approval chuyển pagefile sang E,09/12/2026:** read-only phát hiện Windows automatic pagefile=false, existing C initial12000MB/max24000MB (~11.72GiB), E free13.85GiB fixed NTFS. PO đồng ý chuyển phần lớn sang E, UAC/restart và chấp nhận giới hạn crash-dump. Cấu hình dự kiến C initial2048/max12000MB, E initial9952/max12000MB: tổng initial12000/max24000MB giữ nguyên; dự kiến thu hồi9952MiB (~9.72GiB) trên C sau restart, E dùng thêm tương ứng. Không tắt pagefile hoặc giảm total commit allowance đã cấu hình.
- CIM tạo E entry thành công nhưng từ chối giảm C active setting (Value out of range); C active vẫn12000MB, chưa có file bị xóa. Sau đó ghi **deferred next-boot** registry `PagingFiles` bằng elevated PowerShell, đọc lại exact two entries PASS22:19ICT. Backup cấu hình tại `.superpowers/disk-cleanup/pagefile-before.json` và `pagefile-registry-before.json`; status `CONFIGURED_RESTART_REQUIRED`. Không tự restart máy, không chỉnh crash-dump settings hoặc Docker storage. Cần PO save/restart, Codex verify actual Win32_PageFileUsage/C/E free để chốt recovery; không hứa dung lượng đã thu hồi trước restart.
- DISM `/Online /Cleanup-Image /AnalyzeComponentStore` chỉ phân tích kho components, log tại `.superpowers/disk-cleanup/component-analysis.log`; chưa chạy StartComponentCleanup/ResetBase hoặc xóa Windows Update files. Không retry DiskPart. Deployment vẫn PAUSED sau disk work, chờ PO yêu cầu tiếp tục riêng.
- **Disk recovery verified09/12/2026 22:31ICT:** Windows reboot22:26; C free **13.39GiB**, E free4.14GiB. Actual `Win32_PageFileUsage` xác nhận C allocated2048MB, E allocated9952MB; settings/registry khớp, total initial12000/max24000MB giữ nguyên. Không còn DiskPart/DISM processes. **Đóng sự cố C hết dung lượng trước mắt** bằng pagefile relocation đã PO duyệt; không cần retry compact. Docker VHDX chưa được xác nhận compact thành công, không tính nó vào phần dung lượng đã thu hồi. Giữ E đủ trống, pagefile C vẫn có thể tăng tới12000MB theo max khi có memory pressure; không xem13.39GiB là unlimited build capacity. DISM analysis trước restart không có completion/status nên NOT VERIFIED, không claim Windows component cleanup PASS. Report xong, deployment vẫn PAUSED; không commit/push/build/cutover trong lượt disk verification này.

### 8.3 Resume trên một nhánh deploy —09/12/2026

- PO kết thúc PAUSED, authorize P1/P2, commit/push `deploy` và GHCR Actions. Không thêm nhánh theo phase, không build toàn bộ images local/VPS.
- Kiểm Git: source P1/P2 đã có trong local commit `3b958caa95992ca3ff55ed7b07406562531a0ed7` trên `binhdevk4` (ahead remote1); dirty duy nhất6 dòng disk ledger. Remote `binhdevk4` vẫn `4c5057e608d0f65a7f1ae868d5149f9d9c85975a`, không có remote `deploy`. Fetch + ancestor check PASS; tạo local `deploy` tại3b958caa, giữ dirty docs; không sửa/push ref binhdevk4.
- Bổ sung push trigger chỉ `deploy` (bỏ qua docs-only) để workflow mới chạy ngay mà không phải đưa workflow lên default branch; giữ manual trigger và serialize per-ref, không cancel build đang chạy. Không tự đổi default branch.
- Recheck VPS: Dokploy/Postgres control plane1/1, Traefik/hello-world giữ hiện hữu, RAM available2606MiB/disk69GB free; chưa start NexEdu business stack.
- GitHub CLI chưa login, device flow đã gửi PO; git remote read access hiện có không chứng minh Actions/Packages API rights. DNS vẫn authoritative VCloudDNS/IP103.*, PO đang được hỏi2 Cloudflare nameservers; chưa claim DNS/TLS PASS.

### 8.4 GitHub release execution và database preflight —09/12/2026

- GitHub device login PO xác nhận; CLI/API access verified. `deploy` đã push từ source3b958caa, commit resume `b6a529a7`, fix workflow `95e8a30c`; không push `binhdevk4` hoặc force-push. Focused deployment/schema contracts **3 files /35 tests PASS**, diff whitespace check PASS.
- Actions run48339104156 thất bại ở package schema vì pnpm truyền literal `--`; sửa command, local package+verify PASS. Artifact upload giữ nguyên content-addressed folder để download/standalone verification. Run48339428145: schema-release SUCCESS,7 image jobs đang chạy; chưa claim publish/pull PASS.
- VPS handoff check: `/opt/nexedu` có package.json, Node24.24.0, `pnpm exec prisma --version` resolves6.19.3. Source-tree package verify không phù hợp VPS schema-only layout; dùng standalone verifier. Actual packed release phát hiện legacy12-digit Auth migration bị standalone path validation từ chối; regression reproduced, sửa exact historical exception như existing forward allowlist,18/18 schema tests PASS. Cần sync verifier fix rồi retest actual artifact trên VPS trước đóng gate.
- **Sửa kết luận static §8.1:** cả6 owner có existing `.env.migration.local`, distinct migrator/runtime usernames; không cần tạo/gửi lại credentials. Owner runtime `.env` DIRECT_URL trùng runtime không là lý do tạo role mới; migration phải load đúng existing isolated migration ENV khi P3 thật sự cần.
- Guarded READ ONLY metadata/ledger trên Auth/Learning/Payment/Platform: target match, source/applied migration counts lần lượt2/2,9/9,3/3,3/3; pending0, checksum mismatch0, failed0, ledger-only0. Runtime roles non-superuser, no create-role/create-db/bypass-RLS, own0 public objects, CONNECT/USAGE yes/CREATE no; table CRUD coverage23/23,53/53,18/18,7/7. Runtime không được SELECT migration ledger; không grant thêm để kiểm. Migration ledger đọc bằng existing migrator, không DDL/ACL changes.
- Client-to-Neon TLS verified encrypted/authorized TLS1.3 ở4 owners; server pg_stat_ssl=false phản ánh backend leg và không chứng minh client thiếu TLS. Catalog/AI local endpoint5433 không listener, target guard fail nên không query; counts/pending/TLS/data handover **UNVERIFIED**, cần phục hồi đúng database local trước P3, không suy migration lại tất cả.
- PO đã thay iNET NS thành austin.ns.cloudflare.com / ingrid.ns.cloudflare.com. Registry trace và recursive resolvers vẫn trả NS VCloudDNS lúc kiểm; tiếp tục theo dõi. Direct Cloudflare query thấy root còn3 A103.* và AAAA2001:df7:ce00:16::3:0, đã gửi PO exact deletion fields; giữ mail và hai A${VPS_HOST}. Chưa request ACME/claim HTTPS khi DNS còn sai.
- P3 writers/data/migration, LIVE providers/payment/public go-live vẫn chưa thực hiện. P1/P2 tiếp tục độc lập với DNS propagation.
- Final artifact handoff retest: sync verifier fix qua SSH, `verifyStandaloneSchemaRelease` trên `/opt/nexedu/artifacts/release/nexedu-schema-v1-5cb110f7420a05850880e869b68ae0b0e23d47d2a25de4542c9a75a976c2b386` **PASS**, đúng manifest hash. Không copy DB hoặc execute migration.
- Actions run48339428145 **SUCCESS: schema + đủ7 images** tại commit95e8a30c, downloaded7 immutable digest artifacts. VPS anonymous pull bị unauthorized thật; PO approve existing CLI read:packages device flow, registry login qua stdin-over-SSH **PASS**, credential file root-only600; không in token/tạo PAT/đổi package visibility. Prepare/config/Kong/pull đang chạy, không start containers/writers.
- CI Backend architecture clean runner thiếu shared build output; thêm existing `pnpm build:shared` sau generate. Local generate + shared build +6 owner typechecks **PASS**; chờ Actions retest sau push. Broad local architecture run248/249 (Auth process identity fixture fail), isolated same fixture retest2/2 PASS; ghi transient actual failure, chưa claim broad final PASS.
- DNS sau PO cleanup/delegation: `.click` authoritative +1.1.1.1 NS đã đúng austin/ingrid Cloudflare; root/api chỉ${VPS_HOST}, root AAAA absent. `www` records cũ ngoài serving scope hiện tại, chưa đổi. DNS gate root/api **PASS**.
- HTTPS bootstrap không start apps: dùng Traefik [defaultGeneratedCert](https://doc.traefik.io/traefik/reference/routing-configuration/http/tls/tls-certificates/) cho root+api. Bỏ placeholder ACME email test@localhost.com (không đòi PO cung cấp email/key), giữ account/cert storage600. Traefik file provider phát hiện empty `routers: {}` từ Dokploy installer; bỏ exact empty key sau backup, giữ private Dokploy service và sample config. `curl` verified TLS trên cả2 hosts trả404 expected khi chưa có business router/app, không là application acceptance/public go-live. Cần ghi leaf certificate issuer/SAN/expiry trong final P2 check.

### 8.5 P1/P2 acceptance trước P3 —09/12/2026

- `--prepare --monitoring off` trên VPS exit0: render Kong + merged Compose + pull7 immutable app images và dependencies **PASS**, không start writers/migrate. All7 isolated image smoke PASS (non-root, expected runtime/shared module paths; Catalog2 worker entrypoints+ffmpeg/ffprobe; Web standalone/static). Kong actual image parse với KONG_DATABASE=off/network none **PASS**; không dùng provider hoặc business DB.
- AI binding gap sửa theo baseline thật: AI DB cùng local PG như Catalog, đổi hostname/port trong2 private ENV files sang catalog-postgres5432, giữ database/credentials. PG và Kafka join private ai-internal;3 AI roles wait PG healthy. Merged Compose graph trên VPS **PASS**, DB/Kafka/AI không publish ports, AI không join public edge. Focused source contracts **36/36 PASS**.
- Actual Actions schema artifact đã download/extract lên VPS và standalone verify **PASS**: `nexedu-schema-v1-2c17bfdffca0770e715057243c2e0a4227f7b2314333f684990a20f7d2fd17f6`. Khác local5cb110f do Windows CRLF/Linux LF; so sánh đủ48 files normalized newline **identical**, giữ nguyên actual release bytes/hashes, không sửa migration đã applied. Dùng Actions artifact cho P3, không suy raw checksum khác là migration mới.
- HTTPS certificate verified: subject nexedu.click; SAN root+api; Let's Encrypt YR1; expiry09/03/2027 14:51:02 UTC. Curl validate chain+hostname trên2 domains PASS/404 expected; app readiness chưa có evidence. Disk66GB free/RAM available2595MiB sau pull; không là full-load sizing evidence. SSH tunnel localhost13000 restored, admin login UI200/sign-in, không public3000.
- P3 còn cần PO approve quiesce/backup/handover trước mutation. Four cloud owners không pending nên không apply lại. Catalog+AI local unavailable cần Codex khôi phục đúng Docker/DB, verify identities/ledgers, consistent backup/checksum/off-host preservation, restore cả2 databases+roles/ACL và Kafka queue/offset handover; Catalog/AI TLS path chỉ giải quyết theo local private target thật. Không tự tạo role/key hoặc giảm guards.
- P4–P6 chưa chạy: không business app start, no LIVE/provider/real money/public go-live. Các source fixes đã verify sẽ được commit/push cùng deploy; Actions retest là evidence tiếp theo.
- Latest7-image release at ba565539: run48342585141 **SUCCESS**, schema and all7 images. Additional isolated Prisma smoke verified each backend's generated client and Linux-musl engine **6/6 PASS**; actual merged ENV validator in image **8/8 API/AI roles PASS**, network none, no DB/provider calls. External TCP probes: only22/80/443 reachable;3000/5432/5433/6379/8000/8001/9092/29092/2377/7946 not reachable from Windows. Independent diff review no blocking security/network/ACL finding.
- Backend clean-runner retest48342585010 still failed at Typecheck despite sharedbuild. Root cause from generate-step log: unquoted `--filter ./services/*` expands in POSIX shell, pnpm reports no selected script and exits0; Windows local artifacts masked it. Fix root package script by quoting the glob (all existing callers inherit correction); no lowering checks or database commands. Await final Actions retest, don't claim CI green from local typecheck alone.

- **Pinned release for P3 preparation:** GitHub run48343712005, app/release source `f1e7fb3ebb5a6cdcb0786fd8869a113601e19862`, schema+7images SUCCESS. Downloaded digests copied into VPS inherited `.env.production`; final `--prepare` exit0, merged graph PASS, all7 image smokes/Kong parse PASS,6 Prisma clients+Linux engines PASS,8 merged ENV validators PASS; no service main/worker entrypoint executed. Previous immutable digest file retained for rollback. Schema artifact hash2c17bfd... unchanged and verified locally/VPS.
- Backend run48343712013: generation/sharedbuild/schema validation/6 typechecks/lint SUCCESS, tests249/250. One existing target-guard unit fixture implicitly read private local auth ENV, absent on clean runner. Fix only test to create explicit temp owner ENV+expected target metadata; same wrong-target assertions retained, no guard changes/network. Focused file37/37 PASS. Final test/docs-only push does not change Docker build inputs; reuse pinned f1e7fb3e images, cancel redundant image workflow for that push, run Backend architecture fully.
- **Next PO checkpoint:** after final Backend CI, approve P3 quiesce/backup/handover (local Docker/PG recovery, verify Catalog/AI ledgers, stop/drain local writers, preserve both DBs/roles/media+Kafka state, checksum/off-host backup, restore/readback; migration only if actual pending). No migration on four already-current cloud owners. P3 approval is separate from LIVE providers/payment/public serving; those remain unauthorized. Until PO confirms P3, do not start production business containers, restore DB, stop local writers or apply migrations.

- Test/docs-only commit `a13e1afc` khác pinned image source f1e7fb3e chỉ2 paths (test + plan), không Docker build input. Redundant image run48345144942 canceled intentionally để reuse tested release; Backend run48345145099 đang retest. P3 ACL gate: verify Catalog/AI runtime roles non-superuser/no cross-owner access sau restore; Docker POSTGRES_USER bootstrap tạo superuser nên không suy role safety chỉ từ preserved username/password hoặc PG healthy. Reconcile existing roles/grants bằng metadata/verified backup trước active writers; không tự tạo/rotate credentials để né vấn đề.

**P1/P2 closure —09/12/2026 23:10 ICT:** [Backend architecture run48345145099](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/48345145099) SUCCESS tại a13e1afc: schema validation,6 owner typechecks,lint,24 files/**250 tests PASS**. [Production image release48343712005](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/48343712005) SUCCESS tại pinned f1e7fb3e,7 digests đã pull/smoke trên VPS. Working branch deploy duy nhất; docs closure commit không thay image/source/test inputs và không cần rebuild. Final VPS available RAM2564MiB/disk64GB; không NexEdu business containers. **P1/P2 preparation ACCEPTED; WAITING PO P3 AUTHORIZATION**, không PAUSED do disk. HTTPS404 chỉ chứng minh ingress/certificate, không app serving. P3–P6 chưa nghiệm thu; chưa LIVE hoặc public go-live.

### 8.6 P3/P4 authorized —09/12/2026

PO explicitly approves P3 quiesce/backup/restore/Kafka handover/migration if needed and P4 after G3. AI PostgreSQL local is longstanding baseline, not an architecture change. Keep four Neon owners, existing credentials/Upstash/Cloudinary. No LIVE providers/real-money/public go-live. Docker Desktop supported start succeeded; only existing nexedu-postgres started, healthy. Catalog+AI existing targets both pass read-only identity guard at127.0.0.1:5433. All other local Compose containers stopped; app ports3000/3001/3002/3003/3004/3006/3007 have no listeners. Source backup/metadata and P4 effect/ingress safety audit in progress; G3 NOT YET PASS. No restore/migration/business VPS startup yet.
- P3 source metadata verified10/12: Catalog33 tables/4570 rows,5 migrations raw checksum match; AI29 tables/6050 rows,13 migrations raw match. No competing DB sessions observed. Both runtime roles non-superuser; existing course_user bootstrap privileged. Dumps/globals exist, archive manifest and Kafka verification pending; no restore yet. Production transcription compatibility regression17/17 PASS (no provider); source not yet released. Architecture topology docs corrected baseline only. VPS Traefik enable labels temporarily false for both business routers, original saved privately; no public go-live.

-10/12 P3 restore checkpoint: sourcePG clean shutdown18:00:43UTC, physicalvolume archive52309102bytes SHA2563e1c47ad19e34d81ec22d05577870f3ceb9f15508b1aa5f25cdf4bd3d9f3b8fb verifiedonVPS. Bothlogicaldumps/globals/metadata/Kafka archives preserved local+VPS. Restored exactquiesced PGDATA andKafka into previouslyempty VPSprojectvolumes; no reset/reseed/newcredentials. Started only restoredPG16, no businesswriters. Readback alltablecounts PASS Catalog33/4570 AI29/6050. Full rowhash/roles/ledger/Kafkacluster verification stillpending, G3 NOTYETPASS, P4 notstarted. SourcePG remainsstopped/volumeunchanged forrollback. VPS publicbusinessrouters labelsfalse.

### 8.7 G3 final verification / P4 bootstrap —10/12/2026
Kafka restored cluster metadata matches archive exactly; broker healthy, admin reads54topics/23groups. Existing enrollment/learning/DLQ/notification/payment consumer groups lag0, no offsets reset. Platform Neon READONLY queue inventory: no PENDING/PROCESSING broadcast recipients, no pending notifications. Source localcontainers allstopped/noappports. Rowhash discrepancy traced to verification SQL escaping separator (newline vs literal backslash-n), not evidence of data loss; full corrected verification pending. VPS app-subnets172.19/172.20 egressTCP80/443 temporarily rejected before P4, Redis6379/PG5432 unaffected; privatebusinessrouters disabled. No applicationwritersstarted.

G3 PASS10/12: all62table hashes/counts match (Catalog33/4570 AI29/6050), roles30/30 memberships3/3 passwordhashes4/4 exact privately; crossownerroles0tableCRUD.18migrationchecksums/directories match noapplyneeded. SourcePGstopped; localapplicationportsabsent, sourceKafka stopped. RestoredKafka54topics23groups retainedcluster metadata, businessgroups lag0. Existing4Neon owners remainunchanged. Backups local+VPSverified. Starting P4private,no-monitor with providerdispatchfalse and appegress80/443fenced; publicroutersfalse. CI05094caf bothbackendand7imagesSUCCESS.

P4 firststart runtimefailure: allbackendimages telemetrypreload path lacks loggerpackageboundary/dependencies; auth MODULE_NOT_FOUND @opentelemetry/api, ESMservices exportsundefined. Failed beforemainbootstrap; stopped8affected containers toavoidrestartloop, PostgreSQL/Kafka remainhealthy. Rootfix Dockerpackaging andactualpreload buildsmoke inprogress; noreset/migration/providercalls. G3staysverified; P4NOTACCEPTED.

P4 packagingfix ce170489: preserve existing pnpmdeployedlogger package via relative symlink at telemetrypreloadpath; runtimebuild smoke imports actualpreload withSDKdisabled, preservesfullinstrumentation. Tooling14/14PASS; Actions48371913493 rebuild +48371913420backend inprogress. Applicationwritersremainstopped untilfixedimages. NoLIVEcalls/publicingress; G3dataretained.

P4 release ce170489 Actions48371913493 all7SUCCESS, backend48371913420SUCCESS; pulled andstartedactualimages. Loggerpackagingfixed. Auth/Catalog/Learning/Payment ready; Catalogenrollment/transcriptionworkers running; WebHTTP200 and PlaywrightNexEdupage viaSSHlocalhost13001; Kongprivateauthroute401. AIheap192OOMobserved; adjusted3AIroles heap320/cap384 onexisting4GB, AI/readyzIPv4=200, healthchecklocalhostIPv6fixed127.0.0.1. Platformstartup purevalidator rejectsDevelopmentredirects (removedonlyredirectfields), then RESEND_FROM trialdomain; stoppedPlatformrestartloop, POaskedResenddomainverification noemailLIVE. RemainingP4 fullacceptance BLOCKEDbyPlatformconfig andfinalhealthstability; nofullP5claim. Appsubnetegress80/443fenced/publicroutersfalse; localrollbackvolumesbackupskept.

### 8.8 Platform recovery / private P4 runtime —10/12/2026

PO confirms Resend nexedu.click Verified, Tokyo region, DKIM/SPF Verified and Sending enabled. Updated only inherited Platform production `RESEND_FROM='NexEdu <no-reply@nexedu.click>'`; existing API key retained, no Resend API/email LIVE call. Development redirect fields previously removed only from Production binding; local ENV unchanged.

Platform recreated successfully: storage provider Cloudinary recognized, listening3004,32 notification routes subscribed; direct `/readyz`200 and Kong private `/media/health`200. No startup exception. All6 APIs, Web/Kong/Kafka/PostgreSQL ready; Catalog enrollment/transcription and AI dispatcher/worker processes running. Current containers restart0/OOMfalse; worker process-running is not full provider/business acceptance. AI API readiness200 after observed heap tuning. Backend CI48374196690 SUCCESS for4f5da570; runtime images remain verified ce170489 release48371913493 (later changes Compose/docs only; redundant image workflow intentionally canceled).

VPS4GB observation: availableRAM534MiB, no swap/OOM at check; no-monitor mode. Root/api certificate previously verified, public root currently404 expected because business routers remain disabled. Scoped app-subnet egress80/443 reject remains; no LIVE email/AI/payment/Cloudinary operation exercised. These temporary P4 restrictions must be reconciled with explicit P5 integration rights/public-serving approval; they are not permanent business feature removal or complete production acceptance.

**G3 PASS; P4 private startup/readiness gate PASS; ready for scoped P5 business testing.** Full functional/worker effects and sustained-load acceptance remain P5/P6. Source PG/Kafka remain stopped, source volumes and protected local+VPS backups retained. No migrations/reset/reseed/new credentials/billing/public go-live. No PO dashboard action currently required; Google OAuth/callback and other P5 integration checkpoints remain as documented when needed.

### 8.9 P5 verification authorized —10/12/2026
PO authorizes scopedfixturewrites andtechnicalfixes; noLIVEemail/inference/realmoney/publicgoLive. Browser usestransparent transport forwarding viaSSH13001Web/18000Kong while preservinghttpsdomain requestorigins; realresponsesonly,nofakeAPI. ExistingstableStudent/Creator/Admin credentials reusedprivately. All3loginPASS; Studentdashboard/roadmaps/creatorpaths render, Creator/creator dashboard renders, Admin/admin renders; Student/Creator adminaccessredirectdashboardPASS. OldE2Eroutes /instructor and /admin/learning-foundation obsolete, notusedasacceptance. Kongauthenticatedcatalog andmyenrollments200 withApiResponseenvelope, unauth/internalnonroute404. Browserfound existingabsolute localhost3000demoavatar URLs causingmissingimages; sourcefixauditinprogress. LIVEboundedapproval+Googlecallbackdashboardquestionssent, pendingPO. Nofixturewritesbeyondrealloginsessionsyet; G5NOTCOMPLETE.

P5fixture scope: createdprivateCONTENTdraft6db7e25b-6a7b-4ec2-9ef5-73ff6a0742ea lesson da80dab0-d451-4b8b-af37-a8791e94b47c underexistingCreator; nooriginalcontentmodified. Publish403private-libraryguard preserved, fixturewillarchiveownerflow. Nextscopedwrite usesexistingstabletestStudent + freecourse d1cf2557-dea6-4713-889a-67808711a742 verifiednotcurrentlyenrolled; onlynewenrollment/progress forthispair, retainaudit/history, no payment/provider. POSePayTestModeapprovedonly; openedPOSTexact api.nexedu.click/payment/api/sepay/webhook viaTraefiktemporaryrouter; unsignedpayload401signatureguardPASS, otherpublicroutesstayclosed.

P5actualjourney: freeenrollPOST201 forscopedStudent/course d1cf2557-dea6-4713-889a-67808711a742, browserlesson bacd93b9-f76f-4f98-b00d-b7f397f9afdc renders, completionclickedUIthenreload; APIreadback33percent/1completed/ACTIVE, pinnedversion08a0ac43-a26b-4e89-b0cb-0c498dd35658. Retainaudit/progress,noreset. AssetURLfixmapsONLYlocalhost3000/demo/clean-content tosameorigin; Web178files962tests/typecheckPASS. SePayunsignedpubliccallback401verified, exactPOSTrouteronly; awaitingPOdashboard. Googleorigins/callbackPOconfirmed, actualGooglelogin/exchangeNOTYETVERIFIED. AI/email/CloudinaryLIVEpendingapproval.

### 8.10 SePay provider Test Mode checkpoint —10/12/2026
POconfiguredexactpublicWebhook/HMACexistingTestSecret, authorizes simulatedpayment only. ExistingtestStudent createdorder c58ae9d8-2686-4c66-929f-c4b1524dd23e forpreviouslyunownedpaidcourse57df998b-2485-4aa1-8f5e-72b833786c17/versionbd457568-d73e-4db7-89e7-0bd65af1009d amount79000. RuntimepaymentInfo.environment=test verified beforefurtheraction. CodeNEX70FBD68E1573370B1B080D91BE945D expires2026-12-09T19:10:48Z (10/12 02:10ICT). OrderreadbackPENDING/200; POasked actualSePayTestMode simulator delivery, notrealtransfer. Preserveoriginalorder/audit, noreplacementorstatusmutation. Callback/reconciliation/entitlement NOTYETPASS pendingactualproviderdelivery. Syntheticunsignedcallback401 evidence remainssecurityonly. Assetfix c9c43972 release48378455206SUCCESS notyetdeployed; independentP5continues.

### 8.11 Actual SePay callback readback —10/12/2026
POreportsTestModedelivery1/1/398ms. Actualorderreadback200COMPLETED amount79000 paidAt2026-12-09T18:58:15Z; Learningentitlement200ACTIVE/enrolledtrue/PAID, pinnedversionbd457568-d73e-4db7-89e7-0bd65af1009d. Runtime logs trace1877d797-e532-42a8-91dd-e0d0915085c5 confirms signedcallback completion; Paymentoutbox36d0d1d4-4d53-4a60-bc33-ae749ac81df8 publishedpayment.order.completed, Learningconsumed/createdenrollment6edc9f4f-923c-4659-8762-7b0a67fd1a42; Learningoutboxaa3231c1-f23d-483d-aa1f-6e023873b9f9 publishedlearning.enrollment.created. Paymentearningevent6b4c701b-979c-4a64-8b9a-464e3696a234 published. ExacttransactionID/DBuniqueness/reconciliationchecks inprogress; do notclaimG5complete. No moneyLIVE/providerinference/email authorized.

**SePay Test Mode acceptance PASS10/12:** actualprovidertransaction59884, HMACaudit signature_valid=true/outcomeCOMPLETED, providertransactioncount1, matchingaudit1. OrderCOMPLETED79000VND, PAYMENT_VERIFIED/ORDER_COMPLETED eventsversions4/5; PaymentoutboxPUBLISHED/retry0. Reconciliationitems0/unresolved0. Exactly1earningHELD gross79000/fee23700/net55300. Exactly1ACTIVEenrollment6edc9f4f-923c-4659-8762-7b0a67fd1a42 andACTIVELEGACY_ORDERentitlement2593b593 (fullIDprivateevidence), correctpinnedversionbd457568-d73e-4db7-89e7-0bd65af1009d. DownstreamLearningoutboxPUBLISHED/retry0/causationPaymentoutbox; businessconsumergroupslag0. Payment/LearningseparateownerREADONLYqueries verifiedtargetthenROLLBACK, noDBmutation/replay/newtransaction. Delivery1/1/398ms isPOdashboardevidence; DB/API/Kafkalogreadbacks independentlyverified. Oneproviderdelivery provesuniqueprocessedresult; runtime duplicatecallbackreplaynotperformed, existingidempotencyregressionsnotmisreported asruntimeevidence. Testpayment/earning/enrollmenthistoryretained,noreset/financialcleanup. G5overallstillpendingGooglecompletedlogin, authorizedemail/AI/media integrations andfinalbrowserregressions; nopublicgoLive.

### 8.12 Pragmatic P5 closure scope —10/12/2026
POlimitsremainingverificationtoessentialsmokes, inheritsSePayPASS, noextrastress/refactor/benchmarks. Remainingrealintegrationattempts requireexplicitboundedemailrecipient/AIallowance/mediafixtureapproval; askedPOonce, keepindependentchecks. GoogleOAuthGETstart/capabilities/callbackonlypublicrouter andWebcallbackonlyprepared; capabilities200, clientID/secretunchanged. GoogleendtoendpendingPOdirectloginandtargetedtokenexchangeegress (broadproviderfencekept). NoG5PASSuntilremainingessentialevidenceorPOexplicitacceptedlimitations. NoP6servingapprovalyet.

P5LIVEscopeamendment10/12: POapproves1OTP [??a ch? nh?n th? nghi?m],1Cloudinaryfixtureupload/read/delete,1AIworkflow UI currentprofile withruntimebounds/CPM/consent; noUNKNOWNretry. GoogleegressapprovedandPOcompletedlogin. Runtimeauthlog auth.google.callback_completed usera4c4ce1c-b8c2-4f8c-ae07-3188f966ab12 thenGoogleexchangePOST/sessionRediswrite observed; read-onlypersistedevidenceinprogress. OTPforgotpasswordrequestoncegeneric200 notdeliveryproof, noresetconfirm. NoSePayretest. ProductionAIcompatfixfocused4/4PASS, broadexistingconsenttestfailure208/209underinvestigationbeforeLIVE. Mediaexistinglocaldemoassetsoutsideimages needpersistentmount; preservedoriginalstaticfiles noDBrewrite.

P5CloudinaryPASS actualPlatformcontainerexistingcredentials: exactly1pixelPNGupload/1api.resource read/1destroy, fixture nexedu-p5-smoke/a73a57d0-853b-47c6-810f-e5dfa5b0e52a removedproviderack. Publicstaticdemoassets copiedfromexistinglocalbaselineandmountedreadonly persistent./public/demo; GETknownavatar200 afterrecreate, nocatalogDBrewrite. AIfocusedproductiongates4/4PASS; broaderunrelatedalternateconsenttestfailsidenticallyatBASE (confirmedtemporaryhunkrevert/restore), noconsentlogicchanged; recordriskforboundedUIguardcheck, noUNKNOWNretry.

P5GoogleOAuthPASS: POdirectlogin +auth.google.callback_completed runtimeevent; guardedAuthREADONLY exactuserid readback1activeGOOGLEsession/1handoffconsumed, tokenexchange/RedisSESSION_CACHE_WRITTEN observed, nosensitivetokensprinted. OTPrecipientnotexistinguser count0 soforgotrequestdidnotsend; subsequentregistrationchallenge request(validpasswordpolicy)202 andactualPlatformResendmessage01a25c39-cd40-7476-8022-0b74db716fcb simulated=false. Exactly1emailproviderrequest succeeded, inboxconfirmationpendingPO; nochallengeconfirmed/accountcreated/passwordchanged. CloudinaryPASSalreadyrecorded. AIrelease53a78056Actions48382768780inprogress, runtimeflagsremainfalseuntilboundedsmoke.

P5ResendOTP PASS POinboxconfirmed, nosendagain/nofinishregistration. Google+CloudinaryPASS. AIrelease53a78056Actions48382768780all7SUCCESS deployedAPI; UIcapabilities200disabled reasonWORKER_UNAVAILABLE, no inferencecalled. Aligningworker/dispatcherreleaseandcheckingheartbeat beforeapproved1workflow. G5NOTYETCOMPLETE, noP6trafficopen. AIboundedegressonlyexistinggatewayapi.xah.io443allow. RetainCPM/governance/history, noUNKNOWNretry.

P5essentialstatus10/12: ResendOTP inboxPOconfirmedPASS, GooglepersistedGOOGLEsession+consumedhandoffPASS, CloudinaryoneassetcleanupPASS; noSePayrerun. AI53a78056deployedAPIworkerdispatcher, requestUIcapabilitiesreasonWORKER_UNAVAILABLE beforeinference; exactsourcegap BackgroundJobsModule registerslocalreadinessprobeonlydispatcher/worker, APIrolehasnone -> backgroundWorkerReadyfalse. Independentfixinvestigationinprogress, nocombinedproductionrole/noguardbypass; approved1workflow remainsunexecuted. P5notclosed/P6awaituntilactualAIoperational orPOacceptedlimitation.

### 8.13 P5 worker readiness recovery — 10/12/2026
PO continuation authorizes implementation/commit/push/build/redeploy on `deploy` only and direct AI LIVE testing/debugging on existing provider/account/profile/quota with current runtime bounds; no artificial test-call cap, billing, new credentials, accounting reset or historical replay. Public go-live remains a separate PO confirmation after concrete P5 evidence. Inherit Google OAuth, Resend OTP, Cloudinary and SePay Test Mode PASS; no retest.

Checkpoint: only pre-existing dirty work was readiness regression tests. Root cause confirmed: API has no process-local worker probe. Minimal fix adds Redis-server-time worker leases (15s TTL, 5s heartbeat), keyed by runtime authority generation, published only by healthy consuming roles under ACTIVE/KAFKA authority; API reads leases when no local probe exists. Missing/expired/invalid-generation/Redis failure stays fail closed; shutdown removes only this worker member. No schema, CPM, provider policy, governance/accounting or role topology changes; local probes preserved.

Validation: initial regression RED (missing implementation; then missing API lookup/heartbeat), focused 10/10 GREEN and AI tsc exit0. Capability + jobs focused 218/219: alternate-consent failure previously recorded at §8.12. Full suite default parallelism stopped after excessive local contention; rerun with bounded test workers (does not change application runtime). Baseline source restored temporarily via try/finally and tested: both alternate-consent and UC3 delegated-history tests fail at unchanged HEAD too (218/220 baseline PASS); no production change made to mask them. Independent GPT-6 Luna High review found no guard/generation defect; startup signal waits first 5s tick, accepted minor readiness warm-up with fail-closed behavior. Remote release and actual Redis/process/provider verification PENDING; P5/P6 not closed.

Runtime evidence for 471a8d75: Actions images48391417653 all7 SUCCESS; backend48391417745 SUCCESS. AI API/dispatcher/worker redeployed to `sha256:28d9b51f51ccb9eec2c3a9ee7ca59843b3dbf2fd2fe91fedba8f97cd4ac2f896`; previous744f8f72 image retained and `/opt/nexedu/backups/p5-before-471a8d75.env` mode600 retained. Actual existing Redis verifies heartbeat/read, other-generation denial, independent member removal, 15s expiry and absent-cache fail-closed. Production authority generation1 ACTIVE/KAFKA. Actual stop Worker -> API capabilities200 enabledfalse/WORKER_UNAVAILABLE; start Worker -> enabledtrue/INFERENCE_READY/READY. No provider call yet.

Additional blocker discovered through actual UI capabilities: unifiedEnabledfalse because canonical unified routes receive development-only canServeProviders; previous production compatibility fix enabled legacy DeepSeek only. One-line production adaptation reuses existing explicit-dispatch/cache/authority conditions for canonical routes without changing approved catalog/bindings, consent, CPM or runtime limits. Regression RED then policy/canonical/jobs46/46 GREEN; tsc exit0. Full AI suite at471a8d75:2143PASS/3FAIL/84SKIP (136files,401s); failures alternate-consent durable fence, UC3 delegated-history boundary, and legacy actor allowlist delegation fixture (NOT_FOUND because conversation expiry); first two baseline-confirmed, third path unchanged by readiness. These are not represented as PASS or production regressions. P5 remains open until actual unified workflow works and usage/result readback is verified.

5107a1f7 released: images48393462457 all7 SUCCESS; backend48393462454 SUCCESS. AI roles now pinned `sha256:3dc9c075b5add60959a9116b9ac8c73dbd5794553f602a6605fee4821106a187`, capabilities200 enabledtrue/unifiedEnabledtrue/READY. No provider inference dispatched: UI draft save exposed a separate Web proxy-origin defect before admission. Exact invalid-body POST public Originhttps://nexedu.click403, internal Originhttps://0.0.0.0:3000 reaches validator400, proving NextRequest internal URL mismatch. CSRF remains enforced; do not rewrite browser Origin to bypass it.

Minimal Web fix: bind existing APP_ORIGIN into Production Web, compare against that trusted server value in shared personal-mutation guard and the three Companion deletion/upload guards; local fallback unchanged. Two regression tests RED ->25/25 GREEN; deployment tooling19/19, Web tsc PASS. Independent Luna High security review: no material blocker; no client-forwarded-header trust. Native production dependency audit:0critical/0high/1moderate (fast-xml-parser XMLValidator DoS advisory), deferred outside this focused hotfix; no dependency change. Full Web suite started, actual workflow/persistence/accounting still pending. Preserve all earlier integration PASS and previous images/ENV; public ingress remains closed.

### 8.14 P5 focused acceptance / P6 prepared — 10/12/2026 03:26 ICT

**P5 focused technical acceptance PASS.** Inherit OAuth, OTP inbox, Cloudinary cleanup and SePay Test Mode PASS without retesting. Backend architecture48395627417 and all7 image jobs48395627485 SUCCESS at91200698. Full Web178files/964tests PASS; typecheck and CSRF regression25/25; deployment tooling19/19 PASS. Origin runtime retest: public Origin invalid body400, foreign/internal origins403; normal draft save succeeds through UI. Same-actor authenticated BFF/Kong path retained; spoofed Admin headers without JWT401 and internal gateway route404.

**Actual AI LIVE, not mock:** fresh consent through Web, conversation `5a23db32-8b55-4707-abf0-f49292a027f2`, turn `830798d9-8934-4e07-bf5b-9e3cd5f686d2`, unified run `786ee5cb-e1e9-4f3c-b3d8-8035098a2dee`. Question HTTP401/403 answered in Vietnamese with examples and supporting HTTP/API Catalog card. UI renders final answer and reload reads it again. Turn/run COMPLETED, usedGenerates1/reservedGenerates0. Provider attempt `6bae7302-81ad-4912-a955-d508ab41c990` SETTLED at2026-12-09T20:21:54.232Z:6989input/815output tokens, reasoning83; `COST=MISSING|ACCOUNTING=UNREPORTED_NONZERO_POSSIBLE` preserved, monetary amount unknown (not claimed zero). Provider request `ca58b6ef-4365-45e3-910f-e736eabbfb4b`. Job `172ad8b4-e7f8-442f-8858-dfd2d022edd6` COMPLETE, publish1/execution1/retry0. Attempt counts399→400SETTLED; historicalUNKNOWN2 unchanged. No replay/refund/financial cleanup. Current unified Web uses its existing polling/terminal-result flow; no browser SSE claim or new transport implementation.

**Runtime release:** AI API/worker/dispatcher remain5107a1f7 `sha256:3dc9c075b5add60959a9116b9ac8c73dbd5794553f602a6605fee4821106a187`; Web91200698 `sha256:d40d10deb13e1c2574a1511b03e63802a37e8fd53afad8cfce6aa8d285bef3e0`. Other business images inherited unchanged. Only Web APP_ORIGIN binding added (https production origin), no secret/DB/schema/model/billing/governance/accounting change. Existing Redis readiness signal gen1 tested TTL/isolation/member removal; actual worker-stop -> unavailable, start -> READY. Previous compatible digests present; private ENV backups p5-before-471a8d75.env, p5-before-5107a1f7.env, p5-before-91200698.env and Compose backups retained under `/opt/nexedu/backups/`, mode600 for ENV. Schema unchanged; rollback is image/config only, never restore old data over new writes.

**P6 operations preparation:** reuse existing10m×3 JSON log rotation for Kong/Kafka/PostgreSQL as well as apps (4-line Compose anchor delta, no image input change; tooling19/19 and independent Luna review PASS). Recreated exactly3 infra services, allhealthy. Saved AI answer survives actual PostgreSQL/Kafka/Kong recreation; Worker rejoined automatically and API returned enabledtrue/unifiedEnabledtrue/READY after transient fail-closed. All14 project containers restart0/OOMfalse; effective rotation10m×3 verified each. 4GB/no-monitor: availableRAM513MiB, disk56GB; no swap or capacity benchmark claim. Protected P3 dumps, PGDATA/Kafka archives retained, local business/PG/Kafka writers remain stopped. DNS/TLS verification0errors; public Web/API404 intentionally remains before approval. Monitoring optional/deferred; JSON/business/accounting logs kept.

**Known limits, not hidden PASS:** full AI suite2143PASS/3FAIL/84SKIP as recorded§8.13; no broad-suite green claim. Default first5s readiness warm-up accepted. One moderate fast-xml-parser advisory, no high/critical in production dependency audit; dependency campaign deferred. Historical private Creator smoke draft6db7e25b-6a7b-4ec2-9ef5-73ff6a0742ea and financial/progress/AI evidence retained; no broad cleanup. Human usefulness/load/SLA/DR study not part of this focused deployment acceptance.

**Concrete P6 approval still needed:** open existing HTTPS Web/API business routers at nexedu.click/api.nexedu.click and remove only temporary NexEdu P4/P5 outbound HTTP(S) test fences (currently app subnets172.19/172.20 rejected except named integration destinations), restoring normal configured integration/AI serving behind existing consent/CPM/ownership/runtime controls. Keep SePay Test Mode/no real-money transfers, existing provider/account/quota, Free Tier/billing unchanged and no monitoring stack. Codex then verifies direct public browser/API/TLS and resource health; G6 stays NOT PASS until PO confirmation and actual public verification. No dashboard action otherwise needed.

### 8.15 P6 PUBLIC GO-LIVE / G6 PASS — 10/12/2026

**Authorization:** PO explicitly approved public Web/API, removal of exactly the temporary P4/P5 egress fences, normal configured integrations/AI serving, essential operational fixes and commit/push only on `deploy`. Retain 4GB/no monitoring, SePay Test Mode/no real-money transfers, inherited credentials/providers/quotas and consent/CPM/governance/accounting. No further approval was required.

**Executed:** verified two intentionally closed runtime Traefik labels before opening Web/Kong. Removed only rules tagged `nexedu-p4-no-live`, `nexedu-p5-essential`, `nexedu-p5-ai-one` for app subnets172.19/172.20; no firewall flush/unrelated rule deletion. `DOCKER-USER` now has no temporary rules, matching its pre-fence baseline. Recreated only Web/Kong for routing labels. Pre-change snapshots remain `/opt/nexedu/backups/p6-before-public-compose.yml` and `p6-before-public-iptables.rules`. The opening script was disposable/one-time, not an idempotent updater; do not rerun it over the original rollback snapshots.

**Fresh direct public evidence, no forwarding or fake responses:**

| Boundary | Actual observation |
|---|---|
| Web HTTPS | `https://nexedu.click/`200; real browser title/hero rendered |
| Catalog page | `/roadmaps`200; “Khám phá Roadmap” rendered; no5xx observed during these navigations |
| API HTTPS | `https://api.nexedu.click/media/health`200 |
| HTTPS enforcement | HTTP Web/API302 to corresponding HTTPS URLs; curl TLS verification0 |
| Authentication | Protected `/learning/api/my-enrollments`401 with ApiResponse successfalse/code401; `/internal/ai/capabilities`404 |
| Authenticated public AI | Playwright forwarding removed; direct `/ai?conversation=5a23db32-8b55-4707-abf0-f49292a027f2` reads P5 saved answer. Capabilities200 enabledtrue/unifiedtrue/READY; no new inference required |
| Owner readiness | Auth/Catalog/Payment/Platform/Learning readyz200 from container network; AI readyz200 inside owner container. Web intentionally reaches AI through Kong, not directly |
| Runtime | All14 running, restart0/OOMfalse, json-file10m×3; six APIs ready, Web/Kong/PG/Kafka healthy, workers process-running |
| Exposure | External TCP probes to3000/8001/5432/9092/2377/7946 did not connect; Dokploy/data/admin endpoints remain private |
| Capacity | AvailableRAM461MiB/disk56GB at post-open check; no OOM/restart loop. Focused smoke, not load/SLA evidence |
| Recovery/writers | P3 recovery artifacts retained; local business app ports absent and local Docker containers stopped |

Initial Web404 immediately after recreation was transient before Docker health/Traefik discovery; subsequent direct HTTPS/browser checks200. No source fix was needed for it.

**Essential operational correction:** Kong/Kafka restart policies were `no` because they do not inherit app defaults. Added exactly `restart: unless-stopped` for those two Production services and applied `docker update --restart unless-stopped` without restarting them. All14 now use unless-stopped; Docker systemd enabled/active. Remote Compose configquietPASS, tooling19/19PASS; independent Luna review found no blocker. Compose-only change, no image rebuild. Actual VPS power-cycle was not performed.

**Quick debt disposition:** no new critical function/security/data/cost blocker identified. AI suite remains2143PASS/3FAIL/84SKIP: alternate-consent expectation conflicts with the adapter's enforced Math.min output cap; UC3 fixture hits baseline STALE_TASK before generation; delegation fixture payload expired. Moderate fast-xml-parser5.12.0 advisory is transitive through Platform AWS SDK; no direct XMLValidator/XMLParser import found, active storage Cloudinary. Track test/dependency maintenance without broad remediation here. Provider monetary amount remains UNKNOWN/COST=MISSING, not zero; account quota/runtime bounds stay authoritative. No billing, new provider/account/key, financial transaction, replay/refund/reset or UNKNOWN reconciliation. Previously passed OAuth/OTP/Cloudinary/SePay were not rerun.

**G6 PASS / deployment technical closure.** Public serving has PO approval and verified DNS/TLS/browser/API/readiness/recovery boundaries in the approved mode. Current nonsecret runtime manifest/checksums are stored privately at `/opt/nexedu/backups/p6-live-manifest.json`; ENV values are not committed. Continuous on-call/alerts, load/SLA, human usefulness, future monitoring and full restore drills are not claimed.

## 9. Báo cáo Deployment cuối cùng và hướng dẫn vận hành

### 9.1 Hệ thống đang phục vụ

- Web **https://nexedu.click**, Gateway **https://api.nexedu.click**. API root `/` không bắt buộc có route; dùng `/media/health`200 hoặc protected endpoint401 khi chưa có JWT để kiểm tra Gateway.
- VPS `${VPS_USER}@${VPS_HOST}`, Lightsail `nexedu-production`, Singapore,4GB; Compose project `nexedu` tại `/opt/nexedu`. Có14 business/infra containers, thêm Dokploy/Traefik control plane riêng; không chạy Collector/Prometheus/Jaeger/Grafana.
- AI3 roles dùng source5107a1f7, Web91200698, pinned digests tại§8.14. Các owner khác kế thừa image đã nghiệm thu. Toàn bộ image refs, revisions, logging/restart policies và checksums hiện tại nằm trong `/opt/nexedu/backups/p6-live-manifest.json` (không chứa ENV secrets).
- Giữ **SePay Test Mode**: không yêu cầu người dùng chuyển tiền thật, không coi simulated earnings là đối soát tiền thật. OAuth/OTP/media giữ cấu hình đã verified.
- AI dùng DeepSeek primary/Groq backup hiện hữu, consent và CPM/quota/runtime bounds. Không tăng quota, bật billing, thay keys/routes hay replay UNKNOWN để chữa lỗi. Free Tier/quota theo tài khoản thực tế; `COST=MISSING` không có nghĩa chi phí0.

### 9.2 SSH, health và logs

Trên máy Windows hiện có, mở PowerShell:

```powershell
ssh -i "${VPS_SSH_KEY}" -o StrictHostKeyChecking=yes ${VPS_USER}@${VPS_HOST}
```

Trong SSH Ubuntu, định nghĩa shorthand cho phiên terminal hiện tại:

```bash
cd /opt/nexedu
dc() { sudo docker compose -p nexedu --env-file .env.production -f docker-compose.yml -f docker-compose.production.yml "$@"; }
dc config --quiet
dc ps
sudo docker stats --no-stream
free -m
df -h /
dc logs --since 10m --tail 100 ai-service ai-worker ai-dispatcher
```

Kiểm tra Web public, API health và AI capabilities trong UI đã đăng nhập. Process chạy không tự chứng minh provider READY. Logs xoay10MB×3/container; durable business/accounting history vẫn ở owner storage. Khi báo lỗi, gửi trace ID và lỗi đã redact; không gửi ENV, cookie/token. Mode này không có dashboard/alert monitoring tự động, và chat Codex không phải daemon trực24/7.

### 9.3 Restart hoặc start stack

Restart đúng service đang cần, giữ nguyên phiên bản/config của container:

```bash
dc restart web-client
# Với AI: chờ tác vụ đang chạy hoàn tất trước khi restart cả nhóm.
dc restart ai-service ai-dispatcher ai-worker
dc ps
```

Đổi image/ENV phải dùng `up`, không chỉ `restart`. Chờ bootstrap/Kafka rejoin/Redis heartbeat và quan sát health; không restart liên tục một service đang warm-up. Guard tạm unavailable khi dependency/worker chưa sẵn sàng là hành vi fail-closed.

Để start sau khi đã stop hoặc sau khi bật VPS, dùng danh sách rõ ràng của mode không monitoring:

```bash
dc up -d --no-build --wait catalog-postgres kafka kong
dc up -d --no-build --wait auth-service catalog-service course-enrollment-worker course-transcription-worker payment-service platform-service learning-service ai-service ai-dispatcher ai-worker web-client
dc ps
```

Không dùng Compose project/config khác, start local writers cùng owner DB, hoặc chạy lệnh xóa volumes/reset/reseed/FLUSH. Khi health lỗi, đọc logs đúng owner và sửa nguyên nhân; không bỏ guard/replay operation bất định.

### 9.4 Cập nhật phiên bản và rollback

1. Sửa/review/test và push **duy nhất nhánh `deploy`**. Không force-push, không đổi `binhdevk4`, không build trên VPS4GB.
2. Chờ GitHub Actions **Production image release** SUCCESS và Backend CI/applicable checks PASS. Lấy các artifact `image-reference-…/image-reference.env` chứa GHCR digest, cùng packaged schema release khi cần. Giữ registry authentication hiện hữu; không tạo PAT/key mới nếu pull vẫn hoạt động.
3. Trên VPS, backup Compose và `.env.production` với timestamp riêng trước cập nhật. Giữ quyền file ENV600. Ví dụ sau chỉ tạo bản sao:

```bash
release_stamp=$(date -u +%Y%m%dT%H%M%SZ)
sudo cp -p .env.production "backups/pre-update-${release_stamp}.env"
sudo cp -p docker-compose.production.yml "backups/pre-update-${release_stamp}-compose.yml"
```

4. Chỉ đổi các `*_IMAGE` bị ảnh hưởng sang **immutable digests** đã duyệt; giữ ENV/credentials còn lại. Chỉ đồng bộ/review Compose/Kong nếu release thực sự đổi chúng, giữ production URLs, private networks, public routers, logging/restart policies. Chạy `dc config --quiet`, pull rồi recreate nhóm bị ảnh hưởng. AI3 roles phải cùng AI image; Catalog API/enrollment/transcription phải cùng Catalog image. Ví dụ AI-only update tương thích schema:

```bash
dc pull ai-service ai-dispatcher ai-worker
dc up -d --no-build --no-deps ai-service ai-dispatcher ai-worker
dc ps
```

5. Kiểm readiness, public UI/API và logs/resources tương ứng. Không tự chạy lại email/payment/provider smoke cho thay đổi không liên quan. Nếu có migration, dùng packaged release và `scripts/operations/migrate-production.mjs` cùng owner/target/ACL/backup gates; `up` không tự cấp quyền migration, không sửa/reset migration đã áp dụng.
6. Với lỗi image còn tương thích schema: trả riêng affected image digest(s) về phiên bản trước, giữ ENV/security/data hiện tại, recreate rồi verify. Không restore mù toàn bộ ENV/Compose lịch sử hoặc routing snapshot trước go-live. Không restore DB/queue cũ đè writes đã nhận sau go-live; UNKNOWN/accounting/fence phải theo recovery flow của operation gốc.

Recovery artifacts P3 còn tại `/opt/nexedu/backups/p3-20261209-231804/`; config snapshots và manifest P5/P6 nằm ở thư mục backups cha. Đây là nguồn phục hồi, không phải quyền overwrite dữ liệu live. Off-host scheduled backup/restore drills và automatic CD là follow-up, chưa được cấu hình bởi task này.

### 9.5 Stop/start VPS an toàn

- Trước downtime: thông báo maintenance/ngừng submissions mới, chờ AI/native/payment work đang chạy settle. Không ngắt operation bất định rồi tạo operation mới để retry. Giữ ledger, outbox và tất cả volumes.
- Trong SSH Ubuntu, stop apps/workers gracefully trước, infrastructure sau:

```bash
dc stop -t 90 web-client ai-dispatcher ai-worker ai-service course-enrollment-worker course-transcription-worker auth-service catalog-service payment-service platform-service learning-service
dc stop -t 60 kong kafka catalog-postgres
```

- Vào **Lightsail → Singapore → nexedu-production → Stop**. Giữ instance, disks/static IP, DNS và external owners; không chọn Delete hoặc dọn Docker data. Acceptance này không thực hiện power-cycle thật.
- Khi dùng lại: **Start**, chờ Running/SSH, kiểm tra IP vẫn${VPS_HOST}, SSH vào và chạy hai lệnh `dc up` ở§9.3. `unless-stopped` nhớ việc operator đã stop nên **Start VPS không thay thế bước start stack này**. Docker đã enabled tại boot; xem control-plane Swarm bằng `sudo docker service ls`.
- Recheck HTTPS/UI, `dc ps`, logs và AI READY sau warm-up. Nếu IP đổi, đối chiếu static-IP/DNS hiện hữu trước khi coi phục hồi thành công. Không bật local writers để bù cho VPS đang dừng.

### 9.6 Truy cập Dokploy riêng tư

Reuse admin đã tạo ở P2, không tạo/reset account mới. Port3000 không public. Target SSH tunnel đã kiểm chứng là Dokploy task172.18.0.4:3000:

```powershell
ssh -N -i "${VPS_SSH_KEY}" -o StrictHostKeyChecking=yes -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -L 127.0.0.1:13000:172.18.0.4:3000 ${VPS_USER}@${VPS_HOST}
```

Giữ terminal mở, vào **http://127.0.0.1:13000** trên cùng máy Windows. Tunnel đã trảHTTP200. Nếu13000 đã có tunnel hiện hữu, reuse thay vì mở thêm. Đóng terminal để kết thúc tunnel; không mở port quản trị ra public.

IP task có thể đổi khi reschedule. Từ SSH Ubuntu, lấy network addresses hiện tại:

```bash
dokploy_pid=$(sudo docker inspect --format '{{.State.Pid}}' $(sudo docker ps -q --filter label=com.docker.swarm.service.name=dokploy))
sudo nsenter -t "$dokploy_pid" -n ip -4 -o addr
```

Dùng địa chỉ docker_gwbridge172.18.x.x host truy cập được trong `-L`; overlayVIP10.0.1.5 đã thử và không đáp ứng từ host. Không export browser authentication state.

Runtime business hiện được quản lý bằng Compose qua SSH tại `/opt/nexedu`, dùng Traefik/control plane Dokploy. Task này chưa cấu hình automatic Dokploy CD/webhook. Không tạo/deploy stack thứ hai từ template trống hoặc mặc định nút Deploy dashboard có đúng live ENV/volumes/images; cần review/import cấu hình hiện hành trước một controlled update riêng.

## 10. P1 Analyst production hotfix — 2026-12-10 ICT

PO authorized direct `deploy` investigation, targeted repair, commit/push and production deployment. The separately approved finite LIVE envelope covered one fresh PostgreSQL 17/18 journey and one Study Coach turn: at most eight physical calls, 160,000 input and 160,000 output tokens, sequential execution, 600-second run deadlines and a 30-minute post-deploy dispatch window; stop on UNKNOWN/HOLD/quota or authorization/accounting failure. No historical replay, native Apply, credential change or data deletion.

**Root cause:** children `1c4869e1-90cb-4b53-b9f8-4d450c31a11a` (20:17 ICT) and `2b9327b0-a540-4e64-8ec2-109ea42bc1b6` (20:19 ICT) persisted FAILED / allocation NOT_SENT / no provider attempt. Four Main requests settled. Production PRIMARY effective route was 12,000 output / 120,000ms, while development was 32,000 / 180,000ms. Reconstructing the first child locally from persisted parent/binding produced matching request and message hashes: adapter estimated 6,939 input tokens but clamped requested 32,000 output to 12,000 (secondary to 4,000). CPM rejects that truncation for `ai.analysis.result.v3` before creating a provider request. This was pre-dispatch admission, not a provider timeout. The live child deadline DB constraint already allowed 600 seconds; no new migration was required.

**Repair:** `61d4aef61e9076f154d86b7277526ee74eded220` allows a canonical timeout ceiling of 600,000ms and raises the approved DeepSeek profile ceiling accordingly. Both ignored AI production ENV files on VPS and local checkout now carry PRIMARY output 32,000 / timeout 600,000; remaining limits, HIGH reasoning, accounts and credentials are preserved. Main and Study intents remain 12,000. Production AI API/dispatcher/worker use immutable image `sha256:229b6cdb4d4cad0d51791bc7d0aca915315ef064dad3fef674a25da7906daaec` from that commit. Dispatcher provider dispatch remains false.

**Additional serving boundary:** opening the large artifact exposed API cgroup OOM at 20:39:11 ICT. Kernel task table showed only the API main process, anon RSS 383,364kB, against the 384MiB cap. `3fe9eb5e` raises only the API cap to 512MiB, preserving heap 320MiB and worker/dispatcher caps. Applied through existing Compose, retaining the verified AI image above. An earlier heavy diagnostic exec also caused a separate OOM at 20:26; all later DB inspection uses the existing PostgreSQL client with the AI owner's runtime identity and read-only transactions, outside the API cgroup. No container memory or API stability claim is inferred solely from Docker OOMKilled=false.

**Verification:** targeted AI suites 105/105; canonical route suite re-run after adapter assertions 21/21; TypeScript and AI build exit0; deployment/runtime suites 19/19 (new assertions observed RED before repair, then GREEN). Independent GPT-6 Luna High reviews found no blocker in either repair. Code image/schema workflow [48556891150](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/48556891150) and architecture workflow [48556891062](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/48556891062) succeeded.

**Production LIVE:** conversation `4766b7be-0e5e-4366-890e-2dbcb18ea32b`, Analyst child `d98d7854-eafa-4e94-8aea-80198ad2fd04`, request `f623cbb7-f133-411c-b9e4-7975a1551948`: COMPLETED, SETTLED, 32,000 output reservation, actual 6,347 input / 9,940 output tokens, joined at 20:38:40 ICT. Artifact `619cf587-f99e-4ae5-9610-92aa1657fe6c` is AVAILABLE, body 8,505 characters, exact PostgreSQL 17/18 official source links; criterion result 17 CONTRADICTED / 18 SUPPORTED, RECOMMEND 18. Authenticated API read and rendered artifact after reload passed; three consecutive artifact reads after the memory adjustment returned 200/AVAILABLE. Study child `441f55f7-8b62-4f03-a455-1f0520daad71` COMPLETED/joined, request SETTLED with 12,000 output reservation and actual 6,802 input / 4,521 output tokens. Session `6edd5872-2637-4cd7-98d6-e4b5d1bbc688` reload renders question1/7 about virtual versus stored.

The bounded run used five physical GENERATE calls, 48,271 input / 16,539 output tokens, all requests and allocations SETTLED, no new UNKNOWN, no remaining reservation; RUN_COMPANION x2 / RUN_CHILD / JOIN_CHILD outbox deliveries COMPLETE. No further provider call is planned; unused allowance is not reusable. Monetary cost remains COST=MISSING, not zero. Catalog owner readback remains canonical revision7/PUBLISHED; public read returns 66 roadmaps and 187 items. OAuth/Mux and other owner images/configuration were not changed by the hotfix.

**Operations/backport:** backups at `/opt/nexedu/backups/pre-61d4aef6-root.env`, `pre-61d4aef6-.env.production`, `pre-61d4aef6-.env.production.dispatcher`, `pre-ai-api-512m-compose.yml`; keep credentials private and never restore historical DB data for rollback. Backport/cherry-pick **61d4aef6 and 3fe9eb5e** to `binhdevk4` before its next release, including the effective ignored PRIMARY limits through release operations. Do not backport only the image/parser while retaining the old ENV cap. No automatic backport was performed in this deploy-only task.

**Limits:** targeted functional evidence only, not nine-case requalification/load/SLA/human usefulness acceptance. Source excerpts and generated analysis retain their stated uncertainty. The 4GB host has limited headroom (about 276MiB available at a post-adjustment snapshot); the larger API cap is not preallocated, but sustained concurrency remains a capacity risk. Do not use health200 or Main success as Analyst proof.

Configuration follow-up CI: architecture [48559494020](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/48559494020) and image/schema [48559493982](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/48559493982) succeeded for `3fe9eb5e`. The running AI image deliberately remains the already verified `61d4aef6` digest: `3fe9eb5e` changes only Compose and a deployment test, with no image-source difference. API was recreated once for the 512MiB configuration; subsequent artifact/session readbacks passed with restart0/OOMfalse through the final observation window. All 14 existing business/infra containers remained up. Backport the two repair commits above and this deployment ledger; keep unrelated report edits separate.

## 11. Targeted retrieval and research quality repair — 2026-12-10 ICT

PO authorized direct `deploy` repair, review, push and redeployment. The fresh LIVE envelope covers exactly three original PO inputs, sequential Web submissions with the existing test actor/consent and DeepSeek route: at most18 physical calls, 360,000 input / 360,000 output tokens total, existing600-second deadlines, dispatch within60 minutes after deployment; stop on UNKNOWN/HOLD/quota or rights/accounting failure. Historical runs are inspected read-only and never replayed. PO separately approved only the official legacy `redis/redis-doc` repository with attribution/CC BY-SA4.0; this does not authorize the current Redis documentation or a different publisher.

**Observed causes:** production run `a6e16773` answered the two-mandatory-criterion PostgreSQL17/18 research request through READ→ANSWER without a child. Main guidance did not explicitly require delegation for this form of research decision. Run `efcab644` did delegate, but the source reader repeated nested paragraph/list text, and the frozen1,600-character excerpt omitted the complete virtual-column UDF prohibition despite its presence in the3,200-character source. Repeated text also made quotes ambiguous without locators. Run `fa2f1cb0` used six internal Knowledge passages; Redis was absent from the deny-by-default publisher manifest, so official Redis acquisition was unavailable. A successful Sorted Set cell did not establish evidence coverage for Hash. These are routing/context/source-admission issues, not evidence of provider timeout.

**Repairs:** `e140b52fd52f6bbd407a020052fcc7e0cd08c92e` adds generic multi-criterion research delegation guidance, preserves all criterion needs in retrieval, checks option×criterion lexical gaps, excludes every attempted URL from gap fetches, removes nested HTML text duplication and selects whole sentences covering distinct requirements with adjacent scope. It also instructs complete verbatim clause quotes and discloses missing official sources through the existing omission mechanism. Internal Knowledge remains available alongside external evidence. `95fc5a9265430a9b1774401a2bb072b0a6e777df` enables the strictly scoped legacy Redis source, reads Markdown frontmatter titles and carries attribution/license through source display and direct answers. The existing12,000-character answer contract is retained; if source metadata alone cannot fit, a bounded GENERAL limitation response withholds the attributed claims instead of dropping legal metadata or crashing.

The first fresh LIVE run on `95fc5a92` exposed a remaining context-selection defect: the PG17 frozen excerpt still omitted “only stored” while leaving space unused. `19081e96eef5ae6a74fb9860c48c24d680b62982` retains immediate context, then fills remaining excerpt space by term coverage and distance. Replay of the persisted source packet, without provider calls or production writes, retained both the PG17 stored-only statement and PG18 UDF prohibition at1,545/1,548 UTF-16 characters. No product-specific criterion branch, new agent/framework, verifier/guard/reducer/decision-policy change or inference-limit reduction was introduced.

**Local evidence/review:** six targeted source/companion/Analyst/canonical suites passed204 tests before the final boundary additions. The footer-overflow test was observed RED→GREEN; the subsequent four affected suites passed102 tests. The distant-scope regression was observed RED→GREEN; the final selector/unchanged verifier suites passed38 tests, and the associated three-suite run passed100 tests. AI TypeScript/build completed successfully. Real HTTP acquisition read both official Redis legacy Hash and Sorted Set documents with attribution; real PostgreSQL source-to-frozen-excerpt checks retained the UDF prohibition. These are source/test evidence, separate from provider acceptance. Independent GPT-6 Luna High reviews identified the footer edge and remaining context issue; after repairs, final reviews reported no blocker.

**First fresh LIVE observation:** conversation `701a2622-5e32-4ed7-8451-f72d62bfeca9`, child `7808ca22-7dd0-4c31-abc1-dfca2c0683c5`, artifact `02fa4aa2-d2c2-4f33-afb2-5900914c54b3`. Main automatically delegated the original two-criterion research prompt; Analyst completed/joined with three valid anchors, including the complete PG18 UDF prohibition. PG17 remained INSUFFICIENT and the unchanged reducer returned DEFER; this run is PARTIAL for coverage and was not retried. Authenticated artifact read/reload and the expanded comparison table rendered the actual uncertainty. Three physical calls settled:25,894 input /18,496 output tokens, Main reservations12K and Analyst32K. The context defect above was repaired before the remaining two approved cases.

**Release operations:** core CI [48574409447](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/48574409447)/[48574409454](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/48574409454), Redis CI [48578982935](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/48578982935)/[48578983108](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/48578983108), and final image/schema [48582234774](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/48582234774)/architecture [48582235002](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/48582235002) succeeded. Existing Compose workflow recreated only AI API/worker/dispatcher. All three now use `19081e96` immutable image `sha256:284ac433551fa0df534f9476072bfb0d68c58165866fa0ded51de2d0c3a55cef`; readiness completed around22:41 ICT. API512MiB/heap320MiB and worker/dispatcher384MiB caps are preserved. Both image updates passed Compose configuration validation, retained all other image/configuration entries and required no schema migration. Private recovery ENV snapshots are `/opt/nexedu/backups/pre-quality-95fc5a92-root.env` and `pre-quality-19081e96-root.env`; do not restore historical database data for rollback.

**PostgreSQL LIVE on the final image:** conversation `150dc57b-3b80-4fb1-84ac-e233de64cefb`, Analyst child `300494bb-f1ed-4e4e-840e-13713f500b1c`, artifact `8a0b2dd5-ff47-4f54-a2ea-e99384d59d4a`, joined22:46:28 ICT. The original explicit-Analyst two-criterion input produced all four cells with six valid anchors: PG17 CONTRADICTED/CONTRADICTED; PG18 SUPPORTED/CONTRADICTED. PG17 cites the retained stored-only clause; PG18 cites the complete UDF prohibition. The unchanged reducer correctly returned DEFER/NO_FEASIBLE_OPTION, not INSUFFICIENT or a forced recommendation. Runtime frozen excerpts actually retained the needed clauses, not just the local replay. Authenticated artifact read returned AVAILABLE/body6,040 characters; reload and expanded Web table showed the same verdicts and actual official URLs. Three requests SETTLED, including Analyst6,365 input/20,857 output tokens. The analysis explicitly discloses that no PostgreSQL DDL/runtime experiment was performed; quote guard PASS establishes structural validity, not universal semantic entailment.

**Redis LIVE and remaining limitation:** conversation `8632ea40-3480-49c2-8197-761c314869b8`, child `474e474f-70b7-4d13-a26d-134ca64313a2`, artifact `75514089-282f-4fb8-974c-fdde94a555a9`, joined22:51:08 ICT, AVAILABLE/body10,814 characters. Runtime packet/frozen evidence contained both official legacy Hash and Sorted Set pages together with internal Knowledge. Authenticated artifact read/reload rendered both external links, the legacy label, attribution and license. Source acquisition/mixed-source availability is PASS. Provider returned RECOMMEND/KEEP Sorted Set and three structurally valid anchors, but all matrix anchors cite internal Knowledge. In particular, the Hash CONTRADICTED anchor merely says Hash stores object attributes with HSET/HGETALL; that quote does **not** establish the absence of server-side top-K. Independent Luna review confirms **PARTIAL for semantic matrix evidence**, not a proved Hash contradiction. No claim that the comparison is fully proven, and no verifier relaxation, fabricated negative evidence or fourth LIVE attempt. General natural-language entailment remains a provider/structural-verifier limitation in this architecture; source presence and structural PASS must not be used as semantic acceptance. The output also discloses missing command-detail pages, memory measurements and benchmarks. License source: [official legacy repository](https://github.com/redis/redis-doc/blob/master/LICENSE); this approval does not cover the [current repository license](https://github.com/redis/docs/blob/main/LICENSE).

**Finite accounting:** all three runs COMPLETED with usedGenerates3/reservedGenerates0 each; all nine allocations and physical requests SETTLED. Total82,309 input /60,078 output tokens, no new UNKNOWN or unaccounted reservation, existing DeepSeek route/HIGH/600,000ms with Main12K and Analyst32K reservations. All three dispatched between22:27 and22:47 ICT, inside the approved window. Envelope closed after the third case; unused allowance is not reusable. COST=MISSING remains unknown, never zero. No native Apply, new credential, historical retry or data deletion occurred.

**Worker serving defect found during verification:** kernel at22:45:58 ICT reports CONSTRAINT_MEMCG in worker cgroup `187862ad22c9`, one MainThread with anon RSS383,916kB plus file RSS16,840kB against384MiB. Worker restart1 occurred after the PostgreSQL provider request had settled and child result had persisted; normal durable join completed after restart without another provider call. OOMKilled=false on a later running process did not erase that evidence. `bb7592c869146ed2563b02ce3a093ac2e7121a58` raises only worker cap to512MiB, retaining heap320MiB and dispatcher384MiB. The targeted contract assertion observed RED384→expected512, then both deployment suites passed19/19; independent Luna review found no blocker. The4GB host still has limited headroom (171MiB available in a mid-run snapshot); raising a container ceiling does not prove concurrency/load capacity.

Worker configuration CI [48585334822](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/48585334822) and architecture [48585335433](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/48585335433) succeeded. After confirming zero running runs/children, only worker was recreated around22:57 ICT. Compose validation passed. API/worker now512MiB each, dispatcher384MiB, all heaps320MiB; dispatcher provider dispatch remains false. All three deliberately retain the functionally verified `19081e96` image above: `bb7592c8` changes only Compose/test. Its private Compose backup is `/opt/nexedu/backups/pre-quality-worker-512m-compose.yml`. Post-recreate inspection showed restart0/OOMfalse for all three roles; kernel inspection recorded no new OOM in that observation window.

All three authenticated artifact reads after worker recreation returned200/AVAILABLE sequentially. A concurrent three-artifact read immediately after recreation returned503 for all three; later single/sequential reads passed without process restarts. The503 cause is not established by those observations and was not silently classified as provider timeout or a load PASS. Final host available memory was137MiB. No extra inference was dispatched after the three-case envelope closed; the larger worker cap has not been qualified under a fresh inference/load campaign. No nine-case requalification, DDL experiment, memory/latency benchmark or human usefulness claim is made.

Final owner readback: Catalog `canonical|7|PUBLISHED`. All three RUN_COMPANION, three RUN_CHILD and three JOIN_CHILD outbox deliveries are COMPLETE; no running run/child remained before worker recreation. Final CPM readback shows exactly three ANALYSIS reservations32K and six Main reservations12K, all with effective HIGH/600,000ms and all nine attempts SETTLED. Temporary diagnostics were kept outside the AI container cgroups; production records, artifacts, accounting and recovery backups remain retained.

**Backport/release handoff:** synchronize **e140b52f,95fc5a92,19081e96,bb7592c8** and this ledger back to `binhdevk4` before its next release, in addition to the earlier **61d4aef6/3fe9eb5e** hotfixes and effective ignored PRIMARY32K/600s configuration. No automatic backport, force-push, database reset, credential mutation, source-policy widening beyond the approved legacy repository or edit to unrelated report work occurred. OAuth/Mux and all non-AI images/configuration are preserved. The outcome is targeted routing/coverage/source-admission repair with PostgreSQL evidence verification, **Redis semantic evidence still PARTIAL**, and an explicit capacity limitation.

## 12. Dokploy dashboard off by default — 2026-12-10 23:19 ICT

PO explicitly authorized stopping the unused dashboard to recover RAM, retaining NexEdu serving and enabling the dashboard again only when needed. Executed `sudo docker service scale dokploy=0`; Swarm converged at 0/0. The service, configuration, metadata database and volumes remain retained. `dokploy-postgres` stays 1/1; `dokploy-traefik` keeps running for public routing, HTTPS and ACME. No business container or Docker daemon was stopped.

Memory immediately before/after: available 157→654 MiB, approximately 497 MiB recovered. All 14 NexEdu containers plus Traefik retained identical container IDs, image references, start times and restart counts. Public Web HTTPS returned 200; API root HTTPS returned its unrouted 404 (not an API functional PASS). Authenticated Web/BFF reads for AI capabilities and the PostgreSQL analysis artifact returned 200/INFERENCE_READY and 200/AVAILABLE, respectively. `/`, `/ai` and `/roadmaps` returned 200 after the stop. No new provider inference, payment or OAuth transaction was dispatched; this is targeted serving verification, not an assertion that every feature/load case was rerun.

Normal deployments continue through the existing GitHub Actions/GHCR + SSH/Compose workflow without the Dokploy UI. If dashboard access is needed, run `sudo docker service scale dokploy=1`, wait for the task to be ready and reopen the private SSH tunnel from §9.6; resolve its current task IP again. Stop only the dashboard with `sudo docker service scale dokploy=0` after use. Preserve Traefik, Docker, networks, databases and volumes. Do not use uninstall, Swarm leave, stack removal or pruning as a substitute for this reversible stop.

Private pre-stop state/restore command: `/opt/nexedu/backups/dokploy-dashboard-before-stop-20261210T161853Z.json`. Dashboard/API and its own scheduled operations are unavailable while replicas are zero. The saved Swarm desired state is zero, so routine app updates must not implicitly re-enable the dashboard.

## 13. PO closure and Development branch handoff — 11/12/2026

**SSRC: CLOSED BY PO.** Stop SSRC research, development, expansion and pending LIVE/demo work; preserve scientific records, adverse results, accounting/UNKNOWN and the deployed functional baseline. This is a workstream decision, not a runtime capability removal. [Current authority](../../AGENT-POLICY.md#po-closure-and-branch-direction--2026-12-11) supersedes historical continuation/deployment permissions above.

**Authorized sequence:** review the existing dirty documentation and eight deployed hotfix commits; commit the reviewed documentation on `deploy`; fast-forward `binhdevk4` from `339f4757` to the completed `deploy` tip; verify source identity and focused regressions; leave `binhdevk4` checked out. Develop remaining NexEdu corrections there under individual task scope. Reverse synchronization to `deploy` and Production deployment require a new PO request. No push, Production access/redeploy, schema/data/config mutation or provider/SSRC execution is part of this handoff.

**Preservation/review baseline:** fetched origin refs matched both local branches; `binhdevk4...deploy` was `0/8`, with deployed tip `0947a72e`. The eight retained commits are `61d4aef6`, `3fe9eb5e`, `8c4d590c`, `e140b52f`, `95fc5a92`, `19081e96`, `bb7592c8`, `0947a72e`. They preserve 600-second Analyst routing/profile bounds, evidence coverage and attribution repairs, and 512MiB AI API/worker memory headroom. Existing ignored Production configuration and the §12 dashboard-off state are retained, not re-applied or copied into Git.

**Document boundaries:** the four pre-existing dirty files are documentation only; their historical evidence is retained. The duplicate appended ARCH-020 registry entry (outdated eight-page source/29-slide current claim) was removed in favor of the existing detailed entry and dated RPT-039 checkpoint. Closure is recorded in tracked policy/product/AI/deployment/report entrypoints and annotated in 25 ignored local SSRC plan/checkpoint/README files. Existing ignore rules remain; no research archive, manuscript, frozen source snapshot or evidence artifact is force-added or rewritten. Google Docs/Slides were not edited or revalidated in this task.

**Verification scope:** local offline unit/contract regressions plus TypeScript checks; these do not establish new provider, Development E2E, Production or scientific acceptance. No database fixtures or provider calls are needed for these checks. Initial focused AI regression: five files, 124/124 tests PASS; AI `tsc --noEmit` exit 0. Initial architecture/tooling run: 23 files PASS, one file FAIL, 250/251 tests PASS; `auth-process-runtime.test.ts` rejected root-process identity with `AUTH_PROCESS_ROOT_IDENTITY_UNVERIFIED`. Investigation/final verification follows below; the first failure remains part of the record.

### 13.1 Regression and source review before commit

Environment: existing Windows checkout, Node `v24.11.1`, pnpm `8.15.0`; source `0947a72e` plus the documentation-only closure diff. The following commands exited 0:

| Check | Command | Result and boundary |
|---|---|---|
| Deployed hotfix regression | `pnpm exec vitest run services/ai-service/test/unified-ai/criterion-analyst.test.ts services/ai-service/test/unified-ai/unified-companion.test.ts services/ai-service/test/unified-ai/unified-workspace.test.ts services/ai-service/test/agent-core/policies/canonical-routes.test.ts services/ai-service/test/learning-research/research-publisher-v2.test.ts --maxWorkers=2` | 5 files, 124/124 unit tests PASS; mock/fixture evidence only |
| Shared-reader and execution compatibility | `pnpm exec vitest run services/ai-service/test/learning-research/research-foundation.test.ts services/ai-service/test/learning-research/research-quality.test.ts services/ai-service/test/learning-research/criterion-evidence-verifier.test.ts services/ai-service/test/unified-ai/unified-run.test.ts services/ai-service/test/unified-ai/unified-context.test.ts --maxWorkers=2` | 5 files, 143/143 unit tests PASS; existing integrated behavior, no research rerun |
| Architecture/tooling rerun | `pnpm test:architecture` | 24 files, 251/251 PASS; offline architecture/contracts and local process fixture |
| Isolated initial failure | `pnpm exec vitest run tests/tooling/auth-process-runtime.test.ts --maxWorkers=1` | 2/2 PASS; actual local ephemeral process fixture, no Auth/DB target |
| AI compile | `pnpm --filter @lms/ai-service exec tsc --noEmit` | PASS; no emitted build or runtime restart |
| Git object integrity | `git fsck --no-dangling` | PASS |
| Diff hygiene | `git diff --check` | PASS |

The Auth tooling file and its runtime implementation are identical on the two branches. Its fixture deliberately causes all wrapper processes to exit while Windows captures ownership through asynchronous PowerShell snapshots; under the initial concurrent AI/typecheck/tooling load, the root had no captured identity. Isolated and full-suite reruns passed without changing test/code/guards. Retain this timing-sensitive test risk; do not weaken the identity refusal or call the initial failure a functional regression proven fixed.

Closure self-check confirmed 12 tracked changed documents, 25 ignored local closure annotations, visible top-of-file notices and valid canonical policy links. Existing authority bodies are preserved after removing the inserted notice. No source/schema/migration/dependency/security contract was changed by this task. Existing Production limitations from §11 (including Redis semantic evidence PARTIAL and constrained simultaneous Main/Analyst capacity) remain; the handoff does not regrade them.

Independent source review approved `339f4757..0947a72e` for the authorized local commit/synchronization, finding no blocking regression in Main/acquisition/source-reader/Analyst routing, evidence verification, allowlist/rights, attribution and fail-closed paths. Two non-blocking baseline risks remain: the shared DeepSeek profile's 600-second upper bound also applies to other bound task classes, including grounded chat/study turns; and AI API plus worker now each permit 512MiB on the constrained host, without broad load qualification. Future task-specific timeout/capacity changes need their own scope and verification; neither is introduced in this closure task.

### 13.2 Completed local synchronization

Committed the 12 reviewed tracked documents on `deploy` as `0bfc0c99` (`docs: close SSRC by PO and preserve deployment handoff`). Independent review gave **APPROVE** for both source and closure documentation, with no blocking findings. A second fetch confirmed no intervening remote changes. `git switch binhdevk4` followed by `git merge --ff-only deploy` advanced `339f4757` to `0bfc0c99` with no conflicts, retaining all eight deployed commits and identical trees at both tips.

Fresh checks on the merged `binhdevk4` tree: all ten AI regression files from §13.1 in one Vitest command **267/267 PASS**; `pnpm test:architecture` **251/251 PASS**, 24 files; AI `tsc --noEmit` exit 0; `git diff --check` and exact `deploy` tree comparison exit 0. Together these are 518 distinct regression tests, with no skipped tests in these runs. The initial process-fixture failure and existing functional/load limitations remain recorded above.

This completion record is committed on `binhdevk4` only; `deploy` remains at `0bfc0c99`. The resulting branch difference is this handoff record, with no application/test/config difference. Working branch remains `binhdevk4`; no branch is pushed and no reverse sync or Production deployment occurs. The 25 ignored local closure annotations remain outside Git.


## Observability trên VPS Production 8 GB

Từ 13/12/2026, Production dùng `MONITORING_MODE=full` và `OTEL_SDK_DISABLED=false`. Script triển khai chạy các dịch vụ nghiệp vụ trước, sau đó bật profile `monitoring` riêng. Nếu thiếu cấu hình Grafana hoặc bước OBS lỗi, kiểm tra cảnh báo trước khi nghiệm thu Monitoring. Các dịch vụ nghiệp vụ tiếp tục chạy. Giữ file `observability/.env.production` quyền 600 với tài khoản Grafana đã cấu hình.

Docker khởi động lại bốn container theo `unless-stopped`. Khi thiếu tài nguyên, chạy một trong hai lệnh sau trên VPS. Lệnh dừng giữ nguyên volumes và có hiệu lực qua reboot cho đến khi bật lại hoặc deploy full.

```sh
sudo docker stop nexedu-otel-collector-1 nexedu-prometheus-1 nexedu-jaeger-1 nexedu-grafana-1
sudo docker start nexedu-jaeger-1 nexedu-prometheus-1 nexedu-grafana-1 nexedu-otel-collector-1
```

Kiểm tra `/admin/system` bằng tài khoản Admin. Khi OBS tắt, giao diện báo chưa kết nối. Khi bật lại, kiểm tra thời gian cập nhật và số tiến trình gửi telemetry. Các cổng OBS chỉ bind loopback. Không mở firewall cho chúng. Nút mở dashboard dùng HTTPS cùng domain tại `/grafana/`. Traefik kiểm tra phiên NexEdu Admin qua Web, bỏ cookie và Authorization trước khi chuyển yêu cầu đến Grafana. Tài khoản Grafana tự cấp có quyền Viewer. Web vẫn kiểm tra sức khỏe qua mạng Docker riêng.

Khi tạo lại Traefik, đối chiếu `GRAFANA_PROXY_IP` trong `.env.production` với IP riêng do lệnh dưới trả về. Nếu IP đổi, cập nhật đúng một địa chỉ rồi áp dụng lại riêng service Grafana. Không cho phép cả subnet.

```sh
sudo docker inspect dokploy-traefik --format '{{(index .NetworkSettings.Networks "dokploy-network").IPAddress}}'
```

Development giữ `pnpm dev` và `pnpm dev:all`. Không cần Docker local cho Monitoring Production.

## Mux Signed Playback trên nexedu.click — 13/12/2026

Platform tạo asset với policy `signed`. Sau khi kiểm tra quyền, Platform đọc
`MUX_PLAYBACK_RESTRICTION_ID` và ký claim `playback_restriction_id` cho từng JWT.
Web chuyển Playback ID và token cho Mux Player. Danh sách domain nằm tại Mux.
Thay restriction ID chỉ ảnh hưởng token cấp sau khi Platform nạp cấu hình mới.
Giữ nguyên asset, Playback ID, signing key, enrollment và phiên bản bài học.

Trong lần đối chứng trên draft riêng tư, restriction dùng chung với Development
trả 403 `E184-2` trên HLS dù API Mux đã liệt kê cả `localhost` và `nexedu.click`.
Với cùng signer, video và trình duyệt, restriction riêng cho `nexedu.click`
trả playlist 200 và phát hết video. Chưa xác nhận cơ chế cache nội bộ của Mux.

**Chờ PO phê duyệt áp dụng.** Kiểm tra lại playlist với token mới trước khi đổi.
Nếu vẫn lỗi, sao lưu cấu hình Platform và chỉ đổi `MUX_PLAYBACK_RESTRICTION_ID`
trong file do `PLATFORM_ENV_FILE` trỏ tới (mặc định `services/platform-service/.env.production`).
Chọn restriction đã đối chứng trong đúng Mux environment, chỉ cho `nexedu.click`,
giữ `allow_no_referrer` tắt. Giữ nguyên cấu hình Development. Nạp lại riêng
`platform-service` và kiểm tra health. Nếu phát sinh hồi quy, khôi phục ID cũ
và nạp lại cùng service.

Kiểm tra Creator Studio với phiên mới, playlist có token trả 200 và thời gian phát tăng.
Kiểm tra Learner trên video đã phát hành mà tài khoản có quyền đúng phiên bản.
Giữ draft kiểm thử riêng tư. Khách và người không có quyền phải bị từ chối cấp token.
Không ghi JWT, URL có chữ ký hoặc khóa vào log.

## Nghiệm thu kỹ thuật trước khi công khai — 15/12/2026

**Giữ repository ở chế độ Private để PO quyết định quyền công khai tài liệu lịch sử.** Đợt này thực hiện trên bản làm việc của `binhdevk4` tại `bcfdd590`. Giữ nguyên lịch sử Git, README, ảnh kiến trúc V1, cấu hình ứng dụng, SSH key, AI provider và Actions artifacts.

### PostgreSQL và trạng thái dịch vụ

- Đã thay riêng mật khẩu quản trị của cụm PostgreSQL chứa Catalog trên Production và Development. Trước khi ghi, đã xác nhận đường quản trị nội bộ, kiểm tra tính toàn vẹn bản sao vật lý Production và chạy `node scripts/assert-development-env.mjs --service course --connect` cho Development. Không chạy migration hay phục hồi dữ liệu.
- Đã xác thực kết nối mới qua TCP yêu cầu SCRAM trên từng cụm. Đọc lại cấu hình migration Development và bản lưu quản trị Production để kiểm tra. Các role, quyền sở hữu database và đối tượng Catalog, ACL, quyền mặc định cùng số bản ghi migration khớp trước và sau thay đổi. Không thử lại mật khẩu đã lộ.
- Production giữ nguyên 20 container, gồm 15 container có healthcheck đạt và 5 container đang chạy không có healthcheck. Cả sáu dịch vụ backend đạt kiểm tra readiness. Trang chủ, danh sách khóa học và lộ trình trả HTTP 200. Không cần triển khai lại.
- Khi phục hồi từ bản sao cũ, phải cập nhật thông tin xác thực trước khi mở kết nối. Không khôi phục mật khẩu lịch sử từ bản lưu cấu hình hoặc bản sao vật lý.

### Source và quyền riêng tư

- Đã thay số điện thoại trong fixture SePay bằng dữ liệu giả, giữ nguyên kiểm tra mã đơn hàng. Chạy `pnpm exec vitest run --no-file-parallelism services/payment-service/test/lib/sepay.test.ts tests/tooling/development-identities.test.ts services/auth-service/test/auth/admin-sync.service.test.ts tests/tooling/production-deployment.test.ts tests/tooling/deployment-runtime-contract.test.ts tests/tooling/development-targets.test.ts` trên Development. Mã thoát 0, 99/99 kiểm thử đạt trong 6 tệp, không bỏ qua bài nào.
- Không còn tệp CV hoặc báo cáo thực tập dạng PDF/DOCX trong bản làm việc. Kiểm tra theo các định danh đã xác định không tìm thấy số điện thoại và email của CV, mã sinh viên đã rà soát hoặc email quản trị thật trong nội dung tệp. Bản PNG kiến trúc trùng với hình V1 đã duyệt.
- **Chưa nghiệm thu công khai.** Các phiên bản cũ vẫn chứa CV, phiếu đăng ký đề tài, báo cáo thực tập và ảnh minh họa tài khoản. Cần xác nhận quyền phân phối, đặc biệt với tài liệu có mã sinh viên ngoài nhóm và ảnh chưa rõ nguồn dữ liệu. Chưa kiểm chứng lại toàn bộ luồng nghiệp vụ, khôi phục backup hoặc quyền phân phối từng nội dung media.

<a id="public-readiness-20261215"></a>
## 15/12/2026 · Nghiệm thu lọc lịch sử và redeploy

**NOT READY FOR PUBLIC.** Repository vẫn Private. GitHub còn phục vụ tài liệu cá nhân trong lịch sử cũ qua API có xác thực. Phải giải quyết quyền truy cập này trước khi PO quyết định công khai.

### Git và GitHub

- Đã sao lưu toàn bộ refs vào Git bundle và lưu 19 tệp đang thay đổi cùng bản diff ngoài checkout. Đã kiểm tra bundle, đối chiếu từng tệp và xác minh SHA-256 sau khi giải mã bản sao lưu bằng tài khoản Windows hiện tại.
- Dùng git-filter-repo loại 60 blob gồm tệp người dùng từng tải lên, phiếu đăng ký và trạng thái phiên tạm. Che dữ liệu nhận diện, thông tin vận hành và credential cũ trong 65 phiên bản tệp. Giữ các fixture và media dùng chung với ứng dụng.
- Đối chiếu 471 commit trước và sau lọc, gồm 107 merge. Giữ 4 tác giả, người commit, thời gian, nội dung thông điệp và quan hệ cha con. Có 470 SHA thay đổi và 82 chữ ký cũ không còn hiệu lực. Cả 8.941 chênh lệch tệp đều thuộc danh sách lọc. Cây phát hành, README và ảnh kiến trúc V1 khớp bản đã duyệt trước khi lọc.
- Đã push atomic với lease theo SHA từng nhánh. Khi phát hành, `main`, `binhdevk4` và `deploy` cùng ở `a2da0798`. Hai nhánh riêng vẫn giữ công việc của thành viên tại `minhzu` (`97dac29e`) và `refactor/nexedu-backend-modularization-20261108` (`429e8aa8`). Không có tag. Bản nghiệm thu chỉ bổ sung tài liệu trên main và binhdevk4.
- Quét lại các nhánh không thấy 60 blob đã loại, 65 bản gốc đã thay thế, định danh đã biết trong nội dung tệp hay mẫu khóa riêng, DeepSeek và GitHub đã kiểm tra. Vẫn giữ metadata tác giả. Kiểm thử liên quan đạt 99/99 trước và sau lọc. Backend architecture đạt trên 4 nhánh. [CI nhánh refactor](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/49501405591) lỗi typecheck Auth, gồm TS2307 và TS2339. Đầu nhánh đó chỉ thay dữ liệu test Payment. Chưa sửa lỗi ngoài phạm vi.

### Production

- [Release 49501404737](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/49501404737) đã xác minh gói schema và build 7 image. Đã kiểm tra digest artifact, revision image, cấu hình Compose và sao lưu cấu hình cũ trên VPS. Chỉ đổi 7 digest, triển khai theo nhóm 11 container ứng dụng. Không chạy migration hoặc thay credential.
- Auth trả 502 qua Kong sau khi đổi container dù gọi trực tiếp từ mạng gateway trả 200. Reload không khắc phục. Đã restart riêng Kong, sau đó kiểm tra Auth qua gateway nội bộ 8/8 lần đạt và endpoint bên ngoài trả 200.
- Sau triển khai, 15 container healthy và 5 running. Cả 6 backend trả ready. Không có restart tự động của ứng dụng hoặc lỗi nghiêm trọng trong mẫu log đã kiểm tra. Giữ nguyên ID 9 container hạ tầng, mounts, cấu hình môi trường ứng dụng và tệp credential PostgreSQL. Số lượng khóa học, bài học và lộ trình tác giả khớp trước và sau.
- Trang chủ, khóa học, lộ trình, gateway, Auth, danh sách và chi tiết khóa học, dữ liệu lộ trình và hai API tìm kiếm đều phản hồi thành công. Chỉ kiểm tra đọc, không tạo giao dịch, đăng nhập tài khoản thật hay gọi AI trả phí.
- Nếu cần rollback, dùng 7 digest trước triển khai đã lưu trên VPS, kiểm tra Compose và tạo lại nhóm ứng dụng bị ảnh hưởng với `--no-deps`. Giữ dữ liệu và cấu hình hiện hành. Kiểm tra lại đường qua Kong và các endpoint công khai.

### Điều kiện mở Public

Cả 73 PR head vẫn trỏ tới lịch sử trước khi lọc. Ít nhất 68 PR có tổ tiên chứa tài liệu cá nhân. Với tài khoản có quyền đọc, cả 8 đối tượng cũ được kiểm tra vẫn phản hồi thành công với HEAD. Đây là kiểm tra trong repository Private, chưa xác minh quyền truy cập ẩn danh khi Public.

PO cần yêu cầu [GitHub Support xử lý PR refs, cache và thu gom object](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository), sau đó kiểm tra lại các SHA cũ bằng tài khoản có quyền và đối chiếu một tệp hiện hành làm mẫu. Chỉ mở Public sau khi tài liệu nhạy cảm không còn truy cập được và PO đồng ý. Giữ riêng các bản sao cũ, reflog, worktree và bản sao lưu. Thành viên làm theo [hướng dẫn đồng bộ](../development/GIT-HISTORY-SYNC.md) trước khi push. Không thay đổi Actions artifacts hiện hữu.

## 15/12/2026 · Batch 02 · Rút tiền của Creator

Đã triển khai [Payment và Web 3c29a8a9](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/49523622875), sau đó cập nhật riêng [Web 864c3a3a](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/49526051378) để nhận diện cả [hai tên Sacombank](https://www.sacombank.com.vn/trang-chu/tin-tuc/tin-sacombank/2026/sacombank-doi-ten-thanh-ngan-hang-sai-gon-tai-loc.html). Đã lưu và đối chiếu cấu hình trước mỗi lần thay đổi trên VPS. Không chạy migration hay ghi dữ liệu tài chính.

- **Creator** — Kiểm tra trên nexedu.click sau F5, sửa tạm một trường và tải lại. Trạng thái đã lưu và thay đổi chưa lưu hiển thị đúng. Mức rút từ 50.000 đồng đến số dư khả dụng, tối đa 10 triệu đồng mỗi yêu cầu. Chỉ tạo tiếp sau khi yêu cầu đang mở đã kết thúc và còn đủ số dư.
- **Admin** — Xem tài khoản bằng quyền chuyên biệt, ghi audit trước khi trả dữ liệu và cấm cache. VietQR tạo tại trình duyệt cho lượt chuyển hợp lệ của người thao tác. Đối chiếu QR với tài khoản đã chốt, số tiền và mã tham chiếu. Khi ẩn tài khoản, QR biến mất. Thao tác xem giữ trống mã giao dịch, chưa đánh dấu ghi nợ và chưa cho phép xác nhận chi. Vẫn cần xác thực và chứng từ hợp lệ để hoàn tất.
- **Đối chiếu** — Kiểm tra 76 đơn, 52 khoản thu, 6 yêu cầu, 1 lượt chuyển, 14 phân bổ, 2 hồ sơ ngân hàng, 24 giao dịch nhà cung cấp và 7 hoàn tiền. Kết quả băm trước và sau giống nhau. Các khoản giữ chỗ khớp giá trị yêu cầu.
- **Giới hạn nghiệm thu** — Payment 357/357 kiểm thử ngoài DB. Web toàn bộ 1.151/1.153, còn hai lỗi ngoài phạm vi ở /livez và khoảng cách Creator Paths. Kiểm thử tập trung cho hồ sơ, quyền xem và QR đạt. Không chạy E2E ghi dữ liệu hay thử giao dịch ngân hàng.
- **Số dư** — 1.751.400 đồng đang được giữ cho yêu cầu đã duyệt, còn 0 đồng khả dụng. Không nạp thêm vì doanh thu thử và thật đi chung sổ cái đủ điều kiện chi trả. [SePay Test Mode](https://developer.sepay.vn/vi/tien-ich-khac/test-mode/mo-phong-giao-dich) hỗ trợ mô phỏng chiều chi. Webhook NexEdu hiện chỉ tiếp nhận chiều thu. QR và sự kiện mô phỏng không chứng minh đã ghi nợ. Giữ nguyên yêu cầu để PO kiểm tra.

## 15/12/2026 · Batch 02.1 · Rút tiền Creator

**Đã triển khai, nghiệm thu một phần.** [Bản phát hành 31bfd489](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/49533197212) chạy trên Web, Payment và Platform. Cả ba container healthy, đúng revision, không restart sau khi tạo lại. Trước thay đổi đã sao lưu cấu hình và chín bảng nghiệp vụ Payment trong thư mục riêng trên VPS, đối chiếu SHA-256 trước và sau. Không đổi khóa, webhook, chế độ SePay hay schema.

### Quyết định

Chọn **VietQR động và xác nhận thủ công**. Với khoản chi thật đủ điều kiện, QR tạo trên trình duyệt từ thông tin chốt ở lượt chuyển. Admin phải kiểm tra chứng từ và xác thực lại. Phương án này cần người đối chiếu, có thể chậm và phải xử lý riêng khi chưa rõ kết quả. Với nguồn mô phỏng, không hiển thị QR chuyển tiền thật. Admin nhập mã tham chiếu và Payment tra cứu [API giao dịch SePay](https://developer.sepay.vn/vi/sepay-api/v2/giao-dich/danh-sach) ở Sandbox trước khi ghi nhận. Mã tham chiếu, tài khoản nguồn, chiều chi, số tiền và nội dung riêng của lượt chuyển phải khớp đúng một giao dịch.

[Webhook chiều chi](https://developer.sepay.vn/vi/sepay-webhooks/tao-webhook) có thể giảm thao tác nhập liệu. Tuy nhiên, [cấu trúc giao dịch SePay](https://developer.sepay.vn/vi/tien-ich-khac/test-mode/mo-phong-giao-dich) không đủ để xác minh độc lập người thụ hưởng. Tự tất toán sẽ cần xử lý thêm trường hợp gửi lại, đến muộn, thiếu mã hoặc sai người nhận. Giữ webhook đang hoạt động chỉ nhận tiền vào, HMAC-SHA256, đúng tài khoản Sandbox và đường dẫn NexEdu. API Sandbox trả 200. Cả hai trình duyệt dừng trước biểu mẫu đăng nhập Dashboard ở trang xác minh tự động. Chưa kiểm tra được giao diện Dashboard.

### Nguồn tiền và kết quả trên Production

- Đơn mới ghi chế độ tại sự kiện PAYMENT_VERIFIED sau khi kiểm tra chữ ký. Payment kiểm tra sự kiện, biên nhận và nhật ký webhook trước khi tính số dư, giữ chỗ FIFO, bắt đầu và xác nhận chi. Không dùng tiền khác chế độ hoặc chưa rõ nguồn. Khoản mô phỏng có dấu riêng trong bằng chứng xác thực, sự kiện, audit và thông báo, được loại khỏi sổ chi ngân hàng. Lịch sử yêu cầu vẫn dùng trạng thái nghiệp vụ chung.
- Yêu cầu cũ giữ 1.751.400đ. Bốn đơn có tổng thu nhập 1.677.200đ khớp API Sandbox theo tham chiếu, số tiền, tài khoản và mã đơn. Hai đơn còn lại 74.200đ khớp metadata khởi tạo và hoàn tất của bộ dữ liệu tài chính, không có biên nhận ngân hàng. Đã thêm đúng sáu sự kiện PAYOUT_SOURCE_VERIFIED qua Payment sau khi kiểm tra số tiền, tỷ lệ, chủ sở hữu và hoàn tiền. Chạy lại kiểm tra không phát sinh sự kiện mới.
- Học viên đăng nhập qua trình duyệt, mua hai lộ trình 799.000đ và 399.000đ. Mỗi lần [mô phỏng tiền vào](https://developer.sepay.vn/en/agents/cli/sandbox) trả 201, đúng một webhook hợp lệ và một biên nhận cho mỗi đơn. Cả hai đơn COMPLETED, thu nhập AVAILABLE lần lượt 559.300đ và 279.300đ. Đơn trước triển khai hết hạn và không ghi thu. Sau tải lại, học viên thấy nút tiếp tục học. Đã đăng nhập đúng Creator và xác nhận 838.600đ khả dụng. Không nhân bản đơn, cấp quyền cho người học ngoài phạm vi hay tự cộng số dư để đạt 10 triệu.
- Admin mở đúng yêu cầu đã duyệt. Có cảnh báo không chuyển tiền thật, nội dung riêng của lượt, không có QR, mã tham chiếu trống, chưa chọn xác nhận và nút hoàn tất bị khóa. Đã tạo **một** giao dịch tiền ra trên Sandbox, HTTP 201. Lần đọc đầu chưa xác minh được. Bốn lần đọc lại bằng hàm kiểm tra đang chạy trên Production khớp, đổi số tiền hoặc nội dung đều bị từ chối. Không tạo lại giao dịch.
- **Chưa tất toán.** QR thật từng hiển thị ở Batch 02. Sandbox không xác nhận được có lệnh chuyển thật hay lệnh đang chờ tại ngân hàng. Giữ APPROVED, một lượt IN_PROGRESS, sáu phân bổ RESERVED. Người duyệt cũng là người bắt đầu lượt chuyển, cần Admin thứ hai có quyền chi trả. Chưa có bằng chứng E2E xác thực lần cuối, thông báo hoàn tất và rút lần tiếp theo. Tổng cuối kỳ 79 đơn, không còn đơn chờ, 54 khoản thu, 26 giao dịch nhà cung cấp, 6 yêu cầu, 1 lượt chuyển và 14 phân bổ.
- **Ảnh hưởng dữ liệu cũ.** 35 khoản của 16 Creator khác còn tổng 1.666.000đ chưa có dấu nguồn theo quy tắc mới. Sổ gốc không thay đổi. Phần chưa xác minh không được rút cho đến khi đối chiếu nguồn. Chưa thực hiện phân loại lại các tài khoản khác.

### Hướng dẫn PO

1. Với lượt hiện có, kiểm tra ngân hàng đã dùng với QR cũ. Nếu có lệnh thật hoặc chưa chắc chắn, giữ nguyên để đối soát. **Không quét QR, không mô phỏng lại.**
2. Nếu chắc chắn không có lệnh thật hay đang chờ, mở SePay Test Mode, tìm giao dịch chiều chi 1.751.400đ đã tạo. Đối chiếu nội dung với lượt trên [Admin](https://nexedu.click/admin/payouts). Admin khác người duyệt nhập mã tham chiếu của giao dịch, kiểm tra số tiền, chọn xác nhận và xác thực lại. Khi chưa khớp, tải lại giao dịch hiện có.
3. Sau khi thấy yêu cầu đã hoàn tất, vào [thu nhập Creator](https://nexedu.click/creator/studio/settings), kiểm tra tài khoản nhận tiền rồi rút 500.000đ. Với số dư hiện tại sẽ còn 338.600đ sau khi giữ chỗ. Để rút thêm 500.000đ cần ít nhất 161.400đ doanh thu ròng mới. Mỗi lần chỉ có một yêu cầu mở.
4. Với yêu cầu mới, Admin duyệt, bắt đầu mô phỏng, chọn tiền ra trên SePay Test Mode và nhập đúng số tiền, nội dung của lượt mới. Kiểm tra lịch sử trước mỗi thao tác. Dùng Admin thứ hai xác nhận như bước 2. Muốn bổ sung doanh thu, dùng tài khoản học viên được phép mua nội dung chưa sở hữu, mô phỏng tiền vào đúng mã đơn và số tiền, kiểm tra mở khóa và thu nhập trước khi rút.

### Kiểm thử

Web chạy pnpm test đạt 1.156/1.156 và tsc --noEmit đạt. Hai lỗi Batch 02 do kỳ vọng cũ của /livez và khoảng cách Creator Paths, chỉ sửa kiểm thử. Payment build đạt, Vitest ngoài DB với --maxWorkers=2 đạt 374/374 sau khi kiểm thử dừng dịch vụ từng timeout khi chạy đồng thời. Kiểm thử đối soát trên DB Development có xác minh đích đạt 1/1, mô phỏng quyền Auth và chế độ giao dịch. Kafka 21/21 và Platform 395/395. Các lệnh đạt trả mã 0. Hai lần kiểm tra kiến trúc trên GitHub Actions đều thành công. Không nghiệm thu chuyển khoản thật.

## 15/12/2026 · Chốt Batch 02 và 02.1 · Creator Payout

**Kết quả cuối thay thế trạng thái chờ và hướng dẫn ở lần kiểm tra trước.** Creator thanhbinhfit có **9.981.100đ khả dụng từ nguồn Sandbox**, không còn yêu cầu mở. Không tạo lại ba giao dịch đã hoàn tất. Không chuyển tiền thật, không chuyển Live, không sửa khóa, cấu hình webhook hay schema.

### Đối soát Production

- PO đã kiểm tra ngân hàng và xác nhận không có giao dịch thật hoặc lệnh đang chờ cho 1.751.400đ. Admin thứ hai dùng đúng giao dịch Sandbox đã có cho lượt đang xử lý. Sáu phân bổ đã tất toán. Không tạo lại lượt chi hay ghi thêm doanh thu cho khoản này.
- Trên nexedu.click, Creator rút 500.000đ, sau đó tạo được yêu cầu mới 700.000đ. Mỗi lần Admin duyệt, Admin khác xử lý và xác thực lại. Cả ba yêu cầu PAID đều có dấu mô phỏng, bằng chứng xác thực và đúng một lượt SETTLED. Đối chiếu API Sandbox theo tài khoản nguồn, chiều chi, số tiền, nội dung và tham chiếu riêng của từng lượt. Tổng 10 phân bổ SETTLED khớp 2.951.400đ.
- 13 tài khoản có sẵn trong bộ dữ liệu kiểm thử mua 25 lộ trình chưa sở hữu qua trình duyệt (12 đơn 799.000đ và 13 đơn 399.000đ). Mỗi đơn COMPLETED khớp một giao dịch Sandbox tiền vào, một webhook hoàn tất, một biên nhận và một bản ghi cấp quyền Learning. Một lần tạo mô phỏng chưa thành công, đã kiểm tra không có giao dịch hay biên nhận trước khi gửi lại cho cùng đơn. Không sửa số dư hoặc ledger bằng tay.
- Đầu kỳ 838.600đ khả dụng đã loại khoản đang giữ 1.751.400đ. Cộng 10.342.500đ thu nhập mới theo tỷ lệ 70%, trừ 500.000đ và 700.000đ còn **9.981.100đ**. Không trừ lại khoản giữ cũ.

### Cách trải nghiệm an toàn

1. Trong [cài đặt Creator](https://nexedu.click/creator/studio/settings), kiểm tra tài khoản nhận, số dư và lịch sử. Tạo một yêu cầu từ 500.000đ đến 1.000.000đ. Chỉ mở một yêu cầu mỗi lần.
2. Admin duyệt tại [quản lý rút tiền](https://nexedu.click/admin/payouts). Dùng Admin khác có quyền chi trả để bắt đầu mô phỏng. Nếu thấy QR chuyển khoản thật, sai nguồn, có lệnh ngân hàng hoặc chưa rõ kết quả thì dừng để đối soát.
3. Trong SePay Test Mode, tìm theo nội dung riêng của lượt. Chỉ khi chưa có giao dịch mới mô phỏng tiền ra đúng tài khoản, số tiền và nội dung. Sao chép mã tham chiếu vào NexEdu, kiểm tra xác nhận và xác thực lại. Nếu xác minh chưa thành công, kiểm tra lại giao dịch đã có trước khi thao tác tiếp.
4. Kiểm tra trạng thái “Đã mô phỏng chi trả” trên cả hai màn hình rồi tạo yêu cầu mới. Muốn bổ sung doanh thu, dùng tài khoản học viên kiểm thử được phép mua lộ trình chưa sở hữu, mô phỏng tiền vào theo mã đơn và số tiền, kiểm tra mở khóa và doanh thu.

### Phát hành và giới hạn

Giữ phương án 1. VietQR động chỉ dành cho nguồn thật đủ điều kiện. Sandbox dùng xác nhận thủ công và [tra cứu giao dịch SePay](https://developer.sepay.vn/vi/sepay-api/v2/giao-dich/danh-sach). Cách này cần hai người thao tác, giữ được bước kiểm tra độc lập. Webhook chiều chi tự động chưa đủ bằng chứng xác minh người thụ hưởng và đòi hỏi xử lý thêm sự kiện trùng hoặc đến muộn. Webhook chiều thu giữ nguyên.

Đã kiểm tra SHA-256 bản sao lưu cấu hình và chín bảng Payment trước khi triển khai. [Bản phát hành 8d4e4016](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/49542321063) và hai lượt kiểm tra kiến trúc đạt. Chỉ cập nhật Web và Payment theo digest, cả hai healthy và đúng revision. Chu trình giao dịch chạy trên 31bfd489. Sau khi cập nhật lịch sử trên 8d4e4016, trình duyệt Creator hiện đúng số dư, nút gửi yêu cầu hoạt động và ba dòng lịch sử ghi ngày mô phỏng. Admin thấy ba dòng tương ứng, chi tiết 700.000đ ghi rõ không chuyển tiền thật và không có QR.

Web đạt 1.157/1.157 và kiểm tra TypeScript. Hai lỗi kỳ vọng cũ của Batch 02 đã được xử lý từ lần trước. Payment build đạt, 375/375 kiểm thử ngoài DB khi chạy tuần tự sau một lần timeout lúc dừng dịch vụ khi chạy song song. Kiểm thử đối soát trên DB Development đạt 1/1. Không kiểm thử ngân hàng thật. Dashboard SePay vẫn vướng bước xác minh trình duyệt, bằng chứng giao dịch lấy từ API Sandbox. Giữ nguyên giới hạn với 35 khoản chưa rõ nguồn của 16 Creator khác.

<a id="production-verification-20261215"></a>
## 15/12/2026 · Nghiệm thu Production sau redeploy

**Đạt trong phạm vi đã kiểm tra.** Bản `a2da0798` hoạt động ổn định tại lần kiểm tra cuối lúc 16 giờ 20 ICT. Không phát hiện hồi quy mới cần sửa hoặc redeploy. Kết quả dưới đây bổ sung kiểm tra đăng nhập theo vai trò sau bước triển khai ở trên.

### Kiểm tra thực tế qua website và API công khai

| Vai trò | Thao tác và kết quả |
|---|---|
| Guest | Trình duyệt ẩn danh tải trang chủ, danh sách và chi tiết roadmap, danh mục và chi tiết lộ trình Creator. Trang đăng nhập hiển thị biểu mẫu. Truy cập lộ trình cá nhân chuyển đến đăng nhập với đường dẫn quay lại. API danh sách, chi tiết khóa học và tìm kiếm v1/v2 đạt. Ảnh khóa học trên Cloudinary trả HTTP 206 khi đọc một phần. |
| Learner | Đăng nhập tài khoản E2E, đọc phiên, 39 đăng ký học, danh sách lộ trình cá nhân, danh sách hội thoại AI, thông báo và lịch sử 5 đơn hàng. Đã xác nhận không có đơn chờ trước khi đọc lịch sử để tránh kích hoạt xử lý đơn quá hạn. |
| Creator | Đăng nhập E2E, đọc phiên, danh sách 4 khóa học của tài khoản, tổng hợp thu nhập và thông báo. |
| Admin | Theo phê duyệt riêng của PO, đăng nhập một lần bằng tài khoản đã cấu hình. Đọc phiên và thống kê tổng hợp người dùng, khóa học, học tập, hàng đợi lỗi. |

Ba vai trò đăng nhập được kiểm tra qua HTTPS, Kong và các API thực tế. Tất cả thao tác trên trả HTTP 200 và kết quả thành công. Đã kiểm tra trước khi đăng nhập và đăng xuất để tránh ảnh hưởng phiên khác. Cả ba tài khoản còn 0 phiên hoạt động sau đăng xuất. Luồng xác thực chuẩn có ghi phiên, thời điểm đăng nhập và audit. Chưa kiểm tra giao diện sau đăng nhập của từng vai trò.

### Phiên bản và vận hành

- Khớp 20/20 container với Compose, image ID tại máy chủ, command và entrypoint. 11 container ứng dụng khớp 7 digest phát hành và revision. Không có container dừng, OOM hay restart tự động. Có 15 healthy và 5 running không có Docker healthcheck riêng, gồm 4 worker/dispatcher và OTel Collector.
- Cả 6 backend đạt readiness nội bộ. Qua Kong, 7 đường dẫn readiness của Auth, Course, Learning, Payment, Notification, Media và AI đều trả 200 và ready. Media và Notification dùng chung Platform.
- Từ khi Kong khởi động lại lúc 16 giờ 01 phút 39 đến 16 giờ 20 phút 26 ICT, access log có 203 phản hồi 200, hai 404 tại `/` và `/favicon.ico`, không có 5xx. Chưa thấy 502 tái diễn. Log khởi động có cảnh báo giới hạn file descriptor 1024 và chỉ thị user của Nginx. Chưa xác định nguyên nhân gốc của 502 trước đó. Không thấy mẫu lỗi nghiêm trọng trong log 11 container ứng dụng từ khi khởi động.
- Truy vấn chỉ đọc thành công trên cả 6 database nghiệp vụ, không thấy khóa chờ tại thời điểm kiểm tra. Redis Auth và Cache trả PONG, không có kết nối bị từ chối hay key bị đẩy ra. Kafka có 57 topic, 116 partition đủ leader và đồng bộ, 7 nhóm consumer Stable, lag bằng 0 trên 46 offset đã kiểm tra.
- Xác nhận tiến trình riêng cho enrollment, transcription, AI dispatcher và AI worker. Heartbeat AI worker được gia hạn trong Redis theo generation đang ACTIVE. Outbox Learning và Payment đã publish, outbox Auth đã giao. Không thấy trạng thái lỗi mới ở các bảng job đã đối chiếu. Một AI run QUEUED quá hạn trên 24 giờ, các trạng thái FAILED, UNKNOWN và 9 job transcription lỗi đã có trước triển khai. Không chạy lại job.
- Grafana báo database OK. Prometheus có 1/1 target OTel up, không có alert hoạt động. OTel có metric của 10 service/process. Jaeger trả health thành công và liệt kê 9 dịch vụ. Đây là bằng chứng hoạt động tại thời điểm lấy mẫu.

### Giới hạn và điểm cần theo dõi

- SePay đang ở chế độ sandbox đã xác nhận, khớp điều kiện Production Test Mode trong mã nguồn. Google OAuth báo đã cấu hình, email dùng Resend. Chưa thực hiện OAuth, gửi email, thanh toán, webhook, payout, phát video bảo vệ hay gọi AI provider. Không phát sinh yêu cầu provider hoặc webhook mới trong các bảng đã đối chiếu.
- Chưa tạo hoặc sửa nội dung, ghi tiến độ, đăng ký học, cấp chứng chỉ, gửi thông báo, chạy transcription hoặc kích hoạt job mới để kiểm chứng trọn vòng xử lý. Thành công khi đọc danh sách hội thoại chỉ xác nhận đường đọc qua Learning và AI.
- **Cần thu hẹp quyền của AI dispatcher.** Dispatcher đã tắt provider dispatch nhưng vẫn nhận cùng token Cloudflare Workers AI với worker, trái với quy tắc trong Compose. Hash cấu hình môi trường khớp bản trước redeploy. Đề xuất loại riêng token khỏi cấu hình dispatcher sau khi xác nhận phụ thuộc khởi động. Chưa đổi cấu hình hay credential trong lượt nghiệm thu này.

## 15/12/2026 · Batch 02.2 · Đơn giản hóa thanh toán và chi trả

**Đã triển khai và kiểm tra trực tiếp Production.** PO cho phép implementation, kiểm thử/review bằng subagents xHigh, đồng bộ `binhdevk4` và `deploy`, redeploy Production. Không chuyển tiền thật khi kiểm thử.

### Phạm vi và quyết định

- Bỏ QR khỏi giao diện chi trả cho cả nguồn thật và nguồn kiểm thử. QR thanh toán đơn hàng không thuộc thay đổi này. Không dùng cơ chế ẩn/hiện QR chi trả theo nguồn tiền.
- Duyệt yêu cầu chuẩn bị lượt xử lý trong transaction hiện có; giao diện hiển thị tài khoản, số tiền, nội dung và ô nhập mã tham chiếu. Giữ xác thực lại, phân quyền và tách người duyệt/người xác nhận. Yêu cầu đã có lượt dùng lại lượt hiện hữu.
- Dùng trạng thái nghiệp vụ và nhãn dữ liệu kiểm thử rõ ràng; không trình bày kiểm thử như chuyển tiền thật. Giữ kiểm chứng SePay, nguồn tiền, ledger, audit, idempotency và chống chi trùng; không thêm webhook chiều chi, schema hay dependency.
- Trước thay đổi, đã đọc trực tiếp yêu cầu `92211522-0fdd-4c0c-a3f1-e48506babd21`: 200.000đ, APPROVED, một lượt IN_PROGRESS. Ảnh ban đầu có 0 lượt đã cũ. Không tạo lại, không tất toán yêu cầu để lấy bằng chứng UI.

### Kế hoạch nghiệm thu

1. Kiểm thử hồi quy hành vi duyệt và chuẩn bị lượt; bảo vệ nguồn tiền, rollback, replay và quyền xác nhận. Kiểm thử UI/actions và TypeScript; review độc lập diff.
2. Sao lưu cấu hình và đối chiếu dữ liệu Payment trước/sau. Commit/push hai nhánh cùng lịch sử; chờ image release và kiến trúc đạt trước rollout riêng Web/Payment/Platform bằng digest.
3. Kiểm tra trực tiếp UI Admin/Creator trên Production, yêu cầu 200.000đ, trạng thái container/revision và chống phát sinh lượt/giao dịch trùng; cập nhật kết quả thực tế dưới đây.

### Kiểm chứng trước phát hành

- Subagents xHigh triển khai, kiểm thử và review độc lập. Bản `7dd828f3` đã push đồng bộ lên `binhdevk4` và `deploy`.
- Web: 202 file, 1.158/1.158 test; TypeScript đạt; trang Admin payout ESLint không lỗi/cảnh báo. Các file UI liên quan có 8 cảnh báo cũ ngoài phạm vi, không có lỗi. Parent chạy độc lập 20/20 kiểm thử UI/actions tập trung.
- Payment: build đạt; 34 file, 377/377 test ngoài DB; controller 77/77. DB Development thật đã xác minh đích: 2/2 test, gồm nguồn không khớp không đổi yêu cầu, duyệt tạo đúng một lượt, duyệt lặp không tạo thêm và đối soát/mã tham chiếu/idempotency hiện hữu. Auth proof được mô phỏng trong test DB; không gọi ngân hàng/provider.
- Platform: 39/39 test thông báo và build đạt. Thông báo mới dùng ngôn ngữ nghiệp vụ và dấu dữ liệu kiểm thử; không sửa thông báo lịch sử.
- Review độc lập đã chấp thuận cả nguồn đang xử lý: chỉ gắn dấu kiểm thử nếu mọi phân bổ đang giữ đều có nguồn kiểm thử đã xác minh. Không trả thông tin tài khoản ngân hàng trong danh sách Creator.

### Phát hành

[Image release 49552903496](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/49552903496) đạt toàn bộ schema và bảy image. Hai lượt kiểm tra kiến trúc 49552903579 và 49552905393 đạt. Chỉ chọn ba image của `7dd828f3`:

- Web: `sha256:631e470c6e41368602f965695fb96402b8a0e61a9c30f9e2a7d960766a727eba`.
- Payment: `sha256:59b1092dc9259e0a2ff7f214aa6f783cbee7d560f8db10f79a2b4fb961b7233e`.
- Platform: `sha256:c1ca5bc87e2a41e7776c80029d5dc17b129196f3360c5a5cd0035f2eaee1a94b`.

Cấu hình trước rollout lưu riêng tại `/opt/nexedu/backups/batch02-2-20261215/`. Đã đối chiếu cấu hình sau đổi image: chỉ ba giá trị image trên thay đổi, phần còn lại và Compose giữ nguyên. Không chạy migration.

### Nghiệm thu Production sau rollout

- Web, Payment và Platform cùng revision `7dd828f373e8d2e5312f5dda8cd60863445bd7a1`, healthy, restart 0 và OOM false. Compose rollout trả mã 0. Public readiness của Payment, Notification và Media trả 200.
- Creator đăng nhập thật qua Web: khả dụng 9.781.100đ, đang giữ 200.000đ, đã hoàn tất 2.951.400đ. Bốn dòng lịch sử đều ghi rõ dữ liệu kiểm thử không phát sinh chuyển tiền thật, không còn câu chữ mô phỏng. Yêu cầu mới bị khóa vì đang có yêu cầu mở. Lần tải ngay sau restart chưa lấy được tổng thu nhập; nút Làm mới khôi phục đủ số liệu khớp trước rollout.
- Admin đăng nhập thật, mở yêu cầu 200.000đ: tự hiện tài khoản qua endpoint có quyền/audit, số tiền, nội dung `NX16572CFCC731438F9FB252A8A69A83F5`, ô mã tham chiếu trống và nút xác nhận bị khóa. Không có QR hoặc nút bắt đầu mô phỏng. Nhập mã tạm chỉ để mở hộp xác thực lại, sau đó hủy và xóa; không cấp proof, không gửi lệnh tất toán hoặc gọi SePay chiều chi.
- Đối chiếu read-only Repeatable Read trên đúng DB Payment Production, trước rollout và sau toàn bộ kiểm tra trình duyệt: số dòng và MD5 nội dung của **18/18 bảng giống nhau**, gồm ledger, đơn, sự kiện, biên nhận/webhook, phân bổ, lượt chi và outbox. Yêu cầu `92211522-0fdd-4c0c-a3f1-e48506babd21` giữ APPROVED, attemptCount 1, đúng lượt `16572cfc-c731-438f-9fb2-52a8a69a83f5` IN_PROGRESS, 200.000đ. Không tạo lượt hoặc giao dịch trùng.
- Đã đăng xuất cả Creator/Admin sau kiểm tra. Console không có lỗi ở màn hình tài chính trong khi dùng; lúc đăng xuất Admin có một GET `/api/learning-research/tasks` trả 401 sau khi phiên hết, ngoài phạm vi tài chính.

### Bàn giao và giới hạn

PO tiếp tục tại [Creator](https://nexedu.click/creator/studio/settings) và [Admin](https://nexedu.click/admin/payouts). Với yêu cầu 200.000đ hiện hữu, dùng đúng nội dung và giao dịch đã có nếu có; không tạo lại. Admin khác người duyệt nhập mã tham chiếu rồi xác nhận qua hộp xác thực lại. Backend vẫn kiểm SePay, nguồn tiền, bằng chứng, quyền và chống trùng.

Không kiểm thử ngân hàng thật, không tạo mới giao dịch SePay hoặc tất toán yêu cầu 200.000đ trên Production. Luồng duyệt tự chuẩn bị lượt được kiểm chứng trên DB Development thật; thao tác ghi hoàn tất mới trên Production để PO trải nghiệm. Thông báo lịch sử và các khoản chưa rõ nguồn từ Batch 02.1 được giữ nguyên. Chưa nghiệm thu mobile hoặc tác vụ ngoài phạm vi tài chính.

## Final Fix · Payment & Payout demo · 15/12/2026, 21:29 ICT

Quyết định PO mới thay thế phần bỏ QR và nhãn từng giao dịch ở Batch 02.2. Creator, Learner và Admin dùng chung thông báo demo. Trang cấu hình Admin hiển thị SePay Test Mode. Thông báo chi trả cũ được chuẩn hóa khi đọc, giữ nguyên bản ghi. Sau duyệt, Admin xem tài khoản nhận, QR, số tiền và nội dung, nhập mã tham chiếu và xác thực như trước. Giữ quyền người duyệt và người xác nhận riêng biệt.

QR demo dùng cấu trúc VietQR động với định danh không định tuyến NEXEDU / DEMO, số tiền và nội dung của giao dịch. Mã không chứa tài khoản nhận thật và không dùng để chuyển qua ứng dụng ngân hàng. Web build dùng NEXT_PUBLIC_SEPAY_MODE=test, đã đối chiếu SEPAY_WEBHOOK_MODE=test trên Payment khi triển khai. Chuyển sang Live cần cấu hình lại và nghiệm thu riêng.

- [Release f41ef36e](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/49561920651) và hai lượt kiểm tra kiến trúc đạt. Chỉ thay Web và Platform theo digest, giữ nguyên Compose, cấu hình còn lại và Payment.
- Web sha256:b2ca6128dac924cad76c99c601cc582c5927c90ad92938fb2c8e6aacc17119ea
- Platform sha256:a13b38344170798c30e683aafcb562ff8d26123f478c74d6c5b783cf47de92c3
- Vitest Web toàn bộ 1.163/1.163, Platform notification-events và notification.controller 107/107, Web tsc --noEmit và build Platform đều đạt, exit 0. ESLint các màn hình kiểm tra không có lỗi, còn cảnh báo cũ. Ba tệp Playwright đã cập nhật chỉ kiểm tra danh sách 8 ca, chưa chạy lại hành trình ghi dữ liệu.
- Playwright Production desktop kiểm tra Creator có một dòng đã duyệt và ba dòng đã chi trả, Learner có lịch sử đơn hàng, Admin có cấu hình môi trường và QR 168px khớp mẫu đối chiếu theo số tiền và nội dung hiện hữu. Đã mở rồi hủy hộp xác thực. Không tất toán, tạo giao dịch hay chuyển tiền thật. Yêu cầu 200.000đ vẫn APPROVED với một lượt IN_PROGRESS. Số dòng và mã băm của 18 bảng Payment không đổi.
- VPS lúc 21:29 ICT có 21 container chạy, 15/15 healthcheck đạt, 6 container không có healthcheck, không ghi nhận restart hay OOM. Payment, Notification, Media trả HTTP 200 tại readyz. RAM khả dụng 4.232 MiB, đĩa trống 129 GiB. Chưa nghiệm thu mobile, ngân hàng hoặc xác nhận chi trả mới.

## Final Fix · VietQR động, Payout & Xóa Banner Demo · 15/12/2026, 22:22 ICT

**Đã triển khai Production và kiểm chứng thực tế.** Đồng bộ `binhdevk4` và `deploy` tại commit `4317e111`, cập nhật riêng `web-client` lên VPS và giữ nguyên kiến trúc SePay Test Mode, Payment Service, Platform Service, Compose, schema và toàn bộ kiểm soát tài chính hiện hữu.

### Nguyên nhân gốc và thay đổi đã áp dụng

1. **VietQR động chuẩn không dùng `NEXEDU/DEMO`:**
   - **Chi trả Creator (`apps/web-client/src/app/(admin)/admin/(finance)/payouts/page.tsx`, `src/lib/vietqr.ts`):** Loại bỏ hoàn toàn `DEMO_BANK_ID`, `DEMO_ACCOUNT_ALIAS` và `buildDemoVietQrPayload`. `payoutQr()` luôn dựng mã VietQR động EMVCo/NAPAS 247 từ tài khoản đã giải mã của Creator (BIN ngân hàng, số tài khoản, số tiền VNĐ, `payoutId` và nội dung chuyển khoản `NX...`), không hardcode tài khoản Creator. Khi Admin ẩn số tài khoản, QR tự ẩn theo.
   - **Thanh toán đơn hàng (`apps/web-client/src/components/payment/PaymentQr.tsx`):** Bỏ nhánh ghi đè SVG `NEXEDU/DEMO` khi `NEXT_PUBLIC_SEPAY_MODE=test`; hiển thị trực tiếp `info.qrCodeUrl` do `payment-service` trả về cho tài khoản VPBank `6529473109` (NexEdu).
2. **Hoàn thiện luồng rút tiền và xử lý yêu cầu 200.000đ (`92211522-0fdd-4c0c-a3f1-e48506babd21`):**
   - Đối soát thực tế trên Payment DB và SePay Sandbox API (`https://userapi-sandbox.sepay.vn/v2`): yêu cầu 200.000đ của Creator `nexedu-clean-creator-ngo-minh-tam` (`Vietcombank` · `******3111` · `NGÔ MINH TÂM`) đang ở trạng thái `APPROVED`, `approvedBy = nexedu-canonical-admin` (`binhdev@gmail.com`), có 1 lượt `IN_PROGRESS` (`16572cfc-c731-438f-9fb2-52a8a69a83f5`) và 2 phân bổ `RESERVED` (`197.900đ + 2.100đ`).
   - Trên SePay Sandbox đã tồn tại sẵn 1 giao dịch chiều chi khớp: `SBB19964911F2C` (`transfer_type = out`, `account_number = 6529473109`, `amount_out = 200000`, `transaction_content = NX16572CFCC731438F9FB252A8A69A83F5`, `2026-12-15 21:48:07`). Kiểm chứng trực tiếp hàm `verifySandboxDebit` trong container `nexedu-payment-service-1` trên VPS trả về `true` (`854ms`).
   - Nguyên nhân lỗi chưa thể hoàn tất từ UI trước đây: (a) tách quyền `SAME_ACTOR_FORBIDDEN` yêu cầu Admin xác nhận phải khác `nexedu-canonical-admin` (`binhdev@gmail.com`), trong khi `payouts/page.tsx` bỏ qua response lỗi của `approveManualAdminPayoutAction` khiến người thao tác chỉ thấy thông báo chung thay vì lý do cụ thể; (b) QR trên ngăn chi tiết từng hiển thị `NEXEDU/DEMO` thay vì tài khoản Vietcombank `6529473111` của Creator. Đã sửa để hiển thị chính xác thông báo lỗi nghiệp vụ từ backend khi xác nhận chi trả không thành công, giữ nguyên ô nhập mã tham chiếu thủ công và không tạo giao dịch trùng.
3. **Xóa banner demo:** Xóa `apps/web-client/src/components/shared/payment-demo-notice.tsx` và gỡ bỏ khỏi `SharedNavbar`, `CreatorStudioShell` và `AdminShell` (Guest, Learner, Creator, Admin). Giữ nguyên hiển thị `SEPAY · Test Mode` tại `/admin/system-config` (tab `Tham chiếu & Runtime`).

### Phát hành và kiểm chứng

- **GitHub Actions:** [Production image release 49572271315](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/49572271315) PASS (schema + 7 images), hai lượt `Backend architecture` (`49572271290` trên `deploy`, `49572258841` trên `binhdevk4`) PASS.
- **Image rollout:** Chỉ cập nhật `WEB_IMAGE=ghcr.io/thanhbinh21/nexedu-multi-agents-platform/nexedu-web-client@sha256:169efe65e6494278bc7f130c65fea293269259ab2ffa13ec3ea9fea3c908234a`. Sao lưu cấu hình trước rollout tại `/opt/nexedu/backups/final-fix-vietqr-banner-20261215/.env.production` (SHA-256 `3531ca05dcfab7a25db4dbc0b9773ba3b344118bc8c014b6a1bc2d2874bb5f45`).
- **Kiểm thử local trước commit (`4317e111`):**
  - `pnpm --filter web-client test`: **202 files / 1.162 tests PASS**.
  - `pnpm --filter web-client exec tsc --noEmit`: exit 0.
  - ESLint trên 6 file `web-client` đã sửa: **0 errors** (8 cảnh báo unused-vars có sẵn ngoài phạm vi).
  - `git grep` xác nhận không còn `PaymentDemoNotice`, `payment-demo-notice`, `Bản demo NexEdu`, `buildDemoVietQrPayload`, `DEMO_BANK_ID`, `DEMO_ACCOUNT_ALIAS`.
- **VPS & Healthcheck sau rollout:**
  - `nexedu-web-client-1`: `healthy`, `RestartCount=0`, `OOMKilled=false`, revision `4317e111589f600d9a4500a5a5957d014a4fd114`. Toàn stack 21/21 container hoạt động (15 healthy, 6 running không có Docker healthcheck), RAM khả dụng 4.313 MiB, đĩa trống 129 GiB.
  - Public HTTPS endpoints: `https://nexedu.click/`, `/auth/readyz`, `/payment/readyz`, `/notification/readyz`, `/media/readyz` đều trả HTTP `200`.
- **Playwright MCP trên `https://nexedu.click` (read-only, đã đăng xuất sạch toàn bộ phiên):**
  - **Guest (`/`)**: không có banner demo (`noteCount=0`), chiều cao header 65px không khoảng trống dư, 0 lỗi console.
  - **Learner (`/dashboard`)**: không có banner demo (`noteCount=0`), chiều cao header 65px, 0 lỗi console.
  - **Creator (`/creator/studio/settings`)**: không có banner demo (`noteCount=0`), header 56px khớp `mainTop=56`, 0 lỗi console.
  - **Admin (`/admin/system-config?tab=reference` & `/admin/payouts?payoutId=92211522-0fdd-4c0c-a3f1-e48506babd21`)**: không có banner demo; giữ nguyên `SEPAY · Test Mode` tại cấu hình hệ thống; ngăn chi tiết yêu cầu 200.000đ hiển thị đúng `Vietcombank`, `NGÔ MINH TÂM`, `6529473111`, `200.000 đ`, nội dung `NX16572CFCC731438F9FB252A8A69A83F5`, VietQR `168x168` ẩn/hiện đồng bộ khi bấm `Ẩn số tài khoản` / `Hiện số tài khoản`, ô nhập mã tham chiếu thủ công hoạt động và kích hoạt nút `Xác nhận chi trả` (không bấm xác nhận để giữ nguyên hiện trạng cho PO nghiệm thu).
- **Đối chiếu DB Payment trước/sau rollout:** số lượng bản ghi 6 bảng chính giữ nguyên (`orders=104`, `payouts=9`, `payoutAttempts=4`, `payoutAllocations=20`, `instructorEarnings=79`, `providerTransactions=51`); yêu cầu `92211522-0fdd-4c0c-a3f1-e48506babd21` giữ `APPROVED` với 1 lượt `IN_PROGRESS` và chưa tạo giao dịch trùng.

### Hướng dẫn PO nghiệm thu trực tiếp yêu cầu 200.000đ

1. Đăng nhập Admin **khác** người đã duyệt (`binhdev@gmail.com`), ví dụ tài khoản Admin thứ hai (`minhdu@gmail.com`).
2. Mở [Quản lý rút tiền](https://nexedu.click/admin/payouts?payoutId=92211522-0fdd-4c0c-a3f1-e48506babd21), kiểm tra thông tin `Vietcombank` · `6529473111` · `NGÔ MINH TÂM`, mã QR VietQR động, số tiền `200.000 đ` và nội dung `NX16572CFCC731438F9FB252A8A69A83F5`.
3. **Không tạo lại giao dịch chiều chi trên SePay** (đã có sẵn giao dịch khớp). Nhập đúng mã tham chiếu `SBB19964911F2C` vào ô **Mã tham chiếu giao dịch**, bấm **Xác nhận chi trả**, nhập lý do và mật khẩu xác thực lại của Admin thứ hai để tất toán về `PAID`.

## Final Payout Lifecycle & Dynamic VietQR · 15/12/2026 ICT

Phần này thay thế hướng dẫn tất toán thủ công ở trên. **Khoản 200.000đ đã tất toán. Không nhập lại mã giao dịch, không chuyển lại.** Phạm vi kiểm chứng là Production nexedu.click với SePay Sandbox.

### Đối soát và thay đổi

- Trước khi ghi, Payment trả về `APPROVED`, một lượt `16572cfc-c731-438f-9fb2-52a8a69a83f5` đang xử lý. API SePay tìm theo nội dung trả đúng một bản ghi. Hàm `verifySandboxDebit` xác nhận chiều chi, tài khoản nguồn, tham chiếu `SBB19964911F2C`, nội dung và 200.000đ. Admin thứ hai xác thực lại và gọi lệnh tất toán hiện có qua Kong một lần, HTTP 200. [Yêu cầu cũ](https://nexedu.click/admin/payouts?payoutId=92211522-0fdd-4c0c-a3f1-e48506babd21) chuyển sang `PAID`. Lượt gốc và hai phân bổ 197.900đ + 2.100đ đều `SETTLED`. Đọc lại audit thấy `PAYOUT_SETTLED`.
- Khi duyệt, Payment đã tạo lượt `IN_PROGRESS` nên thao tác từ chối thông thường bị chặn. Ngăn chi tiết nay có **Hủy yêu cầu** cho lượt chưa gửi lệnh. Admin khác người bắt đầu lượt, có quyền duyệt và xác nhận, phải kiểm tra hồ sơ, xác nhận chưa từng gửi lệnh, chưa ghi nợ và không có lệnh chờ, nhập mã hồ sơ, lý do và xác thực lại. Bằng chứng xác thực gắn với đúng yêu cầu, lượt, số tiền, dấu vân tay tài khoản, căn cứ và lý do.
- Payment khóa yêu cầu, kiểm tra nguồn tiền, snapshot, lượt, tra cứu SePay theo nội dung, kết thúc lượt bằng `FAILED` và dùng lại `REJECTED` để kết thúc yêu cầu. Giao dịch DB lưu bằng chứng, chuyển toàn bộ phân bổ của yêu cầu từ `RESERVED` sang `RELEASED` và ghi outbox. Nhật ký tập trung được gửi sau commit theo cơ chế hiện có. Không đổi schema, webhook, banner hay luồng giao diện theo môi trường.
- Giới hạn vận hành. Lịch sử SePay không xác minh lệnh chờ bên ngân hàng. Mã hồ sơ là căn cứ do Admin lưu và xác nhận thủ công. Nếu đã gửi lệnh, thiếu chứng từ hoặc chưa rõ kết quả, giữ tiền và dùng đối soát. Không dùng nút hủy để thay cho xác nhận giao dịch đã chi.

### Hồ sơ và QR

Creator đã đổi VPBank đuôi 3112 sang ACB đuôi 3210, đổi tên chủ tài khoản và tạo [yêu cầu 123.000đ](https://nexedu.click/admin/payouts?payoutId=aaad083c-14e6-43ce-8e2e-ae1786638055) qua trình duyệt. Khả dụng giảm từ 9.781.100đ xuống 9.658.100đ, giữ 123.000đ. Khôi phục đúng hồ sơ VPBank trước khi Admin duyệt. Chi tiết vẫn hiển thị ACB và tên chủ tài khoản thử nghiệm. Yêu cầu 200.000đ vẫn giữ Vietcombank đuôi 3111.

Đã giải mã SVG trên trang Admin bằng ZXing cục bộ. BIN 970416, đủ số tài khoản gồm hai số 0 đầu, số tiền 123000, tham chiếu tính từ mã yêu cầu, nội dung `NX1FDD379D20724898BFA404BEF8B2D4E6` khớp lượt và CRC hợp lệ. Ẩn số tài khoản cũng ẩn QR. Tên chủ tài khoản lấy từ snapshot để hiển thị, không mã hóa trong QR. Danh mục BIN cục bộ và quy tắc số tài khoản 8–19 chữ số của bộ tạo QR vẫn giữ nguyên.

### NEXEDU-PO-20261215-AAAD083C · Kiểm chứng sau triển khai

- Lượt ACB do phiên kiểm thử này tạo và duyệt. Không gửi lệnh chuyển khoản, không gọi API tạo giao dịch. Tra cứu Sandbox trước và sau hủy trả 0 giao dịch theo nội dung ACB, đúng 1 giao dịch theo nội dung Vietcombank. Trên revision mới, Admin thứ hai mở chi tiết và giải mã lại đúng QR. Form chặn thiếu mã hồ sơ hoặc chưa xác nhận. Hộp xác thực có tên truy cập được. Hủy thành công qua giao diện, QR biến mất, lịch sử giữ nguyên một lượt.
- Đọc lại DB Payment ở chế độ chỉ đọc xác nhận yêu cầu `REJECTED`, lượt `FAILED`, người hủy khác người khởi tạo, có proof và mã hồ sơ, đúng 123.000đ `RELEASED`. API nhật ký trả `PAYOUT_APPROVED`, `PAYOUT_TRANSFER_STARTED`, `PAYOUT_BANK_REVEALED`, `PAYOUT_CANCELLED`. Nhãn lịch sử chung vẫn là “Từ chối”.
- Creator tạo tiếp [yêu cầu 150.000đ](https://nexedu.click/admin/payouts?payoutId=74f92a05-aaeb-4862-87e8-db5029264468) bằng hồ sơ VPBank đã khôi phục. Sau khi thấy 9.631.100đ khả dụng và 150.000đ giữ, Admin từ chối qua API khi còn `PENDING`. Đọc lại 0 lượt, 150.000đ `RELEASED`. Cuối phiên 0 yêu cầu mở, 9.781.100đ khả dụng, 0đ giữ, 3.151.400đ đã chi. Không xóa lịch sử. Đã đăng xuất trình duyệt.

### Kết quả phát hành

- Source `0a13af88` trên cả hai nhánh. [Release 49580601432](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/49580601432), kiến trúc [binhdevk4](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/49580601383) và [deploy](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/49580601252) đạt. Chỉ đổi hai image. Sao lưu tại `/opt/nexedu/backups/payout-0a13af88/`.
- Payment `sha256:ab3b57b581f58078a9246a00e20a568ba20c36a734ce9f457252eb81a7e34551`, Web `sha256:1b2ccb3e9ef20ac6bae40dc9e2ea7a669c58d00bbd877e1a632571c7074b8534`. Compose exit 0, cả hai healthy đúng revision, restart 0, OOM false. 21 container hoạt động, 15 healthy. Trang chủ và readyz Auth, Payment, Notification, Media qua api.nexedu.click trả 200.
- Web `vitest run --config vitest.config.ts --maxWorkers=4` đạt 1.163/1.163, `tsc --noEmit` và ESLint trên file Web thay đổi đạt. Payment build đạt, `vitest run --exclude "dist/**" --maxWorkers=3` chạy riêng đạt 389, bỏ qua 3 theo cấu hình. Hai test lifecycle HTTP/Kafka từng lỗi khi chạy đồng thời với Web, chạy lại riêng cả với timeout mặc định đạt. Các lệnh xác minh cuối trả 0.
- `node scripts/with-development-database.mjs --service payment -- pnpm --dir services/payment-service exec vitest run test/payout/payout-uncertainty.database.test.ts` đạt 2/2 trên DB Development nexedu_payment sau guard, trước bước bổ sung xác nhận chưa gửi lệnh. Không cộng các test này vào số test unit. Playwright MCP desktop Production và đọc lại Payment, audit, SePay Sandbox là bằng chứng riêng. Không nghiệm thu mobile, Live hoặc ngân hàng thật.

## SePay và Creator Payout · 15/12/2026, 23:41 ICT

Mục này thay thế hướng dẫn chi trả thử nghiệm ở các bản trước. Production dùng hai tài khoản như hiện tại. PO không cần sửa hồ sơ Creator. Không gửi lại giao dịch cho những yêu cầu đã chi.

### Thao tác demo

1. Creator gửi yêu cầu từ [Ví Creator](https://nexedu.click/creator/studio/settings). Admin mở [Quản lý rút tiền](https://nexedu.click/admin/payouts), duyệt và sao chép ảnh VietQR của đúng lượt.
2. Tại [SePay Test Mode · Mô phỏng giao dịch](https://my.sepay.vn/testmode/transaction/simulate), dán ảnh QR. SePay tự chọn tài khoản người nhận và Tiền vào. **Sau khi dán, chọn lại VPBank NexEdu 6529473109 và Tiền ra.** Giữ nguyên số tiền và toàn bộ nội dung NX. Gửi giao dịch thử đúng một lần.
3. Payment kiểm tra giao dịch mỗi 10 giây theo nhóm tối đa 5 lượt. Ngăn Admin làm mới mỗi 6 giây. Khi khớp, trạng thái thành **Đã chi trả** kèm mã giao dịch, QR biến mất. Không cần nhập mã, lý do hoặc mật khẩu trong luồng tự động. Có thể đóng trang trong lúc chờ. Nếu chưa cập nhật, kiểm tra lịch sử SePay, tài khoản nguồn, chiều, số tiền và nội dung trước khi đối soát. Không gửi thêm để thử.
4. Nếu **chưa từng gửi lệnh**, Admin vừa duyệt có quyền tài chính dùng Hủy yêu cầu → xác nhận không ghi nợ, không có lệnh chờ → Xác nhận hủy. Khi phiên đủ quyền và nguồn thử nghiệm khớp, không yêu cầu Admin khác hay mật khẩu mới. Hệ thống giữ số dư nếu tra cứu thất bại, có giao dịch hoặc lượt chưa rõ kết quả. Việc không có lệnh chờ vẫn cần Admin xác minh. Lịch sử dùng trạng thái chung Từ chối, audit phân biệt PAYOUT_CANCELLED.

### Cấu hình và ranh giới

SePay chỉ cho phép tối đa 30 ký tự sau tiền tố. Mã cũ NX + 32 ký tự hex vẫn được tra cứu nguyên vẹn. Đã thêm và kiểm tra sau reload mẫu NX + 25 ký tự số và chữ trong Test Mode, giữ NEX 30, NW 8 và NE 8. Lượt mới dùng toàn bộ UUID dạng cơ số 36 có đệm, đánh dấu định dạng trong snapshot lượt. QR lấy BIN và tài khoản từ snapshot của Creator, kèm số tiền, tham chiếu và nội dung riêng từng lượt.

Webhook thanh toán khóa học vẫn chỉ nhận tiền vào. Dòng bỏ qua webhook chiều chi trên SePay là bình thường. Payment đọc API Sandbox độc lập, kiểm tra tài khoản nguồn cấu hình, chiều ra, số tiền, nội dung chính xác, thời điểm và mã giao dịch. Không dùng mã NX để ghi nhận doanh thu. Dùng lại transaction tất toán với khóa yêu cầu, kiểm tra quyền, snapshot, nguồn, phân bổ, tham chiếu duy nhất và outbox. Đối soát thủ công giữ xác thực nhạy cảm theo chính sách. Không thay schema, cấu hình Live hoặc webhook. Không xác minh tiền đến ngân hàng Creator hay tự động chuyển tiền.

### Kết quả trên nexedu.click và SePay Test Mode

- [1.000.000đ](https://nexedu.click/admin/payouts?payoutId=df6c4fe4-dd1b-4acc-83dc-37c8af49245d) đã có 4 bản ghi trước triển khai. Bỏ qua hai bản ghi của tài khoản đuôi 3112. Hai khoản chi đúng nguồn đuôi 3109 cùng nội dung NX9EDA4D1EAF3449B9B3B9A834824637DA. Chọn khoản đầu SBED567DEF4B01 lúc 23:05:16, lưu cả SB619763822877 lúc 23:11:25 và cảnh báo hai giao dịch trong ngăn Admin. Không tạo giao dịch mới cho khoản này. Tự tất toán lúc 23:38:05, một lượt SETTLED và ba phân bổ 277.200 + 559.300 + 163.500đ. Không hoàn đảo dữ liệu SePay.
- [51.000đ](https://nexedu.click/admin/payouts?payoutId=d9738a8d-2362-4849-b7f7-6396a7be17f1) tạo qua API Creator. Admin duyệt và tự hủy trên trình duyệt khi SePay có 0 giao dịch. Không có hộp mật khẩu hoặc mã hồ sơ. Đọc lại REJECTED, một lượt FAILED, sessionConfirmed và RELEASED đủ 51.000đ.
- [52.000đ](https://nexedu.click/admin/payouts?payoutId=9bed3869-5a1e-4ebd-a989-52cba9e030a9) tạo được ngay sau hủy. Duyệt trên Web, dán ảnh QR thực vào SePay, nhận diện đúng VPBank đuôi 3112, 52.000đ, NX18FIZBTU47JOWGHFFPILBGJYS. Chọn lại NexEdu, Tiền ra. Đã kiểm tra 0 bản ghi trước gửi. Sau một lần gửi có đúng 1 giao dịch SB7220577C8BD6, trường code khớp toàn bộ nội dung. SePay ghi 23:40:07, NexEdu tất toán 23:40:15. Trang tự đổi sang Đã chi trả dù webhook bỏ qua. Không nhập dữ liệu xác nhận thủ công.
- Đọc lại một audit kết thúc và một outbox trạng thái cuối cho mỗi yêu cầu. Trước và sau vẫn 104 đơn, 51 biên nhận nhà cung cấp, 79 dòng thu nhập. Ví Creator 8.729.100đ khả dụng, 0đ giữ, 4.203.400đ đã rút, tổng 12.932.500đ. Không còn yêu cầu mở, ô rút tiền hoạt động. Đã đăng xuất Admin và Creator. Toàn bộ thao tác ngân hàng là Sandbox.

### Phát hành và kiểm thử

- Source `55e01178` đồng bộ hai nhánh. [Production image release](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/49590118746) và kiểm tra kiến trúc [deploy](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/49590118825), [binhdevk4](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/49590117234) đạt. Chỉ cập nhật hai image, cấu hình cũ tại `/opt/nexedu/backups/payout-55e01178/`.
- Payment `sha256:9e3a5a07a6abb1da5a1ec789bd3b8838df0c40f9fcaaff6a9e4dccdef40e38f7`. Web `sha256:588559e6a3f644b6ff248908181ffca99a5862c191ee609f00b83b18f5696b98`. Compose exit 0. Cả hai đúng revision, healthy, restart 0, OOM false. VPS 21 container, 15 healthy. Trang chủ và readyz Auth, Payment, Notification, Media qua api.nexedu.click đều HTTP 200.
- Payment `vitest run --exclude "dist/**" --maxWorkers=3 --testTimeout=30000` đạt 393, bỏ qua 3 theo cấu hình. Build Payment, Web tsc --noEmit, ESLint tệp Web thay đổi đạt, exit 0. Web `vitest run --config vitest.config.ts --maxWorkers=4` đạt 1.163/1.163 và `with-development-database.mjs --service payment` chạy payout-uncertainty.database.test.ts trên nexedu_payment đạt 2/2, exit 0 trước chỉnh mã NX36. Sau chỉnh mã, bộ Payment tập trung đạt 110/110 và đã kiểm chứng trình duyệt Production với SePay thật trong Test Mode.
- Hai tệp E2E Development liệt kê 4 ca bằng Playwright --list, chưa chạy lại toàn bộ hành trình đó. Không nghiệm thu Live, ngân hàng thật hoặc mobile. Kiểm tra lặp chỉ bao gồm các bản ghi đã có khi tất toán, không theo dõi tiếp giao dịch mới gửi sau khi yêu cầu đã đóng.

<a id="ux-20261216"></a>

## 16/12/2026 · Hoàn thiện Roadmap, NexEdu AI và không gian học tập

### Đối chiếu báo cáo Gemini với mã nguồn

Nhận working tree chưa commit tại `fadbf3c1` trên `binhdevk4`. Ba lượt review xHigh kiểm tra độc lập Roadmap, Consent và Research, Dashboard và Creator. Các kết quả dưới đây phân biệt kiểm thử tại checkout với kiểm tra trên nexedu.click.

- **Roadmap.** Redirect cũ luôn về React hoặc AWS và bỏ qua link bài học. Web mới chọn theo bài học cụ thể, tham số cũ hợp lệ rồi lịch sử học. Giữ chế độ xem và xử lý cả nguồn tạo My Roadmap. Chặn ghi lại tài liệu có nhánh. Bỏ phép xếp hạng các nhánh rỗng trong gợi ý nghề nghiệp. So sánh corpus với Git cho thấy 70 → 72 Roadmap, không mất Item, quan hệ hay đích liên kết sau tách. Toàn bộ 188 Item, 690 nguồn, 515 tài nguyên và 575 ánh xạ giữ nguyên.
- **Consent.** Bản đầu có thể khôi phục nhầm quyền từ hội thoại cũ sau khi thu hồi, vẫn cho phép lượt chờ thực thi và mở thừa hai endpoint qua Operator. Đã bổ sung kiểm thử cho thu hồi, ngăn dùng sai tài khoản, chặn lượt chờ và chỉ nhận yêu cầu qua Companion. Đồng ý chat không thay xác nhận hành động trên My Roadmap.
- **Legacy Research.** Tám tệp kiểm thử bị xóa chứa 56 khai báo test trực tiếp của biểu mẫu, báo cáo, thông báo và tác vụ Research cũ. Hai test BFF cũ gắn với API đã gỡ. Giữ kiểm thử tách dữ liệu theo tài khoản, đổi hội thoại, bản nháp và bảng tác vụ hợp nhất. Thay các ca chọn nhánh bằng kiểm tra Roadmap độc lập, liên kết cũ và dữ liệu trước chuyển đổi.

### Kiểm chứng trước phát hành

- `pnpm data:verify`, `pnpm --filter @lms/types build` và `test` đạt 482/482. Catalog `vitest run test/roadmap` đạt 60/60. Hai bộ seed Catalog và migration đạt 15/15 tại thời điểm kiểm tra.
- `node scripts/with-development-database.mjs --service learning -- pnpm --filter @lms/learning-service exec vitest run test/roadmap test/agent-facade/agent-facade.controller.test.ts test/agent-facade/agent-workspace-draft.controller.test.ts --maxWorkers=3` đạt 199/199 sau khi sửa fixture có nhánh. Wrapper chấp nhận cấu hình Development, nhưng đối chiếu thực tế phát hiện trùng đích Production như ghi bên dưới.
- Kiến trúc, schema release, deployment-runtime-contract, auth-process-runtime và development-startup-safety đạt 120/120 khi chạy `vitest run --no-file-parallelism`. Lượt song song đầu lỗi xác minh danh tính tiến trình Auth, chạy riêng đạt 2/2. Giữ nguyên kiểm soát tiến trình.
- Docker Desktop Linux amd64 build `Dockerfile.service` với `SERVICE_FILTER=web-client` và gateway Production thành công. Kiểm tra trong image có `server.js` và `BUILD_ID`. Lỗi symlink EPERM Gemini báo trên Windows không tái hiện trên Linux. Đây là bản kiểm tra trung gian.
- Payment chạy 9 tệp unit/contract về SePay, đơn hàng, payout và đối soát, đạt 195/195. Các lệnh đạt ở trên có exit 0. Không phát sinh giao dịch, không gọi nhà cung cấp để kiểm thử.

### Dữ liệu và hoàn tác

Trước thay đổi, Catalog Production revision 7 có draft trùng bản công bố và cùng hash với corpus Git `b2bb52225bd9e011dde8163c67d350cb953e090abec3af986251527e5b45801f`. Learning có 87 My Roadmap, 12 bản chứa lựa chọn, 16 đề xuất, 2 con trỏ gồm một Vue, 0 dòng tiến độ Item. AI có 17 migration hoàn tất. Sao lưu Catalog, AI và cấu hình tại `/opt/nexedu/backups/ux-20261215T184811Z`, Learning tại `~/nexedu-backups/ux-20261215T184827Z` trên máy vận hành. Đã kiểm SHA-256 và đọc toàn bộ dump bằng pg_restore, chưa phục hồi lên DB khác.

Nếu có lỗi, ngừng ghi ở phần bị ảnh hưởng, giữ bản sao trạng thái lỗi và kiểm tra phát sinh mới. Dùng digest cũ trong bản sao cấu hình, khôi phục đồng bộ các dòng Catalog và Learning đã thay đổi sau đối chiếu phiên bản. Không ghi đè dữ liệu phát sinh sau backup. Giữ bảng đồng ý và bản ghi thu hồi. Không mở lại AI bằng bản cũ nếu bản đó bỏ qua thu hồi. Kiểm tra lại quyền, số lượng, liên kết, health và trình duyệt trước mở ghi.

### Kiểm thử sau sửa

Web Client `tsc --noEmit` và `vitest run --maxWorkers=4` đạt 1.105/1.105 trong 196 tệp. Shared types đạt 485/485. Learning chạy lại với DB đạt 199/199. Bộ runtime và kiến trúc đạt 120/120 sau khi tăng thời gian chờ của fixture Windows để hai lượt PowerShell/CIM có thể xác minh PID trước khi tiến trình kết thúc. Không đổi mã Auth. Dashboard phân biệt vị trí Roadmap, lộ trình cá nhân, khóa độc lập và Creator Path. Nguồn lỗi hiển thị trạng thái không có dữ liệu và cho phép thử lại.

**Lưu ý về cách ly môi trường.** Đối chiếu hostname sau khi chuẩn hóa hậu tố pooler, database và schema cho thấy wrapper Learning Development trỏ cùng đích Neon public với runtime Production. Phát hiện sau khi chạy test Learning. Test triage tạo một yêu cầu hỗ trợ kỹ năng bằng UUID ngẫu nhiên mỗi lần chạy, đổi sang IN_PROGRESS rồi dọn theo đúng id và ownerId. Truy vấn lại còn 0 dòng `admin-triage-%`. Không dùng cấu hình này để chạy thêm test ghi hay migration Development. Không thay credentials. Cần tách đích Learning trước lần test ghi tiếp theo. Catalog Development chạy cục bộ, đã sao lưu state revision 8, dry-run rồi chuyển lên 9 để kiểm thử snapshot AI.

Review chéo phát hiện thu hồi sau khi AI đọc quyền nhưng trước lúc giữ chỗ suy luận. Unified kiểm tra lại trong cùng giao dịch giữ chỗ, dùng chung khóa với thao tác thu hồi. Test mô phỏng đúng thứ tự này xác nhận không gọi CPM. AI build đạt, 534/534 test offline đạt.

Web đã bỏ các tuyến BFF riêng của Research và điều hướng trang cũ sang NexEdu AI. Giữ endpoint nội bộ có xác thực của Learning và AI cho dữ liệu lịch sử, xử lý tác vụ, tương thích và tải báo cáo cũ từ service. Không xóa bản ghi lịch sử. Typecheck AI, lint các service đã sửa và 640 test AI trong 25 tệp đạt, bao gồm ba ca bộ nhớ với PostgreSQL. Ca Kafka đã chạy với Redis cục bộ tại cổng 16379. CPM trong kiểm thử dùng phản hồi lập trình sẵn.

Child lifecycle đạt 8/8 với PostgreSQL, Kafka, Redis và Catalog HTTP cục bộ. Sửa fixture Coach theo hợp đồng batch hiện hành, xác minh đủ 5, 7, 10 câu, từng phản hồi, tổng kết, đúng một lượt suy luận mô phỏng mỗi phiên và dọn bộ nhớ fixture trước phiên để thỏa khóa ngoại. Tổng hai lượt kiểm thử AI gồm 648 ca độc lập trong 26 tệp.

### Phát hành và nghiệm thu kỹ thuật Production · 16/12/2026, khoảng 02 giờ 48 đến 02 giờ 54 ICT

Commit `568b800f1c40289d4a65a7faf9508693d6596181` đã push đồng thời lên `binhdevk4` và `deploy`. GitHub Actions thành công trên Linux với [Backend binhdevk4](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/49629619708), [Backend deploy](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/49629619867) và [Production image release](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/actions/runs/49629619960). Gói schema `1df705327ae79cfe79ef49f5f18052a4f904232d6e6b56282d5f1cc90599b527` đã xác minh manifest. Schema AI, hai migration và SQL phân quyền trùng từng byte với Git. Workflow build 7 image. VPS chỉ thay 4 tham chiếu dưới đây, đối chiếu OCI revision, lưu cấu hình trước và sau tại `/opt/nexedu/backups/ux-568b800f`.

| Image | SHA-256 |
| --- | --- |
| AI_IMAGE | `88fbbe6deea3618d2dfaa0b8012887dd33e2672a9d84cb199efb56de743a5aeb` |
| CATALOG_IMAGE | `1c89ede1b17f27eca8e30ed62203837bbba184d38c459dff29886e37c0abff08` |
| LEARNING_IMAGE | `566910a7cc9c2b69870526586a62f9b38c728aff1014153f552637ed4e97fb1a` |
| WEB_IMAGE | `63f64bb0d26a8b4ca1885de9d730881082be623f90c064fd5646a80ab9ab821c` |

1. Kiểm lại SHA-256 của ba bản sao lưu. Dry-run AI trong transaction với ACL hợp lệ, đã rollback và xác nhận chưa tồn tại bảng mới. Áp dụng `20261216000100_ai_account_consent`, `20261216000200_ai_account_consent_runtime_grant` từ release, chạy lại ACL và kiểm quyền. Prisma xác nhận 19 migration, không còn migration chờ. Runtime không đọc được bảng lịch sử Prisma.
2. Dry-run từng DB rồi tạm dừng Learning để ngăn ghi trong lúc chuyển đổi. Apply Learning rồi Catalog. Learning chuyển một cursor Vue, không xung đột hay thiếu đích. Cập nhật 12 bản cá nhân, giữ nội dung cả hai hướng của bản chưa chọn và bỏ liên kết nguồn không rõ. Không xóa hoặc tạo lại My Roadmap. Catalog 7 → 8, 72 Roadmap, 188 Item, hash `7118571dbd77c92ecb2c0dd2aed7140fbf8c8f1a5ac28ed05010bde05da5d23e`. Dry-run sau apply cho kết quả CURRENT 8 → 8, không còn cursor hay bản cá nhân cần cập nhật.
3. Đối chiếu trước và sau có 87 bản cá nhân, số còn nhánh từ 12 về 0. MD5 danh tính `79943a3556dfac229654ca0b88acfdbb`, trạng thái học trừ lựa chọn cũ `7fbdf192a0e79564a379e360dc8448f4`, 16 đề xuất `281a8b7aba77f355d4ca3ef31bd92043` đều khớp. Hai cursor giữ nguyên context, Java revision 8, Frontend Vue revision 2. Không có dòng tiến độ Item để kiểm chứng chuyển dữ liệu thực tế. Các lựa chọn khác kiểm tra qua test và điều hướng.
4. Compose thay Web, Catalog, Learning, AI API, worker và dispatcher với `--no-deps`. Lúc khởi động có một lần mở Dashboard trả 404, sau khi Web healthy đã tải lại thành công. Có khoảng gián đoạn ngắn. Cuối lượt 21 container chạy, 15 healthy, sáu container mới đúng revision, không restart hoặc OOM, không thấy error/fatal trong log từ lúc khởi động. Còn 4,2 GiB RAM khả dụng và 127 GiB đĩa trống. Danh sách ID 15 container ngoài phạm vi có SHA-256 không đổi.

### Bằng chứng trình duyệt cho PO

- Trên [nexedu.click](https://nexedu.click), mở được React, Vue, AWS và Multicloud. Link Frontend có lựa chọn Vue chuyển đến `/roadmaps/frontend-vue?view=graph`. Link Kubernetes cũ mở đúng bài trong Multicloud. Tạo My Roadmap từ nguồn Frontend cũ hiển thị bản xem trước Vue. Không có điều khiển chọn nhánh.
- `/research` chuyển đến `/ai`, không còn mục Báo cáo cũ. Tài khoản demo có đồng ý cũ hợp lệ. Qua BFF trên trình duyệt, phiên bản không khớp trả 409, lưu lại đúng phiên bản Unified trả 200. Có một bản ghi cho một tài khoản. Sau đăng xuất, đăng nhập lại và mở Hội thoại mới, menu có Thu hồi đồng ý AI. Bấm Gửi không hỏi lại, Playwright chặn POST tạo hội thoại trước khi tới máy chủ. Không chạy suy luận hay thu hồi trên Production. Số lượt AI giữ nguyên 263 COMPLETED, 17 FAILED và 7 UNKNOWN từ trước rollout.
- Dashboard demo hiện 2 My Roadmap đang hoạt động, 0 vị trí đã lưu, 0 khóa độc lập, 2 chứng chỉ và 36 hoạt động trong 7 ngày. Tiến độ Creator hiển thị 12/63 nội dung thuộc 9 lộ trình. Activity, Courses, Certificates, My Roadmaps, Orders, QA và Support trả 200, chung khung học tập. Xem trực tiếp ở 1280 × 720 và kiểm tra ảnh giao diện di động 390 × 740 của Dashboard và hai trang Creator.
- Danh sách Creator hiển thị 12/24, chuyển List → trang 2 → sắp xếp đánh giá → tìm Minh → Grid. Bộ lọc giữ đúng, trả hai kết quả. Hero và nền đồng bộ với Nội dung Creator.
- Lịch sử đơn hàng demo tải được trạng thái thanh toán thành công. Payment, Platform, Auth giữ nguyên container. SePay vẫn ở Test Mode. Chưa kiểm lại giao dịch, rút tiền hay đối soát trực tiếp, chỉ dùng 195 ca offline và kiểm tra đọc. Kết quả trên là nghiệm thu kỹ thuật, chưa thay cho xác nhận sản phẩm của PO.
