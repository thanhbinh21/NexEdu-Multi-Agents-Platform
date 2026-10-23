import type { KnowledgeLearningReference, KnowledgeSource, KnowledgeSourceType } from '../../packages/types/src/knowledge-foundation.js';

// Editorial selection is documented in docs/evidence/knowledge-first/learning-references/.
// Sources remain in the single registry. Coverage/order belongs to Unit content, not graph Nodes.
export const LEARNING_SOURCES: KnowledgeSource[] = [];
export const UNIT_LEARNING_REFERENCES: Record<string, KnowledgeLearningReference[]> = {};
function add(unit: string, id: string, title: string, organization: string, url: string, type: KnowledgeSourceType,
  language: 'en' | 'vi', supports: string, coreIdeaIds: string[], section?: string) {
  const sourceId = `src.learn.${id}`;
  if (!LEARNING_SOURCES.some(source => source.id === sourceId)) LEARNING_SOURCES.push({
    id: sourceId, title, organization, url, type, language, category: 'KNOWLEDGE',
    accessedAt: '2026-10-09', version: 'Public content reviewed 2026-10-09; living material unless title specifies a release',
    useBasis: 'Outbound learning reference only. No external text, examples, media, captions, or artwork reproduced. Source authors retain their rights; this link does not imply endorsement or permission to reuse assets.',
  });
  (UNIT_LEARNING_REFERENCES[unit] ??= []).push({ sourceId, supports, coreIdeaIds, ...(section ? { section } : {}) });
}

add('java-fundamentals','java-basics','Java Programming MOOC: Programming Basics','University of Helsinki','https://java-programming.mooc.fi/part-1','TUTORIAL','en',
  'Bài học và ví dụ về biến, phép tính và điều kiện. Khóa legacy không còn cập nhật; dùng cho khái niệm nền tảng, đối chiếu Java SE 21 cho behavior/API mới. Một số bài tập cần login.', ['jf.types']);
add('java-fundamentals','java-objects','Java Programming MOOC: Object-Oriented Programming','University of Helsinki','https://java-programming.mooc.fi/part-4','TUTORIAL','en',
  'Ví dụ lớp, đối tượng, danh sách objects và đọc file. Khóa legacy không còn được bảo trì; phần bài tập có thể cần account, không dùng làm chuẩn cho API Java mới.', ['jf.objects','jf.collections','jf.failures']);
add('go-fundamentals','go-values','Go by Example: Structs','Mark McGranaghan and Eli Bendersky','https://gobyexample.com/structs','TUTORIAL','en',
  'Ví dụ có chú thích về struct, tạo giá trị, truy cập trường và con trỏ. Dùng để hiểu mô hình dữ liệu cơ bản; slice và map có các bài riêng trên cùng tutorial.', ['go.values']);
add('go-fundamentals','go-errors','Go by Example: Errors','Mark McGranaghan and Eli Bendersky','https://gobyexample.com/errors','TUTORIAL','en',
  'Ví dụ có chú thích về trả lỗi tường minh, sentinel error và wrapping. Kiểm tra phiên bản Go khi dùng API mới trong các ví dụ trên trang.', ['go.errors']);
add('go-fundamentals','go-concurrency','Go by Example: Goroutines','Mark McGranaghan and Eli Bendersky','https://gobyexample.com/goroutines','TUTORIAL','en',
  'Ví dụ gọi hàm trực tiếp rồi chạy bằng goroutine minh họa concurrent execution và thời điểm chờ. Khởi chạy goroutine không chứng minh chương trình không có race.', ['go.concurrent']);
add('python-fundamentals','python-control','Python 3.14: More Control Flow Tools','Python Software Foundation','https://docs.python.org/3.14/tutorial/controlflow.html','TUTORIAL','en',
  'Ví dụ về vòng lặp, range, định nghĩa hàm và đối số. Phù hợp để thử từng ví dụ sau khi đọc nội dung cốt lõi; đây không phải tài liệu cho mọi thư viện Python.', ['py.iteration','py.functions']);
