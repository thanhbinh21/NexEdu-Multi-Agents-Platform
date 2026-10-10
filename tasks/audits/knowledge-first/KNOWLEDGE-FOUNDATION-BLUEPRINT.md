# NexEdu Knowledge Foundation Blueprint

> **STATUS: SUPERSEDED FOR PRODUCT DIRECTION (2026-10-10)**  
> **Authority thay thế:** [`docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md`](../../docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md) & [`tasks/audits/roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md`](../roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md).  
> **Lưu ý cho Agent:** Mô hình 4 tầng cứng nhắc `Role → Skill → Module → Unit` trong tài liệu này **KHÔNG CÒN là target product architecture**. Sản phẩm NexEdu đã chuyển sang định hướng **Roadmap-Centric** (Role-based / Skill-based Roadmap → Items → Core Content → Free/Premium Resources → Flexible Personal Roadmap). Tài liệu này được giữ lại nguyên vẹn như **HISTORICAL EVIDENCE & TECHNICAL ARTIFACT**; các nội dung học phần (Unit content, 177 câu hỏi Q&A) được kế thừa và chuyển đổi sang Roadmap Items dùng chung. KHÔNG dùng tài liệu này làm spec cho các phát triển mới.

Ngày: **2026-10-09**. Revision thiết kế theo **PO Decision — Unit Granularity** trong phiên này.

**Mục tiêu:** một nền tri thức chuẩn miễn phí, đủ để học và ôn tập, với đúng bốn tầng **Role → Skill → Module → Unit**. Unit là học phần cốt lõi đủ lớn, mạch lạc, có thể học và tái sử dụng độc lập.

**Authority:** quyết định PO mới supersede định nghĩa Unit là “knowledge atom”, “learning question nhỏ” và các ví dụ microconcept trong Blueprint trước. Source/schema cũ chỉ để tham khảo. Các lựa chọn domain dưới đây là proposed design theo quyết định đó; không bắt buộc giữ mô hình cũ.

**Phạm vi lượt này:** hoàn thiện bốn tầng, quan hệ tái sử dụng và chất lượng Unit; chưa triển khai B1/B2. JD/CV mapping, AI Agent và chức năng phỏng vấn mở rộng không thuộc phạm vi. Không sửa code/schema/data, migration/seed, ADR, milestone status, commit hoặc deploy. M1–M6 và historical evidence giữ disposition hiện hành; review tài liệu không mở stage.

## 1. Những quyết định nền tảng

1. Chỉ một canonical Knowledge Node registry với bốn loại `ROLE`, `SKILL`, `MODULE`, `UNIT`. Composition mặc định Role→Skill, Skill→Module, Module→Unit; nhiều parent, không một cây độc quyền.
2. **Unit là học phần**, như Java Fundamentals, Python Fundamentals, SQL, Docker, Software Testing, Performance Fundamentals, Machine Learning Fundamentals hoặc LLM Applications. Tên ngắn phải kèm scope rõ; không ngụ ý bao phủ toàn bộ lĩnh vực.
3. Loops, `equals/hashCode`, JOIN, cache technique, từng hàm/API là mục nội dung hoặc ví dụ bên trong học phần phù hợp. **Không có tầng 5/6, Topic/Concept/Section Node, sub-Unit graph hoặc Unit chứa Unit.**
4. Unit giữ canonical theory, core ideas, examples, answered review questions và sources. Module/Skill/Role xác định mục đích, phạm vi, yêu cầu năng lực và composition; không sao chép lý thuyết.
5. `Contains` biểu diễn composition; `Requires` biểu diễn prerequisite giữa các học phần độc lập khi thực sự cần. `Optional` là tính chất membership; `Alternative` là lựa chọn theo target/context. Không tạo quan hệ khác để phân rã nội dung vi mô.
6. Một Unit có một identity và một body chuẩn; nhiều Module/Skill/Role tham chiếu cùng Unit. Context, trọng tâm và required/optional nằm trên membership/parent view.
7. Technology, ngôn ngữ hiển thị, version và domain facets không thêm tầng. Java Fundamentals và Python Fundamentals là hai học phần riêng vì semantics khác; translations tiếng Việt/Anh dùng cùng Unit identity.
8. Core content và đáp án ôn tập miễn phí, không phụ thuộc Creator. Resources có thể bổ sung vào Unit/Module theo scope, không thay core hoặc cấp quyền truy cập.
9. Claim, câu hỏi, anchor, source reference và learner activity là metadata/content/evidence artifacts, không Knowledge Node thứ năm. Đọc bài hoặc tự ôn không tự chứng minh mastery.

## 2. Audit định nghĩa cũ và research

### 2.1 Những điểm phải sửa

[Audit độc lập Unit granularity](UNIT-GRANULARITY-AUDIT.md) ghi anchors của Blueprint **trước revision này**. Đánh giá cũ `NO PASS` áp dụng baseline cũ, không trạng thái runtime.

