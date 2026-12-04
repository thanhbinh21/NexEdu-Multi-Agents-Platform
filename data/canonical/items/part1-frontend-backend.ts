import type { RoadmapItem } from '../../../packages/types/src/roadmap.js';
export const CANDIDATE_ITEMS_PART1:RoadmapItem[]=[
  {
    "id": "angular-architecture-signals",
    "title": "Kiến trúc Angular hiện đại: Standalone Components và Signals",
    "summary": "Tổ chức ứng dụng Angular bằng Standalone Components, Signals, computed state và control flow tích hợp.",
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
          "description": "Quản lý component state bằng Signals, computed và control flow tích hợp để cập nhật, dẫn xuất và hiển thị trạng thái reactive rõ ràng."
        },
        {
          "id": "angular-signals.outcome.standalone",
          "description": "Tổ chức ứng dụng Angular tinh gọn bằng Standalone components và lazy-loaded routes."
        }
      ],
      "coreIdeas": [
        {
          "id": "angular.signals",
          "title": "Signals theo dõi giá trị reactive; computed dành cho trạng thái dẫn xuất",
          "explanation": "Signal là giá trị reactive được theo dõi khi đọc trong template hoặc derivation; computed chỉ đọc và tính lại khi dependency đã đọc đổi. Effect dành cho đồng bộ với API imperative như storage/logging, không phải cách mặc định để sao chép state. Ví dụ: `total = computed(() => items().reduce(...))`; effect chỉ ghi snapshot ra localStorage. Trade-off: computed giữ một nguồn sự thật, còn effect cần cleanup và quản lý thứ tự.",
          "sourceIds": [
            "src.official.angular",
            "enrich.p1.angular.signals"
          ],
          "outcomeIds": [
            "angular-signals.outcome.signals"
          ]
        },
        {
          "id": "angular.standalone-revolution",
          "title": "Standalone Components khai báo dependencies tại component/route",
          "explanation": "Standalone component khai báo template dependencies qua imports và có thể tham gia lazy-loaded routes mà không cần NgModule làm đơn vị gom bắt buộc. Dependency gần nơi dùng giúp cấu trúc rõ; bundle size/tree-shaking vẫn phụ thuộc import graph và build config. Trade-off: cấu hình cục bộ minh bạch hơn nhưng danh sách imports cần tổ chức hợp lý.",
          "sourceIds": [
            "src.official.angular",
            "enrich.p1.angular.standalone"
          ],
          "outcomeIds": [
            "angular-signals.outcome.standalone"
          ]
        },
        {
          "id": "angular-architecture-signals.idea.control",
          "title": "Control flow giữ template rõ và DOM identity ổn định",
          "explanation": "@if chọn nhánh hiển thị theo biểu thức; @for lặp collection và cần track dựa trên identity ổn định như item.id. Dùng index để track danh sách có reorder có thể khiến DOM/state gắn sai phần tử. computed phục vụ dữ liệu dẫn xuất trước khi render, tránh chạy phép tính đắt trong template mỗi lần kiểm tra. Empty state nên dùng @empty để người học thấy rõ chưa có dữ liệu, không nhầm với loading.",
          "sourceIds": [
            "enrich.p1.angular.control"
          ],
          "outcomeIds": [
            "angular-signals.outcome.signals"
          ]
        }
      ],
      "sourceIds": [
        "src.official.angular",
        "enrich.p1.angular.signals",
        "enrich.p1.angular.standalone",
        "enrich.p1.angular.control"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.angular",
          "supports": "Signals theo dõi giá trị reactive; computed dành cho trạng thái dẫn xuất; Standalone Components khai báo dependencies tại component/route",
          "coreIdeaIds": [
            "angular.signals",
            "angular.standalone-revolution"
          ]
        },
        {
          "sourceId": "enrich.p1.angular.signals",
          "supports": "Signals theo dõi giá trị reactive; computed dành cho trạng thái dẫn xuất",
          "coreIdeaIds": [
            "angular.signals"
          ]
        },
        {
          "sourceId": "enrich.p1.angular.standalone",
          "supports": "Standalone Components khai báo dependencies tại component/route",
          "coreIdeaIds": [
            "angular.standalone-revolution"
          ]
        },
        {
          "sourceId": "enrich.p1.angular.control",
          "supports": "Control flow giữ template rõ và DOM identity ổn định",
          "coreIdeaIds": [
            "angular-architecture-signals.idea.control"
          ]
        }
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "Một cart dùng `signal` làm nguồn state, `computed` tính subtotal/discount; template đọc signal nên Angular theo dõi dependency. Effect chỉ ghi theme đã chọn ra localStorage, không copy subtotal sang signal thứ hai."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "angular-architecture-signals.review.1",
          "prompt": "Khi `items` đổi, `computed` total cập nhật nhờ cơ chế nào?",
          "answer": "`computed` ghi nhận signal được đọc trong derivation và tính lại khi dependency đó đổi.",
          "explanation": "Giá trị dẫn xuất giữ một nguồn sự thật, không cần effect sao chép state.",
          "coreIdeaIds": [
            "angular.signals"
          ]
        },
        {
          "id": "angular-architecture-signals.review.2",
          "prompt": "Một nhánh `computed` không đọc `discount` có bị cập nhật khi discount đổi không?",
          "answer": "Không trong lượt derivation đó; dependencies được theo dõi theo các signal thực sự đã đọc.",
          "explanation": "Điều kiện có thể làm tập dependencies đổi ở lần chạy sau.",
          "coreIdeaIds": [
            "angular.signals"
          ]
        },
        {
          "id": "angular-architecture-signals.review.3",
          "prompt": "Khi nào effect phù hợp hơn computed?",
          "answer": "Khi cần đồng bộ state sang API imperative như localStorage hoặc thư viện chart.",
          "explanation": "Effect phục vụ side effect; dùng nó để sao chép derived state tạo nguồn sự thật kép.",
          "coreIdeaIds": [
            "angular.signals"
          ]
        },
        {
          "id": "angular-architecture-signals.review.4",
          "prompt": "Standalone component tìm directive/component phụ thuộc ở đâu?",
          "answer": "Trong imports được khai báo trực tiếp hoặc qua cấu hình ứng dụng/route phù hợp.",
          "explanation": "Khai báo cục bộ làm dependency nhìn thấy được; standalone tự nó không bảo đảm bundle nhỏ.",
          "coreIdeaIds": [
            "angular.standalone-revolution"
          ]
        },
        {
          "id": "angular-architecture-signals.review.5",
          "prompt": "Điều gì cần thêm trước khi gọi một ứng dụng là zoneless?",
          "answer": "Cấu hình zoneless cùng các API/update paths tương thích và kiểm thử hành vi change detection.",
          "explanation": "Signals giúp thông báo phụ thuộc nhưng không làm mọi code ngoài framework tự quan sát được.",
          "coreIdeaIds": [
            "angular.signals"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiến trúc Angular hiện đại: Standalone Components và Signals",
      "sourceIds": [
        "src.official.angular",
        "enrich.p1.angular.signals",
        "enrich.p1.angular.standalone",
        "enrich.p1.angular.control"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "explanation": "Observable biểu diễn một chuỗi giá trị/sự kiện có thể compose bằng operators; operator phải chọn theo semantics: `switchMap` thay subscription trước, `concatMap` tuần tự xếp việc, `mergeMap` cho concurrency. Ví dụ: search dùng switchMap để không hiện kết quả cũ. Trade-off: concurrency/ordering khác nhau và unsubscribe không luôn hủy server-side work.",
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
          "explanation": "HttpInterceptor xử lý request/response tại một boundary dùng chung như auth header, correlation metadata và lỗi transport. Nó không nên tự áp retry/refresh cho mọi request: write có thể lặp side effect, refresh có thể tạo vòng lặp. Ví dụ: bỏ qua auth endpoint và chỉ refresh một lần theo policy. Trade-off: cross-cutting behavior tập trung nhưng logic ẩn có thể làm caller khó hiểu.",
          "sourceIds": [
            "src.official.angular"
          ],
          "outcomeIds": [
            "angular-rxjs-services.out.2"
          ]
        },
        {
          "id": "angular-rxjs-services.idea.di",
          "title": "DI xác định nơi tạo và chia sẻ service",
          "explanation": "Injector phân giải dependency theo cây injector. Service providedIn root thường được chia sẻ trong root injector; provider ở component tạo phạm vi gắn với instance component và có thể shadow provider phía trên. Dùng injection token cho dependency không có class phù hợp và giới hạn state dùng chung. DI giúp thay implementation khi test, nhưng singleton chứa state của từng màn hình/phiên dễ gây rò state; quan sát scope thật trước khi quyết định reset service.",
          "sourceIds": [
            "enrich.p1.angular.di"
          ],
          "outcomeIds": [
            "angular-rxjs-services.out.2"
          ]
        }
      ],
      "sourceIds": [
        "src.official.angular",
        "enrich.p1.angular.di"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.angular",
          "supports": "Luồng dữ liệu phản ứng với RxJS; Cơ chế đánh chặn HTTP Interceptors",
          "coreIdeaIds": [
            "angular-rxjs-services.idea.rxjs",
            "angular-rxjs-services.idea.interceptors"
          ]
        },
        {
          "sourceId": "enrich.p1.angular.di",
          "supports": "DI xác định nơi tạo và chia sẻ service",
          "coreIdeaIds": [
            "angular-rxjs-services.idea.di"
          ]
        }
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "Search input dùng debounce rồi `switchMap` tới HttpClient; request cũ không còn cập nhật UI. Interceptor thêm auth header có điều kiện và giữ lỗi để view hiển thị retry."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "angular-rxjs-services.review.1",
          "prompt": "Tìm kiếm gõ nhanh nên dùng operator nào để bỏ subscription truy vấn cũ?",
          "answer": "`switchMap`; request phía client cũ không còn phát kết quả vào stream hiện tại.",
          "explanation": "Hủy subscription không chứng minh server đã dừng side effect.",
          "coreIdeaIds": [
            "angular-rxjs-services.idea.rxjs"
          ]
        },
        {
          "id": "angular-rxjs-services.review.2",
          "prompt": "`catchError` đặt trong `switchMap` giữ điều gì còn sống?",
          "answer": "Stream ngoài nhận query tiếp theo sau lỗi của một HTTP request.",
          "explanation": "Đặt ngoài có thể kết thúc toàn bộ stream nguồn sau lỗi.",
          "coreIdeaIds": [
            "angular-rxjs-services.idea.rxjs"
          ]
        },
        {
          "id": "angular-rxjs-services.review.3",
          "prompt": "Vì sao subscribe hai lần vào HTTP Observable có thể gọi API hai lần?",
          "answer": "HTTP Observable thường lạnh; mỗi subscription bắt đầu một request riêng.",
          "explanation": "Share/cache kết quả chỉ khi semantics và lifecycle của dữ liệu cho phép.",
          "coreIdeaIds": [
            "angular-rxjs-services.idea.rxjs"
          ]
        },
        {
          "id": "angular-rxjs-services.review.4",
          "prompt": "Interceptor nên làm gì khi API trả lỗi 401?",
          "answer": "Áp chính sách xác thực tập trung, tránh vòng refresh lặp và truyền lỗi cuối cho caller.",
          "explanation": "Không retry mù write; nhiều request đồng thời cần xử lý refresh an toàn.",
          "coreIdeaIds": [
            "angular-rxjs-services.idea.interceptors"
          ]
        },
        {
          "id": "angular-rxjs-services.review.5",
          "prompt": "State tạm của một màn hình có nên ở root singleton service?",
          "answer": "Chỉ khi thật sự cần dùng chung; state route/component riêng nên có lifetime hẹp.",
          "explanation": "Singleton state tồn tại qua navigation và có thể làm rò dữ liệu giữa phiên nếu không reset.",
          "coreIdeaIds": [
            "angular-rxjs-services.idea.di"
          ]
        },
        {
          "id": "angular-rxjs-services.review.di",
          "prompt": "Vì sao hai component nhận cùng một service root có thể thấy state của nhau?",
          "answer": "Chúng phân giải cùng instance trong root injector.",
          "explanation": "Nếu state phải độc lập theo component, đặt provider ở scope phù hợp; không tạo singleton rồi reset tùy tiện.",
          "coreIdeaIds": [
            "angular-rxjs-services.idea.di"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Angular RxJS, Dependency Injection & HTTP Services",
      "sourceIds": [
        "src.official.angular",
        "enrich.p1.angular.di"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "description": "Viết inventory và playbook cài/cấu hình Nginx trên host Ubuntu đã chuẩn bị quyền truy cập; kiểm tra chạy lặp."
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
          "explanation": "Ansible thường quản lý Unix qua SSH mà không cần daemon quản lý thường trực; vẫn cần credential, quyền, kết nối và prerequisite của target/module. Windows thường dùng WinRM. Trade-off: ít agent cần vận hành nhưng control node và quyền quản trị là ranh giới quan trọng. Execution phụ thuộc control node duy trì kết nối và target cho phép module thực thi; máy chủ giới hạn Python/module có thể cần cách tiếp cận khác. Không nhầm “không cài agent” với “không cần chuẩn bị host”.",
          "sourceIds": [
            "src.official.ansible"
          ],
          "outcomeIds": [
            "ansible.outcome.playbook"
          ]
        },
        {
          "id": "ansible.idempotency-principle",
          "title": "Idempotency giúp task hội tụ khi chạy lặp",
          "explanation": "Idempotency nghĩa chạy lặp với cùng trạng thái mong muốn đưa hệ thống về cùng kết quả; task imperative như command/shell không tự biết khi nào nên bỏ qua. Dùng module khai báo trạng thái hoặc điều kiện creates/removes. Trade-off: trạng thái rõ giúp chạy lại an toàn nhưng custom command cần logic và kiểm thử. Module command thực thi argument không qua shell, còn shell dùng shell semantics như pipe/redirection nên tăng bề mặt injection. Chỉ chọn shell khi thực sự cần và quote/validate input; ưu tiên module khai báo cho thao tác có module phù hợp.",
          "sourceIds": [
            "src.official.ansible",
            "enrich.p1.ansible.modules",
            "enrich.p1.ansible.command"
          ],
          "outcomeIds": [
            "ansible.outcome.idempotent"
          ]
        },
        {
          "id": "ansible-playbooks-tasks.idea.playbook",
          "title": "Inventory, play, task và handler phối hợp cấu hình",
          "explanation": "Inventory mô tả host/group và biến; play chọn hosts, quyền become và danh sách task chạy theo thứ tự. Module package/template/systemd khai báo trạng thái mong muốn. Task template chỉ notify handler khi có thay đổi; handler thường chạy cuối play, tránh restart mỗi task. --check dự đoán thay đổi với module hỗ trợ và --diff giúp review, nhưng không chứng minh mọi task an toàn. Kiểm tra trên nhóm host nhỏ và chạy lại để quan sát changed=0 khi cấu hình đã hội tụ.",
          "sourceIds": [
            "enrich.p1.ansible.playbook"
          ],
          "outcomeIds": [
            "ansible.outcome.playbook"
          ]
        }
      ],
      "sourceIds": [
        "src.official.ansible",
        "enrich.p1.ansible.modules",
        "enrich.p1.ansible.command",
        "enrich.p1.ansible.playbook"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.ansible",
          "supports": "Ansible hoạt động theo mô hình không cần agent (Agentless) qua SSH chuẩn; Idempotency giúp task hội tụ khi chạy lặp",
          "coreIdeaIds": [
            "ansible.agentless",
            "ansible.idempotency-principle"
          ]
        },
        {
          "sourceId": "enrich.p1.ansible.modules",
          "supports": "Idempotency giúp task hội tụ khi chạy lặp",
          "coreIdeaIds": [
            "ansible.idempotency-principle"
          ]
        },
        {
          "sourceId": "enrich.p1.ansible.command",
          "supports": "Idempotency giúp task hội tụ khi chạy lặp",
          "coreIdeaIds": [
            "ansible.idempotency-principle"
          ]
        },
        {
          "sourceId": "enrich.p1.ansible.playbook",
          "supports": "Inventory, play, task và handler phối hợp cấu hình",
          "coreIdeaIds": [
            "ansible-playbooks-tasks.idea.playbook"
          ]
        }
      ],
      "examples": [
        {
          "title": "Cài Nginx và reload khi cấu hình thay đổi",
          "explanation": "Inventory có group web và host đã có SSH/Python. File nginx.conf.j2 tồn tại trong thư mục templates; kiểm tra config trước khi rollout và chạy lại playbook để quan sát task nào changed.",
          "code": "- name: Configure web servers\n  hosts: web\n  become: true\n  tasks:\n    - name: Install nginx\n      ansible.builtin.apt:\n        name: nginx\n        state: present\n        update_cache: true\n    - name: Apply nginx config\n      ansible.builtin.template:\n        src: nginx.conf.j2\n        dest: /etc/nginx/nginx.conf\n        validate: \"nginx -t -c %s\"\n      notify: Reload nginx\n    - name: Start service\n      ansible.builtin.systemd_service:\n        name: nginx\n        enabled: true\n        state: started\n  handlers:\n    - name: Reload nginx\n      ansible.builtin.systemd_service:\n        name: nginx\n        state: reloaded",
          "language": "yaml"
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "ansible-playbooks-tasks.review.1",
          "prompt": "Task dùng `command: useradd` có tự biết user đã tồn tại không?",
          "answer": "Không; module command không diễn đạt trạng thái tài khoản mong muốn.",
          "explanation": "Dùng module `user` để Ansible quyết định khi nào cần đổi.",
          "coreIdeaIds": [
            "ansible.idempotency-principle"
          ]
        },
        {
          "id": "ansible-playbooks-tasks.review.2",
          "prompt": "Playbook chạy lần đầu báo changed có trái idempotency không?",
          "answer": "Không; lần đầu hội tụ có thể thay đổi máy, lần sau cùng trạng thái mong muốn thì không.",
          "explanation": "Idempotency nói kết quả lặp ổn định chứ không nói lần chạy đầu no-op.",
          "coreIdeaIds": [
            "ansible.idempotency-principle"
          ]
        },
        {
          "id": "ansible-playbooks-tasks.review.3",
          "prompt": "Module `shell` khác `command` ở điểm thiết yếu nào?",
          "answer": "`shell` diễn giải pipe/redirect và syntax shell; `command` chạy executable không qua shell.",
          "explanation": "Ưu tiên command/module chuyên dụng để giảm quoting và injection risk.",
          "coreIdeaIds": [
            "ansible.idempotency-principle"
          ]
        },
        {
          "id": "ansible-playbooks-tasks.review.4",
          "prompt": "“Agentless” loại bỏ những prerequisite nào?",
          "answer": "Không loại bỏ SSH/WinRM, credential, quyền truy cập hay dependency của module trên target.",
          "explanation": "Không cần daemon thường trực khác với không cần môi trường quản trị.",
          "coreIdeaIds": [
            "ansible.agentless"
          ]
        },
        {
          "id": "ansible-playbooks-tasks.review.5",
          "prompt": "Lệnh `creates` giúp command task như thế nào?",
          "answer": "Bỏ qua command khi file marker đã tồn tại.",
          "explanation": "Marker chỉ đúng nếu nó phản ánh trạng thái mong muốn, không phải chỉ có lần chạy trước.",
          "coreIdeaIds": [
            "ansible.idempotency-principle"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Tự động hóa cấu hình máy chủ với Ansible Playbooks",
      "sourceIds": [
        "src.official.ansible",
        "enrich.p1.ansible.modules",
        "enrich.p1.ansible.command",
        "enrich.p1.ansible.playbook"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "explanation": "Role gom task, handler, template, file, defaults/vars và metadata theo trách nhiệm có thể tái sử dụng. Defaults thường là điểm cấu hình caller dễ override; dependency/precedence cần được giới hạn và tài liệu hóa. Ví dụ: role webserver dùng chung trên staging/prod với biến tách theo inventory. Trade-off: cấu trúc module hóa tốt nhưng abstraction quá tổng quát làm khó hiểu luồng thực thi.",
          "sourceIds": [
            "src.official.ansible",
            "enrich.p1.ansible.roles"
          ],
          "outcomeIds": [
            "ansible-roles-vault.out.1"
          ]
        },
        {
          "id": "ansible-roles-vault.idea.vault",
          "title": "Ansible Vault mã hóa các giá trị bí mật khi lưu",
          "explanation": "Vault mã hóa file/biến được chọn khi lưu; runtime cần key/password để giải mã. Nó không bảo vệ secret plaintext khỏi log, process, runner hay người biết key. Trade-off: giảm lộ plaintext trong repository nhưng key rotation và quyền runtime vẫn cần. Password/key phải tách khỏi repository ciphertext; khi đã giải mã, bảo vệ file permissions, process environment, callback output và logs vẫn quan trọng. Mã hóa lưu trữ không tự thu hồi secret đã bị sao chép.",
          "sourceIds": [
            "src.official.ansible",
            "enrich.p1.ansible.vault"
          ],
          "outcomeIds": [
            "ansible-roles-vault.out.2"
          ]
        }
      ],
      "sourceIds": [
        "src.official.ansible",
        "enrich.p1.ansible.roles",
        "enrich.p1.ansible.vault"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.ansible",
          "supports": "Mô-đun hóa với Ansible Roles; Ansible Vault mã hóa các giá trị bí mật khi lưu",
          "coreIdeaIds": [
            "ansible-roles-vault.idea.roles",
            "ansible-roles-vault.idea.vault"
          ]
        },
        {
          "sourceId": "enrich.p1.ansible.roles",
          "supports": "Mô-đun hóa với Ansible Roles",
          "coreIdeaIds": [
            "ansible-roles-vault.idea.roles"
          ]
        },
        {
          "sourceId": "enrich.p1.ansible.vault",
          "supports": "Ansible Vault mã hóa các giá trị bí mật khi lưu",
          "coreIdeaIds": [
            "ansible-roles-vault.idea.vault"
          ]
        }
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "Role webserver khai báo defaults, tasks, template và handler restart khi config đổi; credential environment nằm trong Vault ciphertext với key cấp riêng lúc chạy."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "ansible-roles-vault.review.1",
          "prompt": "Role nên chứa phần nào để restart chỉ xảy ra sau cấu hình đổi?",
          "answer": "Task cấu hình notify handler restart; handler chỉ chạy khi được notify.",
          "explanation": "Điều này tránh restart khi task no-op.",
          "coreIdeaIds": [
            "ansible-roles-vault.idea.roles"
          ]
        },
        {
          "id": "ansible-roles-vault.review.2",
          "prompt": "Vì sao defaults của role thường phù hợp cấu hình có thể override?",
          "answer": "Defaults có precedence thấp hơn, cho phép inventory/caller cung cấp giá trị theo môi trường.",
          "explanation": "Vars precedence cao dễ làm role khó tùy chỉnh.",
          "coreIdeaIds": [
            "ansible-roles-vault.idea.roles"
          ]
        },
        {
          "id": "ansible-roles-vault.review.3",
          "prompt": "Vault mã hóa secret trước khi commit bảo vệ được điều gì?",
          "answer": "Nội dung ciphertext trong repository nếu key giải mã được giữ riêng.",
          "explanation": "Nó không bảo vệ secret sau giải mã trên runner hoặc khỏi log.",
          "coreIdeaIds": [
            "ansible-roles-vault.idea.vault"
          ]
        },
        {
          "id": "ansible-roles-vault.review.4",
          "prompt": "Vì sao cần rotate Vault password khi repository ciphertext vẫn không đổi?",
          "answer": "Người có ciphertext và password bị lộ có thể giải mã dữ liệu; đổi key giới hạn khả năng dùng credential cũ theo quy trình.",
          "explanation": "Xóa plaintext khỏi Git không thu hồi bản sao đã lấy.",
          "coreIdeaIds": [
            "ansible-roles-vault.idea.vault"
          ]
        },
        {
          "id": "ansible-roles-vault.review.5",
          "prompt": "Role defaults và Vault giải quyết cùng một vấn đề không?",
          "answer": "Không; defaults là cấu hình có thể override, Vault mã hóa giá trị nhạy cảm đã chọn.",
          "explanation": "Phân biệt precedence cấu hình với bảo mật lưu trữ.",
          "coreIdeaIds": [
            "ansible-roles-vault.idea.vault"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Ansible Roles & Bảo mật Bí mật với Ansible Vault",
      "sourceIds": [
        "src.official.ansible",
        "enrich.p1.ansible.roles",
        "enrich.p1.ansible.vault"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "api-contract-testing",
    "title": "Kiểm thử hợp đồng API với Consumer-Driven Contract Testing (Pact)",
    "summary": "Kiểm thử consumer-provider interactions bằng Consumer-Driven Contract Testing mà không cần dựng toàn bộ môi trường tích hợp cho mỗi lượt.",
    "content": {
      "scope": "Contract Testing, Consumer-Driven Contracts, Pact framework, Type/Regex Matchers, Provider States, Pact Broker & can-i-deploy, Auth/Integration boundary.",
      "inScope": [
        "Khai báo kỳ vọng dữ liệu thực dùng của Consumer thành tệp hợp đồng Pact JSON với type/regex matchers",
        "Thiết lập Provider States độc lập để Provider verification tái lập đúng tiền điều kiện dữ liệu",
        "Sử dụng Pact Broker và ma trận can-i-deploy để phát hiện sớm breaking changes trước khi deploy",
        "Phân tách ranh giới giữa contract test và integration/auth/network test"
      ],
      "outOfScope": [
        "Kiểm thử tải hiệu năng bằng k6/JMeter.",
        "Kiểm thử luồng xác thực end-to-end, phân quyền gateway hoặc network wiring thật."
      ],
      "outcomes": [
        {
          "id": "pact.outcome.contract",
          "description": "Bắt chặt hợp đồng định dạng JSON trao đổi giữa client và server để phát hiện lỗi đổi tên trường ngay tại CI."
        },
        {
          "id": "pact.outcome.independent-deploy",
          "description": "Dùng kết quả provider verification và compatibility gate để giảm rủi ro triển khai độc lập; giữ integration checks cho wiring thật."
        }
      ],
      "coreIdeas": [
        {
          "id": "pact.consumer-driven",
          "title": "Consumer định nghĩa trường thực dùng cùng matcher theo kiểu và định dạng",
          "explanation": "Trong mô hình Consumer-Driven Contracts, consumer chỉ ghi các interaction và trường response mà nó thực sự sử dụng thay vì sao chép toàn bộ schema provider. Dùng type/regex matchers (như kiểm tra chuỗi ngày ISO-8601 hay số nguyên dương) giúp hợp đồng không vỡ vì giá trị fixture thay đổi giữa các lần chạy, nhưng regex quá rộng như `.*` sẽ che lỗi định dạng. Thêm trường mới thường tương thích nếu parser của consumer bỏ qua unknown fields, nhưng vẫn cần kiểm tra chính sách deserialize thực tế.",
          "sourceIds": [
            "src.official.pact",
            "demo.fowler.cdc",
            "demo.pact.matching"
          ],
          "outcomeIds": [
            "pact.outcome.contract"
          ]
        },
        {
          "id": "pact.fast-integration-feedback",
          "title": "Pact Broker và can-i-deploy kiểm soát ma trận tương thích trước phát hành",
          "explanation": "Consumer test chạy trên mock sinh từ contract, còn provider verification phát lại từng interaction lên provider thật và công bố kết quả về Pact Broker. Trước khi deploy một phiên bản mới lên môi trường mục tiêu, `can-i-deploy` tra ma trận tương thích giữa phiên bản đó với tất cả consumer/provider đang chạy trên môi trường ấy. Contract test không thay thế integration hoặc E2E test cho wiring mạng, TLS, xác thực JWT/OAuth, phân quyền ở gateway hoặc giao dịch đa dịch vụ.",
          "sourceIds": [
            "src.official.pact",
            "demo.pact.can-i-deploy"
          ],
          "outcomeIds": [
            "pact.outcome.independent-deploy"
          ]
        },
        {
          "id": "api-contract-testing.idea.provider-states",
          "title": "Provider State cô lập tiền điều kiện và giữ ranh giới auth tách biệt",
          "explanation": "Mỗi interaction có thể khai báo một hoặc nhiều provider states (ví dụ \"có khóa học đã xuất bản\") để provider dựng dữ liệu tiền điều kiện độc lập ngay trước khi xác minh, không phụ thuộc thứ tự chạy test hay DB dùng chung. Tránh lạm dụng matcher nới lỏng để né sai khác dữ liệu, và không dùng mock trong contract test để khẳng định logic xác thực/phân quyền production hoạt động đúng; kiểm chứng auth boundary cần chạy integration test qua gateway/middleware thật.",
          "sourceIds": [
            "demo.pact.provider-states",
            "demo.pact.matching"
          ],
          "outcomeIds": [
            "pact.outcome.independent-deploy"
          ]
        }
      ],
      "sourceIds": [
        "src.official.pact",
        "demo.fowler.cdc",
        "demo.pact.matching",
        "demo.pact.provider-states",
        "demo.pact.can-i-deploy"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.pact",
          "supports": "Tổng quan luồng consumer test, sinh file Pact JSON và provider verification",
          "coreIdeaIds": [
            "pact.consumer-driven",
            "pact.fast-integration-feedback"
          ]
        },
        {
          "sourceId": "demo.fowler.cdc",
          "supports": "Mô hình Consumer-Driven Contracts giúp tiến hóa API mà không phá vỡ các consumer hiện hữu",
          "coreIdeaIds": [
            "pact.consumer-driven"
          ]
        },
        {
          "sourceId": "demo.pact.matching",
          "supports": "Cách dùng type matcher và regex matcher trong Pact để kiểm hình dạng dữ liệu thay vì khớp cứng giá trị mẫu",
          "coreIdeaIds": [
            "pact.consumer-driven",
            "api-contract-testing.idea.provider-states"
          ]
        },
        {
          "sourceId": "demo.pact.provider-states",
          "supports": "Thiết lập provider state độc lập và có thể lặp lại cho từng interaction",
          "coreIdeaIds": [
            "api-contract-testing.idea.provider-states"
          ]
        },
        {
          "sourceId": "demo.pact.can-i-deploy",
          "supports": "Kiểm tra ma trận phiên bản trên Pact Broker với can-i-deploy trước khi phát hành độc lập",
          "coreIdeaIds": [
            "pact.fast-integration-feedback"
          ]
        }
      ],
      "examples": [
        {
          "title": "Khai báo interaction với type/regex matcher và providerState",
          "explanation": "Consumer chỉ khai báo các trường thực dùng (`id`, `title`, `published`, `publishedAt`) với matcher theo kiểu và định dạng ISO-8601, gắn provider state để provider dựng fixture trước khi verify.",
          "code": "{\n  \"providerStates\": [{ \"name\": \"catalog has published course course-7\" }],\n  \"request\": { \"method\": \"GET\", \"path\": \"/courses/course-7\" },\n  \"response\": {\n    \"status\": 200,\n    \"headers\": { \"Content-Type\": \"application/json\" },\n    \"body\": {\n      \"id\": \"course-7\",\n      \"title\": \"SQL căn bản\",\n      \"published\": true,\n      \"publishedAt\": \"2026-12-01T10:00:00Z\"\n    },\n    \"matchingRules\": {\n      \"body\": {\n        \"$.id\": { \"match\": \"type\" },\n        \"$.title\": { \"match\": \"type\" },\n        \"$.published\": { \"match\": \"type\" },\n        \"$.publishedAt\": { \"match\": \"regex\", \"regex\": \"^\\\\d{4}-\\\\d{2}-\\\\d{2}T.*Z$\" }\n      }\n    }\n  }\n}",
          "language": "json",
          "expectedResult": "Consumer test tạo Pact file không khóa cứng tên khóa học hay timestamp cụ thể; provider chỉ pass khi trả đúng kiểu boolean cho `published` và đúng định dạng ISO-8601 cho `publishedAt`."
        },
        {
          "title": "Contract HTTP cho danh sách khóa học đã xuất bản",
          "explanation": "Consumer lọc theo `published=true` và chỉ đọc `id`, `title`, `published`. Provider state tạo một khóa học đã xuất bản và một bản nháp để xác minh bộ lọc.",
          "code": "GET /courses?published=true HTTP/1.1\nAccept: application/json\n\nHTTP/1.1 200 OK\nContent-Type: application/json\n\n[{\"id\":\"course-7\",\"title\":\"SQL căn bản\",\"published\":true}]",
          "language": "http",
          "expectedResult": "Consumer test chấp nhận đúng shape và kiểu đã dùng; provider verification thất bại nếu `published` sai kiểu (ví dụ chuỗi \"true\"), `id` hoặc `title` bị thiếu hoặc đổi tên."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "api-contract-testing.review.1",
          "prompt": "Consumer-driven contract ghi cái gì thay vì chép toàn bộ API schema?",
          "answer": "Request/response interaction và phần dữ liệu consumer thực sự phụ thuộc.",
          "explanation": "Contract hẹp nêu rõ compatibility surface nhưng có thể bỏ sót nhu cầu chưa ghi.",
          "coreIdeaIds": [
            "pact.consumer-driven"
          ]
        },
        {
          "id": "api-contract-testing.review.2",
          "prompt": "Provider verification xanh chứng minh gì?",
          "answer": "Provider hiện tại thỏa mãn các interactions đã được ghi trong contract đó.",
          "explanation": "Không chứng minh production wiring, auth hoặc mọi consumer behavior.",
          "options": [
            "Toàn bộ hệ thống production, gateway và xác thực JWT đều hoạt động đúng",
            "Provider hiện tại thỏa mãn các interactions đã được ghi trong contract đó.",
            "Provider không còn lỗi hiệu năng hoặc deadlock trong cơ sở dữ liệu",
            "Mọi consumer trong tương lai đều tương thích mà không cần kiểm tra thêm"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "pact.fast-integration-feedback"
          ]
        },
        {
          "id": "api-contract-testing.review.3",
          "prompt": "Consumer không dùng field `internalNote`; hợp đồng có nên bắt buộc field này không?",
          "answer": "Không; contract nên nêu đúng những trường consumer dùng, tránh coupling không cần thiết.",
          "explanation": "Assertions rộng gây breaking false positive khi provider thay đổi dữ liệu không liên quan.",
          "coreIdeaIds": [
            "pact.consumer-driven"
          ]
        },
        {
          "id": "api-contract-testing.review.4",
          "prompt": "Khi nào cần integration test ngoài contract test?",
          "answer": "Khi cần xác minh wiring thật như auth, network, persistence hoặc transaction qua nhiều thành phần.",
          "explanation": "Contract kiểm boundary tương thích nhanh, integration kiểm tích hợp cụ thể.",
          "coreIdeaIds": [
            "pact.fast-integration-feedback"
          ]
        },
        {
          "id": "api-contract-testing.review.5",
          "prompt": "API thêm field optional có luôn backward-compatible không?",
          "answer": "Không tuyệt đối; consumer parser hoặc schema policy có thể từ chối field lạ.",
          "explanation": "Compatibility tùy contract/matcher và cách client deserialize.",
          "coreIdeaIds": [
            "pact.consumer-driven"
          ]
        },
        {
          "id": "api-contract-testing.review.demo.01",
          "prompt": "Consumer v2 vừa pass contract test trên mock cục bộ nhưng contract chưa được verify với provider v1 đang chạy ở production. Lệnh `can-i-deploy` của Pact Broker sẽ trả kết quả gì?",
          "answer": "Chặn phát hành vì ma trận tương thích chưa có xác nhận verification giữa consumer v2 và provider v1 trên môi trường mục tiêu.",
          "explanation": "`can-i-deploy` kiểm tra cặp phiên bản thực tế đang triển khai trong Pact Broker thay vì chỉ tin kết quả test cục bộ của một phía.",
          "options": [
            "Cho phép deploy ngay vì consumer v2 đã pass mock test cục bộ",
            "Chặn phát hành vì ma trận tương thích chưa có xác nhận verification giữa consumer v2 và provider v1 trên môi trường mục tiêu.",
            "Tự động bỏ qua provider v1 và nâng cấp provider lên v2",
            "Chỉ cảnh báo nếu endpoint trả về HTTP 500 trên mock"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "pact.fast-integration-feedback"
          ]
        },
        {
          "id": "api-contract-testing.review.demo.02",
          "prompt": "Vì sao contract do consumer kiểm tra chưa chứng minh provider đáp ứng được nó?",
          "answer": "Provider phải chạy verification với interaction đã được consumer ghi lại.",
          "explanation": "Consumer test xác nhận giả định của consumer; provider verification phát hiện provider lệch giả định đó.",
          "coreIdeaIds": [
            "pact.fast-integration-feedback"
          ]
        },
        {
          "id": "api-contract-testing.review.demo.03",
          "prompt": "Provider cần trả course đã xuất bản nhưng fixture mặc định chỉ có course nháp. Nên làm gì?",
          "answer": "Khai báo provider state tạo hoặc chọn course đã xuất bản cho interaction đó.",
          "explanation": "State làm điều kiện tiền đề kiểm thử rõ ràng và tái lập, không dựa vào dữ liệu vô tình có sẵn.",
          "options": [
            "Sửa trực tiếp database production để có sẵn dữ liệu mẫu",
            "Bỏ qua interaction này trong provider verification",
            "Khai báo provider state tạo hoặc chọn course đã xuất bản cho interaction đó.",
            "Đổi kiểu trường published thành chuỗi để khớp dữ liệu nháp"
          ],
          "correctOption": 2,
          "coreIdeaIds": [
            "api-contract-testing.idea.provider-states"
          ]
        },
        {
          "id": "api-contract-testing.review.demo.04",
          "prompt": "Consumer contract yêu cầu `published` là boolean nhưng provider trả chuỗi \"true\". Tương thích không?",
          "answer": "Không; giá trị có kiểu khác với hợp đồng.",
          "explanation": "Matching cần tôn trọng kiểu và cấu trúc được consumer sử dụng, không chỉ so sánh nội dung nhìn giống nhau.",
          "options": [
            "Có, vì chuỗi \"true\" có ngữ nghĩa tương đương boolean true",
            "Có, nếu HTTP status code vẫn là 200 OK",
            "Không; giá trị có kiểu khác với hợp đồng.",
            "Chỉ không tương thích khi response thiếu header Content-Length"
          ],
          "correctOption": 2,
          "coreIdeaIds": [
            "pact.consumer-driven"
          ]
        },
        {
          "id": "api-contract-testing.review.demo.05",
          "prompt": "Dùng regex matcher `.*` cho trường `publishedAt` định dạng ISO-8601 gây rủi ro gì?",
          "answer": "Matcher quá rộng khiến chuỗi rỗng hoặc ngày sai định dạng vẫn pass contract và chỉ lỗi khi lên runtime.",
          "explanation": "Regex matcher cần đủ chặt theo format consumer parse, tránh biến contract check thành kiểm tra hình thức vô nghĩa.",
          "coreIdeaIds": [
            "pact.consumer-driven"
          ]
        },
        {
          "id": "api-contract-testing.review.demo.06",
          "prompt": "Khi nào matcher linh hoạt theo kiểu dữ liệu có ích hơn so khớp chuỗi tuyệt đối?",
          "answer": "Khi giá trị biến đổi theo từng lần chạy nhưng kiểu và cấu trúc vẫn là điều consumer cần.",
          "explanation": "Ví dụ ID sinh mới có thể đổi; contract nên kiểm hình dạng thay vì cố định một ID fixture.",
          "coreIdeaIds": [
            "pact.consumer-driven"
          ]
        },
        {
          "id": "api-contract-testing.review.demo.07",
          "prompt": "Provider có ba consumer với nhu cầu khác nhau. Verification chỉ chạy contract của consumer mới nhất đủ không?",
          "answer": "Không; cần xác minh mọi contract còn được hỗ trợ theo ma trận phát hành.",
          "explanation": "Một provider change có thể giữ một consumer nhưng làm consumer khác hỏng.",
          "coreIdeaIds": [
            "pact.fast-integration-feedback"
          ]
        },
        {
          "id": "api-contract-testing.review.demo.08",
          "prompt": "Contract test cho `GET /courses` pass với mock cục bộ. Vì sao vẫn cần integration test riêng cho xác thực và phân quyền?",
          "answer": "Vì Pact kiểm tra shape và giao tiếp interaction giả lập, không xác minh được gateway JWT validation, 401/403 hay rule ownership thật.",
          "explanation": "Auth boundary và network wiring nằm ngoài phạm vi mock contract; bỏ qua integration test dễ làm lọt lỗ hổng phân quyền.",
          "coreIdeaIds": [
            "api-contract-testing.idea.provider-states",
            "pact.fast-integration-feedback"
          ]
        },
        {
          "id": "api-contract-testing.review.demo.09",
          "prompt": "Vì sao state setup không nên phụ thuộc thứ tự suite hoặc dữ liệu của một test khác?",
          "answer": "Vì mỗi interaction cần tự tạo tiền đề của nó để chạy độc lập và lặp lại được.",
          "explanation": "Phụ thuộc thứ tự làm test flaky và khiến contract không chỉ ra chính xác điều kiện provider cần.",
          "coreIdeaIds": [
            "api-contract-testing.idea.provider-states"
          ]
        },
        {
          "id": "api-contract-testing.review.demo.10",
          "prompt": "Một PR bên provider đổi tên trường `courseId` thành `id`. Bước nào trong CI giúp bắt lỗi sớm nhất trước khi merge?",
          "answer": "Chạy provider verification trong CI của PR dựa trên các contract đã công bố trên Pact Broker và kiểm tra cổng `can-i-deploy` trước khi merge/deploy.",
          "explanation": "Provider CI tải contract từ Pact Broker để phát hiện mismatch ngay trên PR của provider mà không cần đợi chạy E2E thủ công toàn hệ thống.",
          "coreIdeaIds": [
            "pact.fast-integration-feedback"
          ]
        }
      ],
      "practice": [
        {
          "id": "api-contract-testing.practice.demo",
          "title": "Thiết kế Pact interaction, provider state và ma trận 3 kết quả xác minh",
          "instructions": "Tạo tệp Pact interaction JSON cho màn hình chi tiết khóa học (`GET /courses/{id}`): khai báo `providerStates` dựng được độc lập, type/regex matcher cho `id`, `title`, `published`, `publishedAt`. Lập bảng ghi 3 kịch bản kết quả provider verification: (1) pass tương thích dù provider thêm field mới `updatedBy`, (2) fail do `published` trả chuỗi `\"true\"`, (3) fail do thiếu trường bắt buộc `title`. Nêu riêng 1 integration check cho auth 401/403 nằm ngoài Pact; không gọi dịch vụ bên ngoài.",
          "sourceIds": [
            "src.official.pact",
            "demo.fowler.cdc",
            "demo.pact.matching",
            "demo.pact.provider-states",
            "demo.pact.can-i-deploy"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiểm thử hợp đồng API với Consumer-Driven Contract Testing (Pact)",
      "sourceIds": [
        "src.official.pact",
        "demo.fowler.cdc",
        "demo.pact.matching",
        "demo.pact.provider-states",
        "demo.pact.can-i-deploy"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-12-04; linked Pact matching/provider-states/can-i-deploy and Fowler CDC references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "appsec-owasp-top10",
    "title": "OWASP Top 10:2025 — Nhận diện và ưu tiên rủi ro ứng dụng",
    "summary": "OWASP Top 10:2025 phân loại các vùng rủi ro ứng dụng để hỗ trợ nhận diện và ưu tiên rà soát; tài liệu awareness không thay hướng dẫn triển khai hay kiểm thử kiểm soát.",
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
          "description": "Giảm injection và SSRF bằng query tham số hóa, allowlist identifier, output encoding đúng ngữ cảnh, tránh shell input không tin cậy và giới hạn đích mạng do server truy cập."
        },
        {
          "id": "owasp.outcome.risk-categories",
          "description": "Nhận diện và phân loại các nhóm rủi ro OWASP Top 10:2025, đồng thời phân biệt tài liệu awareness với hướng dẫn triển khai kiểm soát."
        }
      ],
      "coreIdeas": [
        {
          "id": "owasp.access-control-first",
          "title": "Kiểm tra quyền tại ranh giới actor, object và hành động",
          "explanation": "Broken Access Control xảy ra khi actor thực hiện thao tác ngoài quyền được cấp; BOLA/IDOR là trường hợp kiểm tra quyền trên object bị thiếu. Token hợp lệ không chứng minh quyền trên ID do client gửi. Resolve resource trong phạm vi owner/tenant hoặc kiểm tra policy cho từng read/write; ví dụ WHERE id = :id AND owner_id = :actor khi đúng mô hình ownership. Vai trò Admin/Instructor còn cần phạm vi và thao tác được phép, không chỉ kiểm tra một role string. Test đổi actor với cùng ID trên cả list, detail, update và export.",
          "sourceIds": [
            "src.official.owasp-top10",
            "backend.owasp.authorization"
          ],
          "outcomeIds": [
            "owasp.outcome.idor"
          ]
        },
        {
          "id": "owasp.input-never-trusted",
          "title": "Dữ liệu người dùng gửi lên luôn là nguồn nguy cơ tiềm ẩn",
          "explanation": "Validate kiểu, độ dài, enum và định dạng ở boundary giúp dữ liệu phù hợp contract, nhưng không thay xử lý an toàn ở điểm sử dụng. SQL parameterization giữ dữ liệu tách cú pháp; tên bảng/cột thường không bind được nên dùng allowlist. Với XSS, encode theo ngữ cảnh HTML/attribute/URL, dùng textContent cho text và sanitizer phù hợp khi cho phép HTML. Không dùng URL encode thay HTML escaping hoặc nối input vào shell. CSP là lớp phòng thủ bổ sung, không thay việc sửa sink.",
          "sourceIds": [
            "src.official.owasp-top10",
            "enrich.p1.owasp.sqli",
            "enrich.p1.owasp.xss"
          ],
          "outcomeIds": [
            "owasp.outcome.injection"
          ]
        },
        {
          "id": "appsec-owasp-top10.idea.ssrf-config",
          "title": "SSRF và cấu hình sai mở ranh giới ngoài ý muốn",
          "explanation": "SSRF khiến server truy cập đích do attacker chi phối, có thể chạm metadata cloud hoặc dịch vụ nội bộ. Nếu chỉ cần gọi một số partner, allowlist scheme/host/port, kiểm tra địa chỉ phân giải và từng redirect, kết hợp egress policy; URL trông hợp lệ không chứng minh đích an toàn. Security misconfiguration gồm debug endpoint công khai, quyền mặc định rộng, storage public và secret trong lỗi. Tắt tính năng không dùng, cập nhật dependency và review cấu hình triển khai; WAF không thay ownership hay xử lý sink đúng.",
          "sourceIds": [
            "enrich.p1.owasp.ssrf"
          ],
          "outcomeIds": [
            "owasp.outcome.injection"
          ]
        },
        {
          "id": "owasp.risk-categories",
          "title": "OWASP Top 10 phân loại rủi ro để ưu tiên đánh giá",
          "explanation": "OWASP Top 10:2025 nhóm các rủi ro ứng dụng, gồm Authentication Failures, Broken Access Control, Injection và các nhóm khác. Dùng taxonomy để nhận diện vùng cần rà soát; bản thân danh sách không chứng minh rằng một kiểm soát đã triển khai hoặc hoạt động.",
          "sourceIds": [
            "src.official.owasp-top10"
          ],
          "outcomeIds": [
            "owasp.outcome.risk-categories"
          ]
        }
      ],
      "sourceIds": [
        "src.official.owasp-top10",
        "backend.owasp.authorization",
        "enrich.p1.owasp.sqli",
        "enrich.p1.owasp.xss",
        "enrich.p1.owasp.ssrf"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.owasp-top10",
          "supports": "Phân loại Broken Access Control và Injection thành nhóm rủi ro; đây không phải hướng dẫn triển khai biện pháp xử lý.",
          "coreIdeaIds": [
            "owasp.access-control-first",
            "owasp.input-never-trusted"
          ]
        },
        {
          "sourceId": "backend.owasp.authorization",
          "supports": "Kiểm tra quyền tại ranh giới actor, object và hành động",
          "coreIdeaIds": [
            "owasp.access-control-first"
          ]
        },
        {
          "sourceId": "enrich.p1.owasp.sqli",
          "supports": "Dữ liệu người dùng gửi lên luôn là nguồn nguy cơ tiềm ẩn",
          "coreIdeaIds": [
            "owasp.input-never-trusted"
          ]
        },
        {
          "sourceId": "enrich.p1.owasp.xss",
          "supports": "Dữ liệu người dùng gửi lên luôn là nguồn nguy cơ tiềm ẩn",
          "coreIdeaIds": [
            "owasp.input-never-trusted"
          ]
        },
        {
          "sourceId": "enrich.p1.owasp.ssrf",
          "supports": "SSRF và cấu hình sai mở ranh giới ngoài ý muốn",
          "coreIdeaIds": [
            "appsec-owasp-top10.idea.ssrf-config"
          ]
        },
        {
          "sourceId": "src.official.owasp-top10",
          "supports": "OWASP Top 10:2025 classifies application risk categories; this reference supports risk identification only, not control implementation.",
          "coreIdeaIds": [
            "owasp.risk-categories"
          ]
        }
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "User A sửa `/documents/12` thành `/documents/13` thuộc user B. Server-side query kiểm tra ownership/tenant trước read/update và test xác nhận đổi actor bị từ chối."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "appsec-owasp-top10.review.1",
          "prompt": "Người dùng đổi object ID trong URL nhưng giữ JWT hợp lệ; kiểm soát nào chặn IDOR?",
          "answer": "Authorization phía server trên resource đã resolve, gồm owner/tenant và action.",
          "explanation": "Authentication hợp lệ không trao quyền cho mọi object.",
          "coreIdeaIds": [
            "owasp.access-control-first"
          ]
        },
        {
          "id": "appsec-owasp-top10.review.2",
          "prompt": "Vì sao kiểm tra ID ở UI không chặn truy cập ngang?",
          "answer": "Caller có thể gọi endpoint trực tiếp hoặc sửa request.",
          "explanation": "Mỗi server-side operation phải enforce policy.",
          "coreIdeaIds": [
            "owasp.access-control-first"
          ]
        },
        {
          "id": "appsec-owasp-top10.review.3",
          "prompt": "Parameterized SQL và HTML output encoding khác nhau thế nào?",
          "answer": "Parameterization tách value khỏi SQL syntax; output encoding làm value an toàn trong context HTML.",
          "explanation": "Biện pháp phải khớp sink; validate input không thay chúng.",
          "coreIdeaIds": [
            "owasp.input-never-trusted"
          ]
        },
        {
          "id": "appsec-owasp-top10.review.4",
          "prompt": "Input đã qua client validation thì server cần làm gì?",
          "answer": "Validate cấu trúc, range, size và policy lại ở trust boundary server.",
          "explanation": "Client có thể bị bỏ qua hoàn toàn.",
          "coreIdeaIds": [
            "owasp.input-never-trusted"
          ]
        },
        {
          "id": "appsec-owasp-top10.review.5",
          "prompt": "Khi thử authorization theo owner, test matrix tối thiểu nên đổi gì?",
          "answer": "Giữ resource ID, đổi actor/tenant và thử read lẫn write/delete.",
          "explanation": "Covers object-level permission, không chỉ route-level role.",
          "coreIdeaIds": [
            "owasp.access-control-first"
          ]
        },
        {
          "id": "appsec-owasp-top10.review.ssrf",
          "prompt": "API tải ảnh từ URL bất kỳ có rủi ro gì dù chỉ trả về ảnh?",
          "answer": "Server có thể bị dùng truy cập mạng nội bộ hoặc metadata cloud qua SSRF.",
          "explanation": "Kiểm soát destination và redirect, giới hạn response/timeout và mạng egress; kiểm tra phần mở rộng .png không đủ.",
          "coreIdeaIds": [
            "appsec-owasp-top10.idea.ssrf-config"
          ]
        },
        {
          "id": "appsec-owasp-top10.review.xss",
          "prompt": "Dùng SQL parameterization có ngăn XSS khi hiển thị bình luận không?",
          "answer": "Không; parameterization bảo vệ SQL sink, còn XSS cần output encoding hoặc sanitization đúng ngữ cảnh.",
          "explanation": "Cùng dữ liệu đi qua nhiều sink cần biện pháp riêng ở từng nơi sử dụng.",
          "coreIdeaIds": [
            "owasp.input-never-trusted"
          ]
        },
        {
          "id": "appsec-owasp-top10.review.taxonomy",
          "prompt": "OWASP Top 10 giúp ích điều gì và không chứng minh điều gì?",
          "answer": "Giúp nhận diện, phân loại và ưu tiên vùng rủi ro; không chứng minh biện pháp phòng vệ đã triển khai hoặc hoạt động.",
          "explanation": "Phân biệt taxonomy awareness với hướng dẫn và bằng chứng kiểm thử kiểm soát.",
          "coreIdeaIds": [
            "owasp.risk-categories"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Bảo mật Ứng dụng Web theo tiêu chuẩn OWASP Top 10",
      "sourceIds": [
        "src.official.owasp-top10",
        "backend.owasp.authorization",
        "enrich.p1.owasp.sqli",
        "enrich.p1.owasp.xss",
        "enrich.p1.owasp.ssrf"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "description": "Cấu hình dịch vụ và options qua DI, chọn đúng vòng đời (Transient, Scoped, Singleton) để tránh captive dependencies và quản lý cấu hình nhất quán."
        }
      ],
      "coreIdeas": [
        {
          "id": "aspnet.middleware-pipeline",
          "title": "Middleware xử lý request theo thứ tự pipeline",
          "explanation": "Middleware bao quanh pipeline: request đi theo thứ tự đăng ký, response trở lại ngược thứ tự. Authentication cần thiết lập principal trước authorization; thứ tự sai đổi semantics. Trade-off: pipeline composable nhưng mỗi middleware phải có vị trí và hành vi short-circuit rõ. Middleware short-circuit có thể không gọi next delegate; exception/auth/routing middleware vì vậy ảnh hưởng phạm vi xử lý của lớp sau. Đọc thứ tự thật trong Program.cs, không suy ra chỉ từ tên middleware.",
          "sourceIds": [
            "src.official.aspnet-core",
            "enrich.p1.aspnet.middleware",
            "enrich.p1.aspnet.middleware-scoped"
          ],
          "outcomeIds": [
            "aspnet-arch.outcome.middleware"
          ]
        },
        {
          "id": "aspnet.service-lifetimes",
          "title": "Hiểu rõ vòng đời: Transient tạo mới mỗi lần, Scoped tạo một lần mỗi request, Singleton một lần duy nhất",
          "explanation": "Transient tạo khi resolve, scoped tồn tại trong scope (thường một request), singleton tồn tại suốt container. Singleton không nên giữ scoped state; middleware thường sống application-wide nên nhận scoped service ở InvokeAsync. Trade-off: lifetime dài giảm khởi tạo nhưng làm concurrency và state sharing quan trọng hơn.",
          "sourceIds": [
            "src.official.aspnet-core",
            "enrich.p1.aspnet.middleware-scoped",
            "enrich.p1.dotnet.di-lifetimes"
          ],
          "outcomeIds": [
            "aspnet-arch.outcome.lifecycles"
          ]
        },
        {
          "id": "aspnet-core-architecture.idea.api-style",
          "title": "Controller và Minimal API cùng đi qua HTTP pipeline",
          "explanation": "Controller tổ chức endpoint bằng class/action và convention, phù hợp khi cần các tính năng MVC/filter có sẵn. Minimal API khai báo route handler trực tiếp và dùng endpoint filter/DI; hữu ích cho API gọn. Cả hai cần validate input, authorize resource, trả status/response contract ổn định và xử lý exception. Chọn theo nhu cầu tổ chức/test, không suy Minimal API luôn thiếu cấu trúc hoặc controller tự an toàn hơn.",
          "sourceIds": [
            "enrich.p1.aspnet.apis"
          ],
          "outcomeIds": [
            "aspnet-arch.outcome.middleware"
          ]
        },
        {
          "id": "aspnet-core-architecture.idea.options",
          "title": "Options binding giữ cấu hình có kiểu và được validate",
          "explanation": "ASP.NET Core ghép configuration provider như JSON/environment/command line theo thứ tự ưu tiên, nên giá trị cuối không chỉ do appsettings.json quyết định. Bind section vào options class và validate required/range; ValidateOnStart giúp fail sớm thay vì lỗi khi dùng. IOptions phù hợp cấu hình ổn định, IOptionsSnapshot có scope cho lần request và IOptionsMonitor hỗ trợ theo dõi thay đổi theo cơ chế provider. Không giả định mọi provider tự reload hoặc mọi config được đổi runtime an toàn. Secret lấy từ nơi được kiểm soát, không commit cùng JSON.",
          "sourceIds": [
            "enrich.p1.aspnet.options"
          ],
          "outcomeIds": [
            "aspnet-arch.outcome.lifecycles"
          ]
        }
      ],
      "sourceIds": [
        "src.official.aspnet-core",
        "enrich.p1.aspnet.middleware",
        "enrich.p1.aspnet.middleware-scoped",
        "enrich.p1.dotnet.di-lifetimes",
        "enrich.p1.aspnet.apis",
        "enrich.p1.aspnet.options"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.aspnet-core",
          "supports": "Middleware xử lý request theo thứ tự pipeline; Hiểu rõ vòng đời: Transient tạo mới mỗi lần, Scoped tạo một lần mỗi request, Singleton một lần duy nhất",
          "coreIdeaIds": [
            "aspnet.middleware-pipeline",
            "aspnet.service-lifetimes"
          ]
        },
        {
          "sourceId": "enrich.p1.aspnet.middleware",
          "supports": "Middleware xử lý request theo thứ tự pipeline",
          "coreIdeaIds": [
            "aspnet.middleware-pipeline"
          ]
        },
        {
          "sourceId": "enrich.p1.aspnet.middleware-scoped",
          "supports": "Middleware xử lý request theo thứ tự pipeline; Hiểu rõ vòng đời: Transient tạo mới mỗi lần, Scoped tạo một lần mỗi request, Singleton một lần duy nhất",
          "coreIdeaIds": [
            "aspnet.middleware-pipeline",
            "aspnet.service-lifetimes"
          ]
        },
        {
          "sourceId": "enrich.p1.dotnet.di-lifetimes",
          "supports": "Hiểu rõ vòng đời: Transient tạo mới mỗi lần, Scoped tạo một lần mỗi request, Singleton một lần duy nhất",
          "coreIdeaIds": [
            "aspnet.service-lifetimes"
          ]
        },
        {
          "sourceId": "enrich.p1.aspnet.apis",
          "supports": "Controller và Minimal API cùng đi qua HTTP pipeline",
          "coreIdeaIds": [
            "aspnet-core-architecture.idea.api-style"
          ]
        },
        {
          "sourceId": "enrich.p1.aspnet.options",
          "supports": "Options binding giữ cấu hình có kiểu và được validate",
          "coreIdeaIds": [
            "aspnet-core-architecture.idea.options"
          ]
        }
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "Đặt routing, authentication rồi authorization theo pipeline contract; DbContext scoped được resolve cho request thay vì giữ trong middleware sống lâu."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "aspnet-core-architecture.review.1",
          "prompt": "Nếu `UseAuthorization` chạy trước `UseAuthentication`, policy thiếu thông tin nào?",
          "answer": "Authenticated principal/claims được authentication middleware thiết lập.",
          "explanation": "Pipeline order làm thay đổi request semantics.",
          "coreIdeaIds": [
            "aspnet.middleware-pipeline"
          ]
        },
        {
          "id": "aspnet-core-architecture.review.2",
          "prompt": "Middleware instance sống lâu muốn dùng scoped DbContext nên inject ở đâu?",
          "answer": "Tham số `InvokeAsync`, để DI resolve trong request scope.",
          "explanation": "Constructor có thể giữ scoped instance qua nhiều request.",
          "coreIdeaIds": [
            "aspnet.service-lifetimes"
          ]
        },
        {
          "id": "aspnet-core-architecture.review.3",
          "prompt": "Singleton service ghi user hiện tại vào field có thể gây lỗi gì?",
          "answer": "Concurrent requests có thể đọc/ghi chéo user state.",
          "explanation": "Singleton cần thread-safe và không giữ request-specific data.",
          "coreIdeaIds": [
            "aspnet.service-lifetimes"
          ]
        },
        {
          "id": "aspnet-core-architecture.review.4",
          "prompt": "Transient và scoped có khác nhau khi được inject nhiều lần trong request?",
          "answer": "Transient có thể tạo instance mới mỗi resolve; scoped dùng chung trong cùng scope.",
          "explanation": "Lifetime ảnh hưởng state và unit-of-work behavior.",
          "coreIdeaIds": [
            "aspnet.service-lifetimes"
          ]
        },
        {
          "id": "aspnet-core-architecture.review.5",
          "prompt": "`UseAuthentication` có tự khóa endpoint chưa được phép không?",
          "answer": "Không; authorization middleware/policy phải áp quyền.",
          "explanation": "Authentication nhận diện, authorization quyết định access.",
          "coreIdeaIds": [
            "aspnet.middleware-pipeline"
          ]
        },
        {
          "id": "aspnet-core-architecture.review.options",
          "prompt": "Config JSON có giá trị đúng nhưng ứng dụng dùng giá trị khác; kiểm tra gì?",
          "answer": "Thứ tự provider và override từ environment/command line cùng section binding.",
          "explanation": "ValidateOnStart phát hiện thiếu/sai định dạng, không quyết định thay bạn giá trị nghiệp vụ đúng.",
          "coreIdeaIds": [
            "aspnet-core-architecture.idea.options"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiến trúc ASP.NET Core: Middleware Pipeline và Dependency Injection",
      "sourceIds": [
        "src.official.aspnet-core",
        "enrich.p1.aspnet.middleware",
        "enrich.p1.aspnet.middleware-scoped",
        "enrich.p1.dotnet.di-lifetimes",
        "enrich.p1.aspnet.apis",
        "enrich.p1.aspnet.options"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "description": "Quản lý trạng thái persistence của EF Core: theo dõi thay đổi entity để ghi dữ liệu và đồng bộ cấu trúc cơ sở dữ liệu bằng Migrations."
        },
        {
          "id": "efcore.outcome.performance",
          "description": "Chọn tracking hoặc AsNoTracking theo nhu cầu cập nhật và đo ảnh hưởng lên query, allocation và identity resolution."
        }
      ],
      "coreIdeas": [
        {
          "id": "ef.change-tracker",
          "title": "Change Tracker theo dõi trạng thái các thực thể để tự động sinh câu lệnh UPDATE",
          "explanation": "EF Core theo dõi identity và thay đổi entity tracking để SaveChanges ghi cập nhật; truy vấn chỉ đọc có thể dùng AsNoTracking để giảm bookkeeping. Không giả định tracker luôn giữ một bản sao đầy đủ mỗi entity. Trade-off: tracking tiện cho unit of work nhưng tiêu tốn bộ nhớ và không phù hợp mọi query.",
          "sourceIds": [
            "src.official.aspnet-core",
            "enrich.p1.efcore.tracking"
          ],
          "outcomeIds": [
            "efcore.outcome.migrations",
            "efcore.outcome.performance"
          ]
        },
        {
          "id": "ef.eager-loading",
          "title": "Nạp quan hệ theo nhu cầu, đo N+1 và cartesian explosion",
          "explanation": "Include nạp navigation cùng truy vấn theo provider/configuration; nhiều collection JOIN có thể nhân hàng và lặp dữ liệu parent. Projection chọn đúng cột giảm dữ liệu truyền; split query giảm cartesian explosion nhưng tăng roundtrip và cần hiểu tính nhất quán giữa query. Lazy loading trong loop dễ tạo N+1. Đo generated SQL, rows và query count trước khi thêm Include hoặc tắt tracking.",
          "sourceIds": [
            "src.official.aspnet-core",
            "enrich.p1.efcore.efficient-queries"
          ],
          "outcomeIds": [
            "efcore.outcome.performance"
          ]
        },
        {
          "id": "aspnet-efcore-data.idea.migrations",
          "title": "Migration là thay đổi schema cần review",
          "explanation": "DbContext biểu diễn phiên làm việc với database, DbSet là điểm truy vấn entity; context không thread-safe và không nên dùng chung giữa request. Migration so sánh model với snapshot để sinh thay đổi schema; vẫn phải đọc SQL, kiểm tra backfill/index/lock và backup trước khi áp dụng. Rename bị hiểu là drop/add có thể mất dữ liệu nếu không sửa migration. Dùng quy trình deploy tương thích khi app phiên bản cũ và mới cùng chạy; không mặc định chạy migration lúc startup trên mọi replica.",
          "sourceIds": [
            "enrich.p1.ef.migrations"
          ],
          "outcomeIds": [
            "efcore.outcome.migrations"
          ]
        },
        {
          "id": "aspnet-efcore-data.idea.mapping",
          "title": "Convention, annotation và Fluent API cấu hình model",
          "explanation": "EF suy model từ convention rồi cho cấu hình qua data annotation và Fluent API trong OnModelCreating; cấu hình explicit có thể override convention. Khai báo key, required, length, relationship và delete behavior theo nghiệp vụ, không mặc định mọi navigation quyết định đúng cardinality. Model configuration ảnh hưởng migration/SQL theo provider; compile đúng không chứng minh database đang có constraint. Tách IEntityTypeConfiguration theo entity khi model lớn, review generated migration và test integrity trên database đích.",
          "sourceIds": [
            "enrich.p1.ef.model"
          ],
          "outcomeIds": [
            "efcore.outcome.migrations"
          ]
        }
      ],
      "sourceIds": [
        "src.official.aspnet-core",
        "enrich.p1.efcore.tracking",
        "enrich.p1.efcore.efficient-queries",
        "enrich.p1.ef.migrations",
        "enrich.p1.ef.model"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.aspnet-core",
          "supports": "Change Tracker theo dõi trạng thái các thực thể để tự động sinh câu lệnh UPDATE; Nạp quan hệ theo nhu cầu, đo N+1 và cartesian explosion",
          "coreIdeaIds": [
            "ef.change-tracker",
            "ef.eager-loading"
          ]
        },
        {
          "sourceId": "enrich.p1.efcore.tracking",
          "supports": "Change Tracker theo dõi trạng thái các thực thể để tự động sinh câu lệnh UPDATE",
          "coreIdeaIds": [
            "ef.change-tracker"
          ]
        },
        {
          "sourceId": "enrich.p1.efcore.efficient-queries",
          "supports": "Nạp quan hệ theo nhu cầu, đo N+1 và cartesian explosion",
          "coreIdeaIds": [
            "ef.eager-loading"
          ]
        },
        {
          "sourceId": "enrich.p1.ef.migrations",
          "supports": "Migration là thay đổi schema cần review",
          "coreIdeaIds": [
            "aspnet-efcore-data.idea.migrations"
          ]
        },
        {
          "sourceId": "enrich.p1.ef.model",
          "supports": "Convention, annotation và Fluent API cấu hình model",
          "coreIdeaIds": [
            "aspnet-efcore-data.idea.mapping"
          ]
        }
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "Danh sách chỉ đọc dùng projection/no-tracking; endpoint cập nhật dùng tracking unit of work. Kiểm SQL để phát hiện N+1 hoặc nhiều Include gây cartesian expansion."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "aspnet-efcore-data.review.1",
          "prompt": "Entity tracking query được sửa rồi SaveChanges thì EF dùng thông tin nào?",
          "answer": "Change tracker nhận biết entity state/property changes để tạo persistence operations.",
          "explanation": "Tracker là unit-of-work mechanism, không phải database constraint.",
          "coreIdeaIds": [
            "ef.change-tracker"
          ]
        },
        {
          "id": "aspnet-efcore-data.review.2",
          "prompt": "Một report chỉ đọc hàng nghìn row nên bật tracking không?",
          "answer": "Thường dùng AsNoTracking/projection nếu không cần update entities qua context.",
          "explanation": "Giảm bookkeeping; không dùng no-tracking nếu kỳ vọng SaveChanges tự phát hiện sửa.",
          "coreIdeaIds": [
            "ef.change-tracker"
          ]
        },
        {
          "id": "aspnet-efcore-data.review.3",
          "prompt": "Hai collection Include trong một query có thể gây gì?",
          "answer": "Cartesian expansion làm tăng số hàng trả về và dữ liệu lặp.",
          "explanation": "Projection hoặc split query có trade-off roundtrips cần đo.",
          "coreIdeaIds": [
            "ef.eager-loading"
          ]
        },
        {
          "id": "aspnet-efcore-data.review.4",
          "prompt": "Cách phát hiện N+1 đáng tin hơn là đo gì?",
          "answer": "SQL/query count và roundtrips trên workload đại diện.",
          "explanation": "Code nhìn như một LINQ query vẫn có thể phát nhiều query do lazy loading.",
          "coreIdeaIds": [
            "ef.eager-loading"
          ]
        },
        {
          "id": "aspnet-efcore-data.review.5",
          "prompt": "Có thể chia sẻ một DbContext qua hai task đồng thời không?",
          "answer": "Không; DbContext không thread-safe.",
          "explanation": "Mỗi operation độc lập cần context/scope riêng.",
          "coreIdeaIds": [
            "ef.change-tracker"
          ]
        },
        {
          "id": "aspnet-efcore-data.review.model",
          "prompt": "Khai báo required trong model có tự làm mọi database hiện có từ chối NULL ngay không?",
          "answer": "Không; schema hiện tại cần migration/constraint tương ứng được áp dụng.",
          "explanation": "Đọc model và schema thật, kiểm tra backfill dữ liệu cũ trước khi thêm NOT NULL.",
          "coreIdeaIds": [
            "aspnet-efcore-data.idea.mapping"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Truy cập cơ sở dữ liệu với Entity Framework Core",
      "sourceIds": [
        "src.official.aspnet-core",
        "enrich.p1.efcore.tracking",
        "enrich.p1.efcore.efficient-queries",
        "enrich.p1.ef.migrations",
        "enrich.p1.ef.model"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "description": "Chọn giữa EC2, ECS, Lambda và RDS theo đặc thù tải; phân biệt năng lực compute với availability, replica và backup do dịch vụ dữ liệu quản lý."
        }
      ],
      "coreIdeas": [
        {
          "id": "aws.s3-object-storage",
          "title": "S3 cung cấp object storage qua API",
          "explanation": "S3 lưu object theo key và metadata qua API, không có đầy đủ semantics filesystem. Durability/cost/access phụ thuộc region, storage class và cấu hình; versioning/backup vẫn là quyết định riêng. Trade-off: lưu object mở rộng tốt nhưng app cần quản lý lifecycle và quyền. Object key có thể chứa slash như prefix nhưng API không cung cấp mọi thao tác atomic của filesystem. Access policy, lifecycle và version retention ảnh hưởng chi phí/khả năng khôi phục; chọn storage class theo access pattern.",
          "sourceIds": [
            "src.official.aws",
            "enrich.p1.aws.s3"
          ],
          "outcomeIds": [
            "aws-core.outcome.s3"
          ]
        },
        {
          "id": "aws.serverless-lambda",
          "title": "Lambda thực thi handler theo event trong giới hạn dịch vụ",
          "explanation": "Lambda xử lý event/request trong giới hạn dịch vụ; chi phí phụ thuộc invocation, thời lượng, memory và dịch vụ liên quan, không mặc nhiên thấp hơn compute chạy liên tục. Trade-off: giảm quản trị server nhưng cold start, timeout, concurrency và event retry ảnh hưởng thiết kế. Request retry có thể phát lại event nên handler cần idempotent output. Execution timeout và concurrency cap phải khớp worst-case latency; cold start, network/database connection và downstream quota vẫn tác động p99.",
          "sourceIds": [
            "src.official.aws",
            "enrich.p1.aws.lambda"
          ],
          "outcomeIds": [
            "aws-core.outcome.compute"
          ]
        },
        {
          "id": "aws-compute-storage.idea.compute",
          "title": "EC2, ECS và Lambda chia trách nhiệm vận hành khác nhau",
          "explanation": "EC2 cho quyền kiểm soát hệ điều hành, instance và AMI, phù hợp workload dài hoặc cần runtime đặc thù; người dùng quản lý patch/capacity. EBS là block storage gắn theo giới hạn AZ, không phải S3. ECS quản lý task/service container trên EC2 hoặc Fargate; Fargate giảm quản trị host nhưng vẫn cần image, network, IAM và quota. Lambda hợp event/ngắn trong giới hạn runtime; tránh chọn chỉ vì nhãn serverless. So sánh throughput, p99, cold start, thời lượng và chi phí ở tải thực, kể cả datastore và egress.",
          "sourceIds": [
            "enrich.p1.aws.ec2",
            "enrich.p1.aws.ecs"
          ],
          "outcomeIds": [
            "aws-core.outcome.compute"
          ]
        },
        {
          "id": "aws-compute-storage.idea.rds",
          "title": "RDS: failover, replica đọc và backup giải quyết việc khác nhau",
          "explanation": "RDS quản lý nhiều công việc vận hành database nhưng app vẫn chịu schema, query, capacity và quyền truy cập. Multi-AZ DB instance có standby cho failover, không dùng standby đó để chia tải đọc; Multi-AZ DB cluster có kiến trúc khác và standby có thể phục vụ đọc. Read replica thường phục vụ scale đọc với độ trễ replication; không mặc định read-after-write nhất quán. Backup/PITR giúp khôi phục sai dữ liệu; failover không cứu thao tác DELETE hợp lệ bị nhầm.",
          "sourceIds": [
            "enrich.p1.aws.rds"
          ],
          "outcomeIds": [
            "aws-core.outcome.compute"
          ]
        }
      ],
      "sourceIds": [
        "src.official.aws",
        "enrich.p1.aws.s3",
        "enrich.p1.aws.lambda",
        "enrich.p1.aws.ec2",
        "enrich.p1.aws.ecs",
        "enrich.p1.aws.rds"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.aws",
          "supports": "S3 cung cấp object storage qua API; Lambda thực thi handler theo event trong giới hạn dịch vụ",
          "coreIdeaIds": [
            "aws.s3-object-storage",
            "aws.serverless-lambda"
          ]
        },
        {
          "sourceId": "enrich.p1.aws.s3",
          "supports": "S3 cung cấp object storage qua API",
          "coreIdeaIds": [
            "aws.s3-object-storage"
          ]
        },
        {
          "sourceId": "enrich.p1.aws.lambda",
          "supports": "Lambda thực thi handler theo event trong giới hạn dịch vụ",
          "coreIdeaIds": [
            "aws.serverless-lambda"
          ]
        },
        {
          "sourceId": "enrich.p1.aws.ec2",
          "supports": "EC2, ECS và Lambda chia trách nhiệm vận hành khác nhau",
          "coreIdeaIds": [
            "aws-compute-storage.idea.compute"
          ]
        },
        {
          "sourceId": "enrich.p1.aws.ecs",
          "supports": "EC2, ECS và Lambda chia trách nhiệm vận hành khác nhau",
          "coreIdeaIds": [
            "aws-compute-storage.idea.compute"
          ]
        },
        {
          "sourceId": "enrich.p1.aws.rds",
          "supports": "RDS: failover, replica đọc và backup giải quyết việc khác nhau",
          "coreIdeaIds": [
            "aws-compute-storage.idea.rds"
          ]
        }
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "Object upload kích hoạt handler idempotent; role chỉ đọc prefix input và ghi prefix output. Theo dõi retry, timeout và chi phí invocation."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "aws-compute-storage.review.1",
          "prompt": "S3 key `photos/a.jpg` có phải thư mục filesystem thật không?",
          "answer": "Không; đó là object key, slash thường là quy ước prefix trong cách hiển thị.",
          "explanation": "API object có semantics riêng so với rename/move file trên filesystem.",
          "coreIdeaIds": [
            "aws.s3-object-storage"
          ]
        },
        {
          "id": "aws-compute-storage.review.2",
          "prompt": "Upload event đến hai lần thì Lambda resize cần gì?",
          "answer": "Idempotent output key hoặc deduplication để duplicate event không làm sai side effect.",
          "explanation": "Event-driven retries/duplicates phải được tính vào thiết kế.",
          "coreIdeaIds": [
            "aws.serverless-lambda"
          ]
        },
        {
          "id": "aws-compute-storage.review.3",
          "prompt": "Khi nào Lambda có thể tốn hơn compute liên tục?",
          "answer": "Khi invocation/duration/resource hoặc ancillary costs cao so với workload steady-state.",
          "explanation": "So sánh cost theo workload và operational constraints.",
          "coreIdeaIds": [
            "aws.serverless-lambda"
          ]
        },
        {
          "id": "aws-compute-storage.review.4",
          "prompt": "Versioning object có thay được backup/restore test?",
          "answer": "Không; versioning giúp giữ versions nhưng policy, deletion, account compromise và restore process vẫn quan trọng.",
          "explanation": "Thực hành khôi phục chứng minh khả năng phục hồi.",
          "coreIdeaIds": [
            "aws.s3-object-storage"
          ]
        },
        {
          "id": "aws-compute-storage.review.5",
          "prompt": "Pre-signed URL là quyền truy cập nào?",
          "answer": "Bearer URL cấp quyền giới hạn theo request/expiry; ai có URL có thể dùng trong thời gian hiệu lực.",
          "explanation": "Không log/phơi URL và chọn expiry hẹp.",
          "coreIdeaIds": [
            "aws.s3-object-storage"
          ]
        },
        {
          "id": "aws-compute-storage.review.rds",
          "prompt": "Multi-AZ có thay thế backup và read replica không?",
          "answer": "Không. Availability/failover, khả năng scale đọc và khôi phục dữ liệu là các mục tiêu khác nhau.",
          "explanation": "Kiểm tra loại deployment, replication lag và bài thử restore theo yêu cầu ứng dụng.",
          "coreIdeaIds": [
            "aws-compute-storage.idea.rds"
          ]
        },
        {
          "id": "aws-compute-storage.review.compute",
          "prompt": "Khi nào EC2 hợp lý hơn Lambda?",
          "answer": "Khi cần quyền kiểm soát OS/runtime hoặc công việc dài và tải ổn định vượt tính phù hợp của function runtime.",
          "explanation": "Đo tổng chi phí và vận hành thay vì mặc định serverless luôn rẻ hơn.",
          "coreIdeaIds": [
            "aws-compute-storage.idea.compute"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Các dịch vụ cốt lõi AWS: EC2, S3, RDS và Lambda",
      "sourceIds": [
        "src.official.aws",
        "enrich.p1.aws.s3",
        "enrich.p1.aws.lambda",
        "enrich.p1.aws.ec2",
        "enrich.p1.aws.ecs",
        "enrich.p1.aws.rds"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "title": "VPC tạo ranh giới mạng cần cấu hình route và policy",
          "explanation": "VPC giới hạn đường mạng qua route, security groups, ACL, endpoints và load balancer; nó không thay authorization/IAM. Private subnet tự nó không chứng minh mọi đường truy cập đã đóng. Trade-off: segmentation giảm exposure nhưng cần kiểm tra cả ingress lẫn egress. Route table quyết định path; security group/stateful rules và network ACL giới hạn traffic theo semantics khác nhau. Review cả inbound lẫn outbound, public IP và service endpoint; “private subnet” chỉ là một phần topology.",
          "sourceIds": [
            "src.official.aws",
            "enrich.p1.aws.vpc"
          ],
          "outcomeIds": [
            "aws-net.outcome.vpc"
          ]
        },
        {
          "id": "aws.iam-roles-temporary",
          "title": "IAM role cấp credential tạm thời theo policy",
          "explanation": "Role cung cấp credential tạm thời cho workload thay vì khóa dài hạn trong code. Credential tạm thời vẫn cần policy tối thiểu và trust relationship đúng; bị đánh cắp trong thời hạn còn hiệu lực vẫn có thể bị lạm dụng. Trade-off: segmentation giảm network exposure nhưng route, endpoint, SG và IAM cần vận hành cùng nhau; mạng private không thay authorization.",
          "sourceIds": [
            "src.official.aws",
            "enrich.p1.aws.iam-roles"
          ],
          "outcomeIds": [
            "aws-net.outcome.iam"
          ]
        }
      ],
      "sourceIds": [
        "src.official.aws",
        "enrich.p1.aws.vpc",
        "enrich.p1.aws.iam-roles"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.aws",
          "supports": "VPC tạo ranh giới mạng cần cấu hình route và policy; IAM role cấp credential tạm thời theo policy",
          "coreIdeaIds": [
            "aws.vpc-isolation",
            "aws.iam-roles-temporary"
          ]
        },
        {
          "sourceId": "enrich.p1.aws.vpc",
          "supports": "VPC tạo ranh giới mạng cần cấu hình route và policy",
          "coreIdeaIds": [
            "aws.vpc-isolation"
          ]
        },
        {
          "sourceId": "enrich.p1.aws.iam-roles",
          "supports": "IAM role cấp credential tạm thời theo policy",
          "coreIdeaIds": [
            "aws.iam-roles-temporary"
          ]
        }
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "Load balancer công khai gửi traffic tới app subnet; DB chỉ nhận từ app security group. Workload dùng role thay static access key."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "aws-networking-vpc.review.1",
          "prompt": "Private subnet có tự cho app gọi S3 mà không ra Internet không?",
          "answer": "Không; cần route/gateway endpoint hoặc network path phù hợp và policy cho phép.",
          "explanation": "Tên subnet không tạo connectivity hay authorization.",
          "coreIdeaIds": [
            "aws.vpc-isolation"
          ]
        },
        {
          "id": "aws-networking-vpc.review.2",
          "prompt": "Security group cho app-to-DB nên tham chiếu gì?",
          "answer": "Cho phép port DB từ security group của app thay vì mở CIDR rộng tùy tiện.",
          "explanation": "Segmentation thu nhỏ nguồn traffic được phép.",
          "coreIdeaIds": [
            "aws.vpc-isolation"
          ]
        },
        {
          "id": "aws-networking-vpc.review.3",
          "prompt": "NAT Gateway có mở inbound DB từ Internet không?",
          "answer": "Không; NAT chủ yếu cung cấp outbound path initiated từ private subnet.",
          "explanation": "Inbound/public exposure phụ thuộc route/public addressing/security controls khác.",
          "coreIdeaIds": [
            "aws.vpc-isolation"
          ]
        },
        {
          "id": "aws-networking-vpc.review.4",
          "prompt": "IAM role giảm rủi ro access key dài hạn bằng cách nào?",
          "answer": "Credential tạm thời được cấp theo role thay vì nhúng long-lived secret trong app.",
          "explanation": "Policy vẫn phải theo least privilege; token bị đánh cắp còn dùng được trong hạn.",
          "coreIdeaIds": [
            "aws.iam-roles-temporary"
          ]
        },
        {
          "id": "aws-networking-vpc.review.5",
          "prompt": "VPC private có thay quyền IAM không?",
          "answer": "Không; network reachability và identity authorization là hai lớp khác nhau.",
          "explanation": "Request đi tới service vẫn cần được xác thực/ủy quyền.",
          "coreIdeaIds": [
            "aws.iam-roles-temporary"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Mạng đám mây và Bảo mật AWS: VPC, Subnets, Security Groups và IAM",
      "sourceIds": [
        "src.official.aws",
        "enrich.p1.aws.vpc",
        "enrich.p1.aws.iam-roles"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "title": "Denial phản hồi rõ cho caller mà không lộ chi tiết nhạy cảm",
          "explanation": "Giữ phân biệt unauthenticated với forbidden theo hợp đồng API nhưng không trả stack trace, credential, câu query hoặc dữ liệu của owner khác. Ghi sự kiện bảo mật ở phía server với request identity đã làm sạch và quyền đọc phù hợp; không ghi raw token hoặc session ID.",
          "sourceIds": [
            "backend.owasp.rest-security",
            "backend.owasp.logging",
            "enrich.http.semantics"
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
        "backend.owasp.logging",
        "enrich.http.semantics"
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
          "supports": "Xác thực cho biết actor là ai, authorization quyết định actor được làm gì; Denial phản hồi rõ cho caller mà không lộ chi tiết nhạy cảm",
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
          "supports": "Denial phản hồi rõ cho caller mà không lộ chi tiết nhạy cảm",
          "coreIdeaIds": [
            "backend-api-security.safe-denial"
          ]
        },
        {
          "sourceId": "enrich.http.semantics",
          "supports": "Denial phản hồi rõ cho caller mà không lộ chi tiết nhạy cảm",
          "coreIdeaIds": [
            "backend-api-security.safe-denial"
          ]
        }
      ],
      "examples": [
        {
          "title": "Một endpoint tài liệu cần cả identity lẫn ownership",
          "explanation": "Sau khi nhận actor đã xác thực, query tài liệu trong phạm vi owner/tenant. Actor A gọi GET /documents/{idB} phải bị từ chối dù JWT hợp lệ. Cookie HttpOnly hạn chế đọc token bằng JavaScript nhưng XSS vẫn có thể gửi request với session, nên ownership và output encoding vẫn cần."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "backend-api-security.review.1",
          "prompt": "JWT/session hợp lệ nhưng user không sở hữu document; kết quả nào đúng?",
          "answer": "Service từ chối theo resource policy sau khi xác thực actor và resolve document.",
          "explanation": "Identity không đồng nghĩa quyền sở hữu.",
          "coreIdeaIds": [
            "backend-api-security.resource-ownership"
          ]
        },
        {
          "id": "backend-api-security.review.2",
          "prompt": "`HttpOnly` giải quyết điều gì và không giải quyết điều gì?",
          "answer": "Ngăn JavaScript đọc cookie; không tự ngăn CSRF hoặc bảo đảm authorization.",
          "explanation": "Secure/SameSite/CSRF control xử lý khía cạnh khác nhau.",
          "coreIdeaIds": [
            "backend-api-security.session-cookie"
          ]
        },
        {
          "id": "backend-api-security.review.3",
          "prompt": "Vì sao `SameSite` không thay authorization?",
          "answer": "Nó điều chỉnh khi browser gửi cookie cross-site, không quyết định actor được đọc resource nào.",
          "explanation": "Server vẫn kiểm quyền từng resource/action.",
          "coreIdeaIds": [
            "backend-api-security.session-cookie"
          ]
        },
        {
          "id": "backend-api-security.review.4",
          "prompt": "Khi nào 403 có thể làm lộ resource existence?",
          "answer": "Nếu response khác biệt xác nhận object tồn tại với actor trái phép.",
          "explanation": "API có thể dùng denial đồng nhất tùy threat model mà vẫn giữ contract rõ.",
          "coreIdeaIds": [
            "backend-api-security.safe-denial"
          ]
        },
        {
          "id": "backend-api-security.review.5",
          "prompt": "Protected service có nên tin `x-user-id` client gửi trực tiếp?",
          "answer": "Chỉ tin identity header do trusted gateway inject trên đường được bảo vệ; chặn caller tự giả mạo/bypass gateway.",
          "explanation": "Boundary trust cần enforce ở network/service.",
          "coreIdeaIds": [
            "backend-api-security.identity-vs-permission"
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
        "backend.owasp.logging",
        "enrich.http.semantics"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "title": "Idempotent effect xử lý redelivery an toàn ở boundary nghiệp vụ",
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
          "supports": "Publisher confirm và consumer ack là hai xác nhận khác nhau; Idempotent effect xử lý redelivery an toàn ở boundary nghiệp vụ",
          "coreIdeaIds": [
            "backend-background-work.publisher-consumer-ack",
            "backend-background-work.idempotent-effects"
          ]
        },
        {
          "sourceId": "backend.aws.idempotent-apis",
          "supports": "Idempotent effect xử lý redelivery an toàn ở boundary nghiệp vụ",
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
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "Worker commit event ID cùng thay đổi nghiệp vụ trước khi ack. Crash sau commit có thể gây redelivery; unique event ID giúp lần giao lại không áp dụng side effect lần hai."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "backend-background-work.review.1",
          "prompt": "HTTP 202 cho biết job đã hoàn thành chưa?",
          "answer": "Không nhất thiết; thường chỉ xác nhận tiếp nhận và cần job status/result riêng.",
          "explanation": "Queue tách acceptance khỏi execution.",
          "coreIdeaIds": [
            "backend-background-work.queue-boundary"
          ]
        },
        {
          "id": "backend-background-work.review.2",
          "prompt": "Publisher confirm xác nhận consumer đã xử lý message không?",
          "answer": "Không; nó xác nhận publish theo broker semantics. Consumer ack là tín hiệu riêng.",
          "explanation": "Hai ranh giới có failure windows khác nhau.",
          "coreIdeaIds": [
            "backend-background-work.publisher-consumer-ack"
          ]
        },
        {
          "id": "backend-background-work.review.3",
          "prompt": "Worker commit DB rồi crash trước ack thì có thể xảy ra gì?",
          "answer": "Broker có thể redeliver; consumer cần idempotent effect/deduplication.",
          "explanation": "Không nên claim exactly-once delivery.",
          "coreIdeaIds": [
            "backend-background-work.idempotent-effects"
          ]
        },
        {
          "id": "backend-background-work.review.4",
          "prompt": "Lỗi permission tạm thời nên được retry vô hạn không?",
          "answer": "Không; retry cần phân loại lỗi, giới hạn attempts/time và owner xử lý lỗi vĩnh viễn.",
          "explanation": "Retry storm tăng tải khi dependency đã yếu.",
          "coreIdeaIds": [
            "backend-background-work.bounded-retry"
          ]
        },
        {
          "id": "backend-background-work.review.5",
          "prompt": "Message vào dead-letter queue cần ai làm gì?",
          "answer": "Owner phân loại, theo dõi, sửa nguyên nhân rồi replay có kiểm soát hoặc kết thúc theo policy.",
          "explanation": "DLQ không tự sửa hoặc làm message an toàn.",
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
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "title": "TTL và invalidation tạo freshness trade-off khác nhau",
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
          "supports": "Cache-aside nạp dữ liệu theo nhu cầu; TTL và invalidation tạo freshness trade-off khác nhau; Fallback từ cache phải giới hạn tải lên nguồn chính",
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
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "Sau khi DB commit cập nhật hồ sơ, phát invalidation có thể retry. Khi cache unavailable, giới hạn concurrency tới DB và chỉ stale-read dữ liệu được nghiệp vụ cho phép."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "backend-cache-consistency.review.1",
          "prompt": "Cache miss trong cache-aside lấy dữ liệu từ đâu?",
          "answer": "Source of truth, rồi cache bản đọc được theo policy.",
          "explanation": "Cache là bản sao có thể thiếu/stale.",
          "coreIdeaIds": [
            "backend-cache-consistency.cache-aside"
          ]
        },
        {
          "id": "backend-cache-consistency.review.2",
          "prompt": "TTL 5 phút có bảo đảm người dùng thấy write trong 5 phút không?",
          "answer": "Không; timing, invalidation failure và serving policy ảnh hưởng freshness thực tế.",
          "explanation": "TTL là expiry policy, không phải strong consistency guarantee.",
          "coreIdeaIds": [
            "backend-cache-consistency.invalidation"
          ]
        },
        {
          "id": "backend-cache-consistency.review.3",
          "prompt": "Tại sao invalidate trước DB commit có race?",
          "answer": "Request khác có thể nạp giá trị cũ từ DB vào cache trước khi write commit.",
          "explanation": "Thường commit source trước rồi invalidate bền vững.",
          "coreIdeaIds": [
            "backend-cache-consistency.invalidation"
          ]
        },
        {
          "id": "backend-cache-consistency.review.4",
          "prompt": "Cache outage có thể làm DB quá tải bằng cách nào?",
          "answer": "Mọi cache miss dồn về nguồn chính, tạo cache stampede hoặc pool saturation.",
          "explanation": "Giới hạn concurrency, stale fallback có điều kiện hoặc fail fast.",
          "coreIdeaIds": [
            "backend-cache-consistency.cache-fallback"
          ]
        },
        {
          "id": "backend-cache-consistency.review.5",
          "prompt": "Có nên dùng stale cache để kiểm tra quyền?",
          "answer": "Không nếu quyền đã thay đổi cần có hiệu lực ngay; policy phải dùng nguồn authority phù hợp.",
          "explanation": "Freshness requirement phụ thuộc hậu quả nghiệp vụ.",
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
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "title": "Deadline giới hạn thời gian chờ nhưng không rollback remote work",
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
          "title": "Phân loại retry và overload để tránh khuếch đại lỗi",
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
          "supports": "Deadline giới hạn thời gian chờ nhưng không rollback remote work; Phân loại retry và overload để tránh khuếch đại lỗi",
          "coreIdeaIds": [
            "backend-distributed-failures.deadline",
            "backend-distributed-failures.partial-failure"
          ]
        },
        {
          "sourceId": "backend.aws.idempotent-apis",
          "supports": "Deadline giới hạn thời gian chờ nhưng không rollback remote work",
          "coreIdeaIds": [
            "backend-distributed-failures.deadline"
          ]
        },
        {
          "sourceId": "backend.azure.retry",
          "supports": "Phân loại retry và overload để tránh khuếch đại lỗi",
          "coreIdeaIds": [
            "backend-distributed-failures.partial-failure"
          ]
        },
        {
          "sourceId": "backend.sre.cascading-failures",
          "supports": "Phân loại retry và overload để tránh khuếch đại lỗi",
          "coreIdeaIds": [
            "backend-distributed-failures.partial-failure"
          ]
        },
        {
          "sourceId": "backend.sre.overload",
          "supports": "Phân loại retry và overload để tránh khuếch đại lỗi",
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
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "Write timeout tạo kết quả chưa rõ. Caller tra operation ID hoặc retry cùng idempotency key; timeout không chứng minh server đã hủy side effect."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "backend-distributed-failures.review.1",
          "prompt": "Caller timeout có chứng minh write chưa commit không?",
          "answer": "Không; server có thể vẫn chạy hoặc đã commit trước khi response mất.",
          "explanation": "Dùng operation status/idempotency thay vì retry mù.",
          "coreIdeaIds": [
            "backend-distributed-failures.deadline"
          ]
        },
        {
          "id": "backend-distributed-failures.review.2",
          "prompt": "Hai tầng retry ba lần mỗi tầng có thể tạo bao nhiêu calls?",
          "answer": "Có thể tạo tới 9 downstream attempts cho một request nếu retry lồng nhau độc lập.",
          "explanation": "Retry cần một owner và tổng deadline/attempt budget.",
          "coreIdeaIds": [
            "backend-distributed-failures.partial-failure"
          ]
        },
        {
          "id": "backend-distributed-failures.review.3",
          "prompt": "Metric, log, trace: dùng cái nào để tìm một hop chậm?",
          "answer": "Metrics phát hiện xu hướng; trace nối spans/hop; logs bổ sung sự kiện cụ thể.",
          "explanation": "Correlation context cần truyền và không chứa secret/PII.",
          "coreIdeaIds": [
            "backend-distributed-failures.telemetry"
          ]
        },
        {
          "id": "backend-distributed-failures.review.4",
          "prompt": "Average latency thấp nhưng p99 cao gợi ý điều gì?",
          "answer": "Một phần request có tail latency lớn bị average che khuất.",
          "explanation": "Đối chiếu throughput, errors và saturation cùng thời gian.",
          "coreIdeaIds": [
            "backend-distributed-failures.performance"
          ]
        },
        {
          "id": "backend-distributed-failures.review.5",
          "prompt": "Circuit breaker có thể thay idempotency không?",
          "answer": "Không; nó hạn chế calls tới dependency nhưng không làm side effect lặp an toàn.",
          "explanation": "Failure containment và correctness là hai concerns.",
          "coreIdeaIds": [
            "backend-distributed-failures.partial-failure"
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
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "bash-advanced-automation",
    "title": "Bash Scripting Nâng cao: Tự động hóa & Xử lý Lỗi Bền vững",
    "summary": "Viết kịch bản shell Linux tự động hóa mạnh mẽ: Parameter expansion, Quản lý tín hiệu với trap, Xử lý lỗi an toàn và Subshells.",
    "content": {
      "scope": "Cấu hình Bash nghiêm ngặt (set -euo pipefail), Parameter expansions, Trap signals, Process substitution, Logging có cấu trúc.",
      "inScope": [
        "Chọn cờ kiểm tra lỗi và xử lý ngoại lệ/exit status tường minh theo từng lệnh",
        "Bắt tín hiệu hệ thống (SIGINT, SIGTERM, EXIT) với trap để dọn dẹp tệp tạm thời an toàn",
        "Khai thác parameter expansion (${var:-default}, ${var//pattern/replace}) tránh gọi lệnh ngoài không cần thiết"
      ],
      "outOfScope": [
        "Lập trình kernel module bằng C"
      ],
      "outcomes": [
        {
          "id": "bash-advanced-automation.out.1",
          "description": "Viết automation có kiểm tra input, exit status, cleanup và log; nêu trường hợp cần can thiệp sau gián đoạn."
        },
        {
          "id": "bash-advanced-automation.out.2",
          "description": "Viết Bash automation hiệu quả và an toàn bằng cách quản lý signal, trap, cleanup và các tính năng shell tích hợp mà không tạo xử lý nền dư thừa."
        }
      ],
      "coreIdeas": [
        {
          "id": "bash-advanced-automation.idea.defensive",
          "title": "Lập trình phòng thủ với Bash",
          "explanation": "Bash automation cần validate input, quote expansion, xử lý exit status và ghi log đủ để phân biệt lỗi nguồn với lỗi xử lý. `${v:-default}` dùng default khi unset hoặc rỗng; `${v-default}` chỉ khi unset, còn `${v:?message}` báo đầu vào bắt buộc bị thiếu. `${v//pattern/replacement}` thay chuỗi theo pattern Bash, không phải regex. Subshell `( ... )` có môi trường biến riêng; process substitution `<(command)` đưa output qua đường file-like khi consumer hỗ trợ. Các biến đổi này giảm subprocess nhưng có semantics cần test; không dùng eval với input không tin cậy.",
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
          "explanation": "`trap cleanup EXIT` đăng ký cleanup khi shell thoát theo đường xử lý được; SIGKILL hoặc mất điện không thể trap. Tạo temporary path riêng cho lần chạy, quote path và cleanup idempotent ngay cả khi lỗi xảy ra trước khi tạo file. Nếu xử lý INT/TERM riêng, chọn exit status và tránh vô tình tiếp tục công việc sau tín hiệu. Giữ status gốc trước khi chạy log/cleanup để không che lỗi. Trap giảm tài nguyên sót, không phải đảm bảo phục hồi; tài nguyên ngoài shell có thể cần lease/TTL hoặc runbook.",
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
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "Script tạo temp directory có path xác định, cài trap cleanup, validate mọi biến trước lệnh destructive và kiểm signal handling; SIGKILL vẫn cần cleanup bên ngoài."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "bash-advanced-automation.review.1",
          "prompt": "`set -e` có dừng script với mọi nonzero status không?",
          "answer": "Không; hành vi có ngoại lệ trong điều kiện, `&&`/`||` và một số ngữ cảnh.",
          "explanation": "Kiểm tra status tường minh cho lệnh nguy hiểm.",
          "coreIdeaIds": [
            "bash-advanced-automation.idea.defensive"
          ]
        },
        {
          "id": "bash-advanced-automation.review.2",
          "prompt": "`trap EXIT` có chạy sau SIGKILL không?",
          "answer": "Không; SIGKILL không thể bị shell bắt.",
          "explanation": "Cleanup trap là best-effort cho đường thoát xử lý được.",
          "coreIdeaIds": [
            "bash-advanced-automation.idea.trap"
          ]
        },
        {
          "id": "bash-advanced-automation.review.3",
          "prompt": "Vì sao cleanup handler cần an toàn khi file chưa tồn tại?",
          "answer": "Trap có thể chạy sau lỗi trước bước tạo file.",
          "explanation": "Cleanup idempotent tránh lỗi thứ cấp và xóa nhầm.",
          "coreIdeaIds": [
            "bash-advanced-automation.idea.trap"
          ]
        },
        {
          "id": "bash-advanced-automation.review.4",
          "prompt": "`${v:-default}` khác `${v-default}` thế nào?",
          "answer": "Dạng `:-` dùng default khi unset hoặc rỗng; dạng `-` chỉ khi unset.",
          "explanation": "Chọn đúng semantics cho optional variable.",
          "coreIdeaIds": [
            "bash-advanced-automation.idea.defensive"
          ]
        },
        {
          "id": "bash-advanced-automation.review.5",
          "prompt": "`set -euo pipefail` có bảo vệ `rm -rf \"$path\"` khỏi path rỗng không?",
          "answer": "Không; phải validate path và giới hạn phạm vi trước thao tác destructive.",
          "explanation": "Strict mode không thay input safety.",
          "coreIdeaIds": [
            "bash-advanced-automation.idea.defensive"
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
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "bash-scripting-core",
    "title": "Lập trình Bash Script: Biến, Cấu trúc Điều khiển và Xử lý Lỗi an toàn",
    "summary": "Tự động hóa các tác vụ lặp đi lặp lại bằng Bash Scripting chuyên nghiệp, làm chủ luồng điều khiển, hàm và các cờ an toàn chống lỗi âm thầm.",
    "content": {
      "scope": "Bash scripting, Shebang, Variables, Conditionals (if, test, [[ ]]), Loops (for, while), Functions, Exit codes ($?, PIPESTATUS), Strict mode (set -euo pipefail).",
      "inScope": [
        "Viết kịch bản tự động hóa sao lưu và bảo trì hệ thống",
        "Kiểm tra mã trạng thái trả về (Exit Codes, PIPESTATUS) và xử lý nhánh lỗi dự kiến",
        "Sử dụng chế độ an toàn nghiêm ngặt: set -euo pipefail cùng các ngoại lệ và ${VAR:-}",
        "Định nghĩa hàm, truyền tham số \"$@\", read -r và quy tắc quote trong [[ ]]"
      ],
      "outOfScope": [
        "Viết kernel driver module.",
        "Xử lý tín hiệu hệ thống bằng trap (SIGINT/SIGTERM/EXIT) và process substitution (được tách riêng sang bash-advanced-automation)."
      ],
      "outcomes": [
        {
          "id": "bash.outcome.strict-mode",
          "description": "Chọn set -u, pipefail và set -e có chủ đích; kiểm tra exit status và xử lý rõ những lỗi dự kiến."
        },
        {
          "id": "bash.outcome.automation",
          "description": "Tự động hóa các tác vụ bảo trì định kỳ có ghi log và gửi thông báo lỗi chuẩn xác."
        }
      ],
      "coreIdeas": [
        {
          "id": "bash.strict-mode-safety",
          "title": "Cờ kiểm tra lỗi hỗ trợ automation khi hiểu đúng ngoại lệ và ${VAR:-}",
          "explanation": "Bash phù hợp ghép công cụ hệ thống, xử lý file và tự động hóa nhỏ; dữ liệu phức tạp nên dùng ngôn ngữ có kiểu rõ. `set -u` báo lỗi biến chưa gán (biến tùy chọn nên khai báo mặc định bằng `${VAR:-}`), `pipefail` làm pipeline trả mã lỗi khác 0 gần nhất ở bên phải, còn `set -e` bị tắt trong điều kiện `if`, vế trái `&&`/`||`, subshell và một số hàm (theo tài liệu `set` builtin và BashFAQ/105). Không xem `set -euo pipefail` là cơ chế try/catch; luôn quote `\"$path\"` và xử lý nhánh lỗi tường minh.",
          "sourceIds": [
            "src.official.bash",
            "demo.bash.set-builtin",
            "demo.wooledge.set-e"
          ],
          "outcomeIds": [
            "bash.outcome.strict-mode"
          ]
        },
        {
          "id": "bash.exit-codes",
          "title": "Exit status, PIPESTATUS và ranh giới đọc/truyền dữ liệu an toàn",
          "explanation": "Exit status là số 0–255; cần phân biệt ý nghĩa từng lệnh: với `grep`, mã `1` nghĩa là không tìm thấy dòng khớp (nhánh bình thường), còn mã `>= 2` mới là lỗi đọc file hoặc regex. Bật `set -eo pipefail` sẽ khiến pipeline có `grep` trả `1` thoát lỗi, nên hãy kiểm tra `${PIPESTATUS[@]}` ngay sau pipeline hoặc tách nhánh `if`. Dùng `read -r` để giữ nguyên dấu backslash khi đọc từng dòng và dùng `\"$@\"` để forward từng đối số nguyên vẹn có khoảng trắng.",
          "sourceIds": [
            "src.official.bash",
            "demo.bash.set-builtin",
            "demo.shellcheck.wiki"
          ],
          "outcomeIds": [
            "bash.outcome.automation"
          ]
        },
        {
          "id": "bash-scripting-core.idea.flow",
          "title": "Biến, quy tắc quote vế phải trong [[ ]] và array ghép công cụ rõ ràng",
          "explanation": "Shebang chọn interpreter khi chạy file trực tiếp. Gán biến không có khoảng trắng quanh `=`; `$(command)` cắt newline ở cuối output. Trong biểu thức `[[ \"$a\" == \"$b\" ]]`, vế phải PHẢI được quote nếu muốn so khớp chuỗi literal; nếu bỏ quote (`[[ \"$a\" == $pattern ]]`), Bash sẽ diễn giải `$pattern` thành glob pattern (`*`, `?`). Dùng array `for p in \"${paths[@]}\"` giữ nguyên tên file có khoảng trắng, dùng `local` trong hàm và xuất log chẩn đoán ra `stderr`.",
          "sourceIds": [
            "src.official.bash",
            "demo.shellcheck.wiki"
          ],
          "outcomeIds": [
            "bash.outcome.automation"
          ]
        }
      ],
      "sourceIds": [
        "src.official.bash",
        "demo.bash.set-builtin",
        "demo.shellcheck.wiki",
        "demo.wooledge.set-e"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.bash",
          "supports": "Nền tảng biến, array, hàm, redirect stderr/stdout và điều khiển luồng trong Bash",
          "coreIdeaIds": [
            "bash.strict-mode-safety",
            "bash.exit-codes",
            "bash-scripting-core.idea.flow"
          ]
        },
        {
          "sourceId": "demo.bash.set-builtin",
          "supports": "Đặc tả chính thức set -e, -u, -o pipefail và hành vi trạng thái pipeline",
          "coreIdeaIds": [
            "bash.strict-mode-safety",
            "bash.exit-codes"
          ]
        },
        {
          "sourceId": "demo.wooledge.set-e",
          "supports": "Giải thích các ngoại lệ của set -e (if, &&, ||) và cách xử lý exit status tường minh",
          "coreIdeaIds": [
            "bash.strict-mode-safety"
          ]
        },
        {
          "sourceId": "demo.shellcheck.wiki",
          "supports": "Các lỗi phổ biến về quoting trong [[ ]], read -r, word splitting và kiểm tra exit code",
          "coreIdeaIds": [
            "bash.exit-codes",
            "bash-scripting-core.idea.flow"
          ]
        }
      ],
      "examples": [
        {
          "title": "Duyệt argument có khoảng trắng và kiểm tra file",
          "explanation": "Mỗi argument được giữ nguyên; file không tồn tại tạo lỗi rõ ra stderr và dừng. Script không dùng output `ls` để phân tích path.",
          "code": "#!/usr/bin/env bash\nset -u\nfor path in \"$@\"; do\n  if [[ ! -f \"$path\" ]]; then\n    printf \"Không phải file: %s\\n\" \"$path\" >&2\n    exit 1\n  fi\n  wc -l -- \"$path\" || exit 1\ndone",
          "language": "bash",
          "expectedResult": "In số dòng cho từng file hợp lệ bất kể có khoảng trắng trong tên; nếu gặp đường dẫn không phải file thường, in thông báo ra stderr và thoát với mã 1."
        },
        {
          "title": "Chuyển tiếp danh sách file tự tạo tạm thời mà không mất khoảng trắng",
          "explanation": "Tạo sẵn hai file mẫu trong thư mục tạm để chạy độc lập, giữ nguyên từng đối số qua `\"$@\"` và kiểm tra status trả về khi gặp file thiếu.",
          "code": "#!/usr/bin/env bash\nset -u\ntmpdir=$(mktemp -d)\ntouch \"$tmpdir/report final.txt\" \"$tmpdir/daily.log\"\n\nshow_files() {\n  local file\n  for file in \"$@\"; do\n    [[ -f \"$file\" ]] || return 2\n    printf '%s\\n' \"$file\"\n  done\n}\n\nshow_files \"$tmpdir/report final.txt\" \"$tmpdir/daily.log\"\nstatus=$?\nrm -rf \"$tmpdir\"\nexit \"$status\"",
          "language": "bash",
          "expectedResult": "In ra đúng 2 dòng đường dẫn đầy đủ cho `report final.txt` và `daily.log` với exit code 0; nếu truyền thêm một đường dẫn không tồn tại, hàm trả status 2."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "bash-scripting-core.review.1",
          "prompt": "`pipefail` thay đổi status của `false | true` ra sao?",
          "answer": "Pipeline báo thất bại (exit code khác 0) vì lệnh trước đó thất bại thay vì chỉ lấy status `true` cuối.",
          "explanation": "Giúp không che lỗi của lệnh tạo dữ liệu đầu pipeline.",
          "options": [
            "Pipeline vẫn trả về 0 vì lệnh cuối cùng `true` thành công",
            "Pipeline báo thất bại (exit code khác 0) vì lệnh trước đó thất bại thay vì chỉ lấy status `true` cuối.",
            "Shell tự động chạy lại lệnh `false` trước khi chuyển tiếp",
            "Lệnh `true` bị bỏ qua và không được thực thi"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "bash.strict-mode-safety"
          ]
        },
        {
          "id": "bash-scripting-core.review.2",
          "prompt": "Có thể coi mọi nonzero exit code là lỗi giống nhau không?",
          "answer": "Không; mỗi command định nghĩa status riêng, ví dụ `grep` trả 1 khi không match còn >= 2 mới là lỗi đọc file/cú pháp.",
          "explanation": "Caller cần hiểu command contract trước khi phản ứng theo exit status.",
          "coreIdeaIds": [
            "bash.exit-codes"
          ]
        },
        {
          "id": "bash-scripting-core.review.3",
          "prompt": "`\"$@\"` bảo toàn điều gì khi forward arguments?",
          "answer": "Từng argument riêng biệt, kể cả giá trị có space.",
          "explanation": "Unquoted expansion có thể split và glob.",
          "coreIdeaIds": [
            "bash.exit-codes"
          ]
        },
        {
          "id": "bash-scripting-core.review.4",
          "prompt": "`set -u` giúp phát hiện gì?",
          "answer": "Tham chiếu biến chưa được gán trong nhiều ngữ cảnh.",
          "explanation": "Không xác thực rằng giá trị đã gán là hợp lệ.",
          "options": [
            "Tham chiếu biến chưa được gán trong nhiều ngữ cảnh.",
            "Cú pháp SQL sai bên trong chuỗi lệnh",
            "Biến đã được gán chuỗi rỗng `\"\"`",
            "Lỗi phân quyền truy cập file của tiến trình con"
          ],
          "correctOption": 0,
          "coreIdeaIds": [
            "bash.strict-mode-safety"
          ]
        },
        {
          "id": "bash-scripting-core.review.5",
          "prompt": "Khi command failure là nhánh dự kiến, nên viết thế nào?",
          "answer": "Dùng `if command; then ... else ... fi` và xử lý status rõ ràng.",
          "explanation": "Tránh dựa mù quáng vào errexit.",
          "coreIdeaIds": [
            "bash.exit-codes"
          ]
        },
        {
          "id": "bash-scripting-core.review.demo.01",
          "prompt": "Script nhận đường dẫn `/tmp/backup files` nhưng tách thành hai đối số. Nguyên nhân thường gặp là gì?",
          "answer": "Biến được mở rộng không đặt trong dấu ngoặc kép.",
          "explanation": "Shell thực hiện word splitting và globbing trên expansion không quote; dùng `\"$path\"` để giữ một đối số.",
          "coreIdeaIds": [
            "bash-scripting-core.idea.flow"
          ]
        },
        {
          "id": "bash-scripting-core.review.demo.02",
          "prompt": "Trong Bash, điều gì xảy ra nếu viết `[[ \"$user_input\" == $expected ]]` mà không đặt dấu ngoặc kép quanh `$expected`?",
          "answer": "Vế phải không quote sẽ được Bash diễn giải như glob pattern (ví dụ `*` hay `?`) thay vì so khớp chuỗi literal.",
          "explanation": "Nếu `$expected` chứa ký tự `*` từ dữ liệu người dùng, điều kiện có thể khớp sai ngoài ý muốn; luôn quote `\"$expected\"` khi cần so khớp chính xác chuỗi.",
          "options": [
            "Bash báo lỗi cú pháp ngay lập tức vì thiếu ngoặc kép",
            "Vế phải không quote sẽ được Bash diễn giải như glob pattern (ví dụ `*` hay `?`) thay vì so khớp chuỗi literal.",
            "Biểu thức chuyển sang so sánh số nguyên thay vì chuỗi",
            "Không có khác biệt nào vì `[[ ]]` luôn tắt globbing ở cả hai vế"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "bash-scripting-core.idea.flow"
          ]
        },
        {
          "id": "bash-scripting-core.review.demo.03",
          "prompt": "Script bật `set -eo pipefail` và chạy `grep ERROR app.log | sort`. Vì sao script thoát lỗi ngay cả khi file `app.log` hợp lệ nhưng không có dòng `ERROR`?",
          "answer": "Vì `grep` trả exit code 1 khi không tìm thấy dòng khớp, và `pipefail` biến exit code 1 đó thành lỗi của cả pipeline khiến `set -e` thoát script.",
          "explanation": "Cần phân biệt `grep` exit 1 (không match) với exit >= 2 (lỗi đọc file) qua `${PIPESTATUS[0]}` hoặc nhánh `if` thay vì phụ thuộc mù quáng vào `set -eo pipefail`.",
          "coreIdeaIds": [
            "bash.exit-codes"
          ]
        },
        {
          "id": "bash-scripting-core.review.demo.04",
          "prompt": "Vì sao `set -e` không thể thay các nhánh xử lý lỗi tường minh?",
          "answer": "Có ngữ cảnh điều kiện, pipeline và hàm mà thất bại không làm shell thoát như người viết tưởng.",
          "explanation": "Bash định nghĩa nhiều ngoại lệ cho errexit; phải kiểm tra lệnh quan trọng và trả status có chủ đích.",
          "coreIdeaIds": [
            "bash.strict-mode-safety"
          ]
        },
        {
          "id": "bash-scripting-core.review.demo.05",
          "prompt": "Script bật `set -u` rồi đọc biến tùy chọn chưa khai báo. Cách xử lý phù hợp là gì?",
          "answer": "Đặt mặc định rõ bằng `${OPTIONAL_VALUE:-}` hoặc xác thực biến trước khi dùng.",
          "explanation": "Nounset giúp phát hiện lỗi đánh máy nhưng biến môi trường tùy chọn cần default có chủ đích.",
          "options": [
            "Tắt hoàn toàn `set -u` ở đầu mọi script",
            "Đặt mặc định rõ bằng `${OPTIONAL_VALUE:-}` hoặc xác thực biến trước khi dùng.",
            "Truyền biến qua `eval` để tránh lỗi nounset",
            "Đọc thẳng biến trong `[[ ]]` vì lệnh kiểm tra bỏ qua `set -u`"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "bash.strict-mode-safety"
          ]
        },
        {
          "id": "bash-scripting-core.review.demo.06",
          "prompt": "Vì sao `read` thường đi cùng tùy chọn `-r` khi đọc từng dòng?",
          "answer": "Để dấu backslash được giữ nguyên thay vì bị diễn giải như escape.",
          "explanation": "Dữ liệu đầu vào có thể chứa backslash; hành vi mặc định có thể sửa nội dung ngoài ý muốn.",
          "coreIdeaIds": [
            "bash.exit-codes"
          ]
        },
        {
          "id": "bash-scripting-core.review.demo.07",
          "prompt": "Để kiểm tra riêng mã thoát của lệnh đầu tiên và lệnh thứ hai trong `producer | consumer` mà không bị ghi đè, nên đọc biến nào ngay sau pipeline?",
          "answer": "Lưu mảng `${PIPESTATUS[@]}` ngay lập tức trước khi chạy lệnh kế tiếp (kể cả `echo`).",
          "explanation": "Mỗi lệnh mới thực thi (kể cả lệnh kiểm tra hoặc in log) sẽ ghi đè mảng `PIPESTATUS` và `$?`, nên phải gán `statuses=(\"${PIPESTATUS[@]}\")` ngay sau pipeline.",
          "coreIdeaIds": [
            "bash.exit-codes"
          ]
        },
        {
          "id": "bash-scripting-core.review.demo.08",
          "prompt": "Một lệnh thất bại nhưng script vẫn báo thành công. Giá trị nào cần được truyền về caller?",
          "answer": "Exit status khác 0, qua `return` trong function hoặc `exit` ở script.",
          "explanation": "Automation phía sau thường quyết định theo status chứ không diễn giải dòng log.",
          "coreIdeaIds": [
            "bash.exit-codes"
          ]
        },
        {
          "id": "bash-scripting-core.review.demo.09",
          "prompt": "Vì sao `$(command)` có thể làm mất newline cuối của output?",
          "answer": "Command substitution loại bỏ các newline ở cuối chuỗi được thay thế.",
          "explanation": "Nếu newline là dữ liệu cần giữ, dùng file/stream hoặc cách đọc phù hợp thay vì giả định substitution bảo toàn byte.",
          "coreIdeaIds": [
            "bash-scripting-core.idea.flow"
          ]
        },
        {
          "id": "bash-scripting-core.review.demo.10",
          "prompt": "Cần gom kết quả khớp `*.log` (kể cả tên file có khoảng trắng) vào danh sách và truyền an toàn cho một lệnh con. Vì sao nên dùng mảng `files=( *.log )` thay vì lưu chuỗi `files=\"$(ls *.log)\"`?",
          "answer": "Mảng giữ nguyên ranh giới từng tên file có khoảng trắng hoặc ký tự đặc biệt; mở rộng `\"${files[@]}\"` không bị word splitting như chuỗi từ `ls`.",
          "explanation": "Phân tích output `ls` dễ vỡ với khoảng trắng hoặc newline trong tên file; dùng glob vào array (kết hợp kiểm tra `[[ -e \"${files[0]}\" ]]`) an toàn hơn nhiều.",
          "coreIdeaIds": [
            "bash-scripting-core.idea.flow"
          ]
        }
      ],
      "practice": [
        {
          "id": "bash-scripting-core.practice.demo",
          "title": "Tạo script kiểm tra file, đọc cấu hình và kiểm soát PIPESTATUS",
          "instructions": "Viết script nhận 1–5 đường dẫn từ argv (`\"$@\"`), bật `set -u`, đọc từng dòng bằng `IFS= read -r` để tìm từ khóa qua pipeline và đọc `${PIPESTATUS[@]}` phân biệt `grep` không khớp (mã 1) với lỗi đọc file (mã >= 2). Kiểm tra tên file có dấu cách, biến tùy chọn `${LOG_PREFIX:-}`, chuỗi khớp literal trong `[[ \"$a\" == \"$b\" ]]` và danh sách rỗng; không xóa hay sửa file đầu vào.",
          "sourceIds": [
            "src.official.bash",
            "demo.bash.set-builtin",
            "demo.shellcheck.wiki",
            "demo.wooledge.set-e"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Lập trình Bash Script: Biến, Cấu trúc Điều khiển và Xử lý Lỗi an toàn",
      "sourceIds": [
        "src.official.bash",
        "demo.bash.set-builtin",
        "demo.shellcheck.wiki",
        "demo.wooledge.set-e"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-12-04; linked Bash set builtin, ShellCheck wiki and BashFAQ/105",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "cicd-fundamentals",
    "title": "Nền tảng CI/CD",
    "summary": "Thiết kế pipeline build, test, đóng gói, promotion và theo dõi thay đổi với artifact có thể truy nguyên cùng kiểm soát release an toàn.",
    "content": {
      "scope": "Nền tảng trung lập nhà cung cấp cho thực hành continuous integration, delivery và deployment; artifact bất biến, chiến lược rollout/rollback, expand-contract DB và hardening pipeline.",
      "inScope": [
        "Phân biệt Continuous Integration, Continuous Delivery và Continuous Deployment",
        "Artifact bất biến (commit, digest, provenance) và promotion qua môi trường theo nguyên tắc Build-Release-Run",
        "Chiến lược rollout (Rolling, Blue/Green, Canary), rollback ứng dụng và an toàn schema DB (expand-contract)",
        "Hardening pipeline: quyền tối thiểu, OIDC ngắn hạn, bảo vệ secret khỏi log/artifact và ranh giới fork PR"
      ],
      "outOfScope": [
        "Tham chiếu YAML của CI vendor cụ thể",
        "Quản trị release toàn tổ chức",
        "Cơ chế rollout riêng của Kubernetes"
      ],
      "outcomes": [
        {
          "id": "cicd-fundamentals.outcome.secrets",
          "description": "Phân biệt CI, delivery và deployment; thiết kế quality gate, promotion cùng một artifact và rollout/rollback có kiểm chứng; cấp credential tối thiểu cho job và giữ secret khỏi log, artifact, image hay pull request không tin cậy."
        }
      ],
      "coreIdeas": [
        {
          "id": "cicd.secrets.boundary",
          "title": "Credential CI cần phạm vi tối thiểu và cô lập mã không tin cậy từ fork PR",
          "explanation": "Chỉ cấp secret cho job và môi trường thực sự cần, ưu tiên OIDC ngắn hạn và `permissions` tối thiểu thay cho token rộng dài hạn. Trên GitHub Actions, trigger `pull_request` từ fork mặc định chạy với token chỉ đọc và KHÔNG được cấp repository secrets; rủi ro lộ secret thường xảy ra khi cấu hình `pull_request_target` rồi checkout và chạy mã từ PR của fork dưới ngữ cảnh đặc quyền. Không dựa vào log masking làm hàng rào bảo mật duy nhất; khi nghi lộ secret phải thu hồi và xoay vòng ngay.",
          "sourceIds": [
            "backend.github-actions.secrets",
            "demo.gh.actions.hardening"
          ],
          "outcomeIds": [
            "cicd-fundamentals.outcome.secrets"
          ]
        },
        {
          "id": "cicd-fundamentals.idea.pipeline",
          "title": "CI, Delivery, Deployment và chuỗi Build–Release–Run bất biến",
          "explanation": "Continuous Integration (CI) tích hợp thay đổi thường xuyên vào nhánh chung kèm build và test tự động để phát hiện lỗi sớm. Continuous Delivery giữ mọi thay đổi ở trạng thái sẵn sàng phát hành qua gate tự động nhưng việc đẩy lên production có thể cần phê duyệt thủ công; Continuous Deployment tự động đưa build đạt gate thẳng lên production. Theo nguyên tắc Build–Release–Run và SLSA provenance, hãy build artifact một lần, gắn danh tính bất biến (commit SHA, digest `sha256:...`, provenance attestation) rồi promote cùng artifact đó qua staging tới production thay vì rebuild lại ở từng môi trường.",
          "sourceIds": [
            "enrich.p1.cicd.workflow",
            "demo.fowler.ci",
            "demo.12factor.build-release",
            "demo.slsa.about"
          ],
          "outcomeIds": [
            "cicd-fundamentals.outcome.secrets"
          ]
        },
        {
          "id": "cicd-fundamentals.idea.deployment-strategies",
          "title": "Chiến lược triển khai (Blue/Green, Canary, Rolling) và tương thích schema DB",
          "explanation": "Rolling thay thế dần từng instance giảm tài nguyên dư nhưng trộn hai phiên bản cùng lúc; Blue/Green dựng song song bản mới rồi chuyển router để rollback nhanh nhưng cần gấp đôi tài nguyên tạm thời; Canary mở lưu lượng theo phần trăm (ví dụ 5% -> 25% -> 100%) dựa trên health check và error budget để giới hạn blast radius. Rollback binary không tự đảo migration database, nên thay đổi schema phải theo mẫu expand-and-contract: thêm cột/bảng tương thích ngược trước, backfill và cập nhật ứng dụng, rồi mới siết ràng buộc hoặc xóa cột cũ khi binary cũ đã ngừng chạy.",
          "sourceIds": [
            "enrich.p1.cicd.workflow",
            "demo.12factor.build-release"
          ],
          "outcomeIds": [
            "cicd-fundamentals.outcome.secrets"
          ]
        }
      ],
      "sourceIds": [
        "backend.github-actions.secrets",
        "enrich.p1.cicd.workflow",
        "demo.fowler.ci",
        "demo.12factor.build-release",
        "demo.gh.actions.hardening",
        "demo.slsa.about"
      ],
      "granularityRationale": "Xác minh build, promotion artifact, an toàn release và trust pipeline tạo thành năng lực delivery thống nhất qua nhiều stack. YAML vendor và điều khiển orchestrator thuộc phần tham khảo riêng.",
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "learningReferences": [
        {
          "sourceId": "backend.github-actions.secrets",
          "supports": "Phạm vi cấp secrets, môi trường bảo vệ và giới hạn lộ giá trị trong workflow",
          "coreIdeaIds": [
            "cicd.secrets.boundary"
          ]
        },
        {
          "sourceId": "demo.gh.actions.hardening",
          "supports": "Least-privilege permissions, OIDC ngắn hạn và rủi ro pull_request_target khi chạy code fork PR",
          "coreIdeaIds": [
            "cicd.secrets.boundary"
          ]
        },
        {
          "sourceId": "enrich.p1.cicd.workflow",
          "supports": "Cấu trúc trigger/job/artifact, cổng chất lượng và chiến lược triển khai tương thích schema",
          "coreIdeaIds": [
            "cicd-fundamentals.idea.pipeline",
            "cicd-fundamentals.idea.deployment-strategies"
          ]
        },
        {
          "sourceId": "demo.fowler.ci",
          "supports": "Nguyên lý Continuous Integration, tích hợp nhánh chính thường xuyên và phản hồi tự động nhanh",
          "coreIdeaIds": [
            "cicd-fundamentals.idea.pipeline"
          ]
        },
        {
          "sourceId": "demo.12factor.build-release",
          "supports": "Phân tách chặt Build artifact bất biến, Release gắn config và Run thực thi không sửa code tại runtime",
          "coreIdeaIds": [
            "cicd-fundamentals.idea.pipeline",
            "cicd-fundamentals.idea.deployment-strategies"
          ]
        },
        {
          "sourceId": "demo.slsa.about",
          "supports": "Đảm bảo tính toàn vẹn và nguồn gốc xuất xứ (provenance) của artifact trong chuỗi cung ứng CI/CD",
          "coreIdeaIds": [
            "cicd-fundamentals.idea.pipeline"
          ]
        }
      ],
      "examples": [
        {
          "title": "Cấu hình quyền tối thiểu cho fork PR tách khỏi job release",
          "explanation": "Workflow kiểm tra PR chỉ dùng `pull_request` với `contents: read`, không truy cập deploy secret; job release chạy sau merge trên nhánh bảo vệ và dùng OIDC ngắn hạn.",
          "code": "on:\n  pull_request:\n    branches: [main]\npermissions:\n  contents: read\njobs:\n  verify:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: npm ci && npm test\n# KHÔNG dùng pull_request_target kèm checkout PR head để chạy script của contributor",
          "language": "yaml",
          "expectedResult": "Fork PR vẫn chạy lint/unit test với token chỉ đọc; repository secrets không được truyền vào runner chạy mã chưa tin cậy."
        },
        {
          "title": "Build một lần, promote theo digest và rollout Canary kèm rollback",
          "explanation": "CI tạo artifact digest bất biến gắn provenance; staging và production dùng cùng digest, áp dụng DB expand-contract trước khi chuyển dần traffic.",
          "code": "1. Build (commit 6f3a2d1): image@sha256:abc123 + SLSA provenance\n2. DB expand: ADD COLUMN phone_v2 text NULL (backward-compatible)\n3. Staging deploy: image@sha256:abc123 + staging config -> smoke & contract test PASS\n4. Prod Canary (10%): monitor 5xx/latency 15m -> nếu lỗi, chuyển traffic về bản cũ (schema cũ vẫn hoạt động)\n5. Prod 100% -> backfill & contract schema ở release sau",
          "language": "text",
          "expectedResult": "Staging và production chạy chính xác cùng một binary digest; rollback traffic về phiên bản cũ diễn ra tức thì mà không vỡ câu lệnh SQL."
        }
      ],
      "reviewQuestions": [
        {
          "id": "cicd-fundamentals.review.1",
          "prompt": "Pull request từ fork có nên được cấp production deploy token?",
          "answer": "Không; code chưa tin cậy có thể đọc/exfiltrate credential.",
          "explanation": "Tách test không secret khỏi deploy sau merge được bảo vệ.",
          "options": [
            "Có, nếu PR chỉ sửa file README hoặc test",
            "Có, vì log masking của CI sẽ tự động che mọi token nếu bị in ra",
            "Không; code chưa tin cậy có thể đọc/exfiltrate credential.",
            "Có, miễn là workflow dùng biến môi trường ẩn"
          ],
          "correctOption": 2,
          "coreIdeaIds": [
            "cicd.secrets.boundary"
          ]
        },
        {
          "id": "cicd-fundamentals.review.2",
          "prompt": "Vì sao nên promote cùng một artifact từ staging lên production?",
          "answer": "Để production chạy đúng binary/image đã được kiểm chứng, thay vì build lại với input có thể khác.",
          "explanation": "Gắn artifact với commit/digest và config môi trường riêng; cache dependency không phải artifact phát hành.",
          "coreIdeaIds": [
            "cicd-fundamentals.idea.pipeline"
          ]
        },
        {
          "id": "cicd-fundamentals.review.3",
          "prompt": "CI xanh có đủ chứng minh rollout production sẽ thành công không?",
          "answer": "Không; test chỉ bao phủ các điều kiện đã kiểm tra và môi trường production còn có capacity/config/dependency riêng.",
          "explanation": "Dùng gate phù hợp, rollout dần và quan sát health để dừng/khôi phục khi cần.",
          "coreIdeaIds": [
            "cicd-fundamentals.idea.deployment-strategies"
          ]
        },
        {
          "id": "cicd-fundamentals.review.4",
          "prompt": "Sau khi secret bị commit rồi xóa khỏi head, cần hành động gì?",
          "answer": "Revoke/rotate credential, kiểm tra audit/use và xử lý bản lưu lịch sử phù hợp.",
          "explanation": "Git history và clone có thể giữ giá trị cũ.",
          "coreIdeaIds": [
            "cicd.secrets.boundary"
          ]
        },
        {
          "id": "cicd-fundamentals.review.5",
          "prompt": "Rollback phiên bản ứng dụng có tự đảo migration database không?",
          "answer": "Không. Migration thay đổi dữ liệu/schema có thể không đảo được chỉ bằng binary cũ.",
          "explanation": "Dùng schema tương thích, rollout có giai đoạn và kế hoạch phục hồi dữ liệu đã kiểm chứng.",
          "coreIdeaIds": [
            "cicd-fundamentals.idea.deployment-strategies"
          ]
        },
        {
          "id": "cicd-fundamentals.review.delivery",
          "prompt": "Continuous delivery có bắt buộc tự deploy mọi commit lên production không?",
          "answer": "Không; artifact sẵn phát hành vẫn có thể cần phê duyệt.",
          "explanation": "Continuous deployment tự rollout sau gate; tên CI/CD không đủ mô tả policy.",
          "options": [
            "Có, đó là định nghĩa duy nhất của Continuous Delivery",
            "Không; artifact sẵn phát hành vẫn có thể cần phê duyệt.",
            "Có, trừ các thay đổi liên quan đến CSS hoặc tài liệu",
            "Không, vì Continuous Delivery không chạy automated test"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "cicd-fundamentals.idea.pipeline"
          ]
        },
        {
          "id": "cicd-fundamentals.review.demo.01",
          "prompt": "Một pipeline compile và chạy test trên mỗi PR. Đây là CI, continuous delivery hay continuous deployment?",
          "answer": "Đó là CI; delivery/deployment còn gồm đưa artifact tới môi trường tiếp theo.",
          "explanation": "Tên gọi phụ thuộc điểm cuối của pipeline, không chỉ việc có file YAML.",
          "coreIdeaIds": [
            "cicd-fundamentals.idea.pipeline"
          ]
        },
        {
          "id": "cicd-fundamentals.review.demo.02",
          "prompt": "Build staging và production từ hai commit khác nhau dù code được duyệt giống nhau. Rủi ro là gì?",
          "answer": "Artifact đã test có thể khác artifact phát hành.",
          "explanation": "Tạo một artifact xác định rồi promote cùng artifact qua môi trường giúp bằng chứng build gắn với release.",
          "coreIdeaIds": [
            "cicd-fundamentals.idea.pipeline"
          ]
        },
        {
          "id": "cicd-fundamentals.review.demo.03",
          "prompt": "Vì sao nút phê duyệt deploy production không thay cho test tự động?",
          "answer": "Phê duyệt là quyết định quyền/kiểm soát; test kiểm tra thuộc tính kỹ thuật của thay đổi.",
          "explanation": "Hai cơ chế giải quyết rủi ro khác nhau và không nên thay thế nhau.",
          "coreIdeaIds": [
            "cicd-fundamentals.idea.pipeline"
          ]
        },
        {
          "id": "cicd-fundamentals.review.demo.04",
          "prompt": "Trên GitHub Actions, một workflow dùng trigger `pull_request` từ fork có đọc được repository secrets mặc định không, và vì sao `pull_request_target` dễ gây lỗ hổng?",
          "answer": "`pull_request` từ fork KHÔNG được cấp repository secrets mặc định; còn `pull_request_target` chạy dưới ngữ cảnh base repo có secrets và quyền ghi nên sẽ lộ secret nếu checkout và chạy mã fork PR.",
          "explanation": "Giữ `pull_request` cho bước build/test mã từ fork; nếu buộc phải dùng `pull_request_target` để gắn nhãn, tuyệt đối không checkout hay thực thi mã từ commit PR chưa tin cậy.",
          "options": [
            "Cả `pull_request` lẫn `pull_request_target` đều luôn mở toàn bộ secrets cho fork",
            "`pull_request` từ fork KHÔNG được cấp repository secrets mặc định; còn `pull_request_target` chạy dưới ngữ cảnh base repo có secrets và quyền ghi nên sẽ lộ secret nếu checkout và chạy mã fork PR.",
            "`pull_request` cấp toàn bộ secrets còn `pull_request_target` chặn hoàn toàn secrets",
            "Hai trigger giống hệt nhau về quyền và phạm vi truy cập secret"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "cicd.secrets.boundary"
          ]
        },
        {
          "id": "cicd-fundamentals.review.demo.05",
          "prompt": "Tại sao job deploy nên dùng permission tối thiểu thay quyền ghi toàn bộ repository?",
          "answer": "Nếu action hoặc script bị xâm phạm thì quyền tác động bị giới hạn.",
          "explanation": "Runner, action và dependency đều là bề mặt tin cậy; cấp đúng scope giảm blast radius.",
          "coreIdeaIds": [
            "cicd.secrets.boundary"
          ]
        },
        {
          "id": "cicd-fundamentals.review.demo.06",
          "prompt": "Cache dependency và artifact build có cùng mục đích không?",
          "answer": "Không; cache tăng tốc và có thể tái tạo, còn artifact là đầu ra có danh tính cần lưu/promote.",
          "explanation": "Nhầm hai loại có thể khiến deploy lấy cache cũ hoặc không truy được chính xác đầu ra đã test.",
          "coreIdeaIds": [
            "cicd-fundamentals.idea.pipeline"
          ]
        },
        {
          "id": "cicd-fundamentals.review.demo.07",
          "prompt": "Một migration thêm cột NOT NULL ngay khi app cũ còn chạy. Vì sao rollout có thể hỏng?",
          "answer": "App cũ có thể ghi row không có giá trị cho cột mới.",
          "explanation": "Expand/contract thường thêm cột tương thích trước, cập nhật app/backfill rồi mới siết constraint hoặc bỏ cột cũ.",
          "coreIdeaIds": [
            "cicd-fundamentals.idea.deployment-strategies"
          ]
        },
        {
          "id": "cicd-fundamentals.review.demo.08",
          "prompt": "So với Blue/Green, chiến lược Canary rollout kiểm soát rủi ro khác biệt thế nào?",
          "answer": "Canary chuyển dần một tỷ lệ nhỏ lưu lượng thật (ví dụ 5% -> 25%) để đo lỗi trước khi mở rộng, thay vì chuyển toàn bộ traffic cùng lúc.",
          "explanation": "Blue/Green giúp cutover và rollback gần như tức thì giữa hai môi trường song song, còn Canary giới hạn số người dùng chịu ảnh hưởng nếu phát sinh lỗi trong production.",
          "options": [
            "Canary tắt toàn bộ hệ thống cũ rồi mới bật hệ thống mới",
            "Canary chuyển dần một tỷ lệ nhỏ lưu lượng thật (ví dụ 5% -> 25%) để đo lỗi trước khi mở rộng, thay vì chuyển toàn bộ traffic cùng lúc.",
            "Canary không cần health check hay theo dõi lỗi sau phát hành",
            "Canary buộc phải xóa database cũ trước khi chạy phiên bản mới"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "cicd-fundamentals.idea.deployment-strategies"
          ]
        },
        {
          "id": "cicd-fundamentals.review.demo.09",
          "prompt": "Hai deploy chạy đồng thời cùng môi trường. Cơ chế CI nào giảm tranh chấp?",
          "answer": "Concurrency group hoặc lock theo môi trường và chính sách cancel phù hợp.",
          "explanation": "Tuần tự hóa deploy tránh hai run cùng thay state; không thay thế kiểm tra revision hoặc migration safety.",
          "coreIdeaIds": [
            "cicd-fundamentals.idea.deployment-strategies"
          ]
        },
        {
          "id": "cicd-fundamentals.review.demo.10",
          "prompt": "Release cần truy ngược từ image về commit. Metadata nào nên gắn với artifact?",
          "answer": "Commit/source revision, build run và digest artifact.",
          "explanation": "Tên tag có thể bị di chuyển; digest và build provenance nhận diện chính xác bytes đã kiểm.",
          "coreIdeaIds": [
            "cicd-fundamentals.idea.pipeline"
          ]
        }
      ],
      "practice": [
        {
          "id": "cicd-fundamentals.practice.demo",
          "title": "Lập ma trận pipeline 4 giai đoạn với artifact bất biến và secret boundary",
          "instructions": "Tạo bảng ma trận gồm 4 giai đoạn (`PR từ fork`, `Merge main`, `Staging`, `Production`) cho một API có database: điền rõ (a) trigger & quality gate, (b) artifact digest & provenance, (c) `permissions` tối thiểu & loại credential/secret được phép, (d) chiến lược rollout (Canary hoặc Blue/Green) và (e) bước rollback ứng dụng kèm pha expand-contract cho migration. Không cấp production secret cho fork PR.",
          "sourceIds": [
            "backend.github-actions.secrets",
            "enrich.p1.cicd.workflow",
            "demo.fowler.ci",
            "demo.12factor.build-release",
            "demo.gh.actions.hardening",
            "demo.slsa.about"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng CI/CD",
      "sourceIds": [
        "backend.github-actions.secrets",
        "enrich.p1.cicd.workflow",
        "demo.fowler.ci",
        "demo.12factor.build-release",
        "demo.gh.actions.hardening",
        "demo.slsa.about"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-12-04; linked Fowler CI, 12-Factor Build-Release-Run, GitHub Actions Hardening and SLSA v1.0",
      "editorId": "nexedu.knowledge-enrichment"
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
          "description": "Thiết kế pipeline CI chặn merge khi test hoặc style thất bại, đồng thời bảo vệ secrets bằng cách tránh ghi lộ và giới hạn quyền truy cập của job."
        },
        {
          "id": "cicd.outcome.caching",
          "description": "Chọn cache key theo môi trường và lockfile, phân biệt cache hit/miss và đo thời gian pipeline; không hứa mức tăng tốc cố định."
        }
      ],
      "coreIdeas": [
        {
          "id": "cicd.fast-feedback",
          "title": "CI nên sắp xếp checks để lỗi rẻ được phát hiện sớm",
          "explanation": "Sắp xếp kiểm tra rẻ và độc lập sớm, chạy song song khi tài nguyên/quan hệ cho phép để giảm feedback time. Đo wall-clock và độ ổn định thay vì giả định job nào cũng nên chạy song song. Ví dụ: lint/unit trước integration/build. Trade-off: phản hồi nhanh nhưng parallelism tăng cost và cạnh tranh runner.",
          "sourceIds": [
            "backend.github-actions.cache",
            "enrich.p1.cicd.workflow"
          ],
          "outcomeIds": [
            "cicd.outcome.pipeline"
          ]
        },
        {
          "id": "cicd.secret-hygiene",
          "title": "Credential CI cần được cấp theo phạm vi và tránh lộ trong log",
          "explanation": "Credential CI chỉ được cấp cho job cần dùng, với quyền và thời hạn tối thiểu. Secret store giữ giá trị ngoài source; masking giúp giảm lộ trong log nhưng shell tracing, giá trị biến đổi, artifact hoặc cache vẫn có thể làm lộ. Không chạy code từ pull request không tin cậy trong job có secret hoặc runner đặc quyền. Ưu tiên credential ngắn hạn qua federation khi nền tảng hỗ trợ; kiểm soát người đọc log và quyền runner. Khi secret bị lộ, revoke/rotate và điều tra sử dụng; xóa dòng Git không thu hồi credential.",
          "sourceIds": [
            "backend.github-actions.secrets"
          ],
          "outcomeIds": [
            "cicd.outcome.pipeline"
          ]
        },
        {
          "id": "cicd.dependency-cache",
          "title": "Cache dependency cần key theo inputs và fallback cài đặt xác định",
          "explanation": "Ví dụ key gồm runner OS và hash lockfile giúp tránh dùng cache của bộ dependency khác. Cache hit khôi phục path đã lưu; cache miss vẫn phải cài dependency và job thành công mới tạo cache mới. restore-keys có thể khớp cache cũ nên luôn chạy bước install để đối chiếu lockfile. Cache khác artifact phát hành, không lưu token hoặc credential trong path được cache. Đo thời gian download/install trước và sau; lợi ích phụ thuộc hit rate và chi phí khôi phục. Trade-off: cache giảm thời gian download khi hit nhưng tốn storage và có thể restore stale bytes; install vẫn phải xác minh lockfile.",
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
        "backend.github-actions.secrets",
        "enrich.p1.cicd.workflow"
      ],
      "learningReferences": [
        {
          "sourceId": "backend.github-actions.cache",
          "supports": "CI nên sắp xếp checks để lỗi rẻ được phát hiện sớm; Cache dependency cần key theo inputs và fallback cài đặt xác định",
          "coreIdeaIds": [
            "cicd.fast-feedback",
            "cicd.dependency-cache"
          ]
        },
        {
          "sourceId": "backend.github-actions.secrets",
          "supports": "Credential CI cần được cấp theo phạm vi và tránh lộ trong log",
          "coreIdeaIds": [
            "cicd.secret-hygiene"
          ]
        },
        {
          "sourceId": "enrich.p1.cicd.workflow",
          "supports": "CI nên sắp xếp checks để lỗi rẻ được phát hiện sớm",
          "coreIdeaIds": [
            "cicd.fast-feedback"
          ]
        }
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "Cache khớp OS và hash lockfile; job vẫn cài dependency theo lockfile. Cache miss chỉ làm pipeline chậm, không đổi dependency được chọn."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "cicd-pipeline-design.review.1",
          "prompt": "Cache hit có cho phép bỏ `npm ci` không?",
          "answer": "Không; bước install xác định theo lockfile vẫn cần chạy.",
          "explanation": "Cache chỉ tối ưu bytes được khôi phục.",
          "coreIdeaIds": [
            "cicd.dependency-cache"
          ]
        },
        {
          "id": "cicd-pipeline-design.review.2",
          "prompt": "Cache key vì sao thường gồm hash lockfile?",
          "answer": "Để thay dependency set tạo cache namespace khác.",
          "explanation": "Restore prefix cũ vẫn cần install/validate.",
          "coreIdeaIds": [
            "cicd.dependency-cache"
          ]
        },
        {
          "id": "cicd-pipeline-design.review.3",
          "prompt": "Artifact phát hành khác cache ở mục đích nào?",
          "answer": "Artifact là output được chuyển giao/lưu theo version; cache là vật liệu tái tạo để tăng tốc.",
          "explanation": "Không dựa cache làm provenance của release.",
          "coreIdeaIds": [
            "cicd.dependency-cache"
          ]
        },
        {
          "id": "cicd-pipeline-design.review.4",
          "prompt": "Vì sao đặt lint/test nhanh trước gate nặng?",
          "answer": "Feedback sớm loại lỗi rẻ trước khi tốn thời gian/compute cho bước khác.",
          "explanation": "Song song quá mức có thể tăng rate limit/chi phí.",
          "coreIdeaIds": [
            "cicd.fast-feedback"
          ]
        },
        {
          "id": "cicd-pipeline-design.review.5",
          "prompt": "Cache dependency có nên chứa token registry?",
          "answer": "Không; credential không nên nằm trong dữ liệu cache có thể restore ở job khác.",
          "explanation": "Phân tách credential access khỏi cache artifact.",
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
        "backend.github-actions.secrets",
        "enrich.p1.cicd.workflow"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "explanation": "IaaS cung cấp hạ tầng như VM/network: khách hàng quản lý OS, patch và application. PaaS quản lý thêm runtime/nền tảng triển khai, khách hàng giữ trách nhiệm code/config/data. SaaS cung cấp ứng dụng hoàn chỉnh, nhưng khách hàng vẫn quản lý tài khoản, quyền và dữ liệu được đưa vào. Phân loại chỉ là điểm bắt đầu: đọc shared responsibility của dịch vụ cụ thể. Ví dụ database managed giảm việc patch host, không tự sửa query sai hay bucket export public. Managed giảm công việc vận hành nhưng tăng phụ thuộc API, quota và policy của provider; đánh giá yêu cầu portable/recovery trước lựa chọn.",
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
          "title": "Elasticity điều chỉnh capacity theo tín hiệu và giới hạn",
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
          "title": "Resilience cần kế hoạch phát hiện và khôi phục đã kiểm thử",
          "explanation": "Resilience là khả năng chịu và khôi phục sau lỗi bằng dự phòng, phát hiện và recovery đã thử. Availability Zone giúp tách failure domain trong một region, còn nhiều region thêm chi phí và bài toán replication/routing; không tự cấu hình chỉ vì có tài nguyên ở hai nơi. RPO là khoảng mất dữ liệu tối đa mục tiêu (ví dụ 15 phút), RTO là thời gian khôi phục mục tiêu (ví dụ 1 giờ). Replication giúp availability nhưng có thể sao chép cả dữ liệu bị xóa nhầm. Backup chỉ hữu ích nếu restore được với key/quyền/dependency sẵn có; thực hành recovery để đo thời gian và kiểm tra dữ liệu.",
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
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "learningReferences": [
        {
          "sourceId": "src.aws_well",
          "supports": "Mô hình dịch vụ và trách nhiệm chung; Identity và mức phơi lộ mạng; Elasticity điều chỉnh capacity theo tín hiệu và giới hạn; Resilience cần kế hoạch phát hiện và khôi phục đã kiểm thử; Chi phí là thuộc tính vận hành",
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
          "supports": "Resilience cần kế hoạch phát hiện và khôi phục đã kiểm thử",
          "coreIdeaIds": [
            "cloud.resilience"
          ]
        }
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "Workload dùng identity riêng, autoscaling có quota và theo dõi backlog/latency/chi phí. Backup được restore thử để kiểm chứng RPO/RTO."
        }
      ],
      "reviewQuestions": [
        {
          "id": "cloud-fundamentals.review.1",
          "prompt": "Managed database có làm khách hàng hết trách nhiệm bảo mật dữ liệu không?",
          "answer": "Không; quyền, dữ liệu, cấu hình và cách kết nối vẫn thuộc shared responsibility.",
          "explanation": "Phần trách nhiệm cụ thể thay đổi theo dịch vụ.",
          "coreIdeaIds": [
            "cloud.models"
          ]
        },
        {
          "id": "cloud-fundamentals.review.2",
          "prompt": "Autoscaling xử lý được DB connection cap không?",
          "answer": "Không nhất thiết; thêm app instance có thể làm tăng connections và quá tải dependency.",
          "explanation": "Scale cần quota, backpressure và capacity planning.",
          "coreIdeaIds": [
            "cloud.elasticity"
          ]
        },
        {
          "id": "cloud-fundamentals.review.3",
          "prompt": "Replication có thay backup được không?",
          "answer": "Không; lỗi/xóa có thể replicate sang bản sao.",
          "explanation": "Backup restore test xác nhận khả năng phục hồi dữ liệu.",
          "coreIdeaIds": [
            "cloud.resilience"
          ]
        },
        {
          "id": "cloud-fundamentals.review.4",
          "prompt": "RPO mô tả gì khác RTO?",
          "answer": "RPO là lượng dữ liệu/time loss chấp nhận; RTO là thời gian phục hồi mục tiêu.",
          "explanation": "Cần kiểm bằng restore/recovery exercise.",
          "coreIdeaIds": [
            "cloud.resilience"
          ]
        },
        {
          "id": "cloud-fundamentals.review.5",
          "prompt": "So sánh cloud cost theo giá instance có đủ không?",
          "answer": "Không; tính theo đơn vị công việc gồm egress, storage, requests, idle capacity và vận hành.",
          "explanation": "Workload và failure costs ảnh hưởng lựa chọn.",
          "coreIdeaIds": [
            "cloud.cost"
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
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "description": "Dùng unique_ptr/shared_ptr cho ownership cần quản lý và reference/raw pointer cho quan hệ không sở hữu có vòng đời rõ."
        }
      ],
      "coreIdeas": [
        {
          "id": "cpp.raii",
          "title": "RAII gắn liền việc thu hồi tài nguyên với thời điểm hủy đối tượng",
          "explanation": "Trong C++, destructor được gọi tự động khi biến stack ra khỏi phạm vi kể cả khi ném exception. Khởi tạo tài nguyên trong constructor và giải phóng trong destructor giúp code chống rò rỉ an toàn. Trade-off: RAII diễn đạt ownership/cleanup tốt, còn shared ownership thêm refcount cost và có thể tạo cycles.",
          "sourceIds": [
            "src.official.cpp",
            "src.cpp.core-guidelines"
          ],
          "outcomeIds": [
            "cpp-memory.outcome.raii"
          ]
        },
        {
          "id": "cpp.smart-pointers",
          "title": "Smart pointers biểu đạt ownership và vòng đời tài nguyên",
          "explanation": "`unique_ptr` biểu thị ownership duy nhất; `shared_ptr` giữ lifetime chia sẻ qua control block/reference count và `weak_ptr` biểu thị quan sát không sở hữu. Không hứa shared_ptr “zero overhead”; nó có allocation/counting cost và có thể tạo cycle. Ví dụ: tree parent owns children, back-reference yếu. Trade-off: ownership tự động nhưng model sai vẫn gây retention/dangling through raw refs.",
          "sourceIds": [
            "src.official.cpp",
            "src.cpp.core-guidelines",
            "src.cpp.wg21-working-draft"
          ],
          "outcomeIds": [
            "cpp-memory.outcome.smart-pointers"
          ]
        }
      ],
      "sourceIds": [
        "src.official.cpp",
        "src.cpp.core-guidelines",
        "src.cpp.wg21-working-draft"
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "`std::unique_ptr<FILE, deleter>` hoặc wrapper RAII giữ ownership file; destructor đóng file khi scope kết thúc kể cả khi hàm ném exception."
        }
      ],
      "reviewQuestions": [
        {
          "id": "cpp-memory-management.review.1",
          "prompt": "`lock_guard` áp dụng RAII thế nào?",
          "answer": "Constructor khóa mutex, destructor tự nhả khi scope kết thúc.",
          "explanation": "Giữ cleanup đúng kể cả khi exception thoát scope.",
          "coreIdeaIds": [
            "cpp.raii"
          ]
        },
        {
          "id": "cpp-memory-management.review.2",
          "prompt": "Khi nào chọn unique_ptr thay shared_ptr?",
          "answer": "Khi object có một owner rõ ràng; chuyển ownership bằng move nếu cần.",
          "explanation": "Tránh shared ownership không cần thiết.",
          "coreIdeaIds": [
            "cpp.smart-pointers"
          ]
        },
        {
          "id": "cpp-memory-management.review.3",
          "prompt": "`shared_ptr` cycle gây vấn đề gì?",
          "answer": "Hai object giữ strong references lẫn nhau khiến reference count không về 0.",
          "explanation": "Dùng weak_ptr cho cạnh non-owning.",
          "coreIdeaIds": [
            "cpp.smart-pointers"
          ]
        },
        {
          "id": "cpp-memory-management.review.4",
          "prompt": "Raw pointer có biểu thị ownership mặc định không?",
          "answer": "Không; thường là non-owning access theo API convention.",
          "explanation": "Lifetime owner phải vượt lifetime borrower.",
          "coreIdeaIds": [
            "cpp.raii"
          ]
        },
        {
          "id": "cpp-memory-management.review.5",
          "prompt": "Destructor ném exception trong stack unwinding có thể gây gì?",
          "answer": "Có thể terminate nếu exception thoát khi một exception khác đang unwind.",
          "explanation": "Destructor cleanup nên không ném.",
          "coreIdeaIds": [
            "cpp.raii"
          ]
        }
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.cpp",
          "supports": "RAII gắn liền việc thu hồi tài nguyên với thời điểm hủy đối tượng; Smart pointers biểu đạt ownership và vòng đời tài nguyên.",
          "coreIdeaIds": [
            "cpp.raii",
            "cpp.smart-pointers"
          ]
        },
        {
          "sourceId": "src.cpp.core-guidelines",
          "supports": "C++ Core Guidelines R.1 and R.20–R.21 recommend RAII resource handles and smart-pointer ownership; this is design guidance, not normative language definition.",
          "coreIdeaIds": [
            "cpp.raii",
            "cpp.smart-pointers"
          ]
        },
        {
          "sourceId": "src.cpp.wg21-working-draft",
          "supports": "WG21 draft specifies unique_ptr/shared_ptr/weak_ptr library behavior; it does not name or teach RAII as a design heuristic.",
          "coreIdeaIds": [
            "cpp.smart-pointers"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể."
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Quản lý bộ nhớ và RAII trong C++",
      "sourceIds": [
        "src.official.cpp",
        "src.cpp.core-guidelines",
        "src.cpp.wg21-working-draft"
      ],
      "accessedAt": "2026-11-24",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references Additional C++ guideline and WG21 draft sources reviewed 2026-11-24; existing provenance retained.",
      "editorId": "nexedu.knowledge-enrichment"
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
          "description": "Vận dụng move khi type hỗ trợ chuyển ownership, phân biệt với copy/copy elision và kiểm tra moved-from contract."
        },
        {
          "id": "cpp-modern.outcome.stl",
          "description": "Chọn đúng cấu trúc dữ liệu STL (vector, map, unordered_map) theo độ phức tạp thuật toán."
        },
        {
          "id": "cpp-modern.outcome.special-members",
          "description": "Đánh giá copy, move và destructor khi class trực tiếp sở hữu tài nguyên; ưu tiên Rule of Zero nếu thành viên RAII quản lý được vòng đời."
        }
      ],
      "coreIdeas": [
        {
          "id": "cpp.move-semantics",
          "title": "Move semantics cho phép type chuyển giao resource khi phù hợp",
          "explanation": "std::move chuyển biểu thức sang rvalue reference để overload phù hợp có thể nhận ownership; bản thân nó không di chuyển byte hoặc tài nguyên. Với unique_ptr/vector, move thường chuyển quyền sở hữu buffer; type vẫn có thể copy nếu không có move constructor phù hợp. Đối tượng moved-from của thư viện chuẩn còn hợp lệ nhưng thường có trạng thái không xác định cụ thể; không giả định giá trị cũ vẫn còn. Tránh std::move vào biến local trong return khi có thể ngăn copy elision; thiết kế Rule of Zero bằng các thành viên tự quản lý tài nguyên trước khi viết Rule of Five.",
          "sourceIds": [
            "src.official.cpp",
            "enrich.p1.cpp.move",
            "src.cpp.wg21-working-draft"
          ],
          "outcomeIds": [
            "cpp-modern.outcome.move"
          ]
        },
        {
          "id": "cpp.rule-of-five",
          "title": "Quy tắc số 5 định hình hành vi sao chép và di chuyển của class",
          "explanation": "Khi class trực tiếp sở hữu resource và tự định nghĩa một special member (destructor/copy/move constructor hoặc assignment), cần xét tất cả hành vi copy/move còn lại; khai báo destructor có thể ngăn compiler sinh move mặc định. Không nhất thiết phải viết thủ công đủ năm nếu members đã quản lý resource đúng. Rule of Zero ưu tiên vector/string/unique_ptr để compiler sinh lifecycle phù hợp. Nếu copy là vô nghĩa, delete copy; move phải chuyển ownership và để nguồn ở trạng thái có thể hủy an toàn. Đảm bảo exception safety khi cấp phát rồi cập nhật state.",
          "sourceIds": [
            "src.official.cpp",
            "src.cpp.core-guidelines"
          ],
          "outcomeIds": [
            "cpp-modern.outcome.special-members"
          ]
        },
        {
          "id": "cpp-modern-features.idea.containers-lambdas",
          "title": "Container và lambda cần lựa chọn theo access pattern và lifetime",
          "explanation": "vector giữ phần tử liên tiếp, tra index O(1), thêm cuối amortized O(1), chèn giữa O(n); reallocation có thể vô hiệu pointer/reference/iterator. map có key theo thứ tự và lookup O(log n); unordered_map lookup trung bình O(1) nhưng worst-case O(n), đổi lại không có thứ tự ổn định và rehash ảnh hưởng iterator. Lambda capture by value giữ bản sao, by reference phụ thuộc vòng đời biến bên ngoài; callback lưu lâu có thể dangling. Dùng algorithm như find_if/sort để diễn đạt ý định; parallel execution policy chỉ phù hợp khi side effect và iterator đáp ứng contract.",
          "sourceIds": [
            "src.official.cpp",
            "src.cpp.wg21-working-draft"
          ],
          "outcomeIds": [
            "cpp-modern.outcome.stl"
          ]
        }
      ],
      "sourceIds": [
        "src.official.cpp",
        "enrich.p1.cpp.move",
        "src.cpp.core-guidelines",
        "src.cpp.wg21-working-draft"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.cpp",
          "supports": "Move semantics cho phép type chuyển giao resource khi phù hợp; Quy tắc số 5 định hình hành vi sao chép và di chuyển của class; Container và lambda cần lựa chọn theo access pattern và lifetime",
          "coreIdeaIds": [
            "cpp.move-semantics",
            "cpp.rule-of-five",
            "cpp-modern-features.idea.containers-lambdas"
          ]
        },
        {
          "sourceId": "enrich.p1.cpp.move",
          "supports": "Move semantics cho phép type chuyển giao resource khi phù hợp",
          "coreIdeaIds": [
            "cpp.move-semantics"
          ]
        },
        {
          "sourceId": "src.cpp.core-guidelines",
          "supports": "C++ Core Guidelines C.20–C.22 và R.1 đề xuất Rule of Zero và xử lý special members nhất quán; đây là hướng dẫn thiết kế.",
          "coreIdeaIds": [
            "cpp.rule-of-five"
          ]
        },
        {
          "sourceId": "src.cpp.wg21-working-draft",
          "supports": "Working draft quy định semantics của copy/move special members, lambda và standard containers; không thay thế design guidance.",
          "coreIdeaIds": [
            "cpp.move-semantics",
            "cpp-modern-features.idea.containers-lambdas"
          ]
        }
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "Function trả vector lớn bằng move-enabled return; callback lưu lâu không capture biến stack bằng reference nếu lifetime chưa được bảo đảm."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "cpp-modern-features.review.1",
          "prompt": "`std::move(v)` có tự di chuyển phần tử không?",
          "answer": "Không; cast sang rvalue để overload move có thể được chọn.",
          "explanation": "Type có thể copy hoặc không có move operation.",
          "coreIdeaIds": [
            "cpp.move-semantics"
          ]
        },
        {
          "id": "cpp-modern-features.review.2",
          "prompt": "Có thể giả định moved-from string rỗng không?",
          "answer": "Không nên nếu type/API không bảo đảm trạng thái đó.",
          "explanation": "Object thường vẫn hợp lệ nhưng value phụ thuộc contract.",
          "coreIdeaIds": [
            "cpp.move-semantics"
          ]
        },
        {
          "id": "cpp-modern-features.review.3",
          "prompt": "Rule of Zero khuyến nghị điều gì?",
          "answer": "Để member RAII quản lý resource và tránh tự viết special member functions.",
          "explanation": "Giảm double-free/exception-safety bugs.",
          "coreIdeaIds": [
            "cpp.rule-of-five"
          ]
        },
        {
          "id": "cpp-modern-features.review.4",
          "prompt": "Vector reallocation làm invalidated điều gì?",
          "answer": "Có thể invalidated pointers/references/iterators tới elements.",
          "explanation": "Reserve có thể giảm reallocations nhưng không là guarantee lifetime vô hạn.",
          "coreIdeaIds": [
            "cpp-modern-features.idea.containers-lambdas"
          ]
        },
        {
          "id": "cpp-modern-features.review.5",
          "prompt": "Lambda callback lưu lâu hơn local variable thì capture nào nguy hiểm?",
          "answer": "Capture by reference có thể dangling.",
          "explanation": "Capture by value hoặc ownership/lifetime rõ ràng.",
          "coreIdeaIds": [
            "cpp-modern-features.idea.containers-lambdas"
          ]
        },
        {
          "id": "cpp-modern-features.review.special-members",
          "prompt": "Class trực tiếp sở hữu tài nguyên và tự định nghĩa destructor. Cần rà soát những hành vi nào?",
          "answer": "Xem xét cả copy/move constructor và assignment; nếu có thể, chuyển ownership cho member RAII để theo Rule of Zero.",
          "explanation": "C++ Core Guidelines khuyến nghị xem xét nhóm special member và tránh quản lý resource thủ công khi có kiểu sở hữu phù hợp.",
          "coreIdeaIds": [
            "cpp.rule-of-five"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Tính năng C++ hiện đại: Move Semantics, Lambda và STL",
      "sourceIds": [
        "src.official.cpp",
        "enrich.p1.cpp.move",
        "src.cpp.core-guidelines",
        "src.cpp.wg21-working-draft"
      ],
      "accessedAt": "2026-11-24",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references Additional C++ guideline and WG21 draft sources reviewed 2026-11-24; existing provenance retained.",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "cryptography-foundations",
    "title": "Nền tảng Mật mã học: Mã hóa Đối xứng, Bất đối xứng, Băm và Chữ ký số",
    "summary": "Nắm vững các thuật toán mật mã tiêu chuẩn: AES-GCM, RSA, ECC, hàm băm SHA-256, HMAC, chữ ký số và hạ tầng khóa công khai (PKI).",
    "content": {
      "scope": "Symmetric encryption (AES-256), Asymmetric encryption (RSA, ECC), Cryptographic hash functions, Salts, HMAC, Digital Signatures, PKI, Certificates.",
      "inScope": [
        "Phân biệt vai trò shared key và cặp public/private key trong encryption, key agreement và digital signature",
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
          "title": "Dùng primitive và protocol mật mã chuẩn qua thư viện được duy trì",
          "explanation": "Mật mã bảo vệ confidentiality, integrity hoặc authenticity theo primitive/protocol và cách quản lý khóa. Dùng thư viện được duy trì và protocol chuẩn; không tự ghép thuật toán vì từng primitive đúng vẫn có thể tạo hệ thống sai. Encryption không tự đảm bảo integrity: ưu tiên authenticated encryption như AES-GCM với nonce không lặp cho cùng khóa, tạo nonce/key bằng CSPRNG và hiểu giới hạn thư viện. Key phải tách khỏi ciphertext, hạn chế quyền, có rotation và recovery; mất key có thể khiến dữ liệu không đọc lại được.",
          "sourceIds": [
            "enrich.p1.owasp.crypto"
          ],
          "outcomeIds": [
            "crypto.outcome.passwords"
          ]
        },
        {
          "id": "crypto.hash-vs-encrypt",
          "title": "Hash và encryption phục vụ mục tiêu khác nhau",
          "explanation": "Hash tạo digest một chiều, encryption có thể giải mã với key. Hash thường như SHA-256 nhanh và không phù hợp lưu password trực tiếp; dùng password KDF như Argon2id, salt riêng và work factor đo được. Salt không phải secret, giúp cùng password không cho cùng hash và giảm precomputed attack; pepper là secret riêng nếu dùng. HMAC thêm key vào cơ chế xác thực thông điệp, khác hash không key; không dùng nối key + message rồi hash như một thay thế tự chế.",
          "sourceIds": [
            "enrich.p1.owasp.passwords"
          ],
          "outcomeIds": [
            "crypto.outcome.asymmetric"
          ]
        },
        {
          "id": "cryptography-foundations.idea.keys",
          "title": "Khóa đối xứng, bất đối xứng, chữ ký và PKI",
          "explanation": "Mã hóa đối xứng dùng shared secret và hiệu quả cho dữ liệu lớn. RSA/ECC là họ kỹ thuật bất đối xứng dùng cặp public/private key; từng scheme phục vụ ký hoặc trao đổi/thiết lập khóa, không mặc định ECC tự mã hóa dữ liệu. Hybrid protocol dùng bất đối xứng thiết lập key rồi đối xứng bảo vệ dữ liệu. Chữ ký tạo bằng private key và xác minh bằng public key, không giấu plaintext; HMAC dùng shared secret nên cả hai bên có thể tạo MAC. Certificate gắn public key với danh tính qua issuer: cần kiểm tra trust chain, thời hạn, hostname và policy/revocation phù hợp; HTTPS không chỉ kiểm chữ ký hợp lệ.",
          "sourceIds": [
            "enrich.p1.crypto.signatures",
            "enrich.p1.crypto.certificates"
          ],
          "outcomeIds": [
            "crypto.outcome.asymmetric"
          ]
        }
      ],
      "sourceIds": [
        "enrich.p1.owasp.crypto",
        "enrich.p1.owasp.passwords",
        "enrich.p1.crypto.signatures",
        "enrich.p1.crypto.certificates"
      ],
      "learningReferences": [
        {
          "sourceId": "enrich.p1.owasp.crypto",
          "supports": "Dùng primitive và protocol mật mã chuẩn qua thư viện được duy trì",
          "coreIdeaIds": [
            "crypto.never-roll-your-own"
          ]
        },
        {
          "sourceId": "enrich.p1.owasp.passwords",
          "supports": "Hash và encryption phục vụ mục tiêu khác nhau",
          "coreIdeaIds": [
            "crypto.hash-vs-encrypt"
          ]
        },
        {
          "sourceId": "enrich.p1.crypto.signatures",
          "supports": "Khóa đối xứng, bất đối xứng, chữ ký và PKI",
          "coreIdeaIds": [
            "cryptography-foundations.idea.keys"
          ]
        },
        {
          "sourceId": "enrich.p1.crypto.certificates",
          "supports": "Khóa đối xứng, bất đối xứng, chữ ký và PKI",
          "coreIdeaIds": [
            "cryptography-foundations.idea.keys"
          ]
        }
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "Signup lưu encoded password hash có salt; access token/key không ghi log. Trường cần phục hồi mã hóa authenticated bằng key từ secret manager."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "cryptography-foundations.review.1",
          "prompt": "Password verify có cần giải mã hash đã lưu không?",
          "answer": "Không; verify candidate bằng password-hashing library đối chiếu encoded hash.",
          "explanation": "Hash mật khẩu không có key giải mã.",
          "coreIdeaIds": [
            "crypto.hash-vs-encrypt"
          ]
        },
        {
          "id": "cryptography-foundations.review.2",
          "prompt": "Vì sao dùng password hashing chậm thay SHA-256 trực tiếp?",
          "answer": "Chi phí mỗi guess cao hơn cho attacker, kèm salt tránh rainbow-table reuse.",
          "explanation": "Chọn chuẩn tunable theo runtime/security target.",
          "coreIdeaIds": [
            "crypto.hash-vs-encrypt"
          ]
        },
        {
          "id": "cryptography-foundations.review.3",
          "prompt": "Encryption không có authentication có thể thiếu điều gì?",
          "answer": "Integrity/authenticity; ciphertext có thể bị sửa mà không bị phát hiện tùy scheme.",
          "explanation": "Dùng authenticated encryption chuẩn.",
          "coreIdeaIds": [
            "crypto.never-roll-your-own"
          ]
        },
        {
          "id": "cryptography-foundations.review.4",
          "prompt": "Digital signature che giấu nội dung không?",
          "answer": "Không; nó xác thực chữ ký/integrity theo public key, không mã hóa nội dung.",
          "explanation": "Confidentiality cần encryption riêng.",
          "coreIdeaIds": [
            "cryptography-foundations.idea.keys"
          ]
        },
        {
          "id": "cryptography-foundations.review.5",
          "prompt": "Lộ key có thể làm hỏng bảo mật dù cipher mạnh không?",
          "answer": "Có; attacker dùng key để giải mã hoặc giả mạo theo quyền key.",
          "explanation": "Key storage, rotation và access control thuộc thiết kế mật mã.",
          "coreIdeaIds": [
            "crypto.never-roll-your-own"
          ]
        },
        {
          "id": "cryptography-foundations.review.hmac",
          "prompt": "Vì sao HMAC không chứng minh cho bên thứ ba ai trong hai bên đã gửi message?",
          "answer": "Cả hai bên biết shared key nên đều có thể tạo MAC hợp lệ.",
          "explanation": "Chữ ký bất đối xứng có vai trò tạo/xác minh khác nhau; bằng chứng pháp lý còn cần quản trị danh tính và khóa.",
          "coreIdeaIds": [
            "cryptography-foundations.idea.keys"
          ]
        },
        {
          "id": "cryptography-foundations.review.nonce",
          "prompt": "AES-GCM dùng cùng nonce với cùng key hai lần có an toàn không?",
          "answer": "Không; nonce reuse phá các bảo đảm bảo mật của scheme.",
          "explanation": "Dùng API/protocol chuẩn quản lý nonce, không tự chọn một hằng số để đơn giản hóa.",
          "coreIdeaIds": [
            "crypto.never-roll-your-own"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng Mật mã học: Mã hóa Đối xứng, Bất đối xứng, Băm và Chữ ký số",
      "sourceIds": [
        "enrich.p1.owasp.crypto",
        "enrich.p1.owasp.passwords",
        "enrich.p1.crypto.signatures",
        "enrich.p1.crypto.certificates",
        "src.official.nist-cybersecurity"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "description": "Viết phương thức async chờ I/O qua API bất đồng bộ mà không chặn caller; phân biệt công việc CPU với I/O."
        },
        {
          "id": "csharp-async.outcome.cancellation",
          "description": "Truyền CancellationToken qua những API hỗ trợ hủy và xử lý riêng kết quả cancellation, không suy ra side effect đã rollback."
        }
      ],
      "coreIdeas": [
        {
          "id": "cs.async-state-machine",
          "title": "`await` tạm dừng continuation khi tác vụ chưa xong",
          "explanation": "Task biểu diễn kết quả hoặc sự hoàn tất của công việc; nó không đồng nghĩa một thread mới. Khi Task chưa xong, await lưu trạng thái/continuation của phương thức và trả quyền điều khiển về caller; khi Task đã xong có thể tiếp tục ngay. I/O hỗ trợ bất đồng bộ không cần giữ thread chặn trong lúc chờ, còn tính toán CPU vẫn cần tài nguyên CPU. Continuation chịu scheduler và SynchronizationContext; .Result/.Wait trên luồng UI có thể gây deadlock. Task.WhenAll hữu ích cho I/O độc lập nhưng cần giới hạn concurrency khi downstream có quota. ValueTask chỉ nên dùng khi đo được lợi ích, do có quy tắc sử dụng phức tạp hơn Task.",
          "sourceIds": [
            "src.official.csharp",
            "enrich.p1.csharp.async"
          ],
          "outcomeIds": [
            "csharp-async.outcome.nonblocking"
          ]
        },
        {
          "id": "cs.cancellation-token",
          "title": "CancellationToken cung cấp cơ chế hủy tác vụ hợp tác (cooperative cancellation)",
          "explanation": "CancellationToken là tín hiệu cooperative; API nhận token có thể ngừng chờ/operation ở điểm hỗ trợ, nhưng side effect đã commit không tự rollback. Propagate token tới I/O có thể hủy; không bắt buộc truyền token vào mọi API bất kể semantics. Ví dụ: truyền request-aborted tới read query. Trade-off: giải phóng tài nguyên khi caller rời đi nhưng cần xử lý canceled outcome riêng.",
          "sourceIds": [
            "src.official.csharp",
            "enrich.p1.csharp.cancellation"
          ],
          "outcomeIds": [
            "csharp-async.outcome.cancellation"
          ]
        },
        {
          "id": "csharp-async-threading.idea.context",
          "title": "ConfigureAwait điều khiển capture context cho continuation",
          "explanation": "ConfigureAwait(false) yêu cầu await không cố tiếp tục trên SynchronizationContext/TaskScheduler đã capture theo semantics awaiter. Hữu ích trong library không cần UI context, nhưng không tạo thread mới, không đảm bảo continuation luôn ở thread khác và không sửa mọi deadlock. ASP.NET Core thường không có SynchronizationContext như UI, nên không áp blanket chỉ vì lời khuyên dành cho UI/classic ASP.NET. Nếu phải cập nhật UI sau await, chuyển về dispatcher theo API framework; không dùng ConfigureAwait(false) rồi truy cập UI tùy ý.",
          "sourceIds": [
            "enrich.p1.csharp.configureawait"
          ],
          "outcomeIds": [
            "csharp-async.outcome.nonblocking"
          ]
        }
      ],
      "sourceIds": [
        "src.official.csharp",
        "enrich.p1.csharp.async",
        "enrich.p1.csharp.cancellation",
        "enrich.p1.csharp.configureawait"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.csharp",
          "supports": "`await` tạm dừng continuation khi tác vụ chưa xong; CancellationToken cung cấp cơ chế hủy tác vụ hợp tác (cooperative cancellation)",
          "coreIdeaIds": [
            "cs.async-state-machine",
            "cs.cancellation-token"
          ]
        },
        {
          "sourceId": "enrich.p1.csharp.async",
          "supports": "`await` tạm dừng continuation khi tác vụ chưa xong",
          "coreIdeaIds": [
            "cs.async-state-machine"
          ]
        },
        {
          "sourceId": "enrich.p1.csharp.cancellation",
          "supports": "CancellationToken cung cấp cơ chế hủy tác vụ hợp tác (cooperative cancellation)",
          "coreIdeaIds": [
            "cs.cancellation-token"
          ]
        },
        {
          "sourceId": "enrich.p1.csharp.configureawait",
          "supports": "ConfigureAwait điều khiển capture context cho continuation",
          "coreIdeaIds": [
            "csharp-async-threading.idea.context"
          ]
        }
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "Endpoint bắt đầu hai read-only HTTP requests độc lập, chờ cả hai bằng `Task.WhenAll`, truyền cancellation token và giới hạn concurrency khi input nhiều."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "csharp-async-threading.review.1",
          "prompt": "`await` trên I/O chưa hoàn tất có nhất thiết tạo thread không?",
          "answer": "Không; method ghi continuation và nhả caller thread trong lúc chờ.",
          "explanation": "Async không đồng nghĩa parallel.",
          "coreIdeaIds": [
            "cs.async-state-machine"
          ]
        },
        {
          "id": "csharp-async-threading.review.2",
          "prompt": "Hai await tuần tự có thực hiện đồng thời không?",
          "answer": "Không; call thứ hai bắt đầu sau khi await thứ nhất hoàn tất.",
          "explanation": "Khởi tạo tasks độc lập rồi WhenAll nếu concurrency có chủ đích.",
          "coreIdeaIds": [
            "cs.async-state-machine"
          ]
        },
        {
          "id": "csharp-async-threading.review.3",
          "prompt": "CancellationToken có rollback side effect đã commit không?",
          "answer": "Không; token là request hợp tác, side effect đã xảy ra cần recovery/idempotency riêng.",
          "explanation": "Propagate token tới cancellable operations.",
          "coreIdeaIds": [
            "cs.cancellation-token"
          ]
        },
        {
          "id": "csharp-async-threading.review.4",
          "prompt": "Danh sách rất lớn dùng Task.WhenAll không giới hạn có rủi ro gì?",
          "answer": "Tạo quá nhiều concurrent requests, sockets hoặc rate-limit pressure.",
          "explanation": "Giới hạn concurrency theo dependency capacity.",
          "coreIdeaIds": [
            "cs.async-state-machine"
          ]
        },
        {
          "id": "csharp-async-threading.review.5",
          "prompt": "`.Result` trong request path có thể gây gì?",
          "answer": "Thread blocking/starvation và tùy context có thể deadlock.",
          "explanation": "Giữ async xuyên suốt call chain.",
          "coreIdeaIds": [
            "cs.async-state-machine"
          ]
        },
        {
          "id": "csharp-async-threading.review.configureawait",
          "prompt": "ConfigureAwait(false) có bắt buộc tạo thread mới để chạy continuation không?",
          "answer": "Không; nó thay policy capture context, không phải yêu cầu tạo thread.",
          "explanation": "Nếu task đã hoàn tất, await có thể tiếp tục đồng bộ; vẫn giữ quy tắc truy cập UI và tránh blocking .Result.",
          "coreIdeaIds": [
            "csharp-async-threading.idea.context"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Bất đồng bộ trong C#: Async/Await và Task-based Asynchronous Pattern (TAP)",
      "sourceIds": [
        "src.official.csharp",
        "enrich.p1.csharp.async",
        "enrich.p1.csharp.cancellation",
        "enrich.p1.csharp.configureawait"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "description": "Tạo DTO bằng record và giải thích giới hạn của init-only, shallow copy và value equality."
        }
      ],
      "coreIdeas": [
        {
          "id": "cs.linq-declarative",
          "title": "LINQ chuyển đổi thao tác vòng lặp mệnh lệnh sang truy vấn khai báo",
          "explanation": "LINQ cung cấp cú pháp thống nhất cho việc lọc, sắp xếp và biến đổi dữ liệu trên Collections, SQL hay XML. Cơ chế deferred execution giúp câu truy vấn chỉ thực thi khi dữ liệu được lặp qua. Trade-off: LINQ biểu đạt query gọn nhưng deferred execution/translation có thể làm thời điểm và nơi chạy khó thấy; kiểm generated SQL/materialization boundary.",
          "sourceIds": [
            "src.official.csharp",
            "enrich.p1.csharp.linq"
          ],
          "outcomeIds": [
            "csharp-basics.outcome.linq"
          ]
        },
        {
          "id": "cs.records-immutability",
          "title": "Record hỗ trợ value equality nhưng không bảo đảm deep immutability",
          "explanation": "Record sinh value equality và cú pháp with để tạo bản sao với thay đổi một số thành viên. Record class là reference type, record struct là value type; không mặc định mọi record là immutable. Thuộc tính init chỉ hạn chế gán sau khởi tạo, còn List hoặc object lồng bên trong có thể thay đổi. with tạo shallow copy nên hai bản sao vẫn có thể chia sẻ list; equality của list thường theo identity, không tự so sánh từng phần tử. Dùng record cho value/DTO khi semantics phù hợp, chọn collection bất biến nếu cần trạng thái bất biến xuyên suốt.",
          "sourceIds": [
            "src.official.csharp",
            "enrich.p1.csharp.records"
          ],
          "outcomeIds": [
            "csharp-basics.outcome.records"
          ]
        },
        {
          "id": "csharp-language-fundamentals.idea.types",
          "title": "Value type, reference type và nullability",
          "explanation": "Gán struct/int thường sao chép giá trị; gán class sao chép reference nên hai biến có thể trỏ cùng object. Đây là semantics của kiểu, không phải quy tắc đơn giản mọi value type ở stack và mọi reference ở heap. Nullable reference types giúp compiler cảnh báo đường có thể null, không tự validate JSON hoặc ngăn null ở runtime. Interface biểu đạt contract và generic giữ thông tin kiểu để tái sử dụng có kiểm tra; boxing value type thành object có thể tạo allocation.",
          "sourceIds": [
            "enrich.p1.csharp.types"
          ],
          "outcomeIds": [
            "csharp-basics.outcome.linq"
          ]
        }
      ],
      "sourceIds": [
        "src.official.csharp",
        "enrich.p1.csharp.linq",
        "enrich.p1.csharp.records",
        "enrich.p1.csharp.types"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.csharp",
          "supports": "LINQ chuyển đổi thao tác vòng lặp mệnh lệnh sang truy vấn khai báo; Record hỗ trợ value equality nhưng không bảo đảm deep immutability",
          "coreIdeaIds": [
            "cs.linq-declarative",
            "cs.records-immutability"
          ]
        },
        {
          "sourceId": "enrich.p1.csharp.linq",
          "supports": "LINQ chuyển đổi thao tác vòng lặp mệnh lệnh sang truy vấn khai báo",
          "coreIdeaIds": [
            "cs.linq-declarative"
          ]
        },
        {
          "sourceId": "enrich.p1.csharp.records",
          "supports": "Record hỗ trợ value equality nhưng không bảo đảm deep immutability",
          "coreIdeaIds": [
            "cs.records-immutability"
          ]
        },
        {
          "sourceId": "enrich.p1.csharp.types",
          "supports": "Value type, reference type và nullability",
          "coreIdeaIds": [
            "csharp-language-fundamentals.idea.types"
          ]
        }
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "EF query project các cột cần thiết trước `ToListAsync`; record DTO mang giá trị trả về. Materialize một lần để tránh enumerate lại query."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "csharp-language-fundamentals.review.1",
          "prompt": "LINQ query deferred bị thực thi khi nào?",
          "answer": "Thường khi enumerate/materialize; ToList/Count có thể thực thi ngay.",
          "explanation": "Enumerate nhiều lần có thể chạy source query nhiều lần.",
          "coreIdeaIds": [
            "cs.linq-declarative"
          ]
        },
        {
          "id": "csharp-language-fundamentals.review.2",
          "prompt": "`IQueryable` khác `IEnumerable` khi query EF ra sao?",
          "answer": "IQueryable giữ expression để provider dịch; IEnumerable chạy operators trên dữ liệu ở process.",
          "explanation": "Materialize quá sớm kéo nhiều dữ liệu về client.",
          "coreIdeaIds": [
            "cs.linq-declarative"
          ]
        },
        {
          "id": "csharp-language-fundamentals.review.3",
          "prompt": "Record chứa mutable list có làm toàn object immutable không?",
          "answer": "Không; list vẫn có thể mutate dù property không gán lại.",
          "explanation": "Value equality/copy không tự deep-freeze references.",
          "coreIdeaIds": [
            "cs.records-immutability"
          ]
        },
        {
          "id": "csharp-language-fundamentals.review.4",
          "prompt": "Vì sao entity identity không luôn nên dùng record value equality?",
          "answer": "Hai entity có cùng fields vẫn có thể là hai identity khác nhau theo domain.",
          "explanation": "Chọn equality semantics theo model.",
          "coreIdeaIds": [
            "cs.records-immutability"
          ]
        },
        {
          "id": "csharp-language-fundamentals.review.5",
          "prompt": "Query LINQ bị lỗi translation thường lộ ở thời điểm nào?",
          "answer": "Khi provider execute/materialize query.",
          "explanation": "Boundary execution cần error handling/measurement.",
          "coreIdeaIds": [
            "cs.linq-declarative"
          ]
        },
        {
          "id": "csharp-language-fundamentals.review.types",
          "prompt": "Gán biến class cho biến khác có tạo object độc lập không?",
          "answer": "Không; hai biến thường giữ reference tới cùng object.",
          "explanation": "Muốn snapshot độc lập cần copy có chủ đích; copy nông vẫn chia sẻ object lồng nhau.",
          "coreIdeaIds": [
            "csharp-language-fundamentals.idea.types"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng ngôn ngữ C#: Kiểu dữ liệu, Hướng đối tượng và LINQ",
      "sourceIds": [
        "src.official.csharp",
        "enrich.p1.csharp.linq",
        "enrich.p1.csharp.records",
        "enrich.p1.csharp.types"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "css-modern-layouts",
    "title": "Bố cục CSS hiện đại: Flexbox, Grid và Box Model",
    "summary": "Thành thạo mô hình hộp, sắp xếp một chiều với Flexbox và bố cục hai chiều đa khung hình với CSS Grid.",
    "content": {
      "scope": "CSS Box Model (border-box, margin collapsing), Flexbox (flex-wrap, flex-grow/shrink/basis, min-width: 0), CSS Grid (fr, auto-fit vs auto-fill, subgrid).",
      "inScope": [
        "Box-sizing: border-box và quy tắc gộp margin dọc (margin collapse)",
        "Flexbox một chiều: flex-wrap, flex-grow/shrink/basis và min-width: 0 chống tràn",
        "CSS Grid hai chiều: đơn vị fr, auto-fit vs auto-fill và subgrid căn hàng lồng nhau",
        "Phân bố khoảng cách bằng gap thay cho margin lặp lại"
      ],
      "outOfScope": [
        "Media queries, fluid clamp() và biến theme CSS (thuộc css-responsive-media).",
        "Container queries, CSS 3D transforms phức tạp và WebGL layout."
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
          "title": "box-sizing: border-box và cơ chế margin collapsing",
          "explanation": "Với `box-sizing: border-box`, `width` bao gồm cả `padding` và `border` (không gồm `margin`), giúp kích thước hộp dễ dự đoán hơn `content-box`. Trong normal block flow, hai vertical margin liền kề giữa các phần tử anh em (hoặc giữa cha và con đầu tiên nếu không có border/padding/BFC ngăn cách) sẽ gộp (collapse) thành giá trị lớn hơn thay vì cộng dồn; ngược lại, các flex item và grid item nằm trong container tạo formatting context riêng nên margin dọc không collapse.",
          "sourceIds": [
            "src.official.css",
            "enrich.p1.css.box-sizing",
            "demo.css.margin-collapse"
          ],
          "outcomeIds": [
            "css-layouts.outcome.flexbox"
          ]
        },
        {
          "id": "css.flex-vs-grid",
          "title": "Grid điều phối hai chiều với fr, auto-fit/auto-fill và subgrid",
          "explanation": "Dùng Flexbox cho luồng một trục (row hoặc column) và dùng CSS Grid khi cần căn thẳng cả hàng lẫn cột đồng thời. Đơn vị `fr` chia phần không gian dư sau khi trừ các track cố định và `gap`; `repeat(auto-fit, ...)` thu gọn các track rỗng để kéo giãn item hiện có, còn `repeat(auto-fill, ...)` giữ nguyên vị trí các track rỗng. Khi các card con bên trong một grid cần thẳng hàng các vùng nội dung với nhau (như nút CTA dưới đáy), `grid-template-rows: subgrid` kế thừa hệ track của grid cha.",
          "sourceIds": [
            "src.official.css",
            "enrich.p1.css.flexbox",
            "enrich.p1.css.grid",
            "demo.webdev.css-grid"
          ],
          "outcomeIds": [
            "css-layouts.outcome.grid"
          ]
        },
        {
          "id": "css-modern-layouts.idea.flexbox-sizing",
          "title": "Kiểm soát co giãn Flexbox: flex-wrap, flex-grow/shrink/basis và min-width: 0",
          "explanation": "`flex: <grow> <shrink> <basis>` quyết định kích thước khởi điểm (`flex-basis`), tốc độ chia phần dư (`flex-grow`) và tỷ lệ co lại (`flex-shrink`): viết `flex: 1` đặt `flex-basis: 0%` để chia đều không gian, khác với `flex: 1 1 auto` tính từ kích thước nội dung. Thêm `flex-wrap: wrap` để item xuống hàng thay vì bị ép quá hẹp, dùng `flex-shrink: 0` để bảo vệ nút/icon khỏi méo, và đặt `min-width: 0` trên item chứa text dài để cho phép co nhỏ dưới intrinsic min-content width (ví dụ khi cắt chữ với `text-overflow: ellipsis`).",
          "sourceIds": [
            "enrich.p1.css.flexbox",
            "demo.webdev.css-flexbox"
          ],
          "outcomeIds": [
            "css-layouts.outcome.flexbox"
          ]
        }
      ],
      "sourceIds": [
        "src.official.css",
        "enrich.p1.css.box-sizing",
        "enrich.p1.css.flexbox",
        "enrich.p1.css.grid",
        "demo.css.margin-collapse",
        "demo.webdev.css-flexbox",
        "demo.webdev.css-grid"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.css",
          "supports": "Nền tảng Box Model, Flexbox và CSS Grid trong chuẩn CSS",
          "coreIdeaIds": [
            "css.box-model",
            "css.flex-vs-grid"
          ]
        },
        {
          "sourceId": "enrich.p1.css.box-sizing",
          "supports": "Sự khác biệt giữa content-box và border-box khi tính kích thước phần tử",
          "coreIdeaIds": [
            "css.box-model"
          ]
        },
        {
          "sourceId": "demo.css.margin-collapse",
          "supports": "Quy tắc gộp margin dọc trong block flow và lý do flex/grid items không gộp margin",
          "coreIdeaIds": [
            "css.box-model"
          ]
        },
        {
          "sourceId": "enrich.p1.css.flexbox",
          "supports": "Khái niệm trục chính/phụ, flex-wrap và tính toán kích thước trong Flexbox",
          "coreIdeaIds": [
            "css.flex-vs-grid",
            "css-modern-layouts.idea.flexbox-sizing"
          ]
        },
        {
          "sourceId": "demo.webdev.css-flexbox",
          "supports": "Thực hành flex-grow/shrink/basis, flex-wrap và chống tràn nội dung bằng min-width: 0",
          "coreIdeaIds": [
            "css-modern-layouts.idea.flexbox-sizing"
          ]
        },
        {
          "sourceId": "enrich.p1.css.grid",
          "supports": "Định nghĩa tracks theo hàng và cột, khoảng cách gap và bố cục hai chiều",
          "coreIdeaIds": [
            "css.flex-vs-grid"
          ]
        },
        {
          "sourceId": "demo.webdev.css-grid",
          "supports": "Đơn vị fr, hàm minmax(), auto-fit vs auto-fill và subgrid cho lưới lồng nhau",
          "coreIdeaIds": [
            "css.flex-vs-grid"
          ]
        }
      ],
      "examples": [
        {
          "title": "Thanh toolbar Flexbox cắt gọn tiêu đề dài và giữ nguyên nút hành động",
          "explanation": "Tiêu đề dùng `flex: 1 1 12rem` và `min-width: 0` để co giãn và hiển thị dấu ba chấm khi hẹp; nút hành động đặt `flex-shrink: 0` để không bị bóp méo.",
          "code": ".toolbar {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  gap: 0.75rem;\n}\n.toolbar-title {\n  flex: 1 1 12rem;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.toolbar-actions { flex-shrink: 0; display: flex; gap: 0.5rem; }",
          "language": "css",
          "expectedResult": "Trên màn hình đủ rộng, tiêu đề tự co với dấu `...` mà không đẩy tràn nút; khi hẹp hơn `12rem`, nhóm nút tự xuống dòng gọn gàng."
        },
        {
          "title": "Lưới thẻ tự chuyển số cột theo chiều rộng",
          "explanation": "Mỗi track giữ kích thước tối thiểu vừa viewport; card có thể lớn dần khi còn không gian.",
          "code": ".cards {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));\n  gap: 1rem;\n}\n.card { min-width: 0; box-sizing: border-box; }",
          "language": "css",
          "expectedResult": "Card xếp thành nhiều cột khi đủ chỗ và về một cột khi viewport hẹp, không tràn ngang."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "css-modern-layouts.review.1",
          "prompt": "Một toolbar theo một trục thường dùng Flexbox vì sao?",
          "answer": "Flexbox phân phối items trên một main axis và căn cross axis.",
          "explanation": "Nội dung quyết định chiều dài item linh hoạt.",
          "coreIdeaIds": [
            "css.flex-vs-grid"
          ]
        },
        {
          "id": "css-modern-layouts.review.2",
          "prompt": "Grid hợp với gallery cần track thẳng hàng ra sao?",
          "answer": "Grid định nghĩa tracks theo cả hàng và cột.",
          "explanation": "Dùng khi quan hệ hai chiều quan trọng hơn flow một trục.",
          "coreIdeaIds": [
            "css.flex-vs-grid"
          ]
        },
        {
          "id": "css-modern-layouts.review.3",
          "prompt": "`border-box` có bao gồm margin trong width không?",
          "answer": "Không; padding/border nằm trong declared width, margin vẫn ở ngoài.",
          "explanation": "Box sizing dễ tính hơn nhưng spacing còn cần quản lý.",
          "options": [
            "Có, cả padding, border và margin đều nằm trong declared width",
            "Không; padding/border nằm trong declared width, margin vẫn ở ngoài.",
            "Chỉ bao gồm margin và border, còn padding cộng thêm ở ngoài",
            "Chỉ áp dụng khi phần tử có `display: grid`"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "css.box-model"
          ]
        },
        {
          "id": "css-modern-layouts.review.4",
          "prompt": "Flex item bị tràn dù có `flex-shrink` thì thử gì?",
          "answer": "Kiểm tra min-width/min-height mặc định theo content; `min-width: 0` có thể cho phép co.",
          "explanation": "Giải pháp phụ thuộc trục layout và overflow mong muốn.",
          "coreIdeaIds": [
            "css-modern-layouts.idea.flexbox-sizing"
          ]
        },
        {
          "id": "css-modern-layouts.review.5",
          "prompt": "Grid auto-fit collapse điều gì so với auto-fill?",
          "answer": "Auto-fit có thể collapse empty tracks để item hiện có giãn; auto-fill giữ track slots.",
          "explanation": "Chọn theo phân phối khoảng trống cuối hàng.",
          "options": [
            "Auto-fit luôn ép mọi card về chiều rộng 100px",
            "Auto-fit có thể collapse empty tracks để item hiện có giãn; auto-fill giữ track slots.",
            "Auto-fill bỏ qua hàm `minmax()` và chia đều `1fr` cố định",
            "Hai từ khóa hoạt động giống hệt nhau trong mọi độ rộng màn hình"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "css.flex-vs-grid"
          ]
        },
        {
          "id": "css-modern-layouts.review.demo.01",
          "prompt": "Một card rộng 300px, padding 24px mỗi bên và border 2px. Vì sao `width: 300px` tạo tổng rộng hơn 300px theo content-box?",
          "answer": "Width chỉ tính content; padding và border được cộng thêm.",
          "explanation": "`box-sizing: border-box` đưa padding/border vào tổng kích thước khai báo.",
          "coreIdeaIds": [
            "css.box-model"
          ]
        },
        {
          "id": "css-modern-layouts.review.demo.02",
          "prompt": "Trong Flexbox, sự khác biệt giữa `flex: 1` (tức `flex-basis: 0%`) và `flex: 1 1 auto` khi chia không gian hàng ngang cho các item có độ dài chữ khác nhau là gì?",
          "answer": "`flex: 1` bỏ qua độ dài nội dung gốc để chia đều toàn bộ không gian cho các item, còn `flex: 1 1 auto` cộng phần dư vào kích thước nội dung riêng của từng item.",
          "explanation": "Chọn `flex-basis: 0%` khi cần các cột bằng nhau bất kể text dài ngắn, và `auto` khi item nhiều chữ hơn nên rộng hơn tương đối.",
          "coreIdeaIds": [
            "css-modern-layouts.idea.flexbox-sizing"
          ]
        },
        {
          "id": "css-modern-layouts.review.demo.03",
          "prompt": "Các card nằm trên cùng một hàng CSS Grid có tiêu đề dài ngắn khác nhau. Kỹ thuật Grid nào giúp phần chân chứa nút CTA của mọi card thẳng hàng với nhau?",
          "answer": "Cho card `grid-row: span N` và dùng `grid-template-rows: subgrid` để hàng con bên trong card bám đúng track của grid cha.",
          "explanation": "`subgrid` giúp các thành phần lồng nhau tham gia trực tiếp vào hệ lưới cha thay vì phải cố định chiều cao nhân tạo cho từng khối.",
          "options": [
            "Đặt `height: 100vh` cho mọi đoạn mô tả trong card",
            "Cho card `grid-row: span N` và dùng `grid-template-rows: subgrid` để hàng con bên trong card bám đúng track của grid cha.",
            "Đổi grid container thành `display: inline-block`",
            "Dùng `margin-top: -20px` thủ công cho nút CTA"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "css.flex-vs-grid"
          ]
        },
        {
          "id": "css-modern-layouts.review.demo.04",
          "prompt": "Trong một thanh toolbar Flexbox, tiêu đề bên trái quá dài làm nút biểu tượng bên phải bị bóp méo chiều ngang. Thuộc tính nào giữ kích thước nút ổn định?",
          "answer": "Đặt `flex-shrink: 0` cho nút biểu tượng kết hợp `min-width: 0` cho khối tiêu đề.",
          "explanation": "`flex-shrink: 0` ngăn item co nhỏ hơn kích thước cơ sở của nó, còn `min-width: 0` cho phép phần tiêu đề chịu co và ngắt dòng/cắt chữ.",
          "coreIdeaIds": [
            "css-modern-layouts.idea.flexbox-sizing"
          ]
        },
        {
          "id": "css-modern-layouts.review.demo.05",
          "prompt": "Trong flex row, `justify-content` và `align-items` tác động lên trục nào?",
          "answer": "`justify-content` theo main axis, `align-items` theo cross axis.",
          "explanation": "Đổi `flex-direction` cũng đổi hướng main axis, nên không phải lúc nào cũng là ngang.",
          "coreIdeaIds": [
            "css-modern-layouts.idea.flexbox-sizing"
          ]
        },
        {
          "id": "css-modern-layouts.review.demo.06",
          "prompt": "Grid `repeat(3, 1fr)` trên màn hình hẹp tạo cột quá nhỏ. Cần chọn gì?",
          "answer": "Dùng track minmax/auto-fit hoặc breakpoint theo kích thước nội dung.",
          "explanation": "Số cột cố định không tự bảo đảm mỗi card có chiều rộng đọc được.",
          "coreIdeaIds": [
            "css.flex-vs-grid"
          ]
        },
        {
          "id": "css-modern-layouts.review.demo.07",
          "prompt": "Một ảnh trong grid kéo cả trang rộng hơn viewport. Constraint nào giúp?",
          "answer": "`min-width: 0` cho grid item và giới hạn nội dung như `max-width: 100%`.",
          "explanation": "Intrinsic size của ảnh hoặc chuỗi dài có thể vượt track nếu không cho phép co.",
          "coreIdeaIds": [
            "css.box-model"
          ]
        },
        {
          "id": "css-modern-layouts.review.demo.08",
          "prompt": "Khi nào `gap` rõ nghĩa hơn việc gắn margin cho mọi card?",
          "answer": "Khi khoảng cách thuộc quan hệ giữa các hàng/cột trong container.",
          "explanation": "Gap không thêm khoảng trống ở mép ngoài của cả nhóm như margin từng phần tử có thể làm.",
          "coreIdeaIds": [
            "css.flex-vs-grid"
          ]
        },
        {
          "id": "css-modern-layouts.review.demo.09",
          "prompt": "Grid cần tự động chia cột sao cho mỗi card rộng tối thiểu 18rem (hoặc 100% nếu màn hình hẹp hơn 18rem) và lấp đầy khoảng trống dư. Biểu thức nào phù hợp?",
          "answer": "`repeat(auto-fit, minmax(min(100%, 18rem), 1fr))`.",
          "explanation": "`min(100%, 18rem)` bảo đảm track không tràn trên màn hình dưới 18rem, còn `auto-fit` và `1fr` cho phép các card giãn đều khi đủ chỗ.",
          "options": [
            "`repeat(3, 18rem)`",
            "`repeat(auto-fit, minmax(min(100%, 18rem), 1fr))`.",
            "`repeat(auto-fill, 18rem)`",
            "`minmax(18rem, auto)`"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "css.flex-vs-grid"
          ]
        },
        {
          "id": "css-modern-layouts.review.demo.10",
          "prompt": "Hai thẻ `<h2>` (`margin-bottom: 24px`) và `<p>` (`margin-top: 16px`) nằm liên tiếp tạo khoảng cách dọc bao nhiêu trong normal block flow, và bao nhiêu nếu đặt trong flex container có `flex-direction: column`?",
          "answer": "24px trong normal block flow (do margin collapsing lấy giá trị lớn hơn) và 40px trong flex container (vì flex item không collapse margin).",
          "explanation": "Margin collapsing chỉ diễn ra trong block formatting context thông thường; Flex và Grid container ngăn chặn collapse margin giữa các item.",
          "coreIdeaIds": [
            "css.box-model"
          ]
        }
      ],
      "practice": [
        {
          "id": "css-modern-layouts.practice.demo",
          "title": "Dàn trang danh sách và thanh công cụ",
          "instructions": "Tạo toolbar dùng Flexbox (`flex-wrap: wrap`, `flex-shrink: 0` cho nút, `min-width: 0` + `text-overflow: ellipsis` cho tiêu đề) và danh sách card dùng Grid (`repeat(auto-fit, minmax(min(100%, 18rem), 1fr))` + `box-sizing: border-box`, kiểm tra `subgrid` nếu thẻ có chân nút). Thử nghiệm trên viewport 320px, 768px và 1280px; ghi số cột, chiều rộng card và phần tử nào cần `min-width: 0`. Kết quả đạt khi không có scroll ngang.",
          "sourceIds": [
            "src.official.css",
            "enrich.p1.css.box-sizing",
            "enrich.p1.css.flexbox",
            "enrich.p1.css.grid",
            "demo.css.margin-collapse",
            "demo.webdev.css-flexbox",
            "demo.webdev.css-grid"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Bố cục CSS hiện đại: Flexbox, Grid và Box Model",
      "sourceIds": [
        "src.official.css",
        "enrich.p1.css.box-sizing",
        "enrich.p1.css.flexbox",
        "enrich.p1.css.grid",
        "demo.css.margin-collapse",
        "demo.webdev.css-flexbox",
        "demo.webdev.css-grid"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-12-04; linked MDN margin collapsing and web.dev Flexbox/Grid guides",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "css-responsive-media",
    "title": "Thiết kế Web thích ứng: Media Queries, CSS Variables và Viewport Units",
    "summary": "Thiết kế bố cục có khả năng thích ứng theo viewport và theme bằng media queries, CSS custom properties và viewport-aware sizing.",
    "content": {
      "scope": "Responsive Web Design, Mobile-first approach, Media queries (min-width, prefers-reduced-motion, prefers-color-scheme), CSS Custom Properties, clamp(rem + vw), Viewport units (vh/svh/dvh/lvh).",
      "inScope": [
        "Chiến lược Mobile-first với min-width queries theo nội dung và kiểm tra 200% zoom",
        "Sử dụng CSS Custom Properties để quản lý design tokens và theme (light/dark)",
        "Typography co giãn linh hoạt bằng clamp(min, rem + vw, max) giữ khả năng zoom",
        "Đơn vị viewport hiện đại (svh, dvh, lvh), prefers-reduced-motion và hình ảnh thích ứng"
      ],
      "outOfScope": [
        "Thiết kế theme cho thiết bị gập chuyên biệt dual-screen."
      ],
      "outcomes": [
        {
          "id": "css-responsive.outcome.mobile-first",
          "description": "Viết CSS mobile-first và chọn breakpoint theo nội dung; kiểm tra responsive, zoom và overflow thực tế."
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
          "explanation": "Viết base style cho viewport hẹp rồi mở rộng bằng `@media (min-width: ...)` tại điểm nội dung thực sự cần thêm không gian; breakpoint không gắn cứng với tên mẫu thiết bị. Base style không tự làm trang tải nhanh hơn nếu font, ảnh hoặc JavaScript chưa tối ưu. Luôn kiểm tra cả các độ rộng trung gian giữa hai breakpoint và phóng to 200% zoom để bảo đảm text reflow không tràn ngang.",
          "sourceIds": [
            "src.official.css",
            "demo.css.media-queries",
            "demo.webdev.responsive"
          ],
          "outcomeIds": [
            "css-responsive.outcome.mobile-first"
          ]
        },
        {
          "id": "css.variables-theming",
          "title": "CSS custom properties hỗ trợ token theme tại runtime",
          "explanation": "CSS custom property (`--surface`, `--text-primary`) kế thừa theo cây DOM và đổi giá trị tại runtime theo selector như `[data-theme=\"dark\"]` hoặc `@media (prefers-color-scheme: dark)` mà không cần biên dịch lại CSS. Đặt fallback rõ trong `var(--token, #111827)`, tách semantic tokens khỏi giá trị màu thô, và kiểm tra độ tương phản cùng trạng thái focus/error/disabled ở mọi theme.",
          "sourceIds": [
            "src.official.css",
            "demo.css.custom-properties"
          ],
          "outcomeIds": [
            "css-responsive.outcome.variables"
          ]
        },
        {
          "id": "css-responsive-media.idea.fluid",
          "title": "Media query, ảnh co giãn và kích thước linh hoạt theo nội dung",
          "explanation": "Đặt `max-width: 100%; height: auto;` để ảnh không kéo vỡ container trên màn hình 320px, kết hợp `min-width: 0` trên grid/flex items và `width: 100%` thay cho `100vw` khi phần tử chỉ cần lấp đầy container cha (vì `100vw` có thể cộng cả thanh cuộn dọc gây scroll ngang). Bảng dữ liệu rộng cần giải pháp phù hợp tác vụ như cuộn ngang cục bộ có nhãn hoặc chuyển bố cục thẻ.",
          "sourceIds": [
            "enrich.p1.css.clamp",
            "demo.webdev.responsive",
            "demo.css.media-queries"
          ],
          "outcomeIds": [
            "css-responsive.outcome.mobile-first"
          ]
        },
        {
          "id": "css-responsive-media.idea.viewport-motion",
          "title": "Viewport units (svh/dvh/lvh), prefers-reduced-motion và clamp(rem + vw)",
          "explanation": "Trên trình duyệt di động, `100vh` thường tính theo large viewport (khi thanh địa chỉ ẩn) nên phần đáy hero dễ bị thanh địa chỉ che khuất lúc mới mở trang; `svh` bám small viewport ổn định khi thanh công cụ hiển thị, `lvh` bám large viewport, còn `dvh` thay đổi động theo trạng thái thanh công cụ (dễ gây giật layout khi scroll nếu lạm dụng). Với font fluid, kết hợp `rem` và `vw` như `clamp(1.75rem, 1.25rem + 2vw, 3rem)` để tôn trọng browser zoom 200% thay vì chỉ dùng `4vw`. Luôn tôn trọng `@media (prefers-reduced-motion: reduce)` bằng cách đưa `scroll-behavior: auto` và tắt animation dài.",
          "sourceIds": [
            "demo.webdev.viewport-units",
            "demo.css.media-queries",
            "enrich.p1.css.clamp"
          ],
          "outcomeIds": [
            "css-responsive.outcome.mobile-first"
          ]
        }
      ],
      "sourceIds": [
        "src.official.css",
        "enrich.p1.css.clamp",
        "demo.css.media-queries",
        "demo.css.custom-properties",
        "demo.webdev.viewport-units",
        "demo.webdev.responsive"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.css",
          "supports": "Nền tảng CSS layout, media queries và custom properties",
          "coreIdeaIds": [
            "css.mobile-first",
            "css.variables-theming"
          ]
        },
        {
          "sourceId": "demo.css.media-queries",
          "supports": "Cú pháp media queries theo width, prefers-reduced-motion và prefers-color-scheme",
          "coreIdeaIds": [
            "css.mobile-first",
            "css-responsive-media.idea.fluid",
            "css-responsive-media.idea.viewport-motion"
          ]
        },
        {
          "sourceId": "demo.css.custom-properties",
          "supports": "Khai báo, kế thừa theo cascade và ghi đè CSS Custom Properties theo theme",
          "coreIdeaIds": [
            "css.variables-theming"
          ]
        },
        {
          "sourceId": "demo.webdev.viewport-units",
          "supports": "Phân biệt vh truyền thống với svh, lvh và dvh trên trình duyệt di động",
          "coreIdeaIds": [
            "css-responsive-media.idea.viewport-motion"
          ]
        },
        {
          "sourceId": "demo.webdev.responsive",
          "supports": "Thiết kế responsive theo nội dung, ảnh linh hoạt và kiểm tra khả năng truy cập",
          "coreIdeaIds": [
            "css.mobile-first",
            "css-responsive-media.idea.fluid"
          ]
        },
        {
          "sourceId": "enrich.p1.css.clamp",
          "supports": "Hàm clamp() kết hợp rem và vw cho typography fluid an toàn khi zoom",
          "coreIdeaIds": [
            "css-responsive-media.idea.fluid",
            "css-responsive-media.idea.viewport-motion"
          ]
        }
      ],
      "examples": [
        {
          "title": "Đổi theme light/dark bằng CSS Custom Properties và semantic tokens",
          "explanation": "Định nghĩa token ngữ nghĩa ở `:root` cho giao diện sáng và ghi đè theo `[data-theme=\"dark\"]`; mọi thành phần đọc qua `var(...)` với màu fallback để đổi theme tại runtime.",
          "code": ":root {\n  --bg-surface: #ffffff;\n  --text-primary: #0f172a;\n  --focus-ring: #0284c7;\n}\n[data-theme=\"dark\"] {\n  --bg-surface: #0f172a;\n  --text-primary: #f8fafc;\n  --focus-ring: #38bdf8;\n}\n.card {\n  background: var(--bg-surface, #ffffff);\n  color: var(--text-primary, #0f172a);\n}\n.card:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 2px; }",
          "language": "css",
          "expectedResult": "Khi gắn `data-theme=\"dark\"` lên thẻ gốc, bề mặt, màu chữ và viền focus đổi đồng bộ mà không cần tải lại stylesheet; độ tương phản và focus ring vẫn rõ."
        },
        {
          "title": "Type scale fluid bằng clamp(rem + vw) và tôn trọng prefers-reduced-motion",
          "explanation": "Kết hợp `rem` và `vw` trong `clamp()` để chữ vẫn phóng to được khi người dùng zoom 200%, đồng thời tắt `scroll-behavior: smooth` khi hệ điều hành bật giảm chuyển động.",
          "code": ":root { --page-gutter: clamp(1rem, 0.5rem + 2vw, 3rem); }\nhtml { scroll-behavior: smooth; }\n.page { width: 100%; min-width: 0; padding-inline: var(--page-gutter); }\nh1 { font-size: clamp(1.75rem, 1.25rem + 2vw, 3rem); }\n@media (prefers-reduced-motion: reduce) {\n  html { scroll-behavior: auto; }\n}",
          "language": "css",
          "expectedResult": "Heading co giãn trong khoảng 1.75rem–3rem và vẫn tăng kích thước khi zoom trình duyệt; người dùng bật reduced-motion cuộn trang tức thì không bị hiệu ứng trượt dài."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "css-responsive-media.review.1",
          "prompt": "Mobile-first breakpoint thường mở rộng bằng `min-width` vì sao?",
          "answer": "Base layout phục vụ viewport hẹp rồi thêm khả năng khi đủ không gian.",
          "explanation": "Breakpoint theo nội dung, không theo device label.",
          "coreIdeaIds": [
            "css.mobile-first"
          ]
        },
        {
          "id": "css-responsive-media.review.2",
          "prompt": "`100vh` có thể sai trên mobile khi nào?",
          "answer": "Browser chrome động làm vùng hiển thị thay đổi theo scroll.",
          "explanation": "Kiểm tra `svh`/`dvh` và fallback trên browser target.",
          "options": [
            "Khi màn hình có độ phân giải lớn hơn 1920px",
            "Browser chrome động làm vùng hiển thị thay đổi theo scroll.",
            "Chỉ khi trang web không khai báo thẻ `<footer>`",
            "Khi dùng kèm `box-sizing: border-box`"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "css-responsive-media.idea.viewport-motion"
          ]
        },
        {
          "id": "css-responsive-media.review.3",
          "prompt": "CSS custom property đổi theme lúc nào?",
          "answer": "Runtime theo cascade/inheritance và selector.",
          "explanation": "Khác với biến Sass được resolve cố định lúc compile.",
          "options": [
            "Lúc đóng gói bundle trên máy build",
            "Runtime theo cascade/inheritance và selector.",
            "Chỉ một lần duy nhất trước khi tải HTML",
            "Chỉ khi trình duyệt xóa toàn bộ cache CSS"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "css.variables-theming"
          ]
        },
        {
          "id": "css-responsive-media.review.4",
          "prompt": "Theme dark cần kiểm ngoài background/text gì?",
          "answer": "Contrast, focus/error/disabled states, form controls và assets.",
          "explanation": "Token semantic giúp đổi toàn hệ thống nhất quán.",
          "coreIdeaIds": [
            "css.variables-theming"
          ]
        },
        {
          "id": "css-responsive-media.review.5",
          "prompt": "Breakpoint nên chọn dựa trên điều gì?",
          "answer": "Điểm mà content/layout không còn hoạt động tốt.",
          "explanation": "Test intermediate widths và zoom/text scaling.",
          "coreIdeaIds": [
            "css.mobile-first"
          ]
        },
        {
          "id": "css-responsive-media.review.demo.01",
          "prompt": "Vì sao kiểm tra responsive chỉ ở 375px và 1280px vẫn có thể bỏ sót lỗi khi người dùng mở trang ở 700px hoặc phóng to trình duyệt 200%?",
          "answer": "Vì bố cục có thể gãy ở độ rộng trung gian giữa hai breakpoint hoặc khi chữ phóng to 200% gây tràn khối cố định.",
          "explanation": "Mobile-first cần test liên tục theo chiều rộng trung gian và kiểm tra reflow ở mức zoom 200% theo tiêu chuẩn truy cập.",
          "coreIdeaIds": [
            "css.mobile-first"
          ]
        },
        {
          "id": "css-responsive-media.review.demo.02",
          "prompt": "`font-size: clamp(1rem, 0.75rem + 1vw, 1.5rem)` đạt điều gì?",
          "answer": "Giá trị co giãn theo viewport nhưng bị chặn trong khoảng 1–1.5rem và vẫn tôn trọng browser zoom.",
          "explanation": "Clamp kết hợp `rem` và `vw` cho phép fluid sizing có giới hạn mà không khóa cứng khả năng phóng to chữ của người dùng.",
          "coreIdeaIds": [
            "css-responsive-media.idea.viewport-motion"
          ]
        },
        {
          "id": "css-responsive-media.review.demo.03",
          "prompt": "Vì sao đặt `font-size: clamp(1rem, 4vw, 2rem)` chỉ với `vw` thuần ở giá trị ưu tiên có thể làm hỏng khả năng phóng to 200% của trình duyệt?",
          "answer": "Vì `vw` chỉ phụ thuộc độ rộng viewport chứ không tăng theo mức zoom chữ mặc định; cần cộng thêm thành phần `rem` như `1rem + 2vw`.",
          "explanation": "Khi người dùng tăng cỡ chữ gốc hoặc zoom trên màn hình cố định, thành phần `rem` bảo đảm kích thước tính toán vẫn tăng tỷ lệ thuận.",
          "options": [
            "Vì trình duyệt không hỗ trợ đơn vị `vw` trong hàm `clamp()`",
            "Vì `vw` chỉ phụ thuộc độ rộng viewport chứ không tăng theo mức zoom chữ mặc định; cần cộng thêm thành phần `rem` như `1rem + 2vw`.",
            "Vì `vw` tự động ép chữ thành in đậm trên mobile",
            "Vì `clamp()` chỉ chấp nhận giá trị phần trăm `%`"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "css-responsive-media.idea.viewport-motion"
          ]
        },
        {
          "id": "css-responsive-media.review.demo.04",
          "prompt": "Trang vừa hỗ trợ `@media (prefers-color-scheme: dark)` vừa có nút gạt `[data-theme=\"light\"]` cho người dùng chọn tay. Làm sao giữ nút chọn tay thắng được preference hệ thống?",
          "answer": "Đặt token mặc định ở `:root`, áp dụng dark trong `@media (prefers-color-scheme: dark)` khi chưa có chọn tay (hoặc dùng `[data-theme]` có specificity cao hơn đặt sau).",
          "explanation": "Tách rõ mặc định hệ thống với lựa chọn tường minh của người dùng và cung cấp fallback trong `var(--surface, #fff)` tránh hiển thị sai khi thiếu token.",
          "coreIdeaIds": [
            "css.variables-theming"
          ]
        },
        {
          "id": "css-responsive-media.review.demo.05",
          "prompt": "Một bảng cố định 900px gây scroll ngang ở 375px. Cách phản hồi layout nào tốt hơn?",
          "answer": "Chọn cách hiển thị phù hợp với nội dung: reflow, scroll container có nhãn hoặc cột thay thế.",
          "explanation": "Ép mọi nội dung co có thể làm mất quan hệ dữ liệu; cần quyết định theo tác vụ.",
          "coreIdeaIds": [
            "css-responsive-media.idea.fluid"
          ]
        },
        {
          "id": "css-responsive-media.review.demo.06",
          "prompt": "Khi nào `100vw` có thể tạo overflow dù body đã rộng tối đa?",
          "answer": "Viewport unit có thể tính cả vùng scrollbar hoặc không khớp containing block.",
          "explanation": "Đo đúng container hoặc dùng `width: 100%` khi phần tử chỉ cần lấp cha.",
          "coreIdeaIds": [
            "css-responsive-media.idea.fluid"
          ]
        },
        {
          "id": "css-responsive-media.review.demo.07",
          "prompt": "So với `svh`, dùng `height: 100dvh` cho toàn bộ hero khi người dùng cuộn trên điện thoại có đánh đổi gì?",
          "answer": "`dvh` tự đổi chiều cao ngay khi thanh địa chỉ thu gọn/mở rộng nên có thể gây giật layout và repaint; `svh` giữ chiều cao nhỏ ổn định hơn.",
          "explanation": "Dùng `svh` khi muốn hero vừa khít màn hình lúc mới mở mà không nhảy kích thước khi cuộn; dùng `dvh` có chọn lọc cho thanh công cụ hoặc modal toàn màn hình.",
          "options": [
            "`dvh` không hoạt động trên bất kỳ trình duyệt di động nào",
            "`dvh` tự đổi chiều cao ngay khi thanh địa chỉ thu gọn/mở rộng nên có thể gây giật layout và repaint; `svh` giữ chiều cao nhỏ ổn định hơn.",
            "`svh` luôn lớn hơn `lvh` khi thanh địa chỉ thu gọn",
            "`dvh` luôn khóa cứng trang không cho người dùng cuộn"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "css-responsive-media.idea.viewport-motion"
          ]
        },
        {
          "id": "css-responsive-media.review.demo.08",
          "prompt": "Custom property `--space: 1rem` đổi trong media query nhưng component con không thay đổi như dự tính. Nên kiểm tra gì?",
          "answer": "Cascade, inheritance và element scope nơi property được khai báo.",
          "explanation": "Custom property không tự toàn cục; giá trị chỉ áp dụng từ node khai báo xuống descendants.",
          "coreIdeaIds": [
            "css.variables-theming"
          ]
        },
        {
          "id": "css-responsive-media.review.demo.09",
          "prompt": "Motion animation làm người dùng chọn reduced motion vẫn thấy chuyển động dài. Media feature nào liên quan?",
          "answer": "`prefers-reduced-motion`.",
          "explanation": "Preference system-level cần được tôn trọng; có thể giảm hoặc bỏ chuyển động không thiết yếu.",
          "coreIdeaIds": [
            "css-responsive-media.idea.viewport-motion"
          ]
        },
        {
          "id": "css-responsive-media.review.demo.10",
          "prompt": "Ảnh hero cố định chiều rộng làm vỡ card trên 320px. Cặp quy tắc nào giúp?",
          "answer": "`max-width: 100%` và `height: auto` nếu cần giữ tỷ lệ.",
          "explanation": "Kích thước nội dung phải co theo container mà không làm méo ảnh.",
          "coreIdeaIds": [
            "css-responsive-media.idea.fluid"
          ]
        }
      ],
      "practice": [
        {
          "id": "css-responsive-media.practice.demo",
          "title": "Kiểm tra responsive, 200% zoom và theme tokens trên ba viewport",
          "instructions": "Chọn một trang có form, hero (`100svh` hoặc `100dvh`) và card. Định nghĩa bộ CSS Custom Properties semantic (`--bg-surface`, `--text-primary`, `--focus-ring`) cho hai theme light/dark và thêm `clamp(rem + vw)` cho tiêu đề cùng `@media (prefers-reduced-motion: reduce)`. Kiểm tra trên 320px, 768px, 1280px VÀ ở mức **200% browser zoom**: ghi lại điểm reflow, độ tương phản theme tối, focus ring và bảo đảm không có scroll ngang; không dùng user-agent sniffing.",
          "sourceIds": [
            "src.official.css",
            "enrich.p1.css.clamp",
            "demo.css.media-queries",
            "demo.css.custom-properties",
            "demo.webdev.viewport-units",
            "demo.webdev.responsive"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Thiết kế Web thích ứng: Media Queries, CSS Variables và Viewport Units",
      "sourceIds": [
        "src.official.css",
        "enrich.p1.css.clamp",
        "demo.css.media-queries",
        "demo.css.custom-properties",
        "demo.webdev.viewport-units",
        "demo.webdev.responsive"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-12-04; linked MDN media queries/custom properties and web.dev viewport units/responsive guides",
      "editorId": "nexedu.knowledge-enrichment"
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
          "description": "Áp dụng STRIDE để nhận diện threat tại trust boundary và đề xuất các lớp kiểm soát phù hợp; kiểm tra từng biện pháp theo threat model."
        },
        {
          "id": "sec-core.outcome.zero-trust",
          "description": "Thiết kế hệ thống theo triết lý Zero Trust: luôn xác thực, không bao giờ tin tưởng ngầm kể cả mạng nội bộ."
        },
        {
          "id": "sec-core.outcome.cia",
          "description": "Giải thích ba mục tiêu bảo mật CIA và nêu một trade-off khi lựa chọn kiểm soát."
        },
        {
          "id": "sec-core.outcome.attack-surface",
          "description": "Lập bản đồ entry/exit path và interface ứng dụng, xem lại khi hệ thống đổi, rồi loại bỏ bề mặt không cần thiết."
        },
        {
          "id": "sec-core.outcome.defense-in-depth",
          "description": "Giải thích defense-in-depth và nhận diện một lỗi chung có thể làm nhiều lớp kiểm soát cùng mất tác dụng."
        }
      ],
      "coreIdeas": [
        {
          "id": "sec.defense-in-depth",
          "title": "Defense in depth phối hợp lớp kiểm soát độc lập",
          "explanation": "Defense in depth phối hợp các lớp ngăn chặn, phát hiện và giới hạn thiệt hại: hardening host, authentication, object authorization, phân đoạn mạng, mã hóa và backup. Các lớp không nên cùng phụ thuộc một credential hoặc một cấu hình sai duy nhất. Mã hóa at rest không ngăn attacker dùng ứng dụng đã chiếm quyền để đọc plaintext. Kiểm tra đường bypass và khả năng phục hồi; số lượng lớp hoặc công cụ không tự chứng minh mức bảo vệ.",
          "sourceIds": [
            "src.official.nist-defense-in-depth"
          ],
          "outcomeIds": [
            "sec-core.outcome.defense-in-depth"
          ]
        },
        {
          "id": "sec.stride-framework",
          "title": "STRIDE cung cấp sáu nhóm câu hỏi tìm threat",
          "explanation": "STRIDE gợi ý sáu nhóm threat: Spoofing (giả mạo), Tampering (sửa đổi), Repudiation (chối bỏ), Information Disclosure (lộ dữ liệu), Denial of Service (cạn tài nguyên) và Elevation of Privilege (leo quyền). Vẽ actor, data flow, asset và trust boundary rồi hỏi threat ở từng chỗ; ví dụ webhook cần xác thực sender, chống sửa payload và duplicate/replay. Framework giúp không bỏ sót góc nhìn, không thay đánh giá likelihood/impact và kiểm chứng control.",
          "sourceIds": [
            "enrich.p1.security.stride"
          ],
          "outcomeIds": [
            "sec-core.outcome.stride"
          ]
        },
        {
          "id": "cybersecurity-core.idea.cia-zero-trust",
          "title": "CIA, Attack Surface và Zero Trust định hướng quyết định",
          "explanation": "CIA tách ba mục tiêu: confidentiality hạn chế disclosure trái phép, integrity bảo vệ khỏi thay đổi trái phép, availability bảo đảm truy cập đúng lúc; kiểm tra chặt có thể tăng latency. Attack-surface analysis lập bản đồ entry/exit path, data flow, vai trò và bảo vệ ở giao diện ứng dụng; xem lại khi hệ thống đổi và loại bỏ tính năng/interface không cần. Phạm vi OWASP tập trung vào tấn công ứng dụng từ bên ngoài, ít xét insider. Zero Trust không tin cậy chỉ vì request ở LAN: đánh giá identity, device và resource trước khi cấp quyền tối thiểu. Điều này không có nghĩa xác thực lại mỗi packet hoặc mua một sản phẩm.",
          "sourceIds": [
            "src.official.nist-security-glossary",
            "src.official.owasp-attack-surface",
            "enrich.p1.security.zerotrust"
          ],
          "outcomeIds": [
            "sec-core.outcome.cia",
            "sec-core.outcome.attack-surface",
            "sec-core.outcome.zero-trust"
          ]
        }
      ],
      "sourceIds": [
        "enrich.p1.security.stride",
        "enrich.p1.security.zerotrust",
        "src.official.nist-defense-in-depth",
        "src.official.nist-security-glossary",
        "src.official.owasp-attack-surface"
      ],
      "learningReferences": [
        {
          "sourceId": "enrich.p1.security.stride",
          "supports": "STRIDE cung cấp sáu nhóm câu hỏi tìm threat",
          "coreIdeaIds": [
            "sec.stride-framework"
          ]
        },
        {
          "sourceId": "enrich.p1.security.zerotrust",
          "supports": "Zero Trust does not infer trust from network location; policy evaluates identity, device and resource before access.",
          "coreIdeaIds": [
            "cybersecurity-core.idea.cia-zero-trust"
          ]
        },
        {
          "sourceId": "src.official.nist-defense-in-depth",
          "supports": "NIST định nghĩa defense-in-depth là các rào cản đa dạng qua nhiều lớp; định nghĩa không chỉ định sản phẩm hay bảo đảm hiệu quả của một cấu hình cụ thể.",
          "coreIdeaIds": [
            "sec.defense-in-depth"
          ]
        },
        {
          "sourceId": "src.official.nist-security-glossary",
          "supports": "NIST glossary defines confidentiality, integrity and availability properties; supports a high-level CIA summary, not implementation guidance.",
          "coreIdeaIds": [
            "cybersecurity-core.idea.cia-zero-trust"
          ]
        },
        {
          "sourceId": "src.official.owasp-attack-surface",
          "supports": "OWASP guidance maps application entry/exit paths, roles, data and protections, reviews changes, and removes unused interfaces; it focuses on external application attacks.",
          "coreIdeaIds": [
            "cybersecurity-core.idea.cia-zero-trust"
          ]
        }
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "Vẽ browser → API → database data flow. Tại API trust boundary, dùng STRIDE tìm spoofing/IDOR, tampering/input, disclosure và DoS; gán mitigation cùng owner."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "cybersecurity-core.review.1",
          "prompt": "STRIDE giúp analyst làm gì với một data flow?",
          "answer": "Đặt câu hỏi theo sáu nhóm threat tại component và trust boundary.",
          "explanation": "Nó không tự xếp risk hay chứng minh threat model đầy đủ.",
          "coreIdeaIds": [
            "sec.stride-framework"
          ]
        },
        {
          "id": "cybersecurity-core.review.2",
          "prompt": "Authentication và authorization thuộc lớp nào trong threat analysis?",
          "answer": "Chúng xử lý identity/access; threat model còn xét tampering, disclosure, DoS và các threat khác.",
          "explanation": "Không đồng nhất identity proof với permission.",
          "coreIdeaIds": [
            "sec.stride-framework"
          ]
        },
        {
          "id": "cybersecurity-core.review.3",
          "prompt": "Nhiều control có tạo defense in depth nếu tất cả dùng cùng một credential?",
          "answer": "Không chắc; lỗi credential chung có thể bypass nhiều lớp cùng lúc.",
          "explanation": "Control cần failure independence và test.",
          "coreIdeaIds": [
            "sec.defense-in-depth"
          ]
        },
        {
          "id": "cybersecurity-core.review.4",
          "prompt": "CIA availability khác confidentiality ra sao?",
          "answer": "Availability là khả năng truy cập đúng lúc; confidentiality ngăn disclosure trái phép.",
          "explanation": "Một DoS có thể hỏng availability mà không lộ dữ liệu.",
          "coreIdeaIds": [
            "cybersecurity-core.idea.cia-zero-trust"
          ]
        },
        {
          "id": "cybersecurity-core.review.5",
          "prompt": "Threat model cũ cần cập nhật khi nào?",
          "answer": "Khi asset, trust boundary, data flow hoặc capability thay đổi đáng kể.",
          "explanation": "Gắn threat với owner/mitigation có thể kiểm thử.",
          "coreIdeaIds": [
            "sec.stride-framework"
          ]
        },
        {
          "id": "cybersecurity-core.review.cia",
          "prompt": "Backup tốt chủ yếu hỗ trợ mục tiêu nào trong CIA?",
          "answer": "Availability và phục hồi integrity sau lỗi; nó không tự giữ confidentiality.",
          "explanation": "Backup vẫn cần encryption, quyền và bài thử restore; bản sao công khai có thể tạo data leak.",
          "coreIdeaIds": [
            "cybersecurity-core.idea.cia-zero-trust"
          ]
        },
        {
          "id": "cybersecurity-core.review.enrichment.cia",
          "prompt": "Tam giác CIA gồm những mục tiêu nào, và vì sao một biện pháp có thể tạo trade-off?",
          "answer": "Confidentiality hạn chế disclosure trái phép, integrity bảo vệ khỏi sửa đổi trái phép, availability hướng tới truy cập đúng lúc. Kiểm tra chặt có thể tăng latency.",
          "explanation": "Phân biệt ba mục tiêu rồi xét tác động của kiểm soát lên dịch vụ.",
          "coreIdeaIds": [
            "cybersecurity-core.idea.cia-zero-trust"
          ]
        },
        {
          "id": "cybersecurity-core.review.attack-surface",
          "prompt": "Khi rà soát attack surface của một ứng dụng, cần lập bản đồ gì và xem lại khi nào?",
          "answer": "Lập bản đồ các entry/exit path, data flow, vai trò, interface và bảo vệ; xem lại sau thay đổi và loại bỏ phần không cần.",
          "explanation": "Phạm vi nguồn OWASP tập trung vào tấn công ứng dụng từ bên ngoài.",
          "coreIdeaIds": [
            "cybersecurity-core.idea.cia-zero-trust"
          ]
        },
        {
          "id": "cybersecurity-core.review.defense-in-depth",
          "prompt": "Defense-in-depth là gì, và cần kiểm tra điều gì để các lớp không cùng thất bại?",
          "answer": "Đó là các rào cản đa dạng qua nhiều lớp; kiểm tra liệu nhiều lớp có cùng phụ thuộc một credential hoặc cấu hình sai hay không.",
          "explanation": "NIST glossary hỗ trợ định nghĩa theo lớp; ví dụ kiểm tra phụ thuộc chung là phần áp dụng do NexEdu biên soạn.",
          "coreIdeaIds": [
            "sec.defense-in-depth"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nguyên lý An toàn Thông tin: Tam giác CIA, Mô hình Đe dọa và Phòng thủ Chiều sâu",
      "sourceIds": [
        "src.official.nist-cybersecurity",
        "enrich.p1.security.stride",
        "enrich.p1.security.zerotrust",
        "src.official.nist-defense-in-depth",
        "src.official.nist-security-glossary",
        "src.official.owasp-attack-surface"
      ],
      "accessedAt": "2026-11-24",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment; NIST and OWASP references were independently reviewed on 2026-11-24 with source-specific scopes.",
      "editorId": "nexedu.knowledge-enrichment"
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
          "explanation": "Pipeline chuyển dữ liệu từ nguồn qua ingestion, transform tới dataset consumer dùng được. ETL biến đổi trước khi nạp nơi đích; ELT nạp rồi biến đổi bằng compute của nơi đích, hữu ích khi muốn giữ raw cho tái xử lý. Contract ghi schema, đơn vị, key, timezone, owner và freshness, không chỉ kiểu cột. Chọn nơi lưu theo cách dùng: object storage phù hợp raw/file lớn, warehouse thuận query phân tích, database ứng dụng phục vụ transaction. Không dùng một store cho mọi access pattern. Giữ ranh giới source-of-truth và lineage khi copy dữ liệu; quyền/retention phải đi theo dữ liệu qua từng tầng.",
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
          "explanation": "Batch gom một tập hữu hạn theo lịch/cửa sổ rồi xử lý, dễ replay và tiết kiệm khi báo cáo chỉ cần mỗi ngày. Stream xử lý nguồn liên tục để giảm độ trễ, đổi lại cần state, checkpoint, event time và late/out-of-order handling. Processing time là lúc hệ thống xử lý; event time là lúc sự kiện phát sinh, nên tổng hợp theo ngày nghiệp vụ phải có policy cho event đến trễ. Không mặc định mọi sự kiện đến đúng thứ tự. Chọn theo freshness thật sự cần, chi phí và năng lực recovery; micro-batch là lựa chọn trung gian, không cần ép mọi pipeline thành streaming.",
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
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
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
      ],
      "examples": [
        {
          "title": "Báo cáo doanh thu theo ngày",
          "explanation": "Nạp orders theo cửa sổ ngày ở timezone nghiệp vụ, giữ raw và transform version. Loại duplicate theo order_id, quarantine amount/currency không hợp lệ, rồi publish partition thay thế nguyên tử khi completeness/freshness đạt policy. Replay ngày cũ phải tạo cùng output với cùng input/version, không append thêm doanh thu."
        }
      ],
      "reviewQuestions": [
        {
          "id": "data-engineering-fundamentals.review.1",
          "prompt": "Contract `amount` cần thêm metadata gì để consumer hiểu?",
          "answer": "Đơn vị/currency, semantic definition, nullability, range và key/freshness phù hợp.",
          "explanation": "Tên cột không định nghĩa business meaning.",
          "coreIdeaIds": [
            "de.flow"
          ]
        },
        {
          "id": "data-engineering-fundamentals.review.2",
          "prompt": "Vì sao chọn stream thay batch có thể tăng rủi ro vận hành?",
          "answer": "Ordering/late events/state/replay liên tục làm complexity cao hơn.",
          "explanation": "Chọn theo freshness SLA thực sự cần.",
          "coreIdeaIds": [
            "de.batchstream"
          ]
        },
        {
          "id": "data-engineering-fundamentals.review.3",
          "prompt": "Freshness check pass chứng minh uniqueness không?",
          "answer": "Không; đó là invariant khác và cần check riêng.",
          "explanation": "Mỗi quality rule chỉ chứng minh predicate nó thực hiện.",
          "coreIdeaIds": [
            "de.quality"
          ]
        },
        {
          "id": "data-engineering-fundamentals.review.4",
          "prompt": "Backfill cùng input nhưng đổi transform version có thể cho gì?",
          "answer": "Output khác; cần provenance version và quy tắc thay thế/correction.",
          "explanation": "Replay identity phải gồm logic/range thích hợp.",
          "coreIdeaIds": [
            "de.replay"
          ]
        },
        {
          "id": "data-engineering-fundamentals.review.5",
          "prompt": "Orchestrator báo task success có đủ để công bố dataset?",
          "answer": "Không; output cần validation/freshness/lineage theo contract.",
          "explanation": "Process exit code không chứng minh nội dung đúng.",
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
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "title": "Table protocol quản lý snapshot/transaction trên data files",
          "explanation": "Lakehouse bổ sung table metadata/protocol trên data files ở object storage để engine đọc snapshot nhất quán và commit thay đổi có kiểm soát. Delta dùng transaction log; Iceberg quản lý metadata/snapshot và data files qua catalog/commit phù hợp. Chỉ cùng đọc Parquet không đảm bảo ACID: mọi writer phải tuân protocol và engine/version tương thích. Concurrent write có thể conflict và cần retry hợp lệ. Table format khác query engine; chọn catalog, quyền và compaction theo workload, không giả định chi phí luôn thấp hơn warehouse.",
          "sourceIds": [
            "src.official.spark",
            "enrich.p1.lakehouse.delta",
            "enrich.p1.lakehouse.iceberg"
          ],
          "outcomeIds": [
            "data-lakehouse-architecture.out.1"
          ]
        },
        {
          "id": "data-lakehouse-architecture.idea.medallion",
          "title": "Medallion là pattern phân tầng dữ liệu theo mục đích xử lý",
          "explanation": "Medallion phân tầng Bronze lưu dữ liệu nguồn, Silver làm sạch/chuẩn hóa và Gold phục vụ chỉ số/use case. Tên tầng không tạo quality gate: mỗi bước cần contract schema, owner, freshness, lineage và kiểm tra chất lượng. Giữ raw giúp replay nhưng cần retention và quyền. Tránh tạo ba bản sao chỉ vì tên pattern; có thể dùng ít tầng khi dữ liệu nhỏ hoặc chi phí/latency không phù hợp.",
          "sourceIds": [
            "src.official.spark",
            "enrich.p1.lakehouse.medallion"
          ],
          "outcomeIds": [
            "data-lakehouse-architecture.out.2"
          ]
        },
        {
          "id": "data-lakehouse-architecture.idea.evolution",
          "title": "Schema evolution và time travel cần policy retention",
          "explanation": "Schema enforcement từ chối write không khớp contract; evolution cho phép thay đổi có chủ đích với engine/protocol hỗ trợ. Iceberg dùng field IDs để theo dõi identity qua rename, còn Delta cần cấu hình/tính năng tương ứng; không mặc định mọi thay đổi kiểu đều an toàn. Time travel đọc snapshot theo version/time, hữu ích debug và tái lập kết quả. Snapshot metadata còn nhưng file đã vacuum/expire thì có thể không đọc được; đặt retention theo nhu cầu recovery và chi phí, không coi time travel là backup độc lập.",
          "sourceIds": [
            "enrich.p1.lakehouse.delta",
            "enrich.p1.lakehouse.iceberg"
          ],
          "outcomeIds": [
            "data-lakehouse-architecture.out.1"
          ]
        }
      ],
      "sourceIds": [
        "src.official.spark",
        "enrich.p1.lakehouse.delta",
        "enrich.p1.lakehouse.iceberg",
        "enrich.p1.lakehouse.medallion"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.spark",
          "supports": "Table protocol quản lý snapshot/transaction trên data files; Medallion là pattern phân tầng dữ liệu theo mục đích xử lý",
          "coreIdeaIds": [
            "data-lakehouse-architecture.idea.acid",
            "data-lakehouse-architecture.idea.medallion"
          ]
        },
        {
          "sourceId": "enrich.p1.lakehouse.delta",
          "supports": "Table protocol quản lý snapshot/transaction trên data files; Schema evolution và time travel cần policy retention",
          "coreIdeaIds": [
            "data-lakehouse-architecture.idea.acid",
            "data-lakehouse-architecture.idea.evolution"
          ]
        },
        {
          "sourceId": "enrich.p1.lakehouse.iceberg",
          "supports": "Table protocol quản lý snapshot/transaction trên data files; Schema evolution và time travel cần policy retention",
          "coreIdeaIds": [
            "data-lakehouse-architecture.idea.acid",
            "data-lakehouse-architecture.idea.evolution"
          ]
        },
        {
          "sourceId": "enrich.p1.lakehouse.medallion",
          "supports": "Medallion là pattern phân tầng dữ liệu theo mục đích xử lý",
          "coreIdeaIds": [
            "data-lakehouse-architecture.idea.medallion"
          ]
        }
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "Bronze giữ ingest provenance, Silver chuẩn hóa key/schema, Gold phục vụ query tổng hợp; table protocol/công cụ cụ thể quản lý snapshot/commit thay vì giả định Parquet tự có ACID."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "data-lakehouse-architecture.review.1",
          "prompt": "Parquet tự bảo đảm ACID concurrent writes không?",
          "answer": "Không; Parquet là file format, table protocol/catalog/engine cung cấp transaction semantics.",
          "explanation": "Kiểm capability version cụ thể.",
          "coreIdeaIds": [
            "data-lakehouse-architecture.idea.acid"
          ]
        },
        {
          "id": "data-lakehouse-architecture.review.2",
          "prompt": "Bronze/Silver/Gold có phải ba bản copy bắt buộc?",
          "answer": "Không; Medallion là pattern, layer chỉ nên có khi phục vụ transformation boundary có ý nghĩa.",
          "explanation": "Không copy để tuân một nhãn máy móc.",
          "coreIdeaIds": [
            "data-lakehouse-architecture.idea.medallion"
          ]
        },
        {
          "id": "data-lakehouse-architecture.review.3",
          "prompt": "Hai writer cùng commit có behavior do đâu quyết định?",
          "answer": "Table protocol/catalog/engine conflict detection và transaction implementation.",
          "explanation": "Object storage đơn lẻ không định nghĩa table concurrency.",
          "coreIdeaIds": [
            "data-lakehouse-architecture.idea.acid"
          ]
        },
        {
          "id": "data-lakehouse-architecture.review.4",
          "prompt": "Silver layer nên lưu gì khác raw Bronze?",
          "answer": "Thường dữ liệu đã validate/chuẩn hóa theo domain; contract cụ thể của hệ thống quyết định.",
          "explanation": "Giữ lineage để truy về source.",
          "coreIdeaIds": [
            "data-lakehouse-architecture.idea.medallion"
          ]
        },
        {
          "id": "data-lakehouse-architecture.review.5",
          "prompt": "Lakehouse tự động thay mọi data warehouse không?",
          "answer": "Không; cần đánh giá workload, governance, concurrency, query performance và operations.",
          "explanation": "Tính mở không đồng nghĩa mọi feature tương đương.",
          "coreIdeaIds": [
            "data-lakehouse-architecture.idea.acid"
          ]
        },
        {
          "id": "data-lakehouse-architecture.review.retention",
          "prompt": "Vì sao time travel có thể thất bại dù nhớ version cần đọc?",
          "answer": "File dữ liệu hoặc metadata phục vụ snapshot có thể đã bị xóa theo retention.",
          "explanation": "Kiểm tra vacuum/snapshot expiration và lưu backup độc lập theo yêu cầu recovery.",
          "coreIdeaIds": [
            "data-lakehouse-architecture.idea.evolution"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiến trúc Data Lakehouse: Delta Lake & Apache Iceberg",
      "sourceIds": [
        "src.official.spark",
        "enrich.p1.lakehouse.delta",
        "enrich.p1.lakehouse.iceberg",
        "enrich.p1.lakehouse.medallion"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "data-modeling-fundamentals",
    "title": "Nền tảng Mô hình hóa Dữ liệu",
    "summary": "Chuyển quy tắc miền nghiệp vụ thành cấu trúc dữ liệu bền vững bằng entity, quan hệ, khóa, chuẩn hóa, constraint và denormalization có chủ đích.",
    "content": {
      "scope": "Nền tảng trung lập công nghệ để mô hình hóa dữ liệu ứng dụng và phân tích, tập trung vào ý nghĩa, identity, quan hệ, BCNF/normalization, constraint DDL và tiến hóa schema.",
      "inScope": [
        "Entity, thuộc tính, định danh, cardinality và constraint DDL (NOT NULL, UNIQUE, CHECK, FK)",
        "Normalization (1NF, 2NF, 3NF, BCNF) và các anomaly khi cập nhật",
        "Đánh đổi của denormalization và nhận thức tiến hóa schema an toàn"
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
          "explanation": "Mô hình cần phân biệt dữ kiện của một entity với dữ kiện của quan hệ. Identity ổn định giúp tham chiếu vẫn đúng khi thuộc tính mô tả thay đổi. Khóa tự nhiên có ý nghĩa nhưng có thể đổi hoặc tái sử dụng; khóa thay thế (surrogate key) làm identity gọn hơn nhưng vẫn cần UNIQUE constraint cho tính duy nhất nghiệp vụ cùng kiểu dữ liệu và giá trị mặc định rõ ràng trong DDL.",
          "sourceIds": [
            "postgresql.18.constraints",
            "database.microsoft.normalization",
            "demo.pg18.ddl-basics"
          ],
          "outcomeIds": [
            "data-modeling-fundamentals.outcome.1"
          ]
        },
        {
          "id": "dm.relationships",
          "title": "Cardinality và tính toàn vẹn",
          "explanation": "Cardinality mô tả một-một, một-nhiều hay nhiều-nhiều và optionality cho biết liên kết có thể thiếu không. Foreign key ở phía nhiều bảo vệ tham chiếu, nhưng không tự giới hạn một-một nếu thiếu UNIQUE; NOT NULL dùng khi quan hệ bắt buộc. Quan hệ nhiều-nhiều cần bảng liên kết, thường có UNIQUE trên cặp key; nếu quan hệ có thuộc tính như enrolled_at thì nó có dữ kiện riêng. Xác định hành vi delete/reassign từ nghiệp vụ trước CASCADE, vì xóa parent có thể xóa dữ liệu còn phải giữ. Kiểm tra query grain khi JOIN để không nhân số đo.",
          "sourceIds": [
            "postgresql.18.constraints"
          ],
          "outcomeIds": [
            "data-modeling-fundamentals.outcome.2"
          ]
        },
        {
          "id": "dm.normalization",
          "title": "Normalization (1NF–3NF, BCNF) và anomaly",
          "explanation": "Normalization sắp dữ kiện theo functional dependency để giảm insert/update/delete anomaly. 1NF tránh nhóm lặp và biểu đạt giá trị theo mô hình cột; 2NF loại phụ thuộc chỉ vào một phần khóa ghép; 3NF loại phụ thuộc bắc cầu giữa các thuộc tính không khóa. Khi một bảng đạt 3NF nhưng vẫn còn nhiều candidate keys chồng lấn khiến một phần tử không phải candidate key quyết định một phần của khóa khác, BCNF (Boyce-Codd Normal Form) yêu cầu mọi determinant đều phải là candidate key để triệt tiêu anomaly còn sót. Chuẩn hóa hỗ trợ integrity, không phải càng nhiều bảng càng tốt.",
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
          "explanation": "NOT NULL, UNIQUE, CHECK và foreign key trong DDL định nghĩa bảng giúp database thực thi quy tắc gần nơi dữ liệu được lưu. Chúng bổ sung cho validation ở ứng dụng vì nhiều writer hoặc race condition có thể vượt qua một lần kiểm tra ở client.",
          "sourceIds": [
            "postgresql.18.constraints",
            "demo.pg18.ddl-basics"
          ],
          "outcomeIds": [
            "data-modeling-fundamentals.outcome.2"
          ]
        },
        {
          "id": "dm.tradeoffs",
          "title": "Denormalization và tiến hóa schema an toàn",
          "explanation": "Denormalization nhân bản hoặc tính trước dữ liệu để tăng tốc một kiểu truy cập đã đo được, nhưng kéo theo trách nhiệm về độ mới, backfill và sửa chữa sai lệch. Về tiến hóa schema (schema evolution), mọi thay đổi trên hệ thống đang chạy cần giữ tương thích ngược theo pha expand-and-contract: thêm cột/bảng mới có nullable hoặc default trước, backfill dữ liệu và cập nhật ứng dụng đọc/ghi cả hai dạng nếu cần, rồi mới siết ràng buộc `NOT NULL` hoặc xóa cột cũ sau khi caller cũ đã ngừng hoạt động.",
          "sourceIds": [
            "database.azure.data-modeling",
            "database.microsoft.normalization",
            "demo.pg18.ddl-basics"
          ],
          "outcomeIds": [
            "data-modeling-fundamentals.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "postgresql.18.constraints",
        "database.microsoft.normalization",
        "database.azure.data-modeling",
        "demo.pg18.ddl-basics"
      ],
      "granularityRationale": "Mô hình hóa là năng lực thiết kế có thể tái sử dụng, khác với việc viết cú pháp SQL. Lộ trình từ identity và cardinality tới integrity cùng đánh đổi có mục tiêu thống nhất cho ứng dụng và phân tích.",
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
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
          "sourceId": "demo.pg18.ddl-basics",
          "supports": "Nền tảng DDL tạo bảng, kiểu dữ liệu, giá trị mặc định và ràng buộc thực thi trong PostgreSQL 18",
          "coreIdeaIds": [
            "dm.entities",
            "dm.constraints",
            "dm.tradeoffs"
          ]
        },
        {
          "sourceId": "database.microsoft.normalization",
          "supports": "Entity và identity; Normalization (1NF–3NF, BCNF) và anomaly; Denormalization và tiến hóa schema an toàn",
          "coreIdeaIds": [
            "dm.entities",
            "dm.normalization",
            "dm.tradeoffs"
          ]
        },
        {
          "sourceId": "database.azure.data-modeling",
          "supports": "Denormalization và tiến hóa schema an toàn",
          "coreIdeaIds": [
            "dm.tradeoffs"
          ]
        }
      ],
      "examples": [
        {
          "title": "Mô hình quan hệ nhiều-nhiều cho đăng ký khóa học (M:N enrollment)",
          "explanation": "Học viên có thể học nhiều khóa học và mỗi khóa có nhiều học viên; bảng nối `demo_enrollment` dùng `UNIQUE(student_id, course_id)` chống đăng ký trùng, lưu thêm `enrolled_at` và dùng `ON DELETE RESTRICT` để không xóa nhầm khóa học đang có người học.",
          "language": "sql",
          "code": "CREATE TEMP TABLE demo_student (id integer PRIMARY KEY, email text NOT NULL UNIQUE);\nCREATE TEMP TABLE demo_course (id integer PRIMARY KEY, code text NOT NULL UNIQUE);\nCREATE TEMP TABLE demo_enrollment (\n  id integer PRIMARY KEY,\n  student_id integer NOT NULL REFERENCES demo_student(id) ON DELETE RESTRICT,\n  course_id integer NOT NULL REFERENCES demo_course(id) ON DELETE RESTRICT,\n  enrolled_at date NOT NULL DEFAULT CURRENT_DATE,\n  UNIQUE (student_id, course_id)\n);",
          "expectedResult": "Mỗi cặp `(student_id, course_id)` chỉ tồn tại tối đa một bản ghi đăng ký; mọi lệnh insert `student_id` null, trùng cặp `(student_id, course_id)` hoặc `DELETE FROM demo_course` còn học viên đều bị RDBMS chặn."
        },
        {
          "title": "Đơn hàng phải giữ giá tại thời điểm mua",
          "explanation": "Cửa hàng đổi giá sản phẩm sau khi khách mua. Báo cáo hóa đơn cũ không được đổi theo giá hiện tại. Yêu cầu: mô hình hóa order_line, bảo vệ số lượng dương, giữ snapshot đơn giá và ngăn xóa sản phẩm đã được tham chiếu. Tự giải thích vì sao snapshot này không phải duplication cần loại bỏ.",
          "language": "sql",
          "code": "CREATE TEMP TABLE demo_product (id integer PRIMARY KEY, current_price numeric(12,2) NOT NULL CHECK (current_price >= 0));\nCREATE TEMP TABLE demo_order_line (order_id integer, line_no integer, product_id integer NOT NULL REFERENCES demo_product(id), quantity integer NOT NULL CHECK (quantity > 0), unit_price numeric(12,2) NOT NULL CHECK (unit_price >= 0), PRIMARY KEY(order_id,line_no));\nINSERT INTO demo_product VALUES (1,100);\nINSERT INTO demo_order_line VALUES (10,1,1,2,100);\nUPDATE demo_product SET current_price=150 WHERE id=1;\nSELECT quantity*unit_price AS invoice_total FROM demo_order_line;",
          "expectedResult": "invoice_total = 200.00. Giá snapshot thuộc giao dịch đã chốt, giá hiện tại thuộc sản phẩm. Foreign key mặc định ngăn xóa product còn được tham chiếu; không cascade lịch sử hóa đơn."
        }
      ],
      "reviewQuestions": [
        {
          "id": "data-modeling-fundamentals.review.1",
          "prompt": "Email làm khóa chính có rủi ro nào?",
          "answer": "Có thể đổi, tái sử dụng hoặc có quy tắc chuẩn hóa phức tạp.",
          "explanation": "Surrogate key ổn định vẫn cần unique business constraint.",
          "coreIdeaIds": [
            "dm.entities"
          ]
        },
        {
          "id": "data-modeling-fundamentals.review.2",
          "prompt": "Many-to-many relation có thêm role và effective date thì lưu đâu?",
          "answer": "Trên junction entity/association row.",
          "explanation": "Quan hệ lúc đó mang dữ liệu nghiệp vụ riêng.",
          "options": [
            "Lưu thành chuỗi CSV trong một cột của bảng cha",
            "Trên junction entity/association row.",
            "Tạo hai cột cố định role_1, role_2 ở bảng user",
            "Chỉ lưu ở localStorage phía frontend"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "dm.relationships"
          ]
        },
        {
          "id": "data-modeling-fundamentals.review.3",
          "prompt": "Lặp department address trên mọi employee gây anomaly nào?",
          "answer": "Update cùng fact nhiều nơi dễ tạo giá trị mâu thuẫn.",
          "explanation": "Normalization đặt fact ở một nơi có ownership rõ.",
          "coreIdeaIds": [
            "dm.normalization"
          ]
        },
        {
          "id": "data-modeling-fundamentals.review.4",
          "prompt": "Hai request đồng thời cùng kiểm tra “email chưa có” có thể đua ra sao?",
          "answer": "Cả hai qua application check rồi cùng insert; DB UNIQUE constraint là final guard.",
          "explanation": "Validation sớm không thay constraint.",
          "options": [
            "Application check luôn khóa toàn bộ bảng tự động",
            "Request thứ hai sẽ tự động chờ request đầu tiên hoàn tất mà không cần constraint",
            "Cả hai qua application check rồi cùng insert; DB UNIQUE constraint là final guard.",
            "Database tự động gộp hai bản ghi thành một"
          ],
          "correctOption": 2,
          "coreIdeaIds": [
            "dm.constraints"
          ]
        },
        {
          "id": "data-modeling-fundamentals.review.5",
          "prompt": "Denormalize trước khi đo query có thể gây gì?",
          "answer": "Tạo consistency/backfill cost mà không có lợi ích performance chứng minh.",
          "explanation": "Profile workload trước và xác định owner của duplicate.",
          "coreIdeaIds": [
            "dm.tradeoffs"
          ]
        },
        {
          "id": "data-modeling-fundamentals.demo.review.1",
          "prompt": "Khi nào một bảng đã đạt 3NF nhưng vẫn còn anomaly và cần tách theo chuẩn BCNF?",
          "answer": "Khi bảng có nhiều candidate keys chồng lấn và tồn tại một determinant không phải candidate key.",
          "explanation": "3NF cho phép thuộc tính khóa phụ thuộc vào thuộc tính không khóa; BCNF siết chặt hơn bằng cách đòi hỏi mọi determinant đều phải là candidate key.",
          "coreIdeaIds": [
            "dm.normalization"
          ]
        },
        {
          "id": "data-modeling-fundamentals.demo.review.2",
          "prompt": "Một học viên tham gia nhiều khóa và một khóa có nhiều học viên: lưu thế nào?",
          "answer": "Bảng enrollment với hai khóa ngoại và unique(student_id, course_id) nếu mỗi cặp chỉ có một enrollment.",
          "explanation": "Quan hệ nhiều-nhiều cần thực thể nối; nếu cho phép học lại thì khóa nghiệp vụ phải có thêm lần tham gia.",
          "coreIdeaIds": [
            "dm.relationships"
          ]
        },
        {
          "id": "data-modeling-fundamentals.demo.review.3",
          "prompt": "CHECK(price >= 0) có ngăn giá NULL trong PostgreSQL không?",
          "answer": "Không; cần thêm NOT NULL nếu giá bắt buộc.",
          "explanation": "CHECK chấp nhận biểu thức true hoặc unknown; NULL làm phép so sánh trả unknown.",
          "options": [
            "Có, mọi ràng buộc CHECK đều tự động chặn NULL",
            "Không; cần thêm NOT NULL nếu giá bắt buộc.",
            "Chỉ chặn NULL khi cột có thêm index",
            "CHECK biến giá trị NULL thành 0 trước khi lưu"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "dm.constraints"
          ]
        },
        {
          "id": "data-modeling-fundamentals.demo.review.4",
          "prompt": "Tên khách được chép vào mọi dòng đơn hàng gây vấn đề gì?",
          "answer": "Nếu đó là tên hiện tại, cập nhật dễ thiếu nhất quán; nếu là snapshot hóa đơn thì có thể cố ý giữ lịch sử.",
          "explanation": "Normalization phụ thuộc ý nghĩa dữ liệu, không đơn giản là xóa mọi bản sao.",
          "coreIdeaIds": [
            "dm.normalization"
          ]
        },
        {
          "id": "data-modeling-fundamentals.demo.review.5",
          "prompt": "Xóa sản phẩm có nên cascade xóa các dòng hóa đơn cũ?",
          "answer": "Không nếu hóa đơn là lịch sử phải bảo toàn; dùng restrict hoặc archive sản phẩm và snapshot thông tin bán.",
          "explanation": "Khóa ngoại bảo vệ referential integrity nhưng lựa chọn on-delete còn phụ thuộc nghĩa nghiệp vụ.",
          "coreIdeaIds": [
            "dm.relationships"
          ]
        },
        {
          "id": "data-modeling-fundamentals.demo.review.6",
          "prompt": "Muốn thêm cột bắt buộc mới hoặc chuẩn bị đổi tên cột trên bảng sản xuất đang có nhiều dịch vụ đọc/ghi mà không gây downtime. Hướng tiến hóa schema nào an toàn?",
          "answer": "Thêm cột mới dạng nullable hoặc có default trước, backfill và chuyển dần code sang đọc/ghi cột mới, rồi mới siết NOT NULL và xóa cột cũ sau.",
          "explanation": "Đổi tên cột trực tiếp hoặc thêm NOT NULL không default ngay lập tức sẽ làm hỏng các phiên bản ứng dụng cũ còn đang chạy song song.",
          "options": [
            "Chạy `ALTER TABLE RENAME COLUMN` ngay lập tức trước khi deploy code",
            "Thêm cột mới dạng nullable hoặc có default trước, backfill và chuyển dần code sang đọc/ghi cột mới, rồi mới siết NOT NULL và xóa cột cũ sau.",
            "Xóa toàn bộ bảng cũ và tạo lại từ đầu",
            "Tắt tất cả ràng buộc khóa ngoại vĩnh viễn"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "dm.tradeoffs"
          ]
        },
        {
          "id": "data-modeling-fundamentals.demo.review.7",
          "prompt": "Khi nào thêm total_amount vào order là hợp lý?",
          "answer": "Khi đo được lợi ích đọc và có cơ chế đồng bộ hoặc snapshot tổng tiền đã chốt.",
          "explanation": "Phải quy định ai cập nhật, trong transaction nào và cách đối soát, tránh hai nguồn sự thật.",
          "coreIdeaIds": [
            "dm.tradeoffs"
          ]
        },
        {
          "id": "data-modeling-fundamentals.demo.review.8",
          "prompt": "SKU của nhà cung cấp có duy nhất toàn hệ thống không?",
          "answer": "Không thể mặc định; có thể cần unique(supplier_id, sku).",
          "explanation": "Khóa tự nhiên chỉ có ý nghĩa trong miền định danh của nó.",
          "coreIdeaIds": [
            "dm.entities"
          ]
        },
        {
          "id": "data-modeling-fundamentals.demo.review.9",
          "prompt": "Tách địa chỉ thành bảng riêng có luôn tốt hơn cột địa chỉ trong đơn?",
          "answer": "Không; địa chỉ giao hàng đã chốt thường cần snapshot, còn sổ địa chỉ người dùng là thực thể thay đổi.",
          "explanation": "Cần phân biệt lịch sử giao dịch và trạng thái hiện tại trước khi chuẩn hóa.",
          "coreIdeaIds": [
            "dm.normalization"
          ]
        },
        {
          "id": "data-modeling-fundamentals.demo.review.10",
          "prompt": "Lưu tiền bằng float có rủi ro gì?",
          "answer": "Sai số nhị phân; dùng số nguyên đơn vị nhỏ nhất hoặc decimal có precision và scale phù hợp.",
          "explanation": "Cần quy định tiền tệ, làm tròn và kiểm tra biên thay vì chỉ đổi kiểu cột.",
          "coreIdeaIds": [
            "dm.constraints"
          ]
        }
      ],
      "practice": [
        {
          "id": "data-modeling-fundamentals.demo.practice",
          "title": "Mô hình hóa DDL student/course/enrollment và 2 câu kiểm thử lỗi ràng buộc",
          "instructions": "Tự viết DDL PostgreSQL cho 3 bảng `student`, `course` và bảng nối `enrollment` (quan hệ nhiều-nhiều có `enrolled_at`, `status` ràng buộc `CHECK`, khóa ngoại `NOT NULL ... ON DELETE RESTRICT` và `UNIQUE(student_id, course_id)`). Sau đó viết và giải thích 2 câu SQL kiểm thử phủ định: (1) chèn trùng `(student_id, course_id)` để chứng minh `UNIQUE` chặn race condition, (2) thử `DELETE` một `course` đang có học viên để chứng minh `RESTRICT` bảo toàn lịch sử. Nêu thêm phương án tiến hóa schema an toàn nếu sau này bổ sung cột `cohort_code`.",
          "sourceIds": [
            "postgresql.18.constraints",
            "database.microsoft.normalization",
            "database.azure.data-modeling",
            "demo.pg18.ddl-basics"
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
        "database.azure.data-modeling",
        "demo.pg18.ddl-basics"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-12-04; linked PostgreSQL 18 DDL basics and expanded BCNF/schema evolution coverage",
      "editorId": "nexedu.knowledge-demo-enrichment"
    }
  },
  {
    "id": "data-pipeline-quality",
    "title": "Chất lượng và khôi phục pipeline dữ liệu",
    "summary": "Giúp phép biến đổi dữ liệu có thể tái hiện, được kiểm tra chất lượng và an toàn khi retry hoặc nạp bù.",
    "content": {
      "scope": "Hợp đồng dữ liệu, event-time vs processing-time, data test, luồng quarantine, xử lý idempotent và backfill có giới hạn cho pipeline production.",
      "inScope": [
        "Hợp đồng dữ liệu (schema, đơn vị, timezone, freshness) và phân tách event-time với processing-time",
        "Data test (unique, not_null, accepted_values, relationships), chọn mức warn/error và luồng quarantine",
        "Task idempotent trong orchestrator (UPSERT/partition-replace), đối soát số liệu và backfill theo khoảng giới hạn"
      ],
      "outOfScope": [
        "Quản trị hạ tầng cluster Airflow/Spark và tinh chỉnh cấu hình engine phân tán.",
        "Thiết kế Dimensional Model / Star Schema của kho dữ liệu (thuộc data-warehousing-modeling)."
      ],
      "outcomes": [
        {
          "id": "data-pipeline-quality.outcome.1",
          "description": "Mô tả schema, ý nghĩa, miền giá trị và freshness trong hợp đồng dữ liệu; chọn ràng buộc cơ sở dữ liệu cho bất biến tại ranh giới ghi."
        },
        {
          "id": "data-pipeline-quality.outcome.2",
          "description": "Thiết kế data test với mức warn/error phù hợp và kiểm tra các hàng thất bại để quyết định cách xử lý."
        },
        {
          "id": "data-pipeline-quality.outcome.3",
          "description": "Dùng DagRun/backfill để chọn phạm vi chạy lại có giới hạn, rồi xác minh riêng tính idempotent và semantics thay thế output."
        }
      ],
      "coreIdeas": [
        {
          "id": "data-pipeline-quality.contract",
          "title": "Hợp đồng dữ liệu và ranh giới event-time vs processing-time",
          "explanation": "Hợp đồng dataset nêu rõ schema, ý nghĩa nghiệp vụ, đơn vị tiền/đo lường, timezone, khóa duy nhất và kỳ vọng độ mới. Cần phân tách rõ **event-time** (thời điểm giao dịch thực tế phát sinh ở nguồn) với **processing-time** (thời điểm pipeline nhận và xử lý): báo cáo theo ngày kinh doanh phải nhóm theo event-time kèm chính sách xử lý dữ liệu đến muộn (late-arrival window) thay vì dùng thời điểm chạy job. Ràng buộc PostgreSQL như CHECK, UNIQUE và khóa ngoại bảo vệ bất biến tại sink nhưng không thay thế hợp đồng ngữ nghĩa hay kiểm tra freshness.",
          "sourceIds": [
            "postgresql.18.constraints"
          ],
          "outcomeIds": [
            "data-pipeline-quality.outcome.1"
          ]
        },
        {
          "id": "data-pipeline-quality.quality",
          "title": "Data test, mức warn/error và mô hình quarantine bản ghi lỗi",
          "explanation": "Data test biến giả định chất lượng thành assertion kiểm tra tự động (như unique, not_null, accepted_values, relationships). Test đạt chỉ chứng minh điều kiện đã kiểm trên mẫu dữ liệu chạy qua, không thay thế kiểm tra đối soát tổng số học hoặc độ mới. Với bản ghi vi phạm định dạng/miền giá trị nhưng không đòi hỏi dừng toàn bộ luồng (ví dụ telemetry), áp dụng **quarantine pattern**: định tuyến dòng lỗi sang bảng cách ly kèm `rejection_reason`, `batch_id` và payload gốc để điều tra và phát lại sau, bảo toàn đối soát `input = accepted + quarantined`; dữ liệu tài chính nhạy cảm vẫn ưu tiên fail-fast theo hợp đồng.",
          "sourceIds": [
            "src.learn.de-quality"
          ],
          "outcomeIds": [
            "data-pipeline-quality.outcome.2"
          ]
        },
        {
          "id": "data-pipeline-quality.replay",
          "title": "Task idempotent và nạp bù (backfill) có giới hạn",
          "explanation": "Theo thực hành tốt nhất của Airflow, mỗi task phải **idempotent**: chạy lại cùng khoảng dữ liệu (logical interval) nhiều lần tạo đúng một trạng thái đầu ra như chạy một lần, không phụ thuộc wall-clock hiện tại (`datetime.now()`) và không gây side-effect ra ngoài ranh giới giao dịch. Khi ghi vào kho, ưu tiên atomic partition-replace (xóa và nạp lại đúng phân vùng ngày trong transaction) hoặc `INSERT ... ON CONFLICT DO UPDATE` theo khóa ổn định. Airflow DagRun/backfill giúp chọn khoảng ngày và theo dõi lịch sử chạy lại, nhưng tính idempotent phải do chính câu lệnh và sink bảo đảm.",
          "sourceIds": [
            "src.airflow",
            "demo.airflow.best-practices"
          ],
          "outcomeIds": [
            "data-pipeline-quality.outcome.3"
          ]
        }
      ],
      "sourceIds": [
        "src.airflow",
        "demo.airflow.best-practices",
        "postgresql.18.constraints",
        "src.learn.de-quality"
      ],
      "granularityRationale": "Đây là năng lực có thể tái sử dụng, gồm các quyết định và dạng lỗi liên quan; lệnh, API và ví dụ riêng lẻ được giữ làm nội dung giảng dạy.",
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "learningReferences": [
        {
          "sourceId": "src.airflow",
          "supports": "Quản lý danh tính DagRun và phạm vi chạy lại (backfill) theo khoảng thời gian trong pipeline",
          "coreIdeaIds": [
            "data-pipeline-quality.replay"
          ]
        },
        {
          "sourceId": "demo.airflow.best-practices",
          "supports": "Nguyên tắc thiết kế task Airflow idempotent, dùng khoảng thời gian logic thay vì đồng hồ hệ thống và cô lập side effect",
          "coreIdeaIds": [
            "data-pipeline-quality.replay"
          ]
        },
        {
          "sourceId": "postgresql.18.constraints",
          "supports": "Ràng buộc CHECK, UNIQUE và khóa ngoại thi hành bất biến tại ranh giới ghi vào database",
          "coreIdeaIds": [
            "data-pipeline-quality.contract"
          ]
        },
        {
          "sourceId": "src.learn.de-quality",
          "supports": "Thiết kế data test (unique, not_null, accepted_values, relationships), chọn warn/error và lưu giữ bản ghi lỗi để kiểm tra",
          "coreIdeaIds": [
            "data-pipeline-quality.quality"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ghi idempotent theo partition ngày và upsert khóa nghiệp vụ bằng SQL",
          "explanation": "Thay vì `INSERT` thuần dễ nhân đôi khi retry, pipeline dùng transaction thay thế đúng partition theo `event_date` hoặc `ON CONFLICT (order_id) DO UPDATE` để chạy lại an toàn nhiều lần.",
          "language": "sql",
          "code": "BEGIN;\nDELETE FROM fact_daily_orders WHERE event_date = DATE '2026-12-03';\nINSERT INTO fact_daily_orders (order_id, event_date, amount_cents)\nSELECT order_id, occurred_at::date, amount_cents\nFROM stg_orders\nWHERE occurred_at >= DATE '2026-12-03' AND occurred_at < DATE '2026-12-04'\nON CONFLICT (order_id) DO UPDATE\n  SET amount_cents = EXCLUDED.amount_cents,\n      event_date = EXCLUDED.event_date;\nCOMMIT;",
          "expectedResult": "Retry hoặc backfill riêng ngày `2026-12-03` nhiều lần đều giữ đúng số đơn và tổng `amount_cents` của ngày đó, không chạm dữ liệu ngày khác và không tạo bản ghi trùng."
        },
        {
          "title": "Cách ly (quarantine) bản ghi vi phạm hợp đồng thay vì xóa thầm lặng",
          "explanation": "Phân loại các dòng thiếu `order_id` hoặc `amount_cents <= 0` vào bảng `quarantine_orders` kèm lý do và `batch_id`, giữ lại các dòng hợp lệ để đối soát.",
          "language": "sql",
          "code": "INSERT INTO quarantine_orders (batch_id, raw_order_id, reason, raw_payload)\nSELECT 'batch-20261203', order_id, 'invalid_amount_or_key', payload\nFROM raw_order_batch\nWHERE order_id IS NULL OR amount_cents IS NULL OR amount_cents <= 0;",
          "expectedResult": "Mọi dòng lỗi được lưu kèm lý do để điều tra upstream; tổng `valid_rows + quarantined_rows` khớp chính xác tổng số dòng của `raw_order_batch`."
        },
        {
          "title": "Replay batch không nhân doanh thu",
          "explanation": "Batch nhập đơn chứa cùng event hai lần do retry mạng. Yêu cầu: nêu khóa deduplication, bảo toàn tổng tiền và phát hiện event cùng ID nhưng payload khác. Ví dụ dùng Python chuẩn để kiểm tra trước bước ghi; hệ thống thật vẫn cần unique constraint/transaction tại sink.",
          "language": "python",
          "code": "events=[{'id':'e1','order':'o1','cents':1200},{'id':'e1','order':'o1','cents':1200},{'id':'e2','order':'o2','cents':800}]\nunique={}\nfor event in events:\n    previous=unique.get(event['id'])\n    if previous is not None and previous != event:\n        raise ValueError('Conflicting event payload')\n    unique[event['id']]=event\nassert sum(e['cents'] for e in unique.values()) == 2000\nassert len(unique) == 2",
          "expectedResult": "Hai events hợp lệ, tổng 2000 cents. Dedup theo event ID; event cùng ID khác nội dung bị từ chối thay vì âm thầm last-write-wins. Bộ nhớ cục bộ chỉ minh họa batch, không bảo đảm dedup xuyên nhiều workers."
        }
      ],
      "reviewQuestions": [
        {
          "id": "data-pipeline-quality.review.1",
          "prompt": "Dataset mới nhất có thể vẫn thiếu dữ liệu không?",
          "answer": "Có; freshness không chứng minh completeness.",
          "explanation": "Tách freshness và completeness checks.",
          "options": [
            "Không, dữ liệu cập nhật gần nhất luôn đầy đủ 100%",
            "Có; freshness không chứng minh completeness.",
            "Chỉ thiếu khi database không có khóa ngoại",
            "Không, nếu đã bật `not_null` trên cột timestamp"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "data-pipeline-quality.quality"
          ]
        },
        {
          "id": "data-pipeline-quality.review.2",
          "prompt": "Schema không đổi nhưng cột amount đổi USD sang cents là loại thay đổi gì?",
          "answer": "Semantic breaking change dù type/schema giữ nguyên.",
          "explanation": "Contract cần đơn vị và nghĩa nghiệp vụ.",
          "coreIdeaIds": [
            "data-pipeline-quality.contract"
          ]
        },
        {
          "id": "data-pipeline-quality.review.3",
          "prompt": "Backfill cần khóa logic nào để replay tái lập được?",
          "answer": "Partition/date range và transformation version cùng output replacement semantics.",
          "explanation": "Giới hạn writes và audit run.",
          "coreIdeaIds": [
            "data-pipeline-quality.replay"
          ]
        },
        {
          "id": "data-pipeline-quality.review.4",
          "prompt": "Retry append-only job không idempotent có thể tạo gì?",
          "answer": "Duplicate records/output khi cùng range chạy lại.",
          "explanation": "Dùng stable key/upsert hoặc atomic partition replacement.",
          "options": [
            "Tự động hợp nhất các dòng trùng thành một",
            "Duplicate records/output khi cùng range chạy lại.",
            "Tự động nâng cấp phiên bản schema của bảng đích",
            "Xóa sạch dữ liệu các partition ngày trước đó"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "data-pipeline-quality.replay"
          ]
        },
        {
          "id": "data-pipeline-quality.review.5",
          "prompt": "Orphan foreign keys luôn là lỗi không?",
          "answer": "Tùy late-arriving dimension và contract; cần định nghĩa orphan policy rõ.",
          "explanation": "Check predicate phải phản ánh nghiệp vụ.",
          "coreIdeaIds": [
            "data-pipeline-quality.quality"
          ]
        },
        {
          "id": "data-pipeline-quality.review.6",
          "prompt": "Data test unique phát hiện order_id trùng. Khi nào chọn warn và khi nào chọn error?",
          "answer": "Chọn error khi bản ghi trùng phải chặn downstream; chọn warn khi policy cho phép tiếp tục nhưng cần cảnh báo và theo dõi.",
          "explanation": "Mức severity quyết định hành vi pipeline; nó không tự sửa dữ liệu hoặc thông báo đúng owner.",
          "coreIdeaIds": [
            "data-pipeline-quality.quality"
          ]
        },
        {
          "id": "data-pipeline-quality.demo.review.1",
          "prompt": "Vì sao một task Airflow lấy dữ liệu theo `datetime.now()` thay vì logical data interval sẽ phá vỡ khả năng backfill lịch sử?",
          "answer": "Vì khi chạy backfill cho ngày cũ, `datetime.now()` vẫn đọc thời điểm hiện tại nên tạo kết quả sai ngày và không tái lập được.",
          "explanation": "Theo Airflow Best Practices, task cần tham số hóa theo khoảng thời gian logic của DagRun để mọi lượt retry và backfill đều xác định.",
          "options": [
            "Vì Airflow cấm nhập thư viện `datetime` trong file DAG",
            "Vì khi chạy backfill cho ngày cũ, `datetime.now()` vẫn đọc thời điểm hiện tại nên tạo kết quả sai ngày và không tái lập được.",
            "Vì `datetime.now()` chỉ hoạt động trên Python 2",
            "Vì dùng logical interval làm task chạy chậm hơn 10 lần"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "data-pipeline-quality.replay"
          ]
        },
        {
          "id": "data-pipeline-quality.demo.review.2",
          "prompt": "Row count không đổi có chứng minh pipeline đúng không?",
          "answer": "Không; có thể mất một nhóm và nhân đôi nhóm khác.",
          "explanation": "Đối soát số hàng cùng khóa duy nhất, tổng tiền theo partition và các bất biến nghiệp vụ.",
          "coreIdeaIds": [
            "data-pipeline-quality.quality"
          ]
        },
        {
          "id": "data-pipeline-quality.demo.review.3",
          "prompt": "Job ghi dữ liệu xong rồi crash trước checkpoint: retry thế nào?",
          "answer": "Dùng khóa nghiệp vụ hoặc event ID để upsert/deduplicate và chỉ tiến checkpoint sau ghi bền vững.",
          "explanation": "Checkpoint đơn lẻ không tạo exactly-once cho sink ngoài transaction boundary.",
          "coreIdeaIds": [
            "data-pipeline-quality.replay"
          ]
        },
        {
          "id": "data-pipeline-quality.demo.review.4",
          "prompt": "Dòng ngày sinh tương lai nên bị xóa thầm lặng không?",
          "answer": "Không; quarantine cùng lý do và provenance, áp dụng policy sửa hoặc từ chối.",
          "explanation": "Xóa im lặng làm mất khả năng đối soát và phát hiện lỗi upstream.",
          "coreIdeaIds": [
            "data-pipeline-quality.quality"
          ]
        },
        {
          "id": "data-pipeline-quality.demo.review.5",
          "prompt": "Backfill tháng trước có nên ghi đè partition đang chạy realtime?",
          "answer": "Chỉ khi đã xác định ownership, khoảng dữ liệu và cách hợp nhất hoặc fencing.",
          "explanation": "Backfill và realtime có thể đua nhau; cần bounded window cùng kiểm tra trước/sau.",
          "coreIdeaIds": [
            "data-pipeline-quality.replay"
          ]
        },
        {
          "id": "data-pipeline-quality.demo.review.6",
          "prompt": "Event time khác processing time thế nào trong báo cáo ngày?",
          "answer": "Event time là lúc nghiệp vụ xảy ra; processing time là lúc pipeline xử lý.",
          "explanation": "Dữ liệu đến muộn cần policy điều chỉnh cửa sổ, tránh tính sai ngày do thời gian nhận.",
          "options": [
            "Hai khái niệm luôn trùng nhau nếu pipeline chạy mỗi ngày",
            "Event time là lúc nghiệp vụ xảy ra; processing time là lúc pipeline xử lý.",
            "Processing time dùng để tính doanh thu còn event time chỉ dùng cho debug log",
            "Event time chỉ tồn tại trong hệ thống batch, không có trong streaming"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "data-pipeline-quality.contract"
          ]
        },
        {
          "id": "data-pipeline-quality.demo.review.7",
          "prompt": "Ngoài kiểm tra `not_null` và `unique` trên khóa chính, phép đối soát (reconciliation) nào giúp phát hiện lỗi mất hoặc nhân đôi dữ liệu âm thầm sau bước JOIN?",
          "answer": "Đối chiếu số lượng bản ghi nguồn = hợp lệ + cách ly, đồng thời so tổng các số đo tài chính (như tổng `amount_cents`) theo partition giữa nguồn và đích.",
          "explanation": "JOIN sai khóa có thể giữ nguyên số khóa duy nhất ở một nhóm nhưng làm phình hoặc rớt dòng giá trị ở tổng số đo.",
          "coreIdeaIds": [
            "data-pipeline-quality.quality"
          ]
        },
        {
          "id": "data-pipeline-quality.demo.review.8",
          "prompt": "Replay có nên gửi lại email xác nhận cho mọi event lịch sử?",
          "answer": "Không; tách tái dựng dữ liệu khỏi side effect hoặc dùng idempotency theo effect.",
          "explanation": "Deduplication ở bảng analytics không tự bảo vệ email hay thanh toán.",
          "coreIdeaIds": [
            "data-pipeline-quality.replay"
          ]
        },
        {
          "id": "data-pipeline-quality.demo.review.9",
          "prompt": "Xử lý field mới từ upstream theo cách nào?",
          "answer": "Quy định compatibility: field tùy chọn có default rõ, field bắt buộc hoặc đổi nghĩa cần phiên bản và migration.",
          "explanation": "Tự bỏ mọi field lạ có thể che drift; từ chối mọi thay đổi cũng gây outage không cần thiết.",
          "coreIdeaIds": [
            "data-pipeline-quality.contract"
          ]
        },
        {
          "id": "data-pipeline-quality.demo.review.10",
          "prompt": "Một batch lỗi 2/1000 dòng nên fail toàn bộ hay chấp nhận phần còn lại?",
          "answer": "Theo contract và mức nghiêm trọng; ghi số accepted/rejected và ngưỡng, không mặc định một phương án.",
          "explanation": "Dữ liệu tài chính có thể yêu cầu atomicity; telemetry có thể cho phép quarantine có kiểm soát.",
          "coreIdeaIds": [
            "data-pipeline-quality.quality"
          ]
        }
      ],
      "practice": [
        {
          "id": "data-pipeline-quality.demo.practice",
          "title": "Xây dựng hợp đồng batch, luồng quarantine và kiểm tra đối soát idempotent",
          "instructions": "Cho batch `order_events` gồm 6 bản ghi (trong đó 1 bản ghi trùng `order_id` do retry và 1 bản ghi `amount_cents <= 0` hoặc sai ngày tương lai): (1) viết đặc tả hợp đồng dữ liệu (khóa, đơn vị tiền, UTC event-time, late-arrival window), (2) viết câu SQL tách bản ghi lỗi sang `quarantine_orders` kèm `reason` và `batch_id`, (3) viết lệnh idempotent `INSERT ... ON CONFLICT (order_id) DO UPDATE` hoặc atomic partition-replace theo `event_date` vào bảng đích, và (4) chạy truy vấn đối soát kiểm chứng `source_unique_count = target_count + quarantined_count` cùng tổng `amount_cents` không đổi khi chạy lại lần 2.",
          "sourceIds": [
            "src.airflow",
            "demo.airflow.best-practices",
            "postgresql.18.constraints",
            "src.learn.de-quality"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Chất lượng và khôi phục pipeline dữ liệu",
      "sourceIds": [
        "src.airflow",
        "demo.airflow.best-practices",
        "postgresql.18.constraints",
        "src.learn.de-quality"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-12-04; linked Airflow best practices and expanded event-time/quarantine/reconciliation coverage",
      "editorId": "nexedu.knowledge-demo-enrichment"
    }
  },
  {
    "id": "data-warehousing-modeling",
    "title": "Mô hình hóa Kho dữ liệu: Star Schema, Snowflake Schema và Data Lakehouse",
    "summary": "Thiết kế kho dữ liệu phân tích quy mô lớn với Fact tables, Dimension tables, kỹ thuật Slowly Changing Dimensions (SCD) và kiến trúc Lakehouse.",
    "content": {
      "scope": "Data Warehousing, Dimensional Modeling (Kimball grain, role-playing dimensions), Fact tables, Dimension tables, Star vs Snowflake schema, SCD Type 2, Lakehouse ACID & time travel.",
      "inScope": [
        "Phân biệt bảng Fact (chứa số đo định lượng theo grain rõ ràng) và bảng Dimension (ngữ cảnh, role-playing dimensions)",
        "Thiết kế Star Schema so với Snowflake Schema để tối ưu hóa truy vấn BI",
        "Quản lý lịch sử thay đổi nghiệp vụ với SCD Type 2 theo khoảng [from, to) và surrogate key",
        "Phân biệt Data Lakehouse (Parquet + ACID transaction log + time travel) với lịch sử nghiệp vụ SCD Type 2"
      ],
      "outOfScope": [
        "Tối ưu phần cứng máy chủ Hadoop HDFS cũ."
      ],
      "outcomes": [
        {
          "id": "data-wh.outcome.star-schema",
          "description": "Thiết kế Star Schema theo grain và phân biệt với Snowflake; kiểm tra JOIN không nhân số đo."
        },
        {
          "id": "data-wh.outcome.scd2",
          "description": "Biểu diễn lịch sử dimension bằng SCD Type 2 với thời gian hiệu lực; phân biệt lịch sử nghiệp vụ này với transaction snapshot và time travel của Lakehouse."
        }
      ],
      "coreIdeas": [
        {
          "id": "dw.dimensional-modeling",
          "title": "Mô hình hóa thứ nguyên tách biệt số đo theo grain khỏi ngữ cảnh",
          "explanation": "Theo phương pháp Kimball, thiết kế Star Schema bắt đầu từ việc chọn quy trình nghiệp vụ, chốt **grain** (một dòng fact biểu diễn sự kiện gì, ví dụ `order_line`), rồi xác định dimensions và measures. Join sai grain (như ghép thẳng order header với order lines) sẽ nhân bản số đo. Một dimension như `dim_date` có thể đóng nhiều vai trò (role-playing dimension) qua các khóa ngoại `order_date_key`, `ship_date_key` trên cùng bảng fact mà không cần nhân bản bảng. Measures gồm additive, semi-additive (số dư không cộng qua thời gian) và non-additive (tỷ lệ); Star giữ dimension ít chuẩn hóa để BI join đơn giản, còn Snowflake tách cấp cha-con để giảm lặp nhưng tăng số JOIN.",
          "sourceIds": [
            "src.official.spark",
            "enrich.p1.warehouse.star",
            "demo.kimball.techniques"
          ],
          "outcomeIds": [
            "data-wh.outcome.star-schema"
          ]
        },
        {
          "id": "dw.lakehouse-open-formats",
          "title": "Lakehouse ACID & Time Travel khác với lịch sử nghiệp vụ SCD Type 2",
          "explanation": "Parquet chỉ là định dạng file cột; tính ACID, schema evolution và time travel của Data Lakehouse do table protocol (Delta Lake, Iceberg), metadata log và engine phối hợp cung cấp. Tuy nhiên, **Lakehouse time travel không thay thế được SCD Type 2**: time travel giữ snapshot vật lý ngắn hạn phục vụ audit kỹ thuật, tái lập job hoặc rollback lỗi ghi, và các phiên bản cũ sẽ biến mất sau khi chạy lệnh dọn file (`VACUUM` vượt quá snapshot retention window). Ngược lại, SCD Type 2 mô hình hóa lịch sử nghiệp vụ dài hạn (như phân khúc khách hàng ở từng thời điểm) thành các dòng bền vững ngay trong schema dữ liệu.",
          "sourceIds": [
            "src.official.spark",
            "enrich.p1.lakehouse.delta"
          ],
          "outcomeIds": [
            "data-wh.outcome.scd2"
          ]
        },
        {
          "id": "data-warehousing-modeling.idea.scd2",
          "title": "SCD Type 2 lưu lịch sử dimension theo khoảng hiệu lực [from, to)",
          "explanation": "Type 1 ghi đè giá trị cũ khi chỉ cần trạng thái hiện tại. Type 2 tạo hàng mới với surrogate key, natural/business key, khoảng hiệu lực nửa mở `[from, to)` và cờ `is_current` khi cần giữ lịch sử thuộc tính. Trong pipeline ETL thực tế, hệ thống thường tra cứu `customer_sk` có hiệu lực tại thời điểm sự kiện và lưu thẳng surrogate key đó vào bảng fact để truy vấn BI chỉ cần equi-join nhanh; chỉ dùng as-of range join `[from, to)` khi tra cứu lúc tải hoặc xử lý dữ liệu đến muộn. Luôn kiểm tra không có hai khoảng hiệu lực chồng lấn cho cùng business key.",
          "sourceIds": [
            "enrich.p1.warehouse.scd",
            "demo.kimball.techniques"
          ],
          "outcomeIds": [
            "data-wh.outcome.scd2"
          ]
        }
      ],
      "sourceIds": [
        "src.official.spark",
        "enrich.p1.warehouse.star",
        "enrich.p1.warehouse.scd",
        "enrich.p1.lakehouse.delta",
        "demo.kimball.techniques"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.spark",
          "supports": "Bối cảnh engine phân tán Apache Spark và Spark SQL để truy vấn kho dữ liệu và định dạng Lakehouse",
          "coreIdeaIds": [
            "dw.dimensional-modeling",
            "dw.lakehouse-open-formats"
          ]
        },
        {
          "sourceId": "enrich.p1.warehouse.star",
          "supports": "Thiết kế Star Schema, bảng Fact/Dimension và so sánh với Snowflake Schema",
          "coreIdeaIds": [
            "dw.dimensional-modeling"
          ]
        },
        {
          "sourceId": "demo.kimball.techniques",
          "supports": "Chuẩn Kimball về khai báo grain, role-playing dimensions, additive/semi-additive measures và SCD Type 2",
          "coreIdeaIds": [
            "dw.dimensional-modeling",
            "data-warehousing-modeling.idea.scd2"
          ]
        },
        {
          "sourceId": "enrich.p1.warehouse.scd",
          "supports": "Cấu trúc SCD Type 2 với surrogate key, khoảng hiệu lực [from, to) và kiểm soát overlap",
          "coreIdeaIds": [
            "data-warehousing-modeling.idea.scd2"
          ]
        },
        {
          "sourceId": "enrich.p1.lakehouse.delta",
          "supports": "Giao dịch ACID trên Parquet, snapshot log và giới hạn retention/VACUUM của Lakehouse time travel",
          "coreIdeaIds": [
            "dw.lakehouse-open-formats"
          ]
        }
      ],
      "examples": [
        {
          "title": "Star Schema với grain order_line và role-playing dimension dim_date",
          "explanation": "Bảng `fact_order_line` có grain rõ là từng dòng hàng (`order_id, line_no`) và tham chiếu cùng bảng `dim_date` cho cả ngày đặt (`order_date_key`) lẫn ngày giao (`ship_date_key`) thông qua hai alias `od` và `sd`.",
          "language": "sql",
          "code": "SELECT\n  od.calendar_month AS order_month,\n  sd.calendar_month AS ship_month,\n  SUM(f.line_amount) AS revenue,\n  COUNT(*) AS line_count\nFROM fact_order_line f\nJOIN dim_date od ON f.order_date_key = od.date_key\nJOIN dim_date sd ON f.ship_date_key = sd.date_key\nGROUP BY od.calendar_month, sd.calendar_month;",
          "expectedResult": "Mỗi dòng đơn hàng được đếm đúng một lần bất kể đặt và giao ở cùng tháng hay khác tháng; `dim_date` không cần nhân bản thành hai bảng vật lý riêng."
        },
        {
          "title": "Tra cứu surrogate key khi nạp ETL (as-of join) để bảo toàn vùng lịch sử",
          "explanation": "Khách chuyển từ Bắc sang Nam ngày 2026-06-01. Trong pipeline ETL nạp `fact_order_line`, ta dùng as-of range join `[valid_from, valid_to)` để tìm đúng `customer_sk` tại thời điểm `sold_at` và ghi vào fact; các truy vấn BI về sau chỉ cần equi-join theo `customer_sk`.",
          "language": "sql",
          "code": "WITH dim(customer_sk, customer_id, region, valid_from, valid_to) AS (VALUES\n  (101, 1, 'Bac', DATE '2026-01-01', DATE '2026-06-01'),\n  (102, 1, 'Nam', DATE '2026-06-01', DATE '2027-01-01')),\nfact_staging(order_id, customer_id, sold_at, amount) AS (VALUES\n  (5001, 1, DATE '2026-05-31', 100),\n  (5002, 1, DATE '2026-06-01', 200)),\nloaded_fact AS (\n  SELECT f.order_id, d.customer_sk, f.amount\n  FROM fact_staging f\n  JOIN dim d ON f.customer_id = d.customer_id\n   AND f.sold_at >= d.valid_from AND f.sold_at < d.valid_to\n)\nSELECT d.region, SUM(lf.amount) AS revenue\nFROM loaded_fact lf\nJOIN dim d ON lf.customer_sk = d.customer_sk\nGROUP BY d.region ORDER BY d.region;",
          "expectedResult": "Bac=100 (khớp `customer_sk=101`), Nam=200 (khớp `customer_sk=102`). Khoảng nửa mở `[from, to)` giúp ngày ranh giới 2026-06-01 chỉ khớp đúng một phiên bản; sau bước ETL, BI query chỉ equi-join theo `customer_sk`."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "data-warehousing-modeling.review.1",
          "prompt": "Fact grain phải trả lời câu hỏi nào?",
          "answer": "Một row biểu diễn event/observation nào.",
          "explanation": "Measures/dimensions phải phù hợp cùng grain.",
          "coreIdeaIds": [
            "dw.dimensional-modeling"
          ]
        },
        {
          "id": "data-warehousing-modeling.review.2",
          "prompt": "Measure tổng order và số dòng order đặt ở grain nào?",
          "answer": "Không nên trộn header-level và line-level measures nếu chưa định nghĩa grain/join behavior.",
          "explanation": "Nếu join lẫn grain có thể double-count.",
          "options": [
            "Luôn đặt cả tổng đơn hàng lặp lại trên mọi dòng order_line rồi gọi `SUM()`",
            "Không nên trộn header-level và line-level measures nếu chưa định nghĩa grain/join behavior.",
            "Dùng `SELECT DISTINCT` ở mọi dashboard BI là đủ khắc phục",
            "Bỏ hẳn khóa ngoại giữa order và order_line"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "dw.dimensional-modeling"
          ]
        },
        {
          "id": "data-warehousing-modeling.review.3",
          "prompt": "SCD2 làm gì khi phân khúc customer đổi?",
          "answer": "Đóng hiệu lực version cũ và thêm row version mới với date range/current indicator.",
          "explanation": "Fact lịch sử join đúng surrogate key theo thời điểm.",
          "coreIdeaIds": [
            "data-warehousing-modeling.idea.scd2"
          ]
        },
        {
          "id": "data-warehousing-modeling.review.4",
          "prompt": "Star schema luôn chạy nhanh nhất không?",
          "answer": "Không; giảm joins và dễ dùng BI nhưng hiệu năng tùy engine, data shape, workload.",
          "explanation": "So với snowflake bằng query representative.",
          "coreIdeaIds": [
            "dw.dimensional-modeling"
          ]
        },
        {
          "id": "data-warehousing-modeling.review.5",
          "prompt": "Fact cũ nên join dimension version hiện tại hay thời điểm fact?",
          "answer": "Theo yêu cầu historical reporting thường join dimension version có hiệu lực tại thời điểm fact.",
          "explanation": "Current-state report là query khác, cần nêu semantics.",
          "coreIdeaIds": [
            "data-warehousing-modeling.idea.scd2"
          ]
        },
        {
          "id": "data-warehousing-modeling.review.scd",
          "prompt": "Vì sao tính năng Time Travel của Delta Lake hay Iceberg không thể thay thế bảng SCD Type 2 để báo cáo phân khúc khách hàng 2 năm trước?",
          "answer": "Vì Time Travel phục vụ lịch sử snapshot vật lý ngắn hạn và sẽ mất sau khi `VACUUM` xóa file cũ quá retention window, còn SCD Type 2 lưu lịch sử nghiệp vụ bền vững trong schema.",
          "explanation": "Time Travel trả về trạng thái toàn bảng ở thời điểm lưu trữ cũ phục vụ rollback/audit kỹ thuật, không gắn từng giao dịch với thuộc tính nghiệp vụ biến thiên lâu dài như SCD2.",
          "options": [
            "Vì Delta Lake và Iceberg không hỗ trợ đọc file Parquet",
            "Vì Time Travel phục vụ lịch sử snapshot vật lý ngắn hạn và sẽ mất sau khi `VACUUM` xóa file cũ quá retention window, còn SCD Type 2 lưu lịch sử nghiệp vụ bền vững trong schema.",
            "Vì Time Travel chỉ đọc được dữ liệu trong vòng 24 giờ gần nhất",
            "Vì SCD Type 2 tự động xóa dữ liệu cũ hơn 30 ngày"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "dw.lakehouse-open-formats",
            "data-warehousing-modeling.idea.scd2"
          ]
        },
        {
          "id": "data-warehousing-modeling.review.grain",
          "prompt": "Vì sao trong Star Schema, bảng fact thường lưu trực tiếp `customer_sk` (surrogate key đã tra cứu lúc ETL) thay vì chỉ lưu `customer_id` rồi chạy range join `[valid_from, valid_to)` ở mọi truy vấn BI?",
          "answer": "Để chốt cố định phiên bản dimension tại thời điểm sự kiện và giúp mọi truy vấn BI chỉ cần equi-join đơn giản, nhanh hơn nhiều so với range join lặp lại.",
          "explanation": "Range join `sold_at >= valid_from AND sold_at < valid_to` thực hiện một lần lúc nạp ETL (hoặc tái xử lý khi late-arriving data) thay vì lặp lại ở hàng trăm báo cáo BI.",
          "options": [
            "Vì SQL không hỗ trợ toán tử `>=` và `<` trong điều kiện JOIN",
            "Vì surrogate key chiếm nhiều bộ nhớ hơn nên giảm được kích thước ổ đĩa",
            "Để chốt cố định phiên bản dimension tại thời điểm sự kiện và giúp mọi truy vấn BI chỉ cần equi-join đơn giản, nhanh hơn nhiều so với range join lặp lại.",
            "Để bắt buộc mọi báo cáo BI chỉ hiển thị trạng thái hiện tại của khách hàng"
          ],
          "correctOption": 2,
          "coreIdeaIds": [
            "data-warehousing-modeling.idea.scd2"
          ]
        },
        {
          "id": "data-warehousing-modeling.demo.review.1",
          "prompt": "Fact bán hàng nên có grain gì?",
          "answer": "Ví dụ một dòng trên mỗi order_line đã chốt; ghi rõ trước khi chọn measures và dimensions.",
          "explanation": "Một order có nhiều dòng; đổi grain không kiểm soát sẽ nhân tổng doanh thu.",
          "coreIdeaIds": [
            "dw.dimensional-modeling"
          ]
        },
        {
          "id": "data-warehousing-modeling.demo.review.2",
          "prompt": "Có cộng số dư tài khoản cuối ngày qua các ngày được không?",
          "answer": "Thường không; số dư là measure semi-additive theo thời gian.",
          "explanation": "Có thể cộng giữa các tài khoản cùng thời điểm, nhưng cần định nghĩa snapshot và đơn vị tiền.",
          "options": [
            "Có, số dư tài khoản luôn là measure additive hoàn toàn qua mọi chiều",
            "Thường không; số dư là measure semi-additive theo thời gian.",
            "Không bao giờ cộng được ngay cả giữa hai tài khoản khác nhau trong cùng một ngày",
            "Có thể cộng nếu chuyển sang Snowflake Schema"
          ],
          "correctOption": 1,
          "coreIdeaIds": [
            "dw.dimensional-modeling"
          ]
        },
        {
          "id": "data-warehousing-modeling.demo.review.3",
          "prompt": "Trong `fact_order_line` cần phân tích theo cả ngày đặt hàng (`order_date`) lẫn ngày giao hàng (`ship_date`), thiết kế nào trong Star Schema tránh lặp bảng dimension?",
          "answer": "Dùng một bảng `dim_date` duy nhất đóng vai trò role-playing dimension, được fact tham chiếu qua hai khóa ngoại `order_date_key` và `ship_date_key`.",
          "explanation": "Khi truy vấn SQL, ta join `dim_date` hai lần với hai alias khác nhau (`od`, `sd`) hoặc tạo view tách tên cột cho công cụ BI.",
          "coreIdeaIds": [
            "dw.dimensional-modeling"
          ]
        },
        {
          "id": "data-warehousing-modeling.demo.review.4",
          "prompt": "Khoảng SCD2 nên dùng điều kiện join nào?",
          "answer": "event_time >= valid_from AND event_time < valid_to, với quy ước cho phiên bản đang mở.",
          "explanation": "Khoảng nửa mở tránh một event khớp cả phiên bản cũ lẫn mới tại ranh giới.",
          "coreIdeaIds": [
            "data-warehousing-modeling.idea.scd2"
          ]
        },
        {
          "id": "data-warehousing-modeling.demo.review.5",
          "prompt": "Join hai fact tables trực tiếp theo customer_id nguy hiểm ở đâu?",
          "answer": "Nhiều dòng mỗi phía tạo fan-out; aggregate từng fact về grain chung trước khi join.",
          "explanation": "Khóa khách không làm hai tập giao dịch có cùng grain.",
          "coreIdeaIds": [
            "dw.dimensional-modeling"
          ]
        },
        {
          "id": "data-warehousing-modeling.demo.review.6",
          "prompt": "Hai phiên bản SCD2 cùng hiệu lực cho một customer gây gì?",
          "answer": "Một fact có thể khớp hai dimension rows và bị nhân.",
          "explanation": "Cần kiểm tra overlap và policy duy nhất cho active version.",
          "coreIdeaIds": [
            "data-warehousing-modeling.idea.scd2"
          ]
        },
        {
          "id": "data-warehousing-modeling.demo.review.7",
          "prompt": "Lưu Parquet trên object storage đã là lakehouse ACID chưa?",
          "answer": "Chưa; cần table format, metadata và engine hỗ trợ transaction semantics cụ thể.",
          "explanation": "Định dạng file cột không tự cung cấp commit, schema evolution hay concurrent writer control.",
          "coreIdeaIds": [
            "dw.lakehouse-open-formats"
          ]
        },
        {
          "id": "data-warehousing-modeling.demo.review.8",
          "prompt": "Surrogate key của dimension có thay natural key nghiệp vụ không?",
          "answer": "Không; surrogate key định danh một row/version, natural key vẫn cần để nhận diện thực thể từ nguồn.",
          "explanation": "SCD2 có nhiều surrogate keys cho cùng natural key qua thời gian.",
          "coreIdeaIds": [
            "data-warehousing-modeling.idea.scd2"
          ]
        },
        {
          "id": "data-warehousing-modeling.demo.review.9",
          "prompt": "Fact đến trước dimension có thể xử lý thế nào?",
          "answer": "Dùng unknown/inferred member theo policy rồi đối soát và cập nhật liên kết.",
          "explanation": "Bỏ fact hoặc gán ngẫu nhiên phiên bản dimension làm mất hoặc sai doanh thu.",
          "coreIdeaIds": [
            "data-warehousing-modeling.idea.scd2"
          ]
        },
        {
          "id": "data-warehousing-modeling.demo.review.10",
          "prompt": "Đổi định nghĩa active user nên chỉ sửa dashboard không?",
          "answer": "Không; version metric, kiểm tra nguồn và grain, ghi ngày hiệu lực và ảnh hưởng lịch sử.",
          "explanation": "Semantic consistency cần hợp đồng dùng chung giữa pipeline và các báo cáo.",
          "coreIdeaIds": [
            "dw.dimensional-modeling"
          ]
        }
      ],
      "practice": [
        {
          "id": "data-warehousing-modeling.demo.practice",
          "title": "Thiết kế Star Schema (fact_order_line, dim_customer_scd2, dim_date), kiểm tra overlap và truy vấn lịch sử",
          "instructions": "Tạo mô hình Star Schema gồm `dim_date`, `dim_customer_scd2` (`customer_sk`, `customer_id`, `region`, `valid_from`, `valid_to`, `is_current`) và `fact_order_line` (`order_id`, `line_no`, `customer_sk`, `order_date_key`, `ship_date_key`, `line_amount`). Sau đó viết 2 truy vấn: (1) kiểm tra chất lượng bảo đảm không có hai dòng SCD2 nào cho cùng `customer_id` bị chồng lấn khoảng hiệu lực (`a.valid_from < b.valid_to AND b.valid_from < a.valid_to`) hoặc có hơn 1 bản ghi `is_current = true`; (2) truy vấn doanh thu lịch sử theo `region` và tháng `order_date` không làm nhân bản số đo, kèm ghi chú lý do không thay thế SCD2 bằng Lakehouse time travel sau `VACUUM`.",
          "sourceIds": [
            "src.official.spark",
            "enrich.p1.warehouse.star",
            "enrich.p1.warehouse.scd",
            "enrich.p1.lakehouse.delta",
            "demo.kimball.techniques"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Mô hình hóa Kho dữ liệu: Star Schema, Snowflake Schema và Data Lakehouse",
      "sourceIds": [
        "src.official.spark",
        "enrich.p1.warehouse.star",
        "enrich.p1.warehouse.scd",
        "enrich.p1.lakehouse.delta",
        "demo.kimball.techniques"
      ],
      "accessedAt": "2026-12-04",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-12-04; linked Kimball Dimensional Modeling Techniques and contrasted SCD2 vs Lakehouse time travel",
      "editorId": "nexedu.knowledge-demo-enrichment"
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
          "description": "Nhận biết dấu hiệu learning rate không phù hợp trong quá trình tối ưu hóa."
        },
        {
          "id": "deep-learning-fundamentals.outcome.4",
          "description": "Dùng validation để nhận biết overfitting và giữ test độc lập khỏi quyết định huấn luyện."
        }
      ],
      "coreIdeas": [
        {
          "id": "dl.network",
          "title": "Biểu diễn bằng các layer",
          "explanation": "Neural network ghép layer để biến input thành output; layer tuyến tính tính z = Wx + b, activation phi tuyến như ReLU tạo khả năng biểu diễn quan hệ phi tuyến. Nếu chỉ ghép layer tuyến tính mà không activation, kết quả vẫn là một phép biến đổi tuyến tính. Parameters được học từ data, hyperparameters như số layer/channels do thiết kế/chọn bằng validation. Phù hợp dữ liệu nhiều và cấu trúc phức tạp, nhưng tăng compute và khó giải thích; thử baseline đơn giản trước. Kiểm tra shape/dtype và chuẩn hóa dữ liệu theo training pipeline, không giả định model tự sửa input sai.",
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
          "explanation": "Loss định lượng sai khác giữa prediction và target để optimizer có tín hiệu cập nhật: MSE thường dùng cho regression, cross-entropy cho classification theo giả thiết output/target đúng. Loss cần khả vi theo parameters trên đường tối ưu; metric nghiệp vụ có thể không khả vi và dùng để đánh giá riêng. Loss giảm không chứng minh model hữu ích nếu labels sai, class imbalance hoặc mục tiêu không khớp chi phí lỗi. Đặt preprocessing/output activation đúng theo API loss, vì một số loss nhận logits và tự thực hiện phép biến đổi ổn định số; không áp sigmoid/softmax hai lần.",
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
          "explanation": "Forward pass tính prediction rồi loss; backpropagation dùng chain rule để tính gradient theo parameters, optimizer dùng gradient cập nhật trọng số. Trong PyTorch, autograd theo dõi phép toán khi graph cần gradient; cần reset/zero gradient theo bước vì gradient thường tích lũy. Vanishing/exploding gradient làm học khó; kiểm tra data scale, initialization, activation và loss trước khi dùng clipping. Gradient không phải độ quan trọng nghiệp vụ của feature. eval mode và tắt gradient là hai quyết định khác: eval đổi hành vi dropout/batchnorm, no_grad giảm tracking khi inference.",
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
          "explanation": "Train loss giảm không chứng minh tổng quát hóa. Tách train/validation/test, dùng validation để chọn checkpoint, giữ test độc lập cho đánh giá cuối; regularization/augmentation/early stopping là lựa chọn cần đo. Ví dụ: theo dõi gap train-validation. Trade-off: validation hỗ trợ tuning nhưng lặp tuning có thể overfit chính validation.",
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
            "deep-learning-fundamentals.outcome.3"
          ]
        }
      ],
      "sourceIds": [
        "src.learn.dl-mlp",
        "src.pytorch",
        "src.learn.dl-generalization"
      ],
      "granularityRationale": "Biểu diễn, mục tiêu, tối ưu bằng gradient, generalization và compute tạo thành gói thống nhất về huấn luyện neural network. Họ kiến trúc và hệ phân tán chỉ thành gói chuyên sâu khi có phạm vi riêng.",
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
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
      ],
      "examples": [
        {
          "title": "Phân loại ảnh: kiểm tra trước khi tăng số layer",
          "explanation": "Tách train/validation/test theo nguồn thu thập để tránh gần-trùng. So loss train/validation cùng metric theo lớp; nếu train tốt nhưng validation kém, kiểm leakage, data augmentation và regularization. Dùng eval mode khi đánh giá, không tối ưu hyperparameter trên test; giữ baseline để biết compute thêm có tạo giá trị."
        }
      ],
      "reviewQuestions": [
        {
          "id": "deep-learning-fundamentals.review.1",
          "prompt": "Backpropagation và optimizer có cùng nhiệm vụ không?",
          "answer": "Backprop tính gradients; optimizer dùng gradients để cập nhật parameters.",
          "explanation": "Tách lỗi gradient khỏi update rule.",
          "coreIdeaIds": [
            "dl.gradients"
          ]
        },
        {
          "id": "deep-learning-fundamentals.review.2",
          "prompt": "Training loss giảm còn validation loss tăng gợi ý gì?",
          "answer": "Overfitting hoặc phân phối train/validation khác nhau; cần điều tra.",
          "explanation": "Không quyết model bằng train loss riêng.",
          "coreIdeaIds": [
            "dl.generalize"
          ]
        },
        {
          "id": "deep-learning-fundamentals.review.3",
          "prompt": "Vì sao không dùng test set để chọn checkpoint?",
          "answer": "Repeated selection leaks test information làm đánh giá cuối optimistic.",
          "explanation": "Dùng validation cho selection, test giữ độc lập.",
          "coreIdeaIds": [
            "dl.generalize"
          ]
        },
        {
          "id": "deep-learning-fundamentals.review.4",
          "prompt": "Learning rate quá lớn có dấu hiệu nào?",
          "answer": "Loss dao động/tăng/diverge có thể xuất hiện.",
          "explanation": "Data/implementation lỗi cũng có thể gây tương tự; chẩn đoán thêm.",
          "coreIdeaIds": [
            "dl.compute"
          ]
        },
        {
          "id": "deep-learning-fundamentals.review.5",
          "prompt": "Batch size lớn có thể đổi điều gì ngoài memory use?",
          "answer": "Gradient noise, throughput, optimization/generalization behavior và learning-rate needs.",
          "explanation": "Cân bằng theo validation evidence.",
          "coreIdeaIds": [
            "dl.compute"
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
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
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
          "description": "Thiết lập SCA gate theo severity và policy, có triage/ngoại lệ được quản lý thay vì suy CVE đồng nghĩa exploit."
        },
        {
          "id": "devsecops.outcome.secret-leak",
          "description": "Dùng hook và CI để phát hiện, triage secret leak và dependency advisory; revoke/rotate credential đã lộ và xử lý lỗ hổng theo severity cùng policy."
        }
      ],
      "coreIdeas": [
        {
          "id": "devsecops.shift-left",
          "title": "Tự động hóa security checks tạo feedback sớm",
          "explanation": "Shift-left đưa kiểm tra bảo mật sớm vào development/CI: SAST phân tích source, SCA đối chiếu dependency với advisory, secret scanning tìm credential. Mỗi công cụ có false positive và phần không nhìn thấy, như policy ownership ở runtime. Gate cần mức severity, khả năng khai thác, remediation owner và ngoại lệ có hạn; không chỉ thêm scanner rồi mặc định an toàn. Pre-commit hook giúp feedback sớm nhưng có thể bị bỏ qua, nên giữ kiểm tra phía CI/server.",
          "sourceIds": [
            "src.official.owasp-top10",
            "enrich.p1.devsecops.sast"
          ],
          "outcomeIds": [
            "devsecops.outcome.sca"
          ]
        },
        {
          "id": "devsecops.dependency-vulnerabilities",
          "title": "Dependency cần inventory, triage và update có kiểm soát",
          "explanation": "Dependency trực tiếp/gián tiếp đưa code ngoài vào artifact; SBOM/lockfile giúp nhận diện version. SCA đối chiếu advisory đã biết, không chứng minh exploitability hoặc phát hiện mọi mã độc. Triage xem component được ship/use, reachability, exposure và fix. Trade-off: patch nhanh giảm exposure nhưng có compatibility risk cần test.",
          "sourceIds": [
            "src.official.owasp-top10"
          ],
          "outcomeIds": [
            "devsecops.outcome.secret-leak",
            "devsecops.outcome.sca"
          ]
        }
      ],
      "sourceIds": [
        "src.official.owasp-top10",
        "enrich.p1.devsecops.sast"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.owasp-top10",
          "supports": "Tự động hóa security checks tạo feedback sớm; Dependency cần inventory, triage và update có kiểm soát",
          "coreIdeaIds": [
            "devsecops.shift-left",
            "devsecops.dependency-vulnerabilities"
          ]
        },
        {
          "sourceId": "enrich.p1.devsecops.sast",
          "supports": "Tự động hóa security checks tạo feedback sớm",
          "coreIdeaIds": [
            "devsecops.shift-left"
          ]
        }
      ],
      "examples": [
        {
          "title": "Tình huống áp dụng",
          "explanation": "SCA phát hiện advisory trong dependency gián tiếp; owner xác nhận version được ship/use, nâng lockfile, chạy regression và ghi exception có hạn nếu chưa sửa được."
        }
      ],
      "reviewQuestionRationale": "Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống, nhận diện failure mode, cân nhắc đánh đổi và đề xuất kiểm chứng; đáp án gắn với core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "devsecops-pipeline.review.1",
          "prompt": "SAST khác DAST ở input nào?",
          "answer": "SAST phân tích source/artifacts không cần chạy app; DAST gửi request tới app đang chạy.",
          "explanation": "Chúng phủ các lớp khác nhau.",
          "coreIdeaIds": [
            "devsecops.shift-left"
          ]
        },
        {
          "id": "devsecops-pipeline.review.2",
          "prompt": "SCA phát hiện CVE critical có luôn chứng minh app exploitable?",
          "answer": "Không; cần xem affected version, usage/reachability, exposure và fix availability.",
          "explanation": "Severity là tín hiệu cần triage.",
          "coreIdeaIds": [
            "devsecops.dependency-vulnerabilities"
          ]
        },
        {
          "id": "devsecops-pipeline.review.3",
          "prompt": "Secret scanner pre-commit bỏ sót credential encoded thì lớp nào còn lại?",
          "answer": "Remote/CI scanning, secret store controls, least privilege và rotation/monitoring.",
          "explanation": "Không một scanner nào bảo đảm phát hiện mọi secret.",
          "coreIdeaIds": [
            "devsecops.shift-left"
          ]
        },
        {
          "id": "devsecops-pipeline.review.4",
          "prompt": "“80-90% code là dependency bên ngoài” có nên dùng làm fact phổ quát?",
          "answer": "Không nếu không nêu nghiên cứu/phạm vi/phương pháp; tỷ lệ phụ thuộc ecosystem và cách tính.",
          "explanation": "Cần inventory/SBOM cụ thể để mô tả dependency của dự án.",
          "coreIdeaIds": [
            "devsecops.dependency-vulnerabilities"
          ]
        },
        {
          "id": "devsecops-pipeline.review.5",
          "prompt": "Sửa lỗi sớm có nghĩa bỏ runtime security monitoring không?",
          "answer": "Không; shift-left bổ sung feedback sớm, runtime controls/phát hiện vẫn cần.",
          "explanation": "Không có cơ sở để hứa một hệ số tiết kiệm chung như “gấp trăm lần”.",
          "coreIdeaIds": [
            "devsecops.shift-left"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Tích hợp Bảo mật vào CI/CD: SAST, DAST, SCA và Quản lý Secret",
      "sourceIds": [
        "src.official.owasp-top10",
        "enrich.p1.devsecops.sast"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  }
];
