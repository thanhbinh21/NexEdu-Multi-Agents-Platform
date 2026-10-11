import type { RoadmapItem } from '../../../packages/types/src/roadmap.js';
export const CANDIDATE_ITEMS_PART2:RoadmapItem[]=[
  {
    "id": "django-orm-models",
    "title": "Django ORM, Migrations và Kiến trúc MVT",
    "summary": "Xây dựng ứng dụng web Python theo kiến trúc Model-View-Template, quản lý lược đồ dữ liệu với Django ORM và migrations.",
    "content": {
      "scope": "Django Models, QuerySets, Migrations, Django Admin, Signals, select_related vs prefetch_related.",
      "inScope": [
        "Định nghĩa models với các trường và quan hệ ForeignKey, ManyToMany",
        "Tạo và áp dụng migrations với makemigrations/migrate",
        "Tối ưu QuerySet với select_related (JOIN) và prefetch_related (IN query)",
        "Sử dụng Django Admin tự động quản lý dữ liệu"
      ],
      "outOfScope": [
        "Triển khai ASGI WebSockets nâng cao với Django Channels."
      ],
      "outcomes": [
        {
          "id": "django-orm.outcome.querysets",
          "description": "Viết truy vấn Django QuerySet lười (lazy) tối ưu, không gây thắt cổ chai database."
        },
        {
          "id": "django-orm.outcome.migrations",
          "description": "Quản lý thay đổi cấu trúc bảng cơ sở dữ liệu an toàn qua các tệp migration có thể kiểm soát phiên bản."
        }
      ],
      "coreIdeas": [
        {
          "id": "django.lazy-querysets",
          "title": "Django QuerySet chỉ thực sự truy vấn cơ sở dữ liệu khi được đánh giá (evaluated)",
          "explanation": "Bạn có thể xâu chuỗi nhiều bộ lọc `filter()` liên tiếp mà không tốn chi phí database. Chỉ khi lặp qua (loop), ép kiểu list() hoặc gọi đếm len() thì câu lệnh SQL mới thực thi.",
          "sourceIds": [
            "src.official.django"
          ],
          "outcomeIds": [
            "django-orm.outcome.querysets"
          ]
        },
        {
          "id": "django.select-related",
          "title": "select_related dùng cho quan hệ 1-1 và 1-N; prefetch_related dùng cho N-N và ngược 1-N",
          "explanation": "`select_related` tạo câu lệnh SQL JOIN một lần. `prefetch_related` thực hiện truy vấn riêng biệt với toán tử IN trong Python, giúp giải quyết triệt để bài toán N+1 truy vấn trong Django.",
          "sourceIds": [
            "src.official.django"
          ],
          "outcomeIds": [
            "django-orm.outcome.migrations"
          ]
        }
      ],
      "sourceIds": [
        "src.official.django"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.django",
          "supports": "Django QuerySet chỉ thực sự truy vấn cơ sở dữ liệu khi được đánh giá (evaluated); select_related dùng cho quan hệ 1-1 và 1-N; prefetch_related dùng cho N-N và ngược 1-N",
          "coreIdeaIds": [
            "django.lazy-querysets",
            "django.select-related"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Django ORM, Migrations và Kiến trúc MVT",
      "sourceIds": [
        "src.official.django"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "docker",
    "title": "Docker",
    "summary": "Đóng gói và chạy ứng dụng dạng container bằng cách hiểu image, layer, process, cấu hình, dữ liệu bền vững, network và ranh giới bảo mật.",
    "content": {
      "scope": "Nền tảng thực hành về build và vận hành image tương thích Docker; không coi container như máy ảo và không bao gồm quản trị cluster.",
      "inScope": [
        "Image, layer, registry và mô hình process container",
        "Build context, cấu hình, port, volume và network cơ bản",
        "Tính tái lập, tài nguyên và least privilege"
      ],
      "outOfScope": [
        "Vận hành Kubernetes cluster",
        "Nội bộ kernel namespace",
        "Quản trị nền tảng production riêng theo nhà cung cấp"
      ],
      "outcomes": [
        {
          "id": "docker.outcome.1",
          "description": "Giải thích image khác container thế nào"
        },
        {
          "id": "docker.outcome.2",
          "description": "Build image với input có kiểm soát"
        },
        {
          "id": "docker.outcome.3",
          "description": "Tách nội dung image bất biến khỏi cấu hình và dữ liệu lúc chạy"
        },
        {
          "id": "docker.outcome.4",
          "description": "Nhận diện rủi ro vận hành và bảo mật container cơ bản"
        }
      ],
      "coreIdeas": [
        {
          "id": "docker.image",
          "title": "Image và container",
          "explanation": "Image là mẫu filesystem và cấu hình bất biến để tạo container; container là instance đang chạy với lớp ghi và process riêng. Nhiều container có thể được tạo từ cùng image. Container chia sẻ kernel host, không phải máy ảo đầy đủ.",
          "sourceIds": [
            "src.docker"
          ],
          "outcomeIds": [
            "docker.outcome.1"
          ]
        },
        {
          "id": "docker.build",
          "title": "Build context và khả năng tái lập",
          "explanation": "Build context là tập file được gửi cho engine; context nhỏ và .dockerignore hạn chế dữ liệu thừa hoặc nhạy cảm. Pin base image, kiểm soát dependency và dùng các bước build rõ ràng giúp đầu ra dễ tái lập hơn.",
          "sourceIds": [
            "src.learn.docker-build",
            "src.learn.docker-secrets"
          ],
          "outcomeIds": [
            "docker.outcome.2"
          ]
        },
        {
          "id": "docker.runtime",
          "title": "Process, cấu hình và dữ liệu bền vững",
          "explanation": "Container nên chạy process chính ở foreground để runtime theo dõi trạng thái và gửi tín hiệu dừng. Cấu hình được truyền lúc chạy; dữ liệu cần tồn tại sau khi container bị thay thế nên đặt ở volume hoặc dịch vụ lưu trữ bên ngoài.",
          "sourceIds": [
            "src.learn.docker-runtime",
            "src.learn.docker-volumes"
          ],
          "outcomeIds": [
            "docker.outcome.3"
          ]
        },
        {
          "id": "docker.network",
          "title": "Port và kết nối giữa dịch vụ",
          "explanation": "Container có network namespace riêng. Publish port ánh xạ cổng host vào cổng container và có thể làm dịch vụ lộ ra ngoài; các container cùng network thường giao tiếp bằng tên dịch vụ và port nội bộ.",
          "sourceIds": [
            "src.learn.docker-runtime"
          ],
          "outcomeIds": [
            "docker.outcome.4"
          ]
        },
        {
          "id": "docker.security",
          "title": "Giới hạn tài nguyên và quyền",
          "explanation": "Container không tự tạo ranh giới bảo mật tuyệt đối. Chạy process bằng user không đặc quyền, hạn chế capability, giới hạn CPU/bộ nhớ và chỉ mount dữ liệu cần thiết để giảm tác động khi bị khai thác.",
          "sourceIds": [
            "src.learn.docker-runtime",
            "src.learn.docker-rootless"
          ],
          "outcomeIds": [
            "docker.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "src.docker",
        "src.learn.docker-build",
        "src.learn.docker-secrets",
        "src.learn.docker-runtime",
        "src.learn.docker-volumes",
        "src.learn.docker-rootless"
      ],
      "granularityRationale": "Tạo image và vòng đời container là một gói thống nhất hỗ trợ vai trò ứng dụng, dữ liệu và vận hành. Orchestration có control plane riêng nên thuộc Unit khác.",
      "reviewQuestionRationale": "Câu hỏi kiểm tra vòng đời, dữ liệu bền vững, khả năng kết nối và ranh giới bảo mật—theo mô hình dùng lại được phía sau các tùy chọn CLI.",
      "learningReferences": [
        {
          "sourceId": "src.docker",
          "supports": "Image và container",
          "coreIdeaIds": [
            "docker.image"
          ]
        },
        {
          "sourceId": "src.learn.docker-build",
          "supports": "Build context và khả năng tái lập",
          "coreIdeaIds": [
            "docker.build"
          ]
        },
        {
          "sourceId": "src.learn.docker-secrets",
          "supports": "Build context và khả năng tái lập",
          "coreIdeaIds": [
            "docker.build"
          ]
        },
        {
          "sourceId": "src.learn.docker-runtime",
          "supports": "Process, cấu hình và dữ liệu bền vững; Port và kết nối giữa dịch vụ; Giới hạn tài nguyên và quyền",
          "coreIdeaIds": [
            "docker.runtime",
            "docker.network",
            "docker.security"
          ]
        },
        {
          "sourceId": "src.learn.docker-volumes",
          "supports": "Process, cấu hình và dữ liệu bền vững",
          "coreIdeaIds": [
            "docker.runtime"
          ]
        },
        {
          "sourceId": "src.learn.docker-rootless",
          "supports": "Giới hạn tài nguyên và quyền",
          "coreIdeaIds": [
            "docker.security"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Docker",
      "sourceIds": [
        "src.docker",
        "src.learn.docker-build",
        "src.learn.docker-secrets",
        "src.learn.docker-runtime",
        "src.learn.docker-volumes",
        "src.learn.docker-rootless"
      ],
      "accessedAt": "2026-10-09",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "docker-compose-orchestration",
    "title": "Điều phối đa container môi trường phát triển với Docker Compose",
    "summary": "Định nghĩa và khởi chạy toàn bộ ngăn xếp dịch vụ (App, Database, Redis, Gateway) chỉ với một tệp compose.yaml duy nhất.",
    "content": {
      "scope": "Docker Compose, services, networks, volumes, depends_on, healthchecks, environment variables.",
      "inScope": [
        "Định nghĩa nhiều service kết nối mạng nội bộ riêng biệt",
        "Gắn kết volume để lưu trữ dữ liệu bền vững qua các lần khởi động lại",
        "Điều khiển thứ tự khởi động với depends_on và condition: service_healthy",
        "Truyền biến môi trường an toàn bằng tệp .env"
      ],
      "outOfScope": [
        "Kubernetes Helm charts (thuộc phần điều phối sản xuất)."
      ],
      "outcomes": [
        {
          "id": "docker-compose.outcome.stack",
          "description": "Tạo môi trường phát triển cục bộ đầy đủ các dịch vụ phụ thuộc chỉ với một lệnh `docker compose up -d`."
        },
        {
          "id": "docker-compose.outcome.healthcheck",
          "description": "Cấu hình healthcheck để ứng dụng backend chỉ khởi động sau khi cơ sở dữ liệu đã sẵn sàng nhận kết nối."
        }
      ],
      "coreIdeas": [
        {
          "id": "compose.declarative-stack",
          "title": "Docker Compose khai báo toàn bộ hạ tầng phát triển dưới dạng mã nguồn (IaC)",
          "explanation": "Thay vì chạy hàng loạt lệnh `docker run` thủ công với hàng chục cờ tham số, tệp compose.yaml tài liệu hóa chính xác các cổng, volume và biến môi trường của hệ thống.",
          "sourceIds": [
            "src.official.docker"
          ],
          "outcomeIds": [
            "docker-compose.outcome.stack"
          ]
        },
        {
          "id": "compose.internal-dns",
          "title": "Docker Compose tự động cấp phát máy chủ DNS nội bộ cho mạng bridged",
          "explanation": "Các container có thể giao tiếp với nhau bằng chính tên của service (ví dụ `db:5432`, `redis:6379`) mà không cần bận tâm đến địa chỉ IP động của container.",
          "sourceIds": [
            "src.official.docker"
          ],
          "outcomeIds": [
            "docker-compose.outcome.healthcheck"
          ]
        }
      ],
      "sourceIds": [
        "src.official.docker"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.docker",
          "supports": "Docker Compose khai báo toàn bộ hạ tầng phát triển dưới dạng mã nguồn (IaC); Docker Compose tự động cấp phát máy chủ DNS nội bộ cho mạng bridged",
          "coreIdeaIds": [
            "compose.declarative-stack",
            "compose.internal-dns"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Điều phối đa container môi trường phát triển với Docker Compose",
      "sourceIds": [
        "src.official.docker"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "docker-security-best-practices",
    "title": "Tối ưu hóa và Bảo mật Container Image với Multi-Stage Builds",
    "summary": "Xây dựng Docker image siêu nhỏ gọn, không chứa mã nguồn thừa, không chạy quyền root và quét lỗ hổng bảo mật.",
    "content": {
      "scope": "Docker Multi-stage builds, Distroless/Alpine images, Non-root user (USER directive), .dockerignore, Vulnerability scanning.",
      "inScope": [
        "Phân tách giai đoạn build (chứa SDK) và giai đoạn chạy runtime (chỉ chứa binary)",
        "Chuyển sang người dùng không có quyền quản trị với chỉ thị USER",
        "Loại bỏ tệp tin rác với .dockerignore",
        "Quét lỗ hổng image trước khi đưa lên registry"
      ],
      "outOfScope": [
        "Bảo mật hạt nhân Linux seccomp profile tùy chỉnh."
      ],
      "outcomes": [
        {
          "id": "docker-sec.outcome.multistage",
          "description": "Giảm dung lượng image từ hàng gigabyte xuống dưới 50MB bằng kỹ thuật Multi-stage build."
        },
        {
          "id": "docker-sec.outcome.nonroot",
          "description": "Loại bỏ hoàn toàn nguy cơ leo thang đặc quyền container breakout bằng cách chạy tiến trình dưới quyền non-root."
        }
      ],
      "coreIdeas": [
        {
          "id": "docker.multistage-separation",
          "title": "Multi-stage builds tách biệt môi trường biên dịch khỏi môi trường chạy thực tế",
          "explanation": "Trình biên dịch, mã nguồn và tệp tạm thời nằm ở stage build đầu tiên; stage cuối cùng chỉ sao chép tệp thực thi duy nhất, giúp image sạch sẽ, giảm bề mặt tấn công đến mức tối thiểu.",
          "sourceIds": [
            "src.official.docker"
          ],
          "outcomeIds": [
            "docker-sec.outcome.multistage"
          ]
        },
        {
          "id": "docker.non-root-execution",
          "title": "Mặc định tiến trình trong container chạy với quyền root của máy chủ host",
          "explanation": "Khai báo một user không có quyền admin (ví dụ `appuser`) và chuyển sang user đó bằng lệnh `USER appuser`. Nếu ứng dụng bị xâm nhập, kẻ tấn công cũng không thể chiếm quyền điều khiển host.",
          "sourceIds": [
            "src.official.docker"
          ],
          "outcomeIds": [
            "docker-sec.outcome.nonroot"
          ]
        }
      ],
      "sourceIds": [
        "src.official.docker"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.docker",
          "supports": "Multi-stage builds tách biệt môi trường biên dịch khỏi môi trường chạy thực tế; Mặc định tiến trình trong container chạy với quyền root của máy chủ host",
          "coreIdeaIds": [
            "docker.multistage-separation",
            "docker.non-root-execution"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Tối ưu hóa và Bảo mật Container Image với Multi-Stage Builds",
      "sourceIds": [
        "src.official.docker"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "e2e-testing-playwright",
    "title": "Kiểm thử đầu-cuối (E2E) tự động với Playwright",
    "summary": "Tự động hóa kiểm thử hành vi người dùng trên trình duyệt thực tế (Chromium, Firefox, WebKit), sử dụng Page Object Model và chặn mạng.",
    "content": {
      "scope": "Playwright, Browser automation, Locators, Assertions, Auto-waiting, Page Object Model (POM), Network interception.",
      "inScope": [
        "Tìm kiếm phần tử an toàn với Locators theo vai trò trợ năng (getByRole, getByText)",
        "Tự động chờ đợi (auto-waiting) không cần lệnh sleep tùy tiện",
        "Tổ chức mã kiểm thử theo mẫu Page Object Model dễ bảo trì",
        "Mô phỏng API phản hồi lỗi bằng Network Mocking (page.route)"
      ],
      "outOfScope": [
        "Selenium WebDriver cũ dựa trên giao thức JSON Wire."
      ],
      "outcomes": [
        {
          "id": "playwright.outcome.e2e-flow",
          "description": "Xây dựng kịch bản kiểm thử toàn diện quy trình người dùng từ đăng nhập, thêm vào giỏ hàng đến thanh toán."
        },
        {
          "id": "playwright.outcome.pom",
          "description": "Tổ chức mã kiểm thử theo Page Object Model để khi giao diện đổi selector chỉ cần sửa tại một nơi duy nhất."
        }
      ],
      "coreIdeas": [
        {
          "id": "playwright.auto-waiting",
          "title": "Playwright tự động chờ đợi phần tử có thể tương tác trước khi hành động",
          "explanation": "Trước khi nhấp chuột (click), Playwright tự động kiểm tra phần tử đã hiển thị, ổn định vị trí, không bị che khuất và kích hoạt. Điều này loại bỏ hoàn toàn các lỗi bài test chập chờn (flaky tests) do bất đồng bộ mạng.",
          "sourceIds": [
            "src.official.playwright"
          ],
          "outcomeIds": [
            "playwright.outcome.e2e-flow"
          ]
        },
        {
          "id": "playwright.user-facing-locators",
          "title": "Tìm kiếm phần tử theo góc nhìn của người dùng thực tế",
          "explanation": "Ưu tiên dùng `getByRole(\"button\", { name: \"Đăng nhập\" })` thay vì các chuỗi CSS selector mong manh như `#app > div.v2 > button`. Cách này vừa bảo vệ bài test không bị vỡ khi đổi CSS vừa đảm bảo trang web thân thiện với người khuyết tật.",
          "sourceIds": [
            "src.official.playwright"
          ],
          "outcomeIds": [
            "playwright.outcome.pom"
          ]
        }
      ],
      "sourceIds": [
        "src.official.playwright"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.playwright",
          "supports": "Playwright tự động chờ đợi phần tử có thể tương tác trước khi hành động; Tìm kiếm phần tử theo góc nhìn của người dùng thực tế",
          "coreIdeaIds": [
            "playwright.auto-waiting",
            "playwright.user-facing-locators"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiểm thử đầu-cuối (E2E) tự động với Playwright",
      "sourceIds": [
        "src.official.playwright"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "eda-visualization",
    "title": "Phân tích dữ liệu khám phá",
    "summary": "Kiểm tra cấu trúc, dữ liệu thiếu, phân phối và mối liên hệ trước khi chọn phép biến đổi hay mô hình.",
    "content": {
      "scope": "Lượt khảo sát dữ liệu có thể tái hiện để kiểm tra cấu trúc, chất lượng, phân phối và các mối liên hệ khả dĩ.",
      "inScope": [
        "Kiểm tra cấu trúc, dữ liệu thiếu, phân phối và mối liên hệ trước khi chọn phép biến đổi hay mô hình.",
        "Lượt khảo sát dữ liệu có thể tái hiện để kiểm tra cấu trúc, chất lượng, phân phối và các mối liên hệ khả dĩ."
      ],
      "outOfScope": [
        "Ôn thi chứng chỉ riêng của nhà cung cấp và tra cứu API toàn diện."
      ],
      "outcomes": [
        {
          "id": "eda-visualization.outcome.1",
          "description": "So sánh dữ liệu thiếu theo thời gian, nguồn và các nhóm quan trọng."
        },
        {
          "id": "eda-visualization.outcome.2",
          "description": "Truy ngược bản ghi cực trị về nguồn và quy tắc miền trước khi sửa."
        },
        {
          "id": "eda-visualization.outcome.3",
          "description": "Xác nhận mối liên hệ nghi ngờ trên dữ liệu không dùng để hình thành giả thuyết ban đầu."
        }
      ],
      "coreIdeas": [
        {
          "id": "eda-visualization.shape",
          "title": "Cấu trúc và dữ liệu thiếu",
          "explanation": "Bắt đầu bằng số hàng, số cột, kiểu dữ liệu, khóa, tỷ lệ trùng lặp và mẫu dữ liệu thiếu. Giá trị thiếu có thể phản ánh cách thu thập chứ không phải sự vắng mặt ngẫu nhiên; ép kiểu cũng có thể âm thầm đổi ý nghĩa. Hãy giữ ảnh chụp dữ liệu thô để có thể tái hiện quyết định làm sạch.",
          "sourceIds": [
            "src.nist-stat",
            "src.pandas"
          ],
          "outcomeIds": [
            "eda-visualization.outcome.1"
          ]
        },
        {
          "id": "eda-visualization.distribution",
          "title": "Kiểm tra phân phối và ngoại lệ",
          "explanation": "Xem khoảng giá trị, phân vị và biểu đồ để tìm độ lệch, giá trị bất khả thi hoặc cụm bất thường. Ngoại lệ có thể là lỗi dữ liệu hoặc sự kiện hiếm nhưng hợp lệ. Không loại bỏ điểm chỉ vì chúng gây bất tiện cho một số tóm tắt hay mô hình đã chọn.",
          "sourceIds": [
            "src.nist-stat",
            "src.pandas"
          ],
          "outcomeIds": [
            "eda-visualization.outcome.2"
          ]
        },
        {
          "id": "eda-visualization.relationship",
          "title": "Mối liên hệ và dấu hiệu rò rỉ dữ liệu",
          "explanation": "Mối tương quan có thể gợi ý giả thuyết nhưng không chứng minh quan hệ nhân quả. Hãy kiểm tra theo nhóm và theo thứ tự thời gian; đặc trưng tiết lộ kết quả tương lai có thể gây rò rỉ dữ liệu. Cần ghi lại quyết định trong lúc khám phá vì việc xem đi xem lại có thể ảnh hưởng phân tích sau đó.",
          "sourceIds": [
            "src.nist-stat",
            "src.pandas"
          ],
          "outcomeIds": [
            "eda-visualization.outcome.3"
          ]
        }
      ],
      "sourceIds": [
        "src.nist-stat",
        "src.pandas"
      ],
      "granularityRationale": "Đây là năng lực có thể tái sử dụng, gồm các quyết định và dạng lỗi liên quan; lệnh, API và ví dụ riêng lẻ được giữ làm nội dung giảng dạy.",
      "reviewQuestionRationale": "Câu hỏi yêu cầu người học vận dụng cách lập luận và bằng chứng thay vì chỉ nhớ thuật ngữ rời rạc.",
      "learningReferences": [
        {
          "sourceId": "src.nist-stat",
          "supports": "Cấu trúc và dữ liệu thiếu; Kiểm tra phân phối và ngoại lệ; Mối liên hệ và dấu hiệu rò rỉ dữ liệu",
          "coreIdeaIds": [
            "eda-visualization.shape",
            "eda-visualization.distribution",
            "eda-visualization.relationship"
          ]
        },
        {
          "sourceId": "src.pandas",
          "supports": "Cấu trúc và dữ liệu thiếu; Kiểm tra phân phối và ngoại lệ; Mối liên hệ và dấu hiệu rò rỉ dữ liệu",
          "coreIdeaIds": [
            "eda-visualization.shape",
            "eda-visualization.distribution",
            "eda-visualization.relationship"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Phân tích dữ liệu khám phá",
      "sourceIds": [
        "src.nist-stat",
        "src.pandas"
      ],
      "accessedAt": "2026-10-10",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "event-driven-architecture",
    "title": "Kiến trúc Hướng sự kiện: Transactional Outbox, CQRS và Idempotency",
    "summary": "Giao tiếp bất đồng bộ tin cậy giữa các dịch vụ phân tán bằng mẫu Transactional Outbox, tách biệt đọc ghi (CQRS) và tính Idempotent của Consumer.",
    "content": {
      "scope": "Event-Driven Architecture (EDA), Asynchronous messaging, Transactional Outbox Pattern, Change Data Capture (CDC), CQRS, Idempotent Consumers, Dead Letter Queue (DLQ).",
      "inScope": [
        "Đảm bảo tính nhất quán giữa ghi database và bắn sự kiện qua Transactional Outbox Pattern",
        "Lắng nghe thay đổi từ database log với Change Data Capture (Debezium)",
        "Tách biệt mô hình ghi và mô hình đọc để tối ưu hóa hiệu năng với CQRS",
        "Thiết kế Consumer có tính Idempotent để xử lý an toàn hiện tượng trùng lặp thông điệp"
      ],
      "outOfScope": [
        "Tự viết broker lưu trữ thông điệp phân tán từ đầu."
      ],
      "outcomes": [
        {
          "id": "eda.outcome.outbox",
          "description": "Áp dụng Transactional Outbox Pattern để bảo đảm sự kiện luôn được phát đi một cách tin cậy sau khi giao dịch cơ sở dữ liệu thành công."
        },
        {
          "id": "eda.outcome.idempotent-consumer",
          "description": "Lưu trữ Message ID đã xử lý vào database để đảm bảo khi nhận lại cùng một sự kiện hệ thống không thực hiện trừ tiền hai lần."
        }
      ],
      "coreIdeas": [
        {
          "id": "eda.transactional-outbox",
          "title": "Lưu dữ liệu nghiệp vụ và sự kiện vào cùng một giao dịch database địa phương duy nhất",
          "explanation": "Ghi thông tin đơn hàng vào bảng `orders` và ghi sự kiện vào bảng `outbox` trong cùng một transaction. Một tiến trình nền riêng biệt sẽ đọc bảng `outbox` và đẩy lên Message Broker, triệt tiêu nguy cơ dữ liệu lưu mà sự kiện không được gửi.",
          "sourceIds": [
            "src.official.martin-fowler-microservices"
          ],
          "outcomeIds": [
            "eda.outcome.outbox"
          ]
        },
        {
          "id": "eda.idempotent-processing",
          "title": "Trong hệ thống mạng phân tán, thông điệp luôn có thể bị gửi trùng lặp ít nhất một lần (At-least-once)",
          "explanation": "Người tiêu thụ thông điệp (Consumer) phải được thiết kế có tính Idempotent: kiểm tra xem ID của sự kiện này đã được xử lý trong bảng lịch sử hay chưa trước khi tiến hành cập nhật dữ liệu.",
          "sourceIds": [
            "src.official.martin-fowler-microservices"
          ],
          "outcomeIds": [
            "eda.outcome.idempotent-consumer"
          ]
        }
      ],
      "sourceIds": [
        "src.official.martin-fowler-microservices"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.martin-fowler-microservices",
          "supports": "Lưu dữ liệu nghiệp vụ và sự kiện vào cùng một giao dịch database địa phương duy nhất; Trong hệ thống mạng phân tán, thông điệp luôn có thể bị gửi trùng lặp ít nhất một lần (At-least-once)",
          "coreIdeaIds": [
            "eda.transactional-outbox",
            "eda.idempotent-processing"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiến trúc Hướng sự kiện: Transactional Outbox, CQRS và Idempotency",
      "sourceIds": [
        "src.official.martin-fowler-microservices"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "fastapi-endpoints-pydantic",
    "title": "Phát triển REST API bất đồng bộ với FastAPI và Pydantic",
    "summary": "Xây dựng API hiệu năng cao với Python hiện đại, tự động kiểm tra kiểu dữ liệu với Pydantic và sinh tài liệu OpenAPI/Swagger tương tác.",
    "content": {
      "scope": "FastAPI, Pydantic v2, async def endpoints, Dependency Injection (Depends), Automatic OpenAPI.",
      "inScope": [
        "Định nghĩa schema yêu cầu và phản hồi bằng Pydantic BaseModel",
        "Xây dựng route bất đồng bộ với async/await",
        "Sử dụng hệ thống Dependency Injection của FastAPI để tái sử dụng logic xác thực và database session",
        "Tự động tạo Swagger UI tại đường dẫn /docs"
      ],
      "outOfScope": [
        "Xây dựng ứng dụng gRPC trên Python."
      ],
      "outcomes": [
        {
          "id": "fastapi.outcome.validation",
          "description": "Tự động xác thực cấu trúc và kiểu dữ liệu JSON đầu vào, trả về lỗi 422 chi tiết khi sai định dạng."
        },
        {
          "id": "fastapi.outcome.di",
          "description": "Quản lý vòng đời kết nối database và trích xuất thông tin người dùng từ JWT qua Depends()."
        }
      ],
      "coreIdeas": [
        {
          "id": "fastapi.pydantic-validation",
          "title": "Pydantic phân tích và xác thực dữ liệu dựa trên Type Hints chuẩn của Python",
          "explanation": "Nếu client gửi sai kiểu dữ liệu (ví dụ gửi chuỗi vào trường số nguyên), FastAPI tự động từ chối request và trả về thông báo lỗi JSON rõ ràng mà lập trình viên không cần viết mã kiểm tra thủ công.",
          "sourceIds": [
            "src.official.fastapi"
          ],
          "outcomeIds": [
            "fastapi.outcome.validation"
          ]
        },
        {
          "id": "fastapi.depends-injection",
          "title": "Depends() trong FastAPI vừa giải quyết phụ thuộc vừa quản lý dọn dẹp tài nguyên",
          "explanation": "Bằng cách dùng generator `yield` trong hàm dependency, bạn có thể cấp phát session database cho endpoint và đảm bảo session luôn được đóng sau khi endpoint hoàn tất gửi response.",
          "sourceIds": [
            "src.official.fastapi"
          ],
          "outcomeIds": [
            "fastapi.outcome.di"
          ]
        }
      ],
      "sourceIds": [
        "src.official.fastapi"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.fastapi",
          "supports": "Pydantic phân tích và xác thực dữ liệu dựa trên Type Hints chuẩn của Python; Depends() trong FastAPI vừa giải quyết phụ thuộc vừa quản lý dọn dẹp tài nguyên",
          "coreIdeaIds": [
            "fastapi.pydantic-validation",
            "fastapi.depends-injection"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Phát triển REST API bất đồng bộ với FastAPI và Pydantic",
      "sourceIds": [
        "src.official.fastapi"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "frontend-performance-delivery",
    "title": "Đo lường và cải thiện hiệu năng frontend",
    "summary": "Đo hiệu năng người dùng trải nghiệm và giảm công việc dư thừa khi kết xuất, tải trang và tương tác.",
    "content": {
      "scope": "Tối ưu frontend dựa trên phép đo thời gian tải, độ phản hồi và độ ổn định hình ảnh.",
      "inScope": [
        "Đo hiệu năng người dùng trải nghiệm và giảm công việc dư thừa khi kết xuất, tải trang và tương tác.",
        "Tối ưu frontend dựa trên phép đo thời gian tải, độ phản hồi và độ ổn định hình ảnh."
      ],
      "outOfScope": [
        "Ôn thi chứng chỉ riêng của nhà cung cấp và tra cứu API toàn diện."
      ],
      "outcomes": [
        {
          "id": "frontend-performance-delivery.outcome.1",
          "description": "Theo dõi cả kết quả người dùng lẫn tín hiệu chẩn đoán cần thiết để giải thích chúng."
        },
        {
          "id": "frontend-performance-delivery.outcome.2",
          "description": "Tránh đặt gợi ý ưu tiên trên diện rộng vì các tài nguyên phải cạnh tranh với nhau."
        },
        {
          "id": "frontend-performance-delivery.outcome.3",
          "description": "Đo độ phản hồi và xác minh tối ưu hóa vẫn giữ trạng thái chính xác."
        }
      ],
      "coreIdeas": [
        {
          "id": "frontend-performance-delivery.measure",
          "title": "Đo trải nghiệm thực tế của người dùng",
          "explanation": "Phép đo hiệu năng cần xác định nhóm người dùng, route, điều kiện thiết bị và khoảng thời gian. Dữ liệu thực tế cho biết kết quả trong nhiều môi trường; lần chạy trong phòng kiểm thử giúp tái hiện và so sánh thay đổi. Một điểm số tổng hợp không chỉ ra nguyên nhân chậm.",
          "sourceIds": [
            "src.web-vitals"
          ],
          "outcomeIds": [
            "frontend-performance-delivery.outcome.1"
          ]
        },
        {
          "id": "frontend-performance-delivery.loading",
          "title": "Ưu tiên nội dung thiết yếu",
          "explanation": "Trình duyệt có thể kết xuất sớm hơn khi tìm thấy tài nguyên thiết yếu từ đầu và trì hoãn phần việc chưa cần. Ảnh lớn, script chặn kết xuất và quá nhiều biến thể font có thể làm chậm nội dung người dùng muốn xem. Chỉ tối ưu nút thắt đã được phép đo xác nhận.",
          "sourceIds": [
            "src.web-vitals"
          ],
          "outcomeIds": [
            "frontend-performance-delivery.outcome.2"
          ]
        },
        {
          "id": "frontend-performance-delivery.interaction",
          "title": "Giới hạn công việc trong lúc tương tác",
          "explanation": "Tác vụ dài trên main thread làm chậm việc nhận đầu vào và kết xuất. Hãy giảm công việc thành phần không cần thiết, chia nhỏ xử lý tốn kém và tránh xếp tác vụ đồng bộ lớn vào lúc người dùng tương tác. Tối ưu dựa trên trace vì memoization và chia nhỏ mã cũng có chi phí.",
          "sourceIds": [
            "src.web-vitals"
          ],
          "outcomeIds": [
            "frontend-performance-delivery.outcome.3"
          ]
        }
      ],
      "sourceIds": [
        "src.web-vitals"
      ],
      "granularityRationale": "Đây là năng lực có thể tái sử dụng, gồm các quyết định và dạng lỗi liên quan; lệnh, API và ví dụ riêng lẻ được giữ làm nội dung giảng dạy.",
      "reviewQuestionRationale": "Câu hỏi yêu cầu người học vận dụng cách lập luận và bằng chứng thay vì chỉ nhớ thuật ngữ rời rạc.",
      "learningReferences": [
        {
          "sourceId": "src.web-vitals",
          "supports": "Đo trải nghiệm thực tế của người dùng; Ưu tiên nội dung thiết yếu; Giới hạn công việc trong lúc tương tác",
          "coreIdeaIds": [
            "frontend-performance-delivery.measure",
            "frontend-performance-delivery.loading",
            "frontend-performance-delivery.interaction"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Đo lường và cải thiện hiệu năng frontend",
      "sourceIds": [
        "src.web-vitals"
      ],
      "accessedAt": "2026-10-10",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "git-branching-strategies",
    "title": "Chiến lược Nhánh Git và Quy trình Hợp tác Nhóm chuyên nghiệp",
    "summary": "Áp dụng các mô hình phân nhánh hiệu quả trong doanh nghiệp: Trunk-Based Development, GitFlow, giải quyết xung đột rebase vs merge và quản lý phiên bản với semantic tags.",
    "content": {
      "scope": "Trunk-Based Development, GitFlow, Feature branching, git merge vs git rebase, Pull Requests, Semantic Versioning (SemVer), Git tags.",
      "inScope": [
        "So sánh ưu nhược điểm giữa Trunk-Based Development và GitFlow",
        "Giữ lịch sử commit gọn gàng tuyến tính với Git Rebase tương tác",
        "Giải quyết xung đột mã nguồn (Merge Conflicts) an toàn",
        "Đánh dấu bản phát hành phần mềm bằng Annotated Git Tags theo chuẩn SemVer"
      ],
      "outOfScope": [
        "Cài đặt Git server nội bộ bằng giao thức thô."
      ],
      "outcomes": [
        {
          "id": "git-strat.outcome.trunk-based",
          "description": "Áp dụng Trunk-Based Development với các nhánh ngắn hạn (Short-lived feature branches) để tích hợp liên tục nhiều lần mỗi ngày."
        },
        {
          "id": "git-strat.outcome.rebase",
          "description": "Sử dụng `git rebase` để cập nhật nhánh làm việc của mình với nhánh chính mà không tạo ra các merge commit rác."
        }
      ],
      "coreIdeas": [
        {
          "id": "git.trunk-based-speed",
          "title": "Trunk-Based Development là bí quyết cốt lõi để đạt được vận tốc phân phối phần mềm cao",
          "explanation": "Thay vì giữ các nhánh tính năng tồn tại hàng tháng trời dẫn đến \"địa ngục merge\" (Merge Hell), lập trình viên chia nhỏ công việc thành các phần tích hợp về nhánh chính trong vòng vài giờ kết hợp với Feature Flags.",
          "sourceIds": [
            "src.official.git"
          ],
          "outcomeIds": [
            "git-strat.outcome.trunk-based"
          ]
        },
        {
          "id": "git.rebase-golden-rule",
          "title": "Quy tắc vàng của Rebase: Tuyệt đối không bao giờ rebase trên các nhánh công khai dùng chung",
          "explanation": "Rebase viết lại lịch sử commit của nhánh. Chỉ rebase trên nhánh cá nhân của bạn trước khi tạo Pull Request để có một chuỗi commit sạch đẹp, dễ review.",
          "sourceIds": [
            "src.official.git"
          ],
          "outcomeIds": [
            "git-strat.outcome.rebase"
          ]
        }
      ],
      "sourceIds": [
        "src.official.git"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.git",
          "supports": "Trunk-Based Development là bí quyết cốt lõi để đạt được vận tốc phân phối phần mềm cao; Quy tắc vàng của Rebase: Tuyệt đối không bao giờ rebase trên các nhánh công khai dùng chung",
          "coreIdeaIds": [
            "git.trunk-based-speed",
            "git.rebase-golden-rule"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Chiến lược Nhánh Git và Quy trình Hợp tác Nhóm chuyên nghiệp",
      "sourceIds": [
        "src.official.git"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "git-collaboration",
    "title": "Cộng tác với Git",
    "summary": "Dùng commit, nhánh, remote và xử lý xung đột để phối hợp thay đổi mà vẫn giữ lịch sử thuận tiện cho việc rà soát.",
    "content": {
      "scope": "Lịch sử cục bộ, tích hợp nhánh, đồng bộ remote và khôi phục xung đột trong kho mã dùng chung. Quy trình review riêng của từng nền tảng lưu trữ chỉ là ví dụ, không phải ngữ nghĩa của Git.",
      "inScope": [
        "Dùng commit, nhánh, remote và xử lý xung đột để phối hợp thay đổi mà vẫn giữ lịch sử thuận tiện cho việc rà soát.",
        "Lịch sử cục bộ, tích hợp nhánh, đồng bộ remote và khôi phục xung đột trong kho mã dùng chung. Quy trình review riêng của từng nền tảng lưu trữ chỉ là ví dụ, không phải ngữ nghĩa của Git.",
        "Phân biệt working tree, index và commit để biết chính xác nội dung nào sẽ đi vào snapshot tiếp theo.",
        "Đọc refs, log và diff; phân biệt fetch cập nhật remote-tracking ref với merge/rebase đưa thay đổi vào nhánh hiện tại.",
        "Tích hợp nhánh bằng merge hoặc rebase theo bối cảnh chia sẻ; tự chọn ý nghĩa khi có conflict và xác minh kết quả trước commit."
      ],
      "outOfScope": [
        "Ôn thi chứng chỉ riêng của nhà cung cấp và tra cứu API toàn diện."
      ],
      "outcomes": [
        {
          "id": "git-collaboration.outcome.snapshot",
          "description": "Phân biệt working tree, index và commit để biết chính xác nội dung nào sẽ đi vào snapshot tiếp theo."
        },
        {
          "id": "git-collaboration.outcome.refs-remotes",
          "description": "Đọc refs, log và diff; phân biệt fetch cập nhật remote-tracking ref với merge/rebase đưa thay đổi vào nhánh hiện tại."
        },
        {
          "id": "git-collaboration.outcome.branches-conflicts",
          "description": "Tích hợp nhánh bằng merge hoặc rebase theo bối cảnh chia sẻ; tự chọn ý nghĩa khi có conflict và xác minh kết quả trước commit."
        }
      ],
      "coreIdeas": [
        {
          "id": "git.snapshot",
          "title": "Index là nội dung dự định ghi vào commit",
          "explanation": "Working tree chứa bản file đang sửa; index/staging area ghi nhận phần dự định đưa vào snapshot kế tiếp; commit lưu cây nội dung cùng parent và metadata. `git status` và diff staged/unstaged trả lời hai câu hỏi khác nhau. Rà index trước khi commit để không vô tình đưa file sinh ra, dữ liệu cá nhân hay secret vào lịch sử.",
          "sourceIds": [
            "git.pro.recording-changes"
          ],
          "outcomeIds": [
            "git-collaboration.outcome.snapshot"
          ]
        },
        {
          "id": "git.refs-remotes",
          "title": "Remote-tracking ref là quan sát lần fetch gần nhất",
          "explanation": "Fetch cập nhật các ref theo dõi remote mà không tự sửa branch đang checkout. Pull thường ghép fetch với merge hoặc rebase theo cấu hình. Xem `git branch -vv`, `git log --graph` và diff giữa branch local với upstream để xác định commit nào chỉ có ở một phía trước khi đồng bộ.",
          "sourceIds": [
            "git.pro.rebase",
            "git.pro.recording-changes"
          ],
          "outcomeIds": [
            "git-collaboration.outcome.refs-remotes"
          ]
        },
        {
          "id": "git.branches-conflicts",
          "title": "Tên branch là ref nhẹ tới một commit",
          "explanation": "Tạo branch tạo hoặc di chuyển một ref; nó không sao chép thư mục. Merge ghi nhận lịch sử hai nhánh cùng tiến hóa, còn rebase phát lại commit trên nền khác nên tạo ID mới. Khi conflict, đọc cả hai phía, giải quyết ý nghĩa chứ không chỉ xóa marker, sau đó chạy test hoặc kiểm tra phù hợp trước khi hoàn tất merge/rebase.",
          "sourceIds": [
            "git.pro.branching-merging",
            "git.pro.rebase"
          ],
          "outcomeIds": [
            "git-collaboration.outcome.branches-conflicts"
          ]
        }
      ],
      "sourceIds": [
        "git.pro.recording-changes",
        "git.pro.rebase",
        "git.pro.branching-merging"
      ],
      "granularityRationale": "Đây là năng lực có thể tái sử dụng, gồm các quyết định và dạng lỗi liên quan; lệnh, API và ví dụ riêng lẻ được giữ làm nội dung giảng dạy.",
      "reviewQuestionRationale": "Câu hỏi yêu cầu người học vận dụng cách lập luận và bằng chứng thay vì chỉ nhớ thuật ngữ rời rạc.",
      "learningReferences": [
        {
          "sourceId": "git.pro.recording-changes",
          "supports": "Index là nội dung dự định ghi vào commit; Remote-tracking ref là quan sát lần fetch gần nhất",
          "coreIdeaIds": [
            "git.snapshot",
            "git.refs-remotes"
          ]
        },
        {
          "sourceId": "git.pro.rebase",
          "supports": "Remote-tracking ref là quan sát lần fetch gần nhất; Tên branch là ref nhẹ tới một commit",
          "coreIdeaIds": [
            "git.refs-remotes",
            "git.branches-conflicts"
          ]
        },
        {
          "sourceId": "git.pro.branching-merging",
          "supports": "Tên branch là ref nhẹ tới một commit",
          "coreIdeaIds": [
            "git.branches-conflicts"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Cộng tác với Git",
      "sourceIds": [
        "git.pro.recording-changes",
        "git.pro.rebase",
        "git.pro.branching-merging"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "git-github-workflow",
    "title": "Pull request và review trên GitHub",
    "summary": "Tạo proposal có thể review và phân biệt thao tác của nền tảng với semantics branch/commit của Git.",
    "content": {
      "scope": "GitHub pull request, review, draft và merge flow. Chính sách approval/codeowners cụ thể của tổ chức nằm ngoài scope.",
      "inScope": [
        "PR source/base branch",
        "Diff/discussion/review",
        "Draft, update và merge proposal"
      ],
      "outOfScope": [
        "Quy trình quản trị team, enforcement tùy organization và bảo đảm chất lượng review."
      ],
      "outcomes": [
        {
          "id": "git-github-workflow.outcome.pull-request",
          "description": "Mở pull request từ đúng source/base, trình bày diff cùng mục đích thay đổi và phản hồi review trước khi merge."
        },
        {
          "id": "git-github-workflow.outcome.platform-boundary",
          "description": "Phân biệt PR metadata/workflow của GitHub với nhánh, commit và merge semantics do Git lưu."
        }
      ],
      "coreIdeas": [
        {
          "id": "ggw.pr",
          "title": "Pull request trình bày đề xuất hợp nhất",
          "explanation": "Pull request liên kết source branch, target branch, diff và thảo luận để cộng tác trước khi merge. Draft PR báo thay đổi chưa sẵn sàng review cuối; review comments chỉ có ích khi tác giả cập nhật hoặc giải thích cách xử lý. Sau merge, kiểm tra branch đích và CI result để xác nhận điều gì thực sự được áp dụng.",
          "sourceIds": [
            "github.pull-requests.about"
          ],
          "outcomeIds": [
            "git-github-workflow.outcome.pull-request"
          ]
        },
        {
          "id": "ggw.git-boundary",
          "title": "Nền tảng hỗ trợ Git nhưng không thay định nghĩa của Git",
          "explanation": "Git lưu commit graph và refs; GitHub thêm PR, review, checks, permissions và merge button quanh repository. Một PR có thể được đóng, squash/merge hoặc rebase-and-merge theo platform setting; mỗi cách tạo lịch sử khác nhau. Không coi trạng thái “approved” là một commit, và kiểm tra branch/ref thực sau khi thao tác.",
          "sourceIds": [
            "github.pull-requests.about",
            "git.pro.rebase"
          ],
          "outcomeIds": [
            "git-github-workflow.outcome.platform-boundary"
          ]
        }
      ],
      "sourceIds": [
        "github.pull-requests.about",
        "git.pro.rebase"
      ],
      "learningReferences": [
        {
          "sourceId": "github.pull-requests.about",
          "supports": "Pull request trình bày đề xuất hợp nhất; Nền tảng hỗ trợ Git nhưng không thay định nghĩa của Git",
          "coreIdeaIds": [
            "ggw.pr",
            "ggw.git-boundary"
          ]
        },
        {
          "sourceId": "git.pro.rebase",
          "supports": "Nền tảng hỗ trợ Git nhưng không thay định nghĩa của Git",
          "coreIdeaIds": [
            "ggw.git-boundary"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "GitHub pull request and review workflow",
      "sourceIds": [
        "github.pull-requests.about",
        "git.pro.rebase"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "git-recovery",
    "title": "Khôi phục conflict và lịch sử Git an toàn",
    "summary": "Chọn thao tác khôi phục theo trạng thái commit và mức độ chia sẻ, rồi xác minh nội dung sau khi sửa.",
    "content": {
      "scope": "Merge conflict, reset/revert/reflog và rebase an toàn cho lịch sử local/shared. Không xử lý mất dữ liệu ngoài Git hoặc rewrite hàng loạt repository.",
      "inScope": [
        "Giải conflict theo ngữ nghĩa hai nhánh",
        "Reset vs revert và index/working tree effects",
        "Reflog/rebase khi history chưa chia sẻ"
      ],
      "outOfScope": [
        "Tự động rewrite repo tổ chức và advanced conflict reuse bằng rerere như workflow bắt buộc."
      ],
      "outcomes": [
        {
          "id": "git-recovery.outcome.conflicts",
          "description": "Giải conflict bằng cách hiểu cả hai thay đổi, kiểm tra staged diff và chạy xác minh trước khi hoàn tất merge."
        },
        {
          "id": "git-recovery.outcome.recover",
          "description": "Chọn reset/revert/reflog/rebase theo trạng thái sharing; giữ nhánh cứu hộ trước thao tác có thể bỏ nội dung."
        }
      ],
      "coreIdeas": [
        {
          "id": "gr.conflict",
          "title": "Conflict chỉ là vùng Git không thể chọn thay bạn",
          "explanation": "Conflict marker thể hiện chỗ ghép tự động không đủ thông tin, không chỉ cho biết chọn “ours” hay “theirs”. Đọc ancestor và hai thay đổi liên quan, sửa theo behavior mong muốn, xem `git diff --check` cùng staged diff rồi chạy test thích hợp. Sau khi merge, kiểm tra cả vùng không có marker nhưng logic vẫn có thể xung đột.",
          "sourceIds": [
            "git.pro.branching-merging"
          ],
          "outcomeIds": [
            "git-recovery.outcome.conflicts"
          ]
        },
        {
          "id": "gr.recovery",
          "title": "Chọn cách sửa lịch sử theo người đang tham chiếu nó",
          "explanation": "Reset di chuyển ref và tùy mode có thể sửa index/working tree; revert thêm commit đảo thay đổi, nên an toàn hơn cho commit đã chia sẻ. Reflog lưu lịch sử di chuyển ref cục bộ trong thời gian hữu hạn; tìm SHA rồi tạo branch cứu hộ trước khi sửa tiếp. Rebase chỉ phát lại commit riêng/local, vì commit ID thay đổi và đồng đội có thể đang dựa vào ID cũ.",
          "sourceIds": [
            "git.pro.reset-demystified",
            "git.pro.revision-selection",
            "git.pro.rewriting-history",
            "git.reflog.manual"
          ],
          "outcomeIds": [
            "git-recovery.outcome.recover"
          ]
        }
      ],
      "sourceIds": [
        "git.pro.branching-merging",
        "git.pro.reset-demystified",
        "git.pro.revision-selection",
        "git.pro.rewriting-history",
        "git.reflog.manual"
      ],
      "learningReferences": [
        {
          "sourceId": "git.pro.branching-merging",
          "supports": "Conflict chỉ là vùng Git không thể chọn thay bạn",
          "coreIdeaIds": [
            "gr.conflict"
          ]
        },
        {
          "sourceId": "git.pro.reset-demystified",
          "supports": "Chọn cách sửa lịch sử theo người đang tham chiếu nó",
          "coreIdeaIds": [
            "gr.recovery"
          ]
        },
        {
          "sourceId": "git.pro.revision-selection",
          "supports": "Chọn cách sửa lịch sử theo người đang tham chiếu nó",
          "coreIdeaIds": [
            "gr.recovery"
          ]
        },
        {
          "sourceId": "git.pro.rewriting-history",
          "supports": "Chọn cách sửa lịch sử theo người đang tham chiếu nó",
          "coreIdeaIds": [
            "gr.recovery"
          ]
        },
        {
          "sourceId": "git.reflog.manual",
          "supports": "Chọn cách sửa lịch sử theo người đang tham chiếu nó",
          "coreIdeaIds": [
            "gr.recovery"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "Git conflict recovery and shared-history safety",
      "sourceIds": [
        "git.pro.branching-merging",
        "git.pro.reset-demystified",
        "git.pro.revision-selection",
        "git.pro.rewriting-history",
        "git.reflog.manual"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "git-repository-hygiene",
    "title": "Ignore rules, secret và tag phát hành",
    "summary": "Giữ dữ liệu cục bộ/secret khỏi snapshot và gắn tag có thể truy nguyên cho một điểm phát hành.",
    "content": {
      "scope": ".gitignore, secret đã commit, revoke/rotate và tag. Signing/release provenance nâng cao và GitHub Actions credential policy nằm ngoài scope.",
      "inScope": [
        "Per-repository/global ignore",
        "Xử lý credential đã commit",
        "Lightweight/annotated tag và remote push"
      ],
      "outOfScope": [
        "Release signing, full supply-chain attestation và secret scanning administration."
      ],
      "outcomes": [
        {
          "id": "git-repository-hygiene.outcome.ignore-secrets",
          "description": "Dùng ignore rule cho file chưa được track; khi secret đã commit thì revoke/rotate ngay và phối hợp lịch sử rewrite nếu policy cần."
        },
        {
          "id": "git-repository-hygiene.outcome.tags",
          "description": "Gắn tag có ý nghĩa cho commit release và push tag rõ ràng để remote cùng tham chiếu được điểm đó."
        }
      ],
      "coreIdeas": [
        {
          "id": "grh.ignore-secret",
          "title": "Ignore không gỡ dữ liệu đã vào index hoặc lịch sử",
          "explanation": "`.gitignore` bỏ qua file chưa được track phù hợp với pattern; nó không untrack file đã stage/commit và không xóa blob khỏi lịch sử. Nếu token/password đã được commit, revoke hoặc rotate trước; sau đó mới cân nhắc rewrite history, kiểm tra fork/cache và báo người dùng clone cũ vì commit ID đã thay đổi. Không đưa secret thật vào ví dụ hoặc lệnh output.",
          "sourceIds": [
            "github.ignoring-files",
            "github.removing-sensitive-data"
          ],
          "outcomeIds": [
            "git-repository-hygiene.outcome.ignore-secrets"
          ]
        },
        {
          "id": "grh.tags",
          "title": "Tag là ref cần phát hành tới remote",
          "explanation": "Tag tên một commit cụ thể để chỉ điểm release; annotated tag có thể lưu tagger, ngày và message, còn lightweight tag chỉ là ref trỏ tới object. Tạo tag đúng commit, kiểm tra bằng `git show` và push tag tường minh nếu remote cần biết. Tag đã publish cần quản lý sửa/xóa cẩn trọng vì consumer có thể đang dựa vào nó.",
          "sourceIds": [
            "git.project.tagging"
          ],
          "outcomeIds": [
            "git-repository-hygiene.outcome.tags"
          ]
        }
      ],
      "sourceIds": [
        "github.ignoring-files",
        "github.removing-sensitive-data",
        "git.project.tagging"
      ],
      "learningReferences": [
        {
          "sourceId": "github.ignoring-files",
          "supports": "Ignore không gỡ dữ liệu đã vào index hoặc lịch sử",
          "coreIdeaIds": [
            "grh.ignore-secret"
          ]
        },
        {
          "sourceId": "github.removing-sensitive-data",
          "supports": "Ignore không gỡ dữ liệu đã vào index hoặc lịch sử",
          "coreIdeaIds": [
            "grh.ignore-secret"
          ]
        },
        {
          "sourceId": "git.project.tagging",
          "supports": "Tag là ref cần phát hành tới remote",
          "coreIdeaIds": [
            "grh.tags"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "Git ignore rules, secret response and tags",
      "sourceIds": [
        "github.ignoring-files",
        "github.removing-sensitive-data",
        "git.project.tagging"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "golang-basics",
    "title": "Cơ bản về Go: Cú pháp, Kiểu dữ liệu và Interfaces",
    "summary": "Nắm vững triết lý thiết kế đơn giản, hệ thống kiểu tĩnh, struct, implicit interfaces và xử lý lỗi tường minh bằng giá trị của Go.",
    "content": {
      "scope": "Cú pháp Go, structs, slices, maps, pointers, interfaces, error handling với multiple return values.",
      "inScope": [
        "Structs và pointer receivers",
        "Slice internals: pointer, length, capacity",
        "Implicit interface composition",
        "Pattern if err != nil"
      ],
      "outOfScope": [
        "Cơ chế runtime reflection chuyên sâu, unsafe pointer."
      ],
      "outcomes": [
        {
          "id": "golang-basics.outcome.types",
          "description": "Thiết kế struct và method receivers phù hợp (value vs pointer) để quản lý tính biến đổi và sao chép dữ liệu."
        },
        {
          "id": "golang-basics.outcome.interfaces",
          "description": "Định nghĩa interface nhỏ gọn (1-2 methods) theo consumer contract để đạt độ ghép nối lỏng."
        }
      ],
      "coreIdeas": [
        {
          "id": "go.explicit-errors",
          "title": "Lỗi là giá trị thông thường (Errors are values), không phải exceptions ẩn",
          "explanation": "Go trả về `error` như giá trị cuối của hàm. Lập trình viên phải kiểm tra `if err != nil` tường minh tại điểm gọi, tạo ra luồng xử lý lỗi rõ ràng, không có ngoại lệ ngầm làm sập tiến trình.",
          "sourceIds": [
            "src.official.golang"
          ],
          "outcomeIds": [
            "golang-basics.outcome.types"
          ]
        },
        {
          "id": "go.implicit-interfaces",
          "title": "Interface trong Go thỏa mãn ngầm định (duck typing tại compile-time)",
          "explanation": "Một kiểu dữ liệu tự động thỏa mãn interface nếu nó cài đặt đủ các phương thức được khai báo, không cần từ khóa implements. Điều này giúp gói tiêu thụ định nghĩa interface tối thiểu mà nó thực sự cần.",
          "sourceIds": [
            "src.official.golang"
          ],
          "outcomeIds": [
            "golang-basics.outcome.interfaces"
          ]
        },
        {
          "id": "go.slice-internals",
          "title": "Slice là cấu trúc view tham chiếu gồm pointer, length và capacity",
          "explanation": "Truyền slice vào hàm sao chép header gồm con trỏ mảng bên dưới, len và cap. Hiểu thao tác append và reallocation để tránh rò rỉ bộ nhớ hoặc ghi đè mảng không mong muốn.",
          "sourceIds": [
            "src.official.golang"
          ],
          "outcomeIds": [
            "golang-basics.outcome.interfaces"
          ]
        }
      ],
      "sourceIds": [
        "src.official.golang"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.golang",
          "supports": "Lỗi là giá trị thông thường (Errors are values), không phải exceptions ẩn; Interface trong Go thỏa mãn ngầm định (duck typing tại compile-time); Slice là cấu trúc view tham chiếu gồm pointer, length và capacity",
          "coreIdeaIds": [
            "go.explicit-errors",
            "go.implicit-interfaces",
            "go.slice-internals"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Cơ bản về Go: Cú pháp, Kiểu dữ liệu và Interfaces",
      "sourceIds": [
        "src.official.golang"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "golang-concurrency",
    "title": "Lập trình đồng thời trong Go: Goroutines và Channels",
    "summary": "Áp dụng mô hình CSP (Communicating Sequential Processes), giao tiếp qua channel, select statement và sync primitives.",
    "content": {
      "scope": "Goroutines, buffered/unbuffered channels, select multiplexing, sync.WaitGroup, sync.Mutex và context package.",
      "inScope": [
        "Khởi tạo goroutines chi phí thấp",
        "Phối hợp dữ liệu qua unbuffered vs buffered channel",
        "Pattern worker pool và fan-out/fan-in",
        "Hủy tác vụ an toàn bằng context.Context"
      ],
      "outOfScope": [
        "Thiết kế lock-free ring buffer ở tầng assembly."
      ],
      "outcomes": [
        {
          "id": "golang-concurrency.outcome.channels",
          "description": "Phối hợp các tác vụ đồng thời an toàn bằng channel mà không chia sẻ bộ nhớ biến đổi."
        },
        {
          "id": "golang-concurrency.outcome.cancellation",
          "description": "Truyền tín hiệu hủy (cancellation) và deadline đồng bộ xuyên suốt cây gọi bằng context.Context."
        }
      ],
      "coreIdeas": [
        {
          "id": "go.csp-philosophy",
          "title": "Đừng giao tiếp bằng cách chia sẻ bộ nhớ; hãy chia sẻ bộ nhớ bằng cách giao tiếp",
          "explanation": "Thay vì dùng mutex bảo vệ biến dùng chung giữa các luồng, Go khuyến khích chuyển quyền sở hữu dữ liệu qua channel. Điều này hạn chế tối đa race conditions trong hệ thống phân tán.",
          "sourceIds": [
            "src.official.golang"
          ],
          "outcomeIds": [
            "golang-concurrency.outcome.channels"
          ]
        },
        {
          "id": "go.channel-lifecycle",
          "title": "Channel đóng để báo hiệu kết thúc dữ liệu, không dùng để giải phóng bộ nhớ",
          "explanation": "Chỉ bên gửi (sender) mới nên đóng channel. Bên nhận dùng cú pháp `val, ok := <-ch` để nhận biết channel đã cạn. Đọc từ closed channel trả về zero-value; gửi vào closed channel gây panic.",
          "sourceIds": [
            "src.official.golang"
          ],
          "outcomeIds": [
            "golang-concurrency.outcome.cancellation"
          ]
        },
        {
          "id": "go.context-propagation",
          "title": "Context mang deadline, tín hiệu hủy và metadata theo yêu cầu",
          "explanation": "Mọi hàm blocking hoặc I/O bound trong Go cần nhận `ctx context.Context` làm tham số đầu tiên và lắng nghe `ctx.Done()` để dừng kịp thời khi client ngắt kết nối.",
          "sourceIds": [
            "src.official.golang"
          ],
          "outcomeIds": [
            "golang-concurrency.outcome.cancellation"
          ]
        }
      ],
      "sourceIds": [
        "src.official.golang"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.golang",
          "supports": "Đừng giao tiếp bằng cách chia sẻ bộ nhớ; hãy chia sẻ bộ nhớ bằng cách giao tiếp; Channel đóng để báo hiệu kết thúc dữ liệu, không dùng để giải phóng bộ nhớ; Context mang deadline, tín hiệu hủy và metadata theo yêu cầu",
          "coreIdeaIds": [
            "go.csp-philosophy",
            "go.channel-lifecycle",
            "go.context-propagation"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Lập trình đồng thời trong Go: Goroutines và Channels",
      "sourceIds": [
        "src.official.golang"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "golang-standard-library",
    "title": "Thư viện chuẩn Go: net/http, io, encoding và testing",
    "summary": "Khai thác sức mạnh của thư viện chuẩn Go để xây dựng dịch vụ mạng, xử lý stream byte, mã hóa JSON và kiểm thử unit.",
    "content": {
      "scope": "Gói net/http, io.Reader/Writer interfaces, encoding/json streaming, testing framework chuẩn.",
      "inScope": [
        "Xây dựng HTTP server với net/http",
        "Compose stream qua io.Reader và io.Writer",
        "JSON encoding/decoding với streaming decoder",
        "Viết unit tests và benchmarks với go test"
      ],
      "outOfScope": [
        "Các framework bên thứ ba như Gin, Echo hay Fiber (thuộc backend track)."
      ],
      "outcomes": [
        {
          "id": "golang-stdlib.outcome.io",
          "description": "Sử dụng chuẩn io.Reader/Writer để truyền dữ liệu hiệu quả không qua đệm bộ nhớ thừa."
        },
        {
          "id": "golang-stdlib.outcome.testing",
          "description": "Viết table-driven tests và benchmarks đo lường latency và cấp phát RAM với công cụ test tích hợp."
        }
      ],
      "coreIdeas": [
        {
          "id": "go.io-abstractions",
          "title": "io.Reader và io.Writer là nền tảng trừu tượng hóa dòng dữ liệu của Go",
          "explanation": "Hầu như mọi kết nối mạng, tệp tin, buffer bộ nhớ hay bộ nén gzip trong Go đều triển khai io.Reader hoặc io.Writer. Dùng `io.Copy` để chuyển tiếp dữ liệu mà không cần tải toàn bộ vào RAM.",
          "sourceIds": [
            "src.official.golang"
          ],
          "outcomeIds": [
            "golang-stdlib.outcome.io"
          ]
        },
        {
          "id": "go.table-driven-tests",
          "title": "Table-driven tests là mẫu kiểm thử chuẩn mực trong Go",
          "explanation": "Định nghĩa mảng các test case gồm đầu vào và đầu ra mong muốn, sau đó duyệt qua bằng `t.Run(tc.name, ...)` để kiểm tra mọi trường hợp biên một cách rõ ràng, dễ bảo trì.",
          "sourceIds": [
            "src.official.golang"
          ],
          "outcomeIds": [
            "golang-stdlib.outcome.testing"
          ]
        }
      ],
      "sourceIds": [
        "src.official.golang"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.golang",
          "supports": "io.Reader và io.Writer là nền tảng trừu tượng hóa dòng dữ liệu của Go; Table-driven tests là mẫu kiểm thử chuẩn mực trong Go",
          "coreIdeaIds": [
            "go.io-abstractions",
            "go.table-driven-tests"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Thư viện chuẩn Go: net/http, io, encoding và testing",
      "sourceIds": [
        "src.official.golang"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "html5-semantic-structure",
    "title": "Cấu trúc ngữ nghĩa HTML5, Forms và Khả năng truy cập Web",
    "summary": "Xây dựng trang web với các thẻ ngữ nghĩa chuẩn, form validation thân thiện và cấu trúc tài liệu trợ năng cho công nghệ đọc màn hình.",
    "content": {
      "scope": "HTML5 Semantic elements, Forms, ARIA attributes, Accessible heading hierarchy.",
      "inScope": [
        "Phân biệt main, nav, section, article, aside",
        "Tổ chức form với label, input types, required, pattern",
        "Heading hierarchy đúng chuẩn (h1 đến h6)",
        "ARIA roles và aria-label khi phần tử không đủ ngữ nghĩa"
      ],
      "outOfScope": [
        "Thiết kế SVG animations phức tạp, Canvas 2D/WebGL."
      ],
      "outcomes": [
        {
          "id": "html5.outcome.semantics",
          "description": "Xây dựng cây cấu trúc trang web rõ nghĩa giúp bộ máy tìm kiếm (SEO) và trình đọc màn hình hiểu đúng bố cục."
        },
        {
          "id": "html5.outcome.forms",
          "description": "Tạo biểu mẫu nhập liệu có validate tích hợp phía client và thông báo lỗi trợ năng."
        }
      ],
      "coreIdeas": [
        {
          "id": "html.semantics",
          "title": "Thẻ ngữ nghĩa truyền tải ý nghĩa tài liệu, không dùng chỉ để hiển thị",
          "explanation": "Dùng `<main>`, `<nav>`, `<article>` thay cho thẻ `<div>` vô nghĩa giúp cây trợ năng (Accessibility Tree) của trình duyệt hiểu được vai trò của từng vùng nội dung trên màn hình.",
          "sourceIds": [
            "src.official.html"
          ],
          "outcomeIds": [
            "html5.outcome.semantics"
          ]
        },
        {
          "id": "html.form-labels",
          "title": "Mỗi input cần liên kết tường minh với một `<label>`",
          "explanation": "Dùng thuộc tính `for` khớp với `id` của input để khi người dùng nhấn vào label, ô nhập liệu sẽ tự động được focus, hỗ trợ tối đa người khuyết tật dùng bàn phím.",
          "sourceIds": [
            "src.official.html"
          ],
          "outcomeIds": [
            "html5.outcome.forms"
          ]
        }
      ],
      "sourceIds": [
        "src.official.html"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.html",
          "supports": "Thẻ ngữ nghĩa truyền tải ý nghĩa tài liệu, không dùng chỉ để hiển thị; Mỗi input cần liên kết tường minh với một `<label>`",
          "coreIdeaIds": [
            "html.semantics",
            "html.form-labels"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Cấu trúc ngữ nghĩa HTML5, Forms và Khả năng truy cập Web",
      "sourceIds": [
        "src.official.html"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "http-api-fundamentals",
    "title": "HTTP và API",
    "summary": "Thiết kế và sử dụng HTTP API theo tài nguyên bằng cách hiểu method, status code, representation, safety, idempotency và hợp đồng lỗi.",
    "content": {
      "scope": "Nền tảng giao thức và hợp đồng cho API ứng dụng theo ngữ nghĩa HTTP và thiết kế hướng tài nguyên. Phạm vi không gắn với framework hay tiêu chuẩn quản trị API hoàn chỉnh.",
      "inScope": [
        "Method, status code, header, representation và content negotiation cơ bản",
        "Safety, idempotency và retry",
        "Validation, lỗi, ranh giới authentication và tương thích",
        "Kiểm tra cấu trúc đầu vào riêng với quyền sở hữu tài nguyên; xác thực thành công không cấp quyền truy cập đối tượng.",
        "Đặt giới hạn kích thước trang, thứ tự ổn định và quy tắc tiếp tục để người gọi biết dữ liệu nào có thể thay đổi giữa các trang.",
        "Giới hạn thời gian chờ và chỉ retry thao tác có ngữ nghĩa an toàn hoặc khóa idempotency phù hợp.",
        "Phân biệt semantics HTTP dùng chung với cách truyền thông điệp của HTTP/1.1, HTTP/2 và HTTP/3 trên các transport khác nhau."
      ],
      "outOfScope": [
        "Cài đặt đầy đủ OAuth/OIDC",
        "Thiết kế GraphQL hoặc RPC",
        "Cấu hình gateway của một nhà cung cấp"
      ],
      "outcomes": [
        {
          "id": "http-api-fundamentals.outcome.validation-ownership",
          "description": "Kiểm tra cấu trúc đầu vào riêng với quyền sở hữu tài nguyên; xác thực thành công không cấp quyền truy cập đối tượng."
        },
        {
          "id": "http-api-fundamentals.outcome.pagination",
          "description": "Đặt giới hạn kích thước trang, thứ tự ổn định và quy tắc tiếp tục để người gọi biết dữ liệu nào có thể thay đổi giữa các trang."
        },
        {
          "id": "http-api-fundamentals.outcome.timeouts-retries",
          "description": "Giới hạn thời gian chờ và chỉ retry thao tác có ngữ nghĩa an toàn hoặc khóa idempotency phù hợp."
        },
        {
          "id": "http-api-fundamentals.outcome.protocol-versions",
          "description": "Phân biệt semantics HTTP dùng chung với cách truyền thông điệp của HTTP/1.1, HTTP/2 và HTTP/3 trên các transport khác nhau."
        }
      ],
      "coreIdeas": [
        {
          "id": "http.validation-ownership",
          "title": "Validation và quyền tài nguyên là hai lớp riêng",
          "explanation": "Schema có thể loại kiểu sai, trường dư hoặc giá trị vượt miền; service vẫn phải kiểm tra actor có quyền trên đúng resource mà ID đang trỏ tới. Không lấy ID do client gửi làm bằng chứng quyền. Kiểm tra quyền ở ranh giới owner trước khi đọc/ghi để tránh lỗi IDOR và rò dữ liệu qua thông báo lỗi.",
          "sourceIds": [
            "backend.owasp.rest-security"
          ],
          "outcomeIds": [
            "http-api-fundamentals.outcome.validation-ownership"
          ]
        },
        {
          "id": "http.pagination",
          "title": "Phân trang phải có giới hạn và thứ tự xác định",
          "explanation": "Giới hạn page size để tránh một truy vấn duy nhất tiêu thụ bộ nhớ và thời gian không giới hạn. Sắp xếp bằng khóa ổn định có tie-breaker; OFFSET có thể bỏ qua nhiều hàng khi trang sâu và các hàng có thể dịch chuyển giữa hai request. Cursor cần mang vị trí theo thứ tự đã chọn, không phải quyền truy cập.",
          "sourceIds": [
            "sql.postgresql18.limit-offset"
          ],
          "outcomeIds": [
            "http-api-fundamentals.outcome.pagination"
          ]
        },
        {
          "id": "http.timeout-retry-budget",
          "title": "Timeout không chứng minh server chưa xử lý",
          "explanation": "Caller có thể hết giờ trong khi server vẫn đang chạy hoặc đã commit. Truyền deadline còn lại qua các dependency; retry thao tác ghi chỉ khi contract an toàn, có idempotency key hoặc có bước kiểm tra trạng thái. Backoff/jitter cùng giới hạn attempts ngăn retry làm tăng tải lên dependency lỗi.",
          "sourceIds": [
            "backend.azure.retry",
            "backend.aws.timeouts-retries",
            "backend.aws.idempotent-apis"
          ],
          "outcomeIds": [
            "http-api-fundamentals.outcome.timeouts-retries"
          ]
        },
        {
          "id": "http.protocol-semantics-and-versions",
          "title": "Giữ nguyên semantics khi cách truyền thay đổi",
          "explanation": "Method, status và representation thuộc hợp đồng semantics HTTP; chúng không phải framing của một phiên bản cụ thể. HTTP/1.1 truyền message theo cú pháp riêng, HTTP/2 tổ chức message thành các stream được multiplex, còn HTTP/3 ánh xạ HTTP lên QUIC. Vì vậy cùng một API có thể giữ semantics khi negotiation đổi phiên bản, trong khi điểm bắt tay, luồng kết nối và dấu hiệu chẩn đoán khác nhau. Đọc status và hợp đồng API trước khi quy lỗi cho phiên bản transport.",
          "sourceIds": [
            "network.mdnoverview.current",
            "network.rfc9110",
            "network.rfc9112",
            "network.rfc9113",
            "network.rfc9114"
          ],
          "outcomeIds": [
            "http-api-fundamentals.outcome.protocol-versions"
          ]
        }
      ],
      "sourceIds": [
        "backend.owasp.rest-security",
        "sql.postgresql18.limit-offset",
        "backend.azure.retry",
        "backend.aws.timeouts-retries",
        "backend.aws.idempotent-apis",
        "network.mdnoverview.current",
        "network.rfc9110",
        "network.rfc9112",
        "network.rfc9113",
        "network.rfc9114"
      ],
      "granularityRationale": "Ngữ nghĩa HTTP và quyết định hợp đồng API cần thiết cho cả bên cung cấp lẫn sử dụng. Thiết kế endpoint cụ thể và annotation framework là nội dung ứng dụng, không phải gói tri thức riêng.",
      "reviewQuestionRationale": "Câu hỏi đánh giá cách áp dụng ngữ nghĩa và suy luận phục hồi, nhất là hành vi retry cùng hợp đồng status/lỗi.",
      "learningReferences": [
        {
          "sourceId": "backend.owasp.rest-security",
          "supports": "Validation và quyền tài nguyên là hai lớp riêng",
          "coreIdeaIds": [
            "http.validation-ownership"
          ]
        },
        {
          "sourceId": "sql.postgresql18.limit-offset",
          "supports": "Phân trang phải có giới hạn và thứ tự xác định",
          "coreIdeaIds": [
            "http.pagination"
          ]
        },
        {
          "sourceId": "backend.azure.retry",
          "supports": "Timeout không chứng minh server chưa xử lý",
          "coreIdeaIds": [
            "http.timeout-retry-budget"
          ]
        },
        {
          "sourceId": "backend.aws.timeouts-retries",
          "supports": "Timeout không chứng minh server chưa xử lý",
          "coreIdeaIds": [
            "http.timeout-retry-budget"
          ]
        },
        {
          "sourceId": "backend.aws.idempotent-apis",
          "supports": "Timeout không chứng minh server chưa xử lý",
          "coreIdeaIds": [
            "http.timeout-retry-budget"
          ]
        },
        {
          "sourceId": "network.mdnoverview.current",
          "supports": "Giữ nguyên semantics khi cách truyền thay đổi",
          "coreIdeaIds": [
            "http.protocol-semantics-and-versions"
          ]
        },
        {
          "sourceId": "network.rfc9110",
          "supports": "Giữ nguyên semantics khi cách truyền thay đổi",
          "coreIdeaIds": [
            "http.protocol-semantics-and-versions"
          ]
        },
        {
          "sourceId": "network.rfc9112",
          "supports": "Giữ nguyên semantics khi cách truyền thay đổi",
          "coreIdeaIds": [
            "http.protocol-semantics-and-versions"
          ]
        },
        {
          "sourceId": "network.rfc9113",
          "supports": "Giữ nguyên semantics khi cách truyền thay đổi",
          "coreIdeaIds": [
            "http.protocol-semantics-and-versions"
          ]
        },
        {
          "sourceId": "network.rfc9114",
          "supports": "Giữ nguyên semantics khi cách truyền thay đổi",
          "coreIdeaIds": [
            "http.protocol-semantics-and-versions"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "HTTP và API",
      "sourceIds": [
        "backend.owasp.rest-security",
        "sql.postgresql18.limit-offset",
        "backend.azure.retry",
        "backend.aws.timeouts-retries",
        "backend.aws.idempotent-apis",
        "network.mdnoverview.current",
        "network.rfc9110",
        "network.rfc9112",
        "network.rfc9113",
        "network.rfc9114"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "infrastructure-as-code",
    "title": "Hạ tầng dưới dạng mã",
    "summary": "Mô tả thay đổi hạ tầng bằng các kế hoạch có thể lặp lại, review được, với state và quyền sở hữu rõ ràng.",
    "content": {
      "scope": "Cấu hình hạ tầng khai báo, review kế hoạch, quản lý state và giới hạn thay đổi an toàn.",
      "inScope": [
        "Mô tả thay đổi hạ tầng bằng các kế hoạch có thể lặp lại, review được, với state và quyền sở hữu rõ ràng.",
        "Cấu hình hạ tầng khai báo, review kế hoạch, quản lý state và giới hạn thay đổi an toàn."
      ],
      "outOfScope": [
        "Ôn thi chứng chỉ riêng của nhà cung cấp và tra cứu API toàn diện."
      ],
      "outcomes": [
        {
          "id": "infrastructure-as-code.outcome.1",
          "description": "Rà soát việc thay thế tài nguyên và hành động phá hủy trước khi thực thi."
        },
        {
          "id": "infrastructure-as-code.outcome.2",
          "description": "Bảo vệ bản sao state và giới hạn quyền truy cập cho đúng người vận hành cần thiết."
        },
        {
          "id": "infrastructure-as-code.outcome.3",
          "description": "Dùng bước phê duyệt và quan sát riêng theo môi trường cho thay đổi có hậu quả đáng kể."
        }
      ],
      "coreIdeas": [
        {
          "id": "infrastructure-as-code.declarative",
          "title": "Trạng thái mong muốn và kế hoạch",
          "explanation": "Cấu hình khai báo mô tả tài nguyên dự kiến; công cụ lập kế hoạch so sánh ý định đó với state đã biết. Kế hoạch chỉ là đề xuất dựa trên đầu vào hiện tại, hành vi provider và state; nó có thể lỗi thời nếu các điều kiện đổi trước khi apply.",
          "sourceIds": [
            "src.terraform"
          ],
          "outcomeIds": [
            "infrastructure-as-code.outcome.1"
          ]
        },
        {
          "id": "infrastructure-as-code.state",
          "title": "State và quyền sở hữu",
          "explanation": "State nối địa chỉ cấu hình với tài nguyên thật và có thể chứa giá trị nhạy cảm. Nhóm cần backend dùng chung có kiểm soát truy cập cùng cơ chế khóa để tránh ghi đồng thời. Sửa state thủ công hoặc làm mất state có thể khiến kế hoạch sau đề xuất tạo trùng hay thay thế tài nguyên không an toàn.",
          "sourceIds": [
            "src.terraform"
          ],
          "outcomeIds": [
            "infrastructure-as-code.outcome.2"
          ]
        },
        {
          "id": "infrastructure-as-code.change",
          "title": "Thay đổi hạ tầng nhỏ và dễ review",
          "explanation": "Giới hạn phạm vi thay đổi hạ tầng để người review hiểu được phụ thuộc và bán kính ảnh hưởng. Tách các sửa đổi không liên quan, khóa hoặc giới hạn hành vi provider, rồi xác minh kế hoạch ở đúng môi trường. Kiểm tra cú pháp thành công không chứng minh quyền, quota hay dịch vụ lúc chạy đều ổn.",
          "sourceIds": [
            "src.terraform"
          ],
          "outcomeIds": [
            "infrastructure-as-code.outcome.3"
          ]
        }
      ],
      "sourceIds": [
        "src.terraform"
      ],
      "granularityRationale": "Đây là năng lực có thể tái sử dụng, gồm các quyết định và dạng lỗi liên quan; lệnh, API và ví dụ riêng lẻ được giữ làm nội dung giảng dạy.",
      "reviewQuestionRationale": "Câu hỏi yêu cầu người học vận dụng cách lập luận và bằng chứng thay vì chỉ nhớ thuật ngữ rời rạc.",
      "learningReferences": [
        {
          "sourceId": "src.terraform",
          "supports": "Trạng thái mong muốn và kế hoạch; State và quyền sở hữu; Thay đổi hạ tầng nhỏ và dễ review",
          "coreIdeaIds": [
            "infrastructure-as-code.declarative",
            "infrastructure-as-code.state",
            "infrastructure-as-code.change"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Hạ tầng dưới dạng mã",
      "sourceIds": [
        "src.terraform"
      ],
      "accessedAt": "2026-10-10",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "integration-testing",
    "title": "Kiểm thử tích hợp và hợp đồng",
    "summary": "Kiểm tra tương tác qua các ranh giới thật và xác nhận producer với consumer triển khai độc lập vẫn thống nhất.",
    "content": {
      "scope": "Kiểm thử tầng lưu trữ, tích hợp dịch vụ và tính tương thích của hợp đồng API. Test double vẫn hữu ích để cô lập unit nhưng không chứng minh được hành vi tích hợp bên ngoài.",
      "inScope": [
        "Kiểm tra tương tác qua các ranh giới thật và xác nhận producer với consumer triển khai độc lập vẫn thống nhất.",
        "Kiểm thử tầng lưu trữ, tích hợp dịch vụ và tính tương thích của hợp đồng API. Test double vẫn hữu ích để cô lập unit nhưng không chứng minh được hành vi tích hợp bên ngoài."
      ],
      "outOfScope": [
        "Ôn thi chứng chỉ riêng của nhà cung cấp và tra cứu API toàn diện."
      ],
      "outcomes": [
        {
          "id": "integration-testing.outcome.1",
          "description": "Khẳng định hành vi nhìn thấy từ bên ngoài thay vì lời gọi nội bộ riêng tư."
        },
        {
          "id": "integration-testing.outcome.2",
          "description": "Kiểm thử trường hợp lỗi và biên bên cạnh luồng thành công."
        },
        {
          "id": "integration-testing.outcome.3",
          "description": "Chỉ retry có giới hạn với điều kiện thiết lập đã biết là tạm thời."
        }
      ],
      "coreIdeas": [
        {
          "id": "integration-testing.boundary",
          "title": "Kiểm thử đúng ranh giới có thể phát sinh lỗi",
          "explanation": "Integration test thực thi một ranh giới như database driver, HTTP adapter hoặc message broker. Kiểu kiểm thử này phát hiện sai lệch cấu hình và tuần tự hóa mà test cô lập không quan sát được. Hãy dùng môi trường đủ đại diện và dọn dữ liệu theo cách xác định.",
          "sourceIds": [
            "src.http",
            "src.learn.test-pyramid"
          ],
          "outcomeIds": [
            "integration-testing.outcome.1"
          ]
        },
        {
          "id": "integration-testing.contract",
          "title": "Hợp đồng giữa consumer và provider",
          "explanation": "Hợp đồng nêu yêu cầu, phản hồi và kỳ vọng tương thích mà producer cùng các consumer chia sẻ. Tính tương thích có hướng: thêm trường phản hồi tùy chọn có thể an toàn với consumer linh hoạt, còn đổi trường bắt buộc hoặc đổi ý nghĩa có thể làm hỏng consumer.",
          "sourceIds": [
            "src.pact-how-it-works"
          ],
          "outcomeIds": [
            "integration-testing.outcome.2"
          ]
        },
        {
          "id": "integration-testing.reliability",
          "title": "Thiết lập xác định và chẩn đoán lỗi",
          "explanation": "Kiểm tra tích hợp đáng tin cậy cần kiểm soát dữ liệu, thời gian và phụ thuộc bên ngoài đủ để tái hiện kết quả. Chỉ dọn những bản ghi do bài kiểm thử sở hữu. Khi test thất bại, hãy giữ lại phản hồi gốc, log và mã tương quan để xác định ranh giới gây lỗi.",
          "sourceIds": [
            "src.learn.test-e2e-cost",
            "src.learn.test-pyramid"
          ],
          "outcomeIds": [
            "integration-testing.outcome.3"
          ]
        }
      ],
      "sourceIds": [
        "src.http",
        "src.learn.test-pyramid",
        "src.pact-how-it-works",
        "src.learn.test-e2e-cost"
      ],
      "granularityRationale": "Đây là năng lực có thể tái sử dụng, gồm các quyết định và dạng lỗi liên quan; lệnh, API và ví dụ riêng lẻ được giữ làm nội dung giảng dạy.",
      "reviewQuestionRationale": "Câu hỏi yêu cầu người học vận dụng cách lập luận và bằng chứng thay vì chỉ nhớ thuật ngữ rời rạc.",
      "learningReferences": [
        {
          "sourceId": "src.http",
          "supports": "Kiểm thử đúng ranh giới có thể phát sinh lỗi",
          "coreIdeaIds": [
            "integration-testing.boundary"
          ]
        },
        {
          "sourceId": "src.learn.test-pyramid",
          "supports": "Kiểm thử đúng ranh giới có thể phát sinh lỗi; Thiết lập xác định và chẩn đoán lỗi",
          "coreIdeaIds": [
            "integration-testing.boundary",
            "integration-testing.reliability"
          ]
        },
        {
          "sourceId": "src.pact-how-it-works",
          "supports": "Hợp đồng giữa consumer và provider",
          "coreIdeaIds": [
            "integration-testing.contract"
          ]
        },
        {
          "sourceId": "src.learn.test-e2e-cost",
          "supports": "Thiết lập xác định và chẩn đoán lỗi",
          "coreIdeaIds": [
            "integration-testing.reliability"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiểm thử tích hợp và hợp đồng",
      "sourceIds": [
        "src.http",
        "src.learn.test-pyramid",
        "src.pact-how-it-works",
        "src.learn.test-e2e-cost"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "java-build-testing",
    "title": "Build và kiểm thử ứng dụng Java",
    "summary": "Dùng một build tool có thể lặp lại và viết JUnit test cho hành vi, lỗi cùng đầu vào biên.",
    "content": {
      "scope": "Maven hoặc Gradle như hai lựa chọn độc lập, wrapper/dependency graph cơ bản và unit testing với JUnit. Không bao gồm thiết kế build plugin hoặc test architecture nhiều service.",
      "inScope": [
        "Project structure và build lifecycle",
        "Chọn Maven hoặc Gradle thay vì trộn cú pháp",
        "Test hành vi và trường hợp biên với JUnit"
      ],
      "outOfScope": [
        "Tự xây plugin/build convention nhiều dự án và benchmark hiệu năng pipeline CI."
      ],
      "outcomes": [
        {
          "id": "java-build-testing.outcome.build-tool",
          "description": "Chạy build tái lập bằng Maven hoặc Gradle đã chọn, đọc dependency/test/task failure và phân biệt build descriptor của hai công cụ."
        },
        {
          "id": "java-build-testing.outcome.junit",
          "description": "Viết unit test tập trung vào hành vi bình thường, biên và lỗi; không xem build xanh là bằng chứng đã kiểm tra mọi yêu cầu."
        }
      ],
      "coreIdeas": [
        {
          "id": "jbt.build-tool",
          "title": "Maven và Gradle là hai lựa chọn build",
          "explanation": "Maven mô hình hóa project qua POM, lifecycle và goals; Gradle mô hình hóa build bằng DSL, plugins và task graph. Chọn một toolchain cho mỗi ví dụ, dùng wrapper của repository để giữ version và không dùng cú pháp/lệnh của tool kia. Build giải quyết dependency rồi chạy những task đã khai báo; nó không kiểm tra chất lượng yêu cầu ngoài các test được gọi.",
          "sourceIds": [
            "java.maven.five_minutes",
            "java.gradle.getting_started"
          ],
          "outcomeIds": [
            "java-build-testing.outcome.build-tool"
          ]
        },
        {
          "id": "jbt.junit",
          "title": "Test ghi thành hợp đồng hành vi nhỏ",
          "explanation": "Một unit test đặt tên cho tình huống, dựng dữ liệu tối thiểu, gọi behavior công khai rồi kiểm tra kết quả hoặc exception. Tách test cho giá trị biên và lỗi có khả năng đổi policy; không kiểm tra implementation private chỉ để giữ test xanh. Integration test vẫn cần khi câu hỏi phụ thuộc filesystem, database, framework wiring hoặc cấu hình build thật.",
          "sourceIds": [
            "java.junit.6_1_3"
          ],
          "outcomeIds": [
            "java-build-testing.outcome.junit"
          ]
        }
      ],
      "sourceIds": [
        "java.maven.five_minutes",
        "java.gradle.getting_started",
        "java.junit.6_1_3"
      ],
      "learningReferences": [
        {
          "sourceId": "java.maven.five_minutes",
          "supports": "Maven và Gradle là hai lựa chọn build",
          "coreIdeaIds": [
            "jbt.build-tool"
          ]
        },
        {
          "sourceId": "java.gradle.getting_started",
          "supports": "Maven và Gradle là hai lựa chọn build",
          "coreIdeaIds": [
            "jbt.build-tool"
          ]
        },
        {
          "sourceId": "java.junit.6_1_3",
          "supports": "Test ghi thành hợp đồng hành vi nhỏ",
          "coreIdeaIds": [
            "jbt.junit"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "Java build tools and testing",
      "sourceIds": [
        "java.maven.five_minutes",
        "java.gradle.getting_started",
        "java.junit.6_1_3"
      ],
      "accessedAt": "2026-10-10",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "java-concurrency",
    "title": "Concurrency và Java Memory Model",
    "summary": "Phối hợp tác vụ Java mà không dựa vào timing ngẫu nhiên, bảo vệ invariant khi nhiều thread chia sẻ trạng thái.",
    "content": {
      "scope": "Thread/task, executor, shared mutable state, synchronization, visibility và happens-before ở mức nhập môn. Không bao gồm thuật toán lock-free hoặc tuning thread pool theo production load.",
      "inScope": [
        "Race condition và state ownership",
        "Executor/task lifecycle",
        "Synchronization và happens-before",
        "Giới hạn của volatile, atomic và concurrent collections"
      ],
      "outOfScope": [
        "Thiết kế thuật toán lock-free, work stealing internals và tuning pool theo tải production."
      ],
      "outcomes": [
        {
          "id": "java-concurrency.outcome.shared-state",
          "description": "Nhận diện thao tác đồng thời lên trạng thái có thể đổi và chọn một ranh giới đồng bộ bảo vệ toàn bộ invariant liên quan."
        },
        {
          "id": "java-concurrency.outcome.visibility",
          "description": "Dùng happens-before/synchronization để giải thích visibility; không dùng sleep hoặc lần chạy quan sát được làm bằng chứng an toàn."
        }
      ],
      "coreIdeas": [
        {
          "id": "jcon.shared-state",
          "title": "Đồng bộ theo invariant chứ không theo từng biến riêng",
          "explanation": "Race xảy ra khi kết quả phụ thuộc cách các thao tác xen kẽ trên shared mutable state. Executor giúp tách submit task khỏi policy tạo thread, nhưng không tự bảo vệ dữ liệu. Atomic primitive chỉ làm an toàn một số cập nhật đơn; nếu invariant gồm nhiều trường hoặc nhiều bước, đặt chúng dưới một lock hoặc thiết kế ownership để một task duy nhất cập nhật. Luôn chốt cách cancel, shutdown và xử lý exception của task.",
          "sourceIds": [
            "java.oracle.concurrent25",
            "java.oracle.jls25.threads"
          ],
          "outcomeIds": [
            "java-concurrency.outcome.shared-state"
          ]
        },
        {
          "id": "jcon.happens-before",
          "title": "Visibility cần quan hệ đồng bộ được định nghĩa",
          "explanation": "Một lần ghi từ thread A không tự đảm bảo thread B sẽ thấy giá trị theo đúng thứ tự dự kiến. Java Memory Model định nghĩa quan hệ happens-before qua những thao tác như unlock/lock cùng monitor, ghi/đọc volatile tương ứng hoặc hoàn tất trước khi thread khác join. `volatile` bảo đảm visibility/order cho thao tác tương ứng nhưng không biến chuỗi đọc-sửa-ghi thành atomic transaction. Dùng synchronization contract, không chờ một khoảng sleep rồi kết luận.",
          "sourceIds": [
            "java.oracle.jls25.threads"
          ],
          "outcomeIds": [
            "java-concurrency.outcome.visibility"
          ]
        }
      ],
      "sourceIds": [
        "java.oracle.concurrent25",
        "java.oracle.jls25.threads"
      ],
      "learningReferences": [
        {
          "sourceId": "java.oracle.concurrent25",
          "supports": "Đồng bộ theo invariant chứ không theo từng biến riêng",
          "coreIdeaIds": [
            "jcon.shared-state"
          ]
        },
        {
          "sourceId": "java.oracle.jls25.threads",
          "supports": "Đồng bộ theo invariant chứ không theo từng biến riêng; Visibility cần quan hệ đồng bộ được định nghĩa",
          "coreIdeaIds": [
            "jcon.shared-state",
            "jcon.happens-before"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "Java concurrency and memory consistency",
      "sourceIds": [
        "java.oracle.concurrent25",
        "java.oracle.jls25.threads"
      ],
      "accessedAt": "2026-10-10",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "java-fundamentals",
    "title": "Nền tảng Java",
    "summary": "Nắm cấu trúc chương trình Java, mô hình đối tượng, collection, exception, generic và cách JVM thực thi ứng dụng.",
    "content": {
      "scope": "Nền tảng để đọc, viết, kiểm thử và phân tích ứng dụng Java thông thường. Trọng tâm là hành vi của ngôn ngữ và thư viện lõi, những phần dùng lại được giữa các framework.",
      "inScope": [
        "Kiểu dữ liệu, luồng điều khiển, phương thức và mô hình hướng đối tượng",
        "Tính bằng nhau, tính bất biến, collection và generic",
        "Exception, quản lý tài nguyên và bối cảnh chạy cơ bản của JVM",
        "Cài và chạy đúng JDK, phân biệt mã nguồn Java với bytecode và tiến trình JVM; kiểm tra phiên bản công cụ thay vì giả định môi trường.",
        "Viết biểu thức, khai báo kiểu, nhánh, vòng lặp và method với kiểu dữ liệu cùng luồng điều khiển tường minh.",
        "Mô hình hóa trạng thái và hành vi bằng class, interface và composition; giữ invariant qua API đối tượng thay vì kế thừa mặc định.",
        "Chọn List, Set hoặc Map theo ngữ nghĩa cần giữ; dùng generics và cặp equals/hashCode nhất quán khi phần tử là key hoặc tập hợp.",
        "Phân biệt xử lý lỗi với luồng kết quả bình thường và giữ nguyên tài nguyên khi exception xảy ra."
      ],
      "outOfScope": [
        "Phát triển với Spring hoặc framework khác",
        "Tinh chỉnh JVM, phân tích bytecode hoặc lập trình đồng thời nâng cao",
        "Tra cứu toàn bộ API Java",
        "Nội dung này dùng làm nền Java; tối ưu hóa JIT, thiết kế thư viện và tuning collector theo workload production cần scope riêng."
      ],
      "outcomes": [
        {
          "id": "java-fundamentals.outcome.setup",
          "description": "Cài và chạy đúng JDK, phân biệt mã nguồn Java với bytecode và tiến trình JVM; kiểm tra phiên bản công cụ thay vì giả định môi trường."
        },
        {
          "id": "java-fundamentals.outcome.language",
          "description": "Viết biểu thức, khai báo kiểu, nhánh, vòng lặp và method với kiểu dữ liệu cùng luồng điều khiển tường minh."
        },
        {
          "id": "java-fundamentals.outcome.objects",
          "description": "Mô hình hóa trạng thái và hành vi bằng class, interface và composition; giữ invariant qua API đối tượng thay vì kế thừa mặc định."
        },
        {
          "id": "java-fundamentals.outcome.collections",
          "description": "Chọn List, Set hoặc Map theo ngữ nghĩa cần giữ; dùng generics và cặp equals/hashCode nhất quán khi phần tử là key hoặc tập hợp."
        },
        {
          "id": "java-fundamentals.outcome.exceptions",
          "description": "Phân biệt xử lý lỗi với luồng kết quả bình thường và giữ nguyên tài nguyên khi exception xảy ra."
        }
      ],
      "coreIdeas": [
        {
          "id": "jf.setup",
          "title": "JDK, bytecode và JVM là các ranh giới khác nhau",
          "explanation": "JDK gồm trình biên dịch và công cụ phát triển; `javac` biến mã nguồn thành bytecode, còn lệnh `java` khởi chạy lớp/module trên một JVM. Hãy chạy `java -version` và `javac -version` trong đúng shell hoặc IDE để phát hiện việc biên dịch và chạy đang dùng các JDK khác nhau. Không suy ra tương thích chỉ từ việc một class file đã được tạo.",
          "sourceIds": [
            "java.dev.basics",
            "java.oracle.jls25"
          ],
          "outcomeIds": [
            "java-fundamentals.outcome.setup"
          ]
        },
        {
          "id": "jf.language",
          "title": "Kiểu, nhánh và method phải lộ trường hợp biên",
          "explanation": "Biến kiểu nguyên thủy giữ giá trị như số hoặc boolean; biến tham chiếu có thể không trỏ tới object. Phép so sánh số học, so sánh tham chiếu và `equals` giải quyết các câu hỏi khác nhau. Khi viết method, nêu rõ miền input, nhánh cho giá trị rỗng/biên và kết quả hoặc exception dự kiến; kiểm tra luồng điều khiển bằng ví dụ nhỏ thay vì đọc tên method như lời bảo đảm.",
          "sourceIds": [
            "java.dev.basics",
            "java.oracle.jls25"
          ],
          "outcomeIds": [
            "java-fundamentals.outcome.language"
          ]
        },
        {
          "id": "jf.objects",
          "title": "Interface và composition làm rõ trách nhiệm",
          "explanation": "Class gom state và hành vi; interface mô tả khả năng mà caller có thể dựa vào mà không buộc một class kế thừa implementation cụ thể. Composition cho phép một object ủy quyền công việc cho collaborator và làm lộ phụ thuộc cần kiểm tra. Đóng gói giữ invariant bằng cách ngăn caller sửa trường nội bộ ngoài những thao tác hợp lệ.",
          "sourceIds": [
            "java.oracle.jls25",
            "java.oracle.jls25.classes"
          ],
          "outcomeIds": [
            "java-fundamentals.outcome.objects"
          ]
        },
        {
          "id": "jf.collections",
          "title": "Chọn collection từ quy tắc tra cứu và trùng lặp",
          "explanation": "List giữ thứ tự và cho phép phần tử lặp; Set biểu diễn membership không trùng theo quy tắc equality; Map tra cứu value qua key. Generics giúp trình biên dịch giữ quan hệ kiểu khi lấy phần tử. Với object làm key của HashMap hoặc phần tử HashSet, `equals` bằng nhau phải kéo theo `hashCode` bằng nhau; thay đổi trường tham gia hai method sau khi object đã được đặt trong collection có thể làm lookup sai.",
          "sourceIds": [
            "java.oracle.tutorial.collections",
            "java.oracle.util25",
            "java.oracle.jls25"
          ],
          "outcomeIds": [
            "java-fundamentals.outcome.collections"
          ]
        },
        {
          "id": "jf.exceptions",
          "title": "Exception biểu diễn đường lỗi cần được xử lý ở đúng ranh giới",
          "explanation": "Không bắt exception chỉ để tiếp tục như thể thao tác đã thành công. Bắt ở nơi có thể khôi phục hoặc bổ sung ngữ cảnh, giữ cause khi bọc lỗi và để caller biết side effect nào đã hoàn tất. Tài nguyên có vòng đời hữu hạn phải đóng trên cả đường thành công và lỗi; try-with-resources gọi `close` và giữ exception phát sinh trong lúc đóng theo quy tắc suppressed exception.",
          "sourceIds": [
            "java.oracle.tutorial.try-with-resources",
            "java.oracle.jls25"
          ],
          "outcomeIds": [
            "java-fundamentals.outcome.exceptions"
          ]
        }
      ],
      "sourceIds": [
        "java.dev.basics",
        "java.oracle.jls25",
        "java.oracle.jls25.classes",
        "java.oracle.tutorial.collections",
        "java.oracle.util25",
        "java.oracle.tutorial.try-with-resources"
      ],
      "granularityRationale": "Các ý về ngôn ngữ và thư viện lõi kết hợp thành một nền tảng thống nhất để viết ứng dụng Java thông thường; mỗi ý dựa trên cùng mô hình kiểu và đối tượng nên không phù hợp để tách thành gói cú pháp riêng. Framework và chuyên sâu về JVM có mục tiêu khác.",
      "reviewQuestionRationale": "Các câu hỏi kiểm tra lựa chọn thiết kế và cách giải thích về equality, collection, vòng đời tài nguyên và giới hạn của kiểu tĩnh; thêm câu hỏi sẽ lặp lại các kết quả học tập này.",
      "learningReferences": [
        {
          "sourceId": "java.dev.basics",
          "supports": "JDK, bytecode và JVM là các ranh giới khác nhau; Kiểu, nhánh và method phải lộ trường hợp biên",
          "coreIdeaIds": [
            "jf.setup",
            "jf.language"
          ]
        },
        {
          "sourceId": "java.oracle.jls25",
          "supports": "JDK, bytecode và JVM là các ranh giới khác nhau; Kiểu, nhánh và method phải lộ trường hợp biên; Interface và composition làm rõ trách nhiệm; Chọn collection từ quy tắc tra cứu và trùng lặp; Exception biểu diễn đường lỗi cần được xử lý ở đúng ranh giới",
          "coreIdeaIds": [
            "jf.setup",
            "jf.language",
            "jf.objects",
            "jf.collections",
            "jf.exceptions"
          ]
        },
        {
          "sourceId": "java.oracle.jls25.classes",
          "supports": "Interface và composition làm rõ trách nhiệm",
          "coreIdeaIds": [
            "jf.objects"
          ]
        },
        {
          "sourceId": "java.oracle.tutorial.collections",
          "supports": "Chọn collection từ quy tắc tra cứu và trùng lặp",
          "coreIdeaIds": [
            "jf.collections"
          ]
        },
        {
          "sourceId": "java.oracle.util25",
          "supports": "Chọn collection từ quy tắc tra cứu và trùng lặp",
          "coreIdeaIds": [
            "jf.collections"
          ]
        },
        {
          "sourceId": "java.oracle.tutorial.try-with-resources",
          "supports": "Exception biểu diễn đường lỗi cần được xử lý ở đúng ranh giới",
          "coreIdeaIds": [
            "jf.exceptions"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng Java",
      "sourceIds": [
        "java.dev.basics",
        "java.oracle.jls25",
        "java.oracle.jls25.classes",
        "java.oracle.tutorial.collections",
        "java.oracle.util25",
        "java.oracle.tutorial.try-with-resources"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "java-io-streams",
    "title": "Java I/O và xử lý luồng dữ liệu",
    "summary": "Đọc và ghi dữ liệu có giới hạn, giữ encoding cùng vòng đời tài nguyên rõ ràng, rồi biến đổi collection bằng Stream có chủ đích.",
    "content": {
      "scope": "Java byte/character I/O, path/file access, try-with-resources, Stream pipeline và lambda cho biến đổi dữ liệu. File format cụ thể, NIO asynchronous I/O và tối ưu hóa song song nằm ngoài scope.",
      "inScope": [
        "Byte stream và text encoding",
        "Đọc/ghi file có giới hạn và đóng tài nguyên",
        "Intermediate/terminal Stream operations",
        "Side effects trong pipeline"
      ],
      "outOfScope": [
        "NIO asynchronous channel, parser file format chuyên biệt và tuning parallel stream theo workload production."
      ],
      "outcomes": [
        {
          "id": "java-io-streams.outcome.io",
          "description": "Chọn byte hay character I/O, chỉ định encoding văn bản và đóng file/socket kể cả khi xử lý phát sinh lỗi."
        },
        {
          "id": "java-io-streams.outcome.streams",
          "description": "Tạo Stream pipeline có terminal operation, nêu rõ thứ tự và tránh dùng side effect để truyền trạng thái giữa các bước."
        }
      ],
      "coreIdeas": [
        {
          "id": "jios.io-boundaries",
          "title": "I/O phân biệt byte, ký tự và nơi phát sinh lỗi",
          "explanation": "InputStream/OutputStream làm việc với byte; Reader/Writer giải mã hoặc mã hóa văn bản theo charset đã chọn. Luôn chốt encoding thay vì phụ thuộc mặc định máy. Với input lớn, xử lý từng đoạn để giới hạn bộ nhớ. Dùng try-with-resources để đóng tài nguyên khi đọc thành công hoặc ném exception, đồng thời không che mất nguyên nhân lỗi ban đầu.",
          "sourceIds": [
            "java.oracle.nio25",
            "java.oracle.tutorial.try-with-resources"
          ],
          "outcomeIds": [
            "java-io-streams.outcome.io"
          ]
        },
        {
          "id": "jios.stream-pipeline",
          "title": "Stream mô tả phép biến đổi chứ không sở hữu collection",
          "explanation": "Source tạo các phần tử; intermediate operations như `filter` và `map` thường chỉ mô tả pipeline; terminal operation như `toList`, `count` hoặc `reduce` mới kích hoạt xử lý. Mỗi phép biến đổi nên giữ điều kiện dữ liệu rõ ràng. Tránh sửa collection nguồn hoặc cập nhật biến ngoài từ lambda: kết quả khi đó phụ thuộc thứ tự đánh giá và không phù hợp với xử lý song song.",
          "sourceIds": [
            "java.oracle.stream25",
            "java.oracle.jls25"
          ],
          "outcomeIds": [
            "java-io-streams.outcome.streams"
          ]
        }
      ],
      "sourceIds": [
        "java.oracle.nio25",
        "java.oracle.tutorial.try-with-resources",
        "java.oracle.stream25",
        "java.oracle.jls25"
      ],
      "learningReferences": [
        {
          "sourceId": "java.oracle.nio25",
          "supports": "I/O phân biệt byte, ký tự và nơi phát sinh lỗi",
          "coreIdeaIds": [
            "jios.io-boundaries"
          ]
        },
        {
          "sourceId": "java.oracle.tutorial.try-with-resources",
          "supports": "I/O phân biệt byte, ký tự và nơi phát sinh lỗi",
          "coreIdeaIds": [
            "jios.io-boundaries"
          ]
        },
        {
          "sourceId": "java.oracle.stream25",
          "supports": "Stream mô tả phép biến đổi chứ không sở hữu collection",
          "coreIdeaIds": [
            "jios.stream-pipeline"
          ]
        },
        {
          "sourceId": "java.oracle.jls25",
          "supports": "Stream mô tả phép biến đổi chứ không sở hữu collection",
          "coreIdeaIds": [
            "jios.stream-pipeline"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "Java I/O, resource lifecycle, lambdas and streams",
      "sourceIds": [
        "java.oracle.nio25",
        "java.oracle.tutorial.try-with-resources",
        "java.oracle.stream25",
        "java.oracle.jls25"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "java-jvm-diagnostics",
    "title": "Chẩn đoán JVM có bằng chứng",
    "summary": "Phân loại triệu chứng memory/thread trước khi thu thập heap hoặc thread diagnostics bằng công cụ JDK.",
    "content": {
      "scope": "Phân biệt heap, thread stack và native memory ở mức chẩn đoán; dùng jcmd để lấy đúng loại quan sát ban đầu cho OOM, thread bị kẹt hoặc deadlock. Không bao gồm heap tuning/JIT profiling nâng cao.",
      "inScope": [
        "Phân biệt heap object với native/process memory",
        "Chọn heap histogram/dump hay thread dump",
        "Giữ process, timestamp và câu hỏi chẩn đoán làm ngữ cảnh"
      ],
      "outOfScope": [
        "Tuning garbage collector, phân tích JIT và chẩn đoán production khi chưa có quyền/access policy."
      ],
      "outcomes": [
        {
          "id": "java-jvm-diagnostics.outcome.classify",
          "description": "Phân loại triệu chứng theo heap, native memory, thread hoặc CPU trước khi chọn công cụ và không mặc định mọi OOM đều do heap."
        },
        {
          "id": "java-jvm-diagnostics.outcome.jcmd",
          "description": "Dùng jcmd để thu thập histogram, heap dump hoặc thread dump phù hợp; ghi rõ dump có thể lớn và chứa dữ liệu nhạy cảm."
        }
      ],
      "coreIdeas": [
        {
          "id": "jjd.classify",
          "title": "Tên lỗi và process metrics xác định lớp điều tra tiếp theo",
          "explanation": "OutOfMemoryError có thể nói rõ Java heap, metaspace, direct buffer hoặc native allocation; thread saturation và CPU cao là triệu chứng khác. Ghi lại JDK version, PID, thời điểm, command line và thông báo đầy đủ trước khi thay cờ memory. Stack frame giữ local references trong thread; phần lớn object sống trong heap, nhưng JVM/process còn dùng native memory và các vùng triển khai khác.",
          "sourceIds": [
            "java.oracle.jdk25.diagnostic-tools",
            "java.oracle.jdk25.jcmd"
          ],
          "outcomeIds": [
            "java-jvm-diagnostics.outcome.classify"
          ]
        },
        {
          "id": "jjd.select-jcmd",
          "title": "Chụp đúng loại dữ liệu cho câu hỏi",
          "explanation": "Dùng `jcmd <pid> GC.class_histogram` để xem số lượng/kích thước lớp đang hiện diện; `GC.heap_dump` tạo snapshot lớn hơn để phân tích đường giữ object; thread dump giúp phát hiện blocked thread hoặc deadlock. Một heap dump không đo CPU và một thread dump không chứng minh memory leak. Thu thập theo quyền tối thiểu, bảo vệ file dump như dữ liệu ứng dụng và tránh chạy lặp gây thêm tải.",
          "sourceIds": [
            "java.oracle.jdk25.jcmd",
            "java.oracle.jdk25.diagnostic-tools"
          ],
          "outcomeIds": [
            "java-jvm-diagnostics.outcome.jcmd"
          ]
        }
      ],
      "sourceIds": [
        "java.oracle.jdk25.diagnostic-tools",
        "java.oracle.jdk25.jcmd"
      ],
      "learningReferences": [
        {
          "sourceId": "java.oracle.jdk25.diagnostic-tools",
          "supports": "Tên lỗi và process metrics xác định lớp điều tra tiếp theo; Chụp đúng loại dữ liệu cho câu hỏi",
          "coreIdeaIds": [
            "jjd.classify",
            "jjd.select-jcmd"
          ]
        },
        {
          "sourceId": "java.oracle.jdk25.jcmd",
          "supports": "Tên lỗi và process metrics xác định lớp điều tra tiếp theo; Chụp đúng loại dữ liệu cho câu hỏi",
          "coreIdeaIds": [
            "jjd.classify",
            "jjd.select-jcmd"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "JVM memory and diagnosis",
      "sourceIds": [
        "java.oracle.jdk25.diagnostic-tools",
        "java.oracle.jdk25.jcmd"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "javascript-fundamentals",
    "title": "JavaScript cơ bản",
    "summary": "Sử dụng giá trị, hàm, đối tượng, module và kết quả bất đồng bộ của JavaScript có xét đến hành vi lúc chạy.",
    "content": {
      "scope": "Các quy tắc ngôn ngữ thường gặp trong chương trình JavaScript hiện đại, gồm ngữ nghĩa giá trị, phạm vi từ vựng, truy cập đối tượng, module và Promise. Kiểm tra tĩnh riêng của TypeScript nằm ngoài phạm vi.",
      "inScope": [
        "Sử dụng giá trị, hàm, đối tượng, module và kết quả bất đồng bộ của JavaScript có xét đến hành vi lúc chạy.",
        "Các quy tắc ngôn ngữ thường gặp trong chương trình JavaScript hiện đại, gồm ngữ nghĩa giá trị, phạm vi từ vựng, truy cập đối tượng, module và Promise. Kiểm tra tĩnh riêng của TypeScript nằm ngoài phạm vi."
      ],
      "outOfScope": [
        "Ôn thi chứng chỉ riêng của nhà cung cấp và tra cứu API toàn diện."
      ],
      "outcomes": [
        {
          "id": "javascript-fundamentals.outcome.1",
          "description": "Kiểm tra dữ liệu tại ranh giới đầu vào thay vì trông cậy vào ép kiểu."
        },
        {
          "id": "javascript-fundamentals.outcome.2",
          "description": "Ưu tiên trạng thái tường minh khi vòng đời hoặc phạm vi chia sẻ chưa rõ ràng."
        },
        {
          "id": "javascript-fundamentals.outcome.3",
          "description": "Dùng hủy tác vụ hoặc timeout khi thao tác cần có thời hạn rõ ràng."
        }
      ],
      "coreIdeas": [
        {
          "id": "javascript-fundamentals.values",
          "title": "Giá trị, ép kiểu và phép so sánh",
          "explanation": "JavaScript có giá trị nguyên thủy và đối tượng. So sánh nghiêm ngặt tránh được nhiều bất ngờ do chuyển kiểu ngầm, còn truthy/falsy là một quy tắc riêng của ngôn ngữ. Hãy phân biệt null, undefined, false, số 0 và chuỗi rỗng khi chúng biểu thị các trạng thái khác nhau trong ứng dụng.",
          "sourceIds": [
            "src.js-guide"
          ],
          "outcomeIds": [
            "javascript-fundamentals.outcome.1"
          ]
        },
        {
          "id": "javascript-fundamentals.scope",
          "title": "Phạm vi từ vựng và closure",
          "explanation": "Tên biến được phân giải theo môi trường từ vựng nơi hàm được tạo. Closure giữ quyền truy cập các biến đó ngay cả khi hàm bên ngoài đã kết thúc. Cơ chế này hữu ích cho callback và đóng gói, nhưng trạng thái có thể thay đổi được giữ lại khiến kết quả phụ thuộc vào thứ tự gọi.",
          "sourceIds": [
            "src.js-guide"
          ],
          "outcomeIds": [
            "javascript-fundamentals.outcome.2"
          ]
        },
        {
          "id": "javascript-fundamentals.async",
          "title": "Promise và luồng xử lý bất đồng bộ",
          "explanation": "Promise biểu diễn một kết quả có thể có sau hoặc thất bại. Khi await một Promise, chỉ hàm async hiện tại tạm dừng; toàn bộ runtime JavaScript vẫn tiếp tục hoạt động. Cần xử lý lỗi tại ranh giới phù hợp và chủ động kết hợp các thao tác độc lập thay vì vô tình chạy tuần tự.",
          "sourceIds": [
            "src.js-guide"
          ],
          "outcomeIds": [
            "javascript-fundamentals.outcome.3"
          ]
        }
      ],
      "sourceIds": [
        "src.js-guide"
      ],
      "granularityRationale": "Đây là năng lực có thể tái sử dụng, gồm các quyết định và dạng lỗi liên quan; lệnh, API và ví dụ riêng lẻ được giữ làm nội dung giảng dạy.",
      "reviewQuestionRationale": "Câu hỏi yêu cầu người học vận dụng cách lập luận và bằng chứng thay vì chỉ nhớ thuật ngữ rời rạc.",
      "learningReferences": [
        {
          "sourceId": "src.js-guide",
          "supports": "Giá trị, ép kiểu và phép so sánh; Phạm vi từ vựng và closure; Promise và luồng xử lý bất đồng bộ",
          "coreIdeaIds": [
            "javascript-fundamentals.values",
            "javascript-fundamentals.scope",
            "javascript-fundamentals.async"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "JavaScript cơ bản",
      "sourceIds": [
        "src.js-guide"
      ],
      "accessedAt": "2026-10-10",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "kafka-consumer-groups-delivery",
    "title": "Kafka: Consumer Groups, Rebalancing & Delivery Semantics",
    "summary": "Làm chủ cơ chế tiêu thụ thông điệp phân tán với Consumer Groups, Rebalancing Protocol và đảm bảo tính ngữ nghĩa At-Least-Once / Exactly-Once.",
    "content": {
      "scope": "Consumer Group rebalance, Offset management (manual commit), Xử lý lỗi Consumer, Dead Letter Topics và Idempotent Producer.",
      "inScope": [
        "Hiểu rõ cơ chế phân bổ Partition giữa các Consumer trong cùng Group",
        "Quản lý commit offset thủ công để đảm bảo không bị mất dữ liệu khi ứng dụng gặp sự cố",
        "Thiết kế cơ chế xử lý lỗi với Dead Letter Topic và retry backoff tránh chặn luồng tiêu thụ"
      ],
      "outOfScope": [
        "Cài đặt thuật toán Raft consensus nội bộ của KRaft"
      ],
      "outcomes": [
        {
          "id": "kafka-consumer-groups-delivery.out.1",
          "description": "Mở rộng quy mô đọc dữ liệu song song an toàn và hiệu quả với Kafka Consumer Groups."
        },
        {
          "id": "kafka-consumer-groups-delivery.out.2",
          "description": "Thiết kế hệ thống xử lý sự kiện có khả năng chịu lỗi cao và cam kết ngữ nghĩa phân phát dữ liệu chính xác."
        }
      ],
      "coreIdeas": [
        {
          "id": "kafka-consumer-groups-delivery.idea.groups",
          "title": "Cơ chế mở rộng với Consumer Groups",
          "explanation": "Mỗi partition trong topic chỉ được đọc bởi một consumer duy nhất trong nhóm tại một thời điểm, giúp việc mở rộng xử lý song song đạt hiệu quả tối đa.",
          "sourceIds": [
            "src.official.kafka"
          ],
          "outcomeIds": [
            "kafka-consumer-groups-delivery.out.1"
          ]
        },
        {
          "id": "kafka-consumer-groups-delivery.idea.offset",
          "title": "Quản lý Offset và Độ tin cậy",
          "explanation": "Chỉ commit offset sau khi xử lý thành công nghiệp vụ đảm bảo ngữ nghĩa At-least-once, kết hợp xử lý idempotent ở phía nhận để đạt Exactly-once.",
          "sourceIds": [
            "src.official.kafka"
          ],
          "outcomeIds": [
            "kafka-consumer-groups-delivery.out.2"
          ]
        }
      ],
      "sourceIds": [
        "src.official.kafka"
      ],
      "examples": [
        {
          "title": "Đọc thông điệp Kafka và Commit Offset thủ công sau khi xử lý DB",
          "explanation": "Ngăn chặn mất mát dữ liệu nếu consumer bị crash giữa quá trình xử lý nghiệp vụ.",
          "code": "while (true) {\n    ConsumerRecords<String, OrderEvent> records = consumer.poll(Duration.ofMillis(100));\n    for (ConsumerRecord<String, OrderEvent> record : records) {\n        processOrder(record.value()); // Thực thi transaction nghiệp vụ\n    }\n    consumer.commitSync(); // Chỉ commit offset khi toàn bộ batch đã lưu thành công\n}",
          "language": "java",
          "expectedResult": "Nếu quá trình processOrder gặp exception hoặc node sập, offset chưa được commit và node khác trong group sẽ đọc lại message mà không bị mất dữ liệu."
        }
      ],
      "reviewQuestions": [
        {
          "id": "kafka-consumer-groups-delivery.q1",
          "prompt": "Nếu một Consumer Group có 5 Consumers đăng ký một Topic có 3 Partitions, điều gì sẽ xảy ra trong phân bổ xử lý?",
          "options": [
            "Cả 5 Consumer sẽ cùng đọc đồng thời 3 partition, gây trùng lặp dữ liệu xử lý",
            "3 Consumer sẽ được gán đọc 3 Partition, trong khi 2 Consumer còn lại sẽ ở trạng thái nhàn rỗi (idle/standby)",
            "Hệ thống Kafka sẽ tự động tạo thêm 2 partition mới để cân bằng tải cho đủ 5 Consumer",
            "Kafka Broker sẽ từ chối kết nối của 2 Consumer cuối cùng với mã lỗi PartitionExhaustedException"
          ],
          "correctOption": 1,
          "answer": "3 Consumer sẽ được gán đọc 3 Partition, trong khi 2 Consumer còn lại sẽ ở trạng thái nhàn rỗi (idle/standby).",
          "explanation": "Quy tắc cơ bản của Kafka Consumer Group là tại một thời điểm, mỗi partition chỉ được gán cho duy nhất 1 consumer trong group. Do đó số consumer hoạt động tối đa bằng số partition; số consumer vượt quá sẽ ở trạng thái idle, sẵn sàng tiếp quản khi có consumer khác gặp sự cố.",
          "coreIdeaIds": [
            "kafka-consumer-groups-delivery.idea.groups"
          ]
        }
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.kafka",
          "supports": "Cơ chế mở rộng với Consumer Groups; Quản lý Offset và Độ tin cậy",
          "coreIdeaIds": [
            "kafka-consumer-groups-delivery.idea.groups",
            "kafka-consumer-groups-delivery.idea.offset"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kafka: Consumer Groups, Rebalancing & Delivery Semantics",
      "sourceIds": [
        "src.official.kafka"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "kafka-event-streaming",
    "title": "Kiến trúc Xử lý Dòng sự kiện phân tán với Apache Kafka",
    "summary": "Làm chủ nền tảng Event Streaming phân tán: Topics, Partitions, Brokers, Producer acks, Consumer Groups và cơ chế tái cân bằng.",
    "content": {
      "scope": "Apache Kafka, Topics, Partitions, Segment logs, Producers (acks=all), Consumer Groups, Offsets commit, Rebalance.",
      "inScope": [
        "Cấu trúc lưu trữ tuần tự append-only log của Kafka Partition",
        "Chiến lược phân vùng dữ liệu bằng Partition Key để bảo toàn thứ tự sự kiện",
        "Cơ chế nhóm người tiêu thụ (Consumer Group) tự động mở rộng xử lý song song",
        "Cam kết Offset và ngữ nghĩa gửi nhận (At-least-once, Exactly-once)"
      ],
      "outOfScope": [
        "Vận hành cụm Kafka KRaft tầng điều phối phần cứng hạ tầng."
      ],
      "outcomes": [
        {
          "id": "kafka.outcome.partitions",
          "description": "Thiết kế Partition Key phù hợp (ví dụ theo UserID) để đảm bảo toàn bộ sự kiện của một người dùng luôn được xử lý đúng thứ tự."
        },
        {
          "id": "kafka.outcome.consumer-group",
          "description": "Tổ chức Consumer Group để phân chia tải xử lý dữ liệu tự động giữa nhiều máy chủ mà không bị trùng lặp thông điệp."
        }
      ],
      "coreIdeas": [
        {
          "id": "kafka.partition-ordering",
          "title": "Kafka chỉ đảm bảo thứ tự thông điệp tuyệt đối trong phạm vi một Partition duy nhất",
          "explanation": "Nếu bạn cần xử lý các sự kiện đơn hàng theo đúng trình tự thời gian, tất cả sự kiện của cùng một OrderID bắt buộc phải được gửi vào cùng một Partition thông qua việc băm khóa (Key hashing).",
          "sourceIds": [
            "src.official.kafka"
          ],
          "outcomeIds": [
            "kafka.outcome.partitions"
          ]
        },
        {
          "id": "kafka.consumer-pull-model",
          "title": "Kafka sử dụng mô hình kéo (Pull model) cho phép Consumer tự kiểm soát tốc độ xử lý",
          "explanation": "Thay vì broker đẩy dữ liệu làm ngập lụt bộ nhớ của ứng dụng, Consumer tự kéo dữ liệu khi nó sẵn sàng và tự quản lý vị trí đọc thông qua offset, giúp hệ thống chịu tải đột biến cực kỳ bền bỉ.",
          "sourceIds": [
            "src.official.kafka"
          ],
          "outcomeIds": [
            "kafka.outcome.consumer-group"
          ]
        }
      ],
      "sourceIds": [
        "src.official.kafka"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.kafka",
          "supports": "Kafka chỉ đảm bảo thứ tự thông điệp tuyệt đối trong phạm vi một Partition duy nhất; Kafka sử dụng mô hình kéo (Pull model) cho phép Consumer tự kiểm soát tốc độ xử lý",
          "coreIdeaIds": [
            "kafka.partition-ordering",
            "kafka.consumer-pull-model"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiến trúc Xử lý Dòng sự kiện phân tán với Apache Kafka",
      "sourceIds": [
        "src.official.kafka"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "kubernetes-fundamentals",
    "title": "Nền tảng Kubernetes",
    "summary": "Hiểu desired state, workload, service, cấu hình, health check, scheduling và ranh giới vận hành cho ứng dụng container.",
    "content": {
      "scope": "Nền tảng cho người vận hành ứng dụng Kubernetes ở mức nhập môn; tập trung vào object và control loop thay vì liệt kê mọi resource hoặc quản trị cluster.",
      "inScope": [
        "API object và desired state khai báo",
        "Pod, Deployment, Service, cấu hình và probe",
        "Reconciliation, request/limit tài nguyên và tín hiệu xử lý sự cố"
      ],
      "outOfScope": [
        "Cài cluster và nội bộ control plane",
        "Mọi loại API và trường manifest",
        "Service mesh hoặc networking nâng cao"
      ],
      "outcomes": [
        {
          "id": "kubernetes-fundamentals.outcome.1",
          "description": "Giải thích desired state và reconciliation"
        },
        {
          "id": "kubernetes-fundamentals.outcome.2",
          "description": "Phân biệt vai trò Pod, Deployment và Service"
        },
        {
          "id": "kubernetes-fundamentals.outcome.3",
          "description": "Cấu hình health/resource cơ bản cho workload"
        },
        {
          "id": "kubernetes-fundamentals.outcome.4",
          "description": "Chẩn đoán triệu chứng scheduling/readiness thường gặp"
        }
      ],
      "coreIdeas": [
        {
          "id": "k8s.state",
          "title": "Desired state và reconciliation",
          "explanation": "Người dùng khai báo trạng thái mong muốn; controller liên tục quan sát trạng thái thực và thực hiện thay đổi để thu hẹp sai khác. Đây là vòng lặp điều khiển, không phải lệnh chạy một lần rồi kết thúc.",
          "sourceIds": [
            "src.k8s"
          ],
          "outcomeIds": [
            "kubernetes-fundamentals.outcome.1"
          ]
        },
        {
          "id": "k8s.workload",
          "title": "Pod và workload controller",
          "explanation": "Pod là đơn vị triển khai nhỏ nhất trong Kubernetes, chứa một hay nhiều container cùng mạng và volume. Deployment quản lý rollout và số replica cho workload không trạng thái; Pod có thể bị thay thế nên không nên dựa vào identity lâu dài của nó.",
          "sourceIds": [
            "src.k8s"
          ],
          "outcomeIds": [
            "kubernetes-fundamentals.outcome.2"
          ]
        },
        {
          "id": "k8s.service",
          "title": "Service và discovery ổn định",
          "explanation": "Pod có thể đổi địa chỉ khi được tạo lại. Service cung cấp endpoint ổn định cùng bộ chọn label để định tuyến tới Pod phù hợp. Nếu selector không khớp label hoặc Pod chưa sẵn sàng thì Service có thể không có endpoint.",
          "sourceIds": [
            "src.learn.k8s-services"
          ],
          "outcomeIds": [
            "kubernetes-fundamentals.outcome.3"
          ]
        },
        {
          "id": "k8s.health",
          "title": "Probe sức khỏe và readiness",
          "explanation": "Readiness quyết định Pod có nhận traffic hay chưa; liveness giúp phát hiện process không thể tự hồi phục để runtime khởi động lại. Startup probe có thể trì hoãn kiểm tra khác cho ứng dụng khởi động chậm. Probe quá gắt có thể gây restart lặp.",
          "sourceIds": [
            "src.learn.k8s-probes"
          ],
          "outcomeIds": [
            "kubernetes-fundamentals.outcome.4"
          ]
        },
        {
          "id": "k8s.resources",
          "title": "Tài nguyên và cấu hình",
          "explanation": "Request giúp scheduler chọn node phù hợp; limit đặt giới hạn tài nguyên cho container. Thiếu request có thể làm scheduling khó dự đoán; memory vượt limit có thể dẫn đến OOM kill. ConfigMap và Secret tách cấu hình khỏi image, nhưng secret vẫn cần quyền truy cập hạn chế.",
          "sourceIds": [
            "src.learn.k8s-resources"
          ],
          "outcomeIds": [
            "kubernetes-fundamentals.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "src.k8s",
        "src.learn.k8s-services",
        "src.learn.k8s-probes",
        "src.learn.k8s-resources"
      ],
      "granularityRationale": "Desired state, workload, service, probe và tài nguyên tạo nền tảng vận hành nhất quán. Cấp phát cluster và từng trường API riêng không phù hợp để thành micro-Unit.",
      "reviewQuestionRationale": "Câu hỏi nhấn vào reconciliation và chẩn đoán thường gặp thay vì học thuộc manifest.",
      "learningReferences": [
        {
          "sourceId": "src.k8s",
          "supports": "Desired state và reconciliation; Pod và workload controller",
          "coreIdeaIds": [
            "k8s.state",
            "k8s.workload"
          ]
        },
        {
          "sourceId": "src.learn.k8s-services",
          "supports": "Service và discovery ổn định",
          "coreIdeaIds": [
            "k8s.service"
          ]
        },
        {
          "sourceId": "src.learn.k8s-probes",
          "supports": "Probe sức khỏe và readiness",
          "coreIdeaIds": [
            "k8s.health"
          ]
        },
        {
          "sourceId": "src.learn.k8s-resources",
          "supports": "Tài nguyên và cấu hình",
          "coreIdeaIds": [
            "k8s.resources"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng Kubernetes",
      "sourceIds": [
        "src.k8s",
        "src.learn.k8s-services",
        "src.learn.k8s-probes",
        "src.learn.k8s-resources"
      ],
      "accessedAt": "2026-10-09",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "kubernetes-networking-ingress",
    "title": "Mạng lưới Kubernetes: Services, Ingress Controllers và CNI",
    "summary": "Làm chủ cơ chế định tuyến lưu lượng trong cụm Kubernetes: ClusterIP, NodePort, LoadBalancer, Ingress và mạng lưới Pod-to-Pod.",
    "content": {
      "scope": "Kubernetes Networking, ClusterIP, NodePort, LoadBalancer, Ingress rules, Ingress Controller (Nginx), CoreDNS.",
      "inScope": [
        "Phân biệt các loại Service trong Kubernetes",
        "Định tuyến lưu lượng bên ngoài vào cụm qua Ingress Controller",
        "Cấu hình chuyển tiếp đường dẫn (path-based routing) và SSL termination tại Ingress",
        "Cơ chế phân giải tên miền dịch vụ nội bộ qua CoreDNS"
      ],
      "outOfScope": [
        "Thiết kế eBPF network plugin tùy biến từ đầu."
      ],
      "outcomes": [
        {
          "id": "k8s-net.outcome.ingress",
          "description": "Cấu hình Ingress resource để phân phối tải đến nhiều dịch vụ backend dựa trên tên miền và đường dẫn URI."
        },
        {
          "id": "k8s-net.outcome.services",
          "description": "Sử dụng Service ClusterIP làm điểm truy cập ổn định chịu tải cho tập hợp các Pods có IP thay đổi liên tục."
        }
      ],
      "coreIdeas": [
        {
          "id": "k8s.service-abstraction",
          "title": "Service cung cấp một địa chỉ IP ảo (Virtual IP) và DNS cố định cho nhóm Pods",
          "explanation": "Các Pod có thể bị hủy và tạo mới liên tục với IP thay đổi, nhưng Service sử dụng selector nhãn (labels) để tự động cập nhật danh sách Endpoints, duy trì kết nối thông suốt.",
          "sourceIds": [
            "src.official.kubernetes"
          ],
          "outcomeIds": [
            "k8s-net.outcome.ingress"
          ]
        },
        {
          "id": "k8s.ingress-gateway",
          "title": "Ingress là tầng định tuyến thông minh (Layer 7) hoạt động như một reverse proxy cổng vào",
          "explanation": "Thay vì phải cấp phát một Load Balancer đám mây đắt đỏ cho từng dịch vụ riêng lẻ, Ingress gom toàn bộ lưu lượng qua một điểm vào duy nhất và điều hướng thông minh.",
          "sourceIds": [
            "src.official.kubernetes"
          ],
          "outcomeIds": [
            "k8s-net.outcome.services"
          ]
        }
      ],
      "sourceIds": [
        "src.official.kubernetes"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.kubernetes",
          "supports": "Service cung cấp một địa chỉ IP ảo (Virtual IP) và DNS cố định cho nhóm Pods; Ingress là tầng định tuyến thông minh (Layer 7) hoạt động như một reverse proxy cổng vào",
          "coreIdeaIds": [
            "k8s.service-abstraction",
            "k8s.ingress-gateway"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Mạng lưới Kubernetes: Services, Ingress Controllers và CNI",
      "sourceIds": [
        "src.official.kubernetes"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "linux-fundamentals",
    "title": "Nền tảng Linux",
    "summary": "Kiểm tra tiến trình, quyền tệp và cấu hình mạng trên máy Linux.",
    "content": {
      "scope": "Vòng đời và cách kiểm tra tiến trình, quyền tệp cùng hành vi phân giải tên và mạng cơ bản trên Linux. Viết shell script, quản trị bản phân phối, thiết kế chính sách ACL và lập trình kernel nằm ngoài phạm vi.",
      "inScope": [
        "Kiểm tra tiến trình, quyền tệp và cấu hình mạng trên máy Linux.",
        "Vòng đời và cách kiểm tra tiến trình, quyền tệp cùng hành vi phân giải tên và mạng cơ bản trên Linux. Viết shell script, quản trị bản phân phối, thiết kế chính sách ACL và lập trình kernel nằm ngoài phạm vi."
      ],
      "outOfScope": [
        "Ôn thi chứng chỉ riêng của nhà cung cấp và tra cứu API toàn diện."
      ],
      "outcomes": [
        {
          "id": "linux-fundamentals.outcome.1",
          "description": "Ưu tiên dừng êm thấm và kiểm tra log khi tiến trình thoát bất ngờ."
        },
        {
          "id": "linux-fundamentals.outcome.2",
          "description": "Chỉ cấp quyền tối thiểu cần thiết và xác minh tài khoản mà tiến trình thực sự sử dụng."
        },
        {
          "id": "linux-fundamentals.outcome.3",
          "description": "Kiểm tra cấu hình và kết nối mà không làm lộ dữ liệu bộ phân giải riêng tư."
        }
      ],
      "coreIdeas": [
        {
          "id": "linux-fundamentals.process",
          "title": "Tiến trình và signal",
          "explanation": "Một tiến trình có định danh, thông tin xác thực, tài nguyên đang mở và trạng thái thực thi. Signal yêu cầu hoặc thông báo thay đổi trạng thái; tiến trình không phải lúc nào cũng kết thúc ngay hay một cách êm thấm. Hãy kiểm tra tiến trình sở hữu và vòng đời của nó trước khi dừng, nhất là khi bộ giám sát có thể khởi chạy lại.",
          "sourceIds": [
            "src.linux-ps",
            "src.linux-signal"
          ],
          "outcomeIds": [
            "linux-fundamentals.outcome.1"
          ]
        },
        {
          "id": "linux-fundamentals.permissions",
          "title": "Chủ sở hữu và quyền truy cập",
          "explanation": "Quyền Unix biểu thị khả năng đọc, ghi và thực thi của chủ sở hữu, nhóm và những người khác. Quyền hiệu lực còn phụ thuộc khả năng đi qua thư mục, ACL, capability và danh tính tiến trình. Thay đổi quyền đệ quy quá rộng có thể làm lộ dữ liệu hoặc phá hỏng khả năng thực thi.",
          "sourceIds": [
            "src.linux-chmod",
            "src.linux-ps"
          ],
          "outcomeIds": [
            "linux-fundamentals.outcome.2"
          ]
        },
        {
          "id": "linux-fundamentals.network",
          "title": "Mạng máy chủ và phân giải tên",
          "explanation": "Máy chủ phân giải tên và định tuyến gói tin qua các giao diện cùng cấu hình bộ phân giải. Tra cứu tên có thể thất bại trước khi ứng dụng kết nối đến đích; tra cứu thành công cũng chưa chứng minh cổng hay dịch vụ có thể truy cập. Hãy chẩn đoán từng lớp riêng biệt.",
          "sourceIds": [
            "src.linux-ip",
            "src.linux-resolv"
          ],
          "outcomeIds": [
            "linux-fundamentals.outcome.3"
          ]
        }
      ],
      "sourceIds": [
        "src.linux-ps",
        "src.linux-signal",
        "src.linux-chmod",
        "src.linux-ip",
        "src.linux-resolv"
      ],
      "granularityRationale": "Đây là năng lực có thể tái sử dụng, gồm các quyết định và dạng lỗi liên quan; lệnh, API và ví dụ riêng lẻ được giữ làm nội dung giảng dạy.",
      "reviewQuestionRationale": "Câu hỏi yêu cầu người học vận dụng cách lập luận và bằng chứng thay vì chỉ nhớ thuật ngữ rời rạc.",
      "learningReferences": [
        {
          "sourceId": "src.linux-ps",
          "supports": "Tiến trình và signal; Chủ sở hữu và quyền truy cập",
          "coreIdeaIds": [
            "linux-fundamentals.process",
            "linux-fundamentals.permissions"
          ]
        },
        {
          "sourceId": "src.linux-signal",
          "supports": "Tiến trình và signal",
          "coreIdeaIds": [
            "linux-fundamentals.process"
          ]
        },
        {
          "sourceId": "src.linux-chmod",
          "supports": "Chủ sở hữu và quyền truy cập",
          "coreIdeaIds": [
            "linux-fundamentals.permissions"
          ]
        },
        {
          "sourceId": "src.linux-ip",
          "supports": "Mạng máy chủ và phân giải tên",
          "coreIdeaIds": [
            "linux-fundamentals.network"
          ]
        },
        {
          "sourceId": "src.linux-resolv",
          "supports": "Mạng máy chủ và phân giải tên",
          "coreIdeaIds": [
            "linux-fundamentals.network"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng Linux",
      "sourceIds": [
        "src.linux-ps",
        "src.linux-signal",
        "src.linux-chmod",
        "src.linux-ip",
        "src.linux-resolv"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "linux-system-administration",
    "title": "Quản trị Hệ thống Linux: Tiến trình, Systemd, Tường lửa và Quản lý Người dùng",
    "summary": "Quản trị máy chủ Linux vận hành sản xuất: quản lý dịch vụ với systemd, giám sát tiến trình và tài nguyên, cấu hình quyền hạn và bảo mật tường lửa.",
    "content": {
      "scope": "Linux system administration, systemd (systemctl, journalctl), Process management (ps, top, htop, kill, nice), File permissions (chmod, chown, umask), UFW/iptables, SSH hardening.",
      "inScope": [
        "Tạo và quản lý dịch vụ chạy nền với Systemd service unit files",
        "Xem log hệ thống tập trung với journalctl",
        "Giám sát và phân tích tiến trình nghẽn CPU/RAM",
        "Thiết lập quyền tệp tin an toàn và cấu hình tường lửa chỉ mở đúng các cổng cần thiết"
      ],
      "outOfScope": [
        "Biên dịch lại Linux Kernel từ mã nguồn C."
      ],
      "outcomes": [
        {
          "id": "linux-admin.outcome.systemd",
          "description": "Viết tệp cấu hình systemd service để ứng dụng tự động khởi động cùng hệ điều hành và tự hồi phục khi bị crash."
        },
        {
          "id": "linux-admin.outcome.troubleshoot",
          "description": "Chạy service bằng tài khoản riêng và kiểm tra quyền tối thiểu; đọc log trước khi quyết định restart."
        }
      ],
      "coreIdeas": [
        {
          "id": "linux.systemd-supervision",
          "title": "Systemd là hệ thống khởi tạo và giám sát tiến trình chuẩn mực trên Linux hiện đại",
          "explanation": "Restart=on-failure đặt chính sách khởi động lại khi lỗi; RestartSec=5 đặt thời gian chờ năm giây trước lần restart. Start-limit có thể ngăn vòng restart liên tục. Chính sách restart không tự enable service lúc boot; dùng systemctl enable riêng và kiểm tra status/journalctl trước khi thay đổi cấu hình.",
          "sourceIds": [
            "linux.ubuntu.systemd-service"
          ],
          "outcomeIds": [
            "linux-admin.outcome.systemd"
          ]
        },
        {
          "id": "linux.least-privilege-permissions",
          "title": "Mỗi ứng dụng mạng cần chạy dưới một người dùng chuyên biệt không có quyền root",
          "explanation": "Không bao giờ chạy trực tiếp ứng dụng Node.js, Java hay Python dưới quyền root. Cấp phát một tài khoản hệ thống (system user) không có quyền đăng nhập shell để cô lập rủi ro nếu ứng dụng bị chiếm quyền.",
          "sourceIds": [
            "src.official.linux-man"
          ],
          "outcomeIds": [
            "linux-admin.outcome.troubleshoot"
          ]
        }
      ],
      "sourceIds": [
        "linux.ubuntu.systemd-service",
        "src.official.linux-man"
      ],
      "learningReferences": [
        {
          "sourceId": "linux.ubuntu.systemd-service",
          "supports": "Systemd là hệ thống khởi tạo và giám sát tiến trình chuẩn mực trên Linux hiện đại",
          "coreIdeaIds": [
            "linux.systemd-supervision"
          ]
        },
        {
          "sourceId": "src.official.linux-man",
          "supports": "Mỗi ứng dụng mạng cần chạy dưới một người dùng chuyên biệt không có quyền root",
          "coreIdeaIds": [
            "linux.least-privilege-permissions"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Quản trị Hệ thống Linux: Tiến trình, Systemd, Tường lửa và Quản lý Người dùng",
      "sourceIds": [
        "linux.ubuntu.systemd-service",
        "src.official.linux-man"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "llm-applications",
    "title": "Ứng dụng LLM",
    "summary": "Xây ứng dụng ngôn ngữ hữu ích qua xác định tác vụ, xử lý context/dữ liệu, output cấu trúc, ranh giới công cụ, đánh giá, an toàn và kiểm soát chi phí/độ trễ.",
    "content": {
      "scope": "Nền tảng mức ứng dụng để dùng language model huấn luyện sẵn qua API hoặc runtime cục bộ. Tập trung hành vi hệ thống và đánh giá, không huấn luyện model hay gắn với một SDK.",
      "inScope": [
        "Đặc tả tác vụ, tạo context và câu trả lời có căn cứ từ retrieval",
        "Output có cấu trúc và ranh giới gọi tool",
        "Đánh giá, prompt injection, quyền riêng tư, độ trễ và chi phí"
      ],
      "outOfScope": [
        "Huấn luyện từ đầu các mô hình nền tảng",
        "SDK của nhà cung cấp hoặc khung tác tử cụ thể",
        "Nghiên cứu model mới và danh mục kỹ thuật prompt"
      ],
      "outcomes": [
        {
          "id": "llm-applications.outcome.1",
          "description": "Xác định tác vụ có giới hạn và hợp đồng đầu ra"
        },
        {
          "id": "llm-applications.outcome.2",
          "description": "Phân biệt bằng chứng được truy xuất với nội dung model tạo"
        },
        {
          "id": "llm-applications.outcome.3",
          "description": "Validate structured output và tham số tool"
        },
        {
          "id": "llm-applications.outcome.4",
          "description": "Đánh giá chất lượng, an toàn, độ trễ và chi phí bằng test case"
        }
      ],
      "coreIdeas": [
        {
          "id": "llm.task",
          "title": "Xác định tác vụ và bất định của model",
          "explanation": "Model sinh nội dung có thể hữu ích nhưng vẫn sai hoặc thiếu căn cứ. Hãy giới hạn tác vụ, xác định đầu vào/đầu ra và điều kiện từ chối hoặc chuyển người xử lý. Văn phong trôi chảy không phải bằng chứng đúng.",
          "sourceIds": [
            "src.openai",
            "src.learn.llm-evals"
          ],
          "outcomeIds": [
            "llm-applications.outcome.1"
          ]
        },
        {
          "id": "llm.context",
          "title": "Context và thông tin có căn cứ",
          "explanation": "Context có thể gồm hướng dẫn, dữ liệu truy xuất và nội dung hội thoại; nguồn, độ mới và quyền truy cập đều quan trọng. Retrieval bổ sung dữ liệu nhưng không bảo đảm model dùng đúng nguồn. Cần liên kết claim quan trọng với bằng chứng và xử lý khi thiếu.",
          "sourceIds": [
            "src.learn.llm-rag-eval"
          ],
          "outcomeIds": [
            "llm-applications.outcome.2"
          ]
        },
        {
          "id": "llm.outputs",
          "title": "Output có cấu trúc và ranh giới tool",
          "explanation": "Schema có thể giúp parser nhận output ổn định hơn nhưng không bảo đảm ý nghĩa đúng. Validate giá trị và kiểm tra quyền trước khi thực hiện tool call. Model không được tự vượt qua authorization hoặc ranh giới giao dịch của ứng dụng.",
          "sourceIds": [
            "src.learn.llm-output",
            "src.learn.llm-tools"
          ],
          "outcomeIds": [
            "llm-applications.outcome.3"
          ]
        },
        {
          "id": "llm.evaluation",
          "title": "Đánh giá và ca hồi quy",
          "explanation": "Evaluation set nên đại diện cho tác vụ, dữ liệu và dạng lỗi quan trọng; mỗi tiêu chí như correctness, groundedness và relevance cần đo riêng. Test hồi quy giúp so sánh thay đổi prompt/model, nhưng tự nó không chứng minh người dùng thấy hữu ích.",
          "sourceIds": [
            "src.learn.llm-evals",
            "src.learn.llm-rag-eval"
          ],
          "outcomeIds": [
            "llm-applications.outcome.4"
          ]
        },
        {
          "id": "llm.risk",
          "title": "An toàn, quyền riêng tư và vận hành",
          "explanation": "Prompt injection có thể xuất hiện trong input hoặc tài liệu truy xuất; nội dung đó phải được xem là dữ liệu không tin cậy. Giới hạn dữ liệu nhạy cảm, tool được phép, thời gian, token và chi phí. Theo dõi latency, lỗi provider và hành động có hậu quả.",
          "sourceIds": [
            "src.learn.llm-security",
            "src.openai"
          ],
          "outcomeIds": [
            "llm-applications.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "src.openai",
        "src.learn.llm-evals",
        "src.learn.llm-rag-eval",
        "src.learn.llm-output",
        "src.learn.llm-tools",
        "src.learn.llm-security"
      ],
      "granularityRationale": "Định nghĩa tác vụ, context, kiểm tra output, đánh giá và vận hành tạo gói ứng dụng thống nhất. Mẹo prompt, endpoint và tool riêng chỉ là nội dung bên trong.",
      "reviewQuestionRationale": "Câu hỏi nhấn vào trust boundary và đánh giá; tình huống tổng hợp không chứng minh usefulness hay độ đúng trong sử dụng thật.",
      "learningReferences": [
        {
          "sourceId": "src.openai",
          "supports": "Xác định tác vụ và bất định của model; An toàn, quyền riêng tư và vận hành",
          "coreIdeaIds": [
            "llm.task",
            "llm.risk"
          ]
        },
        {
          "sourceId": "src.learn.llm-evals",
          "supports": "Xác định tác vụ và bất định của model; Đánh giá và ca hồi quy",
          "coreIdeaIds": [
            "llm.task",
            "llm.evaluation"
          ]
        },
        {
          "sourceId": "src.learn.llm-rag-eval",
          "supports": "Context và thông tin có căn cứ; Đánh giá và ca hồi quy",
          "coreIdeaIds": [
            "llm.context",
            "llm.evaluation"
          ]
        },
        {
          "sourceId": "src.learn.llm-output",
          "supports": "Output có cấu trúc và ranh giới tool",
          "coreIdeaIds": [
            "llm.outputs"
          ]
        },
        {
          "sourceId": "src.learn.llm-tools",
          "supports": "Output có cấu trúc và ranh giới tool",
          "coreIdeaIds": [
            "llm.outputs"
          ]
        },
        {
          "sourceId": "src.learn.llm-security",
          "supports": "An toàn, quyền riêng tư và vận hành",
          "coreIdeaIds": [
            "llm.risk"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Ứng dụng LLM",
      "sourceIds": [
        "src.openai",
        "src.learn.llm-evals",
        "src.learn.llm-rag-eval",
        "src.learn.llm-output",
        "src.learn.llm-tools",
        "src.learn.llm-security"
      ],
      "accessedAt": "2026-10-09",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "load-balancing-caching",
    "title": "Cân bằng tải và Chiến lược Lưu bộ đệm nhiều tầng",
    "summary": "Phân phối lưu lượng thông minh với Load Balancers (Layer 4 vs Layer 7), mạng phân phối nội dung CDN và các chiến lược vô hiệu hóa bộ đệm (Cache Invalidation).",
    "content": {
      "scope": "Load Balancers (Round Robin, Least Connections, IP Hash), L4 vs L7 routing, CDN edge caching, Cache Invalidation, Cache Stampede / Thundering Herd.",
      "inScope": [
        "Phân biệt cân bằng tải tầng giao vận (L4 TCP) và tầng ứng dụng (L7 HTTP)",
        "Phân phối tài nguyên tĩnh toàn cầu qua CDN để giảm độ trễ địa lý",
        "Xử lý bài toán Cache Invalidation khi dữ liệu gốc thay đổi",
        "Ngăn ngừa sự cố sập hệ thống do Cache Stampede bằng Mutex lock hoặc Probabilistic early expiration"
      ],
      "outOfScope": [
        "Thiết lập định tuyến BGP Anycast phần cứng mạng viễn thông."
      ],
      "outcomes": [
        {
          "id": "lb-cache.outcome.cdn",
          "description": "Cấu hình HTTP Caching headers (Cache-Control, ETag) để tối đa hóa tỷ lệ phục vụ từ bộ đệm của CDN."
        },
        {
          "id": "lb-cache.outcome.stampede",
          "description": "Bảo vệ cơ sở dữ liệu không bị nghẽn khi một khóa cache phổ biến hết hạn bằng cơ chế khóa đệm (Locking cache miss)."
        }
      ],
      "coreIdeas": [
        {
          "id": "sys.cdn-edge-delivery",
          "title": "Đưa nội dung đến càng gần người dùng càng tốt giúp giảm thiểu độ trễ vật lý",
          "explanation": "Mạng phân phối nội dung (CDN) lưu trữ bản sao hình ảnh, CSS, JavaScript tại hàng trăm điểm hiện diện (PoP) trên khắp thế giới, phục vụ người dùng từ máy chủ gần nhất.",
          "sourceIds": [
            "src.official.martin-fowler-microservices"
          ],
          "outcomeIds": [
            "lb-cache.outcome.cdn"
          ]
        },
        {
          "id": "sys.cache-invalidation-hard",
          "title": "Vô hiệu hóa bộ nhớ đệm là một trong hai bài toán khó nhất của khoa học máy tính",
          "explanation": "Cân nhắc giữa việc để cache tự hết hạn theo thời gian (TTL) hoặc chủ động bắn sự kiện xóa cache khi có thao tác cập nhật (Event-driven invalidation) để dữ liệu không bị sai lệch quá lâu.",
          "sourceIds": [
            "src.official.martin-fowler-microservices"
          ],
          "outcomeIds": [
            "lb-cache.outcome.stampede"
          ]
        }
      ],
      "sourceIds": [
        "src.official.martin-fowler-microservices"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.martin-fowler-microservices",
          "supports": "Đưa nội dung đến càng gần người dùng càng tốt giúp giảm thiểu độ trễ vật lý; Vô hiệu hóa bộ nhớ đệm là một trong hai bài toán khó nhất của khoa học máy tính",
          "coreIdeaIds": [
            "sys.cdn-edge-delivery",
            "sys.cache-invalidation-hard"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Cân bằng tải và Chiến lược Lưu bộ đệm nhiều tầng",
      "sourceIds": [
        "src.official.martin-fowler-microservices"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  }
];
