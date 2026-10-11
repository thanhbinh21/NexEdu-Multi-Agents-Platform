> **SUPERSEDED FOR PRODUCT DIRECTION — 2026-10-10, final consolidation.**
> Đọc [Final Product Direction & Master Plan](MASTER-PRODUCT-PLAN.md), authority duy nhất cho direction, model, coverage, phases và next work package. Phần dưới giữ nguyên như bản roadmap lịch sử; các nhãn active/authority/phase ở đó không còn điều khiển phát triển tương lai. Technical evidence được dẫn vẫn giữ phạm vi và giới hạn ban đầu.

# NexEdu — Master Product Roadmap (historical)

Ngày lập: **2026-09-29**. Cập nhật mới nhất: **2026-10-10 — Roadmap-Centric Direction Reconciled**.  
Trạng thái:
- **Historical Milestones (M1–M5):** CLOSED trong accepted development scope.
- **Historical M6 Optimization:** Scoped technical fixes/invariants DONE (M6-1–5), preserved as technical evidence; 4-tier model & catalog paths **SUPERSEDED FOR PRODUCT DIRECTION**.
- **Active Forward Progression:** **Roadmap-Centric Product Roadmap (Phases 1–8)** chính thức mở và có hiệu lực.
- **Product Authority duy nhất:** [`docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md`](../product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md).
- **Master Plan triển khai chi tiết:** [`tasks/audits/roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md`](../../tasks/audits/roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md).
- **Foundation hiện tại:** **TECHNICAL PASS — READY FOR PO UAT**, theo [Roadmap-centric technical acceptance](../../tasks/audits/roadmap-centric/TECHNICAL-ACCEPTANCE.md): 20 roadmaps, 34 Items dùng chung, canonical tiếng Việt, publication revision 7. Đây là phạm vi foundation và UI chứng minh flow; không closure toàn bộ phases, visual viewer, My Roadmap hoặc Creator contribution workflow.

---

## 1. Định hướng chiến lược mới (Roadmap-Centric Product Direction)

Theo quyết định của Product Owner ngày **2026-10-10**:
NexEdu chuyển dịch toàn diện sang mô hình **Nền tảng học công nghệ lấy lộ trình làm trung tâm (Roadmap-Centric Tech Learning Platform)**.

Trải nghiệm học tập cốt lõi được định hình lại:
```
Explore/Catalog → Role-based / Skill-based Roadmap → Roadmap Items → Core Content (Free) → Free Resources → Premium Creator Resources → Flexible Personal Roadmap (My Roadmap) → Progress Tracking & Return
```

### Các nguyên tắc cốt lõi:
1. **Roadmap là đơn vị cấu trúc cấp 1:** Phân thành 2 loại `ROLE_BASED` (định hướng nghề nghiệp: Backend, Frontend, Full Stack, DevOps, QA, Data Engineer, AI/ML) và `SKILL_BASED` (chuyên sâu công nghệ: Java, Python, JavaScript, TypeScript, SQL, Git/GitHub, Linux, Networking, React, Node.js, Spring Boot, Docker, Kubernetes).
2. **Roadmap Item là đơn vị tri thức chuẩn dùng chung (Canonical & Reusable):** Mỗi Item có định danh ổn định, nội dung cô đọng (Scope, Core Ideas, Examples, Self-review Questions) được biên soạn chuẩn tiếng Việt, có thể xuất hiện trong nhiều Roadmap với các vị trí/nhóm hiển thị khác nhau.
3. **Mô hình tài nguyên 3 tầng minh bạch:**
   - **Core Content (100% Free):** Thuộc sở hữu của platform, đảm bảo người học luôn nắm được cốt lõi miễn phí.
   - **Free Resources (100% Free):** Tuyển chọn liên kết mở chất lượng cao (official docs, blogs, videos).
   - **Premium Creator Resources (Có phí):** Video bài giảng chuyên sâu, hướng dẫn dự án, code mẫu có phí từ Creator uy tín, gắn vào exact canonical items; không can thiệp core content, không tự cấp chứng chỉ.
4. **Flexible Personal Roadmap (My Roadmap):** Người học tạo bản sao lộ trình cá nhân, tự do thêm/bớt chủ đề, kéo thả sắp xếp lại thứ tự và theo dõi tiến độ (`NOT_STARTED` | `IN_PROGRESS` | `DONE` | `SKIP`).
5. **Đơn giản hoá sản phẩm:** Bãi bỏ mô hình 4 tầng cứng nhắc `Role → Skill → Module → Unit` và các cấu trúc GoalPack/Course catalog rườm rà.
6. **AI/Agent xuất hiện ở các phase sau:** Không đưa AI/Agent vào critical path ban đầu. Core roadmap và content phải vững trước.

---

## 2. Active Roadmap-Centric Progression (Phases 1–8)

