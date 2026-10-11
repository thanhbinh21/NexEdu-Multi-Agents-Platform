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
  completionChecks: Record<string, {
    criterion: string;
    prompt: string;
    choices: Array<{ key: string; text: string }>;
    correctKey: string;
    rationale: string;
  }>;
  integrationCheck?: {
    criterion: string;
    prompt: string;
    choices: Array<{ key: string; text: string }>;
    correctKey: string;
    rationale: string;
  };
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
    completionChecks: {
      'Tạo trang HTML semantic': { criterion: 'Chọn cấu trúc HTML biểu đạt đúng landmark và quan hệ nhãn với điều khiển form.', prompt: 'Form đăng ký có tiêu đề, điều hướng chính, nội dung và email input. Cấu trúc nào giúp assistive technology nhận đúng vùng và tên trường?', choices: [{ key: 'A', text: 'Dùng main, nav, heading theo cấp và label for trỏ đúng id của input.' }, { key: 'B', text: 'Dùng div cho mọi vùng và placeholder làm tên duy nhất của input.' }, { key: 'C', text: 'Dùng heading chỉ vì cỡ chữ, bỏ label vì input đã có type=email.' }], correctKey: 'A', rationale: 'Semantic landmarks và label liên kết bằng for/id cung cấp cấu trúc và tên trường bền vững.' },
      'Dựng layout bằng Flexbox và Grid': { criterion: 'Chọn CSS Grid cho bố cục cần kiểm soát đồng thời hàng và cột.', prompt: 'Trang cần lưới thẻ có nhiều cột bằng nhau, tự xuống hàng theo chiều rộng container. Cách nào phù hợp nhất?', choices: [{ key: 'A', text: 'Đặt position:absolute cho từng thẻ rồi tự tính tọa độ.' }, { key: 'B', text: 'Dùng CSS Grid với repeat, minmax và auto-fit/auto-fill.' }, { key: 'C', text: 'Dùng một hàng Flexbox cố định và bật overflow ngang.' }], correctKey: 'B', rationale: 'Grid mô hình hóa hai chiều; minmax cùng auto-fit/auto-fill cho phép cột thích ứng với container.' },
      'Kiểm tra responsive bằng DevTools': { criterion: 'Kiểm tra layout ở viewport hẹp và xác định nguyên nhân overflow bằng DevTools.', prompt: 'Ở viewport 360px, trang xuất hiện thanh cuộn ngang. Bước kiểm tra nào cho evidence tốt nhất trước khi sửa CSS?', choices: [{ key: 'A', text: 'Giảm font toàn trang cho tới khi thanh cuộn biến mất.' }, { key: 'B', text: 'Thêm overflow:hidden lên body để che phần tràn.' }, { key: 'C', text: 'Dùng responsive mode, tìm phần tử có bounding box vượt viewport rồi kiểm tra width, min-width và breakpoint.' }], correctKey: 'C', rationale: 'Tìm phần tử gây tràn trong viewport đại diện giúp sửa constraint gốc thay vì che lỗi.' },
    },
    integrationCheck: { criterion: 'Tạo trang vừa có semantic landmarks, layout thích ứng và kiểm tra được ở viewport hẹp.', prompt: 'Portfolio cần vùng điều hướng/nội dung có landmark, card layout hai chiều và không overflow trên điện thoại. Cách triển khai và xác nhận nào phù hợp?', choices: [{ key: 'A', text: 'Dùng semantic nav/main, Grid với minmax và kiểm tra phần tử tràn trong DevTools responsive mode.' }, { key: 'B', text: 'Dùng div tuyệt đối cho mọi card, rồi đặt overflow:hidden trên body.' }, { key: 'C', text: 'Dùng placeholder làm nhãn và kiểm tra trang chỉ ở desktop rộng.' }], correctKey: 'A', rationale: 'Giải pháp ghép semantic structure, responsive grid và kiểm tra viewport đúng với ba outcome.' },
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
    completionChecks: {
      'Đọc và sửa lỗi JavaScript': { criterion: 'Dùng reproduction và debugger để cô lập biểu thức sai, rồi xác nhận test biên.', prompt: 'Một hàm trả tổng nhưng với [2, 3] lại trả -1. DevTools cho thấy nhánh cộng đang chạy `return left - right`. Sửa nào khớp lỗi và cần được xác nhận bằng test?', choices: [{ key: 'A', text: 'Đổi toán tử thành + và kiểm tra cả input rỗng lẫn [2, 3].' }, { key: 'B', text: 'Bọc kết quả trong String để giao diện không hiện số âm.' }, { key: 'C', text: 'Thêm setTimeout trước return để tránh race condition.' }], correctKey: 'A', rationale: 'Sai khác tái hiện nằm ở toán tử; test input biên xác nhận sửa đúng phạm vi.' },
      'Tách logic thành function': { criterion: 'Tách một phép biến đổi thuần thành function có input/output rõ và test độc lập.', prompt: 'Handler form vừa đọc DOM, kiểm tra email, vừa dựng payload và gọi API. Thay đổi nào cải thiện khả năng test logic mà không trộn side effect?', choices: [{ key: 'A', text: 'Chuyển toàn bộ handler thành một callback dài hơn để chỉ có một nơi gọi.' }, { key: 'B', text: 'Tách hàm validateEmail(input) thuần, trả kết quả rõ; handler giữ DOM và request.' }, { key: 'C', text: 'Đọc document.querySelector bên trong mọi helper để khỏi truyền tham số.' }], correctKey: 'B', rationale: 'Hàm thuần với input/output tường minh có thể test độc lập; DOM và network vẫn ở boundary.' },
      'Gọi API và xử lý trạng thái loading/error': { criterion: 'Phân biệt HTTP error với network success và đưa UI về state có thể recovery.', prompt: 'Widget dùng fetch nhận HTTP 500 nhưng promise vẫn resolve. Cách xử lý nào không báo nhầm thành công và giữ được recovery?', choices: [{ key: 'A', text: 'Parse JSON rồi luôn render success vì fetch đã resolve.' }, { key: 'B', text: 'Nuốt lỗi trong catch để người dùng không thấy thông báo.' }, { key: 'C', text: 'Kiểm tra response.ok, chuyển sang error state khi false, và luôn kết thúc loading trong finally.' }], correctKey: 'C', rationale: 'fetch chỉ reject cho lỗi transport; response.ok phải được kiểm tra để xử lý HTTP failure.' },
    },
    integrationCheck: { criterion: 'Tích hợp function thuần, debug theo reproduction và async state đúng cho widget tìm kiếm.', prompt: 'Widget tìm kiếm nhận query, gọi API và render kết quả. Thiết kế nào vừa test được logic vừa không coi HTTP 500 là success?', choices: [{ key: 'A', text: 'Gộp DOM, fetch và parse vào handler; render success khi promise resolve.' }, { key: 'B', text: 'Tách parse/query helper thuần, kiểm tra response.ok, và chuyển loading về error state có retry.' }, { key: 'C', text: 'Dùng timeout cố định rồi hiển thị dữ liệu cũ như kết quả mới.' }], correctKey: 'B', rationale: 'Widget chuyển logic thuần có thể kiểm tra độc lập và giữ đúng lỗi HTTP cùng recovery state.' },
    thumbnail: 'https://i.ytimg.com/vi/sB3lhdXMYBM/hqdefault.jpg',
    source: source('https://www.youtube.com/playlist?list=PL_-VfJajZj0VgpFpEVFzS5Z-lkXtBe-x5', 'F8 Official — JavaScript cơ bản'),
    sections: lessons('javascript', 'sB3lhdXMYBM', ['JavaScript trong ứng dụng web', 'Biến, kiểu dữ liệu và toán tử', 'Function, scope và dữ liệu', 'Array, object và reference', 'DOM, event và form', 'Promise, async/await và fetch', 'Debug bằng DevTools', 'Xây widget tìm kiếm có API']),
  },
  {
    slug: 'nexedu-react-hooks',
    title: 'React Hooks: State, Effect và dữ liệu', category: 'Frontend Web', level: 'INTERMEDIATE',
    description: 'Thực hành tư duy component, state, effect và data fetching để tạo UI React có trạng thái dễ kiểm soát.',
    targetAudience: ['Frontend developer junior', 'Người đã biết JavaScript'], requirements: ['Biết ES6 và npm', 'Đã làm một trang HTML/JS'],
    outcomes: ['Thiết kế component có trách nhiệm rõ', 'Dùng useState/useEffect đúng dependency', 'Xử lý loading, error và empty state', 'Bảo vệ UI khỏi response async không còn thuộc context hiện hành'],
    outcomeLessonKeys: {
      'Thiết kế component có trách nhiệm rõ': ['react-hooks-core-practice'],
      'Dùng useState/useEffect đúng dependency': ['react-hooks-core-video', 'react-hooks-core-article'],
      'Xử lý loading, error và empty state': ['react-hooks-apply-video'],
      'Bảo vệ UI khỏi response async không còn thuộc context hiện hành': ['react-hooks-apply-article'],
    }, price: 0,
    completionChecks: {
      'Thiết kế component có trách nhiệm rõ': { criterion: 'Tách UI theo responsibility và data flow mà không phân mảnh component tùy tiện.', prompt: 'Todo item có checkbox, nội dung, trạng thái hoàn tất và nút xóa. Thiết kế nào giữ trách nhiệm và luồng dữ liệu rõ?', choices: [{ key: 'A', text: 'Mỗi span và icon thành component riêng dù không có behavior hoặc tái sử dụng.' }, { key: 'B', text: 'TodoItem nhận item và callback onToggle/onDelete; component cha giữ collection state.' }, { key: 'C', text: 'Mỗi TodoItem tự fetch và sở hữu một bản sao toàn bộ danh sách.' }], correctKey: 'B', rationale: 'Item sở hữu cách trình bày một mục; state danh sách ở cha giúp các thao tác cập nhật cùng một nguồn.' },
      'Dùng useState/useEffect đúng dependency': { criterion: 'Khai báo state React và đầy đủ reactive dependencies để effect đồng bộ đúng dữ liệu hiện hành.', prompt: 'Effect tải profile theo userId nhưng dependency array rỗng. Khi userId đổi, request không chạy lại. Sửa đúng là gì?', choices: [{ key: 'A', text: 'Gọi setState trong render để profile luôn tải lại.' }, { key: 'B', text: 'Bỏ dependency array để chạy sau mọi render, kể cả khi không đổi userId.' }, { key: 'C', text: 'Đưa userId vào dependency array và xử lý cleanup cho request cũ nếu cần.' }], correctKey: 'C', rationale: 'userId là reactive value được effect đọc nên cần là dependency; cleanup tránh response cũ ghi state.' },
      'Xử lý loading, error và empty state': { criterion: 'Biểu diễn riêng request đang chạy, lỗi, thành công rỗng và thành công có dữ liệu.', prompt: 'API trả 200 với danh sách rỗng. UI nên hiển thị gì để người dùng phân biệt trường hợp này với lỗi mạng?', choices: [{ key: 'A', text: 'Empty state có mô tả chưa có kết quả và hành động khám phá hoặc tạo mới phù hợp.' }, { key: 'B', text: 'Thông báo lỗi chung và nút thử lại như khi server không truy cập được.' }, { key: 'C', text: 'Spinner vô hạn vì không có phần tử để render.' }], correctKey: 'A', rationale: '200 với danh sách rỗng là success-empty; nguyên nhân và hành động khác error state.' },
      'Bảo vệ UI khỏi response async không còn thuộc context hiện hành': { criterion: 'Ngăn response của query/user cũ cập nhật state thuộc context mới.', prompt: 'Search request cho “react” gửi trước “redux” nhưng hoàn tất sau. Cách nào giữ kết quả đúng query hiện tại?', choices: [{ key: 'A', text: 'Render response hoàn thành cuối cùng vì đó là dữ liệu mới nhất theo thời gian.' }, { key: 'B', text: 'Gắn query/request identity và chỉ commit response còn khớp context hiện tại; có thể abort request cũ.' }, { key: 'C', text: 'Luôn lấy phần tử đầu tiên của response để bỏ qua khác biệt query.' }], correctKey: 'B', rationale: 'Completion order không biểu diễn intent; kiểm tra request identity chặn stale response.' },
    },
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
    completionChecks: {
      'Viết type và interface cho domain': { criterion: 'Mô hình hóa trạng thái domain bằng type rõ ràng thay vì các boolean tùy ý.', prompt: 'Kết quả thanh toán có success kèm receipt hoặc failure kèm errorCode. Kiểu nào buộc caller xử lý đúng từng trạng thái?', choices: [{ key: 'A', text: 'Discriminated union `{ kind: "success"; receipt: Receipt } | { kind: "failure"; errorCode: string }`.' }, { key: 'B', text: 'Một interface có receipt và errorCode đều optional cùng boolean `ok`.' }, { key: 'C', text: 'Dùng `any` vì dữ liệu đến từ API nên compiler không cần kiểm tra.' }], correctKey: 'A', rationale: 'Discriminant giúp narrowing và loại các tổ hợp trạng thái không hợp lệ.' },
      'Thu hẹp union và xử lý null': { criterion: 'Narrow discriminated union và kiểm tra null trước khi truy cập field.', prompt: 'API trả `Result | null`, trong đó Result là success có data hoặc failure có message. Đoạn xử lý nào an toàn?', choices: [{ key: 'A', text: 'Ép `result as Success` rồi đọc data cho mọi response.' }, { key: 'B', text: 'Kiểm tra result khác null, sau đó xét kind trước khi đọc data hoặc message.' }, { key: 'C', text: 'Dùng optional chaining và coi undefined là success.' }], correctKey: 'B', rationale: 'Null check và discriminant narrowing chứng minh field tồn tại trước khi dùng.' },
      'Thiết kế DTO an toàn ở boundary': { criterion: 'Xác thực dữ liệu runtime từ boundary trước khi chuyển thành domain DTO.', prompt: 'TypeScript khai báo response API là User, nhưng JSON bên ngoài có thể thiếu role hoặc sai kiểu. Boundary nên làm gì?', choices: [{ key: 'A', text: 'Dùng type assertion `as User`; compiler sẽ xác thực JSON lúc runtime.' }, { key: 'B', text: 'Chỉ kiểm tra object truthy rồi chuyển thẳng vào domain.' }, { key: 'C', text: 'Nhận dữ liệu là unknown, validate schema runtime rồi tạo DTO đã kiểm chứng.' }], correctKey: 'C', rationale: 'TypeScript không kiểm tra payload runtime; schema validation xác nhận shape trước khi vào domain.' },
    },
    integrationCheck: { criterion: 'Parse payload chưa tin cậy thành discriminated domain result và xử lý failure/null exhaustively.', prompt: 'Endpoint nhận JSON chưa tin cậy và trả success có User hoặc failure có errorCode. Cách thiết kế nào tận dụng type safety tại runtime lẫn compile time?', choices: [{ key: 'A', text: 'Ép JSON thành User và để undefined field lỗi ở component.' }, { key: 'B', text: 'Dùng unknown, validate schema, rồi trả discriminated union để caller narrow success/failure.' }, { key: 'C', text: 'Đặt mọi field optional trong một interface và bỏ null check.' }], correctKey: 'B', rationale: 'Runtime validation xác nhận input; discriminated union cho phép xử lý từng nhánh an toàn.' },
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
      'Tách controller/service': ['node-express-core-practice'],
      'Thiết kế error và retry boundary': ['node-express-apply-article'],
    }, price: 399000,
    completionChecks: {
      'Tạo route REST có schema validation': { criterion: 'Validate payload runtime trước domain service và trả lỗi client có cấu trúc.', prompt: 'POST /courses nhận title và price từ request không tin cậy. Route nên xử lý thế nào trước khi gọi service?', choices: [{ key: 'A', text: 'Ép kiểu body thành CreateCourseDto rồi gọi service.' }, { key: 'B', text: 'Parse body bằng schema runtime; khi sai trả 400/422 có field errors, khi đúng truyền DTO đã validate.' }, { key: 'C', text: 'Lưu mọi field trước rồi để database error quyết định response.' }], correctKey: 'B', rationale: 'Kiểu compile-time không validate request; schema boundary ngăn payload sai đi vào domain.' },
      'Tách controller/service': { criterion: 'Giữ HTTP mapping ở controller và quy tắc domain ở service có thể gọi độc lập.', prompt: 'Hai HTTP route và một consumer đều cần tạo khóa học theo cùng rule. Phân chia trách nhiệm nào phù hợp?', choices: [{ key: 'A', text: 'Để service xử lý domain invariant; controller map request/response HTTP, consumer gọi cùng service.' }, { key: 'B', text: 'Sao chép toàn bộ rule vào controller và consumer để từng entry point độc lập.' }, { key: 'C', text: 'Cho service đọc trực tiếp Express request và tự đặt status code.' }], correctKey: 'A', rationale: 'Domain rule ở service dùng chung được; transport-specific status và request parsing ở controller.' },
      'Thiết kế error và retry boundary': { criterion: 'Không retry side effect mù quáng; dùng idempotency và phân biệt transient với terminal failure.', prompt: 'POST tạo payment timeout sau khi request được gửi. Client không biết server đã commit hay chưa. Hành động nào an toàn?', choices: [{ key: 'A', text: 'Retry ngay bằng request ID mới để bảo đảm payment được tạo.' }, { key: 'B', text: 'Lặp lại vô hạn cho tới khi nhận 200.' }, { key: 'C', text: 'Dùng lại idempotency key ổn định, truy vấn/reconcile kết quả gốc và chỉ retry theo policy có deadline.' }], correctKey: 'C', rationale: 'Timeout không chứng minh operation thất bại; identity ổn định ngăn duplicate side effect.' },
    },
    integrationCheck: { criterion: 'Giữ route validation, HTTP/domain boundary và side-effect retry an toàn trên một API flow.', prompt: 'POST /orders nhận payload chưa validate; service tạo payment có thể timeout sau commit. Thiết kế flow nào đúng?', choices: [{ key: 'A', text: 'Parse schema ở route, gọi service giữ domain rule và dùng idempotency key ổn định để reconcile timeout.' }, { key: 'B', text: 'Ép kiểu request body, retry bằng key mới và xử lý HTTP status trong domain service.' }, { key: 'C', text: 'Để database constraint xử lý mọi input rồi retry vô hạn.' }], correctKey: 'A', rationale: 'Validation chặn payload sai, service sở hữu domain rule, idempotency bảo vệ side effect.' },
    thumbnail: 'https://i.ytimg.com/vi/CcSuYLjKW3g/hqdefault.jpg',
    source: source('https://www.youtube.com/playlist?list=PL_-VfJajZj0VatBpaXkEHK_UPHL7dW6I3', 'F8 Official — NodeJS & ExpressJS'),
    sections: lessons('node-express', 'CcSuYLjKW3g', ['Node runtime và request lifecycle', 'Khởi tạo Express project', 'Route, middleware và controller', 'Validation và status code', 'Service boundary và persistence', 'Error handling, retry safety and logging', 'Auth header và authorization', 'Xây API quản lý khóa học']),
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
      'Trace request qua frontend và backend': ['fullstack-jwt-apply-video'],
    }, price: 799000,
    completionChecks: {
      'Thiết kế login/refresh flow': { criterion: 'Thiết kế refresh rotation để refresh token cũ không tái sử dụng được sau khi xoay vòng.', prompt: 'Client dùng refresh token R1 đổi access token mới. Server muốn phát hiện R1 bị dùng lại sau đó. Flow nào phù hợp?', choices: [{ key: 'A', text: 'Giữ R1 hợp lệ vô thời hạn để người dùng không bị đăng xuất.' }, { key: 'B', text: 'Xoay refresh token, lưu quan hệ/family và revoke phiên khi phát hiện token đã dùng lại.' }, { key: 'C', text: 'Đưa refresh token vào URL để backend nhận lại sau mỗi page load.' }], correctKey: 'B', rationale: 'Rotation và reuse detection giới hạn thiệt hại khi token cũ bị đánh cắp.' },
      'Bảo vệ route bằng role': { criterion: 'Enforce role và resource ownership ở server cho từng request protected.', prompt: 'User có role STUDENT đổi URL từ courseId của mình sang courseId khác. Kiểm soát nào phải quyết định quyền truy cập?', choices: [{ key: 'A', text: 'Server kiểm tra role policy và quyền sở hữu/entitlement của resource ở mỗi request.' }, { key: 'B', text: 'Ẩn nút trên giao diện student; API không cần kiểm tra lại.' }, { key: 'C', text: 'Cho phép nếu UUID có định dạng hợp lệ.' }], correctKey: 'A', rationale: 'UI và ID format không chứng minh quyền; server phải kiểm tra identity cùng resource policy.' },
      'Trace request qua frontend và backend': { criterion: 'Giữ correlation ID nhất quán qua client, gateway và service logs.', prompt: 'Một thao tác UI gọi qua gateway tới hai service. Cách nào giúp ghép log mà không ghi lộ token?', choices: [{ key: 'A', text: 'Ghi access token đầy đủ vào từng log line.' }, { key: 'B', text: 'Tạo trace ID mới độc lập ở mỗi service và không trả nó cho client.' }, { key: 'C', text: 'Tạo/nhận trace ID, truyền qua header nội bộ và ghi cùng ID ở các service, không log credential.' }], correctKey: 'C', rationale: 'Correlation ID nối các hop; credential phải được giữ khỏi logs.' },
    },
    integrationCheck: { criterion: 'Kết hợp refresh lifecycle, server-side ownership authorization và trace correlation an toàn.', prompt: 'Dashboard đổi refresh token, gọi protected course route rồi nhận lỗi từ backend. Flow nào bảo vệ quyền và vẫn trace được request?', choices: [{ key: 'A', text: 'Giữ refresh token cũ lâu dài, ẩn route trên UI và log access token để tìm lỗi.' }, { key: 'B', text: 'Rotate/revoke refresh token đúng policy, kiểm tra role cùng ownership server-side và truyền trace ID không chứa credential.' }, { key: 'C', text: 'Tin role gửi từ browser và tạo trace ID mới cho từng service.' }], correctKey: 'B', rationale: 'Flow đồng thời quản lý session, quyền resource ở server và correlation không làm lộ secret.' },
    thumbnail: 'https://i.ytimg.com/vi/fthiw89XG4s/hqdefault.jpg',
    source: source('https://www.youtube.com/watch?v=fthiw89XG4s', 'Hỏi Dân IT — Fullstack Next/Nest TypeScript JWT'),
    sections: lessons('fullstack-jwt', 'fthiw89XG4s', ['Kiến trúc fullstack và boundary', 'Tổ chức Next/Nest workspace', 'JWT access và refresh token', 'Guard, role và ownership', 'Form login và session state', 'API error contract', 'Debug cross-service request', 'Xây dashboard có phân quyền']),
  },
  {
    slug: 'nexedu-postgresql-querying',
    title: 'PostgreSQL: Dữ liệu quan hệ và truy vấn', category: 'Database', level: 'INTERMEDIATE',
    description: 'Thiết kế bảng, constraint, join, index và đọc EXPLAIN cho hệ thống backend đáng tin cậy.',
    targetAudience: ['Backend developer', 'Data-minded engineer'], requirements: ['Biết SQL cơ bản', 'Có terminal hoặc GUI database'],
    outcomes: ['Mô hình hóa quan hệ bằng constraint', 'Viết query join và aggregate', 'Đọc kế hoạch truy vấn để tìm bottleneck', 'Chọn transaction boundary và giải thích giới hạn atomicity liên service'],
    outcomeLessonKeys: {
      'Mô hình hóa quan hệ bằng constraint': ['postgresql-setup'],
      'Viết query join và aggregate': ['postgresql-core-video'],
      'Đọc kế hoạch truy vấn để tìm bottleneck': ['postgresql-apply-article'],
      'Chọn transaction boundary và giải thích giới hạn atomicity liên service': ['postgresql-core-practice'],
    }, price: 499000,
    completionChecks: {
      'Mô hình hóa quan hệ bằng constraint': { criterion: 'Đặt primary/foreign/unique constraints để database tự bảo vệ invariant quan hệ.', prompt: 'Mỗi enrollment phải tham chiếu course tồn tại và một user chỉ có một enrollment cho course. Constraint nào phù hợp?', choices: [{ key: 'A', text: 'Chỉ thêm mô tả trong README để các client tự tránh duplicate.' }, { key: 'B', text: 'Foreign key tới course và unique constraint trên cặp (user_id, course_id).' }, { key: 'C', text: 'Lưu course_id trong text field tự do và kiểm tra ở giao diện.' }], correctKey: 'B', rationale: 'FK bảo vệ tham chiếu; unique constraint bảo vệ invariant khi có concurrent writes.' },
      'Viết query join và aggregate': { criterion: 'Join theo khóa quan hệ và aggregate ở đúng group để tạo báo cáo.', prompt: 'Báo cáo cần số enrollment theo từng course, kể cả course chưa có enrollment. Query shape nào đáp ứng?', choices: [{ key: 'A', text: 'LEFT JOIN course sang enrollment theo course_id, GROUP BY course.id và COUNT(enrollment.id).' }, { key: 'B', text: 'INNER JOIN rồi COUNT(*) để tự đưa course chưa có enrollment thành 0.' }, { key: 'C', text: 'Đọc từng bảng riêng rồi cộng số dòng toàn bảng.' }], correctKey: 'A', rationale: 'LEFT JOIN giữ course không có bản ghi; COUNT cột nullable cho kết quả 0.' },
      'Đọc kế hoạch truy vấn để tìm bottleneck': { criterion: 'Đối chiếu estimated/actual rows và scan/filter trong EXPLAIN ANALYZE trước khi chọn index.', prompt: 'Query lọc theo course_id mất lâu. EXPLAIN ANALYZE cho thấy Seq Scan đọc nhiều hàng và chỉ trả rất ít hàng. Bước tiếp theo nào có evidence?', choices: [{ key: 'A', text: 'Thêm mọi loại index cho mọi cột mà không đo lại.' }, { key: 'B', text: 'Tăng connection pool vì query plan không liên quan thời gian.' }, { key: 'C', text: 'Kiểm tra selectivity, predicate và existing index; thử index phù hợp rồi so actual plan/latency.' }], correctKey: 'C', rationale: 'Plan thực tế và predicate chỉ ra liệu index phù hợp có giảm rows đọc hay không.' },
      'Chọn transaction boundary và giải thích giới hạn atomicity liên service': { criterion: 'Nhận diện transaction chỉ atomic trong DB owner và dùng outbox/reconciliation cho side effect liên service.', prompt: 'Course DB phải đổi trạng thái và Payment service phải hoàn tiền. Một SQL transaction local có thể bảo đảm điều gì?', choices: [{ key: 'A', text: 'Rollback đồng thời cả hai database và provider nếu bất kỳ bước nào lỗi.' }, { key: 'B', text: 'Atomic thay đổi local; side effect liên service cần outbox, idempotent consumer và recovery/reconciliation.' }, { key: 'C', text: 'Giữ transaction mở khi gọi HTTP để tạo atomicity giữa các database.' }], correctKey: 'B', rationale: 'Local database transaction không bao trùm network/provider; outbox và recovery hội tụ trạng thái.' },
    },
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
    completionChecks: {
      'Tạo schema có khóa chính/ngoại': { criterion: 'Dùng primary key duy nhất và foreign key để ràng buộc quan hệ ở database.', prompt: 'Bảng order_item phải có ID riêng và chỉ tham chiếu order còn tồn tại. Thiết kế nào biểu diễn đúng invariant?', choices: [{ key: 'A', text: 'Primary key trên id và foreign key order_id tham chiếu order(id).' }, { key: 'B', text: 'Tạo cột order_name để người dùng nhập tên order tùy ý.' }, { key: 'C', text: 'Dùng title làm primary key vì title thường không trùng.' }], correctKey: 'A', rationale: 'Primary key định danh hàng; foreign key bảo vệ quan hệ và ngăn tham chiếu mồ côi.' },
      'Viết CRUD và báo cáo': { criterion: 'Chọn thao tác CRUD và GROUP BY đúng grain báo cáo.', prompt: 'Báo cáo doanh thu cần tổng amount của các order theo course. Câu query nào có đúng grain?', choices: [{ key: 'A', text: 'UPDATE order SET amount = SUM(amount) không có nhóm.' }, { key: 'B', text: 'SELECT course_id, SUM(amount) FROM orders GROUP BY course_id.' }, { key: 'C', text: 'SELECT COUNT(*) FROM orders rồi gán cùng số đó cho mọi course.' }], correctKey: 'B', rationale: 'Nhóm theo course_id và cộng amount tạo một dòng tổng cho mỗi course.' },
      'Nhận diện query thiếu index': { criterion: 'Dùng predicate và EXPLAIN để xác định index có thể hỗ trợ filter/order.', prompt: 'Endpoint thường chạy `WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`; EXPLAIN đọc nhiều hàng. Index nào đáng thử trước?', choices: [{ key: 'A', text: 'Index riêng trên cột description không xuất hiện trong predicate.' }, { key: 'B', text: 'Index trên mọi cột theo alphabet.' }, { key: 'C', text: 'Composite index (user_id, created_at) rồi so execution plan và latency.' }], correctKey: 'C', rationale: 'Composite index theo filter rồi sort key có thể phục vụ predicate và ordering; cần xác nhận bằng plan.' },
    },
    integrationCheck: { criterion: 'Tạo report theo course trên schema có khóa, aggregate đúng grain và tối ưu sau khi xem plan.', prompt: 'Cần báo cáo doanh thu theo course, giữ course không có order và chạy tốt theo thời gian tạo. Thiết kế nào phù hợp?', choices: [{ key: 'A', text: 'Bảng orders không có khóa, query mọi dòng rồi lọc trong UI.' }, { key: 'B', text: 'Dùng FK và aggregate đúng group; kiểm tra EXPLAIN rồi cân nhắc index trên course_id và created_at.' }, { key: 'C', text: 'Dùng COUNT toàn bảng thay cho SUM amount theo course.' }], correctKey: 'B', rationale: 'Schema ràng buộc quan hệ, aggregate đúng grain và index được đánh giá bằng plan thực.' },
    thumbnail: 'https://i.ytimg.com/vi/TslBGnENTFw/hqdefault.jpg',
    source: source('https://www.youtube.com/watch?v=TslBGnENTFw', 'Trần Quốc Huy — Hiểu toàn bộ MySQL Database'),
    sections: lessons('mysql', 'TslBGnENTFw', ['Database relational là gì?', 'Tạo bảng, khóa chính và khóa ngoại', 'INSERT, UPDATE, DELETE', 'WHERE, ORDER BY và GROUP BY', 'JOIN và relationship', 'Index và EXPLAIN', 'Backup và migration', 'Báo cáo doanh thu khóa học']),
  },
  {
    slug: 'nexedu-git-collaboration',
    title: 'Git: Quản lý thay đổi và phối hợp', category: 'Developer Tools', level: 'BEGINNER',
    description: 'Nắm commit, branch, merge, conflict và workflow review để làm việc nhóm an toàn.',
    targetAudience: ['Sinh viên CNTT', 'Developer mới vào team'], requirements: ['Biết terminal cơ bản'],
    outcomes: ['Tạo commit dễ review', 'Xử lý branch và conflict', 'Dùng pull request để kiểm soát thay đổi'],
    outcomeLessonKeys: {
      'Tạo commit dễ review': ['git-core-video'],
      'Xử lý branch và conflict': ['git-core-practice'],
      'Dùng pull request để kiểm soát thay đổi': ['git-apply-video', 'git-capstone'],
    }, price: 0,
    completionChecks: {
      'Tạo commit dễ review': { criterion: 'Tạo commit nhỏ, nhất quán với một thay đổi và đủ context để reviewer hiểu.', prompt: 'Một feature thay đổi UI, API và migration. Cách commit nào giúp review và revert rõ nhất?', choices: [{ key: 'A', text: 'Một commit gom cả refactor không liên quan và file tạm để giảm số commit.' }, { key: 'B', text: 'Chia thành các commit coherent theo behavior, mỗi commit có code cần thiết và test liên quan.' }, { key: 'C', text: 'Commit chỉ sửa test trước, bỏ implementation để reviewer đoán phần còn lại.' }], correctKey: 'B', rationale: 'Commit có phạm vi coherent giúp hiểu diff, kiểm tra và revert mà không kéo thay đổi không liên quan.' },
      'Xử lý branch và conflict': { criterion: 'Giải conflict bằng cách hiểu cả hai intent và chạy kiểm tra sau khi merge.', prompt: 'Hai branch sửa cùng hàm: một branch thêm validation, branch kia thêm logging. Cách xử lý conflict đúng là gì?', choices: [{ key: 'A', text: 'Đọc cả hai thay đổi, giữ validation và logging theo intent, bỏ marker rồi chạy test liên quan.' }, { key: 'B', text: 'Chọn toàn bộ current hoặc incoming mà không đọc vì Git đã biết thay đổi mới hơn.' }, { key: 'C', text: 'Dùng reset --hard để xóa branch còn lại khỏi lịch sử.' }], correctKey: 'A', rationale: 'Conflict cần quyết định ngữ nghĩa; test sau merge kiểm tra hành vi kết hợp.' },
      'Dùng pull request để kiểm soát thay đổi': { criterion: 'Dùng PR để review mục tiêu, test, rủi ro và tác động trước khi merge.', prompt: 'PR sửa authorization cho route có dữ liệu nhạy cảm. Nội dung nào giúp reviewer kiểm soát thay đổi?', choices: [{ key: 'A', text: 'Chỉ ghi “fix” và merge ngay nếu CI xanh.' }, { key: 'B', text: 'Đính kèm token production để reviewer tái hiện request.' }, { key: 'C', text: 'Mô tả policy trước/sau, test ownership âm/dương, rủi ro và evidence CI; reviewer kiểm tra diff.' }], correctKey: 'C', rationale: 'Review cần intent và evidence kiểm tra quyền; secret không thuộc PR.' },
    },
    integrationCheck: { criterion: 'Giữ thay đổi Git reviewable qua commit, conflict resolution và PR evidence.', prompt: 'Release sửa conflict giữa validation và logging, đồng thời cập nhật behavior authorization. Quy trình nào giữ thay đổi kiểm chứng được?', choices: [{ key: 'A', text: 'Đọc và hợp nhất cả hai intent, chạy test, tạo commit coherent và PR có policy/test evidence.' }, { key: 'B', text: 'Chọn một phía conflict tự động, force push và chỉ ghi “fix”.' }, { key: 'C', text: 'Commit mọi file workspace gồm secret để reviewer tái hiện đầy đủ.' }], correctKey: 'A', rationale: 'Conflict xử lý theo semantics; commit và PR chứa phạm vi cùng evidence reviewable.' },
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
      'Bảo vệ input, session và authorization': ['web-security-core-practice', 'web-security-apply-article', 'web-security-apply-video'],
      'Viết checklist security review': ['web-security-capstone'],
    }, price: 699000,
    completionChecks: {
      'Phân loại OWASP Top 10': { criterion: 'Phân loại broken object authorization với nhóm lỗi đúng thay vì nhầm injection.', prompt: 'API cho phép đổi `/users/17` thành `/users/18` và trả hồ sơ người khác vì không kiểm tra ownership. Đây là nhóm rủi ro nào?', choices: [{ key: 'A', text: 'Cryptographic failure do dùng thuật toán mã hóa yếu.' }, { key: 'B', text: 'Broken access control: thiếu kiểm tra authorization theo object.' }, { key: 'C', text: 'Injection: dữ liệu đầu vào đã thực thi cú pháp SQL.' }], correctKey: 'B', rationale: 'Thay ID truy cập object không thuộc user là lỗi authorization theo object.' },
      'Bảo vệ input, session và authorization': { criterion: 'Áp dụng runtime validation/encoding, cookie protections và authorization theo resource.', prompt: 'Một route nhận comment, giữ session đăng nhập và hiển thị comment cho chủ bài viết. Bộ kiểm soát nào bao phủ đúng các boundary?', choices: [{ key: 'A', text: 'Chỉ validate ở browser và tin mọi request có cookie.' }, { key: 'B', text: 'Ẩn ID bài viết khỏi UI; không cần encode output hay kiểm tra chủ sở hữu.' }, { key: 'C', text: 'Validate input server-side, encode khi render, cookie HttpOnly/Secure/SameSite và kiểm tra quyền trên bài viết.' }], correctKey: 'C', rationale: 'Các kiểm soát xử lý input, output, session và resource authorization ở boundary tương ứng.' },
      'Viết checklist security review': { criterion: 'Checklist bao phủ identity, ownership, validation, session, secrets, logging và negative tests.', prompt: 'Checklist review cho endpoint đổi email đang thiếu test. Mục nào tạo coverage bảo mật có thể hành động?', choices: [{ key: 'A', text: 'Kiểm tra authenticated owner, reauthentication/policy, validation, session/logging và test truy cập chéo user.' }, { key: 'B', text: 'Chỉ xác nhận endpoint trả 200 cho request hợp lệ.' }, { key: 'C', text: 'Chỉ kiểm tra CSS không hiển thị địa chỉ email cũ.' }], correctKey: 'A', rationale: 'Checklist phải kiểm tra identity, quyền trên resource và đường từ chối, không chỉ happy path.' },
    },
    integrationCheck: { criterion: 'Review end-to-end input, output, session và object authorization thay vì chỉ happy path.', prompt: 'API LMS nhận comment, dùng session và chỉ cho chủ bài viết xem bản nháp. Bộ kiểm tra nào bao phủ outcome bảo mật?', choices: [{ key: 'A', text: 'Chỉ gửi comment bình thường khi đã login và xác nhận status 200.' }, { key: 'B', text: 'Chỉ kiểm tra client ẩn nút xem bản nháp với user khác.' }, { key: 'C', text: 'Test input validation/encoding, cookie/session policy, owner access và request chéo user bị từ chối.' }], correctKey: 'C', rationale: 'Negative ownership test cùng input/session checks xác nhận cả các boundary của endpoint.' },
    thumbnail: 'https://i.ytimg.com/vi/sB3lhdXMYBM/hqdefault.jpg',
    source: source('https://www.youtube.com/playlist?list=PLu9yx0lLtsRiaeIQ-yn0huBD3YKgJ6wzC', 'Cookie Hân Hoan — OWASP Top 10 Vulnerabilities'),
    sections: lessons('web-security', 'sB3lhdXMYBM', ['Threat model cho web app', 'OWASP Top 10 overview', 'Input validation và XSS', 'Authentication và session', 'Authorization và IDOR', 'Secrets, logging và privacy', 'Security testing trong CI', 'Review security cho API LMS']),
  },
];
