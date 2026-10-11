> **SUPERSEDED FOR PRODUCT DIRECTION — 2026-10-10, final consolidation.**
> Thay bằng [Final Product Direction & Master Plan](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md). Không triển khai sequence Phase 1–8, enum progress hoặc schema proposals trong body lịch sử này. Foundation đã tồn tại; next work package và coverage gate lấy từ Master Plan duy nhất.

# NexEdu Roadmap-Centric Master Plan (historical)

> **TRẠNG THÁI:** MASTER PLAN SẴN SÀNG CHO PO DUYỆT (PLANNING ONLY — NO IMPLEMENTATION IN THIS TURN)  
> **Ngày lập:** 2026-10-10  
> **Product Authority:** [`docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md`](../../docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md)  
> **Master Product Roadmap:** [`docs/roadmap/MASTER-PRODUCT-ROADMAP.md`](../../docs/roadmap/MASTER-PRODUCT-ROADMAP.md)  
> **Target Data Contract:** [`tasks/audits/roadmap-centric/TARGET-MODEL.md`](./TARGET-MODEL.md)  
> **Benchmark Research:** [`tasks/audits/roadmap-centric/RESEARCH.md`](./RESEARCH.md)  
> **Phạm vi tác vụ:** Chỉ thiết kế kế hoạch tổng thể, chuẩn hoá mô hình nghiệp vụ và quy chuẩn kỹ thuật; KHÔNG sửa code, schema, database, migration hay runtime trong lượt này.

---

## 1. Executive Summary & Strategic Reset

### 1.1 Quyết định của Product Owner (PO Direction 2026-10-10)
Product Owner đã ban hành chỉ thị chiến lược cao nhất: **Tái cấu trúc NexEdu thành Nền tảng học công nghệ lấy lộ trình làm trung tâm (Roadmap-Centric Tech Learning Platform)**.

Trải nghiệm học tập cốt lõi mới lấy luồng người dùng sau làm hạt nhân:
$$\text{Explore} \longrightarrow \text{Role / Skill Roadmap} \longrightarrow \text{Roadmap Items} \longrightarrow \text{Core Content (Free)} \longrightarrow \text{Free Resources} \longrightarrow \text{Premium Creator Resources} \longrightarrow \text{Flexible My Roadmap} \longrightarrow \text{Progress / Continue}$$

### 1.2 Vì sao từ bỏ mô hình 4 tầng cũ (Role → Skill → Module → Unit)?
Qua các giai đoạn phát triển và audit thực tế, mô hình 4 tầng cứng nhắc bộc lộ các bất cập lớn:
1. **Trừu tượng hoá quá mức (Over-abstraction):** Người học bị buộc phải đi qua 4 tầng phân cấp trừu tượng để tìm thấy một bài học. Tầng `Module` thường chỉ đóng vai trò gom nhóm nhãn mà không mang giá trị sư phạm độc lập.
2. **Kém linh hoạt trong tái sử dụng:** Một kỹ năng như *Git* hay *SQL* thuộc về cả Backend, Frontend, DevOps và Data Engineer. Việc ép vào cấu trúc cây đơn kế thừa hoặc nhiều cây lồng nhau gây phân mảnh và rối rắm trong quản trị.
3. **Mâu thuẫn với thói quen học tập thực tế:** Lập trình viên học theo lộ trình trực quan (visual roadmap) để thấy thứ tự trước-sau, nhánh rẽ và các lựa chọn thay thế, thay vì đọc một cuốn giáo trình mục lục 4 cấp.
4. **Trói buộc bởi hệ thống GoalPack cũ:** Cấu trúc Goal/Pack cũ gắn chặt với việc bán khoá học truyền thống, cản trở trải nghiệm tự do học tập và tự tuỳ biến lộ trình cá nhân.

### 1.3 Giá trị cốt lõi của mô hình Roadmap-Centric
- **Trực quan hoá lộ trình học tập:** Người học nắm bắt được bức tranh toàn cảnh (big picture) của nghề nghiệp hoặc công nghệ, biết rõ mình đang ở đâu, cần học gì tiếp theo.
- **Tài nguyên học tập đa tầng rõ ràng:** Core Content miễn phí giải quyết tri thức nền tảng; Free Resources mở rộng góc nhìn; Premium Creator Resources cung cấp dự án thực chiến chuyên sâu.
- **Cá nhân hoá thực chất (My Roadmap):** Người học tự do nhân bản, thêm/bớt chủ đề, kéo thả sắp xếp lộ trình riêng của mình.
- **Tiến độ tự định vị (Self-reported Progress):** Đơn giản hoá việc theo dõi tiến độ (`Not Started`, `Learning`, `Done`, `Skip`) mà không cần hệ thống kiểm định năng lực cồng kềnh.

---

## 2. Deep Benchmark Research: roadmap.sh

