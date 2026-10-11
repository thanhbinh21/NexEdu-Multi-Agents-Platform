> **SUPERSEDED AUTHORITY REGISTER — 2026-10-10, final consolidation.**
> Chỉ [Final Product Direction & Master Plan](../../docs/roadmap/MASTER-PRODUCT-PLAN.md) là active product authority. Bảng dưới giữ như inventory lịch sử; các nhãn “ACTIVE AUTHORITY” cho direction/roadmap/plan/target/research/reconciliation cũ không còn hiệu lực. ADR-016 tiếp tục bảo vệ ranh giới evaluation/human claims. Authority map và next phase hiện hành nằm trong Master Plan.

# NexEdu — Documentation Reconciliation & Authority Register (historical)

Ngày lập: **2026-10-10**  
Authority: **PO Direction 2026-10-10 — Roadmap-Centric Product Direction Reset**  
Mục đích: Rà soát, kiểm kê và phân loại toàn bộ tài liệu product, audit, architecture, ADR và research của NexEdu. Chấm dứt tình trạng phân mảnh tài liệu và nhiều văn bản cùng tự nhận là "product authority".

---

## 1. Nguyên tắc phân loại & Authority duy nhất

### 1.1 Authority duy nhất cho Product Direction
- **ACTIVE PRODUCT AUTHORITY DUY NHẤT:** [`docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md`](../../docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md).
- **MASTER PRODUCT ROADMAP ĐÃ ĐƯỢC ĐIỀU CHỈNH:** [`docs/roadmap/MASTER-PRODUCT-ROADMAP.md`](../../docs/roadmap/MASTER-PRODUCT-ROADMAP.md) phản ánh tiến trình 8 giai đoạn của Roadmap-Centric Direction.
- **TẤT CẢ các Agent, subagent và contributor từ thời điểm này BẮT BUỘC** lấy `ROADMAP-CENTRIC-PRODUCT-DIRECTION.md` làm căn cứ chuẩn cao nhất cho product vision, user journey, domain model và tính năng.
- Không một tài liệu cũ nào (bao gồm Knowledge Foundation Blueprint, Five Lanes Plan, Pre-M6 Plan hay M6 Register) được tự nhận là target product architecture.

### 1.2 Hệ thống 5 nhãn phân loại (Classification Tags)

| Nhãn | Ý nghĩa | Hành động quy định |
|---|---|---|
| **ACTIVE AUTHORITY** | Tài liệu quy định chuẩn hiện hành về product direction, master plan hoặc target model. | Làm căn cứ bắt buộc cho thiết kế và triển khai mới. |
| **STILL VALID TECHNICAL CONSTRAINT** | Quyết định kỹ thuật / kiến trúc (ADR, boundary, security, Kong, Kafka, Neon, Service Ownership) vẫn có hiệu lực bắt buộc. | Tuân thủ nghiêm ngặt; không sửa đổi hoặc vi phạm contract. |
| **SUPERSEDED FOR PRODUCT DIRECTION** | Kế hoạch, blueprint, audit cũ có mục tiêu sản phẩm đã bị PO direction mới thay thế (ví dụ: mô hình 4 tầng cứng, GoalPack catalog, five lanes cũ). | Gắn banner cảnh báo; KHÔNG dùng làm target architecture mới. |
| **HISTORICAL EVIDENCE** | Bằng chứng kiểm thử kỹ thuật, acceptance test, log, benchmark, checkpoint lịch sử của các giai đoạn đã hoàn thành. | Giữ nguyên vẹn để bảo toàn evidence; KHÔNG xoá destructive; KHÔNG nâng synthetic test thành human PASS. |
| **ARCHIVE CANDIDATE** | Tài liệu nháp, báo cáo trung gian, fixture tạm thời không còn giá trị tham chiếu thường xuyên. | Tách khỏi active planning index; lưu trữ thụ động. |

---

## 2. Bảng phân loại chi tiết toàn bộ tài liệu

### 2.1 Nhóm `docs/roadmap/` và `docs/product/`

| Đường dẫn | Phân loại | Ghi chú & Ranh giới |
|---|---|---|
| `docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md` | **ACTIVE AUTHORITY** | **Entry point duy nhất** cho toàn bộ product direction mới của NexEdu. |
| `docs/roadmap/MASTER-PRODUCT-ROADMAP.md` | **ACTIVE AUTHORITY** | Master Roadmap đã được reconcile theo 8 phases mới: Roadmap Foundation → Core Viewer → My Roadmap → Creator Resources → Simplification → UI/UX → AI Help → Personal Agent. |

