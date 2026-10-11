import { javaBackendCore } from './java-backend-core.js';

const reviewedAt = '2026-10-06T19:13:00.000Z';

function source(title: string, uri: string, version: string, locator: string) {
  const owner = new URL(uri).hostname.replace(/^www\./, '');
  return {
    title,
    uri,
    owner,
    version,
    reviewedAt,
    accessedAt: reviewedAt,
    locator,
    useBasis: 'REFERENCE_LINK_ONLY' as const,
    attribution: 'NexEdu viết phần giải thích độc lập; đường dẫn này chỉ dẫn tới nguồn để học sâu, không sao chép nội dung.',
  };
}

function choice(key: string, text: string) { return { key, text }; }

function question(key: string, prompt: string, choices: Array<{ key: string; text: string }>, expectedAnswer: string, explanation: string) {
  return {
    key,
    type: 'MULTIPLE_CHOICE' as const,
    prompt,
    choices,
    expectedAnswer,
    acceptedAnswers: [expectedAnswer],
    successFeedback: 'Đúng. Hãy đối chiếu lý do với hợp đồng của ngôn ngữ hoặc hệ thống.',
    explanation,
  };
}

function unit(input: {
  key: string; title: string; order: number; conceptKey: string; summary: string; mentalModel: string;
  examples: string[]; counterexamples: string[]; misconceptions: string[]; tradeoffs: string[];
  verificationCues: string[]; workedExample: { input: string; expectedOutput: string; explanation: string };
  practiceItems: ReturnType<typeof question>[]; sources: ReturnType<typeof source>[];
  prerequisiteKeys?: string[]; estimatedMinutes?: number;
}) {
  const { sources, ...knowledge } = input;
  const coreIdeas = javaBackendCore[input.key];
  return {
    ...knowledge,
    ...(coreIdeas ? { mentalModel: `${knowledge.mentalModel}\n\nÝ chính:\n${coreIdeas.map((idea, index) => `${index + 1}. ${idea}`).join('\n')}` } : {}),
    freshnessAt: reviewedAt,
    estimatedMinutes: input.estimatedMinutes ?? 25,
    prerequisiteKeys: input.prerequisiteKeys ?? [],
    assessmentBlueprint: { claims: [], rubric: [] },
    sourceReferences: sources,
  };
}

