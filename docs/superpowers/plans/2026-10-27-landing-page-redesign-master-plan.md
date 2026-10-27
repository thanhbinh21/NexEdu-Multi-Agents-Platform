# NexEdu - Landing Page (Home) Redesign & UX/UI Master Plan

> **Trạng thái tài liệu:** DRAFT MASTER PLAN - Sẵn sàng chuyển giao PO và UI/UX Designer review.  
> **Phạm vi:** Phân tích toàn diện, tái cấu trúc Information Architecture, thiết kế wireframe chi tiết, đặc tả kỹ thuật từng section và lập kế hoạch triển khai. **CHƯA THỰC HIỆN CODE / IMPLEMENTATION.**  
> **Ngày lập:** 2026-10-27, Asia/Bangkok.  
> **Design Read:** Landing page cho nền tảng giáo dục công nghệ định hướng nghề nghiệp, thẩm mỹ hiện đại Light-Blue Glass cải tiến, bố cục Bento Grid nhịp điệu, Hero Animated Living Roadmap có chiều sâu tương tác. Dials: `DESIGN_VARIANCE: 7`, `MOTION_INTENSITY: 6`, `VISUAL_DENSITY: 4`.

---

## 1. Current Home Audit (Hiện trạng trang Home)

Audit toàn bộ mã nguồn hiện tại của trang chủ tại `apps/web-client/src/app/(public)/page.tsx` cùng các component liên quan (`components/home/*`, `components/shared/*`, `globals.css`):

### 1.1 Cấu trúc mã nguồn và Component hiện tại

| Component / Khối | File nguồn | Phân loại render | Nhiệm vụ hiện tại |
|---|---|---|---|
| `PublicPageShell` | `components/shared/public-page.tsx` | Layout wrapper | Cung cấp layout shell công khai: `SharedNavbar`, container `max-w-7xl`, và `SharedFooter`. |
| `InstructorRequestFlash` | `components/home/InstructorRequestFlash.tsx` | Client Leaf | Hiển thị banner thông báo khi ứng viên vừa nộp đơn Creator (`?instructorSubmitted=1`). |
| Hero Section | `app/(public)/page.tsx:371-448` | Server + Client | Tiêu đề H1, mô tả, 3 nút CTA, dải trust signals và `<HeroInteractivePipeline />`. |
| `HeroInteractivePipeline` | `components/home/hero-interactive-pipeline.tsx` | Client Interactive | Widget mô phỏng 4 lộ trình (Backend, Frontend, DevOps, AI/ML), tự động chuyển bước sau 3.5s bằng `setInterval`. |
| `RoadmapContinue` | `components/roadmap/learner/roadmap-continue.tsx` | Client Component | Widget hiển thị lộ trình học gần đây của learner đăng nhập. Render `null` nếu là khách vãng lai. |
| Core Values Bento Grid | `app/(public)/page.tsx:453-621` | Server Component | 4 card Bento giới thiệu: Bản đồ phân cấp 3 tầng, Tri thức bản chất tiếng Việt, Tài nguyên gốc tuyển chọn, Đồng hành Creator. |
| 4-Step Journey | `app/(public)/page.tsx:624-703` | Server Component | 4 card hàng ngang: Chọn mục tiêu, Khám phá cây tri thức, Đọc & Thực hành, Kiểm chứng & Mở rộng. |
| `FeaturedRoadmapsSection` | `app/(public)/page.tsx:238-302` | Async Server | Fetch danh mục từ `getRoadmapCatalog()`, hiển thị 3 Role Roadmaps và 3 Skill Roadmaps (tổng 6 card). |
| `CreatorSection` | `app/(public)/page.tsx:304-360` | Async Server | Fetch khóa học từ `getPublicCoursesAction(1, 3)`, render 3 khóa học Creator kèm cam kết hỗ trợ. |
| Transparency & Commitments | `app/(public)/page.tsx:716-764` | Server Component | Khối cam kết minh bạch: 100% Tri thức mở, rõ ràng hỗ trợ, đánh giá khách quan, nguồn chuẩn mực. |
| Final CTA Banner | `app/(public)/page.tsx:766-803` | Server Component | Banner kêu gọi hành động cuối trang dẫn tới `/roadmaps` và `/register`. |
| `SharedFooter` | `components/shared/shared-footer.tsx` | Server Component | Logo, tuyên ngôn sứ mệnh, 4 nhóm liên kết điều hướng và copyright. |

### 1.2 Nhận xét kỹ thuật về hiện trạng

1. **Hiệu năng và Data Fetching:** Trang chủ tận dụng tốt React Server Components (RSC) với Next.js 16. Dữ liệu lộ trình và khóa học được fetch song song trên server (`getRoadmapCatalog`, `getPublicCoursesAction`).
2. **Animation hiện tại:** `<HeroInteractivePipeline />` sử dụng state React cơ bản kết hợp `setInterval` 3.5s. Khi đổi mốc, toàn bộ component re-render. Chưa tận dụng thư viện `motion` (Motion v14 đã cài sẵn trong `package.json`).
3. **Responsive hiện tại:** Các lưới `md:grid-cols-2 lg:grid-cols-3` và `lg:grid-cols-4` co giãn tự nhiên, nhưng Hero trên mobile (390px) bị kéo dài quá mức (chiều cao vượt 1800px trên một màn hình đơn).

---

## 2. UX Problems & Redesign Goals (Vấn đề UX và Mục tiêu)

### 2.1 6 Vấn đề UX nghiêm trọng trên trang Home hiện tại

1. **Hội chứng "Card Fatigue" (Quá nhiều khối hộp giống nhau):**
   - Toàn trang hiện có hơn **22 card hộp viền trắng mờ** (`rounded-3xl border border-white/80 bg-white/75 backdrop-blur-md`).
   - Hero dùng card, Bento dùng 4 card, 4-Step Journey dùng 4 card, Roadmaps dùng 6 card, Creator dùng 3 card, Commitments dùng 4 card.
   - Trải nghiệm cuộn trang bị đơn điệu, thiếu nhịp điệu thị giác (visual rhythm), các section hòa lẫn vào nhau mà không tạo ra điểm dừng thị giác ấn tượng.

2. **Nội dung trùng lặp và phân tán thông điệp:**
   - Thông điệp "Tri thức mở 100%" và "Phân cấp 3 tầng Required/Recommended/Optional" bị lặp lại trong 4 khối riêng biệt: Hero micro-strip, Bento Card 1, 4-Step Journey Step 2 và Transparency Section.
   - Người dùng phải đọc lại cùng một ý tưởng nhiều lần với cách diễn đạt khác nhau thay vì được dẫn dắt khám phá giá trị cốt lõi tiếp theo.

3. **Hero chưa thể hiện được linh hồn "Living Roadmap":**
   - Hero hiện tại chia 50/50. Cột phải là danh sách card dạng accordion tự động nhảy.
   - Nhìn trực quan, widget này giống một checklist bài tập hoặc dashboard tiến độ nhỏ hơn là một **bản đồ tri thức sống động** (Living Roadmap).
   - Chưa thể hiện được cấu trúc hình cây, các nhánh rẽ công nghệ (branching), mối quan hệ tiên quyết (dependencies), hay cảm giác tiến bộ trực quan mà người học sẽ trải nghiệm trên NexEdu.

4. **Trộn lẫn trạng thái Dashboard vào Landing Page:**
   - Component `<RoadmapContinue />` được đặt ngay dưới Hero trên trang công khai.
   - Khách vãng lai thấy khoảng trống hoặc không thấy gì; người dùng đã đăng nhập thấy 2 card tiến độ lộ trình chen ngang dòng chảy giới thiệu sản phẩm.
   - Trang chủ là Landing Page giới thiệu sản phẩm, không phải Dashboard học tập. Người học đã có `/dashboard` và `/my-roadmaps` riêng biệt.

5. **Thiếu vắng các tính năng đột phá đã có trong sản phẩm:**
   - NexEdu sở hữu các tính năng rất giá trị nhưng hoàn toàn vô hình trên trang chủ:
     - **Trợ lý AI Learning Operator** (`/my-roadmaps/operator`): Trợ lý đồng hành hỗ trợ phân rã kỹ năng và giải đáp ngữ cảnh.
     - **CV/JD Intelligence** (`/my-roadmaps/intelligence`): Phân tích khoảng cách kỹ năng cá nhân hóa theo mục tiêu nghề nghiệp.
     - **Hệ thống đánh giá năng lực & Chứng chỉ xác thực** (`/certificates/[id]`): Minh chứng năng lực thực chất.

