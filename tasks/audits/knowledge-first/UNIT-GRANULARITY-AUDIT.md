> **HISTORICAL AUDIT / REGISTER ONLY - final reconciliation 2026-10-10.**
> Current product direction, phase dependencies and next work package are defined only in [NexEdu Master Plan](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md). Old authority/status/model/backlog statements below describe their dated scope; do not resume them. Historical technical findings, acceptance limitations and closure evidence are preserved.

# Audit granularity Unit trong Knowledge Foundation Blueprint

> **STATUS: SUPERSEDED FOR PRODUCT DIRECTION (2026-10-10)**  
> **Lưu ý:** Tài liệu audit này phục vụ mô hình 4 tầng cũ. Hiện đã được thay thế bởi **Roadmap-Centric Product Direction**. Giữ lại làm **HISTORICAL EVIDENCE**.

Ngày: **2026-10-09**  
Phạm vi: rà độc lập `KNOWLEDGE-FOUNDATION-BLUEPRINT.md` theo quyết định PO mới về đúng bốn cấp `Role → Skill → Module → Unit` và Unit là một gói học cốt lõi đủ lớn, mạch lạc. Đây là đề xuất chỉnh tài liệu; không phải migration, data mapping để chạy, hay chấp thuận triển khai.

**Disposition lần audit đầu:** `NO PASS` đối với baseline blueprint trước khi được chỉnh. Các số dòng trong findings bên dưới là anchor của file baseline cũ tại thời điểm audit; sau khi root cập nhật blueprint, chúng là tọa độ lịch sử và cần được đối chiếu với nội dung hiện tại, không phải line refs hiện hành.

## Kết luận

Blueprint chưa đạt baseline granularity mới. Nó đã có đúng bốn loại Node, nhưng mô tả Unit như microconcept/learning question nhỏ rồi dùng những microconcept đó làm Node, Module chứa chúng. Baseline mới giữ đúng bốn cấp và nâng Unit thành gói học cốt lõi đủ dùng, chẳng hạn `Java Fundamentals`, `Python Fundamentals`, `SQL`, `Docker`, `Software Testing`, `Performance Fundamentals`, `ML Fundamentals`, `LLM Applications`. Java và Python là các Unit riêng. Các ý như loops, `equals/hashCode`, SQL JOIN, API detail là section/topic bên trong Unit; không phải Node hay sub-Unit graph.

Blueprint cũng còn yêu cầu practice “nếu phù hợp” thay vì quy định ngân hàng câu hỏi ôn tập có lời giải; B1/B2 chưa kiểm các điều kiện granularity và nội dung mới. Các phần interview/JD/AI mở rộng cần bỏ khỏi scope tài liệu này. Đây là các sửa đổi tài liệu cần làm trước khi dùng Blueprint làm baseline.

## Findings theo vị trí

