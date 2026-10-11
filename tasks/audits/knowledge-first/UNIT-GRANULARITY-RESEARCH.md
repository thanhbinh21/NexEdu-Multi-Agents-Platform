> **HISTORICAL AUDIT / REGISTER ONLY - final reconciliation 2026-10-10.**
> Current product direction, phase dependencies and next work package are defined only in [NexEdu Master Plan](../../../docs/roadmap/MASTER-PRODUCT-PLAN.md). Old authority/status/model/backlog statements below describe their dated scope; do not resume them. Historical technical findings, acceptance limitations and closure evidence are preserved.

# Nghiên cứu granularity của Knowledge Unit trong NexEdu

Ngày truy cập nguồn: **2026-10-09**. Phạm vi: kích thước và tính kết hợp của nội dung trong mô hình `Role → Skill → Module → Unit`. Đây là research note; không phải ADR, implementation authorization, migration plan, coverage claim hoặc evidence về hiệu quả học tập.

## Kết luận

**Quyết định PO:** knowledge graph NexEdu có đúng bốn tầng `Role → Skill → Module → Unit`. `Unit` là một gói học cốt lõi có nội dung đáng kể và có thể tái sử dụng độc lập, ví dụ Python Fundamentals, Java Fundamentals, SQL, Docker, Software Testing, Performance Fundamentals, ML Fundamentals và LLM Applications. Unit không phải một khái niệm, cú pháp, hàm hay API nhỏ. Vòng lặp, `hashCode`, `JOIN` và các khái niệm cùng loại là mục/tiểu mục nội bộ, không thành graph node hoặc tầng thứ năm.

Đây là **quyết định granularity riêng của NexEdu**, không phải chuẩn kích thước do taxonomy bên ngoài quy định. CS2023 tổ chức curriculum; SFIA mô tả năng lực nghề nghiệp; Microsoft Learn dùng path/module/unit cho trải nghiệm học của họ. Các nguồn này giúp kiểm tra coverage, scope và cách đóng gói, không nên nhập cơ học thuật ngữ hoặc kích thước node.

Mỗi Unit cần có scope, required core ideas, explanation và examples, các câu hỏi ôn tập quan trọng có lời giải/giải thích (khoảng 10–20 là gợi ý, không quota), cùng official deep references. Unit không được rộng tới mức gom chủ đề không liên quan hoặc che giấu nhiều gói học độc lập.

## Nguồn chính thức và quan sát

Các dòng sau ghi **quan sát từ nguồn**, tách khỏi quyết định NexEdu.