6. **Rối loạn Call-to-Action (CTA Clutter) và lạm dụng Eyebrow:**
   - Ngay tại Hero có đến 3 nút CTA cạnh nhau ("Khám phá kiến thức nền", "Nội dung từ Creator", "Tìm kiếm chủ đề"), làm phân tán sự chú ý của người dùng mới.
   - Mọi section đều gắn nhãn Eyebrow nhỏ (`text-xs font-bold`) ở đầu, vi phạm nguyên tắc tiết chế Eyebrow (tối đa 1 eyebrow trên 3 section).

### 2.2 5 Mục tiêu Redesign cốt lõi

1. **Định vị sản phẩm sắc bén:** Khẳng định NexEdu là nền tảng học công nghệ theo lộ trình chuẩn hóa, phân cấp minh bạch, học có định hướng thay vì phân tán giữa biển thông tin ngẫu nhiên.
2. **Hero Living Animated Roadmap độc bản:** Tạo tâm điểm thị giác mạnh mẽ với sơ đồ nhánh sống động, thể hiện trọn vẹn hành trình: *Mục tiêu nghề nghiệp -> Lộ trình phân cấp -> Học tập bản chất -> Kiểm chứng tiến bộ*.
3. **Bố cục Bento nhịp điệu và có chiều sâu:** Thay thế các card hộp lặp lại bằng Bento Grid bất đối xứng, kết hợp mặt kính Light-Blue Glass cao cấp, bề mặt tương tác thực tế và khoảng thở thị giác.
4. **Phân tách ranh giới rõ ràng:** Trang Home tập trung 100% vào việc giới thiệu sản phẩm và chuyển đổi người dùng mới. Dẫn hướng mượt mà đến các trang chuyên biệt thay vì cố nhồi nhét nội dung học tập.
5. **Dữ liệu trung thực và liên kết thực tế:** 100% nội dung, số liệu, tính năng đề xuất đều dựa trên tính năng đã hoạt động trong hệ thống NexEdu. Không dùng số liệu marketing ảo.

---

## 3. New Information Architecture (Cấu trúc thông tin mới)

Trang chủ được tái cấu trúc thành dòng chảy 7 giai đoạn mạch lạc, dẫn dắt tâm lý người dùng từ tò mò, thấu hiểu, kiểm chứng đến hành động:

```
+-----------------------------------------------------------------------------------+
| 1. GLOBAL HEADER (SharedNavbar)                                                   |
|    Logo NexEdu | Lộ trình | Khóa học Creator | Trợ lý AI | Đăng nhập / Đăng ký    |
+-----------------------------------------------------------------------------------+
| 2. HERO SECTION: LIVING ANIMATED ROADMAP                                          |
|    - Headline mạnh mẽ & Supporting copy ngắn gọn (<= 20 từ)                       |
|    - Dual CTA: Khám phá lộ trình (Primary) + Khóa học Creator (Secondary)         |
|    - Centerpiece: Sơ đồ tương tác Living Roadmap (SVG Path + Node Motion)         |
|    - Social Proof Strip: Tri thức cốt lõi mở, Nguồn tài liệu gốc, Chuẩn hóa       |
+-----------------------------------------------------------------------------------+
| 3. PRODUCT PARADIGM: CÂY TRI THỨC PHÂN CẤP VS VIDEO NGẪU NHIÊN                    |
|    Bento Grid 3 khối bất đối xứng:                                                |
|    [Card 1 (2 cols): Visual Tree 3 tầng Required / Recommended / Optional]       |
|    [Card 2 (1 col): Tri thức bản chất tiếng Việt & Nguồn gốc MDN, RFC, Docker]   |
|    [Card 3 (1 col): Checkpoint ôn tập & Trắc nghiệm củng cố tức thì]              |
+-----------------------------------------------------------------------------------+
| 4. ROADMAP DISCOVERY: KHÁM PHÁ THEO VAI TRÒ & KỸ NĂNG                             |
|    - Tab chuyển đổi: Tất cả | Lộ trình Nghề nghiệp (Role) | Kỹ năng Chuyên sâu    |
|    - Showcase 4 lộ trình trọng điểm với Tech Icon chính hãng và thông số thật    |
|    - CTA: Xem toàn bộ danh mục lộ trình chuẩn hóa (/roadmaps)                    |
+-----------------------------------------------------------------------------------+
| 5. LEARNING EXPERIENCE & AI COMPANION: HÀNH TRÌNH TỰ CHỦ                          |
|    - Pipeline 4 chặng: Định hình -> Khám phá cây -> Học & Ôn tập -> Đạt chuẩn     |
|    - Feature Spotlight: Trợ lý AI Learning Operator (/my-roadmaps/operator)     |
+-----------------------------------------------------------------------------------+
| 6. CREATOR VALUE & TRANSPARENCY: CHUYÊN MÔN THỰC CHIẾN                            |
|    - Showcase khóa học Creator tiêu biểu kèm cam kết hỗ trợ minh bạch             |
|    - Lời mời gia nhập đội ngũ Creator (/creator/apply)                            |
|    - 4 Trụ cột cam kết minh bạch của NexEdu (Zero Gimmicks)                       |
+-----------------------------------------------------------------------------------+
| 7. FINAL CONVERSION & FOOTER                                                      |
|    - High-Impact CTA Banner: Khởi đầu hành trình (Miễn phí, không thẻ tín dụng)  |
|    - Global Footer (SharedFooter)                                                 |
+-----------------------------------------------------------------------------------+
```

---

## 4. Full-Page Wireframe từ Header đến Footer (Wireframe toàn trang)

### 4.1 Desktop Wireframe (Viewport >= 1024px)

