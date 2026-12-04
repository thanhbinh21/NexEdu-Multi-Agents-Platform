import type { RoadmapItemResourceMapping, RoadmapResource } from '../../../packages/types/src/roadmap.js';
import { DEMO_ENRICHMENT_SOURCES } from '../sources/enrichment-demo.js';

export const DEMO_ENRICHMENT_RESOURCES: RoadmapResource[] = [
  ...DEMO_ENRICHMENT_SOURCES.map(source => ({
    id: `resource.${source.id}`,
    sourceId: source.id,
    title: source.title,
    origin: 'EXTERNAL' as const,
    access: 'FREE' as const,
    kind: (source.id.startsWith('demo.sql.exercises') || source.id.startsWith('demo.git.branching') || source.id.startsWith('demo.react.tictactoe')
      ? 'TUTORIAL'
      : 'DOCUMENTATION') as 'TUTORIAL' | 'DOCUMENTATION',
    language: 'en' as const,
    level: source.id.startsWith('demo.sql.exercises') || source.id.startsWith('demo.git.branching') || source.id.startsWith('demo.react.tictactoe')
      ? 'Bài thực hành nền tảng; xem phạm vi và giới hạn trong ghi chú nguồn'
      : 'Tài liệu tham khảo chính thức; phạm vi và phiên bản theo nguồn gốc',
    reviewStatus: 'REVIEWED' as const,
  })),
  {
    id: 'resource.enrich.playwright.locators',
    sourceId: 'enrich.playwright.locators',
    title: 'Playwright Locators — Hướng dẫn chính thức',
    origin: 'EXTERNAL',
    access: 'FREE',
    kind: 'DOCUMENTATION',
    language: 'en',
    level: 'Tài liệu tham khảo chính thức; phạm vi và phiên bản theo nguồn gốc',
    reviewStatus: 'REVIEWED',
  },
  {
    id: 'resource.enrich.more.playwright.pom',
    sourceId: 'enrich.more.playwright.pom',
    title: 'Playwright Page Object Models — Hướng dẫn chính thức',
    origin: 'EXTERNAL',
    access: 'FREE',
    kind: 'DOCUMENTATION',
    language: 'en',
    level: 'Tài liệu tham khảo chính thức; phạm vi và phiên bản theo nguồn gốc',
    reviewStatus: 'REVIEWED',
  },
];