| Vấn đề cũ | Điều chỉnh trong Blueprint này |
|---|---|
| Unit = một mental model/câu hỏi nhỏ; equality, idempotency, JOIN thành Nodes. | Unit = học phần; các kiến thức đó nằm trong core ideas và sections của Java Fundamentals, HTTP/API Fundamentals hoặc SQL. |
| Module như “Java Object Contracts”/“SQL Transactions” gom micro-Units. | Module gom các học phần phục vụ một mục đích năng lực, ví dụ “Nền tảng triển khai dịch vụ Backend”. Java object contracts/SQL transactions là nội dung Unit tương ứng. |
| Tách `JAVA_OBJECT_COLLECTIONS` thành equality/generics/collection-selection Units. | Đưa các mục đó vào Java Fundamentals; tách framework application development nếu có scope độc lập đủ lớn, không tách từng API. |
| Prerequisite Nodes kiểu `U_HTTP_REQUEST`, `U_JAVA_METHODS`. | Prerequisite chỉ giữa package-level Units; trình tự đọc/kiến thức đầu vào của mục nội bộ là chỉ dẫn trong body. |
| Questions/feedback chỉ optional. | Mỗi Unit bắt buộc có bộ câu hỏi ôn tập trọng tâm với đáp án/giải thích. Bài thực hành chấm điểm/lab là phần thêm khi phù hợp. |
| Resource/path trỏ đến microconcept Units. | Trỏ Unit/Module; section anchor là locator/focus, không canonical Node hoặc path item mới. |
| Examples chủ yếu Java; B1/B2 chưa kiểm granularity. | Ví dụ đủ bốn cấp ở Backend, Frontend, AI, DevOps, Data; acceptance đánh giá coherence, reuse và chất lượng nội dung. |
| Blueprint đưa JD/interview/AI expansion thành work packages. | Loại khỏi work packages hiện tại; chỉ B1/B2 và design acceptance liên quan foundation. |

Các report [Domain](DOMAIN-AUDIT.md), [Learning/Creator](LEARNING-CREATOR-AUDIT.md), [UI/UX](UI-UX-AUDIT.md) giữ source/runtime observations của audit trước. Tên table `LearningUnit`, số record, key hay publish status **không chứng minh** record đó đạt độ lớn/chất lượng Unit mới. Không đọc lại DB/API/browser trong lượt chỉnh tài liệu này.

### 2.2 Research và quyết định NexEdu

Chi tiết primary-source reads, HTTP status và giới hạn: [Unit Granularity Research](UNIT-GRANULARITY-RESEARCH.md); research rộng trước đó: [Research Models](RESEARCH-MODELS.md).