```
=============================================================================================
[HEADER - Pinned Glass Navbar (Height: 68px)]
[Logo NexEdu]          [Lộ trình]  [Nội dung Creator]  [Trợ lý AI]       [Đăng nhập] [Bắt đầu ngay]
=============================================================================================

---------------------------------------------------------------------------------------------
[SECTION 1: HERO - LIVING ANIMATED ROADMAP] (Min-height: 88dvh, Desktop Split 52/48)
+---------------------------------------------------+---------------------------------------+
| [Tag: Nền tảng học công nghệ theo lộ trình]       | [Interactive Track Tabs]              |
|                                                   | [Backend] [Frontend] [DevOps] [AI-ML] |
| H1: Làm chủ sự nghiệp công nghệ                   | +-----------------------------------+ |
|     qua lộ trình chuẩn hóa                        | | LIVING ROADMAP SVG CANVAS         | |
|                                                   | |                                   | |
| P: Bản đồ kỹ năng phân cấp rõ ràng, tri thức      | | (O) [Mục tiêu nghề nghiệp]        | |
|    bản chất mở và chuyên môn thực chiến từ        | |  |  (Pulse animation)             | |
|    các chuyên gia.                                | |  +--> (O) [Kiến thức cốt lõi]     | |
|                                                   | |  |         [HTTP, Git, Linux]     | |
| [Khám phá lộ trình ->]   [Xem khóa học Creator]   | |  +--> (O) [Chuyên môn trọng tâm]  | |
|                                                   | |  |         [Java, Spring, SQL]    | |
| ------------------------------------------------- | |  +--> (*) [Đánh giá năng lực]     | |
| [✓] Tri thức nền tảng mở  [✓] Nguồn tài liệu gốc | +-----------------------------------+ |
| [✓] Minh bạch cam kết     [✓] Đánh giá thực chất  | Nhấp vào từng node để xem chi tiết    |
+---------------------------------------------------+---------------------------------------+

---------------------------------------------------------------------------------------------
[SECTION 2: PRODUCT PARADIGM - ASYMMETRIC BENTO GRID]
Heading: Cấu trúc tri thức rõ ràng, không học lan man
Subtext: Mỗi chủ đề được định vị chính xác trên sơ đồ phát triển năng lực dài hạn.

+-------------------------------------------------------------------+-----------------------+
| BENTO CARD 1 (Col-span 2) - CẤU TRÚC PHÂN CẤP 3 TẦNG CHUẨN HÓA    | BENTO CARD 2          |
| H3: Phân cấp 3 tầng: Cốt lõi, Khuyến nghị và Mở rộng              | TRI THỨC BẢN CHẤT     |
| P: Giúp bạn biết chính xác cần ưu tiên học gì trước.              | TIẾNG VIỆT            |
|                                                                   | H3: Giải thích cơ chế |
| [01. REQUIRED - Cốt lõi]    -> Nền tảng bắt buộc phải vững        |     thay vì lý thuyết |
| [02. RECOMMENDED - Khuyên]  -> Chuyên sâu theo thị trường         |                       |
| [03. OPTIONAL - Mở rộng]    -> Kỹ năng bổ trợ thực chiến          | Nguồn tài liệu gốc:   |
|                                                                   | [MDN] [RFC] [Docker]  |
+-------------------------------------------------------------------+-----------------------+
| BENTO CARD 3 - KIỂM CHỨNG TỨC THÌ BẰNG CHECKPOINT TRẮC NGHIỆM     |                       |
| H3: Củng cố hiểu biết ngay sau mỗi node kiến thức                 |                       |
| [Mini Quiz Preview: "HTTP 401 khác HTTP 403 ở điểm nào?"]         |                       |
| (A) Chưa xác thực   (B) Bị cấm quyền [Correct ✓]                  |                       |
+-------------------------------------------------------------------+-----------------------+

---------------------------------------------------------------------------------------------
[SECTION 3: ROADMAP DISCOVERY - KHÁM PHÁ LỘ TRÌNH]
Heading: Khám phá lộ trình theo mục tiêu của bạn
Tabs: [Tất cả] [Lộ trình Nghề nghiệp (Role)] [Kỹ năng Chuyên sâu (Skill)]

+---------------------------+---------------------------+---------------------------+
| ROADMAP CARD 1            | ROADMAP CARD 2            | ROADMAP CARD 3            |
| [Icon] Lập trình viên     | [Icon] Lập trình viên     | [Icon] Kỹ sư DevOps       |
|        Backend            |        Frontend           |        & Điện toán Đám mây|
| Status: Đã hỗ trợ         | Status: Đã hỗ trợ         | Status: Đã hỗ trợ         |
| 45 chủ đề · 3 nhánh rẽ    | 38 chủ đề · 2 nhánh rẽ    | 42 chủ đề · 4 nhánh rẽ    |
| Tags: [Java] [SQL] [REST] | Tags: [React] [TS] [HTML] | Tags: [Docker] [K8s] [CI] |
| [Xem lộ trình ->]         | [Xem lộ trình ->]         | [Xem lộ trình ->]         |
+---------------------------+---------------------------+---------------------------+
[Button: Xem toàn bộ danh mục lộ trình chuẩn hóa ->]

---------------------------------------------------------------------------------------------
[SECTION 4: LEARNING EXPERIENCE & AI COMPANION]
Heading: Quy trình chuẩn hóa giúp bạn tự chủ năng lực

+-------------------+-------------------+-------------------+-------------------+
| CHẶNG 01          | CHẶNG 02          | CHẶNG 03          | CHẶNG 04          |
| Định hình vai trò | Khám phá cây      | Học sâu bản chất  | Tự chủ tiến độ    |
| Xác định mục tiêu | Nắm bắt cấu trúc  | Đọc tài liệu gốc  | Đo lường tiến độ  |
| và vị trí bắt đầu | và các nhánh rẽ   | & làm trắc nghiệm | & nhận chứng chỉ  |
+-------------------+-------------------+-------------------+-------------------+

[FEATURE SPOTLIGHT: NEXEDU AI LEARNING OPERATOR] (Full-width Glass Card)
+---------------------------------------------------+---------------------------------------+
| H3: Trợ lý AI đồng hành theo ngữ cảnh lộ trình    | [Interactive Prompt Preview]          |
| P: Không chỉ trả lời chung chung, AI hiểu chính   | "Phân tích giúp tôi nhánh Database    |
|    xác vị trí node bạn đang học, giải thích bản   |  cần học gì trước khi làm quen        |
|    chất và gợi ý bài tập phù hợp.                 |  với ORM Prisma?"                     |
| [Trải nghiệm Trợ lý AI -> (/my-roadmaps/operator)]| AI: [Phân tích 3 bước nền tảng...]    |
+---------------------------------------------------+---------------------------------------+

---------------------------------------------------------------------------------------------
[SECTION 5: CREATOR VALUE & TRANSPARENCY]
Heading: Học thực chiến cùng các chuyên gia hàng đầu
Subtext: Nội dung chuyên sâu từ Creator uy tín kèm cam kết hỗ trợ trực tiếp minh bạch.

+---------------------------+---------------------------+---------------------------+
| COURSE CARD 1             | COURSE CARD 2             | BECOME CREATOR BANNER     |
| Thiết kế Hệ thống REST    | Triển khai Microservices  | Chia sẻ tri thức          |
| với Spring Boot Doanh nghiệp| với Docker & Kubernetes  | thực chiến của bạn        |
| Giảng viên: Nguyễn Văn A  | Giảng viên: Trần Minh B   | Trở thành Creator trên    |
| Cam kết: Hỏi đáp trực tiếp| Cam kết: Hỗ trợ tài liệu  | nền tảng NexEdu.          |
| [Học phí: 499.000 ₫]      | [Học phí: Miễn phí]       |                           |
| [Xem chi tiết ->]         | [Xem chi tiết ->]         | [Đăng ký Creator ->]      |
+---------------------------+---------------------------+---------------------------+

[CAM KẾT MINH BẠCH CỦA NEXEDU - 4 TRỤ CỘT]
[✓ 100% Tri thức cốt lõi mở]       [✓ Rõ ràng điều kiện hỗ trợ]
[✓ Đánh giá năng lực khách quan]   [✓ Nguồn tài liệu chuẩn mực toàn cầu]

---------------------------------------------------------------------------------------------
[SECTION 6: FINAL CONVERSION BANNER]
+-------------------------------------------------------------------------------------------+
| H2: Sẵn sàng làm chủ con đường công nghệ của bạn?                                         |
| P: Toàn bộ lộ trình chuẩn hóa và kiến thức nền tảng hoàn toàn mở và miễn phí.             |
| [Khám phá lộ trình ngay (Primary)]          [Tạo tài khoản miễn phí (Secondary)]          |
| Không cần thẻ tín dụng · Truy cập tức thì toàn bộ sơ đồ tri thức                         |
+-------------------------------------------------------------------------------------------+

=============================================================================================
[GLOBAL FOOTER (SharedFooter)]
Logo NexEdu | Lộ trình học tập | Khám phá & Chuyên sâu | Về NexEdu | Pháp lý & Bản quyền
=============================================================================================
```

### 4.2 Mobile Wireframe (Viewport: 375px - 414px)

```
==================================================
[NAVBAR: Logo NexEdu | Menu Hamburger Icon]
==================================================

[HERO SECTION]
Tag: [Nền tảng học công nghệ chuẩn hóa]
H1: Làm chủ sự nghiệp công nghệ qua lộ trình chuẩn hóa
P: Bản đồ kỹ năng phân cấp, tri thức mở và thực chiến từ chuyên gia.

[Khám phá lộ trình ngay (Full-width)]
[Xem nội dung Creator (Full-width Outline)]

[LIVING ROADMAP MOBILE COMPACT CANVAS]
Tabs: [Backend] [Frontend] [DevOps] [AI]
+----------------------------------------------+
| (01) Nền tảng: Mạng & REST Protocols         |
|   |  [HTTP/2] [Client-Server]                |
|   V                                          |
| (02) Cốt lõi: Git, Linux CLI & Data Struct   |
|   |  [Git Branch] [Linux Shell]              |
|   V                                          |
| (03) Chuyên môn: Java, Spring Boot & SQL     |
|   |  [REST API] [Transaction]                |
|   V                                          |
| (04) Đạt chuẩn: Docker & Kiểm chứng          |
+----------------------------------------------+
Trust Badges: [✓ Tri thức mở] [✓ Chuẩn hóa]

--------------------------------------------------
[BENTO GRID - STACKED]
Card 1: Phân cấp 3 tầng (Required/Recom/Optional)
Card 2: Tri thức bản chất tiếng Việt
Card 3: Trắc nghiệm củng cố tức thì

--------------------------------------------------
[ROADMAP DISCOVERY - SCROLLABLE TABS]
Tabs ngang: [Tất cả] [Role-based] [Skill-based]
(Stack 3 cards lộ trình tiêu biểu kèm icon & tags)
[Xem tất cả lộ trình ->]

--------------------------------------------------
[AI SPOTLIGHT CARD]
Trợ lý AI Learning Operator
[Trải nghiệm Trợ lý AI ->]

--------------------------------------------------
[CREATOR HIGHLIGHTS]
Stack 2 khóa học tiêu biểu + Nút đăng ký Creator
Cam kết minh bạch (4 dòng tóm tắt)

--------------------------------------------------
[FINAL CTA BANNER]
H2: Khởi đầu ngay hôm nay
[Bắt đầu học miễn phí]

==================================================
[FOOTER: Nhóm link thu gọn dạng accordion]
==================================================
```

---