const javaRoadmap = source('Java Developer Roadmap', 'https://roadmap.sh/java', 'Roadmap structure checked 2026-10-06', 'Basics, types, object-oriented programming, collections, exceptions, Spring Boot, database access and testing');
const backendRoadmap = source('Backend Developer Roadmap', 'https://roadmap.sh/backend', 'Roadmap structure checked 2026-10-06', 'Git, relational databases, APIs, HTTP, testing, security and deployment');
const springRoadmap = source('Spring Boot Roadmap', 'https://roadmap.sh/spring-boot', 'Roadmap structure checked 2026-10-06', 'Dependency injection, MVC, validation, Spring Data, transactions, security and tests');
const sqlRoadmap = source('SQL Roadmap', 'https://roadmap.sh/sql', 'Roadmap structure checked 2026-10-06', 'Constraints, joins, transactions and indexes');
const gitPack = source('Git Fundamentals Pack outline', 'https://roadmap.sh/packs/git', 'Pack outline checked 2026-10-06', 'Commits, branches, merge, remotes and safe undo');
const internetPack = source('Internet Fundamentals Pack outline', 'https://roadmap.sh/packs/internet', 'Pack outline checked 2026-10-06', 'HTTP requests and responses, DNS, hosting and browsers');
const jlsTypes = source('Java Language Specification, Java SE 25', 'https://docs.oracle.com/javase/specs/jls/se25/html/jls-4.html', 'Java SE 25', 'Chapter 4: Types, Values, and Variables');
const jlsExceptions = source('Java Language Specification, Java SE 25', 'https://docs.oracle.com/javase/specs/jls/se25/html/jls-11.html', 'Java SE 25', 'Chapter 11: Exceptions');
const javaObjects = source('Java Language Specification, Java SE 25', 'https://docs.oracle.com/javase/specs/jls/se25/html/jls-8.html', 'Java SE 25', 'Chapter 8: Classes');
const javaCollections = source('Java SE 25 API: Map', 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Map.html', 'Java SE 25', 'Map contract, equality, null behavior and default methods');
const javaExceptions = source('Java SE 25 API: Exception', 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Exception.html', 'Java SE 25', 'Exception hierarchy and checked-exception contract');
const rfc9110 = source('RFC 9110: HTTP Semantics', 'https://www.rfc-editor.org/rfc/rfc9110', 'RFC 9110 (2022)', 'Methods, status codes, representation metadata and semantics');
const mdnHttp = source('MDN: Overview of HTTP', 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview', 'Living documentation checked 2026-10-06', 'Request/response model, headers, body and HTTPS');
const pgConstraints = source('PostgreSQL 18: Constraints', 'https://www.postgresql.org/docs/18/ddl-constraints.html', 'PostgreSQL 18 documentation', 'Primary key, foreign key, unique, check and null constraints');
const pgJoins = source('PostgreSQL 18: Table Expressions', 'https://www.postgresql.org/docs/18/queries-table-expressions.html', 'PostgreSQL 18 documentation', 'FROM, joins, ON and WHERE');
const pgTransactions = source('PostgreSQL 18: Transaction Isolation', 'https://www.postgresql.org/docs/18/transaction-iso.html', 'PostgreSQL 18 documentation', 'Isolation levels and concurrent transaction behavior');
const springBeans = source('Spring Framework Reference: The IoC Container', 'https://docs.spring.io/spring-framework/reference/core/beans.html', 'Spring Framework reference checked 2026-10-06', 'Container, beans and dependency injection');
const springBoot = source('Spring Boot Reference Documentation', 'https://docs.spring.io/spring-boot/reference/', 'Spring Boot reference checked 2026-10-06', 'Externalized configuration, auto-configuration and application startup');
const springMvc = source('Spring Framework Reference: @ResponseBody', 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/responsebody.html', 'Spring Framework reference checked 2026-10-06', 'Controller return values and HTTP response bodies');
const springValidation = source('Spring Framework Reference: Bean Validation', 'https://docs.spring.io/spring-framework/reference/core/validation/beanvalidation.html', 'Spring Framework reference checked 2026-10-06', 'Jakarta Bean Validation integration');
const springJpa = source('Spring Data JPA Reference: Transactionality', 'https://docs.spring.io/spring-data/jpa/reference/jpa/transactions.html', 'Spring Data JPA reference checked 2026-10-06', 'Repository transaction defaults and service-level transaction boundaries');
const junit = source('JUnit 6.1.3 User Guide', 'https://docs.junit.org/6.1.3/overview.html', 'JUnit 6.1.3', 'Assertions, lifecycle and parameterized tests');
const owaspAuth = source('OWASP Cheat Sheet: Authentication', 'https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html', 'Living guidance checked 2026-10-06', 'Authentication decisions and account recovery');
const owaspAuthz = source('OWASP Cheat Sheet: Authorization', 'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html', 'Living guidance checked 2026-10-06', 'Deny-by-default, least privilege and object authorization');
const owaspCsrf = source('OWASP Cheat Sheet: Cross-Site Request Forgery Prevention', 'https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html', 'Living guidance checked 2026-10-06', 'Cookie-backed browser requests and CSRF controls');
const gitBook = source('Pro Git Book', 'https://git-scm.com/book/en/v2', 'Pro Git 2nd edition online', 'Recording changes, branches, remotes and undoing work');
const dockerGetStarted = source('Docker: Get Started', 'https://docs.docker.com/get-started/', 'Docker documentation checked 2026-10-06', 'Images, containers, ports, volumes and application packaging');
const distributedSystems = source('AWS Builders’ Library: Making retries safe with idempotent APIs', 'https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/', 'AWS Builders’ Library checked 2026-10-06', 'Intent identity, idempotency tokens, retries and side effects');
const outboxPattern = source('microservices.io: Transactional Outbox', 'https://microservices.io/patterns/data/transactional-outbox.html', 'Pattern reference checked 2026-10-06', 'Atomic database update and message publication boundary');
const dockerCompose = source('Docker Docs: Compose', 'https://docs.docker.com/compose/', 'Docker documentation checked 2026-10-06', 'Services, networks, configuration and local multi-container applications');

const authoredJavaBackendUnits = [
  unit({
    key: 'JAVA_TYPES_CONTROL', title: 'Types, values and control flow', order: 0, conceptKey: 'JAVA_TYPE_AND_CONTROL_FLOW',
    summary: 'Chọn kiểu theo miền giá trị và dùng nhánh/vòng lặp để biểu diễn quyết định tường minh. Primitive giữ giá trị; biến tham chiếu giữ khả năng trỏ tới object, nên nullability và equality cần được xem riêng.',
    mentalModel: 'Kiểu giới hạn những trạng thái mà chương trình có thể biểu diễn; control flow giới hạn những đường đi có thể xảy ra. Đọc biến qua kiểu, giá trị khởi tạo và mọi nhánh cập nhật, không suy luận từ tên biến.',
    examples: ['Dùng int cho số lần thử có miền nhỏ, long cho bộ đếm có thể lớn; kiểm tra biên trước phép cộng nếu tràn số ảnh hưởng correctness.', 'Dùng enum hoặc trạng thái rõ ràng thay vì rải các số 0/1/2 không có tên.'],
    counterexamples: ['Ép một giá trị tiền tệ sang int làm mất phần thập phân; dùng double cho tiền mà không xét sai số biểu diễn nhị phân tạo so sánh không ổn định.'],
    misconceptions: ['Khai báo final trên biến tham chiếu không làm object bất biến; nó chỉ ngăn gán biến sang tham chiếu khác.', 'var không biến Java thành ngôn ngữ kiểu động: compiler vẫn suy ra một kiểu tĩnh tại điểm khai báo.'],
    tradeoffs: ['Kiểu cụ thể giúp compiler bắt lỗi sớm nhưng việc ép kiểu hoặc chọn miền quá hẹp có thể che giấu rủi ro; chọn kiểu theo invariant thật và kiểm tra biên.'],
    verificationCues: ['Đọc khai báo và mọi đường gán trước khi kết luận kiểu hoặc nullability.', 'Thử nhánh biên: rỗng, 0, giá trị lớn nhất, null nếu kiểu tham chiếu cho phép.'],
    workedExample: { input: 'int retries = 0; while (retries < limit) { attempt(); retries++; }', expectedOutput: 'Với limit = 2, attempt chạy 2 lần; khi retries bằng 2, điều kiện sai.', explanation: 'Điều kiện kiểm tra trước thân vòng lặp. Tăng retries trong mỗi lượt bảo đảm tiến triển; nếu attempt thất bại trước phép tăng thì cần quyết định retry ở tầng gọi.' },
    practiceItems: [
      question('JAVA_TYPES_1', 'Một API nhận số lượng trang do người dùng gửi. Cách nào giảm lỗi miền giá trị trước khi truy vấn?', [choice('a','Nhận String rồi ép int ở mọi tầng.'),choice('b','Parse thành int và kiểm tra số dương cùng giới hạn tối đa ngay tại biên.'),choice('c','Dùng double để không bị tràn.')], 'b', 'Kiểu tĩnh không thay thế validation. Parse và chặn miền hợp lệ tại biên giúp các tầng sau dựa vào invariant đã kiểm.'),
      question('JAVA_TYPES_2', 'Một biến khai báo `final List<String> names`. Hệ quả nào đúng?', [choice('a','Danh sách và mọi phần tử đều bất biến.'),choice('b','Không thể gán biến names sang tham chiếu khác; nội dung list vẫn có thể thay đổi.'),choice('c','Compiler tự tạo bản sao bất biến.')], 'b', 'final khóa việc gán lại biến. Muốn collection bất biến cần một hợp đồng/kiểu tạo bất biến riêng và cũng phải xem phần tử có mutable hay không.'),
      question('JAVA_TYPES_3', 'Bạn cần số đếm không âm, không vượt 500. Validation nào thể hiện đúng hợp đồng?', [choice('a','Chỉ kiểm tra parse không ném lỗi.'),choice('b','Kiểm tra `0 <= count && count <= 500` sau khi parse.'),choice('c','Ép sang byte để compiler giới hạn tự động.')], 'b', 'Parse kiểm tra cú pháp, còn range check kiểm tra miền nghiệp vụ. Ép sang byte có thể overflow/wrap và không biểu đạt giới hạn 500.'),
      question('JAVA_TYPES_4', 'Vòng lặp `for (int i = 0; i < items.size() - 1; i++)` bỏ phần tử cuối của list có 3 phần tử. Nguyên nhân nào?', [choice('a','Điều kiện `<` đúng sai theo thứ tự ngược.'),choice('b','Giới hạn `size - 1` dừng ở chỉ số 1; để duyệt 0, 1, 2 cần dùng `i < size`.'),choice('c','Java list index bắt đầu từ 1.')], 'b', 'Chỉ số Java List bắt đầu từ 0. Với size 3, giá trị hợp lệ là 0, 1, 2; điều kiện `i < size - 1` chỉ vào 0, 1 còn `i < size` bao gồm cả 2.'),
    ], sources: [javaRoadmap, jlsTypes], estimatedMinutes: 20,
  }),
  unit({
    key: 'JAVA_OBJECT_COLLECTIONS', title: 'Object, equality, collections và generics', order: 1, conceptKey: 'JAVA_OBJECT_AND_COLLECTION_CONTRACTS',
    summary: 'Dùng object để nhóm state và behavior có invariant; chọn List, Set hay Map theo thao tác cần bảo đảm. equals/hashCode quyết định membership theo giá trị; generic giữ type safety lúc compile nhưng không thay validation runtime.',
    mentalModel: 'Tham chiếu là đường tới object, không phải bản sao của object. Collection tổ chức các object theo một hợp đồng: thứ tự, tính duy nhất hoặc tra theo khóa; mutability và equality là một phần của hợp đồng ấy.',
    examples: ['Một record bất biến có thể biểu diễn `Money(currency, amount)` nếu constructor bảo đảm amount hợp lệ.', 'Dùng Map theo ID để tra nhanh khi ID là khóa ổn định và equals/hashCode của key không đổi trong lúc nằm trong map.'],
    counterexamples: ['Dùng Set để “loại trùng” object mutable nhưng không override equals/hashCode chỉ loại được khi hai biến trỏ đúng cùng object.', 'Thay list bằng Set khi thứ tự nhập là ý nghĩa nghiệp vụ có thể làm mất thứ tự.'],
    misconceptions: ['== so sánh primitive theo giá trị nhưng so sánh reference theo identity; equals có thể biểu diễn equality theo giá trị.', 'Generic `List<Integer>` không chấp nhận `List<Number>` vì generic Java không covariant như vậy; wildcard diễn đạt producer/consumer variance.'],
    tradeoffs: ['Object bất biến giúp reasoning và dùng làm map key an toàn hơn, nhưng việc cập nhật tạo giá trị mới; mutable object tiết kiệm bước copy nhưng cần quản lý aliasing.'],
    verificationCues: ['Kiểm tra equals và hashCode cùng nhau trước khi object làm key hoặc phần tử Set.', 'Xác nhận thứ tự, duplicate, mutability và key lifetime mà caller cần.'],
    workedExample: { input: 'Set<String> tags = new HashSet<>(); tags.add("java"); tags.add("java");', expectedOutput: 'Set giữ một giá trị "java" theo equals/hashCode của String.', explanation: 'Tính duy nhất do equality contract, không phải phép so sánh reference. Nếu key mutable thay đổi dữ liệu equality sau khi được thêm, việc tra cứu có thể hỏng.' },
    practiceItems: [
      question('JAVA_OBJECTS_1', 'Một object được thêm vào HashSet nhưng lần contains tương ứng trả false sau khi một field của nó đổi. Nghi vấn đầu tiên?', [choice('a','hashCode/equality field thay đổi sau khi object được thêm.'),choice('b','HashSet lưu theo thứ tự chữ cái.'),choice('c','contains luôn so sánh reference bằng ==.')], 'a', 'Hash-based collections định vị phần tử dựa trên hashCode/equality. Thay đổi field tham gia equality sau khi thêm có thể khiến lookup tìm ở bucket khác.'),
      question('JAVA_OBJECTS_2', 'Bạn cần giữ mọi lần xuất hiện và thứ tự nhập của tags. Cấu trúc phù hợp nhất?', [choice('a','HashSet vì luôn giữ thứ tự.'),choice('b','List vì giữ thứ tự và cho phép trùng.'),choice('c','Map vì map luôn cho phép key trùng.')], 'b', 'List là lựa chọn trực tiếp khi thứ tự và duplicates có ý nghĩa. Map không cho phép duplicate key; HashSet không phải hợp đồng giữ thứ tự.'),
      question('JAVA_OBJECTS_3', 'Method chỉ đọc phần tử và cần nhận một list có phần tử thuộc kiểu con của T. Chữ ký nào cho phép đọc chúng như T?', [choice('a','`List<? extends T>`.'),choice('b','`List<T>` nhận mọi list subtype của T.'),choice('c','`List<Object>` nhận `List<String>`.')], 'a', 'Wildcard extends cho phép đọc phần tử theo kiểu T từ một list của T hoặc kiểu con. List<T> invariant nên không nhận mọi List<Subtype>; List<Object> cũng không nhận List<String>.'),
      question('JAVA_OBJECTS_4', 'Hai object có cùng ID nhưng khác reference. Hợp đồng nào khiến HashSet xem chúng là trùng?', [choice('a','Chỉ ghi đè toString.'),choice('b','equals theo ID và hashCode tương thích theo cùng ID.'),choice('c','Khai báo biến reference là final.')], 'b', 'HashSet yêu cầu hai object bằng nhau phải cho cùng hashCode. toString/final không định nghĩa equality.'),
    ], sources: [javaRoadmap, javaObjects, javaCollections, jlsTypes], estimatedMinutes: 30,
  }),
  unit({
    key: 'JAVA_EXCEPTIONS', title: 'Exceptions và ranh giới lỗi', order: 2, conceptKey: 'JAVA_EXCEPTION_REASONING',
    summary: 'Exception truyền tín hiệu rằng một thao tác không hoàn tất theo kết quả thường. Bắt lỗi ở nơi có thể phục hồi, chuyển thành lỗi miền có ngữ cảnh khi cần, và giữ nguyên nguyên nhân để debug.',
    mentalModel: 'Một exception đi ngược call stack cho tới handler chịu trách nhiệm. Handler tốt chọn hành động: khôi phục, chuyển lỗi sang contract bên ngoài hoặc kết thúc an toàn; handler chỉ log rồi tiếp tục thường tạo trạng thái giả thành công.',
    examples: ['Chuyển lỗi parse từ thư viện thành lỗi request-invalid, giữ cause để log nội bộ.', 'Một finally hoặc try-with-resources bảo đảm resource được đóng khi thân khối kết thúc bình thường hay ném lỗi.'],
    counterexamples: ['Không trả `null` sau khi bắt lỗi database rồi để tầng gọi nghĩ rằng “không có dữ liệu” khi thực tế là query hỏng.', 'Không retry mọi exception: validation sai và lỗi permission không tự hết khi chạy lại.'],
    misconceptions: ['Checked exception không tự làm chương trình an toàn; vẫn cần quyết định propagation/handling có ý nghĩa.', 'Bắt Exception tổng quát ở biên có thể cần để ánh xạ response, nhưng không nên nuốt phân loại lỗi nội bộ.'],
    tradeoffs: ['Thông báo lỗi ổn định cho client nhưng chi tiết nguyên nhân chỉ giữ trong log có kiểm soát; tránh lộ thông tin nhạy cảm qua response.'],
    verificationCues: ['Xác định lỗi nào retryable, lỗi nào caller có thể sửa và lỗi nào cần alert.', 'Kiểm tra handler có giữ cause, không log secret và không tiếp tục bằng dữ liệu giả.'],
    workedExample: { input: 'try { return repository.load(id); } catch (DataAccessException e) { throw new ProfileUnavailableException(id, e); }', expectedOutput: 'Caller nhận lỗi miền ProfileUnavailableException với nguyên nhân database còn được nối vào.', explanation: 'Bản dịch lỗi thêm ngữ cảnh ở domain boundary; giữ cause giúp điều tra mà không biến lỗi thành kết quả rỗng.' },
    practiceItems: [
      question('JAVA_EXCEPTIONS_1', 'Một request sai định dạng làm JSON parser ném lỗi. Cách xử lý API hợp lý nhất?', [choice('a','Retry liên tục đến khi parse được.'),choice('b','Ánh xạ thành lỗi input có thể sửa, giữ chi tiết parser trong log nội bộ.'),choice('c','Bắt rồi trả HTTP 200 với body rỗng.')], 'b', 'Input sai không tự hồi phục khi retry; client cần một response lỗi ổn định mà không làm lộ stack trace.'),
      question('JAVA_EXCEPTIONS_2', 'Bạn catch IOException, ghi log rồi trả dữ liệu thành công mặc định. Rủi ro chính?', [choice('a','Caller nhận trạng thái thành công dù thao tác đã thất bại.'),choice('b','Java tự retry request.'),choice('c','IOException chuyển thành Error.')], 'a', 'Nuốt exception và tiếp tục với default có thể tạo dữ liệu giả hợp lệ. Handler phải phục hồi thật hoặc truyền lỗi.'),
      question('JAVA_EXCEPTIONS_3', 'Một lỗi deadlock/timeout tạm thời có thể phục hồi. Trước retry nào cần xác nhận?', [choice('a','Operation có idempotency boundary, retry budget và backoff.'),choice('b','Chỉ cần tăng retry vô hạn.'),choice('c','Exception message chứa chữ timeout.')], 'a', 'Lỗi tạm thời chưa đủ để làm retry an toàn; side effect, giới hạn, backoff và kết quả trước đó đều quan trọng.'),
      question('JAVA_EXCEPTIONS_4', 'Bạn chuyển lỗi thư viện thành lỗi domain. Nên làm gì với lỗi gốc?', [choice('a','Bỏ hoàn toàn cause để stack ngắn.'),choice('b','Giữ cause khi constructor hỗ trợ để chẩn đoán chuỗi lỗi.'),choice('c','Gửi stack trace nguyên vẹn cho client.')], 'b', 'Cause giữ dấu vết kỹ thuật; public response vẫn nên dùng thông điệp an toàn và không tiết lộ nội bộ.'),
    ], sources: [javaRoadmap, javaExceptions, jlsExceptions], prerequisiteKeys: ['JAVA_TYPES_CONTROL'], estimatedMinutes: 25,
  }),
  unit({
    key: 'JAVA_HTTP_API', title: 'HTTP/API integration trong Java backend', order: 3, conceptKey: 'JAVA_HTTP_API_CONTRACT',
    summary: 'Một API phải giữ ngữ nghĩa request, status, header và body nhất quán với HTTP. Bản đồ lỗi miền sang response có chủ đích; mutation, retry và mã thành công phải khớp side effect thực tế.',
    mentalModel: 'HTTP là giao thức request/response, còn controller là biên dịch contract của ứng dụng ra giao thức đó. Status không phải lời trang trí: nó điều khiển cache, retry, client flow và quan sát vận hành.',
    examples: ['Dùng 201 sau khi tạo resource và trả vị trí/resource identity theo contract; dùng 400/422 theo quy ước API cho input không hợp lệ.', 'Một GET không nên ghi side effect nghiệp vụ chỉ vì client muốn “đọc nhanh”.'],
    counterexamples: ['Trả 200 cho mọi lỗi khiến client không phân biệt thành công, quyền truy cập và lỗi có thể retry.', 'Đặt credential trong query string có thể làm credential lọt vào history/log/referrer.'],
    misconceptions: ['HTTP method có ngữ nghĩa nhưng server vẫn phải enforce chúng; tên POST không tự làm thao tác idempotent.', 'TLS bảo vệ đường truyền nhưng không thay authorization hoặc input validation.'],
    tradeoffs: ['Response lỗi nên đủ thông tin để caller hành động nhưng không tiết lộ secret, stack trace hay resource không được phép xem.'],
    verificationCues: ['Lập bảng input, status, response body, side effect và retry an toàn cho từng route.', 'Kiểm tra client xử lý empty/loading/error và stale response thay vì giả định mọi response là success.'],
    workedExample: { input: 'POST /orders với idempotency key K; server đã tạo order nhưng response bị timeout.', expectedOutput: 'Retry cùng intent dùng lại kết quả gắn với K hoặc trả trạng thái tương đương, không tạo order thứ hai.', explanation: 'Network timeout không chứng minh server chưa thực hiện mutation. Identity của intent giúp phân biệt retry cùng thao tác với thao tác mới.' },
    practiceItems: [
      question('JAVA_HTTP_1', 'Client POST tạo order, bị timeout, không biết server đã commit chưa. Thiết kế retry nào an toàn hơn?', [choice('a','Retry cùng idempotency key gắn với intent ban đầu.'),choice('b','Tạo key mới cho mỗi lần retry.'),choice('c','Đổi sang GET để lặp an toàn.')], 'a', 'Timeout không xác định trạng thái server. Cùng key cho cùng intent giúp deduplicate/tra kết quả; key mới có thể tạo side effect thứ hai.'),
      question('JAVA_HTTP_2', 'Tạo resource thành công và API trả representation của resource. Status nào thường diễn đạt rõ nhất?', [choice('a','201 Created.'),choice('b','401 Unauthorized.'),choice('c','304 Not Modified.')], 'a', '201 mô tả resource đã được tạo; response headers/body có thể chỉ ra resource theo contract API.'),
      question('JAVA_HTTP_3', 'Một resource tồn tại nhưng actor không có quyền đọc. API cần ưu tiên điều gì?', [choice('a','Trả toàn bộ object rồi ẩn nút ở frontend.'),choice('b','Enforce authorization ở server và trả response contract không lộ dữ liệu.'),choice('c','Đổi status sang 200 để tránh báo lỗi.')], 'b', 'UI không phải security boundary. Service phải kiểm actor/resource/action; response không được tiết lộ object unauthorized.'),
      question('JAVA_HTTP_4', 'Một handler trả HTTP 200 cùng `{success:false}` cho tất cả validation failures. Hệ quả chính?', [choice('a','HTTP client/cache/retry layers thấy success dù application body báo lỗi.'),choice('b','Server tự đổi status thành 400.'),choice('c','Không có ảnh hưởng vì body luôn là authority duy nhất.')], 'a', 'HTTP status là một phần contract. Mâu thuẫn giữa status và body làm client, telemetry, proxy và retry policy hiểu sai.'),
    ], sources: [javaRoadmap, backendRoadmap, internetPack, rfc9110, mdnHttp], estimatedMinutes: 30,
  }),
  unit({
    key: 'JAVA_SQL_RELATIONAL', title: 'Mô hình quan hệ và constraints', order: 4, conceptKey: 'SQL_RELATIONAL_INVARIANTS',
    summary: 'Thiết kế bảng quanh thực thể và quan hệ; dùng primary/foreign key cùng unique/not-null/check constraint để database bảo vệ invariant tại mọi writer. NULL là trạng thái riêng, không đồng nghĩa chuỗi rỗng hay số 0.',
    mentalModel: 'Schema là hợp đồng dữ liệu dùng chung, không chỉ là hình dạng cho một màn hình. Constraint biến quy tắc thành điều kiện commit, vì vậy request đồng thời hoặc writer khác vẫn không thể tạo trạng thái cấm.',
    examples: ['Unique `(course_id, user_id)` bảo đảm một enrollment cho một cặp nếu đó là invariant.', 'Foreign key dùng để ngăn bản ghi con trỏ tới cha không tồn tại; ON DELETE policy cần khớp lịch sử và ownership.'],
    counterexamples: ['Kiểm tra duplicate ở UI nhưng thiếu unique constraint vẫn cho phép hai request đồng thời tạo duplicate.', 'Dùng CHECK `price >= 0` mà quên NULL: CHECK không thay NOT NULL nếu null bị cấm.'],
    misconceptions: ['Index hỗ trợ truy vấn nhưng không tự thay constraint logic, trừ loại index/constraint được database định nghĩa tương ứng.', 'Foreign key bảo vệ referential integrity trong DB đó, không xác thực quyền actor của HTTP request.'],
    tradeoffs: ['Constraint chống dữ liệu sai tại nguồn nhưng có thể làm write thất bại cần được map thành conflict có thể xử lý; migration phải lên kế hoạch cho dữ liệu đang có.'],
    verificationCues: ['Thử insert/update mâu thuẫn với mỗi invariant; xác nhận database từ chối.', 'Đọc nullability và delete behavior cùng với khóa, không chỉ nhìn type của cột.'],
    workedExample: { input: 'CREATE TABLE enrollment (course_id uuid NOT NULL, learner_id uuid NOT NULL, UNIQUE (course_id, learner_id));', expectedOutput: 'Một learner không thể có hai enrollment row cho cùng course.', explanation: 'Unique constraint là nguồn quyết định cuối ở database, kể cả hai transaction cùng vượt qua pre-check ở application.' },
    practiceItems: [
      question('JAVA_SQL_1', 'Hai request đồng thời đều query “chưa có enrollment” rồi cùng insert. Cơ chế nào bảo đảm duy nhất?', [choice('a','Chỉ kiểm tra ở frontend.'),choice('b','Unique constraint trên cặp khóa nghiệp vụ; xử lý conflict ở application.'),choice('c','Thêm delay trước insert.')], 'b', 'Pre-check không nguyên tử giữa hai transaction. Database constraint giữ invariant dưới concurrency.'),
      question('JAVA_SQL_2', 'Một cột bắt buộc có giá trị và phải lớn hơn hoặc bằng 0. Bộ constraint nào diễn đạt trực tiếp?', [choice('a','NOT NULL và CHECK(value >= 0).'),choice('b','Chỉ index.'),choice('c','Chỉ DEFAULT 0.')], 'a', 'DEFAULT chỉ cung cấp giá trị khi bị bỏ qua; nó không cấm NULL hoặc giá trị âm. Hai constraint biểu đạt hai invariant.'),
      question('JAVA_SQL_3', 'Bạn xóa bảng cha nhưng cần giữ lịch sử đăng ký. Nên xem xét gì trước?', [choice('a','ON DELETE CASCADE vì luôn thuận tiện.'),choice('b','Restrict/soft-delete và chính sách retention phù hợp để không xóa lịch sử.'),choice('c','Bỏ foreign key để không thấy lỗi.')], 'b', 'Delete behavior là quyết định lịch sử/ownership, không đơn thuần là tiện join. Cascade có thể phá evidence cần giữ.'),
      question('JAVA_SQL_4', 'Tại sao UNIQUE constraint trên cột nullable cần xem tài liệu database trước khi dựa vào semantics?', [choice('a','NULL có semantics riêng và cách unique xử lý multiple NULL tùy database/constraint form.'),choice('b','NULL luôn bằng mọi giá trị.'),choice('c','Unique chỉ áp dụng cho text.')], 'a', 'NULL không là một giá trị thông thường; cần hiểu semantics của hệ DB và khai báo NOT NULL nếu invariant yêu cầu.'),
    ], sources: [backendRoadmap, sqlRoadmap, pgConstraints], prerequisiteKeys: ['JAVA_TYPES_CONTROL'], estimatedMinutes: 30,
  }),
  unit({
    key: 'JAVA_SQL_JOINS_TRANSACTIONS', title: 'Joins và transaction boundaries', order: 5, conceptKey: 'SQL_JOIN_AND_TRANSACTION_REASONING',
    summary: 'Join kết hợp hàng theo điều kiện quan hệ; đặt predicate ở ON hay WHERE có thể đổi kết quả outer join. Transaction gom các thay đổi cần atomic và isolation quyết định hành vi khi transaction cạnh tranh.',
    mentalModel: 'Trước khi tối ưu query, xác định cardinality và hàng nào phải tồn tại trong kết quả. Trước khi mở transaction, xác định invariant nào cần cùng commit; side effect ngoài DB cần outbox/idempotency riêng.',
    examples: ['LEFT JOIN orders trả cả customer chưa có order; lọc order status trong WHERE có thể loại customer chưa có match.', 'Chuyển tiền hai account cần hai update trong một transaction với kiểm tra số dư trong cùng boundary.'],
    counterexamples: ['Gọi payment provider bên trong transaction dài không khiến provider rollback nếu DB rollback.', 'Thêm DISTINCT để che row multiplication từ join sai cardinality không sửa root cause.'],
    misconceptions: ['Transaction không tự bảo đảm business invariant nếu query đọc và cập nhật không phối hợp/khóa đúng.', 'ACID isolation không biến mọi retry thành safe; phải biết transaction đã commit hay chưa.'],
    tradeoffs: ['Isolation mạnh hơn giảm một số anomaly nhưng có thể giảm concurrency hoặc phát sinh serialization retry; thử trên semantics DB thật.'],
    verificationCues: ['Đếm output rows cho dữ liệu có zero/one/many matches và kiểm tra ON/WHERE.', 'Xác định read/write set, invariant, rollback boundary và cách xử lý commit outcome không rõ.'],
    workedExample: { input: 'SELECT c.id, o.id FROM customer c LEFT JOIN orders o ON o.customer_id=c.id AND o.state=\'PAID\';', expectedOutput: 'Customer không có order PAID vẫn xuất hiện với cột o là NULL.', explanation: 'Điều kiện lọc đặt trong ON giữ ý nghĩa left join. Đưa `o.state` sang WHERE thường loại hàng NULL và đổi thành hành vi gần inner join.' },
    practiceItems: [
      question('JAVA_SQL_TX_1', 'LEFT JOIN cần giữ cả khách hàng chưa mua hàng; vị trí lọc `order.state = PAID` nào giữ được họ?', [choice('a','Trong ON của phép LEFT JOIN.'),choice('b','Trong WHERE sau join.'),choice('c','Trong SELECT alias.')], 'a', 'Predicate ở ON xác định hàng bên phải match; hàng trái không có match vẫn được xuất với NULL phía phải.'),
      question('JAVA_SQL_TX_2', 'Một order và inventory decrement phải cùng thành công hoặc cùng rollback. Boundary nào phù hợp?', [choice('a','Một DB transaction bao gồm cả hai thay đổi cùng database.'),choice('b','Hai autocommit rồi bù trừ bằng UI.'),choice('c','Chỉ đặt try/catch.')], 'a', 'Atomicity hữu ích khi cả hai write thuộc cùng transactional database. Nếu qua service/database khác cần pattern phân tán khác.'),
      question('JAVA_SQL_TX_3', 'Ứng dụng gọi nhà cung cấp thanh toán thành công rồi DB rollback. Nhận định nào đúng?', [choice('a','Rollback database tự đảo payment provider.'),choice('b','External side effect không nằm trong DB transaction; cần workflow/outbox/idempotency reconciliation.'),choice('c','Tăng isolation level sẽ rollback provider.')], 'b', 'Transaction local chỉ bao phủ resource tham gia transaction đó. Side effect ngoài cần protocol riêng và recovery.'),
      question('JAVA_SQL_TX_4', 'Query trả gấp bốn lần số khách hàng sau khi thêm một bảng join. Bước debug tốt nhất?', [choice('a','Thêm DISTINCT ngay.'),choice('b','Kiểm tra cardinality quan hệ và điều kiện join cho dữ liệu có nhiều match.'),choice('c','Tăng timeout.')], 'b', 'Row multiplication thường do quan hệ one-to-many hoặc predicate join sai. Hiểu cardinality trước khi chọn aggregation/dedup.'),
    ], sources: [backendRoadmap, sqlRoadmap, pgJoins, pgTransactions], prerequisiteKeys: ['JAVA_SQL_RELATIONAL'], estimatedMinutes: 30,
  }),
  unit({
    key: 'JAVA_SPRING_DI_CONFIG', title: 'Spring Boot, dependency injection và config', order: 6, conceptKey: 'SPRING_BOOT_DI_CONFIGURATION',
    summary: 'Spring container tạo và nối bean theo configuration; constructor injection làm dependencies hiển thị và dễ kiểm tra. Externalized configuration tách giá trị theo environment nhưng secret không nên nằm trong source hoặc log.',
    mentalModel: 'ApplicationContext là composition root: nó lắp object graph trước khi xử lý request. Dependency injection đảo việc tự khởi tạo cụ thể, còn config binding đưa môi trường vào một contract cần validate.',
    examples: ['Service nhận repository qua constructor để test bằng implementation thay thế.', 'Bind timeout và endpoint từ environment qua typed configuration properties rồi validate ở startup.'],
    counterexamples: ['Dùng field injection và tự gọi `new Repository()` trong service làm dependency ẩn, test khó tách.', 'Commit API key vào application.yml khiến secret bị nhân bản qua lịch sử Git.'],
    misconceptions: ['Spring Boot auto-configuration có điều kiện; nó không có nghĩa mọi bean đều được tạo bất kể classpath/config.', 'Một property tồn tại không chứng minh giá trị hợp lệ hoặc an toàn cho môi trường production.'],
    tradeoffs: ['Auto-configuration giảm boilerplate nhưng cần hiểu điều kiện và override; explicit configuration hữu ích khi yêu cầu đặc thù.'],
    verificationCues: ['Kiểm tra bean graph, constructor dependencies và startup validation.', 'Đổi profile/property trong test để chứng minh app không vô tình phụ thuộc giá trị local.'],
    workedExample: { input: 'class EnrollmentService { EnrollmentService(EnrollmentRepository repository) { this.repository = repository; } }', expectedOutput: 'Spring có thể inject một bean EnrollmentRepository khi tạo service.', explanation: 'Constructor làm required dependency rõ ràng và object không xuất hiện trong trạng thái chưa được cấu hình.' },
    practiceItems: [
      question('JAVA_SPRING_DI_1', 'Service cần repository bắt buộc. Vì sao constructor injection thường rõ hơn field injection?', [choice('a','Dependency bắt buộc thấy được ở constructor và object khó tồn tại thiếu collaborator.'),choice('b','Constructor injection bỏ qua type checking.'),choice('c','Field injection không dùng reflection.')], 'a', 'Constructor thể hiện object graph và required dependencies. Cách inject không thay type checking nhưng constructor giúp invariant dễ quan sát.'),
      question('JAVA_SPRING_DI_2', 'Một property `payment.api-key` cần khác nhau theo môi trường. Cách nào phù hợp?', [choice('a','Commit key thật vào source để mọi env giống nhau.'),choice('b','Bind external configuration/secret manager, validate khi startup và không log value.'),choice('c','Để trống trong production cho app tự suy ra.')], 'b', 'Externalized configuration hỗ trợ tách environment; secret cần nguồn quản lý phù hợp, validation và tránh lộ qua logs.'),
      question('JAVA_SPRING_DI_3', 'Bean auto-configuration xuất hiện khi điều kiện classpath phù hợp. Muốn biết vì sao bean được tạo, nên?', [choice('a','Kiểm tra điều kiện auto-configuration, dependencies và effective config.'),choice('b','Giả định Spring luôn tạo mọi bean.'),choice('c','Xóa mọi dependency để startup nhanh.')], 'a', 'Auto-configuration có điều kiện. Diagnostics và dependency/config giúp truy nguồn composition thực tế.'),
      question('JAVA_SPRING_DI_4', 'Test service cần thay repository thật bằng test double. Thiết kế nào dễ thay hơn?', [choice('a','Service gọi static global repository.'),choice('b','Service nhận repository qua constructor/interface collaborator.'),choice('c','Service mở connection trực tiếp trong mỗi method.')], 'b', 'Dependency ở boundary có thể được thay trong unit test; direct global/concrete construction khiến test phụ thuộc hạ tầng.'),
    ], sources: [javaRoadmap, springRoadmap, springBeans, springBoot], prerequisiteKeys: ['JAVA_EXCEPTIONS'], estimatedMinutes: 30,
  }),
  unit({
    key: 'JAVA_SPRING_REST', title: 'Spring MVC controllers và response contract', order: 7, conceptKey: 'SPRING_MVC_API_BOUNDARY',
    summary: 'Controller ánh xạ route, input và output HTTP; đặt authorization ở server-side boundary phù hợp và giữ response contract ổn định. Tách orchestration HTTP khỏi domain rule để test từng trách nhiệm.',
    mentalModel: 'Controller là adapter giữa giao thức và application use case. Nó parse/validate đầu vào, gọi một thao tác có quyền, rồi ánh xạ kết quả hoặc lỗi sang status/body mà client hiểu được.',
    examples: ['Dùng DTO input thay vì bind trực tiếp persistence entity để kiểm soát field writable.', 'Dùng handler tập trung ánh xạ validation/domain errors sang response shape nhất quán.'],
    counterexamples: ['Trả JPA entity trực tiếp có thể lộ field nội bộ, tạo vòng JSON hoặc gắn API với schema database.', 'Ẩn nút admin ở giao diện nhưng route server không kiểm role/resource vẫn là lỗ hổng.'],
    misconceptions: ['`@ResponseBody`/`@RestController` xử lý body serialization, không cấp authorization.', 'Status 401 và 403 khác nhau theo auth contract; không đổi tùy ý chỉ để giao diện tránh thông báo.'],
    tradeoffs: ['DTO mapping tăng code nhưng giảm coupling giữa HTTP schema và persistence model.'],
    verificationCues: ['Kiểm tra status/body/headers cho success, invalid input, unauthenticated và forbidden.', 'Gọi route bằng actor sai quyền và xác nhận service chặn trước khi tiết lộ/mutate resource.'],
    workedExample: { input: 'POST /api/enrollments nhận courseId; actor identity đến từ JWT đã verify.', expectedOutput: 'Controller truyền actor đã xác thực và courseId xuống use case; response phản ánh enrollment contract.', explanation: 'Client không được tự khai báo userId có quyền. Gateway/server identity là authority, còn owner/resource check thuộc service.' },
    practiceItems: [
      question('JAVA_SPRING_REST_1', 'Client gửi `userId` trong request body để đăng ký hộ user khác. Nguồn identity nào phải quyết định actor?', [choice('a','userId do client gửi.'),choice('b','Identity đã được server/Gateway xác minh; service vẫn kiểm resource permission.'),choice('c','Tên user từ UI.')], 'b', 'Body do client kiểm soát. Actor identity phải đến từ cơ chế authentication đã xác minh, sau đó service áp authorization.'),
      question('JAVA_SPRING_REST_2', 'Vì sao DTO thường an toàn hơn khi controller trả object?', [choice('a','DTO cho phép kiểm soát field API mà không serialize persistence internals.'),choice('b','DTO tự mã hóa mọi secret.'),choice('c','DTO khiến HTTP status không cần thiết.')], 'a', 'Tách DTO bảo vệ contract và tránh lộ relation/internal fields; cần vẫn chủ động loại secret.'),
      question('JAVA_SPRING_REST_3', 'Một user đã đăng nhập nhưng không sở hữu resource private. Test nào cần có?', [choice('a','Chỉ kiểm tra màn hình không hiện link.'),choice('b','Gọi route trực tiếp với user sai owner và xác nhận không đọc/ghi resource.'),choice('c','Kiểm tra CSS class của nút.')], 'b', 'Authorization phải thực thi ở server theo actor/action/resource; UI chỉ là một lớp trình bày.'),
      question('JAVA_SPRING_REST_4', 'Sau mutation thành công, client nhận response body `{success:false}` cùng HTTP 200. Vấn đề nào nổi bật?', [choice('a','Contract không nhất quán; clients/proxies có thể phân loại là success.'),choice('b','Spring tự chuyển thành HTTP 500.'),choice('c','Không thể gửi JSON qua HTTP.')], 'a', 'Status và body cùng là contract; chúng phải nhất quán để caller, retry và monitoring xử lý đúng.'),
    ], sources: [backendRoadmap, springRoadmap, springMvc, rfc9110], prerequisiteKeys: ['JAVA_HTTP_API'], estimatedMinutes: 30,
  }),
  unit({
    key: 'JAVA_VALIDATION_ERRORS', title: 'Validation và lỗi API có thể hành động', order: 8, conceptKey: 'SPRING_VALIDATION_ERROR_CONTRACT',
    summary: 'Validate cú pháp, miền giá trị và quan hệ nghiệp vụ ở các boundary thích hợp. Trả lỗi xác định field/code có thể sửa; không dùng validation phía client làm bảo vệ và không tiết lộ stack trace.',
    mentalModel: 'Validation là chuỗi hàng rào: parse input, kiểm schema/range, kiểm trạng thái resource và quyền actor ngay trước side effect. Lỗi nên chỉ ra bước nào không đạt mà vẫn giữ dữ liệu nhạy cảm ở server.',
    examples: ['DTO constraint giới hạn length/range; domain/service kiểm uniqueness hoặc trạng thái dựa trên dữ liệu hiện thời.', 'Map lỗi unique constraint thành conflict có thể reload/retry có chủ đích.'],
    counterexamples: ['Client validation cho phép gửi request thủ công vượt qua nếu server không kiểm lại.', 'Thông báo “email đã đăng ký” có thể lộ thông tin tài khoản tùy policy.'],
    misconceptions: ['Một field hợp schema vẫn có thể vi phạm domain invariant hoặc quyền resource.', 'Bắt mọi lỗi rồi trả 400 sai có thể khiến client xem server outage là lỗi input.'],
    tradeoffs: ['Lỗi chi tiết giúp sửa nhanh nhưng tăng data disclosure; công khai field/code vừa đủ và giữ diagnostic trong log.'],
    verificationCues: ['Kiểm tra malformed, missing, range, duplicate/concurrency, permission và dependency failure.', 'Xác nhận lỗi không tạo side effect một phần và giữ correlation/trace ID.'],
    workedExample: { input: 'POST amount = -3 qua DTO có `@Positive`; service vẫn kiểm tài khoản và balance trước debit.', expectedOutput: 'Input âm dừng ở validation; request hợp lệ vẫn phải vượt qua domain checks trước mutation.', explanation: 'Format/range validation không thể chứng minh nghiệp vụ khả thi. Tầng service kiểm các fact cần authority và concurrency.' },
    practiceItems: [
      question('JAVA_VALIDATION_1', 'Frontend đã kiểm amount dương. Tại sao backend vẫn phải validate?', [choice('a','Client request có thể được tạo ngoài UI hoặc bị sửa.'),choice('b','Server không đọc được JSON.'),choice('c','Validation client luôn mất sau 1 giây.')], 'a', 'Client không phải trust boundary. Mọi input không tin cậy cần server-side validation.'),
      question('JAVA_VALIDATION_2', 'Email không đúng định dạng nên dùng response nào theo API policy?', [choice('a','Lỗi input ổn định với field/code có thể sửa.'),choice('b','Thành công giả để client không hỏi lại.'),choice('c','Stack trace database.')], 'a', 'Client cần signal rõ để sửa field. Nội dung có thể vừa đủ mà không tiết lộ nội bộ.'),
      question('JAVA_VALIDATION_3', 'Hai user đồng thời tạo cùng slug; mỗi request pre-check thấy chưa tồn tại. Boundary nào quyết định cuối?', [choice('a','Unique constraint và conflict handling.'),choice('b','Chỉ DTO regex.'),choice('c','Cache browser.')], 'a', 'State thay đổi đồng thời giữa pre-check và write. Constraint bảo vệ invariant tại commit.'),
      question('JAVA_VALIDATION_4', 'Service DB outage bị ánh xạ thành “field email sai”. Tác hại lớn nhất?', [choice('a','Người dùng sửa input không liên quan; monitoring/client retry hiểu sai outage.'),choice('b','Email trở nên duy nhất.'),choice('c','Request được tự rollback toàn hệ thống.')], 'a', 'Phân loại lỗi sai che mất nguyên nhân, dẫn đến hướng khắc phục và telemetry sai.'),
    ], sources: [springRoadmap, springValidation], prerequisiteKeys: ['JAVA_SPRING_REST'], estimatedMinutes: 25,
  }),
  unit({
    key: 'JAVA_JPA_PERSISTENCE', title: 'Persistence, JPA và transaction scope', order: 9, conceptKey: 'SPRING_DATA_JPA_PERSISTENCE',
    summary: 'Persistence context theo dõi entity và flush thay đổi theo transaction; lazy relation có thể phát sinh query khi được truy cập. Chọn fetch/query shape theo use case để tránh N+1, lộ graph hoặc transaction dài.',
    mentalModel: 'Repository che cách truy xuất nhưng không xóa chi phí IO, transaction hay cardinality. Service transaction xác định nhóm ghi cần atomic; response DTO nên được tạo khi dữ liệu cần thiết đã tải rõ ràng.',
    examples: ['Dùng projection/fetch join cho trang danh sách có fields biết trước.', 'Giữ transaction ngắn quanh writes DB; gửi email/event sau commit qua outbox khi cần độ bền.'],
    counterexamples: ['Lặp qua 100 entity rồi đọc lazy child khiến 101 query.', 'Gọi HTTP provider trong transaction DB lâu giữ lock trong lúc mạng chậm.'],
    misconceptions: ['`@Transactional` không làm method idempotent và không enlist mọi external service vào DB commit.', 'Lazy loading không tự tối ưu; nó chỉ trì hoãn query và có thể tăng số round trip.'],
    tradeoffs: ['Eager fetch có thể tạo tải quá lớn; lazy có thể tạo N+1. Chọn query theo màn hình/use case và đo số query, row, latency.'],
    verificationCues: ['Đếm query cho dữ liệu 1 và N rows; xác minh query count không tăng tuyến tính bất ngờ.', 'Test rollback, exception, flush và việc external side effect không bị hiểu là cùng transaction.'],
    workedExample: { input: 'List 50 orders rồi với mỗi order đọc customer.address qua lazy relation.', expectedOutput: 'Có thể phát sinh 1 query orders + nhiều query relation; dùng projection/join thích hợp nếu cần cùng fields.', explanation: 'Query count cần dựa vào access pattern. Eager toàn bộ graph có thể còn tốn hơn; đo shape và tải đúng phần cần.' },
    practiceItems: [
      question('JAVA_JPA_1', 'Trang list query 1 lần rồi phát sinh 51 SELECT khi render 50 rows. Pattern cần kiểm tra?', [choice('a','N+1 do lazy relation bị đọc trong vòng lặp.'),choice('b','Một transaction luôn tạo 51 DB.'),choice('c','HTTP tự nhân query theo row.')], 'a', 'Một query lấy danh sách và query bổ sung theo từng relation row là dấu hiệu N+1; xác nhận query log và shape.'),
      question('JAVA_JPA_2', 'Giao dịch cập nhật DB rồi gửi HTTP webhook trước commit. DB rollback; webhook đã nhận. Nhận định đúng?', [choice('a','Webhook tự rollback theo JPA.'),choice('b','Webhook nằm ngoài transaction; cần outbox/compensation/idempotent consumer theo contract.'),choice('c','Lazy loading sửa được thứ tự commit.')], 'b', 'External side effect không tham gia local transaction. Outbox hoặc workflow bền xử lý sự lệch commit.'),
      question('JAVA_JPA_3', 'Một endpoint cần 3 cột cho 20 rows. Chiến lược nào nên được cân nhắc?', [choice('a','Load mọi relation entity eager.'),choice('b','Projection/query chỉ lấy fields cần cho DTO.'),choice('c','Trả persistence graph vô hạn.')], 'b', 'Projection thu hẹp IO và serialization theo use case, hạn chế tải thừa và coupling.'),
      question('JAVA_JPA_4', 'Khi transaction nào nên đặt ở service boundary?', [choice('a','Nhóm persistence writes cần cùng atomic theo use case.'),choice('b','Toàn bộ controller cộng mọi network call.'),choice('c','Chỉ method getter của DTO.')], 'a', 'Service/use case biết invariant nào cần commit cùng nhau; transaction rộng vô ích giữ lock và phụ thuộc ngoài lâu.'),
    ], sources: [javaRoadmap, springRoadmap, springJpa, pgTransactions], prerequisiteKeys: ['JAVA_SQL_JOINS_TRANSACTIONS', 'JAVA_SPRING_DI_CONFIG'], estimatedMinutes: 30,
  }),
  unit({
    key: 'JAVA_TESTING', title: 'Unit và integration testing', order: 10, conceptKey: 'JAVA_BACKEND_TESTING',
    summary: 'Unit test kiểm một quyết định nhỏ nhanh; integration test xác nhận adapter, database hoặc framework phối hợp theo contract thật. Test có giá trị khi gắn vào invariant, failure mode và hành vi caller nhìn thấy.',
    mentalModel: 'Test là một phép đo giả thuyết: setup điều kiện quan trọng, kích hoạt hành động, quan sát kết quả và side effect. Mock chỉ hữu ích ở boundary cần cô lập; mock quá sâu có thể xác nhận implementation sai với runtime.',
    examples: ['Unit test mapping lỗi domain sang status và body.', 'Integration test chạy repository với database thật cho unique, transaction và null semantics.'],
    counterexamples: ['Test chỉ verify private method được gọi đúng số lần nhưng không kiểm output hay invariant.', 'Mock toàn bộ database rồi tuyên bố đã xác nhận SQL constraint.'],
    misconceptions: ['Code coverage cao không đồng nghĩa kiểm tra đúng assertion hoặc edge case.', 'Integration test chậm hơn nhưng bắt lỗi wiring/schema/runtime mà unit test không chứng minh.'],
    tradeoffs: ['Giữ unit suite nhanh, còn số ít integration scenarios bảo vệ boundary có rủi ro lớn; tránh duplicate test không tăng signal.'],
    verificationCues: ['Cho test thất bại khi bỏ behavior cần bảo vệ; kiểm assertion quan sát hậu quả.', 'Có case success, boundary, invalid, permission, concurrency hoặc stale version theo domain risk.'],
    workedExample: { input: 'Hai request ghi cùng enrollment key chạy qua database integration test.', expectedOutput: 'Một write thành công, write còn lại nhận conflict; chỉ tồn tại một row.', explanation: 'Test chứng minh database constraint và mapping conflict trong runtime thật, không giả vờ kiểm concurrency qua mock.' },
    practiceItems: [
      question('JAVA_TEST_1', 'Test mock repository thành công có chứng minh unique database constraint hoạt động?', [choice('a','Có, vì mock đại diện mọi semantics DB.'),choice('b','Không; cần integration test tới database hoặc test harness đúng owner để chứng minh constraint.'),choice('c','Có nếu code coverage 100%.')], 'b', 'Mock không thực thi schema. Chỉ runtime DB/integration test có thể chứng minh constraint thật.'),
      question('JAVA_TEST_2', 'Một test chỉ assert helper private được gọi nhưng không assert public outcome. Rủi ro?', [choice('a','Test có thể xanh trong khi behavior người dùng sai.'),choice('b','Test tự trở thành integration test.'),choice('c','Private method biến thành public.')], 'a', 'Assertion cần gắn behavior/invariant quan sát được; implementation call count không đảm bảo outcome.'),
      question('JAVA_TEST_3', 'Lỗi bị tái hiện khi hai request đồng thời, test nào phù hợp nhất?', [choice('a','Một unit test tuần tự bằng mock không có contention.'),choice('b','Một bounded concurrency/integration test qua persistence boundary liên quan.'),choice('c','Chỉ screenshot.')], 'b', 'Failure phụ thuộc interleaving và DB constraint cần kiểm ở boundary thực hoặc faithful concurrency harness.'),
      question('JAVA_TEST_4', 'Test failed nếu bỏ status=403 trong endpoint authorization đang chứng minh điều gì?', [choice('a','Nó bảo vệ một hành vi caller-visible, miễn test setup actor/resource đúng.'),choice('b','Nó chỉ tăng coverage mà không có ý nghĩa.'),choice('c','Nó đảm bảo mọi quyền trong ứng dụng đúng.')], 'a', 'Test hữu ích nếu khẳng định đúng invariant cụ thể. Một test không chứng minh toàn bộ authorization system.'),
    ], sources: [javaRoadmap, springRoadmap, junit], prerequisiteKeys: ['JAVA_VALIDATION_ERRORS', 'JAVA_JPA_PERSISTENCE'], estimatedMinutes: 25,
  }),
  unit({
    key: 'JAVA_SECURITY', title: 'Security basics: authentication, authorization và CSRF', order: 11, conceptKey: 'JAVA_BACKEND_SECURITY_BOUNDARIES',
    summary: 'Authentication xác minh identity; authorization quyết định actor được làm gì trên resource nào. Kiểm tra server-side theo least privilege, quản lý session/token theo threat model, và chống CSRF khi browser tự gửi credential dạng cookie.',
    mentalModel: 'Mỗi protected action là quyết định actor + action + resource + context. Login chỉ chứng minh identity theo một cơ chế; nó không tự cấp quyền sở hữu mọi resource.',
    examples: ['Kiểm tra ownership của course ở service trước khi sửa, kể cả route đã yêu cầu login.', 'Cookie session dùng SameSite/CSRF token và kiểm Origin/Referer khi phù hợp với kiến trúc.'],
    counterexamples: ['Tin role/userId gửi trong JSON body để bỏ qua kiểm tra token.', 'Dùng CORS như biện pháp chống mọi CSRF hoặc XSS.'],
    misconceptions: ['CSRF token không chữa XSS; XSS cùng origin có thể đọc/chạy hành động trong browser.', 'Authorization ẩn UI không bảo vệ API trực tiếp.'],
    tradeoffs: ['Từ chối mặc định và quyền nhỏ hơn giảm blast radius nhưng yêu cầu kiểm soát policy/version/owner rõ ở từng resource.'],
    verificationCues: ['Thử learner, creator khác owner, suspended user và guest gọi thẳng route.', 'Kiểm token/session expiry, revocation và browser cross-site mutation theo credential transport.'],
    workedExample: { input: 'Creator A gửi PUT `/courses/B` với JWT hợp lệ của A.', expectedOutput: 'Authentication nhận A; service xác minh course B có thuộc A hay không trước mutation và từ chối nếu sai.', explanation: 'JWT hợp lệ không chứng minh ownership. Resource authorization cần dùng identity tin cậy và resource cụ thể.' },
    practiceItems: [
      question('JAVA_SEC_1', 'JWT hợp lệ của Creator A được dùng cập nhật Course B. Check nào còn bắt buộc?', [choice('a','Chỉ xem token có chữ ký.'),choice('b','Authorization xác nhận A có action hợp lệ trên đúng Course B.'),choice('c','Ẩn URL trên frontend.')], 'b', 'Authentication xác minh identity; authorization gắn actor với action và resource. Chữ ký token không chứng minh ownership.'),
      question('JAVA_SEC_2', 'Browser tự gửi session cookie trong cross-site form POST. Threat nào cần xem xét?', [choice('a','CSRF, với SameSite/anti-CSRF/origin validation theo threat model.'),choice('b','SQL join.'),choice('c','Java generic erasure.')], 'a', 'Ambient cookie credentials có thể bị browser gửi kèm request do attacker khởi tạo; CSRF control cần phù hợp với flow.'),
      question('JAVA_SEC_3', 'CORS allowlist đã cấu hình. Có thể bỏ authorization trong API không?', [choice('a','Có, browser chặn mọi actor trái phép.'),choice('b','Không; CORS không thay server authorization và client không phải security boundary.'),choice('c','Có nếu endpoint dùng JSON.')], 'b', 'CORS chủ yếu quy định browser script cross-origin access; API cần enforce actor/resource permissions độc lập.'),
      question('JAVA_SEC_4', 'Một learner đoán UUID course creator khác và gọi thẳng API. Biện pháp đúng ở đâu?', [choice('a','Server/service kiểm actor và owner trước khi đọc hoặc mutation.'),choice('b','CSS ẩn card Course.'),choice('c','Thêm UUID dài hơn.')], 'a', 'ID khó đoán không phải authorization. Endpoint cần enforce resource access policy.'),
    ], sources: [backendRoadmap, springRoadmap, owaspAuth, owaspAuthz, owaspCsrf], prerequisiteKeys: ['JAVA_SPRING_REST', 'JAVA_VALIDATION_ERRORS'], estimatedMinutes: 30,
  }),
  unit({
    key: 'JAVA_GIT', title: 'Git workflow an toàn cho thay đổi backend', order: 12, conceptKey: 'GIT_CHANGE_HISTORY',
    summary: 'Git ghi snapshot bằng commit; working tree, index và repository là các trạng thái khác nhau. Branch trỏ tới commit; merge/rebase/undo tác động history theo cách khác nhau, đặc biệt khi đã chia sẻ commit.',
    mentalModel: 'Trước mỗi lệnh, đọc trạng thái và xác định thay đổi đang ở working tree, staged, local commit hay remote. Chọn thao tác theo nơi thay đổi đã lan tới và dữ liệu cần giữ.',
    examples: ['`git diff --staged` xem đúng nội dung sắp commit.', '`git revert` tạo commit bù an toàn cho lịch sử đã chia sẻ.'],
    counterexamples: ['`reset --hard` có thể bỏ thay đổi chưa lưu khỏi working tree.', 'Force push có thể thay history mà collaborator đã dựa vào.'],
    misconceptions: ['GitHub không phải Git; remote hosting không làm commit tự đồng bộ giữa mọi máy.', '`git pull` thường fetch rồi tích hợp; phải biết chiến lược project dùng.'],
    tradeoffs: ['Squash/rebase có thể làm history tuyến tính hơn nhưng đổi commit identity; giữ nguyên history shared nếu không có coordination rõ.'],
    verificationCues: ['Chạy status/diff trước destructive commands; xác nhận branch và upstream.', 'Sau merge conflict, kiểm toàn bộ file và test trước khi tạo merge commit.'],
    workedExample: { input: 'Một commit đã push chứa bug nhưng cần sửa mà không viết lại lịch sử chung.', expectedOutput: 'Tạo revert commit, resolve/test, rồi push commit mới.', explanation: 'Revert bảo toàn commit cũ và thêm thay đổi đảo ngược có thể audit; reset/force push có thể làm lệch collaborator.' },
    practiceItems: [
      question('JAVA_GIT_1', 'Bạn cần xem chính xác thay đổi đã stage trước commit. Lệnh nào phù hợp?', [choice('a','`git diff --staged`'),choice('b','`git status --short` đủ xem mọi diff.'),choice('c','`git clean -fd`')], 'a', 'Diff staged xem patch sẽ được đưa vào commit. Status tóm tắt state; clean xóa file untracked.'),
      question('JAVA_GIT_2', 'Commit bug đã push lên branch shared. Cách undo an toàn hơn thường là?', [choice('a','Revert commit rồi push history mới.'),choice('b','Reset --hard rồi force push mà không báo ai.'),choice('c','Xóa remote repository.')], 'a', 'Revert tạo commit bù, giữ history mà người khác đã fetch. Rewrite shared history cần phối hợp và có thể làm mất work.'),
      question('JAVA_GIT_3', 'Merge conflict được đánh dấu resolved. Trước commit cần gì?', [choice('a','Kiểm tra nội dung hợp nhất và chạy test liên quan.'),choice('b','Xóa mọi file có conflict marker mà không đọc.'),choice('c','Push thẳng để CI tự đoán intent.')], 'a', 'Resolution là quyết định code; compiler/test giúp phát hiện conflict semantic còn sót.'),
      question('JAVA_GIT_4', 'Một thay đổi chưa commit nằm trong working tree. Vì sao `git reset --hard` nguy hiểm?', [choice('a','Có thể xóa thay đổi tracked chưa lưu.'),choice('b','Luôn tạo backup branch.'),choice('c','Chỉ ảnh hưởng remote.')], 'a', 'Lệnh này ép working tree/index về target commit và có thể làm mất nội dung chưa commit.'),
    ], sources: [backendRoadmap, gitPack, gitBook], estimatedMinutes: 20,
  }),
  unit({
    key: 'JAVA_DOCKER_DEPLOY', title: 'Docker và deployment basics', order: 13, conceptKey: 'JAVA_BACKEND_DELIVERY',
    summary: 'Image là artifact đóng gói; container là process được tạo từ image với config/runtime boundary. Port mapping, environment, volume, health và resource limits ảnh hưởng hành vi chạy; deployment còn cần observability và rollback.',
    mentalModel: 'Build tạo artifact có thể định danh; run thêm config và dependency runtime. Tái lập deployment bằng image/version cùng environment contract, không dựa vào trạng thái ngẫu nhiên của máy người phát triển.',
    examples: ['Expose service port và map host port rõ ràng; truyền config qua environment hoặc secret store.', 'Health check phân biệt process sống với dependency/app sẵn sàng nhận traffic.'],
    counterexamples: ['Lưu database bền trong writable container layer rồi xóa container làm mất dữ liệu.', 'Bake production secret vào image layer khiến secret còn trong artifact/history.'],
    misconceptions: ['Container không phải VM đầy đủ; nó chia sẻ kernel và có resource/security boundary riêng.', 'Image build thành công không chứng minh migration, dependency readiness, health check hay rollback an toàn.'],
    tradeoffs: ['Image nhỏ giảm transfer/surface nhưng multi-stage build và native dependencies cần được kiểm tra runtime thực tế.'],
    verificationCues: ['Chạy artifact trong môi trường gần runtime, kiểm config, port, health và graceful shutdown.', 'Thử migration failure/rollback và xác nhận dữ liệu sống ngoài container ephemeral.'],
    workedExample: { input: 'Ứng dụng nghe 8080 trong container; developer muốn truy cập localhost:18080.', expectedOutput: 'Run với mapping host 18080 → container 8080 và kiểm health endpoint.', explanation: 'Port trong container và port host khác nhau; image metadata EXPOSE không tự publish port.' },
    practiceItems: [
      question('JAVA_DOCKER_1', 'Image khai báo EXPOSE 8080 nhưng `localhost:18080` không kết nối. Điều gì cần kiểm?', [choice('a','Port mapping lúc run và app thật sự listen đúng interface/port.'),choice('b','EXPOSE tự mở firewall host.'),choice('c','Đổi Java version.')], 'a', 'EXPOSE là metadata/documentation; host access cần publish/map port và service phải bind đúng địa chỉ.'),
      question('JAVA_DOCKER_2', 'Database file chỉ nằm trong writable layer của container. Container bị xóa, rủi ro gì?', [choice('a','Dữ liệu có thể mất; state cần volume hoặc external database policy.'),choice('b','Docker tự backup vĩnh viễn.'),choice('c','Image trở thành database transaction.')], 'a', 'Container filesystem thường ephemeral khi container được thay thế; persistent state cần volume hoặc service bên ngoài.'),
      question('JAVA_DOCKER_3', 'Build image thành công nhưng deployment readiness chưa được chứng minh vì sao?', [choice('a','Cần kiểm runtime config, network, dependency readiness, health, migration và observability.'),choice('b','Build luôn chạy production test.'),choice('c','Image digest tự chứng minh business contract.')], 'a', 'Build chỉ chứng minh một bước tạo artifact. Deploy thêm hạ tầng/config và lifecycle concerns.'),
      question('JAVA_DOCKER_4', 'Vì sao không đặt secret thật bằng Dockerfile ARG/ENV vào image?', [choice('a','Secret có thể lưu trong image metadata/layers hoặc được lộ qua inspection.'),choice('b','Docker không hỗ trợ string.'),choice('c','Container không thể đọc environment variable.')], 'a', 'Image được phân phối và cache; secret nên inject từ runtime secret/config management và tránh log.'),
    ], sources: [backendRoadmap, springRoadmap, dockerGetStarted], prerequisiteKeys: ['JAVA_GIT'], estimatedMinutes: 25,
  }),
  unit({
    key: 'JAVA_BACKEND_DISTRIBUTED_COMM', title: 'Giao tiếp giữa service và xử lý thông điệp', order: 14, conceptKey: 'BACKEND_DISTRIBUTED_COMMUNICATION',
    summary: 'Chọn gọi đồng bộ hay event theo nhu cầu phản hồi và quyền sở hữu dữ liệu. Timeout, duplicate delivery và thứ tự không xác định là trạng thái bình thường cần xử lý bằng contract rõ, dedup và đối soát.',
    mentalModel: [
      '• Mỗi service sở hữu dữ liệu và invariant của nó; service khác đi qua API hoặc message contract thay vì ghi thẳng database.',
      '• Gọi đồng bộ đơn giản khi cần kết quả ngay nhưng timeout khiến caller có thể không biết thao tác đã hoàn thành chưa.',
      '• Event tách thời điểm xử lý nhưng consumer có thể nhận lại message; thiết kế handler chịu duplicate bằng idempotency/dedup.',
      '• Transactional outbox ghi thay đổi nội bộ và ý định phát event cùng transaction; relay có thể gửi lại nên consumer vẫn cần dedup.',
      '• Retry, DLQ hay compensation đều có giới hạn; ghi nhận trạng thái và reconciliation vẫn cần owner rõ.',
    ].join('\n'),
    examples: ['Order service ghi order cùng outbox row trong một transaction; relay phát event với stable event ID và consumer giữ processed ID.', 'Một response timeout dùng cùng operation key để tra kết quả của ý định cũ trước khi bắt đầu thao tác mới.'],
    counterexamples: ['Ghi order xong rồi gọi broker riêng có thể để order tồn tại mà event không phát nếu process chết giữa hai bước.', 'Tăng retry vô hạn cho consumer có thể lặp side effect hoặc chặn partition bằng message lỗi vĩnh viễn.'],
    misconceptions: ['“At least once” không đồng nghĩa business effect chỉ xảy ra một lần; application phải thiết kế idempotent boundary.', 'DLQ là nơi cô lập cần điều tra/replay policy, không phải bằng chứng event đã được xử lý đúng.'],
    tradeoffs: ['Outbox thêm relay, cleanup và vận hành; đổi lại khép khoảng trống giữa commit database và ý định publish trong cùng owner database.'],
    verificationCues: ['Trace event ID, aggregate/version, transaction result và consumer side effect khi gửi trùng.', 'Thử timeout trước/sau commit, relay restart, duplicate message và payload version không hỗ trợ.'],
    workedExample: { input: 'Service lưu đặt chỗ thành công nhưng broker tạm ngắt ngay trước khi publish confirmation.', expectedOutput: 'Đặt chỗ và outbox intent cùng đã commit; relay retry phát event sau khi broker phục hồi, consumer dedup theo event ID.', explanation: 'Giao dịch database chỉ bao trùm database owner. Outbox lưu ý định gửi bền vững; nó không biến publish thành exactly-once và không bỏ qua dedup.' },
    practiceItems: [
      question('JAVA_DIST_1', 'Database commit thành công rồi process dừng trước lệnh publish event riêng. Thiết kế nào thu hẹp khoảng trống này?', [choice('a','Ghi outbox intent cùng transaction với dữ liệu owner.'),choice('b','Chỉ tăng timeout publish.'),choice('c','Gửi event trước khi ghi dữ liệu.')], 'a', 'Outbox cùng transaction bảo đảm thay đổi và ý định phát event cùng commit; worker có thể gửi sau khi phục hồi.'),
      question('JAVA_DIST_2', 'Consumer nhận lại cùng event sau restart. Điều gì bảo vệ khỏi nhân đôi business effect?', [choice('a','Giả định broker không giao lại.'),choice('b','Dùng event identity và thao tác dedup/idempotent ở ranh giới effect.'),choice('c','Tăng số consumer bất kể partition.')], 'b', 'Delivery có thể lặp; handler cần nhận diện event/operation đã xử lý hoặc phép ghi có idempotent key.'),
      question('JAVA_DIST_3', 'Gọi service khác timeout sau khi gửi lệnh tạo order. Caller biết chắc lệnh thất bại chưa?', [choice('a','Có; timeout chứng minh server chưa nhận.'),choice('b','Không; outcome có thể chưa rõ, cần truy vấn cùng intent/key hoặc reconciliation.'),choice('c','Có; TCP đóng sẽ rollback database.')], 'b', 'Timeout giới hạn thời gian chờ, không khẳng định trạng thái commit từ xa.'),
      question('JAVA_DIST_4', 'Message vào dead-letter queue. Kết luận nào chính xác?', [choice('a','Business operation tự hoàn tất.'),choice('b','Message bị cô lập theo policy và vẫn cần owner điều tra/replay hoặc disposition.'),choice('c','Có thể xóa mà không kiểm tra vì retry đã đủ.')], 'b', 'DLQ làm failure nhìn thấy và ngăn lặp vô hạn; nó không giải quyết nội dung hoặc hậu quả nghiệp vụ.'),
    ], sources: [backendRoadmap, distributedSystems, outboxPattern], prerequisiteKeys: ['JAVA_HTTP_API', 'JAVA_SQL_JOINS_TRANSACTIONS'], estimatedMinutes: 30,
  }),
  unit({
    key: 'JAVA_BACKEND_OPERATIONS', title: 'Đóng gói ứng dụng và kiểm tra vận hành cơ bản', order: 15, conceptKey: 'BACKEND_OPERATIONS_FOUNDATIONS',
    summary: 'Chạy ứng dụng backend trong môi trường có thể tái lập bằng image/config rõ ràng; kiểm tra network, health và persistence qua runtime. Build xanh chỉ chứng minh artifact tạo được, không chứng minh dịch vụ đã sẵn sàng hay có thể phục hồi.',
    mentalModel: [
      '• Image đóng gói filesystem/runtime dependencies; container là process đang chạy image với configuration và resource boundary riêng.',
      '• Container có thể bị thay thế nên dữ liệu cần sống lâu phải ở volume hoặc datastore được sở hữu rõ.',
      '• Port mapping nối host với cổng ứng dụng; khai báo EXPOSE không tự publish port hoặc mở firewall.',
      '• Readiness nói ứng dụng có thể nhận traffic; liveness chỉ nên phát hiện process cần khởi động lại, không thay dependency repair.',
      '• Secret đưa vào runtime theo config boundary; tránh ghi vào image/layer/log. Log, health và recovery giúp chẩn đoán sự cố.',
      '• Khôi phục backup chỉ được xác nhận sau khi diễn tập restore và kiểm dữ liệu/hành vi sau phục hồi.',
    ].join('\n'),
    examples: ['Compose khai báo app và database trên service network, app dùng hostname của service thay `localhost`.', 'Image dùng multi-stage build; runtime nhận config ngoài artifact và health endpoint kiểm dependency cần thiết.'],
    counterexamples: ['App gọi `localhost:5432` bên trong container app thường gọi chính container đó, không phải service database.', 'Container chạy và port mở không chứng minh migrations hoàn tất, user authorization đúng hoặc backup khôi phục được.'],
    misconceptions: ['Container không phải VM riêng với kernel riêng; image cũng không mang theo mọi config runtime.', 'Liveness không nên gắn mọi dependency outage thành restart loop nếu restart không thể khôi phục dependency.'],
    tradeoffs: ['Health check sâu phát hiện dependency outage nhưng nếu dùng sai có thể làm service bị loại khỏi traffic toàn loạt; chọn readiness/liveness theo hậu quả thực.'],
    verificationCues: ['Chạy image bằng config gần runtime; xác nhận bind address, host mapping, service DNS và readiness.', 'Thử replace container, migration lỗi, dependency chậm và restore bản backup vào môi trường development cô lập.'],
    workedExample: { input: 'Container app listen port 8080; PostgreSQL service trong Compose có tên `db` và port nội bộ 5432.', expectedOutput: 'Host mapping `18080:8080`; app kết nối `db:5432`, còn browser developer truy cập `localhost:18080`.', explanation: 'DNS/service name và container port thuộc network của Compose; `localhost` ở mỗi container là namespace của chính container đó.' },
    practiceItems: [
      question('JAVA_OPS_1', 'App container không kết nối PostgreSQL bằng `localhost:5432`; database là Compose service tên `db`. Nên thử gì?', [choice('a','Host `db` và port service `5432` trên Compose network.'),choice('b','Đổi hostname thành `localhost` lần nữa.'),choice('c','Chỉ tăng retry vô hạn.')], 'a', 'Trong network Compose, service name là hostname liên-container; localhost trỏ về container app hiện tại.'),
      question('JAVA_OPS_2', 'Dockerfile có `EXPOSE 8080` nhưng muốn mở ứng dụng ở host port 18080. Còn cần gì?', [choice('a','Runtime port mapping `18080:8080` và app thực sự listen cổng/interface đó.'),choice('b','Không cần; EXPOSE mở firewall tự động.'),choice('c','Build lại image thành port 18080.')], 'a', 'EXPOSE là metadata; host-to-container publishing được cấu hình khi chạy hoặc trong Compose.'),
      question('JAVA_OPS_3', 'Readiness check thất bại vì database tạm không sẵn sàng. Mục đích đúng nhất của readiness?', [choice('a','Ngừng gửi traffic mới tới instance chưa phục vụ đúng dependency.'),choice('b','Chứng minh backup đã phục hồi.'),choice('c','Cấp quyền database cho người dùng.')], 'a', 'Readiness hỗ trợ quyết định nhận traffic; không xác nhận mọi tình trạng vận hành hoặc quyền truy cập.'),
      question('JAVA_OPS_4', 'Backup job báo thành công. Evidence mạnh nhất rằng có thể phục hồi?', [choice('a','Có file backup với tên ngày hôm nay.'),choice('b','Diễn tập restore và kiểm tra dữ liệu/hành vi đã phục hồi theo tiêu chí.'),choice('c','Có hai container đang chạy.')], 'b', 'Backup có thể thiếu dữ liệu/không dùng được; restore rehearsal kiểm tra quy trình và khả năng đọc dữ liệu sau phục hồi.'),
    ], sources: [backendRoadmap, springBoot, dockerGetStarted, dockerCompose], prerequisiteKeys: ['JAVA_DOCKER_DEPLOY', 'JAVA_SQL_JOINS_TRANSACTIONS'], estimatedMinutes: 30,
  }),
] as const;

function balanceCorrectChoicePositions() {
  const positionCountsByChoiceCount = new Map<number, number[]>();
  return authoredJavaBackendUnits.map((unit) => ({
    ...unit,
    practiceItems: unit.practiceItems.map((item) => {
      const originalCorrect = item.choices.find(({ key }) => key === item.expectedAnswer);
      if (!originalCorrect) throw new Error(`Missing correct choice ${item.expectedAnswer}`);
      const positions = Array.from({ length: item.choices.length }, (_, index) => index);
      const positionCounts = positionCountsByChoiceCount.get(item.choices.length) ?? [];
      const lowestCount = Math.min(...positions.map((position) => positionCounts[position] ?? 0));
      const lowestPositions = positions.filter((position) => (positionCounts[position] ?? 0) === lowestCount);
      const answerPosition = lowestPositions[0];
      const choices = item.choices.filter((choice) => choice !== originalCorrect);
      choices.splice(answerPosition, 0, originalCorrect);
      const remappedChoices = choices.map((choice, index) => ({ ...choice, key: String.fromCharCode(97 + index) }));
      const expectedAnswer = remappedChoices[answerPosition].key;
      if (remappedChoices[answerPosition].text !== originalCorrect.text) throw new Error('Correct answer text changed while balancing choices');
      positionCounts[answerPosition] = (positionCounts[answerPosition] ?? 0) + 1;
      positionCountsByChoiceCount.set(item.choices.length, positionCounts);
      return { ...item, choices: remappedChoices, expectedAnswer, acceptedAnswers: [expectedAnswer] };
    }),
  }));
}

export const javaBackendUnits = balanceCorrectChoicePositions();

export const javaBackendPack = {
  key: 'JAVA_BACKEND_FOUNDATION',
  title: 'Nền tảng Java Backend',
  description: 'Kiến thức cốt lõi miễn phí từ kiểu dữ liệu và HTTP/API đến SQL, Spring Boot, persistence, kiểm thử, bảo mật và triển khai bước đầu. Bài tự luyện chỉ giúp củng cố khái niệm, không tự xác nhận mastery. Creator Course là lựa chọn học sâu thêm.',
  goalId: 'FOUNDATION',
  targetClaims: [],
  requirements: [],
  prerequisites: ['Comfort reading basic code and using a terminal.'],
  sourceReferences: [javaRoadmap, backendRoadmap, springRoadmap, sqlRoadmap, gitPack, internetPack, distributedSystems, outboxPattern, dockerGetStarted, dockerCompose],
  units: javaBackendUnits,
};