Tiến trình phát triển mới thay thế hoàn toàn chuỗi milestone M6–M9 cũ. Tiến trình gồm 8 giai đoạn tuần tự, có dependency và exit gate rõ ràng:

```
[Phase 1: Roadmap Data & Domain Foundation]
                 │
                 ▼
[Phase 2: Core Roadmap Experience (Viewer & Drawer)]
                 │
                 ▼
[Phase 3: Flexible Personal Roadmap (My Roadmap)]
                 │
                 ▼
[Phase 4: Creator Premium Resources]
                 │
                 ▼
[Phase 5: Product Simplification & Navigation Consolidation]
                 │
                 ▼
[Phase 6: UI/UX Polish & Responsive Optimization]
                 │
                 ▼
[Phase 7: AI Learning Help (Contextual Assistant)]
                 │
                 ▼
[Phase 8: Personal Roadmap Agent]
```

### Bảng chi tiết 8 giai đoạn triển khai

| Giai đoạn | Tên giai đoạn | Mục tiêu cốt lõi | Kết quả chính | Trạng thái |
|---|---|---|---|---|
| **Phase 1** | **Roadmap/Data Foundation** | Xây dựng Course Service schema & target catalog cho Roadmap, Items, Placements, Groups, Relations và Resources. | Schema additive, corpus 34 Items theo 40 outcome families nghiên cứu, 7 Role/13 Skill roadmaps, Admin API/UI và snapshot publication bất biến. | **FOUNDATION TECHNICAL PASS / PO UAT PENDING** — [evidence](../../tasks/audits/roadmap-centric/TECHNICAL-ACCEPTANCE.md); không tự closure phase |
| **Phase 2** | **Core Roadmap Experience** | Trải nghiệm khám phá và hiển thị Roadmap trực quan trên Web Client. | Trang Explore/Catalog, Roadmap Viewer (visual graph & sections), Item Drawer (Core Content + Free Resources + link Creator). | **PLANNED** |
| **Phase 3** | **Flexible My Roadmap** | Cá nhân hoá lộ trình và theo dõi tiến độ người học trên Learning Service. | Clone roadmap, Custom roadmap composer (thêm/bớt/sắp xếp Item), Progress tracking (`Not Started`/`Learning`/`Done`/`Skip`), cursor/resume. | **PLANNED** |
| **Phase 4** | **Creator Resources** | Tích hợp tài nguyên chuyên sâu có phí từ Creator vào từng Roadmap Item. | Creator đề xuất gắn video/project/resource vào Item, Admin duyệt, Learner xem preview và mở khoá an toàn qua Payment/Entitlement. | **PLANNED** |
| **Phase 5** | **Product Simplification** | Tinh giản toàn bộ hệ thống, dọn dẹp các luồng và route cũ thừa thãi. | Hợp nhất navigation/shell, chuyển hướng các route legacy cũ, làm gọn Home/Search, thống nhất danh tính Learner-Creator. | **PLANNED** |
| **Phase 6** | **UI/UX Polish & Mobile** | Tối ưu hoá toàn diện giao diện, trải nghiệm người dùng và responsive. | Hoàn thiện layout mobile 390px, visual graph mượt mà, theme tokens nhất quán, micro-interactions và accessibility. | **PLANNED** |
| **Phase 7** | **AI Learning Help** | Trợ lý học tập thông minh giải thích ngữ cảnh theo từng Roadmap Item. | Contextual Item Q&A, hint ôn tập, giải thích code ví dụ có căn cứ (grounded), manual fallback khi lỗi/tắt AI. | **DEFERRED TO PHASE 7** |
| **Phase 8** | **Personal Roadmap Agent** | Agent chẩn đoán mục tiêu và đồng hành học tập cá nhân hoá. | Phân tích nhu cầu/năng lực, tự động thiết lập và điều chỉnh My Roadmap thích ứng; giữ quyền tự quyết của người học. | **DEFERRED TO PHASE 8** |

---

## 3. Historical Milestones & Evidence Baseline (M1–M6)

Các mốc M1–M6 trước đây phản ánh quá trình nghiên cứu, xây dựng và củng cố kỹ thuật của NexEdu. Toàn bộ bằng chứng kỹ thuật, biên bản nghiệm thu và migration đã đạt được bảo toàn nguyên vẹn làm **HISTORICAL EVIDENCE**, không bị xoá hay viết lại:

