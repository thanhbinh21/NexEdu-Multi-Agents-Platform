import type { LearningPathCatalogInput } from '../../modules/legacy-compat/learning-path-catalog/learning-path-catalog.validation.js';

export type FoundationModuleRef = { packKey: string; packVersion: number; unitKey: string };
export type DemoCourseRef = { manifestKey: string; reason: string; outcomeKeys: string[] };
export type LearningPathManifest = Omit<LearningPathCatalogInput, 'sections'> & {
  sections: Array<Omit<LearningPathCatalogInput['sections'][number], 'modules'> & {
    modules: Array<Omit<LearningPathCatalogInput['sections'][number]['modules'][number], 'references'> & {
      foundationRefs: FoundationModuleRef[];
      demoCourseRefs: DemoCourseRef[];
    }>;
  }>;
};

const JAVA_PACK = 'JAVA_BACKEND_FOUNDATION';
const JAVA_VERSION = 1;
const WEB_PACK = 'GOAL_PUBLIC_WEB_API_FOUNDATION';
const WEB_VERSION = 6;
const v6 = (unitKey: string): FoundationModuleRef => ({ packKey: WEB_PACK, packVersion: WEB_VERSION, unitKey });
const java = (unitKey: string): FoundationModuleRef => ({ packKey: JAVA_PACK, packVersion: JAVA_VERSION, unitKey });
const date = '2026-10-07T00:00:00.000Z';

function source(title: string, uri: string, owner: string, version: string) {
  return { title, uri, owner, version, accessedAt: date };
}

