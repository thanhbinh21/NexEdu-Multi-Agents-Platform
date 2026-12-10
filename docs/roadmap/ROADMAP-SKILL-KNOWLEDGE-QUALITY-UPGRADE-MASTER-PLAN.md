# NexEdu — Roadmap & Skill Knowledge Quality Upgrade Master Plan

**Nhánh làm việc:** `binhdevk4`  
**Ngày khởi tạo:** 2026-12-10  
**Trạng thái hiện tại:** Hoàn thành Đợt 1 (Wave 1 — 35/70 Roadmaps & Skills) & Verification thực tế trên `binhdevk4` (chờ PO Review)  
**Ràng buộc tuyệt đối:** Toàn bộ research, biên soạn dataset, cập nhật corpus và kiểm chứng thực hiện trên `binhdevk4` và môi trường Local Development cô lập. Không sửa nhánh `deploy`, không redeploy, không merge `main`, không ghi vào Neon/Upstash Redis dùng chung với Production, không Owner Apply trên Production.

---

## 1. Kết quả Audit hiện trạng trước nâng cấp (2026-12-10)

### 1.1 Đối chiếu Public Production (`https://nexedu.click/roadmaps`) và Canonical Corpus

Khảo sát trực tiếp read-only trên `https://nexedu.click/roadmaps` ngày `2026-12-10` cho thấy dữ liệu public khớp hoàn toàn với `data/generated/CANONICAL-CORPUS.json` tại `HEAD` (hash `0d72207a32cc8b3d522430a4cc37278b4a6752cee713d3201e4338df35c9ec95`):

| Chỉ số toàn hệ thống | Canonical Corpus (`HEAD`) | Public Production (`https://nexedu.click/roadmaps`) | Ghi chú |
|---|---:|---:|---|
| Tổng Roadmaps | 70 (`25` Role, `45` Skill) | 66 (`21` Role, `45` Skill) | 4 Role ở trạng thái `DRAFT` được ẩn đúng quy tắc (`ai-red-teaming`, `blockchain-developer`, `embedded-systems`, `game-developer`) |
| Trạng thái Roadmaps | `6 SUPPORTED / 60 PREVIEW / 4 DRAFT` | `6` gợi ý bắt đầu + `60` public | `SUPPORTED`: `backend`, `git-github`, `java`, `networking`, `spring-boot`, `sql` |
| Canonical Items | 142 | 132 được gắn vào roadmap | **10 Items đang bị bỏ trống (unused)** dù đã có nội dung nền |
| Sources / Tier-2 Resources / Mappings | 581 / 324 / 367 | Phản chiếu theo `publicRoadmapDataset()` | 45 Items từ đợt 2026-12-04 đã có `15–22` câu hỏi & `practice` |
| Items thiếu chiều sâu (`<15` câu hỏi hoặc `0` practice) | 97 / 142 (68.3%) | Hiển thị trực tiếp ở Reader | 52 / 142 Items thiếu ví dụ code/CLI minh họa (`code`) |

### 1.2 Các vấn đề chất lượng kiến thức cốt lõi phát hiện

1. **Roadmap/Skill cấu trúc quá sơ sài ở cấp lộ trình (Graph/Stages):**
   - **Tất cả 6 roadmap `SUPPORTED`** (`backend`, `java`, `spring-boot`, `sql`, `git-github`, `networking`) chỉ có **1 Group duy nhất (`foundation: "Nền tảng và thực hành"`)**; đặc biệt `backend` dồn cả 32 chủ đề từ Programming Foundations đến Spring Boot Operations vào 1 giai đoạn phẳng duy nhất.
   - **40/45 Skill Roadmaps** chỉ có **2–4 chủ đề**, thiếu lộ trình phát triển từ nền tảng đến thực hành nâng cao (ví dụ: `css` 2, `html` 2, `typescript` 2, `javascript` 3, `angular` 3, `vue` 3, `aws` 3, `linux` 3, `postgresql` 3, `redis` 3, `system-design` 3, `docker` 4, `kubernetes` 4, `react` 4, `nextjs` 4).
   - **17/21 public Role Roadmaps** chỉ có **5–9 chủ đề** cho một vai trò nghề nghiệp toàn diện (`system-architect` 5, `mobile-developer` 5, `data-engineer` 6, `security-engineer` 6, `qa` 7, `data-analyst` 7, `cloud-engineer` 7, `devsecops` 8, `ai-ml-engineer` 9).
2. **Nhánh chuyên ngành bị khóa do `DRAFT` trên lộ trình công khai:**
   - `frontend` (`PREVIEW`) có 2 nhánh `frontend.react` và `frontend.vue` đang ở `DRAFT` khiến người học công khai chỉ thấy 8 chủ đề và bị khóa nút **"Chọn theo học"** (*"Chưa thể chọn theo học vì một nhánh bắt buộc chưa được công bố"*), đồng thời bị loại khỏi gợi ý CV/JD Intelligence (`findRouteChoices`).
   - `cloud-engineer` (`PREVIEW`) cũng có 2 nhánh `cloud.aws` và `cloud.agnostic` ở `DRAFT`, khiến trang public chỉ hiện 3 chủ đề nền và bị khóa "Chọn theo học".