Nghiên cứu thực nghiệm trực tiếp trên hệ thống [roadmap.sh](https://roadmap.sh) (dữ liệu thu thập ngày 2026-10-10 qua Playwright inspection và Exa search) cho thấy các bài học kiến trúc quan trọng:

### 2.1 Cấu trúc danh mục & Phân loại
- **Quy mô danh mục:** roadmap.sh sở hữu 30+ Role-based roadmaps (Frontend, Backend, DevOps, Data Engineer, AI Engineer...) và 80+ Skill-based roadmaps (Java, Python, React, Docker, Kubernetes...).
- **Phân định rõ Role vs Skill:**
  - *Role Roadmap:* Tập trung vào năng lực tổng hợp để làm được một vị trí công việc, kết hợp nhiều công nghệ khác nhau (ví dụ: Backend gồm ngôn ngữ + database + caching + API + testing + CI/CD).
  - *Skill Roadmap:* Đi sâu vào một công nghệ hoặc ngôn ngữ duy nhất, phân cấp từ sơ cấp đến nâng cao (ví dụ: JavaScript từ syntax, DOM, async/event loop đến performance, tooling).

### 2.2 Mô hình đồ thị & Cấu trúc Node (Graph Architecture)
- Dữ liệu đồ thị không phải là danh sách bài học phẳng mà là đồ thị gồm các loại node:
  - `topic`: Chủ đề chính.
  - `subtopic`: Chủ đề con chi tiết.
  - `section` / `title` / `label`: Nhóm hiển thị, đề mục phân vùng.
  - `button` / `link`: Điểm chuyển tiếp sang roadmap khác (ví dụ: node "Docker" trong Backend roadmap mở thẳng sang Docker skill roadmap).
- **Mối quan hệ trực quan:**
  - Các đường nối (solid/dashed lines) thể hiện hướng học tập logic.
  - Đồ thị phân biệt rõ ràng: **Khuyến nghị chính (Recommendation)**, **Lựa chọn thay thế (Alternative Option - ví dụ: chọn 1 trong các database)**, và **Tùy chọn học bất kỳ lúc nào (Order not strict / Learn anytime)**.

### 2.3 Trải nghiệm Item Drawer
Khi người học click vào bất kỳ node nào trên đồ thị, một ngăn kéo (Drawer) mở ra bên phải màn hình:
1. **Item Summary:** Tóm tắt bản chất kỹ thuật trong 1-2 đoạn văn ngắn.
2. **Status Controls:** 3 nút bấm trạng thái trực quan: `Done` (Đã xong), `Learning` / `In Progress` (Đang học), `Skip` (Bỏ qua).
3. **Free Resources:** Danh sách link bài viết, official documentation, video YouTube chọn lọc.
4. **Premium Resources:** Giới thiệu bài giảng độc quyền (Lesson Pack của roadmap.sh Pro) hoặc khoá học đối tác chuyên sâu (Scrimba, DataCamp).
5. **AI Tutor Tab:** Khung chat hỏi đáp ngữ cảnh trực tiếp về chủ đề đang xem.

### 2.4 Mô hình Cá nhân hoá (Custom Roadmaps / Teams)
- Người học hoặc tổ chức có thể nhân bản một roadmap có sẵn hoặc tạo mới từ đầu.
- Trình biên tập trực quan (Roadmap Editor) cho phép kéo thả, thêm nhánh, bổ sung tài liệu nội bộ.
- Trạng thái tiến độ được lưu vào tài khoản cá nhân hoặc bảng theo dõi của Team.

### 2.5 Mô hình Kinh doanh & Tài nguyên (Free vs Pro)
- **Tầng Free:** Xem toàn bộ roadmap cộng đồng, đọc tài nguyên mở miễn phí, theo dõi tiến độ cơ bản, 20 lượt hỏi AI dùng thử.
- **Tầng Pro / Premium ($10/tháng):** Mở khoá toàn bộ các gói bài giảng chuyên sâu tự biên soạn (Lesson Packs), tạo không giới hạn Custom Roadmaps, hỏi đáp AI không giới hạn, lưu lịch sử chat.

### 2.6 Bài học & Sự khác biệt hoá của NexEdu
- **Bản quyền & Nội dung độc lập:** Tuyệt đối không sao chép nguyên văn mô tả, hình ảnh hay đồ thị của roadmap.sh (vi phạm bản quyền). Sử dụng roadmap.sh như thước đo về độ bao phủ (coverage benchmark).
- **Việt hoá thực chất:** Toàn bộ Core Content, giải thích, ví dụ mã nguồn và câu hỏi ôn tập của NexEdu được biên soạn chuẩn tiếng Việt chất lượng cao.
- **Hệ sinh thái Creator:** roadmap.sh tự biên soạn Lesson Pack hoặc tiếp thị liên kết (affiliate); NexEdu trao quyền cho **Creator Việt Nam** đăng ký đóng góp tài nguyên mở rộng có phí chất lượng cao (khoá học video, dự án thực chiến, code template) và nhận chia sẻ doanh thu minh bạch.

---

## 3. Target Domain Model & Data Contracts

Mô hình dữ liệu đích được thiết kế phân định nghiêm ngặt theo trách nhiệm của các service, tuân thủ nguyên tắc độc lập cơ sở dữ liệu:

### 3.1 Course Service: Canonical Roadmap & Catalog Entities

```
┌────────────────────────────────────────────────────────────────────────┐
│ COURSE SERVICE (Owner of Canonical Roadmaps, Items & Creator Mappings) │
└────────────────────────────────────────────────────────────────────────┘

┌──────────────┐          ┌──────────────────────┐          ┌─────────────────┐
│   Roadmap    │ 1      * │     RoadmapGroup     │ 1      * │ RoadmapPlacement│
│ ──────────── │──────────│ ──────────────────── │──────────│ ─────────────── │
│ id           │          │ id                   │          │ id              │
│ slug         │          │ roadmapId            │          │ roadmapId       │
│ kind (ROLE/  │          │ title                │          │ itemId          │
│       SKILL) │          │ description          │          │ groupId         │
│ title        │          │ parentGroupId        │          │ displayOrder    │
│ description  │          │ displayOrder         │          │ status (REQ/    │
│ isPublished  │          └──────────────────────┘          │         REC/OPT)│
└──────────────┘                                            │ altGroup        │
       │ 1                                                  │ branchName      │
       │                                                    └─────────────────┘
       │ *                                                           │ *
┌──────────────────────┐                                             │
│   RoadmapRelation    │                                             │
│ ──────────────────── │                                             │
│ id                   │                                             │
│ roadmapId            │                                             │
│ fromItemId           │                                             │
│ toItemId             │                                             │
│ relationType         │                                             │
│ (PREREQUISITE /      │                                             │
│  RECOMMENDED /       │                                             │
│  BRANCH)             │                                             │
└──────────────────────┘                                             │
                                                                     │ 1
┌──────────────────────────────┐                            ┌─────────────────┐
│       RoadmapResource        │ *                        * │   RoadmapItem   │
│ ──────────────────────────── │────────────────────────────│ ─────────────── │
│ id                           │    RoadmapItemResource     │ id              │
│ title                        │                            │ slug            │
│ resourceType (DOC/VIDEO/...) │                            │ title           │
│ url                          │                            │ summary         │
│ isPremium (true/false)       │                            │ content (JSON): │
│ creatorId (optional)         │                            │  - scope        │
│ price                        │                            │  - coreIdeas    │
│ accessPolicy                 │                            │  - examples     │
└──────────────────────────────┘                            │  - reviewQ&A    │
                                                            │ legacyNodeId    │
                                                            │ isPublished     │
                                                            └─────────────────┘
```

#### Chi tiết các trường dữ liệu:
1. **`Roadmap`**:
   - `id`: Định danh duy nhất (UUID/CUID).
   - `slug`: Đường dẫn URL thân thiện (ví dụ: `backend`, `frontend`, `java`, `docker`).
   - `kind`: `ROLE_BASED` hoặc `SKILL_BASED`.
   - `title`: Tên lộ trình tiếng Việt (ví dụ: "Lập trình viên Backend", "Lập trình Java").
   - `description`: Mô tả tổng quan mục tiêu đầu ra.
   - `displayOrder`: Thứ tự ưu tiên hiển thị.
   - `isPublished`: Trạng thái xuất bản công khai.

2. **`RoadmapGroup`**:
   - Thay thế cho tầng `Module` cũ. Là các section/nhóm chủ đề cục bộ bên trong một Roadmap.
   - `roadmapId`: Thuộc về Roadmap nào.
   - `title`: Tiêu đề nhóm (ví dụ: "Kiến thức mạng & Internet", "Hệ quản trị cơ sở dữ liệu", "Xây dựng Web API").
   - `parentGroupId`: Cho phép nhóm lồng nhau tối đa 2 cấp (nếu cần).
   - `displayOrder`: Thứ tự hiển thị trong lộ trình.

3. **`RoadmapItem`**:
   - **Thực thể dùng chung (Canonical & Reusable).**
   - `id`: UUID ổn định.
   - `slug`: Slug duy nhất (ví dụ: `http-dns-basics`, `sql-joins-transactions`, `git-fundamentals`).
   - `title`: Tên chủ đề ngắn gọn, chuẩn xác.
   - `summary`: Tóm tắt 2-3 câu về bản chất kỹ thuật.
   - `content`: Cấu trúc JSON `ItemContent`:
     - `scope`: Bối cảnh và phạm vi những gì được giải thích và những gì nằm ngoài phạm vi.
     - `coreIdeas`: Mảng các ý niệm cốt lõi (tiêu đề + giải thích chi tiết tiếng Việt).
     - `examples`: Mảng ví dụ code minh hoạ thực tế có chú thích.
     - `reviewQuestions`: Mảng các câu hỏi trắc nghiệm/tự luận ngắn tự kiểm tra có đáp án và giải thích chi tiết.
   - `legacyNodeId`: Liên kết tham chiếu lịch sử tới Unit/Node cũ (phục vụ đối soát và truy vết).
   - `isPublished`: Boolean.

4. **`RoadmapPlacement`**:
   - Xác định vị trí của một `RoadmapItem` bên trong một `Roadmap`.
   - `status`: `REQUIRED` (Bắt buộc), `RECOMMENDED` (Khuyến nghị nên học), `OPTIONAL` (Tự chọn mở rộng).
   - `alternativeGroup`: Tên nhóm thay thế (ví dụ: `relational-db-choice`). Nếu có giá trị này, người học chỉ cần chọn 1 trong các items cùng nhóm.
   - `branchName`: Tên nhánh rẽ chuyên sâu (ví dụ: `java-stack`, `node-stack`, `python-stack`).

5. **`RoadmapRelation`**:
   - Định nghĩa quan hệ đồ thị giữa các Items trong cùng Roadmap.
   - `fromItemId`, `toItemId`: Cặp item liên kết.
   - `relationType`:
     - `PREREQUISITE`: Tiên quyết bắt buộc (A phải học trước B vì B phụ thuộc logic trực tiếp vào A).
     - `RECOMMENDED_BEFORE`: Thứ tự khuyến nghị nên học (không chặn cứng).
     - `BRANCH`: Liên kết rẽ nhánh.

6. **`RoadmapResource` & `RoadmapItemResource`**:
   - Quản lý tài nguyên gắn vào Item theo quan hệ N:N.
   - `resourceType`: `OFFICIAL_DOCS` | `ARTICLE` | `VIDEO` | `CREATOR_COURSE` | `CREATOR_PROJECT`.
   - `isPremium`: `false` (Free resource mở) hoặc `true` (Tài nguyên có phí từ Creator).
   - `creatorId`: Định danh Creator (nếu là tài nguyên do Creator đóng góp).
   - `accessPolicy`: Quy tắc kiểm tra quyền sở hữu đối với tài nguyên trả phí.

7. **`RoadmapCatalogPublication`**:
   - Bất biến (Immutable publication snapshot).
   - `revision`: Số nguyên tăng dần (ví dụ: rev 1, rev 2...).
   - `snapshotJson`: Toàn bộ cấu trúc catalog tại thời điểm xuất bản. Đảm bảo người học đang học theo revision cũ không bị ảnh hưởng khi Admin sửa bản nháp.

---

### 3.2 Learning Service: Learner Personal Roadmaps & Progress

```
┌────────────────────────────────────────────────────────────────────────┐
│ LEARNING SERVICE (Owner of Learner State, My Roadmap & Progress)       │
└────────────────────────────────────────────────────────────────────────┘

┌───────────────────────────────┐          ┌───────────────────────────────┐
│     LearnerPersonalRoadmap    │ 1      * │      RoadmapItemProgress      │
│ ───────────────────────────── │          │ ───────────────────────────── │
│ id                            │          │ id                            │
│ userId                        │          │ userId                        │
│ sourceRoadmapId (optional)    │          │ itemId                        │
│ catalogRevision               │          │ status:                       │
│ title                         │          │  (NOT_STARTED / LEARNING /    │
│ customPlacements (JSON):      │          │   DONE / SKIP)                │
│  - itemId, order, group, note │          │ lastStudiedAt                 │
│ isArchived                    │          │ notes                         │
│ createdAt, updatedAt          │          └───────────────────────────────┘
└───────────────────────────────┘                          │ 1
               │ 1                                         │
               │                                           │
               │ 1                                         │ *
┌───────────────────────────────┐          ┌───────────────────────────────┐
│      LearnerRoadmapCursor     │          │      ProgressHistoryEvent     │
│ ───────────────────────────── │          │ ───────────────────────────── │
│ id                            │          │ id                            │
│ userId                        │          │ userId, itemId                │
│ roadmapId                     │          │ fromStatus, toStatus          │
│ currentItemId                 │          │ timestamp                     │
│ updatedAt                     │          └───────────────────────────────┘
└───────────────────────────────┘
```

#### Chi tiết các thực thể:
1. **`LearnerPersonalRoadmap` (My Roadmap):**
   - Bản sao lộ trình cá nhân của người học.
   - Khi người học bấm "Lưu vào lộ trình của tôi", hệ thống nhân bản cấu trúc từ `Roadmap` chuẩn vào đây.
   - Người học có thể tuỳ biến thêm/bớt `itemId`, kéo thả thay đổi `order`, tạo ghi chú cá nhân.
   - Không làm thay đổi hay ô nhiễm catalog chuẩn của Course Service.

2. **`RoadmapItemProgress`:**
   - Trạng thái tiến độ tự đánh dấu của người học trên từng `itemId`.
   - `status`:
     - `NOT_STARTED`: Chưa học (mặc định).
     - `LEARNING`: Đang học.
     - `DONE`: Đã học xong.
     - `SKIP`: Bỏ qua (đã biết rồi hoặc không quan tâm).
   - **Tính chia sẻ giữa các Roadmap:** Nếu người học đánh dấu `DONE` cho `item.git-basics` ở Backend Roadmap, khi mở Frontend Roadmap hay Git Roadmap, trạng thái của `item.git-basics` vẫn hiển thị là `DONE`.
   - **Ranh giới:** Đây là tiến độ tự quản lý (`self-reported progress`), tách biệt hoàn toàn khỏi việc cấp chứng chỉ hay kiểm định năng lực chính thức.

3. **`LearnerRoadmapCursor`:**
   - Lưu vị trí chủ đề người học đang tương tác gần nhất trong mỗi Roadmap, phục vụ nút "Tiếp tục học" (Resume) tại Trang chủ và Dashboard.

---

## 4. Canonical Roadmap & Item Catalog Specification

### 4.1 Danh mục 7 Role-based Roadmaps
1. **Backend Developer (`role.backend`):**
   - *Mục tiêu:* Xây dựng ứng dụng máy chủ tin cậy, bảo mật và hiệu năng cao.
   - *Các nhóm chính:* Internet & Protocol foundations, Ngôn ngữ backend (Java / Node.js / Python), Relational & NoSQL Databases, Web APIs & REST, Authentication & Security, Caching, Testing, CI/CD & Deployment.
2. **Frontend Developer (`role.frontend`):**
   - *Mục tiêu:* Xây dựng giao diện web tương tác mượt mà, chuẩn trợ năng và chuẩn SEO.
   - *Các nhóm chính:* Web Platform (HTML, CSS, DOM), JavaScript hiện đại, TypeScript, Frontend Framework (React), State Management, Build tools & Performance, Accessibility & Responsive, Testing.
3. **Full Stack Developer (`role.full-stack`):**
   - *Mục tiêu:* Phát triển trọn vẹn từ giao diện người dùng đến dịch vụ máy chủ và cơ sở dữ liệu.
   - *Các nhóm chính:* Frontend fundamentals, Backend service core, Database integration, API design, DevOps cơ bản và Deployment.
4. **DevOps Engineer (`role.devops`):**
   - *Mục tiêu:* Tự động hoá hạ tầng, triển khai liên tục và đảm bảo độ ổn định của hệ thống.
   - *Các nhóm chính:* Linux OS & Shell scripting, Networking & Protocols, Containers (Docker), Container Orchestration (Kubernetes), CI/CD pipelines, Cloud foundations, Observability & Monitoring.
5. **QA Engineer (`role.qa`):**
   - *Mục tiêu:* Đảm bảo chất lượng phần mềm qua quy trình kiểm thử toàn diện và tự động hoá.
   - *Các nhóm chính:* Kiểm thử phần mềm cơ bản (Test types, Test design), API Testing, Automation Testing (Playwright / Cypress), Performance & Security testing, CI/CD integration.
6. **Data Engineer (`role.data-engineer`):**
   - *Mục tiêu:* Thu thập, xử lý, mô hình hoá và lưu trữ dữ liệu quy mô lớn cho phân tích.
   - *Các nhóm chính:* Python / SQL cho dữ liệu, Thiết kế Data Modeling, Data Pipelines (ETL/ELT), Kho dữ liệu (Data Warehousing), Hệ thống phân tán cơ bản, Data Quality.
7. **AI / ML Engineer (`role.ai-ml-engineer`):**
   - *Mục tiêu:* Xây dựng ứng dụng ứng dụng trí tuệ nhân tạo, tích hợp mô hình ngôn ngữ lớn và học máy.
   - *Các nhóm chính:* Toán & Thống kê cơ bản, Python for AI, Machine Learning workflow, Deep Learning foundations, LLM Application patterns (RAG, Prompt engineering), AI Safety & Evaluation.

### 4.2 Danh mục 13 Skill-based Roadmaps
1. **Java (`skill.java`):** Syntax, OOP, Collections, Concurrency, JVM memory, Build tools (Maven/Gradle).
2. **Python (`skill.python`):** Syntax, Data structures, Modules & Packages, Typing, Virtual environments, Testing.
3. **JavaScript (`skill.javascript`):** Core syntax, Scope & Closures, Async/Await & Event Loop, DOM API, ES6+ features.
4. **TypeScript (`skill.typescript`):** Type system, Interfaces, Generics, Utility types, Tsconfig, Node/React interop.
5. **SQL (`skill.sql`):** Relational concepts, CRUD, JOINs, Grouping & Aggregates, Subqueries, Indexes, Transactions & ACID.
6. **Git & GitHub (`skill.git-github`):** Version control basics, Branching & Merging, History inspection, Conflict resolution, Pull Requests, Git Rebase & Recovery.
7. **Linux (`skill.linux`):** Shell commands, File system & Permissions, Process management, Package managers, Services & Systemd, Basic networking CLI.
8. **Computer Networking (`skill.networking`):** OSI & TCP/IP models, IP addressing & Subnetting, DNS, HTTP/1.1 vs HTTP/2 vs HTTP/3, TLS/HTTPS, WebSockets.
9. **React (`skill.react`):** Components, JSX, Props & State, Hooks (useState, useEffect, useMemo...), Context API, Routing, Data fetching & Server components.
10. **Node.js (`skill.nodejs`):** Architecture, Libuv & Event loop, File System, Streams & Buffers, HTTP module, Express/Fastify framework, Error handling.
11. **Spring Boot (`skill.spring-boot`):** Inversion of Control & Dependency Injection, Spring MVC, Spring Data JPA / Hibernate, Security cơ bản, Testing với Spring Boot Test.
12. **Docker (`skill.docker`):** Containers vs VMs, Dockerfile & Image building, Container lifecycle, Storage Volumes, Docker Networking, Docker Compose.
13. **Kubernetes (`skill.kubernetes`):** Architecture (Control plane & Nodes), Pods, Deployments, Services, ConfigMaps & Secrets, Ingress, Basic troubleshooting.

### 4.3 Khung 40 Bounded Outcome Families (Denominator cho 70–80% Coverage)
Để kiểm soát phạm vi và không bị rơi vào bẫy "mở rộng vô hạn", toàn bộ nội dung của NexEdu được định lượng trên **40 họ kết quả năng lực cốt lõi**:
1. Programming foundations and problem decomposition
2. Java language and core libraries
3. Python language and core libraries
4. JavaScript language/runtime fundamentals
5. TypeScript type system and JS interop
6. Git version control and collaboration
7. Linux shell, files, processes, and permissions
8. Computer networking, DNS, HTTP, and TLS
9. Browser, HTML, CSS, and DOM platform
10. React components, state, and rendering
11. Node.js runtime, async work, and packages
12. Java backend and Spring Boot application foundations
13. HTTP API design and error semantics
14. Authentication, authorization, and web security
15. Automated testing and test design
16. Integration, contract, and end-to-end testing
17. Quality assurance, risk, and exploratory testing
18. Frontend accessibility and responsive behavior
19. Frontend performance and delivery
20. CI/CD and release workflow
21. Containers and image lifecycle
22. Container configuration, storage, and networking
23. Kubernetes workloads and service networking
24. Kubernetes configuration, security, and operations
25. Cloud and deployment fundamentals
26. Infrastructure as code and configuration management
27. Observability: logs, metrics, traces, and response
28. Data lifecycle and ingestion
29. Data modeling and relational design
30. SQL querying, joins, nulls, and aggregation
31. Transactions, integrity, indexes, and query plans
32. Data pipeline orchestration and quality
33. Distributed systems and data processing foundations
34. Statistics, probability, and experimental reasoning
35. Exploratory data analysis and visualization
36. Machine learning workflow and evaluation
37. Deep learning foundations
38. LLM application patterns and structured outputs
39. Retrieval, embeddings, and grounding concepts
40. AI safety, evaluation, and production monitoring

---

## 5. Trải nghiệm người dùng & Ma trận tính năng (UX & Feature Matrix)

### 5.1 Khám phá & Định hướng (Explore Page: `/roadmaps`)
- Giao diện danh mục trực quan chia thành 2 tab rõ ràng: **Lộ trình Nghề nghiệp (Role Roadmaps)** và **Lộ trình Kỹ năng (Skill Roadmaps)**.
- Mỗi card hiển thị: Tên lộ trình, mô tả ngắn, số lượng chủ đề chính, nhãn phân loại, số người đang học.
- Thanh tìm kiếm thông minh: Tìm theo tên roadmap, tên công nghệ hoặc vị trí nghề nghiệp.

### 5.2 Trình xem lộ trình (Roadmap Viewer: `/roadmaps/[slug]`)
- **Visual Graph & Section Layout:**
  - Chế độ xem biểu đồ mạng lưới (Node Graph) trực quan trên desktop.
  - Chế độ xem dạng danh sách khối theo phân nhóm (Section / Card Layout) tối ưu cho thiết bị di động (390px).
- **Phân biệt màu sắc & Ký hiệu:**
  - Node bắt buộc (`REQUIRED`): Viền đậm, nổi bật.
  - Node khuyến nghị (`RECOMMENDED`): Viền nét liền tiêu chuẩn.
  - Node tự chọn (`OPTIONAL`): Viền nét đứt.
  - Nhóm lựa chọn thay thế (`Alternative Group`): Khung bao quanh ghi rõ "Chọn 1 trong các công nghệ sau".
  - Trạng thái tiến độ: Icon đánh dấu trực tiếp trên node (Check xanh = `DONE`, Đồng hồ vàng = `LEARNING`, Mắt gạch = `SKIP`).

### 5.3 Ngăn kéo chi tiết chủ đề (Item Drawer)
Mở ra bên phải khi click vào bất kỳ Item nào:
- **Header:** Tên chủ đề, nút đóng, nút đánh dấu nhanh tiến độ (`Done` | `Learning` | `Skip`).
- **Tab 1 — Core Content (Miễn phí):**
  - Khái niệm cốt lõi giải thích bằng tiếng Việt mạch lạc.
  - Code snippets minh hoạ thực tế.
  - Bộ câu hỏi ôn tập tự kiểm tra (Click xem đáp án và giải thích).
- **Tab 2 — Free Resources (Miễn phí):**
  - Danh sách liên kết mở: Docs chính thức, bài viết hay, video tuyển chọn.
  - Thông tin nguồn: Tên tổ chức, loại tài nguyên (Article/Video/Docs), link trực tiếp.
- **Tab 3 — Premium Creator Resources (Có phí):**
  - Danh sách bài giảng video chuyên sâu hoặc dự án mẫu do Creator cung cấp.
  - Xem thông tin tác giả, thời lượng, giá bán, nút "Xem chi tiết khoá học" hoặc "Mở khoá tài nguyên".

### 5.4 Lộ trình cá nhân linh hoạt (My Roadmap: `/my-roadmaps/[id]`)
- Nút "Lưu vào lộ trình của tôi" trên trang Roadmap Viewer tạo ngay bản sao riêng.
- Giao diện Customizer cho phép:
  - Thêm bất kỳ Item nào từ thư viện vào lộ trình cá nhân.
  - Xoá các Item không cần thiết.
  - Kéo thả (Drag & Drop) sắp xếp lại thứ tự học theo ý muốn.
  - Ghi chú cá nhân cho từng Item.

### 5.5 Quản trị Roadmap (Admin Operations: `/admin/roadmaps`)
- Quản trị viên sử dụng giao diện web trực quan để:
  - Tạo, chỉnh sửa Roadmap, RoadmapGroup và RoadmapItem.
  - Thiết lập liên kết đồ thị (Prerequisite, Recommended, Alternative).
  - Kiểm định đồ thị (Graph validation: phát hiện chu trình vòng lặp cycle, liên kết gãy).
  - Phê duyệt tài nguyên do Creator đăng ký.
  - Xuất bản Catalog Revision bất biến qua 1 click.

---

## 6. Feature Reconciliation & Product Simplification

| Hệ thống cũ | Trạng thái | Hướng giải quyết & Tinh giản |
|---|---|---|
| **Mô hình 4 tầng Role-Skill-Module-Unit** | **SUPERSEDED** | Bãi bỏ cấu trúc 4 tầng cứng nhắc. Chuyển đổi 22 Unit đã soạn sẵn thành các `RoadmapItem` độc lập dùng chung. |
| **Catalog `GoalLearningPack`** | **SUPERSEDED** | Thay thế bởi danh mục Roadmap chuẩn. Các dữ liệu pack cũ giữ nguyên trong database để bảo toàn lịch sử của learner cũ nhưng không hiển thị trên active catalog. |
| **Personal Path đè lên GoalPlan cũ** | **SUPERSEDED** | Chuyển sang mô hình `LearnerPersonalRoadmap` (My Roadmap) độc lập, lưu trữ trực tiếp cấu trúc items và tiến độ người học. |
| **Formal Mastery / Assessment Engine** | **DECOUPLED** | Tách rời khỏi việc tự học roadmap. Tiến độ học roadmap là tự đánh dấu (`RoadmapItemProgress`). Hệ thống chấm thi chỉ kích hoạt khi người học chủ động thi chứng chỉ riêng. |
| **Creator Course Catalog phức tạp** | **SIMPLIFIED** | Creator không cần dựng cả một LMS curriculum cồng kềnh. Creator chỉ cần đóng gói video/project chuyên sâu và đăng ký gắn vào các Roadmap Item phù hợp. |
| **Điều hướng & Shell Navbar/Footer** | **CONSOLIDATED** | Làm gọn menu chính: `Lộ trình (Roadmaps)` | `Lộ trình của tôi (My Roadmaps)` | `Studio Creator` | `Khám phá`. Ẩn các liên kết rác. |

---

## 7. Creator / Admin / Learner Model & Kinh tế số

```
┌────────────────────────────────────────────────────────────────────────┐
│ NEXEDU PLATFORM RESPONSIBILITY (Admin)                                 │
│ - Sở hữu & duy trì cây tri thức chuẩn (Roadmaps, Items, Relations)     │
│ - Đảm bảo Core Content tiếng Việt luôn miễn phí, chính xác             │
│ - Kiểm duyệt chất lượng tài nguyên mở rộng của Creator                 │
│ - Đảm bảo hệ thống thanh toán, bản quyền và truy cập an toàn           │
└────────────────────────────────────────────────────────────────────────┘
                                   │
                  ┌────────────────┴────────────────┐
                  ▼                                 ▼
┌──────────────────────────────────┐  ┌──────────────────────────────────┐
│ CREATOR (Additive Ecosystem)     │  │ LEARNER (User-Centric Growth)    │
│ - Đóng góp video/project có phí  │  │ - Học Core Content miễn phí      │
│ - Gắn tài nguyên vào Item chuẩn  │  │ - Đọc Free Resources chọn lọc    │
│ - Định giá và nhận chia sẻ DT    │  │ - Tự do tạo My Roadmap cá nhân   │
│ - Không sửa nội dung chuẩn       │  │ - Mua tài nguyên chuyên sâu tuỳ ý│
└──────────────────────────────────┘  └──────────────────────────────────┘
```

---

## 8. Phased Implementation Roadmap (8 Giai đoạn chi tiết)

### Phase 1: Roadmap Data & Domain Foundation
- **Mục tiêu:** Xây dựng nền tảng dữ liệu cho Course Service.
- **Công việc:**
  1. Mở rộng Prisma schema trong `course-service` bổ sung các bảng: `Roadmap`, `RoadmapGroup`, `RoadmapItem`, `RoadmapPlacement`, `RoadmapRelation`, `RoadmapResource`, `RoadmapItemResource`, `RoadmapCatalogPublication`.
  2. Tạo bộ dataset chuẩn tiếng Việt: 7 Role roadmaps, 13 Skill roadmaps, ~40 Item families (kế thừa toàn bộ nội dung của 22 Units và 177 Q&A đã nghiệm thu).
  3. Xây dựng Course Service Controller & Service cho Admin quản lý catalog và API công khai cho Client đọc catalog.
  4. Cơ chế xuất bản snapshot bất biến (`publishRoadmapCatalogRevision`).
- **Exit Gate:** Schema migration áp dụng thành công trên Neon dev database; import dataset và xuất bản revision 1; unit/integration test đạt 100%.

### Phase 2: Core Roadmap Experience (Viewer & Drawer)
- **Mục tiêu:** Giao diện người dùng cho việc khám phá và học tập theo Roadmap.
- **Công việc:**
  1. Xây dựng trang danh mục `/roadmaps` (phân loại Role vs Skill).
  2. Xây dựng trang chi tiết `/roadmaps/[slug]`: Hiển thị đồ thị trực quan (visual graph) và danh sách section logic.
  3. Xây dựng thành phần `RoadmapItemDrawer`: Hiển thị Core Content tiếng Việt, Free Resources và danh sách Premium Creator Resources.
  4. Đảm bảo hỗ trợ đầy đủ responsive trên mobile (390px) và hỗ trợ dark/light mode tokens.
- **Exit Gate:** Playwright browser journey kiểm thử thành công: Vào `/roadmaps` → chọn `backend` → click node `HTTP` → mở Drawer → đọc nội dung → xem câu hỏi ôn tập.

### Phase 3: Flexible Personal Roadmap (My Roadmap)
- **Mục tiêu:** Khả năng cá nhân hoá lộ trình và theo dõi tiến độ của người học trên Learning Service.
- **Công việc:**
  1. Mở rộng Prisma schema trong `learning-service`: `LearnerPersonalRoadmap`, `RoadmapItemProgress`, `LearnerRoadmapCursor`.
  2. API lưu tiến độ học tập (`Not Started` -> `Learning` -> `Done` -> `Skip`).
  3. Tính năng "Lưu vào lộ trình của tôi": Tạo bản sao roadmap cá nhân.
  4. Giao diện My Roadmap Customizer: Thêm/bớt item, kéo thả sắp xếp thứ tự, thêm ghi chú.
  5. Con trỏ học tập và nút "Tiếp tục học" tại Dashboard/Trang chủ.
- **Exit Gate:** Người học đăng nhập có thể clone roadmap, tuỳ biến item, đánh dấu tiến độ và thấy tiến độ đồng bộ chính xác giữa các view.

### Phase 4: Creator Premium Resources
- **Mục tiêu:** Kích hoạt hệ sinh thái tài nguyên chuyên sâu có phí từ Creator.
- **Công việc:**
  1. Giao diện Creator Studio: Cho phép Creator đăng ký gắn bài giảng video / dự án mẫu vào một `RoadmapItem` cụ thể.
  2. Quy trình Admin duyệt tài nguyên Creator: Duyệt chất lượng, kiểm tra bản quyền trước khi cho hiển thị.
  3. Tích hợp Payment & Entitlement: Người học thanh toán mở khoá tài nguyên Creator qua SePay/Gateway an toàn.
  4. Phân phối streaming an toàn qua Cloudinary signed delivery URLs (tuân thủ ADR-009).
- **Exit Gate:** Luồng Creator submit → Admin duyệt → Xuất hiện trên Item Drawer → Learner mua và xem video thành công.

### Phase 5: Product Simplification & Navigation Consolidation
- **Mục tiêu:** Dọn dẹp triệt để các tàn dư của mô hình cũ, làm sạch trải nghiệm người dùng.
- **Công việc:**
  1. Chuyển hướng các đường dẫn cũ (`/learning-packs`, `/knowledge-foundation`, `/goal-packs`) về các route Roadmap tương ứng.
  2. Tái cấu trúc thanh điều hướng Navbar và Footer: Tập trung vào `Lộ trình`, `Lộ trình của tôi`, `Khám phá`.
  3. Làm gọn trang chủ (Homepage): Hero section định hướng Roadmap, CTA rõ ràng, hiển thị các lộ trình thịnh hành.
  4. Thống nhất danh tính: Một tài khoản duy nhất cho cả việc học và đóng góp tài nguyên Creator.
- **Exit Gate:** Không còn liên kết chết (broken links), không còn trang thừa gây hiểu lầm cho người dùng.

### Phase 6: UI/UX Polish & Responsive Optimization
- **Mục tiêu:** Đạt tiêu chuẩn thẩm mỹ cao, độ mượt mà và khả năng tiếp cận tối đa.
- **Công việc:**
  1. Tối ưu hiệu năng render đồ thị Roadmap trên các trình duyệt yếu.
  2. Hoàn thiện animation mở Drawer, hiệu ứng chuyển trạng thái mượt mà.
  3. Kiểm định nghiêm ngặt chuẩn hiển thị mobile màn hình hẹp (390px iPhone viewport).
  4. Đảm bảo chuẩn tiếp cận Web Accessibility (WCAG 2.1 AA): Tương phản màu sắc, điều hướng bàn phím.
- **Exit Gate:** Lighthouse score đạt tiêu chuẩn; không có lỗi layout vỡ hoặc giật lag.

### Phase 7: AI Learning Help (Contextual Assistant)
- **Mục tiêu:** Trợ lý học tập thông minh hỗ trợ giải thích theo ngữ cảnh từng Item.
- **Công việc:**
  1. Tích hợp tab "Hỏi trợ lý AI" trong Item Drawer.
  2. Ngữ cảnh prompt được giới hạn chặt chẽ (grounded) trong phạm vi của Item đang xem (tuân thủ ADR-010, ADR-018).
  3. Hỗ trợ giải thích code ví dụ, gợi ý giải bài tập ôn tập, giải thích sâu các thắc mắc của người học.
  4. Cơ chế chuyển đổi dự phòng thủ công (Manual fallback) khi AI bị tắt hoặc lỗi kết nối.
- **Exit Gate:** Trợ lý trả lời chính xác dựa trên ngữ cảnh tri thức chuẩn; không bịa đặt nguồn; có nút tắt bật rõ ràng.

### Phase 8: Personal Roadmap Agent
- **Mục tiêu:** Agent chẩn đoán mục tiêu nghề nghiệp và đề xuất lộ trình tối ưu.
- **Công việc:**
  1. Khảo sát nhanh mục tiêu của người học (vị trí mong muốn, thời gian học, kiến thức đã có).
  2. Agent phân tích và tự động cấu hình một `LearnerPersonalRoadmap` tối ưu nhất cho người học.
  3. Theo dõi tiến độ học tập và đề xuất điều chỉnh nhịp độ học thích ứng.
  4. Đảm bảo người học luôn giữ quyền kiểm soát tối cao (toàn quyền chỉnh sửa lại lộ trình do Agent đề xuất).
- **Exit Gate:** Agent hoàn thành chu trình chẩn đoán → tạo lộ trình cá nhân hoá có giá trị thực tế; người học chấp thuận và bắt đầu học.

---

## 9. Technical Acceptance Gates & Invariant Preservation

Mọi giai đoạn triển khai đều phải tuân thủ nghiêm ngặt các cổng kiểm soát kỹ thuật:
1. **Bảo toàn ranh giới Microservices:** Course Service và Learning Service tuyệt đối không truy vấn chéo database. Mọi giao tiếp qua Kong API Gateway hoặc internal token-guarded endpoints.
2. **Bất biến của Publication Snapshot:** Một khi catalog đã xuất bản (`RoadmapCatalogPublication`), dữ liệu snapshot không bao giờ bị sửa đổi. Mọi sửa đổi phải tạo revision mới.
3. **Bảo vệ quyền truy cập tài nguyên:** Tài nguyên trả phí của Creator bắt buộc phải qua xác thực thanh toán trước khi cấp signed URL xem video/tài liệu.
4. **Kiểm thử tự động bắt buộc:** Mỗi thay đổi phải đi kèm:
   - Unit test nghiệp vụ.
   - Integration test kiểm tra API qua Kong.
   - Playwright browser test xác nhận giao diện hoạt động thực tế.
5. **Human Validation Pending:** Các thử nghiệm tự động chỉ chứng minh tính đúng đắn kỹ thuật (Technical Acceptance PASS). Sự hữu ích đối với người học thật được ghi nhận là `HUMAN VALIDATION PENDING` cho đến khi có đánh giá thực tế từ người dùng được PO phê duyệt.

---

## 10. Risk Management & Governance

| Rủi ro tiềm ẩn | Mức độ | Biện pháp kiểm soát & Giảm thiểu |
|---|---|---|
| **Vi phạm bản quyền roadmap.sh** | Cao | Tự biên soạn 100% nội dung giải thích, ví dụ mã nguồn và câu hỏi ôn tập bằng tiếng Việt. Chỉ dùng roadmap.sh làm thước đo tham chiếu độ bao phủ (coverage benchmark). |
| **Phình to phạm vi (Scope Creep)** | Cao | Đóng cứng giới hạn ở 40 họ năng lực cốt lõi. Không mở rộng thêm danh mục cho đến khi 7 Role và 13 Skill roadmaps hoàn tất. |
| **Trải nghiệm kém trên Mobile** | Trung bình | Thiết kế giao diện kép: Visual Graph cho màn hình rộng và Section/Card List cho màn hình điện thoại (390px). |
| **Đứt gãy dữ liệu người học cũ** | Trung bình | Giữ nguyên vẹn toàn bộ database tables lịch sử (`GoalPlan`, `GoalLearningPackVersion`). Viết bộ chuyển đổi (adapter) hiển thị an toàn. |
| **Phụ thuộc vào AI** | Thấp | AI chỉ xuất hiện ở Phase 7 & 8. Toàn bộ nền tảng vận hành hoàn hảo 100% kể cả khi tắt hoàn toàn tính năng AI. |

---

## 11. Trạng thái kết thúc & Bàn giao

Kế hoạch tổng thể đã hoàn thành việc đồng bộ hóa và tái định vị toàn diện hệ thống tài liệu:
1. **Một Product Authority duy nhất** đã được xác lập: `docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md`.
2. **Toàn bộ tài liệu cũ** đã được phân loại rõ ràng (Superseded / Historical Evidence / Still Valid Technical Constraint).
3. **Master Product Roadmap** đã được điều chỉnh phản ánh đúng tiến trình 8 giai đoạn mới.
4. **Roadmap-Centric Master Plan** đã được hoàn thiện chi tiết, sẵn sàng cho việc triển khai từng giai đoạn khi có phê duyệt.

**DỪNG TẠI ĐÂY:**
`ROADMAP-CENTRIC PRODUCT DIRECTION RECONCILED — MASTER PLAN READY FOR PO REVIEW`
*(Không tự ý thực hiện implementation mã nguồn, schema hay database sau checkpoint này)*