## 5. Section-by-Section Design Specifications (Đặc tả thiết kế chi tiết từng Section)

---

### Section 1: Hero Section - The Living Animated Roadmap

#### 1. Mục đích và thông điệp chính
- **Mục đích:** Tạo ấn tượng nhận diện thương hiệu mạnh mẽ ngay trong 3 giây đầu tiên. Truyền tải trực quan thông điệp: học công nghệ tại NexEdu không phải là xem video ngẫu nhiên, mà là bước vào một hành trình tiến bộ có cấu trúc, có định hướng rõ ràng.
- **Thông điệp:** *"Làm chủ sự nghiệp công nghệ qua lộ trình chuẩn hóa."*

#### 2. Nội dung thực tế hiển thị
- **Eyebrow:** `Compass` icon + *"Nền tảng học công nghệ theo lộ trình chuẩn hóa"*
- **Headline (H1):** *"Làm chủ sự nghiệp công nghệ qua lộ trình chuẩn hóa"* (Tối đa 2 dòng trên màn hình desktop).
- **Subtext:** *"Bản đồ kỹ năng phân cấp rõ ràng, tri thức bản chất mở và chuyên môn thực chiến từ các chuyên gia."* (19 từ, chuẩn quy định ngắn gọn dưới 20 từ).
- **Primary CTA:** *"Khám phá lộ trình"* dẫn tới `/roadmaps`.
- **Secondary CTA:** *"Xem nội dung Creator"* dẫn tới `/courses`.
- **Trust Indicators Strip:** 4 mốc minh bạch: *100% Tri thức cốt lõi mở*, *Nguồn tài liệu chuẩn mực*, *Minh bạch hỗ trợ*, *Đánh giá năng lực thực chất*.

#### 3. Bố cục và Wireframe chi tiết (Desktop)
```
+---------------------------------------------------------------------------------------------------------+
| [Eyebrow Tag: Nền tảng học công nghệ theo lộ trình chuẩn hóa]                                           |
|                                                                                                         |
| H1: Làm chủ sự nghiệp công nghệ                                                                         |
|     qua lộ trình chuẩn hóa                                                                              |
|                                                                                                         |
| P: Bản đồ kỹ năng phân cấp rõ ràng, tri thức bản chất mở và chuyên môn thực chiến từ các chuyên gia.    |
|                                                                                                         |
| [ Nút: Khám phá lộ trình -> ]   [ Nút: Xem nội dung Creator ]                                           |
|                                                                                                         |
| ------------------------------------------------------------------------------------------------------- |
| [✓] Tri thức cốt lõi mở    [✓] Nguồn tài liệu gốc    [✓] Minh bạch cam kết    [✓] Đánh giá thực chất    |
+---------------------------------------------------------------------------------------------------------+
```

#### 4. Phong cách Visual, Typography và Tương tác
- **Background:** Nền kính mờ Light-Blue Glass cao cấp (`bg-white/70 backdrop-blur-2xl border border-white/90 shadow-2xl shadow-blue-900/10`). Phía sau có 2 gradient radial lights màu `primary/15` và `blue-300/20` tạo chiều sâu ánh sáng dịu nhẹ.
- **Typography:**
  - H1: `text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-foreground leading-[1.15]`.
  - Gradient accent trên cụm từ: `"lộ trình chuẩn hóa"` sử dụng dải màu thương hiệu `from-primary via-blue-600 to-indigo-600`.
  - Body: `text-base md:text-lg text-muted-foreground leading-relaxed max-w-xl`.
- **Micro-interactions:**
  - Primary CTA có hiệu ứng tactile push (`active:scale-[0.98] transition-transform`).
  - Dải trust badges có hover nhẹ làm nổi bật biểu tượng checkmark xanh ngọc (`text-emerald-600`).

#### 5. Phân tích Giữ / Thay đổi / Loại bỏ
- **GIỮ:** Nhận diện Light-Blue Glass, thông điệp cốt lõi, liên kết điều hướng `/roadmaps` và `/courses`.
- **THAY ĐỔI:** Rút gọn subtext từ 44 từ xuống 19 từ; giảm số nút CTA từ 3 nút xuống 2 nút tập trung (loại bỏ nút "Tìm kiếm chủ đề" thừa thãi).
- **LOẠI BỎ:** Loại bỏ `<RoadmapContinue />` khỏi vị trí Hero công khai; loại bỏ danh sách card lặp lại trong Hero.

---

### Section 2: Product Paradigm - Cây tri thức phân cấp vs Học ngẫu nhiên (Bento Grid)

#### 1. Mục đích và thông điệp chính
- **Mục đích:** Phân tích lý do vì sao người học công nghệ thường thất bại (ngụp lặn giữa hàng nghìn video YouTube rời rạc, không biết bắt đầu từ đâu, mất phương hướng). Chứng minh giải pháp của NexEdu: cây tri thức phân cấp 3 tầng khoa học.
- **Thông điệp:** *"Cấu trúc tri thức rõ ràng, không học lan man."*

#### 2. Nội dung thực tế hiển thị
- **Bento Card 1 (2 cột - Tâm điểm cấu trúc):**
  - Tiêu đề: *"Cấu trúc hình cây phân cấp 3 tầng chuẩn mực"*
  - Mô tả: Mọi chủ đề được phân định mức độ ưu tiên rõ ràng:
    - **Tầng 1 - Cốt lõi (Required):** Kiến thức nền tảng bắt buộc phải làm chủ (HTTP, Git, Cấu trúc dữ liệu, Linux).
    - **Tầng 2 - Khuyến nghị (Recommended):** Công nghệ chuyên sâu được thị trường săn đón (Java, Spring Boot, React, SQL).
    - **Tầng 3 - Mở rộng (Optional):** Kỹ năng nâng cao và thực chiến mở rộng (Docker, CI/CD, Cloud AWS).
- **Bento Card 2 (1 cột - Bản chất & Nguồn gốc):**
  - Tiêu đề: *"Tri thức bản chất tiếng Việt & Nguồn uy tín"*
  - Mô tả: Tóm lược súc tích nguyên lý vận hành, kèm liên kết trực tiếp tới tài liệu chính thống toàn cầu: MDN Web Docs, RFC Protocols, Docker Docs, Linux Foundation.
- **Bento Card 3 (1 cột - Đánh giá năng lực):**
  - Tiêu đề: *"Đo lường năng lực qua Checkpoint củng cố"*
  - Mô tả: Bộ câu hỏi kiểm tra độ hiểu sâu ngay sau mỗi khái niệm, giúp người học củng cố kiến thức trước khi bước sang nhánh tiếp theo.

#### 3. Bố cục Wireframe Bento Grid
```
+-------------------------------------------------------------------+-----------------------+
| BENTO CARD 1 (Col-span 2)                                         | BENTO CARD 2          |
| [Icon Network] Phân cấp 3 tầng chuẩn hóa                          | [Icon Book] NGUỒN GỐC |
| H3: Sơ đồ tri thức hình cây phân cấp 3 tầng rõ ràng               | H3: Tri thức bản chất |
|                                                                   |     tiếng Việt        |
| +---------------------------------------------------------------+ |                       |
| | 01. REQUIRED    | HTTP, REST, Git CLI, Cấu trúc dữ liệu       | | Trích xuất từ tài liệu|
| | 02. RECOMMENDED | Java, Spring Boot, PostgreSQL, React 19     | | chuẩn mực: MDN, RFC,|
| | 03. OPTIONAL    | Docker Container, Kubernetes, AWS Cloud     | | Docker, Linux FDN.  |
| +---------------------------------------------------------------+ |                       |
+-------------------------------------------------------------------+-----------------------+
| BENTO CARD 3 (Full-width hoặc 1 col cân bằng)                                             |
| [Icon CheckCircle] CÂU HỎI CỦNG CỐ NĂNG LỰC TỨC THÌ                                       |
| H3: Kiểm chứng độ hiểu sâu sau từng chủ đề                                                |
| P: Trắc nghiệm khách quan đo lường khả năng áp dụng thực tế, không học vẹt lý thuyết.     |
+-------------------------------------------------------------------------------------------+
```

#### 4. Phong cách Visual và Tương tác
- **Đa dạng hóa bề mặt (Bento Diversity):**
  - Card 1 dùng viền gradient nhẹ (`border-primary/30 bg-gradient-to-br from-white/90 via-blue-50/40 to-white/80`).
  - Card 2 có dải thẻ tag nguồn gốc chính thống tương phản cao (`bg-white/90 shadow-2xs`).
  - Card 3 tích hợp widget mô phỏng câu hỏi trắc nghiệm tương tác mini.
