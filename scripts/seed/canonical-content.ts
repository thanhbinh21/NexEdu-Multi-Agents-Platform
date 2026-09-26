export type CanonicalSourceReference = {
  title: string;
  uri: string;
  version: string;
  reviewedAt: string;
  locator: string;
};

export type CanonicalLearningUnit = {
  key: string;
  courseSlug: string;
  courseOutcome: string;
  title: string;
  conceptKey: string;
  claimKey: string;
  summary: string;
  mentalModel: string;
  examples: string[];
  counterexamples: string[];
  misconceptions: string[];
  tradeoffs: string[];
  verificationCues: string[];
  prerequisiteKeys: string[];
  estimatedMinutes: number;
  source: CanonicalSourceReference;
  objective: {
    itemKey: string;
    prompt: string;
    choices: Array<{ key: string; text: string }>;
    correctKey: string;
    rationale: string;
  };
  practical: {
    title: string;
    brief: string;
    skillKey: string;
    rubricKey: string;
    rubricLabel: string;
    rubricDescription: string;
  };
  retrieval: {
    definitionKey: string;
    prompt: string;
    expectedAnswer: string;
    skillKey: string;
  };
};

export type CanonicalGoalPack = {
  key: string;
  title: string;
  description: string;
  goalId: 'FOUNDATION' | 'INTERVIEW' | 'TECHNOLOGY_UPDATE';
  source: CanonicalSourceReference;
  units: CanonicalLearningUnit[];
};

const reviewedAt = '2026-09-20T00:00:00.000Z';

const source = (
  title: string,
  uri: string,
  version: string,
  locator: string,
): CanonicalSourceReference => ({ title, uri, version, reviewedAt, locator });

const AWS_IDEMPOTENCY = source(
  'AWS Builders’ Library — Making retries safe with idempotent APIs',
  'https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/',
  'reviewed-2026-09-20',
  'Sections: same client request ID, handling late arriving requests, and retaining the result of the original request',
);

const OWASP_AUTH = source(
  'OWASP Authentication Cheat Sheet',
  'https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html',
  'reviewed-2026-09-20',
  'Sections: authentication factors, reauthentication, and protecting authentication-related pages',
);

const OWASP_AUTHZ = source(
  'OWASP Authorization Cheat Sheet',
  'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html',
  'reviewed-2026-09-20',
  'Sections: least privilege, deny by default, and validating permissions on every request',
);

const POSTGRES_EXPLAIN = source(
  'PostgreSQL Documentation — Using EXPLAIN',
  'https://www.postgresql.org/docs/current/using-explain.html',
  'current-2026-09-20',
  'Sections: running EXPLAIN, reading plan nodes, and comparing estimated versus actual rows',
);

const MDN_FETCH = source(
  'MDN — Using the Fetch API',
  'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch',
  'reviewed-2026-09-20',
  'Sections: handling the response, checking HTTP errors, and canceling a request',
);

const REACT_EFFECT = source(
  'React — useEffect reference',
  'https://react.dev/reference/react/useEffect',
  'reviewed-2026-09-20',
  'Section: fetching data with Effects and avoiding race conditions',
);

