export type CatalogLesson = {
  key: string;
  title: string;
  type: 'VIDEO' | 'ARTICLE';
  duration: number;
  content: string;
  videoId?: string;
  videoUrl?: string;
  isFree?: boolean;
};

export type CatalogSection = { key: string; title: string; lessons: CatalogLesson[] };

export type CatalogCourse = {
  slug: string;
  title: string;
  category: string;
  level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  description: string;
  targetAudience: string[];
  requirements: string[];
  outcomes: string[];
  outcomeLessonKeys: Record<string, string[]>;
  price: number;
  thumbnail: string;
  source: { playlistUrl: string; attribution: string; author: string; captionSource: string; reviewedAt: string };
  sections: CatalogSection[];
};

const reviewedAt = '2026-09-22';

const lessons = (prefix: string, videoId: string, topics: [string, string, string, string, string, string, string, string]): CatalogSection[] => [
  {
    key: `${prefix}-start`,
    title: 'Bắt đầu và mô hình nền tảng',
    lessons: [
      { key: `${prefix}-overview`, title: topics[0], type: 'VIDEO', duration: 900, videoId, videoUrl: `https://www.youtube.com/watch?v=${videoId}`, isFree: true, content: `Video nguồn công khai giới thiệu ${topics[0]}. Ghi chú học tập: xác định vấn đề, thuật ngữ chính và đầu ra cần đạt.` },
      { key: `${prefix}-setup`, title: topics[1], type: 'ARTICLE', duration: 720, isFree: true, content: `Bài đọc thực hành về ${topics[1]}. Người học chuẩn bị workspace, ghi lại giả định và kiểm tra một ví dụ tối thiểu.` },
    ],
  },
  {
    key: `${prefix}-core`,
    title: 'Kiến thức cốt lõi và ví dụ',
    lessons: [
      { key: `${prefix}-core-video`, title: topics[2], type: 'ARTICLE', duration: 1200, content: `Bài đọc minh họa ${topics[2]} bằng ví dụ có thể chạy lại. Tập trung vào quan hệ nguyên nhân và kết quả.` },
      { key: `${prefix}-core-article`, title: topics[3], type: 'ARTICLE', duration: 900, content: `Bài đọc ${topics[3]} với checklist kiểm tra, lỗi thường gặp và câu hỏi tự giải thích.` },
      { key: `${prefix}-core-practice`, title: topics[4], type: 'ARTICLE', duration: 1500, content: `Bài thực hành ${topics[4]}. Dừng ở từng bước, tự dự đoán output rồi đối chiếu.` },
    ],
  },
  {
    key: `${prefix}-apply`,
    title: 'Áp dụng, kiểm thử và tổng kết',
    lessons: [
      { key: `${prefix}-apply-article`, title: topics[5], type: 'ARTICLE', duration: 1000, content: `Bài đọc dự án ${topics[5]}; yêu cầu nêu input, invariant, failure mode và evidence cần lưu.` },
      { key: `${prefix}-apply-video`, title: topics[6], type: 'ARTICLE', duration: 1500, content: `Bài hướng dẫn ${topics[6]} và cách đọc kết quả khi có lỗi.` },
      { key: `${prefix}-capstone`, title: topics[7], type: 'ARTICLE', duration: 1800, content: `Capstone ${topics[7]}. Người học nộp artifact, mô tả trade-off và checklist tự review trước khi gửi.` },
    ],
  },
];

const source = (playlistUrl: string, attribution: string) => ({
  playlistUrl,
  attribution,
  author: attribution.split(' — ')[0],
  captionSource: 'youtube_public_caption',
  reviewedAt,
});

