# Release / Deploy Handoff Note — Wave 1 Roadmap & Skill Knowledge Upgrade (`binhdevk4`)

**Nhánh chứa thay đổi:** `binhdevk4`  
**Cập nhật lần cuối:** 2026-12-10  
**Mục đích:** Ghi chú rõ những thay đổi về dữ liệu kiến thức Roadmap/Skill và các bước bắt buộc khi bạn gộp cùng các fix khác để build & deploy một lần lên Production (`nexedu.click`).  
**Tài liệu chi tiết:** [ROADMAP-SKILL-KNOWLEDGE-QUALITY-UPGRADE-MASTER-PLAN.md](../roadmap/ROADMAP-SKILL-KNOWLEDGE-QUALITY-UPGRADE-MASTER-PLAN.md)

---

## 1. Tóm tắt thay đổi trong gói này

- **Nâng cấp Wave 1 cho 35 / 70 Roadmaps & Skills (50.0% catalog):** `13` Role-based + `22` Skill-based, phân tách tiến trình học từ `2–7` giai đoạn rõ ràng (không còn lộ trình công khai nào dồn hết vào 1 `Giai đoạn 1`).
  - Riêng `backend` (`Lập trình viên Backend — Java, Spring Boot, PostgreSQL`) chuyển từ **1 giai đoạn / 32 chủ đề** → **7 giai đoạn / 44 chủ đề** (tách riêng SQL/PostgreSQL `8` mục và Spring Boot `8` mục) và đồng bộ trực tiếp cả trong [roles.ts](../../data/canonical/roadmaps/roles.ts) lẫn [wave1-upgrades-roles.ts](../../data/canonical/roadmaps/wave1-upgrades-roles.ts).
  - Các Skill `SUPPORTED` còn lại (`java` `3/8`, `spring-boot` `3/9`, `sql` `3/8`, `git-github` `2/5`, `networking` `2/8`) cũng đã phân giai đoạn đồng bộ trong [skills.ts](../../data/canonical/roadmaps/skills.ts) và [wave1-upgrades-skills.ts](../../data/canonical/roadmaps/wave1-upgrades-skills.ts).
  - Loại bỏ tiền tố `"Giai đoạn N: "` gây hiển thị lặp trên tiêu đề group của toàn bộ 35 roadmaps Wave 1.
  - Mở khóa `frontend.react`, `frontend.vue`, `cloud.aws`, `cloud.agnostic` từ `DRAFT` → `PREVIEW` (để người học xem đủ chủ đề và dùng nút **"Chọn theo học"**).
- **Mở rộng & làm sâu kho Canonical Knowledge:**
  - `188` Canonical Items (`+46` items mới, làm giàu `65` items, tái kích hoạt `9/10` unused items; `156` items thuộc Wave 1 đều đạt `>=15` câu hỏi kèm MCQ, `>=2` examples, `>=1` practice, `>=2` tài nguyên `FREE` đã `REVIEWED`).
  - `690` Canonical Sources (`+109` nguồn chính thức `wave1.*`), `515` Tier-2 Resources (`507` `REVIEWED`), `575` Item-Resource Mappings (`561` `REVIEWED`).
  - **Không có thay đổi Prisma schema / SQL migration (`0` migration mới).**
- **Thông số xác thực hiện hành của bộ dữ liệu:**
  - Corpus file: [CANONICAL-CORPUS.json](../../data/generated/CANONICAL-CORPUS.json)
  - SHA-256 Content Hash ([verify.ts](../../data/canonical/verify.ts)): `002b4a00d866c09ddfc6be8c9b2750ee6ce552bdc474d4686bbc70988d15aecc`
  - Compact public snapshot size: `4,978,480` bytes (dưới ngưỡng `7,500,000` bytes của Agent Snapshot)
  - AI Approved Export: [approved-knowledge-export.v1.json](../../services/ai-service/config/approved-knowledge-export.v1.json) đã đồng bộ đủ `690 / 690` sources.

---

## 2. Checklist BẮT BUỘC khi Deploy lên Production