3. **10 Canonical Items đã biên soạn nhưng chưa gắn vào bất kỳ Roadmap nào:**
   - `data-engineering-fundamentals`, `git-branching-strategies`, `integration-testing`, `php-modern-syntax`, `playwright-pom-network-mocking`, `react-native-navigation-storage`, `spring-data-jpa`, `spring-security-jwt`, `test-driven-development`, `web-platform-fundamentals`.
4. **Độ sâu từng Item không đồng đều:**
   - Ngoài 45 Item đã enrich ngày `2026-12-04`, **97 Item còn lại** chỉ có `3–9` câu hỏi, `0` bài tập thực hành (`practice`), và nhiều Item thiếu ví dụ mã nguồn (`code`) hoặc Tier-2 `REVIEWED` free resources (`Res: 0`).

### 1.3 Kiểm tra cách ly môi trường Local Development

Kiểm tra cấu hình môi trường thực tế (`services/*/.env` vs `.env.production`):
- `services/catalog-service/.env`: `DATABASE_TARGET_MODE=local` trỏ `127.0.0.1:5433/nexedu_catalog` (cô lập khỏi Production), nhưng `CACHE_REDIS_URL` dùng chung Upstash Redis (`pet-stinkbug-202780.upstash.io`).
- `auth-service`, `learning-service`, `payment-service`, `platform-service` dùng chung Neon endpoints / `more-cod-198621.upstash.io` với `.env.production`.
- **Quyết định cô lập:** Mọi kiểm thử local UI/API chỉ chạy `catalog-postgres` (Docker local `127.0.0.1:5433/nexedu_catalog`) + `kong` local + `catalog-service` với `CACHE_REDIS_URL=redis://127.0.0.1:16379` (no-op local cache port để degrade an toàn về PostgreSQL local, **0 request tới Upstash Redis**) + `web-client`. Không khởi động `auth-service`/`learning-service` hoặc ghi dữ liệu vào Neon/Upstash dùng chung.

---

## 2. Tiêu chuẩn chất lượng nâng cấp (Wave 1 Standards)

1. **Cấu trúc phân giai đoạn:** Mỗi Roadmap/Skill nâng cấp có tối thiểu **2–7 giai đoạn (`groups`)** phản ánh đúng tiến trình học tập từ nền tảng → ứng dụng → tối ưu/vận hành (không lặp tiền tố `"Giai đoạn N: "` trong `group.title` vì UI đã gắn nhãn giai đoạn tự động).
2. **Độ phủ chủ đề theo phạm vi thực tế:**
   - **Role Roadmap thông thường:** `11–18` chủ đề có chiều sâu (`4–6` giai đoạn); Role phạm vi cực rộng (`backend`, `frontend`, `full-stack`, `devops`): `16–33+` chủ đề.
   - **Skill Roadmap phạm vi rộng** (`java`, `python`, `javascript`, `nodejs`, `react`, `angular`, `aws`, `kubernetes`, `postgresql`, `sql`, `spring-boot`, `system-design`, `typescript`, `css`, `html`, `vue`, `nextjs`, `linux`, `networking`): `7–10+` chủ đề (`3` giai đoạn).
   - **Skill phạm vi hẹp/chuyên biệt** (`git-github`, `docker`, `redis`): `5–7` chủ đề (`2–3` giai đoạn) bảo đảm bao phủ thực chất không chia vụn máy móc.
3. **Chất lượng chuẩn cho mọi Canonical Item thuộc Wave 1:**
   - Giữ nguyên toàn bộ stable IDs (`item.id`, `outcomes[].id`, `coreIdeas[].id`, `sourceIds`, `provenance`) đã tồn tại.
   - Tối thiểu `>= 3` `coreIdeas` giải thích bản chất/cơ chế, tình huống áp dụng, trade-off và lỗi phổ biến bằng tiếng Việt tự nhiên, giữ thuật ngữ kỹ thuật gốc.
   - Tối thiểu `>= 2` `examples` (kèm `code`, `language`, `expectedResult` xác thực cú pháp khi là ví dụ mã/CLI).
   - Tối thiểu `>= 1` `practice` thực hành cụ thể (không boilerplate) gắn với `sourceIds` đã kiểm chứng.
   - Tối thiểu `15` `reviewQuestions` gắn `coreIdeaIds` (bao gồm câu hỏi mở tình huống + `4` câu trắc nghiệm MCQ 4 lựa chọn có `options` và `correctOption`).
   - Tối thiểu `>= 2` tài nguyên Tier-2 `FREE` + `REVIEWED` gắn nguồn chính thức (`official docs` / chuẩn kỹ thuật / `roadmap.sh` curriculum đối chiếu).