- **Typography:** H2 Section `text-2xl sm:text-3xl font-black text-foreground`, H3 Card `text-lg md:text-xl font-bold text-foreground`.

#### 5. Phân tích Giữ / Thay đổi / Loại bỏ
- **GIỮ:** Khái niệm 3 tầng Required/Recommended/Optional và danh sách nguồn tài liệu chính thống.
- **THAY ĐỔI:** Gom nhóm từ 4 card rời rạc thành 3 card có tỷ lệ 2:1 và nhịp điệu phong phú; bổ sung widget trắc nghiệm tương tác mini.
- **LOẠI BỎ:** Bỏ card thứ 4 về Creator ở khối này để chuyển sang Section Creator riêng biệt, tránh lặp lại thông tin.

---

### Section 3: Roadmap Discovery - Khám phá theo Vai trò nghề nghiệp & Kỹ năng

#### 1. Mục đích và thông điệp chính
- **Mục đích:** Cho phép người học nhanh chóng định vị lộ trình phù hợp với mục tiêu bản thân, khám phá chiều sâu của hệ thống catalog mà không bị choáng ngợp.
- **Thông điệp:** *"Bắt đầu từ mục tiêu nghề nghiệp hoặc kỹ năng chuyên sâu."*

#### 2. Nội dung thực tế hiển thị
- **Bộ lọc danh mục (Interactive Tabs):**
  - Tab 1: *"Tất cả lộ trình tiêu biểu"*
  - Tab 2: *"Lộ trình Nghề nghiệp (Role-based)"* (Backend, Frontend, DevOps, AI Engineer)
  - Tab 3: *"Kỹ năng Chuyên sâu (Skill-based)"* (Java, Docker, React, Git, SQL)
- **Thông số hiển thị trên mỗi Card Lộ trình:**
  - Tech Icon chuẩn hóa tương ứng với công nghệ chính.
  - Tên lộ trình và mô tả ngắn gọn định hướng vị trí công việc.
  - Huy hiệu phân loại: `Nghề nghiệp` hoặc `Kỹ năng`.
  - Số lượng chủ đề (placements) và số lượng nhánh rẽ (branches) thực tế từ dữ liệu hệ thống.
  - Danh sách 3 công nghệ cốt lõi trong scope.
  - Nút xem chi tiết dẫn tới `/roadmaps/[slug]`.

#### 3. Bố cục Wireframe
```
+-------------------------------------------------------------------------------------------+
| Heading: Bắt đầu từ vai trò nghề nghiệp hoặc kỹ năng chuyên sâu                           |
| Tabs: [ Tất cả ]   [ Lộ trình Nghề nghiệp ]   [ Kỹ năng Chuyên sâu ]                      |
+-------------------------------------------------------------------------------------------+
| [Card 1: Lập trình Backend]  | [Card 2: Lập trình Frontend] | [Card 3: Kỹ sư DevOps]      |
| Icon: Server                 | Icon: Code2                  | Icon: Container             |
| Tag: Nghề nghiệp             | Tag: Nghề nghiệp             | Tag: Nghề nghiệp            |
| 45 chủ đề · 3 nhánh rẽ       | 38 chủ đề · 2 nhánh rẽ       | 42 chủ đề · 4 nhánh rẽ      |
| Tags: Java, Spring, SQL      | Tags: React, TS, Tailwind    | Tags: Docker, K8s, CI/CD    |
| [Khám phá lộ trình ->]       | [Khám phá lộ trình ->]       | [Khám phá lộ trình ->]      |
+-------------------------------------------------------------------------------------------+
| Button trung tâm: Khám phá tất cả {N} lộ trình chuẩn hóa (/roadmaps)                      |
+-------------------------------------------------------------------------------------------+
```

#### 4. Phong cách Visual và Tương tác
- Card lộ trình có viền màu tương ứng với Domain (Purple cho AI, Blue cho Backend, Amber cho DevOps) dựa trên `getRoadmapKindTheme`.
- Hover card có hiệu ứng nâng nhẹ (`hover:-translate-y-1.5 hover:shadow-xl hover:shadow-blue-900/10 transition-all duration-300`).
- CTA xem tất cả lộ trình nổi bật dẫn trực tiếp đến thư viện `/roadmaps`.

---

### Section 4: Learning Experience & AI Companion (Hành trình học tập & Trợ lý AI)

#### 1. Mục đích và thông điệp chính
- **Mục đích:** Minh họa trực quan trải nghiệm học tập thực tế trên NexEdu theo 4 bước chuẩn mực, đồng thời giới thiệu tính năng độc quyền: **Trợ lý AI Learning Operator**.
- **Thông điệp:** *"Quy trình chuẩn hóa giúp bạn tự chủ năng lực công nghệ."*

#### 2. Nội dung thực tế hiển thị
- **Pipeline 4 chặng học tập:**
  - **Chặng 01 - Định hình:** Chọn lộ trình theo mục tiêu nghề nghiệp hoặc khoảng cách kỹ năng hiện tại.
  - **Chặng 02 - Nắm bắt:** Khám phá toàn cảnh cây tri thức, hiểu các điều kiện tiên quyết và các nhánh rẽ.
  - **Chặng 03 - Học sâu:** Đọc tóm lược tiếng Việt, nghiên cứu tài liệu gốc và vượt qua checkpoint củng cố.
  - **Chặng 04 - Bứt phá:** Thực hành dự án thực chiến cùng Creator và nhận chứng nhận năng lực xác thực.
- **Khối Spotlight: Trợ lý AI Learning Operator:**
  - Giới thiệu khả năng giải đáp ngữ cảnh chuyên sâu theo đúng node kiến thức người học đang xem.
  - CTA trực tiếp: *"Trải nghiệm Trợ lý AI"* dẫn tới `/my-roadmaps/operator`.

#### 3. Bố cục Wireframe
```
+-------------------------------------------------------------------------------------------+
| Heading: Hành trình học tập 4 bước chuẩn mực                                              |
|                                                                                           |
| [ 01. Định hình ] ------> [ 02. Nắm bắt ] ------> [ 03. Học sâu ] ------> [ 04. Bứt phá ] |
| Chọn mục tiêu             Khám phá cây tri thức   Đọc & Checkpoint        Creator & Chứng chỉ |
+-------------------------------------------------------------------------------------------+
| SPOTLIGHT BANNER: NEXEDU AI LEARNING OPERATOR                                             |
| +-----------------------------------------------+---------------------------------------+ |
| | H3: Trợ lý AI đồng hành theo ngữ cảnh lộ trình| [Mô phỏng hội thoại thông minh]       | |
| | P: AI hiểu sâu vị trí node trên lộ trình,     | User: Cần nắm vững gì trước Docker?   | |
| |    giải đáp bản chất kỹ thuật thay vì trả lời | AI: 3 nền tảng: Linux Process,        | |
| |    chung chung.                               |     Namespaces và Cgroups.            | |
| | [Trải nghiệm Trợ lý AI ->]                    |                                       | |
| +-----------------------------------------------+---------------------------------------+ |
+-------------------------------------------------------------------------------------------+
```

---

### Section 5: Creator Value & Transparency (Chuyên môn thực chiến & Cam kết minh bạch)

#### 1. Mục đích và thông điệp chính
- **Mục đích:** Giới thiệu hệ sinh thái Creator chất lượng cao, khẳng định cam kết minh bạch và mời gọi các chuyên gia công nghệ gia nhập đội ngũ Creator.
- **Thông điệp:** *"Học thực chiến cùng chuyên gia - Minh bạch điều kiện hỗ trợ."*

#### 2. Nội dung thực tế hiển thị
- **Danh sách khóa học Creator tiêu biểu:** Hiển thị 2-3 khóa học xuất bản thực tế từ hệ thống, minh bạch giá học phí (hoặc miễn phí), thông tin giảng viên và cam kết hỗ trợ trực tiếp.
- **Khối kêu gọi trở thành Creator:** Thẻ kêu gọi chuyên gia tham gia đóng góp tri thức với CTA dẫn tới `/creator/apply`.
- **4 Trụ cột cam kết minh bạch của NexEdu:**
  1. *100% Tri thức cốt lõi mở:* Không giấu kiến thức cơ bản sau tường phí.
  2. *Rõ ràng điều kiện hỗ trợ:* Ghi rõ khóa học có người hỗ trợ trực tiếp hay tài liệu tự học.
  3. *Đánh giá khách quan:* Đo lường tiến độ trung thực qua bài kiểm tra củng cố.
  4. *Chuẩn mực tài liệu gốc:* Đối chiếu trực tiếp với tiêu chuẩn công nghệ chính thống.