export const CANONICAL_GOAL_PACKS: CanonicalGoalPack[] = [
  {
    key: 'GOAL_BACKEND_RETRY_REASONING',
    title: 'Backend retry, idempotency và error reasoning',
    description: 'Phân loại failure, thiết kế boundary cho side effect và kiểm chứng retry bằng evidence quan sát được.',
    goalId: 'FOUNDATION',
    source: AWS_IDEMPOTENCY,
    units: [
      {
        key: 'RETRY_MENTAL_MODEL',
        courseSlug: 'nexedu-node-express-api',
        courseOutcome: 'Thiết kế error và retry boundary',
        title: 'Phân loại failure trước khi retry',
        conceptKey: 'RETRY_REASONING',
        claimKey: 'goal_backend_retry_reasoning.retry_reasoning',
        summary: 'Phân biệt lỗi tạm thời, lỗi do input và lỗi không an toàn để retry trước khi tăng retry budget.',
        mentalModel: 'Retry là một side effect lên dependency: nó chỉ hợp lý khi failure có khả năng tạm thời, operation lặp an toàn và deadline còn đủ.',
        examples: ['Retry một GET sau timeout với exponential backoff và deadline rõ ràng.', 'Dừng ở 400 hoặc lỗi validation thay vì gửi lại cùng payload vô hạn.'],
        counterexamples: ['Retry lệnh tạo payment sau timeout mà không biết request ban đầu đã commit hay chưa.', 'Retry tight loop khi upstream đang trả 429 và không tôn trọng Retry-After.'],
        misconceptions: ['Mọi timeout đều có thể retry mà không cần biết side effect.', 'Tăng retry count luôn làm availability tốt hơn.'],
        tradeoffs: ['Backoff giảm thundering herd nhưng làm tăng latency cuối cùng.', 'Retry budget nhỏ giảm tải downstream nhưng có thể bỏ lỡ failure ngắn.'],
        verificationCues: ['Ghi lại status, attempt number, deadline và lý do dừng cho mỗi lần retry.', 'Dùng failure injection để phân biệt retryable, terminal và unknown outcome.'],
        prerequisiteKeys: [],
        estimatedMinutes: 20,
        source: AWS_IDEMPOTENCY,
        objective: { itemKey: 'RETRY_MENTAL_MODEL_CHECK', prompt: 'Trước khi retry một command có side effect, tín hiệu nào cần xác định trước?', choices: [{ key: 'A', text: 'Operation có thể lặp an toàn, failure có khả năng tạm thời và còn deadline/budget' }, { key: 'B', text: 'Tăng ngay retry count tối đa để đảm bảo request không bị rớt' }, { key: 'C', text: 'Retry ngay lập tức trong tight loop để giảm latency cho client' }], correctKey: 'A', rationale: 'Retry cần dựa trên failure classification, idempotency boundary và deadline; không chỉ dựa trên số lần thử.' },
        practical: { title: 'Phân loại failure trước khi retry', brief: 'Phân tích một request timeout có side effect, nêu quyết định retry hoặc dừng và evidence cần thu.', skillKey: 'backend.retry.reasoning', rubricKey: 'RETRY_MENTAL_MODEL_RUBRIC', rubricLabel: 'Failure classification', rubricDescription: 'Nêu được failure class, retry budget, deadline và side-effect risk bằng tín hiệu quan sát được.' },
        retrieval: { definitionKey: 'RETRY_MENTAL_MODEL_DELAYED', prompt: 'Khi nào một failure được xem là đủ an toàn để retry?', expectedAnswer: 'Khi failure có khả năng tạm thời, operation có boundary lặp an toàn, còn deadline và budget, đồng thời có signal để dừng.', skillKey: 'backend.retry.reasoning' },
      },
      {
        key: 'IDEMPOTENCY_BOUNDARY',
        courseSlug: 'nexedu-node-express-api',
        courseOutcome: 'Thiết kế error và retry boundary',
        title: 'Idempotency boundary cho operation có side effect',
        conceptKey: 'IDEMPOTENCY',
        claimKey: 'goal_backend_retry_reasoning.idempotency',
        summary: 'Thiết kế identity ổn định để cùng một intent không tạo duplicate side effect khi client hoặc worker retry.',
        mentalModel: 'Idempotency key đại diện cho intent; server phải lưu decision hoặc kết quả đủ lâu để request đến trễ được xử lý nhất quán.',
        examples: ['Persist idempotency key cùng trạng thái charge trước khi trả kết quả cho client.', 'Consumer dùng event key và unique constraint để xử lý duplicate delivery an toàn.'],
        counterexamples: ['Tạo UUID mới ở mỗi retry rồi kỳ vọng downstream tự nhận ra cùng một intent.', 'Chỉ deduplicate ở browser trong khi endpoint server vẫn ghi side effect mỗi lần.'],
        misconceptions: ['Idempotency tự động tạo ra distributed transaction.', 'UUID là đủ mà không cần conflict policy hoặc retention.'],
        tradeoffs: ['Lưu decision giúp replay deterministic nhưng cần retention và xử lý payload conflict.', 'Boundary hẹp giảm storage nhưng phải chỉ rõ operation nào nằm ngoài nó.'],
        verificationCues: ['Gửi cùng key hai lần và kiểm tra chỉ có một side effect.', 'Gửi cùng key với payload khác và kiểm tra conflict rõ ràng, không âm thầm ghi đè.'],
        prerequisiteKeys: ['RETRY_MENTAL_MODEL'],
        estimatedMinutes: 25,
        source: AWS_IDEMPOTENCY,
        objective: { itemKey: 'IDEMPOTENCY_BOUNDARY_CHECK', prompt: 'Điều gì cần giữ ổn định qua các lần retry của cùng một command?', choices: [{ key: 'A', text: 'Tạo requestId ngẫu nhiên mới ở mỗi attempt để bypass network filter' }, { key: 'B', text: 'Identity của intent và decision đã persist trên server' }, { key: 'C', text: 'Trạng thái local state hoặc session storage của trình duyệt' }], correctKey: 'B', rationale: 'Server-side identity và persisted decision mới bảo vệ side effect khi request bị retry hoặc đến trễ.' },
        practical: { title: 'Thiết kế idempotency boundary', brief: 'Vẽ request key, persisted decision, commit boundary và conflict behavior cho một command có side effect.', skillKey: 'backend.retry.idempotency', rubricKey: 'IDEMPOTENCY_BOUNDARY_RUBRIC', rubricLabel: 'Boundary design', rubricDescription: 'Chỉ ra được identity, điểm persist, side effect boundary và cách xử lý payload conflict.' },
        retrieval: { definitionKey: 'IDEMPOTENCY_BOUNDARY_DELAYED', prompt: 'Idempotency key bảo vệ side effect bằng cách nào?', expectedAnswer: 'Nó đại diện cho cùng một intent để server replay decision đã persist hoặc trả conflict, thay vì thực hiện side effect lần nữa.', skillKey: 'backend.retry.idempotency' },
      },
      {
        key: 'ERROR_REASONING',
        courseSlug: 'nexedu-node-express-api',
        courseOutcome: 'Thiết kế error và retry boundary',
        title: 'Đọc lỗi và kiểm chứng retry behavior',
        conceptKey: 'ERROR_REASONING',
        claimKey: 'goal_backend_retry_reasoning.error_reasoning',
        summary: 'Dùng status, trace, retry count và dependency state để phân biệt lỗi cần retry, sửa input hoặc dừng.',
        mentalModel: 'Error handling là chuỗi quyết định có thể kiểm chứng: classify signal, chọn action, ghi decision và quan sát outcome.',
        examples: ['Phân biệt 429 bằng Retry-After với 400 validation error trước khi chọn action.', 'Đối chiếu trace của các attempt với downstream saturation và deadline.'],
        counterexamples: ['Retry mọi 5xx vô hạn mà không có circuit hoặc terminal deadline.', 'Sửa code chỉ theo error message mà không tái hiện dependency state.'],
        misconceptions: ['HTTP status tự nó giải thích đầy đủ nguyên nhân.', 'Một retry thành công chứng minh thiết kế đã đúng.'],
        tradeoffs: ['Structured evidence tăng khả năng debug nhưng yêu cầu kỷ luật logging.', 'Circuit breaker bảo vệ downstream nhưng có thể từ chối traffic hợp lệ trong thời gian ngắn.'],
        verificationCues: ['Trace được mỗi retry attempt và decision reason.', 'Chạy replay/failure injection với deadline, backoff và terminal error đã freeze.'],
        prerequisiteKeys: ['IDEMPOTENCY_BOUNDARY'],
        estimatedMinutes: 25,
        source: AWS_IDEMPOTENCY,
        objective: { itemKey: 'ERROR_REASONING_CHECK', prompt: 'Bằng chứng nào hữu ích nhất để quyết định retry hay dừng?', choices: [{ key: 'A', text: 'Mã lỗi HTTP chung (như 500) mà không đối chiếu downstream saturation' }, { key: 'B', text: 'Thông báo lỗi hiển thị cho người dùng cuối trên giao diện web' }, { key: 'C', text: 'Failure class, retry budget còn lại, deadline và trace của attempt' }], correctKey: 'C', rationale: 'Quyết định retry cần signal có ngữ cảnh và stopping rule, không chỉ một message hoặc một counter.' },
        practical: { title: 'Lập verification plan cho retry', brief: 'Viết kế hoạch failure injection để kiểm chứng retry, backoff, deadline và terminal failure của một workflow.', skillKey: 'backend.retry.verification', rubricKey: 'ERROR_REASONING_RUBRIC', rubricLabel: 'Verification plan', rubricDescription: 'Có scenario, expected signal, stopping rule, trace và evidence source đủ để kết luận.' },
        retrieval: { definitionKey: 'ERROR_REASONING_DELAYED', prompt: 'Một retry thành công có đủ để kết luận workflow an toàn không?', expectedAnswer: 'Không. Cần kiểm tra side effect count, trace, failure class, deadline và behavior khi request lặp hoặc đến trễ.', skillKey: 'backend.retry.verification' },
      },
    ],
  },
  {
    key: 'GOAL_AUTH_SESSION_BOUNDARIES',
    title: 'Authentication, session và authorization boundaries',
    description: 'Phân biệt identity, session, permission và resource ownership để thiết kế access flow có recovery.',
    goalId: 'FOUNDATION',
    source: OWASP_AUTH,
    units: [
      {
        key: 'AUTH_IDENTITY_SESSION',
        courseSlug: 'nexedu-fullstack-jwt',
        courseOutcome: 'Thiết kế login/refresh flow',
        title: 'Identity khác session như thế nào',
        conceptKey: 'AUTH_IDENTITY_SESSION',
        claimKey: 'goal_auth_session_boundaries.identity_session',
        summary: 'Phân biệt identity, authentication và session trước khi thiết kế login, refresh hoặc logout flow.',
        mentalModel: 'Identity trả lời actor là ai; authentication kiểm tra bằng chứng; session là trạng thái truy cập có thời hạn và có thể bị thu hồi.',
        examples: ['Access token đại diện session hiện tại nhưng không thay đổi user identity.', 'Logout/revocation làm session không còn hợp lệ dù account vẫn tồn tại.'],
        counterexamples: ['Coi một cookie còn tồn tại là bằng chứng user luôn có quyền.', 'Dùng userId từ form thay cho actor identity đã được gateway xác thực.'],
        misconceptions: ['Đăng nhập thành công đồng nghĩa truy cập mọi resource.', 'Refresh token không cần rotation hoặc revocation policy.'],
        tradeoffs: ['Session ngắn giảm thời gian lộ token nhưng tăng nhu cầu refresh.', 'Reauthentication cho hành động nhạy cảm tăng friction nhưng giảm rủi ro takeover.'],
        verificationCues: ['Trace actor identity, session state và action authorization thành ba kiểm tra riêng.', 'Kiểm tra logout, expiry và revoke đều chuyển thành recovery có chủ đích.'],
        prerequisiteKeys: [],
        estimatedMinutes: 20,
        source: OWASP_AUTH,
        objective: { itemKey: 'AUTH_IDENTITY_SESSION_CHECK', prompt: 'Session khác identity ở điểm nào?', choices: [{ key: 'A', text: 'Session là định danh duy nhất của người dùng trong hệ cơ sở dữ liệu' }, { key: 'B', text: 'Session là trạng thái truy cập có thời hạn; identity là actor mà session xác thực' }, { key: 'C', text: 'Identity thay đổi liên tục theo mỗi request thông qua access token mới' }], correctKey: 'B', rationale: 'Tách identity và session giúp xử lý expiry/revocation mà không nhầm actor với trạng thái truy cập.' },
        practical: { title: 'Vẽ identity và session flow', brief: 'Mô tả login, refresh, logout và revoked-session recovery cho một ứng dụng có protected route.', skillKey: 'auth.session.boundaries', rubricKey: 'AUTH_IDENTITY_SESSION_RUBRIC', rubricLabel: 'Identity/session model', rubricDescription: 'Phân biệt actor, authentication evidence, session lifetime và recovery sau revoke/expiry.' },
        retrieval: { definitionKey: 'AUTH_IDENTITY_SESSION_DELAYED', prompt: 'Khi session bị revoke, điều gì thay đổi và điều gì không?', expectedAnswer: 'Quyền truy cập của session thay đổi và cần recovery; identity/account không tự biến thành actor khác hoặc được nâng quyền.', skillKey: 'auth.session.boundaries' },
      },
      {
        key: 'AUTHORIZATION_RESOURCE_BOUNDARY',
        courseSlug: 'nexedu-fullstack-jwt',
        courseOutcome: 'Bảo vệ route bằng role',
        title: 'Authorization theo resource và owner',
        conceptKey: 'AUTHORIZATION_BOUNDARY',
        claimKey: 'goal_auth_session_boundaries.authorization',
        summary: 'Đọc actor, action và resource để quyết định quyền thay vì tin client hoặc chỉ kiểm tra role chung.',
        mentalModel: 'Authorization là quyết định theo subject-action-resource-context; role là input, không phải bằng chứng đủ cho mọi resource.',
        examples: ['Creator chỉ update draft có ownerId trùng actor từ gateway.', 'Admin có thể moderate nhưng không làm mất ownership check của route creator-scoped.'],
        counterexamples: ['Cho phép update khi client gửi role ADMIN trong body.', 'Chỉ kiểm tra user đã login rồi đọc draft theo versionId bất kỳ.'],
        misconceptions: ['JWT có role là đủ, không cần kiểm tra resource owner.', 'Ẩn nút UI là authorization.'],
        tradeoffs: ['Kiểm tra ownership tại service tăng query nhưng bảo vệ boundary khi client bypass UI.', 'Policy tập trung giảm lặp nhưng cần giữ context resource rõ trong caller.'],
        verificationCues: ['Thử cross-owner read/update/publish với account thứ hai.', 'Kiểm tra direct URL và API đều trả forbidden, không chỉ ẩn control trên UI.'],
        prerequisiteKeys: ['AUTH_IDENTITY_SESSION'],
        estimatedMinutes: 25,
        source: OWASP_AUTHZ,
        objective: { itemKey: 'AUTHORIZATION_RESOURCE_BOUNDARY_CHECK', prompt: 'Protected update nên kiểm tra điều gì ngoài việc user đã login?', choices: [{ key: 'A', text: 'Chỉ cần kiểm tra role của user trong JWT payload mà không cần query resource' }, { key: 'B', text: 'Kiểm tra trạng thái hiển thị của nút chỉnh sửa trên giao diện client' }, { key: 'C', text: 'Actor, action được phép và quyền sở hữu (ownership) đối với resource cụ thể' }], correctKey: 'C', rationale: 'Authorization phải nằm ở server và gắn với resource ownership, không phụ thuộc vào client presentation.' },
        practical: { title: 'Thiết kế ownership boundary', brief: 'Phân tích route update draft và chỉ ra kiểm tra actor, role, owner, resource state và expected forbidden outcomes.', skillKey: 'auth.authorization.ownership', rubricKey: 'AUTHORIZATION_RESOURCE_BOUNDARY_RUBRIC', rubricLabel: 'Ownership authorization', rubricDescription: 'Kiểm tra đúng actor/action/resource, chặn cross-owner và giữ server là authority.' },
        retrieval: { definitionKey: 'AUTHORIZATION_RESOURCE_BOUNDARY_DELAYED', prompt: 'Vì sao ẩn nút Edit không thay thế authorization?', expectedAnswer: 'Client có thể bị bypass bằng direct request, nên service phải tự kiểm tra actor, action và owner của resource.', skillKey: 'auth.authorization.ownership' },
      },
      {
        key: 'AUTH_SESSION_FAILURES',
        courseSlug: 'nexedu-fullstack-jwt',
        courseOutcome: 'Thiết kế login/refresh flow',
        title: 'Kiểm chứng session hết hạn và bị thu hồi',
        conceptKey: 'SESSION_RECOVERY',
        claimKey: 'goal_auth_session_boundaries.session_recovery',
        summary: 'Lập kế hoạch tái hiện expiry, revoked access, request đến trễ và return intent an toàn.',
        mentalModel: 'Session failure là tín hiệu cần recovery có chủ đích; client không được tự nâng quyền hoặc nuốt lỗi authorization.',
        examples: ['Giữ form draft khi re-auth rồi quay lại đúng route và context.', 'Chặn publish nếu eligibility bị revoke giữa preflight và publish.'],
        counterexamples: ['Retry request với token cũ vô hạn sau 401.', 'Redirect về item đầu tiên rồi ghi đè context khi target cũ không còn quyền.'],
        misconceptions: ['Mọi 401 đều có thể refresh âm thầm.', '404/403 có thể biến thành success để UI không báo lỗi.'],
        tradeoffs: ['Return intent giúp recovery liền mạch nhưng phải allowlist path nội bộ.', 'Fail-closed có thể tăng support case nhưng tránh cấp quyền giả.'],
        verificationCues: ['Test expiry, revoke và missing target riêng với expected status/recovery.', 'Kiểm tra session failure không làm mất input hoặc đổi active goal/resource.'],
        prerequisiteKeys: ['AUTHORIZATION_RESOURCE_BOUNDARY'],
        estimatedMinutes: 25,
        source: OWASP_AUTH,
        objective: { itemKey: 'AUTH_SESSION_FAILURES_CHECK', prompt: 'Khi access bị revoke giữa một workflow, client nên làm gì?', choices: [{ key: 'A', text: 'Dừng mutation, bảo toàn form input an toàn và chuyển hướng recovery/re-auth' }, { key: 'B', text: 'Âm thầm gửi lại request bằng refresh token vô hạn lần cho đến khi thành công' }, { key: 'C', text: 'Giả lập response thành công ở frontend để tránh gián đoạn trải nghiệm người dùng' }], correctKey: 'A', rationale: 'Recovery phải fail-closed và bảo toàn intent an toàn, không tạo giả thành công hoặc tự nâng quyền.' },
        practical: { title: 'Kiểm chứng session recovery', brief: 'Thiết kế matrix expiry/revoke/missing-target cho draft publish và ghi expected UI recovery.', skillKey: 'auth.session.recovery', rubricKey: 'AUTH_SESSION_FAILURES_RUBRIC', rubricLabel: 'Session recovery', rubricDescription: 'Nêu được precondition, expected status, bảo toàn input, return intent an toàn và stopping rule.' },
        retrieval: { definitionKey: 'AUTH_SESSION_FAILURES_DELAYED', prompt: 'Recovery sau revoked access cần tránh hai lỗi nào?', expectedAnswer: 'Không được cấp quyền hoặc báo success giả; cần giữ context an toàn và yêu cầu re-auth hoặc hướng dẫn rõ ràng.', skillKey: 'auth.session.recovery' },
      },
    ],
  },
  {
    key: 'GOAL_SQL_QUERY_REASONING',
    title: 'SQL query reasoning, indexes và transaction basics',
    description: 'Đọc query shape, đánh giá index bằng evidence và chọn transaction boundary có thể kiểm chứng.',
    goalId: 'FOUNDATION',
    source: POSTGRES_EXPLAIN,
    units: [
      {
        key: 'SQL_QUERY_SHAPE',
        courseSlug: 'nexedu-postgresql-querying',
        courseOutcome: 'Viết query join và aggregate',
        title: 'Đọc query shape trước khi tối ưu',
        conceptKey: 'SQL_QUERY_REASONING',
        claimKey: 'goal_sql_query_reasoning.query_shape',
        summary: 'Nhận diện filter, join, sort và cardinality trước khi kết luận query chậm hoặc cần index.',
        mentalModel: 'Query plan là evidence của cách database thực thi; nó cần được đọc cùng actual rows, timing và dữ liệu của môi trường.',
        examples: ['So sánh estimated rows với actual rows trong EXPLAIN ANALYZE.', 'Tìm sequential scan có thực sự đắt sau khi xét selectivity và số rows trả về.'],
        counterexamples: ['Thấy sequential scan rồi thêm index mà không đo lại query shape.', 'Dùng một plan cũ để kết luận production khi statistics và dữ liệu đã đổi.'],
        misconceptions: ['Index luôn nhanh hơn sequential scan.', 'Cost trong plan là milliseconds thực tế.'],
        tradeoffs: ['EXPLAIN ANALYZE cho evidence tốt hơn nhưng có thể thực thi query và gây side effect nếu dùng sai.', 'Plan chi tiết giúp debug nhưng cần kiểm soát dữ liệu nhạy cảm trong artifact.'],
        verificationCues: ['Ghi query, parameter shape, plan, actual rows, timing và database version.', 'Đo lại cùng query trước/sau thay đổi với cold/warm state được ghi rõ.'],
        prerequisiteKeys: [],
        estimatedMinutes: 20,
        source: POSTGRES_EXPLAIN,
        objective: { itemKey: 'SQL_QUERY_SHAPE_CHECK', prompt: 'Evidence nào nên xem trước khi quyết định thêm index?', choices: [{ key: 'A', text: 'Chỉ dựa vào sự xuất hiện của node Sequential Scan trong query plan' }, { key: 'B', text: 'Query shape, estimated/actual rows, selectivity và execution timing thực tế' }, { key: 'C', text: 'Kết quả benchmark tổng quát từ tài liệu kỹ thuật trên môi trường staging khác biệt' }], correctKey: 'B', rationale: 'Index decision cần gắn với query shape và evidence của planner, không phải heuristic đơn lẻ.' },
        practical: { title: 'Đọc query plan có căn cứ', brief: 'Viết phân tích EXPLAIN cho query có filter và sort, nêu observation khác hypothesis.', skillKey: 'sql.query.reasoning', rubricKey: 'SQL_QUERY_SHAPE_RUBRIC', rubricLabel: 'Query plan reasoning', rubricDescription: 'Tách query shape, plan evidence, actual rows/timing và giới hạn của kết luận.' },
        retrieval: { definitionKey: 'SQL_QUERY_SHAPE_DELAYED', prompt: 'Query plan giúp trả lời câu hỏi gì?', expectedAnswer: 'Nó cho thấy planner dự kiến hoặc thực hiện các node nào; cần đối chiếu actual rows và timing để đánh giá hypothesis.', skillKey: 'sql.query.reasoning' },
      },
      {
        key: 'SQL_INDEX_SELECTIVITY',
        courseSlug: 'nexedu-postgresql-querying',
        courseOutcome: 'Đọc kế hoạch truy vấn để tìm bottleneck',
        title: 'Index và selectivity',
        conceptKey: 'SQL_INDEXES',
        claimKey: 'goal_sql_query_reasoning.index_selectivity',
        summary: 'Giải thích khi index giảm work và khi index chỉ tăng write/storage cost mà không giúp query.',
        mentalModel: 'Index là trade-off giữa read work và chi phí duy trì; selectivity, ordering và predicate quyết định lợi ích thực tế.',
        examples: ['Index composite đặt cột equality trước range khi query shape lặp lại ổn định.', 'So sánh plan trước/sau khi statistics được cập nhật.'],
        counterexamples: ['Index cột boolean low-selectivity rồi kỳ vọng mọi query nhanh hơn.', 'Tạo nhiều index trùng nhau mà không kiểm tra write amplification.'],
        misconceptions: ['Mỗi WHERE column cần một index riêng.', 'Index không bao giờ làm INSERT/UPDATE chậm hơn.'],
        tradeoffs: ['Index có thể giảm read latency nhưng tăng disk và write cost.', 'Composite index tối ưu một shape nhưng có thể không phục vụ shape khác.'],
        verificationCues: ['Báo selectivity và rows estimate trước khi đề xuất index.', 'Kiểm tra read plan và write workload sau thay đổi, không chỉ một query pass.'],
        prerequisiteKeys: ['SQL_QUERY_SHAPE'],
        estimatedMinutes: 25,
        source: POSTGRES_EXPLAIN,
        objective: { itemKey: 'SQL_INDEX_SELECTIVITY_CHECK', prompt: 'Vì sao selectivity quan trọng khi đánh giá index?', choices: [{ key: 'A', text: 'Nó ảnh hưởng trực tiếp tới tỷ lệ rows cần đọc và khả năng index giúp giảm I/O' }, { key: 'B', text: 'Nó đảm bảo query planner của database bắt buộc phải chọn index scan cho mọi query' }, { key: 'C', text: 'Nó giúp giảm dung lượng lưu trữ trên đĩa khi thực hiện thao tác INSERT' }], correctKey: 'A', rationale: 'Selectivity là một phần evidence về lượng work; planner vẫn có thể chọn plan khác khi sequential scan rẻ hơn.' },
        practical: { title: 'Cân bằng index read/write', brief: 'Đánh giá một đề xuất index bằng selectivity, query shape, write cost và kế hoạch đo sau rollout.', skillKey: 'sql.index.selectivity', rubricKey: 'SQL_INDEX_SELECTIVITY_RUBRIC', rubricLabel: 'Index trade-off', rubricDescription: 'Nêu được selectivity, plan evidence, read benefit và write/storage cost cùng cách kiểm tra.' },
        retrieval: { definitionKey: 'SQL_INDEX_SELECTIVITY_DELAYED', prompt: 'Một index tốt cần được kiểm chứng bằng những gì?', expectedAnswer: 'Bằng query shape, selectivity, plan/actual rows và cả chi phí write/storage trong workload phù hợp.', skillKey: 'sql.index.selectivity' },
      },
      {
        key: 'SQL_TRANSACTION_BOUNDARY',
        courseSlug: 'nexedu-postgresql-querying',
        courseOutcome: 'Chọn transaction boundary và giải thích giới hạn atomicity liên service',
        title: 'Transaction boundary có thể kiểm chứng',
        conceptKey: 'SQL_TRANSACTIONS',
        claimKey: 'goal_sql_query_reasoning.transaction_boundary',
        summary: 'Xác định phần nào cần atomic và cách kiểm tra retry hoặc partial failure không phá invariant.',
        mentalModel: 'Transaction bảo vệ invariant trong một database boundary; nó không tự bao phủ side effect ngoài database hoặc service khác.',
        examples: ['Ghi order state và idempotency decision trong một transaction cùng owner database.', 'Phát event sau commit bằng outbox thay vì gọi network khi transaction đang mở.'],
        counterexamples: ['Giữ transaction mở trong lúc chờ HTTP tới service khác.', 'Ghi DB thành công rồi retry publish event mà không có dedupe/outbox policy.'],
        misconceptions: ['Transaction giải quyết distributed transaction.', 'Rollback database sẽ undo email hoặc API call đã gửi.'],
        tradeoffs: ['Boundary rộng bảo vệ nhiều invariant nhưng tăng lock duration.', 'Outbox thêm state cần vận hành nhưng tách commit khỏi network failure.'],
        verificationCues: ['Inject failure ở trước/sau commit và kiểm tra invariant cùng event behavior.', 'Ghi rõ owner database, atomic writes và side effect ngoài boundary.'],
        prerequisiteKeys: ['SQL_QUERY_SHAPE'],
        estimatedMinutes: 25,
        source: POSTGRES_EXPLAIN,
        objective: { itemKey: 'SQL_TRANSACTION_BOUNDARY_CHECK', prompt: 'Transaction trong một service không tự giải quyết điều gì?', choices: [{ key: 'A', text: 'Tính toàn vẹn (atomicity) của các câu lệnh ghi bên trong cùng một database engine' }, { key: 'B', text: 'Khả năng rollback các thay đổi dữ liệu nội bộ khi câu lệnh SQL gặp lỗi' }, { key: 'C', text: 'Side effect bên ngoài database (như gửi email, HTTP call hoặc gọi service khác)' }], correctKey: 'C', rationale: 'Transaction bảo vệ database boundary; external call cần outbox, retry hoặc contract riêng.' },
        practical: { title: 'Chọn transaction boundary', brief: 'Phân tích workflow ghi database rồi gọi service khác, chỉ ra atomic writes, outbox và failure points.', skillKey: 'sql.transactions.boundary', rubricKey: 'SQL_TRANSACTION_BOUNDARY_RUBRIC', rubricLabel: 'Transaction boundary', rubricDescription: 'Tách invariant database, external side effect, commit point và failure/retry evidence.' },
        retrieval: { definitionKey: 'SQL_TRANSACTION_BOUNDARY_DELAYED', prompt: 'Vì sao không nên giữ database transaction khi chờ service khác?', expectedAnswer: 'Nó kéo dài lock và vẫn không rollback được external side effect; nên commit boundary rõ rồi dùng outbox hoặc retry policy.', skillKey: 'sql.transactions.boundary' },
      },
    ],
  },
  {
    key: 'GOAL_FRONTEND_ASYNC_RECOVERY',
    title: 'Frontend async state và recovery',
    description: 'Xử lý request race, cancellation, lỗi network và retry mà không làm mất input hoặc ghi response stale.',
    goalId: 'TECHNOLOGY_UPDATE',
    source: MDN_FETCH,
    units: [
      {
        key: 'ASYNC_STATE_MACHINE',
        courseSlug: 'nexedu-react-hooks',
        courseOutcome: 'Xử lý loading, error và empty state',
        title: 'Loading không phải là một boolean',
        conceptKey: 'ASYNC_STATE',
        claimKey: 'goal_frontend_async_recovery.async_state',
        summary: 'Mô hình hóa idle, loading, success, empty và error để UI luôn có trạng thái và hành động tiếp theo.',
        mentalModel: 'Một request có vòng đời; state hiển thị phải phân biệt chưa chạy, đang chạy, thành công, rỗng và thất bại.',
        examples: ['Hiển thị empty state có CTA khi API trả danh sách rỗng.', 'Giữ dữ liệu cũ và hiển thị retry khi refresh bị lỗi có thể phục hồi.'],
        counterexamples: ['Dùng isLoading=false để biểu diễn cả success, empty và error.', 'Ẩn lỗi network khiến người dùng tưởng mutation đã lưu.'],
        misconceptions: ['Có response là luôn có dữ liệu hiển thị.', 'Spinner biến mất nghĩa là mutation thành công.'],
        tradeoffs: ['State rõ ràng tăng code nhưng giảm false success.', 'Giữ stale data giúp continuity nhưng phải gắn nhãn và retry đúng context.'],
        verificationCues: ['Test từng state bằng expected role/status/error message và CTA.', 'Kiểm tra input còn nguyên sau lỗi và chỉ báo saved khi server xác nhận.'],
        prerequisiteKeys: [],
        estimatedMinutes: 20,
        source: MDN_FETCH,
        objective: { itemKey: 'ASYNC_STATE_MACHINE_CHECK', prompt: 'Vì sao idle, empty và error không nên gộp thành một state?', choices: [{ key: 'A', text: 'Chỉ nhằm mục đích kéo dài thời gian hiển thị animation loading trên giao diện' }, { key: 'B', text: 'Vì giao thức HTTP trong trình duyệt không phân biệt được mã trạng thái trả về' }, { key: 'C', text: 'Mỗi state đại diện cho ngữ cảnh vòng đời, nguyên nhân và hành động kế tiếp khác nhau' }], correctKey: 'C', rationale: 'UI cần diễn đạt đúng canonical state và recovery; gộp state dễ tạo false success hoặc dead end.' },
        practical: { title: 'Thiết kế async state machine', brief: 'Lập state/action matrix cho một trang Discovery hoặc editor khi load, empty, success và network error.', skillKey: 'frontend.async.state', rubricKey: 'ASYNC_STATE_MACHINE_RUBRIC', rubricLabel: 'State model', rubricDescription: 'Phân biệt state, expected UI, action tiếp theo và điều kiện server-confirmed success.' },
        retrieval: { definitionKey: 'ASYNC_STATE_MACHINE_DELAYED', prompt: 'Empty state khác error state ở action nào?', expectedAnswer: 'Empty state cho biết request thành công nhưng không có item và có thể dẫn tới khám phá; error state cho phép retry hoặc recovery.', skillKey: 'frontend.async.state' },
      },
      {
        key: 'ASYNC_REQUEST_RACE',
        courseSlug: 'nexedu-react-hooks',
        courseOutcome: 'Bảo vệ UI khỏi response async không còn thuộc context hiện hành',
        title: 'Request race và stale response',
        conceptKey: 'REQUEST_RACE',
        claimKey: 'goal_frontend_async_recovery.request_race',
        summary: 'Tái hiện hai request hoàn thành sai thứ tự và giữ kết quả thuộc context hiện hành.',
        mentalModel: 'Thứ tự hoàn thành network không bảo đảm thứ tự người dùng mong muốn; context key, abort và freshness check là correctness state.',
        examples: ['Search query mới không bị kết quả query cũ ghi đè.', 'Goal A response đến muộn không thay context đang hiển thị của Goal B.'],
        counterexamples: ['Mọi response đều setState mà không kiểm tra request identity.', 'Dùng item đầu tiên làm fallback khi target hiện tại bị missing.'],
        misconceptions: ['await tự đảm bảo thứ tự giữa nhiều request độc lập.', 'Abort một request luôn loại bỏ được mọi response đã về.'],
        tradeoffs: ['Abort giảm work nhưng vẫn cần guard response identity.', 'Giữ sequence number tăng logic nhưng phải reset đúng context.'],
        verificationCues: ['Resolve request B trước A và assert UI vẫn thuộc B.', 'Kiểm tra stale response không đổi URL, active goal hoặc selected item.'],
        prerequisiteKeys: ['ASYNC_STATE_MACHINE'],
        estimatedMinutes: 25,
        source: REACT_EFFECT,
        objective: { itemKey: 'ASYNC_REQUEST_RACE_CHECK', prompt: 'Cách nào bảo vệ UI khi response cũ về sau context mới?', choices: [{ key: 'A', text: 'Luôn ghi nhận và render dữ liệu của response nào vừa cập bến cuối cùng' }, { key: 'B', text: 'Kiểm tra request/context identity hoặc dùng AbortController trước khi cập nhật state' }, { key: 'C', text: 'Tự động fallback về phần tử đầu tiên trong danh sách khi target ID không khớp' }], correctKey: 'B', rationale: 'Freshness/context guard ngăn response stale làm sai canonical UI state.' },
        practical: { title: 'Kiểm chứng request race', brief: 'Thiết kế test với request A/B hoàn thành ngược thứ tự, gồm expected context và recovery khi target mất.', skillKey: 'frontend.async.race', rubricKey: 'ASYNC_REQUEST_RACE_RUBRIC', rubricLabel: 'Race safety', rubricDescription: 'Có request identity/context key, controlled resolution, expected UI và không fallback sai target.' },
        retrieval: { definitionKey: 'ASYNC_REQUEST_RACE_DELAYED', prompt: 'Vì sao response về sau không mặc nhiên là response đúng?', expectedAnswer: 'Vì network completion order khác user intent; response phải còn thuộc context/request hiện hành trước khi ghi UI state.', skillKey: 'frontend.async.race' },
      },
      {
        key: 'ASYNC_ERROR_RECOVERY',
        courseSlug: 'nexedu-react-hooks',
        courseOutcome: 'Xử lý loading, error và empty state',
        title: 'Retry mà không mất input',
        conceptKey: 'ERROR_RECOVERY',
        claimKey: 'goal_frontend_async_recovery.error_recovery',
        summary: 'Thiết kế retry có identity ổn định, giữ nội dung form và refresh canonical data sau mutation.',
        mentalModel: 'Recovery tốt làm rõ điều gì đã lưu, điều gì chưa lưu và người dùng có thể thử lại bằng hành động nào.',
        examples: ['Retry save draft với expectedUpdatedAt mới sau khi refresh conflict.', 'Response thất lạc không khiến user submit lại tạo duplicate effect.'],
        counterexamples: ['Clear form ngay khi request bắt đầu rồi không restore khi network fail.', 'Retry POST bằng identity mới sau timeout mà không biết server đã xử lý.'],
        misconceptions: ['Retry button luôn an toàn nếu browser chưa nhận response.', 'Optimistic UI tự chứng minh server đã commit.'],
        tradeoffs: ['Optimistic update nhanh nhưng cần rollback và canonical refresh.', 'Giữ input giảm mất mát nhưng phải báo rõ dirty/saved/conflict state.'],
        verificationCues: ['Inject timeout sau server commit và kiểm tra idempotent replay.', 'Kiểm tra retry/conflict vẫn giữ input và không báo success khi chưa có response hợp lệ.'],
        prerequisiteKeys: ['ASYNC_REQUEST_RACE'],
        estimatedMinutes: 25,
        source: MDN_FETCH,
        objective: { itemKey: 'ASYNC_ERROR_RECOVERY_CHECK', prompt: 'Khi retry mutation sau network timeout, điều gì cần giữ ổn định?', choices: [{ key: 'A', text: 'Logical mutation identity và form input chưa được server xác nhận đã lưu' }, { key: 'B', text: 'Tạo requestId mới hoàn toàn ở mỗi retry để server xử lý như giao dịch độc lập' }, { key: 'C', text: 'Chỉ duy trì trạng thái vô hiệu hóa (disabled) của nút bấm Submit trên form' }], correctKey: 'A', rationale: 'Identity ổn định và input được bảo toàn giúp retry/reconcile mà không tạo duplicate hoặc mất dữ liệu.' },
        practical: { title: 'Thiết kế recovery cho mutation', brief: 'Viết matrix timeout, conflict, retry và response loss cho editor, bao gồm input preservation và server confirmation.', skillKey: 'frontend.async.recovery', rubricKey: 'ASYNC_ERROR_RECOVERY_RUBRIC', rubricLabel: 'Recovery behavior', rubricDescription: 'Nêu được mutation identity, input preservation, conflict/retry action và success condition từ server.' },
        retrieval: { definitionKey: 'ASYNC_ERROR_RECOVERY_DELAYED', prompt: 'UI chỉ nên báo saved khi nào?', expectedAnswer: 'Sau khi server xác nhận mutation thành công và response còn thuộc đúng context; optimistic state phải được reconcile hoặc rollback khi lỗi.', skillKey: 'frontend.async.recovery' },
      },
    ],
  },
];

