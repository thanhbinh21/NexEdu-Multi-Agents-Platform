import type { Wave1ItemEnrichment } from './wave1-merge.js';

export const WAVE1_ENRICH_PART4: Wave1ItemEnrichment[] = [
  {
    itemId: 'redis-data-structures',
    extraExamples: [
      {
        title: 'Triển khai Cache-Aside có TTL Jitter và Sorted Set Leaderboard trong Node.js',
        explanation:
          'Kết hợp String JSON kèm TTL jitter để tránh Cache Stampede cùng Sorted Set O(log N) cho bảng xếp hạng thời gian thực.',
        language: 'typescript',
        code: `import type { RedisClientType } from 'redis';

export async function getCourseSummaryCached(
  redis: RedisClientType,
  courseId: string,
  fetchFromDb: () => Promise<{ id: string; title: string } | null>,
) {
  const key = \`course:summary:\${courseId}\`;
  const cached = await redis.get(key);
  if (cached) return JSON.parse(cached) as { id: string; title: string };

  const row = await fetchFromDb();
  const jitter = Math.floor(Math.random() * 60);
  if (!row) {
    // Cache giá trị rỗng ngắn hạn nhằm chặn Cache Penetration quét ID không tồn tại.
    await redis.set(key, JSON.stringify(null), { EX: 30 + jitter });
    return null;
  }
  await redis.set(key, JSON.stringify(row), { EX: 300 + jitter });
  return row;
}

export async function recordLearnerXp(redis: RedisClientType, learnerId: string, deltaXp: number) {
  return redis.zIncrBy('leaderboard:weekly', deltaXp, learnerId);
}`,
        expectedResult:
          'Dữ liệu khóa học giảm tải truy vấn DB lặp lại mà không bị hết hạn đồng loạt (stampede), đồng thời xếp hạng cập nhật tức thì ở O(log N).',
      },
    ],
    extraReviewQuestions: [
      {
        id: 'redis-data-structures.review.w1.01',
        prompt:
          'Tại 00:00 mỗi ngày, 50.000 key cache trang chủ cùng hết hạn **TTL = 3600s** vào đúng một giây, khiến hàng chục nghìn request dội thẳng vào PostgreSQL gây sập DB (**Cache Stampede / Thundering Herd**). Biện pháp phòng ngừa đơn giản và hiệu quả nhất là gì?',
        answer:
          'Thêm **TTL Jitter** (ví dụ `3600 + random(0..300)`) để phân tán thời điểm hết hạn, kết hợp **Singleflight / Distributed Lock** chỉ cho 1 request tái tạo cache cho key nóng.',
        explanation: 'Giảm áp lực tái tạo đồng loạt xuống còn 1 truy vấn nguồn cho mỗi khóa nóng.',
        options: [
          'Đặt `TTL = 1 giây` cho toàn bộ cache',
          'Thêm **TTL Jitter** (ví dụ `3600 + random(0..300)`) để phân tán thời điểm hết hạn, kết hợp **Singleflight / Distributed Lock** chỉ cho 1 request tái tạo cache cho key nóng.',
          'Xóa bỏ hoàn toàn cơ chế TTL và để RAM tự đầy',
          'Chuyển dữ liệu sang `KEYS *` để đọc nhanh hơn',
        ],
        correctOption: 1,
        coreIdeaIds: ['redis-data-structures.idea.cache-aside', 'redis.in-memory-speed'],
      },
      {
        id: 'redis-data-structures.review.w1.02',
        prompt:
          'Kẻ tấn công liên tục gửi API tìm kiếm với các `courseId` ngẫu nhiên không tồn tại (`not-found-999912`), khiến ứng dụng miss cache mọi lần và đánh thẳng vào database (**Cache Penetration**). Giải pháp trực tiếp nhất là gì?',
        answer:
          'Lưu **Null-value caching với TTL ngắn** (ví dụ 30–60 giây) hoặc đặt **Bloom Filter** kiểm tra nhanh sự tồn tại của ID hợp lệ trước khi chạm vào database.',
        explanation: 'Tránh việc cùng một ID rỗng lặp lại hàng nghìn lần truy vấn DB vô ích.',
        options: [
          'Tắt cache hoàn toàn khi có lỗi 404',
          'Lưu **Null-value caching với TTL ngắn** (ví dụ 30–60 giây) hoặc đặt **Bloom Filter** kiểm tra nhanh sự tồn tại của ID hợp lệ trước khi chạm vào database.',
          'Lưu vào Redis List không bao giờ xóa',
          'Dùng `FLUSHALL` định kỳ mỗi phút',
        ],
        correctOption: 1,
        coreIdeaIds: ['redis-data-structures.idea.cache-aside'],
      },
      {
        id: 'redis-data-structures.review.w1.03',
        prompt:
          'Vì sao chạy lệnh `KEYS user:*` trong Production Redis chứa 5 triệu keys lại gây đứng toàn bộ hệ thống trong vài trăm mili-giây đến vài giây?',
        answer:
          'Redis thực thi phần lớn command trên **Single-threaded event loop**; lệnh `KEYS` quét toàn bộ keyspace ở độ phức tạp O(N) làm block mọi client khác, cần thay bằng `SCAN` duyệt từng batch nhỏ.',
        explanation: 'Các lệnh O(N) trên tập dữ liệu lớn (`KEYS`, `HGETALL` hash khổng lồ, `SMEMBERS` set triệu phần tử) là nguyên nhân hàng đầu gây latency spike.',
        options: [
          'Vì `KEYS` tự động sao chép dữ liệu qua Postgres',
          'Redis thực thi phần lớn command trên **Single-threaded event loop**; lệnh `KEYS` quét toàn bộ keyspace ở độ phức tạp O(N) làm block mọi client khác, cần thay bằng `SCAN` duyệt từng batch nhỏ.',
          'Vì `KEYS` yêu cầu TLS 1.3 bắt buộc',
          'Vì Redis chỉ hỗ trợ tối đa 100 keys',
        ],
        correctOption: 1,
        coreIdeaIds: ['redis.in-memory-speed'],
      },
      {
        id: 'redis-data-structures.review.w1.04',
        prompt:
          'Hệ thống cần bảng xếp hạng **Top 100 học viên điểm XP cao nhất** cập nhật liên tục và tra cứu hạng của 1 học viên bất kỳ trong vài mili-giây. Cấu trúc dữ liệu Redis nào tối ưu nhất?',
        answer:
          '**Sorted Set (`ZSET`)** với lệnh `ZINCRBY`, `ZREVRANGE 0 99 WITHSCORES` và `ZREVRANK` — thao tác chèn/cập nhật/xếp hạng chạy ở **O(log N)** thay vì sort toàn bộ mảng mỗi lần đọc.',
        explanation: 'Skip list + hash table bên trong `ZSET` cho phép vừa lookup thành viên O(1), vừa lấy range theo score O(log N + M).',
        options: [
          'Lưu toàn bộ bảng xếp hạng thành một chuỗi JSON và `sort()` ở client',
          '**Sorted Set (`ZSET`)** với lệnh `ZINCRBY`, `ZREVRANGE 0 99 WITHSCORES` và `ZREVRANK` — thao tác chèn/cập nhật/xếp hạng chạy ở **O(log N)** thay vì sort toàn bộ mảng mỗi lần đọc.',
          'Dùng nhiều key `String` rời rạc rồi chạy `KEYS` tìm điểm cao nhất',
          'Dùng `Pub/Sub` để lưu trữ dữ liệu lâu dài',
        ],
        correctOption: 1,
        coreIdeaIds: ['redis.sorted-set-ranking'],
      },
      {
        id: 'redis-data-structures.review.w1.05',
        prompt:
          'Khi dùng cấu trúc **Hash (`HSET`)** lưu hồ sơ phiên hoặc cấu hình nhỏ thay cho tách 10 key `String` riêng lẻ (`user:1:name`, `user:1:role`,...), nhược điểm cần lưu ý với lệnh `EXPIRE` là gì?',
        answer:
          'Trước Redis 7.4 chỉ hỗ trợ `EXPIRE` trên toàn bộ key Hash chứ không hỗ trợ TTL cho từng field cũ; dù Redis 7.4+ có `HEXPIRE`, mọi field quá lớn trong 1 Hash vẫn tạo rủi ro **Big Key** gây nghẽn khi `HGETALL` hoặc xóa key.',
        explanation: 'Nên giới hạn kích thước Hash và chia bucket hoặc dùng `HSCAN` nếu số field tăng không kiểm soát.',
        coreIdeaIds: ['redis.in-memory-speed', 'redis-data-structures.idea.cache-aside'],
      },
      {
        id: 'redis-data-structures.review.w1.06',
        prompt:
          'So sánh chiến lược **RDB (Snapshot)** và **AOF (`appendfsync everysec`)** khi lưu bền vững dữ liệu trên Redis: đánh đổi RPO (mức mất dữ liệu tối đa) ra sao?',
        answer:
          '**RDB** chụp ảnh toàn RAM định kỳ nên khôi phục nhanh nhưng có thể mất vài phút đến hàng giờ dữ liệu giữa 2 lần snapshot; **AOF `everysec`** ghi nhật ký từng lệnh và flush mỗi giây nên chỉ mất tối đa ~1 giây giao dịch mới nhất nếu mất điện.',
        explanation: 'Nếu Redis thuần làm cache có thể rebuild từ DB, đôi khi tắt persistence hoặc dùng RDB nhẹ là đủ; nếu giữ session/rate-limit quan trọng nên bật AOF + RDB hybrid.',
        coreIdeaIds: ['redis.in-memory-speed'],
      },
      {
        id: 'redis-data-structures.review.w1.07',
        prompt:
          'Chính sách **Eviction (`maxmemory-policy`)**: tại sao trên node Redis làm Cache thuần túy nên cấu hình `allkeys-lru` hoặc `allkeys-lfu`, còn trên node lưu Session/Queue tuyệt đối tránh `allkeys-lru` mà chọn `noeviction` hoặc tách instance riêng?',
        answer:
          '`allkeys-lru` tự đẩy key ít dùng gần đây để nhường RAM cho cache mới; nếu đặt chung Queue/Lock/Session vào cùng instance đó, Redis có thể **xóa mất lock hoặc job quan trọng** khi chạm ngưỡng RAM.',
        explanation: 'Phân tách Cache instance (ephemeral, có thể evict) với State/Queue instance là nguyên tắc vận hành Redis chuẩn.',
        coreIdeaIds: ['redis-data-structures.idea.cache-aside'],
      },
      {
        id: 'redis-data-structures.review.w1.08',
        prompt:
          'Khi ứng dụng cập nhật hồ sơ user trong DB rồi ngay lập tức cập nhật/xóa cache Redis, thứ tự nào an toàn hơn trong đa số hệ thống đọc nhiều: **"Update DB -> Xóa Cache (Cache Invalidation)"** hay **"Update DB -> Ghi đè Cache đồng thời bởi 2 request"**?',
        answer:
          '**Update DB -> Xóa Cache** ít bị race condition ghi đè giá trị cũ hơn so với hai luồng cùng cập nhật cache lệch thứ tự, nhất là khi kết hợp TTL giới hạn sai lệch.',
        explanation: 'Nếu ghi đè cache song song từ 2 request A (cũ) và B (mới), luồng A ghi chậm hơn có thể ghi đè giá trị lỗi thời lên cache.',
        coreIdeaIds: ['redis-data-structures.idea.cache-aside'],
      },
      {
        id: 'redis-data-structures.review.w1.09',
        prompt:
          'Trong **Redis Stream vs Redis Pub/Sub**, tình huống nào bắt buộc chọn **Redis Streams (`XADD` / `XREADGROUP`)** thay cho `PUBLISH` / `SUBSCRIBE`?',
        answer:
          'Khi cần **lưu bền vững lịch sử thông điệp, Consumer Group chia tải và `XACK` xử lý lại khi consumer crash**, vì **Pub/Sub là Fire-and-Forget** — client ngắt kết nối là mất vĩnh viễn message.',
        explanation: 'Pub/Sub phù hợp thông báo tức thời không cần đảm bảo delivery; Streams phù hợp event pipeline nhỏ gọn có retry.',
        coreIdeaIds: ['redis.in-memory-speed'],
      },
      {
        id: 'redis-data-structures.review.w1.10',
        prompt:
          'Một key dạng **Sorted Set** lưu lịch sử sự kiện nặng tới 80MB (**Big Key**). Khi muốn xóa key này trong Production, vì sao nên dùng **`UNLINK`** thay vì **`DEL`**?',
        answer:
          '`DEL` giải phóng bộ nhớ đồng bộ ngay trên luồng chính làm treo mọi lệnh khác; **`UNLINK`** gỡ liên kết key khỏi từ điển O(1) ngay lập tức và giải phóng bộ nhớ ở luồng nền (**non-blocking async reclaim**).',
        explanation: 'Kết hợp thiết kế schema nhỏ gọn (paging, TTL ngắn) để hạn chế Big Key phát sinh ngay từ đầu.',
        coreIdeaIds: ['redis.in-memory-speed', 'redis.sorted-set-ranking'],
      },
    ],
    extraPractice: [
      {
        id: 'redis-data-structures.practice.w1',
        title: 'Thiết kế Caching & Sliding-Window Rate Limiter bằng Redis ZSET + Lua/MULTI',
        instructions:
          'Triển khai 2 module nhỏ dùng Redis: (1) Hàm `getWithStampedeGuard` áp dụng Cache-Aside + TTL jitter + short-lived negative cache; (2) Sliding Window Rate Limiter dùng Sorted Set (`ZREMRANGEBYSCORE`, `ZCARD`, `ZADD`, `EXPIRE`) bảo vệ endpoint `/api/login` tối đa 5 request/phút theo IP và chứng minh tránh `KEYS *` khi thống kê key.',
        sourceIds: ['src.official.redis', 'enrich.p4.redis.types', 'enrich.p4.redis.cache'],
      },
    ],
  },
  {
    itemId: 'software-security-fundamentals',
    extraExamples: [
      {
        title: 'Chặn BOLA (IDOR) bằng Ownership Scope & SQL Parameterized Query',
        explanation:
          'Không tin `userId` từ body/header client và luôn ràng buộc điều kiện sở hữu ngay trong truy vấn parameterized.',
        language: 'typescript',
        code: `interface DbClient {
  query<T>(sql: string, params: readonly unknown[]): Promise<{ rows: T[] }>;
}

export async function getInvoiceForLearner(
  db: DbClient,
  authenticatedLearnerId: string,
  invoiceId: string,
) {
  // Dùng placeholder $1, $2 (chặn SQL Injection) và ép điều kiện learner_id từ token (chặn IDOR/BOLA).
  const result = await db.query<{ id: string; amountCents: number }>(
    'SELECT id, amount_cents AS "amountCents" FROM invoices WHERE id = $1 AND learner_id = $2',
    [invoiceId, authenticatedLearnerId],
  );
  return result.rows[0] ?? null;
}`,
        expectedResult:
          'Kẻ tấn công thay `invoiceId` của người khác hoặc chèn `1 OR 1=1` đều bị từ chối hoặc trả về rỗng, không lộ dữ liệu ngoài phạm vi sở hữu.',
      },
    ],
    extraReviewQuestions: [
      {
        id: 'software-security-fundamentals.review.w1.01',
        prompt:
          'API `GET /api/orders/{orderId}` kiểm tra JWT đăng nhập hợp lệ nhưng quên đối chiếu `order.ownerId === req.user.id`. Người dùng A đổi `orderId` từ `101` sang `102` và đọc được hóa đơn của người dùng B. Đây là lỗ hổng nào trong **OWASP API Security Top 10**?',
        answer:
          '**Broken Object Level Authorization (BOLA / IDOR)** — lỗi xác thực **chỉ kiểm tra "bạn có đăng nhập không"** mà không kiểm tra **"bạn có quyền sở hữu tài nguyên cụ thể này không"** tại từng endpoint.',
        explanation: 'Phòng thủ hiệu quả nhất là luôn lọc theo `tenantId/ownerId` lấy từ session tin cậy ở tầng DB query hoặc policy guard.',
        options: [
          'Cross-Site Scripting (XSS)',
          '**Broken Object Level Authorization (BOLA / IDOR)** — lỗi xác thực **chỉ kiểm tra "bạn có đăng nhập không"** mà không kiểm tra **"bạn có quyền sở hữu tài nguyên cụ thể này không"** tại từng endpoint.',
          'Buffer Overflow',
          'DNS Spoofing',
        ],
        correctOption: 1,
        coreIdeaIds: ['sec.authz'],
      },
      {
        id: 'software-security-fundamentals.review.w1.02',
        prompt:
          'Một lập trình viên làm sạch chuỗi SQL bằng cách thay thế `\'` bằng `""` trên input thay vì dùng **Prepared Statement / Parameterized Query**. Vì sao cách lọc thủ công (blacklist filtering) vẫn dễ thất bại?',
        answer:
          'Kẻ tấn công có thể khai thác **kiểu số không có dấu nháy, lỗi encoding kép, comment SQL (`/**/`) hoặc ký tự escape đặc thù theo CSDL**; chỉ **Parameterized Query** mới tách rạch ròi mã lệnh SQL và dữ liệu người dùng ở trình phân tích cú pháp DB.',
        explanation: 'Data không bao giờ được diễn giải thành code khi truyền qua tham số bind.',
        options: [
          'Do blacklist làm tăng gấp 100 lần kích thước index B-Tree',
          'Kẻ tấn công có thể khai thác **kiểu số không có dấu nháy, lỗi encoding kép, comment SQL (`/**/`) hoặc ký tự escape đặc thù theo CSDL**; chỉ **Parameterized Query** mới tách rạch ròi mã lệnh SQL và dữ liệu người dùng ở trình phân tích cú pháp DB.',
          'Do SQL không hỗ trợ mệnh đề `WHERE` khi dùng blacklist',
          'Do Prepared Statement tự động mã hóa đĩa cứng',
        ],
        correctOption: 1,
        coreIdeaIds: ['sec.injection'],
      },
      {
        id: 'software-security-fundamentals.review.w1.03',
        prompt:
          'Một khóa API bên thứ ba bị commit nhầm vào lịch sử Git public 5 phút rồi xóa bằng commit thứ hai (`git rm .env`). Vì sao **chỉ xóa file ở commit mới là KHÔNG ĐỦ**?',
        answer:
          'Secret vẫn tồn tại nguyên vẹn trong **lịch sử commit cũ và các fork/cache Git**; bắt buộc phải **Revoke / Rotate (thu hồi và cấp khóa mới)** ngay lập tức bên nhà cung cấp rồi mới dọn lịch sử nếu cần.',
        explanation: 'Mọi secret từng lộ ra git public hoặc log đều phải coi là đã bị thỏa hiệp hoàn toàn.',
        options: [
          'Vì `git rm` chỉ chạy trên Windows chứ không chạy trên Linux',
          'Secret vẫn tồn tại nguyên vẹn trong **lịch sử commit cũ và các fork/cache Git**; bắt buộc phải **Revoke / Rotate (thu hồi và cấp khóa mới)** ngay lập tức bên nhà cung cấp rồi mới dọn lịch sử nếu cần.',
          'Vì Git tự gửi email khóa API cho toàn bộ contributor',
          'Không sao, chỉ cần chạy `git commit --amend` là không bao giờ ai thấy được dù đã push lên server ngoài',
        ],
        correctOption: 1,
        coreIdeaIds: ['sec.secrets'],
      },
      {
        id: 'software-security-fundamentals.review.w1.04',
        prompt:
          'Ứng dụng dùng DOM `element.innerHTML = commentFromUser` cho tính năng bình luận. Lớp phòng thủ nào kết hợp chặt chẽ nhất để triệt tiêu rủi ro **Stored XSS**?',
        answer:
          'Ưu tiên gán bằng **`textContent` / auto-escaping template** (React JSX mặc định) để trình duyệt coi là văn bản thuần; nếu bắt buộc render HTML giàu định dạng phải lọc bằng **DOMPurify cấu hình strict** kết hợp **CSP (`Content-Security-Policy`)** và cookie **`HttpOnly`**.',
        explanation: '`HttpOnly` không chặn được XSS thực thi nhưng ngăn script độc đọc trộm session cookie qua `document.cookie`.',
        options: [
          'Chỉ ẩn ô bình luận bằng CSS `display: none`',
          'Ưu tiên gán bằng **`textContent` / auto-escaping template** (React JSX mặc định) để trình duyệt coi là văn bản thuần; nếu bắt buộc render HTML giàu định dạng phải lọc bằng **DOMPurify cấu hình strict** kết hợp **CSP (`Content-Security-Policy`)** và cookie **`HttpOnly`**.',
          'Lưu bình luận bằng kiểu `TEXT` thay vì `VARCHAR`',
          'Chuyển API từ `POST` sang `GET`',
        ],
        correctOption: 1,
        coreIdeaIds: ['sec.injection', 'sec.threat'],
      },
      {
        id: 'software-security-fundamentals.review.w1.05',
        prompt:
          'Trong **Threat Modeling theo STRIDE**, hai câu hỏi trọng tâm khi vẽ **Data Flow Diagram (DFD)** vượt qua **Trust Boundary** (ví dụ từ Internet -> API Gateway -> Internal Billing Service) là gì?',
        answer:
          'Xác định xem dữ liệu/lệnh đi qua ranh giới tin cậy có được **xác thực nguồn gốc + cấp quyền (Spoofing/Elevation of Privilege)**, **bảo toàn toàn vẹn (Tampering)**, **ghi vết không chối bỏ (Repudiation)** và **giới hạn thông tin rò rỉ (Information Disclosure / DoS)** hay chưa.',
        explanation: 'Mọi đường cắt qua Trust Boundary đều phải có kiểm soát bảo mật rõ ràng, không ngầm định dữ liệu vào là sạch.',
        coreIdeaIds: ['sec.threat'],
      },
      {
        id: 'software-security-fundamentals.review.w1.06',
        prompt:
          'Vì sao mật khẩu người dùng lưu trong DB bắt buộc băm bằng **Argon2id / bcrypt** (kèm **Salt duy nhất per-user**) thay vì **SHA-256** nhanh gọn?',
        answer:
          '`SHA-256` được tối ưu cho tốc độ phần cứng (GPU/ASIC có thể thử hàng tỷ hash/giây) và nếu thiếu salt sẽ dễ bị tấn công bằng **Rainbow Table**; **Argon2id / bcrypt** là Password Hashing chậm có chủ đích (Memory-hard + Work Factor) chống brute-force offline khi DB lộ.',
        explanation: 'Không dùng thuật toán mã hóa đối xứng hay băm nhanh đa năng để lưu mật khẩu.',
        coreIdeaIds: ['sec.secrets', 'sec.authz'],
      },
      {
        id: 'software-security-fundamentals.review.w1.07',
        prompt:
          'Khi microservice gặp lỗi kết nối database hoặc lỗi hệ thống (`500 Internal Server Error`), tại sao **Global Error Disclosure Policy** cấm trả stack trace, tên bảng SQL hoặc URL internal (`redis://...`) ra HTTP response client?',
        answer:
          'Thông báo lỗi nội bộ rò rỉ **tên schema, phiên bản thư viện, đường dẫn file, host nội bộ hoặc chuỗi kết nối** giúp kẻ tấn công lập bản đồ hạ tầng (Information Disclosure); client chỉ nhận mã lỗi chuẩn và `traceId`, chi tiết giữ ở log server đã redact secret.',
        explanation: 'Bảo mật đồng bộ với UX tin cậy và nguyên tắc Defense in Depth.',
        coreIdeaIds: ['sec.threat', 'sec.secrets'],
      },
      {
        id: 'software-security-fundamentals.review.w1.08',
        prompt:
          'Rủi ro của việc cài đặt gói npm/PyPI không ghim phiên bản bằng **Lockfile (`pnpm-lock.yaml`, `package-lock.json`)** và bỏ qua kiểm tra lỗ hổng chuỗi cung ứng (`pnpm audit`, SBOM)?',
        answer:
          'Một bản cập nhật phụ thuộc gián tiếp (transitive dependency) bị cài mã độc (**Supply Chain Attack / Typosquatting / Dependency Confusion**) có thể tự động lọt vào build CI/CD mà không ai hay biết, đánh cắp biến môi trường ngay lúc `postinstall` hoặc runtime.',
        explanation: 'Cần lockfile bất biến (`--frozen-lockfile`), rà CVE định kỳ và hạn chế quyền token CI.',
        coreIdeaIds: ['sec.dependencies'],
      },
      {
        id: 'software-security-fundamentals.review.w1.09',
        prompt:
          'Chính sách **Least Privilege (Đặc quyền tối thiểu)** áp dụng cụ thể ra sao đối với tài khoản database của ứng dụng web và IAM role của microservice?',
        answer:
          'Tài khoản DB của service web chỉ được quyền `SELECT/INSERT/UPDATE/DELETE` trên các bảng nghiệp vụ mình sở hữu (không cấp `SUPERUSER` hoặc `DROP DATABASE`), còn IAM role chỉ được đọc đúng bucket S3 và prefix khóa cần thiết.',
        explanation: 'Khi một module bị thỏa hiệp (RCE hoặc SQLi), bán kính nổ (Blast Radius) bị khóa chặt tối đa.',
        coreIdeaIds: ['sec.authz', 'sec.threat'],
      },
      {
        id: 'software-security-fundamentals.review.w1.10',
        prompt:
          'Một chức năng tải ảnh từ URL do người dùng nhập (`POST /api/avatar/import?url=...`) bị khai thác khi kẻ tấn công nhập `http://169.254.169.254/latest/meta-data/`. Đây là lỗ hổng gì và cách phòng thủ?',
        answer:
          'Đây là **SSRF (Server-Side Request Forgery)** nhằm lạm dụng server gọi tới metadata cloud hoặc dịch vụ nội bộ; phòng thủ bằng **allowlist domain/protocol (`https` only), chặn dải IP private/link-local sau khi resolve DNS, tắt redirect tự động** và dùng IMDSv2.',
        explanation: 'Đừng bao giờ chỉ regex URL string vì có thể bị bypass qua DNS rebinding hoặc IP hex/octal.',
        coreIdeaIds: ['sec.threat', 'sec.authz'],
      },
    ],
    extraPractice: [
      {
        id: 'software-security-fundamentals.practice.w1',
        title: 'Security Code Audit & Threat Boundary Checklist cho REST API',
        instructions:
          'Kiểm tra một module CRUD mẫu gồm 3 endpoint (`GET /orders/:id`, `POST /comments`, `GET /admin/export`): (1) Lập bảng STRIDE cho các Trust Boundary; (2) Vá lỗ hổng BOLA bằng scoped query + policy guard; (3) Cấu hình redaction trong logger để không rò `authorization`/`token`/`dsn` và kiểm tra lockfile bằng `pnpm audit`.',
        sourceIds: [
          'src.learn.security-threat',
          'src.learn.security-authz',
          'src.learn.security-secrets',
        ],
      },
    ],
  },
  {
    itemId: 'spring-boot-foundations',
    extraSources: ['wave1.sb41.using', 'wave1.sb41.extconfig'],
    extraExamples: [
      {
        title: 'Typed Configuration với @ConfigurationProperties + Constructor Injection',
        explanation:
          'Dùng record bất biến kèm Bean Validation để fail-fast ngay khi thiếu hoặc sai cấu hình lúc khởi động thay vì đợi lỗi runtime.',
        language: 'java',
        code: `@ConfigurationProperties(prefix = "nexedu.catalog")
@Validated
public record CatalogProperties(
    @NotBlank String baseUrl,
    @Positive int cacheTtlSeconds
) {}

@Service
public class CatalogSyncService {
    private final CatalogProperties props;

    // Constructor injection đơn nhất không cần @Autowired rườm rà, dễ viết unit test thuần Java.
    public CatalogSyncService(CatalogProperties props) {
        this.props = props;
    }

    public int effectiveTtl() {
        return props.cacheTtlSeconds();
    }
}`,
        expectedResult:
          'Ứng dụng bind type-safe từ application.yml / env vars; nếu `NEXEDU_CATALOG_BASE_URL` trống, Spring Boot từ chối khởi động kèm thông báo validation rõ ràng.',
      },
    ],
    extraReviewQuestions: [
      {
        id: 'spring-boot-foundations.review.w1.01',
        prompt:
          'Vì sao cộng đồng Spring và Spring Boot hiện đại khuyến nghị **Constructor Injection** thay vì Field Injection (`@Autowired private Repo repo;`)?',
        answer:
          'Constructor Injection cho phép trường dependency là `final` (bất biến), ép khai báo đầy đủ phụ thuộc bắt buộc khi `new` trong **Unit Test không cần Spring context**, và phát hiện sớm vòng lặp phụ thuộc (**Circular Dependency**) lúc khởi động.',
        explanation: 'Giảm phụ thuộc ngầm vào reflection và giúp code tuân thủ Clean Dependency Inversion.',
        options: [
          'Constructor Injection làm Spring tắt toàn bộ IoC Container',
          'Constructor Injection cho phép trường dependency là `final` (bất biến), ép khai báo đầy đủ phụ thuộc bắt buộc khi `new` trong **Unit Test không cần Spring context**, và phát hiện sớm vòng lặp phụ thuộc (**Circular Dependency**) lúc khởi động.',
          'Field Injection không hoạt động trong `@Service`',
          'Constructor Injection tự động tạo bảng trong PostgreSQL',
        ],
        correctOption: 1,
        coreIdeaIds: ['sb.di'],
      },
      {
        id: 'spring-boot-foundations.review.w1.02',
        prompt:
          'So sánh `@Value("${app.timeout}")` rải rác trong nhiều Service với việc gom cấu hình vào **`@ConfigurationProperties(prefix = "app")` kèm `@Validated`**: lợi thế thực tế lớn nhất là gì?',
        answer:
          '`@ConfigurationProperties` bind **nhiều field phân cấp (nested/list/map) một cách Type-safe**, hỗ trợ IDE autocomplete và cho phép **validate đồng loạt lúc boot** (fail-fast) nếu thiếu tham số hoặc sai phạm vi.',
        explanation: 'Rất hiệu quả khi số lượng cấu hình dịch vụ tăng lên hàng chục key.',
        options: [
          '`@Value` không hỗ trợ đọc file `application.yml`',
          '`@ConfigurationProperties` bind **nhiều field phân cấp (nested/list/map) một cách Type-safe**, hỗ trợ IDE autocomplete và cho phép **validate đồng loạt lúc boot** (fail-fast) nếu thiếu tham số hoặc sai phạm vi.',
          '`@ConfigurationProperties` bỏ qua biến môi trường hệ điều hành',
          '`@Value` tự động ghi đè secret lên Git',
        ],
        correctOption: 1,
        coreIdeaIds: ['sb.config'],
      },
      {
        id: 'spring-boot-foundations.review.w1.03',
        prompt:
          'Trong **Externalized Configuration** của Spring Boot, nếu cùng lúc đặt `server.port=8080` trong `application.properties` đóng gói trong JAR và đặt biến môi trường `SERVER_PORT=9090` trên server chạy Docker, cổng thực tế sẽ là bao nhiêu?',
        answer:
          '**9090** — theo thứ tự ưu tiên (PropertySource precedence), **Biến môi trường (`ENV`) và Command-line args (`--server.port`) luôn ghi đè file cấu hình đóng gói trong JAR**.',
        explanation: 'Cho phép đóng gói một artifact JAR duy nhất triển khai qua dev/staging/prod bằng biến môi trường theo Twelve-Factor App.',
        options: [
          '8080 vì file trong JAR luôn ưu tiên cao nhất',
          '**9090** — theo thứ tự ưu tiên (PropertySource precedence), **Biến môi trường (`ENV`) và Command-line args (`--server.port`) luôn ghi đè file cấu hình đóng gói trong JAR**.',
          'Ứng dụng từ chối khởi động vì xung đột 2 giá trị',
          'Spring tự chọn ngẫu nhiên một trong hai cổng',
        ],
        correctOption: 1,
        coreIdeaIds: ['sb.config', 'sb.profiles'],
      },
      {
        id: 'spring-boot-foundations.review.w1.04',
        prompt:
          'Cơ chế **Spring Boot Auto-Configuration** hoạt động như thế nào để tự cấu hình DataSource hoặc Jackson mà vẫn nhường quyền khi developer tự định nghĩa bean riêng?',
        answer:
          'Auto-configuration dùng các annotation điều kiện như **`@ConditionalOnClass`**, **`@ConditionalOnProperty`** và **`@ConditionalOnMissingBean`**; hễ developer tự khai báo bean cùng loại, bean mặc định tự động nhường chỗ.',
        explanation: 'Nhờ `@ConditionalOnMissingBean`, cấu hình mặc định thông minh nhưng không khóa cứng lập trình viên.',
        options: [
          'Spring Boot xóa toàn bộ class người dùng viết nếu trùng tên',
          'Auto-configuration dùng các annotation điều kiện như **`@ConditionalOnClass`**, **`@ConditionalOnProperty`** và **`@ConditionalOnMissingBean`**; hễ developer tự khai báo bean cùng loại, bean mặc định tự động nhường chỗ.',
          'Nó chỉ chạy khi bật Maven plugin đặc biệt mỗi lần request tới',
          'Nó chạy bằng cách biên dịch lại JDK tại runtime',
        ],
        correctOption: 1,
        coreIdeaIds: ['sb.di'],
      },
      {
        id: 'spring-boot-foundations.review.w1.05',
        prompt:
          'Khác biệt hành vi giữa `@SpringBootApplication` mặc định (bean **Singleton**) và một bean được đánh dấu **`@Scope("prototype")`** là gì, và rủi ro khi inject bean `request/prototype` trực tiếp vào Singleton?',
        answer:
          'Bean Singleton chỉ tạo **1 instance cho mỗi ApplicationContext** (phải viết **stateless / thread-safe**); nếu inject thẳng bean ngắn hạn vào Singleton mà không có proxy/ObjectProvider, instance đó bị giữ cố định theo vòng đời Singleton.',
        explanation: 'Mọi `@Service`/`@Repository` mặc định không được lưu mutable request state trong thuộc tính của class.',
        coreIdeaIds: ['sb.di'],
      },
      {
        id: 'spring-boot-foundations.review.w1.06',
        prompt:
          'Trong **Spring Profiles (`local`, `test`, `prod`)**, thực hành nào nguy hiểm nếu để mật khẩu thật trong `application-prod.yml` rồi commit vào repository Git?',
        answer:
          'Commit thông tin nhạy cảm vào repo dù tách profile file riêng vẫn làm lộ secret cho mọi người có quyền đọc Git; `application-prod.yml` chỉ nên giữ **khung cấu hình non-secret hoặc placeholder `${DB_PASSWORD}`** đọc từ env/Vault lúc chạy.',
        explanation: 'Tách biệt Code/Config mặc định khỏi Runtime Secrets.',
        coreIdeaIds: ['sb.profiles', 'sb.config'],
      },
      {
        id: 'spring-boot-foundations.review.w1.07',
        prompt:
          'Khi dùng **`spring.config.import=optional:file:.env[.properties]`** hoặc **Profile Groups**, cấu hình sai lầm phổ biến nào khiến môi trường Prod vô tình kích hoạt seed dữ liệu mẫu dành cho Dev?',
        answer:
          'Bỏ quên `@Profile("!prod")` hoặc đặt `spring.profiles.active=local` cứng ngay trong `application.yml` gốc mà quên ghi đè khi deploy container.',
        explanation: 'Nên để cấu hình mặc định an toàn (safe-by-default) và bật tính năng dev chỉ khi kích hoạt rõ ràng profile `local`/`dev`.',
        coreIdeaIds: ['sb.profiles'],
      },
      {
        id: 'spring-boot-foundations.review.w1.08',
        prompt:
          'Nếu trong Spring Context có **2 implementation cùng implement interface `PaymentGateway`** (ví dụ `StripeGateway` và `VnPayGateway`), không cấu hình thêm gì mà inject `PaymentGateway` qua constructor sẽ gây lỗi gì và cách giải quyết chuẩn?',
        answer:
          'Spring ném **`NoUniqueBeanDefinitionException`** lúc khởi động; giải quyết bằng **`@Primary`** cho lựa chọn mặc định, **`@Qualifier("...")`** tại điểm inject hoặc tiêm **`Map<String, PaymentGateway>`** để chọn động theo chiến lược.',
        explanation: 'Inject theo Map/List là pattern Strategy cực kỳ gọn sạch trong Spring Boot.',
        coreIdeaIds: ['sb.di'],
      },
      {
        id: 'spring-boot-foundations.review.w1.09',
        prompt:
          'Một bean cần mở tài nguyên hoặc đăng ký kết nối sau khi inject xong và đóng gọn khi tắt ứng dụng. Cặp hook vòng đời tiêu chuẩn Jakarta/Spring nào được dùng phổ biến nhất?',
        answer:
          '**`@PostConstruct`** chạy sau khi dependency injection hoàn tất (hoặc `SmartInitializingSingleton` / `ApplicationRunner` sau khi context sẵn sàng) và **`@PreDestroy`** / `DisposableBean` giải phóng tài nguyên khi Graceful Shutdown.',
        explanation: 'Tránh gọi thao tác I/O nặng ngay bên trong Constructor của Bean.',
        coreIdeaIds: ['sb.di'],
      },
      {
        id: 'spring-boot-foundations.review.w1.10',
        prompt:
          'Làm sao kiểm tra nhanh **chính xác cấu hình nào đang active** và **nguồn PropertySource nào đã ghi đè giá trị** khi ứng dụng Spring Boot hành xử khác dự đoán giữa các môi trường?',
        answer:
          'Kiểm tra Active Profiles trong log startup (`The following 1 profile is active...`) hoặc bật tạm endpoint Actuator `/actuator/env` và `/actuator/configprops` (đã bảo vệ quyền admin và che giá trị nhạy cảm) để truy vết từng key.',
        explanation: 'Giúp loại bỏ đoán mò khi debug sai biến môi trường hay precedence YAML.',
        coreIdeaIds: ['sb.config', 'sb.profiles'],
      },
    ],
    extraPractice: [
      {
        id: 'spring-boot-foundations.practice.w1',
        title: 'Cấu trúc Config Type-Safe + Strategy DI + Fail-Fast Validation trong Spring Boot',
        instructions:
          'Tạo một module cấu hình Spring Boot gồm: (1) `@ConfigurationProperties(prefix = "app.storage")` dạng immutable `record` kèm Jakarta Validation (`@NotBlank`, `@Min`); (2) Hai bean triển khai interface `StorageProvider` (`local` dùng `@Profile("local")`, `s3` cho môi trường khác); (3) Viết unit test xác minh context fail khi thiếu `app.storage.bucket` và resolve đúng provider theo profile.',
        sourceIds: ['spring.boot.4_1_reference', 'wave1.sb41.using', 'wave1.sb41.extconfig'],
      },
    ],
  },
  {
    itemId: 'spring-boot-operations',
    extraCoreIdeas: [
      {
        id: 'spring-boot-operations.idea.graceful-metrics',
        title: 'Graceful Shutdown, Liveness/Readiness Probes & Micrometer Observability',
        explanation:
          'Phân tách `/actuator/health/liveness` (tiến trình sống) với `/actuator/health/readiness` (sẵn sàng nhận traffic từ Load Balancer), kích hoạt `server.shutdown=graceful` để hoàn tất request đang dở trước khi Pod tắt, và xuất metrics Micrometer/OpenTelemetry thay vì phơi bày actuator nhạy cảm ra Internet.',
        sourceIds: ['spring.boot.4_1.actuator', 'spring.boot.4_1.packaging'],
        outcomeIds: ['spring-boot-operations.outcome.actuator', 'spring-boot-operations.outcome.package-config'],
      },
    ],
    extraExamples: [
      {
        title: 'Cấu hình Actuator Probes, Graceful Shutdown và Bảo mật Management Port',
        explanation:
          'Đẩy endpoint quản trị nhạy cảm sang port nội bộ tách khỏi public port và bật graceful shutdown cho Kubernetes rolling update không rớt request.',
        language: 'yaml',
        code: `server:
  port: 8080
  shutdown: graceful

spring:
  lifecycle:
    timeout-per-shutdown-phase: 25s

management:
  server:
    port: 8081 # Chỉ mở trong VPC/cluster nội bộ, không map qua public Ingress
  endpoint:
    health:
      probes:
        enabled: true
      show-details: when_authorized
  endpoints:
    web:
      exposure:
        include: health,info,prometheus`,
        expectedResult:
          'Public Ingress chỉ vào port 8080; K8s đọc `/actuator/health/readiness` & Prometheus scrape port 8081, khi rollout Pod không ngắt ngang request đang chạy trong 25s.',
      },
    ],
    extraReviewQuestions: [
      {
        id: 'spring-boot-operations.review.w1.01',
        prompt:
          'Một đội đặt nhầm **trạng thái kết nối PostgreSQL / Redis vào Kubernetes Liveness Probe (`/actuator/health/liveness`)**. Khi DB chập chờn 8 giây, sự cố dây chuyền gì xảy ra?',
        answer:
          'Kubernetes hiểu nhầm rằng container ứng dụng bị treo và **liên tục restart toàn bộ Pod cùng lúc**, khiến hệ thống vừa khởi động nặng (JVM warm-up) vừa mất kết nối diện rộng thay vì chỉ rút khỏi Load Balancer qua **Readiness Probe**.',
        explanation: 'Liveness chỉ kiểm tra trạng thái sống nội bộ (tránh deadlock JVM); phụ thuộc ngoài thuộc Readiness.',
        options: [
          'PostgreSQL tự động nhân đôi dung lượng đĩa',
          'Kubernetes hiểu nhầm rằng container ứng dụng bị treo và **liên tục restart toàn bộ Pod cùng lúc**, khiến hệ thống vừa khởi động nặng (JVM warm-up) vừa mất kết nối diện rộng thay vì chỉ rút khỏi Load Balancer qua **Readiness Probe**.',
          'Prometheus tự tắt chế độ thu thập log',
          'JAR sẽ chuyển sang chạy chế độ UDP',
        ],
        correctOption: 1,
        coreIdeaIds: ['spring-boot-operations.idea.graceful-metrics', 'sbo.actuator'],
      },
      {
        id: 'spring-boot-operations.review.w1.02',
        prompt:
          'Vì sao `management.endpoints.web.exposure.include=*` trên cổng public `8080` mà không khóa quyền bị coi là lỗ hổng vận hành nghiêm trọng?',
        answer:
          'Nó phơi bày các endpoint nhạy cảm như `/actuator/env`, `/actuator/configprops`, `/actuator/beans`, `/actuator/heapdump` (có thể chứa **API key, biến môi trường hoặc thông tin kiến trúc** nếu không redaction và tách management port/auth).',
        explanation: 'Chỉ expose tối thiểu `health,info,prometheus` và luôn cô lập management port hoặc yêu cầu RBAC.',
        options: [
          'Vì Actuator làm giảm tốc độ biên dịch Maven xuống 10 lần',
          'Nó phơi bày các endpoint nhạy cảm như `/actuator/env`, `/actuator/configprops`, `/actuator/beans`, `/actuator/heapdump` (có thể chứa **API key, biến môi trường hoặc thông tin kiến trúc** nếu không redaction và tách management port/auth).',
          'Vì `include=*` tắt luôn kết nối JDBC',
          'Vì HTTP GET không chạy được với wildcard',
        ],
        correctOption: 1,
        coreIdeaIds: ['sbo.actuator'],
      },
      {
        id: 'spring-boot-operations.review.w1.03',
        prompt:
          'Khi build Docker image bằng **Layered JAR (`spring-boot-maven-plugin` / `build-image` Cloud Native Buildpacks)** thay vì COPY nguyên một file Fat JAR 90MB vào 1 layer duy nhất, lợi ích CI/CD lớn nhất là gì?',
        answer:
          'Các dependencies bên thứ ba (chiếm ~90% dung lượng) nằm ở layer riêng hiếm khi đổi và được **Docker cache tái sử dụng**, chỉ layer `application` vài trăm KB thay đổi sau mỗi commit giúp **push/pull image nhanh hơn rõ rệt**.',
        explanation: 'Cấu trúc layer chuẩn từ đáy lên đỉnh: dependencies -> spring-boot-loader -> snapshot-dependencies -> application.',
        options: [
          'Layered JAR xóa bỏ hoàn toàn cần thiết của JVM',
          'Các dependencies bên thứ ba (chiếm ~90% dung lượng) nằm ở layer riêng hiếm khi đổi và được **Docker cache tái sử dụng**, chỉ layer `application` vài trăm KB thay đổi sau mỗi commit giúp **push/pull image nhanh hơn rõ rệt**.',
          'Layered JAR tự động chuyển code Java sang Rust',
          'Layered JAR bỏ qua file `application.yml`',
        ],
        correctOption: 1,
        coreIdeaIds: ['sbo.package'],
      },
      {
        id: 'spring-boot-operations.review.w1.04',
        prompt:
          'Trong quá trình Rolling Deploy, khi Kubernetes gửi tín hiệu `SIGTERM` cho Spring Boot Pod đang xử lý giao dịch thanh toán mất 4 giây, cấu hình **`server.shutdown=graceful`** giúp ích như thế nào?',
        answer:
          'Web server **ngừng nhận kết nối/request mới** ngay lập tức và chờ tối đa `timeout-per-shutdown-phase` để các **in-flight requests đang chạy hoàn tất** sạch sẽ trước khi đóng Context & HikariCP pool.',
        explanation: 'Kết hợp `preStop` sleep vài giây nếu cần để Endpoints/Ingress đồng bộ gỡ IP Pod trước khi ngừng lắng nghe.',
        options: [
          'Cắt đứt ngay lập tức toàn bộ socket TCP đang mở để tắt nhanh',
          'Web server **ngừng nhận kết nối/request mới** ngay lập tức và chờ tối đa `timeout-per-shutdown-phase` để các **in-flight requests đang chạy hoàn tất** sạch sẽ trước khi đóng Context & HikariCP pool.',
          'Khởi động lại PostgreSQL container bên cạnh',
          'Tự động rollback phiên bản Git',
        ],
        correctOption: 1,
        coreIdeaIds: ['spring-boot-operations.idea.graceful-metrics'],
      },
      {
        id: 'spring-boot-operations.review.w1.05',
        prompt:
          'Làm sao theo dõi độ trễ p95/p99 và tỷ lệ lỗi HTTP của từng endpoint trong Spring Boot một cách chuẩn hóa mà không viết code đếm giờ thủ công ở từng Controller?',
        answer:
          'Sử dụng **Micrometer (`http.server.requests` timer với percentiles/histogram)** tích hợp sẵn trong Spring Boot Actuator và export sang Prometheus/Grafana hoặc OTLP.',
        explanation: 'Chú ý tránh gắn **high-cardinality tags** (như `userId` hoặc raw URL chứa ID chưa template hóa) vào metric label để khỏi nổ RAM Time-Series DB.',
        coreIdeaIds: ['spring-boot-operations.idea.graceful-metrics', 'sbo.actuator'],
      },
      {
        id: 'spring-boot-operations.review.w1.06',
        prompt:
          'Vì sao trong container Docker/Kubernetes (với giới hạn `memory: 1Gi`), không nên đặt `-Xmx` gần bằng 100% RAM container (`-Xmx980m`)?',
        answer:
          'Ngoài Heap (`-Xmx`), JVM còn tiêu tốn **Metaspace, Thread Stacks, Direct Memory (Netty/NIO), Code Cache và Native GC memory**; đặt `-Xmx` sát trần khiến Linux kernel kích hoạt **OOMKill (Exit 137)** đột ngột. Nên dùng `-XX:MaxRAMPercentage=70.0`–`75.0`.',
        explanation: 'Để lại 25–30% headroom cho non-heap và OS overhead giúp container ổn định dưới tải cao.',
        coreIdeaIds: ['sbo.package', 'spring-boot-operations.idea.graceful-metrics'],
      },
      {
        id: 'spring-boot-operations.review.w1.07',
        prompt:
          'Lệnh **Spring Boot `Class Data Sharing (CDS) / AOT`** mang lại lợi ích gì cho thời gian khởi động (`startup time`) của microservice Java trên Kubernetes?',
        answer:
          'CDS lưu cache siêu dữ liệu class đã phân tích vào archive dùng chung và Spring AOT tiền xử lý bean wiring lúc build, giúp **giảm mạnh thời gian cold-start** khi autoscaling Pod mới.',
        explanation: 'Giúp thu hẹp khoảng cách thời gian khởi động của JVM microservice trong môi trường đàn hồi.',
        coreIdeaIds: ['sbo.package'],
      },
      {
        id: 'spring-boot-operations.review.w1.08',
        prompt:
          'Trong Production **Structured JSON Logging** (ví dụ Logback JSON + Micrometer Tracing), 3 trường bắt buộc nên có trên mỗi dòng log là gì để ghép truy vết xuyên suốt giữa Gateway -> Catalog -> Payment?',
        answer:
          '**`traceId`** (mã truy vết toàn request xuyên service), **`spanId`**, **`level`/`service`/`timestamp`** (ISO-8601 UTC) và ngữ cảnh nghiệp vụ đã loại bỏ thông tin nhạy cảm.',
        explanation: 'Cho phép lọc toàn bộ chuỗi xử lý của 1 giao dịch lỗi chỉ bằng 1 lần tìm `traceId`.',
        coreIdeaIds: ['spring-boot-operations.idea.graceful-metrics'],
      },
      {
        id: 'spring-boot-operations.review.w1.09',
        prompt:
          'Nếu bật `HikariCP` pool size quá lớn (ví dụ 200 connection/Pod x 10 Pods = 2000 connections) đánh vào PostgreSQL có 8 CPU core, điều gì sẽ xảy ra với thông lượng hệ thống?',
        answer:
          'Hiệu năng **tụt giảm nghiêm trọng (Context Switching & Lock Contention)** trong Postgres và nguy cơ **vượt `max_connections`** làm sập service mới; công thức khởi điểm thực tế thường quanh `(CPU cores * 2) + số kênh đĩa hiệu dụng` chia đều trên các replicas hoặc dùng PgBouncer.',
        explanation: 'Connection pool nhỏ vừa đủ thường nhanh hơn rất nhiều so với pool khổng lồ.',
        coreIdeaIds: ['spring-boot-operations.idea.graceful-metrics', 'sbo.package'],
      },
      {
        id: 'spring-boot-operations.review.w1.10',
        prompt:
          'Khi tạo Docker image production chạy file JAR Spring Boot, vì sao luôn cần directive `USER nonroot` (UID không phải `0`) và base image tối giản (`distroless` hoặc `eclipse-temurin-jre-alpine/jammy`)?',
        answer:
          'Chạy bằng non-root giới hạn thiệt hại nếu ứng dụng dính lỗi **RCE** không cho ghi đè file hệ thống hay leo thang đặc quyền dễ dàng, còn **JRE slim** loại bỏ công cụ compile (`javac`, `curl`, shell thừa) thu hẹp diện tích tấn công.',
        explanation: 'Chuẩn container security cơ bản cho mọi workload Java Production.',
        coreIdeaIds: ['sbo.package'],
      },
    ],
    extraPractice: [
      {
        id: 'spring-boot-operations.practice.w1',
        title: 'Đóng gói Layered Dockerfile + Probes + Graceful Shutdown cho Spring Boot Service',
        instructions:
          'Viết cặp tệp vận hành cho một microservice Spring Boot: (1) Multi-stage `Dockerfile` tách layer dependencies bằng `jarmode=layertools`, chạy `USER 1001` trên JRE minimal với `-XX:MaxRAMPercentage=75.0`; (2) Cấu hình `application-prod.yml` tách `management.server.port: 8081`, bật liveness/readiness probes, `server.shutdown: graceful`, và danh sách metrics cảnh báo cần theo dõi trên Grafana.',
        sourceIds: [
          'spring.boot.4_1.actuator',
          'spring.boot.4_1.packaging',
          'spring.boot.4_1_reference',
        ],
      },
    ],
  },
  {
    itemId: 'spring-boot-persistence',
    extraCoreIdeas: [
      {
        id: 'spring-boot-persistence.idea.migrations-locking',
        title: 'Schema Migration với Flyway/Liquibase, Lock & Transaction Boundaries',
        explanation:
          'Luôn dùng Flyway/Liquibase quản lý biến đổi lược đồ thay vì `ddl-auto=update` trong Production; đặt `@Transactional(readOnly = true)` ở truy vấn đọc, chọn `@Version` Optimistic Locking cho xung đột thấp hoặc Pessimistic Lock (`FOR UPDATE`) cho tồn kho/ví tiền và giữ ranh giới giao dịch thật ngắn tránh giữ lock khi gọi HTTP ngoài.',
        sourceIds: [
          'spring.data.jpa.transactions.4_1_1',
          'postgresql.18.isolation',
          'enrich.spring.data',
        ],
        outcomeIds: ['spring-boot-persistence.outcome.repository', 'spring-boot-persistence.outcome.transaction'],
      },
    ],
    extraExamples: [
      {
        title: 'Tối ưu Query Fetch Join + Optimistic Locking @Version & Chống Gọi API trong @Transactional',
        explanation:
          'Chỉ mở transaction quanh thao tác DB cốt lõi (không giữ connection pool lúc gọi HTTP ngoài) và dùng `@Version` phát hiện ghi đè đồng thời.',
        language: 'java',
        code: `@Entity
public class WalletAccount {
    @Id
    private String id;
    private long balanceCents;

    @Version
    private long version;
}

@Service
public class CheckoutFacade {
    private final PaymentHttpClient paymentClient;
    private final OrderTxWriter orderTxWriter;

    public CheckoutFacade(PaymentHttpClient paymentClient, OrderTxWriter orderTxWriter) {
        this.paymentClient = paymentClient;
        this.orderTxWriter = orderTxWriter;
    }

    public String confirmPayment(String orderId) {
        // 1) Gọi HTTP ngoài BÊN NGOÀI transaction để không giữ DB connection pool.
        var gatewayReceipt = paymentClient.capture(orderId);
        // 2) Mới mở transaction ngắn cập nhật DB.
        return orderTxWriter.markPaid(orderId, gatewayReceipt.txRef());
    }
}`,
        expectedResult:
          'HikariCP không bao giờ bị cạn kiệt khi cổng thanh toán chậm, đồng thời `@Version` ngăn cập nhật sai lệch khi có hai request ghi đồng thời.',
      },
    ],
    extraReviewQuestions: [
      {
        id: 'spring-boot-persistence.review.w1.01',
        prompt:
          'Vì sao tuyệt đối không đặt **`spring.jpa.hibernate.ddl-auto=update`** trên database Production mà phải dùng **Flyway hoặc Liquibase**?',
        answer:
          '`ddl-auto=update` tự sửa đổi schema không có review, **không hỗ trợ đổi tên cột/migrate dữ liệu an toàn, dễ lock bảng lớn lúc boot và không đồng bộ với rollback code**; Flyway quản lý từng file SQL bất biến theo checksum & phiên bản.',
        explanation: 'Trên Production chỉ nên giữ `ddl-auto=validate` (hoặc `none`) để xác minh schema khớp Entity.',
        options: [
          'Vì `ddl-auto=update` chỉ chạy được với MySQL cũ',
          '`ddl-auto=update` tự sửa đổi schema không có review, **không hỗ trợ đổi tên cột/migrate dữ liệu an toàn, dễ lock bảng lớn lúc boot và không đồng bộ với rollback code**; Flyway quản lý từng file SQL bất biến theo checksum & phiên bản.',
          'Vì Flyway miễn phí còn `ddl-auto` phải mua license',
          'Vì `ddl-auto=update` tự động xóa dữ liệu người dùng mỗi đêm',
        ],
        correctOption: 1,
        coreIdeaIds: ['spring-boot-persistence.idea.migrations-locking', 'sbp.repository'],
      },
      {
        id: 'spring-boot-persistence.review.w1.02',
        prompt:
          'Một method `@Transactional` gọi cổng thanh toán HTTP mất trung bình 2 giây ở giữa hàm rồi mới ghi DB 10ms. Rủi ro lớn nhất về **hạ tầng DB** khi có 500 request đồng thời là gì?',
        answer:
          'Spring giữ **DB connection trong HikariCP suốt toàn bộ 2 giây gọi HTTP**, làm **cạn kiệt Connection Pool** trong tích tắc và kéo sập toàn bộ các endpoint khác đang cần DB.',
        explanation: 'Luôn tách thao tác I/O mạng bên ngoài ra khỏi phạm vi `@Transactional` và áp dụng Outbox pattern nếu cần nhất quán hai hệ thống.',
        options: [
          'Hibernate tự động chuyển sang HTTP/3',
          'Spring giữ **DB connection trong HikariCP suốt toàn bộ 2 giây gọi HTTP**, làm **cạn kiệt Connection Pool** trong tích tắc và kéo sập toàn bộ các endpoint khác đang cần DB.',
          'Spring rollback lại response của HTTP Client',
          'Database sẽ tự mở thêm 5000 connection vô hạn',
        ],
        correctOption: 1,
        coreIdeaIds: ['sbp.transaction', 'spring-boot-persistence.idea.migrations-locking'],
      },
      {
        id: 'spring-boot-persistence.review.w1.03',
        prompt:
          'Sự cố **"Self-invocation" với `@Transactional`** xảy ra khi nào khiến Transaction KHÔNG ĐƯỢC MỞ dù phương thức con có gắn `@Transactional`?',
        answer:
          'Khi method `public A()` (không `@Transactional`) trong cùng một class gọi thẳng `this.B()` (có `@Transactional`): lời gọi đi trực tiếp qua `this` chứ **không đi qua Spring AOP Proxy**, nên toàn bộ logic transaction/rollback bị bỏ qua âm thầm.',
        explanation: 'Khắc phục bằng cách tách `B()` sang bean Service riêng hoặc đặt `@Transactional` ở tầng Service ngoài.',
        options: [
          'Khi bật `spring.jpa.open-in-view=false`',
          'Khi method `public A()` (không `@Transactional`) trong cùng một class gọi thẳng `this.B()` (có `@Transactional`): lời gọi đi trực tiếp qua `this` chứ **không đi qua Spring AOP Proxy**, nên toàn bộ logic transaction/rollback bị bỏ qua âm thầm.',
          'Khi dùng PostgreSQL 18 thay vì PostgreSQL 16',
          'Khi class implement một interface',
        ],
        correctOption: 1,
        coreIdeaIds: ['sbp.transaction'],
      },
      {
        id: 'spring-boot-persistence.review.w1.04',
        prompt:
          'Theo mặc định của Spring `@Transactional`, điều gì xảy ra nếu trong transaction ném ra **Checked Exception** (như `IOException` hoặc custom exception kế thừa `Exception`)?',
        answer:
          'Spring mặc định **KHÔNG rollback** đối với Checked Exception (chỉ rollback tự động cho `RuntimeException` và `Error`); phải khai báo tường minh **`@Transactional(rollbackFor = Exception.class)`** hoặc wrap sang unchecked exception.',
        explanation: 'Lỗi kinh điển làm dữ liệu bị commit một nửa khi catch/throw checked exception.',
        options: [
          'Spring tự rollback mọi exception kể cả `Throwable`',
          'Spring mặc định **KHÔNG rollback** đối với Checked Exception (chỉ rollback tự động cho `RuntimeException` và `Error`); phải khai báo tường minh **`@Transactional(rollbackFor = Exception.class)`** hoặc wrap sang unchecked exception.',
          'Spring tự khởi động lại Transaction 3 lần',
          'Hibernate ném `NullPointerException` trước khi chạy SQL',
        ],
        correctOption: 1,
        coreIdeaIds: ['sbp.transaction'],
      },
      {
        id: 'spring-boot-persistence.review.w1.05',
        prompt:
          'Tại sao cài đặt mặc định `spring.jpa.open-in-view=true` (OSIV) thường bị khuyến nghị **TẮT (`false`)** trong dịch vụ hiệu năng cao?',
        answer:
          'OSIV giữ Hibernate Session và **DB connection mở suốt giai đoạn render View / serialize JSON trong Controller**, dễ che giấu N+1 query chạy ngầm lúc serialize và giữ connection pool quá lâu.',
        explanation: 'Đặt `open-in-view: false` ép mọi dữ liệu cần dùng phải được fetch chủ động thành DTO ngay trong tầng Service/Repository.',
        coreIdeaIds: ['sbp.repository', 'spring-boot-persistence.idea.migrations-locking'],
      },
      {
        id: 'spring-boot-persistence.review.w1.06',
        prompt:
          'Nếu kết hợp **`JOIN FETCH` một quan hệ `@OneToMany` đồng thời với `Pageable` (`LIMIT/OFFSET`)** trong Hibernate/JPA, cảnh báo `HHH90003004: firstResult/maxResults specified with collection fetch; applying in memory` có nghĩa là gì?',
        answer:
          'Hibernate phải **kéo toàn bộ bảng về RAM JVM rồi mới phân trang bằng bộ nhớ**, dễ gây hết RAM (`OutOfMemoryError`) khi bảng lớn! Phải tách 2 bước: phân trang ID ở query 1 -> load chi tiết theo `WHERE id IN (...)` ở query 2.',
        explanation: 'Phân trang trên SQL không thể dựa vào số dòng đã nhân bội bởi collection join.',
        coreIdeaIds: ['sbp.repository'],
      },
      {
        id: 'spring-boot-persistence.review.w1.07',
        prompt:
          'Sự khác nhau giữa **`@Transactional(readOnly = true)`** và `@Transactional` thường trên các tác vụ chỉ đọc danh sách?',
        answer:
          '`readOnly = true` báo Hibernate **tắt Dirty Checking** (không giữ snapshot đối chiếu lúc flush), giảm RAM/CPU và cho phép routing/JDBC hint đọc trên Read Replica an toàn hơn.',
        explanation: 'Dùng DTO / Interface Projection kết hợp `readOnly = true` giúp endpoint đọc đạt hiệu suất tối ưu.',
        coreIdeaIds: ['sbp.transaction', 'sbp.repository'],
      },
      {
        id: 'spring-boot-persistence.review.w1.08',
        prompt:
          'Trong PostgreSQL `READ COMMITTED` (mặc định), khi 2 giao dịch cùng đọc số dư `100` rồi cùng trừ `60` và ghi đè lại (`UPDATE wallet SET balance = ... WHERE id = ?`), hiện tượng **Lost Update / Overdraft** xảy ra ra sao và khắc phục thế nào?',
        answer:
          'Cả hai đọc `100` trước khi bên kia commit nên đều ghi `40` (mất hẳn một lần trừ `60`); khắc phục bằng **`UPDATE ... WHERE id = ? AND balance >= 60` atomic**, hoặc dùng **`@Version` Optimistic Locking** / **`SELECT ... FOR UPDATE`** (Pessimistic Lock) hoặc mức cô lập **`REPEATABLE READ` / `SERIALIZABLE`** kèm retry.',
        explanation: 'Không bao giờ đọc -> tính trong Java -> ghi đè số dư mà thiếu khóa hoặc điều kiện nguyên tử.',
        coreIdeaIds: ['sbp.transaction', 'spring-boot-persistence.idea.migrations-locking'],
      },
      {
        id: 'spring-boot-persistence.review.w1.09',
        prompt:
          'Khi cần vừa **cập nhật bảng `orders` trong Postgres** vừa **bắn sự kiện `OrderPaid` lên Kafka**, tại sao gọi thẳng `kafkaTemplate.send()` trong `@Transactional` vẫn có thể gây lệch trạng thái giữa DB và Kafka?',
        answer:
          'Kafka không nằm trong transaction của PostgreSQL: có thể **Kafka gửi thành công rồi DB rollback**, hoặc DB commit xong thì server sập trước khi Kafka gửi; giải pháp tin cậy là **Transactional Outbox Pattern** lưu event vào bảng `outbox` trong cùng transaction DB rồi relay bất đồng bộ.',
        explanation: 'Đảm bảo Atomicity giữa state mutation và domain event publishing.',
        coreIdeaIds: ['sbp.transaction', 'spring-boot-persistence.idea.migrations-locking'],
      },
      {
        id: 'spring-boot-persistence.review.w1.10',
        prompt:
          'Khi dùng Spring Data JPA trả về **Interface/Record Projection** cho danh sách tìm kiếm (chỉ cần `id, title, slug` trong khi Entity có 25 cột + quan hệ lồng), lợi thế rõ rệt nhất là gì?',
        answer:
          'Chỉ select đúng **3 cột cần thiết**, bỏ qua Hibernate entity lifecycle/proxy tracking và ngăn rò rỉ vô tình field nội bộ trong Entity.',
        explanation: 'Thuần SQL `SELECT id, title, slug` + gọn bộ nhớ JVM.',
        coreIdeaIds: ['sbp.repository'],
      },
    ],
    extraPractice: [
      {
        id: 'spring-boot-persistence.practice.w1',
        title: 'Thiết kế Flyway Migration, DTO Projection & Atomic Balance Update trong Spring Data JPA',
        instructions:
          'Xây dựng module persistence gồm: (1) File migration `V1__init_wallet_orders.sql` bật `version` column và index phù hợp; (2) Repository dùng DTO Record Projection + `@EntityGraph` / `@Query JOIN FETCH` để loại bỏ N+1 (có kiểm chứng query count = 1 hoặc 2); (3) Service trừ số dư theo nguyên tử `WHERE balance >= :amount` với `@Transactional(rollbackFor = Exception.class)` và test concurrency với 2 luồng đồng thời.',
        sourceIds: [
          'spring.data.jpa.transactions.4_1_1',
          'postgresql.18.isolation',
          'enrich.spring.data',
        ],
        outcomeIds: ['spring-boot-persistence.outcome.repository', 'spring-boot-persistence.outcome.transaction'],
      },
    ],
  },
  {
    itemId: 'spring-boot-security',
    extraCoreIdeas: [
      {
        id: 'spring-boot-security.idea.method-security-csrf',
        title: 'Method Security (@PreAuthorize), CSRF Semantics & BOLA Protection',
        explanation:
          'Phân biệt stateful session cookie (bắt buộc bật CSRF protection) với pure stateless Authorization Bearer header API (tắt CSRF có cơ sở), đồng thời áp dụng `@EnableMethodSecurity` (`@PreAuthorize` + SpEL bean ownership check) tại tầng Service để bảo vệ đa lớp kể cả khi Controller gọi chéo.',
        sourceIds: ['spring.boot.4_1.security', 'owasp.rest_security', 'enrich.spring.security'],
        outcomeIds: ['spring-boot-security.outcome.authentication', 'spring-boot-security.outcome.resource-authorization'],
      },
    ],
    extraExamples: [
      {
        title: 'SecurityFilterChain Fail-Closed + Method Security Ownership Check',
        explanation:
          'Áp dụng `anyRequest().authenticated()` mặc định và kiểm tra quyền sở hữu tài nguyên ngay tại tầng Service bằng `@PreAuthorize`.',
        language: 'java',
        code: `@Configuration
@EnableMethodSecurity
public class ApiSecurityConfig {
    @Bean
    SecurityFilterChain apiFilterChain(HttpSecurity http) throws Exception {
        return http
            .csrf(csrf -> csrf.disable()) // Chỉ tắt khi API thuần stateless Bearer token, KHÔNG dùng session cookie
            .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/actuator/health/**").permitAll()
                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                .anyRequest().authenticated()
            )
            .oauth2ResourceServer(oauth2 -> oauth2.jwt(Customizer.withDefaults()))
            .build();
    }
}

@Service
public class EnrollmentAccessService {
    @PreAuthorize("hasRole('ADMIN') or @ownershipGuard.isLearnerOwner(#enrollmentId, authentication.name)")
    public void cancelEnrollment(String enrollmentId) {
        // Chỉ chạy khi đã vượt qua cả URL policy lẫn kiểm tra quyền sở hữu đối tượng
    }
}`,
        expectedResult:
          'Endpoint mới quên cấu hình vẫn bị chặn mặc định (`authenticated()`), và không ai có thể hủy đăng ký của người khác qua IDOR.',
      },
    ],
    extraReviewQuestions: [
      {
        id: 'spring-boot-security.review.w1.01',
        prompt:
          'Khi cấu hình `authorizeHttpRequests` trong Spring Security, vì sao bắt buộc đặt rule cụ thể ở trên và kết thúc bằng **`.anyRequest().authenticated()`** (Fail-Closed) thay vì `.anyRequest().permitAll()`?',
        answer:
          'Nguyên tắc **Fail-Closed (Default Deny)**: nếu một lập trình viên tạo route mới và quên thêm cấu hình phân quyền, `.anyRequest().authenticated()` mặc định từ chối truy cập nặc danh thay vì vô tình public tính năng nội bộ.',
        explanation: 'Thứ tự rule được match từ trên xuống dưới theo nguyên tắc first-match-wins.',
        options: [
          'Vì Spring Security yêu cầu chuỗi có chữ `authenticated` để mở cổng HTTPS',
          'Nguyên tắc **Fail-Closed (Default Deny)**: nếu một lập trình viên tạo route mới và quên thêm cấu hình phân quyền, `.anyRequest().authenticated()` mặc định từ chối truy cập nặc danh thay vì vô tình public tính năng nội bộ.',
          'Vì `.permitAll()` làm hỏng Jackson JSON parser',
          'Vì JWT không giải mã được khi đặt `permitAll` ở cuối',
        ],
        correctOption: 1,
        coreIdeaIds: ['sbs.filter-chain'],
      },
      {
        id: 'spring-boot-security.review.w1.02',
        prompt:
          'Ứng dụng dùng **Cookie `HttpOnly` để duy trì phiên/token** gửi tự động trên mọi request cross-site, nhưng developer lại copy cấu hình `.csrf(csrf -> csrf.disable())` từ hướng dẫn JWT Bearer. Hệ quả bảo mật gì xảy ra?',
        answer:
          'Mở toang lỗ hổng **CSRF (Cross-Site Request Forgery)**: trang web độc hại có thể âm thầm gửi form/fetch thay đổi dữ liệu của nạn nhân kèm theo cookie phiên đang đăng nhập! Chỉ được tắt CSRF khi **không dùng cookie cho xác thực** (hoặc phải có CSRF token + `SameSite`).',
        explanation: 'Luôn khớp chính sách CSRF với cơ chế mang thông tin xác thực (Cookie vs Authorization Header).',
        options: [
          'Cookie tự động hết hạn sau 1 giây',
          'Mở toang lỗ hổng **CSRF (Cross-Site Request Forgery)**: trang web độc hại có thể âm thầm gửi form/fetch thay đổi dữ liệu của nạn nhân kèm theo cookie phiên đang đăng nhập! Chỉ được tắt CSRF khi **không dùng cookie cho xác thực** (hoặc phải có CSRF token + `SameSite`).',
          'CORS tự động chặn tất cả request cùng domain',
          'Trình duyệt không bao giờ gửi Cookie qua HTTPS',
        ],
        correctOption: 1,
        coreIdeaIds: ['spring-boot-security.idea.method-security-csrf', 'sbs.filter-chain'],
      },
      {
        id: 'spring-boot-security.review.w1.03',
        prompt:
          'Trong Spring Security (`OncePerRequestFilter`), lỗi kinh điển nào xảy ra nếu quên gọi **`SecurityContextHolder.clearContext()`** hoặc quên truyền tiếp `filterChain.doFilter(...)` hoặc đặt filter vào sai vị trí khiến authentication bị rò giữa các thread tái sử dụng trong Tomcat pool?',
        answer:
          '`SecurityContext` lưu mặc định trong **`ThreadLocal`**; nếu tự set Authentication thủ công (như custom JWT filter) mà không dọn sạch ở khối `finally` khi ném lỗi hoặc thoát request, thread được Tomcat tái sử dụng có thể **nhận nhầm danh tính của request trước đó**.',
        explanation: 'Kế thừa `OncePerRequestFilter` kết hợp `try { ... } finally { ... }` (hoặc dùng `oauth2ResourceServer` có sẵn của Spring Security) tránh rò danh tính giữa các thread.',
        options: [
          'Tomcat tự động tắt JVM sau 10 request',
          '`SecurityContext` lưu mặc định trong **`ThreadLocal`**; nếu tự set Authentication thủ công (như custom JWT filter) mà không dọn sạch ở khối `finally` khi ném lỗi hoặc thoát request, thread được Tomcat tái sử dụng có thể **nhận nhầm danh tính của request trước đó**.',
          'PasswordEncoder chuyển từ bcrypt sang MD5',
          'Spring tạo lại bảng `users` trong Postgres',
        ],
        correctOption: 1,
        coreIdeaIds: ['sbs.filter-chain'],
      },
      {
        id: 'spring-boot-security.review.w1.04',
        prompt:
          'Khác biệt thực dụng giữa `hasRole("ADMIN")` và `hasAuthority("ROLE_ADMIN")` / `hasAuthority("courses:publish")` trong Spring Security là gì?',
        answer:
          '`hasRole("ADMIN")` tự động nối thêm tiền tố **`ROLE_`** thành `ROLE_ADMIN` khi so sánh với `GrantedAuthority`, trong khi **`hasAuthority(...)` so sánh nguyên văn** chuỗi quyền chi tiết (granular scopes/permissions).',
        explanation: 'Nhầm lẫn tiền tố `ROLE_` là nguyên nhân phổ biến gây lỗi `403 Forbidden` oan dù user đã có role trong JWT claim.',
        options: [
          '`hasRole` dành cho GET, `hasAuthority` dành cho POST',
          '`hasRole("ADMIN")` tự động nối thêm tiền tố **`ROLE_`** thành `ROLE_ADMIN` khi so sánh với `GrantedAuthority`, trong khi **`hasAuthority(...)` so sánh nguyên văn** chuỗi quyền chi tiết (granular scopes/permissions).',
          '`hasAuthority` tự động bỏ qua kiểm tra token hết hạn',
          'Hai phương thức hoàn toàn vô nghĩa nếu không dùng XML config',
        ],
        correctOption: 1,
        coreIdeaIds: ['sbs.ownership', 'spring-boot-security.idea.method-security-csrf'],
      },
      {
        id: 'spring-boot-security.review.w1.05',
        prompt:
          'Tại sao bảo vệ quyền truy cập **chỉ ở URL pattern** (`requestMatchers("/api/courses/**").authenticated()`) vẫn không ngăn được người dùng thường gọi nhầm method nội bộ hoặc truy cập chéo dữ liệu người khác?',
        answer:
          'URL policy chỉ kiểm tra **cấp độ vai trò tổng quát trên đường dẫn**, không kiểm tra được **quyền sở hữu trên từng ID bản ghi (`ownerId`)** hay trường hợp service được gọi từ Kafka consumer / Scheduler; **`@PreAuthorize` (Method Security) + scoped DB query** tạo lớp bảo vệ sát nghiệp vụ hơn.',
        explanation: 'Defense in Depth: URL gateway/filter + Service Method Security + DB ownership predicate.',
        coreIdeaIds: ['sbs.ownership', 'spring-boot-security.idea.method-security-csrf'],
      },
      {
        id: 'spring-boot-security.review.w1.06',
        prompt:
          'Khi microservice Spring Boot nằm sau **API Gateway (như Kong) đã xác thực JWT và gắn header `X-User-Id`, `X-User-Roles`**, rủi ro chết người nếu service cho phép client kết nối **trực tiếp vào cổng container internal mà không xác thực gateway** là gì?',
        answer:
          'Kẻ tấn công có thể **giả mạo thẳng header `X-User-Id: admin`** (**Header Spoofing**) để mạo danh bất kỳ tài khoản nào! Phải cô lập mạng nội bộ (service không lộ ngoài Gateway) kết hợp mTLS / signed gateway HMAC hoặc verify JWT/internal token tại biên service.',
        explanation: 'Trust Boundary cực kỳ quan trọng trong kiến trúc microservices sau API Gateway.',
        coreIdeaIds: ['sbs.filter-chain', 'sbs.ownership'],
      },
      {
        id: 'spring-boot-security.review.w1.07',
        prompt:
          'Sự khác nhau về **HTTP Status Code** giữa **`AuthenticationEntryPoint` (401 Unauthorized)** và **`AccessDeniedHandler` (403 Forbidden)** trong Spring Security?',
        answer:
          '**401 (AuthenticationEntryPoint)** trả về khi request chưa xác thực danh tính hoặc token hết hạn/sai chữ ký; **403 (AccessDeniedHandler)** trả về khi đã biết rõ danh tính hợp lệ nhưng user đó **không đủ quyền** thực hiện hành động.',
        explanation: 'Giúp Frontend phân biệt lúc nào cần refresh token/đăng nhập lại (401) và lúc nào hiển thị màn hình không có quyền (403).',
        coreIdeaIds: ['sbs.filter-chain'],
      },
      {
        id: 'spring-boot-security.review.w1.08',
        prompt:
          'Lỗi cấu hình **CORS** nguy hiểm nào trong Spring Security cho phép mọi trang web độc hại gửi request kèm cookie/credential tới API?',
        answer:
          'Đặt `allowedOriginPatterns("*")` kết hợp với **`allowCredentials(true)`** (hoặc phản chiếu mù quáng mọi header `Origin` vào `Access-Control-Allow-Origin`) thay vì whitelist chính xác danh sách domain tin cậy.',
        explanation: 'CORS là chính sách của trình duyệt, luôn dùng allowlist domain cụ thể cho từng môi trường.',
        coreIdeaIds: ['sbs.filter-chain'],
      },
      {
        id: 'spring-boot-security.review.w1.09',
        prompt:
          'Khi ứng dụng Spring Boot đóng vai trò **OAuth2 Resource Server** verify JWT của nhà cung cấp định danh ngoài (Auth Service / Keycloak), tại sao cấu hình **`jwk-set-uri` (chữ ký bất đối xứng RS256/ES256)** an toàn hơn chia sẻ một chuỗi bí mật HS256 chung cho mọi microservice?',
        answer:
          'Chỉ riêng Auth Service giữ **Private Key** để ký phát hành token, còn các microservice chỉ cầm **Public Key (JWKS)** để verify và tự động xoay vòng key (`kid`), nên một service bị lộ cũng **không thể tự giả mạo token** cho toàn hệ thống.',
        explanation: 'Giảm phạm vi tin cậy mật mã trong hệ thống phân tán.',
        coreIdeaIds: ['sbs.filter-chain'],
      },
      {
        id: 'spring-boot-security.review.w1.10',
        prompt:
          'Làm sao viết Integration Test bằng **`MockMvc`** kiểm chứng chặt chẽ cả luồng chưa đăng nhập (401), đăng nhập sai vai trò/sai chủ sở hữu (403), lẫn chủ sở hữu hợp lệ (200)?',
        answer:
          'Dùng `@WebMvcTest` hoặc `@SpringBootTest` + `@AutoConfigureMockMvc` kết hợp **`SecurityMockMvcRequestPostProcessors.jwt()` / `@WithMockUser`**, khẳng định đủ cả negative cases (`401`, `403` cho non-owner) chứ không chỉ test happy path.',
        explanation: 'Mọi policy bảo mật chưa được test bằng negative cases đều rất dễ bị thoái lui khi refactor filter chain.',
        coreIdeaIds: ['sbs.ownership', 'spring-boot-security.idea.method-security-csrf'],
      },
    ],
    extraPractice: [
      {
        id: 'spring-boot-security.practice.w1',
        title: 'Triển khai SecurityFilterChain Fail-Closed + @PreAuthorize Ownership & MockMvc Test Matrix',
        instructions:
          'Xây dựng Security config + `@PreAuthorize` ownership guard cho resource `/api/submissions/{id}` và viết bộ 4 test MockMvc kiểm chứng: (1) Nặc danh -> `401`; (2) Student B đọc bài của Student A -> `403`; (3) Admin đọc bài của Student A -> `200`; (4) Student A sửa bài chính mình -> `200`.',
        sourceIds: ['spring.boot.4_1.security', 'owasp.rest_security', 'enrich.spring.security'],
      },
    ],
  },
  {
    itemId: 'spring-boot-testing',
    extraCoreIdeas: [
      {
        id: 'spring-boot-testing.idea.slices-testcontainers',
        title: 'Test Slices (@WebMvcTest, @DataJpaTest) & Testcontainers Thật thay cho H2 In-Memory',
        explanation:
          'Phân tầng rõ tốc độ và độ tin cậy: Pure JUnit 5 + Mockito cho domain logic không cần Spring Context; `@WebMvcTest` kiểm chứng HTTP validation/serialization/security filters; và `@DataJpaTest` / `@SpringBootTest` kết hợp **Testcontainers PostgreSQL** thay cho H2 vì H2 che khuất lỗi cú pháp dialect, lock và transaction của Postgres thật.',
        sourceIds: [
          'spring.boot.4_1.testing',
          'java.junit.6_1_3',
          'enrich.spring.testing',
        ],
        outcomeIds: ['spring-boot-testing.outcome.unit-context', 'spring-boot-testing.outcome.persistence'],
      },
    ],
    extraExamples: [
      {
        title: 'Integration Test Postgres Thật với @Testcontainers + @ServiceConnection',
        explanation:
          'Spring Boot @ServiceConnection tự động nối datasource của test tới container PostgreSQL thật mà không cần hardcoded port hay cấu hình DynamicPropertySource rườm rà.',
        language: 'java',
        code: `@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Testcontainers
class OrderRepositoryIT {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired
    private OrderRepository orderRepository;

    @Test
    void enforcesUniqueOrderReferenceAndFlywaySchema() {
        var saved = orderRepository.saveAndFlush(new OrderEntity("ORD-2026-01", 120000L));
        assertThat(saved.getId()).isNotNull();
    }
}`,
        expectedResult:
          'Flyway chạy migration thật trên PostgreSQL 16 thật, xác minh ràng buộc UNIQUE/Index/Dialect khớp hoàn toàn với Production.',
      },
    ],
    extraReviewQuestions: [
      {
        id: 'spring-boot-testing.review.w1.01',
        prompt:
          'Tại sao kiểm thử truy vấn JPA/Flyway bằng **H2 In-Memory Database** lại tạo ra cảm giác an toàn giả tạo (**False Confidence**) khi hệ thống Production chạy PostgreSQL?',
        answer:
          'H2 khác PostgreSQL về **cú pháp SQL nâng cao (`JSONB`, `ON CONFLICT`, CTE, Partial Index), hành vi transaction isolation/locking và kiểu dữ liệu**, khiến test xanh trên H2 nhưng migration hoặc query vẫn sập ngay khi lên Postgres thật; nên dùng **Testcontainers PostgreSQL**.',
        explanation: 'Chạy Docker Testcontainers kiểm tra cả migration lẫn query kế hoạch thật chỉ tốn vài giây khởi động container.',
        options: [
          'Vì H2 không hỗ trợ lệnh `SELECT`',
          'H2 khác PostgreSQL về **cú pháp SQL nâng cao (`JSONB`, `ON CONFLICT`, CTE, Partial Index), hành vi transaction isolation/locking và kiểu dữ liệu**, khiến test xanh trên H2 nhưng migration hoặc query vẫn sập ngay khi lên Postgres thật; nên dùng **Testcontainers PostgreSQL**.',
          'Vì H2 tự động ghi dữ liệu test vào Production RDS',
          'Vì JUnit không chạy được nếu có H2 trong classpath',
        ],
        correctOption: 1,
        coreIdeaIds: ['sbt.persistence', 'spring-boot-testing.idea.slices-testcontainers'],
      },
      {
        id: 'spring-boot-testing.review.w1.02',
        prompt:
          'Một dự án gắn **`@SpringBootTest` + `@MockBean` thay đổi cấu hình trên từng class test** cho 150 test unit nhỏ lẻ, khiến bộ test chạy mất 14 phút. Nguyên nhân kỹ thuật cốt lõi là gì?',
        answer:
          'Mỗi tổ hợp `@MockBean`/`@MockitoBean` hay `@TestPropertySource` khác nhau làm mất **Spring TestContext Cache**, buộc Spring phải **khởi động lại toàn bộ IoC Context + Hibernate + Flyway nhiều lần**; domain unit test nên chạy thuần **JUnit 5 + Mockito** không load Spring.',
        explanation: 'Giữ tối đa 1–2 cấu hình Context Integration dùng chung (`AbstractIntegrationTest`) và test HTTP/DB qua Slice hoặc Pure Unit.',
        options: [
          'Do Maven chỉ chạy trên 1 CPU core cho `@MockBean`',
          'Mỗi tổ hợp `@MockBean`/`@MockitoBean` hay `@TestPropertySource` khác nhau làm mất **Spring TestContext Cache**, buộc Spring phải **khởi động lại toàn bộ IoC Context + Hibernate + Flyway nhiều lần**; domain unit test nên chạy thuần **JUnit 5 + Mockito** không load Spring.',
          'Do `@SpringBootTest` tự gọi internet kiểm tra chứng chỉ',
          'Do JUnit 5 không hỗ trợ test song song với bất kỳ mock nào',
        ],
        correctOption: 1,
        coreIdeaIds: ['sbt.unit-context', 'spring-boot-testing.idea.slices-testcontainers'],
      },
      {
        id: 'spring-boot-testing.review.w1.03',
        prompt:
          'Trong `@WebMvcTest(CourseController.class)`, Spring chỉ load tầng Web MVC mà KHÔNG load `@Service`/`@Repository`. Nhóm kiểm chứng nào nên đặt tại `@WebMvcTest`?',
        answer:
          'Kiểm chứng **HTTP routing, request JSON binding, `@Valid` validation (400), mapping lỗi `ProblemDetail`, Security annotations và JSON response shape** với `@MockitoBean` cho tầng Service.',
        explanation: 'Tách biệt test hợp đồng HTTP (nhanh vài trăm ms) khỏi logic DB nặng.',
        options: [
          'Kiểm tra hiệu năng index B-Tree trên 1 triệu dòng Postgres',
          'Kiểm chứng **HTTP routing, request JSON binding, `@Valid` validation (400), mapping lỗi `ProblemDetail`, Security annotations và JSON response shape** với `@MockitoBean` cho tầng Service.',
          'Chạy Flyway migration và kiểm tra Docker layer',
          'Kiểm tra tốc độ garbage collector trong JVM prod',
        ],
        correctOption: 1,
        coreIdeaIds: ['spring-boot-testing.idea.slices-testcontainers', 'sbt.unit-context'],
      },
      {
        id: 'spring-boot-testing.review.w1.04',
        prompt:
          'Bẫy kinh điển khi dùng **`@DataJpaTest` + `@Transactional` mặc định (tự rollback sau mỗi test)** trong lúc test logic Lazy Loading hoặc Flush/Lock?',
        answer:
          'Mọi thao tác nằm trong 1 transaction và bị **rollback trước khi `flush`/`commit` thực sự** (nếu quên `entityManager.flush()` + `entityManager.clear()`), làm **che giấu lỗi LazyInitializationException ở ngoài transaction, thiếu constraint check hoặc dữ liệu lưu trong Hibernate first-level cache**.',
        explanation: 'Luôn gọi `flush()` và `clear()` trước bước Assert khi test JPA query trong `@DataJpaTest`.',
        options: [
          '`@DataJpaTest` tự động xóa toàn bộ file migration',
          'Mọi thao tác nằm trong 1 transaction và bị **rollback trước khi `flush`/`commit` thực sự** (nếu quên `entityManager.flush()` + `entityManager.clear()`), làm **che giấu lỗi LazyInitializationException ở ngoài transaction, thiếu constraint check hoặc dữ liệu lưu trong Hibernate first-level cache**.',
          '`@Transactional` trên test khiến Postgres chạy chậm 1000 lần',
          'Hiberante không bao giờ chạy `INSERT` nếu có `@DataJpaTest`',
        ],
        correctOption: 1,
        coreIdeaIds: ['sbt.persistence'],
      },
      {
        id: 'spring-boot-testing.review.w1.05',
        prompt:
          'Cần test một Service gọi API thanh toán bên thứ ba bằng `RestClient`/`WebClient`. Tại sao nên dùng **WireMock (hoặc MockWebServer)** trong Integration Test thay vì mock tay chính interface wrapper?',
        answer:
          'WireMock kiểm thử được **đúng HTTP client thật, TLS/header serialization, status 429/503, timeout và logic Retry/Circuit Breaker** qua socket HTTP local.',
        explanation: 'Mock interface HTTP client bỏ sót các lỗi serialization JSON, timeout config hay header thiếu.',
        coreIdeaIds: ['sbt.unit-context'],
      },
      {
        id: 'spring-boot-testing.review.w1.06',
        prompt:
          'Sự khác nhau giữa **Unit Test (JUnit 5 + AssertJ)** với **Architecture Test (ArchUnit)** trong một codebase Spring Boot nhiều tầng?',
        answer:
          'Unit test kiểm tra **hành vi đúng sai từng chức năng**, còn **ArchUnit** tự động kiểm tra **luật kiến trúc toàn dự án** trong CI (ví dụ Controller không được gọi trực tiếp Repository, không dùng field injection, không có vòng lặp dependency giữa package).',
        explanation: 'Ngăn kiến trúc bị phá vỡ dần theo thời gian khi nhiều lập trình viên cùng đóng góp.',
        coreIdeaIds: ['sbt.unit-context', 'spring-boot-testing.idea.slices-testcontainers'],
      },
      {
        id: 'spring-boot-testing.review.w1.07',
        prompt:
          'Khi dùng **`@SpringBootTest(webEnvironment = RANDOM_PORT)`** test End-to-End bằng `TestRestTemplate`/`WebTestClient` với DB Testcontainers (không rollback tự động như MockMvc), làm sao đảm bảo test trước không làm bẩn dữ liệu gây flaky cho test sau?',
        answer:
          'Tạo dữ liệu định danh duy nhất cho mỗi test case (UUID), hoặc **TRUNCATE / reset bảng sạch sẽ trong `@BeforeEach` / `@Sql`** để mọi test hoàn toàn **độc lập thứ tự chạy**.',
        explanation: 'Tránh chia sẻ cố định ID=1 hoặc phụ thuộc ngầm vào seed toàn cục dễ vỡ khi chạy song song.',
        coreIdeaIds: ['sbt.persistence'],
      },
      {
        id: 'spring-boot-testing.review.w1.08',
        prompt:
          'Tính năng **`@ServiceConnection`** giới thiệu từ Spring Boot 3.1+ đơn giản hóa điều gì khi viết test với Testcontainers (PostgreSQL, Redis, Kafka)?',
        answer:
          'Spring tự động phát hiện loại container từ `@Container` và **tiêm trực tiếp JDBC URL / username / password / Redis host-port vào connection factory** mà không cần viết tay `@DynamicPropertySource`.',
        explanation: 'Giảm boilerplate và tăng độ ổn định cấu hình integration test.',
        coreIdeaIds: ['spring-boot-testing.idea.slices-testcontainers'],
      },
      {
        id: 'spring-boot-testing.review.w1.09',
        prompt:
          'Trong JUnit 5, khi muốn test một hàm tính chiết khấu với **6 bộ đầu vào/đầu ra biên khác nhau** mà không copy-paste 6 test method giống hệt nhau, tính năng nào là chuẩn xác nhất?',
        answer:
          '**`@ParameterizedTest`** kết hợp `@CsvSource` hoặc `@MethodSource` — vừa gom logic test sạch sẽ vừa báo cáo rõ từng bộ test case nào pass/fail.',
        explanation: 'Tăng mật độ test biên (âm, 0, biên tối đa, null) với ít code lặp lại nhất.',
        coreIdeaIds: ['sbt.unit-context'],
      },
      {
        id: 'spring-boot-testing.review.w1.10',
        prompt:
          'Làm sao xác minh câu truy vấn trong Repository **không gây N+1 Query Problem** ngay trong suite test tự động chứ không chỉ nhìn log thủ công?',
        answer:
          'Dùng thư viện đếm query (như **Datasource-Proxy** hoặc **Hibernate `Statistics.getPrepareStatementCount()`**) assert chính xác số lần thực thi SQL `<= N_EXPECTED` sau khi gọi Service trong Testcontainers test.',
        explanation: 'Biến hiệu năng truy vấn thành một assertion tự động ngăn thoái lui về sau.',
        coreIdeaIds: ['sbt.persistence', 'spring-boot-testing.idea.slices-testcontainers'],
      },
    ],
    extraPractice: [
      {
        id: 'spring-boot-testing.practice.w1',
        title: 'Xây dựng Tháp Kiểm Thử 3 Tầng (Pure Unit + @WebMvcTest + Testcontainers Postgres) cho Service Spring Boot',
        instructions:
          'Viết 3 lớp test cho tính năng tạo đơn hàng: (1) Pure JUnit 5 (`@ParameterizedTest`) test logic giảm giá không boot Spring Context; (2) `@WebMvcTest` test HTTP 400 validation & RFC 9457 `ProblemDetail` response; (3) `@DataJpaTest` với `@ServiceConnection PostgreSQLContainer` verify Flyway migration, `entityManager.flush()/clear()` và số SQL query.',
        sourceIds: [
          'spring.boot.4_1.testing',
          'java.junit.6_1_3',
          'enrich.spring.testing',
        ],
        outcomeIds: ['spring-boot-testing.outcome.unit-context', 'spring-boot-testing.outcome.persistence'],
      },
    ],
  },
  {
    itemId: 'spring-boot-web',
    extraCoreIdeas: [
      {
        id: 'spring-boot-web.idea.problem-detail-contracts',
        title: 'API Contracts, @RestControllerAdvice & RFC 9457 ProblemDetail',
        explanation:
          'Chuẩn hóa mọi lỗi 4xx/5xx qua `@RestControllerAdvice` trả về cấu trúc nhất quán `ProblemDetail` (RFC 9457) kèm validation field errors có kiểm soát; tách rõ Request/Response DTO (Java `record`) khỏi `@Entity` JPA để chặn Mass Assignment và che giấu cấu trúc bảng nội bộ.',
        sourceIds: ['spring.boot.4_1.mvc', 'spring.framework.bean-validation', 'owasp.rest_security'],
        outcomeIds: ['spring-boot-web.outcome.mvc', 'spring-boot-web.outcome.validation-errors'],
      },
    ],
    extraExamples: [
      {
        title: 'DTO Record + Jakarta Validation + @RestControllerAdvice Chuẩn ProblemDetail',
        explanation:
          'Validate dữ liệu đầu vào tại ranh giới HTTP và chuyển đổi mọi lỗi thành cấu trúc RFC 9457 không rò stack trace nội bộ.',
        language: 'java',
        code: `public record CreateCourseRequest(
    @NotBlank @Size(min = 5, max = 120) String title,
    @Min(0) long priceCents
) {}

@RestControllerAdvice
public class GlobalApiExceptionHandler {
    @ExceptionHandler(MethodArgumentNotValidException.class)
    ProblemDetail handleValidation(MethodArgumentNotValidException ex) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(
            HttpStatus.BAD_REQUEST,
            "Dữ liệu đầu vào không hợp lệ."
        );
        pd.setTitle("Validation Failed");
        var fieldErrors = ex.getBindingResult().getFieldErrors().stream()
            .collect(Collectors.toMap(
                FieldError::getField,
                err -> Objects.requireNonNullElse(err.getDefaultMessage(), "invalid"),
                (a, b) -> a
            ));
        pd.setProperty("errors", fieldErrors);
        return pd;
    }
}`,
        expectedResult:
          'Mọi request thiếu title hoặc price âm đều trả về `400 Bad Request` dạng `application/problem+json` sạch sẽ, không lộ tên class Java hay Hibernate.',
      },
    ],
    extraReviewQuestions: [
      {
        id: 'spring-boot-web.review.w1.01',
        prompt:
          'Vì sao nhận trực tiếp **JPA `@Entity` làm tham số `@RequestBody` trong `@PostMapping` / `@PutMapping`** là anti-pattern bảo mật nghiêm trọng?',
        answer:
          'Nó mở ra lỗ hổng **Mass Assignment**: kẻ tấn công gửi thêm JSON `"role": "ADMIN"` hoặc `"balance": 999999` khiến Jackson bind thẳng vào thuộc tính Entity nếu không có DTO giới hạn trường được phép nhận; đồng thời **tạo coupling chặt** giữa DB schema và API contract.',
        explanation: 'Luôn dùng immutable Request DTO (Java `record`) tách riêng khỏi Entity.',
        options: [
          'Vì Jackson không thể đọc JSON vào class có `@Entity`',
          'Nó mở ra lỗ hổng **Mass Assignment**: kẻ tấn công gửi thêm JSON `"role": "ADMIN"` hoặc `"balance": 999999` khiến Jackson bind thẳng vào thuộc tính Entity nếu không có DTO giới hạn trường được phép nhận; đồng thời **tạo coupling chặt** giữa DB schema và API contract.',
          'Vì `@RequestBody` chỉ hỗ trợ kiểu XML',
          'Vì dùng Entity làm API chạy chậm hơn 50 lần',
        ],
        correctOption: 1,
        coreIdeaIds: ['sbw.mvc-flow', 'spring-boot-web.idea.problem-detail-contracts'],
      },
      {
        id: 'spring-boot-web.review.w1.02',
        prompt:
          'Developer gắn `@NotBlank` vào field `title` trong `CreateCourseRequest`, nhưng trên method Controller lại **quên gắn `@Valid` (hoặc `@Validated`)** trước `@RequestBody`. Chuyện gì xảy ra?',
        answer:
          'Spring MVC **KHÔNG kích hoạt Jakarta Bean Validation** lúc bind HTTP request! Dữ liệu rỗng lọt thẳng vào Service/Repository và chỉ phát nổ muộn bằng SQL constraint error hoặc `500` ở tầng DB.',
        explanation: 'Cần test `@WebMvcTest` khẳng định đầu vào sai trả về `400` thay vì `500`.',
        options: [
          'Spring tự động kiểm tra validation nhờ reflection ở mọi DTO',
          'Spring MVC **KHÔNG kích hoạt Jakarta Bean Validation** lúc bind HTTP request! Dữ liệu rỗng lọt thẳng vào Service/Repository và chỉ phát nổ muộn bằng SQL constraint error hoặc `500` ở tầng DB.',
          'Ứng dụng không biên dịch được nếu thiếu `@Valid`',
          'Database tự trả mã `400 Bad Request`',
        ],
        correctOption: 1,
        coreIdeaIds: ['sbw.validation'],
      },
      {
        id: 'spring-boot-web.review.w1.03',
        prompt:
          'Sử dụng **`@RestControllerAdvice` trả về `ProblemDetail` (RFC 9457)** mang lại giá trị gì so với việc viết khối `try-catch` lặp đi lặp lại trong từng `@RestController`?',
        answer:
          'Tập trung **chuyển đổi exception -> HTTP status & JSON format đồng nhất một chỗ**, giữ Controller mỏng sạch, đảm bảo không rò stack trace nội bộ ra phản hồi lỗi cho người dùng.',
        explanation: 'Spring Boot 3+/4+ hỗ trợ native `ProblemDetail` và `spring.mvc.problemdetails.enabled=true`.',
        options: [
          'Tự động thay thế toàn bộ database bằng bộ nhớ đệm',
          'Tập trung **chuyển đổi exception -> HTTP status & JSON format đồng nhất một chỗ**, giữ Controller mỏng sạch, đảm bảo không rò stack trace nội bộ ra phản hồi lỗi cho người dùng.',
          'Tắt hết toàn bộ kiểm tra security trong filter chain',
          'Biến tất cả lỗi 500 thành mã 200 OK',
        ],
        correctOption: 1,
        coreIdeaIds: ['spring-boot-web.idea.problem-detail-contracts', 'sbw.validation'],
      },
      {
        id: 'spring-boot-web.review.w1.04',
        prompt:
          'Một Nested Object bên trong Request DTO (ví dụ `OrderItemRequest item` nằm trong `CreateOrderRequest`) có các annotation `@Min(1)`. Nếu chỉ có `@Valid` ở tham số Controller mà field `item` trong `CreateOrderRequest` thiếu `@Valid`, điều gì xảy ra?',
        answer:
          'Validation **KHÔNG đệ quy xuống object lồng nhau**! Phải gắn thêm **`@Valid`** trực tiếp lên field/list nested (`@Valid List<OrderItemRequest> items`) để Bean Validation kiểm tra toàn bộ cây dữ liệu.',
        explanation: 'Cơ chế chuẩn của Jakarta Validation cascade validation.',
        options: [
          'Tự động kiểm tra toàn bộ nested object ở mọi độ sâu',
          'Validation **KHÔNG đệ quy xuống object lồng nhau**! Phải gắn thêm **`@Valid`** trực tiếp lên field/list nested (`@Valid List<OrderItemRequest> items`) để Bean Validation kiểm tra toàn bộ cây dữ liệu.',
          'Spring văng `StackOverflowError`',
          'Hibernate tự xóa bảng `order_items`',
        ],
        correctOption: 1,
        coreIdeaIds: ['sbw.validation'],
      },
      {
        id: 'spring-boot-web.review.w1.05',
        prompt:
          'Trong luồng xử lý của **`DispatcherServlet`** Spring MVC, thứ tự đi qua giữa **Servlet `Filter`**, **`HandlerInterceptor`**, **`@Controller`** và **`@RestControllerAdvice`** diễn ra như thế nào?',
        answer:
          'Request đi qua chuỗi **Servlet Filters** (bao gồm Spring Security `FilterChainProxy`) -> `DispatcherServlet` chọn Handler -> **`HandlerInterceptor.preHandle()`** -> bind tham số/validate -> **`@Controller`** -> nếu ném exception thì **`@RestControllerAdvice`** xử lý, ngược lại **`postHandle`/`afterCompletion`**.',
        explanation: 'Hiểu đúng thứ tự Filter vs Interceptor giúp đặt Logging/Tracing/Security/Tenant context vào đúng tầng.',
        coreIdeaIds: ['sbw.mvc-flow'],
      },
      {
        id: 'spring-boot-web.review.w1.06',
        prompt:
          'Tại sao không nên viết logic nghiệp vụ, gọi DB phức tạp hoặc điều phối nhiều repository trực tiếp bên trong `@RestController`?',
        answer:
          'Controller chỉ nên đóng vai trò **HTTP Adapter** (parse input, gọi `@Service` façade, map ResponseEntity); trộn nghiệp vụ vào Controller làm khó tái sử dụng cho Kafka/Batch job, khó unit test và phá ranh giới `@Transactional`.',
        explanation: 'Thin Controller, Rich Domain / Focused Application Service.',
        coreIdeaIds: ['sbw.mvc-flow'],
      },
      {
        id: 'spring-boot-web.review.w1.07',
        prompt:
          'Khi thiết kế endpoint trả về danh sách lớn (`GET /api/courses`), thực hành bắt buộc nào giúp chống DoS bộ nhớ và băng thông khi client truyền `?size=9999999`?',
        answer:
          'Áp dụng **Pagination** kết hợp giới hạn cứng **`max-page-size`** (ví dụ `spring.data.web.pageable.max-page-size: 100`) và **Cursor/Keyset pagination** cho danh sách sâu thay vì cho client tùy ý chọn kích thước trang không giới hạn.',
        explanation: 'Bảo vệ cả DB heap, JVM heap lẫn JSON serializer.',
        coreIdeaIds: ['spring-boot-web.idea.problem-detail-contracts', 'sbw.validation'],
      },
      {
        id: 'spring-boot-web.review.w1.08',
        prompt:
          'Với endpoint chuyển đổi dữ liệu hoặc tạo thanh toán (`POST /api/payments`), tại sao cần hỗ trợ header **`Idempotency-Key`** ở tầng Web/Service?',
        answer:
          'Nếu mạng chập chờn làm client/mobile **retry cùng một request POST nhiều lần**, server tra `Idempotency-Key` đã xử lý để trả lại kết quả cũ thay vì **trừ tiền hoặc tạo đơn hàng trùng lặp**.',
        explanation: 'Tiêu chuẩn thiết kế REST API tin cậy cho mọi tác vụ không tự nhiên idempotent.',
        coreIdeaIds: ['spring-boot-web.idea.problem-detail-contracts'],
      },
      {
        id: 'spring-boot-web.review.w1.09',
        prompt:
          'Trong Spring Boot 4+ / Spring MVC, khi dùng **`RestClient`** (đồng bộ) hoặc `WebClient` gọi sang dịch vụ khác, cấu hình bắt buộc nào thường bị bỏ quên dẫn đến treo toàn bộ thread pool nếu dịch vụ đích im lặng?',
        answer:
          'Quên đặt **Connect Timeout và Read Timeout** tường minh trên HTTP Client Factory (`SimpleClientHttpRequestFactory` / `JdkClientHttpRequestFactory` / `HttpClient`)! Mặc định vô hạn timeout làm treo thread chờ mãi mãi.',
        explanation: 'Mọi lời gọi mạng ra ngoài tiến trình đều phải có Timeout + Bounded Retry / Circuit Breaker.',
        coreIdeaIds: ['sbw.mvc-flow'],
      },
      {
        id: 'spring-boot-web.review.w1.10',
        prompt:
          'So sánh **`PUT`** và **`PATCH`** khi cập nhật tài nguyên REST: nếu client gửi `PUT /api/courses/1` chỉ với trường `{ "title": "New" }`, ý nghĩa chuẩn của `PUT` có thể gây rủi ro gì nếu xử lý như `PATCH`?',
        answer:
          'Theo đặc tả HTTP, **`PUT` thay thế toàn bộ representation** (các field thiếu bị reset về mặc định/null), còn **`PATCH` cập nhật một phần**; nhầm lẫn hai semantic dễ gây mất dữ liệu hoặc lỗi validate oan.',
        explanation: 'Thống nhất ngữ nghĩa REST và dùng DTO riêng biệt (`ReplaceCourseRequest` vs `PatchCourseRequest`).',
        coreIdeaIds: ['spring-boot-web.idea.problem-detail-contracts', 'sbw.mvc-flow'],
      },
    ],
    extraPractice: [
      {
        id: 'spring-boot-web.practice.w1',
        title: 'Chuẩn hóa REST Controller, Nested Validation & RFC 9457 Global Exception Handler',
        instructions:
          'Viết cặp endpoint `POST /api/orders` và `GET /api/orders/{id}` sử dụng: (1) Java `record` Request DTO có nested `@Valid` list item và Bean Validation; (2) `@RestControllerAdvice` xử lý `MethodArgumentNotValidException` (400), `EntityNotFoundException` (404), `AccessDeniedException` (403) và fallback `Exception` (500 che detail, log kèm traceId) theo định dạng `ProblemDetail`.',
        sourceIds: [
          'spring.boot.4_1.mvc',
          'spring.framework.bean-validation',
          'owasp.rest_security',
        ],
      },
    ],
  },
  {
    itemId: 'spring-data-jpa',
    extraCoreIdeas: [
      {
        id: 'spring-data-jpa.idea.projections-locking',
        title: 'Interface/Record Projections, Batch Writes & EntityGraph Governance',
        explanation:
          'Dùng Projection DTO cho các màn hình danh sách chỉ đọc để né hoàn toàn chi phí Dirty Checking; bật `hibernate.jdbc.batch_size` + `order_inserts`/`order_updates` cho tác vụ ghi hàng loạt (tránh `IDENTITY` id generator nếu cần batch insert); kiểm soát fetch plan bằng `@EntityGraph` hoặc query hai pha cho collection pagination.',
        sourceIds: ['src.official.spring-boot', 'enrich.spring.data'],
        outcomeIds: ['spring-jpa.outcome.transactions', 'spring-jpa.outcome.n-plus-one'],
      },
    ],
    extraExamples: [
      {
        title: 'Tránh N+1 & Bật Query Projection + @EntityGraph trong Spring Data JPA',
        explanation:
          'Dùng `@EntityGraph` cho chi tiết đơn và Record Projection cho danh sách phân trang để giữ số lượng câu SQL ổn định dù dữ liệu tăng.',
        language: 'java',
        code: `public record CourseListRow(UUID id, String slug, String title, String instructorName) {}

public interface CourseRepository extends JpaRepository<CourseEntity, UUID> {
    @EntityGraph(attributePaths = {"instructor", "tags"})
    Optional<CourseEntity> findDetailedBySlug(String slug);

    @Query("""
        SELECT new com.nexedu.catalog.CourseListRow(c.id, c.slug, c.title, i.displayName)
        FROM CourseEntity c JOIN c.instructor i
        WHERE c.published = true
    """)
    Page<CourseListRow> findPublishedCards(Pageable pageable);
}`,
        expectedResult:
          '`findPublishedCards` sinh đúng 1 câu SQL `SELECT` gọn nhẹ + 1 count query an toàn cho `Pageable`, không tải quan hệ thừa và không phát sinh N+1.',
      },
    ],
    extraReviewQuestions: [
      {
        id: 'spring-data-jpa.review.w1.01',
        prompt:
          'Dù đã gắn `@Fetch` hoặc viết truy vấn `SELECT c FROM Course c` không join quan hệ `@ManyToOne`, khi duyệt 100 dòng kết quả và gọi `course.getInstructor().getName()`, vì sao Hibernate vẫn bắn thêm **100 câu SQL `SELECT * FROM instructor WHERE id = ?`** (**N+1 Problem**)?',
        answer:
          'Quan hệ liên kết được fetch dạng `LAZY` (hoặc `@OneToMany` Lazy): câu SQL đầu chỉ lấy 100 `Course`, mỗi lần truy cập `getInstructor()` trong vòng lặp lại kích hoạt thêm 1 truy vấn mới; giải quyết bằng **`JOIN FETCH`**, **`@EntityGraph`** hoặc **DTO Projection**.',
        explanation: 'Chú ý `@ManyToOne` mặc định của JPA là `EAGER`, rất dễ âm thầm kéo theo cây truy vấn dây chuyền nếu không chuyển tường minh sang `FetchType.LAZY`.',
        options: [
          'Do HikariCP tắt chế độ caching',
          'Quan hệ liên kết được fetch dạng `LAZY` (hoặc `@OneToMany` Lazy): câu SQL đầu chỉ lấy 100 `Course`, mỗi lần truy cập `getInstructor()` trong vòng lặp lại kích hoạt thêm 1 truy vấn mới; giải quyết bằng **`JOIN FETCH`**, **`@EntityGraph`** hoặc **DTO Projection**.',
          'Do Spring Data JPA không hỗ trợ từ khóa `JOIN` trong SQL',
          'Do JVM thiếu heap RAM',
        ],
        correctOption: 1,
        coreIdeaIds: ['spring.n-plus-one-problem', 'spring-data-jpa.idea.projections-locking'],
      },
      {
        id: 'spring-data-jpa.review.w1.02',
        prompt:
          'Một lập trình viên đặt `@Transactional` lên phương thức `private void saveAuditLog()` hoặc gọi `this.saveOrder()` nội bộ trong cùng một bean. Vì sao Proxy của Spring không tạo Transaction hoặc không kích hoạt rollback?',
        answer:
          'Cơ chế **Spring AOP Dynamic Proxy / CGLIB** chỉ can thiệp được khi **bên ngoài gọi vào method `public`/`protected` thông qua bean proxy**; method `private` hoặc `this.method()` đi tắt không qua proxy.',
        explanation: 'Luôn kiểm tra điểm vào `@Transactional` ở method `public` của lớp ranh giới Service.',
        options: [
          'Do JPA không hỗ trợ bảng `audit_log`',
          'Cơ chế **Spring AOP Dynamic Proxy / CGLIB** chỉ can thiệp được khi **bên ngoài gọi vào method `public`/`protected` thông qua bean proxy**; method `private` hoặc `this.method()` đi tắt không qua proxy.',
          'Do `private` làm PostgreSQL tự đóng kết nối',
          'Chỉ cần đổi tên method là được',
        ],
        correctOption: 1,
        coreIdeaIds: ['spring.transactional-proxy'],
      },
      {
        id: 'spring-data-jpa.review.w1.03',
        prompt:
          'Khi bật `hibernate.jdbc.batch_size=50` để tăng tốc `saveAll()` 1.000 bản ghi, vì sao nếu Entity dùng `@GeneratedValue(strategy = GenerationType.IDENTITY)` thì Hibernate lại **âm thầm vô hiệu hóa JDBC Batch Insert**?',
        answer:
          'Với `IDENTITY` (auto-increment DB), Hibernate phải **chạy từng lệnh `INSERT` ngay lập tức** để DB sinh và trả về `id` gán vào Persistence Context trước khi flush tiếp; muốn batch insert hiệu quả cần dùng **`GenerationType.SEQUENCE`** với `allocationSize` phù hợp hoặc dùng UUID tạo ở ứng dụng.',
        explanation: 'PostgreSQL hỗ trợ `SEQUENCE` rất tốt, tăng tốc bulk insert lên nhiều lần.',
        options: [
          'Do Postgres không cho dùng `saveAll` với số lượng trên 100',
          'Với `IDENTITY` (auto-increment DB), Hibernate phải **chạy từng lệnh `INSERT` ngay lập tức** để DB sinh và trả về `id` gán vào Persistence Context trước khi flush tiếp; muốn batch insert hiệu quả cần dùng **`GenerationType.SEQUENCE`** với `allocationSize` phù hợp hoặc dùng UUID tạo ở ứng dụng.',
          'Do `IDENTITY` tự mã hóa dữ liệu trước khi chèn',
          'Do `batch_size` chỉ áp dụng cho câu lệnh `SELECT`',
        ],
        correctOption: 1,
        coreIdeaIds: ['spring-data-jpa.idea.projections-locking'],
      },
      {
        id: 'spring-data-jpa.review.w1.04',
        prompt:
          'So sánh chiến lược `Propagation.REQUIRED` (mặc định) và `Propagation.REQUIRES_NEW` trên phương thức con `@Transactional` dùng ghi `PaymentAttemptLog`: khi nào `REQUIRES_NEW` có tác dụng VÀ kèm theo rủi ro chết người gì?',
        answer:
          '`REQUIRES_NEW` tạm dừng transaction ngoài và mở **transaction + connection thứ hai độc lập** (để lưu log thất bại dù giao dịch chính rollback); rủi ro là **tự deadlock connection pool (pool starvation)** nếu pool nhỏ và mỗi request chiếm đồng thời 2 connection.',
        explanation: 'Kiểm tra kích thước pool và cân nhắc bất đồng bộ trước khi lạm dụng `REQUIRES_NEW`.',
        options: [
          '`REQUIRES_NEW` chạy chung 1 transaction với hàm cha cho tiết kiệm RAM',
          '`REQUIRES_NEW` tạm dừng transaction ngoài và mở **transaction + connection thứ hai độc lập** (để lưu log thất bại dù giao dịch chính rollback); rủi ro là **tự deadlock connection pool (pool starvation)** nếu pool nhỏ và mỗi request chiếm đồng thời 2 connection.',
          '`REQUIRES_NEW` tự động tắt toàn bộ constraint khóa ngoại DB',
          'Hai propagation này giống hệt nhau hoàn toàn',
        ],
        correctOption: 1,
        coreIdeaIds: ['spring.transactional-proxy'],
      },
      {
        id: 'spring-data-jpa.review.w1.05',
        prompt:
          'Vì sao luôn nên gắn **`@ManyToOne(fetch = FetchType.LAZY)`** thay vì giữ mặc định JPA (`EAGER`), dù hiện tại bảng cha mới có vài quan hệ?',
        answer:
          '`EAGER` ép JPA tự phát sinh thêm các `JOIN` hoặc `SELECT` ngầm cho mọi lần `findById` hay `JPQL` ngay cả khi màn hình đó không dùng tới quan hệ liên kết, dễ kéo theo một chuỗi dữ liệu khổng lồ.',
        explanation: 'Quy tắc vàng JPA/Hibernate: mặc định mọi quan hệ đều `LAZY`, cần đâu fetch đấy bằng `@EntityGraph` hay `JOIN FETCH`.',
        coreIdeaIds: ['spring.n-plus-one-problem'],
      },
      {
        id: 'spring-data-jpa.review.w1.06',
        prompt:
          'Lỗi **`LazyInitializationException: could not initialize proxy - no Session`** báo hiệu điều gì và hướng xử lý ĐÚNG (không phải mở lại `open-in-view=true`) là gì?',
        answer:
          'Code ở ngoài `@Transactional` (như Controller/JSON serializer) đang đọc vào thuộc tính Lazy chưa được load; cách sửa đúng là **fetch sẵn các trường cần thiết ngay trong Service** (qua DTO Projection hoặc `JOIN FETCH`).',
        explanation: 'Biến exception này thành cơ chế phát hiện sớm chỗ thiết kế DTO thiếu dữ liệu.',
        coreIdeaIds: ['spring.n-plus-one-problem', 'spring.transactional-proxy'],
      },
      {
        id: 'spring-data-jpa.review.w1.07',
        prompt:
          'Khi Entity dùng **Lombok `@Data`** trên một class `@Entity`, những lỗi tinh vi nào dễ xảy ra với JPA/Hibernate?',
        answer:
          '`@Data` sinh `equals()`/`hashCode()` dựa trên **tất cả field (kể cả `id` chưa gán trước persist và quan hệ Lazy)** và `toString()` **truy cập vào quan hệ Lazy**, dễ làm vỡ `Set` sau khi persist, kích hoạt N+1 hoặc `StackOverflowError` khi hai chiều tham chiếu nhau.',
        explanation: 'Entity nên tự viết `equals/hashCode` chuẩn theo natural key hoặc `getClass()`, và tránh `@Data`.',
        coreIdeaIds: ['spring.n-plus-one-problem', 'spring-data-jpa.idea.projections-locking'],
      },
      {
        id: 'spring-data-jpa.review.w1.08',
        prompt:
          'Làm sao viết câu truy vấn tìm kiếm động có **từ 1 đến 6 bộ lọc tùy chọn** (`status`, `level`, `keyword`, `minPrice`, ...) bằng Spring Data JPA sạch đẹp và an toàn khỏi SQL injection?',
        answer:
          'Sử dụng **JPA `Specification<T>` (`JpaSpecificationExecutor`)** hoặc **Querydsl / jOOQ** ghép các `Predicate` có điều kiện và bind tham số an toàn thay vì nối chuỗi HQL/SQL bằng tay.',
        explanation: 'Giữ code tìm kiếm có cấu trúc, type-safe và dễ kết hợp phân trang.',
        coreIdeaIds: ['spring-data-jpa.idea.projections-locking'],
      },
      {
        id: 'spring-data-jpa.review.w1.09',
        prompt:
          'Khi cần cập nhật trạng thái hàng loạt 10.000 bản ghi bằng **`@Modifying @Query("UPDATE ...")`**, tại sao phải chú ý tham số **`clearAutomatically = true`**?',
        answer:
          'Bulk JPQL `UPDATE`/`DELETE` chạy thẳng xuống DB **bỏ qua Persistence Context (First-level cache)**; nếu không clear context, các entity đang giữ trong bộ nhớ của cùng transaction vẫn giữ trạng thái cũ lỗi thời.',
        explanation: 'Đồng bộ trạng thái bộ nhớ Java với dữ liệu vừa biến đổi trực tiếp dưới CSDL.',
        coreIdeaIds: ['spring.transactional-proxy', 'spring-data-jpa.idea.projections-locking'],
      },
      {
        id: 'spring-data-jpa.review.w1.10',
        prompt:
          'So sánh lợi ích giữa **Spring Data JPA** và **Spring JDBC (`JdbcClient`) / jOOQ**: khi nào nên chủ động dùng `JdbcClient`/SQL thuần ngay trong dự án dùng JPA?',
        answer:
          'JPA tối ưu cho mô hình domain CRUD phức tạp có lifecycle quan hệ, nhưng cho **báo cáo tổng hợp lớn, CTE đệ quy, upsert hàng loạt (`ON CONFLICT`) hay window function phức tạp**, **`JdbcClient` / jOOQ** ngắn gọn, nhanh và kiểm soát hoàn toàn SQL hơn.',
        explanation: 'Kết hợp đúng công cụ cho từng nhóm truy vấn thay vì ép mọi query phức tạp đi qua ORM.',
        coreIdeaIds: ['spring-data-jpa.idea.projections-locking'],
      },
    ],
    extraPractice: [
      {
        id: 'spring-data-jpa.practice.w1',
        title: 'Chẩn đoán & Khắc phục N+1 + Sequence Batch Insert + Specification Search',
        instructions:
          'Thực hành trên module `Catalog`: (1) Chuyển quan hệ `@ManyToOne` về `LAZY` và so sánh số câu SQL giữa lazy loop với DTO Record Projection / `@EntityGraph`; (2) Viết `JpaSpecificationExecutor` lọc khóa học theo nhiều tiêu chí tùy chọn với `Pageable`; (3) Dùng `GenerationType.SEQUENCE` kèm `batch_size=50` và chứng minh qua log Hibernate batching đã gom các câu `INSERT`.',
        sourceIds: ['src.official.spring-boot', 'enrich.spring.data'],
      },
    ],
  },
  {
    itemId: 'spring-security-jwt',
    extraCoreIdeas: [
      {
        id: 'spring-security-jwt.idea.oauth2-claims-method',
        title: 'JWKS Key Rotation, Stateless Claims & Authorization Architecture',
        explanation:
          'Tách rõ xác thực bằng chữ ký bất đối xứng (`RS256`/`ES256` với `jwk-set-uri` hỗ trợ rotate `kid`) khỏi bước chuyển đổi JWT claims sang `GrantedAuthority` via `JwtAuthenticationConverter`; kết hợp `@EnableMethodSecurity` và TTL Access Token ngắn hạn + Refresh Token rotation an toàn.',
        sourceIds: [
          'src.official.spring-boot',
          'enrich.spring.security',
          'enrich.p4.spring.method-security',
          'enrich.p4.spring.authentication',
        ],
        outcomeIds: ['spring-sec.outcome.filter-chain', 'spring-sec.outcome.jwt'],
      },
    ],
    extraExamples: [
      {
        title: 'Chuyển đổi JWT Claims sang Spring Security Authorities bằng JwtAuthenticationConverter',
        explanation:
          'Map claim `roles` / `scope` từ JWT thành `ROLE_*` GrantedAuthority chuẩn của Spring Security mà không phải tự viết tay bộ giải mã HMAC dễ lỗi.',
        language: 'java',
        code: `@Bean
JwtAuthenticationConverter nexeduJwtConverter() {
    var authoritiesConverter = new JwtGrantedAuthoritiesConverter();
    authoritiesConverter.setAuthoritiesClaimName("roles");
    authoritiesConverter.setAuthorityPrefix("ROLE_");

    var jwtConverter = new JwtAuthenticationConverter();
    jwtConverter.setJwtGrantedAuthoritiesConverter(authoritiesConverter);
    jwtConverter.setPrincipalClaimName("sub");
    return jwtConverter;
}

@Bean
SecurityFilterChain resourceServerChain(HttpSecurity http) throws Exception {
    return http
        .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/api/instructor/**").hasRole("INSTRUCTOR")
            .anyRequest().authenticated()
        )
        .oauth2ResourceServer(oauth2 -> oauth2
            .jwt(jwt -> jwt.jwtAuthenticationConverter(nexeduJwtConverter()))
        )
        .build();
}`,
        expectedResult:
          'Token chứa `"roles": ["INSTRUCTOR"]` được xác thực chữ ký theo JWKS, verify `exp`/`iss`/`aud`, và kích hoạt chính xác `.hasRole("INSTRUCTOR")`.',
      },
    ],
    extraReviewQuestions: [
      {
        id: 'spring-security-jwt.review.w1.01',
        prompt:
          'Kẻ tấn công chỉnh sửa JWT payload đổi `"role": "STUDENT"` -> `"role": "ADMIN"` rồi chỉnh header thành **`"alg": "none"`** và gửi lên thư viện xác thực viết sơ sài. Nếu server dùng `jwtParser.parseClaims(...)` không khóa thuật toán kỳ vọng, chuyện gì xảy ra?',
        answer:
          'Thư viện lỗi thời chấp nhận chữ ký rỗng cho `"alg": "none"` và cấp quyền `ADMIN` (**Algorithm Confusion / Alg None Attack**)! Luôn **cố định whitelist thuật toán ký mong muốn (`RS256` / `ES256`)** trên server decoder như Spring `NimbusJwtDecoder` làm mặc định.',
        explanation: 'Không bao giờ lấy `alg` trong untrusted header làm quyết định kiểm chứng duy nhất.',
        options: [
          'JWT tự động hết hạn ngay lập tức',
          'Thư viện lỗi thời chấp nhận chữ ký rỗng cho `"alg": "none"` và cấp quyền `ADMIN` (**Algorithm Confusion / Alg None Attack**)! Luôn **cố định whitelist thuật toán ký mong muốn (`RS256` / `ES256`)** trên server decoder như Spring `NimbusJwtDecoder` làm mặc định.',
          'Spring tự động biến đổi token thành cookie',
          'Base64 không mã hóa được chữ `"none"`',
        ],
        correctOption: 1,
        coreIdeaIds: ['spring.stateless-jwt', 'spring-security-jwt.idea.oauth2-claims-method'],
      },
      {
        id: 'spring-security-jwt.review.w1.02',
        prompt:
          'Vì sao **nhét thông tin nhạy cảm (mật khẩu, số CMND, bí mật thanh toán)** vào payload của JWT được xem là sai lầm thiết kế dù token đã được ký?',
        answer:
          'JWT chuẩn (**JWS**) chỉ được **ký chống sửa đổi và mã hóa Base64URL** chứ **KHÔNG hề mã hóa bí mật**; bất kỳ ai có được chuỗi token đều giải mã ngay được toàn bộ payload bằng công cụ công khai.',
        explanation: 'Chỉ đặt tối thiểu `sub`, `iss`, `aud`, `exp`, `jti` và các role/scope cần thiết.',
        options: [
          'Vì payload JWT chỉ chứa tối đa 3 ký tự',
          'JWT chuẩn (**JWS**) chỉ được **ký chống sửa đổi và mã hóa Base64URL** chứ **KHÔNG hề mã hóa bí mật**; bất kỳ ai có được chuỗi token đều giải mã ngay được toàn bộ payload bằng công cụ công khai.',
          'Vì chữ ký HMAC sẽ tự động xóa payload',
          'Vì trình duyệt từ chối lưu JWT dài quá 50 byte',
        ],
        correctOption: 1,
        coreIdeaIds: ['spring.stateless-jwt'],
      },
      {
        id: 'spring-security-jwt.review.w1.03',
        prompt:
          'Điểm yếu cố hữu lớn nhất của **Pure Stateless Access Token (JWT)** khi người dùng bấm **"Đăng xuất toàn thiết bị"** hoặc bị khóa tài khoản khẩn cấp, và cách khắc phục thực tế?',
        answer:
          'JWT vẫn còn hợp lệ cho đến khi chạm mốc `exp`! Khắc phục bằng cách **giữ TTL Access Token thật ngắn (5–15 phút)** kết hợp **Refresh Token lưu trạng thái / xoay vòng (Rotation) trên server** hoặc giữ danh sách thu hồi ngắn hạn (`jti` denylist trong Redis) cho tình huống khẩn cấp.',
        explanation: 'Cân bằng giữa tính stateless tốc độ cao ở lớp đọc và khả năng thu hồi kịp thời.',
        options: [
          'Dùng `exp = 10 năm` cho tiện user',
          'JWT vẫn còn hợp lệ cho đến khi chạm mốc `exp`! Khắc phục bằng cách **giữ TTL Access Token thật ngắn (5–15 phút)** kết hợp **Refresh Token lưu trạng thái / xoay vòng (Rotation) trên server** hoặc giữ danh sách thu hồi ngắn hạn (`jti` denylist trong Redis) cho tình huống khẩn cấp.',
          'Yêu cầu user xóa cookie bằng tay trong DevTools',
          'Restart lại toàn bộ microservice mỗi khi có người logout',
        ],
        correctOption: 1,
        coreIdeaIds: ['spring.stateless-jwt', 'spring-security-jwt.idea.oauth2-claims-method'],
      },
      {
        id: 'spring-security-jwt.review.w1.04',
        prompt:
          'Tại sao nên tách luồng `SecurityFilterChain` hoặc cấu hình `SessionCreationPolicy.STATELESS` khi dựng API JWT Resource Server trong Spring Security?',
        answer:
          'Ngăn Spring Security tự tạo `JSESSIONID` trong bộ nhớ server để lưu `SecurityContext`, giúp mọi backend replicas **không phụ thuộc sticky session** và giữ hiệu năng scale ngang thực thụ.',
        explanation: 'Trong chế độ `STATELESS`, mỗi request phải tự mang credentials và tái tạo `SecurityContext` cho riêng request đó.',
        options: [
          'Để vô hiệu hóa toàn bộ HTTPS trên Tomcat',
          'Ngăn Spring Security tự tạo `JSESSIONID` trong bộ nhớ server để lưu `SecurityContext`, giúp mọi backend replicas **không phụ thuộc sticky session** và giữ hiệu năng scale ngang thực thụ.',
          'Để tắt `SecurityFilterChain` giúp mọi URL công khai',
          'Để cho phép XSS đọc `sessionStorage` dễ hơn',
        ],
        correctOption: 1,
        coreIdeaIds: ['spring.security-filter-chain', 'spring.stateless-jwt'],
      },
      {
        id: 'spring-security-jwt.review.w1.05',
        prompt:
          'Lợi thế của dùng **OAuth2 Resource Server tích hợp sẵn (`spring-boot-starter-oauth2-resource-server`)** so với tự viết một `OncePerRequestFilter` phân tích chuỗi JWT bằng tay?',
        answer:
          'Tích hợp sẵn kiểm chứng **JWKS key rotation theo `kid`, issuer (`iss`), audience (`aud`), clock skew**, dọn `SecurityContextHolder` an toàn, và tích hợp trơn tru với `AuthenticationEntryPoint` + Spring Security Method Security.',
        explanation: 'Giảm rủi ro sai sót mật mã và lỗi quản lý `SecurityContext` tự viết.',
        coreIdeaIds: ['spring.security-filter-chain', 'spring-security-jwt.idea.oauth2-claims-method'],
      },
      {
        id: 'spring-security-jwt.review.w1.06',
        prompt:
          'Nếu hệ thống có 2 dịch vụ riêng (`Service A` và `Service B`) dùng chung 1 Identity Provider, tại sao cần **kiểm tra claim `aud` (Audience) và `iss` (Issuer)** khi verify JWT thay vì chỉ check chữ ký và `exp`?',
        answer:
          'Chặn tấn công **Cross-Service Token Reuse**: một JWT hợp lệ cấp riêng cho ứng dụng bên thứ 3 hoặc tenant khác dùng chung IdP sẽ không thể mang sang gọi nhầm API nhạy cảm của `Service B` nếu `aud`/`iss` không khớp.',
        explanation: 'Cần cấu hình `OAuth2TokenValidator` kiểm tra đồng thời timestamp, `iss` và `aud`.',
        coreIdeaIds: ['spring-security-jwt.idea.oauth2-claims-method'],
      },
      {
        id: 'spring-security-jwt.review.w1.07',
        prompt:
          'Nơi lưu trữ **Access Token / Refresh Token ở phía Trình duyệt Web (SPA)** nào giảm thiểu rủi ro bị đánh cắp qua XSS hơn giữa `localStorage` và `HttpOnly + Secure + SameSite Cookie`?',
        answer:
          '**`HttpOnly + Secure + SameSite Cookie`** (hoặc mô hình BFF — Backend For Frontend giữ token phía server) bảo vệ token không thể bị JavaScript đọc qua `localStorage.getItem` nếu trang web bị dính XSS; khi dùng Cookie phải đảm bảo có chống **CSRF**.',
        explanation: 'Không lưu token dài hạn có đặc quyền cao trực tiếp trong `localStorage`.',
        coreIdeaIds: ['spring.stateless-jwt'],
      },
      {
        id: 'spring-security-jwt.review.w1.08',
        prompt:
          'Chuyện gì xảy ra với **Refresh Token Rotation + Reuse Detection** nếu một Refresh Token đã từng được sử dụng lại xuất hiện lần thứ 2?',
        answer:
          'Hệ thống phát hiện dấu hiệu **Refresh Token đã bị đánh cắp** (either attacker hoặc victim xài lại bản cũ) -> lập tức **thu hồi toàn bộ chuỗi Token Family** đó và buộc người dùng đăng nhập lại an toàn.',
        explanation: 'Cơ chế phòng vệ chuẩn theo OAuth 2.0 Security Best Current Practice.',
        coreIdeaIds: ['spring-security-jwt.idea.oauth2-claims-method'],
      },
      {
        id: 'spring-security-jwt.review.w1.09',
        prompt:
          'Vì sao `JwtAuthenticationConverter` có thể tùy biến đọc roles từ nhiều cấu trúc JWT khác nhau (như `realm_access.roles` của Keycloak hoặc mảng `roles` tùy chỉnh)?',
        answer:
          'Bằng cách viết **`Converter<Jwt, Collection<GrantedAuthority>>`** duyệt qua claim lồng nhau hoặc kết hợp `scope` + `roles`, ta tách rời format token của IdP khỏi phần logic phân quyền `@PreAuthorize` bên trong ứng dụng.',
        explanation: 'Đổi nhà cung cấp Identity Provider sau này chỉ cần sửa đúng 1 bean converter.',
        coreIdeaIds: ['spring-security-jwt.idea.oauth2-claims-method', 'spring.security-filter-chain'],
      },
      {
        id: 'spring-security-jwt.review.w1.10',
        prompt:
          'Khi microservice đăng nhập xong và có `@PreAuthorize("@courseGuard.canEdit(#courseId, authentication)")`, nếu **test bằng `MockMvc` quên truyền `.with(jwt().authorities(...))`** hoặc chưa bật `@EnableMethodSecurity`, test vẫn có thể lọt lỗi nào?',
        answer:
          'Nếu thiếu `@EnableMethodSecurity` trên config slice, **toàn bộ annotation `@PreAuthorize` bị Spring lờ đi hoàn toàn** và request lọt qua trả 200 OK ngay cả với user không đủ quyền! Vì vậy bắt buộc phải viết **negative authorization test** khẳng định `403`.',
        explanation: 'Annotation phân quyền luôn cần test âm bản để chứng minh nó thực sự đang được thực thi.',
        coreIdeaIds: ['spring.security-filter-chain', 'spring-security-jwt.idea.oauth2-claims-method'],
      },
    ],
    extraPractice: [
      {
        id: 'spring-security-jwt.practice.w1',
        title: 'Cấu hình OAuth2 Resource Server + Audience Validator + Key Rotation & MockMvc JWT Test',
        instructions:
          'Xây dựng cấu hình Resource Server trên Spring Security gồm: (1) `JwtDecoder` kết hợp `DelegatingOAuth2TokenValidator` kiểm tra đồng thời `iss`, `exp` và `aud="nexedu-api"`; (2) Custom `JwtAuthenticationConverter` map `roles` claim thành `ROLE_*`; (3) Test bằng MockMvc với `SecurityMockMvcRequestPostProcessors.jwt()` chứng minh token thiếu audience bị từ chối `401` và thiếu role bị từ chối `403`.',
        sourceIds: [
          'src.official.spring-boot',
          'enrich.spring.security',
          'enrich.p4.spring.method-security',
        ],
      },
    ],
  },
  {
    itemId: 'sql-indexing-query-plans',
    extraCoreIdeas: [
      {
        id: 'sql-indexing-query-plans.idea.covering-partial-stats',
        title: 'Covering Indexes (INCLUDE), Partial Indexes & Non-Sargable Pitfalls',
        explanation:
          'Hiểu quy luật **Leftmost Prefix** của Composite Index `(tenant_id, status, created_at)` và dùng **`INCLUDE (title, amount)`** tạo **Covering Index (`Index Only Scan`)** loại bỏ bước đọc lại Heap table; tạo **Partial Index (`WHERE deleted_at IS NULL`)** thu nhỏ dung lượng RAM cache, đồng thời tránh hàm bọc cột như `LOWER(email)` hay `YEAR(created_at)` làm vô hiệu hóa B-Tree (**Non-Sargable Predicate**).',
        sourceIds: ['src.official.postgresql', 'src.official.mysql', 'enrich.p4.mysql.clustered'],
        outcomeIds: ['sql-index.outcome.explain', 'sql-index.outcome.composite'],
      },
    ],
    extraExamples: [
      {
        title: 'Chẩn đoán EXPLAIN ANALYZE + Tối ưu bằng Composite Partial Covering Index',
        explanation:
          'Thay thế phép bọc hàm non-sargable bằng khoảng thời gian chuẩn và dùng `INCLUDE` để đạt Index Only Scan trên PostgreSQL.',
        language: 'sql',
        code: `-- TRƯỚC: Non-sargable (bọc hàm vào cột) khiến planner phải Sequential Scan toàn bảng
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, status, total_cents
FROM orders
WHERE tenant_id = 't-01'
  AND EXTRACT(YEAR FROM created_at) = 2026
  AND status = 'PENDING';

-- TỐI ƯU: Partial Covering Index đúng thứ tự (equality -> inequality/sort) + cột trả về
CREATE INDEX CONCURRENTLY idx_orders_tenant_pending_created
ON orders (tenant_id, created_at DESC)
INCLUDE (total_cents)
WHERE status = 'PENDING';

-- Query viết lại thành SARGable range predicate:
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, status, total_cents
FROM orders
WHERE tenant_id = 't-01'
  AND status = 'PENDING'
  AND created_at >= TIMESTAMP '2026-01-01 00:00:00'
  AND created_at < TIMESTAMP '2027-01-01 00:00:00';`,
        expectedResult:
          'Kế hoạch chuyển từ `Seq Scan` đọc hàng nghìn pages sang `Index Only Scan` (khi visibility map cập nhật) với thời gian thực thi giảm từ vài trăm ms xuống dưới vài ms.',
      },
    ],
    extraReviewQuestions: [
      {
        id: 'sql-indexing-query-plans.review.w1.01',
        prompt:
          'Bảng `users` đã có B-Tree index chuẩn trên cột `email`. Khi chạy câu lệnh `SELECT id FROM users WHERE LOWER(email) = \'an@nexedu.vn\'`, PostgreSQL vẫn chọn **Seq Scan** quét toàn bảng. Vì sao và cách sửa triệt để?',
        answer:
          'Hàm `LOWER(email)` biến điều kiện thành **Non-Sargable Predicate** khiến planner không tra thẳng được B-Tree của `email` gốc! Khắc phục bằng **Expression Index (`ON users (LOWER(email))`)**, kiểu **`citext`** hoặc chuẩn hóa chữ thường trước khi lưu.',
        explanation: 'Bất kỳ phép tính toán hay hàm bọc trực tiếp quanh cột được đánh index đều phá hỏng khả năng tìm cây B-Tree mặc định.',
        options: [
          'Do `email` không phải khóa chính nên B-Tree bị khóa',
          'Hàm `LOWER(email)` biến điều kiện thành **Non-Sargable Predicate** khiến planner không tra thẳng được B-Tree của `email` gốc! Khắc phục bằng **Expression Index (`ON users (LOWER(email))`)**, kiểu **`citext`** hoặc chuẩn hóa chữ thường trước khi lưu.',
          'Do từ khóa `SELECT` thiếu dấu `*`',
          'Do PostgreSQL không hỗ trợ index trên kiểu `TEXT`/`VARCHAR`',
        ],
        correctOption: 1,
        coreIdeaIds: ['sql-indexing-query-plans.idea.covering-partial-stats', 'sql.explain-analyze'],
      },
      {
        id: 'sql-indexing-query-plans.review.w1.02',
        prompt:
          'Bảng có Composite Index `(tenant_id, status, created_at)`. Truy vấn `WHERE status = \'PAID\' ORDER BY created_at DESC` (KHÔNG lọc `tenant_id`) thường KHÔNG dùng được index này hiệu quả vì sao?',
        answer:
          'Vi phạm **Leftmost Prefix Rule**: cây B-Tree được sắp xếp trước tiên theo `tenant_id`; khi bỏ qua cột dẫn đầu (`tenant_id`), dữ liệu cùng `status = \'PAID\'` nằm rải rác ở mọi nhánh theo từng `tenant_id` nên không duyệt liên tiếp được.',
        explanation: 'Thứ tự cột trong Composite Index quyết định trực tiếp những truy vấn nào hưởng lợi từ nó.',
        options: [
          'Vi phạm **Leftmost Prefix Rule**: cây B-Tree được sắp xếp trước tiên theo `tenant_id`; khi bỏ qua cột dẫn đầu (`tenant_id`), dữ liệu cùng `status = \'PAID\'` nằm rải rác ở mọi nhánh theo từng `tenant_id` nên không duyệt liên tiếp được.',
          'Vì `status` là chuỗi nên luôn đứng trước `created_at` bị cấm',
          'Vì `ORDER BY DESC` không bao giờ dùng index',
          'Vì Composite Index chỉ dùng được cho câu `INSERT`',
        ],
        correctOption: 0,
        coreIdeaIds: ['sql.btree-structure'],
      },
      {
        id: 'sql-indexing-query-plans.review.w1.03',
        prompt:
          'Khi tối ưu Composite Index cho truy vấn `WHERE tenant_id = $1 AND created_at >= $2 AND status = $3`, thứ tự cột tối ưu nhất thường là gì (**Equality before Range**)?',
        answer:
          '**`(tenant_id, status, created_at)`**: đặt các cột so sánh bằng (`=`) có độ chọn lọc tốt lên trước rồi mới đến cột **so sánh khoảng (`>=`, `BETWEEN`, `>`)** ở cuối để thu hẹp dải lá B-Tree liên tiếp cần quét.',
        explanation: 'Nếu đặt cột khoảng `created_at` lên giữa trước `status`, nhánh index sau `created_at` không thể gom lọc `status` liền mạch.',
        options: [
          '`(created_at, status, tenant_id)`',
          '**`(tenant_id, status, created_at)`**: đặt các cột so sánh bằng (`=`) có độ chọn lọc tốt lên trước rồi mới đến cột **so sánh khoảng (`>=`, `BETWEEN`, `>`)** ở cuối để thu hẹp dải lá B-Tree liên tiếp cần quét.',
          '`(status, created_at, tenant_id)` dù mọi truy vấn đều lọc `tenant_id = $1`',
          'Đặt thêm 3 cột bất kỳ lên đầu để tăng kích thước index',
        ],
        correctOption: 1,
        coreIdeaIds: ['sql.btree-structure', 'sql-indexing-query-plans.idea.covering-partial-stats'],
      },
      {
        id: 'sql-indexing-query-plans.review.w1.04',
        prompt:
          'Khi đọc kết quả **`EXPLAIN (ANALYZE, BUFFERS)`** trên PostgreSQL, vì sao `EXPLAIN` thường (không có `ANALYZE`) dễ đánh lừa bạn còn `EXPLAIN ANALYZE` có lưu ý an toàn nào khi chạy trên `INSERT`/`UPDATE`/`DELETE`?',
        answer:
          '`EXPLAIN` chỉ **ước lượng kế hoạch** dựa trên `pg_statistic` nên dễ lệch khi thống kê cũ; **`EXPLAIN ANALYZE` THỰC SỰ CHẠY CÂU LỆNH** để đo thời gian/dòng thật và `Buffers: shared hit/read`, nên khi phân tích `UPDATE/DELETE` trên prod/staging phải bọc trong **`BEGIN; ... ROLLBACK;`**!',
        explanation: 'Kiểm tra thêm `rows` ước lượng vs `actual rows` — nếu chênh lệch 10x–100x hãy chạy `ANALYZE table_name`.',
        options: [
          '`EXPLAIN ANALYZE` chỉ mô phỏng giả định không chạm vào dữ liệu',
          '`EXPLAIN` chỉ **ước lượng kế hoạch** dựa trên `pg_statistic` nên dễ lệch khi thống kê cũ; **`EXPLAIN ANALYZE` THỰC SỰ CHẠY CÂU LỆNH** để đo thời gian/dòng thật và `Buffers: shared hit/read`, nên khi phân tích `UPDATE/DELETE` trên prod/staging phải bọc trong **`BEGIN; ... ROLLBACK;`**!',
          '`BUFFERS` làm DB tự động xóa index cũ',
          'Hai lệnh luôn cho ra thời gian giống hệt nhau',
        ],
        correctOption: 1,
        coreIdeaIds: ['sql.explain-analyze'],
      },
      {
        id: 'sql-indexing-query-plans.review.w1.05',
        prompt:
          'Sự đánh đổi (Trade-off) khi tạo **12 Index khác nhau trên một bảng giao dịch ghi liên tục** là gì?',
        answer:
          'Mỗi lệnh **`INSERT` / `UPDATE` / `DELETE`** phải cập nhật cả dữ liệu gốc (Heap) lẫn **tất cả 12 cây B-Tree** (Write Amplification + phát sinh WAL lớn + nguy cơ tràn RAM `shared_buffers`), khiến tốc độ ghi giảm mạnh.',
        explanation: 'Chỉ giữ index thực sự được dùng theo workload (`pg_stat_user_indexes`), định kỳ xóa unused/duplicate indexes.',
        coreIdeaIds: ['sql.btree-structure'],
      },
      {
        id: 'sql-indexing-query-plans.review.w1.06',
        prompt:
          'Tại sao trên một bảng có 10 triệu dòng đang chạy Production, chạy lệnh `CREATE INDEX idx_name ON orders (status)` thiếu từ khóa **`CONCURRENTLY`** (PostgreSQL) lại gây sự cố ngừng dịch vụ?',
        answer:
          '`CREATE INDEX` thường giành khóa **`SHARE` chặn toàn bộ các thao tác `INSERT`, `UPDATE`, `DELETE`** suốt hàng chục giây hoặc nhiều phút build index; **`CREATE INDEX CONCURRENTLY`** cho phép đọc/ghi đồng thời dù thời gian build lâu hơn.',
        explanation: 'Lưu ý `CONCURRENTLY` không chạy được bên trong transaction block (`BEGIN ... COMMIT`).',
        coreIdeaIds: ['sql-indexing-query-plans.idea.covering-partial-stats'],
      },
      {
        id: 'sql-indexing-query-plans.review.w1.07',
        prompt:
          'Lợi thế của **Partial Index** (ví dụ `WHERE status = \'PENDING\'` khi 98% đơn đã hoàn tất `COMPLETED`) và **Covering Index (`INCLUDE`)** là gì?',
        answer:
          '**Partial Index** chỉ lập chỉ mục cho 2% dòng nóng nên **nhỏ gấp 50 lần và nằm gọn trong RAM**, còn **`INCLUDE`** đính kèm thêm cột trả về ở leaf node để đạt **`Index Only Scan`** không cần quay về bảng chính (**Heap Fetch**).',
        explanation: 'Rất hiệu quả cho queue job bảng DB hoặc danh sách đơn chờ duyệt.',
        coreIdeaIds: ['sql-indexing-query-plans.idea.covering-partial-stats'],
      },
      {
        id: 'sql-indexing-query-plans.review.w1.08',
        prompt:
          'Sự khác nhau cơ bản giữa **Clustered Index (InnoDB MySQL Primary Key)** và **Heap Table + Secondary Indexes (PostgreSQL)** ảnh hưởng thế nào đến thiết kế khóa chính?',
        answer:
          'Trong **InnoDB MySQL**, dữ liệu bảng được sắp vật lý thẳng theo Primary Key nên PK ngẫu nhiên như **UUIDv4 gây phân mảnh trang đĩa (page splits) nặng** (cần dùng UUIDv7 tăng dần hoặc `BIGINT`); còn mọi Secondary Index trong InnoDB trỏ gián tiếp qua PK.',
        explanation: 'Hiểu storage engine giải thích vì sao UUIDv7 / ULID vượt trội hẳn UUIDv4 ở PK.',
        coreIdeaIds: ['sql.btree-structure'],
      },
      {
        id: 'sql-indexing-query-plans.review.w1.09',
        prompt:
          'Tại sao đối với các **cột có độ phân biệt cực thấp** (như `is_active` 95% là `true`), PostgreSQL Query Planner thường chủ động bỏ qua Index và chọn **`Seq Scan`** ngay cả khi bạn đã tạo Index trên cột đó?',
        answer:
          'Nếu điều kiện trả về quá ~10–15% số dòng nằm rải rác khắp bảng, việc nhảy ngẫu nhiên qua Index vào đọc lặp đi lặp lại gần hết các **disk pages** sẽ **chậm hơn nhiều so với đọc tuần tự `Seq Scan`**; Planner tính chi phí I/O và tự chọn phương án rẻ hơn.',
        explanation: 'Index chỉ phát huy sức mạnh khi tỷ lệ dòng lọc (Selectivity) đủ nhỏ hoặc đi cùng Covering/Partial index.',
        coreIdeaIds: ['sql.explain-analyze', 'sql.btree-structure'],
      },
      {
        id: 'sql-indexing-query-plans.review.w1.10',
        prompt:
          'Khi phân trang bảng 5 triệu dòng ở trang thứ 50.000 bằng `OFFSET 1000000 LIMIT 20` càng lúc càng chậm, nguyên nhân và kỹ thuật thay thế tối ưu là gì?',
        answer:
          '`OFFSET 1000000` vẫn buộc CSDL phải quét và đếm bỏ **1.000.000 dòng đầu tiên** trước khi lấy 20 dòng! Thay bằng **Keyset / Cursor Pagination (`WHERE (created_at, id) < ($lastTs, $lastId) ORDER BY created_at DESC, id DESC LIMIT 20`)** giúp tra thẳng điểm bắt đầu trên B-Tree ở O(log N).',
        explanation: 'Hiệu năng ổn định từ trang đầu tiên tới trang thứ 100.000.',
        coreIdeaIds: ['sql.btree-structure', 'sql.explain-analyze'],
      },
    ],
    extraPractice: [
      {
        id: 'sql-indexing-query-plans.practice.w1',
        title: 'Phân tích EXPLAIN (ANALYZE, BUFFERS) & Thiết kế Index Composite + Partial + Keyset',
        instructions:
          'Tạo bảng `events` 500k dòng giả lập trên Postgres local: (1) Đo `EXPLAIN (ANALYZE, BUFFERS)` của truy vấn lọc `tenant_id`, `status=\'PENDING\'` trong khoảng ngày bằng `EXTRACT` + `OFFSET 200000`; (2) Viết lại bằng SARGable range + Keyset cursor; (3) Thêm `CREATE INDEX ... INCLUDE (...) WHERE status = \'PENDING\'` và chứng minh `shared read/hit` lẫn execution time giảm ít nhất 10x.',
        sourceIds: ['src.official.postgresql', 'src.official.mysql'],
      },
    ],
  },
  {
    itemId: 'statistics-experimental-reasoning',
    extraExamples: [
      {
        title: 'Tính Confidence Interval, Power & Phép Kiểm Định A/B Test Đúng Giả Định trong Python',
        explanation:
          'Kết hợp kiểm định Welch t-test (không ép bằng phương sai 2 nhóm) và tính Minimum Sample Size (Power Analysis) trước khi chạy A/B test để tránh "Peeking".',
        language: 'python',
        code: `import math
from statistics import mean, variance

def welch_t_and_ci(control: list[float], treatment: list[float]) -> dict[str, float]:
    n1, n2 = len(control), len(treatment)
    m1, m2 = mean(control), mean(treatment)
    v1, v2 = variance(control), variance(treatment)
    se = math.sqrt(v1 / n1 + v2 / n2)
    diff = m2 - m1
    t_stat = diff / se
    return {
        "lift": round(diff, 4),
        "se": round(se, 4),
        "t_stat": round(t_stat, 3),
        "ci95_low": round(diff - 1.96 * se, 4),
        "ci95_high": round(diff + 1.96 * se, 4),
    }`,
        expectedResult:
          'Cung cấp cả Effect Size (`lift`), khoảng tin cậy 95% (`ci95_low..high`) và thống kê `t_stat` để đánh giá đồng thời ý nghĩa thống kê lẫn giá trị thực tiễn.',
      },
    ],
    extraReviewQuestions: [
      {
        id: 'statistics-experimental-reasoning.review.w1.01',
        prompt:
          'PM theo dõi A/B Test mỗi ngày và ngay ngày thứ 3 thấy **`p = 0.038 < 0.05`** nên tuyên bố tính năng thắng cuộc và dừng thí nghiệm sớm (**Optional Stopping / Peeking Problem**). Sai lầm thống kê gì đã xảy ra?',
        answer:
          'Kiểm tra `p-value` lặp đi lặp lại mỗi ngày mà không dùng phương pháp tuần tự (Sequential Testing / Alpha Spending) làm **tỷ lệ Dương tính Giả (False Positive / Type I Error) vọt lên tới 20–30%** thay vì 5% cam kết.',
        explanation: 'Luôn ấn định sẵn cỡ mẫu (Power Analysis) trước khi chạy thử nghiệm hoặc dùng Alpha Spending.',
        options: [
          'Cỡ mẫu ngày thứ 3 đã quá lớn làm sai kết quả',
          'Kiểm tra `p-value` lặp đi lặp lại mỗi ngày mà không dùng phương pháp tuần tự (Sequential Testing / Alpha Spending) làm **tỷ lệ Dương tính Giả (False Positive / Type I Error) vọt lên tới 20–30%** thay vì 5% cam kết.',
          'p-value nhỏ hơn 0.05 luôn chứng tỏ chắc chắn sản phẩm tăng doanh thu',
          'Không thể dùng A/B test cho ứng dụng web',
        ],
        correctOption: 1,
        coreIdeaIds: ['statistics-experimental-reasoning.experiment', 'statistics-experimental-reasoning.sampling'],
      },
      {
        id: 'statistics-experimental-reasoning.review.w1.02',
        prompt:
          'Dữ liệu thu nhập hoặc thời gian xem khóa học bị lệch phải cực mạnh (99% học viên dưới 2 giờ/ngày, vài người cày 18 giờ hoặc bot). Tại sao báo cáo bằng **Mean (Trung bình cộng)** đơn lẻ dễ bóp méo thực tế và nên thay/bổ sung thước đo nào?',
        answer:
          '**Mean nhạy cảm mạnh với giá trị ngoại lai (Outliers) và phân phối lệch (Skewed)**; cần kết hợp **Median (P50)**, **IQR (Q3 - Q1)** và các phân vị cao (**P90 / P95**) để phản ánh trung thực trải nghiệm của đa số.',
        explanation: 'Phân biệt thống kê tham số và phi tham số trước phân phối dữ liệu thực.',
        options: [
          'Vì Mean chỉ tính được cho số nguyên',
          '**Mean nhạy cảm mạnh với giá trị ngoại lai (Outliers) và phân phối lệch (Skewed)**; cần kết hợp **Median (P50)**, **IQR (Q3 - Q1)** và các phân vị cao (**P90 / P95**) để phản ánh trung thực trải nghiệm của đa số.',
          'Vì Median luôn lớn hơn Mean trong mọi phân phối',
          'Vì P95 loại bỏ nhu cầu lấy mẫu ngẫu nhiên',
        ],
        correctOption: 1,
        coreIdeaIds: ['statistics-experimental-reasoning.variation'],
      },
      {
        id: 'statistics-experimental-reasoning.review.w1.03',
        prompt:
          'Trong kiểm định A/B với `1.000.000` user mỗi nhánh, tính năng mới giúp tỷ lệ hoàn thành bài học tăng từ `20.00%` lên `20.03%` (`+0.03%`), đạt **`p = 0.0001`** (**Statistical Significance rất cao**). Đề xuất quyết định đúng đắn cho đội sản phẩm?',
        answer:
          'Phân biệt **Statistical Significance** (chắc chắn không do ngẫu nhiên vì cỡ mẫu quá lớn làm `SE` rất nhỏ) với **Practical Significance (Effect Size & ROI)**: mức tăng `+0.03%` có thể quá bé không bù nổi chi phí kỹ thuật/bảo trì — kiểm tra lại **Confidence Interval & Guardrail Metrics** trước khi giữ lại.',
        explanation: 'p-value nhỏ không đồng nghĩa với tác động kinh doanh lớn.',
        options: [
          'Chắc chắn deploy vì `p = 0.0001` nghĩa là doanh thu tăng 10.000 lần',
          'Phân biệt **Statistical Significance** (chắc chắn không do ngẫu nhiên vì cỡ mẫu quá lớn làm `SE` rất nhỏ) với **Practical Significance (Effect Size & ROI)**: mức tăng `+0.03%` có thể quá bé không bù nổi chi phí kỹ thuật/bảo trì — kiểm tra lại **Confidence Interval & Guardrail Metrics** trước khi giữ lại.',
          'Lọc bớt 99% dữ liệu đi để tăng p-value lên 0.05',
          'Bỏ qua hoàn toàn khái niệm p-value trong mọi tình huống',
        ],
        correctOption: 1,
        coreIdeaIds: ['statistics-experimental-reasoning.experiment'],
      },
      {
        id: 'statistics-experimental-reasoning.review.w1.04',
        prompt:
          'Phát hiện hai biểu đồ cho thấy: tổng tỷ lệ hoàn thành khóa học của Trường A cao hơn Trường B, nhưng khi **tách riêng từng nhóm ngành (IT, Kinh tế, Thiết kế)** thì ở MỌI ngành Trường B đều cao hơn Trường A! Đây là nghịch lý gì?',
        answer:
          '**Simpson’s Paradox (Nghịch lý Simpson)** — xảy ra do **Biến nhiễu (Confounding Variable / Tỷ trọng phân nhóm không đều)** khiến xu hướng gộp chung bị đảo ngược so với từng phân khúc độc lập.',
        explanation: 'Luôn kiểm tra phân tầng theo các yếu tố cấu trúc (Confouders) trước khi rút ra kết luận nhân quả từ số liệu gộp.',
        options: [
          'Central Limit Theorem',
          '**Simpson’s Paradox (Nghịch lý Simpson)** — xảy ra do **Biến nhiễu (Confounding Variable / Tỷ trọng phân nhóm không đều)** khiến xu hướng gộp chung bị đảo ngược so với từng phân khúc độc lập.',
          'Survivorship Bias',
          'Bonferroni Correction',
        ],
        correctOption: 1,
        coreIdeaIds: ['statistics-experimental-reasoning.variation', 'statistics-experimental-reasoning.sampling'],
      },
      {
        id: 'statistics-experimental-reasoning.review.w1.05',
        prompt:
          'Một khảo sát về "Hiệu quả tự học của ứng dụng" chỉ gửi cho các học viên **vẫn còn đang dùng app sau 6 tháng** rồi kết luận 92% hài lòng. Thiên lệch nghiêm trọng nào đã làm hỏng kết luận này?',
        answer:
          '**Survivorship Bias (Thiên lệch người sống sót)**: bỏ sót hoàn toàn nhóm học viên gặp khó khăn hoặc thất vọng đã bỏ cuộc từ tháng đầu tiên.',
        explanation: 'Phải thiết kế mẫu đại diện bao phủ cả nhóm rời bỏ (churned cohorts).',
        coreIdeaIds: ['statistics-experimental-reasoning.sampling'],
      },
      {
        id: 'statistics-experimental-reasoning.review.w1.06',
        prompt:
          'Khi chia traffic thí nghiệm **A/B (50% Control / 50% Treatment)**, bỗng phát hiện tập thực tế nhận được là **54% vs 46%** (**SRM — Sample Ratio Mismatch**, p < 0.001). Ta có nên đọc kết quả KPI tiếp không?',
        answer:
          '**DỪNG NGAY VÀ LOẠI BỎ KẾT QUẢ**: SRM chứng tỏ lỗi kỹ thuật ở bộ chia nhóm, bot traffic hoặc ghi log lệch pha (ví dụ nhánh B bị crash trước khi gửi event), làm **mất hoàn toàn tính ngẫu nhiên** và vô hiệu hóa mọi suy luận thống kê.',
        explanation: 'SRM check là chốt chặn chất lượng số 1 trong mọi hệ thống experimentation.',
        coreIdeaIds: ['statistics-experimental-reasoning.experiment', 'statistics-experimental-reasoning.sampling'],
      },
      {
        id: 'statistics-experimental-reasoning.review.w1.07',
        prompt:
          'Nếu cùng lúc bạn chạy kiểm định **20 chỉ số phụ khác nhau** ở ngưỡng `alpha = 0.05` trên cùng một A/B test và chọn bừa đúng 1 chỉ số tình cờ có `p = 0.04` để báo cáo thành công, rủi ro **Multiple Comparisons** là gì?',
        answer:
          'Xác suất xuất hiện **ít nhất 1 Dương tính Giả hoàn toàn ngẫu nhiên** trong 20 lần thử lên tới `1 - (0.95)^20 ≈ 64%`! Phải chọn 1 **Primary Metric** trước khi chạy hoặc hiệu chỉnh **Bonferroni / FDR (Benjamini-Hochberg)**.',
        explanation: 'Chống "p-hacking" bằng thiết kế Primary & Guardrail metrics rõ ràng từ đầu.',
        coreIdeaIds: ['statistics-experimental-reasoning.experiment'],
      },
      {
        id: 'statistics-experimental-reasoning.review.w1.08',
        prompt:
          'Phát biểu nào giải thích ĐÚNG nghĩa toán học của **Khoảng tin cậy 95% (95% Confidence Interval)** trong ước lượng tham số quần thể (ví dụ `chênh lệch chuyển đổi: +1.2% ± 0.4%`)?',
        answer:
          'Nếu lặp lại quy trình lấy mẫu và tính khoảng tin cậy này rất nhiều lần từ cùng một quần thể, **khoảng 95% các khoảng tạo ra sẽ chứa đúng giá trị tham số thực**; nếu khoảng tin cậy của độ chênh lệch **không chứa `0`**, giả thuyết rỗng bị bác bỏ ở mức 5%.',
        explanation: 'Khoảng tin cậy truyền tải đồng thời độ lớn hiệu ứng lẫn độ bất định của ước lượng — giá trị hơn hẳn một con số `p-value` trơ trọi.',
        coreIdeaIds: ['statistics-experimental-reasoning.sampling'],
      },
      {
        id: 'statistics-experimental-reasoning.review.w1.09',
        prompt:
          'Ý nghĩa thực tiễn của **Định lý Giới hạn Trung tâm (Central Limit Theorem — CLT)** đối với kỹ sư dữ liệu khi kiểm định trung bình trên dữ liệu người dùng không theo phân phối chuẩn?',
        answer:
          'Dù phân phối dữ liệu gốc bị lệch hay bất kỳ dạng nào (có phương sai hữu hạn), phân phối của **Giá trị trung bình mẫu (`Sample Mean`)** sẽ tiến dần tới **Phân phối Chuẩn** khi cỡ mẫu đủ lớn, cho phép dùng kiểm định z/t chuẩn hoặc kiểm chứng lại bằng **Bootstrap resampling**.',
        explanation: 'Kiểm tra thêm kích thước mẫu cần thiết khi dữ liệu gốc lệch quá nặng (skewness cực cao).',
        coreIdeaIds: ['statistics-experimental-reasoning.variation', 'statistics-experimental-reasoning.sampling'],
      },
      {
        id: 'statistics-experimental-reasoning.review.w1.10',
        prompt:
          'Tại sao trong thí nghiệm sản phẩm có **hiệu ứng mạng xã hội hoặc chia sẻ nội dung giữa user** (ví dụ tính năng mời bạn cùng học), việc **chia ngẫu nhiên theo từng User ID** dễ bị nhiễm bẩn (**Network Interference / Spillover**)?',
        answer:
          'Người ở nhóm Treatment tương tác trực tiếp với người ở nhóm Control làm thay đổi hành vi của Control (**vi phạm giả định SUTVA**); giải pháp là **Cluster Randomization** (chia theo trường/lớp/cụm mạng lưới hoặc theo thời gian Switchback).',
        explanation: 'Định nghĩa đúng đơn vị ngẫu nhiên (Randomization Unit) quyết định tính hợp lệ của thí nghiệm.',
        coreIdeaIds: ['statistics-experimental-reasoning.experiment'],
      },
    ],
    extraPractice: [
      {
        id: 'statistics-experimental-reasoning.practice.w1',
        title: 'Thiết kế Power Analysis, SRM Check & Phân tích Kết quả A/B Test Có Guardrails',
        instructions:
          'Viết một notebook/script Python mô phỏng A/B test cho trang đăng ký khóa học: (1) Tính cỡ mẫu tối thiểu cho baseline 8%, MDE tương đối +10%, alpha=0.05, power=0.80; (2) Thực hiện SRM Chi-square check phát hiện chia tỷ lệ lệch; (3) Tính Lift, 95% CI, Welch p-value trên cả Primary Metric (Conversion) và Guardrail Metric (Refund Rate / Page Load Latency).',
        sourceIds: [
          'src.nist-stat',
          'enrich.statistics.sampling',
          'enrich.statistics.experiment',
        ],
      },
    ],
  },
  {
    itemId: 'system-design-principles',
    extraExamples: [
      {
        title: 'Ước lượng Back-of-the-Envelope & Đặc tả Non-Functional Requirements (SLA / PACELC)',
        explanation:
          'Lượng hóa QPS đọc/ghi, lưu lượng băng thông và lựa chọn đồng bộ/bất đồng bộ rõ ràng theo PACELC trước khi vẽ kiến trúc phân tán.',
        language: 'yaml',
        code: `system: nexedu-learning-events
capacity_estimation:
  dau: 500000
  avg_events_per_user_day: 40
  avg_qps: 231 # (500k * 40) / 86400s
  peak_qps_3x: 700
  payload_bytes: 512
  daily_storage_gb: 9.5 # ~20M events * 512B

consistency_tradeoff_pacelc:
  ledger_and_payments: "PC/EC - Ưu tiên Consistency khi phân mảnh mạng lẫn lúc bình thường (Postgres ACID)"
  learning_progress_feed: "PA/EL - Ưu tiên Availability & Low Latency khi bình thường, đồng bộ eventual qua Kafka"`,
        expectedResult:
          'Cơ sở định lượng rõ ràng để chọn single Postgres + Kafka async outbox thay vì dựng cluster phân tán quá phức tạp ngay từ ngày đầu.',
      },
    ],
    extraReviewQuestions: [
      {
        id: 'system-design-principles.review.w1.01',
        prompt:
          'Theo định lý **CAP & PACELC**, tại sao ngay cả khi mạng hoàn toàn bình thường (KHÔNG có Partition), các hệ thống vẫn phải lựa chọn đánh đổi giữa **Latency (EL)** và **Consistency (EC)**?',
        answer:
          'Để đạt **Strong Consistency (EC)** trên mọi node replica khi ghi, node trưởng phải chờ đồng bộ xác nhận từ các node replica (quorum across AZ/region), làm **tăng Latency rõ rệt** so với ghi 1 node rồi nhân bản bất đồng bộ (**EL — Eventual Consistency**).',
        explanation: 'CAP chỉ nói về tình huống đứt mạng (hiếm), còn PACELC giải thích sự đánh đổi diễn ra 99.9% thời gian vận hành bình thường.',
        options: [
          'Do TCP cấm truyền dữ liệu nhanh nếu bật TLS',
          'Để đạt **Strong Consistency (EC)** trên mọi node replica khi ghi, node trưởng phải chờ đồng bộ xác nhận từ các node replica (quorum across AZ/region), làm **tăng Latency rõ rệt** so với ghi 1 node rồi nhân bản bất đồng bộ (**EL — Eventual Consistency**).',
          'Do RAM luôn chậm hơn ổ HDD',
          'Do CAP chứng minh mọi DB đều không lưu được dữ liệu',
        ],
        correctOption: 1,
        coreIdeaIds: ['sys.cap-tradeoff'],
      },
      {
        id: 'system-design-principles.review.w1.02',
        prompt:
          'Điểm khác biệt cốt lõi giữa hệ thống đạt **99.9% Availability ("Three Nines")** và **99.99% Availability ("Four Nines")** về mặt thời gian chết cho phép mỗi năm và kiến trúc tối thiểu?',
        answer:
          '**99.9%** cho phép ~8.76 giờ downtime/năm (có thể chịu khởi động/failover thủ công vừa phải), trong khi **99.99%** chỉ cho phép **~52.6 phút/năm** — đòi hỏi **Multi-AZ Active-Active/Auto-failover không downtime, zero-downtime migration và không có Single Point of Failure**.',
        explanation: 'Availability nối tiếp giảm theo tích (`A_total = A1 * A2`): phụ thuộc vào 5 service 99.9% đồng thời thì SLA thực chỉ còn `99.5%`.',
        options: [
          'Chênh nhau khoảng 5 phút mỗi năm và chỉ cần tăng RAM là đạt',
          '**99.9%** cho phép ~8.76 giờ downtime/năm (có thể chịu khởi động/failover thủ công vừa phải), trong khi **99.99%** chỉ cho phép **~52.6 phút/năm** — đòi hỏi **Multi-AZ Active-Active/Auto-failover không downtime, zero-downtime migration và không có Single Point of Failure**.',
          '99.99% chỉ cần chạy một server duy nhất cực mạnh',
          '99.9% không cho phép dùng Load Balancer',
        ],
        correctOption: 1,
        coreIdeaIds: ['system-design-principles.idea.availability'],
      },
      {
        id: 'system-design-principles.review.w1.03',
        prompt:
          'Tại sao giữ **Application Tier (API Servers) ở trạng thái Stateless** là điều kiện tiên quyết để **Auto-Scaling ngang (Horizontal Scale-Out)** hoạt động trơn tru?',
        answer:
          'Nếu mọi phiên làm việc hoặc file upload tạm nằm trên RAM/đĩa local của Pod 1, khi Load Balancer điều hướng request kế tiếp sang Pod 2 hoặc khi scale-in tắt bớt Pod, **user bị mất phiên/dữ liệu**; đẩy state ra ngoài (**Redis, Object Storage, Postgres**) giúp mọi Pod hoán đổi ngang hàng nhau.',
        explanation: 'Cân bằng tải Round-Robin/Least-Conn hiệu quả tối đa khi các server hoàn toàn stateless.',
        options: [
          'Nếu mọi phiên làm việc hoặc file upload tạm nằm trên RAM/đĩa local của Pod 1, khi Load Balancer điều hướng request kế tiếp sang Pod 2 hoặc khi scale-in tắt bớt Pod, **user bị mất phiên/dữ liệu**; đẩy state ra ngoài (**Redis, Object Storage, Postgres**) giúp mọi Pod hoán đổi ngang hàng nhau.',
          'Vì Stateless tự động loại bỏ nhu cầu có Database',
          'Vì Docker không cho phép ứng dụng tạo biến trong RAM',
          'Vì Horizontal scaling không hỗ trợ TCP',
        ],
        correctOption: 0,
        coreIdeaIds: ['sys.stateless-scalability'],
      },
      {
        id: 'system-design-principles.review.w1.04',
        prompt:
          'Trong hệ thống phân tán gọi chéo Service A -> Service B -> Service C, khi Service C bị chậm 15 giây nhưng A vẫn giữ **Retry vô điều kiện không có Backoff/Circuit Breaker**, thảm họa dây chuyền (**Cascading Failure / Retry Storm**) diễn ra ra sao?',
        answer:
          'Mỗi request timeout ở C lại bị B và A **nhân bội thêm 3x–9x lượt retry** dội ngược vào dịch vụ đang hấp hối, cạn kiệt thread pool từ C ngược lên B rồi sập cả A; bắt buộc phải áp dụng **Timeout chặt, Exponential Backoff + Jitter, Bulkhead và Circuit Breaker**.',
        explanation: 'Load Shedding và Backpressure bảo vệ phần lõi khỏi sập hoàn toàn dưới áp lực lỗi dây chuyền.',
        options: [
          'Service C tự động xử lý nhanh gấp 9 lần',
          'Mỗi request timeout ở C lại bị B và A **nhân bội thêm 3x–9x lượt retry** dội ngược vào dịch vụ đang hấp hối, cạn kiệt thread pool từ C ngược lên B rồi sập cả A; bắt buộc phải áp dụng **Timeout chặt, Exponential Backoff + Jitter, Bulkhead và Circuit Breaker**.',
          'TCP tự động chuyển toàn bộ traffic sang DNS',
          'Không cần Circuit Breaker nếu chạy trên cloud',
        ],
        correctOption: 1,
        coreIdeaIds: ['system-design-principles.idea.availability'],
      },
      {
        id: 'system-design-principles.review.w1.05',
        prompt:
          'So sánh chiến lược **Consistent Hashing** với **`hash(key) % N` truyền thống** khi chia dữ liệu lên cụm cache gồm `N` node và bổ sung thêm 1 node mới (`N + 1`): khác biệt thực tế là gì?',
        answer:
          '`hash(key) % N` làm **~90% dữ liệu bị đổi node mapping cùng lúc** (gây Cache Miss Storm dội về DB), còn **Consistent Hashing** chỉ phải di chuyển xấp xỉ **`1 / (N + 1)`** tập khóa kèm **Virtual Nodes** cân bằng tải đều.',
        explanation: 'Nền tảng của Redis Cluster, Dynamo-style KV stores và phân mảnh CDN/sharding.',
        coreIdeaIds: ['sys.stateless-scalability'],
      },
      {
        id: 'system-design-principles.review.w1.06',
        prompt:
          'Tại sao khi thiết kế hệ thống **Đọc cực nhiều / Ghi ít** (tỉ lệ 100:1 như Catalog Khóa học) lại bắt đầu tối ưu bằng **Cache + CDN + Read Replicas** trước thay vì vội vàng **Sharding Database**?',
        answer:
          '**Sharding Database** phá vỡ giao dịch ACID cross-shard, join SQL và làm vận hành phức tạp gấp bội (cần distributed IDs, resharding); trong khi **CDN + Redis + Read Replica** giải quyết phần lớn tải đọc với chi phí và độ phức tạp kỹ thuật thấp hơn nhiều.',
        explanation: 'Tiến hóa kiến trúc theo đúng nút thắt cổ chai thực tế, tránh premature distribution.',
        coreIdeaIds: ['sys.stateless-scalability', 'sys.cap-tradeoff'],
      },
      {
        id: 'system-design-principles.review.w1.07',
        prompt:
          'Khi đặt thêm Read Replica cho PostgreSQL để giảm tải đọc, lỗi trải nghiệm người dùng **"Read-Your-Own-Writes Violation"** xảy ra khi nào và sửa sao?',
        answer:
          'Học viên vừa cập nhật tên trên Leader xong thì trang chuyển hướng đọc ngay từ Read Replica bị **Replication Lag 200ms**, khiến user tưởng dữ liệu bị mất! Sửa bằng cách **đọc tạm từ Leader ngay sau ghi (Session stickiness/window)** hoặc trả state mới thẳng ở response `POST`/`PATCH`.',
        explanation: 'Replication Lag luôn tồn tại trong sao chép bất đồng bộ.',
        coreIdeaIds: ['sys.cap-tradeoff'],
      },
      {
        id: 'system-design-principles.review.w1.08',
        prompt:
          'Vai trò của **Message Queue / Event Bus (Kafka / RabbitMQ / SQS)** trong việc hấp thụ đột biến lưu lượng (**Traffic Spikes & Peak Shaving**)?',
        answer:
          'Tách luồng **nhận yêu cầu nhanh (nhận request -> đẩy vào queue -> trả 202 Accepted)** khỏi luồng **xử lý chậm nặng (gửi email, chấm điểm AI, xuất PDF)**, giúp Worker xử lý ở nhịp độ ổn định an toàn mà không đánh sập DB lúc cao điểm.',
        explanation: 'Tạo lớp đệm đàn hồi (Buffering) và cô lập lỗi giữa Producer và Consumer.',
        coreIdeaIds: ['sys.stateless-scalability', 'system-design-principles.idea.availability'],
      },
      {
        id: 'system-design-principles.review.w1.09',
        prompt:
          'Khi thiết kế kiến trúc chịu lỗi **Multi-Region / Multi-AZ**, tại sao sao chép dữ liệu **Synchronous** thường dùng giữa các **AZ gần nhau (< 2ms RTT)**, còn giữa hai **Region cách nửa vòng trái đất** hầu hết lại chọn **Asynchronous**?',
        answer:
          'Giới hạn tốc độ ánh sáng qua cáp quang tạo RTT `80–200ms+` xuyên lục địa; bắt mọi lệnh ghi chờ đồng bộ cross-region khiến API cực chậm và sẵn sàng tụt thảm hại khi cáp biển chập chờn.',
        explanation: 'Vật lý mạng quyết định ranh giới thực tế của giao dịch đồng bộ.',
        coreIdeaIds: ['sys.cap-tradeoff', 'system-design-principles.idea.availability'],
      },
      {
        id: 'system-design-principles.review.w1.10',
        prompt:
          'Trong một hệ thống đọc trung bình **p50 = 15ms** nhưng **p99 = 3.200ms**, vì sao một trang tổng hợp gọi tuần tự hoặc `Promise.all` đồng thời tới **10 microservice độc lập** có xác suất cao khiến đa số người dùng cảm thấy trang cực chậm (**Tail Latency Amplification**)?',
        answer:
          'Chỉ cần **1 trong 10 dịch vụ** rơi vào đuôi 1% chậm (`p99`), xác suất tổng ít nhất 1 cuộc gọi bị chậm là `1 - (0.99)^10 ≈ 9.6%` số lượt tải trang đều dính độ trễ 3.2 giây! Giải quyết bằng **Hedged Requests, Timeout chặt, Caching và Fallback/Degraded response**.',
        explanation: 'Hiệu ứng khuếch đại Tail Latency là lý do các hệ thống lớn theo dõi p95/p99 chứ không bao giờ nhìn Average Latency.',
        coreIdeaIds: ['system-design-principles.idea.availability'],
      },
    ],
    extraPractice: [
      {
        id: 'system-design-principles.practice.w1',
        title: 'Thiết kế Đặc tả Hệ thống Đọc/Ghi Quy mô 1M DAU (Capacity + PACELC + Resilience)',
        instructions:
          'Viết bản thiết kế kỹ thuật 1 trang cho tính năng **Bảng tin Tiến độ & Thống kê Học tập real-time**: (1) Tính QPS trung bình/đỉnh và dung lượng lưu trữ 1 năm; (2) Phân tích dữ liệu nào buộc **PC/EC** vs **PA/EL** theo PACELC; (3) Vẽ cơ chế phòng tránh Read-Your-Own-Writes lag, Cache Stampede và Retry Storm bằng Timeout + Circuit Breaker + Outbox.',
        sourceIds: [
          'src.official.martin-fowler-microservices',
          'enrich.more.system.cap',
          'enrich.more.system.pacelc',
          'enrich.more.system.reliability',
        ],
      },
    ],
  },
  {
    itemId: 'terraform-modules-workspaces',
    extraSources: ['wave1.tf.modules', 'wave1.tf.workspaces'],
    extraCoreIdeas: [
      {
        id: 'terraform-modules-workspaces.idea.plan-lifecycle',
        title: 'Remote State Locking, Pinning Versions & Plan-Before-Apply Workflow',
        explanation:
          'Tách rời state giữa Dev/Staging/Prod bằng Remote Backend cô lập (S3 + State Locking / Terraform Cloud) thay vì lạm dụng Workspace cho môi trường khác quyền; luôn ghim chặt `required_version` và phiên bản module/provider, kiểm tra kỹ `terraform plan` phát hiện tài nguyên có dấu `-/+` (**Force Replacement**) trước khi `apply`.',
        sourceIds: ['src.official.terraform', 'wave1.tf.modules', 'wave1.tf.workspaces'],
        outcomeIds: ['terraform-modules-workspaces.out.1', 'terraform-modules-workspaces.out.2'],
      },
    ],
    extraExamples: [
      {
        title: 'Gọi Reusable Module có Pinning Version & Remote State Backend An Toàn',
        explanation:
          'Cô lập state theo môi trường qua backend riêng, ghim `version` chặt và kiểm tra plan replacement trước khi chạy trên Production.',
        language: 'hcl',
        code: `terraform {
  required_version = ">= 1.9.0, < 2.0.0"

  backend "s3" {
    bucket       = "nexedu-tfstate-prod"
    key          = "network/ap-southeast-1/terraform.tfstate"
    region       = "ap-southeast-1"
    encrypt      = true
    use_lockfile = true
  }
}

module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "5.16.0"

  name = "nexedu-prod-vpc"
  cidr = "10.20.0.0/16"
}`,
        expectedResult:
          '`terraform plan` khóa state trong lúc chạy, ngăn 2 CI job ghi đè chéo nhau, và phát hiện sớm bất kỳ thay đổi xóa-tạo lại (`-/+`) ngoài ý muốn.',
      },
    ],
    extraReviewQuestions: [
      {
        id: 'terraform-modules-workspaces.review.w1.01',
        prompt:
          'Khi đọc output `terraform plan`, bạn thấy ký hiệu **`# aws_db_instance.main must be replaced (-/+)`** trên Production database chỉ vì vừa sửa một tham số `identifier`. Nguy cơ nếu bạn vội chạy `terraform apply` là gì?',
        answer:
          'Ký hiệu **`-/+` (Destroy and Create Replacement)** nghĩa là Terraform sẽ **XÓA BỎ hoàn toàn RDS Production cũ (mất dữ liệu nếu không có snapshot/prevent_destroy)** rồi mới tạo instance mới! Luôn bật **`lifecycle { prevent_destroy = true }`** trên DB stateful và đọc kỹ `plan`.',
        explanation: 'Dấu `~` là update in-place an toàn hơn, còn `-/+` hoặc `-` trên dữ liệu sống phải kiểm chứng cực kỳ cẩn thận.',
        options: [
          'Terraform chỉ đổi tên hiển thị trong Console không ảnh hưởng DB',
          'Ký hiệu **`-/+` (Destroy and Create Replacement)** nghĩa là Terraform sẽ **XÓA BỎ hoàn toàn RDS Production cũ (mất dữ liệu nếu không có snapshot/prevent_destroy)** rồi mới tạo instance mới! Luôn bật **`lifecycle { prevent_destroy = true }`** trên DB stateful và đọc kỹ `plan`.',
          'Terraform tự động migrate toàn bộ bảng sang DB mới trước khi xóa',
          'Nó chỉ xóa các biến output trong `.tfstate`',
        ],
        correctOption: 1,
        coreIdeaIds: ['terraform-modules-workspaces.idea.plan-lifecycle'],
      },
      {
        id: 'terraform-modules-workspaces.review.w1.02',
        prompt:
          'Vì sao **KHÔNG BAO GIỜ lưu tệp `terraform.tfstate` vào Git** và tại sao Remote Backend bắt buộc phải có **State Locking**?',
        answer:
          '1) `terraform.tfstate` thường chứa **Plaintext Secrets** (mật khẩu DB khởi tạo, private key, connection tokens) sẽ bị lộ nếu commit vào Git; 2) Thiếu **State Locking**, hai kỹ sư hoặc hai pipeline chạy `apply` cùng lúc sẽ **hỏng file state (Split State) và tạo tài nguyên trùng/lỗi**.',
        explanation: 'Lưu trong Encrypted Remote Backend với kiểm soát IAM chặt chẽ và lock tự động.',
        options: [
          'Vì Git chỉ hỗ trợ file dưới 1KB',
          '1) `terraform.tfstate` thường chứa **Plaintext Secrets** (mật khẩu DB khởi tạo, private key, connection tokens) sẽ bị lộ nếu commit vào Git; 2) Thiếu **State Locking**, hai kỹ sư hoặc hai pipeline chạy `apply` cùng lúc sẽ **hỏng file state (Split State) và tạo tài nguyên trùng/lỗi**.',
          'Vì Terraform chỉ đọc state từ ổ đĩa USB',
          'Vì State Locking tự động tăng tốc tải provider lên 10 lần',
        ],
        correctOption: 1,
        coreIdeaIds: ['terraform-modules-workspaces.idea.state', 'terraform-modules-workspaces.idea.plan-lifecycle'],
      },
      {
        id: 'terraform-modules-workspaces.review.w1.03',
        prompt:
          'Theo khuyến nghị chính thức của HashiCorp, khi nào **Terraform CLI Workspaces (`terraform workspace select ...`)** phù hợp, và khi nào nên **tách hẳn thư mục / State Backend riêng** cho Staging vs Production?',
        answer:
          'CLI Workspaces hợp để nhân bản nhanh nhiều bản sao kiến trúc giống nhau cho **tính năng thử nghiệm / branch preview cùng quyền hạn**; đối với **Staging vs Production có IAM, AWS Account, mạng và vòng đời thay đổi tách biệt**, nên **tách State Backend & thư mục riêng** để tránh nhầm lẫn tai hại lúc `apply`.',
        explanation: 'Giảm Blast Radius và rạch ròi quyền CI/CD deploy giữa Dev với Prod.',
        options: [
          'Dùng 1 file state duy nhất chung toàn công ty để tiết kiệm bucket S3',
          'CLI Workspaces hợp để nhân bản nhanh nhiều bản sao kiến trúc giống nhau cho **tính năng thử nghiệm / branch preview cùng quyền hạn**; đối với **Staging vs Production có IAM, AWS Account, mạng và vòng đời thay đổi tách biệt**, nên **tách State Backend & thư mục riêng** để tránh nhầm lẫn tai hại lúc `apply`.',
          'Luôn dùng CLI Workspace cho Production để bỏ qua bước `terraform plan`',
          'CLI Workspace tự động cô lập hai tài khoản AWS khác nhau bằng mật khẩu',
        ],
        correctOption: 1,
        coreIdeaIds: ['terraform-modules-workspaces.idea.state'],
      },
      {
        id: 'terraform-modules-workspaces.review.w1.04',
        prompt:
          'Rủi ro khi khai báo `module "eks" { source = "terraform-aws-modules/eks/aws" }` mà **KHÔNG ghim `version = "20.x.x"`** (hoặc ghim lỏng lẻo `>= 19.0`)?',
        answer:
          'Một ngày đẹp trời, `terraform init -upgrade` kéo về major version mới có thay đổi phá vỡ (**breaking input/resource address**), khiến `terraform plan` đòi xóa và tạo lại hàng loạt tài nguyên hạ tầng đang chạy!',
        explanation: 'Ghim cứng phiên bản module + commit file `.terraform.lock.hcl` vào Git để mọi thành viên và CI chạy cùng bộ provider.',
        options: [
          'Terraform sẽ từ chối tải module về máy',
          'Một ngày đẹp trời, `terraform init -upgrade` kéo về major version mới có thay đổi phá vỡ (**breaking input/resource address**), khiến `terraform plan` đòi xóa và tạo lại hàng loạt tài nguyên hạ tầng đang chạy!',
          'Module tự động biến đổi sang CloudFormation',
          'Không có rủi ro gì, bản mới nhất luôn an toàn tuyệt đối',
        ],
        correctOption: 1,
        coreIdeaIds: ['terraform-modules-workspaces.idea.modules', 'terraform-modules-workspaces.idea.plan-lifecycle'],
      },
      {
        id: 'terraform-modules-workspaces.review.w1.05',
        prompt:
          'Trong một Child Module dùng chung, **Output Values** kết hợp với **`sensitive = true`** có tác dụng thực tế gì?',
        answer:
          '`outputs` đóng vai trò **Public Return API** truyền ID/ARN/Endpoint từ module này (như VPC) sang module khác (như EKS/RDS), còn `sensitive = true` ẩn giá trị nhạy cảm khỏi terminal stdout/CI logs.',
        explanation: 'Tuy nhiên lưu ý `sensitive = true` KHÔNG mã hóa dữ liệu trong file `.tfstate`.',
        coreIdeaIds: ['terraform-modules-workspaces.idea.modules'],
      },
      {
        id: 'terraform-modules-workspaces.review.w1.06',
        prompt:
          'Vì sao nên ưu tiên **`for_each` (theo map/set có key định danh)** thay cho **`count` (theo chỉ số mảng `0, 1, 2`)** khi tạo nhiều subnet, IAM user hoặc bucket từ một danh sách?',
        answer:
          'Với `count`, nếu bạn xóa phần tử `[0]` ở đầu danh sách, toàn bộ phần tử sau bị **dịch index `[1]->[0], [2]->[1]`** khiến Terraform tưởng nhầm phải **xóa và tạo lại mọi resource còn lại**; **`for_each` định danh theo key ổn định** nên chỉ xóa đúng key bị gỡ bỏ.',
        explanation: 'Một trong những thói quen IaC quan trọng nhất tránh outage ngớ ngẩn.',
        coreIdeaIds: ['terraform-modules-workspaces.idea.modules'],
      },
      {
        id: 'terraform-modules-workspaces.review.w1.07',
        prompt:
          'Sự cố **Infrastructure Drift** xảy ra như thế nào và lệnh Terraform nào phát hiện được nó?',
        answer:
          'Khi ai đó vào Cloud Console **bấm tay sửa trực tiếp** Security Group hay tag, trạng thái thực tế trên cloud lệch khỏi `.tfstate` và mã nguồn HCL; chạy **`terraform plan` (refresh)** sẽ báo sự khác biệt (**Drift Detected**) và đề xuất đưa về trạng thái khai báo.',
        explanation: 'Cần chặn thao tác tay trên Production (ClickOps) và chạy drift detection định kỳ.',
        coreIdeaIds: ['terraform-modules-workspaces.idea.state', 'terraform-modules-workspaces.idea.plan-lifecycle'],
      },
      {
        id: 'terraform-modules-workspaces.review.w1.08',
        prompt:
          'Khi cần chuyển một resource sẵn có (hoặc refactor tên module từ `module.db` sang `module.rds_primary`) mà **KHÔNG muốn Terraform xóa đi tạo lại**, tính năng hiện đại từ Terraform 1.1+ nào giải quyết an toàn ngay trong code HCL?',
        answer:
          'Khai báo khối **`moved { from = ... to = ... }`** (hoặc **`import { ... }`** cho resource tạo ngoài Terraform trước đó) ngay trong Git để đồng đội review trong PR rồi Terraform cập nhật state không gián đoạn hạ tầng.',
        explanation: 'An toàn và kiểm soát phiên bản hơn rất nhiều so với gõ lệnh tay `terraform state mv`.',
        coreIdeaIds: ['terraform-modules-workspaces.idea.state', 'terraform-modules-workspaces.idea.plan-lifecycle'],
      },
      {
        id: 'terraform-modules-workspaces.review.w1.09',
        prompt:
          'Ranh giới kích thước lý tưởng khi thiết kế **Root Modules** trong kiến trúc lớn: tại sao không nhét toàn bộ VPC + RDS + Kubernetes + DNS + IAM toàn công ty vào một root module khổng lồ duy nhất?',
        answer:
          'Một state khổng lồ khiến **`plan`/`apply` chạy cực chậm**, tăng nguy cơ xung đột khóa state giữa các team và tăng **Blast Radius** — phân tách theo tầng thay đổi (**Network/Foundation ít đổi -> Data Tier -> App Services thay đổi thường xuyên**) an toàn hơn nhiều.',
        explanation: 'Dùng `data "terraform_remote_state"` hoặc SSM/Outputs để nối giữa các tầng một cách lỏng lẻo.',
        coreIdeaIds: ['terraform-modules-workspaces.idea.modules', 'terraform-modules-workspaces.idea.state'],
      },
      {
        id: 'terraform-modules-workspaces.review.w1.10',
        prompt:
          'Quy trình CI/CD GitOps chuẩn cho Terraform khi có Pull Request vs khi Merge vào nhánh chính nên tách biệt bước nào?',
        answer:
          'Trên Pull Request: tự động chạy `fmt -check`, `validate`, security scan (`tfsec`/`checkov`) và **`terraform plan` comment kết quả lên PR** để con người review; chỉ chạy **`terraform apply`** sau khi PR đã được approve và merge (dùng plan file đã ký/xác thực).',
        explanation: 'Loại bỏ cảnh chạy `terraform apply -auto-approve` từ laptop cá nhân lên môi trường thật.',
        coreIdeaIds: ['terraform-modules-workspaces.idea.plan-lifecycle'],
      },
    ],
    extraPractice: [
      {
        id: 'terraform-modules-workspaces.practice.w1',
        title: 'Thiết kế Reusable Network Module + Tách Env Remote State & Safe Refactor với Moved Block',
        instructions:
          'Tạo cấu trúc Terraform sạch gồm: (1) Child module `modules/service_bucket` dùng `for_each`, input `validation` block và output cấu hình; (2) Hai root environments `envs/staging` và `envs/prod` với remote backend prefix tách biệt + `.terraform.lock.hcl` + `required_version`; (3) Trình diễn refactor đổi tên module bằng khối `moved { ... }` đảm bảo `terraform plan` báo `0 to destroy`.',
        sourceIds: ['src.official.terraform', 'wave1.tf.modules', 'wave1.tf.workspaces'],
      },
    ],
  },
  {
    itemId: 'test-driven-development',
    extraSources: ['wave1.fowler.tdd', 'wave1.fowler.testdouble'],
    extraCoreIdeas: [
      {
        id: 'test-driven-development.idea.test-architecture',
        title: 'Test Behavior vs Implementation Details & Balanced Test Doubles',
        explanation:
          'Viết test bám sát **hành vi công khai (Public Behavior & Business Rules)** thay vì verify cứng từng lần gọi hàm nội bộ; ưu tiên dùng **Fake/In-Memory hoặc Testcontainers** cho tầng DB, dùng **Stub** cấp dữ liệu giả và chỉ dùng **Mock** kiểm tra tương tác ranh giới ngoài (như gửi email/webhook) để tránh bộ test gãy vụn mỗi lần refactor.',
        sourceIds: ['src.official.istqb', 'wave1.fowler.tdd', 'wave1.fowler.testdouble'],
        outcomeIds: ['tdd.outcome.cycle', 'tdd.outcome.test-doubles'],
      },
    ],
    extraExamples: [
      {
        title: 'Chu kỳ Red-Green-Refactor & Phân biệt State Verification (Fake) vs Mock',
        explanation:
          'Test hành vi hoàn tất khuyến mãi trên Fake Repository gọn sạch, chịu được refactor logic nội bộ mà không gãy test vô cớ.',
        language: 'typescript',
        code: `import assert from 'node:assert/strict';

interface CouponRepo {
  findByCode(code: string): { code: string; discountPct: number; active: boolean } | null;
}

class InMemoryCouponFake implements CouponRepo {
  private readonly store = new Map<string, { code: string; discountPct: number; active: boolean }>();
  seed(code: string, discountPct: number, active = true) {
    this.store.set(code, { code, discountPct, active });
  }
  findByCode(code: string) {
    return this.store.get(code) ?? null;
  }
}

export function applyCouponPrice(totalVnd: number, code: string, repo: CouponRepo): number {
  const coupon = repo.findByCode(code);
  if (!coupon || !coupon.active) return totalVnd;
  return Math.max(0, Math.round(totalVnd * (1 - coupon.discountPct / 100)));
}

// Bước Red -> Green: Test bám kết quả hành vi, không soi hàm private.
const repo = new InMemoryCouponFake();
repo.seed('SAVE20', 20, true);
assert.equal(applyCouponPrice(100_000, 'SAVE20', repo), 80_000);
assert.equal(applyCouponPrice(100_000, 'EXPIRED', repo), 100_000);`,
        expectedResult:
          'Khi refactor bên trong `applyCouponPrice` (như tách helper làm tròn), toàn bộ test vẫn xanh miễn là hành vi giá cuối không đổi.',
      },
    ],
    extraReviewQuestions: [
      {
        id: 'test-driven-development.review.w1.01',
        prompt:
          'Theo vòng lặp **Red - Green - Refactor**, vì sao bước **Red (viết test fail trước khi code tính năng)** lại tối quan trọng thay vì viết code xong hết rồi mới viết test minh họa?',
        answer:
          'Xác minh **bài test thực sự có khả năng phát hiện lỗi** (không bị assert nhầm hoặc luôn xanh dù logic thiếu); đồng thời ép lập trình viên thiết kế API/hàm dễ sử dụng từ góc độ người gọi trước khi sa đà vào chi tiết cài đặt.',
        explanation: 'Một test chưa từng thấy chuyển từ Đỏ sang Xanh không chứng minh được nó bảo vệ đúng điều kiện bạn nghĩ.',
        options: [
          'Vì CI sẽ xóa file nếu không có ít nhất 1 lần chạy đỏ',
          'Xác minh **bài test thực sự có khả năng phát hiện lỗi** (không bị assert nhầm hoặc luôn xanh dù logic thiếu); đồng thời ép lập trình viên thiết kế API/hàm dễ sử dụng từ góc độ người gọi trước khi sa đà vào chi tiết cài đặt.',
          'Để kéo dài thời gian viết code lên gấp đôi',
          'Vì bước Green không bao giờ cần refactor',
        ],
        correctOption: 1,
        coreIdeaIds: ['test.tdd-design-tool'],
      },
      {
        id: 'test-driven-development.review.w1.02',
        prompt:
          'Một đội viết 300 Unit Test dùng toàn **Strict Mock (`expect(helper).toHaveBeenCalledTimes(2).with(...)`)** kiểm tra mọi lời gọi hàm nội bộ. Hệ quả gì xảy ra khi đội muốn **Refactor cấu trúc hàm** mà giữ nguyên hoàn toàn hành vi đầu ra?',
        answer:
          'Hàng trăm test **gãy hàng loạt (Brittle Tests / Overspecification)** dù tính năng chạy hoàn toàn đúng! Vì test đã bị khóa chặt vào **chi tiết cài đặt** thay vì **hành vi đầu ra và trạng thái hợp đồng**.',
        explanation: 'Hạn chế mock quá sâu bên trong module; test qua public boundary.',
        options: [
          'Test chạy nhanh hơn 10 lần khi refactor',
          'Hàng trăm test **gãy hàng loạt (Brittle Tests / Overspecification)** dù tính năng chạy hoàn toàn đúng! Vì test đã bị khóa chặt vào **chi tiết cài đặt** thay vì **hành vi đầu ra và trạng thái hợp đồng**.',
          'Code tự động hết bug 100%',
          'Mock tự cập nhật code theo refactor',
        ],
        correctOption: 1,
        coreIdeaIds: ['test.mocks-vs-stubs', 'test-driven-development.idea.test-architecture'],
      },
      {
        id: 'test-driven-development.review.w1.03',
        prompt:
          'Theo phân loại kinh điển của Gerard Meszaros / Martin Fowler, điểm khác biệt giữa **Stub**, **Fake** và **Mock** là gì?',
        answer:
          '**Stub** trả về dữ liệu định sẵn để dẫn luồng test đi tiếp; **Fake** là bản cài đặt đơn giản nhưng hoạt động thật (như `InMemoryRepo` dùng `Map`); còn **Mock** đăng ký kỳ vọng trước và **assert xem nó có được gọi đúng số lần/tham số không**.',
        explanation: 'Chọn đúng loại Test Double giữ bộ test vừa nhanh vừa đáng tin cậy.',
        options: [
          'Ba tên gọi hoàn toàn đồng nghĩa cho việc gọi DB thật',
          '**Stub** trả về dữ liệu định sẵn để dẫn luồng test đi tiếp; **Fake** là bản cài đặt đơn giản nhưng hoạt động thật (như `InMemoryRepo` dùng `Map`); còn **Mock** đăng ký kỳ vọng trước và **assert xem nó có được gọi đúng số lần/tham số không**.',
          'Stub dùng cho Frontend, Fake dùng cho Python, Mock dùng cho Java',
          'Mock không bao giờ có bước verify lời gọi hàm',
        ],
        correctOption: 1,
        coreIdeaIds: ['test.mocks-vs-stubs'],
      },
      {
        id: 'test-driven-development.review.w1.04',
        prompt:
          'Trong trường hợp nào **KHÔNG nên áp đặt TDD máy móc theo từng hàm nhỏ** mà nên ưu tiên **Spike / Prototype trước hoặc Integration Test trước**?',
        answer:
          'Khi **khám phá công nghệ/API mới chưa rõ ràng** (làm Spike thăm dò trước rồi xóa/viết lại với TDD), hoặc kiểm tra **layout UI trực quan / glue code thuần kết nối framework** — nơi test tích hợp/E2E mang lại giá trị tin cậy cao hơn.',
        explanation: 'TDD là công cụ thiết kế và phản hồi nhanh, không phải giáo điều áp dụng cứng nhắc cho mọi tệp CSS/config.',
        options: [
          'Khi viết logic tính thuế, công thức tiền tệ phức tạp',
          'Khi **khám phá công nghệ/API mới chưa rõ ràng** (làm Spike thăm dò trước rồi xóa/viết lại với TDD), hoặc kiểm tra **layout UI trực quan / glue code thuần kết nối framework** — nơi test tích hợp/E2E mang lại giá trị tin cậy cao hơn.',
          'Khi làm các hệ thống thanh toán có độ rủi ro tài chính cao',
          'Không bao giờ có ngoại lệ; CSS và ảnh PNG cũng phải chạy TDD trước',
        ],
        correctOption: 1,
        coreIdeaIds: ['test.tdd-design-tool', 'test-driven-development.idea.test-architecture'],
      },
      {
        id: 'test-driven-development.review.w1.05',
        prompt:
          'Điều gì xảy ra nếu lập trình viên **liên tục bỏ qua bước Refactor (bước thứ 3)** sau khi test đã chuyển sang Xanh (`Green`)?',
        answer:
          'Code trùng lặp và hàm phình to tích tụ nhanh chóng (**Technical Debt**); mặc dù test vẫn xanh nhưng codebase trở nên khó đọc, khó mở rộng và chậm dần theo thời gian.',
        explanation: 'Nhờ có bộ test xanh làm lưới an toàn, bước Refactor mới thực hiện được tự tin mà chi phí thấp.',
        coreIdeaIds: ['test.tdd-design-tool'],
      },
      {
        id: 'test-driven-development.review.w1.06',
        prompt:
          'Tại sao câu nói **"Nếu viết Unit Test cho một class thấy quá khổ (phải setup 10 mocks)"** thường được coi là tín hiệu thiết kế (**Design Feedback**)?',
        answer:
          'Nó báo hiệu class đó đang **ôm quá nhiều trách nhiệm (vi phạm Single Responsibility)** hoặc trộn lẫn domain logic thuần túy với tác vụ I/O hệ thống! TDD ép tách **Pure Domain Core (Functional Core)** khỏi **Thin I/O Shell**.',
        explanation: 'Chữ "Driven" trong TDD nghĩa là test dẫn dắt thiết kế module lỏng lẻo, dễ ghép nối.',
        coreIdeaIds: ['test.tdd-design-tool', 'test-driven-development.idea.test-architecture'],
      },
      {
        id: 'test-driven-development.review.w1.07',
        prompt:
          'So sánh trường phái **Classicist (Chicago School)** và **Mockist (London School)** trong TDD khi kiểm thử một Use Case nghiệp vụ có nhiều domain entity?',
        answer:
          '**Chicago School** ưu tiên chạy thật các object domain/in-memory liên quan và chỉ stub I/O ranh giới ngoài (kiểm chứng qua trạng thái cuối); **London School** cô lập class đang test bằng mock mọi collaborator (kiểm chứng qua giao tiếp).',
        explanation: 'Kết hợp Chicago cho Domain Core và mock/contract test ở ranh giới microservice cho độ bền test cao.',
        coreIdeaIds: ['test.mocks-vs-stubs', 'test-driven-development.idea.test-architecture'],
      },
      {
        id: 'test-driven-development.review.w1.08',
        prompt:
          'Khi một hàm dùng **`new Date()`** hoặc **`Math.random()`** trực tiếp bên trong, vì sao test thường xuyên bị **Flaky (lúc pass lúc fail theo giờ/ngày)** và giải pháp TDD đơn giản nhất là gì?',
        answer:
          'Truyền **Clock (`now: () => Date`) hoặc Random/ID generator như một dependency** (Dependency Injection) vào hàm để kiểm soát thời gian cố định (ví dụ `2026-12-10T00:00:00Z`) khi test hết hạn/khuyến mãi.',
        explanation: 'Biến tính bất định thành đầu vào kiểm soát được 100%.',
        coreIdeaIds: ['test.tdd-design-tool', 'test.mocks-vs-stubs'],
      },
      {
        id: 'test-driven-development.review.w1.09',
        prompt:
          'Ý nghĩa của **Regression Test bằng TDD** mỗi khi phát hiện một Bug ngoài Production?',
        answer:
          'Trước khi sửa code, luôn viết một bài **test tái hiện đúng bug đó đang FAIL (Red)** -> sửa code cho test Xanh (Green) -> cam kết bug cũ **không bao giờ lặng lẽ quay lại** trong các lần refactor tương lai.',
        explanation: 'Biến mọi sự cố Production thành lớp miễn dịch vĩnh viễn cho hệ thống.',
        coreIdeaIds: ['test.tdd-design-tool'],
      },
      {
        id: 'test-driven-development.review.w1.10',
        prompt:
          'Vì sao chỉ số **`100% Line Code Coverage`** không đảm bảo logic nghiệp vụ không có bug (minh chứng bằng **Mutation Testing**)?',
        answer:
          'Có thể phủ 100% dòng code nhưng **quên assert giá trị trả về hoặc bỏ sót điều kiện biên `>=` vs `>`**! Nếu đổi dấu `>=` thành `>` (**Mutant**) mà bộ test vẫn xanh hết thì bộ test đó còn yếu dù coverage đạt 100%.',
        explanation: 'Chất lượng Assertions và kiểm tra biên quan trọng hơn con số coverage thuần túy.',
        coreIdeaIds: ['test-driven-development.idea.test-architecture'],
      },
    ],
    extraPractice: [
      {
        id: 'test-driven-development.practice.w1',
        title: 'Thực hành 5 Vòng Red-Green-Refactor cho Engine Tính Phí & Hoàn Học Phí (Injection Clock + Fake)',
        instructions:
          'Xây dựng hàm/class tính tiền hoàn khóa học theo ngày mua với ít nhất 5 rule biên (`<= 7 ngày & tiến độ < 20%`, quá hạn, ngày ranh giới múi giờ, coupon đã áp dụng, số tiền tối thiểu 0đ): viết từng test case FAIL trước -> implement tối thiểu -> refactor sạch dùng injected `Clock` và `InMemoryFake` (không mock nội bộ).',
        sourceIds: ['src.official.istqb', 'wave1.fowler.tdd', 'wave1.fowler.testdouble'],
      },
    ],
  },
  {
    itemId: 'web-accessibility-responsive',
    extraExamples: [
      {
        title: 'Nút & Modal Dialog Chuẩn A11y + Layout Responsive Không Gãy Reflow 320px',
        explanation:
          'Dùng phần tử ngữ nghĩa `<button>`, `aria-labelledby`, focus ring chuẩn `:focus-visible`, và CSS Grid/Flexbox tự gãy dòng để không tràn ngang ở 320px.',
        language: 'html',
        code: `<style>
  .card-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
    gap: 1rem;
  }
  .btn-primary {
    min-height: 44px;
    padding: 0.625rem 1rem;
  }
  .btn-primary:focus-visible {
    outline: 3px solid #0284c7;
    outline-offset: 2px;
  }
</style>

<section class="card-grid" aria-label="Danh sách bài học">
  <article>
    <h3>Bài 1: Ngữ nghĩa HTML &amp; Bàn phím</h3>
    <button type="button" class="btn-primary">Mở bài tập</button>
  </article>
</section>`,
        expectedResult:
          'Lưới card tự xếp 1 cột ở màn hình nhỏ 320px/375px (`scrollWidth <= clientWidth`), nút bấm đạt target tối thiểu 44px và hiện vòng focus rõ ràng khi nhấn `Tab`.',
      },
    ],
    extraReviewQuestions: [
      {
        id: 'web-accessibility-responsive.review.w1.01',
        prompt:
          'Một lập trình viên viết `<div class="btn" onClick={save}>Lưu</div>` thay vì `<button type="button">`. Ba khiếm khuyết **Accessibility (WCAG)** tự động phát sinh ngay lập tức là gì?',
        answer:
          '1) Không nhận được **Focus bằng phím `Tab`**; 2) Không kích hoạt được bằng phím **`Enter` hoặc `Space`**; 3) **Screen Reader** chỉ đọc là vùng chữ vô danh chứ không công bố vai trò là **Button**.',
        explanation: 'Luôn ưu tiên Native HTML Semantic (`<button>`, `<a>`, `<input>`, `<label>`) trước khi nghĩ tới ARIA.',
        options: [
          '`<div>` không nhận được style CSS `background-color`',
          '1) Không nhận được **Focus bằng phím `Tab`**; 2) Không kích hoạt được bằng phím **`Enter` hoặc `Space`**; 3) **Screen Reader** chỉ đọc là vùng chữ vô danh chứ không công bố vai trò là **Button**.',
          '`<button>` làm trình duyệt tải chậm hơn 5 giây',
          '`<div>` không chạy được trong React',
        ],
        correctOption: 1,
        coreIdeaIds: ['web-accessibility-responsive.semantics', 'web-accessibility-responsive.keyboard'],
      },
      {
        id: 'web-accessibility-responsive.review.w1.02',
        prompt:
          'Để đạt độ tương phản văn bản chuẩn **WCAG 2.1 Level AA**, tỷ lệ tương phản tối thiểu giữa chữ thường và nền (Normal Text) là bao nhiêu, và lỗi CSS nào gây mù thao tác cho người dùng bàn phím?',
        answer:
          'Chữ thường yêu cầu tối thiểu **`4.5:1`** (`3:1` cho chữ lớn/bold >= 18pt/14pt bold và UI borders); lỗi CSS phổ biến nhất là **`outline: none`** xóa mất focus ring mà không thay thế bằng **`:focus-visible`** rõ nét.',
        explanation: 'Dùng `:focus-visible` giúp không hiện viền thô khi click chuột nhưng hiển thị rõ ràng khi điều hướng bàn phím.',
        options: [
          'Tối thiểu `1.5:1` và luôn đặt `outline: none !important`',
          'Chữ thường yêu cầu tối thiểu **`4.5:1`** (`3:1` cho chữ lớn/bold >= 18pt/14pt bold và UI borders); lỗi CSS phổ biến nhất là **`outline: none`** xóa mất focus ring mà không thay thế bằng **`:focus-visible`** rõ nét.',
          'Tối thiểu `21:1` cho mọi pixel trên màn hình',
          'Không cần độ tương phản nếu đã dùng Dark Mode',
        ],
        correctOption: 1,
        coreIdeaIds: ['web-accessibility-responsive.keyboard'],
      },
      {
        id: 'web-accessibility-responsive.review.w1.03',
        prompt:
          'Theo tiêu chuẩn **WCAG 1.4.10 Reflow**, điều kiện kiểm chứng bắt buộc khi màn hình hẹp ở mức tương đương **`320px` CSS width** (hoặc zoom `400%` trên desktop `1280px`) đối với giao diện web đọc thông thường là gì?',
        answer:
          'Nội dung phải tự co giãn một chiều **không xuất hiện thanh cuộn ngang (`scrollWidth <= innerWidth`)** và **không bị cắt chữ / chồng lấn phần tử**, ngoại trừ các thành phần bản chất hai chiều như bảng dữ liệu lớn hay bản đồ.',
        explanation: 'Sử dụng `min(100%, ...)`, `flex-wrap: wrap` và tránh gán `width: 450px` cứng.',
        options: [
          'Bắt buộc thu nhỏ font-size xuống 6px cho vừa màn hình',
          'Nội dung phải tự co giãn một chiều **không xuất hiện thanh cuộn ngang (`scrollWidth <= innerWidth`)** và **không bị cắt chữ / chồng lấn phần tử**, ngoại trừ các thành phần bản chất hai chiều như bảng dữ liệu lớn hay bản đồ.',
          'Ẩn hoàn toàn menu lẫn nội dung chính ở 320px',
          'Chỉ hỗ trợ màn hình tối thiểu 1440px',
        ],
        correctOption: 1,
        coreIdeaIds: ['web-accessibility-responsive.reflow'],
      },
      {
        id: 'web-accessibility-responsive.review.w1.04',
        prompt:
          'Một **Modal Dialog** mở ra khi nhấn nút "Xóa lộ trình", nhưng người dùng chỉ dùng bàn phím nhấn `Tab` lại thấy focus chạy ra tận thanh header phía sau lớp phủ mờ. Hai yêu cầu bàn phím bắt buộc của Modal chuẩn A11y là gì?',
        answer:
          '1) **Focus Management & Focus Trap**: khi mở modal phải chuyển focus vào bên trong (và giữ vòng `Tab` tuần hoàn trong modal); 2) Nhấn **`Escape` để đóng modal** và **trả Focus về đúng nút đã mở modal** trước đó.',
        explanation: 'Dùng phần tử native `<dialog>` hoặc thư viện accessible (Radix UI / shadcn Dialog) xử lý sẵn trọn vẹn quy tắc này.',
        options: [
          'Vô hiệu hóa hoàn toàn bàn phím trên trang web',
          '1) **Focus Management & Focus Trap**: khi mở modal phải chuyển focus vào bên trong (và giữ vòng `Tab` tuần hoàn trong modal); 2) Nhấn **`Escape` để đóng modal** và **trả Focus về đúng nút đã mở modal** trước đó.',
          'Đặt `tabindex="999"` cho nút đóng modal',
          'Chỉ mở modal khi rê chuột hover',
        ],
        correctOption: 1,
        coreIdeaIds: ['web-accessibility-responsive.keyboard', 'web-accessibility-responsive.semantics'],
      },
      {
        id: 'web-accessibility-responsive.review.w1.05',
        prompt:
          'Vì sao dùng **chữ đơn vị `px` cứng** (hoặc `overflow: hidden` trên khung chiều cao cố định `height: 40px`) cho đoạn văn bản hay gây lỗi cắt chữ khi người dùng bật **cỡ chữ trình duyệt `200%`** (WCAG 1.4.4)?',
        answer:
          'Cỡ chữ `px` trên `html` ghi đè tùy chọn cỡ chữ mặc định của người dùng (trong khi **`rem` co giãn theo thiết lập trình duyệt**), còn `height: 40px` cứng kết hợp `overflow: hidden` cắt cụt văn bản khi font phóng to -> nên dùng **`rem` + `min-height`**.',
        explanation: 'Cho phép trang web thích ứng tự nhiên theo nhu cầu thị lực của từng người dùng.',
        coreIdeaIds: ['web-accessibility-responsive.reflow'],
      },
      {
        id: 'web-accessibility-responsive.review.w1.06',
        prompt:
          'Khi thiết kế nút bấm chỉ có **biểu tượng Icon** (như nút X đóng cửa sổ hoặc kính lúp Tìm kiếm không có chữ đi kèm), thuộc tính bắt buộc nào giúp Screen Reader đọc được ý nghĩa nút đó?',
        answer:
          'Gắn **`aria-label="Đóng hộp thoại"`** lên phần tử `<button>` đồng thời gắn **`aria-hidden="true"`** lên thẻ `<svg>` icon trang trí bên trong.',
        explanation: 'Tránh để trình đọc màn hình đọc câm "Button" hoặc đọc mã path SVG lộn xộn.',
        coreIdeaIds: ['web-accessibility-responsive.semantics'],
      },
      {
        id: 'web-accessibility-responsive.review.w1.07',
        prompt:
          'Sự khác nhau giữa **`aria-live="polite"`** và **`aria-live="assertive"`** khi thông báo trạng thái bất đồng bộ (như Toast "Đã lưu tiến độ" hoặc thông báo lỗi khẩn cấp) cho người dùng khiếm thị?',
        answer:
          '`polite` chờ Screen Reader đọc xong câu hiện tại mới đọc thông báo (phù hợp thông báo thành công/loading nhẹ); `assertive` ngắt ngang ngay lập tức (chỉ dùng cho cảnh báo lỗi/bảo mật nghiêm trọng).',
        explanation: 'Thẻ có `role="status"` mặc định là `polite`, còn `role="alert"` mặc định là `assertive`.',
        coreIdeaIds: ['web-accessibility-responsive.semantics'],
      },
      {
        id: 'web-accessibility-responsive.review.w1.08',
        prompt:
          'Vì sao **KHÔNG BAO GIỜ chỉ dựa vào Màu sắc duy nhất** (ví dụ ô input chỉ đổi viền xanh/đỏ, hoặc cột trạng thái chỉ chấm tròn xanh/đỏ không kèm chữ/biểu tượng) để truyền đạt lỗi hoặc trạng thái?',
        answer:
          'Khoảng 8% nam giới và nhiều người dùng màn hình đơn sắc/bộ lọc mù màu **không phân biệt được đỏ với xanh lá**; luôn kết hợp **Văn bản rõ ràng, Icon khác hình dạng hoặc `aria-invalid` + `aria-describedby`**.',
        explanation: 'Tuân thủ WCAG 1.4.1 Use of Color.',
        coreIdeaIds: ['web-accessibility-responsive.semantics'],
      },
      {
        id: 'web-accessibility-responsive.review.w1.09',
        prompt:
          'Trong **Mobile Touch Accessibility**, kích thước vùng chạm tối thiểu khuyến nghị cho nút bấm/link và cách hỗ trợ người nhạy cảm với chuyển động? ',
        answer:
          'Vùng chạm thực tế đạt tối thiểu **`44x44 CSS px`** (Apple HIG / WCAG AAA, tối thiểu 24x24 ở WCAG 2.2 AA) để tránh bấm nhầm bằng ngón tay; và tôn trọng **`@media (prefers-reduced-motion: reduce)`** để tắt animation xoay/trượt mạnh.',
        explanation: 'Giúp thao tác thoải mái trên điện thoại và tránh gây chóng mặt (vestibular disorders).',
        coreIdeaIds: ['web-accessibility-responsive.reflow', 'web-accessibility-responsive.keyboard'],
      },
      {
        id: 'web-accessibility-responsive.review.w1.10',
        prompt:
          'Tại sao không nên đặt thẻ **`tabindex` với giá trị dương (`tabindex="1"`, `tabindex="2"`)** trong HTML, còn ý nghĩa thật sự của **`tabindex="0"`** và **`tabindex="-1"`** là gì?',
        answer:
          '`tabindex > 0` làm đảo lộn thứ tự đọc tự nhiên theo DOM rất khó bảo trì! **`tabindex="0"`** đưa phần tử tùy chỉnh vào đúng luồng `Tab` tự nhiên của DOM, còn **`tabindex="-1"`** cho phép chuyển `element.focus()` bằng JS (như tiêu đề trang/heading khi mở route) mà không chen vào vòng `Tab`.',
        explanation: 'Sắp xếp thứ tự HTML DOM hợp lý thay vì dùng `tabindex` dương ép buộc.',
        coreIdeaIds: ['web-accessibility-responsive.keyboard'],
      },
    ],
    extraPractice: [
      {
        id: 'web-accessibility-responsive.practice.w1',
        title: 'Audit & Sửa lỗi A11y + Responsive Reflow 320px/1280px cho Một Trang Học Tập',
        instructions:
          'Chọn một trang UI có Header, Form tìm kiếm, Grid danh sách thẻ và Modal xác nhận: (1) Thử điều hướng 100% bằng bàn phím (`Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`) và vá mọi nút `<div onClick>`, thêm `:focus-visible` + `aria-label`; (2) Kiểm tra ở chiều rộng `320px` và `375px` đảm bảo `scrollWidth <= clientWidth` và vùng chạm >= 44px; (3) Thêm `@media (prefers-reduced-motion: reduce)`.',
        sourceIds: ['src.html-standard', 'src.wcag'],
      },
    ],
  },
  {
    itemId: 'web-platform-fundamentals',
    extraExamples: [
      {
        title: 'Event Delegation Chuẩn + Fetch với AbortController Timeout & JSON Validation',
        explanation:
          'Dùng Event Delegation gắn 1 listener duy nhất ở container thay cho 100 nút con, kết hợp `AbortController` hủy fetch cũ khi người dùng gõ tìm kiếm liên tục.',
        language: 'typescript',
        code: `export function bindTopicList(
  container: HTMLElement,
  onSelect: (topicId: string) => void,
) {
  // Event Delegation: tận dụng event bubbling, hoạt động ngay cả khi item được render thêm động.
  container.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null;
    const button = target?.closest<HTMLButtonElement>('button[data-topic-id]');
    if (!button) return;
    const topicId = button.dataset.topicId;
    if (topicId) onSelect(topicId);
  });
}

export async function fetchTopicJson(url: string, timeoutMs = 4000, signal?: AbortSignal) {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const combined = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
  const res = await fetch(url, { signal: combined });
  // Quan trọng: fetch chỉ reject khi mất mạng, KHÔNG tự reject với 404/500!
  if (!res.ok) throw new Error(\`HTTP error \${res.status}\`);
  return res.json() as Promise<unknown>;
}`,
        expectedResult:
          'Giảm tiêu tốn memory từ N listener xuống 1 listener duy nhất, hủy sạch request search lỗi thời tránh race condition, và bắt chính xác lỗi HTTP 4xx/5xx.',
      },
    ],
    extraReviewQuestions: [
      {
        id: 'web-platform-fundamentals.review.w1.01',
        prompt:
          'Bẫy kinh điển khi dùng Web **`fetch()` API** là viết `fetch(url).then(r => r.json()).catch(...)` và tin rằng `catch` sẽ bắt được mã lỗi `404 Not Found` hoặc `500 Internal Server Error`. Vì sao điều này SAI?',
        answer:
          '`fetch()` chỉ **reject Promise khi gặp lỗi mạng (network failure) hoặc bị `AbortController` hủy**, còn bất kỳ HTTP status `404`/`500` nào đều khiến Promise **resolve bình thường với `response.ok === false`**! Bắt buộc kiểm tra `if (!response.ok)` trước khi parse body.',
        explanation: 'Luôn kiểm tra `response.ok` và `Content-Type` trước khi gọi `response.json()`.',
        options: [
          'Vì `fetch()` chỉ chạy giao thức FTP',
          '`fetch()` chỉ **reject Promise khi gặp lỗi mạng (network failure) hoặc bị `AbortController` hủy**, còn bất kỳ HTTP status `404`/`500` nào đều khiến Promise **resolve bình thường với `response.ok === false`**! Bắt buộc kiểm tra `if (!response.ok)` trước khi parse body.',
          'Vì Promise trong JS không bao giờ chạy khối `.catch()`',
          'Vì server không bao giờ trả về mã 500 qua HTTPS',
        ],
        correctOption: 1,
        coreIdeaIds: ['web.lifecycle', 'web.events'],
      },
      {
        id: 'web-platform-fundamentals.review.w1.02',
        prompt:
          'Người dùng gõ nhanh `r` -> `re` -> `rea` -> `react` vào ô tìm kiếm. Request tìm chữ `"r"` chậm hơn lại trả kết quả về **sau** request `"react"`, làm danh sách gợi ý bỗng bị ghi đè sai thành kết quả của `"r"`. Kỹ thuật Web API chuẩn nào dập tắt lỗi **Race Condition** này?',
        answer:
          'Dùng **`AbortController`** (giữ controller của lần gõ trước và gọi **`controller.abort()`** trước khi gửi fetch mới) kết hợp Debounce — request cũ bị hủy ngay lập tức cả ở tầng mạng lẫn logic cập nhật DOM.',
        explanation: 'Nhớ bỏ qua riêng `error.name === "AbortError"` khi catch để không hiện thông báo lỗi giả cho user.',
        options: [
          'Dùng `setTimeout` 5 giây không cho người dùng gõ chữ thứ hai',
          'Dùng **`AbortController`** (giữ controller của lần gõ trước và gọi **`controller.abort()`** trước khi gửi fetch mới) kết hợp Debounce — request cũ bị hủy ngay lập tức cả ở tầng mạng lẫn logic cập nhật DOM.',
          'Lưu mọi kết quả tìm kiếm vào `sessionStorage` rồi lấy phần tử đầu tiên',
          'Ép trình duyệt chạy đồng bộ bằng `while(true)`',
        ],
        correctOption: 1,
        coreIdeaIds: ['web.events', 'web.lifecycle'],
      },
      {
        id: 'web-platform-fundamentals.review.w1.03',
        prompt:
          'Khi render trang web có `<script src="app.js">` đặt trong `<head>` mà **không có `defer` hay `type="module"`**, quá trình **Critical Rendering Path** bị ảnh hưởng tiêu cực thế nào?',
        answer:
          'Trình phân tích HTML phải **DỪNG TẠM THỜI việc dựng DOM (`parser-blocking`)** để chờ tải xong, biên dịch và thực thi hết `app.js`, khiến màn hình trắng kéo dài (**FCP/LCP chậm**); dùng **`defer`** cho phép tải song song và chạy sau khi HTML parse xong theo đúng thứ tự.',
        explanation: 'CSS mặc định cũng render-blocking nên cần giữ CSS tối giản, dùng `defer`/`type="module"` cho JS.',
        options: [
          'File JS chạy ngầm không bao giờ tải xuống được',
          'Trình phân tích HTML phải **DỪNG TẠM THỜI việc dựng DOM (`parser-blocking`)** để chờ tải xong, biên dịch và thực thi hết `app.js`, khiến màn hình trắng kéo dài (**FCP/LCP chậm**); dùng **`defer`** cho phép tải song song và chạy sau khi HTML parse xong theo đúng thứ tự.',
          'Trình duyệt tự động biến JS thành WebAssembly',
          '`<head>` không được phép chứa thẻ `<script>` theo chuẩn HTML5',
        ],
        correctOption: 1,
        coreIdeaIds: ['web.lifecycle'],
      },
      {
        id: 'web-platform-fundamentals.review.w1.04',
        prompt:
          'Hiệu ứng giật lag (**Layout Thrashing / Forced Synchronous Layout**) xảy ra khi viết vòng lặp đọc rồi ghi kích thước DOM liên tiếp (`for (el) { const h = el.offsetHeight; el.style.height = h + 10 + "px"; }`). Tại sao và cách sửa?',
        answer:
          'Mỗi lần **ghi style (`style.height = ...`) rồi ngay sau đó lại đọc layout (`offsetHeight`)** ép trình duyệt phải tính toán lại toàn bộ **Reflow ngay giữa vòng lặp** thay vì gom 1 lượt! Sửa bằng cách **đọc toàn bộ giá trị layout vào mảng trước, rồi mới ghi toàn bộ style sau** (hoặc dùng `transform`/`opacity` chạy trên GPU Compositor).',
        explanation: 'Ưu tiên animate `transform` và `opacity` để đạt mượt mà 60fps tránh Layout/Paint lại toàn trang.',
        options: [
          'Do CPU hết nhân xử lý JavaScript',
          'Mỗi lần **ghi style (`style.height = ...`) rồi ngay sau đó lại đọc layout (`offsetHeight`)** ép trình duyệt phải tính toán lại toàn bộ **Reflow ngay giữa vòng lặp** thay vì gom 1 lượt! Sửa bằng cách **đọc toàn bộ giá trị layout vào mảng trước, rồi mới ghi toàn bộ style sau** (hoặc dùng `transform`/`opacity` chạy trên GPU Compositor).',
          'Do `offsetHeight` trả về giá trị async Promise',
          'Do CSS Flexbox cấm thay đổi chiều cao qua JS',
        ],
        correctOption: 1,
        coreIdeaIds: ['web.css', 'web.lifecycle'],
      },
      {
        id: 'web-platform-fundamentals.review.w1.05',
        prompt:
          'Trên thẻ `<form>` HTML5, khi có nút `<button>` đặt bên trong form mà **KHÔNG ghi `type="button"`**, điều gì xảy ra mặc định khi người dùng click nút đó để mở một tooltip phụ?',
        answer:
          'Mặc định `type` của `<button>` bên trong `<form>` là **`"submit"`**! Click vào nút sẽ **submit toàn bộ form và reload lại trang** trừ khi khai báo tường minh `type="button"`.',
        explanation: 'Thói quen bắt buộc khi viết nút phụ bên trong hoặc có khả năng lồng trong form.',
        coreIdeaIds: ['web.semantic', 'web.events'],
      },
      {
        id: 'web-platform-fundamentals.review.w1.06',
        prompt:
          'Trong **DOM Event Propagation**, 3 pha lần lượt diễn ra khi người dùng click vào một nút con nằm sâu trong cây thẻ HTML là gì và `event.target` khác `event.currentTarget` ra sao?',
        answer:
          '1) **Capturing phase** (từ `window`/`document` xuống); 2) **Target phase**; 3) **Bubbling phase** (nổi ngược lên); **`event.target`** là phần tử thực sự bị click sâu nhất, còn **`event.currentTarget`** là phần tử đang gắn listener chạy callback.',
        explanation: 'Trong Event Delegation luôn kiểm tra `event.target.closest(selector)` thay vì nhầm sang `event.target` khi nút chứa icon `<span>`/`<svg>` bên trong.',
        coreIdeaIds: ['web.events'],
      },
      {
        id: 'web-platform-fundamentals.review.w1.07',
        prompt:
          'So sánh lợi ích thực tế của **Semantic HTML (`<header>`, `<nav>`, `<main>`, `<article>`, `<h1>..<h3>`)** so với xây cả trang toàn bằng `<div>`: đối tượng nào hưởng lợi trực tiếp?',
        answer:
          '1) **Screen Reader & Bàn phím** nhảy thẳng qua vùng `<nav>`, `<main>` (**Landmarks**); 2) **SEO / Công cụ tìm kiếm** hiểu đúng trọng tâm nội dung bài viết; 3) **Trình duyệt chế độ Reader Mode & LLM crawler** trích xuất sạch cấu trúc tài liệu.',
        explanation: 'Thứ tự Heading `<h1> -> <h2> -> <h3>` phải tuần tự logic chứ không chọn thẻ chỉ vì cỡ chữ to nhỏ.',
        coreIdeaIds: ['web.semantic', 'web.a11y'],
      },
      {
        id: 'web-platform-fundamentals.review.w1.08',
        prompt:
          'Sự khác nhau về phạm vi tồn tại, dung lượng và rủi ro giữa **`localStorage`**, **`sessionStorage`** và **Cookie** trong trình duyệt?',
        answer:
          '`localStorage` tồn tại vĩnh viễn theo Origin xuyên mọi tab (dễ bị XSS đọc); `sessionStorage` cô lập riêng theo từng Tab và mất khi đóng Tab; còn **Cookie** tự động gửi kèm mọi HTTP request tới Origin/Domain phù hợp (hỗ trợ `HttpOnly`/`Secure`/`SameSite`, giới hạn ~4KB).',
        explanation: 'Không lưu secret/JWT nhạy cảm trong `localStorage`; chỉ dùng cho preference nhẹ như theme hay draft không nhạy cảm.',
        coreIdeaIds: ['web.lifecycle'],
      },
      {
        id: 'web-platform-fundamentals.review.w1.09',
        prompt:
          'Trong CSS layout, khi nào **Flexbox** tự nhiên hơn và khi nào **CSS Grid** vượt trội hơn? Cho ví dụ tính năng **`grid-template-columns: repeat(auto-fit, minmax(260px, 1fr))`**.',
        answer:
          '**Flexbox** thiết kế cho bố cục **1 chiều** (hàng ngang header, nhóm nút cân chỉnh từng trục); **CSS Grid** thiết kế cho bố cục **2 chiều** (cả hàng lẫn cột thẳng hàng nhau). `repeat(auto-fit, minmax(260px, 1fr))` tạo lưới responsive **không cần viết media query thủ công**.',
        explanation: 'Kết hợp cả hai: Grid định hình khung trang/danh sách thẻ, Flexbox căn chỉnh chi tiết bên trong từng thẻ.',
        coreIdeaIds: ['web.css'],
      },
      {
        id: 'web-platform-fundamentals.review.w1.10',
        prompt:
          'Nguyên nhân hàng đầu khiến chỉ số **CLS (Cumulative Layout Shift)** tăng cao làm người dùng bấm nhầm nút quảng cáo hoặc link khác khi trang đang tải?',
        answer:
          'Thẻ `<img>`, video hoặc banner tải chậm **không khai báo trước `width`/`height` (hoặc `aspect-ratio`)**, hoặc chèn động thông báo lên trên nội dung có sẵn khiến toàn bộ phần chữ bên dưới bị **nhảy vị trí đột ngột** sau khi ảnh tải xong.',
        explanation: 'Luôn giữ chỗ trước (`aspect-ratio`, skeleton height ổn định) cho media và nội dung tải bất đồng bộ.',
        coreIdeaIds: ['web.css', 'web.lifecycle'],
      },
    ],
    extraPractice: [
      {
        id: 'web-platform-fundamentals.practice.w1',
        title: 'Xây dựng Searchable Semantic Card List với Event Delegation & AbortController (Zero Framework)',
        instructions:
          'Dùng HTML semantic (`<main>`, `<form>`, `<section>`, `<article>`), CSS Grid + `aspect-ratio` chống CLS và TypeScript thuần viết widget tìm kiếm khóa học: (1) Dùng `AbortController` hủy request tìm kiếm cũ tránh race condition và check `res.ok`; (2) Dùng 1 Event Delegation listener xử lý bookmark bài học với `closest("button[data-action]")`; (3) Đặt `<script type="module">` không block DOM parsing.',
        sourceIds: [
          'src.learn.web-semantic',
          'src.learn.web-layout',
          'src.mdn',
          'src.learn.web-fetch',
        ],
      },
    ],
  },
];
