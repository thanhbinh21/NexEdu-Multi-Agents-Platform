# NexEdu Foundational Data Architecture (`data/`)

Tài liệu hướng dẫn cấu trúc tổ chức và lưu trữ dữ liệu nền tảng của NexEdu.

## 1. Phân loại cấu trúc dữ liệu

| Phân loại | Thư mục | Mục đích | Bản chất |
|---|---|---|---|
| **Canonical Source Data** | `data/canonical/` | Dữ liệu biên soạn cho importer/tooling (Roadmaps, Items, Relations, Resources, Sources, Coverage); runtime draft/publication vẫn do Course PostgreSQL sở hữu | Authoritative authored input |
| **Generated Artifacts** | `data/generated/` | Một corpus biên dịch duy nhất (`CANONICAL-CORPUS.json`), không fallback sang task snapshots | Build output (Read-only) |
| **Demo Data** | [`data/demo/`](demo/README.md) | Creator có nội dung và Creator trống, hồ sơ, Content, lộ trình, ảnh và kịch bản đơn hàng mô phỏng | Portable development demo |
| **Test Fixtures** | `data/fixtures/`, `scripts/fixtures/` | Dữ liệu kiểm thử, synthetic benchmark corpora, checkpoint seed state | Testing & Verification |
| **Documentation & Evidence** | `data/README.md`, `docs/evidence/` | Kiến trúc dữ liệu và bằng chứng theo ngày; không import research/evaluation JSON thành dataset | Documentation & Evidence |

---

## 2. Cấu trúc chi tiết `data/canonical/`

```
data/canonical/
├── items/                             # Canonical Roadmap Items phân tách theo domain (188 items)
│   ├── part1-frontend-backend.ts      # Base Frontend, Node.js, Spring Boot, Java
│   ├── part2-backend-data.ts          # Base SQL, PostgreSQL, Redis, Kafka, Microservices
│   ├── part3-devops-cloud.ts          # Base Docker, Kubernetes, Linux, Git, CI/CD, Cloud
│   ├── part4-aiml-security-qa.ts      # Base AI/ML, PyTorch, LLM, Security, QA, Testing
│   ├── wave1-frontend.ts              # 12 Wave 1 items: HTML/CSS, JS/TS, React/Next, Angular
│   ├── wave1-backend.ts               # 13 Wave 1 items: Node, Python, Java, SQL/PG, Redis
│   ├── wave1-devops-cloud.ts          # 11 Wave 1 items: Network, Docker, K8s, AWS, Linux, DevSecOps
│   ├── wave1-data-ai-qa.ts            # 10 Wave 1 items: Data Eng, Analytics, AI/ML/LLM, QA, Scale
│   ├── wave1-enrich-part1..4.ts       # Wave 1 enrichment patches cho 65 items (qua wave1-merge.ts)
│   └── index.ts                       # Aggregator xuất CANDIDATE_ITEMS (188 items)
├── roadmaps/                          # 70 Roadmaps (25 Role-based, 45 Skill-based; 35 nâng cấp Wave 1)
│   ├── roles.ts                       # Base role roadmaps (Backend, Frontend, DevOps, AI, etc.)
│   ├── roles-expanded.ts              # Specialized & expanded role roadmaps
│   ├── skills.ts                      # Skill-based technology roadmaps
│   ├── wave1-upgrades-roles.ts        # Wave 1 multi-stage upgrades cho 13 Role roadmaps
│   ├── wave1-upgrades-skills.ts       # Wave 1 multi-stage upgrades cho 22 Skill roadmaps
│   └── index.ts                       # Aggregator xuất ALL_CANDIDATE_ROADMAPS (70 roadmaps)
├── sources/                           # Canonical Sources (690 nguồn chính thức)
│   ├── sources.ts
│   ├── enrichment-wave1.ts            # 109 nguồn chính thức bổ sung cho Wave 1
│   └── index.ts                       # Xuất CANDIDATE_SOURCES (690 sources)
├── resources/                         # Curated Resources & Item-Resource Mappings
│   ├── resources.ts                   # Educational resources
│   ├── mappings.ts                    # Verified associations
│   ├── enrichment-wave1.ts            # Wave 1 FREE REVIEWED resources (191 mới, 36 promoted) & mappings (208 mới, 54 promoted)
│   └── index.ts                       # Xuất ROADMAP_RESOURCES (515) & ITEM_RESOURCE_MAPPINGS (575)
├── coverage/                          # Historical crosswalk & coverage manifests
│   ├── family-crosswalk.json          # 40 historical family crosswalk entries
│   └── index.ts
├── build-catalog.ts                   # Trình biên dịch và kiểm tra tính hợp lệ của Catalog
├── dataset.ts                         # Loader nạp ROADMAP_DATASET
├── verify.ts                          # Script kiểm chứng bất biến (invariants) và SHA-256 hash
└── index.ts                           # Điểm xuất thống nhất cho toàn bộ Canonical Data
```

---

## 3. Các bất biến dữ liệu bắt buộc (Data Invariants)

- **Dataset Content SHA-256 Hash**: `002b4a00d866c09ddfc6be8c9b2750ee6ce552bdc474d4686bbc70988d15aecc`
- **Roadmaps Total**: `70` (Role-based: `25`, Skill-based: `45`; Wave 1 upgraded: `35`; không suy editorial acceptance từ số lượng)
- **Canonical Items Total**: `188` (Unique stable IDs: 188)
- **Sources Total**: `690`
- **Resources Total**: `515`
- **Item-Resource Mappings Total**: `575`
- **Historical Family Entries**: `40`

---

## 4. Tương thích ngược (Backward Compatibility)

Các shim re-export cũ tại `scripts/roadmap-centric/` đã được bỏ sau khi xác minh không còn caller. Tooling và tests import trực tiếp từ `data/canonical/`; thư mục scripts chỉ giữ các lệnh import/export, kiểm tra resources/history và content-delta đang dùng.

---

## 5. Lệnh kiểm chứng và vận hành

Bộ dữ liệu trình diễn nằm tại [`data/demo/creator-catalog.json`](demo/creator-catalog.json). Xem [hướng dẫn và tài khoản demo](demo/README.md); chạy `pnpm seed:demo -- --dry-run` để kiểm tra hoặc `pnpm seed:demo -- --apply` để seed trên development. Mật khẩu được đọc từ `.env` local, không lưu trong JSON.

```bash
# Kiểm chứng toàn diện bất biến dữ liệu và SHA-256 hash
pnpm exec tsx data/canonical/verify.ts

# Chạy preflight validation của roadmap dataset
pnpm exec tsx scripts/roadmap-centric/import.ts

# Xuất duy nhất data/generated/CANONICAL-CORPUS.json; không ghi đè evidence
pnpm exec tsx scripts/roadmap-centric/export-catalog.ts

# Chạy bộ kiểm thử seed và catalog
pnpm vitest run tests/seed/roadmap-catalog.test.ts

# Chạy toàn bộ architecture test suite
pnpm test:architecture
```