add('python-fundamentals','python-cs50','CS50P Lecture 0: Functions, Variables','David J. Malan / Harvard CS50','https://www.youtube.com/watch?v=JP7ITIXGpHk','VIDEO','en',
  'Video tiếng Anh giải thích hàm, đối số, return values và biến qua ví dụ Python. Đã đối chiếu transcript Harvard và Python docs; bài năm 2022, chỉ bao phủ phần hàm/biến của Unit.', ['py.names','py.functions'], '07:09 side effects; 14:47 return values; 40:28 named parameters; 1:40:19 scope');
Object.assign(LEARNING_SOURCES.find(source => source.id === 'src.learn.python-cs50')!, { durationSeconds: 6338,
  version: 'CS50P 2022 Lecture 0; English Harvard subtitles inspected 2026-10-09' });
Object.assign(UNIT_LEARNING_REFERENCES['python-fundamentals'].at(-1)!, { startSeconds: 28, endSeconds: 6337 });
// Explanation before technical lookup; VIDEO does not receive automatic priority elsewhere.
UNIT_LEARNING_REFERENCES['python-fundamentals'].reverse();
add('typescript-fundamentals','ts-everyday','TypeScript Handbook: Everyday Types','Microsoft','https://www.typescriptlang.org/docs/handbook/2/everyday-types.html','TUTORIAL','en',
  'Ví dụ về inference, object và union types. TypeScript kiểm tra khi biên dịch; trang này không thay thế validation dữ liệu JSON lúc chạy.', ['ts.structural','ts.unions','ts.runtime']);
add('typescript-fundamentals','ts-narrowing','TypeScript Handbook: Narrowing','Microsoft','https://www.typescriptlang.org/docs/handbook/2/narrowing.html','TUTORIAL','en',
  'Theo dõi control flow và type guards qua ví dụ để hiểu union narrowing, phân biệt kiểm tra kiểu tĩnh với kiểm tra giá trị lúc chạy.', ['ts.unions','ts.runtime']);
add('csharp-dotnet-fundamentals','csharp-types','C# type system','Microsoft Learn','https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/types/','TUTORIAL','en',
  'Giải thích kiểu giá trị, kiểu tham chiếu, khai báo và thiết kế dữ liệu C#. Dùng cùng ví dụ của Unit để hiểu khác biệt về sao chép và tham chiếu.', ['cs.types','cs.null']);
add('csharp-dotnet-fundamentals','csharp-async','Asynchronous programming with async and await','Microsoft Learn','https://learn.microsoft.com/en-us/dotnet/csharp/asynchronous-programming/','TUTORIAL','en',
  'Ví dụ task và async/await giải thích luồng chờ I/O và truyền lỗi. Không suy ra async tự làm tính toán CPU song song.', ['cs.async']);
add('web-platform-fundamentals','web-events','Event bubbling','MDN contributors','https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Scripting/Event_bubbling','TUTORIAL','en',
  'Thực hành event handlers, bubbling và delegation bằng ví dụ trình duyệt; giúp hiểu cách tương tác DOM thay đổi trạng thái giao diện.', ['web.events']);
add('web-platform-fundamentals','web-fetch','Using the Fetch API','MDN contributors','https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch','TUTORIAL','en',
  'Ví dụ fetch, Request/Response và xử lý HTTP errors. Fetch không tự reject chỉ vì status 404/500; đọc kỹ kiểm tra response.ok.', ['web.lifecycle']);
add('react-fundamentals','react-state','State: A Component’s Memory','React contributors','https://react.dev/learn/state-a-components-memory','TUTORIAL','en',
  'Ví dụ tương tác giải thích state, re-render và sự khác biệt với biến cục bộ. Thử thay đổi ví dụ để quan sát trạng thái từng component.', ['react.state']);
add('react-fundamentals','react-effects','You Might Not Need an Effect','React contributors','https://react.dev/learn/you-might-not-need-an-effect','TUTORIAL','en',
  'So sánh các ví dụ xử lý sự kiện, tính dữ liệu khi render và đồng bộ hệ thống ngoài; giúp tránh dùng Effect cho mọi thay đổi state.', ['react.effects']);