| Mức | Vị trí blueprint | Mâu thuẫn với quyết định mới | Sửa tối thiểu đề xuất |
|---|---|---|---|
| P0 | §3.1, dòng 72; §3.2, dòng 80 | Unit được định nghĩa là “câu hỏi hoặc mental model nhỏ” và “một learning question/coherent outcome”. Ví dụ `Java equality/hash contract`, `HTTP idempotency`, `SQL foreign keys`, `DNS resolution` là microconcepts. | Định nghĩa Unit là gói học cốt lõi có phạm vi đủ lớn để học và dùng được; dùng các gói đã chốt làm ví dụ. Đưa equality/hash, loops, joins và API details thành sections/topics của Unit tương ứng. Giữ mục tiêu và scope nội bộ rõ, nhưng không tạo sub-Unit. |
| P0 | §3.1, dòng 71–72; §3.2, dòng 81 | Module đang gom các micro-Units; các Module như `Java Object Contracts`, `SQL Transactions`, `HTTP API Semantics` khiến taxonomy lặp/chẻ nhỏ nội dung mà baseline muốn nằm trong Unit package. | Giữ Module là nhóm Unit package phục vụ một năng lực/nhu cầu học; không dùng Module làm hộp topic nếu nội dung đó thuộc một Unit package đã đủ scope. Các ví dụ Module nên đứng trên Unit package, không phân rã một package thành đồ thị khái niệm. |
| P0 | §6.1, dòng 180–186; §7.2, dòng 237 | Essential explanation, ví dụ, sources và scope đã gần với yêu cầu; practice/feedback chỉ “khi có ích”, đồng thời dòng 186 loại trừ quota câu hỏi. Baseline mới yêu cầu Unit có review-question bank đã trả lời, khoảng 10–20 câu theo phạm vi, không biến con số thành quota cứng. | Bổ sung trường/nội dung bắt buộc: core ideas, explanation, examples, answered review questions và official deep references. Mỗi Unit phải có bộ câu hỏi ôn tập có câu trả lời/giải thích; “khoảng 10–20” là hướng dẫn theo scope, cho phép lý do biên tập để có ít/nhiều hơn, không acceptance theo field-count. Giữ practice chấm điểm/rubric tùy nhu cầu riêng. |
| P0 | §4.1–4.2, dòng 105, 111, 115–121; §5.1, dòng 140 | `Requires` canonical chỉ ở Unit level cùng `allOf`/`anyOf` hiện gắn dependency vào micro-Units; ví dụ Java/TypeScript/C# methods và `U_HTTP_REQUEST`, `U_INPUT_VALIDATION` biến chi tiết cơ bản thành các Node prerequisite. | Chỉ cho dependency giữa các gói Unit có quy mô baseline; không để dependency tạo microconcept Node hoặc sub-Unit graph. Các prereq bên trong gói được trình bày như thứ tự/điều kiện section của nội dung, hoặc chỉ thành dependency riêng khi hai gói học độc lập thực sự cần nhau. Giữ AND/OR semantics cho dependencies giữa các gói. |
| P1 | §3.3, dòng 90–94; §5.1, dòng 143–145; §8.2, dòng 258–263 | Claim có thể bị hiểu thành taxonomy hạt nhỏ thứ năm khi gắn từng phát biểu với micro-Unit; claim/evidence summary còn kéo blueprint sang một mô hình assessment rộng hơn yêu cầu granularity. | Nêu rõ claim không phải cấp Node hoặc section thành graph; claim tiêu chí có thể tham chiếu phạm vi/section bên trong Unit package và evidence tương ứng. Không tạo mastery từ Unit traversal. Giữ nguyên claim-based deterministic rule nếu cần cho boundary kiến thức, nhưng không mở rộng scope graph trong audit này. |
| P1 | §7.1–7.2, dòng 225–237; §10.3, dòng 346–348 | Resource mapping cho phép map tới micro-Unit như equality/hash, DTO validation, isolation; khi Unit đổi scope, `FULL/PARTIAL` dễ bị hiểu là coverage cho topic lẻ. | Resource map tới Unit package hoặc Module; chi tiết chapter/lesson/segment và `PARTIAL` mô tả phần package được bao phủ. Nếu cần nêu section cụ thể, đó là locator/note trong mapping, không Node đích mới. Rights/access vẫn thuộc resource owner. |
| P1 | §8.1, dòng 247–251; §9, dòng 286–288; §10.3, dòng 350–354 | Path mở rộng Module thành Unit workload, deduplicate Unit và cho chọn hai Module nhỏ “SQL joins và transaction”. Đây có nguy cơ làm personal path lộ/đếm lại microconcept như đơn vị công việc. | Path được chọn Role/Skill/Module/Unit theo bốn cấp. Unit trong plan phải là gói học cốt lõi; deduplicate cùng Unit giữa các Module vẫn hữu ích. Section/topic nội bộ không thành path item, completion item hoặc progress node riêng. |
| P0 | §10.1–10.2, dòng 306–342 | Vertical slice gần như toàn Java; `JAVA_OBJECT_COLLECTIONS` bị chia thành equality/hash, generics, collection selection và mẫu Unit là equality/hash contract. Nội dung trực tiếp tái lập granularity cũ. | Thay mẫu bằng một hoặc vài Unit package đủ scope; minh họa các microconcept trên như section. Dùng ví dụ cân bằng bốn-level cho Backend, Frontend, AI, DevOps và Data. Không biến danh sách ví dụ thành commitment phải bao phủ mọi ngành/chuyên ngành CNTT. |
| P0 | §12, dòng 405–406 | B1 acceptance chỉ nói bốn kinds, multi-parent và validation; B2 chỉ đòi explanation/source và example/practice/feedback “khi phù hợp”. Không kiểm Unit package granularity, cấm sub-Unit graph, core ideas, answered question bank hay official deep refs. | Viết acceptance rõ: chính xác bốn loại Node; Unit là gói học đủ scope; microconcept chỉ nằm trong section/topic; B2 gồm core ideas, explanation, examples, answered review-question bank khoảng 10–20 theo scope, official deep references. Kiểm chất lượng theo nội dung/review, không kiểm quota cứng. |
| P1 | §11 dòng 379–397; §8.4, §10.4, §12 B6–B7; §6.2 dòng 201 | Blueprint mang theo JD-driven personalization, interview preparation và AI assistance; các phần này vượt yêu cầu audit mới và tạo thêm workflow/acceptance ngoài bốn-level content model. | Loại các mở rộng JD/CV, AI Agent và interview khỏi scope của Blueprint này; không thay bằng phase/package tiếp nối. Chỉ giữ các ràng buộc hiện hữu cần thiết để nói bốn-level graph không cấp quyền, không tự chấm mastery hay thay source of truth. |

### Cân bằng ví dụ theo domain

§13.1 (dòng 435–446) có nhiều domain nhưng không biểu diễn mỗi domain nhất quán qua cả bốn cấp; §10 thiên Java. Dùng ma trận ví dụ ngắn dưới đây để chứng minh graph tái sử dụng mà không mở catalog “toàn IT” hoặc cam kết coverage nội dung:

| Domain | Role | Skill | Module | Unit package (ví dụ) |
|---|---|---|---|---|
| Backend | Backend Developer | Backend Development | Backend Foundations | `Java Fundamentals` hoặc `Python Fundamentals`; `SQL`; `Software Testing` |
| Frontend | Frontend Developer | Frontend Development | Browser Application Foundations | `JavaScript Fundamentals` hoặc `TypeScript Fundamentals`; `Software Testing`; `Performance Fundamentals` |
| AI | ML Engineer | Machine Learning | ML Systems Foundations | `ML Fundamentals`; `LLM Applications` |
| DevOps | DevOps Engineer | Delivery & Operations | Container and Runtime Foundations | `Docker`; `Performance Fundamentals`; `Software Testing` |
| Data | Data Engineer | Data Engineering | Data Foundations | `SQL`; `ML Fundamentals` (khi mục tiêu role thực sự cần ML) |

Đây là ví dụ taxonomy, không tuyên bố các Unit đã tồn tại/được kiểm duyệt. Dùng cùng một Unit ở nhiều Module/Skill/Role khi scope thực sự trùng; ghi context ở membership hoặc section. Không tạo bản sao theo Role, framework hay domain chỉ để đủ năm hàng.

## Crosswalk thiết kế: node/topic cũ → Unit package và topic nội bộ

Bảng này chỉ hướng dẫn tái biên tập khái niệm cho tương lai, không phải danh sách bản ghi cần đổi ID, backfill, migration hoặc tự động hợp nhất. Xác minh nội dung thực tế trước khi quyết định tái sử dụng; không tương đồng từ tên khóa.

| Node/content cũ được Blueprint nêu | Unit package đích đề xuất | Topic nội bộ có thể giữ | Ghi chú |
|---|---|---|---|
| `JAVA_OBJECT_COLLECTIONS` (§10.1, dòng 317) | `Java Fundamentals` | Object model; equality/hash; generics; collection selection | Chỉ là các topic bên trong Unit package; không còn Node riêng. `Python Fundamentals` là package riêng, không gộp Java và Python thành một Unit. |
| `JAVA_SQL_RELATIONAL` (§10.1, dòng 317) | `SQL` | Relational model; keys/constraints; query foundations | Chỉ giữ topic phù hợp scope SQL; mapping dựa source cụ thể. |
| `JAVA_SQL_JOINS_TRANSACTIONS` (§10.1, dòng 317) | `SQL` | JOIN; transaction boundaries; isolation | Không tạo `SQL Joins` hoặc `SQL Transactions` thành sub-Unit chỉ vì source tách key. |
| `JAVA_JPA_PERSISTENCE` (§10.1, dòng 317) | Candidate: `Spring Boot Fundamentals` Unit package | Spring Data/JPA overview, persistence context, entity lifecycle | Không gộp vào `Java Fundamentals`, và Module không sở hữu theoretical body. Chọn package này nếu đạt scope đủ lớn; nếu persistence độc lập có curriculum riêng, đề xuất `Persistence with Spring Data/JPA` làm Unit riêng sau editorial justification. |
| `JAVA_HTTP_API` (§10.1, dòng 317) | Unit package Backend/API nếu catalog target phê duyệt | HTTP semantics; API contracts; validation/errors | Không có trong bảy ví dụ package bắt buộc; không giữ các HTTP microconcept Node. Gắn dưới Backend Skill/Module; nếu cần package mới, quyết định phạm vi riêng. |
| `JAVA_BACKEND_DISTRIBUTED_COMM` (§10.1, dòng 317) | Module/Unit package theo scope Backend phù hợp | Reliability, retries, distributed communication | Chỉ đặt vào `Performance Fundamentals` nếu mục tiêu thực là performance; không gộp reliability/performance chỉ do cùng source. |

## Cập nhật B1/B2 đề xuất

- **B1 — Canonical model:** đúng bốn kinds `ROLE`, `SKILL`, `MODULE`, `UNIT`; quan hệ composition/reuse chỉ nối các cấp này. Unit identity là gói học cốt lõi, không microconcept. Unit có thể dùng lại qua nhiều Module; không có Node/subgraph cho section/topic. Dependencies chỉ nối các gói Unit độc lập khi có lý do nội dung, không tạo cách biểu diễn prerequisite thứ năm.
- **B2 — Canonical content & operations:** mỗi Unit package có scope, core ideas, explanation, examples, answered review questions (hướng dẫn khoảng 10–20, không quota), và official deep references; nội dung miễn phí, có thể học độc lập Creator. Maintainer review tính đúng, scope và references. Practice chấm điểm/rubric bổ sung khi phù hợp. Không promote nội dung chỉ vì đủ số câu/field.

Giữ các ví dụ/ràng buộc về resource, personal path và claims nhất quán với các gói Unit này. Java và Python là hai Unit package riêng, cũng như JavaScript và TypeScript; không gộp ngôn ngữ khác semantics thành một package chung. Module chỉ nhóm/đặt mục tiêu và tham chiếu các Unit, không chứa theoretical body. Không biến audit doc thành kế hoạch triển khai hoặc lời hứa human validation.