4. **Bảo toàn hợp đồng hệ thống:**
   - `validateRoadmapDataset(dataset)` trả về `0` lỗi; bảo toàn tất cả invariants `SUPPORTED` trên 6 roadmap `SUPPORTED`.
   - Cập nhật đồng bộ `data/generated/CANONICAL-CORPUS.json`, `data/canonical/verify.ts`, `data/README.md`, và `services/ai-service/config/approved-knowledge-export.v1.json` để bảo toàn **AI Retrieval**, **My Roadmap**, **Progress**, và **CV/JD Matching**.
   - Không thay đổi trạng thái `DRAFT` của 4 roadmap chưa mở; giữ nguyên `SUPPORTED` trên 6 roadmap đã nghiệm thu và `PREVIEW` trên các roadmap còn lại (riêng nhánh `frontend.react`, `frontend.vue`, `cloud.aws`, `cloud.agnostic` chuyển `DRAFT -> PREVIEW` để mở khóa trải nghiệm học và chọn nhánh trên roadmap `PREVIEW` tương ứng).

---

## 3. Danh sách 35 Roadmap & Skill được chọn trong Wave 1 (50.0% Catalog)

### 3.1 Role-Based Roadmaps (13 / 25 = 52.0%)

| # | Slug | Tên Roadmap | Status | Trước (Grp / Pl) | Mục tiêu Wave 1 (Grp / Pl) | Lý do lựa chọn |
|---:|---|---|---|---:|---:|---|
| 1 | `backend` | Lập trình viên Backend — Java, Spring Boot, PostgreSQL | `SUPPORTED` | 1 / 32 | **7 / 44** | Roadmap flagship `SUPPORTED` nhưng 32 chủ đề dồn vào 1 group phẳng; 18/32 item thiếu practice & câu hỏi sâu |
| 2 | `frontend` | Lập trình viên Frontend | `PREVIEW` | 5 / 12 (8 public) | **5 / 20** (active React & Vue) | Đang bị khóa "Chọn theo học" do 2 nhánh `DRAFT`; thiếu CSS cascade/box model, JS async/DOM, state, security/build |
| 3 | `full-stack` | Lập trình viên Full Stack | `PREVIEW` | 5 / 11 | **5 / 17** | Thiếu CSS, Auth/OWASP, Data Modeling/Transactions, Caching, Testing & Observability |
| 4 | `devops` | Kỹ sư DevOps | `PREVIEW` | 5 / 10 | **5 / 16** | Thiếu Cloud/IAM, Container Security, K8s Networking, GitOps/Deployment Strategies, Incident & Backup/DR |
| 5 | `data-engineer` | Kỹ sư Dữ liệu | `PREVIEW` | 4 / 6 | **5 / 13** | Chỉ có 6 chủ đề; thiếu `data-engineering-fundamentals`, SQL query plans, Orchestration (Airflow/dbt), Parquet/Iceberg & Governance |
| 6 | `ai-ml-engineer` | Kỹ sư AI/ML | `PREVIEW` | 5 / 9 | **5 / 15** | Thiếu Toán tối ưu hóa, EDA/Pandas, Hybrid RAG/Reranking, LLM Evals/Agents/Guardrails, MLOps Monitoring |
| 7 | `qa` | Kỹ sư QA & Kiểm thử tự động | `PREVIEW` | 4 / 7 | **5 / 13** | Bỏ sót 3 item đã có (`tdd`, `integration-testing`, `playwright-pom`), thiếu Test Design, Performance/k6, CI Flaky tests |
| 8 | `data-analyst` | Chuyên viên Phân tích Dữ liệu | `PREVIEW` | 4 / 7 | **4 / 12** | Thiếu Data Cleaning/Pandas, Product Metrics & A/B pitfalls, BI Storytelling/KPI Design, SQL Query Plans & Data Quality |
| 9 | `cloud-engineer` | Kỹ sư Điện toán đám mây | `PREVIEW` | 3 / 7 (3 public) | **4 / 13** (active branches) | Chỉ hiện 3 chủ đề công khai và bị khóa chọn nhánh; thiếu Linux, Docker, K8s, IAM/KMS, Observability & Cost/DR |
| 10 | `devsecops` | Kỹ sư DevSecOps | `PREVIEW` | 4 / 8 | **4 / 13** | Thiếu TLS/Cryptography, Kubernetes, Secrets/SBOM/Supply Chain, Observability & Incident basics |
| 11 | `system-architect` | Kiến trúc sư phần mềm | `PREVIEW` | 3 / 5 | **4 / 12** | Quá mỏng (5 chủ đề); thiếu HTTP APIs, Data Modeling, Transactions, Caching, Scalability (CAP/Sharding) & Reliability Patterns |
| 12 | `security-engineer` | Kỹ sư Bảo mật | `PREVIEW` | 3 / 6 | **4 / 12** | Thiếu Linux, Networking/TLS, Security Fundamentals, IAM/Zero Trust & SOC/Incident Response; 0 practice |
| 13 | `mobile-developer` | Lập trình viên Di động | `PREVIEW` | 3 / 5 | **4 / 11** | Quá mỏng (5 chủ đề); bỏ sót `react-native-navigation-storage`, thiếu JS/TS/React nền, Offline Sync & App Release |

### 3.2 Skill-Based Roadmaps (22 / 45 = 48.9%)