add('nodejs-backend-fundamentals','js-async','Async/await','Ilya Kantor / javascript.info','https://javascript.info/async-await','TUTORIAL','en',
  'Ví dụ async trả Promise, await và try/catch giải thích cơ chế chờ và truyền lỗi. Một số ví dụ dùng API trình duyệt; áp dụng nguyên lý Promise cho Node.js.', ['node.async','node.errors']);
add('nodejs-backend-fundamentals','node-http','Anatomy of an HTTP Transaction','Node.js contributors','https://nodejs.org/en/learn/http/anatomy-of-an-http-transaction','TUTORIAL','en',
  'Xây dựng HTTP server, đọc request stream và tạo response qua ví dụ Node.js. Đây là cơ chế HTTP nền tảng, không tự cung cấp schema validation hoặc production hardening.', ['node.boundary','node.errors']);
add('http-api-fundamentals','http-overview','Overview of HTTP','MDN contributors','https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview','ARTICLE','en',
  'Giải thích client, server, proxy, requests/responses và HTTP messages bằng luồng cụ thể. Tra cứu RFC 9110 cho các quy tắc method và retry chính xác.', ['http.methods','http.status','http.representations']);
add('http-api-fundamentals','http-idempotency','RFC 9110: Common Method Properties','IETF HTTP Working Group','https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2','DOCUMENTATION','en',
  'Tra cứu Safe Methods và Idempotent Methods để quyết định retry. PUT là idempotent theo semantics; POST không tự có tính chất này.', ['http.methods','http.idempotency'], 'Sections 9.2.1–9.2.2');
add('sql','sqlbolt-select','SQLBolt: SELECT queries 101','SQLBolt','https://sqlbolt.com/lesson/select_queries_introduction','TUTORIAL','en',
  'Bài giải thích SELECT có bài tập tương tác và phản hồi kết quả. Tiếp tục bài constraints để luyện lọc dữ liệu trước khi học joins.', ['sql.query']);
add('sql','sqlbolt-joins','SQLBolt: Multi-table queries with JOINs','SQLBolt','https://sqlbolt.com/lesson/select_queries_with_joins','TUTORIAL','en',
  'Ví dụ và bài tập nối bảng giải thích dữ liệu liên quan qua khóa; không thay thế phần NULL và transaction riêng của Unit.', ['sql.relational','sql.query']);
add('sql','sql-aggregate','PostgreSQL 18: Aggregate Functions','PostgreSQL Global Development Group','https://www.postgresql.org/docs/18/tutorial-agg.html','TUTORIAL','en',
  'Ví dụ max, count, GROUP BY và HAVING giúp phân biệt lọc hàng trước tổng hợp với lọc nhóm sau tổng hợp. Cú pháp ví dụ dùng PostgreSQL 18.', ['sql.aggregate']);
add('sql','sql-transaction','PostgreSQL 18: Transactions','PostgreSQL Global Development Group','https://www.postgresql.org/docs/18/tutorial-transactions.html','TUTORIAL','en',
  'Ví dụ chuyển tiền giữa các tài khoản giải thích atomicity, BEGIN/COMMIT/ROLLBACK và savepoints. Isolation và dialect cụ thể cần tra cứu sâu hơn.', ['sql.transactions']);
add('sql','sql-null','PostgreSQL 18: Comparison Functions and Operators','PostgreSQL Global Development Group','https://www.postgresql.org/docs/18/functions-comparison.html','DOCUMENTATION','en',
  'Ví dụ NULL, IS NULL và IS DISTINCT FROM giải thích unknown trong so sánh. Không viết = NULL; đọc phần row-valued comparisons khi dùng bản ghi nhiều trường.', ['sql.null']);
add('data-modeling-fundamentals','er-design','Designing an ER Diagram','Mike Dane / Giraffe Academy','https://www.giraffeacademy.com/databases/sql/designing-an-er-diagram/','TUTORIAL','en',
  'Đọc yêu cầu công ty và mô hình branch, employee, client, supplier để xác định entities, keys và cardinality. Nội dung HTML đã đọc; video đi kèm chưa được review.', ['dm.entities','dm.relationships']);