| Mốc lịch sử | Thời điểm đóng | Trạng thái & Giá trị kế thừa |
|---|---|---|
| **M1** | 2026-09-29 | **CLOSED.** Xác lập cam kết sản phẩm, trách nhiệm platform đối với tri thức, Creator là user trước khi là contributor, phân tách free/paid. |
| **M2** | 2026-10-01 | **CLOSED.** Nghiệm thu kỹ thuật phạm vi tri thức O1–O4 v6 supported-live đầu tiên độc lập với Course thương mại. |
| **M3** | 2026-10-02 | **CLOSED.** Nghiệm thu kỹ thuật vòng lặp học tập liên tục, lưu vết lịch sử học tập bất biến, cơ chế cùng ID. |
| **M4** | 2026-10-04 | **CLOSED (selected development scope).** Nghiệm thu đóng Creator ecosystem trong phạm vi hữu hạn; payout OFF; human validation pending. |
| **M5** | 2026-10-06 | **CLOSED (bounded development disposition).** S2 rewrite SAFE-OFF, S3 deterministic search ON, S5 SAFE-OFF; production primary/fallback null. |
| **M6 (Historical)** | 2026-10-09 | **SUPERSEDED FOR PRODUCT DIRECTION; TECHNICAL FIXES RETAINED.** Đã hoàn thành 5 plan kỹ thuật (M6-1–5): bảo vệ session, phân quyền, ngăn xoá nhầm dữ liệu xuất bản, CAS optimistic concurrency. Mô hình 4 tầng cũ không còn là target architecture. |
| **M7–M9 (Old)** | — | **CANCELLED / REMAPPED.** Không còn mô hình Agent rời rạc M7–M9 cũ. Năng lực AI được tái cấu trúc thành Phase 7 (AI Help) và Phase 8 (Personal Agent) bám sát giá trị Roadmap. |

---

## 4. Ràng buộc kỹ thuật & Tính tương thích ADR (ADR Compatibility)

Tiến trình Roadmap-Centric kế thừa và tuân thủ tuyệt đối các ràng buộc kiến trúc cốt lõi (Still Valid Technical Constraints):

1. **Ranh giới Microservices & Database Ownership (ADR-001, ADR-002):**
   - Course Service sở hữu canonical Roadmap catalog, Items, Placements, Groups, Relations và duyệt tài nguyên Creator.
   - Learning Service sở hữu Personal Roadmaps của người học, tiến độ tự học (`RoadmapItemProgress`) và con trỏ học tập (`cursor`).
   - Không service nào được đọc trực tiếp database của service khác. Trao đổi qua Kong hoặc internal communication với token xác thực.
2. **Event-driven & Giao dịch bất biến (ADR-003, ADR-004, ADR-011):**
   - Sự kiện quan trọng dùng Transactional Outbox, Idempotent Consumer, Dead-Letter Queue.
   - Thanh toán/đơn hàng sử dụng ledger bất biến. Development runtime giữ payout OFF.
3. **Cơ chế Snapshot Xuất bản Bất biến (ADR-006):**
   - Toàn bộ danh mục Roadmap chuẩn được xuất bản theo từng revision snapshot bất biến (`RoadmapCatalogPublication`).
   - Việc sửa đổi catalog tạo ra revision mới; tuyệt đối không sửa đè (mutate) các publication cũ hay làm hỏng lộ trình cá nhân của người học đã ghim revision trước đó (ADR-007).
4. **Tách rời Đánh giá năng lực khỏi Nội dung (ADR-008, ADR-015):**
   - Tiến độ trên Roadmap là tự đánh dấu (`self-reported progress`), tách bạch hoàn toàn khỏi hệ thống chấm thi/mastery chính thức.
   - Đọc một bài học hoặc tự tick `DONE` không tự động tạo ra bằng chứng năng lực (mastery).
5. **Bảo vệ tài nguyên & Streaming (ADR-009):**
   - Tài nguyên trả phí của Creator chỉ phân phối qua Cloudinary signed delivery URL sau khi xác thực quyền sở hữu hợp lệ.
6. **Nguyên tắc an toàn AI (ADR-010, ADR-018):**
   - AI không sở hữu quyền xuất bản tri thức, không tự chấm điểm hay cấp chứng chỉ. Giữ manual fallback trong mọi trường hợp.

---

## 5. Tiêu chuẩn thành công & Gate kiểm soát

- **Đo lường bằng giá trị người học:** Người học nhìn thấy lộ trình rõ ràng, hiểu được bản chất kỹ thuật qua Core Content miễn phí, chọn được tài nguyên tốt và theo dõi được tiến độ của bản thân.
- **Không chạy theo số lượng:** Không đặt quota phải có hàng ngàn nodes hay hàng trăm khoá học. Bắt đầu với 7 Role Roadmaps và 13 Skill Roadmaps chuẩn, ~40 Item families chất lượng cao.
- **Technical Acceptance vs Human Validation:**
  - Technical Acceptance: Test suites tự động, API integration qua Kong, Neon DB migration, Playwright browser journeys.
  - Human Validation: Hiệu quả học tập thực tế và sự hài lòng của người học được ghi nhận riêng biệt là `HUMAN VALIDATION PENDING` cho đến khi có kiểm chứng thực tế có ủy quyền.