| # | Slug | Tên Skill | Status | Trước (Grp / Pl) | Mục tiêu Wave 1 (Grp / Pl) | Lý do lựa chọn |
|---:|---|---|---|---:|---:|---|
| 14 | `javascript` | JavaScript | `PREVIEW` | 2 / 3 | **3 / 9** | Skill nền tảng phổ biến nhất nhưng chỉ có 3 chủ đề; thiếu Scope/Closures/OOP, Async/DOM/Web APIs, Testing |
| 15 | `typescript` | TypeScript | `PREVIEW` | 2 / 2 | **3 / 8** | Chỉ có 2 chủ đề (1 JS + 1 TS); thiếu Utility/Mapped/Conditional types, TSConfig, Zod runtime boundary, Testing |
| 16 | `react` | React | `PREVIEW` | 3 / 4 | **3 / 9** | Chỉ có 1 item React cốt lõi; thiếu Hooks/State architecture, Routing/TanStack Query, Forms/RTL Testing |
| 17 | `nextjs` | Next.js | `PREVIEW` | 2 / 4 | **3 / 8** | Thiếu JS/TS nền, React Hooks/State, Server Actions/Caching/Middleware & Testing/E2E |
| 18 | `html` | HTML5 | `PREVIEW` | 2 / 2 | **3 / 7** | Chỉ có 2 chủ đề; thiếu Web Platform/DOM, Forms/Validation/Media/SEO, CSS/Performance & E2E Accessibility |
| 19 | `css` | CSS | `PREVIEW` | 2 / 2 | **3 / 7** | Chỉ có 2 chủ đề; thiếu Cascade/Specificity/Box Model, Animations/Architecture, HTML/Tailwind/Web Perf |
| 20 | `angular` | Angular | `PREVIEW` | 2 / 3 | **3 / 8** | Chỉ có 3 chủ đề; thiếu JS/Web Platform nền, Angular Routing/Guards/Forms/Testing, TypeScript nâng cao |
| 21 | `vue` | Vue.js | `PREVIEW` | 2 / 3 | **3 / 7** | Chỉ có 3 chủ đề; thiếu HTML/CSS nền, TypeScript, Vue Forms/Testing/Nuxt & Frontend Perf |
| 22 | `nodejs` | Node.js | `PREVIEW` | 2 / 5 | **3 / 9** | Thiếu TypeScript, Frameworks (Express/Fastify)/DB, Caching/Redis, Testing & Production Profiling |
| 23 | `python` | Python | `PREVIEW` | 3 / 6 | **3 / 9** | Thiếu OOP/`pytest`/Typing (Ruff/Mypy), Asyncio/Web APIs & SQL/Data integration |
| 24 | `java` | Java | `SUPPORTED` | 1 / 5 | **3 / 8** | `SUPPORTED` nhưng chỉ có 1 group và 5 chủ đề, 0 practice; thiếu OOP/Collections/Generics, Streams/Lambda, JUnit/Mockito |
| 25 | `spring-boot` | Spring Boot | `SUPPORTED` | 1 / 6 | **3 / 9** | `SUPPORTED` nhưng chỉ có 1 group, 0 practice; bỏ sót 2 item đã có (`spring-data-jpa`, `spring-security-jwt`) |
| 26 | `sql` | SQL | `SUPPORTED` | 1 / 7 | **3 / 8** | `SUPPORTED` nhưng chỉ có 1 group phẳng; bổ sung `sql-views-constraints-triggers` và chia 3 giai đoạn rõ ràng |
| 27 | `git-github` | Git và GitHub | `SUPPORTED` | 1 / 4 | **2 / 5** | `SUPPORTED` nhưng chỉ có 1 group; kích hoạt `git-branching-strategies` và phân tách 2 giai đoạn rõ ràng |
| 28 | `networking` | Mạng máy tính | `SUPPORTED` | 1 / 5 | **2 / 8** | `SUPPORTED` nhưng chỉ có 1 group, 4/5 item thiếu practice; bổ sung HTTP/APIs & Switching/NAT/Firewall/Packet capture |
| 29 | `postgresql` | PostgreSQL | `PREVIEW` | 2 / 3 | **3 / 7** | Chỉ có 3 chủ đề; thiếu SQL Core, Window Functions/CTE, Transactions/ACID, MVCC/Vacuum/Backup & Security |
| 30 | `redis` | Redis | `PREVIEW` | 2 / 3 | **3 / 6** | Chỉ có 3 chủ đề; thiếu Cache Consistency, Persistence (RDB/AOF)/Eviction/Sentinel-Cluster & Rate Limiting |
| 31 | `docker` | Docker | `PREVIEW` | 2 / 4 | **3 / 6** | Bổ sung Multi-stage/BuildKit Cache, Container Networking/Storage & Production CI/Registry workflow |
| 32 | `kubernetes` | Kubernetes | `PREVIEW` | 2 / 4 | **3 / 8** | Chỉ có 1 item K8s thực sự; thiếu Workloads/StatefulSets/Storage, RBAC/Probes/HPA/Helm & Container Security |
| 33 | `aws` | Amazon Web Services (AWS) | `PREVIEW` | 2 / 3 | **3 / 8** | Chỉ có 3 chủ đề, 0 practice; thiếu IAM/KMS/Governance, Serverless (Lambda)/CloudWatch/Cost, Linux/Docker/IaC |
| 34 | `linux` | Linux | `PREVIEW` | 2 / 3 | **3 / 7** | Chỉ có 3 chủ đề; thiếu Networking/TLS diagnostics, Disks/Inodes/Journald/Troubleshooting, Docker/Security basics |
| 35 | `system-design` | Thiết kế Hệ thống | `PREVIEW` | 2 / 3 | **3 / 8** | Quá mỏng (3 chủ đề); thiếu Scalability (LB/Sharding/CAP), Reliability Patterns (Rate Limit/Outbox), SQL/Redis/Event-driven/Observability |

