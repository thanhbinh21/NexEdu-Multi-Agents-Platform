#!/usr/bin/env node

/**
 * Populate a bounded Pre-M6 development/demo surface through the owning APIs.
 * Dry-run is the default. This script never enrolls learners, records purchases,
 * creates ratings, grants mastery, or writes directly to owner databases.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHash, randomUUID } from 'node:crypto';

const require = createRequire(import.meta.url);
const { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } = require('../lib/development-identities.cjs');
const { resolveDevelopmentTarget, verifyDevelopmentTargets } = await import('../lib/development-targets.mjs');
loadDevelopmentIdentityEnv();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const manifestPath = path.join(root, 'scripts', 'fixtures', 'pre-m6-demo-manifest.json');
const apply = process.argv.includes('--apply');
const gateway = (process.env.GATEWAY_URL || 'http://localhost:8000').replace(/\/$/, '');
const demoPassword = process.env.E2E_PASSWORD;
const demoTag = 'development-demo';
const MIN_GATEWAY_REQUEST_INTERVAL_MS = 850;
let nextGatewayRequestAt = 0;
const sourceReviewAt = '2026-10-06T00:00:00.000Z';
const baseThumbnail = 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=80';

const persona = (key, name) => ({ key, name, email: `pre-m6-demo-${key}@nexedu.test`, accountType: 'LEARNER' });
const learnerSpecs = [
  persona('khanh-linh', 'Khánh Linh'), persona('tuan-anh', 'Tuấn Anh'), persona('bao-ngoc', 'Bảo Ngọc'),
  persona('hoang-nam', 'Hoàng Nam'), persona('thu-ha', 'Thu Hà'), persona('duc-long', 'Đức Long'),
];
const creatorSpecs = [
  { ...persona('mai-phuong', 'Mai Phương'), expertise: 'Web development', specialty: 'HTTP, giao diện bất đồng bộ và accessibility', experience: 5, bio: 'Creator demo phát triển NexEdu, viết về hợp đồng HTTP, trạng thái giao diện và khả năng sử dụng bằng bàn phím.', headline: 'Web, HTTP và khả năng truy cập', slug: 'mai-phuong-web', proposal: 'Giao diện web có trạng thái rõ ràng' },
  { ...persona('tran-minh', 'Trần Minh'), expertise: 'Java backend', specialty: 'Java Collections và Spring Boot APIs', experience: 6, bio: 'Creator demo phát triển NexEdu, chia sẻ ví dụ Java và Spring Boot với ranh giới input, dữ liệu và lỗi rõ ràng.', headline: 'Java và Spring Boot', slug: 'tran-minh-java', proposal: 'Java và Spring Boot API có ranh giới rõ' },
  { ...persona('le-an', 'Lê An'), expertise: 'Database engineering', specialty: 'SQL và PostgreSQL', experience: 7, bio: 'Creator demo phát triển NexEdu, tập trung vào truy vấn có thể giải thích, tính đúng dữ liệu và tối ưu có bằng chứng.', headline: 'SQL và PostgreSQL', slug: 'le-an-data', proposal: 'SQL để đọc và giải thích dữ liệu' },
  { ...persona('vu-huy', 'Vũ Huy'), expertise: 'Developer tooling', specialty: 'Git teamwork và Docker Compose', experience: 6, bio: 'Creator demo phát triển NexEdu, hướng dẫn phối hợp Git và vận hành ứng dụng nhiều dịch vụ trong môi trường phát triển.', headline: 'Git và Docker Compose', slug: 'vu-huy-devops', proposal: 'Git nhóm và môi trường Docker Compose' },
].map((creator) => ({ ...creator, accountType: 'LEARNER' }));

const q = (itemKey, prompt, choices, correctKey, rationale) => ({
  itemKey, prompt, choices: choices.map(([key, text]) => ({ key, text })), correctKey, rationale, points: 1,
});
const source = (title, url) => `${title} — ${url}`;
const lesson = (title, objective, ideas, example, misconception, practice, sources) => ({
  title, duration: 600,
  content: [
    `## Mục tiêu\n${objective}`,
    `## Ý chính\n${ideas.map((idea) => `- ${idea}`).join('\n')}`,
    `## Ví dụ\n${example}`,
    `## Ngộ nhận cần tránh\n${misconception}`,
    `## Tự luyện\n${practice}`,
    `## Nguồn học thêm\n${sources.map((item) => `- ${item}`).join('\n')}`,
    'Nội dung được viết mới cho dữ liệu demo phát triển NexEdu; đây là bằng chứng kỹ thuật, không phải review hoặc xác nhận của người học thật.',
  ].join('\n\n'),
});
const apiSources = [source('MDN Fetch API', 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API'), source('RFC 9110 — HTTP Semantics', 'https://www.rfc-editor.org/rfc/rfc9110'), source('MDN AbortController', 'https://developer.mozilla.org/en-US/docs/Web/API/AbortController')];
const gitSources = [source('Git documentation', 'https://git-scm.com/docs'), source('Pro Git — distributed workflows', 'https://git-scm.com/book/en/v2/Distributed-Git-Distributed-Workflows'), source('GitHub Docs — resolving merge conflicts', 'https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/addressing-merge-conflicts')];
const sqlSources = [source('PostgreSQL constraints', 'https://www.postgresql.org/docs/current/ddl-constraints.html'), source('PostgreSQL joins', 'https://www.postgresql.org/docs/current/queries-table-expressions.html'), source('PostgreSQL EXPLAIN', 'https://www.postgresql.org/docs/current/using-explain.html')];
const javaSources = [source('Dev.java — Collections Framework', 'https://dev.java/learn/api/collections-framework/'), source('Java 21 Collection API', 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Collection.html'), source('Java 21 Object API', 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Object.html')];
const springSources = [source('Spring Boot — validation', 'https://docs.spring.io/spring-boot/reference/io/validation.html'), source('Spring Framework — Web MVC', 'https://docs.spring.io/spring-framework/reference/web/webmvc.html'), source('Spring Boot — testing', 'https://docs.spring.io/spring-boot/reference/testing/index.html')];
const dockerSources = [source('Docker Compose overview', 'https://docs.docker.com/compose/'), source('Compose networking', 'https://docs.docker.com/compose/how-tos/networking/'), source('Compose startup order', 'https://docs.docker.com/compose/how-tos/startup-order/')];

const apiQuiz = [
  q('API_01', 'API trả 200 với items rỗng. Trạng thái nào đúng?', [['A', 'Tải thành công nhưng chưa có kết quả'], ['B', 'Lỗi mạng'], ['C', 'Đang tải']], 'A', 'HTTP success cùng representation hợp lệ và danh sách rỗng là trạng thái empty; lỗi mạng là nhánh khác.'),
  q('API_02', 'Endpoint trả 204. Client nên làm gì trước khi đọc JSON?', [['A', 'Parse body như object rỗng'], ['B', 'Theo contract, xử lý không có representation và không gọi JSON parser'], ['C', 'Retry ngay']], 'B', '204 biểu thị hoàn tất nhưng không có body; parse JSON có thể thất bại.'),
  q('API_03', 'Request A gửi trước B, nhưng A về sau. Cách nào giữ kết quả của ý định mới?', [['A', 'Commit mọi response theo thứ tự hoàn tất'], ['B', 'Gắn query key/sequence và chỉ commit response còn khớp context'], ['C', 'Ẩn lỗi bằng timeout']], 'B', 'Thứ tự hoàn tất không đảm bảo thứ tự gửi; identity guard ngăn response cũ ghi đè.'),
  q('API_04', 'POST timeout sau khi client mất kết nối. Điều gì đã được xác nhận?', [['A', 'Server chắc chắn rollback'], ['B', 'Server chắc chắn commit'], ['C', 'Chưa biết kết quả nghiệp vụ; cần reconcile theo contract']], 'C', 'Transport timeout không chứng minh transaction chưa commit; retry mù có thể lặp side effect.'),
];
const springQuiz = [
  q('SPRING_01', 'DTO nhận title chỉ gồm khoảng trắng. Nên chặn ở đâu?', [['A', 'Boundary validation trước side effect'], ['B', 'Chỉ ẩn nút ở giao diện'], ['C', 'Sau khi lưu repository']], 'A', 'Input không tin cậy cần được kiểm tra ở API boundary; giao diện không phải security boundary.'),
  q('SPRING_02', 'Creator A gọi cập nhật Course của Creator B. Service cần xác minh gì?', [['A', 'Chỉ role CREATOR'], ['B', 'Quyền trên resource và owner theo policy'], ['C', 'Tên Course']], 'B', 'Role chỉ mở nhóm capability; resource ownership phải được xác nhận trước mutation.'),
  q('SPRING_03', 'API lưu domain row rồi publish event trực tiếp, process có thể chết giữa hai bước. Pattern nào giảm lệch?', [['A', 'Ghi domain và outbox trong cùng owner transaction'], ['B', 'Tăng timeout của HTTP'], ['C', 'Bắt lỗi rồi trả 200']], 'A', 'Transactional outbox ghép state với ý định gửi; worker retry và consumer idempotent xử lý delivery.'),
  q('SPRING_04', 'Hai request cùng idempotency key đến đồng thời. Regression test nên xác nhận gì?', [['A', 'Nút submit bị disable'], ['B', 'Owner state chỉ có một side effect theo contract'], ['C', 'Hai request luôn chạy tuần tự ở browser']], 'B', 'UI guard giúp trải nghiệm; invariant idempotency cần được kiểm tra tại owner dưới concurrency.'),
];
const dockerQuiz = [
  q('DOCKER_01', 'App chạy trong Compose cần gọi database service `db`. Hostname nào thường đúng trong cùng network?', [['A', 'localhost'], ['B', 'db'], ['C', 'địa chỉ public của máy']], 'B', 'Tên service được DNS nội bộ Compose phân giải; localhost trong container là chính container đó.'),
  q('DOCKER_02', 'Container chuyển sang Running. Kết luận nào an toàn?', [['A', 'Dependency chắc chắn sẵn sàng'], ['B', 'Process đã start; readiness cần health check/retry riêng'], ['C', 'Database đã có dữ liệu']], 'B', 'Running không chứng minh service nhận kết nối hoặc hoàn tất khởi động.'),
  q('DOCKER_03', 'Cấu hình password trong file `.env` có nghĩa file đã mã hóa chưa?', [['A', 'Có, Compose tự mã hóa'], ['B', 'Không; vẫn phải ignore, bảo vệ và tránh log/commit'], ['C', 'Có nếu tên biến viết hoa']], 'B', '`.env` chỉ là cách đưa config vào process; nó không tự tạo secret storage.'),
  q('DOCKER_04', 'Lệnh dọn volume có thể xóa điều gì?', [['A', 'Chỉ cache build'], ['B', 'Database state lưu trong named volume'], ['C', 'Không thể xóa dữ liệu']], 'B', 'Volume có thể chứa dữ liệu bền; xác nhận target trước khi chạy lệnh destructive.'),
];

const courses = [
  { key: 'api-ui', creatorKey: 'mai-phuong', price: 0, level: 'BEGINNER', title: 'Đọc API và xử lý trạng thái giao diện', description: 'Dữ liệu demo phát triển NexEdu. Course miễn phí, content-first về HTTP response và trạng thái giao diện bất đồng bộ.', outcomes: ['Đọc HTTP contract và cập nhật giao diện an toàn khi dữ liệu rỗng, lỗi hoặc response đến muộn.'], sections: [
    { title: 'Đọc đúng hợp đồng HTTP', lessons: [
      lesson('Status, header và body', 'Phân biệt kết quả HTTP với representation client nhận được.', ['Status mô tả kết quả ở tầng HTTP; body mang dữ liệu theo contract.', 'Content-Type xác định cách diễn giải body.', '204 thành công nhưng không có representation; 4xx/5xx là lỗi theo contract.', 'Fetch thường resolve với HTTP error nên cần kiểm tra response.ok/status.'], 'Search trả 200 với items rỗng là success-empty; 503 cần error state.', '2xx không đảm bảo body đúng schema và body rỗng không tự là lỗi.', 'Viết nhánh cho 200 JSON, 204 và 503 theo endpoint contract.', apiSources),
      lesson('Parse body và kiểm tra shape', 'Giữ lỗi mạng, lỗi HTTP và lỗi parse thành trạng thái riêng.', ['Đọc status trước khi parse nếu endpoint có thể trả 204.', 'Kiểm tra shape JSON ở runtime trước khi dùng field.', 'Gắn lỗi với request context hiện hành.', 'Không hiển thị raw response hoặc stack trace.'], 'HTML proxy error không phải danh sách rỗng chỉ vì parser không nhận JSON.', 'Gọi response.json() vô điều kiện có thể tạo lỗi giả ở 204.', 'Tạo parser cho success, empty và error; thử body rỗng và shape sai.', apiSources),
      lesson('Recovery theo mức chắc chắn', 'Chọn hành động tiếp theo theo loại lỗi và độ chắc chắn của kết quả.', ['Validation cần dữ liệu người dùng có thể sửa.', '401 có thể yêu cầu đăng nhập rồi quay lại context.', 'Retry chỉ phù hợp lỗi có khả năng hồi phục.', 'Mutation timeout chưa cho biết server đã commit hay chưa.'], 'Khi tải thất bại, giữ query để thử lại thay vì báo chắc chắn mất dữ liệu.', 'Client timeout không chứng minh server đã rollback.', 'Chọn message/action cho 401, 403, 422, 503 và timeout.', apiSources),
    ] },
    { title: 'Giữ context khi giao diện thay đổi', lessons: [
      lesson('Loading, empty và error', 'Diễn đạt trạng thái request hiện hành thay vì suy từ mảng trống.', ['Loading là đang chờ kết quả hiện tại.', 'Empty là response thành công có zero items.', 'Error cần cách phục hồi riêng.', 'Dữ liệu cũ chỉ được giữ khi đánh dấu stale rõ ràng.'], 'Query Spring đang tải chưa phải empty; 200 với mảng rỗng mới là empty.', 'Giá trị khởi tạo [] không phân biệt loading với empty.', 'Lập state machine cho loading, empty, error, retry và success.', apiSources),
      lesson('Ngăn response cũ ghi đè', 'Chỉ commit response khớp query và context hiện tại.', ['Request hoàn tất khác thứ tự gửi.', 'Query key/sequence gắn response với intent.', 'Invalidate khi query, goal hoặc account đổi.', 'AbortController không thay identity guard.'], 'A tìm Java, B tìm Spring; A về muộn không được thay danh sách B.', 'Request gửi sau không chắc trả về sau.', 'Resolve hai promise ngược thứ tự rồi so nội dung và URL.', apiSources),
      lesson('Giữ focus và input sau thao tác', 'Giúp người dùng bàn phím tiếp tục sau dialog hoặc lỗi submit.', ['Label cần gắn với field và mô tả lỗi.', 'Dialog trả focus về trigger phù hợp.', 'Double submit cần khóa lúc xử lý nhưng giữ input.', 'Lỗi form cần focus theo ngữ cảnh.'], 'Filter lỗi giữ query đã nhập và thông báo lỗi tại vùng kết quả.', 'Đóng dialog rồi đưa focus về đầu trang làm mất context.', 'Thử keyboard-only, dialog, validation error, focus và label.', apiSources),
    ] },
  ] },
  { key: 'git-team', creatorKey: 'vu-huy', price: 0, level: 'BEGINNER', title: 'Git trong dự án nhóm', description: 'Dữ liệu demo phát triển NexEdu. Course miễn phí, content-first về commit, nhánh, review và lịch sử dùng chung.', outcomes: ['Tạo thay đổi dễ review, phối hợp nhánh và phục hồi an toàn theo trạng thái chia sẻ.'], sections: [
    { title: 'Tạo và tích hợp thay đổi có chủ đích', lessons: [
      lesson('Working tree, staging và commit', 'Theo dõi file qua các vùng để commit đúng phạm vi.', ['Working tree chứa chỉnh sửa hiện tại.', 'Staging chọn nội dung cho commit kế tiếp.', 'Status và diff staged cho biết nội dung sắp lưu.', 'Commit nhỏ theo intent giúp review và phục hồi dễ hơn.'], 'Tách UI với config không liên quan để tránh gom thành một commit.', 'Commit mọi file có thể đưa secret hoặc artifact vào lịch sử.', 'Đọc status và diff trước khi commit; liệt kê file dự kiến.', gitSources),
      lesson('Commit message và review diff', 'Giúp đồng đội hiểu lý do thay đổi và kiểm chứng kết quả.', ['Subject nêu behavior/intent.', 'Body ghi bối cảnh không thấy trong diff.', 'Review file mới và thay đổi ngoài dự kiến.', 'Diff nhỏ vẫn cần test liên quan.'], '“Giữ bộ lọc khi quay lại kết quả” cụ thể hơn “update page”.', 'Message tốt không thay thế test hoặc review.', 'Viết subject, rationale và invariant cần reviewer kiểm tra.', gitSources),
      lesson('Branch, fetch và tích hợp', 'Đồng bộ code mà vẫn hiểu quan hệ lịch sử.', ['Branch là ref tới commit.', 'Fetch cập nhật remote-tracking refs.', 'Merge giữ quan hệ; rebase phát lại commit.', 'Branch dùng chung cần phối hợp trước rebase.'], 'Fetch main, xem log/diff rồi rebase branch cá nhân; branch chung cần trao đổi.', 'Tên main local không chắc đã mới nhất.', 'So sánh fetch, merge và rebase trên lịch sử nhỏ.', gitSources),
    ] },
    { title: 'Conflict và lịch sử nhóm', lessons: [
      lesson('Conflict cần đọc intent hai phía', 'Hòa giải thay đổi thay vì chọn một phía theo thói quen.', ['Marker cho vùng Git chưa thể tự hòa giải.', 'Ours/theirs phụ thuộc thao tác hiện tại.', 'Đọc context ngoài marker.', 'Test rồi mới đánh dấu resolved.'], 'Ghép rule validator mới với thông báo đồng đội thay vì giữ nguyên một phía.', 'Accept theirs không chứng minh hiểu business intent.', 'Tạo conflict có chủ đích, giải quyết và chạy test.', gitSources),
      lesson('Revert hay reset theo lịch sử chia sẻ', 'Phục hồi thay đổi mà không xóa commit đồng đội đang dùng.', ['Revert tạo commit đảo.', 'Reset di chuyển ref và có thể bỏ commit khỏi nhánh.', 'Force push thay lịch sử remote, cần phối hợp và lease.', 'Secret lộ cần rotate; xóa commit không thu hồi secret.'], 'Commit đã chia sẻ nên revert để giữ lịch sử review được.', 'Reset local không làm credential từng push trở nên an toàn.', 'Chọn cách cho commit local, commit đã push và secret lộ.', gitSources),
      lesson('Pull request là ranh giới review', 'Chuẩn bị thay đổi có thể kiểm chứng và tích hợp từng bước.', ['Mô tả trigger và behavior trước/sau.', 'Review invariant, failure state và compatibility.', 'Tách yêu cầu bắt buộc khỏi đề xuất.', 'Sau merge kiểm CI và dọn branch theo policy.'], 'Conflict được giải quyết khi behavior đã ghép và test xác nhận cả hai phía.', 'CI xanh không chứng minh ownership/security scope đã đủ.', 'Viết checklist cho endpoint có auth, mutation và retry.', gitSources),
    ] },
  ] },
  { key: 'sql-reports', creatorKey: 'le-an', price: 0, level: 'BEGINNER', title: 'SQL cho báo cáo đơn giản', description: 'Dữ liệu demo phát triển NexEdu. Course miễn phí, content-first, dùng PostgreSQL để lọc, join và tổng hợp.', outcomes: ['Viết báo cáo đúng cardinality, xử lý NULL có chủ đích và kiểm tra plan bằng bằng chứng.'], sections: [
    { title: 'Lọc và kết hợp dữ liệu đúng', lessons: [
      lesson('SELECT, WHERE và NULL', 'Viết truy vấn có điều kiện rõ và chỉ trả dữ liệu cần thiết.', ['SELECT chọn cột; WHERE lọc hàng trước aggregate.', 'Nêu rõ kiểu dữ liệu và biên thời gian.', 'NULL dùng IS NULL/IS NOT NULL.', 'Projection vừa đủ giúp output rõ và tiết kiệm.'], 'Dùng khoảng thời gian [start,end) để hai kỳ liền nhau không đếm trùng.', '`created_at = NULL` không tìm được hàng NULL.', 'Thử bản ghi đúng đầu và cuối khoảng thời gian.', sqlSources),
      lesson('JOIN bắt đầu từ cardinality', 'Dự đoán số hàng sau join trước khi tính tổng.', ['Join key diễn tả quan hệ bảng.', 'Một-nhiều nhân bản phía “một”.', 'INNER bỏ hàng unmatched; LEFT giữ hàng trái.', 'Join key thiếu tạo tích Descartes ngoài ý muốn.'], 'Một order có ba lines xuất hiện ba lần; đếm order cần grain phù hợp.', 'DISTINCT sau join có thể che cardinality bug.', 'Nêu grain của customer, order, item và dự đoán số hàng.', sqlSources),
      lesson('GROUP BY và COUNT', 'Aggregate theo đúng đơn vị đếm của báo cáo.', ['GROUP BY tạo nhóm.', 'COUNT(*) đếm hàng; COUNT(column) bỏ NULL.', 'Join có thể nhân hàng trước aggregate.', 'HAVING lọc nhóm sau aggregate.'], 'Đếm customer có đơn cần distinct customer nếu join đã nhân row.', 'COUNT(column) không luôn là tổng số dòng.', 'So COUNT với dữ liệu có customer rỗng và order nhiều dòng.', sqlSources),
    ] },
    { title: 'Constraint và query plan', lessons: [
      lesson('Constraint bảo vệ invariant', 'Đặt luật dữ liệu ở owner database khi request đua nhau.', ['Primary key định danh hàng.', 'Foreign key bảo vệ tham chiếu.', 'UNIQUE chặn duplicate khi concurrent insert.', 'Ứng dụng chuyển conflict thành response rõ.'], 'Hai request cùng thấy email chưa có; unique constraint quyết định writer thắng.', 'SELECT trước INSERT không ngăn race.', 'Chọn constraint cho email, số lượng không âm và foreign key.', sqlSources),
      lesson('Đọc EXPLAIN trước khi thêm index', 'Kiểm giả thuyết bằng plan thay vì cảm giác.', ['EXPLAIN cho estimate; ANALYZE thực thi.', 'Estimated/actual rows lệch gợi ý skew/statistics.', 'Sequential scan có thể tốt với bảng nhỏ.', 'Index tăng storage và write cost.'], 'Scan có thể rẻ nếu truy vấn lấy phần lớn bảng.', 'Thấy scan không chứng minh thiếu index; ANALYZE có side effect risk.', 'Nêu filter, selectivity và node cần quan sát trước khi đổi schema.', sqlSources),
      lesson('Pagination cần thứ tự ổn định', 'Tránh lặp/bỏ hàng giữa trang khi dữ liệu đổi.', ['ORDER BY cần tie-breaker duy nhất.', 'OFFSET sâu phải bỏ qua các hàng trước.', 'Keyset cursor mang sort values.', 'Cursor cần validate theo contract.'], 'Sort (created_at,id) tạo vị trí tiếp nối duy nhất.', 'Timestamp trùng khiến cursor không đủ nếu thiếu id.', 'Viết predicate trang kế tiếp khi nhiều hàng cùng timestamp.', sqlSources),
    ] },
  ] },
  { key: 'java-collections', creatorKey: 'tran-minh', price: 0, level: 'BEGINNER', title: 'Java Collections qua quản lý sách', description: 'Dữ liệu demo phát triển NexEdu. Course miễn phí, content-first, dùng catalog sách nhỏ để so sánh List, Set, Map và equality.', outcomes: ['Chọn collection theo thao tác/invariant và giữ equality, mutability, thứ tự có chủ đích.'], sections: [
    { title: 'Chọn cấu trúc theo truy vấn', lessons: [
      lesson('List giữ thứ tự và occurrence', 'Dùng List cho chuỗi có vị trí hoặc phần tử lặp.', ['List giữ encounter order theo implementation.', 'Index hữu ích; chèn giữa có thể dịch phần tử.', 'Duplicate hợp lệ nếu occurrence có nghĩa.', 'Chọn implementation theo thao tác và bằng chứng.'], 'Search results giữ rank; hai edition có thể cùng ISBN gốc.', 'List không có nghĩa phần tử phải duy nhất.', 'Chọn cấu trúc cho queue đọc, history và catalog.', javaSources),
      lesson('Set phụ thuộc equals/hashCode', 'Dùng Set cho uniqueness theo equality contract.', ['HashSet dùng hash rồi equals.', 'Equal objects cần hashCode tương thích.', 'Field equality cần ổn định khi ở trong collection.', 'Set không tự sắp xếp.'], 'Cùng ISBN là cùng đầu sách nếu domain chọn ISBN làm identity; title giống nhau chưa đủ.', 'Object identity mặc định coi hai instance khác nhau dù cùng logical ID.', 'Thử hai instance cùng ISBN và sửa field equality sau insert.', javaSources),
      lesson('Map ánh xạ khóa sang giá trị', 'Dùng Map để tra cứu giá trị hiện hành bằng key.', ['Put cùng key thay value cũ.', 'Map không luôn quy định iteration order.', 'Get null có thể nhập nhằng absent và mapped-null.', 'Hash key cần ổn định.'], 'Tra theo ISBN hợp lý nếu ISBN duy nhất; edition có thể cần composite key.', 'Map không thay database index.', 'Chọn key cho ISBN, title, edition; xác định khóa nào không unique.', javaSources),
    ] },
    { title: 'Giữ kiểu, thứ tự và biến đổi rõ ràng', lessons: [
      lesson('Generics giữ kiểu lúc compile', 'Giảm cast và mismatch collection bằng generic type.', ['List<Book> khai báo phần tử cụ thể.', 'Wildcard hữu ích theo read/write variance.', 'Compile-time safety không validate JSON runtime.', 'Tránh unchecked cast để che mismatch.'], 'List<? extends BookView> hợp API chỉ đọc; không thêm Book tùy ý.', 'Generics không làm object immutable.', 'Chọn kiểu cho hàm chỉ đọc, thêm hoặc biến đổi.', javaSources),
      lesson('Comparator và tie-breaker', 'Xác định sort key và null policy để thứ tự lặp lại.', ['Comparator mô tả order, không đổi equality.', 'Title có thể cần ISBN tie-breaker.', 'Null policy phải rõ.', 'Compare bằng 0 chưa tạo total order.'], 'Sort title rồi ISBN ổn định khi trùng tên.', 'Hash iteration order không phải UI order.', 'Tạo comparator cho ba sách với hai title trùng.', javaSources),
      lesson('Stream pipeline và side effect', 'Diễn đạt filter/transform/aggregate rõ ràng.', ['Stream là pipeline, không phải kết quả lưu.', 'Map đổi phần tử; filter giữ phần; collect tạo output.', 'Intermediate ops lazy đến terminal op.', 'Side effect khiến reasoning khó hơn.'], 'Lọc sách đang cho mượn rồi map title thay vì mutate trong forEach.', 'Parallel stream không tự làm IO/mutation an toàn.', 'Viết pipeline lọc, sort, collect và xác định mutation.', javaSources),
    ] },
  ] },
  { key: 'spring-validation-testing', creatorKey: 'tran-minh', price: 19000, level: 'INTERMEDIATE', title: 'Spring Boot API có validation và kiểm thử', description: 'Dữ liệu demo phát triển NexEdu. Course paid-demo, content-first theo policy phiên bản; checkout development tắt nên không mua được.', outcomes: ['Thiết kế HTTP boundary có validation, error mapping, ownership và test cho side effect.'], assessment: springQuiz, sections: [
    { title: 'Nhận request và trả lỗi đúng nghĩa', lessons: [
      lesson('Request DTO là transport boundary', 'Chuyển input không tin cậy thành command có kiểu và invariant.', ['DTO mô tả JSON; domain model giữ business rules.', 'Bean Validation chặn shape/range ở boundary.', 'Missing, null, empty khác nghĩa theo contract.', 'Không dùng persistence entity làm API nếu schema thay đổi.'], 'Title rỗng bị từ chối trước repository.', 'UI validation không làm API input đáng tin.', 'Test missing, blank, max length và xác nhận invalid không ghi.', springSources),
      lesson('Error response giữ semantics', 'Ánh xạ lỗi ổn định và giữ lại bối cảnh có thể quan sát.', ['Validation/not found/conflict/dependency error khác nhau.', 'Trace context hữu ích; stack trace thuộc log nội bộ.', 'Không catch-all rồi trả success.', 'Retry chỉ hợp với lỗi hồi phục được.'], 'Unique conflict trả 409; upstream timeout không nên giả thành empty resource.', 'HTTP 200 không biến body lỗi thành business success.', 'Lập bảng condition/status/recovery và kiểm không lộ secret.', springSources),
      lesson('Role không thay ownership', 'Xác minh actor có quyền trên resource trước side effect.', ['Role là capability tổng quát.', 'Service kiểm owner hoặc Admin policy.', 'Owner predicate giữ ranh giới resource.', 'Revision guard hỗ trợ mutation cạnh tranh.'], 'Creator A gọi Course B: từ chối và version B không đổi.', 'Ẩn nút trên browser không chặn request trực tiếp.', 'Tạo negative test với hai owner và đọc lại state sau deny.', springSources),
    ] },
    { title: 'Persistence và kiểm thử boundary', lessons: [
      lesson('Transaction thuộc cùng owner database', 'Gom các write phải commit cùng nhau trong một owner.', ['Atomicity nằm trong owner database.', 'Transaction ngắn giúp giảm thời gian giữ lock.', 'Outbox tách event delivery khỏi transaction.', 'Không suy ra distributed transaction giữa service.'], 'Ghi domain state và outbox row cùng commit.', '`@Transactional` không hợp nhất database của hai service.', 'Vẽ database boundary và external effects cho một use case.', springSources),
      lesson('Repository test theo invariant', 'Kiểm query/constraint thật khi mock chưa đủ.', ['Unit test bao decision.', 'Integration test xác minh mapping/constraint.', 'Fixture nêu cardinality và edge case.', 'Không dựa thứ tự thiếu ORDER BY.'], 'Duplicate ISBN thành conflict thay vì chỉ assert repository call.', 'Mock không chứng minh migration hoặc SQL semantics.', 'Chọn invariant, test layer và state cần đọc sau operation.', springSources),
      lesson('Integration test cho double submit', 'Kiểm request và side effect qua application boundary.', ['Web test kiểm route/validation.', 'Integration test kiểm security/config.', 'Idempotency thuộc owner contract; disable button chỉ là UX.', 'Concurrency test kiểm state cuối.'], 'Hai request cùng command ID không tạo hai Course.', 'Hai request tuần tự không tái hiện race.', 'Tạo scenario cùng idempotency key và assert response/state.', springSources),
    ] },
  ] },
  { key: 'docker-compose', creatorKey: 'vu-huy', price: 29000, level: 'INTERMEDIATE', title: 'Triển khai ứng dụng với Docker Compose', description: 'Dữ liệu demo phát triển NexEdu. Course paid-demo, content-first theo policy phiên bản; checkout development tắt nên không mua được.', outcomes: ['Mô tả service, network, volume, config và readiness trong môi trường Compose lặp lại được.'], assessment: dockerQuiz, sections: [
    { title: 'Mô hình hóa thành phần chạy cùng nhau', lessons: [
      lesson('Service, image và container', 'Đọc Compose như cấu hình tạo các service có thể tái tạo.', ['Image là template; container là instance.', 'Service gom image, command, env, network, volume.', 'Compose điều phối lifecycle theo config.', 'Tag mutable có thể đổi nội dung lần chạy sau.'], 'Restart container không đồng nghĩa build image.', 'Tên service YAML không phải tên image hay host port.', 'Vẽ image, container, service và gắn config đúng lớp.', dockerSources),
      lesson('Port host khác port giữa service', 'Kết nối host client và container theo namespace.', ['Published port ánh xạ host tới container.', 'Container cùng network gọi nhau bằng service name.', '`localhost` trong container là chính container.', 'Chỉ publish port cần truy cập từ host.'], 'Host dùng localhost:5432; app container dùng db:5432 trong cùng network.', 'Port mapping không làm hostname thành localhost.', 'Lần theo kết nối browser, host process và app container.', dockerSources),
      lesson('Environment config và secret hygiene', 'Tách config khỏi image và tránh credential trong source.', ['Env đổi behavior theo môi trường.', '`.env` local cần gitignore.', 'Secret thật cần secret boundary phù hợp.', 'Không để credential trong image/log/history.'], 'Compose đọc DB_NAME từ env; password local không commit.', '`.env` không mã hóa secret và có thể bị log.', 'Phân loại biến public, dev-only và secret.', dockerSources),
    ] },
    { title: 'Lưu trạng thái và chẩn đoán khởi động', lessons: [
      lesson('Volume giữ state qua vòng đời container', 'Chọn bind mount hoặc named volume theo mục đích.', ['Container filesystem có thể mất khi thay container.', 'Named volume giữ state do Docker quản lý.', 'Bind mount thuận sửa source nhưng phụ thuộc host.', 'Xóa volume có thể phá dữ liệu.'], 'DB dev dùng named volume; source bind mount cho hot edit.', '`compose down -v` có thể xóa volume project.', 'Phân loại ephemeral, source, database state và chọn mount.', dockerSources),
      lesson('Readiness khác process đang chạy', 'Chờ dependency nhận kết nối thay vì chỉ thấy container start.', ['Running không chứng minh ready.', 'Healthcheck cần condition/timeout/retry.', 'depends_on có thể điều khiển start/health.', 'App vẫn cần retry bounded khi dependency restart.'], 'API chờ DB healthy; báo config sai khác với đang chờ.', 'Thứ tự start không đảm bảo service luôn healthy.', 'Kiểm health/log và restart dependency trong dev.', dockerSources),
      lesson('Debug service không gọi được database', 'Kiểm DNS, network, port, config và readiness theo thứ tự.', ['Xác nhận service name và network chung.', 'Dùng container port nội bộ, host port bên ngoài.', 'Kiểm hostname, database và env đã nạp.', 'Redact credential khỏi log/report.'], 'App gọi localhost:5432 thường sai namespace; db:5432 đúng nếu chung network.', 'Connection refused khác authentication failed.', 'Viết checklist chẩn đoán và redaction.', dockerSources),
    ] },
  ] },
];

const community = [
  { title: 'API 200 trả mảng rỗng nên hiện gì?', topic: 'http-api', tags: ['path-c04', 'unit-o2', 'http', 'empty-state'], authorKey: 'khanh-linh', course: 'api-ui', content: 'Dữ liệu demo phát triển NexEdu. Nếu API trả 200 với items: [], giao diện nên báo lỗi hay trạng thái chưa có kết quả? Mình muốn phân biệt với lúc request còn đang tải.', replies: [
    { authorKey: 'mai-phuong', text: 'Nếu schema hợp lệ thì đây là thành công rỗng: giữ bộ lọc và nêu cách thử tiếp. Lỗi mạng, 4xx/5xx và body sai shape cần state khác.' },
    { authorKey: 'tuan-anh', text: 'Mình sẽ giữ nguyên query đã nhập khi chuyển empty/error, để retry không bắt người học gõ lại.' },
    { authorKey: 'khanh-linh', text: 'Follow-up: endpoint 204 thì không parse JSON; 204 khác 200 với mảng rỗng vì không có representation.' },
  ] },
  { title: 'POST timeout: gửi lại có tạo hai bản ghi?', topic: 'http-api', tags: ['path-c04', 'unit-o4', 'idempotency', 'retry'], authorKey: 'tuan-anh', course: 'api-ui', content: 'Dữ liệu demo phát triển NexEdu. Client mất kết nối sau POST nên chưa biết server đã ghi chưa. Mình cần phân biệt kết quả chắc chắn với kết quả chưa xác định.', replies: [
    { authorKey: 'tran-minh', text: 'Timeout chỉ nói transport không nhận được kết quả. Nếu command có side effect, cần command ID/idempotency hoặc đọc trạng thái theo contract trước khi retry.' },
    { authorKey: 'bao-ngoc', text: 'Nếu payload đổi nhưng giữ nguyên key thì server cần định nghĩa conflict; cùng key không nên âm thầm nhận một command khác.' },
    { authorKey: 'tuan-anh', text: 'Follow-up: nếu chưa có endpoint tra trạng thái thì UI nên giữ “đang xác minh” và tránh tạo key mới cho cùng ý định.' },
  ] },
  { title: 'Kết quả cũ ghi đè từ khóa mới', topic: 'web', tags: ['path-c03', 'unit-o3', 'search', 'async'], authorKey: 'bao-ngoc', course: 'api-ui', content: 'Dữ liệu demo phát triển NexEdu. Request tìm “java” gửi trước, đổi sang “spring” thì kết quả Spring hiện trước. Làm sao giữ UI thuộc query mới nếu Java trả về muộn?', replies: [
    { authorKey: 'mai-phuong', text: 'Gắn query key hoặc sequence vào request rồi chỉ commit response còn khớp key hiện hành. Abort giúp hủy việc chờ nhưng không thay guard.' },
    { authorKey: 'khanh-linh', text: 'Trace B resolve trước A, sau đó resolve A vẫn phải cho kết quả B ở lại và URL tiếp tục là query B.' },
  ] },
  { title: 'Focus form biến mất khi đóng hộp thoại', topic: 'web', tags: ['path-c03', 'accessibility', 'keyboard'], authorKey: 'hoang-nam', course: 'api-ui', content: 'Dữ liệu demo phát triển NexEdu. Sau khi gửi form trong dialog rồi đóng, bàn phím không còn ở nút mở dialog. Nên xác minh hành vi focus nào?', replies: [
    { authorKey: 'mai-phuong', text: 'Khi đóng, trả focus về trigger còn tồn tại; lỗi validation thì focus field đầu tiên hoặc vùng lỗi theo ngữ cảnh.' },
    { authorKey: 'thu-ha', text: 'Test keyboard-only cả Escape, submit lỗi và trigger bị unmount; nhãn lỗi cũng cần được đọc cùng field.' },
  ] },
  { title: 'Mini catalog đầu tiên cần framework chưa?', topic: 'web', tags: ['path-c03', 'frontend', 'tradeoff'], authorKey: 'thu-ha', course: 'api-ui', content: 'Dữ liệu demo phát triển NexEdu. Với catalog nhỏ có lọc và trạng thái rỗng, lúc nào DOM và JavaScript thuần hợp lý, lúc nào framework bắt đầu giúp ích?', replies: [
    { authorKey: 'mai-phuong', text: 'Bắt đầu từ số lượng state, cách chia component và nhu cầu điều hướng. Framework giúp cấu trúc khi UI tăng; không tự sửa contract hay race.' },
    { authorKey: 'bao-ngoc', text: 'Mình sẽ ghi một baseline nhỏ trước để thấy complexity thật thay vì chọn theo độ phổ biến.' },
  ] },
  { title: 'Set vẫn có hai đối tượng sách giống nhau', topic: 'java', tags: ['path-c05', 'java', 'collections'], authorKey: 'duc-long', course: 'java-collections', content: 'Dữ liệu demo phát triển NexEdu. Hai object Book có cùng ISBN vẫn xuất hiện hai lần trong HashSet. Cần kiểm tra contract nào trước?', replies: [
    { authorKey: 'tran-minh', text: 'Kiểm tra equals và hashCode nhất quán trên khóa identity đã chọn. Nếu ISBN đại diện cùng đầu sách thì cả hai phải dùng cùng quy tắc.' },
    { authorKey: 'khanh-linh', text: 'Title giống nhau chưa đủ làm hai bản ghi đồng nhất; hai edition hoặc hai bản sao có thể là resource khác.' },
  ] },
  { title: 'Khi nào interface thay inheritance?', topic: 'java', tags: ['path-c05', 'java', 'design'], authorKey: 'khanh-linh', course: 'java-collections', content: 'Dữ liệu demo phát triển NexEdu. Một lớp đang kế thừa base class chỉ để dùng một helper. Khi nào interface hoặc composition sẽ dễ hiểu hơn?', replies: [] },
  { title: 'Validation ở DTO hay service?', topic: 'java', tags: ['path-c06', 'java', 'validation'], authorKey: 'hoang-nam', course: 'spring-validation-testing', content: 'Dữ liệu demo phát triển NexEdu. DTO có thể chặn title trống, còn rule nghiệp vụ phụ thuộc dữ liệu hiện tại. Nên tách validation theo ranh giới nào?', replies: [
    { authorKey: 'tran-minh', text: 'Shape và range phù hợp ở request boundary; invariant phụ thuộc domain cần được giữ trong domain/owner service. Unique race còn cần constraint.' },
    { authorKey: 'thu-ha', text: 'Kiểm tra cả missing, null, blank và duplicate; chúng có thể mang semantics khác nhau.' },
  ] },
  { title: 'API list trả page metadata gì?', topic: 'java', tags: ['path-c06', 'path-c04', 'api', 'pagination'], authorKey: 'bao-ngoc', course: 'spring-validation-testing', content: 'Dữ liệu demo phát triển NexEdu. Client cần hiển thị trang kế tiếp nhưng dữ liệu có thể đổi giữa hai lần gọi. Contract tối thiểu nào cần rõ?', replies: [] },
  { title: 'Join làm tổng số sách gấp đôi', topic: 'database', tags: ['path-c08', 'sql', 'cardinality'], authorKey: 'tuan-anh', course: 'sql-reports', content: 'Dữ liệu demo phát triển NexEdu. Báo cáo join orders với order_lines rồi SUM tổng tiền, nhưng mỗi order xuất hiện theo số dòng hàng. Làm sao kiểm đúng grain?', replies: [
    { authorKey: 'le-an', text: 'Viết ra grain của từng bảng và đếm hàng sau từng join. Nếu cần aggregate theo order trước khi ghép sang customer thì nêu điều đó trong query.' },
    { authorKey: 'thu-ha', text: 'Thêm input mẫu có một order hai dòng và một order không có dòng; ghi expected output để bắt nhân hàng hoặc mất hàng.' },
    { authorKey: 'tuan-anh', text: 'Follow-up: mình sẽ giữ cột tổng theo order riêng với count dòng hàng để reviewer thấy hai grain.' },
  ] },
  { title: 'Query 10 dòng nhanh, 100.000 dòng chậm', topic: 'database', tags: ['path-c08', 'sql', 'query-plan'], authorKey: 'duc-long', course: 'sql-reports', content: 'Dữ liệu demo phát triển NexEdu. Một truy vấn nhỏ thấy nhanh nhưng chậm khi dữ liệu lớn hơn. Nên đọc tín hiệu nào trước khi tạo index?', replies: [
    { authorKey: 'le-an', text: 'So estimate với actual rows, predicate selectivity và node trong EXPLAIN ANALYZE trên dữ liệu phù hợp; không kết luận chỉ từ tên scan.' },
    { authorKey: 'tuan-anh', text: 'Index có storage và write cost. Một lần đo chưa tách được cache, warmup và tải đồng thời.' },
  ] },
  { title: 'Transaction rollback email được không?', topic: 'database', tags: ['path-c08', 'path-c07', 'sql', 'outbox'], authorKey: 'bao-ngoc', course: 'sql-reports', content: 'Dữ liệu demo phát triển NexEdu. Transaction database rollback nhưng email đã gửi ra ngoài. Boundary nào cần chọn để tránh hiểu rollback quá rộng?', replies: [
    { authorKey: 'le-an', text: 'Database transaction chỉ bao resource trong owner database. External effect cần outbox/saga hoặc compensation theo semantics riêng.' },
    { authorKey: 'tran-minh', text: 'Ghi outbox cùng domain state, gửi sau commit với id ổn định; tránh gọi email khi transaction còn mở.' },
  ] },
  { title: 'Commit nhầm file cấu hình xử lý sao?', topic: 'git-engineering', tags: ['path-c02', 'git', 'secrets'], authorKey: 'thu-ha', course: 'git-team', content: 'Dữ liệu demo phát triển NexEdu. File config local đã vào commit nhưng chưa push. Khác biệt xử lý thế nào nếu commit đã chia sẻ hoặc có secret?', replies: [
    { authorKey: 'vu-huy', text: 'Nếu chỉ local có thể sửa history theo quy trình nhóm; nếu đã chia sẻ, ưu tiên revert/phối hợp. File secret cần rotate kể cả sau khi xóa commit.' },
    { authorKey: 'hoang-nam', text: 'Trước thao tác, kiểm status, diff và remote state. Không paste giá trị secret vào ticket.' },
  ] },
  { title: 'Conflict chọn ours hay theirs?', topic: 'git-engineering', tags: ['path-c02', 'git', 'merge-conflict'], authorKey: 'hoang-nam', course: 'git-team', content: 'Dữ liệu demo phát triển NexEdu. Khi resolve conflict, tên ours/theirs gây nhầm vì phụ thuộc thao tác merge/rebase. Nên làm theo bước nào?', replies: [
    { authorKey: 'vu-huy', text: 'Đọc base và intent cả hai phía, kiểm context ngoài marker, ghép behavior cần giữ rồi chạy test trước khi mark resolved.' },
    { authorKey: 'thu-ha', text: 'Không chọn cả file một phía chỉ vì tên dễ nhớ; so sánh diff sau resolve.' },
  ] },
  { title: 'Compose không gọi được DB', topic: 'operations', tags: ['path-c10', 'docker', 'network'], authorKey: 'duc-long', course: 'docker-compose', content: 'Dữ liệu demo phát triển NexEdu. App container báo lỗi kết nối database trong Compose. Checklist chẩn đoán nên đi theo thứ tự nào?', replies: [
    { authorKey: 'vu-huy', text: 'Xem network chung, DNS service name, port container, database và readiness. Từ container app, localhost trỏ về app chứ không phải db.' },
    { authorKey: 'tuan-anh', text: 'Connection refused khác authentication failed; redact env và password khỏi log khi chia sẻ lỗi.' },
    { authorKey: 'duc-long', text: 'Follow-up: healthcheck xanh cũng cần timeout và retry giới hạn; depends_on không thay recovery khi DB restart.' },
  ] },
  { title: 'Dự án nhỏ cần microservices không?', topic: 'operations', tags: ['path-c09', 'path-c10', 'architecture', 'tradeoff'], authorKey: 'tuan-anh', course: 'docker-compose', content: 'Dữ liệu demo phát triển NexEdu. Một ứng dụng nhóm nhỏ đang tách service vì muốn “scale”. Chi phí vận hành nào nên tính trước?', replies: [
    { authorKey: 'vu-huy', text: 'Thử modular monolith nếu một release boundary đủ. Service riêng thêm deploy, network failure, quan sát và data ownership.' },
    { authorKey: 'le-an', text: 'Tách khi boundary/team/scaling need có bằng chứng; không xem kiến trúc phức tạp hơn là mặc định tốt hơn.' },
  ] },
  { title: 'Release mới buộc đổi project học không?', topic: 'technology-updates', tags: ['technology', 'release', 'reference-only'], authorKey: 'thu-ha', content: 'Dữ liệu demo phát triển NexEdu. Một dependency có release mới; làm sao phân biệt thông tin đáng theo dõi với thay đổi cần áp dụng cho project?', replies: [] },
  { title: 'Java cơ bản: HTTP hay Spring trước?', topic: 'learning-paths', tags: ['path-c05', 'path-c04', 'path-c06', 'prerequisite'], authorKey: 'khanh-linh', course: 'java-collections', content: 'Dữ liệu demo phát triển NexEdu. Mình đã đọc Java cơ bản; nên hiểu HTTP/API trước khi học Spring Boot ở mức nào? Course chuyên sâu có bắt buộc không?', replies: [] },
];

const contributionSource = (title, uri, locator) => ({
  title, uri, version: 'Official documentation; reviewed 2026-10-06', reviewedAt: sourceReviewAt, locator,
  useBasis: 'REFERENCE_LINK_ONLY', attribution: `Chỉ dẫn liên kết tới tài liệu chính thức ${title}; nội dung ví dụ NexEdu được viết mới.`,
});
const contributionUnit = (spec) => ({
  key: spec.unitKey, title: spec.title, order: 0, conceptKey: spec.conceptKey,
  summary: spec.summary, mentalModel: spec.mentalModel, examples: [spec.example],
  counterexamples: [spec.counterexample], misconceptions: [spec.misconception], tradeoffs: [spec.tradeoff],
  verificationCues: [spec.verification], prerequisiteKeys: [], assessmentBlueprint: { claims: [], rubric: [] },
  workedExample: { input: spec.input, expectedOutput: spec.output, explanation: spec.explanation },
  practiceItems: [{ key: `${spec.unitKey}_CHECK`, type: 'MULTIPLE_CHOICE', prompt: spec.practicePrompt,
    choices: spec.choices.map(([key, text]) => ({ key, text })), expectedAnswer: spec.answer,
    successFeedback: spec.successFeedback, explanation: spec.practiceExplanation }],
  sourceReferences: [contributionSource(spec.sourceTitle, spec.sourceUri, spec.sourceLocator)],
  freshnessAt: sourceReviewAt, estimatedMinutes: 12,
});
const contributions = [
  {
    key: 'DEMO_HTTP_OUTCOME_UNCERTAINTY', creatorKey: 'tran-minh', title: 'Khi POST timeout: trạng thái nào đã biết?',
    description: 'Dữ liệu demo phát triển NexEdu. Bài đọc độc lập về kết quả chưa xác định sau mutation; không phải điều kiện hoặc bằng chứng mastery.',
    scopeSummary: 'Ví dụ kỹ thuật độc lập về transport timeout và kết quả mutation; không mở rộng Foundation hoặc tạo mastery evidence.',
    sourceTitle: 'RFC 9110 — HTTP Semantics', sourceUri: 'https://www.rfc-editor.org/rfc/rfc9110', sourceLocator: 'Sections 9.2.2 and 15.3.3; idempotent methods and 202 Accepted.',
    unitKey: 'HTTP_TIMEOUT_CHECK', conceptKey: 'http.mutation-uncertainty',
    summary: 'Transport timeout cho biết client chưa nhận response, không chứng minh owner transaction đã rollback. Phân biệt trạng thái confirmed, rejected và unknown trước khi quyết định thử lại.',
    mentalModel: 'Tách đường truyền khỏi state nghiệp vụ: response mất có thể xảy ra trước hoặc sau commit. Reconcile bằng command identity hoặc read-after-write theo contract.',
    example: 'POST tạo bản ghi, server commit xong nhưng kết nối đóng trước response. Client giữ trạng thái “đang xác minh”, tra command ID rồi mới hiển thị kết quả.',
    counterexample: 'Không đổi mọi timeout thành “chưa lưu” và không gửi lại payload mù khi lệnh tạo side effect.',
    misconception: 'AbortController dừng client chờ response nhưng không tự rollback server.',
    tradeoff: 'Idempotency key giảm duplicate nhưng cần owner lưu key, payload identity, kết quả và thời hạn retention.',
    verification: 'Test commit-before-disconnect, pre-commit failure và replay cùng key; so owner state sau mỗi bước.',
    input: 'Commit thành công; response không đến client; cùng command ID được truy vấn sau đó.',
    output: 'UNKNOWN → reconcile theo command ID → CONFIRMED; không tạo mutation thứ hai.',
    explanation: 'Transport failure không xác định commit outcome. Quyết định tiếp theo cần một API reconciliation do owner cung cấp.',
    practicePrompt: 'POST timeout và owner có endpoint đọc trạng thái bằng idempotency key. Hành động tiếp theo nào giữ được invariant?',
    choices: [['A', 'Gửi lại payload mới với key mới'], ['B', 'Tra trạng thái key hiện có rồi chỉ retry theo contract'], ['C', 'Hiển thị chắc chắn đã rollback']], answer: 'B',
    successFeedback: 'Đúng: xác minh command hiện có trước khi tạo side effect khác.',
    practiceExplanation: 'Key hiện có liên kết lần gửi với kết quả owner đã ghi; key mới có thể tạo mutation thứ hai.',
  },
  {
    key: 'DEMO_WEB_REQUEST_RACE', creatorKey: 'mai-phuong', title: 'Debug request race bằng trace nhỏ',
    description: 'Dữ liệu demo phát triển NexEdu. Worked example về response đến sai thứ tự và state giao diện hiện hành.',
    scopeSummary: 'Worked example độc lập để debug request race; không thay thế module được hỗ trợ hoặc tuyên bố human usefulness.',
    sourceTitle: 'MDN Fetch API', sourceUri: 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API', sourceLocator: 'Using Fetch; response handling and cancellation.',
    unitKey: 'WEB_REQUEST_RACE', conceptKey: 'web.request-identity',
    summary: 'Promise hoàn tất theo thời điểm mạng, không theo thứ tự người dùng gửi. UI cần gắn response với query/context hiện hành và không commit dữ liệu đã lỗi thời.',
    mentalModel: 'Mỗi intent có request identity. Chỉ response có key bằng intent hiện tại được phép đổi state; cancellation là tối ưu phụ.',
    example: 'Query A gửi đầu, B gửi sau; B resolve trước A. B vẫn phải ở UI sau khi A resolve.',
    counterexample: 'Không cho response cuối cùng theo thời gian ghi đè state chỉ vì nó vừa hoàn tất.',
    misconception: 'Hủy request cũ không thay thế kiểm tra identity vì response/parse có thể đã chạy tiếp.',
    tradeoff: 'Sequence key dễ kiểm soát; cache key có thể tái dùng kết quả nhưng cần invalidation theo context.',
    verification: 'Dùng deferred promise resolve B rồi A; kiểm state, URL, focus và query input sau cả hai lần.',
    input: 'A(key=java) starts; B(key=spring) starts; resolve(B); resolve(A).',
    output: 'Visible results remain spring; current query remains spring.',
    explanation: 'Response A không còn khớp intent nên bị bỏ qua, bất kể nó hoàn tất sau B.',
    practicePrompt: 'Response A resolve sau khi người dùng đổi query sang B. Guard nào là quyết định?',
    choices: [['A', 'So request key với query/context hiện tại trước commit'], ['B', 'Luôn hiển thị response hoàn tất cuối'], ['C', 'Xóa query khi bắt đầu request']], answer: 'A',
    successFeedback: 'Đúng: chỉ response còn thuộc intent hiện tại mới được commit.',
    practiceExplanation: 'Thứ tự hoàn tất không đại diện cho intent mới nhất; request identity làm rõ quan hệ đó.',
  },
  {
    key: 'DEMO_HTTP_NETWORK_TRACE', creatorKey: 'mai-phuong', title: 'Đọc Network trace theo từng lớp',
    description: 'Dữ liệu demo phát triển NexEdu. Ví dụ tự luyện tách request, response, parser và state; không phải Network Observatory.',
    scopeSummary: 'Bài tự luyện độc lập để đọc browser Network trace; không khai báo assessment hoặc knowledge authority.',
    sourceTitle: 'MDN HTTP overview', sourceUri: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview', sourceLocator: 'Overview of HTTP messages and client/server communication.',
    unitKey: 'HTTP_NETWORK_TRACE', conceptKey: 'http.trace-reading',
    summary: 'Một request trace chứa method, URL, status, header, timing và body. Đọc các lớp riêng giúp phân biệt server error, transport issue, content-type mismatch và lỗi chuyển state.',
    mentalModel: 'Lần từ intent tới request, response rồi parser/UI: mỗi bước có evidence khác nhau và không tự suy ra trạng thái của bước kế.',
    example: '200 + Content-Type text/html + body proxy page là response thành công ở transport nhưng không phải JSON representation mà client dự kiến.',
    counterexample: 'Không gọi mọi lỗi parse là server trả danh sách rỗng hoặc lỗi mạng.',
    misconception: 'Một status code riêng lẻ không cho biết body đúng schema hoặc UI đã nhận state đúng.',
    tradeoff: 'Trace hữu ích khi được redacted; lưu toàn bộ header/body có thể làm lộ token hoặc dữ liệu người dùng.',
    verification: 'Kiểm method/URL/status/content-type/timing, che credentials rồi so với endpoint contract.',
    input: 'GET /items → 200 → Content-Type: text/html → body là trang gateway error.',
    output: 'Transport trả response; JSON contract không đạt; UI giữ query và hiển thị error có recovery.',
    explanation: 'Status success không bảo đảm representation đúng schema; content type và body phải được xác minh riêng.',
    practicePrompt: 'Network panel cho 200 nhưng parser báo JSON syntax error và body là HTML. Kết luận nào phù hợp?',
    choices: [['A', 'Danh sách thành công nhưng rỗng'], ['B', 'HTTP có response; representation không khớp JSON contract'], ['C', 'Chắc chắn không có request']], answer: 'B',
    successFeedback: 'Đúng: phân biệt HTTP response với body contract.',
    practiceExplanation: '200 xác nhận status tầng HTTP; HTML body không thỏa JSON representation mà consumer chờ.',
  },
  {
    key: 'DEMO_SQL_JOIN_REPORT', creatorKey: 'le-an', title: 'Worked example: join không nhân đôi báo cáo',
    description: 'Dữ liệu demo phát triển NexEdu. Ví dụ SQL tùy chọn về grain, cardinality và aggregate; không trở thành prerequisite.',
    scopeSummary: 'Worked example SQL độc lập, claimless và tùy chọn; không trở thành prerequisite hoặc authority của Foundation.',
    sourceTitle: 'PostgreSQL table expressions', sourceUri: 'https://www.postgresql.org/docs/current/queries-table-expressions.html', sourceLocator: 'Table expressions, joins, and grouping operations.',
    unitKey: 'SQL_JOIN_GRAIN', conceptKey: 'sql.join-cardinality',
    summary: 'Join tạo hàng theo các cặp key khớp. Aggregate sau one-to-many join có thể nhân giá trị của phía one; xác định grain rồi aggregate đúng cấp.',
    mentalModel: 'Mỗi output row là một tổ hợp hàng thỏa join predicate. Hãy dự đoán số hàng và đơn vị đếm trước khi viết SUM/COUNT.',
    example: 'Một order trị giá 100 có hai line; join trả hai hàng và SUM(order.total) thành 200 nếu cộng trực tiếp.',
    counterexample: 'Không dùng DISTINCT tổng tiền sau join để che việc grain đã sai.',
    misconception: 'JOIN không giữ nguyên số hàng của bảng trái khi quan hệ là one-to-many.',
    tradeoff: 'Aggregate line theo order trước khi join giúp giữ order grain, nhưng query cần thể hiện rõ cách xử lý order không có line.',
    verification: 'Thử một order hai lines và một order không có lines; so output với expected grain.',
    input: 'orders: (A,100), (B,50); lines: (A,2), (A,3).',
    output: 'Order total = 150; line quantity = 5; order B vẫn được giữ khi báo cáo yêu cầu LEFT JOIN.',
    explanation: 'Tổng order phải tính ở grain order; line quantity tính ở grain line. Hai đại lượng không nên cộng trên cùng tập row đã nhân.',
    practicePrompt: 'Bạn cần tổng order total và line count theo customer. Cách nào tránh nhân order total bởi số line?',
    choices: [['A', 'Join rồi SUM(order.total) trực tiếp'], ['B', 'Aggregate line theo order trước, sau đó ghép ở grain customer/order đã nêu'], ['C', 'Bọc query trong SELECT DISTINCT']], answer: 'B',
    successFeedback: 'Đúng: aggregate theo grain trước khi ghép số liệu khác grain.',
    practiceExplanation: 'Aggregate theo order giữ một hàng mỗi order; distinct sau join không sửa phép cộng đã nhân.',
  },
];


function assertLocalDevelopmentTarget() {
  if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') throw new Error('This population script only runs with NODE_ENV=development.');
  process.env.NODE_ENV = 'development';
  const url = new URL(gateway);
  if (!['localhost', '127.0.0.1', '::1'].includes(url.hostname.replace(/^\[|\]$/g, ''))) {
    throw new Error('Refusing API mutations unless GATEWAY_URL points to localhost.');
  }
  const identities = resolveDevelopmentIdentities();
  if (!demoPassword) throw new Error('A development E2E_PASSWORD is required; configure the local .env.');
  const admin = identities.find((identity) => identity.role === 'ADMIN');
  if (!admin) throw new Error('An active development Admin identity is required for Creator approval and contribution review.');
  return admin;
}

function readManifest() {
  if (!fs.existsSync(manifestPath)) return { schemaVersion: 1, identities: {}, applications: {}, credentialCommands: {}, creators: {}, courses: {}, assessments: {}, contributions: {}, community: {} };
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.schemaVersion !== 1) throw new Error('Unsupported pre-m6 demo manifest version.');
  manifest.identities ??= {};
  manifest.applications ??= {};
  manifest.credentialCommands ??= {};
  manifest.creators ??= {};
  manifest.courses ??= {};
  manifest.assessments ??= {};
  manifest.contributions ??= {};
  manifest.community ??= {};
  return manifest;
}

function saveManifest(manifest) {
  manifest.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
  const temporary = `${manifestPath}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(temporary, manifestPath);
}

async function callApi(method, route, token, body, allow = []) {
  let rateLimitRetries = 0;
  while (true) {
    const delay = nextGatewayRequestAt - Date.now();
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    nextGatewayRequestAt = Date.now() + MIN_GATEWAY_REQUEST_INTERVAL_MS;
    const response = await fetch(`${gateway}${route}`, {
      method,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        'x-trace-id': `pre-m6-demo-${cryptoRandomId()}`,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(45_000),
    });
    if (response.status === 429 && rateLimitRetries < 1) {
      rateLimitRetries += 1;
      await response.body?.cancel();
      const retryAfter = response.headers.get('retry-after');
      const seconds = Number(retryAfter);
      const retryAt = Number.isFinite(seconds) && seconds > 0
        ? seconds * 1000
        : Number.isNaN(Date.parse(retryAfter ?? '')) ? 5000 : Date.parse(retryAfter) - Date.now();
      const waitMs = Math.max(1000, Math.min(60_000, Number.isFinite(retryAt) ? retryAt : 5000));
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      nextGatewayRequestAt = Math.max(nextGatewayRequestAt, Date.now());
      continue;
    }
    let json;
    try { json = await response.json(); } catch { json = null; }
    if (!response.ok || json?.success === false) {
      if (allow.includes(response.status)) return { status: response.status, json };
      // Do not surface upstream response bodies: they may contain private data.
      const error = new Error(`${method} ${route} failed (${response.status}).`);
      error.status = response.status;
      throw error;
    }
    return { status: response.status, json };
  }
}

function cryptoRandomId() {
  return randomUUID();
}

function responseData(result) {
  return result.json?.data ?? null;
}

async function login(email, password) {
  let result;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      result = await callApi('POST', '/auth/login', null, { email, password }, [401]);
      break;
    } catch (error) {
      if (!(error instanceof Error) || ![502, 503].includes(error.status) || attempt === 1) throw error;
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
  const data = responseData(result);
  if (!data?.accessToken || !data?.user?.id) throw new Error(`Could not authenticate development identity ${email}.`);
  return { email, id: data.user.id, name: data.user.name, role: String(data.user.role).toUpperCase(), token: data.accessToken };
}

async function registerOrLogin(persona) {
  const registered = await callApi('POST', '/auth/register', null, {
    accountType: 'LEARNER', email: persona.email, password: demoPassword, name: persona.name,
  }, [409]);
  if (registered.status !== 409) {
    const user = responseData(registered)?.user;
    const token = responseData(registered)?.accessToken;
    if (!user?.id || !token) throw new Error(`Registration response for ${persona.email} is incomplete.`);
    return { email: persona.email, id: user.id, name: user.name, role: String(user.role).toUpperCase(), token };
  }
  const existing = await login(persona.email, demoPassword);
  if (existing.name !== persona.name) throw new Error(`Development persona email collision for ${persona.email}; refusing to repurpose the existing account.`);
  return existing;
}

function applicationBody(creator) {
  return {
    submissionType: 'APPLICATION', fullName: creator.name, phone: '0900000000', expertise: creator.expertise,
    specialization: creator.specialty, experienceYears: creator.experience,
    bio: `${creator.bio} Hồ sơ và hoạt động Course trong không gian này được gắn nhãn dữ liệu demo phát triển.`,
    courseTitle: creator.proposal, courseCategory: 'Software Development',
    courseDescription: `Đề xuất Course demo phát triển NexEdu về ${creator.specialty.toLowerCase()}.`,
    targetStudents: 'Người học đang xây nền tảng backend và cần ví dụ có thể kiểm tra.',
  };
}

async function ensureApplication(persona, applicant, admin, manifest, mutate) {
  if (!mutate) return { id: 'planned', status: 'planned' };
  let response = await callApi('GET', '/auth/creator/application/me', applicant.token);
  let request = responseData(response)?.request;
  if (!request) {
    response = await callApi('POST', '/auth/creator/application', applicant.token, applicationBody(persona));
    request = responseData(response);
  }
  if (!request?.id) throw new Error(`Creator application for ${persona.email} returned no application ID.`);
  manifest.applications[persona.email] = { id: request.id, status: request.status, userId: applicant.id };
  saveManifest(manifest);
  if (request.status === 'pending') {
    await callApi('PUT', `/auth/admin/creator/applications/${encodeURIComponent(request.id)}/approve`, admin.token, {});
  } else if (request.status !== 'approved') {
    throw new Error(`Creator application ${request.id} is ${request.status}; the script will not rewrite historical review decisions.`);
  }
  const refreshed = await login(persona.email, demoPassword);
  if (refreshed.id !== applicant.id || !['CREATOR', 'INSTRUCTOR'].includes(refreshed.role)) {
    throw new Error(`Creator approval did not preserve and activate the applicant identity for ${persona.email}.`);
  }
  manifest.applications[persona.email] = { id: request.id, status: 'approved', userId: refreshed.id };
  saveManifest(manifest);
  await ensureCreatorCredential(persona, refreshed, request.id, admin, manifest);
  return { id: request.id, status: 'approved', user: refreshed };
}

async function ensureCreatorCredential(persona, identity, applicationId, admin, manifest) {
  const idempotencyKey = `${demoTag}-creator-credential-${persona.key}-active`;
  const reason = 'Pre-M6 technical development demo Creator application reconciliation.';
  const prior = manifest.credentialCommands[persona.key];
  if (prior && (prior.userId !== identity.id || prior.applicationId !== applicationId || prior.idempotencyKey !== idempotencyKey)) {
    throw new Error(`Creator credential command identity changed for ${persona.key}; refusing to issue a different governance command.`);
  }
  const command = prior ?? { userId: identity.id, applicationId, idempotencyKey, commandId: idempotencyKey, status: 'ACTIVE', reason, technicalDevelopmentEvidence: true };
  if (command.reason !== reason || command.status !== 'ACTIVE') throw new Error(`Creator credential command for ${persona.key} does not match the approved development intent.`);
  manifest.credentialCommands[persona.key] = command;
  saveManifest(manifest);
  const result = responseData(await callApi('PATCH', `/auth/admin/users/${encodeURIComponent(identity.id)}/creator-credential`, admin.token, {
    status: 'ACTIVE', reason, idempotencyKey, commandId: idempotencyKey,
  }));
  if (result?.userId !== identity.id || result?.applicationId !== applicationId || result?.credentialStatus !== 'ACTIVE' || result?.eligible !== true) {
    throw new Error(`Admin did not confirm the active Creator credential for approved development persona ${persona.key}.`);
  }
  manifest.credentialCommands[persona.key] = { ...command, credentialId: result.credentialId, credentialVersion: result.credentialVersion, reviewerId: admin.id, status: 'ACTIVE' };
  saveManifest(manifest);
}

async function ensureCreatorProfile(creator, identity, mutate, manifest) {
  if (!mutate) return;
  const body = {
    displayName: creator.name,
    headline: `${creator.headline} · hồ sơ demo phát triển NexEdu`,
    bio: creator.bio,
    slug: creator.slug,
    socialLinks: {},
  };
  const result = await callApi('PUT', '/course/api/instructors/profile', identity.token, body);
  const profile = responseData(result);
  if (!profile?.id) throw new Error(`Creator profile did not resolve for ${creator.email}.`);
  manifest.creators[creator.email] = { id: identity.id, profileId: profile.id, slug: profile.slug };
  saveManifest(manifest);
}

const coursePromise = (spec) => ({
  outcomes: spec.outcomes,
  targetLearners: ['Người học phát triển phần mềm đang xây nền tảng và muốn tự kiểm tra trade-off bằng ví dụ nhỏ.'],
  prerequisites: spec.level === 'BEGINNER' ? [] : ['Biết đọc HTTP request cơ bản và có thể chạy ví dụ Java/SQL tương ứng.'],
  workload: `${spec.sections.reduce((sum, section) => sum + section.lessons.length, 0) * 12} phút nội dung hướng dẫn; bài thực hành là tùy chọn.`,
  guidedLearningMinutes: spec.sections.reduce((sum, section) => sum + section.lessons.length, 0) * 12,
  optionalPracticeMinutes: 30,
  language: 'vi',
  completionSummary: spec.price === 0 ? 'Đọc các bài bắt buộc; assessment không phải điều kiện hoàn thành.' : 'Hoàn thành nội dung bắt buộc và đạt điểm assessment tối thiểu theo policy của phiên bản này.',
  accessibilitySummary: 'Bài học dạng văn bản, có heading và liên kết nguồn có tên; không phụ thuộc video.',
  supportPromise: { hasDirectSupport: false, supportedTypes: [], expectedResponseWindowHours: null, supportTermsSummary: 'Không bao gồm hỗ trợ trực tiếp; Community là kênh thảo luận riêng.', exclusions: ['Không cam kết SLA hoặc review cá nhân.'] },
  instructorRelevanceStatement: 'Hồ sơ Creator và Course này thuộc dữ liệu demo phát triển NexEdu.',
});

function assessmentItems(spec) {
  return spec.assessment;
}

function assessmentPayload(spec, courseId) {
  return {
    courseId,
    scope: 'FINAL_COURSE',
    purpose: 'COURSE_COMPLETION',
    conceptKeys: [],
    skillKeys: [],
    definitionVersion: 'demo-v1',
    sourceReferences: [],
    title: `${spec.title} · Kiểm tra cuối khóa`,
    description: `Assessment course-completion thuộc dữ liệu demo phát triển; key: ${spec.key}. Không phải đánh giá human validation.`,
    passScore: 75,
    attemptLimit: 3,
    feedbackPolicy: 'ON_SUBMIT',
    items: assessmentItems(spec),
  };
}

function assessmentContentFingerprint(input) {
  const content = {
    courseId: input.courseId,
    scope: input.scope,
    purpose: input.purpose,
    contentUnitKey: input.contentUnitKey ?? null,
    conceptKeys: input.conceptKeys ?? [],
    skillKeys: input.skillKeys ?? [],
    definitionVersion: input.definitionVersion,
    sourceReferences: input.sourceReferences ?? [],
    title: input.title,
    description: input.description ?? null,
    passScore: input.passScore,
    attemptLimit: input.attemptLimit,
    timeLimitSec: input.timeLimitSec ?? null,
    feedbackPolicy: input.feedbackPolicy,
    items: (input.items ?? []).map(({ itemKey, prompt, choices, correctKey, rationale, points }) => ({
      itemKey, prompt, choices, correctKey, rationale: rationale ?? null, points,
    })),
  };
  return createHash('sha256').update(JSON.stringify(content)).digest('hex');
}

function assessmentVersionFingerprint(assessment, version) {
  return assessmentContentFingerprint({
    courseId: assessment.courseId,
    scope: assessment.scope,
    ...version,
  });
}

function matchesKeys(actual, expected) {
  return Array.isArray(actual) && actual.length === expected.length
    && [...actual].sort().every((key, index) => key === [...expected].sort()[index]);
}

async function ensureAssessment(spec, courseId, identity, manifest, mutate) {
  if (!mutate || spec.price === 0) return null;
  const payload = assessmentPayload(spec, courseId);
  const contentFingerprint = assessmentContentFingerprint(payload);
  const itemKeys = spec.assessment.map((item) => item.itemKey);
  const managed = manifest.assessments[spec.key];
  const published = responseData(await callApi('GET', `/learning/api/assessments?courseId=${encodeURIComponent(courseId)}`, identity.token)) ?? [];
  const matchingPublished = published.filter((item) => item.title === payload.title && item.purpose === payload.purpose);
  if (matchingPublished.length > 1) throw new Error(`Multiple published assessments match ${spec.key}; refusing ambiguous version selection.`);
  const existingPublished = matchingPublished[0];
  if (existingPublished?.id) {
    if (!managed || managed.assessmentId !== existingPublished.assessmentId || managed.versionId !== existingPublished.id
      || managed?.creatorId !== identity.id || managed?.contentFingerprint !== contentFingerprint) {
      throw new Error(`Published assessment ${spec.key} exists without a matching task-owned manifest entry; refusing to adopt it.`);
    }
    if (!matchesKeys(existingPublished.itemKeys, itemKeys)) throw new Error(`Published assessment ${spec.key} has unexpected item keys; preserving its immutable version.`);
    manifest.assessments[spec.key] = { ...managed, status: 'PUBLISHED' };
    saveManifest(manifest);
    return { id: existingPublished.id, itemKeys };
  }

  const drafts = responseData(await callApi('GET', `/learning/api/assessments/authoring?courseId=${encodeURIComponent(courseId)}`, identity.token)) ?? [];
  const matchingDrafts = drafts.filter((item) => item.versions?.[0]?.title === payload.title);
  if (matchingDrafts.length > 1) throw new Error(`Multiple assessment drafts match ${spec.key}; refusing ambiguous authoring.`);
  const existingDraft = matchingDrafts[0];
  let assessmentId;
  let versionId;
  if (existingDraft?.id) {
    const current = existingDraft.versions[0];
    assessmentId = existingDraft.id;
    versionId = current.id;
    const ownsDraft = managed?.assessmentId === assessmentId && managed?.versionId === versionId
      && managed?.creatorId === identity.id && managed?.courseId === courseId;
    const hasTaskMarker = current.description === payload.description;
    if (!ownsDraft && !hasTaskMarker) throw new Error(`Assessment draft ${spec.key} exists without task ownership evidence; refusing to rewrite it.`);
    if (managed && (!ownsDraft || managed.contentFingerprint !== contentFingerprint)) {
      throw new Error(`Assessment draft ${spec.key} differs from its task-owned manifest identity/content; refusing to rewrite it.`);
    }
    if (assessmentVersionFingerprint(existingDraft, current) !== contentFingerprint) {
      throw new Error(`Assessment draft ${spec.key} differs from the expected content; refusing to publish or overwrite it.`);
    }
    if (!managed) {
      manifest.assessments[spec.key] = { assessmentId, versionId, courseId, creatorId: identity.id, contentFingerprint, status: 'DRAFT', technicalDevelopmentEvidence: true };
      saveManifest(manifest);
    }
  } else {
    const draft = responseData(await callApi('POST', '/learning/api/assessments', identity.token, payload));
    assessmentId = draft?.assessmentId ?? draft?.id;
    versionId = draft?.versions?.[0]?.id;
    if (!assessmentId || !versionId) throw new Error(`Assessment draft was not created with exact IDs for ${spec.title}.`);
    manifest.assessments[spec.key] = { assessmentId, versionId, courseId, creatorId: identity.id, contentFingerprint, status: 'DRAFT', technicalDevelopmentEvidence: true };
    saveManifest(manifest);
  }

  const latestDrafts = responseData(await callApi('GET', `/learning/api/assessments/authoring?courseId=${encodeURIComponent(courseId)}`, identity.token)) ?? [];
  const latest = latestDrafts.find((item) => item.id === assessmentId)?.versions?.find((version) => version.id === versionId);
  const latestAssessment = latestDrafts.find((item) => item.id === assessmentId);
  if (!latest || !latestAssessment || assessmentVersionFingerprint(latestAssessment, latest) !== contentFingerprint) {
    throw new Error(`Assessment draft ${spec.key} changed before publication; refusing to publish a stale version.`);
  }
  const publishedResult = responseData(await callApi('POST', `/learning/api/assessments/${encodeURIComponent(assessmentId)}/publish`, identity.token));
  if (publishedResult?.id !== versionId || publishedResult.status !== 'PUBLISHED') {
    throw new Error(`Assessment ${spec.key} did not publish the exact expected version.`);
  }
  manifest.assessments[spec.key] = { ...manifest.assessments[spec.key], status: 'PUBLISHED' };
  saveManifest(manifest);
  return { id: versionId, itemKeys };
}

async function ensureCourse(spec, identity, manifest, mutate) {
  if (!mutate) return { id: 'planned', versionId: null };
  const list = responseData(await callApi('GET', '/course/api/instructor/courses', identity.token)) ?? [];
  const prior = manifest.courses[spec.key];
  let course = list.find((item) => item.id === prior?.id || item.title === spec.title);
  if (prior && course && prior.id !== course.id) throw new Error(`Manifest Course identity changed for ${spec.title}; refusing to adopt a different Course ID.`);
  if (course && !prior) throw new Error(`Course title ${spec.title} already exists without a task-owned manifest entry; refusing to adopt it.`);
  if (prior && !course) throw new Error(`Manifest Course ${spec.title} is unavailable; refusing to recreate an ID with existing history.`);
  if (prior && prior.instructorId !== identity.id) throw new Error(`Manifest Course owner changed for ${spec.title}; refusing cross-owner mutation.`);
  if (prior && !['DRAFT', 'PUBLISHED'].includes(prior.status)) throw new Error(`Manifest Course ${spec.title} has unsupported state ${prior.status}.`);
  if (course?.activeVersionId && course.status !== 'PUBLISHED') {
    throw new Error(`Course ${spec.title} has published version history in a non-published state; refusing to rewrite it.`);
  }
  if (course?.status === 'PUBLISHED') {
    if (!course.activeVersionId && !course.versions?.[0]?.id) throw new Error(`Published Course ${spec.title} has no active version ID.`);
    if (Number(course.price) !== spec.price) throw new Error(`Published Course ${spec.title} has a different price; immutable version requires manual reconciliation.`);
    const versionId = course.activeVersionId ?? course.versions[0].id;
    if (prior?.versionId && prior.versionId !== versionId) throw new Error(`Published Course ${spec.title} has a different active version than the manifest pin; refusing to repin history.`);
    manifest.courses[spec.key] = { ...prior, id: course.id, slug: course.slug ?? prior?.slug ?? null, versionId, price: course.price, status: 'PUBLISHED', instructorId: identity.id };
    saveManifest(manifest);
    return { id: course.id, slug: course.slug, versionId };
  }
  if (prior?.status === 'PUBLISHED') throw new Error(`Manifest Course ${spec.title} is no longer published; refusing to recreate or mutate its pinned version.`);
  if (!course) {
    course = responseData(await callApi('POST', '/course/api/courses', identity.token, {
      title: spec.title, description: spec.description, price: spec.price, level: spec.level,
    }));
    if (course?.id) {
      manifest.courses[spec.key] = { id: course.id, slug: course.slug ?? null, price: spec.price, status: 'DRAFT', instructorId: identity.id, ownership: 'PRE_M6_DEMO_MANIFEST' };
      saveManifest(manifest);
    }
  } else {
    course = responseData(await callApi('PUT', `/course/api/courses/${encodeURIComponent(course.id)}`, identity.token, {
      title: spec.title, description: spec.description, price: spec.price, level: spec.level, thumbnail: baseThumbnail,
    }));
  }
  if (!course?.id || !course?.slug) throw new Error(`Course API did not return an ID and actual slug for ${spec.title}.`);
  manifest.courses[spec.key] = { ...prior, ...manifest.courses[spec.key], id: course.id, slug: course.slug, price: spec.price, status: 'DRAFT', instructorId: identity.id, ownership: 'PRE_M6_DEMO_MANIFEST' };
  saveManifest(manifest);
  if (!course.thumbnail) {
    course = responseData(await callApi('PUT', `/course/api/courses/${encodeURIComponent(course.id)}`, identity.token, {
      thumbnail: baseThumbnail,
    }));
  }
  if (!course?.thumbnail) throw new Error(`Course thumbnail was not saved for ${spec.title}.`);

  const curriculum = responseData(await callApi('GET', `/course/api/courses/${encodeURIComponent(course.id)}/curriculum`, identity.token));
  const existingSections = curriculum?.chapters ?? [];
  const lessonIds = [];
  for (const sectionSpec of spec.sections) {
    let section = existingSections.find((item) => item.title === sectionSpec.title);
    if (!section) section = responseData(await callApi('POST', `/course/api/courses/${encodeURIComponent(course.id)}/chapters`, identity.token, { title: sectionSpec.title }));
    if (!section?.id) throw new Error(`Section creation failed for ${spec.title}.`);
    for (const [lessonIndex, lessonSpec] of sectionSpec.lessons.entries()) {
      const sectionAfter = existingSections.find((item) => item.id === section.id) ?? section;
      let lesson = sectionAfter.lessons?.find((item) => item.title === lessonSpec.title);
      const isFree = spec.price === 0 || lessonIndex === 0;
      if (!lesson) lesson = responseData(await callApi('POST', `/course/api/courses/${encodeURIComponent(course.id)}/chapters/${encodeURIComponent(section.id)}/lessons`, identity.token, {
        title: lessonSpec.title, isFree, sourceType: 'UPLOAD', content: lessonSpec.content,
      }));
      if (!lesson?.id) throw new Error(`Lesson creation failed for ${spec.title}: ${lessonSpec.title}.`);
      const updated = responseData(await callApi('PUT', `/course/api/courses/${encodeURIComponent(course.id)}/chapters/${encodeURIComponent(section.id)}/lessons/${encodeURIComponent(lesson.id)}`, identity.token, {
        title: lessonSpec.title, isFree, isPublished: true, content: lessonSpec.content, duration: lessonSpec.duration,
      }));
      lessonIds.push(updated?.id ?? lesson.id);
    }
  }

  const assessment = await ensureAssessment(spec, course.id, identity, manifest, mutate);
  if (spec.price > 0 && !assessment?.id) throw new Error(`Paid demo Course ${spec.title} requires its declared completion assessment.`);
  manifest.courses[spec.key] = { ...manifest.courses[spec.key], assessmentVersionId: assessment?.id ?? null };
  saveManifest(manifest);
  const promise = coursePromise(spec);
  const publishInput = spec.price === 0
    ? {
      completionMode: 'CONTENT_ONLY', promise, requiredAssessmentKeys: [],
      outcomeMappings: [{ outcome: spec.outcomes[0], lessonKeys: lessonIds.map((id) => `lesson:${id}`), assessmentVersionIds: [], assessmentEvidence: [] }],
    }
    : {
      completionMode: 'ASSESSED', promise, requiredAssessmentKeys: [assessment.id], minPassScore: 75,
      outcomeMappings: [{ outcome: spec.outcomes[0], lessonKeys: [`lesson:${lessonIds[0]}`], assessmentVersionIds: [assessment.id], assessmentEvidence: [{ assessmentVersionId: assessment.id, itemKeys: assessment.itemKeys }] }],
    };
  const published = responseData(await callApi('POST', `/course/api/courses/${encodeURIComponent(course.id)}/publish`, identity.token, publishInput));
  const versionId = published?.activeVersionId ?? published?.courseVersion?.id;
  if (!versionId) throw new Error(`Course publish returned no immutable version ID for ${spec.title}.`);
  manifest.courses[spec.key] = { ...manifest.courses[spec.key], id: course.id, slug: course.slug, versionId, assessmentVersionId: assessment?.id ?? null, price: spec.price, status: 'PUBLISHED', instructorId: identity.id };
  saveManifest(manifest);
  return { id: course.id, slug: course.slug, versionId };
}

function contributionBody(spec) {
  const reference = contributionSource(spec.sourceTitle, spec.sourceUri, spec.sourceLocator);
  return {
    key: spec.key,
    title: spec.title,
    description: spec.description,
    goalId: 'FOUNDATION',
    targetClaims: [],
    requirements: [],
    prerequisites: [],
    sourceReferences: [reference],
    units: [contributionUnit(spec)],
    contributionMetadata: {
      schemaVersion: 1,
      author: { kind: 'CREATOR' },
      scopeSummary: spec.scopeSummary,
      rights: {
        basis: 'ORIGINAL_CREATOR_CONTENT',
        evidenceReference: 'Creator attestation: original text authored for NexEdu development/demo data.',
        hostingGranted: true,
        retainPublishedVersions: true,
        maintenanceAllowed: false,
        terms: 'Cho phép NexEdu lưu và phục vụ revision đã publish; thay đổi nội dung cần revision mới do Creator sở hữu.',
      },
      relations: [],
    },
  };
}

async function ensureContribution(spec, creator, admin, manifest, mutate) {
  if (!mutate) return { id: 'planned', status: 'planned' };
  const packs = responseData(await callApi('GET', '/course/api/creator/goal-packs', creator.token)) ?? [];
  const pack = packs.find((item) => item.key === spec.key);
  const drafts = pack?.versions ?? [];
  const published = drafts.find((version) => version.status === 'PUBLISHED');
  if (published) {
    if (drafts.some((version) => version.status === 'DRAFT')) throw new Error(`Contribution ${spec.key} has both a published revision and a newer draft; inspect history before population.`);
    const prior = manifest.contributions[spec.key];
    if (!prior || prior.id !== published.id || prior.creatorId !== creator.id
      || !prior.reviewerId || prior.reviewAuthority !== 'NEXEDU_EDITORIAL') {
      throw new Error(`Published contribution ${spec.key} lacks matching task-owned Creator/Admin review provenance; refusing to adopt it.`);
    }
    manifest.contributions[spec.key] = { ...prior, id: published.id, packId: published.packId, version: published.version, status: 'PUBLISHED', creatorId: creator.id };
    saveManifest(manifest);
    return { id: published.id, status: 'PUBLISHED' };
  }

  const body = contributionBody(spec);
  const contentFingerprint = createHash('sha256').update(JSON.stringify(body)).digest('hex');
  const draftSummary = drafts.find((version) => version.status === 'DRAFT');
  let exactDraft;
  if (draftSummary?.id) {
    const managed = manifest.contributions[spec.key];
    if (managed?.id !== draftSummary.id || managed?.creatorId !== creator.id) {
      throw new Error(`Contribution draft ${spec.key} exists without a matching task-owned manifest entry; refusing to rewrite it.`);
    }
    exactDraft = responseData(await callApi('GET', `/course/api/creator/goal-pack-versions/${encodeURIComponent(draftSummary.id)}`, creator.token));
    if (!exactDraft || exactDraft.status !== 'DRAFT' || exactDraft.id !== draftSummary.id) throw new Error(`Contribution ${spec.key} is not the expected editable draft.`);
    if (managed.status === 'REVIEWED' && (managed.contentFingerprint !== contentFingerprint
      || new Date(managed.reviewedUpdatedAt).getTime() !== new Date(exactDraft.updatedAt).getTime())) {
      throw new Error(`Reviewed contribution draft ${spec.key} changed; exact-revision review must be repeated after owner inspection.`);
    }
    if (managed.contentFingerprint !== contentFingerprint) {
      if (managed.status === 'REVIEWED') throw new Error(`Reviewed contribution draft ${spec.key} differs from the current source; refusing to invalidate its review.`);
      const updated = responseData(await callApi('PUT', `/course/api/creator/goal-pack-versions/${encodeURIComponent(exactDraft.id)}`, creator.token, {
        ...body,
        expectedUpdatedAt: new Date(exactDraft.updatedAt).toISOString(),
      }));
      if (!updated?.id || updated.id !== exactDraft.id) throw new Error(`Contribution draft ${spec.key} changed during its task-owned update.`);
      manifest.contributions[spec.key].contentFingerprint = contentFingerprint;
      saveManifest(manifest);
      exactDraft = responseData(await callApi('GET', `/course/api/creator/goal-pack-versions/${encodeURIComponent(updated.id)}`, creator.token));
    }
  } else {
    const created = responseData(await callApi('POST', '/course/api/creator/goal-packs', creator.token, body));
    if (!created?.id) throw new Error(`Contribution draft ${spec.key} returned no revision ID.`);
    manifest.contributions[spec.key] = { id: created.id, packId: created.packId, version: created.version, status: 'DRAFT', creatorId: creator.id, contentFingerprint, technicalDevelopmentEvidence: true };
    saveManifest(manifest);
    exactDraft = responseData(await callApi('GET', `/course/api/creator/goal-pack-versions/${encodeURIComponent(created.id)}`, creator.token));
  }
  const versionId = exactDraft?.id;
  if (exactDraft?.status !== 'DRAFT' || !versionId || exactDraft.units?.length !== 1) {
    throw new Error(`Contribution ${spec.key} did not resolve to one exact Creator-owned draft revision.`);
  }
  let reviewedUpdatedAt;
  const managedContribution = manifest.contributions[spec.key];
  if (managedContribution.status === 'REVIEWED') {
    reviewedUpdatedAt = managedContribution.reviewedUpdatedAt;
  } else {
    const review = responseData(await callApi('POST', `/course/api/admin/contribution-pack-versions/${encodeURIComponent(versionId)}/review`, admin.token, {
      expectedUpdatedAt: new Date(exactDraft.updatedAt).toISOString(),
      note: 'Technical development review of this exact demo revision: content, attribution, rights, scope and no mastery authority.',
      relationDecisions: [],
    }));
    if (!review?.updatedAt || review.id !== versionId) throw new Error(`Admin review did not return the exact revision for ${spec.key}.`);
    reviewedUpdatedAt = review.updatedAt;
    manifest.contributions[spec.key] = { ...managedContribution, status: 'REVIEWED', reviewedUpdatedAt, reviewerId: admin.id, reviewAuthority: 'NEXEDU_EDITORIAL' };
    saveManifest(manifest);
  }
  const revisionBeforePublish = responseData(await callApi('GET', `/course/api/creator/goal-pack-versions/${encodeURIComponent(versionId)}`, creator.token));
  if (revisionBeforePublish?.status !== 'DRAFT' || new Date(revisionBeforePublish.updatedAt).getTime() !== new Date(reviewedUpdatedAt).getTime()) {
    throw new Error(`Contribution ${spec.key} changed after review; refusing publication of a stale or different revision.`);
  }
  const publishedVersion = responseData(await callApi('POST', `/course/api/goal-pack-versions/${encodeURIComponent(versionId)}/publish`, creator.token, {
    expectedUpdatedAt: new Date(revisionBeforePublish.updatedAt).toISOString(),
  }));
  if (publishedVersion?.id && publishedVersion.id !== versionId && publishedVersion.versionId !== versionId) {
    throw new Error(`Contribution publish returned a different revision for ${spec.key}.`);
  }
  const publicRevision = responseData(await callApi('GET', `/course/api/public/goal-packs/${encodeURIComponent(spec.key)}?versionId=${encodeURIComponent(versionId)}`, null));
  if (publicRevision?.versionId !== versionId || publicRevision?.status && publicRevision.status !== 'PUBLISHED') {
    throw new Error(`Contribution ${spec.key} did not become the reviewed public revision.`);
  }
  manifest.contributions[spec.key] = { id: versionId, packId: exactDraft.packId, version: exactDraft.version, status: 'PUBLISHED', creatorId: creator.id, reviewerId: admin.id, reviewAuthority: 'NEXEDU_EDITORIAL', contentFingerprint, technicalDevelopmentEvidence: true };
  saveManifest(manifest);
  return { id: versionId, status: 'PUBLISHED' };
}

async function publicCommunityThreads() {
  const result = responseData(await callApi('GET', '/learning/api/community?sort=latest&page=1&limit=50', null));
  return result?.items ?? [];
}

function sameContext(currentId, expectedId) {
  return (currentId ?? null) === (expectedId ?? null);
}

async function ensureCommunity(identitiesByKey, courseIds, manifest, mutate) {
  const expectedReplies = community.reduce((sum, item) => sum + item.replies.length, 0);
  if (!mutate) return { threads: community.length, replies: expectedReplies, unanswered: community.filter((item) => item.replies.length === 0).length };
  const existingThreads = await publicCommunityThreads();
  let addedReplies = 0;
  for (const spec of community) {
    const author = identitiesByKey.get(spec.authorKey);
    if (!author) throw new Error(`Community author persona ${spec.authorKey} is unavailable.`);
    let thread = existingThreads.find((item) => item.title === spec.title && item.tags?.includes(demoTag));
    const courseId = spec.course ? courseIds[spec.course] : null;
    if (spec.course && !courseId) throw new Error(`Community course context ${spec.course} is unavailable.`);
    if (!thread) {
      const sourceContent = spec.content.replace(/^Dữ liệu demo phát triển NexEdu\.\s*/, '');
      const payload = {
        title: spec.title,
        content: `Dữ liệu demo phát triển NexEdu; nội dung mô phỏng để kiểm thử kỹ thuật, không phải trao đổi hay xác nhận của người dùng thật.\n\n${sourceContent}`,
        kind: 'QUESTION',
        topicKey: spec.topic,
        tags: [...new Set([...spec.tags, demoTag, 'demo-data'])],
        ...(courseId ? { contextType: 'COURSE', contextId: courseId } : {}),
      };
      thread = responseData(await callApi('POST', '/learning/api/community/threads', author.token, payload));
      if (!thread?.id) throw new Error(`Community thread create failed: ${spec.title}.`);
      existingThreads.push(thread);
    }
    // List rows are projections. Fetch exact public detail before checking reply identity.
    thread = responseData(await callApi('GET', `/learning/api/community/threads/${encodeURIComponent(thread.id)}`, null));
    if (!thread?.id) throw new Error(`Community thread detail unavailable for ${spec.title}.`);
    if (thread.title !== spec.title || thread.author?.id !== author.id || !thread.tags?.includes(demoTag)
      || thread.contextType !== (courseId ? 'COURSE' : null) || !sameContext(thread.contextId, courseId)) {
      throw new Error(`Community thread ${spec.title} differs from the expected owned demo identity/context; refusing to rewrite it.`);
    }
    const replies = thread.replies ?? [];
    for (const replySpec of spec.replies) {
      const content = `${replySpec.text}\n\nDữ liệu demo phát triển NexEdu.`;
      if (replies.some((reply) => reply.content === content)) continue;
      const replyAuthor = identitiesByKey.get(replySpec.authorKey);
      if (!replyAuthor) throw new Error(`Community reply persona ${replySpec.authorKey} is unavailable.`);
      await callApi('POST', `/learning/api/community/threads/${encodeURIComponent(thread.id)}/replies`, replyAuthor.token, { content });
      replies.push({ content });
      addedReplies += 1;
    }
    manifest.community[spec.title] = { id: thread.id, authorId: author.id, authorPersona: spec.authorKey, contextId: spec.course ? courseIds[spec.course] : null, replyCount: replies.length, topic: spec.topic, demo: true };
    saveManifest(manifest);
  }
  return { threads: community.length, replies: expectedReplies, addedReplies, unanswered: community.filter((item) => item.replies.length === 0).length, topics: new Set(community.map((item) => item.topic)).size };
}