add('data-modeling-fundamentals','normalization','Database Normalization','StudyTonight','https://www.studytonight.com/dbms/database-normalization.php','ARTICLE','en',
  'Giải thích insertion/update/deletion anomalies và các normal forms qua ví dụ. Dùng phần 1NF–3NF cho nền tảng; đây là nguồn giải thích bổ sung, không phải đặc tả SQL.', ['dm.normalization','dm.tradeoffs'], 'Anomalies and 1NF–3NF');
add('software-testing','test-pyramid','The Practical Test Pyramid','Ham Vocke / Martin Fowler','https://martinfowler.com/articles/practical-test-pyramid.html','ARTICLE','en',
  'Ví dụ unit, integration và E2E cùng fixtures/test doubles giúp chọn phạm vi kiểm thử. Pyramid là heuristic theo ngữ cảnh, không ép một tỷ lệ test cố định.', ['test.behavior','test.scope','test.isolation','test.doubles']);
add('software-testing','test-e2e-cost','Just Say No to More End-to-End Tests','Google Testing Blog','https://testing.googleblog.com/2015/04/just-say-no-to-more-end-to-end-tests.html','ARTICLE','en',
  'Giải thích tốc độ, độ ổn định và chi phí chẩn đoán của E2E tests. Tiêu đề mang tính tranh luận; vẫn giữ E2E cho các hành trình quan trọng, không hiểu là cấm E2E.', ['test.scope','test.limits']);
add('software-security-fundamentals','security-authz','Authorization Cheat Sheet','OWASP Foundation','https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html','ARTICLE','en',
  'Phân biệt authentication với authorization, deny by default và kiểm tra quyền trên từng request/resource. Áp dụng nguyên tắc least privilege vào ví dụ của Unit.', ['sec.authz']);
add('software-security-fundamentals','security-sqli','SQL Injection Prevention Cheat Sheet','OWASP Foundation','https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html','ARTICLE','en',
  'Ví dụ parameterized queries/prepared statements giải thích phòng SQL injection. Không coi escaping hoặc input validation là biện pháp duy nhất cho mọi context.', ['sec.injection']);
add('docker','docker-run','Build and share a containerized application','Docker','https://docs.docker.com/get-started/tutorials/run-an-app/','TUTORIAL','en',
  'Thực hành image, container, port, Compose, build và chia sẻ image. Cần Docker Desktop/Git; bước push cần Docker Hub account. Bài này không dạy đầy đủ hardening production hay volume persistence.', ['docker.image','docker.build','docker.network']);
add('docker','docker-build','Building best practices','Docker','https://docs.docker.com/build/building/best-practices/','DOCUMENTATION','en',
  'Tra cứu build context, .dockerignore, cache và multi-stage builds để xây image nhỏ và tái lập tốt hơn. Kiểm tra base image và secrets theo môi trường.', ['docker.build']);
add('cloud-fundamentals','cloud-vi','Điện toán đám mây là gì','Microsoft Learn','https://learn.microsoft.com/vi-vn/training/modules/describe-cloud-compute/3-what-cloud-compute','TUTORIAL','vi',
  'Giới thiệu ngắn bằng tiếng Việt về compute, storage, network theo nhu cầu và khả năng mở rộng. Chỉ dùng để hiểu định nghĩa; không bao phủ security, pricing hoặc reliability.', ['cloud.models','cloud.elasticity']);
add('cloud-fundamentals','cloud-responsibility','Describe the shared responsibility model','Microsoft Learn','https://learn.microsoft.com/en-us/training/modules/describe-cloud-compute/4-describe-shared-responsibility-model','TUTORIAL','en',
  'Ví dụ database managed so với database tự cài trên VM giải thích trách nhiệm provider/customer trong IaaS, PaaS, SaaS và quyền truy cập. Phân chia cụ thể phụ thuộc dịch vụ.', ['cloud.models','cloud.identity']);
add('cicd-fundamentals','ci-fowler','Continuous Integration','Martin Fowler','https://martinfowler.com/articles/continuousIntegration.html','ARTICLE','en',
  'Theo dõi ví dụ thay đổi tính năng, pull, build/test và tích hợp thường xuyên để hiểu CI và fast feedback. CI không chỉ là bật một CI server.', ['cicd.integration']);