export const CANONICAL_COURSES: CatalogCourse[] = [
  {
    slug: 'nexedu-demo-free-course',
    title: 'HTML/CSS: Xây dựng website đầu tiên', category: 'Frontend Web', level: 'BEGINNER',
    description: 'Lộ trình từ cấu trúc HTML đến layout responsive, giúp người mới dựng được website có cấu trúc và giao diện rõ ràng.',
    targetAudience: ['Người mới học web', 'Sinh viên CNTT', 'Người chuyển ngành'], requirements: ['Máy tính có trình duyệt', 'Biết thao tác file cơ bản'],
    outcomes: ['Tạo trang HTML semantic', 'Dựng layout bằng Flexbox và Grid', 'Kiểm tra responsive bằng DevTools'],
    outcomeLessonKeys: {
      'Tạo trang HTML semantic': ['html-css-core-video'],
      'Dựng layout bằng Flexbox và Grid': ['html-css-core-practice'],
      'Kiểm tra responsive bằng DevTools': ['html-css-apply-article', 'html-css-apply-video'],
    }, price: 0,
    thumbnail: 'https://i.ytimg.com/vi/R6plN3FvzFY/hqdefault.jpg',
    source: source('https://www.youtube.com/playlist?list=PL_-VfJajZj0U9nEXa4qyfB4U5ZIYCMPlz', 'F8 Official — HTML, CSS từ Zero tới Hero'),
    sections: lessons('html-css', 'R6plN3FvzFY', ['Website hoạt động như thế nào?', 'Chuẩn bị workspace HTML/CSS', 'Cấu trúc semantic và accessibility', 'Đặt tên class và tổ chức file', 'Flexbox, Grid và spacing', 'Responsive theo breakpoint', 'DevTools và kiểm tra layout', 'Dựng landing page cá nhân']),
  },
  {
    slug: 'nexedu-javascript-foundations',
    title: 'JavaScript: Dữ liệu, DOM và bất đồng bộ', category: 'JavaScript', level: 'BEGINNER',
    description: 'Nắm biến, kiểu dữ liệu, function, DOM, event và async flow để viết được hành vi thực tế trên trình duyệt.',
    targetAudience: ['Người đã học HTML/CSS', 'Frontend beginner'], requirements: ['Hoàn thành HTML/CSS cơ bản'],
    outcomes: ['Đọc và sửa lỗi JavaScript', 'Tách logic thành function', 'Gọi API và xử lý trạng thái loading/error'],
    outcomeLessonKeys: {
      'Đọc và sửa lỗi JavaScript': ['javascript-apply-video'],
      'Tách logic thành function': ['javascript-core-video'],
      'Gọi API và xử lý trạng thái loading/error': ['javascript-apply-article', 'javascript-capstone'],
    }, price: 0,
    thumbnail: 'https://i.ytimg.com/vi/sB3lhdXMYBM/hqdefault.jpg',
    source: source('https://www.youtube.com/playlist?list=PL_-VfJajZj0VgpFpEVFzS5Z-lkXtBe-x5', 'F8 Official — JavaScript cơ bản'),
    sections: lessons('javascript', 'sB3lhdXMYBM', ['JavaScript trong ứng dụng web', 'Biến, kiểu dữ liệu và toán tử', 'Function, scope và dữ liệu', 'Array, object và reference', 'DOM, event và form', 'Promise, async/await và fetch', 'Debug bằng DevTools', 'Xây widget tìm kiếm có API']),
  },
  {
    slug: 'nexedu-react-hooks',
    title: 'React Hooks: State, Effect và dữ liệu', category: 'Frontend Web', level: 'INTERMEDIATE',
    description: 'Thực hành tư duy component, state, effect và data fetching để tạo UI React có trạng thái dễ kiểm soát.',
    targetAudience: ['Frontend developer junior', 'Người đã biết JavaScript'], requirements: ['Biết ES6 và npm', 'Đã làm một trang HTML/JS'],
    outcomes: ['Thiết kế component có trách nhiệm rõ', 'Dùng useState/useEffect đúng dependency', 'Xử lý loading, error và empty state'],
    outcomeLessonKeys: {
      'Thiết kế component có trách nhiệm rõ': ['react-hooks-core-practice'],
      'Dùng useState/useEffect đúng dependency': ['react-hooks-core-video', 'react-hooks-core-article'],
      'Xử lý loading, error và empty state': ['react-hooks-apply-article', 'react-hooks-apply-video'],
    }, price: 0,
    thumbnail: 'https://i.ytimg.com/vi/dU5zVJTPxHY/hqdefault.jpg',
    source: source('https://www.youtube.com/playlist?list=PLeS7aZkL6GOsHNoyeEpeL8B1PnbKoQD9m', 'Easy Frontend — Học React Hooks cơ bản'),
    sections: lessons('react-hooks', 'dU5zVJTPxHY', ['Tư duy component và render', 'Khởi tạo project React', 'useState và controlled input', 'useEffect và dependency', 'Tách component theo data flow', 'Fetch API và race condition', 'Kiểm thử trạng thái UI', 'Todo app có filter và persistence']),
  },
  {
    slug: 'nexedu-typescript-modeling',
    title: 'TypeScript: Mô hình hóa dữ liệu ứng dụng', category: 'TypeScript', level: 'INTERMEDIATE',
    description: 'Dùng type system để làm rõ domain model, boundary API và refactor JavaScript an toàn hơn.',
    targetAudience: ['JavaScript developer', 'Frontend/backend junior'], requirements: ['Biết JavaScript function/object', 'Có npm workspace'],
    outcomes: ['Viết type và interface cho domain', 'Thu hẹp union và xử lý null', 'Thiết kế DTO an toàn ở boundary'],
    outcomeLessonKeys: {
      'Viết type và interface cho domain': ['typescript-core-video'],
      'Thu hẹp union và xử lý null': ['typescript-core-article'],
      'Thiết kế DTO an toàn ở boundary': ['typescript-apply-article'],
    }, price: 0,
    thumbnail: 'https://i.ytimg.com/vi/sB3lhdXMYBM/hqdefault.jpg',
    source: source('https://www.youtube.com/playlist?list=PLncHg6Kn2JT5emvXmG6kgeGkrQjRqxsb4', 'Hỏi Dân IT — Tự học TypeScript cơ bản'),
    sections: lessons('typescript', 'sB3lhdXMYBM', ['TypeScript giải quyết vấn đề gì?', 'Compiler và tsconfig', 'Type, interface và generic', 'Union, narrowing và null safety', 'Mapped type và utility type', 'Typing API response', 'Refactor có compiler hỗ trợ', 'Thiết kế model cho catalog']),
  },
  {
    slug: 'nexedu-node-express-api',
    title: 'Node/Express: Xây dựng REST API', category: 'Backend', level: 'INTERMEDIATE',
    description: 'Từ HTTP request đến REST API có validation, middleware, error handling và phân quyền rõ ràng.',
    targetAudience: ['Backend beginner', 'Frontend muốn học server'], requirements: ['JavaScript bất đồng bộ', 'Biết JSON và HTTP cơ bản'],
    outcomes: ['Tạo route REST có schema validation', 'Tách controller/service', 'Thiết kế error và retry boundary'],
    outcomeLessonKeys: {
      'Tạo route REST có schema validation': ['node-express-core-article'],
      'Tách controller/service': ['node-express-core-video'],
      'Thiết kế error và retry boundary': ['node-express-apply-article'],
    }, price: 399000,
    thumbnail: 'https://i.ytimg.com/vi/CcSuYLjKW3g/hqdefault.jpg',
    source: source('https://www.youtube.com/playlist?list=PL_-VfJajZj0VatBpaXkEHK_UPHL7dW6I3', 'F8 Official — NodeJS & ExpressJS'),
    sections: lessons('node-express', 'CcSuYLjKW3g', ['Node runtime và request lifecycle', 'Khởi tạo Express project', 'Route, middleware và controller', 'Validation và status code', 'Service boundary và persistence', 'Error handling và logging', 'Auth header và authorization', 'Xây API quản lý khóa học']),
  },
  {
    slug: 'nexedu-fullstack-jwt',
    title: 'Fullstack: Xác thực JWT với Next/Nest', category: 'Fullstack', level: 'ADVANCED',
    description: 'Kết nối frontend và backend qua JWT, bảo vệ route, refresh session và xử lý lỗi trong ứng dụng fullstack.',
    targetAudience: ['Developer đã biết React/Node', 'Người xây sản phẩm SaaS'], requirements: ['React và TypeScript', 'Biết REST API'],
    outcomes: ['Thiết kế login/refresh flow', 'Bảo vệ route bằng role', 'Trace request qua frontend và backend'],
    outcomeLessonKeys: {
      'Thiết kế login/refresh flow': ['fullstack-jwt-core-video'],
      'Bảo vệ route bằng role': ['fullstack-jwt-core-article'],
      'Trace request qua frontend và backend': ['fullstack-jwt-apply-article'],
    }, price: 799000,
    thumbnail: 'https://i.ytimg.com/vi/fthiw89XG4s/hqdefault.jpg',
    source: source('https://www.youtube.com/watch?v=fthiw89XG4s', 'Hỏi Dân IT — Fullstack Next/Nest TypeScript JWT'),
    sections: lessons('fullstack-jwt', 'fthiw89XG4s', ['Kiến trúc fullstack và boundary', 'Tổ chức Next/Nest workspace', 'JWT access và refresh token', 'Guard, role và ownership', 'Form login và session state', 'API error contract', 'Debug cross-service request', 'Xây dashboard có phân quyền']),
  },
  {
    slug: 'nexedu-postgresql-querying',
    title: 'PostgreSQL: Dữ liệu quan hệ và truy vấn', category: 'Database', level: 'INTERMEDIATE',
    description: 'Thiết kế bảng, constraint, join, index và đọc EXPLAIN cho hệ thống backend đáng tin cậy.',
    targetAudience: ['Backend developer', 'Data-minded engineer'], requirements: ['Biết SQL cơ bản', 'Có terminal hoặc GUI database'],
    outcomes: ['Mô hình hóa quan hệ bằng constraint', 'Viết query join và aggregate', 'Đọc kế hoạch truy vấn để tìm bottleneck'],
    outcomeLessonKeys: {
      'Mô hình hóa quan hệ bằng constraint': ['postgresql-setup'],
      'Viết query join và aggregate': ['postgresql-core-video'],
      'Đọc kế hoạch truy vấn để tìm bottleneck': ['postgresql-apply-article'],
    }, price: 499000,
    thumbnail: 'https://i.ytimg.com/vi/OUlLQK_gN8k/hqdefault.jpg',
    source: source('https://www.youtube.com/watch?v=OUlLQK_gN8k', 'Trần Quốc Huy — Hiểu toàn bộ PostgreSQL'),
    sections: lessons('postgresql', 'OUlLQK_gN8k', ['PostgreSQL và transaction', 'Schema, table và constraint', 'SELECT, JOIN và aggregate', 'Index và tính toàn vẹn dữ liệu', 'Transaction, lock và isolation', 'EXPLAIN và query plan', 'Migration an toàn', 'Thiết kế schema cho LMS']),
  },
  {
    slug: 'nexedu-mysql-sql',
    title: 'MySQL: Thiết kế và truy vấn database', category: 'Database', level: 'BEGINNER',
    description: 'Lộ trình thực hành SQL trên MySQL từ bảng và CRUD đến join, index và báo cáo dữ liệu.',
    targetAudience: ['Người mới học database', 'Developer cần SQL thực dụng'], requirements: ['Biết khái niệm bảng và cột'],
    outcomes: ['Tạo schema có khóa chính/ngoại', 'Viết CRUD và báo cáo', 'Nhận diện query thiếu index'],
    outcomeLessonKeys: {
      'Tạo schema có khóa chính/ngoại': ['mysql-setup'],
      'Viết CRUD và báo cáo': ['mysql-core-video'],
      'Nhận diện query thiếu index': ['mysql-apply-article'],
    }, price: 299000,
    thumbnail: 'https://i.ytimg.com/vi/TslBGnENTFw/hqdefault.jpg',
    source: source('https://www.youtube.com/watch?v=TslBGnENTFw', 'Trần Quốc Huy — Hiểu toàn bộ MySQL Database'),
    sections: lessons('mysql', 'TslBGnENTFw', ['Database relational là gì?', 'Tạo bảng và kiểu dữ liệu', 'INSERT, UPDATE, DELETE', 'WHERE, ORDER BY và GROUP BY', 'JOIN và relationship', 'Index và EXPLAIN', 'Backup và migration', 'Báo cáo doanh thu khóa học']),
  },
  {
    slug: 'nexedu-git-collaboration',
    title: 'Git: Quản lý thay đổi và phối hợp', category: 'Developer Tools', level: 'BEGINNER',
    description: 'Nắm commit, branch, merge, conflict và workflow review để làm việc nhóm an toàn.',
    targetAudience: ['Sinh viên CNTT', 'Developer mới vào team'], requirements: ['Biết terminal cơ bản'],
    outcomes: ['Tạo commit dễ review', 'Xử lý branch và conflict', 'Dùng pull request để kiểm soát thay đổi'],
    outcomeLessonKeys: {
      'Tạo commit dễ review': ['git-core-video'],
      'Xử lý branch và conflict': ['git-core-article'],
      'Dùng pull request để kiểm soát thay đổi': ['git-apply-article', 'git-capstone'],
    }, price: 0,
    thumbnail: 'https://i.ytimg.com/vi/hzg7gKJ-pZs/hqdefault.jpg',
    source: source('https://www.youtube.com/playlist?list=PLncHg6Kn2JT6nWS9MRjSnt6Z-9Rj0pAlo', 'Hỏi Dân IT — Git siêu căn bản'),
    sections: lessons('git', 'hzg7gKJ-pZs', ['Git giải quyết vấn đề gì?', 'Cài đặt và repository', 'Commit, log và diff', 'Branch và merge', 'Conflict và cách phục hồi', 'Remote, pull và push', 'Review và commit hygiene', 'Thiết lập workflow cho nhóm']),
  },
  {
    slug: 'nexedu-web-security',
    title: 'Bảo mật web: Nhận diện và phòng tránh lỗi', category: 'Security', level: 'ADVANCED',
    description: 'Nhận diện các lớp rủi ro web phổ biến và thiết kế boundary phòng vệ trong ứng dụng thực tế.',
    targetAudience: ['Developer đã làm web', 'QA và technical lead'], requirements: ['Biết HTTP, session và REST'],
    outcomes: ['Phân loại OWASP Top 10', 'Bảo vệ input, session và authorization', 'Viết checklist security review'],
    outcomeLessonKeys: {
      'Phân loại OWASP Top 10': ['web-security-core-video'],
      'Bảo vệ input, session và authorization': ['web-security-core-article', 'web-security-apply-article', 'web-security-apply-video'],
      'Viết checklist security review': ['web-security-capstone'],
    }, price: 699000,
    thumbnail: 'https://i.ytimg.com/vi/sB3lhdXMYBM/hqdefault.jpg',
    source: source('https://www.youtube.com/playlist?list=PLu9yx0lLtsRiaeIQ-yn0huBD3YKgJ6wzC', 'Cookie Hân Hoan — OWASP Top 10 Vulnerabilities'),
    sections: lessons('web-security', 'sB3lhdXMYBM', ['Threat model cho web app', 'OWASP Top 10 overview', 'Input validation và XSS', 'Authentication và session', 'Authorization và IDOR', 'Secrets, logging và privacy', 'Security testing trong CI', 'Review security cho API LMS']),
  },
];
