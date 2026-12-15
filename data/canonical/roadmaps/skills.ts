import type { Roadmap } from '../../../packages/types/src/roadmap.js';

const ALL_RAW_SKILL_ROADMAPS: Roadmap[] = [
  {
    "id": "roadmap.angular",
    "slug": "angular",
    "title": "Angular",
    "description": "Lộ trình Angular hiện đại: Standalone Components, Signals, RxJS Reactive Streams, Dependency Injection và Typed Forms.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Angular"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.angular",
          "description": "Lộ trình Angular hiện đại: Standalone Components, Signals, RxJS Reactive Streams, Dependency Injection và Typed Forms."
        }
      ]
    },
    "groups": [
      {
        "id": "ng-components",
        "title": "Standalone Components và Signals",
        "order": 0
      },
      {
        "id": "ng-reactive",
        "title": "RxJS Streams và Dependency Injection",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.ng.ts",
        "itemId": "typescript-fundamentals",
        "groupId": "ng-components",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Angular được xây dựng hoàn toàn bằng TypeScript."
      },
      {
        "id": "sk.ng.core",
        "itemId": "angular-architecture-signals",
        "groupId": "ng-components",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Standalone components, Signals phản ứng hạt mịn."
      },
      {
        "id": "sk.ng.rxjs",
        "itemId": "angular-rxjs-services",
        "groupId": "ng-reactive",
        "order": 10,
        "importance": "REQUIRED",
        "context": "RxJS Observables, pipe operators và hierarchical DI."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.ng.r1",
        "fromPlacementId": "sk.ng.ts",
        "toPlacementId": "sk.ng.core",
        "type": "PREREQUISITE",
        "reason": "Bắt buộc thành thạo TypeScript trước khi học Angular."
      },
      {
        "id": "sk.ng.r2",
        "fromPlacementId": "sk.ng.core",
        "toPlacementId": "sk.ng.rxjs",
        "type": "PREREQUISITE",
        "reason": "Nắm cấu trúc component trước khi tích hợp luồng dữ liệu RxJS."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.typescript",
        "reason": "Củng cố nền tảng TypeScript chuyên sâu."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "typescript-fundamentals",
          "topic": "Nền tảng TypeScript",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "typescript-fundamentals.outcome.1",
              "description": "Đọc và viết kiểu structural hữu ích",
              "scopeOutcomeIds": [
                "scope.angular"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "typescript-fundamentals",
                  "outcomeId": "typescript-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "ts.structural"
                  ],
                  "resourceIds": [
                    "resource.src.typescript"
                  ]
                }
              ]
            },
            {
              "id": "typescript-fundamentals.outcome.2",
              "description": "Narrow union trước khi dùng trường riêng của từng biến thể",
              "scopeOutcomeIds": [
                "scope.angular"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "typescript-fundamentals",
                  "outcomeId": "typescript-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "ts.unions"
                  ],
                  "resourceIds": [
                    "resource.src.typescript"
                  ]
                }
              ]
            },
            {
              "id": "typescript-fundamentals.outcome.3",
              "description": "Dùng generic khi hành vi thực sự dùng lại giữa nhiều kiểu",
              "scopeOutcomeIds": [
                "scope.angular"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "typescript-fundamentals",
                  "outcomeId": "typescript-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "ts.generics"
                  ],
                  "resourceIds": [
                    "resource.src.typescript-generics"
                  ]
                }
              ]
            },
            {
              "id": "typescript-fundamentals.outcome.4",
              "description": "Xác thực dữ liệu không tin cậy lúc chạy",
              "scopeOutcomeIds": [
                "scope.angular"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "typescript-fundamentals",
                  "outcomeId": "typescript-fundamentals.outcome.4",
                  "coreIdeaIds": [
                    "ts.runtime",
                    "ts.modules"
                  ],
                  "resourceIds": [
                    "resource.src.typescript"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "angular-architecture-signals",
          "topic": "Kiến trúc Angular hiện đại: Standalone Components và Signals",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "angular-signals.outcome.signals",
              "description": "Quản lý trạng thái component phản ứng tức thì không cần kích hoạt Zone.js bừa bãi.",
              "scopeOutcomeIds": [
                "scope.angular"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "angular-architecture-signals",
                  "outcomeId": "angular-signals.outcome.signals",
                  "coreIdeaIds": [
                    "angular.signals"
                  ],
                  "resourceIds": [
                    "resource.src.official.angular"
                  ]
                }
              ]
            },
            {
              "id": "angular-signals.outcome.standalone",
              "description": "Tổ chức ứng dụng Angular tinh gọn bằng Standalone components và lazy-loaded routes.",
              "scopeOutcomeIds": [
                "scope.angular"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "angular-architecture-signals",
                  "outcomeId": "angular-signals.outcome.standalone",
                  "coreIdeaIds": [
                    "angular.standalone-revolution"
                  ],
                  "resourceIds": [
                    "resource.src.official.angular"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "angular-rxjs-services",
          "topic": "Angular RxJS, Dependency Injection & HTTP Services",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "angular-rxjs-services.out.1",
              "description": "Vận dụng thành thạo RxJS để xử lý các luồng sự kiện và dữ liệu bất đồng bộ phức tạp trong ứng dụng web.",
              "scopeOutcomeIds": [
                "scope.angular"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "angular-rxjs-services",
                  "outcomeId": "angular-rxjs-services.out.1",
                  "coreIdeaIds": [
                    "angular-rxjs-services.idea.rxjs"
                  ],
                  "resourceIds": [
                    "resource.src.official.angular"
                  ]
                }
              ]
            },
            {
              "id": "angular-rxjs-services.out.2",
              "description": "Tổ chức dịch vụ backend-client an toàn với kiến trúc DI và HttpInterceptors chuẩn mực.",
              "scopeOutcomeIds": [
                "scope.angular"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "angular-rxjs-services",
                  "outcomeId": "angular-rxjs-services.out.2",
                  "coreIdeaIds": [
                    "angular-rxjs-services.idea.interceptors"
                  ],
                  "resourceIds": [
                    "resource.src.official.angular"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.ansible",
    "slug": "ansible",
    "title": "Ansible",
    "description": "Lộ trình Quản lý Cấu hình tự động với Ansible: Kiến trúc Agentless qua SSH, YAML Playbooks, Modules, Roles, Handlers và Ansible Vault.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Ansible"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.ansible",
          "description": "Lộ trình Quản lý Cấu hình tự động với Ansible: Kiến trúc Agentless qua SSH, YAML Playbooks, Modules, Roles, Handlers và Ansible Vault."
        }
      ]
    },
    "groups": [
      {
        "id": "ansible-core",
        "title": "Kiến trúc Agentless và Viết Playbook",
        "order": 0
      },
      {
        "id": "ansible-roles",
        "title": "Đóng gói Roles và Quản lý Secret",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.ans.linux",
        "itemId": "linux-fundamentals",
        "groupId": "ansible-core",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Quản trị máy chủ Linux và kết nối an toàn qua SSH."
      },
      {
        "id": "sk.ans.core",
        "itemId": "ansible-playbooks-tasks",
        "groupId": "ansible-core",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Cú pháp YAML playbook, tính idempotent và modules."
      },
      {
        "id": "sk.ans.roles",
        "itemId": "ansible-roles-vault",
        "groupId": "ansible-roles",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Cấu trúc thư mục Roles và mã hóa bí mật với Vault."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.ans.r1",
        "fromPlacementId": "sk.ans.linux",
        "toPlacementId": "sk.ans.core",
        "type": "PREREQUISITE",
        "reason": "Quản trị Linux là nền tảng bắt buộc để vận hành Ansible."
      },
      {
        "id": "sk.ans.r2",
        "fromPlacementId": "sk.ans.core",
        "toPlacementId": "sk.ans.roles",
        "type": "PREREQUISITE",
        "reason": "Nắm cách viết task trước khi đóng gói thành Role chuẩn."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.linux",
        "reason": "Ôn tập quản trị người dùng và quyền hạn Linux."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "linux-fundamentals",
          "topic": "Nền tảng Linux",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "linux-fundamentals.outcome.1",
              "description": "Ưu tiên dừng êm thấm và kiểm tra log khi tiến trình thoát bất ngờ.",
              "scopeOutcomeIds": [
                "scope.ansible"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "linux-fundamentals",
                  "outcomeId": "linux-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "linux-fundamentals.process"
                  ],
                  "resourceIds": [
                    "resource.src.linux-ps",
                    "resource.src.linux-signal"
                  ]
                }
              ]
            },
            {
              "id": "linux-fundamentals.outcome.2",
              "description": "Chỉ cấp quyền tối thiểu cần thiết và xác minh tài khoản mà tiến trình thực sự sử dụng.",
              "scopeOutcomeIds": [
                "scope.ansible"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "linux-fundamentals",
                  "outcomeId": "linux-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "linux-fundamentals.permissions"
                  ],
                  "resourceIds": [
                    "resource.src.linux-ps",
                    "resource.src.linux-chmod"
                  ]
                }
              ]
            },
            {
              "id": "linux-fundamentals.outcome.3",
              "description": "Kiểm tra cấu hình và kết nối mà không làm lộ dữ liệu bộ phân giải riêng tư.",
              "scopeOutcomeIds": [
                "scope.ansible"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "linux-fundamentals",
                  "outcomeId": "linux-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "linux-fundamentals.network"
                  ],
                  "resourceIds": [
                    "resource.src.linux-ip",
                    "resource.src.linux-resolv"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "ansible-playbooks-tasks",
          "topic": "Tự động hóa cấu hình máy chủ với Ansible Playbooks",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "ansible.outcome.playbook",
              "description": "Viết Playbook tự động hóa việc triển khai máy chủ web Nginx từ trạng thái trắng tinh chỉ trong một bước.",
              "scopeOutcomeIds": [
                "scope.ansible"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "ansible-playbooks-tasks",
                  "outcomeId": "ansible.outcome.playbook",
                  "coreIdeaIds": [
                    "ansible.agentless"
                  ],
                  "resourceIds": [
                    "resource.src.official.ansible"
                  ]
                }
              ]
            },
            {
              "id": "ansible.outcome.idempotent",
              "description": "Đảm bảo các tác vụ cấu hình mang tính Idempotent: chỉ thực hiện thay đổi khi trạng thái máy chủ chưa khớp với khai báo.",
              "scopeOutcomeIds": [
                "scope.ansible"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "ansible-playbooks-tasks",
                  "outcomeId": "ansible.outcome.idempotent",
                  "coreIdeaIds": [
                    "ansible.idempotency-principle"
                  ],
                  "resourceIds": [
                    "resource.src.official.ansible"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "ansible-roles-vault",
          "topic": "Ansible Roles & Bảo mật Bí mật với Ansible Vault",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "ansible-roles-vault.out.1",
              "description": "Xây dựng kho mã tự động hóa có thể tái sử dụng cao, sạch sẽ và tuân thủ kiến trúc thư mục chuẩn Ansible.",
              "scopeOutcomeIds": [
                "scope.ansible"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "ansible-roles-vault",
                  "outcomeId": "ansible-roles-vault.out.1",
                  "coreIdeaIds": [
                    "ansible-roles-vault.idea.roles"
                  ],
                  "resourceIds": [
                    "resource.src.official.ansible"
                  ]
                }
              ]
            },
            {
              "id": "ansible-roles-vault.out.2",
              "description": "Lưu trữ an toàn các bí mật nhạy cảm trực tiếp trong kho mã nguồn Git thông qua mã hóa Vault.",
              "scopeOutcomeIds": [
                "scope.ansible"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "ansible-roles-vault",
                  "outcomeId": "ansible-roles-vault.out.2",
                  "coreIdeaIds": [
                    "ansible-roles-vault.idea.vault"
                  ],
                  "resourceIds": [
                    "resource.src.official.ansible"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.apache-kafka",
    "slug": "apache-kafka",
    "title": "Apache Kafka",
    "description": "Lộ trình nền tảng xử lý dòng sự kiện Apache Kafka: Topics, Partitions, Consumer Groups, Cơ chế Offset Commit, Exact-once Semantics và Kafka Streams.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Apache Kafka"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.apache-kafka",
          "description": "Lộ trình nền tảng xử lý dòng sự kiện Apache Kafka: Topics, Partitions, Consumer Groups, Cơ chế Offset Commit, Exact-once Semantics và Kafka Streams."
        }
      ]
    },
    "groups": [
      {
        "id": "kafka-core",
        "title": "Kiến trúc Phân tán và Phân vùng Partitions",
        "order": 0
      },
      {
        "id": "kafka-consumer",
        "title": "Consumer Groups và Độ bảo đảm Giao nhận",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.kafka.net",
        "itemId": "networking-fundamentals",
        "groupId": "kafka-core",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Hiểu truyền tải socket TCP và phân tán cụm."
      },
      {
        "id": "sk.kafka.core",
        "itemId": "kafka-event-streaming",
        "groupId": "kafka-core",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Append-only log, partitions, replication factor."
      },
      {
        "id": "sk.kafka.cg",
        "itemId": "kafka-consumer-groups-delivery",
        "groupId": "kafka-consumer",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Consumer group rebalance, At-least-once vs Exactly-once."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.kafka.r1",
        "fromPlacementId": "sk.kafka.net",
        "toPlacementId": "sk.kafka.core",
        "type": "PREREQUISITE",
        "reason": "Kiến thức mạng máy tính là nền tảng của cụm phân tán Kafka."
      },
      {
        "id": "sk.kafka.r2",
        "fromPlacementId": "sk.kafka.core",
        "toPlacementId": "sk.kafka.cg",
        "type": "PREREQUISITE",
        "reason": "Nắm cấu trúc partition trước khi lập luận về consumer rebalance."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.system-design",
        "reason": "Xem cách Kafka được sử dụng trong kiến trúc hướng sự kiện (EDA)."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "networking-fundamentals",
          "topic": "Nền tảng mạng máy tính",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "networking-fundamentals.outcome.udp-tcp",
              "description": "So sánh UDP datagram với TCP byte stream có kết nối và không suy ra delivery hoặc application success chỉ từ việc gửi gói.",
              "scopeOutcomeIds": [
                "scope.apache-kafka"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "networking-fundamentals",
                  "outcomeId": "networking-fundamentals.outcome.udp-tcp",
                  "coreIdeaIds": [
                    "network.transport-choice",
                    "network.transport-endpoints"
                  ],
                  "resourceIds": [
                    "resource.network.rfc9293",
                    "resource.network.book.tcp",
                    "resource.network.book.udp",
                    "resource.network.rfc768"
                  ]
                }
              ]
            },
            {
              "id": "networking-fundamentals.outcome.http-versions",
              "description": "Phân biệt semantics HTTP với cách truyền tải HTTP/1.1, HTTP/2 và HTTP/3; không suy ra application behavior chỉ từ phiên bản transport.",
              "scopeOutcomeIds": [
                "scope.apache-kafka"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "networking-fundamentals",
                  "outcomeId": "networking-fundamentals.outcome.http-versions",
                  "coreIdeaIds": [
                    "network.http-versions"
                  ],
                  "resourceIds": [
                    "resource.network.mdnoverview.current",
                    "resource.network.rfc9110"
                  ]
                }
              ]
            },
            {
              "id": "networking-fundamentals.outcome.request-trace",
              "description": "Phân loại dấu hiệu của DNS, route/connect, TLS và HTTP theo thứ tự request, đồng thời ghi lại thời điểm và endpoint đã kiểm tra.",
              "scopeOutcomeIds": [
                "scope.apache-kafka"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "networking-fundamentals",
                  "outcomeId": "networking-fundamentals.outcome.request-trace",
                  "coreIdeaIds": [
                    "network.request-trace",
                    "network.request-diagnosis"
                  ],
                  "resourceIds": [
                    "resource.network.rfc9293",
                    "resource.network.mdnoverview.current",
                    "resource.network.book.overview",
                    "resource.network.book.ipv4-companions",
                    "resource.network.sre.troubleshooting"
                  ]
                }
              ]
            },
            {
              "id": "networking-fundamentals.outcome.layers",
              "description": "Lần theo một request qua link, IP, transport và application; xác định lớp của triệu chứng trước khi chọn phép kiểm tra tiếp theo.",
              "scopeOutcomeIds": [
                "scope.apache-kafka"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "networking-fundamentals",
                  "outcomeId": "networking-fundamentals.outcome.layers",
                  "coreIdeaIds": [
                    "network.layers-and-packets"
                  ],
                  "resourceIds": [
                    "resource.network.book.overview",
                    "resource.network.rfc1122"
                  ]
                }
              ]
            },
            {
              "id": "networking-fundamentals.outcome.ports",
              "description": "Phân biệt IP đích với TCP/UDP port và nhận biết route, socket listener, transport và ứng dụng là các ranh giới lỗi khác nhau.",
              "scopeOutcomeIds": [
                "scope.apache-kafka"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "networking-fundamentals",
                  "outcomeId": "networking-fundamentals.outcome.ports",
                  "coreIdeaIds": [
                    "network.transport-endpoints"
                  ],
                  "resourceIds": [
                    "resource.network.rfc9293",
                    "resource.network.book.tcp",
                    "resource.network.book.udp",
                    "resource.network.rfc768"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "kafka-event-streaming",
          "topic": "Kiến trúc Xử lý Dòng sự kiện phân tán với Apache Kafka",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "kafka.outcome.partitions",
              "description": "Thiết kế Partition Key phù hợp (ví dụ theo UserID) để đảm bảo toàn bộ sự kiện của một người dùng luôn được xử lý đúng thứ tự.",
              "scopeOutcomeIds": [
                "scope.apache-kafka"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "kafka-event-streaming",
                  "outcomeId": "kafka.outcome.partitions",
                  "coreIdeaIds": [
                    "kafka.partition-ordering"
                  ],
                  "resourceIds": [
                    "resource.src.official.kafka"
                  ]
                }
              ]
            },
            {
              "id": "kafka.outcome.consumer-group",
              "description": "Tổ chức Consumer Group để phân chia tải xử lý dữ liệu tự động giữa nhiều máy chủ mà không bị trùng lặp thông điệp.",
              "scopeOutcomeIds": [
                "scope.apache-kafka"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "kafka-event-streaming",
                  "outcomeId": "kafka.outcome.consumer-group",
                  "coreIdeaIds": [
                    "kafka.consumer-pull-model"
                  ],
                  "resourceIds": [
                    "resource.src.official.kafka"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "kafka-consumer-groups-delivery",
          "topic": "Kafka: Consumer Groups, Rebalancing & Delivery Semantics",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "kafka-consumer-groups-delivery.out.1",
              "description": "Mở rộng quy mô đọc dữ liệu song song an toàn và hiệu quả với Kafka Consumer Groups.",
              "scopeOutcomeIds": [
                "scope.apache-kafka"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "kafka-consumer-groups-delivery",
                  "outcomeId": "kafka-consumer-groups-delivery.out.1",
                  "coreIdeaIds": [
                    "kafka-consumer-groups-delivery.idea.groups"
                  ],
                  "resourceIds": [
                    "resource.src.official.kafka"
                  ]
                }
              ]
            },
            {
              "id": "kafka-consumer-groups-delivery.out.2",
              "description": "Thiết kế hệ thống xử lý sự kiện có khả năng chịu lỗi cao và cam kết ngữ nghĩa phân phát dữ liệu chính xác.",
              "scopeOutcomeIds": [
                "scope.apache-kafka"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "kafka-consumer-groups-delivery",
                  "outcomeId": "kafka-consumer-groups-delivery.out.2",
                  "coreIdeaIds": [
                    "kafka-consumer-groups-delivery.idea.offset"
                  ],
                  "resourceIds": [
                    "resource.src.official.kafka"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.apache-spark",
    "slug": "apache-spark",
    "title": "Apache Spark",
    "description": "Lộ trình tính toán dữ liệu lớn phân tán với Apache Spark: RDDs, DataFrames, Catalyst Optimizer, Shuffling và tối ưu hóa bộ nhớ.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Apache Spark"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.apache-spark",
          "description": "Lộ trình tính toán dữ liệu lớn phân tán với Apache Spark: RDDs, DataFrames, Catalyst Optimizer, Shuffling và tối ưu hóa bộ nhớ."
        }
      ]
    },
    "groups": [
      {
        "id": "spark-core",
        "title": "Khung tính toán Phân tán và DataFrames",
        "order": 0
      },
      {
        "id": "spark-perf",
        "title": "Bộ tối ưu Catalyst và Quản lý Bộ nhớ",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.spark.py",
        "itemId": "python-fundamentals",
        "groupId": "spark-core",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Lập trình PySpark API bằng Python."
      },
      {
        "id": "sk.spark.core",
        "itemId": "spark-rdd-dataframes",
        "groupId": "spark-core",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Resilient Distributed Datasets và DataFrames."
      },
      {
        "id": "sk.spark.opt",
        "itemId": "spark-catalyst-optimization",
        "groupId": "spark-perf",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Tối ưu hóa kế hoạch tính toán và giảm thiểu Shuffle."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.spark.r1",
        "fromPlacementId": "sk.spark.py",
        "toPlacementId": "sk.spark.core",
        "type": "PREREQUISITE",
        "reason": "Cần vững Python trước khi viết lệnh xử lý Spark."
      },
      {
        "id": "sk.spark.r2",
        "fromPlacementId": "sk.spark.core",
        "toPlacementId": "sk.spark.opt",
        "type": "PREREQUISITE",
        "reason": "Hiểu DataFrames trước khi phân tích kế hoạch Catalyst."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.data-engineer",
        "reason": "Kết hợp Spark vào các đường ống dữ liệu quy mô lớn."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "python-fundamentals",
          "topic": "Nền tảng Python",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "python-fundamentals.outcome.1",
              "description": "Giải thích quan hệ giữa tên và object mutable",
              "scopeOutcomeIds": [
                "scope.apache-spark"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "py.names"
                  ],
                  "resourceIds": [
                    "resource.src.python",
                    "resource.src.python-controlflow"
                  ]
                }
              ]
            },
            {
              "id": "python-fundamentals.outcome.2",
              "description": "Chọn list, tuple, set hoặc dict theo mục đích",
              "scopeOutcomeIds": [
                "scope.apache-spark"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "py.collections"
                  ],
                  "resourceIds": [
                    "resource.src.python"
                  ]
                }
              ]
            },
            {
              "id": "python-fundamentals.outcome.3",
              "description": "Viết hàm có đầu vào, kết quả và cách báo lỗi rõ ràng",
              "scopeOutcomeIds": [
                "scope.apache-spark"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "py.iteration"
                  ],
                  "resourceIds": [
                    "resource.src.python",
                    "resource.src.python-controlflow"
                  ]
                }
              ]
            },
            {
              "id": "python-fundamentals.outcome.4",
              "description": "Tổ chức mã có thể dùng lại bằng module",
              "scopeOutcomeIds": [
                "scope.apache-spark"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.4",
                  "coreIdeaIds": [
                    "py.functions",
                    "py.errors"
                  ],
                  "resourceIds": [
                    "resource.src.python-controlflow",
                    "resource.src.python-typing",
                    "resource.src.python-errors",
                    "resource.src.python-modules"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "spark-rdd-dataframes",
          "topic": "Xử lý Dữ liệu lớn Phân tán với Apache Spark và Spark SQL",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "spark.outcome.dataframe",
              "description": "Xử lý và làm sạch tập dữ liệu terabyte bằng các thao tác DataFrame phân tán chạy trên nhiều máy chủ.",
              "scopeOutcomeIds": [
                "scope.apache-spark"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "spark-rdd-dataframes",
                  "outcomeId": "spark.outcome.dataframe",
                  "coreIdeaIds": [
                    "spark.lazy-transformations"
                  ],
                  "resourceIds": [
                    "resource.src.official.spark"
                  ]
                }
              ]
            },
            {
              "id": "spark.outcome.shuffle-tuning",
              "description": "Nhận diện các phép toán gây xáo trộn mạng (Shuffle) và tối ưu hóa bằng Broadcast Join.",
              "scopeOutcomeIds": [
                "scope.apache-spark"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "spark-rdd-dataframes",
                  "outcomeId": "spark.outcome.shuffle-tuning",
                  "coreIdeaIds": [
                    "spark.broadcast-join"
                  ],
                  "resourceIds": [
                    "resource.src.official.spark"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "spark-catalyst-optimization",
          "topic": "Apache Spark: Bộ tối ưu hóa Catalyst & Tuning Hiệu năng",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "spark-catalyst-optimization.out.1",
              "description": "Đọc hiểu và tối ưu hóa kế hoạch thực thi câu truy vấn của Apache Spark ở cấp độ vật lý.",
              "scopeOutcomeIds": [
                "scope.apache-spark"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "spark-catalyst-optimization",
                  "outcomeId": "spark-catalyst-optimization.out.1",
                  "coreIdeaIds": [
                    "spark-catalyst-optimization.idea.catalyst"
                  ],
                  "resourceIds": [
                    "resource.src.official.spark"
                  ]
                }
              ]
            },
            {
              "id": "spark-catalyst-optimization.out.2",
              "description": "Xử lý triệt để hiện tượng Data Skew và tối ưu hóa việc phân bổ bộ nhớ cho cụm xử lý Spark.",
              "scopeOutcomeIds": [
                "scope.apache-spark"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "spark-catalyst-optimization",
                  "outcomeId": "spark-catalyst-optimization.out.2",
                  "coreIdeaIds": [
                    "spark-catalyst-optimization.idea.joins"
                  ],
                  "resourceIds": [
                    "resource.src.official.spark"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.appsec-owasp",
    "slug": "appsec-owasp",
    "title": "Bảo mật Ứng dụng Web & OWASP",
    "description": "[CANDIDATE] Lộ trình Bảo mật Ứng dụng Web: Phòng chống 10 lỗ hổng nguy hiểm nhất OWASP Top 10 (SQLi, XSS, Broken Access Control, CSRF, SSRF, RCE).",
    "kind": "SKILL_BASED",
    "status": "DRAFT",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Bảo mật Ứng dụng Web & OWASP"
      ],
      "outOfScope": [
        "Candidate testing; chưa cam kết đủ coverage hoặc job-ready."
      ],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.appsec-owasp",
          "description": "[CANDIDATE] Lộ trình Bảo mật Ứng dụng Web: Phòng chống 10 lỗ hổng nguy hiểm nhất OWASP Top 10 (SQLi, XSS, Broken Access Control, CSRF, SSRF, RCE)."
        }
      ]
    },
    "groups": [
      {
        "id": "appsec-vulnerabilities",
        "title": "10 Lỗ hổng Ứng dụng Phổ biến nhất",
        "order": 0
      },
      {
        "id": "appsec-api",
        "title": "Kiểm soát Truy cập và Bảo vệ Điểm cuối API",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.appsec.http",
        "itemId": "http-api-fundamentals",
        "groupId": "appsec-vulnerabilities",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Ngữ nghĩa HTTP request/response và headers."
      },
      {
        "id": "sk.appsec.core",
        "itemId": "appsec-owasp-top10",
        "groupId": "appsec-vulnerabilities",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Cơ chế tấn công và phòng vệ SQLi, XSS, CSRF, SSRF."
      },
      {
        "id": "sk.appsec.api",
        "itemId": "backend-api-security",
        "groupId": "appsec-api",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Xác thực JWT, mã hóa token và giới hạn Rate Limiting."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.appsec.r1",
        "fromPlacementId": "sk.appsec.http",
        "toPlacementId": "sk.appsec.core",
        "type": "PREREQUISITE",
        "reason": "Hiểu giao thức HTTP trước khi phân tích các lỗ hổng web."
      },
      {
        "id": "sk.appsec.r2",
        "fromPlacementId": "sk.appsec.core",
        "toPlacementId": "sk.appsec.api",
        "type": "PREREQUISITE",
        "reason": "Nắm các dạng lỗ hổng trước khi cấu hình bảo vệ API."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.backend",
        "reason": "Áp dụng bảo mật trực tiếp vào mã nguồn backend."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "http-api-fundamentals",
          "topic": "HTTP và API",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "http-api-fundamentals.outcome.validation-ownership",
              "description": "Kiểm tra cấu trúc đầu vào riêng với quyền sở hữu tài nguyên; xác thực thành công không cấp quyền truy cập đối tượng.",
              "scopeOutcomeIds": [
                "scope.appsec-owasp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "http-api-fundamentals",
                  "outcomeId": "http-api-fundamentals.outcome.validation-ownership",
                  "coreIdeaIds": [
                    "http.validation-ownership"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.rest-security"
                  ]
                }
              ]
            },
            {
              "id": "http-api-fundamentals.outcome.pagination",
              "description": "Đặt giới hạn kích thước trang, thứ tự ổn định và quy tắc tiếp tục để người gọi biết dữ liệu nào có thể thay đổi giữa các trang.",
              "scopeOutcomeIds": [
                "scope.appsec-owasp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "http-api-fundamentals",
                  "outcomeId": "http-api-fundamentals.outcome.pagination",
                  "coreIdeaIds": [
                    "http.pagination"
                  ],
                  "resourceIds": [
                    "resource.sql.postgresql18.limit-offset"
                  ]
                }
              ]
            },
            {
              "id": "http-api-fundamentals.outcome.timeouts-retries",
              "description": "Giới hạn thời gian chờ và chỉ retry thao tác có ngữ nghĩa an toàn hoặc khóa idempotency phù hợp.",
              "scopeOutcomeIds": [
                "scope.appsec-owasp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "http-api-fundamentals",
                  "outcomeId": "http-api-fundamentals.outcome.timeouts-retries",
                  "coreIdeaIds": [
                    "http.timeout-retry-budget"
                  ],
                  "resourceIds": [
                    "resource.backend.azure.retry",
                    "resource.backend.aws.timeouts-retries",
                    "resource.backend.aws.idempotent-apis"
                  ]
                }
              ]
            },
            {
              "id": "http-api-fundamentals.outcome.protocol-versions",
              "description": "Phân biệt semantics HTTP dùng chung với cách truyền thông điệp của HTTP/1.1, HTTP/2 và HTTP/3 trên các transport khác nhau.",
              "scopeOutcomeIds": [
                "scope.appsec-owasp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "http-api-fundamentals",
                  "outcomeId": "http-api-fundamentals.outcome.protocol-versions",
                  "coreIdeaIds": [
                    "http.protocol-semantics-and-versions"
                  ],
                  "resourceIds": [
                    "resource.network.mdnoverview.current",
                    "resource.network.rfc9110",
                    "resource.network.rfc9112",
                    "resource.network.rfc9113",
                    "resource.network.rfc9114"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "appsec-owasp-top10",
          "topic": "Bảo mật Ứng dụng Web theo tiêu chuẩn OWASP Top 10",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "owasp.outcome.idor",
              "description": "Kiểm tra quyền truy cập ở cấp độ đối tượng trong mọi hàm xử lý dữ liệu để ngăn người dùng xem trộm tài liệu của người khác.",
              "scopeOutcomeIds": [
                "scope.appsec-owasp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "appsec-owasp-top10",
                  "outcomeId": "owasp.outcome.idor",
                  "coreIdeaIds": [
                    "owasp.access-control-first"
                  ],
                  "resourceIds": [
                    "resource.src.official.owasp-top10"
                  ]
                }
              ]
            },
            {
              "id": "owasp.outcome.injection",
              "description": "Loại bỏ hoàn toàn lỗ hổng Injection bằng cách tham số hóa tất cả các truy vấn cơ sở dữ liệu và lệnh hệ điều hành.",
              "scopeOutcomeIds": [
                "scope.appsec-owasp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "appsec-owasp-top10",
                  "outcomeId": "owasp.outcome.injection",
                  "coreIdeaIds": [
                    "owasp.input-never-trusted"
                  ],
                  "resourceIds": [
                    "resource.src.official.owasp-top10"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "backend-api-security",
          "topic": "Danh tính phiên và quyền trên API",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "backend-api-security.outcome.authentication-authorization",
              "description": "Phân biệt nhận diện actor với quyết định actor được làm gì trên một resource cụ thể.",
              "scopeOutcomeIds": [
                "scope.appsec-owasp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-api-security",
                  "outcomeId": "backend-api-security.outcome.authentication-authorization",
                  "coreIdeaIds": [
                    "backend-api-security.identity-vs-permission"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.authorization",
                    "resource.backend.owasp.rest-security"
                  ]
                }
              ]
            },
            {
              "id": "backend-api-security.outcome.session-cookie",
              "description": "Chọn thuộc tính cookie phiên theo nhu cầu truyền HTTPS, truy cập từ JavaScript và gửi cross-site.",
              "scopeOutcomeIds": [
                "scope.appsec-owasp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-api-security",
                  "outcomeId": "backend-api-security.outcome.session-cookie",
                  "coreIdeaIds": [
                    "backend-api-security.session-cookie"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.session-management",
                    "resource.backend.mdn.cookies"
                  ]
                }
              ]
            },
            {
              "id": "backend-api-security.outcome.resource-ownership",
              "description": "Kiểm tra quyền của actor trên đúng object tại mỗi request; ID đoán được hoặc token hợp lệ không tự cấp quyền sở hữu.",
              "scopeOutcomeIds": [
                "scope.appsec-owasp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-api-security",
                  "outcomeId": "backend-api-security.outcome.resource-ownership",
                  "coreIdeaIds": [
                    "backend-api-security.resource-ownership"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.authorization"
                  ]
                }
              ]
            },
            {
              "id": "backend-api-security.outcome.safe-errors",
              "description": "Từ chối theo mặc định, giữ mã lỗi ổn định và không trả stack trace, token hay nội dung nhạy cảm.",
              "scopeOutcomeIds": [
                "scope.appsec-owasp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-api-security",
                  "outcomeId": "backend-api-security.outcome.safe-errors",
                  "coreIdeaIds": [
                    "backend-api-security.safe-denial"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.rest-security",
                    "resource.backend.owasp.logging"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.aspnet-core",
    "slug": "aspnet-core",
    "title": "ASP.NET Core",
    "description": "Lộ trình ASP.NET Core Web API: Middleware Pipeline, Dependency Injection, Controller routing, Model validation và Entity Framework Core.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "ASP.NET Core"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.aspnet-core",
          "description": "Lộ trình ASP.NET Core Web API: Middleware Pipeline, Dependency Injection, Controller routing, Model validation và Entity Framework Core."
        }
      ]
    },
    "groups": [
      {
        "id": "asp-pipeline",
        "title": "Middleware Pipeline và Controller API",
        "order": 0
      },
      {
        "id": "asp-data",
        "title": "Truy cập Dữ liệu và Xác thực",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.asp.cs",
        "itemId": "csharp-language-fundamentals",
        "groupId": "asp-pipeline",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Ngôn ngữ C# và kiểu dữ liệu hướng đối tượng."
      },
      {
        "id": "sk.asp.core",
        "itemId": "aspnet-core-architecture",
        "groupId": "asp-pipeline",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Request pipeline, middleware và controllers."
      },
      {
        "id": "sk.asp.sql",
        "itemId": "sql",
        "groupId": "asp-data",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Tương tác cơ sở dữ liệu quan hệ với EF Core."
      },
      {
        "id": "sk.asp.ef",
        "itemId": "aspnet-efcore-data",
        "groupId": "asp-data",
        "order": 11,
        "importance": "REQUIRED",
        "context": "Entity Framework Core, DbContext, Migrations và LINQ to Entities."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.asp.r1",
        "fromPlacementId": "sk.asp.cs",
        "toPlacementId": "sk.asp.core",
        "type": "PREREQUISITE",
        "reason": "Cần vững C# trước khi xây dựng ứng dụng ASP.NET Core."
      },
      {
        "id": "sk.asp.r2",
        "fromPlacementId": "sk.asp.core",
        "toPlacementId": "sk.asp.sql",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Xây dựng API controller trước khi kết nối cơ sở dữ liệu."
      },
      {
        "id": "sk.asp.r3",
        "fromPlacementId": "sk.asp.sql",
        "toPlacementId": "sk.asp.ef",
        "type": "PREREQUISITE",
        "reason": "Hiểu SQL trước khi ánh xạ mô hình quan hệ với EF Core."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.csharp",
        "reason": "Nâng cao trình độ lập trình ngôn ngữ C#."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "csharp-language-fundamentals",
          "topic": "Nền tảng ngôn ngữ C#: Kiểu dữ liệu, Hướng đối tượng và LINQ",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "csharp-basics.outcome.linq",
              "description": "Viết truy vấn LINQ xử lý danh sách dữ liệu có thứ tự, lọc và gom nhóm theo phong cách declarative.",
              "scopeOutcomeIds": [
                "scope.aspnet-core"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "csharp-language-fundamentals",
                  "outcomeId": "csharp-basics.outcome.linq",
                  "coreIdeaIds": [
                    "cs.linq-declarative"
                  ],
                  "resourceIds": [
                    "resource.src.official.csharp"
                  ]
                }
              ]
            },
            {
              "id": "csharp-basics.outcome.records",
              "description": "Tạo immutable data transfer objects (DTO) bằng cú pháp record cô đọng.",
              "scopeOutcomeIds": [
                "scope.aspnet-core"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "csharp-language-fundamentals",
                  "outcomeId": "csharp-basics.outcome.records",
                  "coreIdeaIds": [
                    "cs.records-immutability"
                  ],
                  "resourceIds": [
                    "resource.src.official.csharp"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "aspnet-core-architecture",
          "topic": "Kiến trúc ASP.NET Core: Middleware Pipeline và Dependency Injection",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "aspnet-arch.outcome.middleware",
              "description": "Xây dựng custom middleware ghi log thời gian phản hồi hoặc xử lý ngoại lệ tập trung.",
              "scopeOutcomeIds": [
                "scope.aspnet-core"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "aspnet-core-architecture",
                  "outcomeId": "aspnet-arch.outcome.middleware",
                  "coreIdeaIds": [
                    "aspnet.middleware-pipeline"
                  ],
                  "resourceIds": [
                    "resource.src.official.aspnet-core"
                  ]
                }
              ]
            },
            {
              "id": "aspnet-arch.outcome.lifecycles",
              "description": "Chọn đúng vòng đời dịch vụ (Transient, Scoped, Singleton) để tránh rò rỉ tài nguyên (captive dependencies).",
              "scopeOutcomeIds": [
                "scope.aspnet-core"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "aspnet-core-architecture",
                  "outcomeId": "aspnet-arch.outcome.lifecycles",
                  "coreIdeaIds": [
                    "aspnet.service-lifetimes"
                  ],
                  "resourceIds": [
                    "resource.src.official.aspnet-core"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "sql",
          "topic": "SQL",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "sql.outcome.select-null",
              "description": "Dự đoán hàng được chọn với WHERE, NULL và ba giá trị logic; dùng IS NULL thay vì so sánh NULL bằng dấu bằng.",
              "scopeOutcomeIds": [
                "scope.aspnet-core"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.select-null",
                  "coreIdeaIds": [
                    "sql.select-null"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.tutorial.select",
                    "resource.postgresql.18.tutorial"
                  ]
                }
              ]
            },
            {
              "id": "sql.outcome.joins-grain",
              "description": "Chọn khóa join và nêu grain đầu vào/đầu ra để phát hiện hàng bị nhân hoặc bị loại ngoài ý muốn.",
              "scopeOutcomeIds": [
                "scope.aspnet-core"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.joins-grain",
                  "coreIdeaIds": [
                    "sql.joins-grain"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.joins"
                  ]
                }
              ]
            },
            {
              "id": "sql.outcome.aggregation",
              "description": "Nhóm và tổng hợp theo grain được nói rõ; phân biệt điều kiện lọc hàng trước nhóm với điều kiện lọc nhóm sau aggregation.",
              "scopeOutcomeIds": [
                "scope.aspnet-core"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.aggregation",
                  "coreIdeaIds": [
                    "sql.aggregation"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.tutorial",
                    "resource.postgresql.18.tutorial.aggregation"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "aspnet-efcore-data",
          "topic": "Truy cập cơ sở dữ liệu với Entity Framework Core",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "efcore.outcome.migrations",
              "description": "Tự động hóa việc đồng bộ cấu trúc cơ sở dữ liệu giữa code và database thông qua Migrations.",
              "scopeOutcomeIds": [
                "scope.aspnet-core"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "aspnet-efcore-data",
                  "outcomeId": "efcore.outcome.migrations",
                  "coreIdeaIds": [
                    "ef.change-tracker"
                  ],
                  "resourceIds": [
                    "resource.src.official.aspnet-core"
                  ]
                }
              ]
            },
            {
              "id": "efcore.outcome.performance",
              "description": "Tăng tốc các truy vấn đọc dữ liệu bằng cách tắt cơ chế Change Tracker thông qua AsNoTracking().",
              "scopeOutcomeIds": [
                "scope.aspnet-core"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "aspnet-efcore-data",
                  "outcomeId": "efcore.outcome.performance",
                  "coreIdeaIds": [
                    "ef.eager-loading"
                  ],
                  "resourceIds": [
                    "resource.src.official.aspnet-core"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.aws",
    "slug": "aws",
    "title": "Amazon Web Services (AWS)",
    "description": "Lộ trình làm chủ đám mây AWS: Điện toán EC2/Lambda, Lưu trữ S3, Cơ sở dữ liệu RDS, Mạng riêng ảo VPC, Bảo mật phân quyền IAM và Auto Scaling.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Amazon Web Services (AWS)"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.aws",
          "description": "Lộ trình làm chủ đám mây AWS: Điện toán EC2/Lambda, Lưu trữ S3, Cơ sở dữ liệu RDS, Mạng riêng ảo VPC, Bảo mật phân quyền IAM và Auto Scaling."
        }
      ]
    },
    "groups": [
      {
        "id": "aws-compute",
        "title": "Hạ tầng Tính toán và Lưu trữ cốt lõi",
        "order": 0
      },
      {
        "id": "aws-network-sec",
        "title": "Mạng riêng ảo VPC và Phân quyền IAM",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.aws.cloud",
        "itemId": "cloud-fundamentals",
        "groupId": "aws-compute",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Mô hình trách nhiệm chung và kinh tế đám mây."
      },
      {
        "id": "sk.aws.core",
        "itemId": "aws-compute-storage",
        "groupId": "aws-compute",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Máy chủ ảo EC2, kho đối tượng S3 và RDS managed DB."
      },
      {
        "id": "sk.aws.vpc",
        "itemId": "aws-networking-vpc",
        "groupId": "aws-network-sec",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Subnets, Route Tables, NAT Gateway và chính sách IAM."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.aws.r1",
        "fromPlacementId": "sk.aws.cloud",
        "toPlacementId": "sk.aws.core",
        "type": "PREREQUISITE",
        "reason": "Hiểu nguyên lý đám mây trước khi dùng dịch vụ cụ thể của AWS."
      },
      {
        "id": "sk.aws.r2",
        "fromPlacementId": "sk.aws.core",
        "toPlacementId": "sk.aws.vpc",
        "type": "PREREQUISITE",
        "reason": "Nắm dịch vụ tính toán trước khi thiết lập mạng ảo bảo vệ."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.cloud-engineer-aws",
        "reason": "Xem lộ trình toàn diện của vị trí Cloud Engineer (AWS)."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "cloud-fundamentals",
          "topic": "Nền tảng Cloud",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "cloud-fundamentals.outcome.1",
              "description": "Giải thích shared responsibility và mô hình dịch vụ",
              "scopeOutcomeIds": [
                "scope.aws"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cloud-fundamentals",
                  "outcomeId": "cloud-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "cloud.models"
                  ],
                  "resourceIds": [
                    "resource.src.aws_well"
                  ]
                }
              ]
            },
            {
              "id": "cloud-fundamentals.outcome.2",
              "description": "Xác định ranh giới identity và mạng",
              "scopeOutcomeIds": [
                "scope.aws"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cloud-fundamentals",
                  "outcomeId": "cloud-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "cloud.identity"
                  ],
                  "resourceIds": [
                    "resource.src.aws_well"
                  ]
                }
              ]
            },
            {
              "id": "cloud-fundamentals.outcome.3",
              "description": "Cân bằng availability, resilience và chi phí",
              "scopeOutcomeIds": [
                "scope.aws"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cloud-fundamentals",
                  "outcomeId": "cloud-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "cloud.elasticity"
                  ],
                  "resourceIds": [
                    "resource.src.aws_well"
                  ]
                }
              ]
            },
            {
              "id": "cloud-fundamentals.outcome.4",
              "description": "Chọn phần trách nhiệm managed hay tự quản có chủ đích",
              "scopeOutcomeIds": [
                "scope.aws"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cloud-fundamentals",
                  "outcomeId": "cloud-fundamentals.outcome.4",
                  "coreIdeaIds": [
                    "cloud.resilience",
                    "cloud.cost"
                  ],
                  "resourceIds": [
                    "resource.src.aws_well",
                    "resource.src.perf"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "aws-compute-storage",
          "topic": "Các dịch vụ cốt lõi AWS: EC2, S3, RDS và Lambda",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "aws-core.outcome.s3",
              "description": "Tổ chức lưu trữ đối tượng an toàn trên S3 với vòng đời tệp tự động chuyển sang lưu trữ giá rẻ Glacier.",
              "scopeOutcomeIds": [
                "scope.aws"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "aws-compute-storage",
                  "outcomeId": "aws-core.outcome.s3",
                  "coreIdeaIds": [
                    "aws.s3-object-storage"
                  ],
                  "resourceIds": [
                    "resource.src.official.aws"
                  ]
                }
              ]
            },
            {
              "id": "aws-core.outcome.compute",
              "description": "Lựa chọn đúng giải pháp tính toán giữa EC2, Container (ECS) và Serverless (Lambda) theo đặc thù tải.",
              "scopeOutcomeIds": [
                "scope.aws"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "aws-compute-storage",
                  "outcomeId": "aws-core.outcome.compute",
                  "coreIdeaIds": [
                    "aws.serverless-lambda"
                  ],
                  "resourceIds": [
                    "resource.src.official.aws"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "aws-networking-vpc",
          "topic": "Mạng đám mây và Bảo mật AWS: VPC, Subnets, Security Groups và IAM",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "aws-net.outcome.vpc",
              "description": "Thiết kế kiến trúc mạng nhiều tầng (Multi-tier VPC) bảo vệ an toàn cho cơ sở dữ liệu nằm sâu trong Private Subnet.",
              "scopeOutcomeIds": [
                "scope.aws"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "aws-networking-vpc",
                  "outcomeId": "aws-net.outcome.vpc",
                  "coreIdeaIds": [
                    "aws.vpc-isolation"
                  ],
                  "resourceIds": [
                    "resource.src.official.aws"
                  ]
                }
              ]
            },
            {
              "id": "aws-net.outcome.iam",
              "description": "Áp dụng nguyên tắc đặc quyền tối thiểu (Least Privilege) với IAM Roles cho các ứng dụng chạy trên cloud.",
              "scopeOutcomeIds": [
                "scope.aws"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "aws-networking-vpc",
                  "outcomeId": "aws-net.outcome.iam",
                  "coreIdeaIds": [
                    "aws.iam-roles-temporary"
                  ],
                  "resourceIds": [
                    "resource.src.official.aws"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.bash",
    "slug": "bash",
    "title": "Bash Scripting",
    "description": "Lộ trình lập trình kịch bản Bash: Biến, Tham số dòng lệnh, Cấu trúc điều kiện và vòng lặp, Xử lý chuỗi, Đường ống Pipes và Xử lý lỗi với set -euo pipefail.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Bash Scripting"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.bash",
          "description": "Lộ trình lập trình kịch bản Bash: Biến, Tham số dòng lệnh, Cấu trúc điều kiện và vòng lặp, Xử lý chuỗi, Đường ống Pipes và Xử lý lỗi với set -euo pipefail."
        }
      ]
    },
    "groups": [
      {
        "id": "bash-syntax",
        "title": "Cú pháp Lập trình và Luồng điều khiển",
        "order": 0
      },
      {
        "id": "bash-advanced",
        "title": "Xử lý Văn bản và Kịch bản Bền vững",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.bash.linux",
        "itemId": "linux-fundamentals",
        "groupId": "bash-syntax",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Lệnh Linux cơ bản và quyền thực thi u+x."
      },
      {
        "id": "sk.bash.core",
        "itemId": "bash-scripting-core",
        "groupId": "bash-syntax",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Biến, câu lệnh rẽ nhánh if, vòng lặp for và pipes."
      },
      {
        "id": "sk.bash.adv",
        "itemId": "bash-advanced-automation",
        "groupId": "bash-advanced",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Bẫy lỗi trap, set -euo pipefail và xử lý luồng văn bản."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.bash.r1",
        "fromPlacementId": "sk.bash.linux",
        "toPlacementId": "sk.bash.core",
        "type": "PREREQUISITE",
        "reason": "Quản trị Linux là nền tảng trước khi viết shell script."
      },
      {
        "id": "sk.bash.r2",
        "fromPlacementId": "sk.bash.core",
        "toPlacementId": "sk.bash.adv",
        "type": "PREREQUISITE",
        "reason": "Nắm cú pháp cơ bản trước khi áp dụng cờ xử lý lỗi nâng cao."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.devops",
        "reason": "Ứng dụng Bash script vào các bước xây dựng CI/CD."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "linux-fundamentals",
          "topic": "Nền tảng Linux",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "linux-fundamentals.outcome.1",
              "description": "Ưu tiên dừng êm thấm và kiểm tra log khi tiến trình thoát bất ngờ.",
              "scopeOutcomeIds": [
                "scope.bash"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "linux-fundamentals",
                  "outcomeId": "linux-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "linux-fundamentals.process"
                  ],
                  "resourceIds": [
                    "resource.src.linux-ps",
                    "resource.src.linux-signal"
                  ]
                }
              ]
            },
            {
              "id": "linux-fundamentals.outcome.2",
              "description": "Chỉ cấp quyền tối thiểu cần thiết và xác minh tài khoản mà tiến trình thực sự sử dụng.",
              "scopeOutcomeIds": [
                "scope.bash"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "linux-fundamentals",
                  "outcomeId": "linux-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "linux-fundamentals.permissions"
                  ],
                  "resourceIds": [
                    "resource.src.linux-ps",
                    "resource.src.linux-chmod"
                  ]
                }
              ]
            },
            {
              "id": "linux-fundamentals.outcome.3",
              "description": "Kiểm tra cấu hình và kết nối mà không làm lộ dữ liệu bộ phân giải riêng tư.",
              "scopeOutcomeIds": [
                "scope.bash"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "linux-fundamentals",
                  "outcomeId": "linux-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "linux-fundamentals.network"
                  ],
                  "resourceIds": [
                    "resource.src.linux-ip",
                    "resource.src.linux-resolv"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "bash-scripting-core",
          "topic": "Lập trình Bash Script: Biến, Cấu trúc Điều khiển và Xử lý Lỗi an toàn",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "bash.outcome.strict-mode",
              "description": "Luôn bắt đầu kịch bản Bash với `set -euo pipefail` để kịch bản dừng ngay lập tức khi gặp lỗi thay vì tiếp tục chạy gây thảm họa.",
              "scopeOutcomeIds": [
                "scope.bash"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "bash-scripting-core",
                  "outcomeId": "bash.outcome.strict-mode",
                  "coreIdeaIds": [
                    "bash.strict-mode-safety"
                  ],
                  "resourceIds": [
                    "resource.src.official.bash"
                  ]
                }
              ]
            },
            {
              "id": "bash.outcome.automation",
              "description": "Tự động hóa các tác vụ bảo trì định kỳ có ghi log và gửi thông báo lỗi chuẩn xác.",
              "scopeOutcomeIds": [
                "scope.bash"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "bash-scripting-core",
                  "outcomeId": "bash.outcome.automation",
                  "coreIdeaIds": [
                    "bash.exit-codes"
                  ],
                  "resourceIds": [
                    "resource.src.official.bash"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "bash-advanced-automation",
          "topic": "Bash Scripting Nâng cao: Tự động hóa & Xử lý Lỗi Bền vững",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "bash-advanced-automation.out.1",
              "description": "Viết kịch bản shell tự động hóa tin cậy, không bị lỗi âm thầm và có khả năng tự phục hồi khi gián đoạn.",
              "scopeOutcomeIds": [
                "scope.bash"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "bash-advanced-automation",
                  "outcomeId": "bash-advanced-automation.out.1",
                  "coreIdeaIds": [
                    "bash-advanced-automation.idea.defensive"
                  ],
                  "resourceIds": [
                    "resource.src.official.bash"
                  ]
                }
              ]
            },
            {
              "id": "bash-advanced-automation.out.2",
              "description": "Tối ưu hóa hiệu năng kịch bản shell thông qua các tính năng tích hợp sẵn của Bash.",
              "scopeOutcomeIds": [
                "scope.bash"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "bash-advanced-automation",
                  "outcomeId": "bash-advanced-automation.out.2",
                  "coreIdeaIds": [
                    "bash-advanced-automation.idea.trap"
                  ],
                  "resourceIds": [
                    "resource.src.official.bash"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.cicd",
    "slug": "cicd",
    "title": "CI/CD Pipelines",
    "description": "Lộ trình tích hợp và phân phối liên tục (CI/CD): Tự động hóa build, kiểm thử hồi quy, đóng gói artifact, chiến lược triển khai Blue-Green/Canary.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "CI/CD Pipelines"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.cicd",
          "description": "Lộ trình tích hợp và phân phối liên tục (CI/CD): Tự động hóa build, kiểm thử hồi quy, đóng gói artifact, chiến lược triển khai Blue-Green/Canary."
        }
      ]
    },
    "groups": [
      {
        "id": "cicd-automation",
        "title": "Tự động hóa Kiểm thử và Đóng gói",
        "order": 0
      },
      {
        "id": "cicd-deployment",
        "title": "Chiến lược Phát hành và Triển khai",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.cicd.git",
        "itemId": "git-collaboration",
        "groupId": "cicd-automation",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Webhook kích hoạt pipeline theo sự kiện commit/PR."
      },
      {
        "id": "sk.cicd.core",
        "itemId": "cicd-fundamentals",
        "groupId": "cicd-automation",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Pipeline stages, caching dependencies, artifacts."
      },
      {
        "id": "sk.cicd.pipe",
        "itemId": "cicd-pipeline-design",
        "groupId": "cicd-deployment",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Chiến lược phát hành an toàn Blue-Green và Canary."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.cicd.r1",
        "fromPlacementId": "sk.cicd.git",
        "toPlacementId": "sk.cicd.core",
        "type": "PREREQUISITE",
        "reason": "Quy trình Git là kích hoạt điểm đầu của CI/CD."
      },
      {
        "id": "sk.cicd.r2",
        "fromPlacementId": "sk.cicd.core",
        "toPlacementId": "sk.cicd.pipe",
        "type": "PREREQUISITE",
        "reason": "Nắm vững pipeline cơ bản trước khi thiết lập triển khai Canary."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.docker",
        "reason": "Đóng gói ứng dụng thành image trong quá trình build CI."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "git-collaboration",
          "topic": "Cộng tác với Git",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "git-collaboration.outcome.snapshot",
              "description": "Phân biệt working tree, index và commit để biết chính xác nội dung nào sẽ đi vào snapshot tiếp theo.",
              "scopeOutcomeIds": [
                "scope.cicd"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "git-collaboration",
                  "outcomeId": "git-collaboration.outcome.snapshot",
                  "coreIdeaIds": [
                    "git.snapshot"
                  ],
                  "resourceIds": [
                    "resource.git.pro.recording-changes"
                  ]
                }
              ]
            },
            {
              "id": "git-collaboration.outcome.refs-remotes",
              "description": "Đọc refs, log và diff; phân biệt fetch cập nhật remote-tracking ref với merge/rebase đưa thay đổi vào nhánh hiện tại.",
              "scopeOutcomeIds": [
                "scope.cicd"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "git-collaboration",
                  "outcomeId": "git-collaboration.outcome.refs-remotes",
                  "coreIdeaIds": [
                    "git.refs-remotes"
                  ],
                  "resourceIds": [
                    "resource.git.pro.recording-changes",
                    "resource.git.pro.rebase"
                  ]
                }
              ]
            },
            {
              "id": "git-collaboration.outcome.branches-conflicts",
              "description": "Tích hợp nhánh bằng merge hoặc rebase theo bối cảnh chia sẻ; tự chọn ý nghĩa khi có conflict và xác minh kết quả trước commit.",
              "scopeOutcomeIds": [
                "scope.cicd"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "git-collaboration",
                  "outcomeId": "git-collaboration.outcome.branches-conflicts",
                  "coreIdeaIds": [
                    "git.branches-conflicts"
                  ],
                  "resourceIds": [
                    "resource.git.pro.rebase",
                    "resource.git.pro.branching-merging"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "cicd-fundamentals",
          "topic": "Nền tảng CI/CD",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "cicd-fundamentals.outcome.secrets",
              "description": "Cấp credential cho job tối thiểu cần thiết, không đưa secret vào log, artifact, image hoặc pull request không tin cậy.",
              "scopeOutcomeIds": [
                "scope.cicd"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cicd-fundamentals",
                  "outcomeId": "cicd-fundamentals.outcome.secrets",
                  "coreIdeaIds": [
                    "cicd.secrets.boundary"
                  ],
                  "resourceIds": [
                    "resource.backend.github-actions.secrets"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "cicd-pipeline-design",
          "topic": "Thiết kế Quy trình CI/CD Hiện đại: GitHub Actions và GitLab CI",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "cicd.outcome.pipeline",
              "description": "Thiết kế quy trình CI tự động chặn merge nếu có bất kỳ bài test nào bị lỗi hoặc code style không đạt chuẩn.",
              "scopeOutcomeIds": [
                "scope.cicd"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cicd-pipeline-design",
                  "outcomeId": "cicd.outcome.pipeline",
                  "coreIdeaIds": [
                    "cicd.fast-feedback",
                    "cicd.secret-hygiene"
                  ],
                  "resourceIds": [
                    "resource.backend.github-actions.cache",
                    "resource.backend.github-actions.secrets"
                  ]
                }
              ]
            },
            {
              "id": "cicd.outcome.caching",
              "description": "Chọn cache key theo môi trường và lockfile, phân biệt cache hit/miss và đo thời gian pipeline; không hứa mức tăng tốc cố định.",
              "scopeOutcomeIds": [
                "scope.cicd"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cicd-pipeline-design",
                  "outcomeId": "cicd.outcome.caching",
                  "coreIdeaIds": [
                    "cicd.dependency-cache"
                  ],
                  "resourceIds": [
                    "resource.backend.github-actions.cache"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.cloud-computing",
    "slug": "cloud-computing",
    "title": "Điện toán Đám mây",
    "description": "[CANDIDATE] Lộ trình khái quát Điện toán Đám mây: Các mô hình dịch vụ IaaS, PaaS, SaaS, tính sẵn sàng cao, sao lưu phục hồi thảm họa và tối ưu chi phí.",
    "kind": "SKILL_BASED",
    "status": "DRAFT",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Điện toán Đám mây"
      ],
      "outOfScope": [
        "Candidate testing; chưa cam kết đủ coverage hoặc job-ready."
      ],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.cloud-computing",
          "description": "[CANDIDATE] Lộ trình khái quát Điện toán Đám mây: Các mô hình dịch vụ IaaS, PaaS, SaaS, tính sẵn sàng cao, sao lưu phục hồi thảm họa và tối ưu chi phí."
        }
      ]
    },
    "groups": [
      {
        "id": "cloud-models",
        "title": "Mô hình Dịch vụ và Triển khai",
        "order": 0
      },
      {
        "id": "cloud-arch",
        "title": "Kiến trúc Sẵn sàng cao và Mạng Đám mây",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.cc.fund",
        "itemId": "cloud-fundamentals",
        "groupId": "cloud-models",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Đặc tính IaaS, PaaS, SaaS và SLA độ sẵn sàng."
      },
      {
        "id": "sk.cc.net",
        "itemId": "network-addressing-routing",
        "groupId": "cloud-arch",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Định tuyến gói tin, subnetting cho trung tâm dữ liệu ảo."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.cc.r1",
        "fromPlacementId": "sk.cc.fund",
        "toPlacementId": "sk.cc.net",
        "type": "PREREQUISITE",
        "reason": "Hiểu mô hình đám mây trước khi cấu hình hạ tầng mạng ảo."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.aws",
        "reason": "Thực hành các khái niệm trên nền tảng AWS."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "cloud-fundamentals",
          "topic": "Nền tảng Cloud",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "cloud-fundamentals.outcome.1",
              "description": "Giải thích shared responsibility và mô hình dịch vụ",
              "scopeOutcomeIds": [
                "scope.cloud-computing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cloud-fundamentals",
                  "outcomeId": "cloud-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "cloud.models"
                  ],
                  "resourceIds": [
                    "resource.src.aws_well"
                  ]
                }
              ]
            },
            {
              "id": "cloud-fundamentals.outcome.2",
              "description": "Xác định ranh giới identity và mạng",
              "scopeOutcomeIds": [
                "scope.cloud-computing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cloud-fundamentals",
                  "outcomeId": "cloud-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "cloud.identity"
                  ],
                  "resourceIds": [
                    "resource.src.aws_well"
                  ]
                }
              ]
            },
            {
              "id": "cloud-fundamentals.outcome.3",
              "description": "Cân bằng availability, resilience và chi phí",
              "scopeOutcomeIds": [
                "scope.cloud-computing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cloud-fundamentals",
                  "outcomeId": "cloud-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "cloud.elasticity"
                  ],
                  "resourceIds": [
                    "resource.src.aws_well"
                  ]
                }
              ]
            },
            {
              "id": "cloud-fundamentals.outcome.4",
              "description": "Chọn phần trách nhiệm managed hay tự quản có chủ đích",
              "scopeOutcomeIds": [
                "scope.cloud-computing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cloud-fundamentals",
                  "outcomeId": "cloud-fundamentals.outcome.4",
                  "coreIdeaIds": [
                    "cloud.resilience",
                    "cloud.cost"
                  ],
                  "resourceIds": [
                    "resource.src.aws_well",
                    "resource.src.perf"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "network-addressing-routing",
          "topic": "Địa chỉ IP, subnet, route và NAT",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "network-addressing-routing.outcome.subnets",
              "description": "Tách network prefix và host bits từ CIDR, xác định hai địa chỉ có cùng subnet hay cần gateway.",
              "scopeOutcomeIds": [
                "scope.cloud-computing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "network-addressing-routing",
                  "outcomeId": "network-addressing-routing.outcome.subnets",
                  "coreIdeaIds": [
                    "network-addressing-routing.cidr-subnet"
                  ],
                  "resourceIds": [
                    "resource.network.book.ipv4",
                    "resource.network.rfc4632"
                  ]
                }
              ]
            },
            {
              "id": "network-addressing-routing.outcome.routes",
              "description": "Đọc route cụ thể nhất và default route để dự đoán next hop mà không nhầm route với firewall policy.",
              "scopeOutcomeIds": [
                "scope.cloud-computing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "network-addressing-routing",
                  "outcomeId": "network-addressing-routing.outcome.routes",
                  "coreIdeaIds": [
                    "network-addressing-routing.forwarding"
                  ],
                  "resourceIds": [
                    "resource.network.book.ipv4"
                  ]
                }
              ]
            },
            {
              "id": "network-addressing-routing.outcome.nat",
              "description": "Mô tả NAT như phép biến đổi tại ranh giới và nhận diện ảnh hưởng lên địa chỉ/port được quan sát.",
              "scopeOutcomeIds": [
                "scope.cloud-computing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "network-addressing-routing",
                  "outcomeId": "network-addressing-routing.outcome.nat",
                  "coreIdeaIds": [
                    "network-addressing-routing.nat"
                  ],
                  "resourceIds": [
                    "resource.network.book.ipv4",
                    "resource.network.rfc3022"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.cpp",
    "slug": "cpp",
    "title": "C++",
    "description": "Lộ trình C++ hiện đại (C++17/20): Quản lý tài nguyên RAII, con trỏ thông minh Smart Pointers, Move Semantics và mẫu STL Containers.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "C++"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.cpp",
          "description": "Lộ trình C++ hiện đại (C++17/20): Quản lý tài nguyên RAII, con trỏ thông minh Smart Pointers, Move Semantics và mẫu STL Containers."
        }
      ]
    },
    "groups": [
      {
        "id": "cpp-foundations",
        "title": "Quản lý Tài nguyên và Bộ nhớ",
        "order": 0
      },
      {
        "id": "cpp-modern",
        "title": "C++ Hiện đại và Thư viện STL",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.cpp.prog",
        "itemId": "programming-foundations",
        "groupId": "cpp-foundations",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Tư duy cấu trúc dữ liệu và con trỏ cơ sở."
      },
      {
        "id": "sk.cpp.raii",
        "itemId": "cpp-memory-management",
        "groupId": "cpp-foundations",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Nguyên lý RAII và Smart Pointers (unique_ptr, shared_ptr)."
      },
      {
        "id": "sk.cpp.modern",
        "itemId": "cpp-modern-features",
        "groupId": "cpp-modern",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Move Semantics, Rvalue Reference và STL Containers."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.cpp.r1",
        "fromPlacementId": "sk.cpp.prog",
        "toPlacementId": "sk.cpp.raii",
        "type": "PREREQUISITE",
        "reason": "Hiểu vòng đời biến trước khi áp dụng mẫu RAII."
      },
      {
        "id": "sk.cpp.r2",
        "fromPlacementId": "sk.cpp.raii",
        "toPlacementId": "sk.cpp.modern",
        "type": "PREREQUISITE",
        "reason": "Nắm vững con trỏ thông minh trước khi tối ưu Move Semantics."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.rust",
        "reason": "So sánh giải pháp an toàn bộ nhớ tĩnh của Rust với C++."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "programming-foundations",
          "topic": "Nguyên lý lập trình",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "programming-foundations.outcome.debugging",
              "description": "Thu hẹp lỗi bằng cách tái hiện, quan sát trạng thái ở ranh giới liên quan và kiểm tra từng giả thuyết bằng bằng chứng.",
              "scopeOutcomeIds": [
                "scope.cpp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "programming-foundations",
                  "outcomeId": "programming-foundations.outcome.debugging",
                  "coreIdeaIds": [
                    "programming-foundations.debugging-evidence"
                  ],
                  "resourceIds": [
                    "resource.network.sre.troubleshooting"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "cpp-memory-management",
          "topic": "Quản lý bộ nhớ và RAII trong C++",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "cpp-memory.outcome.raii",
              "description": "Đóng gói mọi tài nguyên hệ thống (file, mutex, memory) vào class để tự động thu hồi khi ra khỏi scope.",
              "scopeOutcomeIds": [
                "scope.cpp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cpp-memory-management",
                  "outcomeId": "cpp-memory.outcome.raii",
                  "coreIdeaIds": [
                    "cpp.raii"
                  ],
                  "resourceIds": [
                                   "resource.src.official.cpp",
                                   "resource.src.cpp-core-guidelines"
                                 ]
                }
              ]
            },
            {
              "id": "cpp-memory.outcome.smart-pointers",
              "description": "Thay thế hoàn toàn con trỏ thô bằng con trỏ thông minh hiện đại để ngăn rò rỉ bộ nhớ.",
              "scopeOutcomeIds": [
                "scope.cpp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cpp-memory-management",
                  "outcomeId": "cpp-memory.outcome.smart-pointers",
                  "coreIdeaIds": [
                    "cpp.smart-pointers"
                  ],
                  "resourceIds": [
                                   "resource.src.official.cpp",
                                   "resource.src.cpp-core-guidelines",
                                   "resource.src.cpp-wg21-working-draft"
                                 ]
                }
              ]
            }
          ]
        },
        {
          "id": "cpp-modern-features",
          "topic": "Tính năng C++ hiện đại: Move Semantics, Lambda và STL",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "cpp-modern.outcome.move",
              "description": "Áp dụng move semantics để chuyển giao tài nguyên không tốn chi phí sao chép sâu (deep copy).",
              "scopeOutcomeIds": [
                "scope.cpp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cpp-modern-features",
                  "outcomeId": "cpp-modern.outcome.move",
                  "coreIdeaIds": [
                    "cpp.move-semantics"
                  ],
                  "resourceIds": [
                                   "resource.src.official.cpp",
                                   "resource.src.cpp-wg21-working-draft"
                                 ]
                }
              ]
            },
            {
              "id": "cpp-modern.outcome.stl",
              "description": "Chọn đúng cấu trúc dữ liệu STL (vector, map, unordered_map) theo độ phức tạp thuật toán.",
              "scopeOutcomeIds": [
                "scope.cpp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cpp-modern-features",
                  "outcomeId": "cpp-modern.outcome.stl",
                  "coreIdeaIds": [
                                   "cpp-modern-features.idea.containers-lambdas"
                                 ],
                  "resourceIds": [
                                   "resource.src.official.cpp",
                                   "resource.src.cpp-wg21-working-draft"
                                 ]
                }
              ]
            },
            {
              "id": "cpp-modern.outcome.special-members",
              "description": "Đánh giá copy, move và destructor khi class trực tiếp sở hữu tài nguyên; ưu tiên Rule of Zero nếu thành viên RAII quản lý được vòng đời.",
              "scopeOutcomeIds": [
                "scope.cpp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cpp-modern-features",
                  "outcomeId": "cpp-modern.outcome.special-members",
                  "coreIdeaIds": [
                    "cpp.rule-of-five"
                  ],
                  "resourceIds": [
                    "resource.src.cpp-core-guidelines"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.cryptography",
    "slug": "cryptography",
    "title": "Mật mã học Ứng dụng",
    "description": "[CANDIDATE] Lộ trình Mật mã học ứng dụng trong kỹ thuật phần mềm: Mã hóa đối xứng AES, Mã hóa bất đối xứng RSA, Hàm băm an toàn SHA-256, HMAC và Chữ ký số.",
    "kind": "SKILL_BASED",
    "status": "DRAFT",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Mật mã học Ứng dụng"
      ],
      "outOfScope": [
        "Candidate testing; chưa cam kết đủ coverage hoặc job-ready."
      ],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.cryptography",
          "description": "[CANDIDATE] Lộ trình Mật mã học ứng dụng trong kỹ thuật phần mềm: Mã hóa đối xứng AES, Mã hóa bất đối xứng RSA, Hàm băm an toàn SHA-256, HMAC và Chữ ký số."
        }
      ]
    },
    "groups": [
      {
        "id": "crypto-algorithms",
        "title": "Thuật toán Mã hóa và Hàm băm",
        "order": 0
      },
      {
        "id": "crypto-pki",
        "title": "Chữ ký số và Hạ tầng Khóa công khai PKI",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.crypto.core",
        "itemId": "cryptography-foundations",
        "groupId": "crypto-algorithms",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Đối xứng vs Bất đối xứng, Salt, băm mật khẩu với Argon2."
      },
      {
        "id": "sk.crypto.net",
        "itemId": "network-protocols-core",
        "groupId": "crypto-pki",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Ứng dụng mật mã học vào bắt tay kênh an toàn TLS 1.3."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.crypto.r1",
        "fromPlacementId": "sk.crypto.core",
        "toPlacementId": "sk.crypto.net",
        "type": "PREREQUISITE",
        "reason": "Mật mã học là điều kiện tiên quyết của giao thức bảo mật TLS."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.security-engineer",
        "reason": "Xem cách mật mã được dùng trong toàn bộ kiến trúc an ninh."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "cryptography-foundations",
          "topic": "Nền tảng Mật mã học: Mã hóa Đối xứng, Bất đối xứng, Băm và Chữ ký số",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "crypto.outcome.passwords",
              "description": "Lưu trữ mật khẩu người dùng đúng chuẩn an toàn bằng thuật toán băm chậm có Salt tự động như bcrypt hoặc Argon2id.",
              "scopeOutcomeIds": [
                "scope.cryptography"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cryptography-foundations",
                  "outcomeId": "crypto.outcome.passwords",
                  "coreIdeaIds": [
                    "crypto.never-roll-your-own"
                  ],
                  "resourceIds": [
                    "resource.src.official.nist-cybersecurity"
                  ]
                }
              ]
            },
            {
              "id": "crypto.outcome.asymmetric",
              "description": "Ứng dụng cặp khóa công khai và bí mật để ký số và xác minh tính toàn vẹn của dữ liệu truyền qua mạng.",
              "scopeOutcomeIds": [
                "scope.cryptography"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cryptography-foundations",
                  "outcomeId": "crypto.outcome.asymmetric",
                  "coreIdeaIds": [
                    "crypto.hash-vs-encrypt"
                  ],
                  "resourceIds": [
                    "resource.src.official.nist-cybersecurity"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "network-protocols-core",
          "topic": "Các giao thức Mạng cốt lõi: DNS, TCP 3-Way Handshake và Bắt tay TLS 1.3",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "net-proto.outcome.dns",
              "description": "Chẩn đoán và khắc phục sự cố định tuyến tên miền bằng các công cụ nslookup, dig và hiểu rõ cơ chế DNS caching.",
              "scopeOutcomeIds": [
                "scope.cryptography"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "network-protocols-core",
                  "outcomeId": "net-proto.outcome.dns",
                  "coreIdeaIds": [
                    "net.tcp-reliability"
                  ],
                  "resourceIds": [
                    "resource.src.official.ietf-tcp"
                  ]
                }
              ]
            },
            {
              "id": "net-proto.outcome.tls",
              "description": "Giải thích cách TLS 1.3 vừa mã hóa an toàn toàn bộ dữ liệu đường truyền vừa giảm độ trễ bắt tay xuống chỉ còn 1 vòng mạng (1-RTT).",
              "scopeOutcomeIds": [
                "scope.cryptography"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "network-protocols-core",
                  "outcomeId": "net-proto.outcome.tls",
                  "coreIdeaIds": [
                    "net.tls13-speed-security"
                  ],
                  "resourceIds": [
                    "resource.src.official.ietf-tls"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.csharp",
    "slug": "csharp",
    "title": "C#",
    "description": "Lộ trình C# hiện đại trên nền tảng .NET: hệ thống kiểu hướng đối tượng, LINQ, Task Parallel Library và phát triển dịch vụ ASP.NET Core.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "C#"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.csharp",
          "description": "Lộ trình C# hiện đại trên nền tảng .NET: hệ thống kiểu hướng đối tượng, LINQ, Task Parallel Library và phát triển dịch vụ ASP.NET Core."
        }
      ]
    },
    "groups": [
      {
        "id": "cs-foundations",
        "title": "Hệ thống kiểu và Lập trình Hướng đối tượng",
        "order": 0
      },
      {
        "id": "cs-linq-async",
        "title": "Truy vấn LINQ và Bất đồng bộ TPL",
        "order": 1
      },
      {
        "id": "cs-web",
        "title": "Phát triển Ứng dụng Web API",
        "order": 2
      }
    ],
    "placements": [
      {
        "id": "sk.cs.prog",
        "itemId": "programming-foundations",
        "groupId": "cs-foundations",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Nguyên lý lập trình căn bản."
      },
      {
        "id": "sk.cs.core",
        "itemId": "csharp-language-fundamentals",
        "groupId": "cs-foundations",
        "order": 1,
        "importance": "REQUIRED",
        "context": "OOP, Properties, Generics và CLR trên .NET."
      },
      {
        "id": "sk.cs.linq",
        "itemId": "csharp-async-threading",
        "groupId": "cs-linq-async",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Ngôn ngữ truy vấn LINQ và async/await với Task."
      },
      {
        "id": "sk.cs.aspnet",
        "itemId": "aspnet-core-architecture",
        "groupId": "cs-web",
        "order": 20,
        "importance": "RECOMMENDED",
        "context": "Phát triển RESTful API với ASP.NET Core."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.cs.r1",
        "fromPlacementId": "sk.cs.prog",
        "toPlacementId": "sk.cs.core",
        "type": "PREREQUISITE",
        "reason": "Tư duy thuật toán là nền tảng của C#."
      },
      {
        "id": "sk.cs.r2",
        "fromPlacementId": "sk.cs.core",
        "toPlacementId": "sk.cs.linq",
        "type": "PREREQUISITE",
        "reason": "Hiểu Delegates và Generics trước khi sử dụng LINQ."
      },
      {
        "id": "sk.cs.r3",
        "fromPlacementId": "sk.cs.linq",
        "toPlacementId": "sk.cs.aspnet",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Thành thạo async/await để xây dựng controller bất đồng bộ."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.aspnet-core",
        "reason": "Đào sâu framework ASP.NET Core chuyên dụng."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "programming-foundations",
          "topic": "Nguyên lý lập trình",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "programming-foundations.outcome.debugging",
              "description": "Thu hẹp lỗi bằng cách tái hiện, quan sát trạng thái ở ranh giới liên quan và kiểm tra từng giả thuyết bằng bằng chứng.",
              "scopeOutcomeIds": [
                "scope.csharp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "programming-foundations",
                  "outcomeId": "programming-foundations.outcome.debugging",
                  "coreIdeaIds": [
                    "programming-foundations.debugging-evidence"
                  ],
                  "resourceIds": [
                    "resource.network.sre.troubleshooting"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "csharp-language-fundamentals",
          "topic": "Nền tảng ngôn ngữ C#: Kiểu dữ liệu, Hướng đối tượng và LINQ",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "csharp-basics.outcome.linq",
              "description": "Viết truy vấn LINQ xử lý danh sách dữ liệu có thứ tự, lọc và gom nhóm theo phong cách declarative.",
              "scopeOutcomeIds": [
                "scope.csharp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "csharp-language-fundamentals",
                  "outcomeId": "csharp-basics.outcome.linq",
                  "coreIdeaIds": [
                    "cs.linq-declarative"
                  ],
                  "resourceIds": [
                    "resource.src.official.csharp"
                  ]
                }
              ]
            },
            {
              "id": "csharp-basics.outcome.records",
              "description": "Tạo immutable data transfer objects (DTO) bằng cú pháp record cô đọng.",
              "scopeOutcomeIds": [
                "scope.csharp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "csharp-language-fundamentals",
                  "outcomeId": "csharp-basics.outcome.records",
                  "coreIdeaIds": [
                    "cs.records-immutability"
                  ],
                  "resourceIds": [
                    "resource.src.official.csharp"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "csharp-async-threading",
          "topic": "Bất đồng bộ trong C#: Async/Await và Task-based Asynchronous Pattern (TAP)",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "csharp-async.outcome.nonblocking",
              "description": "Viết phương thức async giải phóng thread pool worker trong khi chờ đợi I/O mạng hoặc database.",
              "scopeOutcomeIds": [
                "scope.csharp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "csharp-async-threading",
                  "outcomeId": "csharp-async.outcome.nonblocking",
                  "coreIdeaIds": [
                    "cs.async-state-machine"
                  ],
                  "resourceIds": [
                    "resource.src.official.csharp"
                  ]
                }
              ]
            },
            {
              "id": "csharp-async.outcome.cancellation",
              "description": "Lồng ghép CancellationToken vào mọi API bất đồng bộ để chấm dứt tác vụ khi client timeout.",
              "scopeOutcomeIds": [
                "scope.csharp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "csharp-async-threading",
                  "outcomeId": "csharp-async.outcome.cancellation",
                  "coreIdeaIds": [
                    "cs.cancellation-token"
                  ],
                  "resourceIds": [
                    "resource.src.official.csharp"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "aspnet-core-architecture",
          "topic": "Kiến trúc ASP.NET Core: Middleware Pipeline và Dependency Injection",
          "importance": "RECOMMENDED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "aspnet-arch.outcome.middleware",
              "description": "Xây dựng custom middleware ghi log thời gian phản hồi hoặc xử lý ngoại lệ tập trung.",
              "scopeOutcomeIds": [
                "scope.csharp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "aspnet-core-architecture",
                  "outcomeId": "aspnet-arch.outcome.middleware",
                  "coreIdeaIds": [
                    "aspnet.middleware-pipeline"
                  ],
                  "resourceIds": [
                    "resource.src.official.aspnet-core"
                  ]
                }
              ]
            },
            {
              "id": "aspnet-arch.outcome.lifecycles",
              "description": "Chọn đúng vòng đời dịch vụ (Transient, Scoped, Singleton) để tránh rò rỉ tài nguyên (captive dependencies).",
              "scopeOutcomeIds": [
                "scope.csharp"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "aspnet-core-architecture",
                  "outcomeId": "aspnet-arch.outcome.lifecycles",
                  "coreIdeaIds": [
                    "aspnet.service-lifetimes"
                  ],
                  "resourceIds": [
                    "resource.src.official.aspnet-core"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.css",
    "slug": "css",
    "title": "CSS",
    "description": "Lộ trình CSS hiện đại: Cascade & Specificity, Bố cục Flexbox và Grid, Responsive Design, CSS Variables và Animations.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "CSS"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.css",
          "description": "Lộ trình CSS hiện đại: Cascade & Specificity, Bố cục Flexbox và Grid, Responsive Design, CSS Variables và Animations."
        }
      ]
    },
    "groups": [
      {
        "id": "css-layouts",
        "title": "Bố cục Hiện đại Flexbox & Grid",
        "order": 0
      },
      {
        "id": "css-responsive",
        "title": "Thiết kế Đáp ứng và Biến CSS",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.css.layout",
        "itemId": "css-modern-layouts",
        "groupId": "css-layouts",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Bố cục một chiều Flexbox và hai chiều Grid."
      },
      {
        "id": "sk.css.resp",
        "itemId": "css-responsive-media",
        "groupId": "css-responsive",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Media queries, Mobile-first và Custom Properties."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.css.r1",
        "fromPlacementId": "sk.css.layout",
        "toPlacementId": "sk.css.resp",
        "type": "PREREQUISITE",
        "reason": "Hiểu bố cục trước khi thiết kế đáp ứng đa màn hình."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.tailwind",
        "reason": "Ứng dụng CSS qua tiện ích tiện lợi với Tailwind."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "css-modern-layouts",
          "topic": "Bố cục CSS hiện đại: Flexbox, Grid và Box Model",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "css-layouts.outcome.flexbox",
              "description": "Tạo thanh điều hướng, thẻ card và bố cục hàng/cột linh hoạt tự co giãn bằng Flexbox.",
              "scopeOutcomeIds": [
                "scope.css"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "css-modern-layouts",
                  "outcomeId": "css-layouts.outcome.flexbox",
                  "coreIdeaIds": [
                    "css.box-model"
                  ],
                  "resourceIds": [
                    "resource.src.official.css"
                  ]
                }
              ]
            },
            {
              "id": "css-layouts.outcome.grid",
              "description": "Thiết kế bố cục trang web hoàn chỉnh đa cột bằng CSS Grid không cần phụ thuộc framework.",
              "scopeOutcomeIds": [
                "scope.css"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "css-modern-layouts",
                  "outcomeId": "css-layouts.outcome.grid",
                  "coreIdeaIds": [
                    "css.flex-vs-grid"
                  ],
                  "resourceIds": [
                    "resource.src.official.css"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "css-responsive-media",
          "topic": "Thiết kế Web thích ứng: Media Queries, CSS Variables và Viewport Units",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "css-responsive.outcome.mobile-first",
              "description": "Viết CSS theo hướng Mobile-first giúp tối ưu dung lượng và trải nghiệm trên thiết bị di động.",
              "scopeOutcomeIds": [
                "scope.css"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "css-responsive-media",
                  "outcomeId": "css-responsive.outcome.mobile-first",
                  "coreIdeaIds": [
                    "css.mobile-first"
                  ],
                  "resourceIds": [
                    "resource.src.official.css"
                  ]
                }
              ]
            },
            {
              "id": "css-responsive.outcome.variables",
              "description": "Tổ chức hệ thống design tokens (màu sắc, spacing) qua CSS Custom Properties.",
              "scopeOutcomeIds": [
                "scope.css"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "css-responsive-media",
                  "outcomeId": "css-responsive.outcome.variables",
                  "coreIdeaIds": [
                    "css.variables-theming"
                  ],
                  "resourceIds": [
                    "resource.src.official.css"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.cybersecurity-fundamentals",
    "slug": "cybersecurity-fundamentals",
    "title": "Nền tảng An ninh mạng",
    "description": "[CANDIDATE] Lộ trình Nền tảng An toàn thông tin: Tam giác CIA, Mô hình đe dọa STRIDE, Nguyên tắc đặc quyền tối thiểu (Least Privilege) và Phòng thủ chiều sâu.",
    "kind": "SKILL_BASED",
    "status": "DRAFT",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Nền tảng An ninh mạng"
      ],
      "outOfScope": [
        "Candidate testing; chưa cam kết đủ coverage hoặc job-ready."
      ],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.cybersecurity-fundamentals",
          "description": "[CANDIDATE] Lộ trình Nền tảng An toàn thông tin: Tam giác CIA, Mô hình đe dọa STRIDE, Nguyên tắc đặc quyền tối thiểu (Least Privilege) và Phòng thủ chiều sâu."
        }
      ]
    },
    "groups": [
      {
        "id": "sec-models",
        "title": "Mục tiêu An toàn và Mô hình Đe dọa",
        "order": 0
      },
      {
        "id": "sec-defense",
        "title": "Phòng thủ Chiều sâu và Quản lý Rủi ro",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.sec.core",
        "itemId": "cybersecurity-core",
        "groupId": "sec-models",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Tính bí mật, toàn vẹn, khả dụng và phân loại đe dọa."
      },
      {
        "id": "sk.sec.crypto",
        "itemId": "cryptography-foundations",
        "groupId": "sec-defense",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Mật mã học bảo vệ tính bí mật và toàn vẹn dữ liệu."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.sec.r1",
        "fromPlacementId": "sk.sec.core",
        "toPlacementId": "sk.sec.crypto",
        "type": "PREREQUISITE",
        "reason": "Hiểu mục tiêu an toàn trước khi áp dụng công cụ mật mã."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.security-engineer",
        "reason": "Xem lộ trình toàn diện cho Kỹ sư Bảo mật."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "cybersecurity-core",
          "topic": "Nguyên lý An toàn Thông tin: Tam giác CIA, Mô hình Đe dọa và Phòng thủ Chiều sâu",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "sec-core.outcome.stride",
              "description": "Áp dụng mô hình STRIDE vào sơ đồ kiến trúc để nhận diện nguy cơ giả mạo danh tính, sửa đổi dữ liệu hay rò rỉ thông tin.",
              "scopeOutcomeIds": [
                "scope.cybersecurity-fundamentals"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cybersecurity-core",
                  "outcomeId": "sec-core.outcome.stride",
                  "coreIdeaIds": [
                    "sec.defense-in-depth"
                  ],
                  "resourceIds": [
                    "resource.src.official.nist-cybersecurity"
                  ]
                }
              ]
            },
            {
              "id": "sec-core.outcome.zero-trust",
              "description": "Thiết kế hệ thống theo triết lý Zero Trust: luôn xác thực, không bao giờ tin tưởng ngầm kể cả mạng nội bộ.",
              "scopeOutcomeIds": [
                "scope.cybersecurity-fundamentals"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cybersecurity-core",
                  "outcomeId": "sec-core.outcome.zero-trust",
                  "coreIdeaIds": [
                    "sec.stride-framework"
                  ],
                  "resourceIds": [
                    "resource.src.official.nist-cybersecurity"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "cryptography-foundations",
          "topic": "Nền tảng Mật mã học: Mã hóa Đối xứng, Bất đối xứng, Băm và Chữ ký số",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "crypto.outcome.passwords",
              "description": "Lưu trữ mật khẩu người dùng đúng chuẩn an toàn bằng thuật toán băm chậm có Salt tự động như bcrypt hoặc Argon2id.",
              "scopeOutcomeIds": [
                "scope.cybersecurity-fundamentals"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cryptography-foundations",
                  "outcomeId": "crypto.outcome.passwords",
                  "coreIdeaIds": [
                    "crypto.never-roll-your-own"
                  ],
                  "resourceIds": [
                    "resource.src.official.nist-cybersecurity"
                  ]
                }
              ]
            },
            {
              "id": "crypto.outcome.asymmetric",
              "description": "Ứng dụng cặp khóa công khai và bí mật để ký số và xác minh tính toàn vẹn của dữ liệu truyền qua mạng.",
              "scopeOutcomeIds": [
                "scope.cybersecurity-fundamentals"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cryptography-foundations",
                  "outcomeId": "crypto.outcome.asymmetric",
                  "coreIdeaIds": [
                    "crypto.hash-vs-encrypt"
                  ],
                  "resourceIds": [
                    "resource.src.official.nist-cybersecurity"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.data-engineering",
    "slug": "data-engineering",
    "title": "Kỹ thuật Dữ liệu (Data Engineering)",
    "description": "[CANDIDATE] Lộ trình kỹ thuật dữ liệu: Thu thập dữ liệu (Ingestion), Đường ống ETL/ELT, Xác thực chất lượng schema, Xử lý idempotent và Vận hành nạp bù.",
    "kind": "SKILL_BASED",
    "status": "DRAFT",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Kỹ thuật Dữ liệu (Data Engineering)"
      ],
      "outOfScope": [
        "Candidate testing; chưa cam kết đủ coverage hoặc job-ready."
      ],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.data-engineering",
          "description": "[CANDIDATE] Lộ trình kỹ thuật dữ liệu: Thu thập dữ liệu (Ingestion), Đường ống ETL/ELT, Xác thực chất lượng schema, Xử lý idempotent và Vận hành nạp bù."
        }
      ]
    },
    "groups": [
      {
        "id": "de-pipe",
        "title": "Thiết kế Đường ống và Hợp đồng Dữ liệu",
        "order": 0
      },
      {
        "id": "de-quality",
        "title": "Chất lượng Dữ liệu và Xử lý Lỗi",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.de.py",
        "itemId": "python-fundamentals",
        "groupId": "de-pipe",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Lập trình xử lý cấu trúc dữ liệu với Python."
      },
      {
        "id": "sk.de.sql",
        "itemId": "sql",
        "groupId": "de-pipe",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Biến đổi dữ liệu quan hệ bằng câu truy vấn."
      },
      {
        "id": "sk.de.qual",
        "itemId": "data-pipeline-quality",
        "groupId": "de-quality",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Đảm bảo tính duy nhất, độ mới và nạp bù partition."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.de.r1",
        "fromPlacementId": "sk.de.py",
        "toPlacementId": "sk.de.qual",
        "type": "PREREQUISITE",
        "reason": "Python là công cụ lập trình các bước kiểm tra chất lượng."
      },
      {
        "id": "sk.de.r2",
        "fromPlacementId": "sk.de.sql",
        "toPlacementId": "sk.de.qual",
        "type": "PREREQUISITE",
        "reason": "Hiểu truy vấn dữ liệu trước khi xác thực chất lượng."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.data-engineer",
        "reason": "Xem lộ trình toàn diện cho Kỹ sư Dữ liệu."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "python-fundamentals",
          "topic": "Nền tảng Python",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "python-fundamentals.outcome.1",
              "description": "Giải thích quan hệ giữa tên và object mutable",
              "scopeOutcomeIds": [
                "scope.data-engineering"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "py.names"
                  ],
                  "resourceIds": [
                    "resource.src.python",
                    "resource.src.python-controlflow"
                  ]
                }
              ]
            },
            {
              "id": "python-fundamentals.outcome.2",
              "description": "Chọn list, tuple, set hoặc dict theo mục đích",
              "scopeOutcomeIds": [
                "scope.data-engineering"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "py.collections"
                  ],
                  "resourceIds": [
                    "resource.src.python"
                  ]
                }
              ]
            },
            {
              "id": "python-fundamentals.outcome.3",
              "description": "Viết hàm có đầu vào, kết quả và cách báo lỗi rõ ràng",
              "scopeOutcomeIds": [
                "scope.data-engineering"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "py.iteration"
                  ],
                  "resourceIds": [
                    "resource.src.python",
                    "resource.src.python-controlflow"
                  ]
                }
              ]
            },
            {
              "id": "python-fundamentals.outcome.4",
              "description": "Tổ chức mã có thể dùng lại bằng module",
              "scopeOutcomeIds": [
                "scope.data-engineering"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.4",
                  "coreIdeaIds": [
                    "py.functions",
                    "py.errors"
                  ],
                  "resourceIds": [
                    "resource.src.python-controlflow",
                    "resource.src.python-typing",
                    "resource.src.python-errors",
                    "resource.src.python-modules"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "sql",
          "topic": "SQL",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "sql.outcome.select-null",
              "description": "Dự đoán hàng được chọn với WHERE, NULL và ba giá trị logic; dùng IS NULL thay vì so sánh NULL bằng dấu bằng.",
              "scopeOutcomeIds": [
                "scope.data-engineering"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.select-null",
                  "coreIdeaIds": [
                    "sql.select-null"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.tutorial.select",
                    "resource.postgresql.18.tutorial"
                  ]
                }
              ]
            },
            {
              "id": "sql.outcome.joins-grain",
              "description": "Chọn khóa join và nêu grain đầu vào/đầu ra để phát hiện hàng bị nhân hoặc bị loại ngoài ý muốn.",
              "scopeOutcomeIds": [
                "scope.data-engineering"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.joins-grain",
                  "coreIdeaIds": [
                    "sql.joins-grain"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.joins"
                  ]
                }
              ]
            },
            {
              "id": "sql.outcome.aggregation",
              "description": "Nhóm và tổng hợp theo grain được nói rõ; phân biệt điều kiện lọc hàng trước nhóm với điều kiện lọc nhóm sau aggregation.",
              "scopeOutcomeIds": [
                "scope.data-engineering"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.aggregation",
                  "coreIdeaIds": [
                    "sql.aggregation"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.tutorial",
                    "resource.postgresql.18.tutorial.aggregation"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "data-pipeline-quality",
          "topic": "Chất lượng và khôi phục pipeline dữ liệu",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "data-pipeline-quality.outcome.1",
              "description": "Gắn phiên bản cho thay đổi không tương thích và thông báo cho consumer.",
              "scopeOutcomeIds": [
                "scope.data-engineering"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "data-pipeline-quality",
                  "outcomeId": "data-pipeline-quality.outcome.1",
                  "coreIdeaIds": [
                    "data-pipeline-quality.contract"
                  ],
                  "resourceIds": [
                    "resource.src.airflow",
                    "resource.postgresql.18.constraints"
                  ]
                }
              ]
            },
            {
              "id": "data-pipeline-quality.outcome.2",
              "description": "Chuyển vi phạm nghiêm trọng đến người phụ trách kèm phương án khôi phục.",
              "scopeOutcomeIds": [
                "scope.data-engineering"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "data-pipeline-quality",
                  "outcomeId": "data-pipeline-quality.outcome.2",
                  "coreIdeaIds": [
                    "data-pipeline-quality.quality"
                  ],
                  "resourceIds": [
                    "resource.src.airflow",
                    "resource.postgresql.18.constraints"
                  ]
                }
              ]
            },
            {
              "id": "data-pipeline-quality.outcome.3",
              "description": "Ghi lại phiên bản phép biến đổi đã tạo ra từng kết quả phát hành.",
              "scopeOutcomeIds": [
                "scope.data-engineering"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "data-pipeline-quality",
                  "outcomeId": "data-pipeline-quality.outcome.3",
                  "coreIdeaIds": [
                    "data-pipeline-quality.replay"
                  ],
                  "resourceIds": [
                    "resource.src.airflow",
                    "resource.postgresql.18.constraints"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.data-warehousing",
    "slug": "data-warehousing",
    "title": "Kho Dữ liệu (Data Warehousing)",
    "description": "Lộ trình Kho dữ liệu và Kiến trúc Lakehouse: Mô hình chiều Dimensional Modeling, Star/Snowflake Schema, SCD Types, Partitioning và Clustered Keys.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Kho Dữ liệu (Data Warehousing)"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.data-warehousing",
          "description": "Lộ trình Kho dữ liệu và Kiến trúc Lakehouse: Mô hình chiều Dimensional Modeling, Star/Snowflake Schema, SCD Types, Partitioning và Clustered Keys."
        }
      ]
    },
    "groups": [
      {
        "id": "dwh-modeling",
        "title": "Mô hình hóa Chiều và Thiết kế Bảng",
        "order": 0
      },
      {
        "id": "dwh-lakehouse",
        "title": "Kiến trúc Lakehouse và Định dạng Cột",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.dwh.sql",
        "itemId": "sql",
        "groupId": "dwh-modeling",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Nền tảng truy vấn và tổng hợp dữ liệu SQL."
      },
      {
        "id": "sk.dwh.core",
        "itemId": "data-warehousing-modeling",
        "groupId": "dwh-modeling",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Bảng Fact, Dimension, Star Schema và SCD Type 2."
      },
      {
        "id": "sk.dwh.lake",
        "itemId": "data-lakehouse-architecture",
        "groupId": "dwh-lakehouse",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Định dạng Parquet, Delta Lake/Iceberg ACID trên Object Store."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.dwh.r1",
        "fromPlacementId": "sk.dwh.sql",
        "toPlacementId": "sk.dwh.core",
        "type": "PREREQUISITE",
        "reason": "SQL là tiền đề bắt buộc để thiết kế lược đồ kho dữ liệu."
      },
      {
        "id": "sk.dwh.r2",
        "fromPlacementId": "sk.dwh.core",
        "toPlacementId": "sk.dwh.lake",
        "type": "PREREQUISITE",
        "reason": "Hiểu mô hình dữ liệu trước khi chuyển đổi sang kiến trúc Lakehouse."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.sql",
        "reason": "Nâng cao khả năng viết câu truy vấn phân tích."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "sql",
          "topic": "SQL",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "sql.outcome.select-null",
              "description": "Dự đoán hàng được chọn với WHERE, NULL và ba giá trị logic; dùng IS NULL thay vì so sánh NULL bằng dấu bằng.",
              "scopeOutcomeIds": [
                "scope.data-warehousing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.select-null",
                  "coreIdeaIds": [
                    "sql.select-null"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.tutorial.select",
                    "resource.postgresql.18.tutorial"
                  ]
                }
              ]
            },
            {
              "id": "sql.outcome.joins-grain",
              "description": "Chọn khóa join và nêu grain đầu vào/đầu ra để phát hiện hàng bị nhân hoặc bị loại ngoài ý muốn.",
              "scopeOutcomeIds": [
                "scope.data-warehousing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.joins-grain",
                  "coreIdeaIds": [
                    "sql.joins-grain"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.joins"
                  ]
                }
              ]
            },
            {
              "id": "sql.outcome.aggregation",
              "description": "Nhóm và tổng hợp theo grain được nói rõ; phân biệt điều kiện lọc hàng trước nhóm với điều kiện lọc nhóm sau aggregation.",
              "scopeOutcomeIds": [
                "scope.data-warehousing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.aggregation",
                  "coreIdeaIds": [
                    "sql.aggregation"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.tutorial",
                    "resource.postgresql.18.tutorial.aggregation"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "data-warehousing-modeling",
          "topic": "Mô hình hóa Kho dữ liệu: Star Schema, Snowflake Schema và Data Lakehouse",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "data-wh.outcome.star-schema",
              "description": "Xây dựng mô hình Star Schema chuẩn hóa cho bài toán phân tích doanh thu và hành vi khách hàng.",
              "scopeOutcomeIds": [
                "scope.data-warehousing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "data-warehousing-modeling",
                  "outcomeId": "data-wh.outcome.star-schema",
                  "coreIdeaIds": [
                    "dw.dimensional-modeling"
                  ],
                  "resourceIds": [
                    "resource.src.official.spark"
                  ]
                }
              ]
            },
            {
              "id": "data-wh.outcome.scd2",
              "description": "Áp dụng SCD Type 2 để theo dõi chính xác lịch sử thay đổi địa chỉ hoặc phân hạng của khách hàng theo thời gian.",
              "scopeOutcomeIds": [
                "scope.data-warehousing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "data-warehousing-modeling",
                  "outcomeId": "data-wh.outcome.scd2",
                  "coreIdeaIds": [
                    "dw.lakehouse-open-formats"
                  ],
                  "resourceIds": [
                    "resource.src.official.spark"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "data-lakehouse-architecture",
          "topic": "Kiến trúc Data Lakehouse: Delta Lake & Apache Iceberg",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "data-lakehouse-architecture.out.1",
              "description": "Xây dựng nền tảng dữ liệu kết hợp ưu thế chi phí thấp của Data Lake với độ tin cậy giao dịch của Data Warehouse.",
              "scopeOutcomeIds": [
                "scope.data-warehousing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "data-lakehouse-architecture",
                  "outcomeId": "data-lakehouse-architecture.out.1",
                  "coreIdeaIds": [
                    "data-lakehouse-architecture.idea.acid"
                  ],
                  "resourceIds": [
                    "resource.src.official.spark"
                  ]
                }
              ]
            },
            {
              "id": "data-lakehouse-architecture.out.2",
              "description": "Triển khai quy trình xử lý dữ liệu chuẩn Medallion phục vụ cả BI phân tích và Machine Learning.",
              "scopeOutcomeIds": [
                "scope.data-warehousing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "data-lakehouse-architecture",
                  "outcomeId": "data-lakehouse-architecture.out.2",
                  "coreIdeaIds": [
                    "data-lakehouse-architecture.idea.medallion"
                  ],
                  "resourceIds": [
                    "resource.src.official.spark"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.deep-learning-pytorch",
    "slug": "deep-learning-pytorch",
    "title": "Học sâu với PyTorch (Deep Learning)",
    "description": "Lộ trình Học sâu mạng nơ-ron với PyTorch: Tensors, Autograd, Backpropagation, CNNs cho thị giác, Kiến trúc Transformer và Tối ưu hóa GPU.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Học sâu với PyTorch (Deep Learning)"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.deep-learning-pytorch",
          "description": "Lộ trình Học sâu mạng nơ-ron với PyTorch: Tensors, Autograd, Backpropagation, CNNs cho thị giác, Kiến trúc Transformer và Tối ưu hóa GPU."
        }
      ]
    },
    "groups": [
      {
        "id": "dl-foundations",
        "title": "Mạng Nơ-ron và Tự động Tính đạo hàm",
        "order": 0
      },
      {
        "id": "dl-architectures",
        "title": "Kiến trúc Mạng Tiên tiến với PyTorch",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.dl.ml",
        "itemId": "machine-learning-fundamentals",
        "groupId": "dl-foundations",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Các khái niệm hàm mất mát và tối ưu hóa gradient."
      },
      {
        "id": "sk.dl.core",
        "itemId": "deep-learning-fundamentals",
        "groupId": "dl-foundations",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Perceptron, hàm kích hoạt và lan truyền ngược."
      },
      {
        "id": "sk.dl.pytorch",
        "itemId": "neural-network-architectures",
        "groupId": "dl-architectures",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Module nn.Module, Optimizer, DataLoader và Transformer."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.dl.r1",
        "fromPlacementId": "sk.dl.ml",
        "toPlacementId": "sk.dl.core",
        "type": "PREREQUISITE",
        "reason": "Machine learning là nền tảng trước khi học Deep Learning."
      },
      {
        "id": "sk.dl.r2",
        "fromPlacementId": "sk.dl.core",
        "toPlacementId": "sk.dl.pytorch",
        "type": "PREREQUISITE",
        "reason": "Hiểu lý thuyết mạng nơ-ron trước khi lập trình PyTorch."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.rag-systems",
        "reason": "Tìm hiểu ứng dụng của các mô hình ngôn ngữ lớn đã huấn luyện."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "machine-learning-fundamentals",
          "topic": "Nền tảng Machine Learning",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "machine-learning-fundamentals.outcome.1",
              "description": "Xác định target dự đoán và baseline phù hợp",
              "scopeOutcomeIds": [
                "scope.deep-learning-pytorch"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "machine-learning-fundamentals",
                  "outcomeId": "machine-learning-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "ml.problem"
                  ],
                  "resourceIds": [
                    "resource.src.ml"
                  ]
                }
              ]
            },
            {
              "id": "machine-learning-fundamentals.outcome.2",
              "description": "Tách dữ liệu cho chọn mô hình và đánh giá cuối",
              "scopeOutcomeIds": [
                "scope.deep-learning-pytorch"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "machine-learning-fundamentals",
                  "outcomeId": "machine-learning-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "ml.splits"
                  ],
                  "resourceIds": [
                    "resource.src.ml"
                  ]
                }
              ]
            },
            {
              "id": "machine-learning-fundamentals.outcome.3",
              "description": "Chọn và diễn giải metric theo chi phí lỗi; so sánh với baseline và đặc điểm dữ liệu.",
              "scopeOutcomeIds": [
                "scope.deep-learning-pytorch"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "machine-learning-fundamentals",
                  "outcomeId": "machine-learning-fundamentals.outcome.3",
                  "coreIdeaIds": [
                                   "ml.metrics"
                                 ],
                  "resourceIds": [
                                   "resource.src.learn.ml-metrics",
                                   "resource.src.learn.ml-metrics-vi"
                                 ]
                }
              ]
            },
            {
              "id": "machine-learning-fundamentals.outcome.4",
              "description": "Nhận biết leakage và khác biệt phân phối",
              "scopeOutcomeIds": [
                "scope.deep-learning-pytorch"
              ],
              "status": "PARTIAL",
              "mappings": [
                            {
                              "itemId": "machine-learning-fundamentals",
                              "outcomeId": "machine-learning-fundamentals.outcome.4",
                              "coreIdeaIds": [
                                "ml.shift"
                              ],
                              "resourceIds": [
                                "resource.src.learn.ml-production"
                              ]
                            }
                          ]
            },
            {
              "id": "machine-learning-fundamentals.outcome.5",
              "description": "Đánh giá generalization trên dữ liệu chưa dùng để huấn luyện, giữ validation cho lựa chọn và test cho đánh giá cuối.",
              "scopeOutcomeIds": [
                "scope.deep-learning-pytorch"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "machine-learning-fundamentals",
                  "outcomeId": "machine-learning-fundamentals.outcome.5",
                  "coreIdeaIds": [
                    "ml.generalize"
                  ],
                  "resourceIds": [
                    "resource.src.ml"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "deep-learning-fundamentals",
          "topic": "Nền tảng Deep Learning",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "deep-learning-fundamentals.outcome.1",
              "description": "Mô tả forward computation và backward computation",
              "scopeOutcomeIds": [
                "scope.deep-learning-pytorch"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "deep-learning-fundamentals",
                  "outcomeId": "deep-learning-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "dl.network"
                  ],
                  "resourceIds": [
                    "resource.src.learn.dl-mlp"
                  ]
                }
              ]
            },
            {
              "id": "deep-learning-fundamentals.outcome.2",
              "description": "Liên hệ loss với mục tiêu huấn luyện",
              "scopeOutcomeIds": [
                "scope.deep-learning-pytorch"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "deep-learning-fundamentals",
                  "outcomeId": "deep-learning-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "dl.loss"
                  ],
                  "resourceIds": [
                    "resource.src.pytorch"
                  ]
                }
              ]
            },
            {
              "id": "deep-learning-fundamentals.outcome.3",
              "description": "Nhận biết dấu hiệu learning rate không phù hợp trong quá trình tối ưu hóa.",
              "scopeOutcomeIds": [
                "scope.deep-learning-pytorch"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "deep-learning-fundamentals",
                  "outcomeId": "deep-learning-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "dl.gradients"
                  ],
                  "resourceIds": [
                    "resource.src.pytorch"
                  ]
                }
              ]
            },
            {
              "id": "deep-learning-fundamentals.outcome.4",
              "description": "Dùng validation để nhận biết overfitting và giữ test độc lập khỏi quyết định huấn luyện.",
              "scopeOutcomeIds": [
                "scope.deep-learning-pytorch"
              ],
              "status": "PARTIAL",
              "mappings": [
                            {
                              "itemId": "deep-learning-fundamentals",
                              "outcomeId": "deep-learning-fundamentals.outcome.4",
                              "coreIdeaIds": [
                                "dl.generalize"
                              ],
                              "resourceIds": [
                                "resource.src.learn.dl-generalization"
                              ]
                            }
                          ]
            }
          ]
        },
        {
          "id": "neural-network-architectures",
          "topic": "Mạng nơ-ron sâu và Kiến trúc Hiện đại với PyTorch",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "pytorch.outcome.training-loop",
              "description": "Tự viết vòng lặp huấn luyện mô hình sâu có kiểm soát tính toán gradient và lưu checkpoint mô hình.",
              "scopeOutcomeIds": [
                "scope.deep-learning-pytorch"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "neural-network-architectures",
                  "outcomeId": "pytorch.outcome.training-loop",
                  "coreIdeaIds": [
                    "pytorch.autograd-graph"
                  ],
                  "resourceIds": [
                    "resource.src.official.pytorch"
                  ]
                }
              ]
            },
            {
              "id": "pytorch.outcome.transformers",
              "description": "Giải thích và áp dụng cơ chế Self-Attention trong việc tính toán trọng số tương quan giữa các từ trong câu.",
              "scopeOutcomeIds": [
                "scope.deep-learning-pytorch"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "neural-network-architectures",
                  "outcomeId": "pytorch.outcome.transformers",
                  "coreIdeaIds": [
                    "pytorch.attention-mechanism"
                  ],
                  "resourceIds": [
                    "resource.src.official.pytorch"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.devsecops",
    "slug": "devsecops",
    "title": "DevSecOps",
    "description": "[CANDIDATE] Lộ trình tích hợp bảo mật vào quy trình CI/CD (DevSecOps): Quét mã nguồn tĩnh SAST, Quét phụ thuộc thư viện SCA, Quét bí mật Secrets Detection và DAST.",
    "kind": "SKILL_BASED",
    "status": "DRAFT",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "DevSecOps"
      ],
      "outOfScope": [
        "Candidate testing; chưa cam kết đủ coverage hoặc job-ready."
      ],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.devsecops",
          "description": "[CANDIDATE] Lộ trình tích hợp bảo mật vào quy trình CI/CD (DevSecOps): Quét mã nguồn tĩnh SAST, Quét phụ thuộc thư viện SCA, Quét bí mật Secrets Detection và DAST."
        }
      ]
    },
    "groups": [
      {
        "id": "devsec-static",
        "title": "Tự động hóa Quét Mã nguồn và Phụ thuộc",
        "order": 0
      },
      {
        "id": "devsec-containers",
        "title": "Bảo mật Container và Hạ tầng",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.devsec.cicd",
        "itemId": "cicd-fundamentals",
        "groupId": "devsec-static",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Thiết lập quy trình kiểm thử tự động trong CI pipeline."
      },
      {
        "id": "sk.devsec.core",
        "itemId": "devsecops-pipeline",
        "groupId": "devsec-static",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Công cụ SAST, SCA phân tích CVE trong dependency."
      },
      {
        "id": "sk.devsec.dk",
        "itemId": "docker-security-best-practices",
        "groupId": "devsec-containers",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Quét lỗ hổng image và thiết lập chính sách bảo mật container."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.devsec.r1",
        "fromPlacementId": "sk.devsec.cicd",
        "toPlacementId": "sk.devsec.core",
        "type": "PREREQUISITE",
        "reason": "Cần có pipeline CI/CD trước khi chèn các bước kiểm tra bảo mật."
      },
      {
        "id": "sk.devsec.r2",
        "fromPlacementId": "sk.devsec.core",
        "toPlacementId": "sk.devsec.dk",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Quét mã nguồn trước khi đóng gói và quét container."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.devops",
        "reason": "Tích hợp DevSecOps vào văn hóa và công cụ DevOps."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "cicd-fundamentals",
          "topic": "Nền tảng CI/CD",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "cicd-fundamentals.outcome.secrets",
              "description": "Cấp credential cho job tối thiểu cần thiết, không đưa secret vào log, artifact, image hoặc pull request không tin cậy.",
              "scopeOutcomeIds": [
                "scope.devsecops"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cicd-fundamentals",
                  "outcomeId": "cicd-fundamentals.outcome.secrets",
                  "coreIdeaIds": [
                    "cicd.secrets.boundary"
                  ],
                  "resourceIds": [
                    "resource.backend.github-actions.secrets"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "devsecops-pipeline",
          "topic": "Tích hợp Bảo mật vào CI/CD: SAST, DAST, SCA và Quản lý Secret",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "devsecops.outcome.sca",
              "description": "Tự động chặn đứng quá trình build khi phát hiện một thư viện npm/maven/pip có lỗ hổng CVE mức độ Critical.",
              "scopeOutcomeIds": [
                "scope.devsecops"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "devsecops-pipeline",
                  "outcomeId": "devsecops.outcome.sca",
                  "coreIdeaIds": [
                    "devsecops.shift-left"
                  ],
                  "resourceIds": [
                    "resource.src.official.owasp-top10"
                  ]
                }
              ]
            },
            {
              "id": "devsecops.outcome.secret-leak",
              "description": "Cài đặt pre-commit hook để ngăn chặn lập trình viên vô tình đẩy khóa bí mật lên repository công khai.",
              "scopeOutcomeIds": [
                "scope.devsecops"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "devsecops-pipeline",
                  "outcomeId": "devsecops.outcome.secret-leak",
                  "coreIdeaIds": [
                    "devsecops.dependency-vulnerabilities"
                  ],
                  "resourceIds": [
                    "resource.src.official.owasp-top10"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "docker-security-best-practices",
          "topic": "Tối ưu hóa và Bảo mật Container Image với Multi-Stage Builds",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "docker-sec.outcome.multistage",
              "description": "Giảm dung lượng image từ hàng gigabyte xuống dưới 50MB bằng kỹ thuật Multi-stage build.",
              "scopeOutcomeIds": [
                "scope.devsecops"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "docker-security-best-practices",
                  "outcomeId": "docker-sec.outcome.multistage",
                  "coreIdeaIds": [
                    "docker.multistage-separation"
                  ],
                  "resourceIds": [
                    "resource.src.official.docker"
                  ]
                }
              ]
            },
            {
              "id": "docker-sec.outcome.nonroot",
              "description": "Loại bỏ hoàn toàn nguy cơ leo thang đặc quyền container breakout bằng cách chạy tiến trình dưới quyền non-root.",
              "scopeOutcomeIds": [
                "scope.devsecops"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "docker-security-best-practices",
                  "outcomeId": "docker-sec.outcome.nonroot",
                  "coreIdeaIds": [
                    "docker.non-root-execution"
                  ],
                  "resourceIds": [
                    "resource.src.official.docker"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.django",
    "slug": "django",
    "title": "Django",
    "description": "Lộ trình Django framework: Kiến trúc MVT, Django ORM, Migrations, Django REST Framework (DRF) và bảo mật tích hợp sẵn.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Django"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.django",
          "description": "Lộ trình Django framework: Kiến trúc MVT, Django ORM, Migrations, Django REST Framework (DRF) và bảo mật tích hợp sẵn."
        }
      ]
    },
    "groups": [
      {
        "id": "dj-orm",
        "title": "Kiến trúc MVT và Django ORM",
        "order": 0
      },
      {
        "id": "dj-api",
        "title": "Xây dựng REST API và Bảo mật",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.dj.py",
        "itemId": "python-fundamentals",
        "groupId": "dj-orm",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Ngôn ngữ lập trình Python."
      },
      {
        "id": "sk.dj.core",
        "itemId": "django-orm-models",
        "groupId": "dj-orm",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Models, ORM migrations, Views và Forms."
      },
      {
        "id": "sk.dj.http",
        "itemId": "http-api-fundamentals",
        "groupId": "dj-api",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Xây dựng API endpoint với Django REST Framework."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.dj.r1",
        "fromPlacementId": "sk.dj.py",
        "toPlacementId": "sk.dj.core",
        "type": "PREREQUISITE",
        "reason": "Thành thạo Python trước khi học Django."
      },
      {
        "id": "sk.dj.r2",
        "fromPlacementId": "sk.dj.core",
        "toPlacementId": "sk.dj.http",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Hiểu ORM trước khi viết serializer cho API."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.python",
        "reason": "Củng cố nền tảng ngôn ngữ Python."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "python-fundamentals",
          "topic": "Nền tảng Python",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "python-fundamentals.outcome.1",
              "description": "Giải thích quan hệ giữa tên và object mutable",
              "scopeOutcomeIds": [
                "scope.django"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "py.names"
                  ],
                  "resourceIds": [
                    "resource.src.python",
                    "resource.src.python-controlflow"
                  ]
                }
              ]
            },
            {
              "id": "python-fundamentals.outcome.2",
              "description": "Chọn list, tuple, set hoặc dict theo mục đích",
              "scopeOutcomeIds": [
                "scope.django"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "py.collections"
                  ],
                  "resourceIds": [
                    "resource.src.python"
                  ]
                }
              ]
            },
            {
              "id": "python-fundamentals.outcome.3",
              "description": "Viết hàm có đầu vào, kết quả và cách báo lỗi rõ ràng",
              "scopeOutcomeIds": [
                "scope.django"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "py.iteration"
                  ],
                  "resourceIds": [
                    "resource.src.python",
                    "resource.src.python-controlflow"
                  ]
                }
              ]
            },
            {
              "id": "python-fundamentals.outcome.4",
              "description": "Tổ chức mã có thể dùng lại bằng module",
              "scopeOutcomeIds": [
                "scope.django"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.4",
                  "coreIdeaIds": [
                    "py.functions",
                    "py.errors"
                  ],
                  "resourceIds": [
                    "resource.src.python-controlflow",
                    "resource.src.python-typing",
                    "resource.src.python-errors",
                    "resource.src.python-modules"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "django-orm-models",
          "topic": "Django ORM, Migrations và Kiến trúc MVT",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "django-orm.outcome.querysets",
              "description": "Viết truy vấn Django QuerySet lười (lazy) tối ưu, không gây thắt cổ chai database.",
              "scopeOutcomeIds": [
                "scope.django"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "django-orm-models",
                  "outcomeId": "django-orm.outcome.querysets",
                  "coreIdeaIds": [
                    "django.lazy-querysets"
                  ],
                  "resourceIds": [
                    "resource.src.official.django"
                  ]
                }
              ]
            },
            {
              "id": "django-orm.outcome.migrations",
              "description": "Quản lý thay đổi cấu trúc bảng cơ sở dữ liệu an toàn qua các tệp migration có thể kiểm soát phiên bản.",
              "scopeOutcomeIds": [
                "scope.django"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "django-orm-models",
                  "outcomeId": "django-orm.outcome.migrations",
                  "coreIdeaIds": [
                    "django.select-related"
                  ],
                  "resourceIds": [
                    "resource.src.official.django"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "http-api-fundamentals",
          "topic": "HTTP và API",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "http-api-fundamentals.outcome.validation-ownership",
              "description": "Kiểm tra cấu trúc đầu vào riêng với quyền sở hữu tài nguyên; xác thực thành công không cấp quyền truy cập đối tượng.",
              "scopeOutcomeIds": [
                "scope.django"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "http-api-fundamentals",
                  "outcomeId": "http-api-fundamentals.outcome.validation-ownership",
                  "coreIdeaIds": [
                    "http.validation-ownership"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.rest-security"
                  ]
                }
              ]
            },
            {
              "id": "http-api-fundamentals.outcome.pagination",
              "description": "Đặt giới hạn kích thước trang, thứ tự ổn định và quy tắc tiếp tục để người gọi biết dữ liệu nào có thể thay đổi giữa các trang.",
              "scopeOutcomeIds": [
                "scope.django"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "http-api-fundamentals",
                  "outcomeId": "http-api-fundamentals.outcome.pagination",
                  "coreIdeaIds": [
                    "http.pagination"
                  ],
                  "resourceIds": [
                    "resource.sql.postgresql18.limit-offset"
                  ]
                }
              ]
            },
            {
              "id": "http-api-fundamentals.outcome.timeouts-retries",
              "description": "Giới hạn thời gian chờ và chỉ retry thao tác có ngữ nghĩa an toàn hoặc khóa idempotency phù hợp.",
              "scopeOutcomeIds": [
                "scope.django"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "http-api-fundamentals",
                  "outcomeId": "http-api-fundamentals.outcome.timeouts-retries",
                  "coreIdeaIds": [
                    "http.timeout-retry-budget"
                  ],
                  "resourceIds": [
                    "resource.backend.azure.retry",
                    "resource.backend.aws.timeouts-retries",
                    "resource.backend.aws.idempotent-apis"
                  ]
                }
              ]
            },
            {
              "id": "http-api-fundamentals.outcome.protocol-versions",
              "description": "Phân biệt semantics HTTP dùng chung với cách truyền thông điệp của HTTP/1.1, HTTP/2 và HTTP/3 trên các transport khác nhau.",
              "scopeOutcomeIds": [
                "scope.django"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "http-api-fundamentals",
                  "outcomeId": "http-api-fundamentals.outcome.protocol-versions",
                  "coreIdeaIds": [
                    "http.protocol-semantics-and-versions"
                  ],
                  "resourceIds": [
                    "resource.network.mdnoverview.current",
                    "resource.network.rfc9110",
                    "resource.network.rfc9112",
                    "resource.network.rfc9113",
                    "resource.network.rfc9114"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.docker",
    "slug": "docker",
    "title": "Docker",
    "description": "Lộ trình công nghệ Container Docker: Cấu trúc Image nhiều tầng, Dockerfile Multi-stage builds, Container Networking, Volumes và Docker Compose đa dịch vụ.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Docker"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.docker",
          "description": "Lộ trình công nghệ Container Docker: Cấu trúc Image nhiều tầng, Dockerfile Multi-stage builds, Container Networking, Volumes và Docker Compose đa dịch vụ."
        }
      ]
    },
    "groups": [
      {
        "id": "docker-core",
        "title": "Image, Container và Đóng gói",
        "order": 0
      },
      {
        "id": "docker-compose-sec",
        "title": "Docker Compose và Tối ưu Bảo mật",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.dk.linux",
        "itemId": "linux-fundamentals",
        "groupId": "docker-core",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Namespaces và cgroups trên nền tảng nhân Linux."
      },
      {
        "id": "sk.dk.core",
        "itemId": "docker",
        "groupId": "docker-core",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Tạo image nhẹ, lớp bộ đệm layer cache và lệnh run."
      },
      {
        "id": "sk.dk.comp",
        "itemId": "docker-compose-orchestration",
        "groupId": "docker-compose-sec",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Môi trường phát triển cục bộ nhiều dịch vụ với Compose."
      },
      {
        "id": "sk.dk.sec",
        "itemId": "docker-security-best-practices",
        "groupId": "docker-compose-sec",
        "order": 11,
        "importance": "REQUIRED",
        "context": "Chạy Non-root user, quét lỗ hổng và hạn chế quyền."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.dk.r1",
        "fromPlacementId": "sk.dk.linux",
        "toPlacementId": "sk.dk.core",
        "type": "PREREQUISITE",
        "reason": "Linux là nền tảng kỹ thuật bên dưới của Docker container."
      },
      {
        "id": "sk.dk.r2",
        "fromPlacementId": "sk.dk.core",
        "toPlacementId": "sk.dk.comp",
        "type": "PREREQUISITE",
        "reason": "Hiểu container đơn lẻ trước khi ghép nối bằng Compose."
      },
      {
        "id": "sk.dk.r3",
        "fromPlacementId": "sk.dk.comp",
        "toPlacementId": "sk.dk.sec",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Áp dụng bảo mật cho toàn bộ cấu hình container."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.kubernetes",
        "reason": "Mở rộng từ Docker lên hệ thống điều phối cụm Kubernetes."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "linux-fundamentals",
          "topic": "Nền tảng Linux",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "linux-fundamentals.outcome.1",
              "description": "Ưu tiên dừng êm thấm và kiểm tra log khi tiến trình thoát bất ngờ.",
              "scopeOutcomeIds": [
                "scope.docker"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "linux-fundamentals",
                  "outcomeId": "linux-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "linux-fundamentals.process"
                  ],
                  "resourceIds": [
                    "resource.src.linux-ps",
                    "resource.src.linux-signal"
                  ]
                }
              ]
            },
            {
              "id": "linux-fundamentals.outcome.2",
              "description": "Chỉ cấp quyền tối thiểu cần thiết và xác minh tài khoản mà tiến trình thực sự sử dụng.",
              "scopeOutcomeIds": [
                "scope.docker"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "linux-fundamentals",
                  "outcomeId": "linux-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "linux-fundamentals.permissions"
                  ],
                  "resourceIds": [
                    "resource.src.linux-ps",
                    "resource.src.linux-chmod"
                  ]
                }
              ]
            },
            {
              "id": "linux-fundamentals.outcome.3",
              "description": "Kiểm tra cấu hình và kết nối mà không làm lộ dữ liệu bộ phân giải riêng tư.",
              "scopeOutcomeIds": [
                "scope.docker"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "linux-fundamentals",
                  "outcomeId": "linux-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "linux-fundamentals.network"
                  ],
                  "resourceIds": [
                    "resource.src.linux-ip",
                    "resource.src.linux-resolv"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "docker",
          "topic": "Docker",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "docker.outcome.1",
              "description": "Giải thích image khác container thế nào",
              "scopeOutcomeIds": [
                "scope.docker"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "docker",
                  "outcomeId": "docker.outcome.1",
                  "coreIdeaIds": [
                    "docker.image"
                  ],
                  "resourceIds": [
                    "resource.src.docker"
                  ]
                }
              ]
            },
            {
              "id": "docker.outcome.2",
              "description": "Build image với input có kiểm soát",
              "scopeOutcomeIds": [
                "scope.docker"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "docker",
                  "outcomeId": "docker.outcome.2",
                  "coreIdeaIds": [
                    "docker.build"
                  ],
                  "resourceIds": [
                    "resource.src.learn.docker-build",
                    "resource.src.learn.docker-secrets"
                  ]
                }
              ]
            },
            {
              "id": "docker.outcome.3",
              "description": "Tách nội dung image bất biến khỏi cấu hình và dữ liệu lúc chạy",
              "scopeOutcomeIds": [
                "scope.docker"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "docker",
                  "outcomeId": "docker.outcome.3",
                  "coreIdeaIds": [
                    "docker.runtime"
                  ],
                  "resourceIds": [
                    "resource.src.learn.docker-runtime",
                    "resource.src.learn.docker-volumes"
                  ]
                }
              ]
            },
            {
              "id": "docker.outcome.4",
              "description": "Nhận diện rủi ro vận hành và bảo mật container cơ bản",
              "scopeOutcomeIds": [
                "scope.docker"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "docker",
                  "outcomeId": "docker.outcome.4",
                  "coreIdeaIds": [
                    "docker.network",
                    "docker.security"
                  ],
                  "resourceIds": [
                    "resource.src.learn.docker-runtime",
                    "resource.src.learn.docker-rootless"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "docker-compose-orchestration",
          "topic": "Điều phối đa container môi trường phát triển với Docker Compose",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "docker-compose.outcome.stack",
              "description": "Tạo môi trường phát triển cục bộ đầy đủ các dịch vụ phụ thuộc chỉ với một lệnh `docker compose up -d`.",
              "scopeOutcomeIds": [
                "scope.docker"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "docker-compose-orchestration",
                  "outcomeId": "docker-compose.outcome.stack",
                  "coreIdeaIds": [
                    "compose.declarative-stack"
                  ],
                  "resourceIds": [
                    "resource.src.official.docker"
                  ]
                }
              ]
            },
            {
              "id": "docker-compose.outcome.healthcheck",
              "description": "Cấu hình healthcheck để ứng dụng backend chỉ khởi động sau khi cơ sở dữ liệu đã sẵn sàng nhận kết nối.",
              "scopeOutcomeIds": [
                "scope.docker"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "docker-compose-orchestration",
                  "outcomeId": "docker-compose.outcome.healthcheck",
                  "coreIdeaIds": [
                    "compose.internal-dns"
                  ],
                  "resourceIds": [
                    "resource.src.official.docker"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "docker-security-best-practices",
          "topic": "Tối ưu hóa và Bảo mật Container Image với Multi-Stage Builds",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "docker-sec.outcome.multistage",
              "description": "Giảm dung lượng image từ hàng gigabyte xuống dưới 50MB bằng kỹ thuật Multi-stage build.",
              "scopeOutcomeIds": [
                "scope.docker"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "docker-security-best-practices",
                  "outcomeId": "docker-sec.outcome.multistage",
                  "coreIdeaIds": [
                    "docker.multistage-separation"
                  ],
                  "resourceIds": [
                    "resource.src.official.docker"
                  ]
                }
              ]
            },
            {
              "id": "docker-sec.outcome.nonroot",
              "description": "Loại bỏ hoàn toàn nguy cơ leo thang đặc quyền container breakout bằng cách chạy tiến trình dưới quyền non-root.",
              "scopeOutcomeIds": [
                "scope.docker"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "docker-security-best-practices",
                  "outcomeId": "docker-sec.outcome.nonroot",
                  "coreIdeaIds": [
                    "docker.non-root-execution"
                  ],
                  "resourceIds": [
                    "resource.src.official.docker"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.event-driven-architecture",
    "slug": "event-driven-architecture",
    "title": "Kiến trúc Hướng sự kiện (EDA)",
    "description": "[CANDIDATE] Lộ trình Kiến trúc Hướng sự kiện: Events vs Messages, Transactional Outbox Pattern, Event Sourcing, CQRS và Idempotent Consumers.",
    "kind": "SKILL_BASED",
    "status": "DRAFT",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Kiến trúc Hướng sự kiện (EDA)"
      ],
      "outOfScope": [
        "Candidate testing; chưa cam kết đủ coverage hoặc job-ready."
      ],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.event-driven-architecture",
          "description": "[CANDIDATE] Lộ trình Kiến trúc Hướng sự kiện: Events vs Messages, Transactional Outbox Pattern, Event Sourcing, CQRS và Idempotent Consumers."
        }
      ]
    },
    "groups": [
      {
        "id": "eda-patterns",
        "title": "Mẫu Thiết kế Hướng sự kiện và Outbox",
        "order": 0
      },
      {
        "id": "eda-streaming",
        "title": "Đường truyền Sự kiện và Độ tin cậy",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.eda.core",
        "itemId": "event-driven-architecture",
        "groupId": "eda-patterns",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Transactional Outbox, Event Sourcing và CQRS."
      },
      {
        "id": "sk.eda.kafka",
        "itemId": "kafka-event-streaming",
        "groupId": "eda-streaming",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Vận chuyển sự kiện thời gian thực với Apache Kafka."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.eda.r1",
        "fromPlacementId": "sk.eda.core",
        "toPlacementId": "sk.eda.kafka",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Nắm vững mẫu thiết kế Outbox trước khi cấu hình broker Kafka."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.apache-kafka",
        "reason": "Nghiên cứu chuyên sâu nền tảng streaming Apache Kafka."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "event-driven-architecture",
          "topic": "Kiến trúc Hướng sự kiện: Transactional Outbox, CQRS và Idempotency",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "eda.outcome.outbox",
              "description": "Áp dụng Transactional Outbox Pattern để bảo đảm sự kiện luôn được phát đi một cách tin cậy sau khi giao dịch cơ sở dữ liệu thành công.",
              "scopeOutcomeIds": [
                "scope.event-driven-architecture"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "event-driven-architecture",
                  "outcomeId": "eda.outcome.outbox",
                  "coreIdeaIds": [
                    "eda.transactional-outbox"
                  ],
                  "resourceIds": [
                    "resource.src.official.martin-fowler-microservices"
                  ]
                }
              ]
            },
            {
              "id": "eda.outcome.idempotent-consumer",
              "description": "Lưu trữ Message ID đã xử lý vào database để đảm bảo khi nhận lại cùng một sự kiện hệ thống không thực hiện trừ tiền hai lần.",
              "scopeOutcomeIds": [
                "scope.event-driven-architecture"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "event-driven-architecture",
                  "outcomeId": "eda.outcome.idempotent-consumer",
                  "coreIdeaIds": [
                    "eda.idempotent-processing"
                  ],
                  "resourceIds": [
                    "resource.src.official.martin-fowler-microservices"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "kafka-event-streaming",
          "topic": "Kiến trúc Xử lý Dòng sự kiện phân tán với Apache Kafka",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "kafka.outcome.partitions",
              "description": "Thiết kế Partition Key phù hợp (ví dụ theo UserID) để đảm bảo toàn bộ sự kiện của một người dùng luôn được xử lý đúng thứ tự.",
              "scopeOutcomeIds": [
                "scope.event-driven-architecture"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "kafka-event-streaming",
                  "outcomeId": "kafka.outcome.partitions",
                  "coreIdeaIds": [
                    "kafka.partition-ordering"
                  ],
                  "resourceIds": [
                    "resource.src.official.kafka"
                  ]
                }
              ]
            },
            {
              "id": "kafka.outcome.consumer-group",
              "description": "Tổ chức Consumer Group để phân chia tải xử lý dữ liệu tự động giữa nhiều máy chủ mà không bị trùng lặp thông điệp.",
              "scopeOutcomeIds": [
                "scope.event-driven-architecture"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "kafka-event-streaming",
                  "outcomeId": "kafka.outcome.consumer-group",
                  "coreIdeaIds": [
                    "kafka.consumer-pull-model"
                  ],
                  "resourceIds": [
                    "resource.src.official.kafka"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.fastapi",
    "slug": "fastapi",
    "title": "FastAPI",
    "description": "Lộ trình FastAPI hiệu năng cao: Python Type Hints, Pydantic data validation, async/await handlers, Dependency Injection và OpenAPI docs.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "FastAPI"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.fastapi",
          "description": "Lộ trình FastAPI hiệu năng cao: Python Type Hints, Pydantic data validation, async/await handlers, Dependency Injection và OpenAPI docs."
        }
      ]
    },
    "groups": [
      {
        "id": "fa-core",
        "title": "Định kiểu Pydantic và Định tuyến Bất đồng bộ",
        "order": 0
      },
      {
        "id": "fa-advanced",
        "title": "Dependency Injection và Bảo mật API",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.fa.py",
        "itemId": "python-fundamentals",
        "groupId": "fa-core",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Python 3.10+ type hints và cú pháp async."
      },
      {
        "id": "sk.fa.core",
        "itemId": "fastapi-endpoints-pydantic",
        "groupId": "fa-core",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Validation với Pydantic và async route handlers."
      },
      {
        "id": "sk.fa.sec",
        "itemId": "backend-api-security",
        "groupId": "fa-advanced",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Xác thực OAuth2 password bearer trong FastAPI."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.fa.r1",
        "fromPlacementId": "sk.fa.py",
        "toPlacementId": "sk.fa.core",
        "type": "PREREQUISITE",
        "reason": "Python là điều kiện tiên quyết của FastAPI."
      },
      {
        "id": "sk.fa.r2",
        "fromPlacementId": "sk.fa.core",
        "toPlacementId": "sk.fa.sec",
        "type": "PREREQUISITE",
        "reason": "Hiểu routing trước khi triển khai hệ thống xác thực."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.python",
        "reason": "Ôn lại các kỹ thuật Python nâng cao."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "python-fundamentals",
          "topic": "Nền tảng Python",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "python-fundamentals.outcome.1",
              "description": "Giải thích quan hệ giữa tên và object mutable",
              "scopeOutcomeIds": [
                "scope.fastapi"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "py.names"
                  ],
                  "resourceIds": [
                    "resource.src.python",
                    "resource.src.python-controlflow"
                  ]
                }
              ]
            },
            {
              "id": "python-fundamentals.outcome.2",
              "description": "Chọn list, tuple, set hoặc dict theo mục đích",
              "scopeOutcomeIds": [
                "scope.fastapi"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "py.collections"
                  ],
                  "resourceIds": [
                    "resource.src.python"
                  ]
                }
              ]
            },
            {
              "id": "python-fundamentals.outcome.3",
              "description": "Viết hàm có đầu vào, kết quả và cách báo lỗi rõ ràng",
              "scopeOutcomeIds": [
                "scope.fastapi"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "py.iteration"
                  ],
                  "resourceIds": [
                    "resource.src.python",
                    "resource.src.python-controlflow"
                  ]
                }
              ]
            },
            {
              "id": "python-fundamentals.outcome.4",
              "description": "Tổ chức mã có thể dùng lại bằng module",
              "scopeOutcomeIds": [
                "scope.fastapi"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.4",
                  "coreIdeaIds": [
                    "py.functions",
                    "py.errors"
                  ],
                  "resourceIds": [
                    "resource.src.python-controlflow",
                    "resource.src.python-typing",
                    "resource.src.python-errors",
                    "resource.src.python-modules"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "fastapi-endpoints-pydantic",
          "topic": "Phát triển REST API bất đồng bộ với FastAPI và Pydantic",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "fastapi.outcome.validation",
              "description": "Tự động xác thực cấu trúc và kiểu dữ liệu JSON đầu vào, trả về lỗi 422 chi tiết khi sai định dạng.",
              "scopeOutcomeIds": [
                "scope.fastapi"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "fastapi-endpoints-pydantic",
                  "outcomeId": "fastapi.outcome.validation",
                  "coreIdeaIds": [
                    "fastapi.pydantic-validation"
                  ],
                  "resourceIds": [
                    "resource.src.official.fastapi"
                  ]
                }
              ]
            },
            {
              "id": "fastapi.outcome.di",
              "description": "Quản lý vòng đời kết nối database và trích xuất thông tin người dùng từ JWT qua Depends().",
              "scopeOutcomeIds": [
                "scope.fastapi"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "fastapi-endpoints-pydantic",
                  "outcomeId": "fastapi.outcome.di",
                  "coreIdeaIds": [
                    "fastapi.depends-injection"
                  ],
                  "resourceIds": [
                    "resource.src.official.fastapi"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "backend-api-security",
          "topic": "Danh tính phiên và quyền trên API",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "backend-api-security.outcome.authentication-authorization",
              "description": "Phân biệt nhận diện actor với quyết định actor được làm gì trên một resource cụ thể.",
              "scopeOutcomeIds": [
                "scope.fastapi"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-api-security",
                  "outcomeId": "backend-api-security.outcome.authentication-authorization",
                  "coreIdeaIds": [
                    "backend-api-security.identity-vs-permission"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.authorization",
                    "resource.backend.owasp.rest-security"
                  ]
                }
              ]
            },
            {
              "id": "backend-api-security.outcome.session-cookie",
              "description": "Chọn thuộc tính cookie phiên theo nhu cầu truyền HTTPS, truy cập từ JavaScript và gửi cross-site.",
              "scopeOutcomeIds": [
                "scope.fastapi"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-api-security",
                  "outcomeId": "backend-api-security.outcome.session-cookie",
                  "coreIdeaIds": [
                    "backend-api-security.session-cookie"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.session-management",
                    "resource.backend.mdn.cookies"
                  ]
                }
              ]
            },
            {
              "id": "backend-api-security.outcome.resource-ownership",
              "description": "Kiểm tra quyền của actor trên đúng object tại mỗi request; ID đoán được hoặc token hợp lệ không tự cấp quyền sở hữu.",
              "scopeOutcomeIds": [
                "scope.fastapi"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-api-security",
                  "outcomeId": "backend-api-security.outcome.resource-ownership",
                  "coreIdeaIds": [
                    "backend-api-security.resource-ownership"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.authorization"
                  ]
                }
              ]
            },
            {
              "id": "backend-api-security.outcome.safe-errors",
              "description": "Từ chối theo mặc định, giữ mã lỗi ổn định và không trả stack trace, token hay nội dung nhạy cảm.",
              "scopeOutcomeIds": [
                "scope.fastapi"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-api-security",
                  "outcomeId": "backend-api-security.outcome.safe-errors",
                  "coreIdeaIds": [
                    "backend-api-security.safe-denial"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.rest-security",
                    "resource.backend.owasp.logging"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.git-github",
    "slug": "git-github",
    "kind": "SKILL_BASED",
    "title": "Git và GitHub",
    "description": "Lộ trình học Git và GitHub được ghép từ các Item NexEdu có thể tái sử dụng. Người học có thể chọn thứ tự khác; thứ tự hiển thị chỉ mang tính định hướng, không chứng minh điều kiện tiên quyết.",
    "status": "SUPPORTED",
    "scope": {
      "audience": "Người tự học Git và GitHub",
      "inScope": [
        "Git và GitHub"
      ],
      "outOfScope": [
        "Không chứng minh mastery hoặc job readiness"
      ],
      "entryAssumptions": [],
      "outcomes": [
        {
          "id": "scope.working-tree",
          "description": "working tree"
        },
        {
          "id": "scope.refs-history",
          "description": "refs history"
        },
        {
          "id": "scope.branches-merges",
          "description": "branches merges"
        },
        {
          "id": "scope.remotes",
          "description": "remotes"
        },
        {
          "id": "scope.conflicts",
          "description": "conflicts"
        },
        {
          "id": "scope.revert-reset-reflog",
          "description": "revert reset reflog"
        },
        {
          "id": "scope.rebase-safety",
          "description": "rebase safety"
        },
        {
          "id": "scope.pull-request-review",
          "description": "pull request review"
        },
        {
          "id": "scope.ignore-secrets-tags",
          "description": "ignore secrets tags"
        }
      ]
    },
    "groups": [
      {
        "id": "foundation",
        "title": "Snapshot Git, Phân nhánh & Khôi phục Lịch sử",
        "order": 0
      },
      {
        "id": "github-hygiene",
        "title": "Quy trình Pull Request GitHub & Vệ sinh Repo",
        "order": 1
      }
    ],
    "choiceSets": [],
    "branches": [],
    "placements": [
      {
        "id": "git-collaboration",
        "itemId": "git-collaboration",
        "groupId": "foundation",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Cộng tác với Git: dùng trong phạm vi Git và GitHub."
      },
      {
        "id": "git-recovery",
        "itemId": "git-recovery",
        "groupId": "foundation",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Khôi phục conflict và lịch sử Git an toàn: dùng trong phạm vi Git và GitHub."
      },
      {
        "id": "git-github-workflow",
        "itemId": "git-github-workflow",
        "groupId": "github-hygiene",
        "order": 2,
        "importance": "REQUIRED",
        "context": "Pull request và review trên GitHub: dùng trong phạm vi Git và GitHub."
      },
      {
        "id": "git-repository-hygiene",
        "itemId": "git-repository-hygiene",
        "groupId": "github-hygiene",
        "order": 3,
        "importance": "REQUIRED",
        "context": "Ignore rules, secret và tag phát hành: dùng trong phạm vi Git và GitHub."
      }
    ],
    "relations": [
      {
        "id": "prerequisite.git-collaboration.git-recovery",
        "fromPlacementId": "git-collaboration",
        "toPlacementId": "git-recovery",
        "type": "PREREQUISITE",
        "reason": "Hiểu index/ref/history trước các thao tác phục hồi."
      },
      {
        "id": "prerequisite.git-collaboration.git-github-workflow",
        "fromPlacementId": "git-collaboration",
        "toPlacementId": "git-github-workflow",
        "type": "PREREQUISITE",
        "reason": "Pull request đề xuất hợp nhất commits và branches của Git."
      }
    ],
    "links": [],
    "coverageManifest": {
      "requirements": [
        {
          "id": "working-tree",
          "topic": "working tree",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "git-collaboration.outcome.snapshot",
              "description": "Phân biệt working tree, index và commit để biết chính xác nội dung nào sẽ đi vào snapshot tiếp theo.",
              "scopeOutcomeIds": [
                "scope.working-tree"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "git-collaboration",
                  "outcomeId": "git-collaboration.outcome.snapshot",
                  "coreIdeaIds": [
                    "git.snapshot"
                  ],
                  "resourceIds": [
                    "resource.git.pro.recording-changes"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "refs-history",
          "topic": "refs history",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "git-collaboration.outcome.refs-remotes",
              "description": "Đọc refs, log và diff; phân biệt fetch cập nhật remote-tracking ref với merge/rebase đưa thay đổi vào nhánh hiện tại.",
              "scopeOutcomeIds": [
                "scope.refs-history"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "git-collaboration",
                  "outcomeId": "git-collaboration.outcome.refs-remotes",
                  "coreIdeaIds": [
                    "git.refs-remotes"
                  ],
                  "resourceIds": [
                    "resource.git.pro.rebase",
                    "resource.git.pro.recording-changes"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "branches-merges",
          "topic": "branches merges",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "git-collaboration.outcome.branches-conflicts",
              "description": "Tích hợp nhánh bằng merge hoặc rebase theo bối cảnh chia sẻ; tự chọn ý nghĩa khi có conflict và xác minh kết quả trước commit.",
              "scopeOutcomeIds": [
                "scope.branches-merges"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "git-collaboration",
                  "outcomeId": "git-collaboration.outcome.branches-conflicts",
                  "coreIdeaIds": [
                    "git.branches-conflicts"
                  ],
                  "resourceIds": [
                    "resource.git.pro.branching-merging",
                    "resource.git.pro.rebase"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "remotes",
          "topic": "remotes",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "git-collaboration.outcome.refs-remotes",
              "description": "Đọc refs, log và diff; phân biệt fetch cập nhật remote-tracking ref với merge/rebase đưa thay đổi vào nhánh hiện tại.",
              "scopeOutcomeIds": [
                "scope.remotes"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "git-collaboration",
                  "outcomeId": "git-collaboration.outcome.refs-remotes",
                  "coreIdeaIds": [
                    "git.refs-remotes"
                  ],
                  "resourceIds": [
                    "resource.git.pro.rebase",
                    "resource.git.pro.recording-changes"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "conflicts",
          "topic": "conflicts",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "git-recovery.outcome.conflicts",
              "description": "Giải conflict bằng cách hiểu cả hai thay đổi, kiểm tra staged diff và chạy xác minh trước khi hoàn tất merge.",
              "scopeOutcomeIds": [
                "scope.conflicts"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "git-recovery",
                  "outcomeId": "git-recovery.outcome.conflicts",
                  "coreIdeaIds": [
                    "gr.conflict"
                  ],
                  "resourceIds": [
                    "resource.git.pro.branching-merging"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "revert-reset-reflog",
          "topic": "revert reset reflog",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "git-recovery.outcome.recover",
              "description": "Chọn reset/revert/reflog/rebase theo trạng thái sharing; giữ nhánh cứu hộ trước thao tác có thể bỏ nội dung.",
              "scopeOutcomeIds": [
                "scope.revert-reset-reflog"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "git-recovery",
                  "outcomeId": "git-recovery.outcome.recover",
                  "coreIdeaIds": [
                    "gr.recovery"
                  ],
                  "resourceIds": [
                    "resource.git.pro.reset-demystified",
                    "resource.git.pro.revision-selection",
                    "resource.git.pro.rewriting-history",
                    "resource.git.reflog.manual"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "rebase-safety",
          "topic": "rebase safety",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "git-recovery.outcome.recover",
              "description": "Chọn reset/revert/reflog/rebase theo trạng thái sharing; giữ nhánh cứu hộ trước thao tác có thể bỏ nội dung.",
              "scopeOutcomeIds": [
                "scope.rebase-safety"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "git-recovery",
                  "outcomeId": "git-recovery.outcome.recover",
                  "coreIdeaIds": [
                    "gr.recovery"
                  ],
                  "resourceIds": [
                    "resource.git.pro.reset-demystified",
                    "resource.git.pro.revision-selection",
                    "resource.git.pro.rewriting-history",
                    "resource.git.reflog.manual"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "pull-request-review",
          "topic": "pull request review",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "git-github-workflow.outcome.pull-request",
              "description": "Mở pull request từ đúng source/base, trình bày diff cùng mục đích thay đổi và phản hồi review trước khi merge.",
              "scopeOutcomeIds": [
                "scope.pull-request-review"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "git-github-workflow",
                  "outcomeId": "git-github-workflow.outcome.pull-request",
                  "coreIdeaIds": [
                    "ggw.pr"
                  ],
                  "resourceIds": [
                    "resource.github.pull-requests.about"
                  ]
                }
              ]
            },
            {
              "id": "git-github-workflow.outcome.platform-boundary",
              "description": "Phân biệt PR metadata/workflow của GitHub với nhánh, commit và merge semantics do Git lưu.",
              "scopeOutcomeIds": [
                "scope.pull-request-review"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "git-github-workflow",
                  "outcomeId": "git-github-workflow.outcome.platform-boundary",
                  "coreIdeaIds": [
                    "ggw.git-boundary"
                  ],
                  "resourceIds": [
                    "resource.github.pull-requests.about",
                    "resource.git.pro.rebase"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "ignore-secrets-tags",
          "topic": "ignore secrets tags",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "git-repository-hygiene.outcome.ignore-secrets",
              "description": "Dùng ignore rule cho file chưa được track; khi secret đã commit thì revoke/rotate ngay và phối hợp lịch sử rewrite nếu policy cần.",
              "scopeOutcomeIds": [
                "scope.ignore-secrets-tags"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "git-repository-hygiene",
                  "outcomeId": "git-repository-hygiene.outcome.ignore-secrets",
                  "coreIdeaIds": [
                    "grh.ignore-secret"
                  ],
                  "resourceIds": [
                    "resource.github.ignoring-files",
                    "resource.github.removing-sensitive-data"
                  ]
                }
              ]
            },
            {
              "id": "git-repository-hygiene.outcome.tags",
              "description": "Gắn tag có ý nghĩa cho commit release và push tag rõ ràng để remote cùng tham chiếu được điểm đó.",
              "scopeOutcomeIds": [
                "scope.ignore-secrets-tags"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "git-repository-hygiene",
                  "outcomeId": "git-repository-hygiene.outcome.tags",
                  "coreIdeaIds": [
                    "grh.tags"
                  ],
                  "resourceIds": [
                    "resource.git.project.tagging"
                  ]
                }
              ]
            }
          ]
        }
      ],
      "benchmarks": [
                      {
                        "category": "ROADMAP_SH",
                        "title": "Learn Git and GitHub",
                        "publisher": "roadmap.sh",
                        "url": "https://roadmap.sh/git-github",
                        "version": "Live public roadmap landing content observed 2026-11-24",
                        "accessedAt": "2026-11-24",
                        "useBasis": "Breadth benchmark only; treat topics as candidates, not normative curriculum or proof of coverage."
                      },
                      {
                        "category": "CURRICULUM",
                        "title": "Pro Git, second edition",
                        "publisher": "Scott Chacon and Ben Straub; hosted by Git project",
                        "url": "https://git-scm.com/book/en/v2",
                        "version": "Second edition (2014), inspected 2026-11-24",
                        "accessedAt": "2026-11-24",
                        "useBasis": "Free curriculum benchmark for Git concepts and workflows; pair with GitHub Docs for current platform-specific behavior."
                      }
                    ]
    }
  },
  {
    "id": "roadmap.golang",
    "slug": "golang",
    "title": "Go (Golang)",
    "description": "Lộ trình lập trình Go: cú pháp tinh gọn, cấu trúc dữ liệu, goroutines, channels, interface ngầm định và xây dựng mạng microservices.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Go (Golang)"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.golang",
          "description": "Lộ trình lập trình Go: cú pháp tinh gọn, cấu trúc dữ liệu, goroutines, channels, interface ngầm định và xây dựng mạng microservices."
        }
      ]
    },
    "groups": [
      {
        "id": "go-core",
        "title": "Cú pháp và Hệ thống kiểu Go",
        "order": 0
      },
      {
        "id": "go-concurrency",
        "title": "Lập trình đồng thời (Concurrency)",
        "order": 1
      },
      {
        "id": "go-networking",
        "title": "Xây dựng dịch vụ mạng với Thư viện chuẩn",
        "order": 2
      }
    ],
    "placements": [
      {
        "id": "sk.go.prog",
        "itemId": "programming-foundations",
        "groupId": "go-core",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Tư duy thuật toán và luồng điều khiển cơ sở."
      },
      {
        "id": "sk.go.base",
        "itemId": "golang-basics",
        "groupId": "go-core",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Cú pháp Go, structs, slices và xử lý lỗi minh thị."
      },
      {
        "id": "sk.go.conc",
        "itemId": "golang-concurrency",
        "groupId": "go-concurrency",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Goroutines, channels và mẫu giao tiếp CSP."
      },
      {
        "id": "sk.go.std",
        "itemId": "golang-standard-library",
        "groupId": "go-networking",
        "order": 20,
        "importance": "REQUIRED",
        "context": "Gói net/http, context và I/O hiệu năng cao."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.go.r1",
        "fromPlacementId": "sk.go.prog",
        "toPlacementId": "sk.go.base",
        "type": "PREREQUISITE",
        "reason": "Nắm nguyên lý lập trình cơ bản trước khi học Go."
      },
      {
        "id": "sk.go.r2",
        "fromPlacementId": "sk.go.base",
        "toPlacementId": "sk.go.conc",
        "type": "PREREQUISITE",
        "reason": "Thành thạo cú pháp Go trước khi lập trình goroutines."
      },
      {
        "id": "sk.go.r3",
        "fromPlacementId": "sk.go.conc",
        "toPlacementId": "sk.go.std",
        "type": "PREREQUISITE",
        "reason": "Hiểu concurrency để xây dựng server mạng chịu tải cao."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.backend",
        "reason": "Xem cách Go được dùng làm ngôn ngữ microservices trong role Backend."
      },
      {
        "id": "link.1",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.docker",
        "reason": "Go là ngôn ngữ phát triển của Docker và Kubernetes."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "programming-foundations",
          "topic": "Nguyên lý lập trình",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "programming-foundations.outcome.debugging",
              "description": "Thu hẹp lỗi bằng cách tái hiện, quan sát trạng thái ở ranh giới liên quan và kiểm tra từng giả thuyết bằng bằng chứng.",
              "scopeOutcomeIds": [
                "scope.golang"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "programming-foundations",
                  "outcomeId": "programming-foundations.outcome.debugging",
                  "coreIdeaIds": [
                    "programming-foundations.debugging-evidence"
                  ],
                  "resourceIds": [
                    "resource.network.sre.troubleshooting"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "golang-basics",
          "topic": "Cơ bản về Go: Cú pháp, Kiểu dữ liệu và Interfaces",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "golang-basics.outcome.types",
              "description": "Thiết kế struct và method receivers phù hợp (value vs pointer) để quản lý tính biến đổi và sao chép dữ liệu.",
              "scopeOutcomeIds": [
                "scope.golang"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "golang-basics",
                  "outcomeId": "golang-basics.outcome.types",
                  "coreIdeaIds": [
                    "go.explicit-errors"
                  ],
                  "resourceIds": [
                    "resource.src.official.golang"
                  ]
                }
              ]
            },
            {
              "id": "golang-basics.outcome.interfaces",
              "description": "Định nghĩa interface nhỏ gọn (1-2 methods) theo consumer contract để đạt độ ghép nối lỏng.",
              "scopeOutcomeIds": [
                "scope.golang"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "golang-basics",
                  "outcomeId": "golang-basics.outcome.interfaces",
                  "coreIdeaIds": [
                    "go.implicit-interfaces",
                    "go.slice-internals"
                  ],
                  "resourceIds": [
                    "resource.src.official.golang"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "golang-concurrency",
          "topic": "Lập trình đồng thời trong Go: Goroutines và Channels",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "golang-concurrency.outcome.channels",
              "description": "Phối hợp các tác vụ đồng thời an toàn bằng channel mà không chia sẻ bộ nhớ biến đổi.",
              "scopeOutcomeIds": [
                "scope.golang"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "golang-concurrency",
                  "outcomeId": "golang-concurrency.outcome.channels",
                  "coreIdeaIds": [
                    "go.csp-philosophy"
                  ],
                  "resourceIds": [
                    "resource.src.official.golang"
                  ]
                }
              ]
            },
            {
              "id": "golang-concurrency.outcome.cancellation",
              "description": "Truyền tín hiệu hủy (cancellation) và deadline đồng bộ xuyên suốt cây gọi bằng context.Context.",
              "scopeOutcomeIds": [
                "scope.golang"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "golang-concurrency",
                  "outcomeId": "golang-concurrency.outcome.cancellation",
                  "coreIdeaIds": [
                    "go.channel-lifecycle",
                    "go.context-propagation"
                  ],
                  "resourceIds": [
                    "resource.src.official.golang"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "golang-standard-library",
          "topic": "Thư viện chuẩn Go: net/http, io, encoding và testing",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "golang-stdlib.outcome.io",
              "description": "Sử dụng chuẩn io.Reader/Writer để truyền dữ liệu hiệu quả không qua đệm bộ nhớ thừa.",
              "scopeOutcomeIds": [
                "scope.golang"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "golang-standard-library",
                  "outcomeId": "golang-stdlib.outcome.io",
                  "coreIdeaIds": [
                    "go.io-abstractions"
                  ],
                  "resourceIds": [
                    "resource.src.official.golang"
                  ]
                }
              ]
            },
            {
              "id": "golang-stdlib.outcome.testing",
              "description": "Viết table-driven tests và benchmarks đo lường latency và cấp phát RAM với công cụ test tích hợp.",
              "scopeOutcomeIds": [
                "scope.golang"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "golang-standard-library",
                  "outcomeId": "golang-stdlib.outcome.testing",
                  "coreIdeaIds": [
                    "go.table-driven-tests"
                  ],
                  "resourceIds": [
                    "resource.src.official.golang"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.graphql",
    "slug": "graphql",
    "title": "GraphQL",
    "description": "Nền tảng GraphQL: SDL, query/variables, mutation, resolver và lỗi từng trường; giảm N+1 bằng DataLoader; nhập môn subscription và giới hạn chi phí truy vấn. Chưa bao gồm vận hành production hoặc federation.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người học đã biết HTTP/API và nền tảng JavaScript/Node.js, muốn hiểu cách xây GraphQL API có kiểm quyền.",
      "inScope": [
        "SDL, query và mutation",
        "Resolver, errors và DataLoader",
        "Subscription, authorization và demand control"
      ],
      "outOfScope": [
        "Federation và schema governance nhiều nhóm",
        "Vận hành pub/sub, tải production và cam kết job-ready"
      ],
      "entryAssumptions": [
        "Đọc HTTP/API, xử lý async Node.js và kiểm quyền theo resource."
      ],
      "outcomes": [
        {
          "id": "scope.graphql",
          "description": "Giải thích và thực hành các cơ chế GraphQL nền tảng trong scope công bố; tự ôn không xác nhận năng lực production."
        }
      ]
    },
    "groups": [
      {
        "id": "gql-schema",
        "title": "Nền tảng API và Schema GraphQL",
        "order": 0
      },
      {
        "id": "gql-perf",
        "title": "Resolver, hiệu năng và quyền truy cập",
        "order": 1
      },
      {
        "id": "gql-live",
        "title": "Subscription và kiểm soát chi phí",
        "order": 2
      }
    ],
    "placements": [
      {
        "id": "sk.gql.http",
        "itemId": "http-api-fundamentals",
        "groupId": "gql-schema",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Nền tảng HTTP/API; phần này không dạy GraphQL."
      },
      {
        "id": "sk.gql.node",
        "itemId": "nodejs-backend-fundamentals",
        "groupId": "gql-schema",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Nền tảng async và xử lý lỗi Node.js trước khi viết resolver."
      },
      {
        "id": "sk.gql.sec",
        "itemId": "backend-api-security",
        "groupId": "gql-perf",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Authentication, authorization và ownership dùng chung cho API; không thay demand control GraphQL."
      },
      {
        "id": "sk.gql.schema",
        "itemId": "graphql-schema-operations",
        "groupId": "gql-schema",
        "order": 2,
        "importance": "REQUIRED",
        "context": "Đọc SDL, viết query có variables và mutation input rõ ràng."
      },
      {
        "id": "sk.gql.resolvers",
        "itemId": "graphql-resolvers-dataloader",
        "groupId": "gql-perf",
        "order": 11,
        "importance": "REQUIRED",
        "context": "Theo resolver execution, lỗi nullable và batching N+1 có cache theo request."
      },
      {
        "id": "sk.gql.subscription",
        "itemId": "graphql-subscriptions-security",
        "groupId": "gql-live",
        "order": 20,
        "importance": "REQUIRED",
        "context": "Hiểu event stream, quyền theo resource và giới hạn chi phí truy vấn."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.gql.r1",
        "fromPlacementId": "sk.gql.http",
        "toPlacementId": "sk.gql.node",
        "type": "PREREQUISITE",
        "reason": "Hiểu giao thức HTTP trước khi triển khai GraphQL server."
      },
      {
        "id": "sk.gql.r2",
        "fromPlacementId": "sk.gql.node",
        "toPlacementId": "sk.gql.sec",
        "type": "PREREQUISITE",
        "reason": "Hiểu ranh giới runtime trước khi áp authentication và ownership."
      },
      {
        "id": "sk.gql.r3",
        "fromPlacementId": "sk.gql.node",
        "toPlacementId": "sk.gql.schema",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Nền tảng async/runtime hỗ trợ đọc resolver examples."
      },
      {
        "id": "sk.gql.r4",
        "fromPlacementId": "sk.gql.schema",
        "toPlacementId": "sk.gql.resolvers",
        "type": "PREREQUISITE",
        "reason": "Đọc schema và operation trước khi theo dõi execution."
      },
      {
        "id": "sk.gql.r5",
        "fromPlacementId": "sk.gql.sec",
        "toPlacementId": "sk.gql.subscription",
        "type": "PREREQUISITE",
        "reason": "Giữ authorization theo resource khi phát dữ liệu sự kiện."
      },
      {
        "id": "sk.gql.r6",
        "fromPlacementId": "sk.gql.resolvers",
        "toPlacementId": "sk.gql.subscription",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Hiểu chi phí resolver trước khi thiết kế demand control."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.backend",
        "reason": "Tích hợp GraphQL vào hạ tầng API tổng thể."
      }
    ],
    "coverageManifest": {
      "benchmarks": [
        {
          "url": "https://graphql.org/learn/",
          "title": "GraphQL official Learn curriculum",
          "publisher": "GraphQL Foundation",
          "accessedAt": "2026-10-18",
          "version": "Official Learn curriculum inspected 2026-10-18",
          "category": "OFFICIAL",
          "useBasis": "Bounded GraphQL foundations: schema/operations/execution, batching, subscriptions and security; production/federation outside current scope."
        }
      ],
      "requirements": [
        {
          "id": "http-api-fundamentals",
          "topic": "HTTP và API",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "http-api-fundamentals.outcome.validation-ownership",
              "description": "Kiểm tra cấu trúc đầu vào riêng với quyền sở hữu tài nguyên; xác thực thành công không cấp quyền truy cập đối tượng.",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "http-api-fundamentals",
                  "outcomeId": "http-api-fundamentals.outcome.validation-ownership",
                  "coreIdeaIds": [
                    "http.validation-ownership"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.rest-security"
                  ]
                }
              ]
            },
            {
              "id": "http-api-fundamentals.outcome.pagination",
              "description": "Đặt giới hạn kích thước trang, thứ tự ổn định và quy tắc tiếp tục để người gọi biết dữ liệu nào có thể thay đổi giữa các trang.",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "http-api-fundamentals",
                  "outcomeId": "http-api-fundamentals.outcome.pagination",
                  "coreIdeaIds": [
                    "http.pagination"
                  ],
                  "resourceIds": [
                    "resource.sql.postgresql18.limit-offset"
                  ]
                }
              ]
            },
            {
              "id": "http-api-fundamentals.outcome.timeouts-retries",
              "description": "Giới hạn thời gian chờ và chỉ retry thao tác có ngữ nghĩa an toàn hoặc khóa idempotency phù hợp.",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "http-api-fundamentals",
                  "outcomeId": "http-api-fundamentals.outcome.timeouts-retries",
                  "coreIdeaIds": [
                    "http.timeout-retry-budget"
                  ],
                  "resourceIds": [
                    "resource.backend.azure.retry",
                    "resource.backend.aws.timeouts-retries",
                    "resource.backend.aws.idempotent-apis"
                  ]
                }
              ]
            },
            {
              "id": "http-api-fundamentals.outcome.protocol-versions",
              "description": "Phân biệt semantics HTTP dùng chung với cách truyền thông điệp của HTTP/1.1, HTTP/2 và HTTP/3 trên các transport khác nhau.",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "http-api-fundamentals",
                  "outcomeId": "http-api-fundamentals.outcome.protocol-versions",
                  "coreIdeaIds": [
                    "http.protocol-semantics-and-versions"
                  ],
                  "resourceIds": [
                    "resource.network.mdnoverview.current",
                    "resource.network.rfc9110",
                    "resource.network.rfc9112",
                    "resource.network.rfc9113",
                    "resource.network.rfc9114"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "nodejs-backend-fundamentals",
          "topic": "Nền tảng Backend Node.js",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "nodejs-backend-fundamentals.outcome.1",
              "description": "Giải thích vì sao I/O không chặn hỗ trợ nhiều request đồng thời",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "nodejs-backend-fundamentals",
                  "outcomeId": "nodejs-backend-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "node.async"
                  ],
                  "resourceIds": [
                    "resource.src.learn.node-loop",
                    "resource.src.learn.js-async"
                  ]
                }
              ]
            },
            {
              "id": "nodejs-backend-fundamentals.outcome.2",
              "description": "Nhận biết công việc CPU blocking và tác vụ không giới hạn",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "nodejs-backend-fundamentals",
                  "outcomeId": "nodejs-backend-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "node.boundary"
                  ],
                  "resourceIds": [
                    "resource.src.node",
                    "resource.src.http"
                  ]
                }
              ]
            },
            {
              "id": "nodejs-backend-fundamentals.outcome.3",
              "description": "Validate input và ánh xạ lỗi sang ngữ nghĩa HTTP",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "nodejs-backend-fundamentals",
                  "outcomeId": "nodejs-backend-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "node.lifecycle"
                  ],
                  "resourceIds": [
                    "resource.src.learn.node-env"
                  ]
                }
              ]
            },
            {
              "id": "nodejs-backend-fundamentals.outcome.4",
              "description": "Quản lý cấu hình và shutdown có thể dự đoán",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "nodejs-backend-fundamentals",
                  "outcomeId": "nodejs-backend-fundamentals.outcome.4",
                  "coreIdeaIds": [
                    "node.errors",
                    "node.modules"
                  ],
                  "resourceIds": [
                    "resource.src.node",
                    "resource.src.learn.node-modules"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "backend-api-security",
          "topic": "Danh tính phiên và quyền trên API",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "backend-api-security.outcome.authentication-authorization",
              "description": "Phân biệt nhận diện actor với quyết định actor được làm gì trên một resource cụ thể.",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-api-security",
                  "outcomeId": "backend-api-security.outcome.authentication-authorization",
                  "coreIdeaIds": [
                    "backend-api-security.identity-vs-permission"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.authorization",
                    "resource.backend.owasp.rest-security"
                  ]
                }
              ]
            },
            {
              "id": "backend-api-security.outcome.session-cookie",
              "description": "Chọn thuộc tính cookie phiên theo nhu cầu truyền HTTPS, truy cập từ JavaScript và gửi cross-site.",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-api-security",
                  "outcomeId": "backend-api-security.outcome.session-cookie",
                  "coreIdeaIds": [
                    "backend-api-security.session-cookie"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.session-management",
                    "resource.backend.mdn.cookies"
                  ]
                }
              ]
            },
            {
              "id": "backend-api-security.outcome.resource-ownership",
              "description": "Kiểm tra quyền của actor trên đúng object tại mỗi request; ID đoán được hoặc token hợp lệ không tự cấp quyền sở hữu.",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-api-security",
                  "outcomeId": "backend-api-security.outcome.resource-ownership",
                  "coreIdeaIds": [
                    "backend-api-security.resource-ownership"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.authorization"
                  ]
                }
              ]
            },
            {
              "id": "backend-api-security.outcome.safe-errors",
              "description": "Từ chối theo mặc định, giữ mã lỗi ổn định và không trả stack trace, token hay nội dung nhạy cảm.",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-api-security",
                  "outcomeId": "backend-api-security.outcome.safe-errors",
                  "coreIdeaIds": [
                    "backend-api-security.safe-denial"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.rest-security",
                    "resource.backend.owasp.logging"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "graphql-schema-operations",
          "topic": "GraphQL: Schema, Query và Mutation",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "graphql.schema",
              "description": "Đọc SDL và phân biệt kiểu input/output, nullable và danh sách.",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "graphql-schema-operations",
                  "outcomeId": "graphql.schema",
                  "coreIdeaIds": [
                    "graphql.sdl"
                  ],
                  "resourceIds": [
                    "resource.graphql.schema"
                  ]
                }
              ]
            },
            {
              "id": "graphql.query",
              "description": "Viết query có variables, chọn trường cần thiết và giải thích validation theo schema.",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "graphql-schema-operations",
                  "outcomeId": "graphql.query",
                  "coreIdeaIds": [
                    "graphql.query-variables"
                  ],
                  "resourceIds": [
                    "resource.graphql.queries"
                  ]
                }
              ]
            },
            {
              "id": "graphql.mutation",
              "description": "Thiết kế mutation input rõ ràng và phân biệt schema validation với business validation.",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "graphql-schema-operations",
                  "outcomeId": "graphql.mutation",
                  "coreIdeaIds": [
                    "graphql.mutation-input"
                  ],
                  "resourceIds": [
                    "resource.graphql.mutations"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "graphql-resolvers-dataloader",
          "topic": "GraphQL: Resolver, lỗi từng trường và DataLoader",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "graphql.resolve",
              "description": "Theo một query qua các field resolver và giữ authorization ở ranh giới truy cập dữ liệu.",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "graphql-resolvers-dataloader",
                  "outcomeId": "graphql.resolve",
                  "coreIdeaIds": [
                    "graphql.resolver"
                  ],
                  "resourceIds": [
                    "resource.graphql.execution",
                    "resource.graphql.authorization"
                  ]
                }
              ]
            },
            {
              "id": "graphql.errors",
              "description": "Giải thích partial data và cách lỗi Non-Null lan lên parent có thể null.",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "graphql-resolvers-dataloader",
                  "outcomeId": "graphql.errors",
                  "coreIdeaIds": [
                    "graphql.field-errors"
                  ],
                  "resourceIds": [
                    "resource.graphql.execution"
                  ]
                }
              ]
            },
            {
              "id": "graphql.batch",
              "description": "Nhận diện N+1 và viết batch trả đúng thứ tự key, cô lập cache theo request.",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "graphql-resolvers-dataloader",
                  "outcomeId": "graphql.batch",
                  "coreIdeaIds": [
                    "graphql.dataloader"
                  ],
                  "resourceIds": [
                    "resource.graphql.dataloader"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "graphql-subscriptions-security",
          "topic": "GraphQL: Subscription và kiểm soát chi phí truy vấn",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "graphql.subscription",
              "description": "Giải thích subscription sinh chuỗi kết quả từ event source và cần quản lý vòng đời.",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "graphql-subscriptions-security",
                  "outcomeId": "graphql.subscription",
                  "coreIdeaIds": [
                    "graphql.event-stream"
                  ],
                  "resourceIds": [
                    "resource.graphql.subscriptions"
                  ]
                }
              ]
            },
            {
              "id": "graphql.access",
              "description": "Áp quyền actor/resource ở domain khi đọc query, ghi mutation và phát dữ liệu subscription.",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "graphql-subscriptions-security",
                  "outcomeId": "graphql.access",
                  "coreIdeaIds": [
                    "graphql.authorization"
                  ],
                  "resourceIds": [
                    "resource.graphql.authorization"
                  ]
                }
              ]
            },
            {
              "id": "graphql.cost",
              "description": "Chọn các lớp giới hạn truy vấn dựa trên số lượng, độ sâu và chi phí field.",
              "scopeOutcomeIds": [
                "scope.graphql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "graphql-subscriptions-security",
                  "outcomeId": "graphql.cost",
                  "coreIdeaIds": [
                    "graphql.demand-control"
                  ],
                  "resourceIds": [
                    "resource.graphql.security"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.html",
    "slug": "html",
    "title": "HTML5",
    "description": "Lộ trình chuẩn mực HTML5: Cấu trúc ngữ nghĩa (Semantic markup), Biểu mẫu xác thực phía client, Trợ năng WCAG và SEO kỹ thuật.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "HTML5"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.html",
          "description": "Lộ trình chuẩn mực HTML5: Cấu trúc ngữ nghĩa (Semantic markup), Biểu mẫu xác thực phía client, Trợ năng WCAG và SEO kỹ thuật."
        }
      ]
    },
    "groups": [
      {
        "id": "html-semantics",
        "title": "Ngữ nghĩa và Cấu trúc Tài liệu",
        "order": 0
      },
      {
        "id": "html-a11y",
        "title": "Khả năng Tiếp cận và Trợ năng Web",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.html.core",
        "itemId": "html5-semantic-structure",
        "groupId": "html-semantics",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Thẻ ngữ nghĩa header, main, nav, article và form."
      },
      {
        "id": "sk.html.a11y",
        "itemId": "web-accessibility-responsive",
        "groupId": "html-a11y",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Tiêu chuẩn WCAG 2.2 và hỗ trợ trình đọc màn hình."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.html.r1",
        "fromPlacementId": "sk.html.core",
        "toPlacementId": "sk.html.a11y",
        "type": "PREREQUISITE",
        "reason": "Ngữ nghĩa chuẩn là tiền đề bắt buộc của khả năng tiếp cận."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.css",
        "reason": "Định hình giao diện cho tài liệu HTML với CSS."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "html5-semantic-structure",
          "topic": "Cấu trúc ngữ nghĩa HTML5, Forms và Khả năng truy cập Web",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "html5.outcome.semantics",
              "description": "Xây dựng cây cấu trúc trang web rõ nghĩa giúp bộ máy tìm kiếm (SEO) và trình đọc màn hình hiểu đúng bố cục.",
              "scopeOutcomeIds": [
                "scope.html"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "html5-semantic-structure",
                  "outcomeId": "html5.outcome.semantics",
                  "coreIdeaIds": [
                    "html.semantics"
                  ],
                  "resourceIds": [
                    "resource.src.official.html"
                  ]
                }
              ]
            },
            {
              "id": "html5.outcome.forms",
              "description": "Tạo biểu mẫu nhập liệu có validate tích hợp phía client và thông báo lỗi trợ năng.",
              "scopeOutcomeIds": [
                "scope.html"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "html5-semantic-structure",
                  "outcomeId": "html5.outcome.forms",
                  "coreIdeaIds": [
                    "html.form-labels"
                  ],
                  "resourceIds": [
                    "resource.src.official.html"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "web-accessibility-responsive",
          "topic": "Giao diện dễ tiếp cận và thích ứng",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "web-accessibility-responsive.outcome.1",
              "description": "Chỉ tạo widget tùy chỉnh khi ngữ nghĩa gốc không thể biểu đạt tương tác cần thiết.",
              "scopeOutcomeIds": [
                "scope.html"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "web-accessibility-responsive",
                  "outcomeId": "web-accessibility-responsive.outcome.1",
                  "coreIdeaIds": [
                    "web-accessibility-responsive.semantics"
                  ],
                  "resourceIds": [
                    "resource.src.html-standard",
                    "resource.src.wcag"
                  ]
                }
              ]
            },
            {
              "id": "web-accessibility-responsive.outcome.2",
              "description": "Thử toàn bộ luồng mà không dùng chuột và kiểm tra focus sau các cập nhật động.",
              "scopeOutcomeIds": [
                "scope.html"
              ],
              "status": "PARTIAL",
              "mappings": [
                            {
                              "itemId": "web-accessibility-responsive",
                              "outcomeId": "web-accessibility-responsive.outcome.2",
                              "coreIdeaIds": [
                                "web-accessibility-responsive.keyboard"
                              ],
                              "resourceIds": [
                                "resource.src.wcag"
                              ]
                            }
                          ]
            },
            {
              "id": "web-accessibility-responsive.outcome.3",
              "description": "Xác minh cả khả năng tái bố cục lẫn việc hoàn thành tác vụ ở khung hẹp và khi phóng to chữ.",
              "scopeOutcomeIds": [
                "scope.html"
              ],
              "status": "PARTIAL",
              "mappings": [
                            {
                              "itemId": "web-accessibility-responsive",
                              "outcomeId": "web-accessibility-responsive.outcome.3",
                              "coreIdeaIds": [
                                "web-accessibility-responsive.reflow"
                              ],
                              "resourceIds": [
                                "resource.src.wcag"
                              ]
                            }
                          ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.java",
    "slug": "java",
    "kind": "SKILL_BASED",
    "title": "Java",
    "description": "Lộ trình học Java được ghép từ các Item NexEdu có thể tái sử dụng. Người học có thể chọn thứ tự khác; thứ tự hiển thị chỉ mang tính định hướng, không chứng minh điều kiện tiên quyết.",
    "status": "SUPPORTED",
    "scope": {
      "audience": "Người tự học Java",
      "inScope": [
        "Java"
      ],
      "outOfScope": [
        "Không chứng minh mastery hoặc job readiness"
      ],
      "entryAssumptions": [],
      "outcomes": [
        {
          "id": "scope.setup-runtime",
          "description": "setup runtime"
        },
        {
          "id": "scope.language-basics",
          "description": "language basics"
        },
        {
          "id": "scope.objects-composition",
          "description": "objects composition"
        },
        {
          "id": "scope.collections-generics",
          "description": "collections generics"
        },
        {
          "id": "scope.exceptions-resources",
          "description": "exceptions resources"
        },
        {
          "id": "scope.io",
          "description": "io"
        },
        {
          "id": "scope.streams-lambdas",
          "description": "streams lambdas"
        },
        {
          "id": "scope.concurrency",
          "description": "concurrency"
        },
        {
          "id": "scope.jvm-diagnostics",
          "description": "jvm diagnostics"
        },
        {
          "id": "scope.build-tools",
          "description": "build tools"
        },
        {
          "id": "scope.testing",
          "description": "testing"
        }
      ]
    },
    "groups": [
      {
        "id": "foundation",
        "title": "Ngôn ngữ Java Core, Collections & I/O",
        "order": 0
      },
      {
        "id": "concurrency-jvm",
        "title": "Streams, Concurrency & Chẩn đoán JVM",
        "order": 1
      },
      {
        "id": "build-testing",
        "title": "Build Tools, JUnit 5 & Mockito Testing",
        "order": 2
      }
    ],
    "choiceSets": [],
    "branches": [],
    "placements": [
      {
        "id": "java-fundamentals",
        "itemId": "java-fundamentals",
        "groupId": "foundation",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Nền tảng Java: dùng trong phạm vi Java."
      },
      {
        "id": "java-io-streams",
        "itemId": "java-io-streams",
        "groupId": "foundation",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Java I/O và xử lý luồng dữ liệu: dùng trong phạm vi Java."
      },
      {
        "id": "java-concurrency",
        "itemId": "java-concurrency",
        "groupId": "concurrency-jvm",
        "order": 2,
        "importance": "REQUIRED",
        "context": "Concurrency và Java Memory Model: dùng trong phạm vi Java."
      },
      {
        "id": "java-jvm-diagnostics",
        "itemId": "java-jvm-diagnostics",
        "groupId": "concurrency-jvm",
        "order": 3,
        "importance": "REQUIRED",
        "context": "Chẩn đoán JVM có bằng chứng: dùng trong phạm vi Java."
      },
      {
        "id": "java-build-testing",
        "itemId": "java-build-testing",
        "groupId": "build-testing",
        "order": 4,
        "importance": "REQUIRED",
        "context": "Build và kiểm thử ứng dụng Java: dùng trong phạm vi Java."
      }
    ],
    "relations": [
      {
        "id": "prerequisite.java-fundamentals.java-io-streams",
        "fromPlacementId": "java-fundamentals",
        "toPlacementId": "java-io-streams",
        "type": "PREREQUISITE",
        "reason": "Kiểu, exception và quản lý resource là nền để xử lý I/O."
      },
      {
        "id": "prerequisite.java-fundamentals.java-concurrency",
        "fromPlacementId": "java-fundamentals",
        "toPlacementId": "java-concurrency",
        "type": "PREREQUISITE",
        "reason": "Hiểu object và trạng thái trước khi chia sẻ trạng thái giữa threads."
      },
      {
        "id": "prerequisite.java-fundamentals.java-build-testing",
        "fromPlacementId": "java-fundamentals",
        "toPlacementId": "java-build-testing",
        "type": "PREREQUISITE",
        "reason": "Build/test áp dụng lên chương trình Java có behavior cụ thể."
      },
      {
        "id": "recommended.java-concurrency.java-jvm-diagnostics",
        "fromPlacementId": "java-concurrency",
        "toPlacementId": "java-jvm-diagnostics",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Chẩn đoán thread/state cần hiểu synchronization và visibility."
      }
    ],
    "links": [],
    "coverageManifest": {
      "requirements": [
        {
          "id": "setup-runtime",
          "topic": "setup runtime",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "java-fundamentals.outcome.setup",
              "description": "Cài và chạy đúng JDK, phân biệt mã nguồn Java với bytecode và tiến trình JVM; kiểm tra phiên bản công cụ thay vì giả định môi trường.",
              "scopeOutcomeIds": [
                "scope.setup-runtime"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "java-fundamentals",
                  "outcomeId": "java-fundamentals.outcome.setup",
                  "coreIdeaIds": [
                    "jf.setup"
                  ],
                  "resourceIds": [
                    "resource.java.dev.basics",
                    "resource.java.oracle.jls25"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "language-basics",
          "topic": "language basics",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "java-fundamentals.outcome.language",
              "description": "Viết biểu thức, khai báo kiểu, nhánh, vòng lặp và method với kiểu dữ liệu cùng luồng điều khiển tường minh.",
              "scopeOutcomeIds": [
                "scope.language-basics"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "java-fundamentals",
                  "outcomeId": "java-fundamentals.outcome.language",
                  "coreIdeaIds": [
                    "jf.language"
                  ],
                  "resourceIds": [
                    "resource.java.dev.basics",
                    "resource.java.oracle.jls25"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "objects-composition",
          "topic": "objects composition",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "java-fundamentals.outcome.objects",
              "description": "Mô hình hóa trạng thái và hành vi bằng class, interface và composition; giữ invariant qua API đối tượng thay vì kế thừa mặc định.",
              "scopeOutcomeIds": [
                "scope.objects-composition"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "java-fundamentals",
                  "outcomeId": "java-fundamentals.outcome.objects",
                  "coreIdeaIds": [
                    "jf.objects"
                  ],
                  "resourceIds": [
                    "resource.java.oracle.jls25",
                    "resource.java.oracle.jls25.classes"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "collections-generics",
          "topic": "collections generics",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "java-fundamentals.outcome.collections",
              "description": "Chọn List, Set hoặc Map theo ngữ nghĩa cần giữ; dùng generics và cặp equals/hashCode nhất quán khi phần tử là key hoặc tập hợp.",
              "scopeOutcomeIds": [
                "scope.collections-generics"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "java-fundamentals",
                  "outcomeId": "java-fundamentals.outcome.collections",
                  "coreIdeaIds": [
                    "jf.collections"
                  ],
                  "resourceIds": [
                    "resource.java.oracle.tutorial.collections",
                    "resource.java.oracle.util25",
                    "resource.java.oracle.jls25"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "exceptions-resources",
          "topic": "exceptions resources",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "java-fundamentals.outcome.exceptions",
              "description": "Phân biệt xử lý lỗi với luồng kết quả bình thường và giữ nguyên tài nguyên khi exception xảy ra.",
              "scopeOutcomeIds": [
                "scope.exceptions-resources"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "java-fundamentals",
                  "outcomeId": "java-fundamentals.outcome.exceptions",
                  "coreIdeaIds": [
                    "jf.exceptions"
                  ],
                  "resourceIds": [
                    "resource.java.oracle.tutorial.try-with-resources",
                    "resource.java.oracle.jls25"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "io",
          "topic": "io",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "java-io-streams.outcome.io",
              "description": "Chọn byte hay character I/O, chỉ định encoding văn bản và đóng file/socket kể cả khi xử lý phát sinh lỗi.",
              "scopeOutcomeIds": [
                "scope.io"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "java-io-streams",
                  "outcomeId": "java-io-streams.outcome.io",
                  "coreIdeaIds": [
                    "jios.io-boundaries"
                  ],
                  "resourceIds": [
                    "resource.java.oracle.nio25",
                    "resource.java.oracle.tutorial.try-with-resources"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "streams-lambdas",
          "topic": "streams lambdas",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "java-io-streams.outcome.streams",
              "description": "Tạo Stream pipeline có terminal operation, nêu rõ thứ tự và tránh dùng side effect để truyền trạng thái giữa các bước.",
              "scopeOutcomeIds": [
                "scope.streams-lambdas"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "java-io-streams",
                  "outcomeId": "java-io-streams.outcome.streams",
                  "coreIdeaIds": [
                    "jios.stream-pipeline"
                  ],
                  "resourceIds": [
                    "resource.java.oracle.stream25",
                    "resource.java.oracle.jls25"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "concurrency",
          "topic": "concurrency",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "java-concurrency.outcome.shared-state",
              "description": "Nhận diện thao tác đồng thời lên trạng thái có thể đổi và chọn một ranh giới đồng bộ bảo vệ toàn bộ invariant liên quan.",
              "scopeOutcomeIds": [
                "scope.concurrency"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "java-concurrency",
                  "outcomeId": "java-concurrency.outcome.shared-state",
                  "coreIdeaIds": [
                    "jcon.shared-state"
                  ],
                  "resourceIds": [
                    "resource.java.oracle.concurrent25",
                    "resource.java.oracle.jls25.threads"
                  ]
                }
              ]
            },
            {
              "id": "java-concurrency.outcome.visibility",
              "description": "Dùng happens-before/synchronization để giải thích visibility; không dùng sleep hoặc lần chạy quan sát được làm bằng chứng an toàn.",
              "scopeOutcomeIds": [
                "scope.concurrency"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "java-concurrency",
                  "outcomeId": "java-concurrency.outcome.visibility",
                  "coreIdeaIds": [
                    "jcon.happens-before"
                  ],
                  "resourceIds": [
                    "resource.java.oracle.jls25.threads"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "jvm-diagnostics",
          "topic": "jvm diagnostics",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "java-jvm-diagnostics.outcome.classify",
              "description": "Phân loại triệu chứng theo heap, native memory, thread hoặc CPU trước khi chọn công cụ và không mặc định mọi OOM đều do heap.",
              "scopeOutcomeIds": [
                "scope.jvm-diagnostics"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "java-jvm-diagnostics",
                  "outcomeId": "java-jvm-diagnostics.outcome.classify",
                  "coreIdeaIds": [
                    "jjd.classify"
                  ],
                  "resourceIds": [
                    "resource.java.oracle.jdk25.diagnostic-tools",
                    "resource.java.oracle.jdk25.jcmd"
                  ]
                }
              ]
            },
            {
              "id": "java-jvm-diagnostics.outcome.jcmd",
              "description": "Dùng jcmd để thu thập histogram, heap dump hoặc thread dump phù hợp; ghi rõ dump có thể lớn và chứa dữ liệu nhạy cảm.",
              "scopeOutcomeIds": [
                "scope.jvm-diagnostics"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "java-jvm-diagnostics",
                  "outcomeId": "java-jvm-diagnostics.outcome.jcmd",
                  "coreIdeaIds": [
                    "jjd.select-jcmd"
                  ],
                  "resourceIds": [
                    "resource.java.oracle.jdk25.jcmd",
                    "resource.java.oracle.jdk25.diagnostic-tools"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "build-tools",
          "topic": "build tools",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "java-build-testing.outcome.build-tool",
              "description": "Chạy build tái lập bằng Maven hoặc Gradle đã chọn, đọc dependency/test/task failure và phân biệt build descriptor của hai công cụ.",
              "scopeOutcomeIds": [
                "scope.build-tools"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "java-build-testing",
                  "outcomeId": "java-build-testing.outcome.build-tool",
                  "coreIdeaIds": [
                    "jbt.build-tool"
                  ],
                  "resourceIds": [
                    "resource.java.maven.five_minutes",
                    "resource.java.gradle.getting_started"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "testing",
          "topic": "testing",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "java-build-testing.outcome.junit",
              "description": "Viết unit test tập trung vào hành vi bình thường, biên và lỗi; không xem build xanh là bằng chứng đã kiểm tra mọi yêu cầu.",
              "scopeOutcomeIds": [
                "scope.testing"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "java-build-testing",
                  "outcomeId": "java-build-testing.outcome.junit",
                  "coreIdeaIds": [
                    "jbt.junit"
                  ],
                  "resourceIds": [
                    "resource.java.junit.6_1_3"
                  ]
                }
              ]
            }
          ]
        }
      ],
      "benchmarks": [
        {
          "category": "ROADMAP_SH",
          "title": "Java Developer Roadmap",
          "publisher": "roadmap.sh",
          "url": "https://roadmap.sh/java",
          "version": "live roadmap data; metadata updated 2026-01-27; observed 2026-10-10",
          "accessedAt": "2026-10-10",
          "useBasis": "Depth benchmark for Java minimum outcomes and source for development bootstrap topic candidates."
        },
        {
          "category": "OFFICIAL",
          "title": "Java Language Specification 21",
          "publisher": "Oracle",
          "url": "https://docs.oracle.com/javase/specs/jls/se21/html/",
          "version": "Java SE 21 edition (2023); inspected 2026-11-24",
          "accessedAt": "2026-11-24",
          "useBasis": "Normative language-semantics benchmark for this Java scope; platform APIs use their own versioned references."
        }
      ]
    }
  },
  {
    "id": "roadmap.javascript",
    "slug": "javascript",
    "title": "JavaScript",
    "description": "Lộ trình JavaScript hiện đại: ngữ nghĩa giá trị, lexical scoping, closures, event loop, bất đồng bộ Promise/async-await và ES6+ modules.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "JavaScript"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.javascript",
          "description": "Lộ trình JavaScript hiện đại: ngữ nghĩa giá trị, lexical scoping, closures, event loop, bất đồng bộ Promise/async-await và ES6+ modules."
        }
      ]
    },
    "groups": [
      {
        "id": "js-foundations",
        "title": "Ngữ pháp và Mô hình thực thi",
        "order": 0
      },
      {
        "id": "js-async",
        "title": "Bất đồng bộ và Module",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.js.prog",
        "itemId": "programming-foundations",
        "groupId": "js-foundations",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Lập luận về luồng điều khiển và ranh giới."
      },
      {
        "id": "sk.js.core",
        "itemId": "javascript-fundamentals",
        "groupId": "js-foundations",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Ngữ nghĩa giá trị, closure và Promise trong JS."
      },
      {
        "id": "sk.js.git",
        "itemId": "git-collaboration",
        "groupId": "js-async",
        "order": 10,
        "importance": "RECOMMENDED",
        "context": "Quản lý phiên bản mã nguồn JS."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.js.r1",
        "fromPlacementId": "sk.js.prog",
        "toPlacementId": "sk.js.core",
        "type": "PREREQUISITE",
        "reason": "Tư duy lập trình là nền tảng của JavaScript."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.typescript",
        "reason": "Mở rộng lên hệ thống kiểu tĩnh TypeScript an toàn."
      },
      {
        "id": "link.1",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.react",
        "reason": "Xây dựng giao diện tương tác với React."
      },
      {
        "id": "link.2",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.nodejs",
        "reason": "Phát triển dịch vụ phía máy chủ với Node.js."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "programming-foundations",
          "topic": "Nguyên lý lập trình",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "programming-foundations.outcome.debugging",
              "description": "Thu hẹp lỗi bằng cách tái hiện, quan sát trạng thái ở ranh giới liên quan và kiểm tra từng giả thuyết bằng bằng chứng.",
              "scopeOutcomeIds": [
                "scope.javascript"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "programming-foundations",
                  "outcomeId": "programming-foundations.outcome.debugging",
                  "coreIdeaIds": [
                    "programming-foundations.debugging-evidence"
                  ],
                  "resourceIds": [
                    "resource.network.sre.troubleshooting"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "javascript-fundamentals",
          "topic": "JavaScript cơ bản",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "javascript-fundamentals.outcome.1",
              "description": "Kiểm tra dữ liệu tại ranh giới đầu vào thay vì trông cậy vào ép kiểu.",
              "scopeOutcomeIds": [
                "scope.javascript"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "javascript-fundamentals",
                  "outcomeId": "javascript-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "javascript-fundamentals.values"
                  ],
                  "resourceIds": [
                    "resource.src.js-guide"
                  ]
                }
              ]
            },
            {
              "id": "javascript-fundamentals.outcome.2",
              "description": "Ưu tiên trạng thái tường minh khi vòng đời hoặc phạm vi chia sẻ chưa rõ ràng.",
              "scopeOutcomeIds": [
                "scope.javascript"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "javascript-fundamentals",
                  "outcomeId": "javascript-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "javascript-fundamentals.scope"
                  ],
                  "resourceIds": [
                    "resource.src.js-guide"
                  ]
                }
              ]
            },
            {
              "id": "javascript-fundamentals.outcome.3",
              "description": "Dùng hủy tác vụ hoặc timeout khi thao tác cần có thời hạn rõ ràng.",
              "scopeOutcomeIds": [
                "scope.javascript"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "javascript-fundamentals",
                  "outcomeId": "javascript-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "javascript-fundamentals.async"
                  ],
                  "resourceIds": [
                    "resource.src.js-guide"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "git-collaboration",
          "topic": "Cộng tác với Git",
          "importance": "RECOMMENDED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "git-collaboration.outcome.snapshot",
              "description": "Phân biệt working tree, index và commit để biết chính xác nội dung nào sẽ đi vào snapshot tiếp theo.",
              "scopeOutcomeIds": [
                "scope.javascript"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "git-collaboration",
                  "outcomeId": "git-collaboration.outcome.snapshot",
                  "coreIdeaIds": [
                    "git.snapshot"
                  ],
                  "resourceIds": [
                    "resource.git.pro.recording-changes"
                  ]
                }
              ]
            },
            {
              "id": "git-collaboration.outcome.refs-remotes",
              "description": "Đọc refs, log và diff; phân biệt fetch cập nhật remote-tracking ref với merge/rebase đưa thay đổi vào nhánh hiện tại.",
              "scopeOutcomeIds": [
                "scope.javascript"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "git-collaboration",
                  "outcomeId": "git-collaboration.outcome.refs-remotes",
                  "coreIdeaIds": [
                    "git.refs-remotes"
                  ],
                  "resourceIds": [
                    "resource.git.pro.recording-changes",
                    "resource.git.pro.rebase"
                  ]
                }
              ]
            },
            {
              "id": "git-collaboration.outcome.branches-conflicts",
              "description": "Tích hợp nhánh bằng merge hoặc rebase theo bối cảnh chia sẻ; tự chọn ý nghĩa khi có conflict và xác minh kết quả trước commit.",
              "scopeOutcomeIds": [
                "scope.javascript"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "git-collaboration",
                  "outcomeId": "git-collaboration.outcome.branches-conflicts",
                  "coreIdeaIds": [
                    "git.branches-conflicts"
                  ],
                  "resourceIds": [
                    "resource.git.pro.rebase",
                    "resource.git.pro.branching-merging"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.kubernetes",
    "slug": "kubernetes",
    "title": "Kubernetes",
    "description": "Lộ trình điều phối container Kubernetes: Pods, Deployments, Services, ConfigMaps/Secrets, Ingress Controllers, StatefulSets và giám sát cụm.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Kubernetes"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.kubernetes",
          "description": "Lộ trình điều phối container Kubernetes: Pods, Deployments, Services, ConfigMaps/Secrets, Ingress Controllers, StatefulSets và giám sát cụm."
        }
      ]
    },
    "groups": [
      {
        "id": "k8s-workloads",
        "title": "Kiến trúc Cụm và Đối tượng Tải cơ bản",
        "order": 0
      },
      {
        "id": "k8s-networking",
        "title": "Mạng Cụm, Ingress và Cấu hình",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.k8s.dk",
        "itemId": "docker",
        "groupId": "k8s-workloads",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Container image là đơn vị thực thi của Kubernetes."
      },
      {
        "id": "sk.k8s.core",
        "itemId": "kubernetes-fundamentals",
        "groupId": "k8s-workloads",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Control plane, Pods, Deployments, ReplicaSets."
      },
      {
        "id": "sk.k8s.ing",
        "itemId": "kubernetes-networking-ingress",
        "groupId": "k8s-networking",
        "order": 10,
        "importance": "REQUIRED",
        "context": "ClusterIP, NodePort, LoadBalancer và Ingress routing."
      },
      {
        "id": "sk.k8s.obs",
        "itemId": "observability-performance-fundamentals",
        "groupId": "k8s-networking",
        "order": 11,
        "importance": "REQUIRED",
        "context": "Giám sát tài nguyên cụm với Prometheus và Grafana."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.k8s.r1",
        "fromPlacementId": "sk.k8s.dk",
        "toPlacementId": "sk.k8s.core",
        "type": "PREREQUISITE",
        "reason": "Bắt buộc hiểu Docker trước khi học Kubernetes."
      },
      {
        "id": "sk.k8s.r2",
        "fromPlacementId": "sk.k8s.core",
        "toPlacementId": "sk.k8s.ing",
        "type": "PREREQUISITE",
        "reason": "Nắm rõ Pod/Deployment trước khi cấu hình dịch vụ mạng Ingress."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.devops",
        "reason": "Xem cách Kubernetes vận hành trong quy trình DevOps hoàn chỉnh."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "docker",
          "topic": "Docker",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "docker.outcome.1",
              "description": "Giải thích image khác container thế nào",
              "scopeOutcomeIds": [
                "scope.kubernetes"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "docker",
                  "outcomeId": "docker.outcome.1",
                  "coreIdeaIds": [
                    "docker.image"
                  ],
                  "resourceIds": [
                    "resource.src.docker"
                  ]
                }
              ]
            },
            {
              "id": "docker.outcome.2",
              "description": "Build image với input có kiểm soát",
              "scopeOutcomeIds": [
                "scope.kubernetes"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "docker",
                  "outcomeId": "docker.outcome.2",
                  "coreIdeaIds": [
                    "docker.build"
                  ],
                  "resourceIds": [
                    "resource.src.learn.docker-build",
                    "resource.src.learn.docker-secrets"
                  ]
                }
              ]
            },
            {
              "id": "docker.outcome.3",
              "description": "Tách nội dung image bất biến khỏi cấu hình và dữ liệu lúc chạy",
              "scopeOutcomeIds": [
                "scope.kubernetes"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "docker",
                  "outcomeId": "docker.outcome.3",
                  "coreIdeaIds": [
                    "docker.runtime"
                  ],
                  "resourceIds": [
                    "resource.src.learn.docker-runtime",
                    "resource.src.learn.docker-volumes"
                  ]
                }
              ]
            },
            {
              "id": "docker.outcome.4",
              "description": "Nhận diện rủi ro vận hành và bảo mật container cơ bản",
              "scopeOutcomeIds": [
                "scope.kubernetes"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "docker",
                  "outcomeId": "docker.outcome.4",
                  "coreIdeaIds": [
                    "docker.network",
                    "docker.security"
                  ],
                  "resourceIds": [
                    "resource.src.learn.docker-runtime",
                    "resource.src.learn.docker-rootless"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "kubernetes-fundamentals",
          "topic": "Nền tảng Kubernetes",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "kubernetes-fundamentals.outcome.1",
              "description": "Giải thích desired state và reconciliation",
              "scopeOutcomeIds": [
                "scope.kubernetes"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "kubernetes-fundamentals",
                  "outcomeId": "kubernetes-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "k8s.state"
                  ],
                  "resourceIds": [
                    "resource.src.k8s"
                  ]
                }
              ]
            },
            {
              "id": "kubernetes-fundamentals.outcome.2",
              "description": "Phân biệt vai trò Pod, Deployment và Service",
              "scopeOutcomeIds": [
                "scope.kubernetes"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "kubernetes-fundamentals",
                  "outcomeId": "kubernetes-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "k8s.workload"
                  ],
                  "resourceIds": [
                    "resource.src.k8s"
                  ]
                }
              ]
            },
            {
              "id": "kubernetes-fundamentals.outcome.3",
              "description": "Cấu hình health/resource cơ bản cho workload",
              "scopeOutcomeIds": [
                "scope.kubernetes"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "kubernetes-fundamentals",
                  "outcomeId": "kubernetes-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "k8s.service"
                  ],
                  "resourceIds": [
                    "resource.src.learn.k8s-services"
                  ]
                }
              ]
            },
            {
              "id": "kubernetes-fundamentals.outcome.4",
              "description": "Chẩn đoán triệu chứng scheduling/readiness thường gặp",
              "scopeOutcomeIds": [
                "scope.kubernetes"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "kubernetes-fundamentals",
                  "outcomeId": "kubernetes-fundamentals.outcome.4",
                  "coreIdeaIds": [
                    "k8s.health",
                    "k8s.resources"
                  ],
                  "resourceIds": [
                    "resource.src.learn.k8s-probes",
                    "resource.src.learn.k8s-resources"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "kubernetes-networking-ingress",
          "topic": "Mạng lưới Kubernetes: Services, Ingress Controllers và CNI",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "k8s-net.outcome.ingress",
              "description": "Cấu hình Ingress resource để phân phối tải đến nhiều dịch vụ backend dựa trên tên miền và đường dẫn URI.",
              "scopeOutcomeIds": [
                "scope.kubernetes"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "kubernetes-networking-ingress",
                  "outcomeId": "k8s-net.outcome.ingress",
                  "coreIdeaIds": [
                    "k8s.service-abstraction"
                  ],
                  "resourceIds": [
                    "resource.src.official.kubernetes"
                  ]
                }
              ]
            },
            {
              "id": "k8s-net.outcome.services",
              "description": "Sử dụng Service ClusterIP làm điểm truy cập ổn định chịu tải cho tập hợp các Pods có IP thay đổi liên tục.",
              "scopeOutcomeIds": [
                "scope.kubernetes"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "kubernetes-networking-ingress",
                  "outcomeId": "k8s-net.outcome.services",
                  "coreIdeaIds": [
                    "k8s.ingress-gateway"
                  ],
                  "resourceIds": [
                    "resource.src.official.kubernetes"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "observability-performance-fundamentals",
          "topic": "Nền tảng Observability và Hiệu năng",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "observability-performance-fundamentals.outcome.1",
              "description": "Chọn tín hiệu theo câu hỏi vận hành",
              "scopeOutcomeIds": [
                "scope.kubernetes"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "observability-performance-fundamentals",
                  "outcomeId": "observability-performance-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "obs.signals"
                  ],
                  "resourceIds": [
                    "resource.src.learn.obs-signals"
                  ]
                }
              ]
            },
            {
              "id": "observability-performance-fundamentals.outcome.2",
              "description": "Diễn giải percentile và tail latency",
              "scopeOutcomeIds": [
                "scope.kubernetes"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "observability-performance-fundamentals",
                  "outcomeId": "observability-performance-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "obs.latency"
                  ],
                  "resourceIds": [
                    "resource.src.perf"
                  ]
                }
              ]
            },
            {
              "id": "observability-performance-fundamentals.outcome.3",
              "description": "Theo dấu request qua nhiều component",
              "scopeOutcomeIds": [
                "scope.kubernetes"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "observability-performance-fundamentals",
                  "outcomeId": "observability-performance-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "obs.saturation"
                  ],
                  "resourceIds": [
                    "resource.src.perf"
                  ]
                }
              ]
            },
            {
              "id": "observability-performance-fundamentals.outcome.4",
              "description": "Đo trước và sau thay đổi hiệu năng",
              "scopeOutcomeIds": [
                "scope.kubernetes"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "observability-performance-fundamentals",
                  "outcomeId": "observability-performance-fundamentals.outcome.4",
                  "coreIdeaIds": [
                    "obs.diagnosis",
                    "obs.objectives"
                  ],
                  "resourceIds": [
                    "resource.src.perf",
                    "resource.src.learn.obs-slo"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.linux",
    "slug": "linux",
    "title": "Linux",
    "description": "Lộ trình quản trị hệ điều hành Linux: Dòng lệnh Shell, Quản lý tiến trình (Processes & Signals), Phân quyền tập tin (File Permissions & ACL), Mạng máy chủ và Cấu hình.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Linux"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.linux",
          "description": "Lộ trình quản trị hệ điều hành Linux: Dòng lệnh Shell, Quản lý tiến trình (Processes & Signals), Phân quyền tập tin (File Permissions & ACL), Mạng máy chủ và Cấu hình."
        }
      ]
    },
    "groups": [
      {
        "id": "linux-shell",
        "title": "Tiến trình và Quyền hạn Hệ thống",
        "order": 0
      },
      {
        "id": "linux-services",
        "title": "Quản trị Dịch vụ và Mạng máy chủ",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.ln.core",
        "itemId": "linux-fundamentals",
        "groupId": "linux-shell",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Quản trị tiến trình ps, signal và quyền chmod."
      },
      {
        "id": "sk.ln.bash",
        "itemId": "bash-scripting-core",
        "groupId": "linux-services",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Tự động hóa tác vụ hệ thống với kịch bản Bash."
      },
      {
        "id": "sk.ln.admin",
        "itemId": "linux-system-administration",
        "groupId": "linux-services",
        "order": 11,
        "importance": "REQUIRED",
        "context": "Quản trị hệ thống nâng cao, systemd services, journalctl và network socket."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.ln.r1",
        "fromPlacementId": "sk.ln.core",
        "toPlacementId": "sk.ln.bash",
        "type": "PREREQUISITE",
        "reason": "Nắm lệnh hệ thống cơ bản trước khi viết kịch bản Bash."
      },
      {
        "id": "sk.ln.r2",
        "fromPlacementId": "sk.ln.core",
        "toPlacementId": "sk.ln.admin",
        "type": "PREREQUISITE",
        "reason": "Hiểu lệnh cơ bản trước khi quản trị dịch vụ systemd chuyên sâu."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.bash",
        "reason": "Nâng cao kỹ năng lập trình shell script tự động hóa."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "linux-fundamentals",
          "topic": "Nền tảng Linux",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "linux-fundamentals.outcome.1",
              "description": "Ưu tiên dừng êm thấm và kiểm tra log khi tiến trình thoát bất ngờ.",
              "scopeOutcomeIds": [
                "scope.linux"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "linux-fundamentals",
                  "outcomeId": "linux-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "linux-fundamentals.process"
                  ],
                  "resourceIds": [
                    "resource.src.linux-ps",
                    "resource.src.linux-signal"
                  ]
                }
              ]
            },
            {
              "id": "linux-fundamentals.outcome.2",
              "description": "Chỉ cấp quyền tối thiểu cần thiết và xác minh tài khoản mà tiến trình thực sự sử dụng.",
              "scopeOutcomeIds": [
                "scope.linux"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "linux-fundamentals",
                  "outcomeId": "linux-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "linux-fundamentals.permissions"
                  ],
                  "resourceIds": [
                    "resource.src.linux-ps",
                    "resource.src.linux-chmod"
                  ]
                }
              ]
            },
            {
              "id": "linux-fundamentals.outcome.3",
              "description": "Kiểm tra cấu hình và kết nối mà không làm lộ dữ liệu bộ phân giải riêng tư.",
              "scopeOutcomeIds": [
                "scope.linux"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "linux-fundamentals",
                  "outcomeId": "linux-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "linux-fundamentals.network"
                  ],
                  "resourceIds": [
                    "resource.src.linux-ip",
                    "resource.src.linux-resolv"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "bash-scripting-core",
          "topic": "Lập trình Bash Script: Biến, Cấu trúc Điều khiển và Xử lý Lỗi an toàn",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "bash.outcome.strict-mode",
              "description": "Luôn bắt đầu kịch bản Bash với `set -euo pipefail` để kịch bản dừng ngay lập tức khi gặp lỗi thay vì tiếp tục chạy gây thảm họa.",
              "scopeOutcomeIds": [
                "scope.linux"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "bash-scripting-core",
                  "outcomeId": "bash.outcome.strict-mode",
                  "coreIdeaIds": [
                    "bash.strict-mode-safety"
                  ],
                  "resourceIds": [
                    "resource.src.official.bash"
                  ]
                }
              ]
            },
            {
              "id": "bash.outcome.automation",
              "description": "Tự động hóa các tác vụ bảo trì định kỳ có ghi log và gửi thông báo lỗi chuẩn xác.",
              "scopeOutcomeIds": [
                "scope.linux"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "bash-scripting-core",
                  "outcomeId": "bash.outcome.automation",
                  "coreIdeaIds": [
                    "bash.exit-codes"
                  ],
                  "resourceIds": [
                    "resource.src.official.bash"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "linux-system-administration",
          "topic": "Quản trị Hệ thống Linux: Tiến trình, Systemd, Tường lửa và Quản lý Người dùng",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "linux-admin.outcome.systemd",
              "description": "Viết tệp cấu hình systemd service để ứng dụng tự động khởi động cùng hệ điều hành và tự hồi phục khi bị crash.",
              "scopeOutcomeIds": [
                "scope.linux"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "linux-system-administration",
                  "outcomeId": "linux-admin.outcome.systemd",
                  "coreIdeaIds": [
                    "linux.systemd-supervision"
                  ],
                  "resourceIds": [
                    "resource.linux.ubuntu.systemd-service"
                  ]
                }
              ]
            },
            {
              "id": "linux-admin.outcome.troubleshoot",
              "description": "Chạy service bằng tài khoản riêng và kiểm tra quyền tối thiểu; đọc log trước khi quyết định restart.",
              "scopeOutcomeIds": [
                "scope.linux"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "linux-system-administration",
                  "outcomeId": "linux-admin.outcome.troubleshoot",
                  "coreIdeaIds": [
                    "linux.least-privilege-permissions"
                  ],
                  "resourceIds": [
                    "resource.src.official.linux-man"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.machine-learning",
    "slug": "machine-learning",
    "title": "Học máy (Machine Learning)",
    "description": "Lộ trình Học máy cổ điển: Học có giám sát, Không giám sát, Kỹ nghệ đặc trưng, Đánh giá mô hình Precision/Recall/ROC-AUC và Scikit-Learn.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Học máy (Machine Learning)"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.machine-learning",
          "description": "Lộ trình Học máy cổ điển: Học có giám sát, Không giám sát, Kỹ nghệ đặc trưng, Đánh giá mô hình Precision/Recall/ROC-AUC và Scikit-Learn."
        }
      ]
    },
    "groups": [
      {
        "id": "ml-algorithms",
        "title": "Thuật toán Học máy và Trích xuất Đặc trưng",
        "order": 0
      },
      {
        "id": "ml-validation",
        "title": "Đánh giá Mô hình và Phòng chống Overfitting",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.ml.py",
        "itemId": "python-fundamentals",
        "groupId": "ml-algorithms",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Lập trình mô hình với thư viện Python."
      },
      {
        "id": "sk.ml.stat",
        "itemId": "statistics-experimental-reasoning",
        "groupId": "ml-algorithms",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Xác suất, phân phối và kiểm định thực nghiệm."
      },
      {
        "id": "sk.ml.core",
        "itemId": "machine-learning-fundamentals",
        "groupId": "ml-algorithms",
        "order": 2,
        "importance": "REQUIRED",
        "context": "Hồi quy tuyến tính, Cây quyết định, Random Forest."
      },
      {
        "id": "sk.ml.eval",
        "itemId": "ml-feature-engineering",
        "groupId": "ml-validation",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Cross-validation, chuẩn hóa đặc trưng và độ đo."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.ml.r1",
        "fromPlacementId": "sk.ml.py",
        "toPlacementId": "sk.ml.core",
        "type": "PREREQUISITE",
        "reason": "Python là công cụ lập trình thuật toán ML."
      },
      {
        "id": "sk.ml.r2",
        "fromPlacementId": "sk.ml.stat",
        "toPlacementId": "sk.ml.core",
        "type": "PREREQUISITE",
        "reason": "Toán thống kê là lý thuyết nền tảng của Machine Learning."
      },
      {
        "id": "sk.ml.r3",
        "fromPlacementId": "sk.ml.core",
        "toPlacementId": "sk.ml.eval",
        "type": "PREREQUISITE",
        "reason": "Hiểu thuật toán trước khi đánh giá và tinh chỉnh đặc trưng."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.deep-learning-pytorch",
        "reason": "Nâng cấp từ học máy truyền thống lên mạng nơ-ron sâu."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "python-fundamentals",
          "topic": "Nền tảng Python",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "python-fundamentals.outcome.1",
              "description": "Giải thích quan hệ giữa tên và object mutable",
              "scopeOutcomeIds": [
                "scope.machine-learning"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "py.names"
                  ],
                  "resourceIds": [
                    "resource.src.python",
                    "resource.src.python-controlflow"
                  ]
                }
              ]
            },
            {
              "id": "python-fundamentals.outcome.2",
              "description": "Chọn list, tuple, set hoặc dict theo mục đích",
              "scopeOutcomeIds": [
                "scope.machine-learning"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "py.collections"
                  ],
                  "resourceIds": [
                    "resource.src.python"
                  ]
                }
              ]
            },
            {
              "id": "python-fundamentals.outcome.3",
              "description": "Viết hàm có đầu vào, kết quả và cách báo lỗi rõ ràng",
              "scopeOutcomeIds": [
                "scope.machine-learning"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "py.iteration"
                  ],
                  "resourceIds": [
                    "resource.src.python",
                    "resource.src.python-controlflow"
                  ]
                }
              ]
            },
            {
              "id": "python-fundamentals.outcome.4",
              "description": "Tổ chức mã có thể dùng lại bằng module",
              "scopeOutcomeIds": [
                "scope.machine-learning"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.4",
                  "coreIdeaIds": [
                    "py.functions",
                    "py.errors"
                  ],
                  "resourceIds": [
                    "resource.src.python-controlflow",
                    "resource.src.python-typing",
                    "resource.src.python-errors",
                    "resource.src.python-modules"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "statistics-experimental-reasoning",
          "topic": "Thống kê và tư duy thực nghiệm",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "statistics-experimental-reasoning.outcome.1",
              "description": "Gắn đơn vị, quy tắc đưa dữ liệu vào và khoảng thời gian với từng thống kê.",
              "scopeOutcomeIds": [
                "scope.machine-learning"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "statistics-experimental-reasoning",
                  "outcomeId": "statistics-experimental-reasoning.outcome.1",
                  "coreIdeaIds": [
                    "statistics-experimental-reasoning.variation"
                  ],
                  "resourceIds": [
                    "resource.src.nist-stat"
                  ]
                }
              ]
            },
            {
              "id": "statistics-experimental-reasoning.outcome.2",
              "description": "Kiểm tra cách chọn mẫu và dữ liệu thiếu trước khi tăng cỡ mẫu.",
              "scopeOutcomeIds": [
                "scope.machine-learning"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "statistics-experimental-reasoning",
                  "outcomeId": "statistics-experimental-reasoning.outcome.2",
                  "coreIdeaIds": [
                    "statistics-experimental-reasoning.sampling"
                  ],
                  "resourceIds": [
                    "resource.src.nist-stat"
                  ]
                }
              ]
            },
            {
              "id": "statistics-experimental-reasoning.outcome.3",
              "description": "Báo cáo độ lớn hiệu ứng cùng độ bất định, không chỉ việc có vượt ngưỡng hay không.",
              "scopeOutcomeIds": [
                "scope.machine-learning"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "statistics-experimental-reasoning",
                  "outcomeId": "statistics-experimental-reasoning.outcome.3",
                  "coreIdeaIds": [
                    "statistics-experimental-reasoning.experiment"
                  ],
                  "resourceIds": [
                    "resource.src.nist-stat"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "machine-learning-fundamentals",
          "topic": "Nền tảng Machine Learning",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "machine-learning-fundamentals.outcome.1",
              "description": "Xác định target dự đoán và baseline phù hợp",
              "scopeOutcomeIds": [
                "scope.machine-learning"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "machine-learning-fundamentals",
                  "outcomeId": "machine-learning-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "ml.problem"
                  ],
                  "resourceIds": [
                    "resource.src.ml"
                  ]
                }
              ]
            },
            {
              "id": "machine-learning-fundamentals.outcome.2",
              "description": "Tách dữ liệu cho chọn mô hình và đánh giá cuối",
              "scopeOutcomeIds": [
                "scope.machine-learning"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "machine-learning-fundamentals",
                  "outcomeId": "machine-learning-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "ml.splits"
                  ],
                  "resourceIds": [
                    "resource.src.ml"
                  ]
                }
              ]
            },
            {
              "id": "machine-learning-fundamentals.outcome.3",
              "description": "Chọn và diễn giải metric theo chi phí lỗi; so sánh với baseline và đặc điểm dữ liệu.",
              "scopeOutcomeIds": [
                "scope.machine-learning"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "machine-learning-fundamentals",
                  "outcomeId": "machine-learning-fundamentals.outcome.3",
                  "coreIdeaIds": [
                                   "ml.metrics"
                                 ],
                  "resourceIds": [
                                   "resource.src.learn.ml-metrics",
                                   "resource.src.learn.ml-metrics-vi"
                                 ]
                }
              ]
            },
            {
              "id": "machine-learning-fundamentals.outcome.4",
              "description": "Nhận biết leakage và khác biệt phân phối",
              "scopeOutcomeIds": [
                "scope.machine-learning"
              ],
              "status": "PARTIAL",
              "mappings": [
                            {
                              "itemId": "machine-learning-fundamentals",
                              "outcomeId": "machine-learning-fundamentals.outcome.4",
                              "coreIdeaIds": [
                                "ml.shift"
                              ],
                              "resourceIds": [
                                "resource.src.learn.ml-production"
                              ]
                            }
                          ]
            },
            {
              "id": "machine-learning-fundamentals.outcome.5",
              "description": "Đánh giá generalization trên dữ liệu chưa dùng để huấn luyện, giữ validation cho lựa chọn và test cho đánh giá cuối.",
              "scopeOutcomeIds": [
                "scope.machine-learning"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "machine-learning-fundamentals",
                  "outcomeId": "machine-learning-fundamentals.outcome.5",
                  "coreIdeaIds": [
                    "ml.generalize"
                  ],
                  "resourceIds": [
                    "resource.src.ml"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "ml-feature-engineering",
          "topic": "Kỹ thuật Đặc trưng và Đánh giá Mô hình Học máy với Scikit-Learn",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "ml-features.outcome.pipeline",
              "description": "Xây dựng Scikit-Learn Pipeline tự động hóa tiền xử lý dữ liệu ngăn ngừa hiện tượng rò rỉ thông tin (Data Leakage).",
              "scopeOutcomeIds": [
                "scope.machine-learning"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "ml-feature-engineering",
                  "outcomeId": "ml-features.outcome.pipeline",
                  "coreIdeaIds": [
                    "ml.data-leakage-prevention"
                  ],
                  "resourceIds": [
                    "resource.src.official.scikit-learn"
                  ]
                }
              ]
            },
            {
              "id": "ml-features.outcome.evaluation",
              "description": "Lựa chọn đúng chỉ số đánh giá (F1-score thay vì Accuracy) khi bài toán có tỷ lệ dữ liệu mất cân bằng nghiêm trọng.",
              "scopeOutcomeIds": [
                "scope.machine-learning"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "ml-feature-engineering",
                  "outcomeId": "ml-features.outcome.evaluation",
                  "coreIdeaIds": [
                    "ml.precision-recall-tradeoff"
                  ],
                  "resourceIds": [
                    "resource.src.official.scikit-learn"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.microservices",
    "slug": "microservices",
    "title": "Kiến trúc Microservices",
    "description": "Lộ trình Kiến trúc Vi dịch vụ: Phân rã theo Domain-Driven Design (DDD), Database-per-service, API Gateway, Service Mesh và Quản trị giao dịch Saga.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Kiến trúc Microservices"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.microservices",
          "description": "Lộ trình Kiến trúc Vi dịch vụ: Phân rã theo Domain-Driven Design (DDD), Database-per-service, API Gateway, Service Mesh và Quản trị giao dịch Saga."
        }
      ]
    },
    "groups": [
      {
        "id": "ms-decomposition",
        "title": "Phân rã Ranh giới và Quản lý Dữ liệu",
        "order": 0
      },
      {
        "id": "ms-communication",
        "title": "Giao tiếp Dịch vụ và Giám sát Phân tán",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.ms.sd",
        "itemId": "system-design-principles",
        "groupId": "ms-decomposition",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Nguyên lý phân tán và độ sẵn sàng."
      },
      {
        "id": "sk.ms.core",
        "itemId": "microservices-architecture",
        "groupId": "ms-decomposition",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Bounded Contexts, Database-per-service, Saga pattern."
      },
      {
        "id": "sk.ms.resil",
        "itemId": "backend-distributed-failures",
        "groupId": "ms-communication",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Ngăn ngừa lỗi dây chuyền với Circuit Breaker."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.ms.r1",
        "fromPlacementId": "sk.ms.sd",
        "toPlacementId": "sk.ms.core",
        "type": "PREREQUISITE",
        "reason": "Nguyên lý hệ thống phân tán là nền tảng của Microservices."
      },
      {
        "id": "sk.ms.r2",
        "fromPlacementId": "sk.ms.core",
        "toPlacementId": "sk.ms.resil",
        "type": "PREREQUISITE",
        "reason": "Tách dịch vụ trước khi cài đặt cơ chế xử lý lỗi giao tiếp."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.apache-kafka",
        "reason": "Kết hợp giao tiếp bất đồng bộ qua kiến trúc hướng sự kiện."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "system-design-principles",
          "topic": "Nguyên lý Thiết kế Hệ thống Phân tán: Khả năng Mở rộng, Sẵn sàng và Định lý CAP",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "sys-design.outcome.cap",
              "description": "Đưa ra quyết định đánh đổi chuẩn xác giữa tính nhất quán chặt chẽ (CP) và tính sẵn sàng cao (AP) cho từng tính năng cụ thể.",
              "scopeOutcomeIds": [
                "scope.microservices"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "system-design-principles",
                  "outcomeId": "sys-design.outcome.cap",
                  "coreIdeaIds": [
                    "sys.cap-tradeoff"
                  ],
                  "resourceIds": [
                    "resource.src.official.martin-fowler-microservices"
                  ]
                }
              ]
            },
            {
              "id": "sys-design.outcome.scale-out",
              "description": "Thiết kế các dịch vụ backend không trạng thái (stateless) để có thể co giãn tự động (auto-scaling) theo lưu lượng truy cập.",
              "scopeOutcomeIds": [
                "scope.microservices"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "system-design-principles",
                  "outcomeId": "sys-design.outcome.scale-out",
                  "coreIdeaIds": [
                    "sys.stateless-scalability"
                  ],
                  "resourceIds": [
                    "resource.src.official.martin-fowler-microservices"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "microservices-architecture",
          "topic": "Kiến trúc Microservices và Thiết kế hướng Miền (Domain-Driven Design)",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "microservices.outcome.boundaries",
              "description": "Phân rã nghiệp vụ phức tạp thành các dịch vụ có độ tự chủ cao, có thể phát triển và triển khai độc lập.",
              "scopeOutcomeIds": [
                "scope.microservices"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "microservices-architecture",
                  "outcomeId": "microservices.outcome.boundaries",
                  "coreIdeaIds": [
                    "sys.database-per-service"
                  ],
                  "resourceIds": [
                    "resource.src.official.martin-fowler-microservices"
                  ]
                }
              ]
            },
            {
              "id": "microservices.outcome.database-per-service",
              "description": "Ngăn chặn sự phụ thuộc chéo nguy hiểm bằng cách nghiêm cấm việc một dịch vụ truy cập thẳng vào database của dịch vụ khác.",
              "scopeOutcomeIds": [
                "scope.microservices"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "microservices-architecture",
                  "outcomeId": "microservices.outcome.database-per-service",
                  "coreIdeaIds": [
                    "sys.saga-pattern"
                  ],
                  "resourceIds": [
                    "resource.src.official.martin-fowler-microservices"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "backend-distributed-failures",
          "topic": "Timeout và lỗi phân tán",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "backend-distributed-failures.outcome.timeout",
              "description": "Đặt timeout/deadline cho request và phân bổ thời gian còn lại cho dependency thay vì để một hop chờ vô hạn.",
              "scopeOutcomeIds": [
                "scope.microservices"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-distributed-failures",
                  "outcomeId": "backend-distributed-failures.outcome.timeout",
                  "coreIdeaIds": [
                    "backend-distributed-failures.deadline"
                  ],
                  "resourceIds": [
                    "resource.backend.aws.timeouts-retries",
                    "resource.backend.aws.idempotent-apis"
                  ]
                }
              ]
            },
            {
              "id": "backend-distributed-failures.outcome.partial-failure",
              "description": "Phân biệt lỗi transient với lỗi nghiệp vụ, giới hạn retry và làm side effect an toàn trước kết quả timeout chưa rõ.",
              "scopeOutcomeIds": [
                "scope.microservices"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-distributed-failures",
                  "outcomeId": "backend-distributed-failures.outcome.partial-failure",
                  "coreIdeaIds": [
                    "backend-distributed-failures.partial-failure"
                  ],
                  "resourceIds": [
                    "resource.backend.aws.timeouts-retries",
                    "resource.backend.azure.retry",
                    "resource.backend.sre.cascading-failures",
                    "resource.backend.sre.overload"
                  ]
                }
              ]
            },
            {
              "id": "backend-distributed-failures.outcome.telemetry",
              "description": "Đọc log/trace/metric có correlation không nhạy cảm để xác định service boundary có lỗi.",
              "scopeOutcomeIds": [
                "scope.microservices"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-distributed-failures",
                  "outcomeId": "backend-distributed-failures.outcome.telemetry",
                  "coreIdeaIds": [
                    "backend-distributed-failures.telemetry"
                  ],
                  "resourceIds": [
                    "resource.backend.otel.observability-primer",
                    "resource.backend.sre.monitoring",
                    "resource.backend.owasp.logging"
                  ]
                }
              ]
            },
            {
              "id": "backend-distributed-failures.outcome.performance",
              "description": "Dùng latency distribution, traffic, error rate và saturation để chọn bottleneck cần đo sâu hơn.",
              "scopeOutcomeIds": [
                "scope.microservices"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-distributed-failures",
                  "outcomeId": "backend-distributed-failures.outcome.performance",
                  "coreIdeaIds": [
                    "backend-distributed-failures.performance"
                  ],
                  "resourceIds": [
                    "resource.backend.sre.monitoring"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.mlops",
    "slug": "mlops",
    "title": "Vận hành Học máy (MLOps)",
    "description": "[CANDIDATE] Lộ trình MLOps: Quản lý phiên bản mô hình, Theo dõi thử nghiệm MLflow, Triển khai mô hình độ trễ thấp, Giám sát độ lệch Data Drift và Tái huấn luyện tự động.",
    "kind": "SKILL_BASED",
    "status": "DRAFT",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Vận hành Học máy (MLOps)"
      ],
      "outOfScope": [
        "Candidate testing; chưa cam kết đủ coverage hoặc job-ready."
      ],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.mlops",
          "description": "[CANDIDATE] Lộ trình MLOps: Quản lý phiên bản mô hình, Theo dõi thử nghiệm MLflow, Triển khai mô hình độ trễ thấp, Giám sát độ lệch Data Drift và Tái huấn luyện tự động."
        }
      ]
    },
    "groups": [
      {
        "id": "mlops-registry",
        "title": "Quản lý Phiên bản và Theo dõi Thử nghiệm",
        "order": 0
      },
      {
        "id": "mlops-serving",
        "title": "Phục vụ Mô hình và Giám sát Độ lệch",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.mlops.ml",
        "itemId": "machine-learning-fundamentals",
        "groupId": "mlops-registry",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Quy trình huấn luyện và đánh giá mô hình học máy."
      },
      {
        "id": "sk.mlops.core",
        "itemId": "mlops-lifecycle",
        "groupId": "mlops-registry",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Model Registry, tracking metrics và đóng gói artifact."
      },
      {
        "id": "sk.mlops.drift",
        "itemId": "mlops-monitoring-drift",
        "groupId": "mlops-serving",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Phát hiện Data Drift, Concept Drift và kích hoạt retraining."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.mlops.r1",
        "fromPlacementId": "sk.mlops.ml",
        "toPlacementId": "sk.mlops.core",
        "type": "PREREQUISITE",
        "reason": "Cần hiểu mô hình ML trước khi xây dựng hệ thống vận hành."
      },
      {
        "id": "sk.mlops.r2",
        "fromPlacementId": "sk.mlops.core",
        "toPlacementId": "sk.mlops.drift",
        "type": "PREREQUISITE",
        "reason": "Đăng ký mô hình trước khi theo dõi độ lệch dữ liệu lúc chạy."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.docker",
        "reason": "Đóng gói mô hình thành container để phục vụ inference."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "machine-learning-fundamentals",
          "topic": "Nền tảng Machine Learning",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "machine-learning-fundamentals.outcome.1",
              "description": "Xác định target dự đoán và baseline phù hợp",
              "scopeOutcomeIds": [
                "scope.mlops"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "machine-learning-fundamentals",
                  "outcomeId": "machine-learning-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "ml.problem"
                  ],
                  "resourceIds": [
                    "resource.src.ml"
                  ]
                }
              ]
            },
            {
              "id": "machine-learning-fundamentals.outcome.2",
              "description": "Tách dữ liệu cho chọn mô hình và đánh giá cuối",
              "scopeOutcomeIds": [
                "scope.mlops"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "machine-learning-fundamentals",
                  "outcomeId": "machine-learning-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "ml.splits"
                  ],
                  "resourceIds": [
                    "resource.src.ml"
                  ]
                }
              ]
            },
            {
              "id": "machine-learning-fundamentals.outcome.3",
              "description": "Chọn metric theo chi phí lỗi và cân bằng dữ liệu",
              "scopeOutcomeIds": [
                "scope.mlops"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "machine-learning-fundamentals",
                  "outcomeId": "machine-learning-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "ml.generalize"
                  ],
                  "resourceIds": [
                    "resource.src.ml"
                  ]
                }
              ]
            },
            {
              "id": "machine-learning-fundamentals.outcome.4",
              "description": "Nhận biết leakage và khác biệt phân phối",
              "scopeOutcomeIds": [
                "scope.mlops"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "machine-learning-fundamentals",
                  "outcomeId": "machine-learning-fundamentals.outcome.4",
                  "coreIdeaIds": [
                    "ml.metrics",
                    "ml.shift"
                  ],
                  "resourceIds": [
                    "resource.src.learn.ml-metrics",
                    "resource.src.learn.ml-metrics-vi",
                    "resource.src.learn.ml-production"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "mlops-lifecycle",
          "topic": "Vòng đời MLOps: Theo dõi Thử nghiệm, Quản lý Phiên bản Mô hình và Triển khai",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "mlops.outcome.registry",
              "description": "Kiểm soát chặt chẽ phiên bản mô hình được đưa lên production có khả năng rollback ngay lập tức khi phát sinh lỗi.",
              "scopeOutcomeIds": [
                "scope.mlops"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "mlops-lifecycle",
                  "outcomeId": "mlops.outcome.registry",
                  "coreIdeaIds": [
                    "mlops.reproducibility"
                  ],
                  "resourceIds": [
                    "resource.src.official.scikit-learn"
                  ]
                }
              ]
            },
            {
              "id": "mlops.outcome.drift",
              "description": "Thiết lập hệ thống cảnh báo sớm khi phân phối dữ liệu đầu vào thực tế lệch pha so với dữ liệu huấn luyện ban đầu.",
              "scopeOutcomeIds": [
                "scope.mlops"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "mlops-lifecycle",
                  "outcomeId": "mlops.outcome.drift",
                  "coreIdeaIds": [
                    "mlops.silent-degradation"
                  ],
                  "resourceIds": [
                    "resource.src.official.scikit-learn"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "mlops-monitoring-drift",
          "topic": "MLOps: Giám sát Mô hình, Data Drift & Tái huấn luyện Tự động",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "mlops-monitoring-drift.out.1",
              "description": "Duy trì độ chính xác và tin cậy của các mô hình Machine Learning khi môi trường kinh doanh thực tế thay đổi.",
              "scopeOutcomeIds": [
                "scope.mlops"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "mlops-monitoring-drift",
                  "outcomeId": "mlops-monitoring-drift.out.1",
                  "coreIdeaIds": [
                    "mlops-monitoring-drift.idea.drift"
                  ],
                  "resourceIds": [
                    "resource.src.official.mlflow"
                  ]
                }
              ]
            },
            {
              "id": "mlops-monitoring-drift.out.2",
              "description": "Tự động hóa chu kỳ vận hành mô hình khép kín từ giám sát đến cập nhật phiên bản mới.",
              "scopeOutcomeIds": [
                "scope.mlops"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "mlops-monitoring-drift",
                  "outcomeId": "mlops-monitoring-drift.out.2",
                  "coreIdeaIds": [
                    "mlops-monitoring-drift.idea.monitoring"
                  ],
                  "resourceIds": [
                    "resource.src.official.mlflow"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.mongodb",
    "slug": "mongodb",
    "title": "MongoDB",
    "description": "Lộ trình cơ sở dữ liệu tài liệu MongoDB: Lược đồ Document BSON, Aggregation Pipeline, Chỉ mục đa khóa và Chiến lược Sharding ngang.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "MongoDB"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.mongodb",
          "description": "Lộ trình cơ sở dữ liệu tài liệu MongoDB: Lược đồ Document BSON, Aggregation Pipeline, Chỉ mục đa khóa và Chiến lược Sharding ngang."
        }
      ]
    },
    "groups": [
      {
        "id": "mongo-doc",
        "title": "Mô hình Tài liệu và Đường ống Aggregation",
        "order": 0
      },
      {
        "id": "mongo-scale",
        "title": "Khả năng Mở rộng và Phân mảnh Sharding",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.mongo.prog",
        "itemId": "programming-foundations",
        "groupId": "mongo-doc",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Tư duy biểu diễn cấu trúc dữ liệu JSON/BSON."
      },
      {
        "id": "sk.mongo.core",
        "itemId": "mongodb-document-model",
        "groupId": "mongo-doc",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Nhúng vs Tham chiếu, Aggregation pipeline stages."
      },
      {
        "id": "sk.mongo.agg",
        "itemId": "mongodb-aggregation-pipeline",
        "groupId": "mongo-doc",
        "order": 2,
        "importance": "REQUIRED",
        "context": "Xây dựng đường ống tổng hợp phức tạp với $match, $group, $lookup và $project."
      },
      {
        "id": "sk.mongo.perf",
        "itemId": "sql-indexing-query-plans",
        "groupId": "mongo-scale",
        "order": 10,
        "importance": "RECOMMENDED",
        "context": "So sánh chiến lược lập chỉ mục giữa RDBMS và NoSQL."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.mongo.r1",
        "fromPlacementId": "sk.mongo.prog",
        "toPlacementId": "sk.mongo.core",
        "type": "PREREQUISITE",
        "reason": "Tư duy dữ liệu là nền tảng để thiết kế lược đồ MongoDB."
      },
      {
        "id": "sk.mongo.r2",
        "fromPlacementId": "sk.mongo.core",
        "toPlacementId": "sk.mongo.agg",
        "type": "PREREQUISITE",
        "reason": "Hiểu cấu trúc tài liệu trước khi xử lý biến đổi qua aggregation pipeline."
      },
      {
        "id": "sk.mongo.r3",
        "fromPlacementId": "sk.mongo.agg",
        "toPlacementId": "sk.mongo.perf",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Hiểu aggregation trước khi phân tích tối ưu chỉ mục."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.backend",
        "reason": "Xem cách MongoDB được dùng làm kho dữ liệu trong Backend."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "programming-foundations",
          "topic": "Nguyên lý lập trình",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "programming-foundations.outcome.debugging",
              "description": "Thu hẹp lỗi bằng cách tái hiện, quan sát trạng thái ở ranh giới liên quan và kiểm tra từng giả thuyết bằng bằng chứng.",
              "scopeOutcomeIds": [
                "scope.mongodb"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "programming-foundations",
                  "outcomeId": "programming-foundations.outcome.debugging",
                  "coreIdeaIds": [
                    "programming-foundations.debugging-evidence"
                  ],
                  "resourceIds": [
                    "resource.network.sre.troubleshooting"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "mongodb-document-model",
          "topic": "Mô hình tài liệu MongoDB và Thiết kế Lược đồ (Schema Design)",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "mongo-model.outcome.embed-vs-ref",
              "description": "Đưa ra quyết định nhúng hay tham chiếu dữ liệu dựa trên mô hình đọc/ghi thực tế của ứng dụng.",
              "scopeOutcomeIds": [
                "scope.mongodb"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "mongodb-document-model",
                  "outcomeId": "mongo-model.outcome.embed-vs-ref",
                  "coreIdeaIds": [
                    "mongo.embedding-philosophy"
                  ],
                  "resourceIds": [
                    "resource.src.official.mongodb"
                  ]
                }
              ]
            },
            {
              "id": "mongo-model.outcome.validation",
              "description": "Thiết lập JSON Schema Validation ở tầng collection để ngăn ngừa dữ liệu rác.",
              "scopeOutcomeIds": [
                "scope.mongodb"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "mongodb-document-model",
                  "outcomeId": "mongo-model.outcome.validation",
                  "coreIdeaIds": [
                    "mongo.document-size-limit"
                  ],
                  "resourceIds": [
                    "resource.src.official.mongodb"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "mongodb-aggregation-pipeline",
          "topic": "Xử lý dữ liệu với MongoDB Aggregation Pipeline",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "mongo-agg.outcome.stages",
              "description": "Xây dựng đường ống xử lý dữ liệu tuần tự với các giai đoạn được tối ưu thứ tự thực thi.",
              "scopeOutcomeIds": [
                "scope.mongodb"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "mongodb-aggregation-pipeline",
                  "outcomeId": "mongo-agg.outcome.stages",
                  "coreIdeaIds": [
                    "mongo.pipeline-stages"
                  ],
                  "resourceIds": [
                    "resource.src.official.mongodb"
                  ]
                }
              ]
            },
            {
              "id": "mongo-agg.outcome.lookup",
              "description": "Thực hiện phép JOIN dữ liệu linh hoạt giữa hai collection bằng giai đoạn $lookup.",
              "scopeOutcomeIds": [
                "scope.mongodb"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "mongodb-aggregation-pipeline",
                  "outcomeId": "mongo-agg.outcome.lookup",
                  "coreIdeaIds": [
                    "mongo.lookup-left-outer-join"
                  ],
                  "resourceIds": [
                    "resource.src.official.mongodb"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "sql-indexing-query-plans",
          "topic": "Chỉ mục SQL và Phân tích Kế hoạch Thực thi (EXPLAIN)",
          "importance": "RECOMMENDED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "sql-index.outcome.explain",
              "description": "Sử dụng lệnh EXPLAIN để phát hiện các truy vấn quét toàn bộ bảng (Seq Scan) gây lãng phí I/O đĩa.",
              "scopeOutcomeIds": [
                "scope.mongodb"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql-indexing-query-plans",
                  "outcomeId": "sql-index.outcome.explain",
                  "coreIdeaIds": [
                    "sql.btree-structure"
                  ],
                  "resourceIds": [
                    "resource.src.official.postgresql"
                  ]
                }
              ]
            },
            {
              "id": "sql-index.outcome.composite",
              "description": "Thiết kế chỉ mục kết hợp nhiều cột tuân theo đúng thứ tự lọc và sắp xếp (Equality then Range).",
              "scopeOutcomeIds": [
                "scope.mongodb"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql-indexing-query-plans",
                  "outcomeId": "sql-index.outcome.composite",
                  "coreIdeaIds": [
                    "sql.explain-analyze"
                  ],
                  "resourceIds": [
                    "resource.src.official.postgresql"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.mysql",
    "slug": "mysql",
    "title": "MySQL",
    "description": "Lộ trình MySQL và InnoDB engine: Buffer Pool, Redo/Undo Log, cơ chế khóa hàng Row Locking, mô hình sao chép Replication và Partitioning.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "MySQL"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.mysql",
          "description": "Lộ trình MySQL và InnoDB engine: Buffer Pool, Redo/Undo Log, cơ chế khóa hàng Row Locking, mô hình sao chép Replication và Partitioning."
        }
      ]
    },
    "groups": [
      {
        "id": "my-engine",
        "title": "Công cụ Lưu trữ InnoDB và Khóa",
        "order": 0
      },
      {
        "id": "my-perf",
        "title": "Tối ưu hóa Truy vấn và Sao chép",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.my.sql",
        "itemId": "sql",
        "groupId": "my-engine",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Cú pháp và ràng buộc SQL chuẩn."
      },
      {
        "id": "sk.my.core",
        "itemId": "mysql-innodb-engine",
        "groupId": "my-engine",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Kiến trúc InnoDB, Buffer Pool, Clustered Index."
      },
      {
        "id": "sk.my.idx",
        "itemId": "sql-indexing-query-plans",
        "groupId": "my-perf",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Tối ưu hóa chỉ mục tránh quét toàn bộ bảng."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.my.r1",
        "fromPlacementId": "sk.my.sql",
        "toPlacementId": "sk.my.core",
        "type": "PREREQUISITE",
        "reason": "Nắm vững SQL trước khi đi sâu vào engine InnoDB."
      },
      {
        "id": "sk.my.r2",
        "fromPlacementId": "sk.my.core",
        "toPlacementId": "sk.my.idx",
        "type": "PREREQUISITE",
        "reason": "Hiểu cấu trúc Clustered Index trước khi tạo chỉ mục phụ."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.sql",
        "reason": "Củng cố tư duy mô hình hóa dữ liệu quan hệ."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "sql",
          "topic": "SQL",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "sql.outcome.select-null",
              "description": "Dự đoán hàng được chọn với WHERE, NULL và ba giá trị logic; dùng IS NULL thay vì so sánh NULL bằng dấu bằng.",
              "scopeOutcomeIds": [
                "scope.mysql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.select-null",
                  "coreIdeaIds": [
                    "sql.select-null"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.tutorial.select",
                    "resource.postgresql.18.tutorial"
                  ]
                }
              ]
            },
            {
              "id": "sql.outcome.joins-grain",
              "description": "Chọn khóa join và nêu grain đầu vào/đầu ra để phát hiện hàng bị nhân hoặc bị loại ngoài ý muốn.",
              "scopeOutcomeIds": [
                "scope.mysql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.joins-grain",
                  "coreIdeaIds": [
                    "sql.joins-grain"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.joins"
                  ]
                }
              ]
            },
            {
              "id": "sql.outcome.aggregation",
              "description": "Nhóm và tổng hợp theo grain được nói rõ; phân biệt điều kiện lọc hàng trước nhóm với điều kiện lọc nhóm sau aggregation.",
              "scopeOutcomeIds": [
                "scope.mysql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.aggregation",
                  "coreIdeaIds": [
                    "sql.aggregation"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.tutorial",
                    "resource.postgresql.18.tutorial.aggregation"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "mysql-innodb-engine",
          "topic": "Công cụ lưu trữ MySQL InnoDB: Kiến trúc, Buffer Pool và Khóa dòng",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "mysql-innodb.outcome.clustered",
              "description": "Thiết kế Primary Key số nguyên tăng tự động (Auto-increment) để tối ưu việc chèn trang dữ liệu vào Clustered Index.",
              "scopeOutcomeIds": [
                "scope.mysql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "mysql-innodb-engine",
                  "outcomeId": "mysql-innodb.outcome.clustered",
                  "coreIdeaIds": [
                    "mysql.clustered-index-layout"
                  ],
                  "resourceIds": [
                    "resource.src.official.mysql"
                  ]
                }
              ]
            },
            {
              "id": "mysql-innodb.outcome.locking",
              "description": "Phân tích các loại khóa InnoDB để chẩn đoán nguyên nhân gây chậm trễ và tranh chấp khóa dòng giữa các giao dịch.",
              "scopeOutcomeIds": [
                "scope.mysql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "mysql-innodb-engine",
                  "outcomeId": "mysql-innodb.outcome.locking",
                  "coreIdeaIds": [
                    "mysql.buffer-pool-tuning"
                  ],
                  "resourceIds": [
                    "resource.src.official.mysql"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "sql-indexing-query-plans",
          "topic": "Chỉ mục SQL và Phân tích Kế hoạch Thực thi (EXPLAIN)",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "sql-index.outcome.explain",
              "description": "Sử dụng lệnh EXPLAIN để phát hiện các truy vấn quét toàn bộ bảng (Seq Scan) gây lãng phí I/O đĩa.",
              "scopeOutcomeIds": [
                "scope.mysql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql-indexing-query-plans",
                  "outcomeId": "sql-index.outcome.explain",
                  "coreIdeaIds": [
                    "sql.btree-structure"
                  ],
                  "resourceIds": [
                    "resource.src.official.postgresql"
                  ]
                }
              ]
            },
            {
              "id": "sql-index.outcome.composite",
              "description": "Thiết kế chỉ mục kết hợp nhiều cột tuân theo đúng thứ tự lọc và sắp xếp (Equality then Range).",
              "scopeOutcomeIds": [
                "scope.mysql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql-indexing-query-plans",
                  "outcomeId": "sql-index.outcome.composite",
                  "coreIdeaIds": [
                    "sql.explain-analyze"
                  ],
                  "resourceIds": [
                    "resource.src.official.postgresql"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.nestjs",
    "slug": "nestjs",
    "title": "NestJS",
    "description": "Lộ trình NestJS cho kỹ sư TypeScript: Kiến trúc Module, Controllers, Services, Dependency Injection, Pipes, Guards và Interceptors.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "NestJS"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.nestjs",
          "description": "Lộ trình NestJS cho kỹ sư TypeScript: Kiến trúc Module, Controllers, Services, Dependency Injection, Pipes, Guards và Interceptors."
        }
      ]
    },
    "groups": [
      {
        "id": "nest-core",
        "title": "Kiến trúc Module và Dependency Injection",
        "order": 0
      },
      {
        "id": "nest-lifecycle",
        "title": "Middleware, Guards và Xử lý Lỗi",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.nest.ts",
        "itemId": "typescript-fundamentals",
        "groupId": "nest-core",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Kiểu tĩnh và decorators của TypeScript."
      },
      {
        "id": "sk.nest.core",
        "itemId": "nestjs-modules-controllers",
        "groupId": "nest-core",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Modules, Controllers và Services trong NestJS."
      },
      {
        "id": "sk.nest.guards",
        "itemId": "nestjs-middleware-guards",
        "groupId": "nest-lifecycle",
        "order": 5,
        "importance": "REQUIRED",
        "context": "Vòng đời Request lifecycle: Middleware, Guards, Interceptors và Exception Filters."
      },
      {
        "id": "sk.nest.sec",
        "itemId": "backend-api-security",
        "groupId": "nest-lifecycle",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Áp dụng Auth Guard và RBAC bảo vệ API."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.nest.r1",
        "fromPlacementId": "sk.nest.ts",
        "toPlacementId": "sk.nest.core",
        "type": "PREREQUISITE",
        "reason": "Bắt buộc vững TypeScript trước khi dùng NestJS."
      },
      {
        "id": "sk.nest.r2",
        "fromPlacementId": "sk.nest.core",
        "toPlacementId": "sk.nest.guards",
        "type": "PREREQUISITE",
        "reason": "Nắm cấu trúc controller trước khi can thiệp vào lifecycle với Middleware và Guards."
      },
      {
        "id": "sk.nest.r3",
        "fromPlacementId": "sk.nest.guards",
        "toPlacementId": "sk.nest.sec",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Sử dụng Guards để triển khai phân quyền và xác thực an toàn."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.nodejs",
        "reason": "Tìm hiểu sâu về runtime nền tảng Node.js."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "typescript-fundamentals",
          "topic": "Nền tảng TypeScript",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "typescript-fundamentals.outcome.1",
              "description": "Đọc và viết kiểu structural hữu ích",
              "scopeOutcomeIds": [
                "scope.nestjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "typescript-fundamentals",
                  "outcomeId": "typescript-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "ts.structural"
                  ],
                  "resourceIds": [
                    "resource.src.typescript"
                  ]
                }
              ]
            },
            {
              "id": "typescript-fundamentals.outcome.2",
              "description": "Narrow union trước khi dùng trường riêng của từng biến thể",
              "scopeOutcomeIds": [
                "scope.nestjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "typescript-fundamentals",
                  "outcomeId": "typescript-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "ts.unions"
                  ],
                  "resourceIds": [
                    "resource.src.typescript"
                  ]
                }
              ]
            },
            {
              "id": "typescript-fundamentals.outcome.3",
              "description": "Dùng generic khi hành vi thực sự dùng lại giữa nhiều kiểu",
              "scopeOutcomeIds": [
                "scope.nestjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "typescript-fundamentals",
                  "outcomeId": "typescript-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "ts.generics"
                  ],
                  "resourceIds": [
                    "resource.src.typescript-generics"
                  ]
                }
              ]
            },
            {
              "id": "typescript-fundamentals.outcome.4",
              "description": "Xác thực dữ liệu không tin cậy lúc chạy",
              "scopeOutcomeIds": [
                "scope.nestjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "typescript-fundamentals",
                  "outcomeId": "typescript-fundamentals.outcome.4",
                  "coreIdeaIds": [
                    "ts.runtime",
                    "ts.modules"
                  ],
                  "resourceIds": [
                    "resource.src.typescript"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "nestjs-modules-controllers",
          "topic": "Kiến trúc NestJS: Modules, Controllers, Providers và Dependency Injection",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "nestjs-arch.outcome.di",
              "description": "Áp dụng cơ chế Inversion of Control (IoC) của NestJS để xây dựng các service dễ dàng viết unit test với mock.",
              "scopeOutcomeIds": [
                "scope.nestjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "nestjs-modules-controllers",
                  "outcomeId": "nestjs-arch.outcome.di",
                  "coreIdeaIds": [
                    "nest.ioc-container"
                  ],
                  "resourceIds": [
                    "resource.src.official.nestjs"
                  ]
                }
              ]
            },
            {
              "id": "nestjs-arch.outcome.validation",
              "description": "Tự động kiểm tra tính hợp lệ của dữ liệu đầu vào và chuyển đổi kiểu bằng ValidationPipe toàn cục.",
              "scopeOutcomeIds": [
                "scope.nestjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "nestjs-modules-controllers",
                  "outcomeId": "nestjs-arch.outcome.validation",
                  "coreIdeaIds": [
                    "nest.modular-boundaries"
                  ],
                  "resourceIds": [
                    "resource.src.official.nestjs"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "nestjs-middleware-guards",
          "topic": "Bảo vệ và Xử lý Request trong NestJS: Guards, Interceptors và Pipes",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "nestjs-pipeline.outcome.guards",
              "description": "Bảo vệ các route API nhạy cảm bằng Guards chạy trước khi request chạm vào controller handler.",
              "scopeOutcomeIds": [
                "scope.nestjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "nestjs-middleware-guards",
                  "outcomeId": "nestjs-pipeline.outcome.guards",
                  "coreIdeaIds": [
                    "nest.execution-order"
                  ],
                  "resourceIds": [
                    "resource.src.official.nestjs"
                  ]
                }
              ]
            },
            {
              "id": "nestjs-pipeline.outcome.interceptors",
              "description": "Chuẩn hóa định dạng JSON response và ghi log thời gian phản hồi bằng Interceptor toàn cục.",
              "scopeOutcomeIds": [
                "scope.nestjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "nestjs-middleware-guards",
                  "outcomeId": "nestjs-pipeline.outcome.interceptors",
                  "coreIdeaIds": [
                    "nest.guards-authorization"
                  ],
                  "resourceIds": [
                    "resource.src.official.nestjs"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "backend-api-security",
          "topic": "Danh tính phiên và quyền trên API",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "backend-api-security.outcome.authentication-authorization",
              "description": "Phân biệt nhận diện actor với quyết định actor được làm gì trên một resource cụ thể.",
              "scopeOutcomeIds": [
                "scope.nestjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-api-security",
                  "outcomeId": "backend-api-security.outcome.authentication-authorization",
                  "coreIdeaIds": [
                    "backend-api-security.identity-vs-permission"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.authorization",
                    "resource.backend.owasp.rest-security"
                  ]
                }
              ]
            },
            {
              "id": "backend-api-security.outcome.session-cookie",
              "description": "Chọn thuộc tính cookie phiên theo nhu cầu truyền HTTPS, truy cập từ JavaScript và gửi cross-site.",
              "scopeOutcomeIds": [
                "scope.nestjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-api-security",
                  "outcomeId": "backend-api-security.outcome.session-cookie",
                  "coreIdeaIds": [
                    "backend-api-security.session-cookie"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.session-management",
                    "resource.backend.mdn.cookies"
                  ]
                }
              ]
            },
            {
              "id": "backend-api-security.outcome.resource-ownership",
              "description": "Kiểm tra quyền của actor trên đúng object tại mỗi request; ID đoán được hoặc token hợp lệ không tự cấp quyền sở hữu.",
              "scopeOutcomeIds": [
                "scope.nestjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-api-security",
                  "outcomeId": "backend-api-security.outcome.resource-ownership",
                  "coreIdeaIds": [
                    "backend-api-security.resource-ownership"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.authorization"
                  ]
                }
              ]
            },
            {
              "id": "backend-api-security.outcome.safe-errors",
              "description": "Từ chối theo mặc định, giữ mã lỗi ổn định và không trả stack trace, token hay nội dung nhạy cảm.",
              "scopeOutcomeIds": [
                "scope.nestjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-api-security",
                  "outcomeId": "backend-api-security.outcome.safe-errors",
                  "coreIdeaIds": [
                    "backend-api-security.safe-denial"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.rest-security",
                    "resource.backend.owasp.logging"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.network-protocols",
    "slug": "network-protocols",
    "title": "Giao thức Mạng & Phân chia Dải mạng (Subnetting)",
    "description": "[CANDIDATE] Lộ trình Kỹ thuật Mạng chuyên sâu: Địa chỉ IPv4/IPv6, Phân chia mạng con CIDR, Định tuyến Routing Tables, NAT, Phân tích gói tin Wireshark.",
    "kind": "SKILL_BASED",
    "status": "DRAFT",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Giao thức Mạng & Phân chia Dải mạng (Subnetting)"
      ],
      "outOfScope": [
        "Candidate testing; chưa cam kết đủ coverage hoặc job-ready."
      ],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.network-protocols",
          "description": "[CANDIDATE] Lộ trình Kỹ thuật Mạng chuyên sâu: Địa chỉ IPv4/IPv6, Phân chia mạng con CIDR, Định tuyến Routing Tables, NAT, Phân tích gói tin Wireshark."
        }
      ]
    },
    "groups": [
      {
        "id": "netp-addressing",
        "title": "Địa chỉ CIDR và Quy hoạch Mạng con",
        "order": 0
      },
      {
        "id": "netp-protocols",
        "title": "Giao thức Bắt tay và Bảo mật TLS",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.netp.addr",
        "itemId": "network-addressing-routing",
        "groupId": "netp-addressing",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Tính toán subnet mask, dải mạng CIDR và bảng định tuyến."
      },
      {
        "id": "sk.netp.proto",
        "itemId": "network-protocols-core",
        "groupId": "netp-protocols",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Bắt tay TCP, truyền luồng byte tin cậy và mã hóa TLS."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.netp.r1",
        "fromPlacementId": "sk.netp.addr",
        "toPlacementId": "sk.netp.proto",
        "type": "PREREQUISITE",
        "reason": "Nắm cấu trúc địa chỉ trước khi phân tích giao tiếp tầng truyền tải."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.cloud-engineer-aws",
        "reason": "Ứng dụng chia dải mạng subnetting vào kiến trúc AWS VPC."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "network-addressing-routing",
          "topic": "Địa chỉ IP, subnet, route và NAT",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "network-addressing-routing.outcome.subnets",
              "description": "Tách network prefix và host bits từ CIDR, xác định hai địa chỉ có cùng subnet hay cần gateway.",
              "scopeOutcomeIds": [
                "scope.network-protocols"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "network-addressing-routing",
                  "outcomeId": "network-addressing-routing.outcome.subnets",
                  "coreIdeaIds": [
                    "network-addressing-routing.cidr-subnet"
                  ],
                  "resourceIds": [
                    "resource.network.book.ipv4",
                    "resource.network.rfc4632"
                  ]
                }
              ]
            },
            {
              "id": "network-addressing-routing.outcome.routes",
              "description": "Đọc route cụ thể nhất và default route để dự đoán next hop mà không nhầm route với firewall policy.",
              "scopeOutcomeIds": [
                "scope.network-protocols"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "network-addressing-routing",
                  "outcomeId": "network-addressing-routing.outcome.routes",
                  "coreIdeaIds": [
                    "network-addressing-routing.forwarding"
                  ],
                  "resourceIds": [
                    "resource.network.book.ipv4"
                  ]
                }
              ]
            },
            {
              "id": "network-addressing-routing.outcome.nat",
              "description": "Mô tả NAT như phép biến đổi tại ranh giới và nhận diện ảnh hưởng lên địa chỉ/port được quan sát.",
              "scopeOutcomeIds": [
                "scope.network-protocols"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "network-addressing-routing",
                  "outcomeId": "network-addressing-routing.outcome.nat",
                  "coreIdeaIds": [
                    "network-addressing-routing.nat"
                  ],
                  "resourceIds": [
                    "resource.network.book.ipv4",
                    "resource.network.rfc3022"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "network-protocols-core",
          "topic": "Các giao thức Mạng cốt lõi: DNS, TCP 3-Way Handshake và Bắt tay TLS 1.3",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "net-proto.outcome.dns",
              "description": "Chẩn đoán và khắc phục sự cố định tuyến tên miền bằng các công cụ nslookup, dig và hiểu rõ cơ chế DNS caching.",
              "scopeOutcomeIds": [
                "scope.network-protocols"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "network-protocols-core",
                  "outcomeId": "net-proto.outcome.dns",
                  "coreIdeaIds": [
                    "net.tcp-reliability"
                  ],
                  "resourceIds": [
                    "resource.src.official.ietf-tcp"
                  ]
                }
              ]
            },
            {
              "id": "net-proto.outcome.tls",
              "description": "Giải thích cách TLS 1.3 vừa mã hóa an toàn toàn bộ dữ liệu đường truyền vừa giảm độ trễ bắt tay xuống chỉ còn 1 vòng mạng (1-RTT).",
              "scopeOutcomeIds": [
                "scope.network-protocols"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "network-protocols-core",
                  "outcomeId": "net-proto.outcome.tls",
                  "coreIdeaIds": [
                    "net.tls13-speed-security"
                  ],
                  "resourceIds": [
                    "resource.src.official.ietf-tls"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.networking",
    "slug": "networking",
    "kind": "SKILL_BASED",
    "title": "Mạng máy tính",
    "description": "Lộ trình học Mạng máy tính được ghép từ các Item NexEdu có thể tái sử dụng. Người học có thể chọn thứ tự khác; thứ tự hiển thị chỉ mang tính định hướng, không chứng minh điều kiện tiên quyết.",
    "status": "SUPPORTED",
    "scope": {
      "audience": "Người tự học Mạng máy tính",
      "inScope": [
        "Mạng máy tính"
      ],
      "outOfScope": [
        "Không chứng minh mastery hoặc job readiness"
      ],
      "entryAssumptions": [],
      "outcomes": [
        {
          "id": "scope.layers",
          "description": "layers"
        },
        {
          "id": "scope.ip-subnets-routes-nat",
          "description": "ip subnets routes nat"
        },
        {
          "id": "scope.ports-tcp-udp",
          "description": "ports tcp udp"
        },
        {
          "id": "scope.dns",
          "description": "dns"
        },
        {
          "id": "scope.http-semantics",
          "description": "http semantics"
        },
        {
          "id": "scope.tls-certificates",
          "description": "tls certificates"
        },
        {
          "id": "scope.proxies-load-balancing",
          "description": "proxies load balancing"
        },
        {
          "id": "scope.connection-diagnostics",
          "description": "connection diagnostics"
        },
        {
          "id": "scope.network-security",
          "description": "network security"
        }
      ]
    },
    "groups": [
      {
        "id": "foundation",
        "title": "Giao thức TCP/IP, Subnets, Switching & NAT",
        "order": 0
      },
      {
        "id": "application-ops",
        "title": "DNS, TLS 1.3, Proxy & Chẩn đoán Linux Stack",
        "order": 1
      }
    ],
    "choiceSets": [],
    "branches": [],
    "placements": [
      {
        "id": "networking-fundamentals",
        "itemId": "networking-fundamentals",
        "groupId": "foundation",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Nền tảng mạng máy tính: dùng trong phạm vi Mạng máy tính."
      },
      {
        "id": "network-addressing-routing",
        "itemId": "network-addressing-routing",
        "groupId": "foundation",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Địa chỉ IP, subnet, route và NAT: dùng trong phạm vi Mạng máy tính."
      },
      {
        "id": "networking-dns-resolution",
        "itemId": "networking-dns-resolution",
        "groupId": "application-ops",
        "order": 2,
        "importance": "REQUIRED",
        "context": "DNS resolution và cache: dùng trong phạm vi Mạng máy tính."
      },
      {
        "id": "networking-tls-certificates",
        "itemId": "networking-tls-certificates",
        "groupId": "application-ops",
        "order": 3,
        "importance": "REQUIRED",
        "context": "TLS và chứng chỉ máy chủ: dùng trong phạm vi Mạng máy tính."
      },
      {
        "id": "networking-intermediaries",
        "itemId": "networking-intermediaries",
        "groupId": "application-ops",
        "order": 4,
        "importance": "REQUIRED",
        "context": "Proxy, load balancer và trust boundary: dùng trong phạm vi Mạng máy tính."
      }
    ],
    "relations": [
      {
        "id": "prerequisite.networking-fundamentals.network-addressing-routing",
        "fromPlacementId": "networking-fundamentals",
        "toPlacementId": "network-addressing-routing",
        "type": "PREREQUISITE",
        "reason": "Địa chỉ và lớp giao thức là nền của subnet/route."
      },
      {
        "id": "prerequisite.networking-fundamentals.networking-dns-resolution",
        "fromPlacementId": "networking-fundamentals",
        "toPlacementId": "networking-dns-resolution",
        "type": "PREREQUISITE",
        "reason": "Phân biệt tên, địa chỉ và transport trước khi chẩn đoán DNS."
      },
      {
        "id": "prerequisite.networking-fundamentals.networking-tls-certificates",
        "fromPlacementId": "networking-fundamentals",
        "toPlacementId": "networking-tls-certificates",
        "type": "PREREQUISITE",
        "reason": "TLS bảo vệ kênh truyền, không thay semantics HTTP."
      },
      {
        "id": "recommended.networking-dns-resolution.networking-tls-certificates",
        "fromPlacementId": "networking-dns-resolution",
        "toPlacementId": "networking-tls-certificates",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Resolve đúng host trước khi chẩn đoán certificate/handshake."
      },
      {
        "id": "recommended.networking-tls-certificates.networking-intermediaries",
        "fromPlacementId": "networking-tls-certificates",
        "toPlacementId": "networking-intermediaries",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Proxy TLS termination thay đổi ranh giới bảo vệ đã học."
      }
    ],
    "links": [],
    "coverageManifest": {
      "requirements": [
        {
          "id": "layers",
          "topic": "layers",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "networking-fundamentals.outcome.layers",
              "description": "Lần theo một request qua link, IP, transport và application; xác định lớp của triệu chứng trước khi chọn phép kiểm tra tiếp theo.",
              "scopeOutcomeIds": [
                "scope.layers"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "networking-fundamentals",
                  "outcomeId": "networking-fundamentals.outcome.layers",
                  "coreIdeaIds": [
                    "network.layers-and-packets"
                  ],
                  "resourceIds": [
                    "resource.network.book.overview",
                    "resource.network.rfc1122"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "ip-subnets-routes-nat",
          "topic": "ip subnets routes nat",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "network-addressing-routing.outcome.subnets",
              "description": "Tách network prefix và host bits từ CIDR, xác định hai địa chỉ có cùng subnet hay cần gateway.",
              "scopeOutcomeIds": [
                "scope.ip-subnets-routes-nat"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "network-addressing-routing",
                  "outcomeId": "network-addressing-routing.outcome.subnets",
                  "coreIdeaIds": [
                    "network-addressing-routing.cidr-subnet"
                  ],
                  "resourceIds": [
                    "resource.network.book.ipv4",
                    "resource.network.rfc4632"
                  ]
                }
              ]
            },
            {
              "id": "network-addressing-routing.outcome.routes",
              "description": "Đọc route cụ thể nhất và default route để dự đoán next hop mà không nhầm route với firewall policy.",
              "scopeOutcomeIds": [
                "scope.ip-subnets-routes-nat"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "network-addressing-routing",
                  "outcomeId": "network-addressing-routing.outcome.routes",
                  "coreIdeaIds": [
                    "network-addressing-routing.forwarding"
                  ],
                  "resourceIds": [
                    "resource.network.book.ipv4"
                  ]
                }
              ]
            },
            {
              "id": "network-addressing-routing.outcome.nat",
              "description": "Mô tả NAT như phép biến đổi tại ranh giới và nhận diện ảnh hưởng lên địa chỉ/port được quan sát.",
              "scopeOutcomeIds": [
                "scope.ip-subnets-routes-nat"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "network-addressing-routing",
                  "outcomeId": "network-addressing-routing.outcome.nat",
                  "coreIdeaIds": [
                    "network-addressing-routing.nat"
                  ],
                  "resourceIds": [
                    "resource.network.book.ipv4",
                    "resource.network.rfc3022"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "ports-tcp-udp",
          "topic": "ports tcp udp",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "networking-fundamentals.outcome.udp-tcp",
              "description": "So sánh UDP datagram với TCP byte stream có kết nối và không suy ra delivery hoặc application success chỉ từ việc gửi gói.",
              "scopeOutcomeIds": [
                "scope.ports-tcp-udp"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "networking-fundamentals",
                  "outcomeId": "networking-fundamentals.outcome.udp-tcp",
                  "coreIdeaIds": [
                    "network.transport-choice",
                    "network.transport-endpoints"
                  ],
                  "resourceIds": [
                    "resource.network.rfc9293",
                    "resource.network.book.tcp",
                    "resource.network.book.udp",
                    "resource.network.rfc768"
                  ]
                }
              ]
            },
            {
              "id": "networking-fundamentals.outcome.ports",
              "description": "Phân biệt IP đích với TCP/UDP port và nhận biết route, socket listener, transport và ứng dụng là các ranh giới lỗi khác nhau.",
              "scopeOutcomeIds": [
                "scope.ports-tcp-udp"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "networking-fundamentals",
                  "outcomeId": "networking-fundamentals.outcome.ports",
                  "coreIdeaIds": [
                    "network.transport-endpoints"
                  ],
                  "resourceIds": [
                    "resource.network.rfc9293",
                    "resource.network.book.tcp",
                    "resource.network.book.udp",
                    "resource.network.rfc768"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "dns",
          "topic": "dns",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "networking-dns-resolution.outcome.resolver-path",
              "description": "Lần theo truy vấn từ resolver phía client qua resolver đệ quy tới nguồn có thẩm quyền và nhận diện loại bản ghi được trả về.",
              "scopeOutcomeIds": [
                "scope.dns"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "networking-dns-resolution",
                  "outcomeId": "networking-dns-resolution.outcome.resolver-path",
                  "coreIdeaIds": [
                    "networking-dns-resolution.resolver-path"
                  ],
                  "resourceIds": [
                    "resource.network.book.ipv4-companions",
                    "resource.network.rfc1034"
                  ]
                }
              ]
            },
            {
              "id": "networking-dns-resolution.outcome.ttl-cache",
              "description": "Giải thích TTL giới hạn tuổi cache nhưng không đồng bộ mọi cache cùng lúc; xác định resolver nào đã được hỏi khi kiểm tra thay đổi.",
              "scopeOutcomeIds": [
                "scope.dns"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "networking-dns-resolution",
                  "outcomeId": "networking-dns-resolution.outcome.ttl-cache",
                  "coreIdeaIds": [
                    "networking-dns-resolution.ttl-and-cache"
                  ],
                  "resourceIds": [
                    "resource.network.book.ipv4-companions",
                    "resource.network.rfc1034",
                    "resource.network.rfc1035"
                  ]
                }
              ]
            },
            {
              "id": "networking-dns-resolution.outcome.diagnosis",
              "description": "Dùng kết quả `dig`/`nslookup` để phân biệt sai record, NXDOMAIN/servfail và lỗi xảy ra sau khi đã có địa chỉ.",
              "scopeOutcomeIds": [
                "scope.dns"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "networking-dns-resolution",
                  "outcomeId": "networking-dns-resolution.outcome.diagnosis",
                  "coreIdeaIds": [
                    "networking-dns-resolution.resolution-diagnostics"
                  ],
                  "resourceIds": [
                    "resource.network.book.ipv4-companions",
                    "resource.network.sre.troubleshooting"
                  ]
                }
              ]
            },
          ]
        },
        {
          "id": "http-semantics",
          "topic": "http semantics",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "networking-fundamentals.outcome.http-versions",
              "description": "Phân biệt semantics HTTP với cách truyền tải HTTP/1.1, HTTP/2 và HTTP/3; không suy ra application behavior chỉ từ phiên bản transport.",
              "scopeOutcomeIds": [
                "scope.http-semantics"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "networking-fundamentals",
                  "outcomeId": "networking-fundamentals.outcome.http-versions",
                  "coreIdeaIds": [
                    "network.http-versions"
                  ],
                  "resourceIds": [
                    "resource.network.mdnoverview.current",
                    "resource.network.rfc9110"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "tls-certificates",
          "topic": "tls certificates",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "networking-tls-certificates.outcome.handshake",
              "description": "Mô tả handshake TLS thiết lập tham số và khóa trước khi gửi dữ liệu ứng dụng qua kênh bảo vệ.",
              "scopeOutcomeIds": [
                "scope.tls-certificates"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "networking-tls-certificates",
                  "outcomeId": "networking-tls-certificates.outcome.handshake",
                  "coreIdeaIds": [
                    "networking-tls-certificates.handshake"
                  ],
                  "resourceIds": [
                    "resource.network.mdntls.current",
                    "resource.network.rfc8446"
                  ]
                }
              ]
            },
            {
              "id": "networking-tls-certificates.outcome.certificate-identity",
              "description": "Kiểm tra hostname, chain of trust và thời hạn chứng chỉ; không tắt xác minh để né lỗi.",
              "scopeOutcomeIds": [
                "scope.tls-certificates"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "networking-tls-certificates",
                  "outcomeId": "networking-tls-certificates.outcome.certificate-identity",
                  "coreIdeaIds": [
                    "networking-tls-certificates.certificate-validation"
                  ],
                  "resourceIds": [
                    "resource.network.mdntls.current",
                    "resource.network.owasp.tls.current"
                  ]
                }
              ]
            },
            {
              "id": "networking-tls-certificates.outcome.security-boundary",
              "description": "Giải thích TLS bảo vệ kênh tới điểm kết thúc TLS nhưng không tự xác thực user hoặc cấp quyền trong ứng dụng.",
              "scopeOutcomeIds": [
                "scope.tls-certificates"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "networking-tls-certificates",
                  "outcomeId": "networking-tls-certificates.outcome.security-boundary",
                  "coreIdeaIds": [
                    "networking-tls-certificates.transport-boundary"
                  ],
                  "resourceIds": [
                    "resource.network.mdntls.current",
                    "resource.network.owasp.tls.current"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "proxies-load-balancing",
          "topic": "proxies load balancing",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "networking-intermediaries.outcome.proxy",
              "description": "Vẽ vị trí proxy so với client/origin và giải thích proxy nhận request, chuyển tiếp hoặc xử lý response ở đâu.",
              "scopeOutcomeIds": [
                "scope.proxies-load-balancing"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "networking-intermediaries",
                  "outcomeId": "networking-intermediaries.outcome.proxy",
                  "coreIdeaIds": [
                    "networking-intermediaries.proxy"
                  ],
                  "resourceIds": [
                    "resource.network.mdnoverview.current"
                  ]
                }
              ]
            },
            {
              "id": "networking-intermediaries.outcome.load-balancer",
              "description": "Giải thích chọn backend và health state, đồng thời nêu vì sao health check xanh không chứng minh toàn bộ user path khỏe.",
              "scopeOutcomeIds": [
                "scope.proxies-load-balancing"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "networking-intermediaries",
                  "outcomeId": "networking-intermediaries.outcome.load-balancer",
                  "coreIdeaIds": [
                    "networking-intermediaries.load-balancer"
                  ],
                  "resourceIds": [
                    "resource.network.sre.load-balancing-datacenter"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "connection-diagnostics",
          "topic": "connection diagnostics",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "networking-intermediaries.outcome.diagnosis",
              "description": "Ghi endpoint, thời điểm, TLS boundary và status/hop quan sát được để khoanh vùng lỗi request.",
              "scopeOutcomeIds": [
                "scope.connection-diagnostics"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "networking-intermediaries",
                  "outcomeId": "networking-intermediaries.outcome.diagnosis",
                  "coreIdeaIds": [
                    "networking-intermediaries.diagnosis"
                  ],
                  "resourceIds": [
                    "resource.network.sre.troubleshooting",
                    "resource.network.sre.load-balancing-datacenter"
                  ]
                }
              ]
            },
            {
              "id": "networking-dns-resolution.outcome.diagnosis",
              "description": "Dùng kết quả `dig`/`nslookup` để phân biệt sai record, NXDOMAIN/servfail và lỗi xảy ra sau khi đã có địa chỉ.",
              "scopeOutcomeIds": [
                "scope.connection-diagnostics"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "networking-dns-resolution",
                  "outcomeId": "networking-dns-resolution.outcome.diagnosis",
                  "coreIdeaIds": [
                    "networking-dns-resolution.resolution-diagnostics"
                  ],
                  "resourceIds": [
                    "resource.network.book.ipv4-companions",
                    "resource.network.sre.troubleshooting"
                  ]
                }
              ]
            },
            {
              "id": "networking-fundamentals.outcome.request-trace",
              "description": "Phân loại dấu hiệu của DNS, route/connect, TLS và HTTP theo thứ tự request, đồng thời ghi lại thời điểm và endpoint đã kiểm tra.",
              "scopeOutcomeIds": [
                "scope.connection-diagnostics"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "networking-fundamentals",
                  "outcomeId": "networking-fundamentals.outcome.request-trace",
                  "coreIdeaIds": [
                    "network.request-trace",
                    "network.request-diagnosis"
                  ],
                  "resourceIds": [
                    "resource.network.book.overview",
                    "resource.network.book.ipv4-companions",
                    "resource.network.sre.troubleshooting",
                    "resource.network.rfc9293",
                    "resource.network.mdnoverview.current"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "network-security",
          "topic": "network security",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "networking-intermediaries.outcome.security",
              "description": "Chỉ tin forwarded client address từ proxy được cấu hình tin cậy; không dùng header do caller gửi làm danh tính hoặc quyền.",
              "scopeOutcomeIds": [
                "scope.network-security"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "networking-intermediaries",
                  "outcomeId": "networking-intermediaries.outcome.security",
                  "coreIdeaIds": [
                    "networking-intermediaries.forwarded-trust"
                  ],
                  "resourceIds": [
                    "resource.network.express.trust-proxy"
                  ]
                }
              ]
            },
            {
              "id": "networking-tls-certificates.outcome.security-boundary",
              "description": "Giải thích TLS bảo vệ kênh tới điểm kết thúc TLS nhưng không tự xác thực user hoặc cấp quyền trong ứng dụng.",
              "scopeOutcomeIds": [
                "scope.network-security"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "networking-tls-certificates",
                  "outcomeId": "networking-tls-certificates.outcome.security-boundary",
                  "coreIdeaIds": [
                    "networking-tls-certificates.transport-boundary"
                  ],
                  "resourceIds": [
                    "resource.network.mdntls.current",
                    "resource.network.owasp.tls.current"
                  ]
                }
              ]
            }
          ]
        }
      ],
      "benchmarks": [
                      {
                        "category": "ROADMAP_SH",
                        "title": "Network Engineer",
                        "publisher": "roadmap.sh",
                        "url": "https://roadmap.sh/network-engineer",
                        "version": "Live public roadmap landing content observed 2026-11-24",
                        "accessedAt": "2026-11-24",
                        "useBasis": "Breadth benchmark only; treat topics as candidates, not normative curriculum or proof of coverage."
                      },
                      {
                        "category": "OFFICIAL",
                        "title": "RFC 1122: Requirements for Internet Hosts — Communication Layers",
                        "publisher": "RFC Editor / IETF",
                        "url": "https://www.rfc-editor.org/rfc/rfc1122.html",
                        "version": "RFC 1122 (1989), official host requirements; reviewed with RFC 9293 on 2026-11-24",
                        "accessedAt": "2026-11-24",
                        "useBasis": "Primary host-networking reference across link, IP and transport layers, including IP, ICMP, UDP and TCP; RFC 1123 is its application-layer companion."
                      }
                    ]
    }
  },
  {
    "id": "roadmap.nextjs",
    "slug": "nextjs",
    "title": "Next.js",
    "description": "Lộ trình Next.js App Router: React Server Components, Server Actions, Static/Dynamic Rendering, Streaming và tối ưu hóa tài nguyên.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Next.js"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.nextjs",
          "description": "Lộ trình Next.js App Router: React Server Components, Server Actions, Static/Dynamic Rendering, Streaming và tối ưu hóa tài nguyên."
        }
      ]
    },
    "groups": [
      {
        "id": "next-core",
        "title": "App Router và Server Components",
        "order": 0
      },
      {
        "id": "next-perf",
        "title": "Hiệu năng và Triển khai Sản phẩm",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.next.react",
        "itemId": "react-fundamentals",
        "groupId": "next-core",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Component model và state của React."
      },
      {
        "id": "sk.next.core",
        "itemId": "nextjs-app-router",
        "groupId": "next-core",
        "order": 1,
        "importance": "REQUIRED",
        "context": "App router, RSC boundary, Server Actions."
      },
      {
        "id": "sk.next.render",
        "itemId": "nextjs-rendering-strategies",
        "groupId": "next-core",
        "order": 2,
        "importance": "REQUIRED",
        "context": "Chiến lược render SSG, SSR, ISR và Streaming với Suspense."
      },
      {
        "id": "sk.next.perf",
        "itemId": "frontend-performance-delivery",
        "groupId": "next-perf",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Core Web Vitals và tối ưu hóa tài nguyên tải."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.next.r1",
        "fromPlacementId": "sk.next.react",
        "toPlacementId": "sk.next.core",
        "type": "PREREQUISITE",
        "reason": "Phải thành thạo React trước khi học Next.js."
      },
      {
        "id": "sk.next.r2",
        "fromPlacementId": "sk.next.core",
        "toPlacementId": "sk.next.render",
        "type": "PREREQUISITE",
        "reason": "Nắm vững App Router trước khi áp dụng các chiến lược render nâng cao."
      },
      {
        "id": "sk.next.r3",
        "fromPlacementId": "sk.next.render",
        "toPlacementId": "sk.next.perf",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Hiểu cấu trúc SSR/ISR trước khi đo lường tối ưu hóa hiệu năng."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.react",
        "reason": "Ôn lại các khái niệm cốt lõi của React."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "react-fundamentals",
          "topic": "Nền tảng React",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "react-fundamentals.outcome.1",
              "description": "Chia UI thành component có đầu vào rõ ràng",
              "scopeOutcomeIds": [
                "scope.nextjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "react-fundamentals",
                  "outcomeId": "react-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "react.components"
                  ],
                  "resourceIds": [
                    "resource.src.react"
                  ]
                }
              ]
            },
            {
              "id": "react-fundamentals.outcome.2",
              "description": "Mô hình hóa state thay đổi mà không lưu bản sao dư thừa",
              "scopeOutcomeIds": [
                "scope.nextjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "react-fundamentals",
                  "outcomeId": "react-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "react.state"
                  ],
                  "resourceIds": [
                    "resource.src.react"
                  ]
                }
              ]
            },
            {
              "id": "react-fundamentals.outcome.3",
              "description": "Phân biệt xử lý event với effect đồng bộ",
              "scopeOutcomeIds": [
                "scope.nextjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "react-fundamentals",
                  "outcomeId": "react-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "react.identity"
                  ],
                  "resourceIds": [
                    "resource.src.react"
                  ]
                }
              ]
            },
            {
              "id": "react-fundamentals.outcome.4",
              "description": "Dùng key ổn định để giữ identity của phần tử danh sách",
              "scopeOutcomeIds": [
                "scope.nextjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "react-fundamentals",
                  "outcomeId": "react-fundamentals.outcome.4",
                  "coreIdeaIds": [
                    "react.effects",
                    "react.forms"
                  ],
                  "resourceIds": [
                    "resource.src.react"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "nextjs-app-router",
          "topic": "Kiến trúc Next.js App Router: Server và Client Components",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "nextjs-app.outcome.rsc",
              "description": "Phân tách đúng ranh giới Server và Client component để giữ kích thước JavaScript gửi về trình duyệt ở mức tối thiểu.",
              "scopeOutcomeIds": [
                "scope.nextjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "nextjs-app-router",
                  "outcomeId": "nextjs-app.outcome.rsc",
                  "coreIdeaIds": [
                    "next.rsc-boundary"
                  ],
                  "resourceIds": [
                    "resource.src.official.nextjs"
                  ]
                }
              ]
            },
            {
              "id": "nextjs-app.outcome.routing",
              "description": "Xây dựng hệ thống điều hướng phân tầng với layout lồng nhau và loading states tự động.",
              "scopeOutcomeIds": [
                "scope.nextjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "nextjs-app-router",
                  "outcomeId": "nextjs-app.outcome.routing",
                  "coreIdeaIds": [
                    "next.use-client"
                  ],
                  "resourceIds": [
                    "resource.src.official.nextjs"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "nextjs-rendering-strategies",
          "topic": "Chiến lược Render trong Next.js: SSR, SSG, ISR và Streaming",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "nextjs-render.outcome.isr",
              "description": "Cấu hình tái tạo trang tĩnh định kỳ (ISR) để cân bằng giữa tốc độ cache và độ tươi mới của dữ liệu.",
              "scopeOutcomeIds": [
                "scope.nextjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "nextjs-rendering-strategies",
                  "outcomeId": "nextjs-render.outcome.isr",
                  "coreIdeaIds": [
                    "next.fetch-caching"
                  ],
                  "resourceIds": [
                    "resource.src.official.nextjs"
                  ]
                }
              ]
            },
            {
              "id": "nextjs-render.outcome.streaming",
              "description": "Áp dụng React Suspense để stream các phần trang chậm mà không chặn hiển thị toàn bộ màn hình.",
              "scopeOutcomeIds": [
                "scope.nextjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "nextjs-rendering-strategies",
                  "outcomeId": "nextjs-render.outcome.streaming",
                  "coreIdeaIds": [
                    "next.suspense-streaming"
                  ],
                  "resourceIds": [
                    "resource.src.official.nextjs"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "frontend-performance-delivery",
          "topic": "Đo lường và cải thiện hiệu năng frontend",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "frontend-performance-delivery.outcome.1",
              "description": "Theo dõi cả kết quả người dùng lẫn tín hiệu chẩn đoán cần thiết để giải thích chúng.",
              "scopeOutcomeIds": [
                "scope.nextjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "frontend-performance-delivery",
                  "outcomeId": "frontend-performance-delivery.outcome.1",
                  "coreIdeaIds": [
                    "frontend-performance-delivery.measure"
                  ],
                  "resourceIds": [
                    "resource.src.web-vitals"
                  ]
                }
              ]
            },
            {
              "id": "frontend-performance-delivery.outcome.2",
              "description": "Tránh đặt gợi ý ưu tiên trên diện rộng vì các tài nguyên phải cạnh tranh với nhau.",
              "scopeOutcomeIds": [
                "scope.nextjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "frontend-performance-delivery",
                  "outcomeId": "frontend-performance-delivery.outcome.2",
                  "coreIdeaIds": [
                    "frontend-performance-delivery.loading"
                  ],
                  "resourceIds": [
                    "resource.src.web-vitals"
                  ]
                }
              ]
            },
            {
              "id": "frontend-performance-delivery.outcome.3",
              "description": "Đo độ phản hồi và xác minh tối ưu hóa vẫn giữ trạng thái chính xác.",
              "scopeOutcomeIds": [
                "scope.nextjs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "frontend-performance-delivery",
                  "outcomeId": "frontend-performance-delivery.outcome.3",
                  "coreIdeaIds": [
                    "frontend-performance-delivery.interaction"
                  ],
                  "resourceIds": [
                    "resource.src.web-vitals"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.nodejs",
    "slug": "nodejs",
    "title": "Node.js",
    "description": "Lộ trình backend với Node.js runtime: V8 engine, Libuv Event Loop, Non-blocking I/O, File System, Streams, HTTP Server và Quản lý gói npm.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Node.js"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.nodejs",
          "description": "Lộ trình backend với Node.js runtime: V8 engine, Libuv Event Loop, Non-blocking I/O, File System, Streams, HTTP Server và Quản lý gói npm."
        }
      ]
    },
    "groups": [
      {
        "id": "node-foundations",
        "title": "Runtime và Kiến trúc Hướng sự kiện",
        "order": 0
      },
      {
        "id": "node-api",
        "title": "Xây dựng HTTP API và Bảo mật",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.node.js",
        "itemId": "javascript-fundamentals",
        "groupId": "node-foundations",
        "order": 0,
        "importance": "REQUIRED",
        "context": "JavaScript cơ bản và cú pháp ES6+."
      },
      {
        "id": "sk.node.core",
        "itemId": "nodejs-backend-fundamentals",
        "groupId": "node-foundations",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Event loop, non-blocking I/O và modules trong Node.js."
      },
      {
        "id": "sk.node.streams",
        "itemId": "nodejs-streams-buffers",
        "groupId": "node-foundations",
        "order": 2,
        "importance": "REQUIRED",
        "context": "Xử lý luồng I/O lớn, Backpressure và quản lý bộ nhớ đệm Buffer."
      },
      {
        "id": "sk.node.http",
        "itemId": "http-api-fundamentals",
        "groupId": "node-api",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Hợp đồng RESTful API, headers và routing."
      },
      {
        "id": "sk.node.sec",
        "itemId": "backend-api-security",
        "groupId": "node-api",
        "order": 11,
        "importance": "REQUIRED",
        "context": "Bảo mật API, xác thực JWT và kiểm tra quyền."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.node.r1",
        "fromPlacementId": "sk.node.js",
        "toPlacementId": "sk.node.core",
        "type": "PREREQUISITE",
        "reason": "JavaScript là ngôn ngữ chạy của Node.js."
      },
      {
        "id": "sk.node.r2",
        "fromPlacementId": "sk.node.core",
        "toPlacementId": "sk.node.streams",
        "type": "PREREQUISITE",
        "reason": "Hiểu Event loop trước khi xử lý Stream và Buffer."
      },
      {
        "id": "sk.node.r3",
        "fromPlacementId": "sk.node.streams",
        "toPlacementId": "sk.node.http",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Áp dụng Stream trong xử lý request/response dung lượng lớn."
      },
      {
        "id": "sk.node.r4",
        "fromPlacementId": "sk.node.http",
        "toPlacementId": "sk.node.sec",
        "type": "PREREQUISITE",
        "reason": "Hiểu HTTP trước khi cấu hình bảo vệ điểm cuối."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.nestjs",
        "reason": "Chuyển sang kiến trúc module hướng đối tượng với NestJS."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "javascript-fundamentals",
          "topic": "JavaScript cơ bản",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "javascript-fundamentals.outcome.1",
              "description": "Kiểm tra dữ liệu tại ranh giới đầu vào thay vì trông cậy vào ép kiểu.",
              "scopeOutcomeIds": [
                "scope.nodejs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "javascript-fundamentals",
                  "outcomeId": "javascript-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "javascript-fundamentals.values"
                  ],
                  "resourceIds": [
                    "resource.src.js-guide"
                  ]
                }
              ]
            },
            {
              "id": "javascript-fundamentals.outcome.2",
              "description": "Ưu tiên trạng thái tường minh khi vòng đời hoặc phạm vi chia sẻ chưa rõ ràng.",
              "scopeOutcomeIds": [
                "scope.nodejs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "javascript-fundamentals",
                  "outcomeId": "javascript-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "javascript-fundamentals.scope"
                  ],
                  "resourceIds": [
                    "resource.src.js-guide"
                  ]
                }
              ]
            },
            {
              "id": "javascript-fundamentals.outcome.3",
              "description": "Dùng hủy tác vụ hoặc timeout khi thao tác cần có thời hạn rõ ràng.",
              "scopeOutcomeIds": [
                "scope.nodejs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "javascript-fundamentals",
                  "outcomeId": "javascript-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "javascript-fundamentals.async"
                  ],
                  "resourceIds": [
                    "resource.src.js-guide"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "nodejs-backend-fundamentals",
          "topic": "Nền tảng Backend Node.js",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "nodejs-backend-fundamentals.outcome.1",
              "description": "Giải thích vì sao I/O không chặn hỗ trợ nhiều request đồng thời",
              "scopeOutcomeIds": [
                "scope.nodejs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "nodejs-backend-fundamentals",
                  "outcomeId": "nodejs-backend-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "node.async"
                  ],
                  "resourceIds": [
                    "resource.src.learn.node-loop",
                    "resource.src.learn.js-async"
                  ]
                }
              ]
            },
            {
              "id": "nodejs-backend-fundamentals.outcome.2",
              "description": "Nhận biết công việc CPU blocking và tác vụ không giới hạn",
              "scopeOutcomeIds": [
                "scope.nodejs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "nodejs-backend-fundamentals",
                  "outcomeId": "nodejs-backend-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "node.boundary"
                  ],
                  "resourceIds": [
                    "resource.src.node",
                    "resource.src.http"
                  ]
                }
              ]
            },
            {
              "id": "nodejs-backend-fundamentals.outcome.3",
              "description": "Validate input và ánh xạ lỗi sang ngữ nghĩa HTTP",
              "scopeOutcomeIds": [
                "scope.nodejs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "nodejs-backend-fundamentals",
                  "outcomeId": "nodejs-backend-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "node.lifecycle"
                  ],
                  "resourceIds": [
                    "resource.src.learn.node-env"
                  ]
                }
              ]
            },
            {
              "id": "nodejs-backend-fundamentals.outcome.4",
              "description": "Quản lý cấu hình và shutdown có thể dự đoán",
              "scopeOutcomeIds": [
                "scope.nodejs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "nodejs-backend-fundamentals",
                  "outcomeId": "nodejs-backend-fundamentals.outcome.4",
                  "coreIdeaIds": [
                    "node.errors",
                    "node.modules"
                  ],
                  "resourceIds": [
                    "resource.src.node",
                    "resource.src.learn.node-modules"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "nodejs-streams-buffers",
          "topic": "Xử lý dữ liệu lớn trong Node.js: Streams và Buffers",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "nodejs-streams.outcome.pipeline",
              "description": "Truyền tải và nén tệp tin hàng gigabyte với bộ nhớ RAM duy trì ổn định dưới 50MB.",
              "scopeOutcomeIds": [
                "scope.nodejs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "nodejs-streams-buffers",
                  "outcomeId": "nodejs-streams.outcome.pipeline",
                  "coreIdeaIds": [
                    "node.streams-backpressure"
                  ],
                  "resourceIds": [
                    "resource.src.official.nodejs"
                  ]
                }
              ]
            },
            {
              "id": "nodejs-streams.outcome.backpressure",
              "description": "Xử lý đúng cơ chế backpressure để không làm sập tiến trình khi tốc độ đọc vượt quá tốc độ ghi.",
              "scopeOutcomeIds": [
                "scope.nodejs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "nodejs-streams-buffers",
                  "outcomeId": "nodejs-streams.outcome.backpressure",
                  "coreIdeaIds": [
                    "node.stream-pipeline"
                  ],
                  "resourceIds": [
                    "resource.src.official.nodejs"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "http-api-fundamentals",
          "topic": "HTTP và API",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "http-api-fundamentals.outcome.validation-ownership",
              "description": "Kiểm tra cấu trúc đầu vào riêng với quyền sở hữu tài nguyên; xác thực thành công không cấp quyền truy cập đối tượng.",
              "scopeOutcomeIds": [
                "scope.nodejs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "http-api-fundamentals",
                  "outcomeId": "http-api-fundamentals.outcome.validation-ownership",
                  "coreIdeaIds": [
                    "http.validation-ownership"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.rest-security"
                  ]
                }
              ]
            },
            {
              "id": "http-api-fundamentals.outcome.pagination",
              "description": "Đặt giới hạn kích thước trang, thứ tự ổn định và quy tắc tiếp tục để người gọi biết dữ liệu nào có thể thay đổi giữa các trang.",
              "scopeOutcomeIds": [
                "scope.nodejs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "http-api-fundamentals",
                  "outcomeId": "http-api-fundamentals.outcome.pagination",
                  "coreIdeaIds": [
                    "http.pagination"
                  ],
                  "resourceIds": [
                    "resource.sql.postgresql18.limit-offset"
                  ]
                }
              ]
            },
            {
              "id": "http-api-fundamentals.outcome.timeouts-retries",
              "description": "Giới hạn thời gian chờ và chỉ retry thao tác có ngữ nghĩa an toàn hoặc khóa idempotency phù hợp.",
              "scopeOutcomeIds": [
                "scope.nodejs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "http-api-fundamentals",
                  "outcomeId": "http-api-fundamentals.outcome.timeouts-retries",
                  "coreIdeaIds": [
                    "http.timeout-retry-budget"
                  ],
                  "resourceIds": [
                    "resource.backend.azure.retry",
                    "resource.backend.aws.timeouts-retries",
                    "resource.backend.aws.idempotent-apis"
                  ]
                }
              ]
            },
            {
              "id": "http-api-fundamentals.outcome.protocol-versions",
              "description": "Phân biệt semantics HTTP dùng chung với cách truyền thông điệp của HTTP/1.1, HTTP/2 và HTTP/3 trên các transport khác nhau.",
              "scopeOutcomeIds": [
                "scope.nodejs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "http-api-fundamentals",
                  "outcomeId": "http-api-fundamentals.outcome.protocol-versions",
                  "coreIdeaIds": [
                    "http.protocol-semantics-and-versions"
                  ],
                  "resourceIds": [
                    "resource.network.mdnoverview.current",
                    "resource.network.rfc9110",
                    "resource.network.rfc9112",
                    "resource.network.rfc9113",
                    "resource.network.rfc9114"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "backend-api-security",
          "topic": "Danh tính phiên và quyền trên API",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "backend-api-security.outcome.authentication-authorization",
              "description": "Phân biệt nhận diện actor với quyết định actor được làm gì trên một resource cụ thể.",
              "scopeOutcomeIds": [
                "scope.nodejs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-api-security",
                  "outcomeId": "backend-api-security.outcome.authentication-authorization",
                  "coreIdeaIds": [
                    "backend-api-security.identity-vs-permission"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.authorization",
                    "resource.backend.owasp.rest-security"
                  ]
                }
              ]
            },
            {
              "id": "backend-api-security.outcome.session-cookie",
              "description": "Chọn thuộc tính cookie phiên theo nhu cầu truyền HTTPS, truy cập từ JavaScript và gửi cross-site.",
              "scopeOutcomeIds": [
                "scope.nodejs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-api-security",
                  "outcomeId": "backend-api-security.outcome.session-cookie",
                  "coreIdeaIds": [
                    "backend-api-security.session-cookie"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.session-management",
                    "resource.backend.mdn.cookies"
                  ]
                }
              ]
            },
            {
              "id": "backend-api-security.outcome.resource-ownership",
              "description": "Kiểm tra quyền của actor trên đúng object tại mỗi request; ID đoán được hoặc token hợp lệ không tự cấp quyền sở hữu.",
              "scopeOutcomeIds": [
                "scope.nodejs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-api-security",
                  "outcomeId": "backend-api-security.outcome.resource-ownership",
                  "coreIdeaIds": [
                    "backend-api-security.resource-ownership"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.authorization"
                  ]
                }
              ]
            },
            {
              "id": "backend-api-security.outcome.safe-errors",
              "description": "Từ chối theo mặc định, giữ mã lỗi ổn định và không trả stack trace, token hay nội dung nhạy cảm.",
              "scopeOutcomeIds": [
                "scope.nodejs"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-api-security",
                  "outcomeId": "backend-api-security.outcome.safe-errors",
                  "coreIdeaIds": [
                    "backend-api-security.safe-denial"
                  ],
                  "resourceIds": [
                    "resource.backend.owasp.rest-security",
                    "resource.backend.owasp.logging"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.php",
    "slug": "php",
    "title": "PHP",
    "description": "[CANDIDATE] Lộ trình PHP 8+ hiện đại: Type declarations, Attributes, OOP, Composer package management và phát triển ứng dụng web.",
    "kind": "SKILL_BASED",
    "status": "DRAFT",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "PHP"
      ],
      "outOfScope": [
        "Candidate testing; chưa cam kết đủ coverage hoặc job-ready."
      ],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.php",
          "description": "[CANDIDATE] Lộ trình PHP 8+ hiện đại: Type declarations, Attributes, OOP, Composer package management và phát triển ứng dụng web."
        }
      ]
    },
    "groups": [
      {
        "id": "php-core",
        "title": "PHP 8+ Hiện đại và Quản lý gói",
        "order": 0
      },
      {
        "id": "php-web",
        "title": "Ứng dụng Web và Cơ sở dữ liệu",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.php.prog",
        "itemId": "programming-foundations",
        "groupId": "php-core",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Nguyên lý thuật toán cơ bản."
      },
      {
        "id": "sk.php.core",
        "itemId": "php-modern-syntax",
        "groupId": "php-core",
        "order": 1,
        "importance": "REQUIRED",
        "context": "PHP 8+ typing, constructor promotion và Composer."
      },
      {
        "id": "sk.php.sql",
        "itemId": "sql",
        "groupId": "php-web",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Truy vấn cơ sở dữ liệu qua PDO an toàn phòng ngừa SQLi."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.php.r1",
        "fromPlacementId": "sk.php.prog",
        "toPlacementId": "sk.php.core",
        "type": "PREREQUISITE",
        "reason": "Nắm logic lập trình trước khi học cú pháp PHP."
      },
      {
        "id": "sk.php.r2",
        "fromPlacementId": "sk.php.core",
        "toPlacementId": "sk.php.sql",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Sử dụng PDO kết nối SQL sau khi hiểu OOP."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.mysql",
        "reason": "PHP thường xuyên kết hợp cùng hệ quản trị cơ sở dữ liệu MySQL."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "programming-foundations",
          "topic": "Nguyên lý lập trình",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "programming-foundations.outcome.debugging",
              "description": "Thu hẹp lỗi bằng cách tái hiện, quan sát trạng thái ở ranh giới liên quan và kiểm tra từng giả thuyết bằng bằng chứng.",
              "scopeOutcomeIds": [
                "scope.php"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "programming-foundations",
                  "outcomeId": "programming-foundations.outcome.debugging",
                  "coreIdeaIds": [
                    "programming-foundations.debugging-evidence"
                  ],
                  "resourceIds": [
                    "resource.network.sre.troubleshooting"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "php-modern-syntax",
          "topic": "Cú pháp PHP 8+ hiện đại: Typing, Attributes và OOP",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "php-modern.outcome.types",
              "description": "Thiết lập strict types để trình biên dịch PHP kiểm tra chặt chẽ kiểu dữ liệu của hàm và thuộc tính.",
              "scopeOutcomeIds": [
                "scope.php"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "php-modern-syntax",
                  "outcomeId": "php-modern.outcome.types",
                  "coreIdeaIds": [
                    "php.strict-typing"
                  ],
                  "resourceIds": [
                    "resource.src.official.php"
                  ]
                }
              ]
            },
            {
              "id": "php-modern.outcome.syntax",
              "description": "Tái cấu trúc class với constructor promotion và Enums để mã nguồn trong sáng, dễ đọc.",
              "scopeOutcomeIds": [
                "scope.php"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "php-modern-syntax",
                  "outcomeId": "php-modern.outcome.syntax",
                  "coreIdeaIds": [
                    "php.property-promotion"
                  ],
                  "resourceIds": [
                    "resource.src.official.php"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "sql",
          "topic": "SQL",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "sql.outcome.select-null",
              "description": "Dự đoán hàng được chọn với WHERE, NULL và ba giá trị logic; dùng IS NULL thay vì so sánh NULL bằng dấu bằng.",
              "scopeOutcomeIds": [
                "scope.php"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.select-null",
                  "coreIdeaIds": [
                    "sql.select-null"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.tutorial.select",
                    "resource.postgresql.18.tutorial"
                  ]
                }
              ]
            },
            {
              "id": "sql.outcome.joins-grain",
              "description": "Chọn khóa join và nêu grain đầu vào/đầu ra để phát hiện hàng bị nhân hoặc bị loại ngoài ý muốn.",
              "scopeOutcomeIds": [
                "scope.php"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.joins-grain",
                  "coreIdeaIds": [
                    "sql.joins-grain"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.joins"
                  ]
                }
              ]
            },
            {
              "id": "sql.outcome.aggregation",
              "description": "Nhóm và tổng hợp theo grain được nói rõ; phân biệt điều kiện lọc hàng trước nhóm với điều kiện lọc nhóm sau aggregation.",
              "scopeOutcomeIds": [
                "scope.php"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.aggregation",
                  "coreIdeaIds": [
                    "sql.aggregation"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.tutorial",
                    "resource.postgresql.18.tutorial.aggregation"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.postgresql",
    "slug": "postgresql",
    "title": "PostgreSQL",
    "description": "Lộ trình cơ sở dữ liệu PostgreSQL chuyên sâu: Kiểu dữ liệu JSONB, Chỉ mục GIN/GiST, MVCC, VACUUM và cấu hình tối ưu bộ nhớ máy chủ.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "PostgreSQL"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.postgresql",
          "description": "Lộ trình cơ sở dữ liệu PostgreSQL chuyên sâu: Kiểu dữ liệu JSONB, Chỉ mục GIN/GiST, MVCC, VACUUM và cấu hình tối ưu bộ nhớ máy chủ."
        }
      ]
    },
    "groups": [
      {
        "id": "pg-foundations",
        "title": "Kiểu dữ liệu Hiện đại và Chỉ mục",
        "order": 0
      },
      {
        "id": "pg-internals",
        "title": "Kiến trúc Nội tại và Vận hành",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.pg.sql",
        "itemId": "sql",
        "groupId": "pg-foundations",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Truy vấn SQL quan hệ tiêu chuẩn."
      },
      {
        "id": "sk.pg.core",
        "itemId": "postgresql-advanced-types",
        "groupId": "pg-foundations",
        "order": 1,
        "importance": "REQUIRED",
        "context": "JSONB, chỉ mục GIN, truy vấn bán cấu trúc."
      },
      {
        "id": "sk.pg.idx",
        "itemId": "sql-indexing-query-plans",
        "groupId": "pg-internals",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Phân tích kế hoạch thực thi EXPLAIN ANALYZE."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.pg.r1",
        "fromPlacementId": "sk.pg.sql",
        "toPlacementId": "sk.pg.core",
        "type": "PREREQUISITE",
        "reason": "SQL cơ bản là nền tảng của PostgreSQL."
      },
      {
        "id": "sk.pg.r2",
        "fromPlacementId": "sk.pg.core",
        "toPlacementId": "sk.pg.idx",
        "type": "PREREQUISITE",
        "reason": "Hiểu các loại chỉ mục GIN trước khi phân tích query plan."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.sql",
        "reason": "Ôn tập ngữ nghĩa chuẩn của ngôn ngữ SQL."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "sql",
          "topic": "SQL",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "sql.outcome.select-null",
              "description": "Dự đoán hàng được chọn với WHERE, NULL và ba giá trị logic; dùng IS NULL thay vì so sánh NULL bằng dấu bằng.",
              "scopeOutcomeIds": [
                "scope.postgresql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.select-null",
                  "coreIdeaIds": [
                    "sql.select-null"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.tutorial.select",
                    "resource.postgresql.18.tutorial"
                  ]
                }
              ]
            },
            {
              "id": "sql.outcome.joins-grain",
              "description": "Chọn khóa join và nêu grain đầu vào/đầu ra để phát hiện hàng bị nhân hoặc bị loại ngoài ý muốn.",
              "scopeOutcomeIds": [
                "scope.postgresql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.joins-grain",
                  "coreIdeaIds": [
                    "sql.joins-grain"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.joins"
                  ]
                }
              ]
            },
            {
              "id": "sql.outcome.aggregation",
              "description": "Nhóm và tổng hợp theo grain được nói rõ; phân biệt điều kiện lọc hàng trước nhóm với điều kiện lọc nhóm sau aggregation.",
              "scopeOutcomeIds": [
                "scope.postgresql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.aggregation",
                  "coreIdeaIds": [
                    "sql.aggregation"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.tutorial",
                    "resource.postgresql.18.tutorial.aggregation"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "postgresql-advanced-types",
          "topic": "Kiểu dữ liệu nâng cao trong PostgreSQL: JSONB, Arrays và Full-Text Search",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "postgres-jsonb.outcome.query",
              "description": "Truy vấn các trường lồng nhau bên trong tài liệu JSONB với toán tử -> và ->> hiệu quả.",
              "scopeOutcomeIds": [
                "scope.postgresql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "postgresql-advanced-types",
                  "outcomeId": "postgres-jsonb.outcome.query",
                  "coreIdeaIds": [
                    "pg.jsonb-binary"
                  ],
                  "resourceIds": [
                    "resource.src.official.postgresql"
                  ]
                }
              ]
            },
            {
              "id": "postgres-jsonb.outcome.gin",
              "description": "Đánh chỉ mục GIN trên cột JSONB để tăng tốc độ tìm kiếm khóa-giá trị tương đương cơ sở dữ liệu NoSQL.",
              "scopeOutcomeIds": [
                "scope.postgresql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "postgresql-advanced-types",
                  "outcomeId": "postgres-jsonb.outcome.gin",
                  "coreIdeaIds": [
                    "pg.gin-index"
                  ],
                  "resourceIds": [
                    "resource.src.official.postgresql"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "sql-indexing-query-plans",
          "topic": "Chỉ mục SQL và Phân tích Kế hoạch Thực thi (EXPLAIN)",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "sql-index.outcome.explain",
              "description": "Sử dụng lệnh EXPLAIN để phát hiện các truy vấn quét toàn bộ bảng (Seq Scan) gây lãng phí I/O đĩa.",
              "scopeOutcomeIds": [
                "scope.postgresql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql-indexing-query-plans",
                  "outcomeId": "sql-index.outcome.explain",
                  "coreIdeaIds": [
                    "sql.btree-structure"
                  ],
                  "resourceIds": [
                    "resource.src.official.postgresql"
                  ]
                }
              ]
            },
            {
              "id": "sql-index.outcome.composite",
              "description": "Thiết kế chỉ mục kết hợp nhiều cột tuân theo đúng thứ tự lọc và sắp xếp (Equality then Range).",
              "scopeOutcomeIds": [
                "scope.postgresql"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "sql-indexing-query-plans",
                  "outcomeId": "sql-index.outcome.composite",
                  "coreIdeaIds": [
                    "sql.explain-analyze"
                  ],
                  "resourceIds": [
                    "resource.src.official.postgresql"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.prompt-engineering-llm",
    "slug": "prompt-engineering-llm",
    "title": "Kỹ nghệ Prompt & Ứng dụng LLM",
    "description": "[CANDIDATE] Lộ trình làm chủ Mô hình Ngôn ngữ lớn (LLM): Few-shot Prompting, Chain-of-Thought, Function Calling/Tools, Structured Outputs và Guardrails an toàn.",
    "kind": "SKILL_BASED",
    "status": "DRAFT",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Kỹ nghệ Prompt & Ứng dụng LLM"
      ],
      "outOfScope": [
        "Candidate testing; chưa cam kết đủ coverage hoặc job-ready."
      ],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.prompt-engineering-llm",
          "description": "[CANDIDATE] Lộ trình làm chủ Mô hình Ngôn ngữ lớn (LLM): Few-shot Prompting, Chain-of-Thought, Function Calling/Tools, Structured Outputs và Guardrails an toàn."
        }
      ]
    },
    "groups": [
      {
        "id": "llm-techniques",
        "title": "Kỹ thuật Prompting và Suy luận Từng bước",
        "order": 0
      },
      {
        "id": "llm-integration",
        "title": "Tích hợp Ứng dụng và An toàn",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.llm.core",
        "itemId": "llm-applications",
        "groupId": "llm-techniques",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Nguyên lý sinh từ của LLM, nhiệt độ Temperature, Token."
      },
      {
        "id": "sk.llm.rag",
        "itemId": "rag-architecture-embeddings",
        "groupId": "llm-integration",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Cung cấp ngữ cảnh ngoài để giảm ảo giác Hallucination."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.llm.r1",
        "fromPlacementId": "sk.llm.core",
        "toPlacementId": "sk.llm.rag",
        "type": "PREREQUISITE",
        "reason": "Hiểu bản chất LLM trước khi tích hợp vào hệ thống RAG."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.rag-systems",
        "reason": "Khám phá chi tiết kiến trúc RAG với cơ sở dữ liệu véc-tơ."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "llm-applications",
          "topic": "Ứng dụng LLM",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "llm-applications.outcome.1",
              "description": "Xác định tác vụ có giới hạn và hợp đồng đầu ra",
              "scopeOutcomeIds": [
                "scope.prompt-engineering-llm"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "llm-applications",
                  "outcomeId": "llm-applications.outcome.1",
                  "coreIdeaIds": [
                    "llm.task"
                  ],
                  "resourceIds": [
                    "resource.src.openai",
                    "resource.src.learn.llm-evals"
                  ]
                }
              ]
            },
            {
              "id": "llm-applications.outcome.2",
              "description": "Phân biệt bằng chứng được truy xuất với nội dung model tạo",
              "scopeOutcomeIds": [
                "scope.prompt-engineering-llm"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "llm-applications",
                  "outcomeId": "llm-applications.outcome.2",
                  "coreIdeaIds": [
                    "llm.context"
                  ],
                  "resourceIds": [
                    "resource.src.learn.llm-rag-eval"
                  ]
                }
              ]
            },
            {
              "id": "llm-applications.outcome.3",
              "description": "Validate structured output và tham số tool",
              "scopeOutcomeIds": [
                "scope.prompt-engineering-llm"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "llm-applications",
                  "outcomeId": "llm-applications.outcome.3",
                  "coreIdeaIds": [
                    "llm.outputs"
                  ],
                  "resourceIds": [
                    "resource.src.learn.llm-output",
                    "resource.src.learn.llm-tools"
                  ]
                }
              ]
            },
            {
              "id": "llm-applications.outcome.4",
              "description": "Đánh giá chất lượng, an toàn, độ trễ và chi phí bằng test case",
              "scopeOutcomeIds": [
                "scope.prompt-engineering-llm"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "llm-applications",
                  "outcomeId": "llm-applications.outcome.4",
                  "coreIdeaIds": [
                    "llm.evaluation",
                    "llm.risk"
                  ],
                  "resourceIds": [
                    "resource.src.openai",
                    "resource.src.learn.llm-evals",
                    "resource.src.learn.llm-rag-eval",
                    "resource.src.learn.llm-security"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "rag-architecture-embeddings",
          "topic": "Kiến trúc RAG (Retrieval-Augmented Generation) và Cơ sở dữ liệu Vector",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "rag.outcome.pipeline",
              "description": "Thiết kế hệ thống hỏi đáp tài liệu nội bộ loại bỏ hiện tượng ảo giác (hallucination) bằng kỹ thuật RAG.",
              "scopeOutcomeIds": [
                "scope.prompt-engineering-llm"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "rag-architecture-embeddings",
                  "outcomeId": "rag.outcome.pipeline",
                  "coreIdeaIds": [
                    "rag.grounded-context"
                  ],
                  "resourceIds": [
                    "resource.src.official.owasp-top10"
                  ]
                }
              ]
            },
            {
              "id": "rag.outcome.chunking",
              "description": "Chọn chiến lược phân đoạn văn bản (Recursive Character Chunking) giữ trọn vẹn ngữ nghĩa của đoạn văn.",
              "scopeOutcomeIds": [
                "scope.prompt-engineering-llm"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "rag-architecture-embeddings",
                  "outcomeId": "rag.outcome.chunking",
                  "coreIdeaIds": [
                    "rag.embedding-semantics"
                  ],
                  "resourceIds": [
                    "resource.src.official.owasp-top10"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.python",
    "slug": "python",
    "title": "Python",
    "description": "Lộ trình kỹ năng Python từ cú pháp nền tảng, kiểu dữ liệu, hàm, module, xử lý ngoại lệ đến kiểm thử và ứng dụng trong khoa học dữ liệu, backend.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Python"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.python",
          "description": "Lộ trình kỹ năng Python từ cú pháp nền tảng, kiểu dữ liệu, hàm, module, xử lý ngoại lệ đến kiểm thử và ứng dụng trong khoa học dữ liệu, backend."
        }
      ]
    },
    "groups": [
      {
        "id": "py-basics",
        "title": "Cú pháp và Kiểu dữ liệu",
        "order": 0
      },
      {
        "id": "py-modular",
        "title": "Module, Package và Môi trường ảo",
        "order": 1
      },
      {
        "id": "py-applied",
        "title": "Kiểm thử và Thực hành chuyên sâu",
        "order": 2
      }
    ],
    "placements": [
      {
        "id": "sk.py.prog",
        "itemId": "programming-foundations",
        "groupId": "py-basics",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Tư duy thuật toán và lập luận chương trình."
      },
      {
        "id": "sk.py.core",
        "itemId": "python-fundamentals",
        "groupId": "py-basics",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Cú pháp, cấu trúc dữ liệu list/dict và xử lý ngoại lệ."
      },
      {
        "id": "sk.py.git",
        "itemId": "git-collaboration",
        "groupId": "py-modular",
        "order": 10,
        "importance": "RECOMMENDED",
        "context": "Quản lý phiên bản mã nguồn dự án Python."
      },
      {
        "id": "sk.py.pkg",
        "itemId": "python-packages-virtualenvs",
        "groupId": "py-modular",
        "order": 11,
        "importance": "REQUIRED",
        "context": "Tạo môi trường ảo venv và quản lý dependencies với pip/pyproject.toml."
      },
      {
        "id": "sk.py.test",
        "itemId": "software-testing",
        "groupId": "py-applied",
        "order": 20,
        "importance": "REQUIRED",
        "context": "Viết unit test với unittest hoặc pytest."
      },
      {
        "id": "sk.py.adv",
        "itemId": "python-advanced-paradigms",
        "groupId": "py-applied",
        "order": 21,
        "importance": "RECOMMENDED",
        "context": "Generators, Decorators và Context Managers cho mã tối ưu."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.py.r1",
        "fromPlacementId": "sk.py.prog",
        "toPlacementId": "sk.py.core",
        "type": "PREREQUISITE",
        "reason": "Nắm nguyên lý lập trình cơ bản trước khi học cú pháp Python."
      },
      {
        "id": "sk.py.r2",
        "fromPlacementId": "sk.py.core",
        "toPlacementId": "sk.py.pkg",
        "type": "PREREQUISITE",
        "reason": "Hiểu module trước khi tạo package và quản lý môi trường ảo."
      },
      {
        "id": "sk.py.r3",
        "fromPlacementId": "sk.py.core",
        "toPlacementId": "sk.py.test",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Nắm vững hàm và lớp trước khi viết bài kiểm thử."
      },
      {
        "id": "sk.py.r4",
        "fromPlacementId": "sk.py.core",
        "toPlacementId": "sk.py.adv",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Hiểu cơ bản trước khi đi vào decorators và generators."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.fastapi",
        "reason": "Ứng dụng Python vào xây dựng Web API hiện đại."
      },
      {
        "id": "link.1",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.data-engineer",
        "reason": "Ứng dụng Python vào xử lý đường ống dữ liệu."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "programming-foundations",
          "topic": "Nguyên lý lập trình",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "programming-foundations.outcome.debugging",
              "description": "Thu hẹp lỗi bằng cách tái hiện, quan sát trạng thái ở ranh giới liên quan và kiểm tra từng giả thuyết bằng bằng chứng.",
              "scopeOutcomeIds": [
                "scope.python"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "programming-foundations",
                  "outcomeId": "programming-foundations.outcome.debugging",
                  "coreIdeaIds": [
                    "programming-foundations.debugging-evidence"
                  ],
                  "resourceIds": [
                    "resource.network.sre.troubleshooting"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "python-fundamentals",
          "topic": "Nền tảng Python",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "python-fundamentals.outcome.1",
              "description": "Giải thích quan hệ giữa tên và object mutable",
              "scopeOutcomeIds": [
                "scope.python"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "py.names"
                  ],
                  "resourceIds": [
                    "resource.src.python",
                    "resource.src.python-controlflow"
                  ]
                }
              ]
            },
            {
              "id": "python-fundamentals.outcome.2",
              "description": "Chọn list, tuple, set hoặc dict theo mục đích",
              "scopeOutcomeIds": [
                "scope.python"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "py.collections"
                  ],
                  "resourceIds": [
                    "resource.src.python"
                  ]
                }
              ]
            },
            {
              "id": "python-fundamentals.outcome.3",
              "description": "Viết hàm có đầu vào, kết quả và cách báo lỗi rõ ràng",
              "scopeOutcomeIds": [
                "scope.python"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "py.iteration"
                  ],
                  "resourceIds": [
                    "resource.src.python",
                    "resource.src.python-controlflow"
                  ]
                }
              ]
            },
            {
              "id": "python-fundamentals.outcome.4",
              "description": "Tổ chức mã có thể dùng lại bằng module",
              "scopeOutcomeIds": [
                "scope.python"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-fundamentals",
                  "outcomeId": "python-fundamentals.outcome.4",
                  "coreIdeaIds": [
                    "py.functions",
                    "py.errors"
                  ],
                  "resourceIds": [
                    "resource.src.python-controlflow",
                    "resource.src.python-typing",
                    "resource.src.python-errors",
                    "resource.src.python-modules"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "git-collaboration",
          "topic": "Cộng tác với Git",
          "importance": "RECOMMENDED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "git-collaboration.outcome.snapshot",
              "description": "Phân biệt working tree, index và commit để biết chính xác nội dung nào sẽ đi vào snapshot tiếp theo.",
              "scopeOutcomeIds": [
                "scope.python"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "git-collaboration",
                  "outcomeId": "git-collaboration.outcome.snapshot",
                  "coreIdeaIds": [
                    "git.snapshot"
                  ],
                  "resourceIds": [
                    "resource.git.pro.recording-changes"
                  ]
                }
              ]
            },
            {
              "id": "git-collaboration.outcome.refs-remotes",
              "description": "Đọc refs, log và diff; phân biệt fetch cập nhật remote-tracking ref với merge/rebase đưa thay đổi vào nhánh hiện tại.",
              "scopeOutcomeIds": [
                "scope.python"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "git-collaboration",
                  "outcomeId": "git-collaboration.outcome.refs-remotes",
                  "coreIdeaIds": [
                    "git.refs-remotes"
                  ],
                  "resourceIds": [
                    "resource.git.pro.recording-changes",
                    "resource.git.pro.rebase"
                  ]
                }
              ]
            },
            {
              "id": "git-collaboration.outcome.branches-conflicts",
              "description": "Tích hợp nhánh bằng merge hoặc rebase theo bối cảnh chia sẻ; tự chọn ý nghĩa khi có conflict và xác minh kết quả trước commit.",
              "scopeOutcomeIds": [
                "scope.python"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "git-collaboration",
                  "outcomeId": "git-collaboration.outcome.branches-conflicts",
                  "coreIdeaIds": [
                    "git.branches-conflicts"
                  ],
                  "resourceIds": [
                    "resource.git.pro.rebase",
                    "resource.git.pro.branching-merging"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "python-packages-virtualenvs",
          "topic": "Đóng gói Python, Virtual Environments và Quản lý phụ thuộc",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "python-pkg.outcome.venv",
              "description": "Cách ly hoàn toàn các phụ thuộc giữa các dự án Python trên cùng một máy chủ development.",
              "scopeOutcomeIds": [
                "scope.python"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-packages-virtualenvs",
                  "outcomeId": "python-pkg.outcome.venv",
                  "coreIdeaIds": [
                    "py.venv-isolation"
                  ],
                  "resourceIds": [
                    "resource.src.official.python"
                  ]
                }
              ]
            },
            {
              "id": "python-pkg.outcome.lock",
              "description": "Sử dụng lock file để tái lập môi trường runtime đồng nhất giữa dev, staging và production.",
              "scopeOutcomeIds": [
                "scope.python"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-packages-virtualenvs",
                  "outcomeId": "python-pkg.outcome.lock",
                  "coreIdeaIds": [
                    "py.dependency-locking"
                  ],
                  "resourceIds": [
                    "resource.src.official.python"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "software-testing",
          "topic": "Nền tảng Kiểm thử Phần mềm",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "software-testing.outcome.1",
              "description": "Viết test phân biệt được hành vi đúng và sai",
              "scopeOutcomeIds": [
                "scope.python"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "software-testing",
                  "outcomeId": "software-testing.outcome.1",
                  "coreIdeaIds": [
                    "test.behavior"
                  ],
                  "resourceIds": [
                    "resource.src.learn.test-pyramid",
                    "resource.src.learn.test-e2e-cost"
                  ]
                }
              ]
            },
            {
              "id": "software-testing.outcome.2",
              "description": "Chọn ranh giới test hẹp nhất vẫn hữu ích",
              "scopeOutcomeIds": [
                "scope.python"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "software-testing",
                  "outcomeId": "software-testing.outcome.2",
                  "coreIdeaIds": [
                    "test.scope",
                    "test.isolation"
                  ],
                  "resourceIds": [
                    "resource.src.learn.test-pyramid",
                    "resource.src.learn.test-e2e-cost"
                  ]
                }
              ]
            },
            {
              "id": "software-testing.outcome.3",
              "description": "Dùng double mà không che hành vi đang kiểm tra",
              "scopeOutcomeIds": [
                "scope.python"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "software-testing",
                  "outcomeId": "software-testing.outcome.3",
                  "coreIdeaIds": [
                    "test.doubles"
                  ],
                  "resourceIds": [
                    "resource.src.learn.test-pyramid",
                    "resource.src.learn.test-e2e-cost"
                  ]
                }
              ]
            },
            {
              "id": "software-testing.outcome.4",
              "description": "Giải thích test đạt không chứng minh được điều gì",
              "scopeOutcomeIds": [
                "scope.python"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "software-testing",
                  "outcomeId": "software-testing.outcome.4",
                  "coreIdeaIds": [
                    "test.limits"
                  ],
                  "resourceIds": [
                    "resource.src.learn.test-pyramid",
                    "resource.src.learn.test-e2e-cost"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "python-advanced-paradigms",
          "topic": "Python nâng cao: Generators, Decorators và Context Managers",
          "importance": "RECOMMENDED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "python-advanced.outcome.generators",
              "description": "Viết generator pipeline xử lý stream dữ liệu tuần tự với mức tiêu thụ bộ nhớ cố định O(1).",
              "scopeOutcomeIds": [
                "scope.python"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-advanced-paradigms",
                  "outcomeId": "python-advanced.outcome.generators",
                  "coreIdeaIds": [
                    "py.generators"
                  ],
                  "resourceIds": [
                    "resource.src.official.python"
                  ]
                }
              ]
            },
            {
              "id": "python-advanced.outcome.decorators",
              "description": "Đóng gói logic đo đạc, kiểm tra quyền hoặc caching bằng decorator bảo toàn docstring và signature.",
              "scopeOutcomeIds": [
                "scope.python"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "python-advanced-paradigms",
                  "outcomeId": "python-advanced.outcome.decorators",
                  "coreIdeaIds": [
                    "py.decorators",
                    "py.context-managers"
                  ],
                  "resourceIds": [
                    "resource.src.official.python"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.rag-systems",
    "slug": "rag-systems",
    "title": "Hệ thống RAG (Retrieval-Augmented Generation)",
    "description": "Lộ trình Xây dựng hệ thống RAG: Phân đoạn văn bản (Chunking), Vector Embeddings, Cơ sở dữ liệu Véc-tơ, Tìm kiếm lai Hybrid Search và Reranking.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Hệ thống RAG (Retrieval-Augmented Generation)"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.rag-systems",
          "description": "Lộ trình Xây dựng hệ thống RAG: Phân đoạn văn bản (Chunking), Vector Embeddings, Cơ sở dữ liệu Véc-tơ, Tìm kiếm lai Hybrid Search và Reranking."
        }
      ]
    },
    "groups": [
      {
        "id": "rag-pipeline",
        "title": "Đường ống Nhúng véc-tơ và Phân đoạn",
        "order": 0
      },
      {
        "id": "rag-retrieval",
        "title": "Tìm kiếm Ngữ nghĩa và Xếp hạng lại",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.rag.llm",
        "itemId": "llm-applications",
        "groupId": "rag-pipeline",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Sử dụng LLM để tổng hợp câu trả lời từ ngữ cảnh."
      },
      {
        "id": "sk.rag.core",
        "itemId": "rag-architecture-embeddings",
        "groupId": "rag-pipeline",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Vector similarity search (Cosine), Chunking strategies."
      },
      {
        "id": "sk.rag.search",
        "itemId": "rag-hybrid-search-reranking",
        "groupId": "rag-retrieval",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Kết hợp BM25 với Vector Search và Cross-encoder Reranker."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.rag.r1",
        "fromPlacementId": "sk.rag.llm",
        "toPlacementId": "sk.rag.core",
        "type": "PREREQUISITE",
        "reason": "Hiểu LLM trước khi xây dựng kiến trúc mở rộng ngữ cảnh."
      },
      {
        "id": "sk.rag.r2",
        "fromPlacementId": "sk.rag.core",
        "toPlacementId": "sk.rag.search",
        "type": "PREREQUISITE",
        "reason": "Thành thạo vector search cơ bản trước khi làm hybrid search."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.ai-ml-engineer",
        "reason": "Xem lộ trình toàn diện của vị trí Kỹ sư AI/ML."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "llm-applications",
          "topic": "Ứng dụng LLM",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "llm-applications.outcome.1",
              "description": "Xác định tác vụ có giới hạn và hợp đồng đầu ra",
              "scopeOutcomeIds": [
                "scope.rag-systems"
              ],
              "status": "PARTIAL",
              "mappings": [
                            {
                              "itemId": "llm-applications",
                              "outcomeId": "llm-applications.outcome.1",
                              "coreIdeaIds": [
                                "llm.task"
                              ],
                              "resourceIds": [
                                "resource.src.learn.llm-evals"
                              ]
                            }
                          ]
            },
            {
              "id": "llm-applications.outcome.2",
              "description": "Phân biệt bằng chứng được truy xuất với nội dung model tạo",
              "scopeOutcomeIds": [
                "scope.rag-systems"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "llm-applications",
                  "outcomeId": "llm-applications.outcome.2",
                  "coreIdeaIds": [
                    "llm.context"
                  ],
                  "resourceIds": [
                    "resource.src.learn.llm-rag-eval"
                  ]
                }
              ]
            },
            {
              "id": "llm-applications.outcome.3",
              "description": "Validate structured output và tham số tool",
              "scopeOutcomeIds": [
                "scope.rag-systems"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "llm-applications",
                  "outcomeId": "llm-applications.outcome.3",
                  "coreIdeaIds": [
                    "llm.outputs"
                  ],
                  "resourceIds": [
                    "resource.src.learn.llm-output",
                    "resource.src.learn.llm-tools"
                  ]
                }
              ]
            },
            {
              "id": "llm-applications.outcome.4",
              "description": "Đánh giá chất lượng, an toàn, độ trễ và chi phí bằng test case",
              "scopeOutcomeIds": [
                "scope.rag-systems"
              ],
              "status": "PARTIAL",
              "mappings": [
                            {
                              "itemId": "llm-applications",
                              "outcomeId": "llm-applications.outcome.4",
                              "coreIdeaIds": [
                                "llm.evaluation",
                                "llm.risk"
                              ],
                              "resourceIds": [
                                "resource.src.learn.llm-evals",
                                "resource.src.learn.llm-rag-eval",
                                "resource.src.learn.llm-security"
                              ]
                            }
                          ]
            }
          ]
        },
        {
          "id": "rag-architecture-embeddings",
          "topic": "Kiến trúc RAG (Retrieval-Augmented Generation) và Cơ sở dữ liệu Vector",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "rag.outcome.pipeline",
              "description": "Thiết kế hệ thống hỏi đáp tài liệu nội bộ loại bỏ hiện tượng ảo giác (hallucination) bằng kỹ thuật RAG.",
              "scopeOutcomeIds": [
                "scope.rag-systems"
              ],
              "status": "PARTIAL",
              "mappings": [
                            {
                              "itemId": "rag-architecture-embeddings",
                              "outcomeId": "rag.outcome.pipeline",
                              "coreIdeaIds": [
                                "rag.grounded-context"
                              ],
                              "resourceIds": [
                                "resource.enrich.p3.azure.rag"
                              ]
                            }
                          ]
            },
            {
              "id": "rag.outcome.chunking",
              "description": "Chọn chiến lược phân đoạn văn bản (Recursive Character Chunking) giữ trọn vẹn ngữ nghĩa của đoạn văn.",
              "scopeOutcomeIds": [
                "scope.rag-systems"
              ],
              "status": "PARTIAL",
              "mappings": [
                            {
                              "itemId": "rag-architecture-embeddings",
                              "outcomeId": "rag.outcome.chunking",
                              "coreIdeaIds": [
                                "rag.chunking-strategy"
                              ],
                              "resourceIds": [
                                "resource.enrich.p3.rag.chunking"
                              ]
                            }
                          ]
            }
          ]
        },
        {
          "id": "rag-hybrid-search-reranking",
          "topic": "RAG Nâng cao: Hybrid Search & Re-ranking",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "rag-hybrid-search-reranking.out.1",
              "description": "Khắc phục điểm mù của vector embeddings khi tìm kiếm các thuật ngữ chuyên ngành, mã số hoặc tên riêng.",
              "scopeOutcomeIds": [
                "scope.rag-systems"
              ],
              "status": "PARTIAL",
              "mappings": [
                            {
                              "itemId": "rag-hybrid-search-reranking",
                              "outcomeId": "rag-hybrid-search-reranking.out.1",
                              "coreIdeaIds": [
                                "rag-hybrid-search-reranking.idea.hybrid"
                              ],
                              "resourceIds": [
                                "resource.enrich.p3.azure.hybrid-search"
                              ]
                            }
                          ]
            },
            {
              "id": "rag-hybrid-search-reranking.out.2",
              "description": "Tối ưu chất lượng ngữ cảnh cung cấp cho LLM, giảm thiểu ảo giác (hallucination) trong các ứng dụng AI.",
              "scopeOutcomeIds": [
                "scope.rag-systems"
              ],
              "status": "PARTIAL",
              "mappings": [
                            {
                              "itemId": "rag-hybrid-search-reranking",
                              "outcomeId": "rag-hybrid-search-reranking.out.2",
                              "coreIdeaIds": [
                                "rag-hybrid-search-reranking.idea.reranking"
                              ],
                              "resourceIds": [
                                "resource.enrich.p3.cohere.rerank"
                              ]
                            }
                          ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.react",
    "slug": "react",
    "title": "React",
    "description": "Lộ trình thành thạo React: JSX, Component Lifecycle, Hooks (useState, useEffect, useMemo), Context API, Custom Hooks và tối ưu rendering.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "React"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.react",
          "description": "Lộ trình thành thạo React: JSX, Component Lifecycle, Hooks (useState, useEffect, useMemo), Context API, Custom Hooks và tối ưu rendering."
        }
      ]
    },
    "groups": [
      {
        "id": "react-core",
        "title": "Mô hình Component và State",
        "order": 0
      },
      {
        "id": "react-advanced",
        "title": "Hooks nâng cao và Tối ưu hóa",
        "order": 1
      },
      {
        "id": "react-ecosystem",
        "title": "Hệ sinh thái và Framework",
        "order": 2
      }
    ],
    "placements": [
      {
        "id": "sk.react.js",
        "itemId": "javascript-fundamentals",
        "groupId": "react-core",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Kiến thức JavaScript hiện đại, ES6 destructuring."
      },
      {
        "id": "sk.react.core",
        "itemId": "react-fundamentals",
        "groupId": "react-core",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Component model, JSX, unidirectional data flow."
      },
      {
        "id": "sk.react.perf",
        "itemId": "frontend-performance-delivery",
        "groupId": "react-advanced",
        "order": 10,
        "importance": "RECOMMENDED",
        "context": "Tránh re-render không cần thiết và đo lường Web Vitals."
      },
      {
        "id": "sk.react.next",
        "itemId": "nextjs-app-router",
        "groupId": "react-ecosystem",
        "order": 20,
        "importance": "RECOMMENDED",
        "context": "Mở rộng lên SSR/SSG với Next.js App Router."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.react.r1",
        "fromPlacementId": "sk.react.js",
        "toPlacementId": "sk.react.core",
        "type": "PREREQUISITE",
        "reason": "JavaScript là điều kiện tiên quyết bắt buộc của React."
      },
      {
        "id": "sk.react.r2",
        "fromPlacementId": "sk.react.core",
        "toPlacementId": "sk.react.next",
        "type": "PREREQUISITE",
        "reason": "Hiểu component React trước khi dùng Next.js."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.nextjs",
        "reason": "Khám phá sâu khung làm việc Next.js cho React."
      },
      {
        "id": "link.1",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.tailwind",
        "reason": "Định dạng giao diện React với Tailwind CSS."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "javascript-fundamentals",
          "topic": "JavaScript cơ bản",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "javascript-fundamentals.outcome.1",
              "description": "Kiểm tra dữ liệu tại ranh giới đầu vào thay vì trông cậy vào ép kiểu.",
              "scopeOutcomeIds": [
                "scope.react"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "javascript-fundamentals",
                  "outcomeId": "javascript-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "javascript-fundamentals.values"
                  ],
                  "resourceIds": [
                    "resource.src.js-guide"
                  ]
                }
              ]
            },
            {
              "id": "javascript-fundamentals.outcome.2",
              "description": "Ưu tiên trạng thái tường minh khi vòng đời hoặc phạm vi chia sẻ chưa rõ ràng.",
              "scopeOutcomeIds": [
                "scope.react"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "javascript-fundamentals",
                  "outcomeId": "javascript-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "javascript-fundamentals.scope"
                  ],
                  "resourceIds": [
                    "resource.src.js-guide"
                  ]
                }
              ]
            },
            {
              "id": "javascript-fundamentals.outcome.3",
              "description": "Dùng hủy tác vụ hoặc timeout khi thao tác cần có thời hạn rõ ràng.",
              "scopeOutcomeIds": [
                "scope.react"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "javascript-fundamentals",
                  "outcomeId": "javascript-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "javascript-fundamentals.async"
                  ],
                  "resourceIds": [
                    "resource.src.js-guide"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "react-fundamentals",
          "topic": "Nền tảng React",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "react-fundamentals.outcome.1",
              "description": "Chia UI thành component có đầu vào rõ ràng",
              "scopeOutcomeIds": [
                "scope.react"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "react-fundamentals",
                  "outcomeId": "react-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "react.components"
                  ],
                  "resourceIds": [
                    "resource.src.react"
                  ]
                }
              ]
            },
            {
              "id": "react-fundamentals.outcome.2",
              "description": "Mô hình hóa state thay đổi mà không lưu bản sao dư thừa",
              "scopeOutcomeIds": [
                "scope.react"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "react-fundamentals",
                  "outcomeId": "react-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "react.state"
                  ],
                  "resourceIds": [
                    "resource.src.react"
                  ]
                }
              ]
            },
            {
              "id": "react-fundamentals.outcome.3",
              "description": "Phân biệt xử lý event với effect đồng bộ",
              "scopeOutcomeIds": [
                "scope.react"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "react-fundamentals",
                  "outcomeId": "react-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "react.identity"
                  ],
                  "resourceIds": [
                    "resource.src.react"
                  ]
                }
              ]
            },
            {
              "id": "react-fundamentals.outcome.4",
              "description": "Dùng key ổn định để giữ identity của phần tử danh sách",
              "scopeOutcomeIds": [
                "scope.react"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "react-fundamentals",
                  "outcomeId": "react-fundamentals.outcome.4",
                  "coreIdeaIds": [
                    "react.effects",
                    "react.forms"
                  ],
                  "resourceIds": [
                    "resource.src.react"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "frontend-performance-delivery",
          "topic": "Đo lường và cải thiện hiệu năng frontend",
          "importance": "RECOMMENDED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "frontend-performance-delivery.outcome.1",
              "description": "Theo dõi cả kết quả người dùng lẫn tín hiệu chẩn đoán cần thiết để giải thích chúng.",
              "scopeOutcomeIds": [
                "scope.react"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "frontend-performance-delivery",
                  "outcomeId": "frontend-performance-delivery.outcome.1",
                  "coreIdeaIds": [
                    "frontend-performance-delivery.measure"
                  ],
                  "resourceIds": [
                    "resource.src.web-vitals"
                  ]
                }
              ]
            },
            {
              "id": "frontend-performance-delivery.outcome.2",
              "description": "Tránh đặt gợi ý ưu tiên trên diện rộng vì các tài nguyên phải cạnh tranh với nhau.",
              "scopeOutcomeIds": [
                "scope.react"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "frontend-performance-delivery",
                  "outcomeId": "frontend-performance-delivery.outcome.2",
                  "coreIdeaIds": [
                    "frontend-performance-delivery.loading"
                  ],
                  "resourceIds": [
                    "resource.src.web-vitals"
                  ]
                }
              ]
            },
            {
              "id": "frontend-performance-delivery.outcome.3",
              "description": "Đo độ phản hồi và xác minh tối ưu hóa vẫn giữ trạng thái chính xác.",
              "scopeOutcomeIds": [
                "scope.react"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "frontend-performance-delivery",
                  "outcomeId": "frontend-performance-delivery.outcome.3",
                  "coreIdeaIds": [
                    "frontend-performance-delivery.interaction"
                  ],
                  "resourceIds": [
                    "resource.src.web-vitals"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "nextjs-app-router",
          "topic": "Kiến trúc Next.js App Router: Server và Client Components",
          "importance": "RECOMMENDED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "nextjs-app.outcome.rsc",
              "description": "Phân tách đúng ranh giới Server và Client component để giữ kích thước JavaScript gửi về trình duyệt ở mức tối thiểu.",
              "scopeOutcomeIds": [
                "scope.react"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "nextjs-app-router",
                  "outcomeId": "nextjs-app.outcome.rsc",
                  "coreIdeaIds": [
                    "next.rsc-boundary"
                  ],
                  "resourceIds": [
                    "resource.src.official.nextjs"
                  ]
                }
              ]
            },
            {
              "id": "nextjs-app.outcome.routing",
              "description": "Xây dựng hệ thống điều hướng phân tầng với layout lồng nhau và loading states tự động.",
              "scopeOutcomeIds": [
                "scope.react"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "nextjs-app-router",
                  "outcomeId": "nextjs-app.outcome.routing",
                  "coreIdeaIds": [
                    "next.use-client"
                  ],
                  "resourceIds": [
                    "resource.src.official.nextjs"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.react-native",
    "slug": "react-native",
    "title": "React Native",
    "description": "[CANDIDATE] Lộ trình phát triển ứng dụng di động đa nền tảng với React Native: Cầu nối Native runtime, Core Components (View, Text, FlatList), Điều hướng React Navigation và Tối ưu 60fps.",
    "kind": "SKILL_BASED",
    "status": "DRAFT",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "React Native"
      ],
      "outOfScope": [
        "Candidate testing; chưa cam kết đủ coverage hoặc job-ready."
      ],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.react-native",
          "description": "[CANDIDATE] Lộ trình phát triển ứng dụng di động đa nền tảng với React Native: Cầu nối Native runtime, Core Components (View, Text, FlatList), Điều hướng React Navigation và Tối ưu 60fps."
        }
      ]
    },
    "groups": [
      {
        "id": "rn-components",
        "title": "Mô hình Thành phần Di động Cốt lõi",
        "order": 0
      },
      {
        "id": "rn-navigation",
        "title": "Điều hướng Màn hình và Quản lý Bộ nhớ",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.rn.react",
        "itemId": "react-fundamentals",
        "groupId": "rn-components",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Component model, props và state của React."
      },
      {
        "id": "sk.rn.core",
        "itemId": "mobile-cross-platform-core",
        "groupId": "rn-components",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Vòng đời ứng dụng di động, FlatList ảo hóa danh sách."
      },
      {
        "id": "sk.rn.nav",
        "itemId": "react-native-navigation-storage",
        "groupId": "rn-navigation",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Stack/Tab navigation, lưu trữ an toàn Keychain/Keystore."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.rn.r1",
        "fromPlacementId": "sk.rn.react",
        "toPlacementId": "sk.rn.core",
        "type": "PREREQUISITE",
        "reason": "Bắt buộc vững React trước khi học React Native."
      },
      {
        "id": "sk.rn.r2",
        "fromPlacementId": "sk.rn.core",
        "toPlacementId": "sk.rn.nav",
        "type": "PREREQUISITE",
        "reason": "Thành thạo component cơ bản trước khi điều hướng đa màn hình."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.mobile-developer",
        "reason": "Xem lộ trình toàn diện cho Lập trình viên Di động."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "react-fundamentals",
          "topic": "Nền tảng React",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "react-fundamentals.outcome.1",
              "description": "Chia UI thành component có đầu vào rõ ràng",
              "scopeOutcomeIds": [
                "scope.react-native"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "react-fundamentals",
                  "outcomeId": "react-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "react.components"
                  ],
                  "resourceIds": [
                    "resource.src.react"
                  ]
                }
              ]
            },
            {
              "id": "react-fundamentals.outcome.2",
              "description": "Mô hình hóa state thay đổi mà không lưu bản sao dư thừa",
              "scopeOutcomeIds": [
                "scope.react-native"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "react-fundamentals",
                  "outcomeId": "react-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "react.state"
                  ],
                  "resourceIds": [
                    "resource.src.react"
                  ]
                }
              ]
            },
            {
              "id": "react-fundamentals.outcome.3",
              "description": "Phân biệt xử lý event với effect đồng bộ",
              "scopeOutcomeIds": [
                "scope.react-native"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "react-fundamentals",
                  "outcomeId": "react-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "react.identity"
                  ],
                  "resourceIds": [
                    "resource.src.react"
                  ]
                }
              ]
            },
            {
              "id": "react-fundamentals.outcome.4",
              "description": "Dùng key ổn định để giữ identity của phần tử danh sách",
              "scopeOutcomeIds": [
                "scope.react-native"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "react-fundamentals",
                  "outcomeId": "react-fundamentals.outcome.4",
                  "coreIdeaIds": [
                    "react.effects",
                    "react.forms"
                  ],
                  "resourceIds": [
                    "resource.src.react"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "mobile-cross-platform-core",
          "topic": "Phát triển Ứng dụng Di động Đa nền tảng: Kiến trúc React Native và Flutter",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "mobile.outcome.cross-platform",
              "description": "Xây dựng ứng dụng di động chạy đồng thời trên cả iOS và Android chia sẻ hơn 85% mã nguồn chung.",
              "scopeOutcomeIds": [
                "scope.react-native"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "mobile-cross-platform-core",
                  "outcomeId": "mobile.outcome.cross-platform",
                  "coreIdeaIds": [
                    "mobile.native-rendering"
                  ],
                  "resourceIds": [
                    "resource.src.official.react"
                  ]
                }
              ]
            },
            {
              "id": "mobile.outcome.performance",
              "description": "Tối ưu hóa giao diện ứng dụng đạt chuẩn tốc độ khung hình 60fps mượt mà trên cả các thiết bị cấu hình thấp.",
              "scopeOutcomeIds": [
                "scope.react-native"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "mobile-cross-platform-core",
                  "outcomeId": "mobile.outcome.performance",
                  "coreIdeaIds": [
                    "mobile.lifecycle-background"
                  ],
                  "resourceIds": [
                    "resource.src.official.react"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "react-native-navigation-storage",
          "topic": "React Native: Điều hướng Màn hình & Lưu trữ Cục bộ",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "react-native-navigation-storage.out.1",
              "description": "Tổ chức cấu trúc màn hình ứng dụng di động trực quan, chuẩn UX cho cả iOS và Android.",
              "scopeOutcomeIds": [
                "scope.react-native"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "react-native-navigation-storage",
                  "outcomeId": "react-native-navigation-storage.out.1",
                  "coreIdeaIds": [
                    "react-native-navigation-storage.idea.navigation"
                  ],
                  "resourceIds": [
                    "resource.src.official.react-native"
                  ]
                }
              ]
            },
            {
              "id": "react-native-navigation-storage.out.2",
              "description": "Duy trì trạng thái làm việc ngoại tuyến (offline-first) với bộ nhớ cục bộ hiệu năng cao.",
              "scopeOutcomeIds": [
                "scope.react-native"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "react-native-navigation-storage",
                  "outcomeId": "react-native-navigation-storage.out.2",
                  "coreIdeaIds": [
                    "react-native-navigation-storage.idea.storage"
                  ],
                  "resourceIds": [
                    "resource.src.official.react-native"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.redis",
    "slug": "redis",
    "title": "Redis",
    "description": "Lộ trình cấu trúc dữ liệu in-memory Redis: Strings, Hashes, Lists, Sets, Sorted Sets, Mẫu Caching Cache-Aside, TTL và Khóa phân tán.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Redis"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.redis",
          "description": "Lộ trình cấu trúc dữ liệu in-memory Redis: Strings, Hashes, Lists, Sets, Sorted Sets, Mẫu Caching Cache-Aside, TTL và Khóa phân tán."
        }
      ]
    },
    "groups": [
      {
        "id": "redis-structures",
        "title": "Cấu trúc Dữ liệu In-Memory",
        "order": 0
      },
      {
        "id": "redis-patterns",
        "title": "Mẫu Thiết kế Caching và Độ bền vững",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.redis.prog",
        "itemId": "programming-foundations",
        "groupId": "redis-structures",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Hiểu các kiểu dữ liệu mảng, bảng băm và tập hợp."
      },
      {
        "id": "sk.redis.core",
        "itemId": "redis-data-structures",
        "groupId": "redis-structures",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Lệnh thao tác O(1), Sorted Sets và Streams."
      },
      {
        "id": "sk.redis.cache",
        "itemId": "load-balancing-caching",
        "groupId": "redis-patterns",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Chiến lược vô hiệu hóa cache, Cache Stampede."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.redis.r1",
        "fromPlacementId": "sk.redis.prog",
        "toPlacementId": "sk.redis.core",
        "type": "PREREQUISITE",
        "reason": "Cần hiểu cấu trúc dữ liệu trước khi sử dụng Redis."
      },
      {
        "id": "sk.redis.r2",
        "fromPlacementId": "sk.redis.core",
        "toPlacementId": "sk.redis.cache",
        "type": "PREREQUISITE",
        "reason": "Nắm lệnh Redis trước khi áp dụng vào kiến trúc bộ đệm."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.system-design",
        "reason": "Áp dụng Redis vào các giải pháp cân bằng tải và chịu tải cao."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "programming-foundations",
          "topic": "Nguyên lý lập trình",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "programming-foundations.outcome.debugging",
              "description": "Thu hẹp lỗi bằng cách tái hiện, quan sát trạng thái ở ranh giới liên quan và kiểm tra từng giả thuyết bằng bằng chứng.",
              "scopeOutcomeIds": [
                "scope.redis"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "programming-foundations",
                  "outcomeId": "programming-foundations.outcome.debugging",
                  "coreIdeaIds": [
                    "programming-foundations.debugging-evidence"
                  ],
                  "resourceIds": [
                    "resource.network.sre.troubleshooting"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "redis-data-structures",
          "topic": "Cấu trúc dữ liệu trong bộ nhớ Redis và Các mẫu thiết kế Caching",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "redis.outcome.structures",
              "description": "Chọn đúng cấu trúc dữ liệu Redis tối ưu theo từng bài toán: đếm số, xếp hạng, hàng đợi, hay lưu phiên làm việc.",
              "scopeOutcomeIds": [
                "scope.redis"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "redis-data-structures",
                  "outcomeId": "redis.outcome.structures",
                  "coreIdeaIds": [
                    "redis.in-memory-speed"
                  ],
                  "resourceIds": [
                    "resource.src.official.redis"
                  ]
                }
              ]
            },
            {
              "id": "redis.outcome.cache-aside",
              "description": "Cài đặt mẫu Cache-Aside chuẩn mực: đọc từ cache trước, nếu miss đọc database rồi ghi bù cache.",
              "scopeOutcomeIds": [
                "scope.redis"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "redis-data-structures",
                  "outcomeId": "redis.outcome.cache-aside",
                  "coreIdeaIds": [
                    "redis.sorted-set-ranking"
                  ],
                  "resourceIds": [
                    "resource.src.official.redis"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "load-balancing-caching",
          "topic": "Cân bằng tải và Chiến lược Lưu bộ đệm nhiều tầng",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "lb-cache.outcome.cdn",
              "description": "Cấu hình HTTP Caching headers (Cache-Control, ETag) để tối đa hóa tỷ lệ phục vụ từ bộ đệm của CDN.",
              "scopeOutcomeIds": [
                "scope.redis"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "load-balancing-caching",
                  "outcomeId": "lb-cache.outcome.cdn",
                  "coreIdeaIds": [
                    "sys.cdn-edge-delivery"
                  ],
                  "resourceIds": [
                    "resource.src.official.martin-fowler-microservices"
                  ]
                }
              ]
            },
            {
              "id": "lb-cache.outcome.stampede",
              "description": "Bảo vệ cơ sở dữ liệu không bị nghẽn khi một khóa cache phổ biến hết hạn bằng cơ chế khóa đệm (Locking cache miss).",
              "scopeOutcomeIds": [
                "scope.redis"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "load-balancing-caching",
                  "outcomeId": "lb-cache.outcome.stampede",
                  "coreIdeaIds": [
                    "sys.cache-invalidation-hard"
                  ],
                  "resourceIds": [
                    "resource.src.official.martin-fowler-microservices"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.rust",
    "slug": "rust",
    "title": "Rust",
    "description": "Lộ trình lập trình hệ thống an toàn bộ nhớ với Rust: Ownership, Borrowing, Lifetimes, Pattern Matching, Traits và Concurrency.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Rust"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.rust",
          "description": "Lộ trình lập trình hệ thống an toàn bộ nhớ với Rust: Ownership, Borrowing, Lifetimes, Pattern Matching, Traits và Concurrency."
        }
      ]
    },
    "groups": [
      {
        "id": "rust-ownership",
        "title": "Mô hình Quản lý bộ nhớ và Quyền sở hữu",
        "order": 0
      },
      {
        "id": "rust-traits",
        "title": "Traits, Generics và Error Handling",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.rust.prog",
        "itemId": "programming-foundations",
        "groupId": "rust-ownership",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Tư duy vùng nhớ và tài nguyên chương trình."
      },
      {
        "id": "sk.rust.core",
        "itemId": "rust-ownership-borrowing",
        "groupId": "rust-ownership",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Quy tắc Ownership, Borrow checker và Lifetimes."
      },
      {
        "id": "sk.rust.type",
        "itemId": "rust-type-system",
        "groupId": "rust-traits",
        "order": 5,
        "importance": "REQUIRED",
        "context": "Hệ thống kiểu tĩnh phong phú, Structs, Enums và Pattern Matching."
      },
      {
        "id": "sk.rust.traits",
        "itemId": "rust-traits-error-handling",
        "groupId": "rust-traits",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Hệ thống kiểu Traits, Result/Option và Enums."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.rust.r1",
        "fromPlacementId": "sk.rust.prog",
        "toPlacementId": "sk.rust.core",
        "type": "PREREQUISITE",
        "reason": "Nguyên lý lập trình là bước đệm cho mô hình sở hữu bộ nhớ."
      },
      {
        "id": "sk.rust.r2",
        "fromPlacementId": "sk.rust.core",
        "toPlacementId": "sk.rust.type",
        "type": "PREREQUISITE",
        "reason": "Làm chủ Ownership trước khi triển khai hệ thống kiểu tĩnh và structs."
      },
      {
        "id": "sk.rust.r3",
        "fromPlacementId": "sk.rust.type",
        "toPlacementId": "sk.rust.traits",
        "type": "PREREQUISITE",
        "reason": "Hiểu Enums/Structs trước khi triển khai Traits và xử lý lỗi Result/Option."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.system-design",
        "reason": "Rust ứng dụng trong hạ tầng phân tán hiệu năng cực cao."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "programming-foundations",
          "topic": "Nguyên lý lập trình",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "programming-foundations.outcome.debugging",
              "description": "Thu hẹp lỗi bằng cách tái hiện, quan sát trạng thái ở ranh giới liên quan và kiểm tra từng giả thuyết bằng bằng chứng.",
              "scopeOutcomeIds": [
                "scope.rust"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "programming-foundations",
                  "outcomeId": "programming-foundations.outcome.debugging",
                  "coreIdeaIds": [
                    "programming-foundations.debugging-evidence"
                  ],
                  "resourceIds": [
                    "resource.network.sre.troubleshooting"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "rust-ownership-borrowing",
          "topic": "Hệ thống Ownership, Borrowing và Lifetimes trong Rust",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "rust-ownership.outcome.borrowing",
              "description": "Áp dụng quy tắc mượn để tránh hoàn toàn race condition và dangling pointers ngay khi biên dịch.",
              "scopeOutcomeIds": [
                "scope.rust"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "rust-ownership-borrowing",
                  "outcomeId": "rust-ownership.outcome.borrowing",
                  "coreIdeaIds": [
                    "rust.ownership-rules"
                  ],
                  "resourceIds": [
                    "resource.src.official.rust"
                  ]
                }
              ]
            },
            {
              "id": "rust-ownership.outcome.lifetimes",
              "description": "Khai báo lifetime annotations chính xác cho các hàm nhận và trả về tham chiếu.",
              "scopeOutcomeIds": [
                "scope.rust"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "rust-ownership-borrowing",
                  "outcomeId": "rust-ownership.outcome.lifetimes",
                  "coreIdeaIds": [
                    "rust.borrowing-rules",
                    "rust.lifetimes-compile"
                  ],
                  "resourceIds": [
                    "resource.src.official.rust"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "rust-type-system",
          "topic": "Hệ thống kiểu Rust: Structs, Enums, Pattern Matching và Error Handling",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "rust-types.outcome.adts",
              "description": "Mô hình hóa trạng thái miền bài toán bằng Enum để loại trừ trạng thái bất hợp lệ ở compile-time.",
              "scopeOutcomeIds": [
                "scope.rust"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "rust-type-system",
                  "outcomeId": "rust-types.outcome.adts",
                  "coreIdeaIds": [
                    "rust.enums-data"
                  ],
                  "resourceIds": [
                    "resource.src.official.rust"
                  ]
                }
              ]
            },
            {
              "id": "rust-types.outcome.errors",
              "description": "Xử lý lỗi rẽ nhánh thông suốt với Result và toán tử ? mà không làm ngắt quãng dòng lệnh.",
              "scopeOutcomeIds": [
                "scope.rust"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "rust-type-system",
                  "outcomeId": "rust-types.outcome.errors",
                  "coreIdeaIds": [
                    "rust.no-null",
                    "rust.question-mark"
                  ],
                  "resourceIds": [
                    "resource.src.official.rust"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "rust-traits-error-handling",
          "topic": "Rust Traits, Generics & Robust Error Handling",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "rust-traits-error-handling.out.1",
              "description": "Thiết kế hệ thống kiểu trừu tượng hóa linh hoạt và zero-cost abstractions với Rust Traits.",
              "scopeOutcomeIds": [
                "scope.rust"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "rust-traits-error-handling",
                  "outcomeId": "rust-traits-error-handling.out.1",
                  "coreIdeaIds": [
                    "rust-traits-error-handling.idea.traits"
                  ],
                  "resourceIds": [
                    "resource.src.official.rust"
                  ]
                }
              ]
            },
            {
              "id": "rust-traits-error-handling.out.2",
              "description": "Xây dựng mã nguồn xử lý lỗi mạnh mẽ, tường minh không xảy ra panic ngoài ý muốn trong môi trường production.",
              "scopeOutcomeIds": [
                "scope.rust"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "rust-traits-error-handling",
                  "outcomeId": "rust-traits-error-handling.out.2",
                  "coreIdeaIds": [
                    "rust-traits-error-handling.idea.errors"
                  ],
                  "resourceIds": [
                    "resource.src.official.rust"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.software-testing",
    "slug": "software-testing",
    "title": "Kiểm thử Phần mềm",
    "description": "[CANDIDATE] Lộ trình nền tảng Kiểm thử Phần mềm: Chuẩn mực ISTQB, Kim tự tháp kiểm thử, Kỹ thuật thiết kế kiểm thử Hộp đen/Hộp trắng và Quản lý lỗi.",
    "kind": "SKILL_BASED",
    "status": "DRAFT",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Kiểm thử Phần mềm"
      ],
      "outOfScope": [
        "Candidate testing; chưa cam kết đủ coverage hoặc job-ready."
      ],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.software-testing",
          "description": "[CANDIDATE] Lộ trình nền tảng Kiểm thử Phần mềm: Chuẩn mực ISTQB, Kim tự tháp kiểm thử, Kỹ thuật thiết kế kiểm thử Hộp đen/Hộp trắng và Quản lý lỗi."
        }
      ]
    },
    "groups": [
      {
        "id": "st-principles",
        "title": "Nguyên lý Kiểm thử và Phân loại",
        "order": 0
      },
      {
        "id": "st-design",
        "title": "Thiết kế Test Case và Quản lý Rủi ro",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.st.core",
        "itemId": "software-testing",
        "groupId": "st-principles",
        "order": 0,
        "importance": "REQUIRED",
        "context": "7 nguyên lý kiểm thử, các cấp độ kiểm thử."
      },
      {
        "id": "sk.st.tdd",
        "itemId": "test-driven-development",
        "groupId": "st-principles",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Vòng lặp Red-Green-Refactor, thiết kế hướng kiểm thử và Unit test."
      },
      {
        "id": "sk.st.risk",
        "itemId": "qa-risk-testing",
        "groupId": "st-design",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Kiểm thử dựa trên rủi ro và kiểm thử thăm dò."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.st.r1",
        "fromPlacementId": "sk.st.core",
        "toPlacementId": "sk.st.tdd",
        "type": "PREREQUISITE",
        "reason": "Hiểu các cấp độ kiểm thử trước khi thực hành quy trình TDD."
      },
      {
        "id": "sk.st.r2",
        "fromPlacementId": "sk.st.tdd",
        "toPlacementId": "sk.st.risk",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Áp dụng TDD ở mức mã nguồn kết hợp phân tích rủi ro hệ thống."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.qa",
        "reason": "Xem lộ trình nghề nghiệp hoàn chỉnh của Kỹ sư QA."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "software-testing",
          "topic": "Nền tảng Kiểm thử Phần mềm",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "software-testing.outcome.1",
              "description": "Viết test phân biệt được hành vi đúng và sai",
              "scopeOutcomeIds": [
                "scope.software-testing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "software-testing",
                  "outcomeId": "software-testing.outcome.1",
                  "coreIdeaIds": [
                    "test.behavior"
                  ],
                  "resourceIds": [
                    "resource.src.learn.test-pyramid",
                    "resource.src.learn.test-e2e-cost"
                  ]
                }
              ]
            },
            {
              "id": "software-testing.outcome.2",
              "description": "Chọn ranh giới test hẹp nhất vẫn hữu ích",
              "scopeOutcomeIds": [
                "scope.software-testing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "software-testing",
                  "outcomeId": "software-testing.outcome.2",
                  "coreIdeaIds": [
                    "test.scope",
                    "test.isolation"
                  ],
                  "resourceIds": [
                    "resource.src.learn.test-pyramid",
                    "resource.src.learn.test-e2e-cost"
                  ]
                }
              ]
            },
            {
              "id": "software-testing.outcome.3",
              "description": "Dùng double mà không che hành vi đang kiểm tra",
              "scopeOutcomeIds": [
                "scope.software-testing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "software-testing",
                  "outcomeId": "software-testing.outcome.3",
                  "coreIdeaIds": [
                    "test.doubles"
                  ],
                  "resourceIds": [
                    "resource.src.learn.test-pyramid",
                    "resource.src.learn.test-e2e-cost"
                  ]
                }
              ]
            },
            {
              "id": "software-testing.outcome.4",
              "description": "Giải thích test đạt không chứng minh được điều gì",
              "scopeOutcomeIds": [
                "scope.software-testing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "software-testing",
                  "outcomeId": "software-testing.outcome.4",
                  "coreIdeaIds": [
                    "test.limits"
                  ],
                  "resourceIds": [
                    "resource.src.learn.test-pyramid",
                    "resource.src.learn.test-e2e-cost"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "test-driven-development",
          "topic": "Phát triển hướng kiểm thử (TDD) và Các kỹ thuật Test Doubles",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "tdd.outcome.cycle",
              "description": "Thực hành viết unit test trước khi viết mã nguồn để định hình thiết kế API trong sáng và dễ dùng.",
              "scopeOutcomeIds": [
                "scope.software-testing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "test-driven-development",
                  "outcomeId": "tdd.outcome.cycle",
                  "coreIdeaIds": [
                    "test.tdd-design-tool"
                  ],
                  "resourceIds": [
                    "resource.src.official.istqb"
                  ]
                }
              ]
            },
            {
              "id": "tdd.outcome.test-doubles",
              "description": "Sử dụng Stub và Fake để cô lập các phụ thuộc chậm chạp (như database hoặc dịch vụ bên thứ ba) trong unit test.",
              "scopeOutcomeIds": [
                "scope.software-testing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "test-driven-development",
                  "outcomeId": "tdd.outcome.test-doubles",
                  "coreIdeaIds": [
                    "test.mocks-vs-stubs"
                  ],
                  "resourceIds": [
                    "resource.src.official.istqb"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "qa-risk-testing",
          "topic": "Kiểm thử theo rủi ro và thăm dò",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "qa-risk-testing.outcome.1",
              "description": "Xem lại thứ tự ưu tiên khi thay đổi hoặc bối cảnh vận hành thay đổi.",
              "scopeOutcomeIds": [
                "scope.software-testing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "qa-risk-testing",
                  "outcomeId": "qa-risk-testing.outcome.1",
                  "coreIdeaIds": [
                    "qa-risk-testing.risk"
                  ],
                  "resourceIds": [
                    "resource.src.testing-syllabus-v4-0-1"
                  ]
                }
              ]
            },
            {
              "id": "qa-risk-testing.outcome.2",
              "description": "Tách riêng điều quan sát được và điều đang giả định trong ghi chú.",
              "scopeOutcomeIds": [
                "scope.software-testing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "qa-risk-testing",
                  "outcomeId": "qa-risk-testing.outcome.2",
                  "coreIdeaIds": [
                    "qa-risk-testing.explore"
                  ],
                  "resourceIds": [
                    "resource.src.testing-syllabus-v4-0-1"
                  ]
                }
              ]
            },
            {
              "id": "qa-risk-testing.outcome.3",
              "description": "Nêu rõ điều chưa chắc chắn nếu nguyên nhân gốc chưa được xác định.",
              "scopeOutcomeIds": [
                "scope.software-testing"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "qa-risk-testing",
                  "outcomeId": "qa-risk-testing.outcome.3",
                  "coreIdeaIds": [
                    "qa-risk-testing.report"
                  ],
                  "resourceIds": [
                    "resource.src.testing-syllabus-v4-0-1"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.spring-boot",
    "slug": "spring-boot",
    "kind": "SKILL_BASED",
    "title": "Spring Boot",
    "description": "Lộ trình học Spring Boot được ghép từ các Item NexEdu có thể tái sử dụng. Người học có thể chọn thứ tự khác; thứ tự hiển thị chỉ mang tính định hướng, không chứng minh điều kiện tiên quyết.",
    "status": "SUPPORTED",
    "scope": {
      "audience": "Người tự học Spring Boot",
      "inScope": [
        "Spring Boot"
      ],
      "outOfScope": [
        "Không chứng minh mastery hoặc job readiness"
      ],
      "entryAssumptions": [],
      "outcomes": [
        {
          "id": "scope.java-di-config",
          "description": "java di config"
        },
        {
          "id": "scope.mvc-validation",
          "description": "mvc validation"
        },
        {
          "id": "scope.persistence-transactions",
          "description": "persistence transactions"
        },
        {
          "id": "scope.security-auth",
          "description": "security auth"
        },
        {
          "id": "scope.tests",
          "description": "tests"
        },
        {
          "id": "scope.observability",
          "description": "observability"
        },
        {
          "id": "scope.package-deploy",
          "description": "package deploy"
        }
      ]
    },
    "groups": [
      {
        "id": "foundation",
        "title": "Nền tảng DI/IoC & Spring Web MVC",
        "order": 0
      },
      {
        "id": "data-security",
        "title": "Dữ liệu JPA/Transactions & Bảo mật JWT",
        "order": 1
      },
      {
        "id": "testing-ops",
        "title": "Kiểm thử Tích hợp, Actuator & Vận hành",
        "order": 2
      }
    ],
    "choiceSets": [],
    "branches": [],
    "placements": [
      {
        "id": "spring-boot-foundations",
        "itemId": "spring-boot-foundations",
        "groupId": "foundation",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Nền tảng Spring Boot: dùng trong phạm vi Spring Boot."
      },
      {
        "id": "spring-boot-web",
        "itemId": "spring-boot-web",
        "groupId": "foundation",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Spring Boot MVC, validation và lỗi HTTP: dùng trong phạm vi Spring Boot."
      },
      {
        "id": "spring-boot-persistence",
        "itemId": "spring-boot-persistence",
        "groupId": "data-security",
        "order": 2,
        "importance": "REQUIRED",
        "context": "Persistence và transaction với Spring Data JPA: dùng trong phạm vi Spring Boot."
      },
      {
        "id": "spring-boot-security",
        "itemId": "spring-boot-security",
        "groupId": "data-security",
        "order": 3,
        "importance": "REQUIRED",
        "context": "Spring Security và authorization theo resource: dùng trong phạm vi Spring Boot."
      },
      {
        "id": "spring-boot-testing",
        "itemId": "spring-boot-testing",
        "groupId": "testing-ops",
        "order": 4,
        "importance": "REQUIRED",
        "context": "Unit và integration test cho Spring Boot: dùng trong phạm vi Spring Boot."
      },
      {
        "id": "spring-boot-operations",
        "itemId": "spring-boot-operations",
        "groupId": "testing-ops",
        "order": 5,
        "importance": "REQUIRED",
        "context": "Health, Actuator và đóng gói Spring Boot: dùng trong phạm vi Spring Boot."
      }
    ],
    "relations": [
      {
        "id": "prerequisite.spring-boot-foundations.spring-boot-web",
        "fromPlacementId": "spring-boot-foundations",
        "toPlacementId": "spring-boot-web",
        "type": "PREREQUISITE",
        "reason": "Application context và configuration là nền cho MVC."
      },
      {
        "id": "prerequisite.spring-boot-foundations.spring-boot-persistence",
        "fromPlacementId": "spring-boot-foundations",
        "toPlacementId": "spring-boot-persistence",
        "type": "PREREQUISITE",
        "reason": "Repository và service cần collaborator do context quản lý."
      },
      {
        "id": "prerequisite.spring-boot-web.spring-boot-security",
        "fromPlacementId": "spring-boot-web",
        "toPlacementId": "spring-boot-security",
        "type": "PREREQUISITE",
        "reason": "Authorization được áp dụng trên request/use case cụ thể."
      },
      {
        "id": "prerequisite.spring-boot-persistence.spring-boot-testing",
        "fromPlacementId": "spring-boot-persistence",
        "toPlacementId": "spring-boot-testing",
        "type": "PREREQUISITE",
        "reason": "Persistence tests cần invariant và transaction boundary rõ."
      },
      {
        "id": "recommended.spring-boot-testing.spring-boot-operations",
        "fromPlacementId": "spring-boot-testing",
        "toPlacementId": "spring-boot-operations",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Xác minh service trước khi package và quan sát deployment."
      }
    ],
    "links": [],
    "coverageManifest": {
      "requirements": [
        {
          "id": "java-di-config",
          "topic": "java di config",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "spring-boot-foundations.outcome.di-config",
              "description": "Tổ chức bean theo trách nhiệm, tiêm phụ thuộc bắt buộc qua constructor và đưa giá trị thay đổi theo môi trường ra cấu hình ngoài ứng dụng.",
              "scopeOutcomeIds": [
                "scope.java-di-config"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "spring-boot-foundations",
                  "outcomeId": "spring-boot-foundations.outcome.di-config",
                  "coreIdeaIds": [
                    "sb.di",
                    "sb.config"
                  ],
                  "resourceIds": [
                    "resource.spring.boot.4_1_reference"
                  ]
                }
              ]
            },
            {
              "id": "spring-boot-foundations.outcome.profiles",
              "description": "Dùng profile để chọn bộ cấu hình có chủ đích, hiểu precedence và xác thực cấu hình bắt buộc lúc khởi động.",
              "scopeOutcomeIds": [
                "scope.java-di-config"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "spring-boot-foundations",
                  "outcomeId": "spring-boot-foundations.outcome.profiles",
                  "coreIdeaIds": [
                    "sb.profiles"
                  ],
                  "resourceIds": [
                    "resource.spring.boot.4_1_reference"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "mvc-validation",
          "topic": "mvc validation",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "spring-boot-web.outcome.mvc",
              "description": "Diễn giải đường request từ mapping/binding qua controller đến response serialization và phân biệt lỗi framework với lỗi nghiệp vụ.",
              "scopeOutcomeIds": [
                "scope.mvc-validation"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "spring-boot-web",
                  "outcomeId": "spring-boot-web.outcome.mvc",
                  "coreIdeaIds": [
                    "sbw.mvc-flow"
                  ],
                  "resourceIds": [
                    "resource.spring.boot.4_1.mvc"
                  ]
                }
              ]
            },
            {
              "id": "spring-boot-web.outcome.validation-errors",
              "description": "Validate shape/domain input trước side effect và map lỗi sang response ổn định không chứa stack trace hoặc secret.",
              "scopeOutcomeIds": [
                "scope.mvc-validation"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "spring-boot-web",
                  "outcomeId": "spring-boot-web.outcome.validation-errors",
                  "coreIdeaIds": [
                    "sbw.validation"
                  ],
                  "resourceIds": [
                    "resource.spring.framework.bean-validation",
                    "resource.spring.boot.4_1.mvc",
                    "resource.owasp.rest_security"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "persistence-transactions",
          "topic": "persistence transactions",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "spring-boot-persistence.outcome.repository",
              "description": "Đặt repository phía sau application/service boundary và biết transaction metadata mặc định của Spring Data JPA repository method.",
              "scopeOutcomeIds": [
                "scope.persistence-transactions"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "spring-boot-persistence",
                  "outcomeId": "spring-boot-persistence.outcome.repository",
                  "coreIdeaIds": [
                    "sbp.repository"
                  ],
                  "resourceIds": [
                    "resource.spring.data.jpa.transactions.4_1_1"
                  ]
                }
              ]
            },
            {
              "id": "spring-boot-persistence.outcome.transaction",
              "description": "Đặt transaction ngắn quanh các thao tác dữ liệu phải cùng thành công/thất bại; giải thích isolation/rollback và không kéo I/O ngoài vào transaction.",
              "scopeOutcomeIds": [
                "scope.persistence-transactions"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "spring-boot-persistence",
                  "outcomeId": "spring-boot-persistence.outcome.transaction",
                  "coreIdeaIds": [
                    "sbp.transaction"
                  ],
                  "resourceIds": [
                    "resource.spring.data.jpa.transactions.4_1_1",
                    "resource.postgresql.18.isolation"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "security-auth",
          "topic": "security auth",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "spring-boot-security.outcome.authentication",
              "description": "Dùng security filter chain để thiết lập danh tính và rule request; không nhầm danh tính hợp lệ với quyền trên từng bản ghi.",
              "scopeOutcomeIds": [
                "scope.security-auth"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "spring-boot-security",
                  "outcomeId": "spring-boot-security.outcome.authentication",
                  "coreIdeaIds": [
                    "sbs.filter-chain"
                  ],
                  "resourceIds": [
                    "resource.spring.boot.4_1.security"
                  ]
                }
              ]
            },
            {
              "id": "spring-boot-security.outcome.resource-authorization",
              "description": "Kiểm tra actor/resource ownership hoặc tenant tại service boundary trên mọi đường gọi, kể cả nội bộ.",
              "scopeOutcomeIds": [
                "scope.security-auth"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "spring-boot-security",
                  "outcomeId": "spring-boot-security.outcome.resource-authorization",
                  "coreIdeaIds": [
                    "sbs.ownership"
                  ],
                  "resourceIds": [
                    "resource.spring.boot.4_1.security",
                    "resource.owasp.rest_security"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "tests",
          "topic": "tests",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "spring-boot-testing.outcome.unit-context",
              "description": "Tách unit test policy khỏi test dựng Spring context và chọn test slice khi slice đó vẫn bao phủ wiring cần xác nhận.",
              "scopeOutcomeIds": [
                "scope.tests"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "spring-boot-testing",
                  "outcomeId": "spring-boot-testing.outcome.unit-context",
                  "coreIdeaIds": [
                    "sbt.unit-context"
                  ],
                  "resourceIds": [
                    "resource.spring.boot.4_1.testing",
                    "resource.java.junit.6_1_3"
                  ]
                }
              ]
            },
            {
              "id": "spring-boot-testing.outcome.persistence",
              "description": "Kiểm tra serialization và persistence trên database/dialect phù hợp với claim; không xem test embedded database là PostgreSQL compatibility proof.",
              "scopeOutcomeIds": [
                "scope.tests"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "spring-boot-testing",
                  "outcomeId": "spring-boot-testing.outcome.persistence",
                  "coreIdeaIds": [
                    "sbt.persistence"
                  ],
                  "resourceIds": [
                    "resource.spring.boot.4_1.testing",
                    "resource.spring.data.jpa.transactions.4_1_1",
                    "resource.postgresql.18.isolation"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "observability",
          "topic": "observability",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "spring-boot-operations.outcome.actuator",
              "description": "Chọn endpoint/health signal cần expose và giới hạn truy cập; phân biệt readiness với liveness theo hành vi phục hồi mong muốn.",
              "scopeOutcomeIds": [
                "scope.observability"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "spring-boot-operations",
                  "outcomeId": "spring-boot-operations.outcome.actuator",
                  "coreIdeaIds": [
                    "sbo.actuator"
                  ],
                  "resourceIds": [
                    "resource.spring.boot.4_1.actuator"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "package-deploy",
          "topic": "package deploy",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "spring-boot-operations.outcome.package-config",
              "description": "Đóng gói ứng dụng thành executable archive và cấp cấu hình riêng của môi trường ngoài artifact, không nhúng secret.",
              "scopeOutcomeIds": [
                "scope.package-deploy"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "spring-boot-operations",
                  "outcomeId": "spring-boot-operations.outcome.package-config",
                  "coreIdeaIds": [
                    "sbo.package"
                  ],
                  "resourceIds": [
                    "resource.spring.boot.4_1.packaging",
                    "resource.spring.boot.4_1_reference",
                    "resource.backend.github-actions.secrets"
                  ]
                }
              ]
            }
          ]
        }
      ],
      "benchmarks": [
                      {
                        "category": "ROADMAP_SH",
                        "title": "Spring Boot Developer Roadmap",
                        "publisher": "roadmap.sh",
                        "url": "https://roadmap.sh/spring-boot",
                        "version": "Live public roadmap landing content observed 2026-11-24",
                        "accessedAt": "2026-11-24",
                        "useBasis": "Breadth benchmark only; treat topics as candidates, not normative curriculum or proof of coverage."
                      },
                      {
                        "category": "OFFICIAL",
                        "title": "Spring Boot Reference 4.2.0",
                        "publisher": "Spring",
                        "url": "https://docs.spring.io/spring-boot/reference/",
                        "version": "Spring Boot 4.2.0 stable; observed 2026-11-24",
                        "accessedAt": "2026-11-24",
                        "useBasis": "Current official framework reference; prior versioned 4.1.1 source records remain for their existing lesson mappings."
                      }
                    ]
    }
  },
  {
    "id": "roadmap.sql",
    "slug": "sql",
    "kind": "SKILL_BASED",
    "title": "SQL",
    "description": "Lộ trình học SQL được ghép từ các Item NexEdu có thể tái sử dụng. Người học có thể chọn thứ tự khác; thứ tự hiển thị chỉ mang tính định hướng, không chứng minh điều kiện tiên quyết.",
    "status": "SUPPORTED",
    "scope": {
      "audience": "Người mới bắt đầu hoặc lập trình viên ứng dụng tự học SQL quan hệ",
      "inScope": [
        "Mô hình quan hệ và thiết kế bảng (qua Item Nền tảng Mô hình hóa Dữ liệu trong lộ trình)",
        "Truy vấn SQL cốt lõi: lọc với NULL/ba giá trị logic, JOIN giữ đúng grain, GROUP BY và HAVING",
        "Truy vấn nhiều bước: Subquery, CTE và Window function",
        "Tiến hóa schema và toàn vẹn dữ liệu: DDL, constraint, migration expand/contract, transaction và isolation",
        "Đọc query plan (EXPLAIN) và bảo vệ truy vấn bằng parameter binding (ví dụ riêng của PostgreSQL được gắn nhãn [PostgreSQL])"
      ],
      "outOfScope": [
        "Không chứng minh mastery hoặc job readiness",
        "Quản trị database, backup/restore, MVCC/VACUUM chuyên sâu và kiến trúc phân tán (xem thêm lộ trình PostgreSQL cho phần đặc thù engine)"
      ],
      "entryAssumptions": [
        "Không yêu cầu kinh nghiệm SQL trước; Item đầu tiên dạy mô hình hóa dữ liệu quan hệ làm nền cho truy vấn.",
        "Khái niệm dùng chung SQL chuẩn được ưu tiên; ví dụ phụ thuộc dialect được gắn nhãn [PostgreSQL]."
      ],
      "outcomes": [
        {
          "id": "scope.relational-model",
          "description": "Mô hình hóa entity, khóa, cardinality và chuẩn hóa bảng quan hệ"
        },
        {
          "id": "scope.select-filter-null",
          "description": "Lọc dữ liệu với WHERE, NULL và logic ba giá trị (IS NULL)"
        },
        {
          "id": "scope.joins",
          "description": "Chọn khóa JOIN và kiểm soát grain đầu vào/đầu ra"
        },
        {
          "id": "scope.aggregation",
          "description": "Tổng hợp theo nhóm với GROUP BY, WHERE và HAVING"
        },
        {
          "id": "scope.subqueries-ctes",
          "description": "Tách bước truy vấn bằng Subquery và CTE giữ đúng grain"
        },
        {
          "id": "scope.window-functions",
          "description": "Tính toán trên cửa sổ (PARTITION/ORDER/frame) giữ nguyên từng hàng"
        },
        {
          "id": "scope.dml-ddl-constraints",
          "description": "Phân biệt DML/DDL và đặt constraint bảo vệ toàn vẹn dữ liệu"
        },
        {
          "id": "scope.transactions-isolation",
          "description": "Dùng transaction (COMMIT/ROLLBACK) và hiểu giới hạn isolation"
        },
        {
          "id": "scope.indexes-plans",
          "description": "Đọc query plan (EXPLAIN) và cân nhắc chi phí đọc/ghi của index"
        },
        {
          "id": "scope.parameterization",
          "description": "Chống SQL injection bằng parameter binding và allow-list identifier"
        },
        {
          "id": "scope.migrations",
          "description": "Triển khai schema migration theo thứ tự (expand, backfill, contract)"
        }
      ]
    },
    "groups": [
      {
        "id": "foundation",
        "title": "Mô hình Quan hệ, DDL, Views & Schema Evolution",
        "order": 0
      },
      {
        "id": "querying-safety",
        "title": "Truy vấn Nâng cao & An toàn SQL",
        "order": 1
      },
      {
        "id": "transactions-perf",
        "title": "Giao dịch ACID & Indexing/Query Plans",
        "order": 2
      }
    ],
    "choiceSets": [],
    "branches": [],
    "placements": [
      {
        "id": "data-modeling-fundamentals",
        "itemId": "data-modeling-fundamentals",
        "groupId": "foundation",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Nền tảng Mô hình hóa Dữ liệu: dùng trong phạm vi SQL."
      },
      {
        "id": "sql",
        "itemId": "sql",
        "groupId": "foundation",
        "order": 1,
        "importance": "REQUIRED",
        "context": "SQL: dùng trong phạm vi SQL."
      },
      {
        "id": "sql-advanced-queries",
        "itemId": "sql-advanced-queries",
        "groupId": "querying-safety",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Subquery, CTE và window function: dùng trong phạm vi SQL."
      },
      {
        "id": "sql-schema-evolution",
        "itemId": "sql-schema-evolution",
        "groupId": "foundation",
        "order": 2,
        "importance": "REQUIRED",
        "context": "DDL và migration an toàn: dùng trong phạm vi SQL."
      },
      {
        "id": "sql-transactions",
        "itemId": "sql-transactions",
        "groupId": "transactions-perf",
        "order": 20,
        "importance": "REQUIRED",
        "context": "Transaction, isolation và ràng buộc dữ liệu: dùng trong phạm vi SQL."
      },
      {
        "id": "sql-query-plans",
        "itemId": "sql-query-plans",
        "groupId": "transactions-perf",
        "order": 21,
        "importance": "REQUIRED",
        "context": "Index và đọc query plan: dùng trong phạm vi SQL."
      },
      {
        "id": "sql-safe-queries",
        "itemId": "sql-safe-queries",
        "groupId": "querying-safety",
        "order": 11,
        "importance": "REQUIRED",
        "context": "Parameter binding và SQL injection: dùng trong phạm vi SQL."
      }
    ],
    "relations": [
      {
        "id": "prerequisite.data-modeling-fundamentals.sql",
        "fromPlacementId": "data-modeling-fundamentals",
        "toPlacementId": "sql",
        "type": "PREREQUISITE",
        "reason": "Identity và cardinality giúp giải thích grain của query."
      },
      {
        "id": "prerequisite.sql.sql-advanced-queries",
        "fromPlacementId": "sql",
        "toPlacementId": "sql-advanced-queries",
        "type": "PREREQUISITE",
        "reason": "Join và aggregation là nền để đọc CTE/window đúng grain."
      },
      {
        "id": "prerequisite.sql.sql-transactions",
        "fromPlacementId": "sql",
        "toPlacementId": "sql-transactions",
        "type": "PREREQUISITE",
        "reason": "Transaction bảo vệ một đơn vị thay đổi dữ liệu."
      },
      {
        "id": "prerequisite.sql.sql-query-plans",
        "fromPlacementId": "sql",
        "toPlacementId": "sql-query-plans",
        "type": "PREREQUISITE",
        "reason": "Đọc query trước khi đánh giá access path của nó."
      },
      {
        "id": "prerequisite.sql.sql-schema-evolution",
        "fromPlacementId": "sql",
        "toPlacementId": "sql-schema-evolution",
        "type": "PREREQUISITE",
        "reason": "Nắm SELECT và cấu trúc bảng trước khi thay đổi schema hoặc backfill dữ liệu."
      },
      {
        "id": "prerequisite.sql.sql-safe-queries",
        "fromPlacementId": "sql",
        "toPlacementId": "sql-safe-queries",
        "type": "PREREQUISITE",
        "reason": "Hiểu query và giá trị đầu vào trước khi tách SQL code khỏi dữ liệu."
      }
    ],
    "links": [
      {
        "id": "link.sql.postgresql",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.postgresql",
        "reason": "Mở rộng sang tính năng đặc thù PostgreSQL (JSONB, GIN/GiST, MVCC và tối ưu EXPLAIN ANALYZE)."
      }
    ],
    "coverageManifest": {
      "requirements": [
        {
          "id": "relational-model",
          "topic": "relational model",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "data-modeling-fundamentals.outcome.1",
              "description": "Suy ra entity và quan hệ từ quy tắc nghiệp vụ",
              "scopeOutcomeIds": [
                "scope.relational-model"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "data-modeling-fundamentals",
                  "outcomeId": "data-modeling-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "dm.entities"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.constraints",
                    "resource.database.microsoft.normalization"
                  ]
                }
              ]
            },
            {
              "id": "data-modeling-fundamentals.outcome.2",
              "description": "Chọn khóa và cardinality có chủ đích",
              "scopeOutcomeIds": [
                "scope.relational-model"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "data-modeling-fundamentals",
                  "outcomeId": "data-modeling-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "dm.relationships",
                    "dm.constraints"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.constraints"
                  ]
                }
              ]
            },
            {
              "id": "data-modeling-fundamentals.outcome.3",
              "description": "Nhận diện các anomaly thường gặp khi cập nhật",
              "scopeOutcomeIds": [
                "scope.relational-model"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "data-modeling-fundamentals",
                  "outcomeId": "data-modeling-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "dm.normalization"
                  ],
                  "resourceIds": [
                    "resource.database.microsoft.normalization"
                  ]
                }
              ]
            },
            {
              "id": "data-modeling-fundamentals.outcome.4",
              "description": "Giải thích khi nào có thể cân nhắc denormalization",
              "scopeOutcomeIds": [
                "scope.relational-model"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "data-modeling-fundamentals",
                  "outcomeId": "data-modeling-fundamentals.outcome.4",
                  "coreIdeaIds": [
                    "dm.tradeoffs"
                  ],
                  "resourceIds": [
                    "resource.database.microsoft.normalization",
                    "resource.database.azure.data-modeling"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "select-filter-null",
          "topic": "select filter null",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "sql.outcome.select-null",
              "description": "Dự đoán hàng được chọn với WHERE, NULL và ba giá trị logic; dùng IS NULL thay vì so sánh NULL bằng dấu bằng.",
              "scopeOutcomeIds": [
                "scope.select-filter-null"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.select-null",
                  "coreIdeaIds": [
                    "sql.select-null"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.tutorial.select",
                    "resource.postgresql.18.tutorial"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "joins",
          "topic": "joins",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "sql.outcome.joins-grain",
              "description": "Chọn khóa join và nêu grain đầu vào/đầu ra để phát hiện hàng bị nhân hoặc bị loại ngoài ý muốn.",
              "scopeOutcomeIds": [
                "scope.joins"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.joins-grain",
                  "coreIdeaIds": [
                    "sql.joins-grain"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.joins"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "aggregation",
          "topic": "aggregation",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "sql.outcome.aggregation",
              "description": "Nhóm và tổng hợp theo grain được nói rõ; phân biệt điều kiện lọc hàng trước nhóm với điều kiện lọc nhóm sau aggregation.",
              "scopeOutcomeIds": [
                "scope.aggregation"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "sql",
                  "outcomeId": "sql.outcome.aggregation",
                  "coreIdeaIds": [
                    "sql.aggregation"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.tutorial.aggregation",
                    "resource.postgresql.18.tutorial"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "subqueries-ctes",
          "topic": "subqueries ctes",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "sql-advanced-queries.outcome.subquery-cte",
              "description": "Dùng subquery hoặc CTE để đặt tên bước tính; kiểm tra khóa/grain trung gian và không giả định CTE luôn nhanh hơn.",
              "scopeOutcomeIds": [
                "scope.subqueries-ctes"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "sql-advanced-queries",
                  "outcomeId": "sql-advanced-queries.outcome.subquery-cte",
                  "coreIdeaIds": [
                    "saq.intermediate-grain"
                  ],
                  "resourceIds": [
                    "resource.sql.postgresql18.with",
                    "resource.postgresql.18.tutorial.select"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "window-functions",
          "topic": "window functions",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "sql-advanced-queries.outcome.window",
              "description": "Viết window function nêu rõ partition, order và frame, đồng thời giữ lại mỗi hàng đầu vào.",
              "scopeOutcomeIds": [
                "scope.window-functions"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "sql-advanced-queries",
                  "outcomeId": "sql-advanced-queries.outcome.window",
                  "coreIdeaIds": [
                    "saq.window"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.tutorial.windows",
                    "resource.postgresql.18.tutorial.aggregation"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "dml-ddl-constraints",
          "topic": "dml ddl constraints",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "sql-schema-evolution.outcome.ddl-dml",
              "description": "Phân biệt thao tác thay dữ liệu bằng DML với thay cấu trúc bằng DDL, đặt constraint và xem xét lock/compatibility.",
              "scopeOutcomeIds": [
                "scope.dml-ddl-constraints"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "sql-schema-evolution",
                  "outcomeId": "sql-schema-evolution.outcome.ddl-dml",
                  "coreIdeaIds": [
                    "sse.ddl-dml"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.constraints",
                    "resource.sql.gitlab.expand-contract"
                  ]
                }
              ]
            },
            {
              "id": "sql-transactions.outcome.constraints",
              "description": "Đặt key/constraint để database từ chối state vi phạm integrity dù writer nào gửi SQL.",
              "scopeOutcomeIds": [
                "scope.dml-ddl-constraints"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "sql-transactions",
                  "outcomeId": "sql-transactions.outcome.constraints",
                  "coreIdeaIds": [
                    "stx.constraints"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.constraints"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "transactions-isolation",
          "topic": "transactions isolation",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "sql-transactions.outcome.transaction",
              "description": "Nhóm các thay đổi cần thành công cùng nhau, xử lý lỗi bằng rollback và giải thích giới hạn isolation cho concurrent transaction.",
              "scopeOutcomeIds": [
                "scope.transactions-isolation"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "sql-transactions",
                  "outcomeId": "sql-transactions.outcome.transaction",
                  "coreIdeaIds": [
                    "stx.atomicity"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.isolation"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "indexes-plans",
          "topic": "indexes plans",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "sql-query-plans.outcome.index-tradeoff",
              "description": "Giải thích index có chi phí ghi/lưu trữ và chỉ giúp các truy vấn phù hợp với cấu trúc/index predicate.",
              "scopeOutcomeIds": [
                "scope.indexes-plans"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "sql-query-plans",
                  "outcomeId": "sql-query-plans.outcome.index-tradeoff",
                  "coreIdeaIds": [
                    "sqp.index"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.indexes"
                  ]
                }
              ]
            },
            {
              "id": "sql-query-plans.outcome.explain",
              "description": "Đọc plan node và phân biệt estimate với actual; đo trên dữ liệu/workload đại diện trước khi nhận định tối ưu.",
              "scopeOutcomeIds": [
                "scope.indexes-plans"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "sql-query-plans",
                  "outcomeId": "sql-query-plans.outcome.explain",
                  "coreIdeaIds": [
                    "sqp.explain"
                  ],
                  "resourceIds": [
                    "resource.postgresql.18.explain"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "parameterization",
          "topic": "parameterization",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "sql-safe-queries.outcome.parameterization",
              "description": "Binding user value qua parameter của driver; không nối chuỗi đầu vào và allow-list identifier/order expression động.",
              "scopeOutcomeIds": [
                "scope.parameterization"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "sql-safe-queries",
                  "outcomeId": "sql-safe-queries.outcome.parameterization",
                  "coreIdeaIds": [
                    "ssq.bind-values"
                  ],
                  "resourceIds": [
                    "resource.sql.owasp.injection-prevention"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "migrations",
          "topic": "migrations",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "sql-schema-evolution.outcome.migrations",
              "description": "Chạy migration theo version/history có thứ tự và chia thay đổi phá tương thích thành các bước expand, backfill/chuyển code rồi contract.",
              "scopeOutcomeIds": [
                "scope.migrations"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "sql-schema-evolution",
                  "outcomeId": "sql-schema-evolution.outcome.migrations",
                  "coreIdeaIds": [
                    "sse.migrations"
                  ],
                  "resourceIds": [
                    "resource.sql.flyway.migrations",
                    "resource.sql.gitlab.expand-contract"
                  ]
                }
              ]
            }
          ]
        }
      ],
      "benchmarks": [
        {
          "category": "ROADMAP_SH",
          "title": "SQL Roadmap",
          "publisher": "roadmap.sh",
          "url": "https://roadmap.sh/sql",
          "version": "live roadmap data; metadata updated 2026-09-03; observed 2026-10-10",
          "accessedAt": "2026-10-10",
          "useBasis": "Depth benchmark; combine with PostgreSQL 18 docs for the selected hands-on dialect."
        },
        {
          "category": "OFFICIAL",
          "title": "PostgreSQL 19 Documentation",
          "publisher": "PostgreSQL Global Development Group",
          "url": "https://www.postgresql.org/docs/19/",
          "version": "PostgreSQL 19.1 documentation; current version observed 2026-11-24",
          "accessedAt": "2026-11-24",
          "useBasis": "Current official SQL-dialect benchmark; PostgreSQL 18 remains supported and existing source mappings stay unchanged."
        }
      ]
    }
  },
  {
    "id": "roadmap.system-design",
    "slug": "system-design",
    "title": "Thiết kế Hệ thống (System Design)",
    "description": "Lộ trình Thiết kế Hệ thống quy mô lớn: Định lý CAP, Mở rộng ngang (Horizontal Scaling), Cân bằng tải (Load Balancing), Caching và Sharding.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Thiết kế Hệ thống (System Design)"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.system-design",
          "description": "Lộ trình Thiết kế Hệ thống quy mô lớn: Định lý CAP, Mở rộng ngang (Horizontal Scaling), Cân bằng tải (Load Balancing), Caching và Sharding."
        }
      ]
    },
    "groups": [
      {
        "id": "sd-principles",
        "title": "Nguyên lý Hệ thống và Định lý CAP",
        "order": 0
      },
      {
        "id": "sd-traffic",
        "title": "Cân bằng tải và Kiến trúc Caching",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.sd.core",
        "itemId": "system-design-principles",
        "groupId": "sd-principles",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Định lý CAP, PACELC, tính nhất quán nhất thời."
      },
      {
        "id": "sk.sd.traffic",
        "itemId": "load-balancing-caching",
        "groupId": "sd-traffic",
        "order": 10,
        "importance": "REQUIRED",
        "context": "L4/L7 Load balancers, CDN caching, Cache invalidation."
      },
      {
        "id": "sk.sd.resil",
        "itemId": "backend-distributed-failures",
        "groupId": "sd-traffic",
        "order": 11,
        "importance": "REQUIRED",
        "context": "Circuit breaker, Exponential backoff và Retry jitter."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.sd.r1",
        "fromPlacementId": "sk.sd.core",
        "toPlacementId": "sk.sd.traffic",
        "type": "PREREQUISITE",
        "reason": "Nắm vững định lý CAP trước khi chọn giải pháp cân bằng tải và cache."
      },
      {
        "id": "sk.sd.r2",
        "fromPlacementId": "sk.sd.traffic",
        "toPlacementId": "sk.sd.resil",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Thiết kế lưu lượng trước khi xây dựng cơ chế chống sập đổ dây chuyền."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.microservices",
        "reason": "Phân chia dịch vụ chi tiết theo kiến trúc Microservices."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "system-design-principles",
          "topic": "Nguyên lý Thiết kế Hệ thống Phân tán: Khả năng Mở rộng, Sẵn sàng và Định lý CAP",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "sys-design.outcome.cap",
              "description": "Đưa ra quyết định đánh đổi chuẩn xác giữa tính nhất quán chặt chẽ (CP) và tính sẵn sàng cao (AP) cho từng tính năng cụ thể.",
              "scopeOutcomeIds": [
                "scope.system-design"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "system-design-principles",
                  "outcomeId": "sys-design.outcome.cap",
                  "coreIdeaIds": [
                    "sys.cap-tradeoff"
                  ],
                  "resourceIds": [
                    "resource.src.official.martin-fowler-microservices"
                  ]
                }
              ]
            },
            {
              "id": "sys-design.outcome.scale-out",
              "description": "Thiết kế các dịch vụ backend không trạng thái (stateless) để có thể co giãn tự động (auto-scaling) theo lưu lượng truy cập.",
              "scopeOutcomeIds": [
                "scope.system-design"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "system-design-principles",
                  "outcomeId": "sys-design.outcome.scale-out",
                  "coreIdeaIds": [
                    "sys.stateless-scalability"
                  ],
                  "resourceIds": [
                    "resource.src.official.martin-fowler-microservices"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "load-balancing-caching",
          "topic": "Cân bằng tải và Chiến lược Lưu bộ đệm nhiều tầng",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "lb-cache.outcome.cdn",
              "description": "Cấu hình HTTP Caching headers (Cache-Control, ETag) để tối đa hóa tỷ lệ phục vụ từ bộ đệm của CDN.",
              "scopeOutcomeIds": [
                "scope.system-design"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "load-balancing-caching",
                  "outcomeId": "lb-cache.outcome.cdn",
                  "coreIdeaIds": [
                    "sys.cdn-edge-delivery"
                  ],
                  "resourceIds": [
                    "resource.src.official.martin-fowler-microservices"
                  ]
                }
              ]
            },
            {
              "id": "lb-cache.outcome.stampede",
              "description": "Bảo vệ cơ sở dữ liệu không bị nghẽn khi một khóa cache phổ biến hết hạn bằng cơ chế khóa đệm (Locking cache miss).",
              "scopeOutcomeIds": [
                "scope.system-design"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "load-balancing-caching",
                  "outcomeId": "lb-cache.outcome.stampede",
                  "coreIdeaIds": [
                    "sys.cache-invalidation-hard"
                  ],
                  "resourceIds": [
                    "resource.src.official.martin-fowler-microservices"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "backend-distributed-failures",
          "topic": "Timeout và lỗi phân tán",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "backend-distributed-failures.outcome.timeout",
              "description": "Đặt timeout/deadline cho request và phân bổ thời gian còn lại cho dependency thay vì để một hop chờ vô hạn.",
              "scopeOutcomeIds": [
                "scope.system-design"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-distributed-failures",
                  "outcomeId": "backend-distributed-failures.outcome.timeout",
                  "coreIdeaIds": [
                    "backend-distributed-failures.deadline"
                  ],
                  "resourceIds": [
                    "resource.backend.aws.timeouts-retries",
                    "resource.backend.aws.idempotent-apis"
                  ]
                }
              ]
            },
            {
              "id": "backend-distributed-failures.outcome.partial-failure",
              "description": "Phân biệt lỗi transient với lỗi nghiệp vụ, giới hạn retry và làm side effect an toàn trước kết quả timeout chưa rõ.",
              "scopeOutcomeIds": [
                "scope.system-design"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-distributed-failures",
                  "outcomeId": "backend-distributed-failures.outcome.partial-failure",
                  "coreIdeaIds": [
                    "backend-distributed-failures.partial-failure"
                  ],
                  "resourceIds": [
                    "resource.backend.aws.timeouts-retries",
                    "resource.backend.azure.retry",
                    "resource.backend.sre.cascading-failures",
                    "resource.backend.sre.overload"
                  ]
                }
              ]
            },
            {
              "id": "backend-distributed-failures.outcome.telemetry",
              "description": "Đọc log/trace/metric có correlation không nhạy cảm để xác định service boundary có lỗi.",
              "scopeOutcomeIds": [
                "scope.system-design"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-distributed-failures",
                  "outcomeId": "backend-distributed-failures.outcome.telemetry",
                  "coreIdeaIds": [
                    "backend-distributed-failures.telemetry"
                  ],
                  "resourceIds": [
                    "resource.backend.otel.observability-primer",
                    "resource.backend.sre.monitoring",
                    "resource.backend.owasp.logging"
                  ]
                }
              ]
            },
            {
              "id": "backend-distributed-failures.outcome.performance",
              "description": "Dùng latency distribution, traffic, error rate và saturation để chọn bottleneck cần đo sâu hơn.",
              "scopeOutcomeIds": [
                "scope.system-design"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "backend-distributed-failures",
                  "outcomeId": "backend-distributed-failures.outcome.performance",
                  "coreIdeaIds": [
                    "backend-distributed-failures.performance"
                  ],
                  "resourceIds": [
                    "resource.backend.sre.monitoring"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.tailwind",
    "slug": "tailwind",
    "title": "Tailwind CSS",
    "description": "Lộ trình Utility-first CSS với Tailwind: Design Tokens, Responsive Modifiers, State Variants (hover, focus, dark mode) và cấu hình theme.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Tailwind CSS"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.tailwind",
          "description": "Lộ trình Utility-first CSS với Tailwind: Design Tokens, Responsive Modifiers, State Variants (hover, focus, dark mode) và cấu hình theme."
        }
      ]
    },
    "groups": [
      {
        "id": "tw-utility",
        "title": "Phương pháp Utility-first và Biến thể",
        "order": 0
      },
      {
        "id": "tw-system",
        "title": "Hệ thống Thiết kế và Dark Mode",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.tw.css",
        "itemId": "css-modern-layouts",
        "groupId": "tw-utility",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Hiểu các thuộc tính CSS gốc trước khi dùng class tiện ích."
      },
      {
        "id": "sk.tw.core",
        "itemId": "tailwind-utility-first",
        "groupId": "tw-system",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Tư duy Utility-first, responsive modifiers và cấu hình."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.tw.r1",
        "fromPlacementId": "sk.tw.css",
        "toPlacementId": "sk.tw.core",
        "type": "PREREQUISITE",
        "reason": "Cần hiểu bản chất CSS trước khi học tiện ích Tailwind."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.react",
        "reason": "Kết hợp Tailwind để tạo giao diện linh hoạt trong React."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "css-modern-layouts",
          "topic": "Bố cục CSS hiện đại: Flexbox, Grid và Box Model",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "css-layouts.outcome.flexbox",
              "description": "Tạo thanh điều hướng, thẻ card và bố cục hàng/cột linh hoạt tự co giãn bằng Flexbox.",
              "scopeOutcomeIds": [
                "scope.tailwind"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "css-modern-layouts",
                  "outcomeId": "css-layouts.outcome.flexbox",
                  "coreIdeaIds": [
                    "css.box-model"
                  ],
                  "resourceIds": [
                    "resource.src.official.css"
                  ]
                }
              ]
            },
            {
              "id": "css-layouts.outcome.grid",
              "description": "Thiết kế bố cục trang web hoàn chỉnh đa cột bằng CSS Grid không cần phụ thuộc framework.",
              "scopeOutcomeIds": [
                "scope.tailwind"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "css-modern-layouts",
                  "outcomeId": "css-layouts.outcome.grid",
                  "coreIdeaIds": [
                    "css.flex-vs-grid"
                  ],
                  "resourceIds": [
                    "resource.src.official.css"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "tailwind-utility-first",
          "topic": "Thiết kế giao diện với Tailwind CSS: Triết lý Utility-First",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "tailwind.outcome.utilities",
              "description": "Soạn thảo giao diện hoàn chỉnh bằng utility classes với tốc độ cao và kích thước CSS bundle tối ưu.",
              "scopeOutcomeIds": [
                "scope.tailwind"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "tailwind-utility-first",
                  "outcomeId": "tailwind.outcome.utilities",
                  "coreIdeaIds": [
                    "tw.utility-first"
                  ],
                  "resourceIds": [
                    "resource.src.official.tailwindcss"
                  ]
                }
              ]
            },
            {
              "id": "tailwind.outcome.variants",
              "description": "Tạo trải nghiệm phản hồi đa màn hình và chế độ Dark Mode bằng các biến thể tiền tố.",
              "scopeOutcomeIds": [
                "scope.tailwind"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "tailwind-utility-first",
                  "outcomeId": "tailwind.outcome.variants",
                  "coreIdeaIds": [
                    "tw.constraints-system"
                  ],
                  "resourceIds": [
                    "resource.src.official.tailwindcss"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.terraform",
    "slug": "terraform",
    "title": "Terraform",
    "description": "Lộ trình Hạ tầng dưới dạng mã (IaC) với Terraform: Cú pháp HCL, State Management, Modules tái sử dụng, Khóa Remote State và Plan/Apply an toàn.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Terraform"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.terraform",
          "description": "Lộ trình Hạ tầng dưới dạng mã (IaC) với Terraform: Cú pháp HCL, State Management, Modules tái sử dụng, Khóa Remote State và Plan/Apply an toàn."
        }
      ]
    },
    "groups": [
      {
        "id": "tf-language",
        "title": "Ngôn ngữ HCL và Kế hoạch Thay đổi",
        "order": 0
      },
      {
        "id": "tf-management",
        "title": "Quản lý State và Phân chia Module",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.tf.iac",
        "itemId": "infrastructure-as-code",
        "groupId": "tf-language",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Nguyên lý khai báo hạ tầng không phụ thuộc nhà cung cấp."
      },
      {
        "id": "sk.tf.core",
        "itemId": "terraform-hcl-state",
        "groupId": "tf-language",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Khai báo tài nguyên, plan, apply, và quản lý state."
      },
      {
        "id": "sk.tf.modules",
        "itemId": "terraform-modules-workspaces",
        "groupId": "tf-management",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Tạo module tái sử dụng và quản lý biến theo môi trường."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.tf.r1",
        "fromPlacementId": "sk.tf.iac",
        "toPlacementId": "sk.tf.core",
        "type": "PREREQUISITE",
        "reason": "Cần hiểu nguyên lý IaC trước khi học công cụ Terraform."
      },
      {
        "id": "sk.tf.r2",
        "fromPlacementId": "sk.tf.core",
        "toPlacementId": "sk.tf.modules",
        "type": "PREREQUISITE",
        "reason": "Thành thạo cú pháp cơ bản trước khi đóng gói thành module."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.aws",
        "reason": "Sử dụng Terraform để khởi tạo các tài nguyên AWS."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "infrastructure-as-code",
          "topic": "Hạ tầng dưới dạng mã",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "infrastructure-as-code.outcome.1",
              "description": "Rà soát việc thay thế tài nguyên và hành động phá hủy trước khi thực thi.",
              "scopeOutcomeIds": [
                "scope.terraform"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "infrastructure-as-code",
                  "outcomeId": "infrastructure-as-code.outcome.1",
                  "coreIdeaIds": [
                    "infrastructure-as-code.declarative"
                  ],
                  "resourceIds": [
                    "resource.src.terraform"
                  ]
                }
              ]
            },
            {
              "id": "infrastructure-as-code.outcome.2",
              "description": "Bảo vệ bản sao state và giới hạn quyền truy cập cho đúng người vận hành cần thiết.",
              "scopeOutcomeIds": [
                "scope.terraform"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "infrastructure-as-code",
                  "outcomeId": "infrastructure-as-code.outcome.2",
                  "coreIdeaIds": [
                    "infrastructure-as-code.state"
                  ],
                  "resourceIds": [
                    "resource.src.terraform"
                  ]
                }
              ]
            },
            {
              "id": "infrastructure-as-code.outcome.3",
              "description": "Dùng bước phê duyệt và quan sát riêng theo môi trường cho thay đổi có hậu quả đáng kể.",
              "scopeOutcomeIds": [
                "scope.terraform"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "infrastructure-as-code",
                  "outcomeId": "infrastructure-as-code.outcome.3",
                  "coreIdeaIds": [
                    "infrastructure-as-code.change"
                  ],
                  "resourceIds": [
                    "resource.src.terraform"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "terraform-hcl-state",
          "topic": "Hạ tầng dưới dạng mã với Terraform: Ngôn ngữ HCL và State Management",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "terraform.outcome.plan-apply",
              "description": "Sử dụng lệnh `terraform plan` để xem trước chính xác những thay đổi hạ tầng trước khi áp dụng lên môi trường production.",
              "scopeOutcomeIds": [
                "scope.terraform"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "terraform-hcl-state",
                  "outcomeId": "terraform.outcome.plan-apply",
                  "coreIdeaIds": [
                    "tf.declarative-iac"
                  ],
                  "resourceIds": [
                    "resource.src.official.terraform"
                  ]
                }
              ]
            },
            {
              "id": "terraform.outcome.state",
              "description": "Cấu hình Remote Backend có State Locking để ngăn chặn hai kỹ sư cùng sửa đổi hạ tầng cùng một thời điểm.",
              "scopeOutcomeIds": [
                "scope.terraform"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "terraform-hcl-state",
                  "outcomeId": "terraform.outcome.state",
                  "coreIdeaIds": [
                    "tf.state-single-source-truth"
                  ],
                  "resourceIds": [
                    "resource.src.official.terraform"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "terraform-modules-workspaces",
          "topic": "Terraform Modules, State Management & Workspaces",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "terraform-modules-workspaces.out.1",
              "description": "Đóng gói và tái sử dụng hạ tầng đám mây an toàn thông qua kiến trúc Terraform Modules chuẩn.",
              "scopeOutcomeIds": [
                "scope.terraform"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "terraform-modules-workspaces",
                  "outcomeId": "terraform-modules-workspaces.out.1",
                  "coreIdeaIds": [
                    "terraform-modules-workspaces.idea.modules"
                  ],
                  "resourceIds": [
                    "resource.src.official.terraform"
                  ]
                }
              ]
            },
            {
              "id": "terraform-modules-workspaces.out.2",
              "description": "Vận hành hệ thống quản lý State từ xa với tính năng locking và phân tách môi trường độc lập.",
              "scopeOutcomeIds": [
                "scope.terraform"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "terraform-modules-workspaces",
                  "outcomeId": "terraform-modules-workspaces.out.2",
                  "coreIdeaIds": [
                    "terraform-modules-workspaces.idea.state"
                  ],
                  "resourceIds": [
                    "resource.src.official.terraform"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.test-automation-playwright",
    "slug": "test-automation-playwright",
    "title": "Kiểm thử Tự động với Playwright",
    "description": "[CANDIDATE] Lộ trình tự động hóa kiểm thử trình duyệt hiện đại với Playwright: Bộ định vị Locators, Chờ đợi tự động Auto-waiting, Page Object Model và Mock mạng.",
    "kind": "SKILL_BASED",
    "status": "DRAFT",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Kiểm thử Tự động với Playwright"
      ],
      "outOfScope": [
        "Candidate testing; chưa cam kết đủ coverage hoặc job-ready."
      ],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.test-automation-playwright",
          "description": "[CANDIDATE] Lộ trình tự động hóa kiểm thử trình duyệt hiện đại với Playwright: Bộ định vị Locators, Chờ đợi tự động Auto-waiting, Page Object Model và Mock mạng."
        }
      ]
    },
    "groups": [
      {
        "id": "pw-automation",
        "title": "Kịch bản Tự động hóa Trình duyệt",
        "order": 0
      },
      {
        "id": "pw-architecture",
        "title": "Page Object Model và Tích hợp CI/CD",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.pw.js",
        "itemId": "javascript-fundamentals",
        "groupId": "pw-automation",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Thao tác bất đồng bộ async/await trong kịch bản test."
      },
      {
        "id": "sk.pw.core",
        "itemId": "e2e-testing-playwright",
        "groupId": "pw-automation",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Locators ngữ nghĩa, auto-waiting, snapshots."
      },
      {
        "id": "sk.pw.pom",
        "itemId": "playwright-pom-network-mocking",
        "groupId": "pw-architecture",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Mô hình Page Object Model và giả lập phản hồi API."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.pw.r1",
        "fromPlacementId": "sk.pw.js",
        "toPlacementId": "sk.pw.core",
        "type": "PREREQUISITE",
        "reason": "Lập trình JavaScript bất đồng bộ là bắt buộc cho Playwright."
      },
      {
        "id": "sk.pw.r2",
        "fromPlacementId": "sk.pw.core",
        "toPlacementId": "sk.pw.pom",
        "type": "PREREQUISITE",
        "reason": "Hiểu các thao tác cơ bản trước khi tổ chức theo mô hình POM."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.qa",
        "reason": "Tích hợp Playwright vào quy trình kiểm thử tổng thể."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "javascript-fundamentals",
          "topic": "JavaScript cơ bản",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "javascript-fundamentals.outcome.1",
              "description": "Kiểm tra dữ liệu tại ranh giới đầu vào thay vì trông cậy vào ép kiểu.",
              "scopeOutcomeIds": [
                "scope.test-automation-playwright"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "javascript-fundamentals",
                  "outcomeId": "javascript-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "javascript-fundamentals.values"
                  ],
                  "resourceIds": [
                    "resource.src.js-guide"
                  ]
                }
              ]
            },
            {
              "id": "javascript-fundamentals.outcome.2",
              "description": "Ưu tiên trạng thái tường minh khi vòng đời hoặc phạm vi chia sẻ chưa rõ ràng.",
              "scopeOutcomeIds": [
                "scope.test-automation-playwright"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "javascript-fundamentals",
                  "outcomeId": "javascript-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "javascript-fundamentals.scope"
                  ],
                  "resourceIds": [
                    "resource.src.js-guide"
                  ]
                }
              ]
            },
            {
              "id": "javascript-fundamentals.outcome.3",
              "description": "Dùng hủy tác vụ hoặc timeout khi thao tác cần có thời hạn rõ ràng.",
              "scopeOutcomeIds": [
                "scope.test-automation-playwright"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "javascript-fundamentals",
                  "outcomeId": "javascript-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "javascript-fundamentals.async"
                  ],
                  "resourceIds": [
                    "resource.src.js-guide"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "e2e-testing-playwright",
          "topic": "Kiểm thử đầu-cuối (E2E) tự động với Playwright",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "playwright.outcome.e2e-flow",
              "description": "Xây dựng kịch bản kiểm thử toàn diện quy trình người dùng từ đăng nhập, thêm vào giỏ hàng đến thanh toán.",
              "scopeOutcomeIds": [
                "scope.test-automation-playwright"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "e2e-testing-playwright",
                  "outcomeId": "playwright.outcome.e2e-flow",
                  "coreIdeaIds": [
                    "playwright.auto-waiting"
                  ],
                  "resourceIds": [
                    "resource.src.official.playwright"
                  ]
                }
              ]
            },
            {
              "id": "playwright.outcome.pom",
              "description": "Tổ chức mã kiểm thử theo Page Object Model để khi giao diện đổi selector chỉ cần sửa tại một nơi duy nhất.",
              "scopeOutcomeIds": [
                "scope.test-automation-playwright"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "e2e-testing-playwright",
                  "outcomeId": "playwright.outcome.pom",
                  "coreIdeaIds": [
                    "playwright.user-facing-locators"
                  ],
                  "resourceIds": [
                    "resource.src.official.playwright"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "playwright-pom-network-mocking",
          "topic": "Playwright: Page Object Model & Network Mocking",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "playwright-pom-network-mocking.out.1",
              "description": "Xây dựng bộ kiểm thử giao diện người dùng dễ mở rộng, bảo trì và không phụ thuộc trực tiếp vào các selector mong manh.",
              "scopeOutcomeIds": [
                "scope.test-automation-playwright"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "playwright-pom-network-mocking",
                  "outcomeId": "playwright-pom-network-mocking.out.1",
                  "coreIdeaIds": [
                    "playwright-pom-network-mocking.idea.pom"
                  ],
                  "resourceIds": [
                    "resource.src.official.playwright"
                  ]
                }
              ]
            },
            {
              "id": "playwright-pom-network-mocking.out.2",
              "description": "Kiểm thử các kịch bản ngoại lệ khó tái hiện bằng cách đánh chặn và giả lập phản hồi API từ phía backend.",
              "scopeOutcomeIds": [
                "scope.test-automation-playwright"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "playwright-pom-network-mocking",
                  "outcomeId": "playwright-pom-network-mocking.out.2",
                  "coreIdeaIds": [
                    "playwright-pom-network-mocking.idea.mocking"
                  ],
                  "resourceIds": [
                    "resource.src.official.playwright"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.typescript",
    "slug": "typescript",
    "title": "TypeScript",
    "description": "Lộ trình TypeScript chuyên sâu: Type Inference, Interfaces, Type Aliases, Generics, Union/Intersection Types, Utility Types và cấu hình tsconfig.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "TypeScript"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.typescript",
          "description": "Lộ trình TypeScript chuyên sâu: Type Inference, Interfaces, Type Aliases, Generics, Union/Intersection Types, Utility Types và cấu hình tsconfig."
        }
      ]
    },
    "groups": [
      {
        "id": "ts-foundations",
        "title": "Nền tảng và Kiểu dữ liệu tĩnh",
        "order": 0
      },
      {
        "id": "ts-advanced",
        "title": "Generics và Type System nâng cao",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.ts.js",
        "itemId": "javascript-fundamentals",
        "groupId": "ts-foundations",
        "order": 0,
        "importance": "REQUIRED",
        "context": "JavaScript là nền tảng runtime của TypeScript."
      },
      {
        "id": "sk.ts.core",
        "itemId": "typescript-fundamentals",
        "groupId": "ts-advanced",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Static typing, interfaces và generics trong TS."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.ts.r1",
        "fromPlacementId": "sk.ts.js",
        "toPlacementId": "sk.ts.core",
        "type": "PREREQUISITE",
        "reason": "Phải thành thạo JavaScript trước khi học TypeScript."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.react",
        "reason": "Sử dụng TypeScript để phát triển React Component."
      },
      {
        "id": "link.1",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.nestjs",
        "reason": "Xây dựng kiến trúc backend theo hướng module với NestJS."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "javascript-fundamentals",
          "topic": "JavaScript cơ bản",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "javascript-fundamentals.outcome.1",
              "description": "Kiểm tra dữ liệu tại ranh giới đầu vào thay vì trông cậy vào ép kiểu.",
              "scopeOutcomeIds": [
                "scope.typescript"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "javascript-fundamentals",
                  "outcomeId": "javascript-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "javascript-fundamentals.values"
                  ],
                  "resourceIds": [
                    "resource.src.js-guide"
                  ]
                }
              ]
            },
            {
              "id": "javascript-fundamentals.outcome.2",
              "description": "Ưu tiên trạng thái tường minh khi vòng đời hoặc phạm vi chia sẻ chưa rõ ràng.",
              "scopeOutcomeIds": [
                "scope.typescript"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "javascript-fundamentals",
                  "outcomeId": "javascript-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "javascript-fundamentals.scope"
                  ],
                  "resourceIds": [
                    "resource.src.js-guide"
                  ]
                }
              ]
            },
            {
              "id": "javascript-fundamentals.outcome.3",
              "description": "Dùng hủy tác vụ hoặc timeout khi thao tác cần có thời hạn rõ ràng.",
              "scopeOutcomeIds": [
                "scope.typescript"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "javascript-fundamentals",
                  "outcomeId": "javascript-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "javascript-fundamentals.async"
                  ],
                  "resourceIds": [
                    "resource.src.js-guide"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "typescript-fundamentals",
          "topic": "Nền tảng TypeScript",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "typescript-fundamentals.outcome.1",
              "description": "Đọc và viết kiểu structural hữu ích",
              "scopeOutcomeIds": [
                "scope.typescript"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "typescript-fundamentals",
                  "outcomeId": "typescript-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "ts.structural"
                  ],
                  "resourceIds": [
                    "resource.src.typescript"
                  ]
                }
              ]
            },
            {
              "id": "typescript-fundamentals.outcome.2",
              "description": "Narrow union trước khi dùng trường riêng của từng biến thể",
              "scopeOutcomeIds": [
                "scope.typescript"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "typescript-fundamentals",
                  "outcomeId": "typescript-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "ts.unions"
                  ],
                  "resourceIds": [
                    "resource.src.typescript"
                  ]
                }
              ]
            },
            {
              "id": "typescript-fundamentals.outcome.3",
              "description": "Dùng generic khi hành vi thực sự dùng lại giữa nhiều kiểu",
              "scopeOutcomeIds": [
                "scope.typescript"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "typescript-fundamentals",
                  "outcomeId": "typescript-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "ts.generics"
                  ],
                  "resourceIds": [
                    "resource.src.typescript-generics"
                  ]
                }
              ]
            },
            {
              "id": "typescript-fundamentals.outcome.4",
              "description": "Xác thực dữ liệu không tin cậy lúc chạy",
              "scopeOutcomeIds": [
                "scope.typescript"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "typescript-fundamentals",
                  "outcomeId": "typescript-fundamentals.outcome.4",
                  "coreIdeaIds": [
                    "ts.runtime",
                    "ts.modules"
                  ],
                  "resourceIds": [
                    "resource.src.typescript"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.vue",
    "slug": "vue",
    "title": "Vue.js",
    "description": "Lộ trình làm chủ Vue 3: Composition API, ref/reactive, Single File Components, Vue Router và quản lý trạng thái tập trung Pinia.",
    "kind": "SKILL_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Vue.js"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Xem phạm vi và kiến thức cần có trước khi bắt đầu."
      ],
      "outcomes": [
        {
          "id": "scope.vue",
          "description": "Lộ trình làm chủ Vue 3: Composition API, ref/reactive, Single File Components, Vue Router và quản lý trạng thái tập trung Pinia."
        }
      ]
    },
    "groups": [
      {
        "id": "vue-core",
        "title": "Hệ thống Phản ứng và Composition API",
        "order": 0
      },
      {
        "id": "vue-architecture",
        "title": "Định tuyến và Quản lý State với Pinia",
        "order": 1
      }
    ],
    "placements": [
      {
        "id": "sk.vue.js",
        "itemId": "javascript-fundamentals",
        "groupId": "vue-core",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Nền tảng JavaScript cơ bản."
      },
      {
        "id": "sk.vue.core",
        "itemId": "vue-reactivity-composition",
        "groupId": "vue-core",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Reactivity proxy, ref, reactive, computed trong Vue 3."
      },
      {
        "id": "sk.vue.store",
        "itemId": "vue-router-pinia",
        "groupId": "vue-architecture",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Vue Router 4 và Pinia state management."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sk.vue.r1",
        "fromPlacementId": "sk.vue.js",
        "toPlacementId": "sk.vue.core",
        "type": "PREREQUISITE",
        "reason": "Cần nắm vững JavaScript trước khi học Vue."
      },
      {
        "id": "sk.vue.r2",
        "fromPlacementId": "sk.vue.core",
        "toPlacementId": "sk.vue.store",
        "type": "PREREQUISITE",
        "reason": "Hiểu reactivity trước khi tổ chức state Pinia đa component."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.frontend-vue",
        "reason": "Xem lộ trình toàn diện cho lập trình viên Frontend với Vue.js."
      }
    ],
    "coverageManifest": {
      "benchmarks": [],
      "requirements": [
        {
          "id": "javascript-fundamentals",
          "topic": "JavaScript cơ bản",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "javascript-fundamentals.outcome.1",
              "description": "Kiểm tra dữ liệu tại ranh giới đầu vào thay vì trông cậy vào ép kiểu.",
              "scopeOutcomeIds": [
                "scope.vue"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "javascript-fundamentals",
                  "outcomeId": "javascript-fundamentals.outcome.1",
                  "coreIdeaIds": [
                    "javascript-fundamentals.values"
                  ],
                  "resourceIds": [
                    "resource.src.js-guide"
                  ]
                }
              ]
            },
            {
              "id": "javascript-fundamentals.outcome.2",
              "description": "Ưu tiên trạng thái tường minh khi vòng đời hoặc phạm vi chia sẻ chưa rõ ràng.",
              "scopeOutcomeIds": [
                "scope.vue"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "javascript-fundamentals",
                  "outcomeId": "javascript-fundamentals.outcome.2",
                  "coreIdeaIds": [
                    "javascript-fundamentals.scope"
                  ],
                  "resourceIds": [
                    "resource.src.js-guide"
                  ]
                }
              ]
            },
            {
              "id": "javascript-fundamentals.outcome.3",
              "description": "Dùng hủy tác vụ hoặc timeout khi thao tác cần có thời hạn rõ ràng.",
              "scopeOutcomeIds": [
                "scope.vue"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "javascript-fundamentals",
                  "outcomeId": "javascript-fundamentals.outcome.3",
                  "coreIdeaIds": [
                    "javascript-fundamentals.async"
                  ],
                  "resourceIds": [
                    "resource.src.js-guide"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "vue-reactivity-composition",
          "topic": "Hệ thống phản ứng Vue 3 và Composition API",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "vue-reactivity.outcome.ref-reactive",
              "description": "Chọn ref hoặc reactive phù hợp để khai báo trạng thái giao diện phản ứng nhanh.",
              "scopeOutcomeIds": [
                "scope.vue"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "vue-reactivity-composition",
                  "outcomeId": "vue-reactivity.outcome.ref-reactive",
                  "coreIdeaIds": [
                    "vue.reactivity-proxy"
                  ],
                  "resourceIds": [
                    "resource.src.official.vue"
                  ]
                }
              ]
            },
            {
              "id": "vue-reactivity.outcome.composables",
              "description": "Tách biệt và tái sử dụng logic giao diện phức tạp thành các hàm Composable độc lập.",
              "scopeOutcomeIds": [
                "scope.vue"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "vue-reactivity-composition",
                  "outcomeId": "vue-reactivity.outcome.composables",
                  "coreIdeaIds": [
                    "vue.composition-api"
                  ],
                  "resourceIds": [
                    "resource.src.official.vue"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "vue-router-pinia",
          "topic": "Quản lý trạng thái và Điều hướng trong Vue: Pinia và Vue Router",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "vue-pinia.outcome.store",
              "description": "Quản lý trạng thái ứng dụng tập trung bằng Pinia với hỗ trợ đầy đủ TypeScript.",
              "scopeOutcomeIds": [
                "scope.vue"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "vue-router-pinia",
                  "outcomeId": "vue-pinia.outcome.store",
                  "coreIdeaIds": [
                    "vue.pinia-stores"
                  ],
                  "resourceIds": [
                    "resource.src.official.vue"
                  ]
                }
              ]
            },
            {
              "id": "vue-router.outcome.guards",
              "description": "Kiểm soát luồng truy cập và chuyển hướng người dùng chưa đăng nhập bằng router guards.",
              "scopeOutcomeIds": [
                "scope.vue"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "vue-router-pinia",
                  "outcomeId": "vue-router.outcome.guards",
                  "coreIdeaIds": [
                    "vue.router-guards"
                  ],
                  "resourceIds": [
                    "resource.src.official.vue"
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    "branches": []
  }
];

export const SELECTED_SKILL_SLUGS = [
  'docker', 'git-github', 'java', 'javascript', 'kubernetes', 'linux',
  'networking', 'nodejs', 'python', 'react', 'spring-boot', 'sql', 'typescript',
  'angular', 'ansible', 'apache-kafka', 'apache-spark', 'aspnet-core', 'aws',
  'bash', 'cicd', 'cpp', 'csharp', 'css', 'data-warehousing', 'deep-learning-pytorch',
  'django', 'fastapi', 'golang', 'graphql', 'html', 'machine-learning',
  'microservices', 'mongodb', 'mysql', 'nestjs', 'nextjs', 'postgresql',
  'rag-systems', 'redis', 'rust', 'system-design', 'tailwind', 'terraform', 'vue'
];

export const SKILL_ROADMAPS: Roadmap[] = ALL_RAW_SKILL_ROADMAPS
  .filter(s => SELECTED_SKILL_SLUGS.includes(s.slug))
  .map(s => {
    const roadmap = structuredClone(s);
    for (const l of roadmap.links ?? []) {
      if (l.targetRoadmapId === 'roadmap.data-engineering') l.targetRoadmapId = 'roadmap.data-engineer';
      if (l.targetRoadmapId === 'roadmap.prompt-engineering-llm') l.targetRoadmapId = 'roadmap.rag-systems';
      if (l.targetRoadmapId === 'roadmap.event-driven-architecture') l.targetRoadmapId = 'roadmap.apache-kafka';
    }
    return roadmap;
  });