async function runPopulation(adminIdentity, manifest, mutate) {
  const admin = mutate ? await login(adminIdentity.email, demoPassword) : null;
  if (admin && admin.role !== 'ADMIN') throw new Error('E2E_ADMIN_EMAIL must resolve to an active Admin identity.');
  const identitiesByKey = new Map();
  const rememberIdentity = (key, identity) => {
    identitiesByKey.set(key, identity);
    const priorIdentity = manifest.identities[key];
    if (priorIdentity && priorIdentity.id !== identity.id) throw new Error(`Development persona ${key} resolved to a different stable account ID.`);
    manifest.identities[key] = { id: identity.id, name: identity.name, email: identity.email, role: identity.role };
    if (mutate) saveManifest(manifest);
  };
  if (admin) rememberIdentity('admin', admin);
  const creatorAccounts = [];
  for (const learner of learnerSpecs) rememberIdentity(learner.key, await registerOrLogin(learner));
  for (const creator of creatorSpecs) {
    const applicant = await registerOrLogin(creator);
    const application = await ensureApplication(creator, applicant, admin, manifest, mutate);
    const creatorIdentity = application.user ?? (mutate ? await login(creator.email, demoPassword) : applicant);
    creatorAccounts.push({ spec: creator, identity: creatorIdentity });
    rememberIdentity(creator.key, creatorIdentity);
    if (mutate) await ensureCreatorProfile(creator, creatorIdentity, true, manifest);
  }

  const creatorByKey = new Map(creatorAccounts.map(({ spec, identity }) => [spec.key, identity]));
  const courseIds = {};
  for (const spec of courses) {
    const identity = creatorByKey.get(spec.creatorKey);
    if (!identity) throw new Error(`No approved Creator identity for ${spec.creatorKey}.`);
    const result = await ensureCourse(spec, identity, manifest, mutate);
    courseIds[spec.key] = result.id;
  }
  const contributionResults = [];
  for (const spec of contributions) {
    const creator = creatorByKey.get(spec.creatorKey);
    if (!creator) throw new Error(`No approved Creator identity for contribution ${spec.key}.`);
    contributionResults.push(await ensureContribution(spec, creator, admin, manifest, mutate));
  }
  const communityResult = await ensureCommunity(identitiesByKey, courseIds, manifest, mutate);
  return { learners: learnerSpecs.length, creators: creatorSpecs.length, courses: courses.length, freeCourses: courses.filter((item) => item.price === 0).length, paidDemoCourses: courses.filter((item) => item.price > 0).length, contributionCount: contributionResults.length, community: communityResult };
}