add('cicd-fundamentals','cicd-definitions','Continuous integration vs delivery vs deployment','Atlassian','https://www.atlassian.com/continuous-delivery/principles/continuous-integration-vs-delivery-vs-deployment','ARTICLE','en',
  'So sánh CI, continuous delivery và continuous deployment, phân biệt khả năng release với việc tự động deploy. Không coi bài này là hướng dẫn rollback hoặc artifact provenance đầy đủ.', ['cicd.integration']);
add('cicd-fundamentals','cicd-node','Building and testing Node.js','GitHub','https://docs.github.com/en/actions/use-cases-and-examples/building-and-testing/building-and-testing-nodejs','TUTORIAL','en',
  'Ví dụ workflow GitHub Actions cho build/test Node.js. Dùng để thử pipeline cơ bản; các bước promotion, secrets và rollback cần thiết kế riêng.', ['cicd.integration']);
add('kubernetes-fundamentals','k8s-deploy','Using kubectl to Create a Deployment','Kubernetes contributors','https://kubernetes.io/docs/tutorials/kubernetes-basics/deploy-app/deploy-intro/','TUTORIAL','en',
  'Thực hành Deployment với kubectl, quan sát Pods và controller duy trì desired state. Cần cluster, kubectl và shell POSIX; chú ý kiến trúc CPU/image.', ['k8s.state','k8s.workload']);
add('kubernetes-fundamentals','k8s-service','Using a Service to Expose Your App','Kubernetes contributors','https://kubernetes.io/docs/tutorials/kubernetes-basics/expose/expose-intro/','TUTORIAL','en',
  'Ví dụ Service, labels/selectors và NodePort giải thích truy cập ứng dụng khi Pod thay đổi. Cần app của bài trước; Docker Desktop/minikube có thể cần tunnel.', ['k8s.service']);
add('data-engineering-fundamentals','de-ingestion','Data Engineering Zoomcamp: Data Ingestion','DataTalks.Club contributors','https://github.com/DataTalksClub/data-engineering-zoomcamp/blob/main/01-docker-terraform/05-data-ingestion.md','TUTORIAL','en',
  'Bài thực hành khám phá NYC taxi CSV, định nghĩa kiểu dữ liệu và nạp PostgreSQL. Ví dụ Python/PostgreSQL, không phải khóa tổng quát cho mọi pipeline.', ['de.flow']);
add('data-engineering-fundamentals','de-backfill','Data Engineering Zoomcamp: Scheduling and Backfills','DataTalks.Club contributors','https://github.com/DataTalksClub/data-engineering-zoomcamp/blob/main/02-workflow-orchestration/08-scheduling-and-backfills.md','TUTORIAL','en',
  'Ví dụ lên lịch workflow và chạy backfill theo phạm vi ngày. Bài dùng Kestra; phân biệt chạy lại với bảo đảm ghi dữ liệu idempotent.', ['de.replay','de.operations']);
add('data-engineering-fundamentals','de-airflow','Airflow: Best Practices for Creating Tasks','Apache Airflow contributors','https://airflow.apache.org/docs/apache-airflow/stable/best-practices.html#creating-a-task','DOCUMENTATION','en',
  'Ví dụ UPSERT, đọc/ghi partition cố định và tránh thời gian hiện tại trong tính toán để retry có cùng kết quả. Đây là hướng dẫn Airflow, nguyên tắc replay áp dụng rộng hơn.', ['de.replay','de.operations']);
add('machine-learning-fundamentals','ml-metrics-vi','Google MLCC: Accuracy, precision, recall (tiếng Việt)','Google Machine Learning Crash Course','https://developers.google.com/machine-learning/crash-course/classification/accuracy-precision-recall?hl=vi','TUTORIAL','vi',
  'Ví dụ confusion matrix và trade-off precision/recall giúp chọn metric phù hợp chi phí lỗi. Bản dịch tự động; đối chiếu thuật ngữ với bản tiếng Anh khi diễn đạt khó hiểu.', ['ml.metrics']);