#### 3. Bố cục Wireframe
```
+-------------------------------------------------------------------------------------------+
| Heading: Học kinh nghiệm thực chiến cùng các chuyên gia uy tín                            |
|                                                                                           |
| +-------------------------+-------------------------+-----------------------------------+ |
| | KHÓA HỌC CREATOR 1      | KHÓA HỌC CREATOR 2      | TRỞ THÀNH CREATOR TRÊN NEXEDU     | |
| | Tên khóa học            | Tên khóa học            | Chia sẻ kinh nghiệm thực chiến    | |
| | Giảng viên uy tín       | Giảng viên uy tín       | và đồng hành cùng thế hệ kỹ sư mới| |
| | Cam kết hỗ trợ rõ ràng  | Cam kết hỗ trợ rõ ràng  |                                   | |
| | Học phí niêm yết        | Học phí niêm yết        | [ Đăng ký Creator ngay -> ]       | |
| | [Xem khóa học ->]       | [Xem khóa học ->]       | (/creator/apply)                  | |
| +-------------------------+-------------------------+-----------------------------------+ |
|                                                                                           |
| 4 TRỤ CỘT MINH BẠCH:                                                                      |
| [✓ 100% Tri thức mở]      [✓ Rõ ràng hỗ trợ]     [✓ Đánh giá thực chất]   [✓ Nguồn chuẩn] |
+-------------------------------------------------------------------------------------------+
```

---

### Section 6: Final Conversion Banner & Footer

#### 1. Mục đích và thông điệp chính
- **Mục đích:** Kêu gọi hành động dứt khoát trước khi người dùng kết thúc phiên cuộn trang, thúc đẩy đăng ký tài khoản hoặc bắt đầu học lộ trình ngay lập tức.
- **Thông điệp:** *"Sẵn sàng làm chủ con đường công nghệ của bạn?"*

#### 2. Nội dung thực tế hiển thị
- **Headline (H2):** *"Sẵn sàng làm chủ con đường công nghệ của bạn?"*
- **Subtext:** *"Khám phá lộ trình theo vai trò nghề nghiệp hoặc kỹ năng mục tiêu. Toàn bộ kiến thức nền tảng hoàn toàn mở và miễn phí."*
- **Primary CTA:** *"Khám phá lộ trình ngay"* dẫn tới `/roadmaps`.
- **Secondary CTA:** *"Tạo tài khoản miễn phí"* dẫn tới `/register`.
- **Micro-reassurance:** *"Không cần thẻ tín dụng · Truy cập tức thì toàn bộ cây kiến thức mở."*
- **Footer:** Kế thừa nguyên vẹn `SharedFooter` chuẩn của NexEdu.

---

## 6. Hero Animation Concept & Interaction States (Tâm điểm: Animated Living Roadmap)

### 6.1 Ý tưởng cốt lõi (Metaphor)
Hero Living Roadmap không phải là biểu tượng trang trí tĩnh, mà là **một bản đồ động mô phỏng trực quan dòng chảy tri thức**:
1. Bắt đầu từ **Mục tiêu nghề nghiệp** (Target Role Node: Backend, Frontend, DevOps, AI).
2. Tỏa ra các nhánh **Phân cấp tri thức** (Foundations -> Core Technologies -> Advanced Practice).
3. Các **xung năng lượng ánh sáng** (Light Pulses) di chuyển dọc theo đường dẫn SVG thể hiện sự tích lũy kiến thức liên tục.
4. Kết thúc tại **Cột mốc kiểm chứng năng lực** (Verified Milestone Checkpoint).

### 6.2 Kiến trúc kỹ thuật của Living Roadmap Component

- **File component đề xuất:** `apps/web-client/src/components/home/hero-living-roadmap.tsx` (Client Component tách biệt).
- **Thư viện sử dụng:** `motion/react` (Motion v14 đã cài sẵn trong repo) kết hợp SVG Path animation bản địa. Tuyệt đối không dùng thư viện 3D nặng (Three.js/WebGL) khi không cần thiết.
- **Kỹ thuật SVG:**
  - Sử dụng thẻ `<svg>` vector đáp ứng (`viewBox="0 0 560 420"`).
  - Các đường liên kết giữa các node sử dụng `<path>` với thuộc tính `pathLength`, điều khiển bằng Motion:
    ```tsx
    <motion.path
      d="M 60 70 C 180 70, 180 160, 280 160 S 380 250, 480 320"
      fill="none"
      stroke="url(#roadmap-gradient)"
      strokeWidth="2.5"
      initial={{ pathLength: 0, opacity: 0.2 }}
      animate={{ pathLength: 1, opacity: 1 }}
      transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }}
    />
    ```
  - **Hạt xung ánh sáng (Traveling Light Pulse):** Một vòng tròn SVG `<circle>` chạy dọc theo đường dẫn bằng `motion.circle` với `offset-path` hoặc animate `cx`/`cy` theo các mốc keyframe.

### 6.3 Bốn trạng thái tương tác (Interaction States)

| Trạng thái | Hành vi trực quan | Kích hoạt |
|---|---|---|
| **1. Ambient Idle (Mặc định)** | Đường SVG phát sáng nhẹ (`hsl(var(--primary)/0.4)`), node hiện tại có vòng hào quang lan tỏa (`animate-pulse-ring`). Xung ánh sáng chạy tuần hoàn theo nhịp 4 giây. | Tự động khi tải trang. |
| **2. Auto-Progression Cycle** | Tự động chuyển qua các mốc 1 -> 2 -> 3 -> 4 sau mỗi 4.0 giây. Node trước chuyển sang trạng thái đã hoàn thành (màu xanh ngọc `emerald-500` kèm icon checkmark). | Vòng lặp tự động khi người dùng chưa tương tác. |
| **3. User Hover / Touch Focus** | **Lập tức dừng tự động chạy.** Node được hover phóng to nhẹ (`scale(1.08)`), đường dẫn nối tới node đó sáng bừng (`stroke-primary stroke-[3px]`). Hộp thông tin chi tiết (tooltip card) trượt êm ái hiển thị các chủ đề trọng tâm. | Khi chuột rê vào hoặc chạm trên thiết bị cảm ứng. |
| **4. Track Switching (Chuyển vai trò)** | Khi người dùng chọn tab vai trò khác (Backend -> Frontend -> DevOps -> AI), toàn bộ sơ đồ đổi hình thái mềm mại thông qua Motion `layoutId` và cross-fade 250ms, không bị giật layout. | Khi nhấp chọn tab trên thanh Switcher. |

### 6.4 Bản thiết kế trực quan của Living Roadmap (ASCII Blueprint)

```
+-----------------------------------------------------------------------------------+
| BỘ CHUYỂN ĐỔI VAI TRÒ:  [● Backend]   [○ Frontend]   [○ DevOps]   [○ AI Engineer] |
+-----------------------------------------------------------------------------------+
| LIVING ROADMAP INTERACTIVE CANVAS (SVG Vector)                                    |
|                                                                                   |
|  [TARGET NODE]                                                                    |
|  ( 01. Mục tiêu )                                                                 |
|         \                                                                         |
|          \  === [Xung ánh sáng chạy dọc path] ===>                                |
|           \                                                                       |
|            +----> ( 02. Kiến thức Cốt lõi )                                       |
|            |      [ HTTP/2 · Git CLI · Linux Shell ]                              |
|            |            \                                                         |
|            |             \  === [Nhánh rẽ công nghệ] ===>                         |
|            |              \                                                       |
|            +-------------> ( 03. Chuyên môn Trọng tâm )                           |
|                            [ Java · Spring Boot · PostgreSQL ]                    |
|                                  \                                                |
|                                   \                                               |
|                                    +----> ( 04. Đạt chuẩn Năng lực )              |
|                                           [ Docker · Checkpoint Quiz ✓ ]          |
|                                                                                   |
| Card chi tiết mốc active:                                                         |
| +-------------------------------------------------------------------------------+ |
| | Mốc 03: Chuyên môn Trọng tâm (Recommended)                                    | |
| | Xây dựng REST API chuẩn doanh nghiệp, tối ưu Transaction và bảo mật cơ sở DL. | |
| +-------------------------------------------------------------------------------+ |
+-----------------------------------------------------------------------------------+
```

### 6.5 Tuân thủ Motion Reduction & Hiệu năng
- Khi hệ thống người dùng bật `prefers-reduced-motion: reduce`:
  - Toàn bộ animation đường vẽ SVG và xung ánh sáng tự động vô hiệu hóa.
  - Component chuyển sang trạng thái tĩnh (Static Accessible Node Diagram) hiển thị đầy đủ 4 mốc và liên kết trực tiếp.
  - Không chạy `setInterval` chạy nền gây tốn tài nguyên CPU.
