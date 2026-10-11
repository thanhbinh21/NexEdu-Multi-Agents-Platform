> **SUPERSEDED FOR PRODUCT DIRECTION — 2026-10-10, final consolidation.**
> Authority duy nhất là [Final Product Direction & Master Plan](../roadmap/MASTER-PRODUCT-PLAN.md). Các tuyên bố “ACTIVE PRODUCT AUTHORITY”, status/progress contract và phase order trong body dưới đây là lịch sử, không override Master Plan. Giữ nội dung để truy vết quyết định, không dùng làm spec triển khai riêng.

# NexEdu — Roadmap-Centric Product Direction (historical)

> **ACTIVE PRODUCT AUTHORITY DUY NHẤT CỦA NEXEDU**  
> **Ngày ban hành:** 2026-10-10  
> **Authority:** Quyết định của Product Owner (PO Direction 2026-10-10 — Roadmap-Centric Reset).  
> **Áp dụng:** Toàn bộ Agent, Subagent, Designer, Developer và Reviewer. Mọi kế hoạch, đặc tả kiến trúc và tài liệu triển khai mới **bắt buộc** lấy tài liệu này làm căn cứ chuẩn cao nhất. Mọi tài liệu cũ mâu thuẫn với tài liệu này đều bị bãi bỏ về mặt định hướng sản phẩm.

---

## 1. NexEdu là sản phẩm gì?

**NexEdu là nền tảng học công nghệ theo lộ trình (Roadmap-Centric Tech Learning Platform).**

NexEdu giúp người học công nghệ (từ sinh viên, người chuyển ngành đến kỹ sư muốn nâng cao kỹ năng) nhìn thấy bức tranh toàn cảnh, hiểu rõ thứ tự học tập hợp lý, tiếp cận kiến thức cốt lõi chuẩn xác và chọn lựa tài nguyên học tập phù hợp nhất mà không bị lạc giữa ma trận thông tin.

Trọng tâm sản phẩm không phải là một "chợ khoá học video" (LMS marketplace), cũng không phải là một hệ thống taxonomy học thuật 4 tầng trừu tượng, mà là **trải nghiệm học tập trực quan dựa trên lộ trình chuẩn và lộ trình cá nhân hoá linh hoạt**.

---

## 2. Core User Journey

Hành trình trải nghiệm cốt lõi của người học trên NexEdu diễn ra tinh gọn, xuyên suốt:

```
[Khám phá / Explore]
       │
       ▼
[Role-based / Skill-based Roadmap] ──(Trực quan hoá cây tri thức / Graph & Sections)
       │
       ▼
[Roadmap Item Drawer] ───────────────(Click vào từng chủ đề cụ thể)
       │
       ├─► 1. Core Content (Lý thuyết cô đọng + Ví dụ + Ôn tập — 100% Free)
       ├─► 2. Free Resources (Tài liệu chính thức, bài viết chuyên sâu, video tuyển chọn)
       └─► 3. Premium Creator Resources (Khoá học, project, video độc quyền có phí)
       │
       ▼
[Flexible Personal Roadmap (My Roadmap)] ──(Lưu vào lộ trình cá nhân, kéo thả, tùy biến)
       │
       ▼
[Track Progress & Return] ───────────(Đánh dấu: Chưa học / Đang học / Đã xong / Bỏ qua)
```

1. **Khám phá (Explore):** Người học chọn xuất phát từ **Role Roadmap** (định hướng nghề nghiệp mục tiêu) hoặc **Skill Roadmap** (công nghệ/kỹ năng cần trang bị ngay).
2. **Xem lộ trình (Roadmap View):** Quan sát toàn bộ bức tranh kiến thức: thứ tự học logic, các nhánh chuyên sâu (branches), các lựa chọn thay thế (alternative choice sets: ví dụ chọn 1 trong các database/framework).
3. **Mở chủ đề (Roadmap Item):** Xem nội dung cốt lõi của Item ngay trong giao diện drawer thuận tiện:
   - **Core Content (Miễn phí):** Tóm tắt bản chất kỹ thuật, ví dụ thực tế và câu hỏi ôn tập tự kiểm tra do NexEdu biên tập chuẩn tiếng Việt.
   - **Free Resources (Miễn phí):** Các liên kết tài liệu tham khảo mở, bài viết, video chất lượng cao từ cộng đồng và tài liệu chính thức.
   - **Premium Creator Resources (Có phí):** Video bài giảng chuyên sâu, hướng dẫn dự án thực chiến hoặc code mẫu chất lượng cao từ các Creator uy tín.