> **Cảnh báo quan trọng:** `catalog-service` phục vụ lộ trình từ bảng `roadmap_catalog_state` trong `catalog-postgres` trên VPS chứ **không đọc trực tiếp** `CANONICAL-CORPUS.json` ở runtime. Vì vậy **bắt buộc thực hiện cả Bước 1 (deploy image mới) VÀ Bước 2 (Review → Publish dataset mới vào DB)**, nếu chỉ deploy container thì `nexedu.click/roadmaps` vẫn sẽ hiển thị dữ liệu cũ (1 giai đoạn).

### Bước 1 — Build & Deploy Image (khi gộp cùng các fix khác từ nhánh `deploy`)

- **Bắt buộc build & recreate đồng bộ nhóm AI (`AI_IMAGE`: `ai-service`, `ai-dispatcher`, `ai-worker`):** [companion-grounding.ts](../../services/ai-service/src/learning-companion/companion-grounding.ts) nạp trực tiếp `services/ai-service/config/approved-knowledge-export.v1.json` từ image; image cũ không có `109` source `wave1.*` mới sẽ không ground/cite được các nguồn mới khi AI đọc dữ liệu Catalog mới.
- **Deploy kèm `catalog-service` / `web-client` (khuyến nghị cùng đợt release chung):** Không có migration DB mới cho gói kiến thức này.
- Trước khi build/release trên nhánh `deploy`, chạy lại kiểm tra hợp lệ từ repo root:
  ```bash
  pnpm data:verify
  pnpm exec tsx scripts/roadmap-centric/import.ts
  ```

### Bước 2 — Nạp & Xuất bản `CANONICAL-CORPUS.json` lên Production `catalog-postgres`

Thực hiện **sau khi** image mới (đặc biệt là `AI_IMAGE`) đã chạy `READY` trên Production:

1. Đăng nhập tài khoản **Admin Editor** để đẩy `data/generated/CANONICAL-CORPUS.json` (hash `002b4a00d866c09ddfc6be8c9b2750ee6ce552bdc474d4686bbc70988d15aecc`) vào bản nháp (`PUT /course/api/admin/roadmaps/draft` với `expectedRevision` hiện hành, hoặc qua giao diện Admin).
   - *Lưu ý xung đột:* Nếu trên Production có sửa đổi thủ công trước đó chưa có trong repo, đọc `GET /course/api/admin/roadmaps/state` để đối chiếu hoặc merge theo `scripts/roadmap-centric/content-delta.ts` trước khi ghi đè; không thay đổi hoặc xóa stable `item.id` đang publish (`STABLE_ITEM_ID` guard sẽ chặn nếu thiếu).
2. Đăng nhập tài khoản **Reviewer độc lập (khác Editor)** để kiểm duyệt (`POST /course/api/admin/roadmaps/review` với `expectedRevision` và `reviewNote >= 5` ký tự).
3. Xuất bản (`POST /course/api/admin/roadmaps/publish` với `expectedRevision`).
   - Toàn bộ `item.id` và `placement.id` cũ đều được giữ nguyên nên **không làm hỏng tiến độ học / `My Roadmap` hiện có** của người học.
   - `RoadmapService.publish()` tự tăng `revision` & `publishedAt`, nên `cache:roadmaps:published:*` trong Redis và L1 RAM cache của `catalog-service` tự chuyển sang phiên bản mới mà không cần `FLUSH` Redis.

### Bước 3 — Verify nhanh trên Production sau Publish

1. Mở `https://nexedu.click/roadmaps/backend` (hoặc kiểm tra readback qua Admin/API gateway tương ứng):
   - Thấy **7 giai đoạn** (`01`..`07`), **44 chủ đề**, không lặp tiền tố `"Giai đoạn N:"`.
2. Mở `https://nexedu.click/roadmaps/frontend`, `/roadmaps/cloud-engineer`, `/roadmaps/java`, `/roadmaps/spring-boot`, `/roadmaps/sql`, `/roadmaps/git-github`, `/roadmaps/networking`:
   - `frontend` (`5` giai đoạn / `26` chủ đề, chọn được nhánh React/Vue), `cloud-engineer` (`4` giai đoạn / `19` chủ đề, chọn được nhánh AWS/Agnostic).
   - Các skill `SUPPORTED` đều hiển thị 2–3 giai đoạn đầy đủ.