---

## 4. Kiến trúc Dataset nâng cấp (Canonical Sources, Items, Groups)

- **Nguồn chuẩn mới (`data/canonical/sources/enrichment-wave1.ts`):** Tổng hợp từ tài liệu chính thức (MDN, web.dev, TypeScript Handbook, React, Next.js, Angular, Vue, Node.js, Python, Oracle Java, Spring Docs, PostgreSQL 18, Redis Docs, Docker Docs, Kubernetes Docs, AWS Docs, Linux man-pages, Apache Airflow/Spark/Iceberg, dbt, OWASP, NIST, k6, roadmap.sh).
- **Tier-2 Resources & Mappings (`data/canonical/resources/enrichment-wave1.ts`):** Cung cấp tối thiểu `>= 2` tài nguyên `FREE` đã `REVIEWED` cho mỗi Item mới và Item thiếu tài nguyên ở Wave 1.
- **Canonical Items mới (`data/canonical/items/wave1-*.ts`):**
  - `wave1-frontend.ts` (12 Items mới)
  - `wave1-backend.ts` (13 Items mới)
  - `wave1-devops-cloud.ts` (11 Items mới)
  - `wave1-data-ai-qa.ts` (10 Items mới)
  - Tổng: **46 Canonical Items mới** + **9 Unused Items kích hoạt lại** + **56 Existing Items nâng cấp chiều sâu** = **111 Items được biên soạn/nâng cấp**.

---

## 5. Dataset đã tạo & Nâng cấp trong Đợt 1 (Wave 1 Artifacts)

### 5.1 Thống kê thay đổi toàn Corpus (`HEAD` → `Wave 1`)

| Chỉ số | Trước nâng cấp (`HEAD`) | Sau nâng cấp (`Wave 1`) | Thay đổi |
|---|---:|---:|---:|
| Roadmaps tổng / công khai | 70 / 66 | 70 / 66 | `frontend.react/vue` & `cloud.aws/agnostic` mở khóa `DRAFT → PREVIEW` |
| Roadmaps đã nâng cấp sâu | 0 | **35** (`13` Role + `22` Skill) | 50.0% catalog hoàn chỉnh đa giai đoạn |
| Canonical Items | 142 | **188** | **+46 Items mới** (`100%` Item trong 35 Wave 1 roadmaps đạt chuẩn) |
| Items chưa gắn Roadmap | 10 | **1** (`php-modern-syntax`) | **9/10** Items tồn đọng đã gắn đúng lộ trình; `php-modern-syntax` giữ cho Wave 2 |
| Canonical Sources | 581 | **690** | **+109 nguồn chính thức** (`109/109` HTTP 2xx/3xx verified) |
| Tier-2 Resources (`REVIEWED` `FREE`) | 324 (`280` reviewed) | **515 (`507` reviewed)** | **+191 mới** + promote **36** bản ghi `FREE` chính thức của Wave 1 |
| Item-Resource Mappings (`REVIEWED`) | 367 (`299` reviewed) | **575 (`561` reviewed)** | **+208 mới** + promote **54** liên kết của Wave 1 |
| Tổng Core Ideas / Examples / Practice / Câu hỏi | 446 / 265 / 45 / 1,354 | **607 / 421 / 156 / 2,694** | `+161` ideas, `+156` examples, `+111` practice, `+1,340` review questions |
| Số Items đạt `>=15` câu hỏi & `>=1` practice | 45 / 142 | **156 / 188** | Tăng thêm trọn bộ **111 Items** (`46` mới + `65` enriched) |
| Compact Snapshot Size / Content Hash | `—` | `4,978,480` bytes / `002b4a00d866c09ddfc6be8c9b2750ee6ce552bdc474d4686bbc70988d15aecc` | Dưới giới hạn `7,500,000` bytes của Agent Snapshot |

### 5.2 Tệp nguồn Canonical & Công cụ đồng bộ đã thêm/cập nhật