const sources = {
  java: source('Java Language Specification: Types', 'https://docs.oracle.com/javase/specs/jls/se25/html/jls-4.html', 'Oracle', 'Java SE 25'),
  objects: source('Java SE 25 API: Map', 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Map.html', 'Oracle', 'Java SE 25'),
  exceptions: source('Java Language Specification: Exceptions', 'https://docs.oracle.com/javase/specs/jls/se25/html/jls-11.html', 'Oracle', 'Java SE 25'),
  http: source('RFC 9110: HTTP Semantics', 'https://www.rfc-editor.org/rfc/rfc9110', 'RFC Editor', 'RFC 9110 (2022)'),
  httpOverview: source('MDN: Overview of HTTP', 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview', 'MDN', 'Living documentation checked 2026-10-06'),
  fetch: source('MDN: Fetch API', 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API', 'MDN', 'Living documentation checked 2026-10-06'),
  sql: source('PostgreSQL 18: Constraints', 'https://www.postgresql.org/docs/18/ddl-constraints.html', 'PostgreSQL Global Development Group', 'PostgreSQL 18'),
  query: source('PostgreSQL 18: Using EXPLAIN', 'https://www.postgresql.org/docs/18/using-explain.html', 'PostgreSQL Global Development Group', 'PostgreSQL 18'),
  spring: source('Spring Boot Reference Documentation', 'https://docs.spring.io/spring-boot/reference/', 'VMware', 'Spring Boot reference checked 2026-10-06'),
  springMvc: source('Spring Framework: @ResponseBody', 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/responsebody.html', 'VMware', 'Spring Framework reference checked 2026-10-06'),
  validation: source('Spring Framework: Bean Validation', 'https://docs.spring.io/spring-framework/reference/core/validation/beanvalidation.html', 'VMware', 'Spring Framework reference checked 2026-10-06'),
  jpa: source('Spring Data JPA: Transactionality', 'https://docs.spring.io/spring-data/jpa/reference/jpa/transactions.html', 'VMware', 'Spring Data JPA reference checked 2026-10-06'),
  junit: source('JUnit 6.1.3 User Guide', 'https://docs.junit.org/6.1.3/overview.html', 'JUnit', 'JUnit 6.1.3'),
  auth: source('OWASP Cheat Sheet: Authentication', 'https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html', 'OWASP', 'Living guidance checked 2026-10-06'),
  authz: source('OWASP Cheat Sheet: Authorization', 'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html', 'OWASP', 'Living guidance checked 2026-10-06'),
  csrf: source('OWASP Cheat Sheet: CSRF Prevention', 'https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html', 'OWASP', 'Living guidance checked 2026-10-06'),
  git: source('Pro Git Book', 'https://git-scm.com/book/en/v2', 'Software Freedom Conservancy', 'Pro Git 2nd edition online'),
  idempotency: source('AWS Builders’ Library: Making retries safe with idempotent APIs', 'https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/', 'Amazon Web Services', 'AWS Builders’ Library checked 2026-10-06'),
  outbox: source('Transactional Outbox pattern', 'https://microservices.io/patterns/data/transactional-outbox.html', 'microservices.io', 'Pattern reference checked 2026-10-06'),
  docker: source('Docker: Get Started', 'https://docs.docker.com/get-started/', 'Docker', 'Documentation checked 2026-10-06'),
  compose: source('Docker Docs: Compose', 'https://docs.docker.com/compose/', 'Docker', 'Documentation checked 2026-10-06'),
};

function module(input: {
  key: string; title: string; summary: string; order: number; foundationRefs?: FoundationModuleRef[];
  learnMore: LearningPathCatalogInput['sections'][number]['modules'][number]['learnMore']; prerequisites?: string[]; demoCourseRefs?: DemoCourseRef[];
}) {
  return {
    key: input.key,
    title: input.title,
    summary: input.summary,
    order: input.order,
    estimatedMinutes: 20,
    prerequisites: input.prerequisites ?? [],
    foundationRefs: input.foundationRefs ?? [],
    demoCourseRefs: input.demoCourseRefs ?? [],
    learnMore: input.learnMore,
    optionalCourses: [],
  };
}

function section(input: {
  key: string; title: string; summary: string; modules: ReturnType<typeof module>[]; order?: number; prerequisites?: string[];
}) {
  return { ...input, order: input.order ?? 0, prerequisites: input.prerequisites ?? [] };
}

function manifest(input: Omit<LearningPathManifest, 'sections'> & { sections: ReturnType<typeof section>[] }): LearningPathManifest {
  return input;
}

/** Product hierarchy is Learning Path → Section → Module; pack/unit references stay internal. */
const authoredLearningPathManifests: readonly LearningPathManifest[] = [
  manifest({
    key: 'programming-foundations', title: 'Programming Foundations', titleVi: 'Nền tảng lập trình',
    description: 'Subset ban đầu dạy đọc kiểu dữ liệu, giá trị và control flow bằng Java làm ví dụ. Decomposition, collections tổng quát, JSON và Promise bridge sẽ được bổ sung trước khi path claim rộng hơn.',
    aliases: ['lập trình cơ bản', 'programming basics', 'variables', 'loops', 'functions'],
    audience: ['Người đã biết cú pháp code nhỏ nhưng muốn đọc luồng dữ liệu và debug có hệ thống.'],
    prerequisites: ['Có editor, terminal và biết chạy một chương trình nhỏ.'],
    outcomes: ['Trace giá trị, nhánh và vòng lặp trong một chương trình Java nhỏ.', 'Nhận diện phép parse, range validation và lỗi biên.'],
    technologyKeys: ['programming', 'java'],
    sections: [section({ key: 'read-code-flow', title: 'Đọc dữ liệu và control flow', summary: 'Module đầu có kiến thức, ví dụ, bài tự luyện và nguồn; ngôn ngữ-neutral programming breadth vẫn được ghi rõ là planned.', modules: [
      module({ key: 'types-values-control-flow', title: 'Types, values and control flow', summary: 'Đọc type, giá trị khởi tạo, nhánh và vòng lặp; Java được dùng làm ngôn ngữ minh họa cho subset này.', order: 0, foundationRefs: [java('JAVA_TYPES_CONTROL')], learnMore: [sources.java] }),
    ] })],
  }),
  manifest({
    key: 'git-project-workflow', title: 'Git and Project Workflow', titleVi: 'Git & kỹ năng làm việc trong dự án',
    description: 'Subset có thể học về working tree, index, commit, branch và thao tác history an toàn. Team remote workflow, conflict lab và collaborative review rộng hơn vẫn chưa được claim.',
    aliases: ['Git', 'source control', 'version control', 'branch', 'commit'],
    audience: ['Người biết code và muốn đọc thay đổi, lưu lịch sử và tránh thao tác phá hủy ngoài ý muốn.'],
    prerequisites: ['Biết dùng terminal và có thể đọc file source.'],
    outcomes: ['Giải thích working tree, index, commit và diff.', 'Phân biệt revert bổ sung history với reset có thể bỏ local work.'],
    technologyKeys: ['git'],
    sections: [section({ key: 'history-and-safe-changes', title: 'Lịch sử và thay đổi an toàn', summary: 'Một module Git cốt lõi hiện có; conflict, remote workflow và collaboration lesson khác vẫn planned.', modules: [
      module({ key: 'git-change-history', title: 'Đọc và giữ lịch sử Git an toàn', summary: 'Dùng status/diff/stage/history để biết thay đổi đang ở đâu và chọn undo theo phạm vi chia sẻ.', order: 0, foundationRefs: [java('JAVA_GIT')], demoCourseRefs: [{ manifestKey: 'git-team', reason: 'Course Creator tự chọn để thực hành quy trình Git nhiều nhánh.', outcomeKeys: ['git-review', 'safe-history'] }], learnMore: [sources.git] }),
    ] })],
  }),
  manifest({
    key: 'web-application-foundations', title: 'Web Application Foundations', titleVi: 'Phát triển Web: từ trang đến ứng dụng',
    description: 'Có một usable slice exact O1–O4 về API-connected UI state và recovery. Semantic HTML/forms, responsive design, focus/accessibility và browser fundamentals khác vẫn planned.',
    aliases: ['web development', 'web application', 'HTML', 'CSS', 'JavaScript', 'frontend'],
    audience: ['Người biết code cơ bản muốn hiểu cách giao diện web tiêu thụ API và phản ứng với request state.'],
    prerequisites: ['Biết biến, điều kiện, array và đọc JSON request/response.'],
    outcomes: ['Phân biệt empty/error và ngăn stale response ghi đè context mới.', 'Chọn recovery bounded theo request contract.'],
    technologyKeys: ['html', 'css', 'javascript', 'web-apis'],
    sections: [section({ key: 'api-connected-interface', title: 'Giao diện nối với API', summary: 'Bốn Unit exact v6 được nhóm thành module có đủ quiz; web layout/semantic form breadth chưa được tuyên bố supported.', modules: [
      module({ key: 'api-connected-ui-state', title: 'Trạng thái giao diện kết nối API và cách phục hồi', summary: 'Kết hợp trao đổi HTTP, trạng thái giao diện, định danh request và cách phục hồi; đây là một phần của ứng dụng Web, không phải toàn bộ chương trình Web.', order: 0, foundationRefs: [v6('WEB_HTTP_BOUNDARY'), v6('WEB_API_UI_STATES'), v6('WEB_API_REQUEST_RACE'), v6('WEB_REQUEST_RECOVERY')], demoCourseRefs: [{ manifestKey: 'api-ui', reason: 'Course Creator tự chọn để thực hành thêm về HTTP và trạng thái giao diện.', outcomeKeys: ['api-contract', 'async-ui-state'] }], learnMore: [sources.httpOverview, sources.fetch, sources.idempotency] }),
      module({ key: 'semantic-forms-planned', title: 'Semantic forms and accessible controls', summary: 'Semantic form, label, focus order và browser validation cần authored content trước khi có thể bắt đầu.', order: 1, prerequisites: ['api-connected-ui-state'], learnMore: [source('MDN: Forms', 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Structuring_content/HTML_forms', 'MDN', 'Living documentation checked 2026-10-06')] }),
      module({ key: 'responsive-layout-planned', title: 'Responsive layout and typography', summary: 'Responsive layout, readable type and focus-visible behavior are planned lessons without a Foundation Unit yet.', order: 2, learnMore: [source('MDN: CSS layout', 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/CSS_layout', 'MDN', 'Living documentation checked 2026-10-06')] }),
    ] })],
  }),
  manifest({
    key: 'http-api-fundamentals', title: 'HTTP and API Fundamentals', titleVi: 'HTTP & API: hiểu và xử lý giao tiếp ứng dụng',
    description: 'Exact O1–O4 v6 đã được nhóm thành một Knowledge Module với bốn Unit, quiz, giải thích và nguồn. Các bài URL/DNS/auth/pagination chuyên sâu ngoài contract này không được suy ra thành supported.',
    aliases: ['HTTP', 'API', 'REST', 'request response', 'idempotency'],
    audience: ['Người xây hoặc kiểm tra client/backend API và cần reasoning về status, state, timeout và retry.'],
    prerequisites: ['Biết đọc variables, conditions, arrays và JSON.', 'Có thể chạy một ví dụ client nhỏ.'],
    outcomes: ['Đọc request/response và phân biệt success, empty, error.', 'Giải thích request race, cancellation, timeout và retry bounded.'],
    technologyKeys: ['http', 'rest', 'web-apis'],
    sections: [section({ key: 'http-api-recovery', title: 'HTTP/API state và recovery', summary: 'Một module duy nhất pin đủ bốn Unit của exact Foundation v6 scope.', modules: [
      module({ key: 'http-api-state-recovery', title: 'HTTP/API state and bounded recovery', summary: 'Học HTTP boundary, UI state, request identity và timeout/retry qua bốn Unit v6 không bị clone hay đổi lịch sử.', order: 0, foundationRefs: [v6('WEB_HTTP_BOUNDARY'), v6('WEB_API_UI_STATES'), v6('WEB_API_REQUEST_RACE'), v6('WEB_REQUEST_RECOVERY')], learnMore: [sources.httpOverview, sources.http, sources.fetch, sources.idempotency] }),
    ] })],
  }),
  manifest({
    key: 'java-foundations', title: 'Java Foundations', titleVi: 'Nền tảng Java',
    description: 'Free subset về Java types, object/equality, generics, exceptions và testing. Java Backend với Spring là path riêng; không claim interview readiness hoặc JVM expertise.',
    aliases: ['Java core', 'Java basics', 'JVM', 'OOP', 'phỏng vấn Java'],
    audience: ['Người đã đọc code cơ bản và muốn học Java trước khi chuyên sâu backend.'],
    prerequisites: ['Biết biến, điều kiện và vòng lặp ở ngôn ngữ bất kỳ.', 'Có JDK/editor và terminal.'],
    outcomes: ['Giải thích type/control flow, object/equality, collections và exception boundaries.', 'Viết bài tự luyện nhỏ có test mà không claim mastery.'],
    technologyKeys: ['java', 'jdk', 'jvm'],
    sections: [section({ key: 'java-language-core', title: 'Ngôn ngữ và object contracts', summary: 'Four authored Java modules form a usable core; JVM depth, streams, concurrency and performance remain out of supported scope.', modules: [
      module({ key: 'java-types-control-flow', title: 'Types, values and control flow', summary: 'Chọn type theo miền giá trị, validation và đọc nhánh/vòng lặp ở các biên.', order: 0, foundationRefs: [java('JAVA_TYPES_CONTROL')], learnMore: [sources.java] }),
      module({ key: 'java-objects-collections', title: 'Object, equality, collections and generics', summary: 'Chọn collection theo thứ tự, uniqueness, lookup, equality và variance contract.', order: 1, prerequisites: ['java-types-control-flow'], foundationRefs: [java('JAVA_OBJECT_COLLECTIONS')], learnMore: [sources.objects, sources.java] }),
      module({ key: 'java-exceptions', title: 'Exceptions and error boundaries', summary: 'Catch, translate hoặc propagate lỗi tại boundary có thể hành động.', order: 2, prerequisites: ['java-types-control-flow'], foundationRefs: [java('JAVA_EXCEPTIONS')], learnMore: [sources.exceptions] }),
      module({ key: 'java-testing-basics', title: 'Unit and integration testing basics', summary: 'Chọn test boundary và assertion bảo vệ behavior mà caller cần.', order: 3, prerequisites: ['java-objects-collections', 'java-exceptions'], foundationRefs: [java('JAVA_TESTING')], learnMore: [sources.junit] }),
    ] })],
  }),
  manifest({
    key: 'java-backend-with-spring', title: 'Java Backend with Spring', titleVi: 'Java Backend với Spring',
    description: 'Usable free core đi từ Java/HTTP/SQL tới Spring REST, validation, persistence, testing, security và deployment basics. Không cấp chứng nhận production readiness; Creator Course chỉ là lựa chọn học sâu hơn.',
    aliases: ['Java Backend', 'Spring Boot', 'Spring MVC', 'Spring Data JPA'],
    audience: ['Người biết Java và muốn nối REST API, relational data, validation, security và testing.'],
    prerequisites: ['Có Java core và SQL căn bản hoặc tương đương.', 'Biết request/response HTTP.'],
    outcomes: ['Giải thích boundary giữa controller, service, persistence và validation.', 'Nhận diện ownership, transaction và failure cases trước deploy.'],
    technologyKeys: ['java', 'spring-boot', 'spring-mvc', 'spring-data-jpa'],
    sections: [section({ key: 'java-backend-core', title: 'Java, HTTP và relational foundation', summary: 'Core path theo đúng sequence Java Core → HTTP/API → Database/SQL → Spring → Validation → Persistence → Testing → Security → Deployment.', modules: [
      module({ key: 'java-core', title: 'Java Core', summary: 'Kiểu, object và exception cần thiết để học các module backend phía sau.', order: 0, foundationRefs: [java('JAVA_TYPES_CONTROL'), java('JAVA_OBJECT_COLLECTIONS'), java('JAVA_EXCEPTIONS')], demoCourseRefs: [{ manifestKey: 'java-collections', reason: 'Course Creator tự chọn để thực hành collection và equality.', outcomeKeys: ['collection-selection', 'equality-contract'] }], learnMore: [sources.java, sources.objects, sources.exceptions] }),
      module({ key: 'http-api', title: 'HTTP/API', summary: 'Đọc request, status, body contract, resource boundary và intent identity.', order: 1, prerequisites: ['java-core'], foundationRefs: [java('JAVA_HTTP_API')], learnMore: [sources.http] }),
      module({ key: 'database-sql', title: 'Database/SQL', summary: 'Dùng ràng buộc quan hệ, join và reasoning giao dịch trước khi học persistence trong Spring.', order: 2, prerequisites: ['http-api'], foundationRefs: [java('JAVA_SQL_RELATIONAL'), java('JAVA_SQL_JOINS_TRANSACTIONS')], demoCourseRefs: [{ manifestKey: 'sql-reports', reason: 'Course Creator tự chọn để luyện join, cardinality và tổng hợp dữ liệu.', outcomeKeys: ['sql-joins', 'aggregate-grain'] }], learnMore: [sources.sql] }),
      module({ key: 'spring-boot-rest', title: 'Spring Boot and REST', summary: 'Nối container configuration, dependency injection, controller và response contract.', order: 3, prerequisites: ['database-sql'], foundationRefs: [java('JAVA_SPRING_DI_CONFIG'), java('JAVA_SPRING_REST')], learnMore: [sources.spring, sources.springMvc] }),
      module({ key: 'validation-errors', title: 'Kiểm tra dữ liệu và xử lý lỗi', summary: 'Kiểm tra input tại ranh giới, giữ invariant ở service/database và trả lỗi có thể hành động.', order: 4, prerequisites: ['spring-boot-rest'], foundationRefs: [java('JAVA_VALIDATION_ERRORS')], demoCourseRefs: [{ manifestKey: 'spring-validation-testing', reason: 'Course Creator tự chọn để học sâu hơn về validation và kiểm thử Spring Boot.', outcomeKeys: ['boundary-validation', 'spring-testing'] }], learnMore: [sources.validation] }),
      module({ key: 'persistence', title: 'Persistence', summary: 'Chọn JPA fetch/transaction scope và giữ side effect ngoài database boundary.', order: 5, prerequisites: ['validation-errors'], foundationRefs: [java('JAVA_JPA_PERSISTENCE')], learnMore: [sources.jpa] }),
      module({ key: 'testing', title: 'Testing', summary: 'Phân biệt unit/integration evidence và kiểm tra behavior qua persistence boundary.', order: 6, prerequisites: ['persistence'], foundationRefs: [java('JAVA_TESTING')], learnMore: [sources.junit] }),
      module({ key: 'security-basics', title: 'Security basics', summary: 'Phân biệt identity, authentication, authorization, resource ownership và CSRF boundary.', order: 7, prerequisites: ['testing'], foundationRefs: [java('JAVA_SECURITY')], learnMore: [sources.auth, sources.authz, sources.csrf] }),
      module({ key: 'deployment-basics', title: 'Cơ bản về triển khai', summary: 'Kiểm tra cấu hình container, cổng, readiness, dữ liệu lưu bền và tín hiệu khôi phục.', order: 8, prerequisites: ['security-basics'], foundationRefs: [java('JAVA_DOCKER_DEPLOY'), java('JAVA_BACKEND_OPERATIONS')], demoCourseRefs: [{ manifestKey: 'docker-compose', reason: 'Course Creator tự chọn để thực hành cấu hình runtime và Docker Compose.', outcomeKeys: ['container-runtime', 'compose-readiness'] }], learnMore: [sources.docker, sources.compose] }),
    ] })],
  }),
  manifest({
    key: 'backend-development', title: 'Backend Development: Contracts and Reliability', titleVi: 'Backend Development: contract, dữ liệu và reliability',
    description: 'Subset về HTTP outcome, relational invariant, authorization và duplicate/unknown side effects. Java được dùng làm context hiện có; language-neutral curriculum đầy đủ vẫn cần author thêm.',
    aliases: ['backend', 'API backend', 'reliability', 'service design'],
    audience: ['Người đã làm endpoint và muốn reasoning rõ về quyền, retry, transaction và failure.'],
    prerequisites: ['Có một backend language căn bản.', 'Biết đọc HTTP và SQL cơ bản.'],
    outcomes: ['Tách authentication, authorization, transaction và side-effect boundaries.', 'Giải thích duplicate/unknown outcome và recovery owner.'],
    technologyKeys: ['backend', 'http', 'sql', 'distributed-systems'],
    sections: [section({ key: 'backend-contracts', title: 'Contract and reliability boundaries', summary: 'Bốn modules có knowledge quiz thực về HTTP, SQL transaction, validation/security và message delivery.', modules: [
      module({ key: 'backend-http-contract', title: 'HTTP/API contract and status', summary: 'Đọc status cùng payload và side effect trước khi coi thao tác đã hoàn tất.', order: 0, foundationRefs: [java('JAVA_HTTP_API')], learnMore: [sources.http] }),
      module({ key: 'backend-database-boundary', title: 'Database invariant and transaction boundary', summary: 'Constraint bảo vệ invariant dưới concurrency; local transaction không rollback được external effect.', order: 1, prerequisites: ['backend-http-contract'], foundationRefs: [java('JAVA_SQL_RELATIONAL'), java('JAVA_SQL_JOINS_TRANSACTIONS')], learnMore: [sources.sql] }),
      module({ key: 'backend-validation-security', title: 'Validation, authorization and ownership', summary: 'Validate input và enforce actor/action/resource ownership ở trusted server boundary.', order: 2, prerequisites: ['backend-database-boundary'], foundationRefs: [java('JAVA_VALIDATION_ERRORS'), java('JAVA_SECURITY')], learnMore: [sources.validation, sources.authz] }),
      module({ key: 'backend-distributed-communication', title: 'Service communication and duplicate delivery', summary: 'Outbox ghi intent cùng transaction; consumer phải xử lý lặp bằng idempotency/dedup.', order: 3, prerequisites: ['backend-validation-security'], foundationRefs: [java('JAVA_BACKEND_DISTRIBUTED_COMM')], learnMore: [sources.idempotency, sources.outbox] }),
    ] })],
  }),
  manifest({
    key: 'database-sql-foundations', title: 'Database and SQL Foundations', titleVi: 'Database & SQL Foundations',
    description: 'Có subset thật về relational constraints, join/cardinality và transaction boundary. Query plans, indexing, migration, backup và database operations sâu hơn còn planned.',
    aliases: ['SQL', 'PostgreSQL', 'database', 'relational database', 'joins', 'indexes'],
    audience: ['Người biết CRUD và muốn thiết kế relational invariant, đọc join/query và transaction.'],
    prerequisites: ['Biết biểu diễn record/list ở mức cơ bản.', 'Có thể dùng một SQL client development.'],
    outcomes: ['Dùng constraints cho invariant dưới concurrent write.', 'Nhận diện join cardinality, aggregate grain và transaction limits.'],
    technologyKeys: ['sql', 'postgresql', 'relational-database'],
    sections: [section({ key: 'relational-model-and-queries', title: 'Relational model and query reasoning', summary: 'Hai modules Foundation khả dụng; query plan/tuning lessons cần nội dung riêng trước khi bắt đầu.', modules: [
      module({ key: 'relational-constraints', title: 'Keys, constraints and NULL', summary: 'Phân biệt primary/foreign/unique/check constraint với authorization; NULL có semantics riêng.', order: 0, foundationRefs: [java('JAVA_SQL_RELATIONAL')], learnMore: [sources.sql] }),
      module({ key: 'join-transaction-reasoning', title: 'Join cardinality and transaction reasoning', summary: 'Nhận diện row multiplication, aggregate grain và giới hạn của một database transaction.', order: 1, prerequisites: ['relational-constraints'], foundationRefs: [java('JAVA_SQL_JOINS_TRANSACTIONS')], learnMore: [sources.sql] }),
      module({ key: 'query-plan-planned', title: 'Read a query plan before tuning', summary: 'Query plan, index/selectivity và observed-versus-estimated rows cần module Foundation riêng.', order: 2, prerequisites: ['join-transaction-reasoning'], learnMore: [sources.query] }),
    ] })],
  }),
  manifest({
    key: 'microservices-distributed-communication', title: 'Microservices and Distributed Communication', titleVi: 'Microservices & giao tiếp phân tán',
    description: 'Subset có thể học về service ownership, synchronous timeout, event delivery, outbox, deduplication và recovery. Microservices không mặc định tốt hơn modular monolith; đây không phải production qualification.',
    aliases: ['microservices', 'distributed systems', 'event-driven', 'outbox', 'Kafka'],
    audience: ['Backend developers đã hiểu API, transaction và triển khai ứng dụng cơ bản.'],
    prerequisites: ['Biết request/response và transaction relational database.', 'Nên biết runtime/container basics.'],
    outcomes: ['Chọn sync call hay message theo latency, ownership và failure.', 'Giải thích outbox, duplicate delivery, retry limit và reconciliation owner.'],
    technologyKeys: ['microservices', 'kafka', 'distributed-systems', 'http'],
    sections: [section({ key: 'distributed-boundaries', title: 'Ownership, delivery and recovery', summary: 'Một module authored về distributed communication có quiz đủ; decomposition/observability breadth còn planned.', modules: [
      module({ key: 'outbox-and-duplicate-delivery', title: 'Service communication, outbox and duplicate delivery', summary: 'So sánh sync/event và xử lý timeout, transactional outbox, duplicate message, DLQ và reconciliation.', order: 0, foundationRefs: [java('JAVA_BACKEND_DISTRIBUTED_COMM')], learnMore: [sources.idempotency, sources.outbox] }),
      module({ key: 'bounded-contexts-planned', title: 'Bounded contexts and service ownership', summary: 'Chọn modular monolith hay service boundary theo ownership/data constraints; cần module có source-backed examples trước khi bắt đầu.', order: 1, prerequisites: ['outbox-and-duplicate-delivery'], learnMore: [source('Azure Architecture Center: Microservices style', 'https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/microservices', 'Microsoft Learn', 'Architecture guidance checked 2026-10-06')] }),
    ] })],
  }),
  manifest({
    key: 'system-design-application-operations', title: 'System Design and Application Operations', titleVi: 'Thiết kế hệ thống & vận hành ứng dụng',
    description: 'Subset thật về container/runtime configuration, port/network, readiness, persistent data và recovery. Architecture constraints/estimation, observability breadth và runbook/backup project còn planned.',
    aliases: ['system design', 'Docker', 'DevOps basics', 'deployment', 'operations'],
    audience: ['Người đã xây ứng dụng và muốn chạy, quan sát, kiểm tra readiness và recovery an toàn hơn.'],
    prerequisites: ['Biết HTTP/API, SQL cơ bản và Git.', 'Có thể chạy app trong terminal.'],
    outcomes: ['Phân biệt image, container, config và persistent data.', 'Phân biệt readiness, liveness, backup và restore evidence.'],
    technologyKeys: ['docker', 'operations', 'system-design', 'backend'],
    sections: [section({ key: 'application-runtime', title: 'Application runtime and operations', summary: 'Foundation hiện có modules về deployment, health và app recovery; system design rộng hơn chưa được tuyên bố supported.', modules: [
      module({ key: 'container-runtime-boundary', title: 'Container and runtime boundary', summary: 'Image, container, host port, runtime secret/config và persistent data cần kiểm riêng.', order: 0, foundationRefs: [java('JAVA_DOCKER_DEPLOY')], learnMore: [sources.docker, sources.compose] }),
      module({ key: 'readiness-and-recovery', title: 'Readiness, health and restore evidence', summary: 'Readiness điều khiển nhận traffic; backup chỉ đáng tin sau khi restore rehearsal xác nhận dữ liệu/hành vi.', order: 1, prerequisites: ['container-runtime-boundary'], foundationRefs: [java('JAVA_BACKEND_OPERATIONS')], learnMore: [sources.docker] }),
      module({ key: 'system-design-constraints-planned', title: 'Constraints, estimation and trade-offs', summary: 'Latency/throughput estimation, system context, resource budget và design worksheet cần source-backed module riêng.', order: 2, prerequisites: ['readiness-and-recovery'], learnMore: [source('AWS Well-Architected Framework', 'https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html', 'Amazon Web Services', 'Framework guidance checked 2026-10-06')] }),
    ] })],
  }),
];

const localizedPathTitles: Readonly<Record<string, string>> = {
  'programming-foundations': 'Nền tảng lập trình',
  'git-project-workflow': 'Git và quy trình làm việc trong dự án',
  'web-application-foundations': 'Nền tảng ứng dụng Web',
  'http-api-fundamentals': 'Nền tảng HTTP và API',
  'java-foundations': 'Nền tảng Java',
  'java-backend-with-spring': 'Java Backend với Spring',
  'backend-development': 'Backend: hợp đồng và độ tin cậy',
  'database-sql-foundations': 'Nền tảng Database và SQL',
  'microservices-distributed-communication': 'Microservices và giao tiếp phân tán',
  'system-design-application-operations': 'Thiết kế hệ thống và vận hành ứng dụng',
};

const localizedSectionCopy: Readonly<Record<string, { title: string; summary: string }>> = {
  'read-code-flow': { title: 'Đọc dữ liệu và luồng điều khiển', summary: 'Bài đầu tiên đã có kiến thức, ví dụ, câu hỏi tự luyện và nguồn tham khảo; phần còn lại của nhập môn lập trình chưa được tuyên bố là đã có.' },
  'history-and-safe-changes': { title: 'Lịch sử và thay đổi an toàn', summary: 'Đã có bài về các thao tác Git cốt lõi; giải quyết xung đột, làm việc với kho dùng chung và phối hợp review cần bài riêng.' },
  'api-connected-interface': { title: 'Giao diện kết nối với API', summary: 'Bốn Unit exact v6 đã được nhóm thành module có quiz; bố cục web và biểu mẫu HTML ngữ nghĩa chưa được tuyên bố là nội dung học có sẵn.' },
  'http-api-recovery': { title: 'Trạng thái HTTP/API và cách phục hồi', summary: 'Một module ghép đúng cả bốn Unit của Foundation v6.' },
  'java-language-core': { title: 'Ngôn ngữ và hợp đồng object', summary: 'Bốn module Java đã biên soạn tạo thành phần nền tảng có thể học; kiến thức chuyên sâu về JVM, stream, đồng thời và hiệu năng chưa nằm trong phạm vi hỗ trợ.' },
  'java-backend-core': { title: 'Java, HTTP và nền tảng cơ sở dữ liệu', summary: 'Lộ trình cốt lõi đi theo thứ tự: Java Core → HTTP/API → Database/SQL → Spring → kiểm tra dữ liệu và lỗi → persistence → kiểm thử → bảo mật → triển khai.' },
  'backend-contracts': { title: 'Ranh giới hợp đồng và độ tin cậy', summary: 'Bốn module đã có kiến thức và quiz về HTTP, giao dịch SQL, kiểm tra dữ liệu/bảo mật và chuyển tin nhắn.' },
  'relational-model-and-queries': { title: 'Mô hình quan hệ và phân tích truy vấn', summary: 'Đã có hai module Foundation có thể học; bài về query plan và tinh chỉnh truy vấn cần nội dung riêng trước khi bắt đầu.' },
  'distributed-boundaries': { title: 'Quyền sở hữu, chuyển giao và phục hồi', summary: 'Đã có một module giao tiếp phân tán kèm quiz; phần phân rã service và quan sát hệ thống vẫn đang chờ biên soạn.' },
  'application-runtime': { title: 'Môi trường chạy và vận hành ứng dụng', summary: 'Foundation đã có module về triển khai, health và khôi phục ứng dụng; chưa tuyên bố hỗ trợ toàn bộ system design.' },
};

const localizedModuleCopy: Readonly<Record<string, { title: string; summary: string }>> = {
  'types-values-control-flow': { title: 'Kiểu dữ liệu, giá trị và luồng điều khiển', summary: 'Đọc kiểu, giá trị khởi tạo, nhánh và vòng lặp; Java là ngôn ngữ minh họa cho phần kiến thức hiện có.' },
  'git-change-history': { title: 'Đọc và giữ lịch sử Git an toàn', summary: 'Dùng status, diff, stage và history để xác định thay đổi ở đâu, rồi chọn cách hoàn tác phù hợp với phạm vi chia sẻ.' },
  'api-connected-ui-state': { title: 'Trạng thái giao diện kết nối API và cách phục hồi', summary: 'Kết hợp trao đổi HTTP, trạng thái giao diện, định danh request và cách phục hồi; đây là một phần của ứng dụng Web, không phải toàn bộ chương trình Web.' },
  'semantic-forms-planned': { title: 'Biểu mẫu ngữ nghĩa và điều khiển dễ truy cập', summary: 'Biểu mẫu ngữ nghĩa, nhãn, thứ tự focus và kiểm tra trên trình duyệt cần được biên soạn trước khi bắt đầu.' },
  'responsive-layout-planned': { title: 'Bố cục thích ứng và kiểu chữ', summary: 'Bài về bố cục trên nhiều màn hình, kiểu chữ dễ đọc và focus-visible đang chờ biên soạn.' },
  'http-api-state-recovery': { title: 'Trạng thái HTTP/API và phục hồi có giới hạn', summary: 'Học ranh giới HTTP, trạng thái giao diện, định danh request và timeout/retry qua bốn Unit v6, không tạo bản sao hay thay đổi lịch sử.' },
  'java-types-control-flow': { title: 'Kiểu, giá trị và luồng điều khiển', summary: 'Chọn kiểu theo miền giá trị, kiểm tra dữ liệu và đọc nhánh/vòng lặp tại các ranh giới.' },
  'java-objects-collections': { title: 'Object, equality, collection và generics', summary: 'Chọn collection theo thứ tự, tính duy nhất, tra cứu, equality và hợp đồng variance.' },
  'java-exceptions': { title: 'Exception và ranh giới xử lý lỗi', summary: 'Bắt, chuyển đổi hoặc để lỗi lan truyền tại ranh giới có thể xử lý.' },
  'java-testing-basics': { title: 'Cơ bản về unit test và integration test', summary: 'Chọn ranh giới kiểm thử và assertion để bảo vệ hành vi mà bên gọi cần.' },
  'java-core': { title: 'Java Core', summary: 'Kiểu, object và exception cần thiết để học các module backend phía sau.' },
  'http-api': { title: 'HTTP/API', summary: 'Đọc request, status, hợp đồng body, ranh giới tài nguyên và định danh ý định.' },
  'database-sql': { title: 'Database/SQL', summary: 'Dùng ràng buộc quan hệ, join và reasoning giao dịch trước khi học persistence trong Spring.' },
  'spring-boot-rest': { title: 'Spring Boot và REST', summary: 'Kết nối cấu hình, dependency injection, controller và hợp đồng response.' },
  'validation-errors': { title: 'Kiểm tra dữ liệu và xử lý lỗi', summary: 'Kiểm tra input tại ranh giới, giữ invariant ở service/database và trả lỗi có thể hành động.' },
  'persistence': { title: 'Lưu trữ với JPA', summary: 'Chọn phạm vi fetch/giao dịch JPA và giữ side effect ngoài ranh giới database.' },
  'testing': { title: 'Kiểm thử', summary: 'Phân biệt bằng chứng unit/integration và kiểm tra hành vi qua ranh giới persistence.' },
  'security-basics': { title: 'Cơ bản về bảo mật', summary: 'Phân biệt identity, xác thực, phân quyền, quyền sở hữu tài nguyên và ranh giới CSRF.' },
  'deployment-basics': { title: 'Cơ bản về triển khai', summary: 'Kiểm tra cấu hình container, cổng, readiness, dữ liệu lưu bền và tín hiệu khôi phục.' },
  'backend-http-contract': { title: 'Hợp đồng và status HTTP/API', summary: 'Đọc status cùng payload và side effect trước khi kết luận thao tác đã hoàn tất.' },
  'backend-database-boundary': { title: 'Invariant database và ranh giới giao dịch', summary: 'Constraint bảo vệ invariant khi có ghi đồng thời; giao dịch nội bộ không thể rollback tác động bên ngoài.' },
  'backend-validation-security': { title: 'Kiểm tra dữ liệu, phân quyền và quyền sở hữu', summary: 'Kiểm tra input và enforce quyền actor/action/resource ở ranh giới server đáng tin cậy.' },
  'backend-distributed-communication': { title: 'Giao tiếp service và chuyển giao bị lặp', summary: 'Outbox ghi ý định cùng giao dịch; consumer xử lý message lặp bằng idempotency/dedup.' },
  'relational-constraints': { title: 'Khóa, constraint và NULL', summary: 'Phân biệt primary/foreign/unique/check constraint với phân quyền; NULL có ngữ nghĩa riêng.' },
  'join-transaction-reasoning': { title: 'Cardinality của join và reasoning về giao dịch', summary: 'Nhận diện việc nhân dòng, granularitiy của phép tổng hợp và giới hạn của giao dịch database.' },
  'query-plan-planned': { title: 'Đọc query plan trước khi tinh chỉnh', summary: 'Query plan, index/selectivity và so sánh số dòng ước tính với thực tế cần module Foundation riêng.' },
  'outbox-and-duplicate-delivery': { title: 'Giao tiếp service, outbox và chuyển giao lặp', summary: 'So sánh lời gọi đồng bộ với event; xử lý timeout, transactional outbox, message trùng, DLQ và đối soát.' },
  'bounded-contexts-planned': { title: 'Bounded context và quyền sở hữu service', summary: 'Chọn modular monolith hay ranh giới service theo quyền sở hữu và ràng buộc dữ liệu; cần ví dụ có nguồn trước khi học.' },
  'container-runtime-boundary': { title: 'Ranh giới container và môi trường chạy', summary: 'Cần kiểm tra riêng image, container, cổng host, bí mật/cấu hình runtime và dữ liệu lưu bền.' },
  'readiness-and-recovery': { title: 'Readiness, sức khỏe và bằng chứng khôi phục', summary: 'Readiness quyết định instance có nhận traffic không; chỉ tin vào backup sau khi diễn tập khôi phục xác nhận dữ liệu và hành vi.' },
  'system-design-constraints-planned': { title: 'Ràng buộc, ước lượng và đánh đổi thiết kế', summary: 'Ước lượng latency/throughput, system context, ngân sách tài nguyên và worksheet thiết kế cần module riêng có nguồn.' },
};

export const learningPathManifests: readonly LearningPathManifest[] = authoredLearningPathManifests.map((path) => ({
  ...path,
  title: localizedPathTitles[path.key] ?? path.title,
  titleVi: localizedPathTitles[path.key] ?? path.titleVi,
  sections: path.sections.map((section) => ({
    ...section,
    ...(localizedSectionCopy[section.key] ?? {}),
    modules: section.modules.map((module) => ({ ...module, ...(localizedModuleCopy[module.key] ?? {}) })),
  })),
}));

export function resolveManifestReferences(
  manifests: readonly LearningPathManifest[],
  versions: ReadonlyMap<string, { id: string; version: number; isFoundation: boolean; units: ReadonlySet<string> }>,
  courses: ReadonlyMap<string, { courseId: string; courseVersionId: string }> = new Map(),
): LearningPathCatalogInput[] {
  return manifests.map((manifest) => ({
    key: manifest.key,
    title: manifest.title,
    titleVi: manifest.titleVi,
    description: manifest.description,
    aliases: [...manifest.aliases],
    audience: [...manifest.audience],
    prerequisites: [...manifest.prerequisites],
    outcomes: [...manifest.outcomes],
    technologyKeys: [...manifest.technologyKeys],
    sections: manifest.sections.map((section) => ({
      ...section,
      modules: section.modules.map(({ foundationRefs, demoCourseRefs, ...catalogModule }) => ({
        ...catalogModule,
        references: foundationRefs.map((reference) => {
          const pack = versions.get(reference.packKey);
          if (!pack || pack.version !== reference.packVersion || !pack.isFoundation || !pack.units.has(reference.unitKey)) {
            throw new Error(`Missing exact published Foundation reference ${reference.packKey} v${reference.packVersion}/${reference.unitKey}`);
          }
          return { packVersionId: pack.id, unitKey: reference.unitKey };
        }),
        optionalCourses: [
          ...catalogModule.optionalCourses,
          ...demoCourseRefs.flatMap((reference) => {
            const course = courses.get(reference.manifestKey);
            return course ? [{ ...course, reason: reference.reason, outcomeKeys: [...reference.outcomeKeys] }] : [];
          }),
        ],
      })),
    })),
  }));
}
