import type { RoadmapItemResourceMapping } from '../../../packages/types/src/roadmap.js';
export const ITEM_RESOURCE_MAPPINGS:RoadmapItemResourceMapping[]=[
  {
    "itemId": "angular-architecture-signals",
    "resourceId": "resource.src.official.angular",
    "supports": "Signals mang lại cơ chế theo dõi thay đổi hạt mịn (fine-grained reactivity); Standalone Components loại bỏ sự cồng kềnh của NgModule",
    "outcomeIds": [
      "angular-signals.outcome.signals",
      "angular-signals.outcome.standalone"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "angular-rxjs-services",
    "resourceId": "resource.src.official.angular",
    "supports": "Luồng dữ liệu phản ứng với RxJS; Cơ chế đánh chặn HTTP Interceptors",
    "outcomeIds": [
      "angular-rxjs-services.out.1",
      "angular-rxjs-services.out.2"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "ansible-playbooks-tasks",
    "resourceId": "resource.src.official.ansible",
    "supports": "Ansible hoạt động theo mô hình không cần agent (Agentless) qua SSH chuẩn; Idempotency đảm bảo việc chạy lại playbook không làm hỏng trạng thái đang hoạt động",
    "outcomeIds": [
      "ansible.outcome.playbook",
      "ansible.outcome.idempotent"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "ansible-roles-vault",
    "resourceId": "resource.src.official.ansible",
    "supports": "Mô-đun hóa với Ansible Roles; Mã hóa bí mật an toàn với Vault",
    "outcomeIds": [
      "ansible-roles-vault.out.1",
      "ansible-roles-vault.out.2"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "api-contract-testing",
    "resourceId": "resource.src.official.pact",
    "supports": "Consumer định nghĩa chính xác những trường dữ liệu mà nó thực sự sử dụng; Contract testing mang lại sự an tâm của kiểm thử tích hợp với tốc độ của unit test",
    "outcomeIds": [
      "pact.outcome.contract",
      "pact.outcome.independent-deploy"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "appsec-owasp-top10",
    "resourceId": "resource.src.official.owasp-top10",
    "supports": "OWASP Top 10:2025 classifies application risk categories for awareness and prioritization; not implementation guidance.",
    "outcomeIds": [
                    "owasp.outcome.risk-categories"
                  ],
    "status": "REVIEWED"
  },
  {
    "itemId": "aspnet-core-architecture",
    "resourceId": "resource.src.official.aspnet-core",
    "supports": "Middleware pipeline trong ASP.NET Core hoạt động theo mô hình hai chiều (Russian Doll); Hiểu rõ vòng đời: Transient tạo mới mỗi lần, Scoped tạo một lần mỗi request, Singleton một lần duy nhất",
    "outcomeIds": [
      "aspnet-arch.outcome.middleware",
      "aspnet-arch.outcome.lifecycles"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "aspnet-efcore-data",
    "resourceId": "resource.src.official.aspnet-core",
    "supports": "Change Tracker theo dõi trạng thái các thực thể để tự động sinh câu lệnh UPDATE; Include() thực hiện JOIN bảng tại tầng SQL để nạp dữ liệu liên quan",
    "outcomeIds": [
      "efcore.outcome.migrations",
      "efcore.outcome.performance"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "aws-compute-storage",
    "resourceId": "resource.src.official.aws",
    "supports": "Amazon S3 cung cấp độ bền dữ liệu 99.999999999% (11 số 9); AWS Lambda chỉ tính tiền theo số mili-giây hàm thực sự chạy",
    "outcomeIds": [
      "aws-core.outcome.s3",
      "aws-core.outcome.compute"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "aws-networking-vpc",
    "resourceId": "resource.src.official.aws",
    "supports": "VPC cung cấp một trung tâm dữ liệu ảo hoàn toàn biệt lập trên đám mây; Sử dụng IAM Roles với thông tin đăng nhập tạm thời thay vì lưu Access Key cứng",
    "outcomeIds": [
      "aws-net.outcome.vpc",
      "aws-net.outcome.iam"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "backend-api-security",
    "resourceId": "resource.backend.owasp.authorization",
    "supports": "Xác thực cho biết actor là ai, authorization quyết định actor được làm gì; Không lấy ID do caller gửi làm bằng chứng quyền",
    "outcomeIds": [
      "backend-api-security.outcome.authentication-authorization",
      "backend-api-security.outcome.resource-ownership"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-api-security",
    "resourceId": "resource.backend.owasp.rest-security",
    "supports": "Xác thực cho biết actor là ai, authorization quyết định actor được làm gì; Lỗi từ chối cần rõ với client và kín với người ngoài",
    "outcomeIds": [
      "backend-api-security.outcome.authentication-authorization",
      "backend-api-security.outcome.safe-errors"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-api-security",
    "resourceId": "resource.backend.owasp.session-management",
    "supports": "Cookie phiên cần thuộc tính bảo vệ đúng với threat",
    "outcomeIds": [
      "backend-api-security.outcome.session-cookie"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-api-security",
    "resourceId": "resource.backend.mdn.cookies",
    "supports": "Cookie phiên cần thuộc tính bảo vệ đúng với threat",
    "outcomeIds": [
      "backend-api-security.outcome.session-cookie"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-api-security",
    "resourceId": "resource.backend.owasp.logging",
    "supports": "Lỗi từ chối cần rõ với client và kín với người ngoài",
    "outcomeIds": [
      "backend-api-security.outcome.safe-errors"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-background-work",
    "resourceId": "resource.backend.azure.queue-leveling",
    "supports": "Queue tách thời gian tiếp nhận khỏi thời gian xử lý",
    "outcomeIds": [
      "backend-background-work.outcome.queue-boundary"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-background-work",
    "resourceId": "resource.backend.rabbitmq.work-queues",
    "supports": "Queue tách thời gian tiếp nhận khỏi thời gian xử lý",
    "outcomeIds": [
      "backend-background-work.outcome.queue-boundary"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-background-work",
    "resourceId": "resource.backend.rabbitmq.confirms.4_3",
    "supports": "Publisher confirm và consumer ack là hai xác nhận khác nhau; Deduplicate ở ranh giới side effect",
    "outcomeIds": [
      "backend-background-work.outcome.acknowledgment",
      "backend-background-work.outcome.delivery-idempotency"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-background-work",
    "resourceId": "resource.backend.aws.idempotent-apis",
    "supports": "Deduplicate ở ranh giới side effect",
    "outcomeIds": [
      "backend-background-work.outcome.delivery-idempotency"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-background-work",
    "resourceId": "resource.backend.azure.retry",
    "supports": "Retry cần chủ sở hữu và điểm dừng rõ",
    "outcomeIds": [
      "backend-background-work.outcome.retry"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-background-work",
    "resourceId": "resource.backend.aws.timeouts-retries",
    "supports": "Retry cần chủ sở hữu và điểm dừng rõ",
    "outcomeIds": [
      "backend-background-work.outcome.retry"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-background-work",
    "resourceId": "resource.backend.rabbitmq.dlx.4_3",
    "supports": "Retry cần chủ sở hữu và điểm dừng rõ",
    "outcomeIds": [
      "backend-background-work.outcome.retry"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-cache-consistency",
    "resourceId": "resource.backend.azure.cache-aside",
    "supports": "Cache-aside nạp dữ liệu theo nhu cầu; TTL và invalidate đặt giới hạn khác nhau cho dữ liệu stale; Fallback từ cache phải giới hạn tải lên nguồn chính",
    "outcomeIds": [
      "backend-cache-consistency.outcome.cache-aside",
      "backend-cache-consistency.outcome.invalidation",
      "backend-cache-consistency.outcome.cache-failure"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-cache-consistency",
    "resourceId": "resource.backend.sre.monitoring",
    "supports": "Fallback từ cache phải giới hạn tải lên nguồn chính",
    "outcomeIds": [
      "backend-cache-consistency.outcome.cache-failure"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-distributed-failures",
    "resourceId": "resource.backend.aws.timeouts-retries",
    "supports": "Timeout chỉ giới hạn việc chờ, không hủy side effect đã tới server; Retry lồng nhau có thể khuếch đại outage",
    "outcomeIds": [
      "backend-distributed-failures.outcome.timeout",
      "backend-distributed-failures.outcome.partial-failure"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-distributed-failures",
    "resourceId": "resource.backend.aws.idempotent-apis",
    "supports": "Timeout chỉ giới hạn việc chờ, không hủy side effect đã tới server",
    "outcomeIds": [
      "backend-distributed-failures.outcome.timeout"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-distributed-failures",
    "resourceId": "resource.backend.azure.retry",
    "supports": "Retry lồng nhau có thể khuếch đại outage",
    "outcomeIds": [
      "backend-distributed-failures.outcome.partial-failure"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-distributed-failures",
    "resourceId": "resource.backend.sre.cascading-failures",
    "supports": "Retry lồng nhau có thể khuếch đại outage",
    "outcomeIds": [
      "backend-distributed-failures.outcome.partial-failure"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-distributed-failures",
    "resourceId": "resource.backend.sre.overload",
    "supports": "Retry lồng nhau có thể khuếch đại outage",
    "outcomeIds": [
      "backend-distributed-failures.outcome.partial-failure"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-distributed-failures",
    "resourceId": "resource.backend.otel.observability-primer",
    "supports": "Kết hợp metric, log và trace theo câu hỏi điều tra",
    "outcomeIds": [
      "backend-distributed-failures.outcome.telemetry"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-distributed-failures",
    "resourceId": "resource.backend.sre.monitoring",
    "supports": "Kết hợp metric, log và trace theo câu hỏi điều tra; Đo phân bố latency và dấu hiệu bão hòa",
    "outcomeIds": [
      "backend-distributed-failures.outcome.telemetry",
      "backend-distributed-failures.outcome.performance"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "backend-distributed-failures",
    "resourceId": "resource.backend.owasp.logging",
    "supports": "Kết hợp metric, log và trace theo câu hỏi điều tra",
    "outcomeIds": [
      "backend-distributed-failures.outcome.telemetry"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "bash-advanced-automation",
    "resourceId": "resource.src.official.bash",
    "supports": "Lập trình phòng thủ với Bash; Thu dọn tài nguyên với lệnh Trap",
    "outcomeIds": [
      "bash-advanced-automation.out.1",
      "bash-advanced-automation.out.2"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "bash-scripting-core",
    "resourceId": "resource.src.official.bash",
    "supports": "`set -euo pipefail` biến Bash từ một công cụ mong manh thành một ngôn ngữ kịch bản an toàn; Mọi lệnh trên Linux đều trả về một mã số nguyên từ 0 đến 255 biểu thị kết quả",
    "outcomeIds": [
      "bash.outcome.strict-mode",
      "bash.outcome.automation"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "cicd-fundamentals",
    "resourceId": "resource.backend.github-actions.secrets",
    "supports": "Secret thuộc ranh giới job, không thuộc source",
    "outcomeIds": [
      "cicd-fundamentals.outcome.secrets"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "cicd-pipeline-design",
    "resourceId": "resource.backend.github-actions.cache",
    "supports": "Mục tiêu số một của CI là cung cấp phản hồi nhanh nhất có thể cho lập trình viên; Cache dependency phải có identity và fallback",
    "outcomeIds": [
      "cicd.outcome.pipeline",
      "cicd.outcome.caching"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "cicd-pipeline-design",
    "resourceId": "resource.backend.github-actions.secrets",
    "supports": "Tuyệt đối không bao giờ hardcode credentials hay in token ra màn hình log",
    "outcomeIds": [
      "cicd.outcome.pipeline"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "cloud-fundamentals",
    "resourceId": "resource.src.aws_well",
    "supports": "Mô hình dịch vụ và trách nhiệm chung; Identity và mức phơi lộ mạng; Elasticity và giới hạn tài nguyên; Availability, failure domain và phục hồi; Chi phí là thuộc tính vận hành",
    "outcomeIds": [
      "cloud-fundamentals.outcome.1",
      "cloud-fundamentals.outcome.2",
      "cloud-fundamentals.outcome.3",
      "cloud-fundamentals.outcome.4"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "cloud-fundamentals",
    "resourceId": "resource.src.perf",
    "supports": "Availability, failure domain và phục hồi",
    "outcomeIds": [
      "cloud-fundamentals.outcome.4"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "cpp-memory-management",
    "resourceId": "resource.src.official.cpp",
    "supports": "RAII gắn liền việc thu hồi tài nguyên với thời điểm hủy đối tượng; Con trỏ thông minh thể hiện ngữ nghĩa sở hữu rõ ràng",
    "outcomeIds": [
      "cpp-memory.outcome.raii",
      "cpp-memory.outcome.smart-pointers"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "cpp-modern-features",
    "resourceId": "resource.src.official.cpp",
    "supports": "Move semantics chuyển giao quyền sở hữu con trỏ thay vì nhân bản dữ liệu; Quy tắc số 5 định hình hành vi sao chép và di chuyển của class",
    "outcomeIds": [
      "cpp-modern.outcome.move",
      "cpp-modern.outcome.stl"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "csharp-async-threading",
    "resourceId": "resource.src.official.csharp",
    "supports": "Trình biên dịch C# biên dịch phương thức async thành một state machine; CancellationToken cung cấp cơ chế hủy tác vụ hợp tác (cooperative cancellation)",
    "outcomeIds": [
      "csharp-async.outcome.nonblocking",
      "csharp-async.outcome.cancellation"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "csharp-language-fundamentals",
    "resourceId": "resource.src.official.csharp",
    "supports": "LINQ chuyển đổi thao tác vòng lặp mệnh lệnh sang truy vấn khai báo; Record trong C# cung cấp ngữ nghĩa so sánh theo giá trị và tính bất biến",
    "outcomeIds": [
      "csharp-basics.outcome.linq",
      "csharp-basics.outcome.records"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "css-modern-layouts",
    "resourceId": "resource.src.official.css",
    "supports": "box-sizing: border-box giúp kích thước phần tử bao gồm cả padding và border; Flexbox dành cho bố cục một chiều; Grid dành cho bố cục hai chiều",
    "outcomeIds": [
      "css-layouts.outcome.flexbox",
      "css-layouts.outcome.grid"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "css-responsive-media",
    "resourceId": "resource.src.official.css",
    "supports": "Mobile-first bắt đầu từ giao diện đơn giản nhất cho màn hình nhỏ; CSS Variables cho phép thay đổi theme trong thời gian chạy",
    "outcomeIds": [
      "css-responsive.outcome.mobile-first",
      "css-responsive.outcome.variables"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "data-engineering-fundamentals",
    "resourceId": "resource.src.learn.de-ingestion",
    "supports": "Các bước pipeline và data contract",
    "outcomeIds": [
      "data-engineering-fundamentals.outcome.1"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "data-engineering-fundamentals",
    "resourceId": "resource.postgresql.18.constraints",
    "supports": "Các bước pipeline và data contract",
    "outcomeIds": [
      "data-engineering-fundamentals.outcome.1"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "data-engineering-fundamentals",
    "resourceId": "resource.src.learn.de-batchstream",
    "supports": "Đánh đổi giữa batch và stream",
    "outcomeIds": [
      "data-engineering-fundamentals.outcome.2"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "data-engineering-fundamentals",
    "resourceId": "resource.src.learn.de-quality",
    "supports": "Chất lượng dữ liệu và lineage",
    "outcomeIds": [
      "data-engineering-fundamentals.outcome.3"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "data-engineering-fundamentals",
    "resourceId": "resource.src.learn.de-airflow",
    "supports": "Idempotency, retry và backfill",
    "outcomeIds": [
      "data-engineering-fundamentals.outcome.4"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "data-engineering-fundamentals",
    "resourceId": "resource.src.perf",
    "supports": "Orchestration và quan sát",
    "outcomeIds": [
      "data-engineering-fundamentals.outcome.4"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "data-lakehouse-architecture",
    "resourceId": "resource.src.official.spark",
    "supports": "Giao dịch ACID trên lưu trữ đối tượng; Kiến trúc phân tầng Medallion",
    "outcomeIds": [
      "data-lakehouse-architecture.out.1",
      "data-lakehouse-architecture.out.2"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "data-pipeline-quality",
    "resourceId": "resource.src.learn.de-quality",
    "supports": "dbt data tests: assertion, generic tests, warn/error severity and stored failure rows.",
    "outcomeIds": [
                    "data-pipeline-quality.outcome.2"
                  ],
    "status": "REVIEWED"
  },
  {
    "itemId": "data-warehousing-modeling",
    "resourceId": "resource.src.official.spark",
    "supports": "Mô hình hóa thứ nguyên tách biệt số đo kinh doanh khỏi các góc nhìn ngữ cảnh; Data Lakehouse kết hợp tính linh hoạt của Lake với độ tin cậy ACID của Warehouse",
    "outcomeIds": [
      "data-wh.outcome.star-schema",
      "data-wh.outcome.scd2"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "deep-learning-fundamentals",
    "resourceId": "resource.src.learn.dl-mlp",
    "supports": "Biểu diễn bằng các layer",
    "outcomeIds": [
      "deep-learning-fundamentals.outcome.1"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "deep-learning-fundamentals",
    "resourceId": "resource.src.pytorch",
    "supports": "Official PyTorch tutorial supports loss, backpropagation, batch optimization and learning-rate behavior.",
    "outcomeIds": [
      "deep-learning-fundamentals.outcome.2",
      "deep-learning-fundamentals.outcome.3"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "deep-learning-fundamentals",
    "resourceId": "resource.src.learn.dl-generalization",
    "supports": "Generalization và regularization",
    "outcomeIds": [
      "deep-learning-fundamentals.outcome.4"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "devsecops-pipeline",
    "resourceId": "resource.src.official.owasp-top10",
    "supports": "Sửa một lỗ hổng bảo mật khi đang gõ code rẻ hơn gấp trăm lần khi hệ thống đã bị hack trên production; 80-90% mã nguồn ứng dụng hiện đại đến từ các thư viện mã nguồn mở bên ngoài",
    "outcomeIds": [
      "devsecops.outcome.sca",
      "devsecops.outcome.secret-leak"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "django-orm-models",
    "resourceId": "resource.src.official.django",
    "supports": "Django QuerySet chỉ thực sự truy vấn cơ sở dữ liệu khi được đánh giá (evaluated); select_related dùng cho quan hệ 1-1 và 1-N; prefetch_related dùng cho N-N và ngược 1-N",
    "outcomeIds": [
      "django-orm.outcome.querysets",
      "django-orm.outcome.migrations"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "docker",
    "resourceId": "resource.src.docker",
    "supports": "Image và container",
    "outcomeIds": [
      "docker.outcome.1"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "docker",
    "resourceId": "resource.src.learn.docker-build",
    "supports": "Build context và khả năng tái lập",
    "outcomeIds": [
      "docker.outcome.2"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "docker",
    "resourceId": "resource.src.learn.docker-secrets",
    "supports": "Build context và khả năng tái lập",
    "outcomeIds": [
      "docker.outcome.2"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "docker",
    "resourceId": "resource.src.learn.docker-runtime",
    "supports": "Process, cấu hình và dữ liệu bền vững; Port và kết nối giữa dịch vụ; Giới hạn tài nguyên và quyền",
    "outcomeIds": [
      "docker.outcome.3",
      "docker.outcome.4"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "docker",
    "resourceId": "resource.src.learn.docker-volumes",
    "supports": "Process, cấu hình và dữ liệu bền vững",
    "outcomeIds": [
      "docker.outcome.3"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "docker",
    "resourceId": "resource.src.learn.docker-rootless",
    "supports": "Giới hạn tài nguyên và quyền",
    "outcomeIds": [
      "docker.outcome.4"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "docker-compose-orchestration",
    "resourceId": "resource.src.official.docker",
    "supports": "Docker Compose khai báo toàn bộ hạ tầng phát triển dưới dạng mã nguồn (IaC); Docker Compose tự động cấp phát máy chủ DNS nội bộ cho mạng bridged",
    "outcomeIds": [
      "docker-compose.outcome.stack",
      "docker-compose.outcome.healthcheck"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "docker-security-best-practices",
    "resourceId": "resource.src.official.docker",
    "supports": "Multi-stage builds tách biệt môi trường biên dịch khỏi môi trường chạy thực tế; Mặc định tiến trình trong container chạy với quyền root của máy chủ host",
    "outcomeIds": [
      "docker-sec.outcome.multistage",
      "docker-sec.outcome.nonroot"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "e2e-testing-playwright",
    "resourceId": "resource.src.official.playwright",
    "supports": "Playwright tự động chờ đợi phần tử có thể tương tác trước khi hành động; Tìm kiếm phần tử theo góc nhìn của người dùng thực tế",
    "outcomeIds": [
      "playwright.outcome.e2e-flow",
      "playwright.outcome.pom"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "eda-visualization",
    "resourceId": "resource.src.nist-stat",
    "supports": "Cấu trúc và dữ liệu thiếu; Kiểm tra phân phối và ngoại lệ; Mối liên hệ và dấu hiệu rò rỉ dữ liệu",
    "outcomeIds": [
      "eda-visualization.outcome.1",
      "eda-visualization.outcome.2",
      "eda-visualization.outcome.3"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "eda-visualization",
    "resourceId": "resource.src.pandas",
    "supports": "Cấu trúc và dữ liệu thiếu; Kiểm tra phân phối và ngoại lệ; Mối liên hệ và dấu hiệu rò rỉ dữ liệu",
    "outcomeIds": [
      "eda-visualization.outcome.1",
      "eda-visualization.outcome.2",
      "eda-visualization.outcome.3"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "event-driven-architecture",
    "resourceId": "resource.src.official.martin-fowler-microservices",
    "supports": "Lưu dữ liệu nghiệp vụ và sự kiện vào cùng một giao dịch database địa phương duy nhất; Trong hệ thống mạng phân tán, thông điệp luôn có thể bị gửi trùng lặp ít nhất một lần (At-least-once)",
    "outcomeIds": [
      "eda.outcome.outbox",
      "eda.outcome.idempotent-consumer"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "fastapi-endpoints-pydantic",
    "resourceId": "resource.src.official.fastapi",
    "supports": "Pydantic phân tích và xác thực dữ liệu dựa trên Type Hints chuẩn của Python; Depends() trong FastAPI vừa giải quyết phụ thuộc vừa quản lý dọn dẹp tài nguyên",
    "outcomeIds": [
      "fastapi.outcome.validation",
      "fastapi.outcome.di"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "frontend-performance-delivery",
    "resourceId": "resource.src.web-vitals",
    "supports": "Đo trải nghiệm thực tế của người dùng; Ưu tiên nội dung thiết yếu; Giới hạn công việc trong lúc tương tác",
    "outcomeIds": [
      "frontend-performance-delivery.outcome.1",
      "frontend-performance-delivery.outcome.2",
      "frontend-performance-delivery.outcome.3"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "git-branching-strategies",
    "resourceId": "resource.src.official.git",
    "supports": "Trunk-Based Development là bí quyết cốt lõi để đạt được vận tốc phân phối phần mềm cao; Quy tắc vàng của Rebase: Tuyệt đối không bao giờ rebase trên các nhánh công khai dùng chung",
    "outcomeIds": [
      "git-strat.outcome.trunk-based",
      "git-strat.outcome.rebase"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "git-collaboration",
    "resourceId": "resource.git.pro.recording-changes",
    "supports": "Index là nội dung dự định ghi vào commit; Remote-tracking ref là quan sát lần fetch gần nhất",
    "outcomeIds": [
      "git-collaboration.outcome.snapshot",
      "git-collaboration.outcome.refs-remotes"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "git-collaboration",
    "resourceId": "resource.git.pro.rebase",
    "supports": "Remote-tracking ref là quan sát lần fetch gần nhất; Tên branch là ref nhẹ tới một commit",
    "outcomeIds": [
      "git-collaboration.outcome.refs-remotes",
      "git-collaboration.outcome.branches-conflicts"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "git-collaboration",
    "resourceId": "resource.git.pro.branching-merging",
    "supports": "Tên branch là ref nhẹ tới một commit",
    "outcomeIds": [
      "git-collaboration.outcome.branches-conflicts"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "git-github-workflow",
    "resourceId": "resource.github.pull-requests.about",
    "supports": "Pull request trình bày đề xuất hợp nhất; Nền tảng hỗ trợ Git nhưng không thay định nghĩa của Git",
    "outcomeIds": [
      "git-github-workflow.outcome.pull-request",
      "git-github-workflow.outcome.platform-boundary"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "git-github-workflow",
    "resourceId": "resource.git.pro.rebase",
    "supports": "Nền tảng hỗ trợ Git nhưng không thay định nghĩa của Git",
    "outcomeIds": [
      "git-github-workflow.outcome.platform-boundary"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "git-recovery",
    "resourceId": "resource.git.pro.branching-merging",
    "supports": "Conflict chỉ là vùng Git không thể chọn thay bạn",
    "outcomeIds": [
      "git-recovery.outcome.conflicts"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "git-recovery",
    "resourceId": "resource.git.pro.reset-demystified",
    "supports": "Chọn cách sửa lịch sử theo người đang tham chiếu nó",
    "outcomeIds": [
      "git-recovery.outcome.recover"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "git-recovery",
    "resourceId": "resource.git.pro.revision-selection",
    "supports": "Chọn cách sửa lịch sử theo người đang tham chiếu nó",
    "outcomeIds": [
      "git-recovery.outcome.recover"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "git-recovery",
    "resourceId": "resource.git.pro.rewriting-history",
    "supports": "Chọn cách sửa lịch sử theo người đang tham chiếu nó",
    "outcomeIds": [
      "git-recovery.outcome.recover"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "git-recovery",
    "resourceId": "resource.git.reflog.manual",
    "supports": "Chọn cách sửa lịch sử theo người đang tham chiếu nó",
    "outcomeIds": [
      "git-recovery.outcome.recover"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "git-repository-hygiene",
    "resourceId": "resource.github.ignoring-files",
    "supports": "Ignore không gỡ dữ liệu đã vào index hoặc lịch sử",
    "outcomeIds": [
      "git-repository-hygiene.outcome.ignore-secrets"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "git-repository-hygiene",
    "resourceId": "resource.github.removing-sensitive-data",
    "supports": "Ignore không gỡ dữ liệu đã vào index hoặc lịch sử",
    "outcomeIds": [
      "git-repository-hygiene.outcome.ignore-secrets"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "git-repository-hygiene",
    "resourceId": "resource.git.project.tagging",
    "supports": "Tag là ref cần phát hành tới remote",
    "outcomeIds": [
      "git-repository-hygiene.outcome.tags"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "golang-basics",
    "resourceId": "resource.src.official.golang",
    "supports": "Lỗi là giá trị thông thường (Errors are values), không phải exceptions ẩn; Interface trong Go thỏa mãn ngầm định (duck typing tại compile-time); Slice là cấu trúc view tham chiếu gồm pointer, length và capacity",
    "outcomeIds": [
      "golang-basics.outcome.types",
      "golang-basics.outcome.interfaces"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "golang-concurrency",
    "resourceId": "resource.src.official.golang",
    "supports": "Đừng giao tiếp bằng cách chia sẻ bộ nhớ; hãy chia sẻ bộ nhớ bằng cách giao tiếp; Channel đóng để báo hiệu kết thúc dữ liệu, không dùng để giải phóng bộ nhớ; Context mang deadline, tín hiệu hủy và metadata theo yêu cầu",
    "outcomeIds": [
      "golang-concurrency.outcome.channels",
      "golang-concurrency.outcome.cancellation"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "golang-standard-library",
    "resourceId": "resource.src.official.golang",
    "supports": "io.Reader và io.Writer là nền tảng trừu tượng hóa dòng dữ liệu của Go; Table-driven tests là mẫu kiểm thử chuẩn mực trong Go",
    "outcomeIds": [
      "golang-stdlib.outcome.io",
      "golang-stdlib.outcome.testing"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "html5-semantic-structure",
    "resourceId": "resource.src.official.html",
    "supports": "Thẻ ngữ nghĩa truyền tải ý nghĩa tài liệu, không dùng chỉ để hiển thị; Mỗi input cần liên kết tường minh với một `<label>`",
    "outcomeIds": [
      "html5.outcome.semantics",
      "html5.outcome.forms"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "http-api-fundamentals",
    "resourceId": "resource.backend.owasp.rest-security",
    "supports": "Validation và quyền tài nguyên là hai lớp riêng",
    "outcomeIds": [
      "http-api-fundamentals.outcome.validation-ownership"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "http-api-fundamentals",
    "resourceId": "resource.sql.postgresql18.limit-offset",
    "supports": "Phân trang phải có giới hạn và thứ tự xác định",
    "outcomeIds": [
      "http-api-fundamentals.outcome.pagination"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "http-api-fundamentals",
    "resourceId": "resource.backend.azure.retry",
    "supports": "Timeout không chứng minh server chưa xử lý",
    "outcomeIds": [
      "http-api-fundamentals.outcome.timeouts-retries"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "http-api-fundamentals",
    "resourceId": "resource.backend.aws.timeouts-retries",
    "supports": "Timeout không chứng minh server chưa xử lý",
    "outcomeIds": [
      "http-api-fundamentals.outcome.timeouts-retries"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "http-api-fundamentals",
    "resourceId": "resource.backend.aws.idempotent-apis",
    "supports": "Timeout không chứng minh server chưa xử lý",
    "outcomeIds": [
      "http-api-fundamentals.outcome.timeouts-retries"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "http-api-fundamentals",
    "resourceId": "resource.network.mdnoverview.current",
    "supports": "Giữ nguyên semantics khi cách truyền thay đổi",
    "outcomeIds": [
      "http-api-fundamentals.outcome.protocol-versions"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "http-api-fundamentals",
    "resourceId": "resource.network.rfc9110",
    "supports": "Giữ nguyên semantics khi cách truyền thay đổi",
    "outcomeIds": [
      "http-api-fundamentals.outcome.protocol-versions"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "http-api-fundamentals",
    "resourceId": "resource.network.rfc9112",
    "supports": "Giữ nguyên semantics khi cách truyền thay đổi",
    "outcomeIds": [
      "http-api-fundamentals.outcome.protocol-versions"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "http-api-fundamentals",
    "resourceId": "resource.network.rfc9113",
    "supports": "Giữ nguyên semantics khi cách truyền thay đổi",
    "outcomeIds": [
      "http-api-fundamentals.outcome.protocol-versions"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "http-api-fundamentals",
    "resourceId": "resource.network.rfc9114",
    "supports": "Giữ nguyên semantics khi cách truyền thay đổi",
    "outcomeIds": [
      "http-api-fundamentals.outcome.protocol-versions"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "infrastructure-as-code",
    "resourceId": "resource.src.terraform",
    "supports": "Trạng thái mong muốn và kế hoạch; State và quyền sở hữu; Thay đổi hạ tầng nhỏ và dễ review",
    "outcomeIds": [
      "infrastructure-as-code.outcome.1",
      "infrastructure-as-code.outcome.2",
      "infrastructure-as-code.outcome.3"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "integration-testing",
    "resourceId": "resource.src.http",
    "supports": "Kiểm thử đúng ranh giới có thể phát sinh lỗi",
    "outcomeIds": [
      "integration-testing.outcome.1"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "integration-testing",
    "resourceId": "resource.src.learn.test-pyramid",
    "supports": "Kiểm thử đúng ranh giới có thể phát sinh lỗi; Thiết lập xác định và chẩn đoán lỗi",
    "outcomeIds": [
      "integration-testing.outcome.1",
      "integration-testing.outcome.3"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "integration-testing",
    "resourceId": "resource.src.pact-how-it-works",
    "supports": "Hợp đồng giữa consumer và provider",
    "outcomeIds": [
      "integration-testing.outcome.2"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "integration-testing",
    "resourceId": "resource.src.learn.test-e2e-cost",
    "supports": "Thiết lập xác định và chẩn đoán lỗi",
    "outcomeIds": [
      "integration-testing.outcome.3"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "java-build-testing",
    "resourceId": "resource.java.maven.five_minutes",
    "supports": "Maven và Gradle là hai lựa chọn build",
    "outcomeIds": [
      "java-build-testing.outcome.build-tool"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "java-build-testing",
    "resourceId": "resource.java.gradle.getting_started",
    "supports": "Maven và Gradle là hai lựa chọn build",
    "outcomeIds": [
      "java-build-testing.outcome.build-tool"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "java-build-testing",
    "resourceId": "resource.java.junit.6_1_3",
    "supports": "Test ghi thành hợp đồng hành vi nhỏ",
    "outcomeIds": [
      "java-build-testing.outcome.junit"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "java-concurrency",
    "resourceId": "resource.java.oracle.concurrent25",
    "supports": "Đồng bộ theo invariant chứ không theo từng biến riêng",
    "outcomeIds": [
      "java-concurrency.outcome.shared-state"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "java-concurrency",
    "resourceId": "resource.java.oracle.jls25.threads",
    "supports": "Đồng bộ theo invariant chứ không theo từng biến riêng; Visibility cần quan hệ đồng bộ được định nghĩa",
    "outcomeIds": [
      "java-concurrency.outcome.shared-state",
      "java-concurrency.outcome.visibility"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "java-fundamentals",
    "resourceId": "resource.java.dev.basics",
    "supports": "JDK, bytecode và JVM là các ranh giới khác nhau; Kiểu, nhánh và method phải lộ trường hợp biên",
    "outcomeIds": [
      "java-fundamentals.outcome.setup",
      "java-fundamentals.outcome.language"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "java-fundamentals",
    "resourceId": "resource.java.oracle.jls25",
    "supports": "JDK, bytecode và JVM là các ranh giới khác nhau; Kiểu, nhánh và method phải lộ trường hợp biên; Interface và composition làm rõ trách nhiệm; Chọn collection từ quy tắc tra cứu và trùng lặp; Exception biểu diễn đường lỗi cần được xử lý ở đúng ranh giới",
    "outcomeIds": [
      "java-fundamentals.outcome.setup",
      "java-fundamentals.outcome.language",
      "java-fundamentals.outcome.objects",
      "java-fundamentals.outcome.collections",
      "java-fundamentals.outcome.exceptions"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "java-fundamentals",
    "resourceId": "resource.java.oracle.jls25.classes",
    "supports": "Interface và composition làm rõ trách nhiệm",
    "outcomeIds": [
      "java-fundamentals.outcome.objects"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "java-fundamentals",
    "resourceId": "resource.java.oracle.tutorial.collections",
    "supports": "Chọn collection từ quy tắc tra cứu và trùng lặp",
    "outcomeIds": [
      "java-fundamentals.outcome.collections"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "java-fundamentals",
    "resourceId": "resource.java.oracle.util25",
    "supports": "Chọn collection từ quy tắc tra cứu và trùng lặp",
    "outcomeIds": [
      "java-fundamentals.outcome.collections"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "java-fundamentals",
    "resourceId": "resource.java.oracle.tutorial.try-with-resources",
    "supports": "Exception biểu diễn đường lỗi cần được xử lý ở đúng ranh giới",
    "outcomeIds": [
      "java-fundamentals.outcome.exceptions"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "java-io-streams",
    "resourceId": "resource.java.oracle.nio25",
    "supports": "I/O phân biệt byte, ký tự và nơi phát sinh lỗi",
    "outcomeIds": [
      "java-io-streams.outcome.io"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "java-io-streams",
    "resourceId": "resource.java.oracle.tutorial.try-with-resources",
    "supports": "I/O phân biệt byte, ký tự và nơi phát sinh lỗi",
    "outcomeIds": [
      "java-io-streams.outcome.io"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "java-io-streams",
    "resourceId": "resource.java.oracle.stream25",
    "supports": "Stream mô tả phép biến đổi chứ không sở hữu collection",
    "outcomeIds": [
      "java-io-streams.outcome.streams"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "java-io-streams",
    "resourceId": "resource.java.oracle.jls25",
    "supports": "Stream mô tả phép biến đổi chứ không sở hữu collection",
    "outcomeIds": [
      "java-io-streams.outcome.streams"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "java-jvm-diagnostics",
    "resourceId": "resource.java.oracle.jdk25.diagnostic-tools",
    "supports": "Tên lỗi và process metrics xác định lớp điều tra tiếp theo; Chụp đúng loại dữ liệu cho câu hỏi",
    "outcomeIds": [
      "java-jvm-diagnostics.outcome.classify",
      "java-jvm-diagnostics.outcome.jcmd"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "java-jvm-diagnostics",
    "resourceId": "resource.java.oracle.jdk25.jcmd",
    "supports": "Tên lỗi và process metrics xác định lớp điều tra tiếp theo; Chụp đúng loại dữ liệu cho câu hỏi",
    "outcomeIds": [
      "java-jvm-diagnostics.outcome.classify",
      "java-jvm-diagnostics.outcome.jcmd"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "javascript-fundamentals",
    "resourceId": "resource.src.js-guide",
    "supports": "Giá trị, ép kiểu và phép so sánh; Phạm vi từ vựng và closure; Promise và luồng xử lý bất đồng bộ",
    "outcomeIds": [
      "javascript-fundamentals.outcome.1",
      "javascript-fundamentals.outcome.2",
      "javascript-fundamentals.outcome.3"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "kafka-consumer-groups-delivery",
    "resourceId": "resource.src.official.kafka",
    "supports": "Cơ chế mở rộng với Consumer Groups; Quản lý Offset và Độ tin cậy",
    "outcomeIds": [
      "kafka-consumer-groups-delivery.out.1",
      "kafka-consumer-groups-delivery.out.2"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "kafka-event-streaming",
    "resourceId": "resource.src.official.kafka",
    "supports": "Kafka chỉ đảm bảo thứ tự thông điệp tuyệt đối trong phạm vi một Partition duy nhất; Kafka sử dụng mô hình kéo (Pull model) cho phép Consumer tự kiểm soát tốc độ xử lý",
    "outcomeIds": [
      "kafka.outcome.partitions",
      "kafka.outcome.consumer-group"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "kubernetes-fundamentals",
    "resourceId": "resource.src.k8s",
    "supports": "Desired state và reconciliation; Pod và workload controller",
    "outcomeIds": [
      "kubernetes-fundamentals.outcome.1",
      "kubernetes-fundamentals.outcome.2"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "kubernetes-fundamentals",
    "resourceId": "resource.src.learn.k8s-services",
    "supports": "Service và discovery ổn định",
    "outcomeIds": [
      "kubernetes-fundamentals.outcome.3"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "kubernetes-fundamentals",
    "resourceId": "resource.src.learn.k8s-probes",
    "supports": "Probe sức khỏe và readiness",
    "outcomeIds": [
      "kubernetes-fundamentals.outcome.4"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "kubernetes-fundamentals",
    "resourceId": "resource.src.learn.k8s-resources",
    "supports": "Tài nguyên và cấu hình",
    "outcomeIds": [
      "kubernetes-fundamentals.outcome.4"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "kubernetes-networking-ingress",
    "resourceId": "resource.src.official.kubernetes",
    "supports": "Service cung cấp một địa chỉ IP ảo (Virtual IP) và DNS cố định cho nhóm Pods; Ingress là tầng định tuyến thông minh (Layer 7) hoạt động như một reverse proxy cổng vào",
    "outcomeIds": [
      "k8s-net.outcome.ingress",
      "k8s-net.outcome.services"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "linux-system-administration",
    "resourceId": "resource.linux.ubuntu.systemd-service",
    "supports": "Systemd là hệ thống khởi tạo và giám sát tiến trình chuẩn mực trên Linux hiện đại",
    "outcomeIds": [
      "linux-admin.outcome.systemd"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "linux-system-administration",
    "resourceId": "resource.src.official.linux-man",
    "supports": "Mỗi ứng dụng mạng cần chạy dưới một người dùng chuyên biệt không có quyền root",
    "outcomeIds": [
      "linux-admin.outcome.troubleshoot"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "llm-applications",
    "resourceId": "resource.src.openai",
    "supports": "Xác định tác vụ và mức bất định của model",
    "outcomeIds": [
      "llm-applications.outcome.1"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "llm-applications",
    "resourceId": "resource.src.learn.llm-evals",
    "supports": "Xác định tác vụ và bất định của model; Đánh giá và ca hồi quy",
    "outcomeIds": [
      "llm-applications.outcome.1",
      "llm-applications.outcome.4"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "llm-applications",
    "resourceId": "resource.src.learn.llm-rag-eval",
    "supports": "Context và thông tin có căn cứ; Đánh giá và ca hồi quy",
    "outcomeIds": [
      "llm-applications.outcome.2",
      "llm-applications.outcome.4"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "llm-applications",
    "resourceId": "resource.src.learn.llm-output",
    "supports": "Output có cấu trúc và ranh giới tool",
    "outcomeIds": [
      "llm-applications.outcome.3"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "llm-applications",
    "resourceId": "resource.src.learn.llm-tools",
    "supports": "Output có cấu trúc và ranh giới tool",
    "outcomeIds": [
      "llm-applications.outcome.3"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "llm-applications",
    "resourceId": "resource.src.learn.llm-security",
    "supports": "An toàn, quyền riêng tư và vận hành",
    "outcomeIds": [
      "llm-applications.outcome.4"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "load-balancing-caching",
    "resourceId": "resource.src.official.martin-fowler-microservices",
    "supports": "Đưa nội dung đến càng gần người dùng càng tốt giúp giảm thiểu độ trễ vật lý; Vô hiệu hóa bộ nhớ đệm là một trong hai bài toán khó nhất của khoa học máy tính",
    "outcomeIds": [
      "lb-cache.outcome.cdn",
      "lb-cache.outcome.stampede"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "machine-learning-fundamentals",
    "resourceId": "resource.src.ml",
    "supports": "Bài toán, feature và target; data split, leakage, kiểm định và generalization.",
    "outcomeIds": [
                    "machine-learning-fundamentals.outcome.1",
                    "machine-learning-fundamentals.outcome.2",
                    "machine-learning-fundamentals.outcome.5"
                  ],
    "status": "PENDING"
  },
  {
    "itemId": "machine-learning-fundamentals",
    "resourceId": "resource.src.learn.ml-metrics",
    "supports": "Metric và chi phí lỗi",
    "outcomeIds": [
      "machine-learning-fundamentals.outcome.3"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "machine-learning-fundamentals",
    "resourceId": "resource.src.learn.ml-metrics-vi",
    "supports": "Metric và chi phí lỗi",
    "outcomeIds": [
      "machine-learning-fundamentals.outcome.3"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "machine-learning-fundamentals",
    "resourceId": "resource.src.learn.ml-production",
    "supports": "Distribution shift và giám sát",
    "outcomeIds": [
      "machine-learning-fundamentals.outcome.4"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "microservices-architecture",
    "resourceId": "resource.src.official.martin-fowler-microservices",
    "supports": "Mỗi microservice phải là chủ sở hữu duy nhất đối với kho dữ liệu của nó; Saga thay thế giao dịch hai pha (2PC) bằng một chuỗi các giao dịch cục bộ độc lập",
    "outcomeIds": [
      "microservices.outcome.boundaries",
      "microservices.outcome.database-per-service"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "ml-feature-engineering",
    "resourceId": "resource.src.official.scikit-learn",
    "supports": "Không bao giờ chuẩn hóa dữ liệu dựa trên toàn bộ tập dữ liệu trước khi chia tập kiểm tra; Độ chính xác tổng thể (Accuracy) là chỉ số đánh lừa trong bài toán mất cân bằng",
    "outcomeIds": [
      "ml-features.outcome.pipeline",
      "ml-features.outcome.evaluation"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "mlops-lifecycle",
    "resourceId": "resource.src.official.scikit-learn",
    "supports": "Một thử nghiệm học máy chỉ có giá trị khi nó có thể tái lập hoàn toàn; Mô hình học máy hỏng hóc một cách âm thầm (Silent failure) chứ không báo lỗi sập server",
    "outcomeIds": [
      "mlops.outcome.registry",
      "mlops.outcome.drift"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "mlops-monitoring-drift",
    "resourceId": "resource.src.official.mlflow",
    "supports": "Hiện tượng Data & Concept Drift; Giám sát thống kê liên tục",
    "outcomeIds": [
      "mlops-monitoring-drift.out.1",
      "mlops-monitoring-drift.out.2"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "mobile-cross-platform-core",
    "resourceId": "resource.src.official.react",
    "supports": "Cả React Native và Flutter đều vẽ ra các thành phần đồ họa gốc, không phải chạy trong WebView; Ứng dụng di động phải thích nghi với việc bị hệ điều hành tạm dừng hoặc thu hồi RAM bất cứ lúc nào",
    "outcomeIds": [
      "mobile.outcome.cross-platform",
      "mobile.outcome.performance"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "mongodb-aggregation-pipeline",
    "resourceId": "resource.src.official.mongodb",
    "supports": "Aggregation Pipeline hoạt động như một dây chuyền sản xuất xử lý tài liệu; $lookup thực hiện phép Left Outer Join sang một collection khác",
    "outcomeIds": [
      "mongo-agg.outcome.stages",
      "mongo-agg.outcome.lookup"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "mongodb-document-model",
    "resourceId": "resource.src.official.mongodb",
    "supports": "Dữ liệu được truy cập cùng nhau nên được lưu trữ cùng nhau; Giới hạn kích thước tài liệu BSON là 16MB",
    "outcomeIds": [
      "mongo-model.outcome.embed-vs-ref",
      "mongo-model.outcome.validation"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "mysql-innodb-engine",
    "resourceId": "resource.src.official.mysql",
    "supports": "Trong InnoDB, bảng chính là một cây B-Tree Clustered Index; Buffer Pool là thành phần tiêu thụ RAM lớn nhất và quan trọng nhất của MySQL",
    "outcomeIds": [
      "mysql-innodb.outcome.clustered",
      "mysql-innodb.outcome.locking"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "nestjs-middleware-guards",
    "resourceId": "resource.src.official.nestjs",
    "supports": "Thứ tự thực thi rõ ràng: Middleware -> Guards -> Interceptors (trước) -> Pipes -> Handler -> Interceptors (sau); Guards trả về boolean để quyết định request có được phép tiếp tục hay không",
    "outcomeIds": [
      "nestjs-pipeline.outcome.guards",
      "nestjs-pipeline.outcome.interceptors"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "nestjs-modules-controllers",
    "resourceId": "resource.src.official.nestjs",
    "supports": "NestJS IoC Container quản lý việc khởi tạo và vòng đời của các service; Modules đóng gói tính năng và chỉ công khai những gì cần thiết",
    "outcomeIds": [
      "nestjs-arch.outcome.di",
      "nestjs-arch.outcome.validation"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "network-addressing-routing",
    "resourceId": "resource.network.book.ipv4",
    "supports": "Prefix CIDR chia network bits và host bits; Route chọn next hop, không đảm bảo packet tới ứng dụng; NAT làm thay đổi tuple được quan sát ở từng phía",
    "outcomeIds": [
      "network-addressing-routing.outcome.subnets",
      "network-addressing-routing.outcome.routes",
      "network-addressing-routing.outcome.nat"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "network-addressing-routing",
    "resourceId": "resource.network.rfc4632",
    "supports": "Prefix CIDR chia network bits và host bits",
    "outcomeIds": [
      "network-addressing-routing.outcome.subnets"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "network-addressing-routing",
    "resourceId": "resource.network.rfc3022",
    "supports": "NAT làm thay đổi tuple được quan sát ở từng phía",
    "outcomeIds": [
      "network-addressing-routing.outcome.nat"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "network-protocols-core",
    "resourceId": "resource.src.official.ietf-tcp",
    "supports": "TCP biến một mạng IP chập chờn thành một dòng dữ liệu byte tin cậy, không mất mát và đúng thứ tự",
    "outcomeIds": [
      "net-proto.outcome.dns"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "network-protocols-core",
    "resourceId": "resource.src.official.ietf-tls",
    "supports": "TLS 1.3 loại bỏ các thuật toán mã hóa lỗi thời và cắt giảm thời gian bắt tay xuống một nửa",
    "outcomeIds": [
      "net-proto.outcome.tls"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-dns-resolution",
    "resourceId": "resource.network.book.ipv4-companions",
    "supports": "Resolver che giấu chuỗi tra cứu nhưng không xóa các ranh giới; TTL giới hạn thời gian lưu một câu trả lời DNS; Kiểm tra đúng resolver trước khi chuyển sang lớp kế tiếp",
    "outcomeIds": [
      "networking-dns-resolution.outcome.resolver-path",
      "networking-dns-resolution.outcome.ttl-cache",
      "networking-dns-resolution.outcome.diagnosis"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-dns-resolution",
    "resourceId": "resource.network.rfc1034",
    "supports": "Resolver che giấu chuỗi tra cứu nhưng không xóa các ranh giới; TTL giới hạn thời gian lưu một câu trả lời DNS",
    "outcomeIds": [
      "networking-dns-resolution.outcome.resolver-path",
      "networking-dns-resolution.outcome.ttl-cache"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-dns-resolution",
    "resourceId": "resource.network.rfc1035",
    "supports": "TTL giới hạn thời gian lưu một câu trả lời DNS",
    "outcomeIds": [
      "networking-dns-resolution.outcome.ttl-cache"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-dns-resolution",
    "resourceId": "resource.network.sre.troubleshooting",
    "supports": "Kiểm tra đúng resolver trước khi chuyển sang lớp kế tiếp",
    "outcomeIds": [
      "networking-dns-resolution.outcome.diagnosis"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-fundamentals",
    "resourceId": "resource.network.rfc9293",
    "supports": "TCP và UDP cung cấp ngữ nghĩa khác nhau; Theo dõi request theo các ranh giới; Địa chỉ và port cùng xác định endpoint transport",
    "outcomeIds": [
      "networking-fundamentals.outcome.udp-tcp",
      "networking-fundamentals.outcome.request-trace",
      "networking-fundamentals.outcome.ports"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-fundamentals",
    "resourceId": "resource.network.mdnoverview.current",
    "supports": "HTTP semantics tách khỏi cách vận chuyển; Theo dõi request theo các ranh giới",
    "outcomeIds": [
      "networking-fundamentals.outcome.http-versions",
      "networking-fundamentals.outcome.request-trace"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-fundamentals",
    "resourceId": "resource.network.rfc9110",
    "supports": "HTTP semantics tách khỏi cách vận chuyển",
    "outcomeIds": [
      "networking-fundamentals.outcome.http-versions"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-fundamentals",
    "resourceId": "resource.network.book.overview",
    "supports": "Mỗi lớp giữ một phần trách nhiệm của request; Chọn bước kiểm tra theo bằng chứng gần nhất",
    "outcomeIds": [
      "networking-fundamentals.outcome.layers",
      "networking-fundamentals.outcome.request-trace"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-fundamentals",
    "resourceId": "resource.network.rfc1122",
    "supports": "Mỗi lớp giữ một phần trách nhiệm của request",
    "outcomeIds": [
      "networking-fundamentals.outcome.layers"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-fundamentals",
    "resourceId": "resource.network.book.tcp",
    "supports": "Địa chỉ và port cùng xác định endpoint transport",
    "outcomeIds": [
      "networking-fundamentals.outcome.udp-tcp",
      "networking-fundamentals.outcome.ports"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-fundamentals",
    "resourceId": "resource.network.book.udp",
    "supports": "Địa chỉ và port cùng xác định endpoint transport",
    "outcomeIds": [
      "networking-fundamentals.outcome.udp-tcp",
      "networking-fundamentals.outcome.ports"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-fundamentals",
    "resourceId": "resource.network.rfc768",
    "supports": "Địa chỉ và port cùng xác định endpoint transport",
    "outcomeIds": [
      "networking-fundamentals.outcome.udp-tcp",
      "networking-fundamentals.outcome.ports"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-fundamentals",
    "resourceId": "resource.network.book.ipv4-companions",
    "supports": "Chọn bước kiểm tra theo bằng chứng gần nhất",
    "outcomeIds": [
      "networking-fundamentals.outcome.request-trace"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-fundamentals",
    "resourceId": "resource.network.sre.troubleshooting",
    "supports": "Chọn bước kiểm tra theo bằng chứng gần nhất",
    "outcomeIds": [
      "networking-fundamentals.outcome.request-trace"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-intermediaries",
    "resourceId": "resource.network.mdnoverview.current",
    "supports": "Proxy là một hop có thể thay đổi nơi kết thúc giao thức",
    "outcomeIds": [
      "networking-intermediaries.outcome.proxy"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-intermediaries",
    "resourceId": "resource.network.sre.load-balancing-datacenter",
    "supports": "Health check chỉ nói về điều kiện đã được kiểm tra; Ghi nhận từng hop thay vì suy từ một status",
    "outcomeIds": [
      "networking-intermediaries.outcome.load-balancer",
      "networking-intermediaries.outcome.diagnosis"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-intermediaries",
    "resourceId": "resource.network.sre.troubleshooting",
    "supports": "Ghi nhận từng hop thay vì suy từ một status",
    "outcomeIds": [
      "networking-intermediaries.outcome.diagnosis"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-intermediaries",
    "resourceId": "resource.network.express.trust-proxy",
    "supports": "Forwarded header chỉ đáng tin sau cấu hình proxy có chủ đích",
    "outcomeIds": [
      "networking-intermediaries.outcome.security"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-tls-certificates",
    "resourceId": "resource.network.mdntls.current",
    "supports": "Handshake tạo kênh trước khi request HTTP đi qua; Certificate phải khớp hostname và chuỗi tin cậy; TLS không thay thế quyền ứng dụng",
    "outcomeIds": [
      "networking-tls-certificates.outcome.handshake",
      "networking-tls-certificates.outcome.certificate-identity",
      "networking-tls-certificates.outcome.security-boundary"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-tls-certificates",
    "resourceId": "resource.network.rfc8446",
    "supports": "Handshake tạo kênh trước khi request HTTP đi qua",
    "outcomeIds": [
      "networking-tls-certificates.outcome.handshake"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "networking-tls-certificates",
    "resourceId": "resource.network.owasp.tls.current",
    "supports": "Certificate phải khớp hostname và chuỗi tin cậy; TLS không thay thế quyền ứng dụng",
    "outcomeIds": [
      "networking-tls-certificates.outcome.certificate-identity",
      "networking-tls-certificates.outcome.security-boundary"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "neural-network-architectures",
    "resourceId": "resource.src.official.pytorch",
    "supports": "PyTorch xây dựng đồ thị tính toán động (Dynamic Computational Graph) trong thời gian chạy; Cơ chế Attention cho phép mô hình tập trung vào các phần liên quan nhất của ngữ cảnh",
    "outcomeIds": [
      "pytorch.outcome.training-loop",
      "pytorch.outcome.transformers"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "nextjs-app-router",
    "resourceId": "resource.src.official.nextjs",
    "supports": "Server Components chạy hoàn toàn trên server và không gửi mã JS về client; \"use client\" đánh dấu ranh giới bắt đầu của tương tác người dùng",
    "outcomeIds": [
      "nextjs-app.outcome.rsc",
      "nextjs-app.outcome.routing"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "nextjs-rendering-strategies",
    "resourceId": "resource.src.official.nextjs",
    "supports": "Next.js mở rộng hàm fetch để kiểm soát bộ đệm chi tiết theo từng yêu cầu; Streaming chia nhỏ HTML và gửi về trình duyệt ngay khi sẵn sàng",
    "outcomeIds": [
      "nextjs-render.outcome.isr",
      "nextjs-render.outcome.streaming"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "nodejs-backend-fundamentals",
    "resourceId": "resource.src.learn.node-loop",
    "supports": "I/O bất đồng bộ và event loop",
    "outcomeIds": [
      "nodejs-backend-fundamentals.outcome.1"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "nodejs-backend-fundamentals",
    "resourceId": "resource.src.learn.js-async",
    "supports": "I/O bất đồng bộ và event loop",
    "outcomeIds": [
      "nodejs-backend-fundamentals.outcome.1"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "nodejs-backend-fundamentals",
    "resourceId": "resource.src.node",
    "supports": "Ranh giới HTTP và kiểm tra input; Lỗi và quản lý tài nguyên",
    "outcomeIds": [
      "nodejs-backend-fundamentals.outcome.2",
      "nodejs-backend-fundamentals.outcome.4"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "nodejs-backend-fundamentals",
    "resourceId": "resource.src.http",
    "supports": "Ranh giới HTTP và kiểm tra input",
    "outcomeIds": [
      "nodejs-backend-fundamentals.outcome.2"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "nodejs-backend-fundamentals",
    "resourceId": "resource.src.learn.node-env",
    "supports": "Vòng đời process và cấu hình",
    "outcomeIds": [
      "nodejs-backend-fundamentals.outcome.3"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "nodejs-backend-fundamentals",
    "resourceId": "resource.src.learn.node-modules",
    "supports": "Module và ranh giới service",
    "outcomeIds": [
      "nodejs-backend-fundamentals.outcome.4"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "nodejs-streams-buffers",
    "resourceId": "resource.src.official.nodejs",
    "supports": "Backpressure ngăn ngừa tràn bộ nhớ khi producer nhanh hơn consumer; stream.pipeline tự động dọn dẹp và xử lý lỗi cho toàn bộ chuỗi stream",
    "outcomeIds": [
      "nodejs-streams.outcome.pipeline",
      "nodejs-streams.outcome.backpressure"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "observability-performance-fundamentals",
    "resourceId": "resource.src.learn.obs-signals",
    "supports": "Metric, log và trace",
    "outcomeIds": [
      "observability-performance-fundamentals.outcome.1"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "observability-performance-fundamentals",
    "resourceId": "resource.src.perf",
    "supports": "Phân phối latency và tail; Throughput, lỗi và saturation; Correlation và điều tra nguyên nhân",
    "outcomeIds": [
      "observability-performance-fundamentals.outcome.2",
      "observability-performance-fundamentals.outcome.3",
      "observability-performance-fundamentals.outcome.4"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "observability-performance-fundamentals",
    "resourceId": "resource.src.learn.obs-slo",
    "supports": "Mục tiêu service và cảnh báo",
    "outcomeIds": [
      "observability-performance-fundamentals.outcome.4"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "php-modern-syntax",
    "resourceId": "resource.src.official.php",
    "supports": "declare(strict_types=1) buộc PHP không tự động ép kiểu ngầm; Constructor property promotion định nghĩa và gán thuộc tính ngay tại chữ ký hàm",
    "outcomeIds": [
      "php-modern.outcome.types",
      "php-modern.outcome.syntax"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "playwright-pom-network-mocking",
    "resourceId": "resource.src.official.playwright",
    "supports": "Mẫu thiết kế Page Object Model; Đánh chặn và giả lập mạng",
    "outcomeIds": [
      "playwright-pom-network-mocking.out.1",
      "playwright-pom-network-mocking.out.2"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "postgresql-advanced-types",
    "resourceId": "resource.src.official.postgresql",
    "supports": "JSONB phân tích cú pháp một lần và lưu trữ dưới dạng cây nhị phân đã sắp xếp; Chỉ mục GIN (Generalized Inverted Index) trỏ từ từng giá trị phần tử đến các hàng chứa nó",
    "outcomeIds": [
      "postgres-jsonb.outcome.query",
      "postgres-jsonb.outcome.gin"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "programming-foundations",
    "resourceId": "resource.network.sre.troubleshooting",
    "supports": "Chẩn đoán theo bằng chứng có thể tái hiện",
    "outcomeIds": [
      "programming-foundations.outcome.debugging"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "python-advanced-paradigms",
    "resourceId": "resource.src.official.python",
    "supports": "Generator sinh dữ liệu lười (lazy evaluation) thay vì giữ danh sách trong RAM; Decorator mở rộng hành vi hàm mà không làm biến dạng mã nguồn gốc; Context manager đảm bảo giải phóng tài nguyên tin cậy",
    "outcomeIds": [
      "python-advanced.outcome.generators",
      "python-advanced.outcome.decorators"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "python-fundamentals",
    "resourceId": "resource.src.python",
    "supports": "Tên biến tham chiếu tới object; Vai trò của collection dựng sẵn; Iteration và comprehension",
    "outcomeIds": [
      "python-fundamentals.outcome.1",
      "python-fundamentals.outcome.2",
      "python-fundamentals.outcome.3"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "python-fundamentals",
    "resourceId": "resource.src.python-controlflow",
    "supports": "Tên biến tham chiếu tới object; Iteration và comprehension; Hàm và hợp đồng đối số",
    "outcomeIds": [
      "python-fundamentals.outcome.1",
      "python-fundamentals.outcome.3",
      "python-fundamentals.outcome.4"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "python-fundamentals",
    "resourceId": "resource.src.python-typing",
    "supports": "Hàm và hợp đồng đối số",
    "outcomeIds": [
      "python-fundamentals.outcome.4"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "python-fundamentals",
    "resourceId": "resource.src.python-errors",
    "supports": "Exception và module",
    "outcomeIds": [
      "python-fundamentals.outcome.4"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "python-fundamentals",
    "resourceId": "resource.src.python-modules",
    "supports": "Exception và module",
    "outcomeIds": [
      "python-fundamentals.outcome.4"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "python-packages-virtualenvs",
    "resourceId": "resource.src.official.python",
    "supports": "Virtual environment ngăn ngừa xung đột phiên bản thư viện dùng chung; Khai báo phụ thuộc cần phân biệt range chấp nhận và lock file chính xác",
    "outcomeIds": [
      "python-pkg.outcome.venv",
      "python-pkg.outcome.lock"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "qa-risk-testing",
    "resourceId": "resource.src.testing-syllabus-v4-0-1",
    "supports": "Chọn kiểm thử theo rủi ro; Charter kiểm thử thăm dò; Báo cáo lỗi có thể xử lý",
    "outcomeIds": [
      "qa-risk-testing.outcome.1",
      "qa-risk-testing.outcome.2",
      "qa-risk-testing.outcome.3"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "react-fundamentals",
    "resourceId": "resource.src.react",
    "supports": "Component, props và composition; State và render; Identity trong danh sách và state component; Event và effect; State điều khiển tương tác",
    "outcomeIds": [
      "react-fundamentals.outcome.1",
      "react-fundamentals.outcome.2",
      "react-fundamentals.outcome.3",
      "react-fundamentals.outcome.4"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "react-native-navigation-storage",
    "resourceId": "resource.src.official.react-native",
    "supports": "Kiến trúc điều hướng ứng dụng di động; Lưu trữ cục bộ tốc độ cao MMKV",
    "outcomeIds": [
      "react-native-navigation-storage.out.1",
      "react-native-navigation-storage.out.2"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "redis-data-structures",
    "resourceId": "resource.src.official.redis",
    "supports": "Redis xử lý dữ liệu hoàn toàn trên RAM bằng kiến trúc đơn luồng không khóa; Sorted Set (ZSet) duy trì các phần tử duy nhất được sắp xếp theo điểm số score",
    "outcomeIds": [
      "redis.outcome.structures",
      "redis.outcome.cache-aside"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "rust-ownership-borrowing",
    "resourceId": "resource.src.official.rust",
    "supports": "Mỗi giá trị trong Rust chỉ có đúng một biến làm owner tại một thời điểm; Tại một thời điểm: hoặc nhiều tham chiếu bất biến, hoặc duy nhất một tham chiếu biến đổi; Lifetimes không kéo dài thời gian sống, mà chứng minh tính hợp lệ của tham chiếu",
    "outcomeIds": [
      "rust-ownership.outcome.borrowing",
      "rust-ownership.outcome.lifetimes"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "rust-traits-error-handling",
    "resourceId": "resource.src.official.rust",
    "supports": "Chia sẻ hành vi với Traits; Mô hình lỗi kiểu dữ liệu Result",
    "outcomeIds": [
      "rust-traits-error-handling.out.1",
      "rust-traits-error-handling.out.2"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "rust-type-system",
    "resourceId": "resource.src.official.rust",
    "supports": "Enums trong Rust có thể mang dữ liệu riêng biệt cho từng biến thể; Rust loại bỏ hoàn toàn con trỏ Null thông qua Option<T>; Toán tử ? truyền lỗi lên tầng gọi một cách cô đọng",
    "outcomeIds": [
      "rust-types.outcome.adts",
      "rust-types.outcome.errors"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "software-security-fundamentals",
    "resourceId": "resource.src.learn.security-threat",
    "supports": "Threat và trust boundary",
    "outcomeIds": [
      "software-security-fundamentals.outcome.1"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "software-security-fundamentals",
    "resourceId": "resource.src.learn.security-sqli",
    "supports": "Injection và xử lý output theo ngữ cảnh",
    "outcomeIds": [
      "software-security-fundamentals.outcome.2"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "software-security-fundamentals",
    "resourceId": "resource.src.learn.security-xss",
    "supports": "Injection và xử lý output theo ngữ cảnh",
    "outcomeIds": [
      "software-security-fundamentals.outcome.2"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "software-security-fundamentals",
    "resourceId": "resource.src.learn.security-authz",
    "supports": "Authentication, authorization và quyền tối thiểu",
    "outcomeIds": [
      "software-security-fundamentals.outcome.3"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "software-security-fundamentals",
    "resourceId": "resource.src.learn.security-secrets",
    "supports": "Secret và ranh giới lỗi an toàn",
    "outcomeIds": [
      "software-security-fundamentals.outcome.4"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "software-security-fundamentals",
    "resourceId": "resource.src.learn.security-dependencies",
    "supports": "Dependency và rủi ro mặc định",
    "outcomeIds": [
      "software-security-fundamentals.outcome.4"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "software-testing",
    "resourceId": "resource.src.learn.test-pyramid",
    "supports": "Test là ví dụ thực thi của hành vi; Phạm vi test và mức tin cậy; Fixture, cách ly và tính xác định; Test double và ranh giới thật; Coverage, flaky test và giới hạn bằng chứng",
    "outcomeIds": [
      "software-testing.outcome.1",
      "software-testing.outcome.2",
      "software-testing.outcome.3",
      "software-testing.outcome.4"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "software-testing",
    "resourceId": "resource.src.learn.test-e2e-cost",
    "supports": "Test là ví dụ thực thi của hành vi; Phạm vi test và mức tin cậy; Fixture, cách ly và tính xác định; Test double và ranh giới thật; Coverage, flaky test và giới hạn bằng chứng",
    "outcomeIds": [
      "software-testing.outcome.1",
      "software-testing.outcome.2",
      "software-testing.outcome.3",
      "software-testing.outcome.4"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "spark-catalyst-optimization",
    "resourceId": "resource.src.official.spark",
    "supports": "Trình tối ưu hóa Catalyst; Tối ưu hóa các phép Join lớn",
    "outcomeIds": [
      "spark-catalyst-optimization.out.1",
      "spark-catalyst-optimization.out.2"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "spark-rdd-dataframes",
    "resourceId": "resource.src.official.spark",
    "supports": "Spark không thực thi ngay mà xây dựng đồ thị có hướng DAG các phép toán; Broadcast Join loại bỏ việc xáo trộn mạng tốn kém khi kết hợp bảng nhỏ với bảng lớn",
    "outcomeIds": [
      "spark.outcome.dataframe",
      "spark.outcome.shuffle-tuning"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "spring-boot-foundations",
    "resourceId": "resource.spring.boot.4_1_reference",
    "supports": "Application context tạo collaborator đã khai báo; Cấu hình ngoài mã và có thứ tự ưu tiên; Profile chọn cấu hình theo điều kiện đã định",
    "outcomeIds": [
      "spring-boot-foundations.outcome.di-config",
      "spring-boot-foundations.outcome.profiles"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "spring-boot-operations",
    "resourceId": "resource.spring.boot.4_1.actuator",
    "supports": "Health endpoint là tín hiệu có hợp đồng",
    "outcomeIds": [
      "spring-boot-operations.outcome.actuator"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "spring-boot-operations",
    "resourceId": "resource.spring.boot.4_1.packaging",
    "supports": "Artifact giữ nguyên, cấu hình thay theo môi trường",
    "outcomeIds": [
      "spring-boot-operations.outcome.package-config"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "spring-boot-operations",
    "resourceId": "resource.spring.boot.4_1_reference",
    "supports": "Artifact giữ nguyên, cấu hình thay theo môi trường",
    "outcomeIds": [
      "spring-boot-operations.outcome.package-config"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "spring-boot-operations",
    "resourceId": "resource.backend.github-actions.secrets",
    "supports": "Artifact giữ nguyên, cấu hình thay theo môi trường",
    "outcomeIds": [
      "spring-boot-operations.outcome.package-config"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "spring-boot-persistence",
    "resourceId": "resource.spring.data.jpa.transactions.4_1_1",
    "supports": "Repository API không phải nơi đặt toàn bộ use case; Transaction chỉ bao bọc invariant cần tính nguyên tử",
    "outcomeIds": [
      "spring-boot-persistence.outcome.repository",
      "spring-boot-persistence.outcome.transaction"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "spring-boot-persistence",
    "resourceId": "resource.postgresql.18.isolation",
    "supports": "Transaction chỉ bao bọc invariant cần tính nguyên tử",
    "outcomeIds": [
      "spring-boot-persistence.outcome.transaction"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "spring-boot-security",
    "resourceId": "resource.spring.boot.4_1.security",
    "supports": "Filter chain thiết lập ranh giới request được xác thực; Authentication không chứng minh ownership",
    "outcomeIds": [
      "spring-boot-security.outcome.authentication",
      "spring-boot-security.outcome.resource-authorization"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "spring-boot-security",
    "resourceId": "resource.owasp.rest_security",
    "supports": "Authentication không chứng minh ownership",
    "outcomeIds": [
      "spring-boot-security.outcome.resource-authorization"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "spring-boot-testing",
    "resourceId": "resource.spring.boot.4_1.testing",
    "supports": "Unit test và context test trả lời câu hỏi khác nhau; Chọn database test cho claim cần kiểm tra",
    "outcomeIds": [
      "spring-boot-testing.outcome.unit-context",
      "spring-boot-testing.outcome.persistence"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "spring-boot-testing",
    "resourceId": "resource.java.junit.6_1_3",
    "supports": "Unit test và context test trả lời câu hỏi khác nhau",
    "outcomeIds": [
      "spring-boot-testing.outcome.unit-context"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "spring-boot-testing",
    "resourceId": "resource.spring.data.jpa.transactions.4_1_1",
    "supports": "Chọn database test cho claim cần kiểm tra",
    "outcomeIds": [
      "spring-boot-testing.outcome.persistence"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "spring-boot-testing",
    "resourceId": "resource.postgresql.18.isolation",
    "supports": "Chọn database test cho claim cần kiểm tra",
    "outcomeIds": [
      "spring-boot-testing.outcome.persistence"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "spring-boot-web",
    "resourceId": "resource.spring.boot.4_1.mvc",
    "supports": "Controller là adapter HTTP cho use case; Bean Validation chặn input lỗi, không cấp quyền",
    "outcomeIds": [
      "spring-boot-web.outcome.mvc",
      "spring-boot-web.outcome.validation-errors"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "spring-boot-web",
    "resourceId": "resource.spring.framework.bean-validation",
    "supports": "Bean Validation chặn input lỗi, không cấp quyền",
    "outcomeIds": [
      "spring-boot-web.outcome.validation-errors"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "spring-boot-web",
    "resourceId": "resource.owasp.rest_security",
    "supports": "Bean Validation chặn input lỗi, không cấp quyền",
    "outcomeIds": [
      "spring-boot-web.outcome.validation-errors"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "spring-data-jpa",
    "resourceId": "resource.src.official.spring-boot",
    "supports": "@Transactional tạo ra proxy quản lý commit hoặc rollback tự động; Bài toán N+1 phát sinh khi truy cập quan hệ Lazy trong vòng lặp",
    "outcomeIds": [
      "spring-jpa.outcome.transactions",
      "spring-jpa.outcome.n-plus-one"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "spring-security-jwt",
    "resourceId": "resource.src.official.spring-boot",
    "supports": "Spring Security hoạt động dựa trên một chuỗi các servlet filter lồng nhau; Kiến trúc stateless không lưu trữ session người dùng trong RAM của server",
    "outcomeIds": [
      "spring-sec.outcome.filter-chain",
      "spring-sec.outcome.jwt"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "sql",
    "resourceId": "resource.postgresql.18.tutorial.select",
    "supports": "NULL làm predicate có giá trị chưa biết",
    "outcomeIds": [
      "sql.outcome.select-null"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "sql",
    "resourceId": "resource.postgresql.18.tutorial",
    "supports": "NULL làm predicate có giá trị chưa biết; GROUP BY gom hàng ở một grain mới",
    "outcomeIds": [
      "sql.outcome.select-null",
      "sql.outcome.aggregation"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "sql",
    "resourceId": "resource.postgresql.18.joins",
    "supports": "Join có thể đổi số hàng dù cú pháp hợp lệ",
    "outcomeIds": [
      "sql.outcome.joins-grain"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "sql",
    "resourceId": "resource.postgresql.18.tutorial.aggregation",
    "supports": "GROUP BY gom hàng ở một grain mới",
    "outcomeIds": [
      "sql.outcome.aggregation"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "sql-advanced-queries",
    "resourceId": "resource.sql.postgresql18.with",
    "supports": "Bước trung gian cần có khóa và grain tường minh",
    "outcomeIds": [
      "sql-advanced-queries.outcome.subquery-cte"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "sql-advanced-queries",
    "resourceId": "resource.postgresql.18.tutorial.select",
    "supports": "Bước trung gian cần có khóa và grain tường minh",
    "outcomeIds": [
      "sql-advanced-queries.outcome.subquery-cte"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "sql-advanced-queries",
    "resourceId": "resource.postgresql.18.tutorial.windows",
    "supports": "Window function tính trên nhóm nhưng không gộp dòng",
    "outcomeIds": [
      "sql-advanced-queries.outcome.window"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "sql-advanced-queries",
    "resourceId": "resource.postgresql.18.tutorial.aggregation",
    "supports": "Window function tính trên nhóm nhưng không gộp dòng",
    "outcomeIds": [
      "sql-advanced-queries.outcome.window"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "sql-indexing-query-plans",
    "resourceId": "resource.src.official.postgresql",
    "supports": "Chỉ mục B-Tree giảm độ phức tạp tìm kiếm từ O(N) xuống O(log N); EXPLAIN hiển thị ước lượng của bộ tối ưu; EXPLAIN ANALYZE thực sự chạy câu lệnh để đo lường",
    "outcomeIds": [
      "sql-index.outcome.explain",
      "sql-index.outcome.composite"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "sql-query-plans",
    "resourceId": "resource.postgresql.18.indexes",
    "supports": "Index đổi chi phí ghi lấy khả năng tìm đọc nhanh hơn",
    "outcomeIds": [
      "sql-query-plans.outcome.index-tradeoff"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "sql-query-plans",
    "resourceId": "resource.postgresql.18.explain",
    "supports": "EXPLAIN estimate không phải thời gian chạy",
    "outcomeIds": [
      "sql-query-plans.outcome.explain"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "sql-safe-queries",
    "resourceId": "resource.sql.owasp.injection-prevention",
    "supports": "Tách SQL code khỏi dữ liệu đầu vào",
    "outcomeIds": [
      "sql-safe-queries.outcome.parameterization"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "sql-schema-evolution",
    "resourceId": "resource.postgresql.18.constraints",
    "supports": "DDL và DML thay đổi hai lớp khác nhau",
    "outcomeIds": [
      "sql-schema-evolution.outcome.ddl-dml"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "sql-schema-evolution",
    "resourceId": "resource.sql.gitlab.expand-contract",
    "supports": "DDL và DML thay đổi hai lớp khác nhau; Compatibility phải tồn tại trong cả thời gian rollout",
    "outcomeIds": [
      "sql-schema-evolution.outcome.ddl-dml",
      "sql-schema-evolution.outcome.migrations"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "sql-schema-evolution",
    "resourceId": "resource.sql.flyway.migrations",
    "supports": "Compatibility phải tồn tại trong cả thời gian rollout",
    "outcomeIds": [
      "sql-schema-evolution.outcome.migrations"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "sql-transactions",
    "resourceId": "resource.postgresql.18.isolation",
    "supports": "Transaction kết thúc một đơn vị thay đổi",
    "outcomeIds": [
      "sql-transactions.outcome.transaction"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "sql-transactions",
    "resourceId": "resource.postgresql.18.constraints",
    "supports": "Constraint bảo vệ dữ liệu tại nơi lưu",
    "outcomeIds": [
      "sql-transactions.outcome.constraints"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "sql-transactions-acid",
    "resourceId": "resource.src.official.postgresql",
    "supports": "ACID là nền tảng tin cậy của cơ sở dữ liệu giao dịch tài chính; MVCC cho phép người đọc không chặn người ghi và người ghi không chặn người đọc",
    "outcomeIds": [
      "sql-acid.outcome.isolation",
      "sql-acid.outcome.locking"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "statistics-experimental-reasoning",
    "resourceId": "resource.src.nist-stat",
    "supports": "Biến thiên và phân phối; Độ bất định do lấy mẫu; So sánh và giới hạn suy luận nhân quả",
    "outcomeIds": [
      "statistics-experimental-reasoning.outcome.1",
      "statistics-experimental-reasoning.outcome.2",
      "statistics-experimental-reasoning.outcome.3"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "system-design-principles",
    "resourceId": "resource.src.official.martin-fowler-microservices",
    "supports": "Khi mạng bị đứt đoạn (Network Partition), bạn bắt buộc phải chọn hoặc Nhất quán hoặc Khả dụng; Các dịch vụ backend không trạng thái có thể mở rộng vô hạn chỉ bằng cách bổ sung thêm máy chủ",
    "outcomeIds": [
      "sys-design.outcome.cap",
      "sys-design.outcome.scale-out"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "tailwind-utility-first",
    "resourceId": "resource.src.official.tailwindcss",
    "supports": "Utility-first xây dựng giao diện từ các khối nguyên tử thay vì các class trừu tượng; Tailwind cung cấp một hệ thống thiết kế có ràng buộc (Design Tokens)",
    "outcomeIds": [
      "tailwind.outcome.utilities",
      "tailwind.outcome.variants"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "terraform-hcl-state",
    "resourceId": "resource.src.official.terraform",
    "supports": "Terraform mô tả trạng thái mong muốn (desired state), không phải các bước thực hiện mệnh lệnh; Tệp state là bản đồ liên kết giữa mã nguồn Terraform và tài nguyên thực trên đám mây",
    "outcomeIds": [
      "terraform.outcome.plan-apply",
      "terraform.outcome.state"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "terraform-modules-workspaces",
    "resourceId": "resource.src.official.terraform",
    "supports": "Tái sử dụng hạ tầng qua Terraform Modules; Bảo mật và cô lập State",
    "outcomeIds": [
      "terraform-modules-workspaces.out.1",
      "terraform-modules-workspaces.out.2"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "test-driven-development",
    "resourceId": "resource.src.official.istqb",
    "supports": "TDD là một công cụ thiết kế phần mềm, không đơn thuần chỉ là công việc kiểm thử; Stub trả về dữ liệu mẫu có sẵn; Mock kiểm tra xem phương thức có được gọi đúng số lần và tham số hay không",
    "outcomeIds": [
      "tdd.outcome.cycle",
      "tdd.outcome.test-doubles"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "typescript-fundamentals",
    "resourceId": "resource.src.typescript",
    "supports": "Kiểu structural và suy luận kiểu; Union và narrowing; Kiểu lúc biên dịch và dữ liệu runtime; Module và ranh giới API",
    "outcomeIds": [
      "typescript-fundamentals.outcome.1",
      "typescript-fundamentals.outcome.2",
      "typescript-fundamentals.outcome.4"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "typescript-fundamentals",
    "resourceId": "resource.src.typescript-generics",
    "supports": "Generic và hợp đồng dùng lại",
    "outcomeIds": [
      "typescript-fundamentals.outcome.3"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "vue-reactivity-composition",
    "resourceId": "resource.src.official.vue",
    "supports": "Vue 3 sử dụng JavaScript Proxy để chặn các thao tác đọc và ghi trên đối tượng; Composition API nhóm các đoạn mã có cùng tính năng lại với nhau",
    "outcomeIds": [
      "vue-reactivity.outcome.ref-reactive",
      "vue-reactivity.outcome.composables"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "vue-router-pinia",
    "resourceId": "resource.src.official.vue",
    "supports": "Pinia là thư viện quản lý trạng thái chuẩn mực, nhẹ và an toàn kiểu cho Vue; Navigation Guards chặn và kiểm tra quyền trước khi component được mount",
    "outcomeIds": [
      "vue-pinia.outcome.store",
      "vue-router.outcome.guards"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "web-accessibility-responsive",
    "resourceId": "resource.src.html-standard",
    "supports": "Ngữ nghĩa HTML và tên điều khiển trong form",
    "outcomeIds": [
      "web-accessibility-responsive.outcome.1"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "web-accessibility-responsive",
    "resourceId": "resource.src.wcag",
    "supports": "Cấu trúc ngữ nghĩa và tên điều khiển; Thao tác bàn phím và focus; Tái bố cục thích ứng và nội dung dễ đọc",
    "outcomeIds": [
      "web-accessibility-responsive.outcome.1",
      "web-accessibility-responsive.outcome.2",
      "web-accessibility-responsive.outcome.3"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "web-platform-fundamentals",
    "resourceId": "resource.src.learn.web-semantic",
    "supports": "Tài liệu và form có ngữ nghĩa",
    "outcomeIds": [
      "web-platform-fundamentals.outcome.1"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "web-platform-fundamentals",
    "resourceId": "resource.src.learn.web-layout",
    "supports": "Cascade và bố cục thích ứng",
    "outcomeIds": [
      "web-platform-fundamentals.outcome.2"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "web-platform-fundamentals",
    "resourceId": "resource.src.mdn",
    "supports": "DOM event và trạng thái trình duyệt",
    "outcomeIds": [
      "web-platform-fundamentals.outcome.3"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "web-platform-fundamentals",
    "resourceId": "resource.src.learn.web-accessibility",
    "supports": "Accessibility là hành vi của nền tảng",
    "outcomeIds": [
      "web-platform-fundamentals.outcome.4"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "web-platform-fundamentals",
    "resourceId": "resource.src.learn.web-fetch",
    "supports": "Render, tài nguyên và request",
    "outcomeIds": [
      "web-platform-fundamentals.outcome.4"
    ],
    "status": "PENDING"
  },
  {
    "itemId": "data-modeling-fundamentals",
    "resourceId": "resource.postgresql.18.constraints",
    "supports": "Entity và identity; Cardinality và tính toàn vẹn; Constraint là quy tắc có thể thực thi",
    "outcomeIds": [
      "data-modeling-fundamentals.outcome.1",
      "data-modeling-fundamentals.outcome.2"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "data-modeling-fundamentals",
    "resourceId": "resource.database.microsoft.normalization",
    "supports": "Entity và identity; Normalization và anomaly; Denormalization và tiến hóa schema",
    "outcomeIds": [
      "data-modeling-fundamentals.outcome.1",
      "data-modeling-fundamentals.outcome.3",
      "data-modeling-fundamentals.outcome.4"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "data-modeling-fundamentals",
    "resourceId": "resource.database.azure.data-modeling",
    "supports": "Denormalization và tiến hóa schema",
    "outcomeIds": [
      "data-modeling-fundamentals.outcome.4"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "linux-fundamentals",
    "resourceId": "resource.src.linux-ps",
    "supports": "Tiến trình và signal; Chủ sở hữu và quyền truy cập",
    "outcomeIds": [
      "linux-fundamentals.outcome.1",
      "linux-fundamentals.outcome.2"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "linux-fundamentals",
    "resourceId": "resource.src.linux-signal",
    "supports": "Tiến trình và signal",
    "outcomeIds": [
      "linux-fundamentals.outcome.1"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "linux-fundamentals",
    "resourceId": "resource.src.linux-chmod",
    "supports": "Chủ sở hữu và quyền truy cập",
    "outcomeIds": [
      "linux-fundamentals.outcome.2"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "linux-fundamentals",
    "resourceId": "resource.src.linux-ip",
    "supports": "Mạng máy chủ và phân giải tên",
    "outcomeIds": [
      "linux-fundamentals.outcome.3"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "linux-fundamentals",
    "resourceId": "resource.src.linux-resolv",
    "supports": "Mạng máy chủ và phân giải tên",
    "outcomeIds": [
      "linux-fundamentals.outcome.3"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "cybersecurity-core",
    "resourceId": "resource.src.official.nist-defense-in-depth",
    "supports": "NIST defines defense-in-depth as diverse barriers across multiple organizational layers.",
    "outcomeIds": [
                    "sec-core.outcome.defense-in-depth"
                  ],
    "status": "REVIEWED"
  },
  {
    "itemId": "cybersecurity-core",
    "resourceId": "resource.enrich.p1.security.stride",
    "supports": "STRIDE threat categories and example threat questions.",
    "outcomeIds": [
                    "sec-core.outcome.stride"
                  ],
    "status": "REVIEWED"
  },
  {
    "itemId": "cybersecurity-core",
    "resourceId": "resource.enrich.p1.security.zerotrust",
    "supports": "Zero Trust does not infer trust from network location; policy evaluates identity, device and resource before access.",
    "outcomeIds": [
                    "sec-core.outcome.zero-trust"
                  ],
    "status": "REVIEWED"
  },
  {
    "itemId": "rag-architecture-embeddings",
    "resourceId": "resource.enrich.p3.azure.rag",
    "supports": "RAG pipeline retrieval, grounding, citations/provenance and access controls; this source does not establish hallucination or prompt-injection prevention.",
    "outcomeIds": [
                    "rag.outcome.pipeline"
                  ],
    "status": "REVIEWED"
  },
  {
    "itemId": "rag-architecture-embeddings",
    "resourceId": "resource.enrich.p3.rag.chunking",
    "supports": "Chunk boundaries, overlap, context preservation and token-size trade-offs; does not establish retrieval-quality measurement.",
    "outcomeIds": [
                    "rag.outcome.chunking"
                  ],
    "status": "REVIEWED"
  },
  {
    "itemId": "rag-hybrid-search-reranking",
    "resourceId": "resource.enrich.p3.azure.hybrid-search",
    "supports": "Azure documents lexical/BM25 and vector result lists combined through reciprocal-rank fusion.",
    "outcomeIds": [
                    "rag-hybrid-search-reranking.out.1"
                  ],
    "status": "REVIEWED"
  },
  {
    "itemId": "rag-hybrid-search-reranking",
    "resourceId": "resource.enrich.p3.cohere.rerank",
    "supports": "Cohere reranks supplied query/document candidates by relevance; workload settings affect relevance and latency.",
    "outcomeIds": [
                    "rag-hybrid-search-reranking.out.2"
                  ],
    "status": "REVIEWED"
  },
  {
    "itemId": "cybersecurity-core",
    "resourceId": "resource.src.official.nist-security-glossary",
    "supports": "NIST glossary definitions for confidentiality, integrity and availability properties.",
    "outcomeIds": [
      "sec-core.outcome.cia"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "cybersecurity-core",
    "resourceId": "resource.src.official.owasp-attack-surface",
    "supports": "OWASP maps application entry/exit paths, roles, data and protections, reviews changes, and reduces unused interfaces.",
    "outcomeIds": [
      "sec-core.outcome.attack-surface"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "data-pipeline-quality",
    "resourceId": "resource.postgresql.18.constraints",
    "supports": "PostgreSQL CHECK, UNIQUE and foreign-key constraints enforce selected invariants at the write boundary.",
    "outcomeIds": [
      "data-pipeline-quality.outcome.1"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "data-pipeline-quality",
    "resourceId": "resource.src.airflow",
    "supports": "Airflow DagRun history and backfill select runs to recreate for a bounded date interval; they do not guarantee idempotent transformations.",
    "outcomeIds": [
      "data-pipeline-quality.outcome.3"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "cpp-memory-management",
    "resourceId": "resource.src.cpp-core-guidelines",
    "supports": "C++ Core Guidelines R.1 and R.20–R.21 recommend RAII resource handles and smart pointer ownership.",
    "outcomeIds": [
      "cpp-memory.outcome.raii",
      "cpp-memory.outcome.smart-pointers"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "cpp-memory-management",
    "resourceId": "resource.src.cpp-wg21-working-draft",
    "supports": "WG21 working draft specifies unique_ptr/shared_ptr/weak_ptr behavior; no RAII design heuristic.",
    "outcomeIds": [
      "cpp-memory.outcome.smart-pointers"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "cpp-modern-features",
    "resourceId": "resource.src.cpp-core-guidelines",
    "supports": "C++ Core Guidelines C.20–C.22 recommend Rule of Zero and consistent treatment of copy/move/destructor special members.",
    "outcomeIds": [
      "cpp-modern.outcome.special-members"
    ],
    "status": "REVIEWED"
  },
  {
    "itemId": "cpp-modern-features",
    "resourceId": "resource.src.cpp-wg21-working-draft",
    "supports": "WG21 draft clauses define move/copy special-member semantics, lambda behavior and standard container requirements; not design guidance.",
    "outcomeIds": [
      "cpp-modern.outcome.move",
      "cpp-modern.outcome.stl"
    ],
    "status": "REVIEWED"
  }
];