add('machine-learning-fundamentals','ml-generalization-vi','Datasets, generalization, and overfitting — bản tiếng Việt','Google Machine Learning Crash Course','https://developers.google.com/machine-learning/crash-course/overfitting?hl=vi','TUTORIAL','vi',
  'Giải thích split, khả năng khái quát hóa và overfitting qua các bài trong module. Bản dịch tự động; dùng nội dung Unit và thuật ngữ tiếng Anh để đối chiếu.', ['ml.splits','ml.generalize']);
add('machine-learning-fundamentals','ml-leakage','Common pitfalls and recommended practices','scikit-learn contributors','https://scikit-learn.org/stable/common_pitfalls.html','TUTORIAL','en',
  'Ví dụ preprocessing trước/sau split và Pipeline minh họa data leakage. Tách dữ liệu test trước khi fit bất kỳ bước nào học từ dữ liệu.', ['ml.splits','ml.generalize']);
add('deep-learning-fundamentals','dl-mlp','Dive into Deep Learning: Multilayer Perceptrons','Aston Zhang, Zachary C. Lipton, Mu Li and Alexander J. Smola','https://d2l.ai/chapter_multilayer-perceptrons/mlp.html','TUTORIAL','en',
  'Giải thích hidden layers, nonlinear activation và giới hạn của mô hình tuyến tính bằng công thức và ví dụ. Cần nền tảng ML và đại số cơ bản.', ['dl.network','dl.loss']);
add('deep-learning-fundamentals','dl-training','PyTorch: Optimizing Model Parameters','PyTorch contributors','https://docs.pytorch.org/tutorials/beginner/basics/optimization_tutorial.html','TUTORIAL','en',
  'Thực hành training/test loop, loss, gradients và optimizer trong PyTorch. Ví dụ framework cụ thể; không dùng test set để tune model.', ['dl.loss','dl.gradients','dl.compute']);
add('llm-applications','llm-rag-eval','Evaluate a RAG application','LangChain / LangSmith contributors','https://docs.langchain.com/langsmith/evaluate-rag-tutorial','TUTORIAL','en',
  'Ví dụ retrieval, answer generation, evaluation dataset và groundedness/relevance/correctness riêng. Có phần dùng dịch vụ/API cần account hoặc chi phí; đọc công khai không yêu cầu mua khóa học.', ['llm.context','llm.evaluation']);
add('llm-applications','llm-output','Structured model outputs','OpenAI','https://developers.openai.com/api/docs/guides/structured-outputs','DOCUMENTATION','en',
  'Ví dụ schema và luồng xử lý structured outputs. Vendor-specific và gọi API có thể tính phí; đúng schema không chứng minh câu trả lời đúng hoặc action được phép.', ['llm.outputs']);
add('observability-performance-fundamentals','obs-sre','Monitoring Distributed Systems','Rob Ewaschuk / Google SRE Book','https://sre.google/sre-book/monitoring-distributed-systems/','ARTICLE','en',
  'Giải thích black/white-box monitoring và golden signals để quan sát latency, traffic, errors, saturation. Dùng nguyên tắc cho dịch vụ của bạn, không sao chép ngưỡng alert mẫu.', ['obs.latency','obs.saturation']);
add('observability-performance-fundamentals','obs-use','The USE Method','Brendan Gregg','https://www.brendangregg.com/usemethod.html','ARTICLE','en',
  'Ví dụ checklist utilization, saturation, errors và hiện tượng burst bị average che khuất giúp bắt đầu chẩn đoán bottleneck. Metrics/correlation chưa đủ chứng minh nguyên nhân.', ['obs.saturation','obs.diagnosis']);
add('web-platform-fundamentals','web-accessibility','HTML: A good basis for accessibility','MDN contributors','https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Accessibility/HTML','TUTORIAL','en',
  'Ví dụ semantic HTML, keyboard và controls cho công cụ hỗ trợ trong giao diện web. Thử ví dụ tốt/xấu để hiểu hành vi, không coi một checklist là đủ cho mọi người dùng.', ['web.semantic','web.a11y']);