| Nguồn | Quan sát có căn cứ | Áp dụng cho NexEdu |
|---|---|---|
| [ACM CS2023 Knowledge Model](https://csed.acm.org/wp-content/uploads/2024/04/1.3-Introduction-to-Knowledge-Model.pdf), final PDF, pp. 1, 5–7 | Knowledge unit gồm related topics + learning outcomes. Topic enumeration không biểu thị dependency. Packaging suggestions là gợi ý; có primary repository/cross-references giữa areas. | Học phần gồm các ý liên quan + outcomes; một core body với context references. Không sao chép hierarchy, topic IDs hay instructional-hour quota của ACM. |
| [SFIA 9](https://sfia-online.org/en/sfia-9/skills) và [How SFIA works](https://sfia-online.org/en/about-sfia/how-sfia-works) | Professional skills và responsibility levels mô tả năng lực nghề, không một syllabus/lesson catalog. | Role/Skill xác định bối cảnh năng lực; không chuyển mỗi skill descriptor thành bài/Unit. Không import copyrighted framework mà bỏ licensing. |
| [Microsoft Learn module](https://learn.microsoft.com/en-us/training/modules/csharp-write-first/) và [path](https://learn.microsoft.com/en-us/training/paths/get-started-c-sharp-part-1/) mẫu | Path gom modules; module có objectives/prerequisites, content units, exercises, assessment, summary. | Dùng pattern mục tiêu→nội dung→ví dụ→ôn tập trong NexEdu Unit. Microsoft “unit” là mảnh nhỏ; không áp kích thước đó vào NexEdu Unit hoặc thêm cấp. |
| Python/Java official learning docs, PostgreSQL tutorial, Docker docs, scikit-learn guide | Tài liệu chia tutorial/chapter/topic/reference theo mục đích; API reference có thể rất chi tiết. | Dùng để kiểm scope/core/độ đúng và deep links. Chapter/endpoint/method không tự thành Node. |

**Kết luận nghiên cứu:** không có một kích thước “Unit” chuẩn chung giữa các hệ thống. NexEdu chọn package-level theo PO; research hỗ trợ coherence, scope, core outcomes và reference reuse, không thay quyết định sản phẩm.

## 3. Đúng bốn tầng và ranh giới chức năng

| Tầng | Định nghĩa | Sở hữu | Ví dụ |
|---|---|---|---|
| Role | Template năng lực theo công việc, gồm target skills/context. | Phạm vi nghề, target behaviors, core/optional choices. | Backend Developer, Frontend Developer, ML Engineer, DevOps Engineer, Data Engineer. |
| Skill | Nhóm khả năng làm việc/hiểu biết đáng kể trong một bối cảnh. | Phạm vi năng lực và Modules giúp đạt nó. | Software Implementation, Data Engineering, Application Delivery, Machine Learning. |
| Module | Composition học phần theo mục đích học hoặc năng lực; có thể dùng lại. | Mục tiêu, Unit references, lựa chọn và context/focus. | Nền tảng dịch vụ Backend; Nền tảng pipeline dữ liệu; Đưa ứng dụng vào runtime. |
| Unit | Học phần cốt lõi có phạm vi đủ lớn và mạch lạc để học/ôn/reuse độc lập. | Nội dung kiến thức chuẩn và bộ câu hỏi ôn tập. | Java Fundamentals, SQL, Docker, Software Testing, ML Fundamentals. |

Skill nói “cần năng lực gì”; Module nói “những học phần nào phục vụ mục đích này”; Unit nói “kiến thức cốt lõi cần hiểu và ôn là gì”. Độ lớn không đo bằng số children: Module được phép chứa một Unit khi scope/context có giá trị, nhưng không tạo Module chỉ đổi tên Unit hoặc copy theory.

Canonical composition chỉ nối các cấp liền nhau; UI có thể hiển thị Unit liên quan trực tiếp khi browse một Role/Skill bằng traversal. `Requires` là quan hệ giữa Unit packages, không composition cấp mới. Người học được mở Unit trực tiếp, không cần Role hoặc mua Course.

Các mục nội dung có headings, bullet points, examples, questions và links. Có thể có anchor phục vụ navigation/bookmark/focus; không có independent graph lifecycle, global taxonomy ID, Node relationship, entitlement hoặc mastery state cho mỗi heading. Claim/question identifiers nếu cần evidence/navigation không biến chúng thành một cấp kiến thức.

## 4. Nguyên tắc granularity cho NexEdu

### 4.1 Rubric quyết định một Unit

Một candidate chỉ phù hợp khi cùng đáp ứng các điều kiện:

1. **Scope rõ:** nói được học phần giúp hiểu/làm gì, cần nền gì, gồm gì và không gồm gì; tên như “SQL” không có nghĩa dạy mọi dialect/admin/tuning.
2. **Đủ lớn để học độc lập:** người học có lý do chọn học/ôn học phần đó như một gói kiến thức; không chỉ tra cú pháp, một method hoặc một lỗi.
3. **Các ý trọng tâm liên kết:** core ideas cùng hỗ trợ chủ đề/mục tiêu; không ghép Docker, ML training và payment webhook vào một học phần chỉ vì cùng Role.
4. **Vừa đủ để ôn:** core hữu hạn, giải thích và ví dụ đủ dùng; câu hỏi tổng hợp được các ý quan trọng. Deep theory/reference không làm core biến thành encyclopedia.
5. **Có thể tái sử dụng:** ít phụ thuộc một project/Creator/Role cụ thể; khi semantics giống, context đổi không cần body mới. Một học phần chuyên biệt vẫn được chấp nhận nếu scope độc lập, không ép phải có nhiều Role ngay.
6. **Có nguồn và kiểm được:** official references hỗ trợ đúng ý; ví dụ/đáp án có reasoning, scope/version rõ; câu hỏi không chỉ kiểm nhớ tên API.

Curator ghi rationale cho candidate theo sáu tiêu chí. Không chấm tự động bằng số chữ, số topic, thời lượng hay số câu. “Fundamentals” là tên chỉ scope nền tảng, không nhãn miễn kiểm scope hoặc cho phép gom toàn ngành.

### 4.2 Tách, gộp hoặc giữ làm mục nội dung

| Quyết định | Khi phù hợp | Ví dụ |
|---|---|---|
| Giữ trong Unit | Chi tiết cần để hiểu một core idea, không thành học phần độc lập đủ lớn. | loops trong Python Fundamentals; equality/generics trong Java Fundamentals; JOIN/index basics trong SQL; Dockerfile directives trong Docker. |
| Gộp candidate nhỏ | Các mẩu khái niệm đang tách chỉ có ích khi học cùng một scope/package; người học đang phải chọn những mảnh vụn. | Types/control flow/object/collections/exceptions thành scope Java Fundamentals, không “mỗi khái niệm một Node”. |
| Tách thành Unit khác | Hai khối có mục tiêu/context/prerequisites độc lập và **mỗi khối sau tách vẫn là học phần đủ lớn**. | Java Fundamentals khác Spring Boot Fundamentals; SQL khác Database Administration; ML Fundamentals khác Deep Learning Fundamentals. |
| Chỉ bổ sung nguồn/mục chuyên sâu | Topic nâng cao chưa đủ lý do cho một học phần độc lập hoặc ngoài core nhưng liên quan. | Redis caching technique là mục trong Caching Fundamentals nếu học phần đó có scope độc lập; deep parameter/command links ở source. |

Không tự tách theo headings, giờ đọc, file/URL, số câu, language version hoặc granular API. Không gộp Java và Python Fundamentals để đạt kích thước; semantics khác được giải thích trong học phần ngôn ngữ tương ứng.

Scope được chọn trước, câu hỏi viết sau để kiểm độ phủ. Khoảng **10–20 câu** thường phù hợp một gói core; ít/nhiều hơn được khi mỗi core idea có cách ôn và curator nêu rationale. Không tạo câu trùng để đạt 10 hoặc bỏ câu quan trọng vì đã đủ 20; không tạo Unit riêng chỉ để cân bằng số câu.

### 4.3 Giữ core gọn khi chủ đề có chiều sâu

Core phải dạy đủ phần đã hứa bằng giải thích/ví dụ ngay trong Unit. Nội dung advanced có thể là mục mở rộng ngắn hoặc deep references; không đẩy mọi explanation sang nguồn ngoài. SQL core không đồng thời là toàn giáo trình distributed databases; Docker không chứa tất cả Kubernetes/cloud operations; LLM Applications không đồng thời dạy training mọi model và toàn bộ AI Agent architecture.

Mỗi Unit ghi out-of-scope rõ. Nếu có nhu cầu độc lập đủ lớn ở phần advanced, curator đánh giá Unit mới theo cùng rubric; không mặc định tạo. Audience mặc định của các examples là người đã đọc được code cơ bản; nội dung không giả vờ thay toàn bộ chương trình nhập môn hoặc bảo đảm nghề nghiệp.

## 5. Chất lượng và hình dạng nội dung Unit

### 5.1 Sáu phần bắt buộc

| Phần | Yêu cầu |
|---|---|
| Mục tiêu và phạm vi | Mô tả ngắn; outcomes, in/out-of-scope, prerequisite/context thực sự cần. |
| Core ideas | Ý chính bắt buộc phải nắm, trình bày rõ; phân biệt deep optional material. |
| Giải thích | Giải thích mối liên hệ/mental model và boundaries của các ý, vừa đủ để hiểu. Không chỉ một checklist thuật ngữ. |
| Ví dụ | Có context/input, behavior/output mong đợi và lý do; dùng code/query/config/tình huống theo domain. |
| Bộ câu hỏi ôn tập | Trọng tâm, có đáp án/giải thích; gồm hiểu, áp dụng, nhận lỗi/tradeoff khi phù hợp. Khoảng 10–20 không là quota. |
| Nguồn chính thống | Reference cụ thể cho nội dung/deep study, tổ chức/source/version hoặc ngày kiểm, locator và use basis. |

Exercises/lab, interactive quiz grading, formal rubric và đánh giá mastery là optional capabilities **khác** bộ câu hỏi ôn tập bắt buộc. Nội dung và đáp án ôn tập đọc được miễn phí. Không yêu cầu account để hiểu explanation/lời giải; account có thể lưu hoạt động khi flow đã được triển khai.

Core ideas là một outline được giải thích trong body; không lưu `mentalModel`, `coreIdeas`, `studyGuide` thành ba bản lý thuyết độc lập. References ở Module/Skill/Role chỉ để bổ sung context/target khi thực sự cần; sources kiểm chứng theory ở Unit.

### 5.2 Kiểm chất lượng trước công bố

- Granularity đạt rubric; không microconcept, catch-all hoặc hidden fifth tier.
- Core ideas/outcomes/explanations thống nhất, không phần thiết yếu bị bỏ qua hoặc chỉ là link.
- Examples và answers đúng trong context; source hỗ trợ phát biểu. Code/query cần kiểm qua normal tooling khi execution được authorize, không claim đã chạy từ đọc docs.
- Review bank phủ các ý bắt buộc; có giải thích, không đáp án mơ hồ hay câu trùng. Câu tổng hợp được phép kiểm nhiều ý.
- Use basis/attribution và technology applicability rõ; source timestamp không tự chứng minh correctness.
- Same Unit ở nhiều Modules vẫn một body; context không ghi đè theory/đáp án.
- Chưa đủ chất lượng giữ draft/partial, không promote vì title, row count hoặc đủ 20 câu.

## 6. Quan hệ, dependencies và context

`Contains` có required/optional, display order và context/focus. `Alternative` là choice group theo requirement rõ; required group chọn ít nhất một, optional group có thể không chọn. Không suy Java/C#/Python tương đương tổng quát hoặc chuyển evidence tự động.

`Requires` chỉ nối **Unit packages** nếu kiến thức đó là nền cần thiết cho core của target. Ví dụ Spring Boot Fundamentals cần Java Fundamentals; Deep Learning Fundamentals cần ML Fundamentals và phần nền toán phù hợp nếu đã có học phần chuẩn. Không tạo Java Methods/SQL JOIN Nodes để biểu diễn prerequisite.

AND/OR giữ nghĩa: `allOf` cần tất cả; mỗi nhóm `anyOf` cần một lựa chọn đúng context. Target LLM Applications language-neutral có thể yêu cầu nền lập trình từ nhóm Python/JavaScript/Java/C# Fundamentals nếu nội dung thực sự cho phép các contexts đó; không buộc ML training knowledge cho mọi ứng dụng dùng API.

Nếu chỉ một mục nâng cao cần một phần SQL, ghi “đọc mục transaction trong SQL” bằng anchor/text và nguồn ngay trong content; không bắt learner hoàn tất toàn bộ SQL để đọc mục đó, không tạo graph edge tới heading. Unit scope-level prerequisite khác chỉ dẫn chuẩn bị cho mục nội bộ. Chưa xây section-level prerequisite engine hoặc sub-Unit progress graph.

Validation giữ refs/choice/context hợp lệ, không self-loop hoặc cycles trong composition/prerequisite graph. Display order không tự là learning dependency. Guest luôn đọc được core; unmet prerequisite có notice/free suggested content, không paywall hoặc automatic mastery.

Track/preset là lựa chọn các Unit/Module thích hợp, không tầng. Cùng SQL/Docker/Software Testing được dùng khi đổi stack; Java-specific semantics nằm trong Java Fundamentals, không sửa body SQL theo Role hoặc clone “SQL for Java/Node/Python”.

## 7. Kiểm chứng reuse và ví dụ đa lĩnh vực

### 7.1 Ví dụ đúng bốn tầng

Các tên dưới là **proposed catalog examples**, không xác nhận nội dung đã tồn tại hoặc đủ coverage nghề. Danh sách Unit là composition, không thứ tự prerequisite tự động.

| Domain / Role | Skill | Module | Units được tham chiếu |
|---|---|---|---|
| Backend / Backend Developer | Software Implementation | Nền tảng triển khai dịch vụ Backend | Java Fundamentals hoặc Python Fundamentals theo preset; HTTP/API Fundamentals; SQL; Software Testing. |
| Backend / Backend Developer | Application Delivery | Đưa ứng dụng vào runtime | Docker; Software Testing; Performance Fundamentals. |
| Frontend / Frontend Developer | Web Application Development | Nền tảng ứng dụng trong trình duyệt | JavaScript Fundamentals; HTML/CSS Fundamentals; Browser/Web Platform Fundamentals; Software Testing. |
| Frontend / Frontend Developer | Application Quality | Chất lượng và hiệu năng ứng dụng | Software Testing; Performance Fundamentals; Web Accessibility Fundamentals. |
| AI / ML Engineer | Machine Learning | Xây dựng và đánh giá mô hình | Python Fundamentals; Machine Learning Fundamentals; Software Testing; Data Preparation Fundamentals. |
| AI / AI Application Developer | AI Application Development | Nền tảng ứng dụng LLM | LLM Applications; Python hoặc JavaScript Fundamentals theo context; Software Testing; Performance Fundamentals. |
| DevOps / DevOps Engineer | Application Delivery | Đưa ứng dụng vào runtime | Docker; Software Testing; Performance Fundamentals. Cùng Module có thể reuse từ Backend nếu target scope trùng. |
| DevOps / DevOps Engineer | Platform Operations | Nền tảng vận hành ứng dụng | Linux Fundamentals; Networking Fundamentals; Observability Fundamentals; Docker. |
| Data / Data Engineer | Data Engineering | Nền tảng pipeline dữ liệu | SQL; Python Fundamentals; Data Modeling Fundamentals; Software Testing; Docker. |

Examples không giới hạn Unit chỉ được gọi Fundamentals. Module/Skill phải có purpose riêng, không tạo tên ba cấp giống nhau để đủ tầng. Module được reuse khi purpose/required scope giống; khác target thì giữ Module riêng và dùng chung Units.

### 7.2 Nội dung bên trong Unit

| Unit | Core nội bộ minh họa | Không nằm trong core mặc định |
|---|---|---|
| Java Fundamentals | Runtime/tools cơ bản; types/control flow; methods; object/reference/equality; collections/generics; exceptions; basic resource handling. | Spring/JPA application development, JVM tuning sâu, toàn bộ Java API. |
| Python Fundamentals | Values/types; control flow/functions; collections; modules; exceptions; files; mutability và environment basics. | Toàn bộ data science/ML frameworks hoặc mọi package Python. |
| SQL | Relational model/constraints; query/filter/NULL; JOIN; aggregation; DML; transaction boundaries; index/plan awareness. | DBA/replication, distributed transactions, tuning mọi engine/dialect. |
| Docker | Image/container; build/run; Dockerfile; ports/networks; volumes; config/security basics; debugging/lifecycle. | Toàn bộ Kubernetes/cloud orchestration. |
| Software Testing | Behavior/invariants; test boundaries; unit/integration/end-to-end; doubles; test data; negative/recovery cases; limits of coverage. | Reference mọi test framework hoặc bảo đảm correctness từ coverage. |
| Performance Fundamentals | Latency/throughput/tail; workloads/baselines; bottlenecks/profiling; queues/concurrency; resource budgets; cache tradeoffs. | Tuning toàn bộ JVM/browser/database; deep vendor APIs. |
| Machine Learning Fundamentals | Problem framing/data; train/validation/test; supervised/unsupervised overview; loss/metrics; leakage/overfitting; basic evaluation. | Dạy mọi thuật toán sâu, toàn deep learning/LLM training. |
| LLM Applications | Capability/limitations; prompt/context; output structure; retrieval-grounding overview; evaluation; privacy/cost/latency; failure handling. | Xây AI Agent/coordinator, JD/CV mapping hoặc triển khai interview product. |

Ví dụ Redis caching technique nằm trong cache discussion của Performance Fundamentals hoặc Caching Fundamentals nếu có scope độc lập đủ lớn; JOIN trong SQL; `equals/hashCode` trong Java Fundamentals. Không bổ sung Node cho từng kỹ thuật/method.

### 7.3 Reuse proof ở mức thiết kế

| Canonical Unit identity minh họa | Những Module/Role tham chiếu | Một body và phần context |
|---|---|---|
| `unit.sql` | Backend foundations; Data pipeline foundations; Analytics foundations. | Cùng SQL body/questions/sources; Backend focus query/transaction, Data focus grain/joins. |
| `unit.docker` | Application runtime Module của Backend/DevOps; Data pipeline runtime. | Cùng Docker body; examples thêm service/data-worker context, không tạo ba bản Docker. |
| `unit.software-testing` | Backend, Frontend, AI model quality, Data pipeline quality. | Core testing principles dùng lại; parent mô tả mục đích và deep resources cho framework/domain. |
| `unit.performance-fundamentals` | Frontend quality; Backend runtime; DevOps operations; LLM application quality. | Cùng measurement/bottleneck principles; context chọn examples, không đổi core. |
| `unit.python-fundamentals` | Backend preset; ML systems; Data pipelines. | Cùng Python core; framework-specific theory không được nhét vào hoặc clone theo Role. |

Một Module lấy `unit.sql` bằng reference, không lưu body/answers/source copies. Nếu learner chọn hai Modules cùng dùng SQL, workload chỉ có một SQL Unit, giữ hai “dùng trong” contexts. Focus “JOIN” là link vào SQL, không Unit/path item riêng, không yêu cầu nhân bản hoặc tạo progress Node.

Đây là **design walkthrough**, không runtime/human PASS. B1 cần kiểm same ID/body dùng nhiều parents khi được triển khai; B2 cần curator review content thật. Không tự nâng các record/corpus hiện có thành Unit đạt chuẩn mới.

## 8. Mẫu Unit SQL: đủ lớn, đủ trọng tâm, dễ ôn

Mẫu dưới là **editorial specimen** kiểm hình dạng học phần và review coverage. Không seed/publish, không chạy query/test trong task; chưa là production-ready content acceptance.

### 8.1 Mục tiêu và scope

**Unit: SQL.** Dành cho người đọc được logic/code cơ bản muốn hiểu và viết truy vấn quan hệ thông dụng, giải thích kết quả và giới hạn transaction/constraints. Examples dùng PostgreSQL 18; core concepts có thể dùng lại, dialect-specific details được ghi rõ.

In-scope: schema/keys/constraints, query/filter/NULL, joins, aggregation, DML an toàn, transactions cơ bản và index/plan awareness. Out-of-scope: DBA, replication, distributed DB protocols và tối ưu mọi workload. JOIN/isolation/index là nội dung, không Nodes.

### 8.2 Core ideas và giải thích cốt lõi

| Ý bắt buộc | Giải thích vừa đủ |
|---|---|
| Relation/schema/invariants | Rows tuân theo schema; primary/foreign/unique/check constraints biểu đạt invariant tại DB, không thay toàn bộ business authorization. |
| Query/filter/order | SELECT chọn cột/rows theo expression; WHERE lọc; ORDER BY yêu cầu explicit khi thứ tự có nghĩa. Không giả định storage/insertion order. |
| NULL và điều kiện | NULL biểu thị thiếu/unknown; equality với NULL không kiểm thiếu dữ liệu. Dùng IS NULL; hiểu three-valued logic ở filter. |
| JOIN và cardinality | Ghép theo điều kiện; một-nhiều có thể tăng số rows. LEFT JOIN giữ rows bên trái khi không match; vị trí điều kiện ON/WHERE ảnh hưởng kết quả. |
| Aggregation và grain | GROUP BY quyết định một output row đại diện nhóm nào; aggregate không “sửa” duplicate counts do join sai grain. |
| DML và constraints | INSERT/UPDATE/DELETE thay state; dùng predicate và constraints phù hợp. Validation trước ghi có thể race, constraint vẫn cần. |
| Transaction boundary | Local DB operations có atomic boundary; commit/rollback quyết định state trong DB. External HTTP/email không tự tham gia cùng transaction. |
| Query cost awareness | Index có read/write/storage tradeoffs; cần workload/plan/rows/timing để đánh giá, không quy mọi sequential scan là lỗi. |

### 8.3 Ví dụ nối nhiều ý trong một bài

Dữ liệu minh họa: customers (1, Lan), (2, Minh); orders (11, customer 1, PAID, 100), (12, customer 1, CANCELLED, 50). Cần báo cáo mọi customer, số orders PAID và tổng PAID.

~~~sql
SELECT c.id, c.name,
       COUNT(o.id) AS paid_orders,
       COALESCE(SUM(o.amount), 0) AS paid_total
FROM customers c
LEFT JOIN orders o
  ON o.customer_id = c.id AND o.status = 'PAID'
GROUP BY c.id, c.name
ORDER BY c.id;
~~~

Kết quả **mong đợi bằng phân tích**: Lan có 1 paid order/tổng 100; Minh có 0/tổng 0. Điều kiện status ở ON giữ customer chưa có paid orders; COUNT(o.id) không đếm unmatched NULL row; COALESCE chuyển aggregate NULL thành 0 cho report. Chuyển điều kiện status sang WHERE sẽ loại Minh; COUNT(*) đếm row LEFT JOIN, không số matching orders. Đây là một example trong SQL Unit, không “SQL JOIN Unit”.

### 8.4 Bộ 16 câu hỏi ôn tập minh họa

| # | Câu hỏi | Đáp án / giải thích |
|---|---|---|
| 1 | Primary key và foreign key khác nhau thế nào? | Primary key xác định row, unique và not-null; foreign key bảo vệ reference tới key hợp lệ theo schema. Không thay kiểm quyền actor. |
| 2 | SELECT không ORDER BY có bảo đảm thứ tự không? | Không; caller phải yêu cầu order nếu cần, không dựa vào thứ tự insert hoặc plan tình cờ. |
| 3 | Vì sao `x = NULL` không lọc đúng rows thiếu dữ liệu? | So sánh cho UNKNOWN, không TRUE trong WHERE; dùng `x IS NULL`. |
| 4 | LEFT JOIN khác INNER JOIN ở đâu? | LEFT giữ left rows không match, right fields là NULL; INNER chỉ giữ matches. |
| 5 | Vì sao JOIN có thể làm report bị đếm/tổng quá lớn? | One-to-many hoặc nhiều joins có thể nhân rows; xác định grain và aggregate đúng nguồn trước/ sau join. |
| 6 | Đưa `o.status='PAID'` sang WHERE trong example có gì đổi? | Unmatched row có status NULL và không qua predicate; Minh bị loại, mất yêu cầu report mọi customer. |
| 7 | COUNT(*) và COUNT(o.id) khác gì ở LEFT JOIN? | COUNT(*) đếm rows kể cả unmatched left row; COUNT(expression) bỏ NULL, nên matching non-null order IDs mới được đếm. |
| 8 | GROUP BY quyết định gì? | Grain của output groups; columns/aggregate phải phù hợp group semantics, không chỉ viết để query hết lỗi. |
| 9 | WHERE và HAVING khác gì? | WHERE lọc input rows trước grouping; HAVING lọc groups theo điều kiện sau grouping. |
| 10 | Vì sao report example dùng COALESCE? | SUM không có matching values có thể NULL; report chọn rõ 0 làm giá trị hiển thị, không thay mọi NULL thành 0 vô điều kiện. |
| 11 | UPDATE không có WHERE có rủi ro gì? | Có thể tác động mọi rows; phải xác định target/predicate, kiểm affected state và transaction scope. |
| 12 | Transaction giúp gì khi hai writes phải cùng thành công? | Gom chúng trong atomic DB boundary; lỗi/rollback không để một phần committed theo contract đó. |
| 13 | Rollback DB có tự hủy email đã gửi không? | Không; email là external side effect, cần contract/workflow riêng. Không kéo toàn bộ distributed systems vào SQL core. |
| 14 | Vì sao pre-check duplicate chưa đủ? | Request concurrent có thể cùng pass; unique constraint quyết định invariant tại DB boundary. |
| 15 | Có index luôn tốt hơn sequential scan không? | Không; selectivity/rows/workload và planner cost có thể khiến scan rẻ hơn; index có write/storage cost. |
| 16 | Muốn đánh giá query chậm cần biết gì? | Query shape, dataset/workload, plan/actual rows/timing và context; không chỉ nhìn một tên plan node. |

Bộ này phủ tám core ideas bằng recall, reasoning và example application; không claim formal assessment/mastery. Nếu editorial review phát hiện cần thêm/bớt câu để phủ scope, chỉnh theo rationale, không cố giữ 16.

### 8.5 Sources cụ thể

Root đã đọc HTTP 200 ngày 2026-10-09: [PostgreSQL 18 joins](https://www.postgresql.org/docs/18/tutorial-join.html), [aggregates](https://www.postgresql.org/docs/18/tutorial-agg.html), [transactions](https://www.postgresql.org/docs/18/tutorial-transactions.html), [constraints](https://www.postgresql.org/docs/18/ddl-constraints.html). [Tutorial index](https://www.postgresql.org/docs/18/tutorial.html) là đầu mối học sâu; index/plan/NULL details cần curator đọc đúng reference sections trước content acceptance. Source reads hỗ trợ design specimen, không thay execution của query hoặc review mọi đáp án.

Không sao chép toàn văn sources. Biên soạn explanation/rationale của NexEdu; use basis/attribution cần được ghi khi content thật được publish.

## 9. Governance và data model tối thiểu liên quan Unit

Knowledge/Content owner quản lý Nodes, membership/prerequisites và canonical Unit document. Learning quản lý lựa chọn cá nhân/hoạt động/evidence; Auth/resource/commerce/media owners giữ authority hiện hành. Không thêm service, graph DB hoặc Agent để giải quyết granularity.

Unit document chứa scope/core ideas/content/examples/reviewQuestions/references và optional exercises. Headings/anchors/questions là nội dung, không normalized graph children. Bốn Node kinds được enforce; không có field “parent Unit” làm composition tầng mới.

Module membership chứa Unit reference, purpose/context, required/optional/choice và order. Context có thể chỉ tới anchor cho focus; không chứa một “override body” hoặc copy review bank. Source references của parent chỉ giải thích target/context khi cần.

Creator resource maps Unit/Module; video lesson về equality có `PARTIAL` coverage tới Java Fundamentals và locator “object equality”/segment, không sinh Equality Node. Versioned resource/access rules hiện hành giữ authority; không thiết kế thêm thương mại ở lượt này.

Maintainer workflow: draft scope → tìm reuse → soạn core/examples/questions/sources → review rubric/độ đúng → explicit publish → report/correct. Creator đề xuất own resources/correction; quyền sửa canonical thuộc platform. Admin không tự đủ chuyên môn mọi domain; internal review level phải nói đúng.

Truy nguyên nội dung/evidence đã phát hành cần đúng definition/content đã dùng; correction không âm thầm sửa nghĩa lịch sử hoặc tự regrade. Đây là boundary correctness, không versioning/migration design. Claim có thể tham chiếu nội dung trong Unit mà không thành taxonomy; question completion/self-report không tự mastery.

## 10. Acceptance trước B1/B2 và independent review

### B1 — Bốn tầng và reuse, chưa implementation

- Chính xác ROLE/SKILL/MODULE/UNIT; composition liền cấp, multi-parent hợp lệ; Unit không chứa Unit hoặc Topic/Section graph.
- Candidate Unit đạt sáu tiêu chí granularity; same ID/body được nhiều Modules tham chiếu, parent không clone/override theory.
- Scope/context/choice/prerequisites dùng package-level identities; internal headings không thành dependency Nodes/path items.
- Examples năm domain giữ cùng semantics và có reuse matrix; language/dialect differences không bị merge cơ học.
- Registry/relationships theo owner hiện hữu; không thêm hệ thống chỉ để đổi độ lớn Unit.

### B2 — Nội dung chuẩn và chất lượng, chưa implementation

- Mỗi Unit có scope, required core ideas, explanation, examples, review bank **có đáp án/giải thích**, official sources cụ thể.
- Questions phủ core/outcomes; guideline 10–20 có rationale, không schema min/max hoặc quota chất lượng.
- Core/answers free và độc lập Creator; parent chỉ composition/context, nguồn bổ sung khi cần.
- Curator review nội dung/đáp án/refs, sự cân bằng đủ lớn-vừa trọng tâm; technical preflight không tự correctness.
- Specimen SQL đáp ứng content shape ở mức tài liệu; content acceptance thật cần đọc nguồn/kiểm ví dụ theo normal path khi execution được authorize.

Independent reviewer kiểm toàn văn theo PO Decision này, research fidelity, residual micro-Units, split/merge, internal-topic boundary, reuse không copy, câu hỏi bắt buộc và scope. **PASS cũ không tự áp dụng revision này.** Latest disposition chỉ đọc tại [Independent Review](INDEPENDENT-REVIEW.md).

Các bước B1/B2 ở đây là acceptance cho future work, không lệnh implementation. Sau design review và khi có phạm vi execution rõ mới tiếp tục từng phần bằng subagents; lượt này dừng ở tài liệu. Không triển khai JD/CV, AI Agent, interview expansion hoặc chuyển đổi dữ liệu.

## 11. Disposition của revision này

- Định nghĩa atomic/microconcept Unit trong bản trước đã bị supersede bởi quyết định PO, không dùng làm yêu cầu B1/B2.
- Audit và research mới được link tại §2; old source/runtime records vẫn là evidence có ngày, không sửa thành acceptance của target mới.
- Blueprint tập trung bốn tầng và chất lượng Unit; historical ADR/milestones/data không bị thay đổi.
- Independent review cho **revision granularity mới** đã hoàn tất: **DESIGN REVIEW PASS, không còn finding thiết kế mở**, theo [Independent Review](INDEPENDENT-REVIEW.md). Kết luận này chỉ áp dụng tài liệu; SQL specimen chưa chạy, chưa runtime/content publication/human acceptance và B1/B2 chưa triển khai.