| Nguồn; truy cập 2026-10-09 | Quan sát | Giới hạn áp dụng |
|---|---|---|
| [ACM/IEEE-CS/AAAI CS2023 — Final Report](https://csed.acm.org/final-report/) và [Knowledge Areas](https://csed.acm.org/knowledge-areas/), HTTP 200 | Mục lục report tách Knowledge Model/Body of Knowledge, Knowledge Areas, Table of Core Topics, Curricular Packaging Examples và Competency Framework. Knowledge Areas liệt kê Data Management, Software Engineering, AI, Security và các lĩnh vực khác. | Đây là hướng dẫn chương trình CS bậc đại học và curricular coverage, không phải catalog tự học. Curricular topic/unit không đồng nghĩa gói Unit NexEdu. Trang `/knowledge-units/` trả HTTP 404. [Data Management](https://csed.acm.org/data-management/) trả 200 nhưng phần trang truy cập được chủ yếu cung cấp đầu mối area/version; không khẳng định đã đọc toàn bộ CS2023 taxonomy, NexEdu coverage hoặc conformance. |
| [SFIA 9 — Skills directory](https://sfia-online.org/en/sfia-9/skills), [How SFIA works](https://sfia-online.org/en/about-sfia/how-sfia-works) và [Data engineering](https://sfia-online.org/en/sfia-9/skills/data-engineering), HTTP 200 | SFIA tách professional skills khỏi levels of responsibility. Skill được dùng trong bối cảnh trách nhiệm; không phải tất cả skill đều được mô tả ở đủ cả bảy mức. Data engineering liên kết tới levels và các kỹ năng như Data management/Machine learning. | Framework năng lực nghề nghiệp, không phải syllabus hoặc lesson. Có thể tham khảo khi định nghĩa Role/Skill; không biến skill thành lesson Unit, không suy mastery từ completion, không sao chép dataset/content. SFIA nêu sử dụng framework theo license; phải kiểm tra điều khoản trước khi phân phối nội dung/dữ liệu của họ. |
| [Microsoft Learn Training](https://learn.microsoft.com/en-us/training/) và [FAQ](https://learn.microsoft.com/en-us/training/support/faq), HTTP 200; [Learning Path: Write your first code using C#](https://learn.microsoft.com/en-us/training/paths/get-started-c-sharp-part-1/) và [Module: Write your first C# code](https://learn.microsoft.com/en-us/training/modules/csharp-write-first/), HTTP 200 | Microsoft gọi cấu trúc là learning paths, modules, units. Path ví dụ có 4 modules; module mẫu có 8 units, objectives/prerequisites, mục nội dung ngắn, exercise/challenge, assessment và summary. FAQ định nghĩa path là collection of modules; completion/knowledge check là semantics trong sản phẩm Microsoft Learn. | Chữ “unit” của Microsoft là mảnh nội dung bên trong module, trái với Unit package-level của NexEdu. Mẫu này có thể gợi ý section/exercise bên trong NexEdu Unit; không nhập cấu trúc hoặc achievement semantics của họ. |
| [Python 3.14.8 Tutorial — Data Structures](https://docs.python.org/3/tutorial/datastructures.html) và [Python Tutorial](https://docs.python.org/3/tutorial/), HTTP 200 | Một chủ đề đáng kể “Data Structures” có các phần lists, tuples/sequences, sets, dictionaries và looping techniques. Chi tiết cú pháp được giải thích/minh họa trong chương/phần. | Tài liệu kỹ thuật, không phải taxonomy nghề nghiệp. Nó minh họa looping có thể là phần trong gói/chương chứ không đòi graph node riêng. Python Tutorial hướng tới người đã biết lập trình; không suy đây là curriculum beginner tổng quát. |
| [Java SE 21 Documentation](https://docs.oracle.com/en/java/javase/21/), HTTP 200 | Tài liệu nhóm Language, Core Libraries và API/reference theo khu vực; API reference có thể đi sâu tới class/method contracts. | API/method là nguồn sâu cho nội dung, không buộc mỗi method thành knowledge node. Java SE docs không phải curriculum duy nhất cho Java Fundamentals. |
| [PostgreSQL 18 Tutorial](https://www.postgresql.org/docs/current/tutorial.html), HTTP 200; trang hiển thị PostgreSQL 18.6 | Tutorial nhóm khái niệm quan hệ qua truy vấn, join, aggregate, update, transaction, window functions; reference riêng đi sâu cú pháp/chức năng. | `JOIN` có thể là nội dung trong SQL Unit; “SQL” là package độc lập. Nội dung PostgreSQL-specific phải ghi scope, không giả định SQL portable. URL `current` đổi theo phát hành; lưu version/ngày truy cập. |
| [Docker Docs — Get started](https://docs.docker.com/get-started/), redirect tới [Build and share a containerized application](https://docs.docker.com/get-started/tutorials/run-an-app/), HTTP 200 | Tài liệu có tutorial/workflow về xây dựng và chia sẻ ứng dụng containerized; navigation phân biệt guides, manuals, reference. | Tên tutorial không quyết định kích thước NexEdu Unit. Workflow đáng kể có thể là nguồn để xét package coherence; một Dockerfile directive/lệnh CLI vẫn có thể chỉ là content. Trang động giới hạn quan sát ở title/navigation. |
| [scikit-learn 1.9.1 User Guide](https://scikit-learn.org/stable/user_guide.html), HTTP 200 | User Guide chia supervised learning, unsupervised learning, dataset transformations, model selection và preprocessing thành sections/subsections. | Tài liệu của một thư viện ML, không phải toàn bộ syllabus Machine Learning. Cho thấy một lĩnh vực rộng có thể chứa nhiều nội dung; không bắt mọi section thành Unit. `stable` là alias thay đổi. |
| [OpenAI API Documentation — Text generation](https://developers.openai.com/api/docs/guides/text), HTTP 200 sau redirect từ `platform.openai.com/docs/guides` | Trang hiện hành phân loại guides theo capability/use case (text, tools, audio, production) và tách API reference. | Đây là docs của một nền tảng/API, không đại diện toàn ngành LLM. Nó có thể làm official deep reference cho phần phù hợp; một endpoint hay prompt technique không tự thành Unit. Redirect làm đổi URL nguồn sang `developers.openai.com`. |

### Giới hạn truy cập

- Các trang đánh dấu HTTP 200 đã trả response thành công trực tiếp qua `Invoke-WebRequest` ngày 2026-10-09. Với trang động, quan sát có thể chỉ giới hạn ở title/navigation/text công khai.
- `https://csed.acm.org/knowledge-units/` trả 404; thay bằng Final Report/index và Knowledge Areas, không dựa URL lỗi.
- Hai URL thử Microsoft `/training/modules/describe-cloud-computing/` và `/training/paths/describe-cloud-computing/` trả 404; đã dùng C# path/module khác và xác nhận HTTP 200.
- DeepLearning.AI URL thử trả 308 trong lần truy cập; không dùng làm evidence. OpenAI guide đã trả HTTP 200 sau redirect; quan sát giới hạn ở title/navigation công khai.

## Observation khác với lựa chọn NexEdu

### Đọc sâu ACM CS2023 Knowledge Model — root bổ sung

Root tải và trích text trong bộ nhớ từ [Introduction to Knowledge Model, final report PDF](https://csed.acm.org/wp-content/uploads/2024/04/1.3-Introduction-to-Knowledge-Model.pdf), HTTP 200, 291091 bytes, ngày 2026-10-09. Không cài PDF library hoặc lưu PDF. Phần đọc được ở trang 1 và 5–7 nêu:

- Knowledge area gồm related knowledge units; knowledge unit gồm related topics cùng learning outcomes cho các topics đó. Learning outcomes phục vụ assessment.
- Topics có phân loại core/non-core; thứ tự đánh số không biểu thị dependency hoặc thứ tự học.
- Một course có thể lấy nội dung từ nhiều knowledge areas. Gợi ý packaging được mô tả là suggestive, không prescriptive, để chương trình thích ứng với nhu cầu/resources/constraints.
- Khi topic dùng ở nhiều areas, có các cross-references và primary repository; các context có thể trình bày góc nhìn khác nhau.

**Áp dụng đề xuất:** NexEdu Unit cần nhiều ý liên quan + mục tiêu rõ; giữ core và nguồn chuẩn tại một nơi, references/context ở Module; không lấy thứ tự headings làm graph prerequisite. **Không áp dụng máy móc:** không thêm Knowledge Area/Topic tầng 5/6, không dùng giờ giảng hoặc số topics của ACM làm quota NexEdu, không claim đã đọc toàn bộ Body of Knowledge hay đạt curriculum conformance.


| Khía cạnh | Nguồn quan sát được | Lựa chọn NexEdu |
|---|---|---|
| Taxonomy | CS2023 có Knowledge Areas/Core Topics/curricular packaging; SFIA có professional skills/levels; Microsoft có path/module/unit. “Unit” không có một kích thước chuẩn xuyên hệ thống. | Giữ đúng bốn loại `Role`, `Skill`, `Module`, `Unit`. Unit viết hoa là package thấp nhất trong graph; các mục nội dung nhỏ không phải node. |
| Kích thước | Chương trình, framework nghề nghiệp và tài liệu/tutorial phân đoạn theo mục đích riêng. Reference có thể đi tới API/method. | Unit là gói cốt lõi có thể học/chọn/tái dùng độc lập; không atomic hóa thành khái niệm/hàm/API. Concepts, syntax, examples, practice và review questions ở trong Unit. |
| Bao gói | Curriculum có topic/packaging; Microsoft gom modules vào path và units vào module; SFIA mô tả năng lực chứ không bài dạy. | Role gom Skills; Skill gom Modules; Module gom Units theo scope/outcome. Không chia theo độ dài trang, số nguồn hoặc topology vendor. |
| Reuse | Tài liệu có thể tham chiếu từ nhiều tutorial/course; cùng chủ đề có nhiều context/version. | Dùng lại một Unit khi scope/outcome thật sự tương hợp. Giữ technology/version facets để tránh gộp hai nghĩa khác nhau. |
| Học liệu | Một Microsoft module có objectives, prerequisites, units, exercise/challenge/assessment/summary; Python/PostgreSQL gom mục nhỏ trong tutorial. | Mỗi Unit có scope, required ideas, explanation, examples, answered/explained review questions, official deep references. Khoảng 10–20 câu là gợi ý coverage, không quota hay proxy chất lượng. |

## Rubric coherence và split/merge

### Tạo Unit

Tạo Unit khi các điều kiện sau cùng đúng:

1. **Scope có ranh giới:** nói được gồm gì/không gồm gì; ghi technology/version-specific phần nào.
2. **Là package có nghĩa:** người học có thể chọn và học nó như một phần kiến thức cốt lõi độc lập. Tên ở cấp package/lĩnh vực/khả năng, không phải một cú pháp/API đơn.
3. **Các ý cốt lõi liên kết:** chúng cùng hỗ trợ outcome hoặc giải thích một chủ đề/hệ thống; bỏ một ý làm package thiếu hụt.
4. **Dạy và ôn được trong một gói:** explanation/examples không thành danh sách vô hạn; review questions kiểm tra được trọng tâm.
5. **Có lý do đứng độc lập/tái dùng:** không tồn tại chỉ vì Module hiện tại tình cờ chia nội dung nhỏ.
6. **Có nguồn đủ sâu:** official references đủ cụ thể để kiểm chứng từng core idea; có thể dùng nhiều nguồn, version và ngày truy cập.

Không tạo Unit chỉ cho loop, `hashCode`, SQL `JOIN`, hàm, class, endpoint, flag, CLI command, thuật ngữ, câu hỏi phỏng vấn hoặc một bài blog. Chúng là section/concept/example/source locator trừ khi có một năng lực/package lớn hơn độc lập phù hợp với bốn tầng.

### Tách khi

- Hai nhóm có outcome/scope riêng và người học hợp lý có thể chỉ cần một nhóm.
- Package kết hợp công nghệ/assumption không tương thích; hoặc nội dung phần lớn chỉ đúng với một technology/version trong khi tên hàm ý portability.
- Không thể liệt kê hữu hạn required core ideas; câu hỏi review không thể bám outcome; references chỉ còn trỏ tới catalog tổng quát.
- Package có nhánh với prerequisite/context khác nhau đến mức không còn câu trả lời gọn cho “Unit này dạy gì?”.

Ví dụ: nếu Java Fundamentals chứa cả Java language fundamentals lẫn Spring Boot application development thành hai khối tự học độc lập, xem xét Module riêng dưới Skill thích hợp; không tách từng `hashCode`, annotation hay endpoint thành Unit. SQL và PostgreSQL-specific details có thể cần package riêng nếu outcomes không còn portable. Đây là cách áp rubric, không phải audit corpus hiện có.

### Gộp khi

- Các Unit chỉ khác alias/version nhưng có scope/outcome như nhau, hoặc một Unit quá nhỏ để có giá trị độc lập.
- Các node hiện tại là concepts nội bộ cần nhau để thành package coherent; giữ chúng làm headings/keywords/content anchors bên trong Unit.
- Việc tách bắt người học chọn các mẩu vụn hoặc dựng prerequisites giả giữa các phần cơ bản của cùng package.

Trước khi merge, giữ source lineage và khác biệt scope/version/technology. Tên giống nhau không chứng minh nội dung trùng; merge package không có nghĩa xóa section hoặc history.

## Ví dụ độ lớn theo domain

Các ví dụ minh họa package-level theo quyết định PO, không phải catalog đã review/publish. Không cần mọi domain có số Unit hoặc độ dài đồng đều.

| Domain | Unit package-level có thể phù hợp | Nội dung có thể ở bên trong Unit |
|---|---|---|
| Backend | Python Fundamentals; Java Fundamentals; SQL; Software Testing; Performance Fundamentals | loops/dictionaries/exceptions; `equals`/`hashCode`; `JOIN`/index/transaction; assertion/mock/fixture; latency/throughput/profiling. Tách framework/runtime khi scope/outcome độc lập. |
| Frontend | JavaScript/TypeScript Fundamentals; Browser and DOM Fundamentals; React Fundamentals; Web Accessibility Fundamentals | closures/event loop; event bubbling; hook/state/API details; semantic elements/keyboard behavior. Không biến từng Hook thành Unit. |
| AI/ML | ML Fundamentals; Deep Learning Fundamentals; LLM Applications; Evaluation and Safety for LLM Applications | split/loss/gradient; tokenizer/attention; prompt/context/structured outputs/tool invocation; evaluation/refusal/injection testing. Tách nếu outcomes/prerequisites/evidence khác đáng kể. |
| DevOps/Platform | Linux Fundamentals; Docker; CI/CD Fundamentals; Kubernetes Fundamentals; Observability Fundamentals | shell loops, Dockerfile directives, image layers, một Kubernetes resource kind, alert syntax. Workflow vận hành có thể là Unit; lệnh riêng là nội dung. |
| Data | SQL; Data Modeling Fundamentals; Data Engineering Fundamentals; Analytics Fundamentals | `JOIN`, normalization, một ETL operator, null handling, một chart type. Tách SQL khỏi database administration khi outcome không còn chung. |

“Fundamentals” không phải nhãn bắt buộc; chọn tên đúng scope thực tế. Không dùng ví dụ này để tuyên bố coverage đầy đủ nghề/domain.

## Hình dạng nội dung của Unit

- **Tên và scope:** package, biên giới, prerequisites/technology context khi cần.
- **Required core ideas:** danh sách nội bộ hữu hạn, gắn với outcome, không tạo node cho mỗi idea.
- **Explanation:** diễn giải mối quan hệ giữa các ý, misconceptions/tradeoffs khi phù hợp.
- **Examples:** ví dụ hoàn chỉnh với expected behavior/input-output khi domain hỗ trợ; ghi version/runtime nếu ảnh hưởng kết quả.
- **Important review questions:** khoảng 10–20 là gợi ý; câu hỏi có đáp án/giải thích, phủ scope và ưu tiên giải thích/áp dụng. Không bắt đủ quota nếu gói nhỏ hơn hoặc ít câu sâu hơn là đủ.
- **Official deep references:** official tutorials/reference chapters/API/specs gắn với nội dung chúng hỗ trợ; ghi tổ chức, URL, version/release hoặc ngày truy cập cho `current`/`stable`. Dùng nhiều nguồn khi một vendor không phủ hết scope.

Reviewer cần trả lời được: “Gói này giúp người học hiểu/giải thích/làm được gì, gồm ý thiết yếu nào, và phần nào ngoài scope?” mà không phải diễn giải lại thành danh sách khái niệm rời.

## Điều chỉnh cần phản ánh vào blueprint

1. Thay cách gọi Unit là “knowledge atom”/“learning atom” và quy tắc một learning question đơn bằng định nghĩa package-level ở đầu research này.
2. Giữ chính xác bốn node types `ROLE`, `SKILL`, `MODULE`, `UNIT`; không thêm Topic/Concept/Section node hoặc tầng thứ năm. Concepts/sections là nội dung nội bộ Unit.
3. Blueprint `KF-F03` nói Java có nhiều Unit gộp topic rộng và gợi ý tách theo learning question. Thay hướng đó bằng rubric coherence/independent-package: có thể merge các Unit concept-level hoặc split catch-all nếu scope/outcome tách rời. Độ rộng tự nó không chứng minh phải chia nhỏ.
4. Dùng source bên ngoài để củng cố scope, examples và correctness; không nhập nguyên taxonomy, completion semantics, assessment model, license content hoặc product terms.
5. Note không audit lại corpus, xác nhận coverage Java/SQL/AI, đổi API/schema, xóa historical evidence hay authorize stage. Audit candidate Units cần work item được scope riêng.

## Tiêu chí rà soát về sau

Với từng candidate, ghi package name; scope/in-scope/out-of-scope và technology/version context; package outcomes và required core ideas; lý do có thể học/reuse độc lập; examples/review questions có lời giải; official refs gắn với phần được hỗ trợ; phần shared và phần khác nghĩa; cùng split/merge rationale không dựa vào row/topic/question count.

Pass về granularity chỉ nghĩa là package đủ đáng kể và coherent. Điều đó không tự chứng minh correctness, career completeness, learning effectiveness, mastery, credential hoặc human validation.
