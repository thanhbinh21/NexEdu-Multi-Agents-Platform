import type { RoadmapItem } from '../../../packages/types/src/roadmap.js';

export const GRAPHQL_ITEMS: RoadmapItem[] = [
  {
    id: 'graphql-schema-operations', title: 'GraphQL: Schema, Query và Mutation', aliases: ['GraphQL'], tags: ['graphql', 'api'],
    summary: 'Đọc SDL, chọn dữ liệu bằng query có variables và mô tả thay đổi dữ liệu bằng mutation có input rõ ràng.',
    content: {
      scope: 'Nền tảng GraphQL độc lập framework: kiểu dữ liệu, schema, query và mutation. Đây là phần nhập môn, không phải toàn bộ năng lực vận hành GraphQL production.',
      inScope: ['SDL, Object, Input và Non-Null/List', 'Query, fields, arguments, variables và fragments', 'Mutation và validation trước execution'],
      outOfScope: ['Federation và schema governance nhiều nhóm', 'Cài đặt một GraphQL server production hoàn chỉnh'],
      outcomes: [
        { id: 'graphql.schema', description: 'Đọc SDL và phân biệt kiểu input/output, nullable và danh sách.' },
        { id: 'graphql.query', description: 'Viết query có variables, chọn trường cần thiết và giải thích validation theo schema.' },
        { id: 'graphql.mutation', description: 'Thiết kế mutation input rõ ràng và phân biệt schema validation với business validation.' },
      ],
      coreIdeas: [
        { id: 'graphql.sdl', title: 'Schema là hợp đồng trường và kiểu dữ liệu', explanation: 'SDL mô tả các kiểu và trường client được phép yêu cầu; schema không phải bản sao trực tiếp của bảng database. Phân biệt Book với BookInput: kiểu input chỉ nhận dữ liệu đầu vào. Book! không được trả null; [Book!]! cho phép danh sách rỗng nhưng không cho phép danh sách hoặc phần tử null. Chỉ hứa Non-Null khi resolver có thể giữ hợp đồng đó.', sourceIds: ['graphql.schema'], outcomeIds: ['graphql.schema'] },
        { id: 'graphql.query-variables', title: 'Chọn trường và truyền variables', explanation: 'Client chọn các trường cần đọc trong query; server kiểm tên trường, kiểu và đối số theo schema trước khi thực thi. Variables tách giá trị runtime khỏi operation, tránh ghép chuỗi query từ input. Fragment giúp dùng lại tập trường nhưng không tự giảm chi phí truy vấn. Query hợp lệ về kiểu vẫn cần kiểm quyền và giới hạn tài nguyên.', sourceIds: ['graphql.queries'], outcomeIds: ['graphql.query'] },
        { id: 'graphql.mutation-input', title: 'Mutation mô tả thao tác thay đổi, không thay transaction', explanation: 'Đặt thao tác ghi ở mutation và dùng input object có ý nghĩa thay vì cho client sửa tùy ý mọi trường. Validation theo schema không kiểm được tồn kho, quyền sở hữu hoặc quy tắc nghiệp vụ. Những điều đó thuộc domain/service. Các root mutation fields được thực thi tuần tự; đây không phải cam kết transaction ACID chung cho toàn operation.', sourceIds: ['graphql.mutations'], outcomeIds: ['graphql.mutation'] },
      ],
      sourceIds: ['graphql.schema', 'graphql.queries', 'graphql.mutations'],
      learningReferences: [
        { sourceId: 'graphql.schema', supports: 'SDL, input types và kiểu nullable/list.', coreIdeaIds: ['graphql.sdl'] },
        { sourceId: 'graphql.queries', supports: 'Selection set, variables và fragments.', coreIdeaIds: ['graphql.query-variables'] },
        { sourceId: 'graphql.mutations', supports: 'Mutation input và trình tự root mutation fields.', coreIdeaIds: ['graphql.mutation-input'] },
      ],
      examples: [{ title: 'Đọc đúng hợp đồng danh sách sách', language: 'graphql', code: 'type Book { id: ID!, title: String! }\ntype Query { books(limit: Int!): [Book!]! }\nquery ReadBooks($limit: Int!) { books(limit: $limit) { id title } }', explanation: 'Variables {"limit": 5} là dữ liệu riêng với operation. Server vẫn phải chặn limit âm hoặc quá lớn trong logic nghiệp vụ; Int! chỉ bảo đảm một số nguyên không null.', expectedResult: 'Danh sách rỗng hợp lệ. Nếu resolver trả null cho title, lỗi Non-Null lan tới cha nullable gần nhất; với chuỗi [Book!]! tại root này, data thành null kèm errors.' }],
      reviewQuestions: [
        { id: 'graphql.schema.check', prompt: '[Book!]! có cho phép [] và [null] không?', answer: 'Cho phép []; không cho phép [null] hoặc null thay cả danh sách.', explanation: 'Dấu ! ở phần tử và ở danh sách là hai ràng buộc riêng.', coreIdeaIds: ['graphql.sdl'] },
        { id: 'graphql.query.check', prompt: 'Vì sao nên dùng variables thay vì ghép input vào chuỗi operation?', answer: 'Giữ operation tách khỏi giá trị runtime và để GraphQL kiểm kiểu biến theo khai báo.', explanation: 'Variables không thay thế kiểm quyền hay business validation.', coreIdeaIds: ['graphql.query-variables'] },
        { id: 'graphql.mutation.check', prompt: 'Hai mutation fields tuần tự có tự bảo đảm cùng transaction database không?', answer: 'Không. Transaction và rollback vẫn phải do domain/service triển khai.', explanation: 'Trình tự execution không đồng nghĩa atomicity của hệ lưu trữ.', coreIdeaIds: ['graphql.mutation-input'] },
      ],
    },
    provenance: { topic: 'GraphQL', derivation: 'BOOTSTRAP_PARAPHRASE', sourceIds: ['graphql.schema', 'graphql.queries', 'graphql.mutations'], accessedAt: '2026-10-18', sourceRevision: 'GraphQL official Learn pages; independently authored Vietnamese development content 2026-10-18', editorId: 'nexedu.roadmap-ecosystem-editor' },
  },
  {
    id: 'graphql-resolvers-dataloader', title: 'GraphQL: Resolver, lỗi từng trường và DataLoader', tags: ['graphql', 'backend', 'performance'],
    summary: 'Theo dõi execution qua resolver, xử lý null/error và giảm N+1 bằng batching có cache cô lập theo request.',
    content: {
      scope: 'Resolver execution và truy xuất dữ liệu cho một GraphQL API; minh họa JavaScript, không phụ thuộc framework server.',
      inScope: ['Resolver parent/args/context/info', 'Partial data, field errors và Non-Null propagation', 'N+1, batch ordering và request-scoped DataLoader'],
      outOfScope: ['Cache phân tán giữa nhiều request', 'Tối ưu query planner cho federation'],
      outcomes: [
        { id: 'graphql.resolve', description: 'Theo một query qua các field resolver và giữ authorization ở ranh giới truy cập dữ liệu.' },
        { id: 'graphql.errors', description: 'Giải thích partial data và cách lỗi Non-Null lan lên parent có thể null.' },
        { id: 'graphql.batch', description: 'Nhận diện N+1 và viết batch trả đúng thứ tự key, cô lập cache theo request.' },
      ],
      coreIdeas: [
        { id: 'graphql.resolver', title: 'Resolver lấy dữ liệu cho từng trường', explanation: 'Resolver nhận parent, args, context và info. Parent là kết quả của trường cha; args chứa đối số đã được kiểm theo schema; context mang actor và các dịch vụ của request. Trả object cho phép engine tiếp tục các trường con. Resolver không nên bỏ qua domain authorization chỉ vì request đã có token.', sourceIds: ['graphql.execution', 'graphql.authorization'], outcomeIds: ['graphql.resolve'] },
        { id: 'graphql.field-errors', title: 'Một lỗi không nhất thiết xóa toàn bộ data', explanation: 'Lỗi resolver có thể khiến một trường nullable thành null cùng thông tin errors, trong khi các trường khác vẫn trả dữ liệu. Nếu trường bị lỗi là Non-Null, null lan lên parent cho đến ranh giới nullable; có thể làm data của operation thành null. Client phải đọc cả data và errors thay vì chỉ nhìn HTTP status.', sourceIds: ['graphql.execution'], outcomeIds: ['graphql.errors'] },
        { id: 'graphql.dataloader', title: 'Batching giảm N+1, cache giữ trong request', explanation: 'Query danh sách N bài viết rồi gọi riêng tác giả cho từng bài dễ tạo N+1 lần đọc. DataLoader gom các key thành batch; batch function phải trả mảng cùng độ dài và thứ tự key, kể cả key không có kết quả. Tạo loader theo request/actor để tránh rò dữ liệu giữa người dùng. Sau mutation, clear/prime cache liên quan; loader không tự thay authorization hoặc transaction.', sourceIds: ['graphql.dataloader'], outcomeIds: ['graphql.batch'] },
      ],
      sourceIds: ['graphql.execution', 'graphql.authorization', 'graphql.dataloader'],
      learningReferences: [
        { sourceId: 'graphql.execution', supports: 'Field resolution và lan truyền lỗi nullable/non-null.', coreIdeaIds: ['graphql.resolver', 'graphql.field-errors'] },
        { sourceId: 'graphql.authorization', supports: 'Domain authorization dùng chung cho resolver.', coreIdeaIds: ['graphql.resolver'] },
        { sourceId: 'graphql.dataloader', supports: 'Batch ordering, per-request cache và cache invalidation.', coreIdeaIds: ['graphql.dataloader'] },
      ],
      examples: [{ title: 'Giữ thứ tự của key trong batch', language: 'javascript', code: 'const rows = await repository.findAuthorizedUsers(actor, ids);\nconst byId = new Map(rows.map(row => [row.id, row]));\nreturn ids.map(id => byId.get(id) ?? null);', explanation: 'Repository đã áp quyền của actor. Nếu backend trả rows theo thứ tự khác hoặc thiếu một ID, map lại theo ids để kết quả đúng từng key.', expectedResult: 'Keys [3, 1, 9], chỉ có rows 1 và 3 → trả [row3, row1, null].' }],
      reviewQuestions: [
        { id: 'graphql.resolver.check', prompt: 'Token hợp lệ có cho phép resolver đọc mọi object theo ID client gửi không?', answer: 'Không. Phải kiểm quyền của actor với object cụ thể trong domain/data access.', explanation: 'Authentication và resource authorization là hai quyết định khác nhau.', coreIdeaIds: ['graphql.resolver'] },
        { id: 'graphql.errors.check', prompt: 'Một field Non-Null lỗi có thể ảnh hưởng parent như thế nào?', answer: 'Null lan lên đến parent nullable; nếu không có ranh giới đó, toàn data có thể null.', explanation: 'Non-Null là hợp đồng cần cân nhắc, không chỉ trang trí schema.', coreIdeaIds: ['graphql.field-errors'] },
        { id: 'graphql.batch.check', prompt: 'Có nên dùng một DataLoader global cho mọi người dùng không?', answer: 'Không dùng cache mặc định chung giữa các actor; tạo loader theo request để cô lập dữ liệu.', explanation: 'Batch vẫn phải áp permission và trả đúng thứ tự key.', coreIdeaIds: ['graphql.dataloader'] },
      ],
    },
    provenance: { topic: 'GraphQL', derivation: 'BOOTSTRAP_PARAPHRASE', sourceIds: ['graphql.execution', 'graphql.authorization', 'graphql.dataloader'], accessedAt: '2026-10-18', sourceRevision: 'GraphQL Learn execution/authorization and graphql/dataloader README reviewed 2026-10-18', editorId: 'nexedu.roadmap-ecosystem-editor' },
  },
  {
    id: 'graphql-subscriptions-security', title: 'GraphQL: Subscription và kiểm soát chi phí truy vấn', tags: ['graphql', 'security'],
    summary: 'Phân biệt event stream với query, kiểm quyền đọc dữ liệu và đặt giới hạn chi phí cho GraphQL API.',
    content: {
      scope: 'Nền tảng subscription và demand control; không cam kết triển khai realtime production hoặc giao thức transport cụ thể.',
      inScope: ['Subscription event stream và vòng đời kết nối', 'Authorization theo resource', 'Pagination, depth/breadth/complexity limits và rate limits'],
      outOfScope: ['Vận hành pub/sub cluster hoặc đảm bảo exactly-once delivery', 'Federation security và giao thức realtime vendor-specific'],
      outcomes: [
        { id: 'graphql.subscription', description: 'Giải thích subscription sinh chuỗi kết quả từ event source và cần quản lý vòng đời.' },
        { id: 'graphql.access', description: 'Áp quyền actor/resource ở domain khi đọc query, ghi mutation và phát dữ liệu subscription.' },
        { id: 'graphql.cost', description: 'Chọn các lớp giới hạn truy vấn dựa trên số lượng, độ sâu và chi phí field.' },
      ],
      coreIdeas: [
        { id: 'graphql.event-stream', title: 'Subscription là chuỗi kết quả, không phải query lặp', explanation: 'Query trả một kết quả; subscription nối event source với execution để tạo nhiều kết quả theo thời gian. Pub/sub và transport là phần triển khai riêng; GraphQL không bắt buộc chỉ dùng WebSocket. Cần hủy subscription khi client rời trang và xử lý reconnect, duplicate hoặc event bị lỡ theo contract của hệ thống.', sourceIds: ['graphql.subscriptions'], outcomeIds: ['graphql.subscription'] },
        { id: 'graphql.authorization', title: 'Giữ một chính sách quyền ở domain', explanation: 'Quyền truy cập phải theo actor và resource, không theo việc client biết tên field hoặc đã mở được kết nối. Đặt business authorization ở domain/service để query, mutation và subscription dùng chung. Dữ liệu event gửi ra vẫn phải theo phạm vi actor được đọc; đừng coi filter client truyền là bằng chứng được phép.', sourceIds: ['graphql.authorization'], outcomeIds: ['graphql.access'] },
        { id: 'graphql.demand-control', title: 'Kiểm soát chi phí bằng nhiều lớp', explanation: 'Một request có thể chọn nhiều alias, trường lồng sâu và collection lớn. Đặt pagination cùng max page size; cân nhắc depth, breadth/batch và complexity limit theo chi phí field. Rate limit số request đơn thuần không bảo đảm chi phí mỗi request thấp. Không coi tắt introspection là thay thế authorization hoặc cost control; theo dõi truy vấn bị từ chối để điều chỉnh giới hạn.', sourceIds: ['graphql.security'], outcomeIds: ['graphql.cost'] },
      ],
      sourceIds: ['graphql.subscriptions', 'graphql.authorization', 'graphql.security'],
      learningReferences: [
        { sourceId: 'graphql.subscriptions', supports: 'Event stream, transport và vòng đời subscription.', coreIdeaIds: ['graphql.event-stream'] },
        { sourceId: 'graphql.authorization', supports: 'Business authorization dùng chung thay vì rải rule khác nhau vào resolver.', coreIdeaIds: ['graphql.authorization'] },
        { sourceId: 'graphql.security', supports: 'Pagination và nhiều lớp demand control.', coreIdeaIds: ['graphql.demand-control'] },
      ],
      examples: [{ title: 'Một request vẫn có thể rất đắt', language: 'graphql', code: 'query {\n  projects(first: 100) {\n    members(first: 100) { activity(first: 100) { id } }\n  }\n}', explanation: 'Ba collection có thể tạo số lượng phần tử rất lớn dù chỉ có một HTTP request. Giới hạn từng page chưa đủ: cần budget tổng và đo chi phí resolver.', expectedResult: 'API từ chối operation vượt budget trước khi tạo truy vấn dữ liệu quá tốn kém; không chỉ dựa vào rate limit theo request.' }],
      reviewQuestions: [
        { id: 'graphql.subscription.check', prompt: 'GraphQL subscription có tự bảo đảm nhận đủ event đúng một lần không?', answer: 'Không. Delivery/reconnect/replay thuộc contract của pub/sub và ứng dụng.', explanation: 'Event stream không tự tạo bảo đảm exactly-once.', coreIdeaIds: ['graphql.event-stream'] },
        { id: 'graphql.access.check', prompt: 'Client tự truyền projectId có đủ để được nhận event của project đó không?', answer: 'Không. Domain phải kiểm quyền actor đối với project và dữ liệu sự kiện.', explanation: 'Biết ID hoặc kết nối thành công không chứng minh ownership.', coreIdeaIds: ['graphql.authorization'] },
        { id: 'graphql.cost.check', prompt: 'Tại sao rate limit 10 request/phút vẫn chưa chặn query rất đắt?', answer: 'Mỗi request vẫn có thể lồng nhiều collection, alias và field tốn chi phí.', explanation: 'Kết hợp pagination, giới hạn hình dạng/complexity và request budget.', coreIdeaIds: ['graphql.demand-control'] },
      ],
    },
    provenance: { topic: 'GraphQL', derivation: 'BOOTSTRAP_PARAPHRASE', sourceIds: ['graphql.subscriptions', 'graphql.authorization', 'graphql.security'], accessedAt: '2026-10-18', sourceRevision: 'GraphQL official subscription, authorization and security guidance reviewed 2026-10-18', editorId: 'nexedu.roadmap-ecosystem-editor' },
  },
];