add('web-platform-fundamentals','web-layout','Introduction to CSS layout','MDN contributors','https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/CSS_layout/Introduction','TUTORIAL','en',
  'Giải thích normal flow, block/inline, box model và lựa chọn layout. Đây là điểm bắt đầu trước các bài flex/grid/responsive, không phải tài liệu mọi thuộc tính CSS.', ['web.css']);
add('react-fundamentals','react-component','Your First Component','React contributors','https://react.dev/learn/your-first-component','TUTORIAL','en',
  'Xây và compose component qua ví dụ JSX có thể sửa trực tiếp. Giải thích return markup, đặt tên component và tái sử dụng giao diện.', ['react.components']);
add('react-fundamentals','react-lists','Rendering Lists','React contributors','https://react.dev/learn/rendering-lists','TUTORIAL','en',
  'Ví dụ map/filter và keys giải thích identity của phần tử khi danh sách thay đổi. Keys cần ổn định theo dữ liệu, không tạo ngẫu nhiên mỗi lần render.', ['react.identity']);
add('observability-performance-fundamentals','obs-slo','Service Level Objectives','Google SRE Book','https://sre.google/sre-book/service-level-objectives/','ARTICLE','en',
  'Giải thích indicators, objectives và error budgets để đặt mục tiêu dịch vụ theo trải nghiệm người dùng. Không lấy một tỷ lệ availability áp cho mọi hệ thống.', ['obs.objectives']);
add('observability-performance-fundamentals','obs-signals','OpenTelemetry: Signals','OpenTelemetry contributors','https://opentelemetry.io/docs/concepts/signals/','DOCUMENTATION','en',
  'Đối chiếu khái niệm metrics, logs và traces cùng mối quan hệ giữa các signals. Backend lưu trữ/quan sát có thể khác nhau; correlation chưa xác nhận nguyên nhân.', ['obs.signals']);

