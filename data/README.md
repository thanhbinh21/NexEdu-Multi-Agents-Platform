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
├── items/                             # Canonical Roadmap Items phân tách theo domain
│   ├── part1-frontend-backend.ts      # 34 items: Frontend, Node.js, Spring Boot, Java
│   ├── part2-backend-data.ts          # 35 items: SQL, PostgreSQL, Redis, Kafka, Microservices
│   ├── part3-devops-cloud.ts          # 35 items: Docker, Kubernetes, Linux, Git, CI/CD, Cloud
│   ├── part4-aiml-security-qa.ts      # 35 items: AI/ML, PyTorch, LLM, Security, QA, Testing
│   └── index.ts                       # Aggregator xuất CANDIDATE_ITEMS
├── roadmaps/                          # 70 Roadmaps (25 Role-based, 45 Skill-based)
│   ├── roles.ts                       # Base role roadmaps (Backend, Frontend, DevOps, AI, etc.)
│   ├── roles-expanded.ts              # Specialized & expanded role roadmaps
│   ├── skills.ts                      # Skill-based technology roadmaps
│   └── index.ts                       # Aggregator xuất ALL_CANDIDATE_ROADMAPS (70 roadmaps)
├── sources/                           # Canonical Sources (Tài liệu đặc tả, chuẩn kỹ thuật)
│   ├── sources.ts
│   └── index.ts                       # Xuất CANDIDATE_SOURCES
├── resources/                         # Curated Resources & Item-Resource Mappings
│   ├── resources.ts                   # Educational resources
│   ├── mappings.ts                    # Verified associations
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

- **Dataset Content SHA-256 Hash**: `0d72207a32cc8b3d522430a4cc37278b4a6752cee713d3201e4338df35c9ec95`
- **Roadmaps Total**: `70` (Role-based: `25`, Skill-based: `45`; không suy editorial acceptance từ số lượng)
- **Canonical Items Total**: `142` (Unique stable IDs: 142)
- **Sources Total**: `581`
- **Resources Total**: `324`
- **Item-Resource Mappings Total**: `367`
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