### 2.2 Nhóm `docs/decisions/` (Architecture Decision Records - ADRs)

*Lưu ý: Không thực hiện destructive delete bất kỳ ADR nào. Tất cả đều là quyết định kiến trúc hoặc ràng buộc kỹ thuật có giá trị lịch sử và bảo vệ invariant.*

| Đường dẫn | Phân loại | Ghi chú & Ranh giới kỹ thuật |
|---|---|---|
| `docs/decisions/ADR-001-consolidate-ai-into-learning-service.md` | **STILL VALID TECHNICAL CONSTRAINT** | Giữ ranh giới 6 owner services; không tạo ai-service riêng. |
| `docs/decisions/ADR-002-simplify-course-read-architecture.md` | **STILL VALID TECHNICAL CONSTRAINT** | Read/cache architecture của Course Service; không vi phạm service boundary. |
| `docs/decisions/ADR-003-narrow-kafka-scope-and-outbox-dlq.md` | **STILL VALID TECHNICAL CONSTRAINT** | Bắt buộc Transactional Outbox, Idempotent Consumer, Dead-Letter Queue cho critical events. |
| `docs/decisions/ADR-004-payment-model-reframing-reconciliation.md` | **STILL VALID TECHNICAL CONSTRAINT** | Invariant về đơn hàng, ledger bất biến, đối soát tài chính. Development mode giữ payout OFF. |
| `docs/decisions/ADR-006-course-versioning-and-publish-command.md` | **STILL VALID TECHNICAL CONSTRAINT** | Versioning bất biến và command pattern cho publication snapshot. Áp dụng cho Roadmap Publication. |
| `docs/decisions/ADR-007-enrollment-pinning-and-learner-evidence.md` | **STILL VALID TECHNICAL CONSTRAINT** | Pinning phiên bản học của learner; không làm thay đổi lịch sử học tập khi có catalog mới. |
| `docs/decisions/ADR-008-assessment-lifecycle-and-grading-engine.md` | **STILL VALID TECHNICAL CONSTRAINT** | Tách rời assessment engine khỏi content; self-check không tự tạo mastery. |
| `docs/decisions/ADR-009-completion-decision-certificate-media-contracts.md` | **STILL VALID TECHNICAL CONSTRAINT** | Quy chuẩn chứng chỉ và bảo mật media streaming (Cloudinary signed URL). |
| `docs/decisions/ADR-010-lesson-ai-context-boundary.md` | **STILL VALID TECHNICAL CONSTRAINT** | Ngữ cảnh AI không được vượt thẩm quyền domain owner hoặc rò rỉ private context. |
| `docs/decisions/ADR-011-sepay-and-google-oauth-boundaries.md` | **STILL VALID TECHNICAL CONSTRAINT** | Ranh giới webhook SePay idempotency và Google OAuth provider qua Kong. |
| `docs/decisions/ADR-014-retrieval-purpose-and-fixed-policy.md` | **STILL VALID TECHNICAL CONSTRAINT** | Chính sách retrieval cố định; không tự nâng điểm tìm kiếm thành mastery. |
| `docs/decisions/ADR-015-unified-claim-level-knowledge-state.md` | **STILL VALID TECHNICAL CONSTRAINT** | Trạng thái kiến thức phân tách theo claim; không đánh đồng đọc bài với năng lực thực chứng. |
| `docs/decisions/ADR-016-engineering-evaluation-phase-19.md` | **HISTORICAL EVIDENCE** | Đánh giá kỹ thuật Phase 19 lịch sử; phân biệt rõ engineering feasibility với human effectiveness. |
| `docs/decisions/ADR-018-phase-23-safe-draft-assistance-foundation.md` | **STILL VALID TECHNICAL CONSTRAINT** | Khung hỗ trợ soạn thảo bounded an toàn 7-field của Creator; AI không tự duyệt xuất bản. |

### 2.3 Nhóm `docs/status/`
- Thư mục trống / không có file. Trạng thái hiện tại được ghi nhận tập trung tại Master Roadmap và Register này.

### 2.4 Nhóm `docs/research/`, `docs/testing/` và `docs/evidence/`

