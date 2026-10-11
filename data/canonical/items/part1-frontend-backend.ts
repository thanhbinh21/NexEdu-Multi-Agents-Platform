import type { RoadmapItem } from '../../../packages/types/src/roadmap.js';
export const CANDIDATE_ITEMS_PART1:RoadmapItem[]=[
  {
    "id": "angular-architecture-signals",
    "title": "Kiến trúc Angular hiện đại: Standalone Components và Signals",
    "summary": "Xây dựng ứng dụng Angular hiện đại không cần NgModules, sử dụng Standalone Components và hệ thống reactivity Signals.",
    "content": {
      "scope": "Angular v17+, Standalone Components, Signals (signal, computed, effect), Control flow mới (@if, @for).",
      "inScope": [
        "Khởi tạo Standalone component",
        "Tạo reactive state với signal() và computed()",
        "Cú pháp control flow tích hợp @if và @for",
        "Chuyển đổi từ RxJS behavior subject sang Signals"
      ],
      "outOfScope": [
        "NgModules cũ của Angular đời đầu."
      ],
      "outcomes": [
        {
          "id": "angular-signals.outcome.signals",
          "description": "Quản lý trạng thái component phản ứng tức thì không cần kích hoạt Zone.js bừa bãi."
        },
        {
          "id": "angular-signals.outcome.standalone",
          "description": "Tổ chức ứng dụng Angular tinh gọn bằng Standalone components và lazy-loaded routes."
        }
      ],
      "coreIdeas": [
        {
          "id": "angular.signals",
          "title": "Signals mang lại cơ chế theo dõi thay đổi hạt mịn (fine-grained reactivity)",
          "explanation": "Signal thông báo chính xác vị trí template cần cập nhật khi giá trị thay đổi, mở đường cho Angular hoạt động zoneless mà không cần quét toàn bộ cây component.",
          "sourceIds": [
            "src.official.angular"
          ],
          "outcomeIds": [
            "angular-signals.outcome.signals"
          ]
        },
        {
          "id": "angular.standalone-revolution",
          "title": "Standalone Components loại bỏ sự cồng kềnh của NgModule",
          "explanation": "Mỗi component tự khai báo trực tiếp các dependency mà nó cần trong mảng imports, giúp mã nguồn dễ hiểu, giảm thiểu bundle size và hỗ trợ tree-shaking tốt hơn.",
          "sourceIds": [
            "src.official.angular"
          ],
          "outcomeIds": [
            "angular-signals.outcome.standalone"
          ]
        }
      ],
      "sourceIds": [
        "src.official.angular"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.angular",
          "supports": "Signals mang lại cơ chế theo dõi thay đổi hạt mịn (fine-grained reactivity); Standalone Components loại bỏ sự cồng kềnh của NgModule",
          "coreIdeaIds": [
            "angular.signals",
            "angular.standalone-revolution"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiến trúc Angular hiện đại: Standalone Components và Signals",
      "sourceIds": [
        "src.official.angular"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "angular-rxjs-services",
    "title": "Angular RxJS, Dependency Injection & HTTP Services",
    "summary": "Xử lý luồng dữ liệu bất đồng bộ với RxJS Observables, xây dựng Injectable Services và Interceptors trong Angular.",
    "content": {
      "scope": "RxJS operators (map, switchMap, catchError), Observable patterns, Angular DI hierarchical injectors, HttpClient Interceptors.",
      "inScope": [
        "Giao tiếp API với HttpClient, xử lý chuyển đổi luồng dữ liệu bằng RxJS pipe và operators",
        "Xây dựng HttpInterceptor cho việc đính kèm JWT token và bắt lỗi tập trung",
        "Quản lý vòng đời dịch vụ qua Hierarchical Injectors (providedIn root vs component level)"
      ],
      "outOfScope": [
        "Viết custom reactive stream protocol từ đầu"
      ],
      "outcomes": [
        {
          "id": "angular-rxjs-services.out.1",
          "description": "Vận dụng thành thạo RxJS để xử lý các luồng sự kiện và dữ liệu bất đồng bộ phức tạp trong ứng dụng web."
        },
        {
          "id": "angular-rxjs-services.out.2",
          "description": "Tổ chức dịch vụ backend-client an toàn với kiến trúc DI và HttpInterceptors chuẩn mực."
        }
      ],
      "coreIdeas": [
        {
          "id": "angular-rxjs-services.idea.rxjs",
          "title": "Luồng dữ liệu phản ứng với RxJS",
          "explanation": "RxJS xem mọi sự kiện từ click, timer đến HTTP response như một dòng chảy dữ liệu có thể kết hợp, lọc và chuyển đổi linh hoạt.",
          "sourceIds": [
            "src.official.angular"
          ],
          "outcomeIds": [
            "angular-rxjs-services.out.1"
          ]
        },
        {
          "id": "angular-rxjs-services.idea.interceptors",
          "title": "Cơ chế đánh chặn HTTP Interceptors",
          "explanation": "Cho phép kiểm tra và biến đổi mọi request/response toàn cục, lý tưởng để thực hiện refresh token tự động và xử lý lỗi mạng.",
          "sourceIds": [
            "src.official.angular"
          ],
          "outcomeIds": [
            "angular-rxjs-services.out.2"
          ]
        }
      ],
      "sourceIds": [
        "src.official.angular"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.angular",
          "supports": "Luồng dữ liệu phản ứng với RxJS; Cơ chế đánh chặn HTTP Interceptors",
          "coreIdeaIds": [
            "angular-rxjs-services.idea.rxjs",
            "angular-rxjs-services.idea.interceptors"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Angular RxJS, Dependency Injection & HTTP Services",
      "sourceIds": [
        "src.official.angular"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "ansible-playbooks-tasks",
    "title": "Tự động hóa cấu hình máy chủ với Ansible Playbooks",
    "summary": "Cấu hình và cài đặt hàng loạt máy chủ từ xa mà không cần cài agent thông qua SSH, YAML Playbooks và tính năng Idempotency.",
    "content": {
      "scope": "Ansible, Agentless architecture, YAML Playbooks, Inventory (static/dynamic), Modules (apt, copy, systemd), Idempotency.",
      "inScope": [
        "Kết nối quản lý máy chủ qua giao thức SSH an toàn",
        "Định nghĩa danh sách máy chủ trong tệp Inventory",
        "Viết Playbook tự động cài đặt phần mềm và cấu hình firewall",
        "Hiểu tính chất Idempotency: chạy lại nhiều lần kết quả vẫn không đổi"
      ],
      "outOfScope": [
        "Cài đặt Ansible Automation Platform doanh nghiệp có tính phí."
      ],
      "outcomes": [
        {
          "id": "ansible.outcome.playbook",
          "description": "Viết Playbook tự động hóa việc triển khai máy chủ web Nginx từ trạng thái trắng tinh chỉ trong một bước."
        },
        {
          "id": "ansible.outcome.idempotent",
          "description": "Đảm bảo các tác vụ cấu hình mang tính Idempotent: chỉ thực hiện thay đổi khi trạng thái máy chủ chưa khớp với khai báo."
        }
      ],
      "coreIdeas": [
        {
          "id": "ansible.agentless",
          "title": "Ansible hoạt động theo mô hình không cần agent (Agentless) qua SSH chuẩn",
          "explanation": "Bạn không cần cài đặt bất kỳ tiến trình nền nào lên các máy chủ đích. Ansible chỉ cần Python và kết nối SSH để đẩy các module tạm thời lên thực thi rồi tự động dọn sạch.",
          "sourceIds": [
            "src.official.ansible"
          ],
          "outcomeIds": [
            "ansible.outcome.playbook"
          ]
        },
        {
          "id": "ansible.idempotency-principle",
          "title": "Idempotency đảm bảo việc chạy lại playbook không làm hỏng trạng thái đang hoạt động",
          "explanation": "Nếu gói phần mềm đã được cài hoặc tệp cấu hình đã trùng khớp, Ansible sẽ báo trạng thái \"OK\" (xanh lá cây) và bỏ qua, chỉ báo \"CHANGED\" (màu vàng) khi thực sự có sửa đổi.",
          "sourceIds": [
            "src.official.ansible"
          ],
          "outcomeIds": [
            "ansible.outcome.idempotent"
          ]
        }
      ],
      "sourceIds": [
        "src.official.ansible"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.ansible",
          "supports": "Ansible hoạt động theo mô hình không cần agent (Agentless) qua SSH chuẩn; Idempotency đảm bảo việc chạy lại playbook không làm hỏng trạng thái đang hoạt động",
          "coreIdeaIds": [
            "ansible.agentless",
            "ansible.idempotency-principle"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Tự động hóa cấu hình máy chủ với Ansible Playbooks",
      "sourceIds": [
        "src.official.ansible"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "ansible-roles-vault",
    "title": "Ansible Roles & Bảo mật Bí mật với Ansible Vault",
    "summary": "Tổ chức mã hạ tầng có cấu trúc module với Ansible Roles và mã hóa mật khẩu, khóa bí mật bằng Ansible Vault.",
    "content": {
      "scope": "Cấu trúc thư mục Roles (tasks, handlers, templates, vars, defaults), Tích hợp Galaxy, Mã hóa tệp nhạy cảm với ansible-vault.",
      "inScope": [
        "Phân tách logic hạ tầng thành các Roles độc lập và có thể chia sẻ",
        "Mã hóa thông tin nhạy cảm (passwords, tokens, private keys) với Ansible Vault",
        "Sử dụng Handlers để kích hoạt reload dịch vụ khi và chỉ khi tệp cấu hình có thay đổi thực tế"
      ],
      "outOfScope": [
        "Cài đặt giải pháp HSM phần cấu hình vật lý cho doanh nghiệp"
      ],
      "outcomes": [
        {
          "id": "ansible-roles-vault.out.1",
          "description": "Xây dựng kho mã tự động hóa có thể tái sử dụng cao, sạch sẽ và tuân thủ kiến trúc thư mục chuẩn Ansible."
        },
        {
          "id": "ansible-roles-vault.out.2",
          "description": "Lưu trữ an toàn các bí mật nhạy cảm trực tiếp trong kho mã nguồn Git thông qua mã hóa Vault."
        }
      ],
      "coreIdeas": [
        {
          "id": "ansible-roles-vault.idea.roles",
          "title": "Mô-đun hóa với Ansible Roles",
          "explanation": "Roles nhóm các biến, tác vụ, trình xử lý và mẫu tệp thành một đơn vị logic hoàn chỉnh, giúp dễ dàng chia sẻ và bảo trì.",
          "sourceIds": [
            "src.official.ansible"
          ],
          "outcomeIds": [
            "ansible-roles-vault.out.1"
          ]
        },
        {
          "id": "ansible-roles-vault.idea.vault",
          "title": "Mã hóa bí mật an toàn với Vault",
          "explanation": "Ansible Vault mã hóa các tệp biến bằng thuật toán AES, cho phép lưu trữ mật khẩu an toàn trong hệ thống quản lý phiên bản Git.",
          "sourceIds": [
            "src.official.ansible"
          ],
          "outcomeIds": [
            "ansible-roles-vault.out.2"
          ]
        }
      ],
      "sourceIds": [
        "src.official.ansible"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.ansible",
          "supports": "Mô-đun hóa với Ansible Roles; Mã hóa bí mật an toàn với Vault",
          "coreIdeaIds": [
            "ansible-roles-vault.idea.roles",
            "ansible-roles-vault.idea.vault"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Ansible Roles & Bảo mật Bí mật với Ansible Vault",
      "sourceIds": [
        "src.official.ansible"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "api-contract-testing",
    "title": "Kiểm thử hợp đồng API với Consumer-Driven Contract Testing (Pact)",
    "summary": "Đảm bảo tính tương thích giữa dịch vụ Frontend (Consumer) và Backend Microservices (Provider) mà không cần dựng toàn bộ môi trường tích hợp.",
    "content": {
      "scope": "Contract Testing, Consumer-Driven Contracts, Pact framework, Provider verification, Breaking change detection.",
      "inScope": [
        "Khai báo kỳ vọng dữ liệu của Consumer thành tệp hợp đồng Pact JSON",
        "Xác minh độc lập bên Provider xem có đáp ứng đúng hợp đồng hay không",
        "Phát hiện sớm các thay đổi làm vỡ API (breaking changes) trước khi deploy",
        "Tích hợp xác minh hợp đồng vào quy trình CI/CD"
      ],
      "outOfScope": [
        "Kiểm thử tải hiệu năng bằng k6/JMeter."
      ],
      "outcomes": [
        {
          "id": "pact.outcome.contract",
          "description": "Bắt chặt hợp đồng định dạng JSON trao đổi giữa client và server để phát hiện lỗi đổi tên trường ngay tại CI."
        },
        {
          "id": "pact.outcome.independent-deploy",
          "description": "Tự tin triển khai độc lập từng microservice mà không lo làm hỏng các dịch vụ đang phụ thuộc vào nó."
        }
      ],
      "coreIdeas": [
        {
          "id": "pact.consumer-driven",
          "title": "Consumer định nghĩa chính xác những trường dữ liệu mà nó thực sự sử dụng",
          "explanation": "Thay vì kiểm tra toàn bộ dữ liệu trả về, Consumer chỉ ghi lại các trường nó cần vào hợp đồng. Provider chỉ cần cam kết cung cấp đúng những trường đó, cho phép Provider tự do thêm trường mới mà không sợ làm sập hệ thống.",
          "sourceIds": [
            "src.official.pact"
          ],
          "outcomeIds": [
            "pact.outcome.contract"
          ]
        },
        {
          "id": "pact.fast-integration-feedback",
          "title": "Contract testing mang lại sự an tâm của kiểm thử tích hợp với tốc độ của unit test",
          "explanation": "Không cần dựng một môi trường staging phức tạp với hàng chục container cùng chạy. Cả Consumer và Provider đều có thể kiểm tra chéo hợp đồng độc lập trong vài giây.",
          "sourceIds": [
            "src.official.pact"
          ],
          "outcomeIds": [
            "pact.outcome.independent-deploy"
          ]
        }
      ],
      "sourceIds": [
        "src.official.pact"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.pact",
          "supports": "Consumer định nghĩa chính xác những trường dữ liệu mà nó thực sự sử dụng; Contract testing mang lại sự an tâm của kiểm thử tích hợp với tốc độ của unit test",
          "coreIdeaIds": [
            "pact.consumer-driven",
            "pact.fast-integration-feedback"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiểm thử hợp đồng API với Consumer-Driven Contract Testing (Pact)",
      "sourceIds": [
        "src.official.pact"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "appsec-owasp-top10",
    "title": "Bảo mật Ứng dụng Web theo tiêu chuẩn OWASP Top 10",
    "summary": "Phòng ngừa và khắc phục 10 lỗ hổng bảo mật ứng dụng web phổ biến nhất: Injection, Broken Authentication, Broken Access Control, SSRF, XSS và Misconfiguration.",
    "content": {
      "scope": "OWASP Top 10, SQL Injection, Cross-Site Scripting (XSS), Broken Object Level Authorization (BOLA/IDOR), Server-Side Request Forgery (SSRF), Security Misconfiguration.",
      "inScope": [
        "Chống SQL Injection bằng Parameterized Queries / Prepared Statements",
        "Ngăn chặn XSS bằng Content Security Policy (CSP) và mã hóa đầu ra (Output Encoding)",
        "Xác minh quyền sở hữu tài nguyên để triệt tiêu lỗi IDOR/BOLA",
        "Kiểm soát kết nối mạng gửi đi để chặn đứng lỗ hổng SSRF"
      ],
      "outOfScope": [
        "Tấn công khai thác lỗ hổng Zero-day phần cứng trình duyệt."
      ],
      "outcomes": [
        {
          "id": "owasp.outcome.idor",
          "description": "Kiểm tra quyền truy cập ở cấp độ đối tượng trong mọi hàm xử lý dữ liệu để ngăn người dùng xem trộm tài liệu của người khác."
        },
        {
          "id": "owasp.outcome.injection",
          "description": "Loại bỏ hoàn toàn lỗ hổng Injection bằng cách tham số hóa tất cả các truy vấn cơ sở dữ liệu và lệnh hệ điều hành."
        }
      ],
      "coreIdeas": [
        {
          "id": "owasp.access-control-first",
          "title": "Lỗi kiểm soát truy cập (Broken Access Control) là lỗ hổng nguy hiểm và phổ biến nhất",
          "explanation": "Không bao giờ tin tưởng client gửi ID lên là có quyền truy cập. Luôn truy vấn dữ liệu kèm theo điều kiện xác thực của người dùng hiện tại (ví dụ `WHERE id = :id AND user_id = :current_user_id`).",
          "sourceIds": [
            "src.official.owasp-top10"
          ],
          "outcomeIds": [
            "owasp.outcome.idor"
          ]
        },
        {
          "id": "owasp.input-never-trusted",
          "title": "Dữ liệu người dùng gửi lên luôn là nguồn nguy cơ tiềm ẩn",
          "explanation": "Mọi chuỗi văn bản từ form, URL query, header hay cookie đều phải được xác thực cấu trúc ở cửa vào và mã hóa ngữ cảnh (HTML encode, SQL parameterize, URL encode) ở điểm xuất ra.",
          "sourceIds": [
            "src.official.owasp-top10"
          ],
          "outcomeIds": [
            "owasp.outcome.injection"
          ]
        }
      ],
      "sourceIds": [
        "src.official.owasp-top10"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.owasp-top10",
          "supports": "Lỗi kiểm soát truy cập (Broken Access Control) là lỗ hổng nguy hiểm và phổ biến nhất; Dữ liệu người dùng gửi lên luôn là nguồn nguy cơ tiềm ẩn",
          "coreIdeaIds": [
            "owasp.access-control-first",
            "owasp.input-never-trusted"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Bảo mật Ứng dụng Web theo tiêu chuẩn OWASP Top 10",
      "sourceIds": [
        "src.official.owasp-top10"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "aspnet-core-architecture",
    "title": "Kiến trúc ASP.NET Core: Middleware Pipeline và Dependency Injection",
    "summary": "Xây dựng Web API hiệu năng cao với ASP.NET Core, làm chủ pipeline xử lý HTTP request và Inversion of Control container tích hợp.",
    "content": {
      "scope": "ASP.NET Core Web API, Middleware pipeline, IServiceCollection (Transient, Scoped, Singleton), Controller vs Minimal APIs.",
      "inScope": [
        "Đăng ký và thứ tự thực thi của Middleware trong Program.cs",
        "Vòng đời dịch vụ: Transient, Scoped và Singleton",
        "Xây dựng RESTful endpoint với Controllers hoặc Minimal APIs",
        "Cấu hình appsettings.json và Options Pattern"
      ],
      "outOfScope": [
        "Xây dựng giao diện Blazor WebAssembly."
      ],
      "outcomes": [
        {
          "id": "aspnet-arch.outcome.middleware",
          "description": "Xây dựng custom middleware ghi log thời gian phản hồi hoặc xử lý ngoại lệ tập trung."
        },
        {
          "id": "aspnet-arch.outcome.lifecycles",
          "description": "Chọn đúng vòng đời dịch vụ (Transient, Scoped, Singleton) để tránh rò rỉ tài nguyên (captive dependencies)."
        }
      ],
      "coreIdeas": [
        {
          "id": "aspnet.middleware-pipeline",
          "title": "Middleware pipeline trong ASP.NET Core hoạt động theo mô hình hai chiều (Russian Doll)",
          "explanation": "Request đi qua từng middleware theo thứ tự khai báo, chạm tới endpoint handler, sau đó response quay ngược lại qua các middleware đó theo thứ tự đảo ngược. Thứ tự đăng ký middleware là cực kỳ quan trọng.",
          "sourceIds": [
            "src.official.aspnet-core"
          ],
          "outcomeIds": [
            "aspnet-arch.outcome.middleware"
          ]
        },
        {
          "id": "aspnet.service-lifetimes",
          "title": "Hiểu rõ vòng đời: Transient tạo mới mỗi lần, Scoped tạo một lần mỗi request, Singleton một lần duy nhất",
          "explanation": "Tuyệt đối không tiêm một Scoped service (như DbContext) vào một Singleton service vì nó sẽ bị giữ lại vĩnh viễn, dẫn đến lỗi xung đột dữ liệu đa luồng.",
          "sourceIds": [
            "src.official.aspnet-core"
          ],
          "outcomeIds": [
            "aspnet-arch.outcome.lifecycles"
          ]
        }
      ],
      "sourceIds": [
        "src.official.aspnet-core"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.aspnet-core",
          "supports": "Middleware pipeline trong ASP.NET Core hoạt động theo mô hình hai chiều (Russian Doll); Hiểu rõ vòng đời: Transient tạo mới mỗi lần, Scoped tạo một lần mỗi request, Singleton một lần duy nhất",
          "coreIdeaIds": [
            "aspnet.middleware-pipeline",
            "aspnet.service-lifetimes"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiến trúc ASP.NET Core: Middleware Pipeline và Dependency Injection",
      "sourceIds": [
        "src.official.aspnet-core"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "aspnet-efcore-data",
    "title": "Truy cập cơ sở dữ liệu với Entity Framework Core",
    "summary": "Sử dụng EF Core ORM, quản lý migrations, ánh xạ mối quan hệ, theo dõi thay đổi (change tracking) và tối ưu hóa câu lệnh SQL.",
    "content": {
      "scope": "Entity Framework Core, DbContext, DbSet, Code-First Migrations, LINQ to Entities, AsNoTracking.",
      "inScope": [
        "Tạo DbContext và cấu hình Fluent API",
        "Quản lý phiên bản database bằng EF Core Migrations",
        "Truy vấn dữ liệu chỉ đọc tối ưu với AsNoTracking()",
        "Xử lý eager loading với Include() và ThenInclude()"
      ],
      "outOfScope": [
        "Tự viết custom database provider cho EF Core."
      ],
      "outcomes": [
        {
          "id": "efcore.outcome.migrations",
          "description": "Tự động hóa việc đồng bộ cấu trúc cơ sở dữ liệu giữa code và database thông qua Migrations."
        },
        {
          "id": "efcore.outcome.performance",
          "description": "Tăng tốc các truy vấn đọc dữ liệu bằng cách tắt cơ chế Change Tracker thông qua AsNoTracking()."
        }
      ],
      "coreIdeas": [
        {
          "id": "ef.change-tracker",
          "title": "Change Tracker theo dõi trạng thái các thực thể để tự động sinh câu lệnh UPDATE",
          "explanation": "Khi bạn đọc một entity ra khỏi DbContext, EF Core lưu lại bản sao của nó. Khi gọi `SaveChanges()`, nó so sánh sự khác biệt để sinh câu lệnh SQL tối thiểu. Với truy vấn chỉ đọc, dùng `AsNoTracking()` để tiết kiệm bộ nhớ.",
          "sourceIds": [
            "src.official.aspnet-core"
          ],
          "outcomeIds": [
            "efcore.outcome.migrations"
          ]
        },
        {
          "id": "ef.eager-loading",
          "title": "Include() thực hiện JOIN bảng tại tầng SQL để nạp dữ liệu liên quan",
          "explanation": "Tránh tình trạng lazy loading ngầm làm phát sinh hàng trăm truy vấn nhỏ đến database. Luôn chỉ định rõ ràng các bảng liên quan cần nạp bằng `Include()` và `ThenInclude()`.",
          "sourceIds": [
            "src.official.aspnet-core"
          ],
          "outcomeIds": [
            "efcore.outcome.performance"
          ]
        }
      ],
      "sourceIds": [
        "src.official.aspnet-core"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.aspnet-core",
          "supports": "Change Tracker theo dõi trạng thái các thực thể để tự động sinh câu lệnh UPDATE; Include() thực hiện JOIN bảng tại tầng SQL để nạp dữ liệu liên quan",
          "coreIdeaIds": [
            "ef.change-tracker",
            "ef.eager-loading"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Truy cập cơ sở dữ liệu với Entity Framework Core",
      "sourceIds": [
        "src.official.aspnet-core"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "aws-compute-storage",
    "title": "Các dịch vụ cốt lõi AWS: EC2, S3, RDS và Lambda",
    "summary": "Làm chủ các khối xây dựng nền tảng trên Amazon Web Services: máy chủ ảo EC2, lưu trữ đối tượng S3, cơ sở dữ liệu quản lý RDS và tính toán serverless Lambda.",
    "content": {
      "scope": "AWS EC2 (instances, EBS, AMIs), S3 (buckets, storage classes, policies), RDS (multi-AZ, read replicas), Lambda (triggers, cold start).",
      "inScope": [
        "Khởi tạo và cấu hình máy chủ EC2 kèm ổ đĩa EBS",
        "Lưu trữ tệp tĩnh, tài liệu với S3 bucket và phân quyền truy cập",
        "Triển khai cơ sở dữ liệu quan hệ có sao lưu tự động với RDS",
        "Xây dựng hàm xử lý sự kiện không cần máy chủ (Serverless) với AWS Lambda"
      ],
      "outOfScope": [
        "Thiết kế cụm mainframe chuyển dịch đám mây."
      ],
      "outcomes": [
        {
          "id": "aws-core.outcome.s3",
          "description": "Tổ chức lưu trữ đối tượng an toàn trên S3 với vòng đời tệp tự động chuyển sang lưu trữ giá rẻ Glacier."
        },
        {
          "id": "aws-core.outcome.compute",
          "description": "Lựa chọn đúng giải pháp tính toán giữa EC2, Container (ECS) và Serverless (Lambda) theo đặc thù tải."
        }
      ],
      "coreIdeas": [
        {
          "id": "aws.s3-object-storage",
          "title": "Amazon S3 cung cấp độ bền dữ liệu 99.999999999% (11 số 9)",
          "explanation": "S3 không phải là hệ thống tệp tin ổ đĩa thông thường mà là kho lưu trữ đối tượng (Object Storage) qua API HTTP, tự động sao lưu dữ liệu qua ít nhất 3 Availability Zones độc lập.",
          "sourceIds": [
            "src.official.aws"
          ],
          "outcomeIds": [
            "aws-core.outcome.s3"
          ]
        },
        {
          "id": "aws.serverless-lambda",
          "title": "AWS Lambda chỉ tính tiền theo số mili-giây hàm thực sự chạy",
          "explanation": "Bạn không phải trả bất kỳ chi phí nào khi hệ thống không có người dùng. Khi có sự kiện kích hoạt (upload tệp lên S3, gọi API), AWS sẽ tự động cấp phát tài nguyên và thực thi hàm trong tích tắc.",
          "sourceIds": [
            "src.official.aws"
          ],
          "outcomeIds": [
            "aws-core.outcome.compute"
          ]
        }
      ],
      "sourceIds": [
        "src.official.aws"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.aws",
          "supports": "Amazon S3 cung cấp độ bền dữ liệu 99.999999999% (11 số 9); AWS Lambda chỉ tính tiền theo số mili-giây hàm thực sự chạy",
          "coreIdeaIds": [
            "aws.s3-object-storage",
            "aws.serverless-lambda"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Các dịch vụ cốt lõi AWS: EC2, S3, RDS và Lambda",
      "sourceIds": [
        "src.official.aws"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "aws-networking-vpc",
    "title": "Mạng đám mây và Bảo mật AWS: VPC, Subnets, Security Groups và IAM",
    "summary": "Thiết kế mạng ảo cô lập Virtual Private Cloud (VPC), phân chia Subnet công khai/riêng tư, tường lửa và mô hình phân quyền tối thiểu với IAM.",
    "content": {
      "scope": "AWS VPC, Public/Private Subnets, Internet Gateway, NAT Gateway, Route Tables, Security Groups, NACLs, IAM Roles and Policies.",
      "inScope": [
        "Thiết kế dải mạng CIDR cho VPC",
        "Phân tách Public Subnet (cho load balancer) và Private Subnet (cho database/backend)",
        "Cấu hình NAT Gateway cho phép máy chủ trong mạng riêng truy cập Internet an toàn",
        "Tạo IAM Role cấp quyền tối thiểu cho EC2 truy cập S3 mà không lưu access key cứng"
      ],
      "outOfScope": [
        "Thiết lập kết nối phần cứng AWS Direct Connect vật lý."
      ],
      "outcomes": [
        {
          "id": "aws-net.outcome.vpc",
          "description": "Thiết kế kiến trúc mạng nhiều tầng (Multi-tier VPC) bảo vệ an toàn cho cơ sở dữ liệu nằm sâu trong Private Subnet."
        },
        {
          "id": "aws-net.outcome.iam",
          "description": "Áp dụng nguyên tắc đặc quyền tối thiểu (Least Privilege) với IAM Roles cho các ứng dụng chạy trên cloud."
        }
      ],
      "coreIdeas": [
        {
          "id": "aws.vpc-isolation",
          "title": "VPC cung cấp một trung tâm dữ liệu ảo hoàn toàn biệt lập trên đám mây",
          "explanation": "Đặt máy chủ backend và cơ sở dữ liệu vào Private Subnet không có IP công khai. Chúng chỉ có thể ra Internet để cập nhật bản vá thông qua NAT Gateway và không bao giờ bị quét từ bên ngoài.",
          "sourceIds": [
            "src.official.aws"
          ],
          "outcomeIds": [
            "aws-net.outcome.vpc"
          ]
        },
        {
          "id": "aws.iam-roles-temporary",
          "title": "Sử dụng IAM Roles với thông tin đăng nhập tạm thời thay vì lưu Access Key cứng",
          "explanation": "Gán IAM Role trực tiếp cho máy chủ EC2 hoặc container. AWS Security Token Service (STS) sẽ tự động luân chuyển (rotate) credential ngắn hạn, loại bỏ rủi ro lộ khóa trên GitHub.",
          "sourceIds": [
            "src.official.aws"
          ],
          "outcomeIds": [
            "aws-net.outcome.iam"
          ]
        }
      ],
      "sourceIds": [
        "src.official.aws"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.aws",
          "supports": "VPC cung cấp một trung tâm dữ liệu ảo hoàn toàn biệt lập trên đám mây; Sử dụng IAM Roles với thông tin đăng nhập tạm thời thay vì lưu Access Key cứng",
          "coreIdeaIds": [
            "aws.vpc-isolation",
            "aws.iam-roles-temporary"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Mạng đám mây và Bảo mật AWS: VPC, Subnets, Security Groups và IAM",
      "sourceIds": [
        "src.official.aws"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "backend-api-security",
    "title": "Danh tính phiên và quyền trên API",
    "summary": "Phân biệt xác thực, phiên làm việc và quyền sở hữu tài nguyên ở mọi lần gọi API.",
    "content": {
      "scope": "Xác thực actor, vòng đời phiên web cơ bản và kiểm tra quyền theo resource tại service boundary. Không bao gồm vận hành OAuth provider hoặc thiết kế hệ thống IAM doanh nghiệp.",
      "inScope": [
        "Phân biệt authentication với authorization và quyền truy cập resource.",
        "Bảo vệ cookie phiên bằng thuộc tính phù hợp với cách ứng dụng sử dụng cookie.",
        "Kiểm tra actor/resource ownership trên từng request và từ chối mặc định.",
        "Trả lỗi xác thực/phân quyền hữu ích nhưng không tiết lộ credential hoặc dữ liệu nội bộ."
      ],
      "outOfScope": [
        "Vận hành OAuth/OIDC identity provider, federation hoặc single sign-on.",
        "Threat modeling đầy đủ cho một sản phẩm và chính sách ủy quyền theo tổ chức."
      ],
      "outcomes": [
        {
          "id": "backend-api-security.outcome.authentication-authorization",
          "description": "Phân biệt nhận diện actor với quyết định actor được làm gì trên một resource cụ thể."
        },
        {
          "id": "backend-api-security.outcome.session-cookie",
          "description": "Chọn thuộc tính cookie phiên theo nhu cầu truyền HTTPS, truy cập từ JavaScript và gửi cross-site."
        },
        {
          "id": "backend-api-security.outcome.resource-ownership",
          "description": "Kiểm tra quyền của actor trên đúng object tại mỗi request; ID đoán được hoặc token hợp lệ không tự cấp quyền sở hữu."
        },
        {
          "id": "backend-api-security.outcome.safe-errors",
          "description": "Từ chối theo mặc định, giữ mã lỗi ổn định và không trả stack trace, token hay nội dung nhạy cảm."
        }
      ],
      "coreIdeas": [
        {
          "id": "backend-api-security.identity-vs-permission",
          "title": "Xác thực cho biết actor là ai, authorization quyết định actor được làm gì",
          "explanation": "Một session hoặc credential hợp lệ có thể nhận diện actor nhưng chưa chứng minh người đó được xem mọi object. Mỗi use case phải kiểm tra quyền trên resource đã resolve, gồm owner hoặc tenant khi áp dụng. Đặt kiểm tra tại boundary mà mọi đường gọi đều đi qua; middleware nhận diện ban đầu không thay thế policy theo đối tượng.",
          "sourceIds": [
            "backend.owasp.authorization",
            "backend.owasp.rest-security"
          ],
          "outcomeIds": [
            "backend-api-security.outcome.authentication-authorization"
          ]
        },
        {
          "id": "backend-api-security.session-cookie",
          "title": "Cookie phiên cần thuộc tính bảo vệ đúng với threat",
          "explanation": "Secure giới hạn truyền cookie qua HTTPS, HttpOnly ngăn JavaScript đọc cookie, còn SameSite kiểm soát một phần ngữ cảnh gửi cross-site. Các thuộc tính này giải quyết rủi ro khác nhau và không thay thế CSRF defense, expiry, rotation hoặc kiểm tra authorization. Chọn domain/path hẹp và không lưu token nhạy cảm trong nơi JavaScript đọc được nếu không cần.",
          "sourceIds": [
            "backend.owasp.session-management",
            "backend.mdn.cookies"
          ],
          "outcomeIds": [
            "backend-api-security.outcome.session-cookie"
          ]
        },
        {
          "id": "backend-api-security.resource-ownership",
          "title": "Không lấy ID do caller gửi làm bằng chứng quyền",
          "explanation": "Sau khi parse ID, service vẫn phải tải resource theo phạm vi actor được phép hoặc xác nhận quan hệ owner/tenant trước khi đọc và ghi. Kiểm tra trên danh sách nhưng quên chi tiết, hoặc giấu kiểm tra trong một route duy nhất, vẫn để lại đường truy cập chéo. Bài test cần đổi actor và giữ nguyên ID để xác nhận từ chối ở mọi thao tác có side effect.",
          "sourceIds": [
            "backend.owasp.authorization"
          ],
          "outcomeIds": [
            "backend-api-security.outcome.resource-ownership"
          ]
        },
        {
          "id": "backend-api-security.safe-denial",
          "title": "Lỗi từ chối cần rõ với client và kín với người ngoài",
          "explanation": "Giữ phân biệt unauthenticated với forbidden theo hợp đồng API nhưng không trả stack trace, credential, câu query hoặc dữ liệu của owner khác. Ghi sự kiện bảo mật ở phía server với request identity đã làm sạch và quyền đọc phù hợp; không ghi raw token hoặc session ID.",
          "sourceIds": [
            "backend.owasp.rest-security",
            "backend.owasp.logging"
          ],
          "outcomeIds": [
            "backend-api-security.outcome.safe-errors"
          ]
        }
      ],
      "sourceIds": [
        "backend.owasp.authorization",
        "backend.owasp.rest-security",
        "backend.owasp.session-management",
        "backend.mdn.cookies",
        "backend.owasp.logging"
      ],
      "learningReferences": [
        {
          "sourceId": "backend.owasp.authorization",
          "supports": "Xác thực cho biết actor là ai, authorization quyết định actor được làm gì; Không lấy ID do caller gửi làm bằng chứng quyền",
          "coreIdeaIds": [
            "backend-api-security.identity-vs-permission",
            "backend-api-security.resource-ownership"
          ]
        },
        {
          "sourceId": "backend.owasp.rest-security",
          "supports": "Xác thực cho biết actor là ai, authorization quyết định actor được làm gì; Lỗi từ chối cần rõ với client và kín với người ngoài",
          "coreIdeaIds": [
            "backend-api-security.identity-vs-permission",
            "backend-api-security.safe-denial"
          ]
        },
        {
          "sourceId": "backend.owasp.session-management",
          "supports": "Cookie phiên cần thuộc tính bảo vệ đúng với threat",
          "coreIdeaIds": [
            "backend-api-security.session-cookie"
          ]
        },
        {
          "sourceId": "backend.mdn.cookies",
          "supports": "Cookie phiên cần thuộc tính bảo vệ đúng với threat",
          "coreIdeaIds": [
            "backend-api-security.session-cookie"
          ]
        },
        {
          "sourceId": "backend.owasp.logging",
          "supports": "Lỗi từ chối cần rõ với client và kín với người ngoài",
          "coreIdeaIds": [
            "backend-api-security.safe-denial"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "Backend API identity, sessions and authorization",
      "sourceIds": [
        "backend.owasp.authorization",
        "backend.owasp.rest-security",
        "backend.owasp.session-management",
        "backend.mdn.cookies",
        "backend.owasp.logging"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "backend-background-work",
    "title": "Queue, retry và idempotency",
    "summary": "Tách công việc nền khỏi request, xử lý acknowledgement/redelivery và bảo vệ side effect trước xử lý lặp.",
    "content": {
      "scope": "Ranh giới producer/worker, queue acknowledgment và retry có giới hạn, xử lý duplicate bằng idempotency key. Ví dụ broker là RabbitMQ; các chính sách retry được trình bày như lựa chọn ứng dụng, không phải hành vi chung của mọi queue.",
      "inScope": [
        "Chọn tác vụ phù hợp để xử lý bất đồng bộ và giới hạn backlog.",
        "Phân biệt publisher confirmation với consumer acknowledgment trong ví dụ RabbitMQ.",
        "Xử lý redelivery/duplicate bằng side effect idempotent.",
        "Phân loại lỗi, giới hạn retry và cách ly message không thể xử lý."
      ],
      "outOfScope": [
        "Exactly-once message delivery hoặc exactly-once side effect do broker tự bảo đảm.",
        "Tuning cluster, quorum hoặc giao thức retry riêng cho từng broker."
      ],
      "outcomes": [
        {
          "id": "backend-background-work.outcome.queue-boundary",
          "description": "Giải thích khi nào queue tách request khỏi worker, và vì sao consumer cần kiểm tra lại input/quyền ở boundary của mình."
        },
        {
          "id": "backend-background-work.outcome.acknowledgment",
          "description": "Phân biệt publisher confirmation với consumer acknowledgment và đặt ack sau khi kết quả công việc đã được lưu bền vững."
        },
        {
          "id": "backend-background-work.outcome.delivery-idempotency",
          "description": "Xử lý duplicate/redelivery bằng định danh ổn định để một side effect nghiệp vụ không lặp."
        },
        {
          "id": "backend-background-work.outcome.retry",
          "description": "Retry lỗi tạm thời với giới hạn attempts/deadline và backoff; chuyển lỗi lâu dài hoặc không hợp lệ sang luồng có owner để điều tra."
        }
      ],
      "coreIdeas": [
        {
          "id": "backend-background-work.queue-boundary",
          "title": "Queue tách thời gian tiếp nhận khỏi thời gian xử lý",
          "explanation": "Queue hấp thụ dao động ngắn và để worker xử lý việc dài mà không giữ request mở. Điều đó thêm backlog và độ trễ, nên producer cần phản hồi trạng thái đã nhận, còn worker cần giới hạn số việc đồng thời và có cách quan sát backlog. Consumer vẫn phải xác thực payload và quyền liên quan; message đã được gửi không đồng nghĩa dữ liệu luôn còn hợp lệ.",
          "sourceIds": [
            "backend.azure.queue-leveling",
            "backend.rabbitmq.work-queues"
          ],
          "outcomeIds": [
            "backend-background-work.outcome.queue-boundary"
          ]
        },
        {
          "id": "backend-background-work.publisher-consumer-ack",
          "title": "Publisher confirm và consumer ack là hai xác nhận khác nhau",
          "explanation": "Publisher confirm cho biết broker đã xác nhận publish theo semantics broker; consumer ack cho broker biết delivery đã được xử lý. Ack tự động hoặc ack trước khi ghi kết quả có thể làm mất việc khi process dừng; ack sau commit nhưng trước khi xác nhận tới broker có thể dẫn tới redelivery. Thiết kế cả hai ranh giới và không suy ra một xác nhận thay cho xác nhận kia.",
          "sourceIds": [
            "backend.rabbitmq.confirms.4_3"
          ],
          "outcomeIds": [
            "backend-background-work.outcome.acknowledgment"
          ]
        },
        {
          "id": "backend-background-work.idempotent-effects",
          "title": "Deduplicate ở ranh giới side effect",
          "explanation": "Nếu worker commit thay đổi rồi chết trước ack, broker có thể giao lại cùng message. Lưu event/request ID và kết quả xử lý cùng transaction nghiệp vụ giúp lần lặp nhận biết tác động đã hoàn thành; nếu side effect nằm ở hệ thống khác, cần một protocol idempotency tương ứng. Đây là cách làm hiệu ứng có thể lặp an toàn, không phải cam kết delivery exactly-once.",
          "sourceIds": [
            "backend.rabbitmq.confirms.4_3",
            "backend.aws.idempotent-apis"
          ],
          "outcomeIds": [
            "backend-background-work.outcome.delivery-idempotency"
          ]
        },
        {
          "id": "backend-background-work.bounded-retry",
          "title": "Retry cần chủ sở hữu và điểm dừng rõ",
          "explanation": "Chỉ retry lỗi có khả năng tạm thời; lỗi input hoặc permission thường cần sửa dữ liệu thay vì gửi lại nguyên trạng. Giới hạn số lần và tổng thời gian, tăng delay có backoff/jitter để không đồng loạt dội vào dependency đang quá tải. Dead-letter exchange là cơ chế RabbitMQ cụ thể; dùng nó cần theo dõi, owner xử lý và quy tắc replay giữ nguyên idempotency identity.",
          "sourceIds": [
            "backend.azure.retry",
            "backend.aws.timeouts-retries",
            "backend.rabbitmq.dlx.4_3"
          ],
          "outcomeIds": [
            "backend-background-work.outcome.retry"
          ]
        }
      ],
      "sourceIds": [
        "backend.azure.queue-leveling",
        "backend.rabbitmq.work-queues",
        "backend.rabbitmq.confirms.4_3",
        "backend.aws.idempotent-apis",
        "backend.azure.retry",
        "backend.aws.timeouts-retries",
        "backend.rabbitmq.dlx.4_3"
      ],
      "learningReferences": [
        {
          "sourceId": "backend.azure.queue-leveling",
          "supports": "Queue tách thời gian tiếp nhận khỏi thời gian xử lý",
          "coreIdeaIds": [
            "backend-background-work.queue-boundary"
          ]
        },
        {
          "sourceId": "backend.rabbitmq.work-queues",
          "supports": "Queue tách thời gian tiếp nhận khỏi thời gian xử lý",
          "coreIdeaIds": [
            "backend-background-work.queue-boundary"
          ]
        },
        {
          "sourceId": "backend.rabbitmq.confirms.4_3",
          "supports": "Publisher confirm và consumer ack là hai xác nhận khác nhau; Deduplicate ở ranh giới side effect",
          "coreIdeaIds": [
            "backend-background-work.publisher-consumer-ack",
            "backend-background-work.idempotent-effects"
          ]
        },
        {
          "sourceId": "backend.aws.idempotent-apis",
          "supports": "Deduplicate ở ranh giới side effect",
          "coreIdeaIds": [
            "backend-background-work.idempotent-effects"
          ]
        },
        {
          "sourceId": "backend.azure.retry",
          "supports": "Retry cần chủ sở hữu và điểm dừng rõ",
          "coreIdeaIds": [
            "backend-background-work.bounded-retry"
          ]
        },
        {
          "sourceId": "backend.aws.timeouts-retries",
          "supports": "Retry cần chủ sở hữu và điểm dừng rõ",
          "coreIdeaIds": [
            "backend-background-work.bounded-retry"
          ]
        },
        {
          "sourceId": "backend.rabbitmq.dlx.4_3",
          "supports": "Retry cần chủ sở hữu và điểm dừng rõ",
          "coreIdeaIds": [
            "backend-background-work.bounded-retry"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "Backend queues, retries and idempotency",
      "sourceIds": [
        "backend.azure.queue-leveling",
        "backend.rabbitmq.work-queues",
        "backend.rabbitmq.confirms.4_3",
        "backend.aws.idempotent-apis",
        "backend.azure.retry",
        "backend.aws.timeouts-retries",
        "backend.rabbitmq.dlx.4_3"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "backend-cache-consistency",
    "title": "Cache và tính nhất quán",
    "summary": "Đặt cache ở ranh giới đọc, hiểu độ cũ của dữ liệu và chọn invalidation theo yêu cầu của nguồn chính.",
    "content": {
      "scope": "Cache-aside, cache miss/hit, dữ liệu stale, TTL và phối hợp cache với ghi ở source of truth. Không bao gồm vận hành distributed cache hoặc benchmark production.",
      "inScope": [
        "Đường đọc cache-aside và nạp dữ liệu khi miss.",
        "Dữ liệu stale, TTL và invalidate/update sau khi nguồn chính commit.",
        "Ảnh hưởng khi cache chậm hoặc unavailable và nhu cầu giới hạn tải lên nguồn chính."
      ],
      "outOfScope": [
        "Giao thức consistency phân tán hoặc bảo đảm global cache coherence.",
        "Tuning vendor cụ thể và sizing dựa trên workload production chưa đo."
      ],
      "outcomes": [
        {
          "id": "backend-cache-consistency.outcome.cache-aside",
          "description": "Mô tả cache hit/miss và đọc từ source of truth trước khi nạp giá trị vào cache."
        },
        {
          "id": "backend-cache-consistency.outcome.invalidation",
          "description": "Chọn TTL hoặc invalidate/update sau commit, nêu mức dữ liệu stale chấp nhận được và cửa sổ không đồng bộ còn lại."
        },
        {
          "id": "backend-cache-consistency.outcome.cache-failure",
          "description": "Nêu cách cache chậm hoặc unavailable ảnh hưởng tải lên nguồn chính và giới hạn fallback theo nhu cầu dữ liệu."
        }
      ],
      "coreIdeas": [
        {
          "id": "backend-cache-consistency.cache-aside",
          "title": "Cache-aside nạp dữ liệu theo nhu cầu",
          "explanation": "Ứng dụng đọc cache trước; khi key vắng, nó tải từ nguồn chính rồi lưu bản đọc được để request sau dùng. Nguồn chính vẫn quyết định dữ liệu đã commit; cache là bản sao có thể vắng hoặc cũ. Cache-aside phù hợp khi ứng dụng cần kiểm soát vòng đọc/ghi và dữ liệu có thể được tải lại.",
          "sourceIds": [
            "backend.azure.cache-aside"
          ],
          "outcomeIds": [
            "backend-cache-consistency.outcome.cache-aside"
          ]
        },
        {
          "id": "backend-cache-consistency.invalidation",
          "title": "TTL và invalidate đặt giới hạn khác nhau cho dữ liệu stale",
          "explanation": "TTL giới hạn thời gian một bản cache được giữ, nhưng không đảm bảo cập nhật xuất hiện ngay sau commit. Invalidate sau khi nguồn chính commit tránh xóa key quá sớm để request khác nạp lại giá trị cũ; nếu cập nhật cache trước commit, rollback có thể làm cache sai. Hãy ghi rõ consistency cần cho từng dữ liệu thay vì chọn TTL tùy tiện.",
          "sourceIds": [
            "backend.azure.cache-aside"
          ],
          "outcomeIds": [
            "backend-cache-consistency.outcome.invalidation"
          ]
        },
        {
          "id": "backend-cache-consistency.cache-fallback",
          "title": "Fallback từ cache phải giới hạn tải lên nguồn chính",
          "explanation": "Nếu cache hỏng, đọc thẳng mọi request về database có thể biến một sự cố cache thành quá tải database. Quy định rõ dữ liệu nào được phép dùng bản stale, request nào có thể từ chối, và cách giới hạn concurrency khi fallback. Theo dõi hit/miss, lỗi và độ trễ nguồn để biết cache đang giảm tải hay chỉ che một bottleneck.",
          "sourceIds": [
            "backend.azure.cache-aside",
            "backend.sre.monitoring"
          ],
          "outcomeIds": [
            "backend-cache-consistency.outcome.cache-failure"
          ]
        }
      ],
      "sourceIds": [
        "backend.azure.cache-aside",
        "backend.sre.monitoring"
      ],
      "learningReferences": [
        {
          "sourceId": "backend.azure.cache-aside",
          "supports": "Cache-aside nạp dữ liệu theo nhu cầu; TTL và invalidate đặt giới hạn khác nhau cho dữ liệu stale; Fallback từ cache phải giới hạn tải lên nguồn chính",
          "coreIdeaIds": [
            "backend-cache-consistency.cache-aside",
            "backend-cache-consistency.invalidation",
            "backend-cache-consistency.cache-fallback"
          ]
        },
        {
          "sourceId": "backend.sre.monitoring",
          "supports": "Fallback từ cache phải giới hạn tải lên nguồn chính",
          "coreIdeaIds": [
            "backend-cache-consistency.cache-fallback"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "Backend cache and invalidation",
      "sourceIds": [
        "backend.azure.cache-aside",
        "backend.sre.monitoring"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "backend-distributed-failures",
    "title": "Timeout và lỗi phân tán",
    "summary": "Nhận diện lỗi từng phần, truyền ngân sách thời gian và dùng telemetry để khoanh vùng dependency.",
    "content": {
      "scope": "Timeout/deadline, retry amplification, overload, idempotent recovery và tín hiệu logs/metrics/traces giữa các service. Consensus, multi-region failover và advanced distributed architecture ngoài phạm vi.",
      "inScope": [
        "Deadline request và budget còn lại khi gọi dependency.",
        "Partial failure, retry amplification, backoff và side effect an toàn.",
        "Latency, traffic, errors, saturation, logs và trace correlation đã làm sạch."
      ],
      "outOfScope": [
        "Consensus, distributed transaction protocol và thiết kế multi-region.",
        "Cam kết SLA production hoặc chọn threshold từ dữ liệu chưa đo."
      ],
      "outcomes": [
        {
          "id": "backend-distributed-failures.outcome.timeout",
          "description": "Đặt timeout/deadline cho request và phân bổ thời gian còn lại cho dependency thay vì để một hop chờ vô hạn."
        },
        {
          "id": "backend-distributed-failures.outcome.partial-failure",
          "description": "Phân biệt lỗi transient với lỗi nghiệp vụ, giới hạn retry và làm side effect an toàn trước kết quả timeout chưa rõ."
        },
        {
          "id": "backend-distributed-failures.outcome.telemetry",
          "description": "Đọc log/trace/metric có correlation không nhạy cảm để xác định service boundary có lỗi."
        },
        {
          "id": "backend-distributed-failures.outcome.performance",
          "description": "Dùng latency distribution, traffic, error rate và saturation để chọn bottleneck cần đo sâu hơn."
        }
      ],
      "coreIdeas": [
        {
          "id": "backend-distributed-failures.deadline",
          "title": "Timeout chỉ giới hạn việc chờ, không hủy side effect đã tới server",
          "explanation": "Client có thể hết giờ trong khi server vẫn đang chạy hoặc đã commit. Đặt deadline end-to-end rồi truyền ngân sách còn lại xuống dependency, dành thời gian cho trả response và cleanup. Với một write có kết quả chưa rõ, kiểm tra trạng thái hoặc dùng idempotency key trước khi retry; không kết luận “chưa chạy” chỉ vì caller thấy timeout.",
          "sourceIds": [
            "backend.aws.timeouts-retries",
            "backend.aws.idempotent-apis"
          ],
          "outcomeIds": [
            "backend-distributed-failures.outcome.timeout"
          ]
        },
        {
          "id": "backend-distributed-failures.partial-failure",
          "title": "Retry lồng nhau có thể khuếch đại outage",
          "explanation": "Khi mỗi tầng tự retry, một request ban đầu có thể tạo nhiều lần gọi và chiếm thêm thread/connection ở dependency đang yếu. Chọn nơi sở hữu retry, phân loại lỗi, giới hạn attempts và backoff/jitter; load shedding hoặc circuit breaker có thể giảm áp lực nhưng không tự sửa trạng thái nghiệp vụ. Một partial failure cần đường phục hồi và idempotency cho side effect không rõ kết quả.",
          "sourceIds": [
            "backend.azure.retry",
            "backend.aws.timeouts-retries",
            "backend.sre.cascading-failures",
            "backend.sre.overload"
          ],
          "outcomeIds": [
            "backend-distributed-failures.outcome.partial-failure"
          ]
        },
        {
          "id": "backend-distributed-failures.telemetry",
          "title": "Kết hợp metric, log và trace theo câu hỏi điều tra",
          "explanation": "Metric cho biết xu hướng và mức độ, log ghi sự kiện cụ thể, trace nối các span qua service nếu context được truyền. Bắt đầu từ latency/error/saturation rồi dùng trace hoặc log để tìm hop liên quan. Correlation ID phải không chứa token/PII; không log raw request body theo mặc định và giới hạn quyền truy cập cùng retention.",
          "sourceIds": [
            "backend.otel.observability-primer",
            "backend.sre.monitoring",
            "backend.owasp.logging"
          ],
          "outcomeIds": [
            "backend-distributed-failures.outcome.telemetry"
          ]
        },
        {
          "id": "backend-distributed-failures.performance",
          "title": "Đo phân bố latency và dấu hiệu bão hòa",
          "explanation": "Một average tốt có thể che tail latency cao; xem phân vị cùng throughput, errors và saturation để phân biệt chậm diện rộng với một nhóm request đuôi dài. Tách đo ở client và dependency, so sánh cùng khoảng thời gian rồi profile phần nghi ngờ. Không tăng pool hoặc cache theo cảm giác khi chưa xác định tài nguyên đang cạn.",
          "sourceIds": [
            "backend.sre.monitoring"
          ],
          "outcomeIds": [
            "backend-distributed-failures.outcome.performance"
          ]
        }
      ],
      "sourceIds": [
        "backend.aws.timeouts-retries",
        "backend.aws.idempotent-apis",
        "backend.azure.retry",
        "backend.sre.cascading-failures",
        "backend.sre.overload",
        "backend.otel.observability-primer",
        "backend.sre.monitoring",
        "backend.owasp.logging"
      ],
      "learningReferences": [
        {
          "sourceId": "backend.aws.timeouts-retries",
          "supports": "Timeout chỉ giới hạn việc chờ, không hủy side effect đã tới server; Retry lồng nhau có thể khuếch đại outage",
          "coreIdeaIds": [
            "backend-distributed-failures.deadline",
            "backend-distributed-failures.partial-failure"
          ]
        },
        {
          "sourceId": "backend.aws.idempotent-apis",
          "supports": "Timeout chỉ giới hạn việc chờ, không hủy side effect đã tới server",
          "coreIdeaIds": [
            "backend-distributed-failures.deadline"
          ]
        },
        {
          "sourceId": "backend.azure.retry",
          "supports": "Retry lồng nhau có thể khuếch đại outage",
          "coreIdeaIds": [
            "backend-distributed-failures.partial-failure"
          ]
        },
        {
          "sourceId": "backend.sre.cascading-failures",
          "supports": "Retry lồng nhau có thể khuếch đại outage",
          "coreIdeaIds": [
            "backend-distributed-failures.partial-failure"
          ]
        },
        {
          "sourceId": "backend.sre.overload",
          "supports": "Retry lồng nhau có thể khuếch đại outage",
          "coreIdeaIds": [
            "backend-distributed-failures.partial-failure"
          ]
        },
        {
          "sourceId": "backend.otel.observability-primer",
          "supports": "Kết hợp metric, log và trace theo câu hỏi điều tra",
          "coreIdeaIds": [
            "backend-distributed-failures.telemetry"
          ]
        },
        {
          "sourceId": "backend.sre.monitoring",
          "supports": "Kết hợp metric, log và trace theo câu hỏi điều tra; Đo phân bố latency và dấu hiệu bão hòa",
          "coreIdeaIds": [
            "backend-distributed-failures.telemetry",
            "backend-distributed-failures.performance"
          ]
        },
        {
          "sourceId": "backend.owasp.logging",
          "supports": "Kết hợp metric, log và trace theo câu hỏi điều tra",
          "coreIdeaIds": [
            "backend-distributed-failures.telemetry"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "Backend timeout, partial failure and observability",
      "sourceIds": [
        "backend.aws.timeouts-retries",
        "backend.aws.idempotent-apis",
        "backend.azure.retry",
        "backend.sre.cascading-failures",
        "backend.sre.overload",
        "backend.otel.observability-primer",
        "backend.sre.monitoring",
        "backend.owasp.logging"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "bash-advanced-automation",
    "title": "Bash Scripting Nâng cao: Tự động hóa & Xử lý Lỗi Bền vững",
    "summary": "Viết kịch bản shell Linux tự động hóa mạnh mẽ: Parameter expansion, Quản lý tín hiệu với trap, Xử lý lỗi an toàn và Subshells.",
    "content": {
      "scope": "Cấu hình Bash nghiêm ngặt (set -euo pipefail), Parameter expansions, Trap signals, Process substitution, Logging có cấu trúc.",
      "inScope": [
        "Áp dụng các cờ an toàn set -euo pipefail để dừng script ngay khi có lỗi phát sinh",
        "Bắt tín hiệu hệ thống (SIGINT, SIGTERM, EXIT) với trap để dọn dẹp tệp tạm thời an toàn",
        "Khai thác parameter expansion (${var:-default}, ${var//pattern/replace}) tránh gọi lệnh ngoài không cần thiết"
      ],
      "outOfScope": [
        "Lập trình kernel module bằng C"
      ],
      "outcomes": [
        {
          "id": "bash-advanced-automation.out.1",
          "description": "Viết kịch bản shell tự động hóa tin cậy, không bị lỗi âm thầm và có khả năng tự phục hồi khi gián đoạn."
        },
        {
          "id": "bash-advanced-automation.out.2",
          "description": "Tối ưu hóa hiệu năng kịch bản shell thông qua các tính năng tích hợp sẵn của Bash."
        }
      ],
      "coreIdeas": [
        {
          "id": "bash-advanced-automation.idea.defensive",
          "title": "Lập trình phòng thủ với Bash",
          "explanation": "Mặc định Bash sẽ tiếp tục chạy dù lệnh trước thất bại; thiết lập môi trường nghiêm ngặt giúp bảo vệ hệ thống khỏi các hành vi phá hủy ngoài ý muốn.",
          "sourceIds": [
            "src.official.bash"
          ],
          "outcomeIds": [
            "bash-advanced-automation.out.1"
          ]
        },
        {
          "id": "bash-advanced-automation.idea.trap",
          "title": "Thu dọn tài nguyên với lệnh Trap",
          "explanation": "Trap đảm bảo các tệp khóa và thư mục tạm thời luôn được xóa sạch khi kịch bản kết thúc, kể cả khi bị người dùng nhấn Ctrl+C ngắt đột ngột.",
          "sourceIds": [
            "src.official.bash"
          ],
          "outcomeIds": [
            "bash-advanced-automation.out.2"
          ]
        }
      ],
      "sourceIds": [
        "src.official.bash"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.bash",
          "supports": "Lập trình phòng thủ với Bash; Thu dọn tài nguyên với lệnh Trap",
          "coreIdeaIds": [
            "bash-advanced-automation.idea.defensive",
            "bash-advanced-automation.idea.trap"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Bash Scripting Nâng cao: Tự động hóa & Xử lý Lỗi Bền vững",
      "sourceIds": [
        "src.official.bash"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "bash-scripting-core",
    "title": "Lập trình Bash Script: Biến, Cấu trúc Điều khiển và Xử lý Lỗi an toàn",
    "summary": "Tự động hóa các tác vụ lặp đi lặp lại bằng Bash Scripting chuyên nghiệp, làm chủ luồng điều khiển, hàm và các cờ an toàn chống lỗi âm thầm.",
    "content": {
      "scope": "Bash scripting, Shebang, Variables, Conditionals (if, test, [[ ]]), Loops (for, while), Functions, Exit codes ($?), Strict mode (set -euo pipefail).",
      "inScope": [
        "Viết kịch bản tự động hóa sao lưu và bảo trì hệ thống",
        "Kiểm tra mã trạng thái trả về (Exit Codes) của lệnh",
        "Sử dụng chế độ an toàn nghiêm ngặt: set -euo pipefail",
        "Định nghĩa hàm và truyền tham số an toàn trong Bash"
      ],
      "outOfScope": [
        "Viết kernel driver module."
      ],
      "outcomes": [
        {
          "id": "bash.outcome.strict-mode",
          "description": "Luôn bắt đầu kịch bản Bash với `set -euo pipefail` để kịch bản dừng ngay lập tức khi gặp lỗi thay vì tiếp tục chạy gây thảm họa."
        },
        {
          "id": "bash.outcome.automation",
          "description": "Tự động hóa các tác vụ bảo trì định kỳ có ghi log và gửi thông báo lỗi chuẩn xác."
        }
      ],
      "coreIdeas": [
        {
          "id": "bash.strict-mode-safety",
          "title": "`set -euo pipefail` biến Bash từ một công cụ mong manh thành một ngôn ngữ kịch bản an toàn",
          "explanation": "`-e` dừng script nếu có lệnh lỗi, `-u` báo lỗi nếu dùng biến chưa khai báo, `-o pipefail` đảm bảo lỗi ở bất kỳ bước nào trong đường ống pipeline đều không bị che giấu.",
          "sourceIds": [
            "src.official.bash"
          ],
          "outcomeIds": [
            "bash.outcome.strict-mode"
          ]
        },
        {
          "id": "bash.exit-codes",
          "title": "Mọi lệnh trên Linux đều trả về một mã số nguyên từ 0 đến 255 biểu thị kết quả",
          "explanation": "Giá trị `0` đại diện cho thành công, bất kỳ giá trị nào khác `0` đều là lỗi. Kiểm tra `$?` hoặc dùng toán tử `&&` và `||` để kiểm soát luồng thực thi thông minh.",
          "sourceIds": [
            "src.official.bash"
          ],
          "outcomeIds": [
            "bash.outcome.automation"
          ]
        }
      ],
      "sourceIds": [
        "src.official.bash"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.bash",
          "supports": "`set -euo pipefail` biến Bash từ một công cụ mong manh thành một ngôn ngữ kịch bản an toàn; Mọi lệnh trên Linux đều trả về một mã số nguyên từ 0 đến 255 biểu thị kết quả",
          "coreIdeaIds": [
            "bash.strict-mode-safety",
            "bash.exit-codes"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Lập trình Bash Script: Biến, Cấu trúc Điều khiển và Xử lý Lỗi an toàn",
      "sourceIds": [
        "src.official.bash"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "cicd-fundamentals",
    "title": "Nền tảng CI/CD",
    "summary": "Thiết kế pipeline build, test, đóng gói, promotion và theo dõi thay đổi với artifact có thể truy nguyên cùng kiểm soát release an toàn.",
    "content": {
      "scope": "Nền tảng trung lập nhà cung cấp cho thực hành continuous integration và delivery từ thay đổi source tới production; phân biệt tự động hóa với chính sách triển khai.",
      "inScope": [
        "Version control và phản hồi build/test nhanh",
        "Artifact bất biến, promotion qua môi trường và cấu hình",
        "Chiến lược deploy, rollback, secret và quyền pipeline",
        "Cấp credential cho job tối thiểu cần thiết, không đưa secret vào log, artifact, image hoặc pull request không tin cậy."
      ],
      "outOfScope": [
        "Tham chiếu YAML của CI vendor cụ thể",
        "Quản trị release toàn tổ chức",
        "Cơ chế rollout riêng của Kubernetes"
      ],
      "outcomes": [
        {
          "id": "cicd-fundamentals.outcome.secrets",
          "description": "Cấp credential cho job tối thiểu cần thiết, không đưa secret vào log, artifact, image hoặc pull request không tin cậy."
        }
      ],
      "coreIdeas": [
        {
          "id": "cicd.secrets.boundary",
          "title": "Secret thuộc ranh giới job, không thuộc source",
          "explanation": "Chỉ cung cấp secret ở bước cần dùng, giới hạn token theo repository/environment và tránh in giá trị dù lệnh thất bại. Pull request từ fork là nguồn input không tin cậy; không cấp credential có quyền ghi vào job chạy mã của họ. Khi có nghi ngờ lộ secret, thu hồi và phát hành lại thay vì chỉ xóa log.",
          "sourceIds": [
            "backend.github-actions.secrets"
          ],
          "outcomeIds": [
            "cicd-fundamentals.outcome.secrets"
          ]
        }
      ],
      "sourceIds": [
        "backend.github-actions.secrets"
      ],
      "granularityRationale": "Xác minh build, promotion artifact, an toàn release và trust pipeline tạo thành năng lực delivery thống nhất qua nhiều stack. YAML vendor và điều khiển orchestrator thuộc phần tham khảo riêng.",
      "reviewQuestionRationale": "Câu hỏi kiểm tra giới hạn bằng chứng, provenance artifact, phục hồi và trust boundary—các yếu tố định nghĩa delivery an toàn.",
      "learningReferences": [
        {
          "sourceId": "backend.github-actions.secrets",
          "supports": "Secret thuộc ranh giới job, không thuộc source",
          "coreIdeaIds": [
            "cicd.secrets.boundary"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng CI/CD",
      "sourceIds": [
        "backend.github-actions.secrets"
      ],
      "accessedAt": "2026-10-10",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "cicd-pipeline-design",
    "title": "Thiết kế Quy trình CI/CD Hiện đại: GitHub Actions và GitLab CI",
    "summary": "Tự động hóa toàn bộ vòng đời phát triển: linting, unit tests, build container, lưu trữ artifact và triển khai tự động.",
    "content": {
      "scope": "CI/CD Pipelines, GitHub Actions workflows, triggers, runners, matrix builds, caching dependencies, secrets protection.",
      "inScope": [
        "Xây dựng workflow tự động kích hoạt khi có Pull Request",
        "Tăng tốc độ chạy job bằng cách cache thư mục npm/maven/pip",
        "Chạy kiểm thử song song đa phiên bản hệ điều hành với Matrix strategy",
        "Quản lý an toàn các API keys và deploy keys qua GitHub Secrets"
      ],
      "outOfScope": [
        "Tự vận hành hệ thống Jenkins master-worker vật lý cũ."
      ],
      "outcomes": [
        {
          "id": "cicd.outcome.pipeline",
          "description": "Thiết kế quy trình CI tự động chặn merge nếu có bất kỳ bài test nào bị lỗi hoặc code style không đạt chuẩn."
        },
        {
          "id": "cicd.outcome.caching",
          "description": "Chọn cache key theo môi trường và lockfile, phân biệt cache hit/miss và đo thời gian pipeline; không hứa mức tăng tốc cố định."
        }
      ],
      "coreIdeas": [
        {
          "id": "cicd.fast-feedback",
          "title": "Mục tiêu số một của CI là cung cấp phản hồi nhanh nhất có thể cho lập trình viên",
          "explanation": "Nếu pipeline mất 30 phút để chạy, lập trình viên sẽ mất tập trung. Cần chia nhỏ các bài test nhanh chạy trước, chạy song song các job độc lập và tận dụng bộ đệm (cache) triệt để.",
          "sourceIds": [
            "backend.github-actions.cache"
          ],
          "outcomeIds": [
            "cicd.outcome.pipeline"
          ]
        },
        {
          "id": "cicd.secret-hygiene",
          "title": "Tuyệt đối không bao giờ hardcode credentials hay in token ra màn hình log",
          "explanation": "Luôn nạp thông tin nhạy cảm qua Secret Store của hệ thống CI và hạn chế tối đa quyền hạn của các token tự động sinh ra trong quá trình chạy.",
          "sourceIds": [
            "backend.github-actions.secrets"
          ],
          "outcomeIds": [
            "cicd.outcome.pipeline"
          ]
        },
        {
          "id": "cicd.dependency-cache",
          "title": "Cache dependency phải có identity và fallback",
          "explanation": "Ví dụ key gồm runner OS và hash lockfile giúp tránh dùng cache của bộ dependency khác. Cache hit khôi phục path đã lưu; cache miss vẫn phải cài dependency và job thành công mới tạo cache mới. restore-keys có thể khớp cache cũ nên luôn chạy bước install để đối chiếu lockfile. Cache khác artifact phát hành, không lưu token hoặc credential trong path được cache. Đo thời gian download/install trước và sau; lợi ích phụ thuộc hit rate và chi phí khôi phục.",
          "sourceIds": [
            "backend.github-actions.cache"
          ],
          "outcomeIds": [
            "cicd.outcome.caching"
          ]
        }
      ],
      "sourceIds": [
        "backend.github-actions.cache",
        "backend.github-actions.secrets"
      ],
      "learningReferences": [
        {
          "sourceId": "backend.github-actions.cache",
          "supports": "Mục tiêu số một của CI là cung cấp phản hồi nhanh nhất có thể cho lập trình viên; Cache dependency phải có identity và fallback",
          "coreIdeaIds": [
            "cicd.fast-feedback",
            "cicd.dependency-cache"
          ]
        },
        {
          "sourceId": "backend.github-actions.secrets",
          "supports": "Tuyệt đối không bao giờ hardcode credentials hay in token ra màn hình log",
          "coreIdeaIds": [
            "cicd.secret-hygiene"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Thiết kế Quy trình CI/CD Hiện đại: GitHub Actions và GitLab CI",
      "sourceIds": [
        "backend.github-actions.cache",
        "backend.github-actions.secrets"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "cloud-fundamentals",
    "title": "Nền tảng Cloud",
    "summary": "Suy luận về mô hình dịch vụ cloud, shared responsibility, identity, mạng, elasticity, resilience, chi phí và đánh đổi khi dùng dịch vụ managed.",
    "content": {
      "scope": "Nền tảng trung lập nhà cung cấp để sử dụng cloud có trách nhiệm; ví dụ nhà cung cấp chỉ làm tham khảo, không phải lựa chọn bắt buộc hay danh mục sản phẩm.",
      "inScope": [
        "Ranh giới trách nhiệm IaaS/PaaS/SaaS",
        "Identity, mức phơi lộ mạng, elasticity và availability cơ bản",
        "Quan sát chi phí, resilience và đánh đổi dịch vụ managed"
      ],
      "outOfScope": [
        "Luyện thi chứng chỉ nhà cung cấp",
        "Cài đặt chi tiết landing zone tài khoản",
        "Nội bộ orchestration cloud-native"
      ],
      "outcomes": [
        {
          "id": "cloud-fundamentals.outcome.1",
          "description": "Giải thích shared responsibility và mô hình dịch vụ"
        },
        {
          "id": "cloud-fundamentals.outcome.2",
          "description": "Xác định ranh giới identity và mạng"
        },
        {
          "id": "cloud-fundamentals.outcome.3",
          "description": "Cân bằng availability, resilience và chi phí"
        },
        {
          "id": "cloud-fundamentals.outcome.4",
          "description": "Chọn phần trách nhiệm managed hay tự quản có chủ đích"
        }
      ],
      "coreIdeas": [
        {
          "id": "cloud.models",
          "title": "Mô hình dịch vụ và trách nhiệm chung",
          "explanation": "IaaS, PaaS và SaaS phân chia mức quản lý giữa khách hàng với nhà cung cấp theo các lớp khác nhau. Dịch vụ managed chuyển giao một số công việc nhưng không xóa trách nhiệm cấu hình quyền, dữ liệu và cách dùng an toàn.",
          "sourceIds": [
            "src.aws_well"
          ],
          "outcomeIds": [
            "cloud-fundamentals.outcome.1"
          ]
        },
        {
          "id": "cloud.identity",
          "title": "Identity và mức phơi lộ mạng",
          "explanation": "Workload nên dùng identity riêng với quyền ngắn hạn và phạm vi nhỏ thay vì credential dùng chung lâu dài. Ranh giới mạng xác định đường truy cập nhưng không thay thế authorization; tài nguyên private vẫn cần kiểm tra danh tính và quyền.",
          "sourceIds": [
            "src.aws_well"
          ],
          "outcomeIds": [
            "cloud-fundamentals.outcome.2"
          ]
        },
        {
          "id": "cloud.elasticity",
          "title": "Elasticity và giới hạn tài nguyên",
          "explanation": "Autoscaling điều chỉnh số tài nguyên theo tín hiệu, nhưng cần giới hạn, quota và kiểm soát chi phí. Tăng instance không giải quyết được dependency nghẽn hoặc dữ liệu chia sẻ bị giới hạn; cấu hình scale cần đo theo tải và đặc tính hệ thống.",
          "sourceIds": [
            "src.aws_well"
          ],
          "outcomeIds": [
            "cloud-fundamentals.outcome.3"
          ]
        },
        {
          "id": "cloud.resilience",
          "title": "Availability, failure domain và phục hồi",
          "explanation": "Resilience chuẩn bị cho lỗi thành phần hoặc vùng bằng dự phòng, phát hiện, chuyển đổi và khôi phục đã kiểm thử. RPO mô tả lượng dữ liệu có thể mất; RTO mô tả thời gian mục tiêu để khôi phục. Backup chưa được phục hồi thử thì chưa có bằng chứng phục hồi.",
          "sourceIds": [
            "src.aws_well",
            "src.perf"
          ],
          "outcomeIds": [
            "cloud-fundamentals.outcome.4"
          ]
        },
        {
          "id": "cloud.cost",
          "title": "Chi phí là thuộc tính vận hành",
          "explanation": "Chi phí phụ thuộc mức sử dụng, tài nguyên nhàn rỗi, lưu trữ, egress và cách scale. Gắn chi phí với đơn vị công việc hoàn thành giúp so sánh lựa chọn kiến trúc; ngưỡng cảnh báo và owner cần đi cùng dự báo.",
          "sourceIds": [
            "src.aws_well"
          ],
          "outcomeIds": [
            "cloud-fundamentals.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "src.aws_well",
        "src.perf"
      ],
      "granularityRationale": "Dịch vụ cloud, trách nhiệm, identity, resilience và chi phí tạo nền tảng trung lập được nhiều vai trò sử dụng. Danh mục sản phẩm và landing zone chi tiết có phạm vi riêng.",
      "reviewQuestionRationale": "Câu hỏi kiểm tra đánh đổi và ranh giới trách nhiệm, không yêu cầu nhớ tên sản phẩm của nhà cung cấp.",
      "learningReferences": [
        {
          "sourceId": "src.aws_well",
          "supports": "Mô hình dịch vụ và trách nhiệm chung; Identity và mức phơi lộ mạng; Elasticity và giới hạn tài nguyên; Availability, failure domain và phục hồi; Chi phí là thuộc tính vận hành",
          "coreIdeaIds": [
            "cloud.models",
            "cloud.identity",
            "cloud.elasticity",
            "cloud.resilience",
            "cloud.cost"
          ]
        },
        {
          "sourceId": "src.perf",
          "supports": "Availability, failure domain và phục hồi",
          "coreIdeaIds": [
            "cloud.resilience"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng Cloud",
      "sourceIds": [
        "src.aws_well",
        "src.perf"
      ],
      "accessedAt": "2026-10-09",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "cpp-memory-management",
    "title": "Quản lý bộ nhớ và RAII trong C++",
    "summary": "Làm chủ vòng đời tài nguyên, con trỏ con trỏ thô, smart pointers và nguyên lý RAII để tránh rò rỉ bộ nhớ.",
    "content": {
      "scope": "Stack vs Heap allocation, Destructors, RAII pattern, std::unique_ptr, std::shared_ptr, std::weak_ptr.",
      "inScope": [
        "Cơ chế RAII: Resource Acquisition Is Initialization",
        "Sở hữu độc quyền với std::unique_ptr",
        "Sở hữu chia sẻ và đếm tham chiếu với std::shared_ptr",
        "Phá vỡ vòng tròn tham chiếu với std::weak_ptr"
      ],
      "outOfScope": [
        "Tự viết custom memory pool allocator."
      ],
      "outcomes": [
        {
          "id": "cpp-memory.outcome.raii",
          "description": "Đóng gói mọi tài nguyên hệ thống (file, mutex, memory) vào class để tự động thu hồi khi ra khỏi scope."
        },
        {
          "id": "cpp-memory.outcome.smart-pointers",
          "description": "Thay thế hoàn toàn con trỏ thô bằng con trỏ thông minh hiện đại để ngăn rò rỉ bộ nhớ."
        }
      ],
      "coreIdeas": [
        {
          "id": "cpp.raii",
          "title": "RAII gắn liền việc thu hồi tài nguyên với thời điểm hủy đối tượng",
          "explanation": "Trong C++, destructor được gọi tự động khi biến stack ra khỏi phạm vi kể cả khi ném exception. Khởi tạo tài nguyên trong constructor và giải phóng trong destructor giúp code chống rò rỉ an toàn.",
          "sourceIds": [
            "src.official.cpp"
          ],
          "outcomeIds": [
            "cpp-memory.outcome.raii"
          ]
        },
        {
          "id": "cpp.smart-pointers",
          "title": "Con trỏ thông minh thể hiện ngữ nghĩa sở hữu rõ ràng",
          "explanation": "`std::unique_ptr` không cho phép copy, thể hiện quyền sở hữu duy nhất với zero overhead. `std::shared_ptr` sử dụng control block đếm tham chiếu khi nhiều đối tượng cùng chia sẻ dữ liệu.",
          "sourceIds": [
            "src.official.cpp"
          ],
          "outcomeIds": [
            "cpp-memory.outcome.smart-pointers"
          ]
        }
      ],
      "sourceIds": [
        "src.official.cpp"
      ],
      "examples": [
        {
          "title": "Quản lý tài nguyên an toàn ngoại lệ với std::unique_ptr và RAII",
          "explanation": "Bộ nhớ heap được tự động giải phóng ngay khi con trỏ ra khỏi phạm vi hàm, kể cả khi có ngoại lệ ném ra.",
          "code": "void process_transaction() {\n    auto connection = std::make_unique<DbConnection>(\"prod_db\");\n    connection->execute(\"UPDATE accounts SET balance = balance - 100\");\n    // Nếu ném exception tại đây, connection destructor vẫn tự động dọn dẹp vùng nhớ\n}",
          "language": "cpp",
          "expectedResult": "Không bị rò rỉ tài nguyên (resource leak) khi có exception xảy ra."
        }
      ],
      "reviewQuestions": [
        {
          "id": "cpp-memory-management.q1",
          "prompt": "Sự khác biệt căn bản về chi phí hiệu năng (overhead) giữa `std::unique_ptr` và `std::shared_ptr` trong C++ là gì?",
          "options": [
            "`std::unique_ptr` có chi phí kích thước và thời gian bằng đúng con trỏ thô (zero-overhead), trong khi `std::shared_ptr` đòi hỏi thêm một Control Block trên heap và các thao tác nguyên tử (atomic operations) để đếm tham chiếu",
            "`std::unique_ptr` chậm hơn vì phải duyệt qua bảng con trỏ toàn cục để kiểm tra tính duy nhất",
            "Cả hai con trỏ đều có chi phí runtime giống nhau vì cùng dựa trên Garbage Collector",
            "`std::shared_ptr` nhẹ hơn vì các con trỏ cùng chia sẻ một địa chỉ trên stack mà không cần cấp phát heap"
          ],
          "correctOption": 0,
          "answer": "`std::unique_ptr` có chi phí kích thước và thời gian bằng đúng con trỏ thô (zero-overhead), trong khi `std::shared_ptr` đòi hỏi thêm một Control Block trên heap và các thao tác nguyên tử (atomic operations) để đếm tham chiếu.",
          "explanation": "`std::unique_ptr` chỉ lưu giữ duy nhất địa chỉ con trỏ thô, việc move quyền sở hữu là thao tác gán con trỏ đơn giản không tốn thêm byte nhớ nào. `std::shared_ptr` buộc phải tạo Control Block chứa strong reference count, weak reference count và custom deleter, mỗi lần copy/destroy đều thực hiện atomic increment/decrement gây overhead đáng kể.",
          "coreIdeaIds": [
            "cpp.smart-pointers"
          ]
        }
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.cpp",
          "supports": "RAII gắn liền việc thu hồi tài nguyên với thời điểm hủy đối tượng; Con trỏ thông minh thể hiện ngữ nghĩa sở hữu rõ ràng",
          "coreIdeaIds": [
            "cpp.raii",
            "cpp.smart-pointers"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Quản lý bộ nhớ và RAII trong C++",
      "sourceIds": [
        "src.official.cpp"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "cpp-modern-features",
    "title": "Tính năng C++ hiện đại: Move Semantics, Lambda và STL",
    "summary": "Tối ưu hóa hiệu năng bằng rvalue references, move constructor, biểu thức lambda và thư viện chuẩn STL containers.",
    "content": {
      "scope": "C++11/C++20: rvalue references, std::move, Rule of 5, lambdas, std::vector, std::unordered_map.",
      "inScope": [
        "Rvalue references và move semantics",
        "Quy tắc 5: Destructor, Copy/Move Constructor/Assignment",
        "Cú pháp lambda và capture clause",
        "Sử dụng STL containers và thuật toán song song"
      ],
      "outOfScope": [
        "Template metaprogramming nâng cao với SFINAE hoặc Concepts."
      ],
      "outcomes": [
        {
          "id": "cpp-modern.outcome.move",
          "description": "Áp dụng move semantics để chuyển giao tài nguyên không tốn chi phí sao chép sâu (deep copy)."
        },
        {
          "id": "cpp-modern.outcome.stl",
          "description": "Chọn đúng cấu trúc dữ liệu STL (vector, map, unordered_map) theo độ phức tạp thuật toán."
        }
      ],
      "coreIdeas": [
        {
          "id": "cpp.move-semantics",
          "title": "Move semantics chuyển giao quyền sở hữu con trỏ thay vì nhân bản dữ liệu",
          "explanation": "Với các đối tượng lớn như vector hay string, `std::move` ép kiểu sang rvalue reference, cho phép move constructor \"đánh cắp\" con trỏ bên trong đối tượng tạm thời, đạt hiệu năng vượt trội.",
          "sourceIds": [
            "src.official.cpp"
          ],
          "outcomeIds": [
            "cpp-modern.outcome.move"
          ]
        },
        {
          "id": "cpp.rule-of-five",
          "title": "Quy tắc số 5 định hình hành vi sao chép và di chuyển của class",
          "explanation": "Nếu một class tự định nghĩa destructor để dọn dẹp tài nguyên, nó phải định nghĩa hoặc xóa cả 5 phương thức: Destructor, Copy Constructor, Copy Assignment, Move Constructor, Move Assignment.",
          "sourceIds": [
            "src.official.cpp"
          ],
          "outcomeIds": [
            "cpp-modern.outcome.stl"
          ]
        }
      ],
      "sourceIds": [
        "src.official.cpp"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.cpp",
          "supports": "Move semantics chuyển giao quyền sở hữu con trỏ thay vì nhân bản dữ liệu; Quy tắc số 5 định hình hành vi sao chép và di chuyển của class",
          "coreIdeaIds": [
            "cpp.move-semantics",
            "cpp.rule-of-five"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Tính năng C++ hiện đại: Move Semantics, Lambda và STL",
      "sourceIds": [
        "src.official.cpp"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "cryptography-foundations",
    "title": "Nền tảng Mật mã học: Mã hóa Đối xứng, Bất đối xứng, Băm và Chữ ký số",
    "summary": "Nắm vững các thuật toán mật mã tiêu chuẩn: AES-GCM, RSA, ECC, hàm băm SHA-256, HMAC, chữ ký số và hạ tầng khóa công khai (PKI).",
    "content": {
      "scope": "Symmetric encryption (AES-256), Asymmetric encryption (RSA, ECC), Cryptographic hash functions, Salts, HMAC, Digital Signatures, PKI, Certificates.",
      "inScope": [
        "Phân biệt mã hóa đối xứng (nhanh, khóa chung) và bất đối xứng (an toàn, cặp khóa công khai/bí mật)",
        "Lưu trữ mật khẩu an toàn với hàm băm chậm có Salt (Argon2, bcrypt)",
        "Bảo vệ tính toàn vẹn thông điệp với HMAC",
        "Cơ chế hoạt động của chứng chỉ số SSL/TLS và Certificate Authority (CA)"
      ],
      "outOfScope": [
        "Thiết kế thuật toán mật mã kháng lượng tử tùy biến."
      ],
      "outcomes": [
        {
          "id": "crypto.outcome.passwords",
          "description": "Lưu trữ mật khẩu người dùng đúng chuẩn an toàn bằng thuật toán băm chậm có Salt tự động như bcrypt hoặc Argon2id."
        },
        {
          "id": "crypto.outcome.asymmetric",
          "description": "Ứng dụng cặp khóa công khai và bí mật để ký số và xác minh tính toàn vẹn của dữ liệu truyền qua mạng."
        }
      ],
      "coreIdeas": [
        {
          "id": "crypto.never-roll-your-own",
          "title": "Tuyệt đối không bao giờ tự chế thuật toán mã hóa của riêng bạn",
          "explanation": "Luôn sử dụng các thư viện chuẩn mực đã qua hàng thập kỷ kiểm thử và đánh giá bảo mật quốc tế (như OpenSSL, libsodium). Việc tự viết mã hóa gần như chắc chắn sẽ để lại các lỗ hổng chí mạng.",
          "sourceIds": [
            "src.official.nist-cybersecurity"
          ],
          "outcomeIds": [
            "crypto.outcome.passwords"
          ]
        },
        {
          "id": "crypto.hash-vs-encrypt",
          "title": "Hàm băm là đường một chiều không thể đảo ngược; Mã hóa là hai chiều có thể giải mã được",
          "explanation": "Mật khẩu phải được băm (hashing) bằng các thuật toán có độ trễ tính toán cố ý để chống tấn công brute-force phần cứng. Dữ liệu nhạy cảm cần đọc lại (như số thẻ) mới dùng mã hóa (encryption).",
          "sourceIds": [
            "src.official.nist-cybersecurity"
          ],
          "outcomeIds": [
            "crypto.outcome.asymmetric"
          ]
        }
      ],
      "sourceIds": [
        "src.official.nist-cybersecurity"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.nist-cybersecurity",
          "supports": "Tuyệt đối không bao giờ tự chế thuật toán mã hóa của riêng bạn; Hàm băm là đường một chiều không thể đảo ngược; Mã hóa là hai chiều có thể giải mã được",
          "coreIdeaIds": [
            "crypto.never-roll-your-own",
            "crypto.hash-vs-encrypt"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng Mật mã học: Mã hóa Đối xứng, Bất đối xứng, Băm và Chữ ký số",
      "sourceIds": [
        "src.official.nist-cybersecurity"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "csharp-async-threading",
    "title": "Bất đồng bộ trong C#: Async/Await và Task-based Asynchronous Pattern (TAP)",
    "summary": "Xây dựng ứng dụng .NET phản hồi nhanh, không block luồng UI hoặc ASP.NET thread pool bằng Task và async/await.",
    "content": {
      "scope": "Task, Task<T>, async/await, SynchronizationContext, CancellationToken, ValueTask.",
      "inScope": [
        "Cơ chế hoạt động của async/await state machine",
        "Tránh deadlock với ConfigureAwait(false)",
        "Truyền CancellationToken xử lý hủy tác vụ",
        "Phân biệt CPU-bound (Task.Run) và I/O-bound async"
      ],
      "outOfScope": [
        "Thread affinity trong Windows Forms cũ, custom TaskScheduler."
      ],
      "outcomes": [
        {
          "id": "csharp-async.outcome.nonblocking",
          "description": "Viết phương thức async giải phóng thread pool worker trong khi chờ đợi I/O mạng hoặc database."
        },
        {
          "id": "csharp-async.outcome.cancellation",
          "description": "Lồng ghép CancellationToken vào mọi API bất đồng bộ để chấm dứt tác vụ khi client timeout."
        }
      ],
      "coreIdeas": [
        {
          "id": "cs.async-state-machine",
          "title": "Trình biên dịch C# biên dịch phương thức async thành một state machine",
          "explanation": "Khi gặp từ khóa `await`, phương thức nhả thread hiện tại về lại thread pool và đăng ký continuation callback khi Task hoàn tất, tối ưu hóa triệt để số lượng thread trong hệ thống.",
          "sourceIds": [
            "src.official.csharp"
          ],
          "outcomeIds": [
            "csharp-async.outcome.nonblocking"
          ]
        },
        {
          "id": "cs.cancellation-token",
          "title": "CancellationToken cung cấp cơ chế hủy tác vụ hợp tác (cooperative cancellation)",
          "explanation": "Tác vụ định kỳ kiểm tra `token.ThrowIfCancellationRequested()` để dừng xử lý ngay khi nhận yêu cầu hủy, tránh lãng phí tài nguyên CPU và kết nối database.",
          "sourceIds": [
            "src.official.csharp"
          ],
          "outcomeIds": [
            "csharp-async.outcome.cancellation"
          ]
        }
      ],
      "sourceIds": [
        "src.official.csharp"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.csharp",
          "supports": "Trình biên dịch C# biên dịch phương thức async thành một state machine; CancellationToken cung cấp cơ chế hủy tác vụ hợp tác (cooperative cancellation)",
          "coreIdeaIds": [
            "cs.async-state-machine",
            "cs.cancellation-token"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Bất đồng bộ trong C#: Async/Await và Task-based Asynchronous Pattern (TAP)",
      "sourceIds": [
        "src.official.csharp"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "csharp-language-fundamentals",
    "title": "Nền tảng ngôn ngữ C#: Kiểu dữ liệu, Hướng đối tượng và LINQ",
    "summary": "Nắm vững cú pháp C#, hệ thống kiểu mạnh, record types, pattern matching và truy vấn dữ liệu khai báo với LINQ.",
    "content": {
      "scope": "C# syntax, OOP, Value types vs Reference types, Nullable reference types, Records, LINQ to Objects.",
      "inScope": [
        "Structs vs Classes và cơ chế boxing/unboxing",
        "Bất biến với record và record struct",
        "Truy vấn dữ liệu khai báo với LINQ (Select, Where, GroupBy)",
        "Nullable reference types ngăn chặn NullReferenceException"
      ],
      "outOfScope": [
        "Reflection nâng cao, unsafe code C#."
      ],
      "outcomes": [
        {
          "id": "csharp-basics.outcome.linq",
          "description": "Viết truy vấn LINQ xử lý danh sách dữ liệu có thứ tự, lọc và gom nhóm theo phong cách declarative."
        },
        {
          "id": "csharp-basics.outcome.records",
          "description": "Tạo immutable data transfer objects (DTO) bằng cú pháp record cô đọng."
        }
      ],
      "coreIdeas": [
        {
          "id": "cs.linq-declarative",
          "title": "LINQ chuyển đổi thao tác vòng lặp mệnh lệnh sang truy vấn khai báo",
          "explanation": "LINQ cung cấp cú pháp thống nhất cho việc lọc, sắp xếp và biến đổi dữ liệu trên Collections, SQL hay XML. Cơ chế deferred execution giúp câu truy vấn chỉ thực thi khi dữ liệu được lặp qua.",
          "sourceIds": [
            "src.official.csharp"
          ],
          "outcomeIds": [
            "csharp-basics.outcome.linq"
          ]
        },
        {
          "id": "cs.records-immutability",
          "title": "Record trong C# cung cấp ngữ nghĩa so sánh theo giá trị và tính bất biến",
          "explanation": "Record tự động sinh các phương thức Equals, GetHashCode so sánh theo từng trường dữ liệu thay vì theo địa chỉ con trỏ, rất lý tưởng cho các thông điệp sự kiện và DTO.",
          "sourceIds": [
            "src.official.csharp"
          ],
          "outcomeIds": [
            "csharp-basics.outcome.records"
          ]
        }
      ],
      "sourceIds": [
        "src.official.csharp"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.csharp",
          "supports": "LINQ chuyển đổi thao tác vòng lặp mệnh lệnh sang truy vấn khai báo; Record trong C# cung cấp ngữ nghĩa so sánh theo giá trị và tính bất biến",
          "coreIdeaIds": [
            "cs.linq-declarative",
            "cs.records-immutability"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng ngôn ngữ C#: Kiểu dữ liệu, Hướng đối tượng và LINQ",
      "sourceIds": [
        "src.official.csharp"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "css-modern-layouts",
    "title": "Bố cục CSS hiện đại: Flexbox, Grid và Box Model",
    "summary": "Thành thạo mô hình hộp, sắp xếp một chiều với Flexbox và bố cục hai chiều đa khung hình với CSS Grid.",
    "content": {
      "scope": "CSS Box Model, Flexbox (axes, alignment), CSS Grid (template-columns, areas, gap), Subgrid.",
      "inScope": [
        "Box-sizing: border-box và margin collapse",
        "Flexbox trục chính (main axis) và trục phụ (cross axis)",
        "Grid 2 chiều: grid-template-columns với đơn vị fr",
        "Canh giữa và phân bố khoảng cách với gap"
      ],
      "outOfScope": [
        "CSS 3D transforms phức tạp, WebGL layout."
      ],
      "outcomes": [
        {
          "id": "css-layouts.outcome.flexbox",
          "description": "Tạo thanh điều hướng, thẻ card và bố cục hàng/cột linh hoạt tự co giãn bằng Flexbox."
        },
        {
          "id": "css-layouts.outcome.grid",
          "description": "Thiết kế bố cục trang web hoàn chỉnh đa cột bằng CSS Grid không cần phụ thuộc framework."
        }
      ],
      "coreIdeas": [
        {
          "id": "css.box-model",
          "title": "box-sizing: border-box giúp kích thước phần tử bao gồm cả padding và border",
          "explanation": "Đặt border-box toàn cục giúp việc tính toán chiều rộng, chiều cao trở nên trực quan, không bị vỡ layout khi thêm viền hoặc khoảng đệm.",
          "sourceIds": [
            "src.official.css"
          ],
          "outcomeIds": [
            "css-layouts.outcome.flexbox"
          ]
        },
        {
          "id": "css.flex-vs-grid",
          "title": "Flexbox dành cho bố cục một chiều; Grid dành cho bố cục hai chiều",
          "explanation": "Dùng Flexbox khi muốn sắp xếp nội dung theo dòng hoặc theo cột độc lập. Dùng Grid khi muốn các phần tử căn chỉnh thẳng hàng theo cả hàng ngang và cột dọc đồng thời.",
          "sourceIds": [
            "src.official.css"
          ],
          "outcomeIds": [
            "css-layouts.outcome.grid"
          ]
        }
      ],
      "sourceIds": [
        "src.official.css"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.css",
          "supports": "box-sizing: border-box giúp kích thước phần tử bao gồm cả padding và border; Flexbox dành cho bố cục một chiều; Grid dành cho bố cục hai chiều",
          "coreIdeaIds": [
            "css.box-model",
            "css.flex-vs-grid"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Bố cục CSS hiện đại: Flexbox, Grid và Box Model",
      "sourceIds": [
        "src.official.css"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "css-responsive-media",
    "title": "Thiết kế Web thích ứng: Media Queries, CSS Variables và Viewport Units",
    "summary": "Tạo giao diện tương thích mọi kích thước màn hình điện thoại, tablet, desktop bằng media queries và biến CSS.",
    "content": {
      "scope": "Responsive Web Design, Mobile-first approach, Media queries, CSS Custom Properties (Variables), clamp().",
      "inScope": [
        "Chiến lược Mobile-first với min-width queries",
        "Sử dụng CSS Custom Properties để tạo theme (dark/light)",
        "Typography co giãn linh hoạt bằng hàm clamp()",
        "Hình ảnh thích ứng với max-width: 100%"
      ],
      "outOfScope": [
        "Thiết kế theme cho thiết bị gập chuyên biệt dual-screen."
      ],
      "outcomes": [
        {
          "id": "css-responsive.outcome.mobile-first",
          "description": "Viết CSS theo hướng Mobile-first giúp tối ưu dung lượng và trải nghiệm trên thiết bị di động."
        },
        {
          "id": "css-responsive.outcome.variables",
          "description": "Tổ chức hệ thống design tokens (màu sắc, spacing) qua CSS Custom Properties."
        }
      ],
      "coreIdeas": [
        {
          "id": "css.mobile-first",
          "title": "Mobile-first bắt đầu từ giao diện đơn giản nhất cho màn hình nhỏ",
          "explanation": "Viết CSS mặc định cho di động, sau đó dùng `@media (min-width: ...)` để mở rộng giao diện khi màn hình lớn hơn. Cách này giúp code gọn hơn và tăng tốc độ tải trên mạng 3G/4G.",
          "sourceIds": [
            "src.official.css"
          ],
          "outcomeIds": [
            "css-responsive.outcome.mobile-first"
          ]
        },
        {
          "id": "css.variables-theming",
          "title": "CSS Variables cho phép thay đổi theme trong thời gian chạy",
          "explanation": "Định nghĩa biến màu sắc ở `:root`, sau đó ghi đè biến đó ở `[data-theme=\"dark\"]`. Toàn bộ giao diện sẽ chuyển đổi tức thì mà không cần nạp lại file CSS mới.",
          "sourceIds": [
            "src.official.css"
          ],
          "outcomeIds": [
            "css-responsive.outcome.variables"
          ]
        }
      ],
      "sourceIds": [
        "src.official.css"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.css",
          "supports": "Mobile-first bắt đầu từ giao diện đơn giản nhất cho màn hình nhỏ; CSS Variables cho phép thay đổi theme trong thời gian chạy",
          "coreIdeaIds": [
            "css.mobile-first",
            "css.variables-theming"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Thiết kế Web thích ứng: Media Queries, CSS Variables và Viewport Units",
      "sourceIds": [
        "src.official.css"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "cybersecurity-core",
    "title": "Nguyên lý An toàn Thông tin: Tam giác CIA, Mô hình Đe dọa và Phòng thủ Chiều sâu",
    "summary": "Hiểu các trụ cột bảo mật cốt lõi: Tính bảo mật (Confidentiality), Tính toàn vẹn (Integrity), Tính khả dụng (Availability), mô hình hóa mối đe dọa STRIDE và phòng thủ nhiều lớp.",
    "content": {
      "scope": "CIA Triad, STRIDE threat modeling, Attack surfaces, Defense in depth, Least privilege, Zero Trust architecture.",
      "inScope": [
        "Phân tích ba yếu tố của tam giác CIA",
        "Xác định bề mặt tấn công của hệ thống",
        "Áp dụng mô hình STRIDE để nhận diện rủi ro ngay từ khâu thiết kế",
        "Chiến lược phòng thủ theo chiều sâu (Defense-in-depth) và nguyên tắc Không tin tưởng ai (Zero Trust)"
      ],
      "outOfScope": [
        "Kỹ thuật bẻ khóa phần cứng vật lý."
      ],
      "outcomes": [
        {
          "id": "sec-core.outcome.stride",
          "description": "Áp dụng mô hình STRIDE vào sơ đồ kiến trúc để nhận diện nguy cơ giả mạo danh tính, sửa đổi dữ liệu hay rò rỉ thông tin."
        },
        {
          "id": "sec-core.outcome.zero-trust",
          "description": "Thiết kế hệ thống theo triết lý Zero Trust: luôn xác thực, không bao giờ tin tưởng ngầm kể cả mạng nội bộ."
        }
      ],
      "coreIdeas": [
        {
          "id": "sec.defense-in-depth",
          "title": "Phòng thủ theo chiều sâu không bao giờ đặt cược sự an toàn vào một lớp bảo vệ duy nhất",
          "explanation": "Nếu tường lửa bị vượt qua, lớp xác thực phải chặn lại. Nếu xác thực bị lừa, lớp phân quyền phải giới hạn thiệt hại. Nếu dữ liệu bị đánh cắp, lớp mã hóa phải ngăn kẻ tấn công đọc được nội dung.",
          "sourceIds": [
            "src.official.nist-cybersecurity"
          ],
          "outcomeIds": [
            "sec-core.outcome.stride"
          ]
        },
        {
          "id": "sec.stride-framework",
          "title": "STRIDE phân loại mọi cuộc tấn công vào 6 nhóm nguy cơ kinh điển",
          "explanation": "Spoofing (Giả mạo), Tampering (Sửa đổi dữ liệu), Repudiation (Chối bỏ trách nhiệm), Information Disclosure (Lộ thông tin), Denial of Service (Từ chối dịch vụ), Elevation of Privilege (Leo thang đặc quyền).",
          "sourceIds": [
            "src.official.nist-cybersecurity"
          ],
          "outcomeIds": [
            "sec-core.outcome.zero-trust"
          ]
        }
      ],
      "sourceIds": [
        "src.official.nist-cybersecurity"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.nist-cybersecurity",
          "supports": "Phòng thủ theo chiều sâu không bao giờ đặt cược sự an toàn vào một lớp bảo vệ duy nhất; STRIDE phân loại mọi cuộc tấn công vào 6 nhóm nguy cơ kinh điển",
          "coreIdeaIds": [
            "sec.defense-in-depth",
            "sec.stride-framework"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nguyên lý An toàn Thông tin: Tam giác CIA, Mô hình Đe dọa và Phòng thủ Chiều sâu",
      "sourceIds": [
        "src.official.nist-cybersecurity"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "data-engineering-fundamentals",
    "title": "Nền tảng Data Engineering",
    "summary": "Thiết kế luồng dữ liệu đáng tin cậy từ nguồn tới dataset hữu ích qua chọn batch/stream, biến đổi, kiểm tra chất lượng, lineage và phục hồi.",
    "content": {
      "scope": "Nền tảng trung lập công nghệ về pipeline dữ liệu phân tích, gồm ingestion, transformation, ranh giới lưu trữ, chất lượng, orchestration và khả năng phục hồi.",
      "inScope": [
        "Nguồn, ingestion và đánh đổi batch/streaming",
        "Transformation, schema, quality check và lineage",
        "Idempotency, retry, backfill và monitoring"
      ],
      "outOfScope": [
        "API warehouse hoặc orchestrator cụ thể",
        "Nội bộ xử lý stream phân tán nâng cao",
        "Huấn luyện mô hình data science"
      ],
      "outcomes": [
        {
          "id": "data-engineering-fundamentals.outcome.1",
          "description": "Chọn batch hay streaming theo nhu cầu độ trễ và độ phức tạp"
        },
        {
          "id": "data-engineering-fundamentals.outcome.2",
          "description": "Làm transformation có thể tái lập và quan sát"
        },
        {
          "id": "data-engineering-fundamentals.outcome.3",
          "description": "Định nghĩa quality và freshness"
        },
        {
          "id": "data-engineering-fundamentals.outcome.4",
          "description": "Thiết kế retry, replay và backfill an toàn"
        }
      ],
      "coreIdeas": [
        {
          "id": "de.flow",
          "title": "Các bước pipeline và data contract",
          "explanation": "Pipeline đưa dữ liệu qua ingestion, biến đổi và xuất bản. Contract nêu schema, ý nghĩa, đơn vị, key và freshness để consumer hiểu cách dùng. Kiểm tra ở producer boundary giúp phát hiện sai lệch trước khi lan qua các bước sau.",
          "sourceIds": [
            "src.learn.de-ingestion",
            "postgresql.18.constraints"
          ],
          "outcomeIds": [
            "data-engineering-fundamentals.outcome.1"
          ]
        },
        {
          "id": "de.batchstream",
          "title": "Đánh đổi giữa batch và stream",
          "explanation": "Batch gom dữ liệu theo cửa sổ rồi xử lý; streaming xử lý liên tục để giảm độ trễ nhưng tăng độ phức tạp về ordering, state và vận hành. Chọn theo thời hạn dữ liệu cần có, chi phí và khả năng phục hồi thay vì chọn công nghệ theo xu hướng.",
          "sourceIds": [
            "src.learn.de-batchstream"
          ],
          "outcomeIds": [
            "data-engineering-fundamentals.outcome.2"
          ]
        },
        {
          "id": "de.quality",
          "title": "Chất lượng dữ liệu và lineage",
          "explanation": "Quality check biến giả định thành tín hiệu đo được như completeness, validity, uniqueness, integrity và freshness. Lineage cho biết dữ liệu đến từ nguồn và transform nào, hỗ trợ tìm tác động khi schema hoặc dữ liệu sai.",
          "sourceIds": [
            "src.learn.de-quality"
          ],
          "outcomeIds": [
            "data-engineering-fundamentals.outcome.3"
          ]
        },
        {
          "id": "de.replay",
          "title": "Idempotency, retry và backfill",
          "explanation": "Retry an toàn khi chạy lại không tạo output trùng hoặc mâu thuẫn. Stable key, phép biến đổi xác định và thay thế theo partition hỗ trợ tính chất đó. Backfill cần nêu khoảng ngày, version logic, phạm vi ghi và kế hoạch sửa hoặc rollback.",
          "sourceIds": [
            "src.learn.de-airflow"
          ],
          "outcomeIds": [
            "data-engineering-fundamentals.outcome.4"
          ]
        },
        {
          "id": "de.operations",
          "title": "Orchestration và quan sát",
          "explanation": "Orchestrator quản lý phụ thuộc, lịch và trạng thái tác vụ nhưng không tự chứng minh dữ liệu đầu ra đúng. Cần theo dõi freshness, lỗi, thời gian chạy, khối lượng và owner; replay hoặc backfill phải có phạm vi giới hạn cùng lịch sử rõ.",
          "sourceIds": [
            "src.perf"
          ],
          "outcomeIds": [
            "data-engineering-fundamentals.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "src.learn.de-ingestion",
        "postgresql.18.constraints",
        "src.learn.de-batchstream",
        "src.learn.de-quality",
        "src.learn.de-airflow",
        "src.perf"
      ],
      "granularityRationale": "Contract pipeline, kiểu xử lý, quality, replay và vận hành tạo năng lực thống nhất dùng trong vai trò dữ liệu và AI. Operator và công cụ vendor là tài liệu hoặc resource, không phải Unit.",
      "reviewQuestionRationale": "Câu hỏi đánh giá suy luận về grain, độ tin cậy và freshness thay vì học cú pháp công cụ.",
      "learningReferences": [
        {
          "sourceId": "src.learn.de-ingestion",
          "supports": "Các bước pipeline và data contract",
          "coreIdeaIds": [
            "de.flow"
          ]
        },
        {
          "sourceId": "postgresql.18.constraints",
          "supports": "Các bước pipeline và data contract",
          "coreIdeaIds": [
            "de.flow"
          ]
        },
        {
          "sourceId": "src.learn.de-batchstream",
          "supports": "Đánh đổi giữa batch và stream",
          "coreIdeaIds": [
            "de.batchstream"
          ]
        },
        {
          "sourceId": "src.learn.de-quality",
          "supports": "Chất lượng dữ liệu và lineage",
          "coreIdeaIds": [
            "de.quality"
          ]
        },
        {
          "sourceId": "src.learn.de-airflow",
          "supports": "Idempotency, retry và backfill",
          "coreIdeaIds": [
            "de.replay"
          ]
        },
        {
          "sourceId": "src.perf",
          "supports": "Orchestration và quan sát",
          "coreIdeaIds": [
            "de.operations"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng Data Engineering",
      "sourceIds": [
        "src.learn.de-ingestion",
        "postgresql.18.constraints",
        "src.learn.de-batchstream",
        "src.learn.de-quality",
        "src.learn.de-airflow",
        "src.perf"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "data-lakehouse-architecture",
    "title": "Kiến trúc Data Lakehouse: Delta Lake & Apache Iceberg",
    "summary": "Hợp nhất Data Warehouse và Data Lake với định dạng bảng mở (Delta Lake, Apache Iceberg) hỗ trợ giao dịch ACID và Time Travel.",
    "content": {
      "scope": "Định dạng bảng mở (Delta Lake / Iceberg), ACID transactions trên Object Storage, Schema Enforcement/Evolution, Time Travel queries.",
      "inScope": [
        "Thiết kế kiến trúc Medallion (Bronze -> Silver -> Gold) cho đường ống dữ liệu",
        "Khai thác các tính năng giao dịch ACID và schema evolution trên nền tảng lưu trữ đám mây rẻ tiền (S3/GCS)",
        "Thực hiện Time Travel queries và kiểm toán thay đổi dữ liệu theo lịch sử commit"
      ],
      "outOfScope": [
        "Cài đặt cơ sở dữ liệu phân tán vật lý từ đầu"
      ],
      "outcomes": [
        {
          "id": "data-lakehouse-architecture.out.1",
          "description": "Xây dựng nền tảng dữ liệu kết hợp ưu thế chi phí thấp của Data Lake với độ tin cậy giao dịch của Data Warehouse."
        },
        {
          "id": "data-lakehouse-architecture.out.2",
          "description": "Triển khai quy trình xử lý dữ liệu chuẩn Medallion phục vụ cả BI phân tích và Machine Learning."
        }
      ],
      "coreIdeas": [
        {
          "id": "data-lakehouse-architecture.idea.acid",
          "title": "Giao dịch ACID trên lưu trữ đối tượng",
          "explanation": "Bằng cách bổ sung lớp quản lý metadata nhật ký giao dịch, định dạng bảng mở đem lại khả năng đọc/ghi đồng thời an toàn cho Parquet files.",
          "sourceIds": [
            "src.official.spark"
          ],
          "outcomeIds": [
            "data-lakehouse-architecture.out.1"
          ]
        },
        {
          "id": "data-lakehouse-architecture.idea.medallion",
          "title": "Kiến trúc phân tầng Medallion",
          "explanation": "Dữ liệu được làm sạch dần dần qua các tầng: Bronze (raw dữ liệu thô), Silver (làm sạch và chuẩn hóa), Gold (tổng hợp cho kinh doanh).",
          "sourceIds": [
            "src.official.spark"
          ],
          "outcomeIds": [
            "data-lakehouse-architecture.out.2"
          ]
        }
      ],
      "sourceIds": [
        "src.official.spark"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.spark",
          "supports": "Giao dịch ACID trên lưu trữ đối tượng; Kiến trúc phân tầng Medallion",
          "coreIdeaIds": [
            "data-lakehouse-architecture.idea.acid",
            "data-lakehouse-architecture.idea.medallion"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiến trúc Data Lakehouse: Delta Lake & Apache Iceberg",
      "sourceIds": [
        "src.official.spark"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "data-modeling-fundamentals",
    "title": "Nền tảng Mô hình hóa Dữ liệu",
    "summary": "Chuyển quy tắc miền nghiệp vụ thành cấu trúc dữ liệu bền vững bằng entity, quan hệ, khóa, chuẩn hóa, constraint và denormalization có chủ đích.",
    "content": {
      "scope": "Nền tảng trung lập công nghệ để mô hình hóa dữ liệu ứng dụng và phân tích, tập trung vào ý nghĩa, identity, quan hệ và tính toàn vẹn trước chi tiết schema theo nhà cung cấp.",
      "inScope": [
        "Entity, thuộc tính, định danh, cardinality và constraint",
        "Normalization và các anomaly khi cập nhật",
        "Đánh đổi của denormalization và nhận thức về thay đổi schema"
      ],
      "outOfScope": [
        "Khóa học cú pháp SQL đầy đủ",
        "Mẫu mô hình dữ liệu phân tán như sharding",
        "Tinh chỉnh lưu trữ vật lý riêng theo nhà cung cấp"
      ],
      "outcomes": [
        {
          "id": "data-modeling-fundamentals.outcome.1",
          "description": "Suy ra entity và quan hệ từ quy tắc nghiệp vụ"
        },
        {
          "id": "data-modeling-fundamentals.outcome.2",
          "description": "Chọn khóa và cardinality có chủ đích"
        },
        {
          "id": "data-modeling-fundamentals.outcome.3",
          "description": "Nhận diện các anomaly thường gặp khi cập nhật"
        },
        {
          "id": "data-modeling-fundamentals.outcome.4",
          "description": "Giải thích khi nào có thể cân nhắc denormalization"
        }
      ],
      "coreIdeas": [
        {
          "id": "dm.entities",
          "title": "Entity và identity",
          "explanation": "Mô hình cần phân biệt dữ kiện của một entity với dữ kiện của quan hệ. Identity ổn định giúp tham chiếu vẫn đúng khi thuộc tính mô tả thay đổi. Khóa tự nhiên có ý nghĩa nhưng có thể đổi hoặc tái sử dụng; khóa thay thế làm identity gọn hơn nhưng vẫn cần constraint cho tính duy nhất nghiệp vụ.",
          "sourceIds": [
            "postgresql.18.constraints",
            "database.microsoft.normalization"
          ],
          "outcomeIds": [
            "data-modeling-fundamentals.outcome.1"
          ]
        },
        {
          "id": "dm.relationships",
          "title": "Cardinality và tính toàn vẹn",
          "explanation": "Quan hệ biểu đạt bản ghi nào có thể liên kết và số lượng ra sao. Trong quan hệ một-nhiều, foreign key thường nằm ở phía nhiều; quan hệ nhiều-nhiều cần cấu trúc liên kết khi bản thân quan hệ có thuộc tính hoặc cần constraint.",
          "sourceIds": [
            "postgresql.18.constraints"
          ],
          "outcomeIds": [
            "data-modeling-fundamentals.outcome.2"
          ]
        },
        {
          "id": "dm.normalization",
          "title": "Normalization và anomaly",
          "explanation": "Normalization tách các dữ kiện theo dependency để giảm cập nhật lặp và mâu thuẫn. Lưu địa chỉ phòng ban trên từng hàng nhân viên tạo anomaly khi địa chỉ đổi. Chuẩn hóa hỗ trợ integrity nhưng vẫn cần xét nhu cầu truy vấn và quyền sở hữu dữ kiện.",
          "sourceIds": [
            "database.microsoft.normalization"
          ],
          "outcomeIds": [
            "data-modeling-fundamentals.outcome.3"
          ]
        },
        {
          "id": "dm.constraints",
          "title": "Constraint là quy tắc có thể thực thi",
          "explanation": "NOT NULL, UNIQUE, CHECK và foreign key giúp database thực thi quy tắc gần nơi dữ liệu được lưu. Chúng bổ sung cho validation ở ứng dụng vì nhiều writer hoặc race condition có thể vượt qua một lần kiểm tra ở client.",
          "sourceIds": [
            "postgresql.18.constraints"
          ],
          "outcomeIds": [
            "data-modeling-fundamentals.outcome.2"
          ]
        },
        {
          "id": "dm.tradeoffs",
          "title": "Denormalization và tiến hóa schema",
          "explanation": "Denormalization nhân bản hoặc tính trước dữ liệu để tăng tốc một kiểu truy cập đã đo được, nhưng kéo theo trách nhiệm về độ mới và sửa chữa. Schema cần thay đổi mà vẫn giữ ý nghĩa cho dữ liệu và caller hiện hữu; thuận tiện lưu trữ không phải lý do để xóa khác biệt nghiệp vụ.",
          "sourceIds": [
            "database.azure.data-modeling",
            "database.microsoft.normalization"
          ],
          "outcomeIds": [
            "data-modeling-fundamentals.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "postgresql.18.constraints",
        "database.microsoft.normalization",
        "database.azure.data-modeling"
      ],
      "granularityRationale": "Mô hình hóa là năng lực thiết kế có thể tái sử dụng, khác với việc viết cú pháp SQL. Lộ trình từ identity và cardinality tới integrity cùng đánh đổi có mục tiêu thống nhất cho ứng dụng và phân tích.",
      "reviewQuestionRationale": "Câu hỏi kiểm tra quyết định mô hình hóa và chi phí của lựa chọn thay thế, không kiểm tra thuộc lòng tên các dạng chuẩn hóa.",
      "learningReferences": [
        {
          "sourceId": "postgresql.18.constraints",
          "supports": "Entity và identity; Cardinality và tính toàn vẹn; Constraint là quy tắc có thể thực thi",
          "coreIdeaIds": [
            "dm.entities",
            "dm.relationships",
            "dm.constraints"
          ]
        },
        {
          "sourceId": "database.microsoft.normalization",
          "supports": "Entity và identity; Normalization và anomaly; Denormalization và tiến hóa schema",
          "coreIdeaIds": [
            "dm.entities",
            "dm.normalization",
            "dm.tradeoffs"
          ]
        },
        {
          "sourceId": "database.azure.data-modeling",
          "supports": "Denormalization và tiến hóa schema",
          "coreIdeaIds": [
            "dm.tradeoffs"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng Mô hình hóa Dữ liệu",
      "sourceIds": [
        "postgresql.18.constraints",
        "database.microsoft.normalization",
        "database.azure.data-modeling"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "data-pipeline-quality",
    "title": "Chất lượng và khôi phục pipeline dữ liệu",
    "summary": "Giúp phép biến đổi dữ liệu có thể tái hiện, được kiểm tra chất lượng và an toàn khi retry hoặc nạp bù.",
    "content": {
      "scope": "Hợp đồng dữ liệu, tín hiệu xác thực, xử lý idempotent và phát lại có kiểm soát cho pipeline production.",
      "inScope": [
        "Giúp phép biến đổi dữ liệu có thể tái hiện, được kiểm tra chất lượng và an toàn khi retry hoặc nạp bù.",
        "Hợp đồng dữ liệu, tín hiệu xác thực, xử lý idempotent và phát lại có kiểm soát cho pipeline production."
      ],
      "outOfScope": [
        "Ôn thi chứng chỉ riêng của nhà cung cấp và tra cứu API toàn diện."
      ],
      "outcomes": [
        {
          "id": "data-pipeline-quality.outcome.1",
          "description": "Gắn phiên bản cho thay đổi không tương thích và thông báo cho consumer."
        },
        {
          "id": "data-pipeline-quality.outcome.2",
          "description": "Chuyển vi phạm nghiêm trọng đến người phụ trách kèm phương án khôi phục."
        },
        {
          "id": "data-pipeline-quality.outcome.3",
          "description": "Ghi lại phiên bản phép biến đổi đã tạo ra từng kết quả phát hành."
        }
      ],
      "coreIdeas": [
        {
          "id": "data-pipeline-quality.contract",
          "title": "Hợp đồng dữ liệu",
          "explanation": "Hợp đồng dataset nêu schema, ý nghĩa, đơn vị, khoảng giá trị hợp lệ, khóa và kỳ vọng về độ mới. Consumer dựa vào ý nghĩa không kém tên cột, vì vậy thay đổi ngữ nghĩa cần kế hoạch tương thích. Hãy xác thực tại ranh giới producer trước khi phát hành dữ liệu cho bước sau.",
          "sourceIds": [
            "src.airflow",
            "postgresql.18.constraints"
          ],
          "outcomeIds": [
            "data-pipeline-quality.outcome.1"
          ]
        },
        {
          "id": "data-pipeline-quality.quality",
          "title": "Kiểm tra chất lượng như tín hiệu vận hành",
          "explanation": "Kiểm tra chất lượng biến giả định thành cảnh báo hoặc lỗi có thể quan sát. Tính đầy đủ, hợp lệ, duy nhất, toàn vẹn tham chiếu và độ mới trả lời các câu hỏi khác nhau, nên cần xét tác động lên consumer. Một kiểm tra đạt chỉ bao phủ bất biến mà nó thực sự xác minh.",
          "sourceIds": [
            "src.airflow",
            "postgresql.18.constraints"
          ],
          "outcomeIds": [
            "data-pipeline-quality.outcome.2"
          ]
        },
        {
          "id": "data-pipeline-quality.replay",
          "title": "Retry idempotent và nạp bù có giới hạn",
          "explanation": "Retry an toàn khi xử lý lặp không tạo đầu ra trùng hoặc mâu thuẫn. Khóa ổn định, phép biến đổi xác định và thay thế theo partition hỗ trợ thuộc tính này. Mỗi lần nạp bù cần nêu khoảng ngày, phiên bản logic, số lần ghi dự kiến và phương án hoàn tác hoặc chỉnh sửa.",
          "sourceIds": [
            "src.airflow",
            "postgresql.18.constraints"
          ],
          "outcomeIds": [
            "data-pipeline-quality.outcome.3"
          ]
        }
      ],
      "sourceIds": [
        "src.airflow",
        "postgresql.18.constraints"
      ],
      "granularityRationale": "Đây là năng lực có thể tái sử dụng, gồm các quyết định và dạng lỗi liên quan; lệnh, API và ví dụ riêng lẻ được giữ làm nội dung giảng dạy.",
      "reviewQuestionRationale": "Câu hỏi yêu cầu người học vận dụng cách lập luận và bằng chứng thay vì chỉ nhớ thuật ngữ rời rạc.",
      "learningReferences": [
        {
          "sourceId": "src.airflow",
          "supports": "Hợp đồng dữ liệu; Kiểm tra chất lượng như tín hiệu vận hành; Retry idempotent và nạp bù có giới hạn",
          "coreIdeaIds": [
            "data-pipeline-quality.contract",
            "data-pipeline-quality.quality",
            "data-pipeline-quality.replay"
          ]
        },
        {
          "sourceId": "postgresql.18.constraints",
          "supports": "Hợp đồng dữ liệu; Kiểm tra chất lượng như tín hiệu vận hành; Retry idempotent và nạp bù có giới hạn",
          "coreIdeaIds": [
            "data-pipeline-quality.contract",
            "data-pipeline-quality.quality",
            "data-pipeline-quality.replay"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Chất lượng và khôi phục pipeline dữ liệu",
      "sourceIds": [
        "src.airflow",
        "postgresql.18.constraints"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "data-warehousing-modeling",
    "title": "Mô hình hóa Kho dữ liệu: Star Schema, Snowflake Schema và Data Lakehouse",
    "summary": "Thiết kế kho dữ liệu phân tích quy mô lớn với Fact tables, Dimension tables, kỹ thuật Slowly Changing Dimensions (SCD) và kiến trúc Lakehouse.",
    "content": {
      "scope": "Data Warehousing, Dimensional Modeling, Fact tables, Dimension tables, Star schema, Snowflake schema, SCD Type 2, Lakehouse architecture.",
      "inScope": [
        "Phân biệt bảng Fact (chứa số đo định lượng) và bảng Dimension (chứa thuộc tính mô tả)",
        "Thiết kế Star Schema để tối ưu hóa truy vấn BI",
        "Quản lý lịch sử thay đổi của thuộc tính với SCD Type 2",
        "Tích hợp Data Lake và Data Warehouse thành Data Lakehouse (Delta Lake, Parquet)"
      ],
      "outOfScope": [
        "Tối ưu phần cứng máy chủ Hadoop HDFS cũ."
      ],
      "outcomes": [
        {
          "id": "data-wh.outcome.star-schema",
          "description": "Xây dựng mô hình Star Schema chuẩn hóa cho bài toán phân tích doanh thu và hành vi khách hàng."
        },
        {
          "id": "data-wh.outcome.scd2",
          "description": "Áp dụng SCD Type 2 để theo dõi chính xác lịch sử thay đổi địa chỉ hoặc phân hạng của khách hàng theo thời gian."
        }
      ],
      "coreIdeas": [
        {
          "id": "dw.dimensional-modeling",
          "title": "Mô hình hóa thứ nguyên tách biệt số đo kinh doanh khỏi các góc nhìn ngữ cảnh",
          "explanation": "Bảng Fact nằm ở trung tâm chứa các khóa ngoại trỏ tới các bảng Dimension xung quanh tạo thành hình ngôi sao (Star Schema). Cấu trúc này giúp các công cụ phân tích BI sinh câu lệnh SQL đơn giản, dễ hiểu và cho tốc độ tính toán tổng hợp cực nhanh.",
          "sourceIds": [
            "src.official.spark"
          ],
          "outcomeIds": [
            "data-wh.outcome.star-schema"
          ]
        },
        {
          "id": "dw.lakehouse-open-formats",
          "title": "Data Lakehouse kết hợp tính linh hoạt của Lake với độ tin cậy ACID của Warehouse",
          "explanation": "Bằng cách sử dụng các định dạng tệp có cột nén cao như Parquet kèm tầng siêu dữ liệu (metadata layer), Lakehouse cho phép đọc ghi dữ liệu lớn có bảo đảm giao dịch ACID mà không cần sao chép dữ liệu sang một hệ thống đắt tiền khác.",
          "sourceIds": [
            "src.official.spark"
          ],
          "outcomeIds": [
            "data-wh.outcome.scd2"
          ]
        }
      ],
      "sourceIds": [
        "src.official.spark"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.spark",
          "supports": "Mô hình hóa thứ nguyên tách biệt số đo kinh doanh khỏi các góc nhìn ngữ cảnh; Data Lakehouse kết hợp tính linh hoạt của Lake với độ tin cậy ACID của Warehouse",
          "coreIdeaIds": [
            "dw.dimensional-modeling",
            "dw.lakehouse-open-formats"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Mô hình hóa Kho dữ liệu: Star Schema, Snowflake Schema và Data Lakehouse",
      "sourceIds": [
        "src.official.spark"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "deep-learning-fundamentals",
    "title": "Nền tảng Deep Learning",
    "summary": "Hiểu biểu diễn neural network, vòng huấn luyện, gradient, tối ưu, regularization, batching và đánh giá ở mức khái niệm lẫn thực hành.",
    "content": {
      "scope": "Nền tảng thực hành và khái niệm về neural network, gồm mô hình khả vi và hành vi huấn luyện nhưng không bao quát mọi kiến trúc hay API framework.",
      "inScope": [
        "Layer, parameter, activation, loss và gradient",
        "Vòng tối ưu, batching và validation",
        "Overfitting, regularization, initialization và cân nhắc compute"
      ],
      "outOfScope": [
        "Nghiên cứu toàn diện kiến trúc transformer",
        "Hệ thống huấn luyện phân tán",
        "Chứng minh toán học về hội tụ tối ưu"
      ],
      "outcomes": [
        {
          "id": "deep-learning-fundamentals.outcome.1",
          "description": "Mô tả forward computation và backward computation"
        },
        {
          "id": "deep-learning-fundamentals.outcome.2",
          "description": "Liên hệ loss với mục tiêu huấn luyện"
        },
        {
          "id": "deep-learning-fundamentals.outcome.3",
          "description": "Nhận biết dấu hiệu learning rate không phù hợp và overfitting"
        },
        {
          "id": "deep-learning-fundamentals.outcome.4",
          "description": "Giữ đánh giá tách khỏi quyết định huấn luyện"
        }
      ],
      "coreIdeas": [
        {
          "id": "dl.network",
          "title": "Biểu diễn bằng các layer",
          "explanation": "Neural network biến đổi input qua các layer có parameter và activation. Phi tuyến cho phép mô hình biểu diễn quan hệ phức tạp hơn phép biến đổi tuyến tính đơn thuần. Độ sâu và kích thước cần dựa trên dữ liệu, mục tiêu và bằng chứng validation.",
          "sourceIds": [
            "src.learn.dl-mlp"
          ],
          "outcomeIds": [
            "deep-learning-fundamentals.outcome.1"
          ]
        },
        {
          "id": "dl.loss",
          "title": "Loss và mục tiêu",
          "explanation": "Loss lượng hóa sai khác theo mục tiêu huấn luyện; lựa chọn hàm loss ảnh hưởng gradient và hành vi tối ưu. Loss thấp không nhất thiết đồng nghĩa quyết định production tốt nếu mục tiêu, dữ liệu hoặc metric không khớp.",
          "sourceIds": [
            "src.pytorch"
          ],
          "outcomeIds": [
            "deep-learning-fundamentals.outcome.2"
          ]
        },
        {
          "id": "dl.gradients",
          "title": "Gradient và vòng tối ưu",
          "explanation": "Forward pass tính dự đoán và loss; backpropagation tính gradient của loss theo parameter bằng quy tắc chain rule. Optimizer dùng gradient để cập nhật parameter. Theo dõi loss, gradient và trạng thái dữ liệu giúp phát hiện lỗi vòng huấn luyện.",
          "sourceIds": [
            "src.pytorch"
          ],
          "outcomeIds": [
            "deep-learning-fundamentals.outcome.3"
          ]
        },
        {
          "id": "dl.generalize",
          "title": "Generalization và regularization",
          "explanation": "Mô hình nhiều tham số có thể ghi nhớ train thay vì học mẫu dùng chung. Validation độc lập, regularization, data augmentation hoặc early stopping có thể giúp giảm overfit. Tập test không được dùng để chọn checkpoint hay kỹ thuật.",
          "sourceIds": [
            "src.learn.dl-generalization"
          ],
          "outcomeIds": [
            "deep-learning-fundamentals.outcome.4"
          ]
        },
        {
          "id": "dl.compute",
          "title": "Batch, learning rate và compute",
          "explanation": "Mini-batch ước lượng gradient từ một phần dữ liệu, cân bằng chi phí và độ nhiễu. Learning rate quá cao gây dao động hoặc divergence; quá thấp làm hội tụ chậm. Tối ưu GPU cần đo bottleneck và tính đúng đắn trước.",
          "sourceIds": [
            "src.pytorch"
          ],
          "outcomeIds": [
            "deep-learning-fundamentals.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "src.learn.dl-mlp",
        "src.pytorch",
        "src.learn.dl-generalization"
      ],
      "granularityRationale": "Biểu diễn, mục tiêu, tối ưu bằng gradient, generalization và compute tạo thành gói thống nhất về huấn luyện neural network. Họ kiến trúc và hệ phân tán chỉ thành gói chuyên sâu khi có phạm vi riêng.",
      "reviewQuestionRationale": "Câu hỏi kiểm tra quan hệ nhân quả trong hành vi huấn luyện và ranh giới đánh giá, không hỏi thuộc lòng phương thức framework.",
      "learningReferences": [
        {
          "sourceId": "src.learn.dl-mlp",
          "supports": "Biểu diễn bằng các layer",
          "coreIdeaIds": [
            "dl.network"
          ]
        },
        {
          "sourceId": "src.pytorch",
          "supports": "Loss và mục tiêu; Gradient và vòng tối ưu; Batch, learning rate và compute",
          "coreIdeaIds": [
            "dl.loss",
            "dl.gradients",
            "dl.compute"
          ]
        },
        {
          "sourceId": "src.learn.dl-generalization",
          "supports": "Generalization và regularization",
          "coreIdeaIds": [
            "dl.generalize"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng Deep Learning",
      "sourceIds": [
        "src.learn.dl-mlp",
        "src.pytorch",
        "src.learn.dl-generalization"
      ],
      "accessedAt": "2026-10-09",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
    }
  },
  {
    "id": "devsecops-pipeline",
    "title": "Tích hợp Bảo mật vào CI/CD: SAST, DAST, SCA và Quản lý Secret",
    "summary": "Tự động hóa kiểm tra an toàn trong quy trình DevOps: Quét mã tĩnh (SAST), Kiểm tra động (DAST), Quét lỗ hổng thư viện phụ thuộc (SCA) và chống lộ Secret.",
    "content": {
      "scope": "DevSecOps, Shift-left security, Static Application Security Testing (SAST), Software Composition Analysis (SCA), Secret scanning, Git pre-commit hooks.",
      "inScope": [
        "Dịch chuyển bảo mật sang bên trái (Shift-Left): phát hiện lỗi ngay khi lập trình viên gõ code",
        "Quét mã nguồn tĩnh với SonarQube hoặc Semgrep",
        "Quét lỗ hổng bảo mật trong các thư viện bên thứ ba với Trivy/Snyk",
        "Chặn đứng việc commit API key lên Git bằng git-secrets hoặc gitleaks"
      ],
      "outOfScope": [
        "Thử nghiệm xâm nhập (Penetration Testing) thực tế thủ công."
      ],
      "outcomes": [
        {
          "id": "devsecops.outcome.sca",
          "description": "Tự động chặn đứng quá trình build khi phát hiện một thư viện npm/maven/pip có lỗ hổng CVE mức độ Critical."
        },
        {
          "id": "devsecops.outcome.secret-leak",
          "description": "Cài đặt pre-commit hook để ngăn chặn lập trình viên vô tình đẩy khóa bí mật lên repository công khai."
        }
      ],
      "coreIdeas": [
        {
          "id": "devsecops.shift-left",
          "title": "Sửa một lỗ hổng bảo mật khi đang gõ code rẻ hơn gấp trăm lần khi hệ thống đã bị hack trên production",
          "explanation": "Tích hợp các công cụ quét tự động ngay trong IDE và Pull Request pipeline để lập trình viên nhận được phản hồi bảo mật tức thì trước khi mã nguồn được merge.",
          "sourceIds": [
            "src.official.owasp-top10"
          ],
          "outcomeIds": [
            "devsecops.outcome.sca"
          ]
        },
        {
          "id": "devsecops.dependency-vulnerabilities",
          "title": "80-90% mã nguồn ứng dụng hiện đại đến từ các thư viện mã nguồn mở bên ngoài",
          "explanation": "Bạn có thể viết mã an toàn tuyệt đối, nhưng nếu một thư viện con của bên thứ ba bị cài mã độc hoặc có lỗ hổng CVE nghiêm trọng, toàn bộ hệ thống của bạn vẫn sẽ bị kiểm soát.",
          "sourceIds": [
            "src.official.owasp-top10"
          ],
          "outcomeIds": [
            "devsecops.outcome.secret-leak"
          ]
        }
      ],
      "sourceIds": [
        "src.official.owasp-top10"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.owasp-top10",
          "supports": "Sửa một lỗ hổng bảo mật khi đang gõ code rẻ hơn gấp trăm lần khi hệ thống đã bị hack trên production; 80-90% mã nguồn ứng dụng hiện đại đến từ các thư viện mã nguồn mở bên ngoài",
          "coreIdeaIds": [
            "devsecops.shift-left",
            "devsecops.dependency-vulnerabilities"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Tích hợp Bảo mật vào CI/CD: SAST, DAST, SCA và Quản lý Secret",
      "sourceIds": [
        "src.official.owasp-top10"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  }
];