- **Sources:** [`data/canonical/sources/enrichment-wave1.ts`](../../data/canonical/sources/enrichment-wave1.ts) (109 nguồn chính thức từ MDN, React, Next.js, TypeScript, Angular, Node.js, Python, Oracle Java SE 25, Spring Boot 4.1, PostgreSQL 18, Redis, CNCF/Kubernetes, Docker, AWS, Linux man7, HashiCorp Terraform, Airflow, dbt, Iceberg, Martin Fowler, OWASP) và [`data/canonical/sources/index.ts`](../../data/canonical/sources/index.ts).
- **46 Canonical Items mới:** [`wave1-frontend.ts`](../../data/canonical/items/wave1-frontend.ts) (12), [`wave1-backend.ts`](../../data/canonical/items/wave1-backend.ts) (13), [`wave1-devops-cloud.ts`](../../data/canonical/items/wave1-devops-cloud.ts) (11), [`wave1-data-ai-qa.ts`](../../data/canonical/items/wave1-data-ai-qa.ts) (10).
- **Làm giàu 65 Canonical Items hiện hữu:** [`wave1-merge.ts`](../../data/canonical/items/wave1-merge.ts) và [`wave1-enrich-part1.ts`](../../data/canonical/items/wave1-enrich-part1.ts)..[`wave1-enrich-part4.ts`](../../data/canonical/items/wave1-enrich-part4.ts), gắn qua [`data/canonical/items/index.ts`](../../data/canonical/items/index.ts) — bảo toàn toàn bộ `item.id`, `outcomes[].id`, `coreIdeas[].id`, `sourceIds` và câu hỏi cũ.
- **Resources & Mappings:** [`data/canonical/resources/wave1-merge.ts`](../../data/canonical/resources/wave1-merge.ts), [`data/canonical/resources/enrichment-wave1.ts`](../../data/canonical/resources/enrichment-wave1.ts) và [`data/canonical/resources/index.ts`](../../data/canonical/resources/index.ts).
- **35 Roadmaps/Skills Upgrades:** [`wave1-merge.ts`](../../data/canonical/roadmaps/wave1-merge.ts), [`wave1-upgrades-roles.ts`](../../data/canonical/roadmaps/wave1-upgrades-roles.ts) (13 Role), [`wave1-upgrades-skills.ts`](../../data/canonical/roadmaps/wave1-upgrades-skills.ts) (22 Skill), [`roles.ts`](../../data/canonical/roadmaps/roles.ts), [`skills.ts`](../../data/canonical/roadmaps/skills.ts) và [`data/canonical/roadmaps/index.ts`](../../data/canonical/roadmaps/index.ts) — đồng bộ phân tầng đa giai đoạn ngay từ file gốc của 6 lộ trình `SUPPORTED` (`backend` 7 giai đoạn tách riêng SQL/PostgreSQL (8) & Spring Boot (8), `java` 3, `spring-boot` 3, `sql` 3, `git-github` 2, `networking` 2), loại bỏ tiền tố `"Giai đoạn N: "` gây lặp trên tiêu đề 35 lộ trình, giữ nguyên toàn bộ `placement.id` cũ và bảo toàn các bất biến của `SUPPORTED` roadmaps (`foundation` làm Stage 1 trên `backend`, `sql` 8 mục phù hợp trang AI Operator `read_skill` `readPageLimit=8`, `java` requirement `io[0]`, `coverageManifest` `ACCEPTED` 100%).
- **Generated Corpus & Grounding:** [`data/generated/CANONICAL-CORPUS.json`](../generated/CANONICAL-CORPUS.json), [`data/canonical/verify.ts`](../../data/canonical/verify.ts), [`data/README.md`](../README.md), [`services/ai-service/config/approved-knowledge-export.v1.json`](../../services/ai-service/config/approved-knowledge-export.v1.json).

---

## 6. Bảng đối chiếu Trước / Sau của 35 Roadmaps & Skills Wave 1