| Đường dẫn | Phân loại | Ghi chú & Ranh giới |
|---|---|---|
| `docs/research/CHARTER.md` | **STILL VALID TECHNICAL CONSTRAINT** | Khung nghiên cứu khoa học, câu hỏi nghiên cứu, thesis evaluation criteria. |
| `docs/research/PROTOCOL.md` | **STILL VALID TECHNICAL CONSTRAINT** | Giao thức đo lường, đối chứng và bảo vệ tính khách quan của số liệu. |
| `docs/research/MEASUREMENT.md` | **STILL VALID TECHNICAL CONSTRAINT** | Thước đo kỹ thuật và các chỉ số thống kê. |
| `docs/testing/M1-M5-UI-CHECKLIST.md` | **HISTORICAL EVIDENCE** | Bảng kiểm UI đã nghiệm thu kỹ thuật cho các mốc M1–M5. |
| `docs/testing/PRE-M6-IMPLEMENTATION-CHECKPOINT.md` | **HISTORICAL EVIDENCE** | Checkpoint dừng kiểm thử trước M6 (2026-10-08). |
| `docs/testing/PRODUCT-UAT-STABILIZATION-2026-10-09.md` | **HISTORICAL EVIDENCE** | Kết quả ổn định hoá phục vụ UAT kỹ thuật ngày 2026-10-09. |
| `docs/evidence/phase-17/**` | **HISTORICAL EVIDENCE** | Toàn bộ dữ liệu kiểm chứng và bundle báo cáo Phase 17. |
| `docs/evidence/phase-18/**` | **HISTORICAL EVIDENCE** | Dữ liệu rehearsal Phase 18. |
| `docs/evidence/phase-19/**` | **HISTORICAL EVIDENCE** | Đánh giá kỹ thuật Phase 19. |
| `docs/evidence/phase-23/**` | **HISTORICAL EVIDENCE** | Báo cáo thử nghiệm an toàn Phase 23 (P23-03 Report). |
| `docs/evidence/phase-24/**` | **HISTORICAL EVIDENCE** | Runtime gate Phase 24. |

### 2.5 Nhóm `tasks/audits/roadmap-centric/`

| Đường dẫn | Phân loại | Ghi chú & Ranh giới |
|---|---|---|
| `tasks/audits/roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md` | **ACTIVE AUTHORITY** | **Master Plan thực thi mới** của nền tảng NexEdu theo mô hình Roadmap-Centric. |
| `tasks/audits/roadmap-centric/TARGET-MODEL.md` | **ACTIVE AUTHORITY** | Bản đặc tả chi tiết Target Data Contract, entities, lifecycle và relations mới. |
| `tasks/audits/roadmap-centric/RESEARCH.md` | **ACTIVE AUTHORITY** | Báo cáo nghiên cứu sâu về kiến trúc, cấu trúc đồ thị, node/drawer và cơ chế Pro của roadmap.sh. |
| `tasks/audits/roadmap-centric/RECONCILIATION.md` | **ACTIVE AUTHORITY** | Kế hoạch đối soát dữ liệu và chuyển đổi từ legacy graph sang Roadmap-centric corpus. |
| `tasks/audits/roadmap-centric/SOURCE-VALIDATION.json` | **ACTIVE AUTHORITY** | Dữ liệu kiểm chứng thực tế trích xuất từ các drawer và nodes của roadmap.sh. |
| `tasks/audits/roadmap-centric/RESOURCE-DESTINATIONS.json` | **ACTIVE AUTHORITY** | Danh mục kiểm định URL tài nguyên học tập bên ngoài. |

### 2.6 Nhóm `tasks/audits/knowledge-first/`