// Precise technical grounding replaces framework/catalog citations without adding learning Nodes.
export const UNIT_CITATION_REPLACEMENTS: Record<string, Record<string, string[]>> = {
  'docker': { 'src.cncf': ['src.learn.docker-run'] },
  'cloud-fundamentals': { 'src.cncf': ['src.learn.cloud-responsibility'] },
  'software-testing': { 'src.testing': ['src.learn.test-pyramid','src.learn.test-e2e-cost'] },
  'cicd-fundamentals': { 'src.owasp': ['src.learn.security-secrets','src.learn.cicd-definitions'] },
  'data-engineering-fundamentals': { 'src.acm': ['src.learn.de-airflow','src.learn.de-ingestion','src.learn.de-batchstream','src.learn.de-quality'] },
  'software-security-fundamentals': { 'src.owasp': ['src.learn.security-authz','src.learn.security-sqli','src.learn.security-threat','src.learn.security-secrets','src.learn.security-dependencies'] },
  'machine-learning-fundamentals': { 'src.nist_ai': ['src.learn.ml-production'] },
  'llm-applications': { 'src.nist_ai': ['src.learn.llm-evals','src.learn.llm-security'], 'src.hf': ['src.learn.llm-rag-eval'] },
};
function grounding(id: string, title: string, organization: string, url: string, type: KnowledgeSourceType = 'DOCUMENTATION') {
  LEARNING_SOURCES.push({ id: `src.learn.${id}`, title, organization, url, type, language: 'en', category: 'KNOWLEDGE',
    accessedAt: '2026-10-09', version: 'Public body inspected 2026-10-09; living documentation',
    useBasis: 'Technical cross-check and outbound reference only. No external prose, code, media, or diagrams copied; verify source-specific rights before any future reproduction.' });
}
grounding('llm-evals','Working with evals','OpenAI','https://developers.openai.com/api/docs/guides/evals');
grounding('llm-security','LLM Prompt Injection Prevention Cheat Sheet','OWASP Foundation','https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html');
grounding('ml-production','Production ML systems: Monitoring pipelines','Google Machine Learning Crash Course','https://developers.google.com/machine-learning/crash-course/production-ml-systems/monitoring?hl=en');
grounding('de-batchstream','Apache Beam: PCollection characteristics','Apache Beam contributors','https://beam.apache.org/documentation/programming-guide/#pcollection-characteristics');
grounding('de-quality','dbt: Data tests','dbt Labs','https://docs.getdbt.com/docs/build/data-tests');
grounding('security-threat','Threat Modeling Cheat Sheet','OWASP Foundation','https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html');
grounding('security-secrets','Secrets Management Cheat Sheet','OWASP Foundation','https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html');
grounding('security-dependencies','Vulnerable Dependency Management Cheat Sheet','OWASP Foundation','https://cheatsheetseries.owasp.org/cheatsheets/Vulnerable_Dependency_Management_Cheat_Sheet.html');
grounding('security-xss','Cross Site Scripting Prevention Cheat Sheet','OWASP Foundation','https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html');
grounding('node-loop','The Node.js Event Loop','Node.js contributors','https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick');
grounding('node-env','How to read environment variables from Node.js','Node.js contributors','https://nodejs.org/en/learn/command-line/how-to-read-environment-variables-from-nodejs');
grounding('node-modules','Node.js: CommonJS modules','Node.js contributors','https://nodejs.org/api/modules.html');
grounding('llm-tools','Function calling','OpenAI','https://developers.openai.com/api/docs/guides/function-calling');
grounding('web-semantic','Structuring documents','MDN contributors','https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Structuring_content/Structuring_documents');
grounding('ml-metrics','scikit-learn: Metrics and scoring','scikit-learn contributors','https://scikit-learn.org/stable/modules/model_evaluation.html');
grounding('dl-generalization','Dive into Deep Learning: Generalization in Deep Learning','D2L authors','https://d2l.ai/chapter_multilayer-perceptrons/generalization-deep.html');
grounding('docker-runtime','Running containers','Docker','https://docs.docker.com/engine/containers/run/');
grounding('docker-volumes','Volumes','Docker','https://docs.docker.com/engine/storage/volumes/');
grounding('docker-rootless','Rootless mode','Docker','https://docs.docker.com/engine/security/rootless/');
grounding('docker-secrets','Build secrets','Docker','https://docs.docker.com/build/building/secrets/');
grounding('k8s-services','Service','Kubernetes contributors','https://kubernetes.io/docs/concepts/services-networking/service/');
grounding('k8s-probes','Liveness, Readiness, and Startup Probes','Kubernetes contributors','https://kubernetes.io/docs/concepts/workloads/pods/probes/');
grounding('k8s-resources','Resource Management for Pods and Containers','Kubernetes contributors','https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/');
add('cicd-fundamentals','cicd-canary','Canary Release','Martin Fowler','https://martinfowler.com/bliki/CanaryRelease.html','ARTICLE','en',
  'Bài ngắn giải thích triển khai cho một phần traffic, quan sát rồi mở rộng hoặc chuyển lại bản cũ. Rollback traffic không tự đảo ngược dữ liệu đã thay đổi.', ['cicd.release']);
add('cicd-fundamentals','cicd-security','CI/CD Security Cheat Sheet','OWASP Foundation','https://cheatsheetseries.owasp.org/cheatsheets/CI_CD_Security_Cheat_Sheet.html','ARTICLE','en',
  'Hướng dẫn pipeline trust, quyền tối thiểu, secrets và kiểm tra integrity của artifacts. Áp dụng theo token/runner/provider cụ thể, không biến checklist thành bảo đảm an toàn tuyệt đối.', ['cicd.security','cicd.artifact']);
for (const source of LEARNING_SOURCES) if (source.url.includes('cheatsheetseries.owasp.org/')) source.type = 'ARTICLE';
for (const source of LEARNING_SOURCES) {
  if (source.id.startsWith('src.learn.de-') && source.url.includes('/blob/main/')) {
    source.url = source.url.replace('/blob/main/', '/blob/7f853724310d53efdf37a8d60f2abd0076d977d4/');
    source.version = 'Data Engineering Zoomcamp commit 7f853724310d53efdf37a8d60f2abd0076d977d4 (2026-09-14); lesson bodies inspected 2026-10-09';
  }
}