- Giữ vững chỉ số **CLS = 0** bằng cách cố định khung tỷ lệ `aspect-[16/11]` hoặc `min-h-[380px]` cho vùng SVG.

---

## 7. Visual Design System & Responsive Strategy (Hệ thống thị giác & Responsive)

### 7.1 Bảng mã màu Semantic và Quy chuẩn Mặt kính Light-Blue Glass

Hệ thống kế thừa trung thực các biến CSS từ `apps/web-client/src/app/globals.css`:

| Token Semantic | Giá trị HSL / CSS | Ứng dụng trên trang Home |
|---|---|---|
| `--primary` | `221 83% 53%` (#2563eb) | Nút hành động chính, node active, đường liên kết phát sáng, điểm nhấn văn bản. |
| `--foreground` | `0 0% 10%` (#1a1a1a) | Tiêu đề chính, văn bản có độ tương phản cao, nhãn quan trọng. |
| `--muted-foreground` | `215 16% 47%` (#6b7280) | Văn bản mô tả phụ, chỉ số phụ, nhãn trạng thái chưa kích hoạt. |
| `--success` / Emerald | `152 76% 36%` (#15803d) | Trạng thái node đã hoàn thành, huy hiệu "Miễn phí", cam kết minh bạch. |
| `--accent` / Sky | `220 32% 92%` (#e2e8f0) | Nền phụ, thẻ tag công nghệ, viền phân cách mờ. |

#### 3 Cấp độ Mặt kính (Glass Surfaces Hierarchy)
Trang Home khắc phục tình trạng "mọi khối đều là một loại card" bằng cách phân định 3 cấp độ mặt kính rõ rệt:
1. **Glass Level 1 (Nền trang tổng thể):** Kế thừa `body` background với các dải gradient radial xanh dịu (`#b8d4f8` đến `#e8f2ff`).
2. **Glass Level 2 (Vùng chứa Section chính):** Bề mặt kính sáng có độ trong suốt vừa phải (`bg-white/60 backdrop-blur-xl border border-white/80 shadow-lg shadow-blue-950/5`).
3. **Glass Level 3 (Khối tương tác nổi bật - Hero & Spotlight):** Bề mặt kính nổi đa tầng có viền phản quang (`bg-white/85 backdrop-blur-2xl border border-white shadow-2xl shadow-blue-900/10 inset-shadow-white`).

### 7.2 Thang bậc Typography (Typography Hierarchy)

Tuân thủ nghiêm ngặt quy định không sử dụng font Serif mặc định, áp dụng font Sans hiện đại (`--font-sans` kế thừa Segoe UI / Noto Sans / Arial):

| Cấp bậc | Lớp Tailwind / CSS | Thông số | Vị trí áp dụng |
|---|---|---|---|
| **Display / Hero H1** | `text-3xl sm:text-4xl lg:text-5xl font-black` | 36px - 48px, leading-[1.15], tracking-tight | Tiêu đề chính Hero Section |
| **Section Heading (H2)** | `text-2xl sm:text-3xl font-black` | 24px - 30px, leading-tight, tracking-tight | Tiêu đề của từng Section |
| **Card Heading (H3)** | `text-lg sm:text-xl font-bold` | 18px - 20px, leading-snug | Tiêu đề Bento Card, Roadmap Card, Course Card |
| **Body Large** | `text-base md:text-lg text-muted-foreground` | 16px - 18px, leading-relaxed, max-w-[65ch] | Đoạn mô tả dưới tiêu đề Hero và Section |
| **Body Regular** | `text-sm text-muted-foreground` | 14px, leading-normal | Mô tả chi tiết trong card, thẻ thông tin |
| **Caption / Badge** | `text-xs font-semibold` | 12px, tracking-wide | Nhãn danh mục, số lượng bài, tag công nghệ |

### 7.3 Chiến lược Responsive và Chống vỡ Layout (Responsive Guardrails)

| Viewport | Điểm ngắt (Breakpoint) | Điều chỉnh bố cục trang Home |
|---|---|---|
| **Desktop lớn** | `>= 1280px (xl)` | Hero split 52/48; Bento Grid 3 cột; Roadmap showcase 3 cột cân đối; max-w-7xl căn giữa. |
| **Desktop chuẩn** | `1024px - 1279px (lg)` | Hero split 50/50; Bento Grid 2 hàng; padding ngang 32px (`px-8`). |
| **Tablet** | `768px - 1023px (md)` | Hero chuyển sang dạng xếp tầng (stacked): Headline và CTA phía trên, Living Roadmap thu gọn phía dưới; Bento chuyển sang 2 cột; Roadmap grid 2 cột. |
| **Mobile** | `< 768px (sm)` | Toàn bộ lưới chuyển thành 1 cột đơn (`grid-cols-1`); nút CTA mở rộng 100% chiều ngang (`w-full`); Hero Canvas chuyển sang sơ đồ tuyến tính dọc rút gọn; padding ngang 16px (`px-4`). |

#### Các quy tắc an toàn hiển thị (Anti-Breakage Rules)
1. **Khống chế Padding đỉnh Hero:** Tối đa `pt-20` hoặc `pt-24` trên desktop để tránh đẩy nội dung xuống dưới fold.
2. **Không cố định `h-screen`:** Luôn dùng `min-h-[100dvh]` hoặc để nội dung co giãn tự nhiên, ngăn hiện tượng nhảy layout khi thanh địa chỉ di động (Safari/Chrome) ẩn/hiện.
3. **Chống tràn văn bản trên nút (CTA Wrap Ban):** Mọi nhãn nút bấm phải nằm trọn vẹn trên 1 dòng ở mọi độ phân giải.

---

## 8. Content / CTA / Route Mapping (Ma trận điều hướng và dữ liệu thực tế)

Toàn bộ liên kết và chức năng trên trang Home được đối chiếu 100% với các route đang hoạt động trong hệ sinh thái NexEdu:

| Vị trí Section | Nhãn hiển thị (Copy) | Route đích (HREF) | Mục đích điều hướng | Quyền truy cập |
|---|---|---|---|---|
| Header Navbar | "Lộ trình" | `/roadmaps` | Mở danh mục toàn bộ lộ trình chuẩn hóa | Công khai (Public) |
| Header Navbar | "Nội dung Creator" | `/courses` | Mở danh mục khóa học Creator | Công khai (Public) |
| Header Navbar | "Trợ lý AI" | `/my-roadmaps/operator` | Mở trang tương tác Trợ lý AI Learning Operator | Công khai / Learner |
| Header Navbar | "Đăng nhập" | `/login` | Đăng nhập tài khoản hệ thống | Khách vãng lai |
| Header Navbar | "Đăng ký" | `/register` | Mở trang đăng ký tài khoản mới | Khách vãng lai |
| Hero Section | "Khám phá lộ trình" (Primary) | `/roadmaps` | Hành động chuyển đổi chính của trang chủ | Công khai (Public) |
| Hero Section | "Xem nội dung Creator" (Secondary) | `/courses` | Dẫn người học đến các khóa học chuyên sâu | Công khai (Public) |
| Living Roadmap | "Khám phá lộ trình Backend" | `/roadmaps/backend` | Mở trực tiếp lộ trình Backend tương ứng | Công khai (Public) |
| Living Roadmap | "Khám phá lộ trình Frontend" | `/roadmaps/frontend` | Mở trực tiếp lộ trình Frontend tương ứng | Công khai (Public) |
| Living Roadmap | "Khám phá lộ trình DevOps" | `/roadmaps/devops` | Mở trực tiếp lộ trình DevOps tương ứng | Công khai (Public) |
| Living Roadmap | "Khám phá lộ trình AI / ML" | `/roadmaps/ai-ml-engineer` | Mở trực tiếp lộ trình AI tương ứng | Công khai (Public) |
| Section Roadmaps | "Xem tất cả {N} lộ trình" | `/roadmaps` | Mở toàn bộ danh mục lộ trình chuẩn hóa | Công khai (Public) |
| Section Roadmaps | "Xem chi tiết" (trên từng card) | `/roadmaps/[slug]` | Mở trình đọc sơ đồ lộ trình chi tiết | Công khai (Public) |
| Section Experience | "Trải nghiệm Trợ lý AI" | `/my-roadmaps/operator` | Dẫn tới không gian hội thoại AI Operator | Công khai / Learner |
| Section Creator | "Xem khóa học" (trên card) | `/courses/[slug]` | Mở trang chi tiết nội dung và cam kết | Công khai (Public) |
| Section Creator | "Đăng ký trở thành Creator" | `/creator/apply` | Dẫn tới form nộp hồ sơ ứng tuyển Creator | Công khai / Learner |
| Final CTA Banner | "Khám phá lộ trình ngay" | `/roadmaps` | Kêu gọi hành động cuối trang | Công khai (Public) |
| Final CTA Banner | "Tạo tài khoản miễn phí" | `/register` | Đăng ký tài khoản miễn phí mới | Khách vãng lai |
| Footer | "Điều khoản sử dụng" | `/terms` | Xem điều khoản pháp lý | Công khai (Public) |
| Footer | "Chính sách bảo mật" | `/privacy` | Xem cam kết bảo vệ dữ liệu | Công khai (Public) |

---

## 9. Implementation Scope, Priorities & Acceptance Criteria (Kế hoạch triển khai & Tiêu chí nghiệm thu)

### 9.1 Lộ trình 4 giai đoạn triển khai (Phased Rollout)

```
Giai đoạn 1: Hero Section & Living Animated Roadmap (P0 - Trọng tâm thẩm mỹ)
  ├── Xây dựng component Hero mới với bố cục cân đối 52/48
  ├── Triển khai HeroLivingRoadmap bằng Motion + SVG Path Animation
  ├── Rút gọn Copy H1, Subtext (<= 20 từ) và Dual CTA chuẩn xác
  └── Kiểm chứng responsive trên desktop, tablet và mobile (375px/390px)

Giai đoạn 2: Tái cấu trúc Bento Grid & Phân tách Dashboard (P1 - Cấu trúc sản phẩm)
  ├── Xây dựng Bento Grid 3 khối bất đối xứng (Cấu trúc 3 tầng, Bản chất, Checkpoint)
  ├── Tách biệt hoàn toàn RoadmapContinue ra khỏi Home công khai
  └── Tích hợp widget mô phỏng trắc nghiệm mini có tương tác thực tế

Giai đoạn 3: Roadmap Discovery & Trợ lý AI Spotlight (P1 - Trải nghiệm học tập)
  ├── Thiết kế bộ lọc tab danh mục lộ trình tiêu biểu (Role vs Skill)
  ├── Tích hợp Tech Icons chuẩn hóa theo đúng domain của lộ trình
  └── Xây dựng khối giới thiệu Trợ lý AI Learning Operator (/my-roadmaps/operator)

Giai đoạn 4: Creator Showcase, Cam kết minh bạch & Final CTA (P2 - Chuyển đổi & Pháp lý)
  ├── Chuẩn hóa card khóa học Creator kèm hiển thị cam kết hỗ trợ minh bạch
  ├── Khối kêu gọi gia nhập Creator (/creator/apply)
  ├── Tối ưu Final CTA Banner và hoàn thiện Accessibility / Performance Audit
  └── Bàn giao PO duyệt và nghiệm thu thực tế qua Playwright
```

### 9.2 Tiêu chí nghiệm thu kỹ thuật (Technical Acceptance Criteria)

1. **Hiển thị & Thẩm mỹ:**
   - [ ] Giao diện thể hiện rõ phong cách Light-Blue Glass cao cấp, có chiều sâu thị giác và phân tầng mặt kính rõ ràng.
   - [ ] Tuyệt đối không lặp lại hiện tượng "mọi khối đều là một loại card viền trắng". Bố cục có nhịp điệu phong phú.
   - [ ] Headline Hero tối đa 2 dòng trên desktop; Subtext không quá 20 từ; Hero nằm trọn trong viewport khởi đầu.
   - [ ] Không có nút CTA nào bị xuống dòng chữ (wrap label) ở độ phân giải máy tính.
2. **Chức năng & Tương tác:**
   - [ ] Living Animated Roadmap chuyển động mượt mà, tự động chạy tuần hoàn và lập tức dừng khi rê chuột/chạm.
   - [ ] Chuyển tab vai trò (Backend, Frontend, DevOps, AI) mượt mà không giật nháy layout.
   - [ ] 100% các nút CTA và liên kết điều hướng trỏ chính xác đến các route đang tồn tại trong hệ thống.
3. **Khả năng tiếp cận (Accessibility) & Hiệu năng:**
   - [ ] Độ tương phản văn bản đạt chuẩn WCAG AA tối thiểu 4.5:1 đối với văn bản thường và 3:1 đối với tiêu đề lớn.
   - [ ] Tôn trọng tùy chọn giảm chuyển động: khi `prefers-reduced-motion` bật, animation tự động tắt và chuyển sang sơ đồ tĩnh hoàn chỉnh.
   - [ ] Chỉ số Cumulative Layout Shift (CLS) < 0.05 khi tải trang.
   - [ ] Giữ nguyên test suite web-client hiện có (456/456 tests PASS), bổ sung test E2E cho Hero và các luồng điều hướng mới.

---

## 10. Những quyết định cần PO phê duyệt (Decisions for PO Sign-off)

Trước khi bắt tay vào triển khai source code, xin trình PO xem xét và chốt 4 quyết định mang tính định hướng sản phẩm dưới đây:

### Quyết định 1: Di chuyển `RoadmapContinue` ra khỏi Landing Page công khai
- **Hiện trạng:** Component `<RoadmapContinue />` đang nằm trực tiếp dưới Hero trên trang `/`. Khi người dùng đã đăng nhập, nó hiển thị 2 card lộ trình đang học dở. Khi là khách vãng lai, nó trống rỗng.
- **Đề xuất của Agent:** **Di chuyển hoàn toàn khối này về `/dashboard` và `/my-roadmaps`.** Trang Home giữ nguyên vai trò Landing Page giới thiệu sản phẩm thuần túy. Nếu người dùng đã đăng nhập vào Home, thanh `SharedNavbar` đã có sẵn liên kết nổi bật "Tổng quan học tập" để quay lại việc học.
- **Tác động:** Giúp trang chủ đồng nhất 100% về mặt thẩm mỹ cho cả khách mới và người dùng cũ, không làm phân mảnh trải nghiệm cuộn trang.

### Quyết định 2: Phương thức thể hiện Living Roadmap tại Hero
- **Lựa chọn A (Đề xuất):** Sử dụng **SVG Path Animation kết hợp Motion** (vector 2D phẳng hiện đại, siêu nhẹ, tải tức thì, tương thích hoàn hảo mọi thiết bị di động, không tốn GPU).
- **Lựa chọn B:** Sử dụng Canvas 3D (Three.js / WebGL) mô phỏng quả cầu tri thức hoặc cây 3D xoay vòng.
- **Khuyến nghị:** Chọn **Lựa chọn A**. Lựa chọn B gây nặng tải trang, làm chậm tốc độ LCP và không phù hợp với triết lý thiết kế phẳng, thanh thoát của NexEdu.

### Quyết định 3: Tỷ lệ phân bổ nội dung Lộ trình mở vs Khóa học Creator
- **Đề xuất:** Duy trì tỷ lệ **70% trọng tâm cho Lộ trình chuẩn hóa mở** (Core Roadmap) và **30% cho Khóa học chuyên sâu từ Creator**.
- **Lý do:** Điểm khác biệt lớn nhất giúp NexEdu vượt trội so với các sàn khóa học thông thường chính là **Hệ thống Lộ trình chuẩn hóa có cấu trúc**. Khóa học Creator đóng vai trò là tầng mở rộng chuyên sâu (Advanced / Optional).

### Quyết định 4: Điểm truy cập tính năng Trợ lý AI trên trang chủ
- **Đề xuất:** Đặt một khối Spotlight sang trọng ở Section 4 giới thiệu **NexEdu AI Learning Operator** với liên kết trực tiếp tới `/my-roadmaps/operator`.
- **Lý do:** Tính năng AI là một năng lực quan trọng đã được hiện thực hóa trong sản phẩm, việc đưa vào Landing Page sẽ gia tăng mạnh mẽ tính thuyết phục về mặt công nghệ hiện đại của NexEdu.

---

> **Kết luận bàn giao:**  
> Kế hoạch Redesign trang Home đã hoàn tất toàn bộ 10 hạng mục phân tích, định hướng và đặc tả wireframe. Tài liệu được lưu trữ tại `docs/superpowers/plans/2026-10-27-landing-page-redesign-master-plan.md`.  
> Theo đúng chỉ đạo của PO: **CHƯA THỰC HIỆN CODE HOẶC SỬA ĐỔI SOURCE CODE.** Dừng tại đây và chờ phê duyệt từ PO để bước vào giai đoạn thiết kế và hiện thực hóa.