| Đường dẫn | Phân loại | Ghi chú & Ranh giới |
|---|---|---|
| `tasks/audits/knowledge-first/KNOWLEDGE-FOUNDATION-BLUEPRINT.md` | **SUPERSEDED FOR PRODUCT DIRECTION** | Mô hình 4 tầng cứng (Role → Skill → Module → Unit) đã bị thay thế bởi Roadmap-Centric. Giữ lại như historical evidence về nội dung Units. |
| `tasks/audits/knowledge-first/UNIT-GRANULARITY-AUDIT.md` | **SUPERSEDED FOR PRODUCT DIRECTION** | Audit tiêu chí độ lớn Unit theo mô hình cũ. |
| `tasks/audits/knowledge-first/UNIT-GRANULARITY-RESEARCH.md` | **HISTORICAL EVIDENCE** | Nghiên cứu về độ lớn bài học từ ACM, SFIA, Microsoft Learn; tham khảo hữu ích cho Roadmap Item. |
| `tasks/audits/knowledge-first/RESEARCH-MODELS.md` | **HISTORICAL EVIDENCE** | Nghiên cứu so sánh các mô hình LMS và curriculum bên ngoài. |
| `tasks/audits/knowledge-first/DOMAIN-AUDIT.md` | **HISTORICAL EVIDENCE** | Khảo sát domain và database ban đầu của Course Service. |
| `tasks/audits/knowledge-first/LEARNING-CREATOR-AUDIT.md` | **HISTORICAL EVIDENCE** | Khảo sát các điểm chạm giữa Learning Service và Creator workflow. |
| `tasks/audits/knowledge-first/UI-UX-AUDIT.md` | **HISTORICAL EVIDENCE** | Khảo sát giao diện và trải nghiệm học tập của bản cũ. |
| `tasks/audits/knowledge-first/INDEPENDENT-REVIEW.md` | **HISTORICAL EVIDENCE** | Báo cáo đánh giá độc lập về thiết kế Knowledge-First. |
| `tasks/audits/knowledge-first/DATASET-REVIEW.md` | **HISTORICAL EVIDENCE** | Đánh giá bộ dataset ban đầu (54 nodes, 177 câu hỏi). Nội dung câu hỏi/giải thích được kế thừa vào Roadmap Items. |
| `tasks/audits/knowledge-first/IMPLEMENTATION-PLAN.md` | **SUPERSEDED FOR PRODUCT DIRECTION** | Kế hoạch tuần tự triển khai mô hình 4 tầng cũ. Technical acceptance đạt nhưng target direction đã đổi. |
| `tasks/audits/knowledge-first/TECHNICAL-ACCEPTANCE.md` | **HISTORICAL EVIDENCE** | Bằng chứng nghiệm thu kỹ thuật của 6 giai đoạn Knowledge Foundation ngày 2026-10-09. |
| `tasks/audits/knowledge-first/learning-references/**` | **HISTORICAL EVIDENCE** | Bộ tài liệu nghiên cứu nguồn học tập (Systems, Data/AI, Programming, v.v.). Tiếp tục tái sử dụng nguồn link. |

### 2.7 Nhóm `tasks/audits/core-product-workflows/`

| Đường dẫn | Phân loại | Ghi chú & Ranh giới |
|---|---|---|
| `tasks/audits/core-product-workflows/TECHNICAL-ACCEPTANCE.md` | **HISTORICAL EVIDENCE** | Nghiệm thu kỹ thuật các luồng Admin review, Creator mapping và Personal path composer theo schema cũ. |

### 2.8 Nhóm `tasks/audits/next-stage/`