export const DEMO_ENRICHMENT_MAPPINGS: RoadmapItemResourceMapping[] = [
  { itemId: 'sql', resourceId: 'resource.demo.sql.exercises.basic', supports: 'Luyện SELECT/WHERE và aggregation trên bộ dữ liệu câu lạc bộ; tự viết truy vấn trước khi mở đáp án.', outcomeIds: ['sql.outcome.select-null', 'sql.outcome.aggregation'], status: 'REVIEWED', additionalValue: 'Bài tập có kết quả đối chiếu; cú pháp PostgreSQL.' },
  { itemId: 'git-collaboration', resourceId: 'resource.demo.git.branching.lab', supports: 'Quan sát commit graph khi merge/rebase và thử bài tập nhánh trong trình mô phỏng.', outcomeIds: ['git-collaboration.outcome.branches-conflicts'], status: 'REVIEWED', additionalValue: 'Mô phỏng trực quan; cần JavaScript và không luyện file conflict thật.' },
  { itemId: 'react-fundamentals', resourceId: 'resource.demo.react.tictactoe', supports: 'Xây component bàn cờ, nâng state lên cha và hiển thị lịch sử bất biến với key.', outcomeIds: ['react-fundamentals.outcome.1', 'react-fundamentals.outcome.2', 'react-fundamentals.outcome.4'], status: 'REVIEWED', additionalValue: 'Tutorial chính thức có editor và code theo từng bước.' },

  { itemId: 'api-contract-testing', resourceId: 'resource.demo.pact.matching', supports: 'Dùng type/regex matchers để kiểm tra cấu trúc hợp đồng mà không khóa cứng dữ liệu mẫu.', outcomeIds: ['pact.outcome.contract'], status: 'REVIEWED' },
  { itemId: 'api-contract-testing', resourceId: 'resource.demo.pact.provider-states', supports: 'Thiết lập provider states cô lập để verify interaction độc lập.', outcomeIds: ['pact.outcome.independent-deploy'], status: 'REVIEWED' },
  { itemId: 'api-contract-testing', resourceId: 'resource.demo.pact.can-i-deploy', supports: 'Kiểm tra ma trận tương thích consumer/provider trước khi deploy.', outcomeIds: ['pact.outcome.independent-deploy'], status: 'REVIEWED' },

  { itemId: 'bash-scripting-core', resourceId: 'resource.demo.bash.set-builtin', supports: 'Cơ chế set -e, -u, -o pipefail và xử lý mã thoát lệnh trong script.', outcomeIds: ['bash.outcome.strict-mode'], status: 'REVIEWED' },
  { itemId: 'bash-scripting-core', resourceId: 'resource.demo.shellcheck.wiki', supports: 'Tránh lỗi word splitting, globbing khi quên quote biến và kiểm tra cấu trúc script.', outcomeIds: ['bash.outcome.automation'], status: 'REVIEWED' },

  { itemId: 'cicd-fundamentals', resourceId: 'resource.demo.12factor.build-release', supports: 'Tách biệt giai đoạn build artifact bất biến, release và run giữa các môi trường.', outcomeIds: ['cicd-fundamentals.outcome.secrets'], status: 'REVIEWED' },
  { itemId: 'cicd-fundamentals', resourceId: 'resource.demo.gh.actions.hardening', supports: 'Nguyên tắc least-privilege permissions, OIDC và cô lập secrets khỏi PR không tin cậy.', outcomeIds: ['cicd-fundamentals.outcome.secrets'], status: 'REVIEWED' },

  { itemId: 'css-modern-layouts', resourceId: 'resource.demo.webdev.css-flexbox', supports: 'Thực hành Flexbox cho bố cục 1 chiều, căn chỉnh trục và co giãn item.', outcomeIds: ['css-layouts.outcome.flexbox'], status: 'REVIEWED' },
  { itemId: 'css-modern-layouts', resourceId: 'resource.demo.webdev.css-grid', supports: 'Thực hành CSS Grid cho bố cục 2 chiều, fr và repeat(auto-fit, minmax(...)).', outcomeIds: ['css-layouts.outcome.grid'], status: 'REVIEWED' },

  { itemId: 'css-responsive-media', resourceId: 'resource.demo.css.media-queries', supports: 'Sử dụng media queries theo viewport, prefers-reduced-motion và prefers-color-scheme.', outcomeIds: ['css-responsive.outcome.mobile-first'], status: 'REVIEWED' },
  { itemId: 'css-responsive-media', resourceId: 'resource.demo.css.custom-properties', supports: 'Quản lý design tokens và đổi theme động bằng CSS Custom Properties.', outcomeIds: ['css-responsive.outcome.variables'], status: 'REVIEWED' },

  { itemId: 'data-modeling-fundamentals', resourceId: 'resource.demo.pg18.ddl-basics', supports: 'Khai báo bảng, khóa và ràng buộc nền tảng trong PostgreSQL.', outcomeIds: ['data-modeling-fundamentals.outcome.1', 'data-modeling-fundamentals.outcome.2'], status: 'REVIEWED' },
  { itemId: 'data-pipeline-quality', resourceId: 'resource.demo.airflow.best-practices', supports: 'Thiết kế tác vụ pipeline idempotent khi chạy lại hoặc backfill.', outcomeIds: ['data-pipeline-quality.outcome.3'], status: 'REVIEWED' },
  { itemId: 'data-warehousing-modeling', resourceId: 'resource.demo.kimball.techniques', supports: 'Chuẩn Star Schema, xác định grain bảng fact và thiết kế SCD Type 2.', outcomeIds: ['data-wh.outcome.star-schema', 'data-wh.outcome.scd2'], status: 'REVIEWED' },

  { itemId: 'docker-compose-orchestration', resourceId: 'resource.demo.compose.env-vars', supports: 'Truyền biến môi trường qua .env và env_file an toàn trong Compose.', outcomeIds: ['docker-compose.outcome.stack'], status: 'REVIEWED' },
  { itemId: 'docker-compose-orchestration', resourceId: 'resource.demo.compose.networking', supports: 'Giao tiếp nội bộ giữa các service qua DNS của user-defined bridge network.', outcomeIds: ['docker-compose.outcome.healthcheck'], status: 'REVIEWED' },

  { itemId: 'docker-security-best-practices', resourceId: 'resource.demo.docker.security', supports: 'Hiểu bề mặt bảo mật container, capabilities và cô lập namespace.', outcomeIds: ['docker-sec.outcome.nonroot'], status: 'REVIEWED' },
  { itemId: 'docker-security-best-practices', resourceId: 'resource.demo.docker.user-instruction', supports: 'Chạy tiến trình ứng dụng bằng user không phải root qua chỉ thị USER.', outcomeIds: ['docker-sec.outcome.nonroot'], status: 'REVIEWED' },

  { itemId: 'frontend-performance-delivery', resourceId: 'resource.demo.webdev.lcp', supports: 'Đo và tối ưu Largest Contentful Paint cho nội dung chính.', outcomeIds: ['frontend-performance-delivery.outcome.2'], status: 'REVIEWED' },
  { itemId: 'frontend-performance-delivery', resourceId: 'resource.demo.webdev.inp', supports: 'Giảm long task trên main thread để tối ưu độ phản hồi INP.', outcomeIds: ['frontend-performance-delivery.outcome.3'], status: 'REVIEWED' },

  { itemId: 'html5-semantic-structure', resourceId: 'resource.demo.html.elements', supports: 'Lựa chọn đúng thẻ ngữ nghĩa landmark và cấu trúc tài liệu HTML5.', outcomeIds: ['html5.outcome.semantics'], status: 'REVIEWED' },
  { itemId: 'http-api-fundamentals', resourceId: 'resource.demo.http.cors', supports: 'Cơ chế Same-Origin Policy, CORS headers và preflight OPTIONS.', outcomeIds: ['http-api-fundamentals.outcome.protocol-versions'], status: 'REVIEWED' },
  { itemId: 'http-api-fundamentals', resourceId: 'resource.demo.api.pagination', supports: 'Thiết kế phân trang API ổn định bằng cursor/page_token.', outcomeIds: ['http-api-fundamentals.outcome.pagination'], status: 'REVIEWED' },

  { itemId: 'infrastructure-as-code', resourceId: 'resource.demo.opentofu.intro', supports: 'Khái niệm state, plan/apply và quản lý hạ tầng declarative trung lập nhà cung cấp.', outcomeIds: ['infrastructure-as-code.outcome.1', 'infrastructure-as-code.outcome.2'], status: 'REVIEWED' },
  { itemId: 'javascript-fundamentals', resourceId: 'resource.demo.js.execution-model', supports: 'Phân biệt call stack, microtasks của ngôn ngữ và task queue của môi trường host.', outcomeIds: ['javascript-fundamentals.outcome.3'], status: 'REVIEWED' },
  { itemId: 'kafka-event-streaming', resourceId: 'resource.demo.kafka.producer-configs', supports: 'Cấu hình acks, retries và enable.idempotence ở phía Kafka Producer.', outcomeIds: ['kafka.outcome.partitions'], status: 'REVIEWED' },
  { itemId: 'kubernetes-fundamentals', resourceId: 'resource.demo.k8s.secret', supports: 'Quản lý ConfigMap/Secret, phân biệt base64 và mã hóa at-rest.', outcomeIds: ['kubernetes-fundamentals.outcome.3'], status: 'REVIEWED' },
  { itemId: 'linux-fundamentals', resourceId: 'resource.demo.linux.ss-man', supports: 'Chẩn đoán cổng lắng nghe và socket kết nối bằng lệnh ss.', outcomeIds: ['linux-fundamentals.outcome.3'], status: 'REVIEWED' },

  { itemId: 'nextjs-app-router', resourceId: 'resource.demo.next.layouts-pages', supports: 'Tổ chức routes, layout lồng nhau và trang loading/error trong App Router.', outcomeIds: ['nextjs-app.outcome.routing'], status: 'REVIEWED' },
  { itemId: 'nextjs-app-router', resourceId: 'resource.demo.next.data-security', supports: 'Cô lập dữ liệu server-only và DTO khi truyền qua ranh giới Server/Client.', outcomeIds: ['nextjs-app.outcome.rsc'], status: 'REVIEWED' },

  { itemId: 'nodejs-backend-fundamentals', resourceId: 'resource.demo.node.esm', supports: 'Phân biệt ESM và CommonJS, cấu hình package.json exports trong Node.js.', outcomeIds: ['nodejs-backend-fundamentals.outcome.modules'], status: 'REVIEWED' },
  { itemId: 'nodejs-backend-fundamentals', resourceId: 'resource.demo.node.event-loop-blocking', supports: 'Nhận diện và tách tác vụ CPU nặng khỏi event loop.', outcomeIds: ['nodejs-backend-fundamentals.outcome.1'], status: 'REVIEWED' },

  { itemId: 'observability-performance-fundamentals', resourceId: 'resource.demo.prometheus.histograms', supports: 'Hiểu histogram buckets, không cộng gộp quantile thô và kiểm soát label cardinality.', outcomeIds: ['observability-performance-fundamentals.outcome.2'], status: 'REVIEWED' },
  { itemId: 'programming-foundations', resourceId: 'resource.demo.python.think-python', supports: 'Củng cố tư duy biến, cấu trúc dữ liệu, hàm và gỡ lỗi có hệ thống.', outcomeIds: ['programming-foundations.outcome.debugging'], status: 'REVIEWED' },
  { itemId: 'python-fundamentals', resourceId: 'resource.demo.python.stdtypes', supports: 'Đặc tả kiểu int/bool, list, dict, set và tính hashable trong Python 3.', outcomeIds: ['python-fundamentals.outcome.2'], status: 'REVIEWED' },

  { itemId: 'qa-risk-testing', resourceId: 'resource.demo.qa.sbtm', supports: 'Tổ chức phiên kiểm thử thăm dò theo charter và ghi nhận bằng chứng.', outcomeIds: ['qa-risk-testing.outcome.2'], status: 'REVIEWED' },
  { itemId: 'qa-risk-testing', resourceId: 'resource.demo.qa.bug-writing', supports: 'Viết báo cáo lỗi rõ bước tái hiện, dữ liệu kiểm tra và kết quả mong đợi.', outcomeIds: ['qa-risk-testing.outcome.3'], status: 'REVIEWED' },

  { itemId: 'software-testing', resourceId: 'resource.demo.testing.test-double', supports: 'Phân biệt Fake, Stub, Spy và Mock trong thiết kế unit test.', outcomeIds: ['software-testing.outcome.2'], status: 'REVIEWED' },
  { itemId: 'spark-rdd-dataframes', resourceId: 'resource.demo.spark.sql-guide', supports: 'Sử dụng Spark DataFrame API, schema và trình tối ưu Catalyst.', outcomeIds: ['spark.outcome.dataframe'], status: 'REVIEWED' },
  { itemId: 'spark-rdd-dataframes', resourceId: 'resource.demo.spark.cluster-overview', supports: 'Hiểu kiến trúc Driver, Cluster Manager và Executors khi chạy job phân tán.', outcomeIds: ['spark.outcome.shuffle-tuning'], status: 'REVIEWED' },

  { itemId: 'sql-advanced-queries', resourceId: 'resource.demo.pg18.window-syntax', supports: 'Cú pháp OVER, PARTITION BY, ORDER BY và phân biệt frame ROWS/RANGE.', outcomeIds: ['sql-advanced-queries.outcome.window'], status: 'REVIEWED' },
  { itemId: 'sql-query-plans', resourceId: 'resource.demo.pg18.indexes-multicolumn', supports: 'Thiết kế thứ tự cột cho B-Tree composite index theo selectivity và truy vấn.', outcomeIds: ['sql-query-plans.outcome.index-tradeoff'], status: 'REVIEWED' },
  { itemId: 'sql-safe-queries', resourceId: 'resource.demo.node-pg.params', supports: 'Truyền tham số bind an toàn ($1, ANY($1)) với PostgreSQL trong Node.js.', outcomeIds: ['sql-safe-queries.outcome.parameterization'], status: 'REVIEWED' },
  { itemId: 'sql-safe-queries', resourceId: 'resource.demo.cwe89', supports: 'Nhận diện rủi ro SQL Injection (CWE-89) và kiểm soát truy vấn động.', outcomeIds: ['sql-safe-queries.outcome.parameterization'], status: 'REVIEWED' },
  { itemId: 'sql-schema-evolution', resourceId: 'resource.demo.pg18.alter-table', supports: 'Áp dụng CHECK ... NOT VALID và VALIDATE CONSTRAINT để giảm thời gian khóa bảng.', outcomeIds: ['sql-schema-evolution.outcome.ddl-dml'], status: 'REVIEWED' },
  { itemId: 'sql-transactions', resourceId: 'resource.demo.pg18.tutorial-tx', supports: 'Thực hành BEGIN, COMMIT, ROLLBACK và kiểm soát phạm vi giao dịch.', outcomeIds: ['sql-transactions.outcome.transaction'], status: 'REVIEWED' },

  { itemId: 'tailwind-utility-first', resourceId: 'resource.demo.tailwind.theme', supports: 'Khai báo design tokens bằng @theme trong Tailwind CSS v4.', outcomeIds: ['tailwind.outcome.utilities'], status: 'REVIEWED' },
  { itemId: 'tailwind-utility-first', resourceId: 'resource.demo.tailwind.responsive', supports: 'Áp dụng mobile-first breakpoints và state variants.', outcomeIds: ['tailwind.outcome.variants'], status: 'REVIEWED' },

  { itemId: 'terraform-hcl-state', resourceId: 'resource.demo.terraform.resources-syntax', supports: 'Viết resource, for_each, depends_on và lifecycle trong HCL.', outcomeIds: ['terraform.outcome.plan-apply'], status: 'REVIEWED' },
  { itemId: 'terraform-hcl-state', resourceId: 'resource.demo.terraform.backend-s3', supports: 'Lưu remote state trên S3 với use_lockfile = true và kiểm soát truy cập.', outcomeIds: ['terraform.outcome.state'], status: 'REVIEWED' },

  { itemId: 'typescript-fundamentals', resourceId: 'resource.demo.ts.objects', supports: 'Hiểu structural typing, readonly và hợp đồng object trong TypeScript.', outcomeIds: ['typescript-fundamentals.outcome.1'], status: 'REVIEWED' },
  { itemId: 'typescript-fundamentals', resourceId: 'resource.demo.ts.modules', supports: 'Tổ chức module và tách type-only import/export.', outcomeIds: ['typescript-fundamentals.outcome.4'], status: 'REVIEWED' },

  { itemId: 'vue-reactivity-composition', resourceId: 'resource.demo.vue.computed', supports: 'Sử dụng computed có cache phụ thuộc cho trạng thái dẫn xuất.', outcomeIds: ['vue-reactivity.outcome.ref-reactive'], status: 'REVIEWED' },
  { itemId: 'vue-reactivity-composition', resourceId: 'resource.demo.vue.composables', supports: 'Đóng gói logic phản ứng và cleanup vào composable tái sử dụng.', outcomeIds: ['vue-reactivity.outcome.composables'], status: 'REVIEWED' },

  { itemId: 'vue-router-pinia', resourceId: 'resource.demo.vue-router.dynamic', supports: 'Xử lý tham số route động và phản ứng khi component bị reuse.', outcomeIds: ['vue-router.outcome.guards'], status: 'REVIEWED' },
  { itemId: 'vue-router-pinia', resourceId: 'resource.demo.pinia.state', supports: 'Thiết kế Pinia store và trích xuất state giữ reactivity với storeToRefs.', outcomeIds: ['vue-pinia.outcome.store'], status: 'REVIEWED' },

  { itemId: 'e2e-testing-playwright', resourceId: 'resource.enrich.playwright.locators', supports: 'Lựa chọn role/label/test-id locator ổn định và hiểu auto-waiting / strict mode trong Playwright.', outcomeIds: ['playwright.outcome.e2e-flow'], status: 'REVIEWED' },
  { itemId: 'e2e-testing-playwright', resourceId: 'resource.enrich.more.playwright.pom', supports: 'Tổ chức Page Object Model tách thao tác UI khỏi assertion nghiệp vụ dễ bảo trì.', outcomeIds: ['playwright.outcome.pom'], status: 'REVIEWED' },
];