---

## 3. Phạm vi CHƯA làm (Wave 2 Backlog — để biết trạng thái hiện tại)

- **35/70 roadmaps còn lại chưa nâng cấp chiều sâu** (đã có tối thiểu 2–4 giai đoạn khung, chưa nâng cấp item & độ phủ sâu như Wave 1):
  - `12` Role (`8 PREVIEW` + `4 DRAFT` đang ẩn: `ai-red-teaming`, `blockchain-developer`, `embedded-systems`, `game-developer`).
  - `23` Skill `PREVIEW` (xem danh sách tại [MASTER-PLAN §8](../roadmap/ROADMAP-SKILL-KNOWLEDGE-QUALITY-UPGRADE-MASTER-PLAN.md#8-backlog-đợt-nâng-cấp-tiếp-theo-wave-2--35-roadmaps--skills-còn-lại)).
- **`32` Items thuần Wave 2** vẫn ở mức nền (`5–9` câu hỏi, `0` practice, `0` MCQ options, `0–2` resources) và `1` item tồn từ trước (`php-modern-syntax`) chưa gắn roadmap.
- **Lưu ý nhỏ trong `156` Wave 1 Items:** `100%` đạt `>=2` examples, `>=1` practice, `>=15` câu hỏi (`>=4` MCQ), `>=2` `REVIEWED` `FREE` resources; riêng `13` item đã enrich từ đợt `2026-12-04` (`docker-compose-orchestration`, `git-recovery`, `git-repository-hygiene`, `spark-rdd-dataframes`, `sql-advanced-queries`, `sql-query-plans`, `sql-safe-queries`, `sql-schema-evolution`, `sql-transactions`, `tailwind-utility-first`, `terraform-hcl-state`, `vue-reactivity-composition`, `vue-router-pinia`) vẫn giữ `2` `coreIdeas` chuyên sâu hiện hữu.

---

## 4. Danh sách tệp thay đổi trên `binhdevk4` (thuộc phần nâng cấp kiến thức)

### Tệp sửa đổi (13)
- `data/README.md`
- `data/canonical/verify.ts`
- `data/canonical/sources/index.ts`
- `data/canonical/items/index.ts`
- `data/canonical/resources/index.ts`
- `data/canonical/roadmaps/index.ts`
- `data/canonical/roadmaps/roles.ts`
- `data/canonical/roadmaps/skills.ts`
- `data/generated/CANONICAL-CORPUS.json`
- `services/ai-service/config/approved-knowledge-export.v1.json`
- `tests/seed/roadmap-catalog.test.ts`
- `packages/types/test/career-intelligence.test.ts`
- `packages/types/test/career-skill-composition.test.ts`

### Tệp thêm mới (17)
- `data/canonical/sources/enrichment-wave1.ts`
- `data/canonical/items/wave1-frontend.ts`
- `data/canonical/items/wave1-backend.ts`
- `data/canonical/items/wave1-devops-cloud.ts`
- `data/canonical/items/wave1-data-ai-qa.ts`
- `data/canonical/items/wave1-enrich-part1.ts` .. `wave1-enrich-part4.ts`
- `data/canonical/items/wave1-merge.ts`
- `data/canonical/resources/enrichment-wave1.ts`
- `data/canonical/resources/wave1-merge.ts`
- `data/canonical/roadmaps/wave1-merge.ts`
- `data/canonical/roadmaps/wave1-upgrades-roles.ts`
- `data/canonical/roadmaps/wave1-upgrades-skills.ts`
- `docs/roadmap/ROADMAP-SKILL-KNOWLEDGE-QUALITY-UPGRADE-MASTER-PLAN.md`
- `docs/deployment/WAVE1-ROADMAP-KNOWLEDGE-DEPLOY-HANDOFF.md`