| Đường dẫn | Phân loại | Ghi chú & Ranh giới |
|---|---|---|
| `tasks/audits/next-stage/M1-product-commitment-and-platform-responsibility.md` | **HISTORICAL EVIDENCE** | Register đóng mốc M1 ngày 2026-09-29. |
| `tasks/audits/next-stage/M2-knowledge-foundation.md` | **HISTORICAL EVIDENCE** | Register đóng mốc M2 ngày 2026-10-01 (phạm vi O1–O4 v6 supported-live). |
| `tasks/audits/next-stage/M3-continuous-learning-journey-and-grounded-personalization.md` | **HISTORICAL EVIDENCE** | Register đóng mốc M3 ngày 2026-10-02 (vòng lặp học liên tục). |
| `tasks/audits/next-stage/M4-creator-ecosystem-with-additive-value.md` | **HISTORICAL EVIDENCE** | Register đóng mốc M4 ngày 2026-10-04 (phạm vi development public contribution). |
| `tasks/audits/next-stage/M5-ai-capability-platform.md` | **HISTORICAL EVIDENCE** | Register đóng mốc M5 ngày 2026-10-06 (bounded development disposition, generative AI SAFE-OFF). |
| `tasks/audits/next-stage/M6-product-optimization-register.md` | **SUPERSEDED FOR PRODUCT DIRECTION** | Register điều phối 6 plan M6 theo mô hình cũ. Các sửa đổi kỹ thuật/bảo mật đã đạt được giữ nguyên. |
| `tasks/audits/next-stage/M6-1-trust-identity-and-retention-implementation-plan.md` | **HISTORICAL EVIDENCE / STILL VALID CONSTRAINT** | Sửa đổi bảo mật, chặn xoá nhầm dữ liệu xuất bản và phân quyền user. |
| `tasks/audits/next-stage/M6-2-knowledge-and-editorial-operations-implementation-plan.md` | **SUPERSEDED FOR PRODUCT DIRECTION** | Kế hoạch biên tập theo 4 tầng cũ. Các cải tiến trình soạn thảo/UI Admin được kế thừa. |
| `tasks/audits/next-stage/M6-3-personal-learning-paths-implementation-plan.md` | **SUPERSEDED FOR PRODUCT DIRECTION** | Kế hoạch personal path đè lên GoalPlan cũ. Được thay thế bởi Flexible My Roadmap. |
| `tasks/audits/next-stage/M6-4-creator-and-commercial-lifecycle-implementation-plan.md` | **SUPERSEDED FOR PRODUCT DIRECTION** | Kế hoạch Creator tài nguyên cũ. Được tinh giản và tái sử dụng cho Creator Premium Resources. |
| `tasks/audits/next-stage/M6-5-product-flows-and-acknowledgement-implementation-plan.md` | **SUPERSEDED FOR PRODUCT DIRECTION** | Kế hoạch giao diện trang chủ/catalog cũ. |
| `tasks/audits/next-stage/M6-6-runtime-regression-and-cleanup-implementation-plan.md` | **HISTORICAL EVIDENCE** | Bộ phát hiện test và kiểm chứng runtime tích hợp. |
| `tasks/audits/next-stage/NEXTEDU-CORE-FIVE-LANES-IMPLEMENTATION-PLAN.md` | **SUPERSEDED FOR PRODUCT DIRECTION** | Kế hoạch 5 lanes cũ (2026-10-07). |
| `tasks/audits/next-stage/NEXTEDU-CORE-TECHNICAL-AND-FUNCTIONAL-AUDIT-PLAN.md` | **SUPERSEDED FOR PRODUCT DIRECTION** | Kế hoạch audit 5 lanes cũ. |
| `tasks/audits/next-stage/NEXTEDU-PRODUCT-SIMPLIFICATION-AND-RECONCILIATION-PLAN.md` | **SUPERSEDED FOR PRODUCT DIRECTION** | Kế hoạch đơn giản hoá sản phẩm trước đây. |
| `tasks/audits/next-stage/PRE-M6-PRODUCT-AUDIT-AND-RECONCILIATION-PLAN.md` | **SUPERSEDED FOR PRODUCT DIRECTION** | Kế hoạch đối soát tiền M6 cũ. |
| `tasks/audits/next-stage/NEXTEDU-CORE-AUDIT-RESULT-REGISTER.md` | **HISTORICAL EVIDENCE** | Danh mục 25 phát hiện cốt lõi (F01–F25). |
| `tasks/audits/next-stage/web-source-audit.md` | **HISTORICAL EVIDENCE** | Khảo sát mã nguồn web-client. |
| `tasks/audits/next-stage/identity-commerce-media-audit.md` | **HISTORICAL EVIDENCE** | Khảo sát Auth, Payment, Media services. |
| `tasks/audits/next-stage/core-audit/**` | **HISTORICAL EVIDENCE** | 169 files ledger, script, test output phục vụ audit kỹ thuật mốc 2026-10-08. |

---

## 3. Chỉ dẫn cho các Agent tiếp theo (Guidance for Future Agents)

1. **Tuyệt đối không lấy các kế hoạch cũ làm yêu cầu kỹ thuật hiện tại:** Khi gặp các tài liệu có nhãn `SUPERSEDED FOR PRODUCT DIRECTION`, hãy hiểu rằng mô hình nghiệp vụ được mô tả trong đó (như 4 tầng Role-Skill-Module-Unit, GoalLearningPack, StudyGuide cũ) đã lỗi thời.
2. **Kế thừa tri thức, không kế thừa kiến trúc lỗi thời:** Nội dung bài viết (22 Units đã soạn, 177 câu hỏi Q&A, 59 references) là tài sản tri thức có giá trị cao. Chúng được chuyển đổi (transform) thành các **Roadmap Items** dùng chung, không bị vứt bỏ.
3. **Bảo toàn bằng chứng kiểm thử kỹ thuật:** Các kết quả PASS của test suite, kiểm thử Kong, phân quyền Admin, tính bất biến của publication snapshot... là bằng chứng kỹ thuật đã đạt. Không xoá bỏ hay phủ nhận các bằng chứng này.
4. **Tham chiếu duy nhất:** Mọi thắc mắc về scope, roadmap, luồng người dùng và mô hình dữ liệu phải đối chiếu trực tiếp với:
   - `docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md` (Product Authority)
   - `tasks/audits/roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md` (Implementation Master Plan)
   - `tasks/audits/roadmap-centric/TARGET-MODEL.md` (Target Data Contract)