if (!apply) {
  const lessonCount = courses.reduce((sum, course) => sum + course.sections.reduce((sectionSum, section) => sectionSum + section.lessons.length, 0), 0);
  const unanswered = community.filter((item) => item.replies.length === 0).length;
  const replyCount = community.reduce((sum, item) => sum + item.replies.length, 0);
  const followUps = community.reduce((sum, item) => sum + Math.max(0, item.replies.length - 2), 0);
  const topics = [...new Set(community.map((item) => item.topic))];
  const courseShapeValid = courses.every((course) => course.sections.length >= 2 && course.sections.length <= 3
    && course.sections.reduce((sum, section) => sum + section.lessons.length, 0) >= 6
    && course.sections.reduce((sum, section) => sum + section.lessons.length, 0) <= 10
    && course.sections.every((section) => section.lessons.every((item) => item.content.length <= 5000)));
  const paidAssessmentsValid = courses.filter((course) => course.price > 0).every((course) => course.assessment?.length >= 4 && course.assessment.length <= 10);
  if (courses.length !== 6 || !courseShapeValid || !paidAssessmentsValid || lessonCount < 36 || community.length !== 18 || replyCount < 30 || replyCount > 36 || unanswered < 3 || unanswered > 4 || followUps < 4 || followUps > 5 || topics.length < 6 || topics.length > 8 || contributions.length < 3 || contributions.length > 4) {
    throw new Error('Pre-M6 demo dataset failed its bounded coverage assertions.');
  }
  console.log(JSON.stringify({ mode: 'dry-run', mutation: false, gateway, manifest: path.relative(root, manifestPath), learners: learnerSpecs.length, creatorApplicants: creatorSpecs.length, creatorApprovalPath: 'registration → application API → Admin approval', courses: courses.map(({ key, title, price, creatorKey, sections }) => ({ key, title, price, creatorKey, sections: sections.length, lessons: sections.reduce((sum, section) => sum + section.lessons.length, 0) })), totalLessons: lessonCount, paidQuizItems: courses.filter((course) => course.price > 0).map(({ title, assessment }) => ({ title, items: assessment.length })), contributions: contributions.map(({ key, title }) => ({ key, title })), community: { threads: community.length, replies: replyCount, unanswered, followUps, topics }, ownerApiCannotBackdateCommunityTimestamps: true, command: 'node scripts/seed/pre-m6-demo.mjs --apply' }, null, 2));
  process.exit(0);
}

const adminIdentity = assertLocalDevelopmentTarget();
const targets = ['auth', 'course', 'learning'].map((service) => resolveDevelopmentTarget(service));
await verifyDevelopmentTargets(targets);
const manifest = readManifest();
try {
  const result = await runPopulation(adminIdentity, manifest, true);
  console.log(JSON.stringify({ mode: 'apply', result, manifest: path.relative(root, manifestPath), note: 'Development/demo data only; no enrollment, purchase, rating, revenue, mastery or human validation was created.' }, null, 2));
} catch (error) {
  if (error instanceof Error) console.error(error.message);
  else console.error('Pre-M6 demo population failed.');
  process.exitCode = 1;
}