| Roadmap / Skill | Loại | Trạng thái | Trước (Groups / Items / Relations) | Sau (Groups / Items / Relations) | Thay đổi nhánh (Branch) |
|---|---|---|---|---|---|
| `backend` | Role | `SUPPORTED` | `1 / 32 / 24` | **`7 / 44 / 35`** | `backend.java: SUPPORTED` (giữ nguyên) |
| `frontend` | Role | `PREVIEW` | `5 / 12 / 5` | **`5 / 26 / 20`** | `frontend.react, frontend.vue: DRAFT → PREVIEW` |
| `full-stack` | Role | `PREVIEW` | `5 / 11 / 5` | **`5 / 23 / 11`** | — |
| `devops` | Role | `PREVIEW` | `5 / 10 / 3` | **`5 / 24 / 12`** | — |
| `data-engineer` | Role | `PREVIEW` | `4 / 6 / 3` | **`5 / 18 / 8`** | — |
| `ai-ml-engineer` | Role | `PREVIEW` | `5 / 9 / 4` | **`5 / 17 / 9`** | — |
| `qa` | Role | `PREVIEW` | `4 / 7 / 3` | **`5 / 17 / 7`** | — |
| `data-analyst` | Role | `PREVIEW` | `4 / 7 / 5` | **`4 / 13 / 7`** | — |
| `cloud-engineer` | Role | `PREVIEW` | `3 / 7 / 4` | **`4 / 19 / 9`** | `cloud.aws, cloud.agnostic: DRAFT → PREVIEW` |
| `devsecops` | Role | `PREVIEW` | `4 / 8 / 7` | **`4 / 15 / 8`** | — |
| `system-architect` | Role | `PREVIEW` | `3 / 5 / 4` | **`4 / 15 / 6`** | — |
| `security-engineer` | Role | `PREVIEW` | `3 / 6 / 3` | **`4 / 14 / 6`** | — |
| `mobile-developer` | Role | `PREVIEW` | `3 / 5 / 3` | **`4 / 13 / 6`** | — |
| `javascript` | Skill | `PREVIEW` | `2 / 3 / 1` | **`3 / 9 / 5`** | — |
| `typescript` | Skill | `PREVIEW` | `2 / 2 / 1` | **`3 / 8 / 4`** | — |
| `react` | Skill | `PREVIEW` | `3 / 4 / 2` | **`3 / 9 / 6`** | — |
| `nextjs` | Skill | `PREVIEW` | `2 / 4 / 3` | **`3 / 8 / 5`** | — |
| `html` | Skill | `PREVIEW` | `2 / 2 / 1` | **`3 / 7 / 3`** | — |
| `css` | Skill | `PREVIEW` | `2 / 2 / 1` | **`3 / 7 / 4`** | — |
| `angular` | Skill | `PREVIEW` | `2 / 3 / 2` | **`3 / 8 / 4`** | — |
| `vue` | Skill | `PREVIEW` | `2 / 3 / 2` | **`3 / 7 / 3`** | — |
| `nodejs` | Skill | `PREVIEW` | `2 / 5 / 4` | **`3 / 9 / 6`** | — |
| `python` | Skill | `PREVIEW` | `3 / 6 / 4` | **`3 / 9 / 6`** | — |
| `java` | Skill | `SUPPORTED` | `1 / 5 / 4` | **`3 / 8 / 7`** | — |
| `spring-boot` | Skill | `SUPPORTED` | `1 / 6 / 5` | **`3 / 9 / 8`** | — |
| `sql` | Skill | `SUPPORTED` | `1 / 7 / 6` | **`3 / 8 / 7`** | — |
| `git-github` | Skill | `SUPPORTED` | `1 / 4 / 2` | **`2 / 5 / 4`** | — |
| `networking` | Skill | `SUPPORTED` | `1 / 5 / 5` | **`2 / 8 / 7`** | — |
| `postgresql` | Skill | `PREVIEW` | `2 / 3 / 2` | **`3 / 7 / 5`** | — |
| `redis` | Skill | `PREVIEW` | `2 / 3 / 2` | **`3 / 6 / 4`** | — |
| `docker` | Skill | `PREVIEW` | `2 / 4 / 3` | **`3 / 6 / 5`** | — |
| `kubernetes` | Skill | `PREVIEW` | `2 / 4 / 2` | **`3 / 8 / 5`** | — |
| `aws` | Skill | `PREVIEW` | `2 / 3 / 2` | **`3 / 8 / 6`** | — |
| `linux` | Skill | `PREVIEW` | `2 / 3 / 2` | **`3 / 7 / 4`** | — |
| `system-design` | Skill | `PREVIEW` | `2 / 3 / 2` | **`3 / 8 / 5`** | — |

---

## 7. Kết quả Kiểm chứng & Chất lượng (Verification Evidence)

1. **Kiểm tra Nguồn, Syntax & Ràng buộc Dữ liệu:**
   - **URL Official Sources:** `109 / 109` nguồn mới `wave1.*` kiểm tra HTTP live trả về `2xx/3xx`, `0` lỗi 403/404.
   - **Syntax Code Examples:** Kiểm tra 100% ví dụ JS/TS/JSON bằng TypeScript compiler (`0` lỗi) và `32` ví dụ Python bằng `ast.parse` (`0` lỗi).
   - **`validateRoadmapDataset` + `pnpm data:verify`:** Đạt (`ALL INVARIANTS PASSED PERFECTLY!`), `0` lỗi cấu trúc; `100%` Item thuộc 35 Wave 1 roadmaps đạt chuẩn (`>=3` coreIdeas, `>=2` examples kèm `expectedResult`, `>=1` practice, `15–25` câu hỏi kèm `>=4` MCQ, `>=2` `REVIEWED` `FREE` resources).
2. **Automated Test Suites sau lần sửa cuối:**
   - `pnpm vitest run tests/seed/`: **8 files / 38 tests passed** (`roadmap-catalog.test.ts` cập nhật snapshot từ `45 → 89` items trên nhóm demo 10 roadmaps).
   - `pnpm --filter @lms/types test`: **30 files / 469 tests passed** (`career-intelligence.test.ts` & `career-skill-composition.test.ts` cập nhật kỳ vọng phản ánh `sql` 8 items, `typescript` 8 items, `docker` 6 items, `git-github` 5 items, và React exact foundation match).
   - `pnpm --filter @lms/catalog-service test -- test/roadmap/`: **6 files / 60 tests passed**.
   - `pnpm --filter web-client test`: **178 files / 964 tests passed**.
   - `@lms/ai-service` (sau chỉnh `sql` vừa trang `readPageLimit = 8`): `test/qualification/corpus.test.ts` **33 / 33 passed**, `test/learning-companion/` **11 files / 380 tests passed**. *(Lưu ý trong lần chạy toàn suite `ai-service` trước đó có 3 bài kiểm thử phụ thuộc đồng hồ/ngày hardcode trong `2026` — `research-delegation.test.ts`, `research-collaboration-handoff.test.ts`, `ai-capability.service.test.ts` — và 1 bài tạo junction symlink trên Windows sandbox `research-study-capture.test.ts` `EPERM`, đều nằm ngoài phạm vi dataset/catalog.)*