4. **Cá nhân hoá lộ trình (My Roadmap):** Người học bấm "Lưu vào lộ trình của tôi" để tạo bản sao cá nhân: thoải mái thêm/bớt chủ đề, điều chỉnh thứ tự phù hợp với bản thân.
5. **Theo dõi tiến độ (Progress Tracking):** Đánh dấu trạng thái từng Item (`Not Started` | `In Progress` | `Done` | `Skip`), lưu vị trí đang học (cursor) và quay lại tiếp tục bất kỳ lúc nào.

---

## 3. Role-based và Skill-based Roadmaps

Roadmap là đơn vị cấu trúc cấp 1 của nền tảng, được phân thành đúng 2 loại (`RoadmapKind`):

### 3.1 Role-based Roadmaps (Lộ trình nghề nghiệp)
- **Mục đích:** Hướng dẫn người học toàn bộ các năng lực cần có để sẵn sàng làm việc ở một vị trí cụ thể.
- **Danh mục 7 Role Roadmaps chuẩn:**
  1. **Backend Developer** (`role.backend`)
  2. **Frontend Developer** (`role.frontend`)
  3. **Full Stack Developer** (`role.full-stack`)
  4. **DevOps Engineer** (`role.devops`)
  5. **QA Engineer** (`role.qa`)
  6. **Data Engineer** (`role.data-engineer`)
  7. **AI / ML Engineer** (`role.ai-ml-engineer`)
- **Đặc điểm:** Tích hợp đa dạng kỹ năng (ngôn ngữ, runtime, database, giao thức mạng, kiến trúc, kiểm thử, triển khai), có phân nhánh chuyên biệt (ví dụ: nhánh Java Backend vs Node.js Backend vs Python Backend).

### 3.2 Skill-based Roadmaps (Lộ trình kỹ năng / công nghệ)
- **Mục đích:** Đi sâu vào một công nghệ, ngôn ngữ lập trình hoặc công cụ cụ thể, từ cơ bản đến nâng cao.
- **Danh mục 13 Skill Roadmaps chuẩn:**
  1. **Java** (`skill.java`)
  2. **Python** (`skill.python`)
  3. **JavaScript** (`skill.javascript`)
  4. **TypeScript** (`skill.typescript`)
  5. **SQL** (`skill.sql`)
  6. **Git & GitHub** (`skill.git-github`)
  7. **Linux** (`skill.linux`)
  8. **Computer Networking** (`skill.networking`)
  9. **React** (`skill.react`)
  10. **Node.js** (`skill.nodejs`)
  11. **Spring Boot** (`skill.spring-boot`)
  12. **Docker** (`skill.docker`)
  13. **Kubernetes** (`skill.kubernetes`)
- **Đặc điểm:** Tập trung chuyên môn hoá, giải thích chi tiết cơ chế hoạt động bên dưới (under the hood), best practices và hệ sinh thái của công nghệ đó.

---

## 4. Roadmap Item — Đơn vị tri thức chuẩn dùng chung

- **Định danh duy nhất & Tái sử dụng (Canonical & Reusable):** Mỗi `RoadmapItem` đại diện cho một chủ đề kiến thức thực chất, mạch lạc, có thể học được.
- **Tái sử dụng N:N giữa các Roadmap:** Một Item chỉ tồn tại **một bản thể duy nhất** trong hệ thống nhưng có thể được đặt vào nhiều Roadmap khác nhau với vai trò phù hợp:
  - Ví dụ: Item `item.git-basics` xuất hiện đồng thời trong `role.backend`, `role.frontend`, `role.devops` và `skill.git-github`.
  - Ví dụ: Item `item.http-dns-networking` xuất hiện trong `role.backend`, `role.frontend` và `skill.networking`.
