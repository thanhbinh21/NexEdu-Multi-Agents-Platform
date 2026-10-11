# NexEdu Foundational Data Architecture (`data/`)

Tài liệu hướng dẫn cấu trúc tổ chức và lưu trữ dữ liệu nền tảng của NexEdu.

## 1. Phân loại cấu trúc dữ liệu

| Phân loại | Thư mục | Mục đích | Bản chất |
|---|---|---|---|
| **Canonical Source Data** | `data/canonical/` | Dữ liệu nguồn chuẩn xác được tác giả biên soạn (Roadmaps, Items, Relations, Resources, Sources, Coverage) | Authoritative source of truth |
| **Generated Artifacts** | `data/generated/` | Dữ liệu biên dịch, projected snapshot, coverage reports (`CANONICAL-CORPUS.json`, `WAVE-A-COVERAGE.json`) | Build output (Read-only) |
| **Test Fixtures** | `data/fixtures/`, `scripts/fixtures/` | Dữ liệu kiểm thử, synthetic benchmark corpora, checkpoint seed state | Testing & Verification |
| **Documentation & Audits** | `data/README.md`, `tasks/audits/` | Tài liệu kiến trúc và hồ sơ bằng chứng kiểm toán kỹ thuật lịch sử | Documentation & Evidence |

---

## 2. Cấu trúc chi tiết `data/canonical/`

```
data/canonical/
├── items/                             # 139 Canonical Roadmap Items phân tách theo domain
│   ├── part1-frontend-backend.ts      # 34 items: Frontend, Node.js, Spring Boot, Java
│   ├── part2-backend-data.ts          # 35 items: SQL, PostgreSQL, Redis, Kafka, Microservices
│   ├── part3-devops-cloud.ts          # 35 items: Docker, Kubernetes, Linux, Git, CI/CD, Cloud
│   ├── part4-aiml-security-qa.ts      # 35 items: AI/ML, PyTorch, LLM, Security, QA, Testing
│   └── index.ts                       # Aggregator xuất CANONICAL_ITEMS (139 items)
├── roadmaps/                          # 70 Roadmaps (25 Role-based, 45 Skill-based)
│   ├── roles.ts                       # Base role roadmaps (Backend, Frontend, DevOps, AI, etc.)
│   ├── roles-expanded.ts              # Specialized & expanded role roadmaps
│   ├── skills.ts                      # Skill-based technology roadmaps
│   └── index.ts                       # Aggregator xuất ALL_CANDIDATE_ROADMAPS (70 roadmaps)
├── sources/                           # 284 Canonical Sources (Tài liệu đặc tả, chuẩn kỹ thuật)
│   ├── sources.ts
│   └── index.ts                       # Xuất CANDIDATE_SOURCES (284 sources)
├── resources/                         # 213 Curated Resources & 287 Item-Resource Mappings
│   ├── resources.ts                   # 213 educational resources
│   ├── mappings.ts                    # 287 verified associations
│   └── index.ts                       # Xuất ROADMAP_RESOURCES & ITEM_RESOURCE_MAPPINGS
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

- **Dataset Content SHA-256 Hash**: `872cf2bbca22a1c805a8e3fb4c79faf4571f21bdf880407a888a1b75916611a0`
- **Roadmaps Total**: `70` (Role-based: `25`, Skill-based: `45`; Master Plan: `20`, Expanded: `50`; Wave A Content-ready: `6`)
- **Canonical Items Total**: `139` (Unique stable IDs: 139)
- **Sources Total**: `284`
- **Resources Total**: `213`
- **Item-Resource Mappings Total**: `287`
- **Historical Family Entries**: `40`

---

## 4. Tương thích ngược (Backward Compatibility)

Các shim files tại `scripts/roadmap-centric/` được duy trì để re-export trực tiếp từ `data/canonical/`. Mọi tooling, CI scripts, tests và tiến trình R3 song song đều hoạt động bình thường mà không bị ảnh hưởng.

---

## 5. Lệnh kiểm chứng và vận hành

```bash
# Kiểm chứng toàn diện bất biến dữ liệu và SHA-256 hash
pnpm exec tsx data/canonical/verify.ts

# Chạy preflight validation của roadmap dataset
pnpm exec tsx scripts/roadmap-centric/import.ts

# Xuất catalog ra các tệp generated artifacts và audit evidence
pnpm exec tsx scripts/roadmap-centric/export-catalog.ts

# Chạy bộ kiểm thử seed và catalog
pnpm vitest run tests/seed/roadmap-catalog.test.ts

# Chạy toàn bộ architecture test suite
pnpm test:architecture
```