3. **Kiểm chứng Local Development Cô lập (Postgres Docker `127.0.0.1:5433/nexedu_catalog`, revision 8 `PUBLISHED`, + Kong `8000` + `catalog-service:3002` + `web-client:3000`, `CACHE_REDIS_URL=redis://127.0.0.1:16379`):**
   - **API Gateway (`/course/api/public/roadmaps/backend`):** HTTP `200`, phục vụ `7` giai đoạn (`foundation`: 7, `api-security`: 3, `storage-caching`: 4, `java-runtime`: 5, `postgresql-sql`: 8, `spring-boot-backend`: 8, `testing-scale`: 9 = `44` chủ đề) cùng các lộ trình `java` (`3 / 8`), `sql` (`3 / 8`), `spring-boot` (`3 / 9`), `git-github` (`2 / 5`), `networking` (`2 / 8`).
   - **Playwright Chromium MCP (Desktop `1280x800` & Mobile `375x812`):**
     - `/roadmaps/backend` (chế độ Graph & `?view=sections` Danh sách theo phần): hiển thị đủ 7 giai đoạn (`01`..`07`), `44 chủ đề học`, không lặp nhãn `"Giai đoạn N:"`, `scrollWidth=375 <= innerWidth=375` (`overflow: false`).
     - `/roadmaps/java` (`3` giai đoạn / `8` chủ đề), `/roadmaps/spring-boot` (`3` giai đoạn / `9` chủ đề), `/roadmaps/sql` (`3` giai đoạn / `8` chủ đề), `/roadmaps/git-github` (`2` giai đoạn / `5` chủ đề), `/roadmaps/networking` (`2` giai đoạn / `8` chủ đề): hiển thị đúng phân tách đa giai đoạn, không overflow trên `375x812`, `0` lỗi console JS ứng dụng (chỉ có 401 dự kiến khi khách vãng lai gọi `/api/roadmap-progress/*`).
     - Kiểm tra đối chiếu read-only trên Production (`https://nexedu.click/roadmaps/backend`): hiện tại Production vẫn đang phục vụ dữ liệu cũ (`"Nền tảng và thực hành"` — 1 giai đoạn) do nhánh `binhdevk4` chưa được merge/deploy theo đúng quy tắc cách ly Production.

---

## 8. Backlog Đợt nâng cấp tiếp theo (Wave 2 — 35 Roadmaps & Skills còn lại)

Đề xuất triển khai Đợt 2 cho **35 Roadmaps & Skills còn lại** để đạt 100% chuẩn chất lượng toàn catalog:
1. **12 Role Roadmaps (tổng `25 - 13 = 12`):**
   - `PREVIEW` (8): `android-developer`, `api-designer`, `bi-analyst`, `database-administrator`, `ios-developer`, `mlops-engineer`, `network-engineer`, `sre-engineer`.
   - `DRAFT` (4 — cần hoàn thiện bộ Item chuyên ngành trước khi mở `PREVIEW`): `ai-red-teaming`, `blockchain-developer`, `embedded-systems`, `game-developer`.
2. **23 Skill Roadmaps còn lại (`PREVIEW`, tổng `45 - 22 = 23`):** `ansible`, `apache-kafka`, `apache-spark`, `aspnet-core`, `bash`, `cicd`, `cpp`, `csharp`, `data-warehousing`, `deep-learning-pytorch`, `django`, `fastapi`, `golang`, `graphql`, `machine-learning`, `microservices`, `mongodb`, `mysql`, `nestjs`, `rag-systems`, `rust`, `tailwind`, `terraform` (cùng việc gắn `php-modern-syntax` khi mở rộng mảng PHP nếu cần).
3. **Nâng cấp các Canonical Item thuộc Wave 2:** Tiếp tục làm giàu ~32 Item nền thuần Wave 2 (hiện mới có `3–7` câu hỏi và `0` practice như `golang-*`, `rust-*`, `csharp-*`, `nestjs-*`, `fastapi-*`, `django-*`, `aspnet-*`, `mongodb-*`, `mysql-innodb-engine`, `ansible-*`, `graphql-*`, `sql-transactions-acid`) để đồng bộ chuẩn `>=15 câu hỏi + >=2 tài liệu REVIEWED + >=1 practice`. *(Toàn bộ Item dùng chung với Wave 1 đã được nâng cấp xong nên Wave 2 kế thừa trực tiếp.)*