- **Roadmap Placement (Vị trí trong lộ trình):** Thuộc tính bắt buộc/tùy chọn hay thứ tự phụ thuộc vào Roadmap cụ thể:
  - `placement.status`: `REQUIRED` | `RECOMMENDED` | `OPTIONAL`.
  - `placement.group`: Nhóm hiển thị cục bộ của Roadmap (ví dụ: "Internet & Networking", "Databases", "Frameworks").
  - `placement.alternativeGroup`: Nhóm lựa chọn thay thế (ví dụ: chỉ cần chọn 1 trong PostgreSQL / MySQL / MongoDB, không bắt buộc học cả 3).
- **Không phải micro-API:** Item không phân rã đến mức cú pháp vi mô (`equals/hashCode`, từng câu lệnh CLI). Các chi tiết cú pháp là nội dung bên trong Item.
- **Nội dung Item (`ItemContent`):** Được biên soạn chuẩn tiếng Việt:
  - Bối cảnh & Phạm vi (Scope).
  - Khái niệm cốt lõi (Core Ideas).
  - Ví dụ thực tế (Code examples / Use cases).
  - Bộ câu hỏi ôn tập tự kiểm tra có lời giải chi tiết (Self-review Questions).

---

## 5. Cấu trúc 3 tầng tài nguyên (Content & Resource Tiering)

Mỗi Roadmap Item tích hợp 3 tầng tài nguyên minh bạch:

| Tầng tài nguyên | Bản chất | Chi phí | Quyền sở hữu & Cam kết |
|---|---|---|---|
| **1. Core Content** | Tóm tắt lý thuyết, ví dụ, câu hỏi ôn tập tự kiểm tra | **100% Free** | Thuộc trách nhiệm của **NexEdu Platform**. Đảm bảo người học luôn nắm được cốt lõi mà không bị chặn bởi rào cản thanh toán. |
| **2. Free Resources** | Tuyển chọn tài liệu chính thức (Docs), bài viết blog chất lượng, video YouTube uy tín | **100% Free** | Tuyển chọn công khai có ghi rõ nguồn, bản quyền và đường link trực tiếp. |
| **3. Premium Creator Resources** | Khoá học video chuyên sâu, dự án mẫu thực chiến, code template, bài giảng độc quyền | **Có phí (Trả phí cho Creator)** | Do **Creator** sáng tạo và đăng ký gắn vào Item. Được Admin kiểm duyệt chất lượng. Creator hưởng doanh thu theo chính sách nền tảng. |

*Nguyên tắc bất biến:* Core Content không bao giờ bị biến thành "bản dùng thử" hay "preview" để ép người học mua tài nguyên của Creator.

---

## 6. Flexible Personal Roadmap (My Roadmap)

- **Quyền tự quyết của Người học:** Không ép người học phải tuân theo lộ trình cứng nhắc của nền tảng.
- **Tạo bản sao (Clone to My Roadmap):** Người học có thể nhân bản một Roadmap chuẩn thành Roadmap cá nhân của mình.
- **Tự do tuỳ biến (Full Customization):**
  - Thêm bất kỳ Roadmap Item nào khác trong thư viện vào lộ trình cá nhân.
  - Xoá bớt các chủ đề không có nhu cầu học.
  - Kéo thả sắp xếp lại thứ tự học tập theo kế hoạch cá nhân.
- **Theo dõi tiến độ độc lập (Self-reported Progress):**
  - Tiến độ tự khai báo (`NOT_STARTED` -> `LEARNING` -> `DONE` / `SKIP`) gắn liền với tài khoản của người học.
  - Tự đánh dấu tiến độ giúp người học định vị bản thân, **không đồng nghĩa với việc được cấp chứng chỉ hoặc công nhận mastery chính thức**.

---

## 7. Ranh giới Creator & Admin (Governance Boundaries)

### 7.1 Quyền hạn & Trách nhiệm của Admin
- Quản trị toàn bộ thư viện Roadmap chuẩn (`ROLE_BASED` và `SKILL_BASED`).
- Quản trị danh mục `RoadmapItem` chuẩn, nội dung cốt lõi và các liên kết quan hệ (`PREREQUISITE`, `RECOMMENDED_BEFORE`, `ALTERNATIVE`).
- Phê duyệt các tài nguyên trả phí do Creator đề xuất gắn vào Roadmap Item.
- Thực hiện xuất bản catalog theo cơ chế phiên bản bất biến (`immutable catalog publication snapshot`).

### 7.2 Quyền hạn & Ranh giới của Creator
- Creator là người dùng có chuyên môn, đóng góp giá trị tăng thêm (additive value).
- Đóng góp tài nguyên chuyên sâu (Premium Resources) gắn vào các Roadmap Item sẵn có.
- Được tạo khoá học, video, project để bán cho người học.
- **Ranh giới:** Creator **KHÔNG** sở hữu hay chỉnh sửa định nghĩa tri thức chuẩn của Item; Creator **KHÔNG** tự ý thay đổi cấu trúc Roadmap của nền tảng; Creator **KHÔNG** sở hữu quyền cấp chứng chỉ hay xác nhận mastery.

---

## 8. Định vị AI / Agent: Chỉ triển khai ở các giai đoạn sau

- **Không vội vã đưa AI / Agent vào giai đoạn đầu:** Một nền tảng học tập không thể cá nhân hoá hay hỗ trợ thông minh nếu bản thân cây tri thức và nội dung cốt lõi chưa hoàn chỉnh.
- **Giai đoạn hiện tại:** Ưu tiên số 1 là **Data Foundation, Trải nghiệm hiển thị Roadmap, Cá nhân hoá My Roadmap và Mô hình tài nguyên Creator**.
- **Lộ trình tương lai:**
  - **AI Learning Help (Phase 7):** Hỗ trợ giải thích ngữ cảnh theo từng Item (Contextual Q&A, hint ôn tập, giải thích code ví dụ).
  - **Personal Roadmap Agent (Phase 8):** Phân tích nhu cầu/mục tiêu của người học để tự động đề xuất lộ trình cá nhân hoá tối ưu.

---

## 9. Những hệ thống cũ KHÔNG CÒN LÀ TARGET

Các mô hình và khái niệm sau đây là **lịch sử / trung gian**, không còn là kiến trúc đích:

1. **Mô hình 4 tầng cứng nhắc `Role → Skill → Module → Unit`:** Bị bãi bỏ hoàn toàn. Role và Skill là phân loại của Roadmap; Module chỉ là Section/Group hiển thị cục bộ; Unit được chuẩn hoá thành `RoadmapItem` dùng chung.
2. **Catalog `GoalLearningPack` và `LearningUnit` cũ:** Được chuyển đổi dữ liệu và thay thế bởi Roadmap Catalog.
3. **Cơ chế gán Mastery / Grading tự động từ việc đọc bài:** Bị bãi bỏ; tiến độ trên Roadmap là tự theo dõi (`progress tracking`), tách biệt hoàn toàn khỏi việc kiểm định năng lực khắt khe.
4. **Các luồng quản trị rườm rà nhiều bước cũ:** Được tinh giản vào các tác vụ Admin Roadmap trực quan.

---

## 10. Tham chiếu bằng chứng lịch sử (Historical Evidence)

Khi cần tra cứu các bằng chứng kỹ thuật, kiểm thử hoặc dữ liệu lịch sử, tham khảo:
- Danh mục kiểm kê tài liệu: [`tasks/audits/DOCUMENTATION-RECONCILIATION-REGISTER.md`](../../tasks/audits/DOCUMENTATION-RECONCILIATION-REGISTER.md).
- Nghiệm thu kỹ thuật Knowledge Foundation (2026-10-09): [`tasks/audits/knowledge-first/TECHNICAL-ACCEPTANCE.md`](../../tasks/audits/knowledge-first/TECHNICAL-ACCEPTANCE.md).
- Nghiệm thu kỹ thuật Core Workflows (2026-10-10): [`tasks/audits/core-product-workflows/TECHNICAL-ACCEPTANCE.md`](../../tasks/audits/core-product-workflows/TECHNICAL-ACCEPTANCE.md).
- Báo cáo nghiên cứu roadmap.sh: [`tasks/audits/roadmap-centric/RESEARCH.md`](../../tasks/audits/roadmap-centric/RESEARCH.md).
- Bản đặc tả dữ liệu đích: [`tasks/audits/roadmap-centric/TARGET-MODEL.md`](../../tasks/audits/roadmap-centric/TARGET-MODEL.md).
