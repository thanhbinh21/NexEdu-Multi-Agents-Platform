import type { RoadmapItem } from '../../../packages/types/src/roadmap.js';
export const CANDIDATE_ITEMS_PART3:RoadmapItem[]=[
  {
    "id": "machine-learning-fundamentals",
    "title": "Nền tảng Machine Learning",
    "summary": "Hiểu quy trình supervised learning, data split, baseline, đánh giá mô hình, leakage, generalization và cách diễn giải có trách nhiệm.",
    "content": {
      "scope": "Nền tảng machine learning có giám sát cổ điển và đánh giá. Trọng tâm là vòng đời thí nghiệm cùng suy luận thống kê, không phải API thư viện hay nội bộ deep learning.",
      "inScope": [
        "Feature, label và tách train/validation/test",
        "Baseline, fitting, metric và over/underfitting",
        "Leakage, mất cân bằng lớp và distribution shift khi triển khai"
      ],
      "outOfScope": [
        "Kiến trúc neural network chuyên sâu",
        "Vận hành feature platform production",
        "Suy luận nhân quả nâng cao hoặc lý thuyết học thống kê"
      ],
      "outcomes": [
        {
          "id": "machine-learning-fundamentals.outcome.1",
          "description": "Xác định target dự đoán và baseline phù hợp"
        },
        {
          "id": "machine-learning-fundamentals.outcome.2",
          "description": "Tách dữ liệu cho chọn mô hình và đánh giá cuối"
        },
        {
          "id": "machine-learning-fundamentals.outcome.3",
          "description": "Chọn và diễn giải metric theo chi phí lỗi; so sánh với baseline và đặc điểm dữ liệu."
        },
        {
          "id": "machine-learning-fundamentals.outcome.4",
          "description": "Nhận biết leakage và distribution shift, rồi kiểm tra xem metric thay đổi có phản ánh dữ liệu tương lai, quy trình mới hay phân phối triển khai khác."
        },
        {
          "id": "machine-learning-fundamentals.outcome.5",
          "description": "Đánh giá generalization trên dữ liệu chưa dùng để huấn luyện, giữ validation cho lựa chọn và test cho đánh giá cuối."
        }
      ],
      "coreIdeas": [
        {
          "id": "ml.problem",
          "title": "Bài toán, feature và target",
          "explanation": "Xác định target là đại lượng cần dự đoán và chỉ dùng feature sẵn có tại thời điểm ra quyết định. Chọn metric theo hành động mà dự đoán hỗ trợ: ví dụ hệ thống cảnh báo gian lận cần cân bằng số giao dịch bị chặn nhầm với gian lận bị bỏ sót. Nếu nhãn phản ánh quy trình cũ hoặc feature chứa dữ liệu tương lai, điểm số offline không mô tả được quyết định production.",
          "sourceIds": [
            "src.ml"
          ],
          "outcomeIds": [
            "machine-learning-fundamentals.outcome.1"
          ]
        },
        {
          "id": "ml.splits",
          "title": "Data split và leakage",
          "explanation": "Tách dữ liệu trước khi học mọi bước tiền xử lý: train fit pipeline, validation chọn cấu hình, test chỉ dùng đánh giá cuối. Với dữ liệu theo thời gian hoặc theo người dùng, chia ngẫu nhiên có thể đưa bản ghi gần trùng hoặc tương lai sang train và làm lộ target. Fit imputer/scaler/selector trong pipeline trên từng train fold; không tính thống kê trên toàn bộ dataset.",
          "sourceIds": [
            "src.ml"
          ],
          "outcomeIds": [
            "machine-learning-fundamentals.outcome.2"
          ]
        },
        {
          "id": "ml.generalize",
          "title": "Generalization và overfitting",
          "explanation": "Generalization là hiệu quả trên mẫu mới thuộc bối cảnh triển khai, không phải điểm train cao. Chênh lệch train-validation là dấu hiệu cần điều tra cùng kích thước mẫu, biến thiên qua các fold, độ phức tạp và cách chia dữ liệu; nó không tự chứng minh overfitting. Nếu cả hai điểm đều thấp, xem lại đặc trưng, nhãn, baseline và khả năng biểu diễn trước khi tăng độ phức tạp. Khi đánh giá, phân biệt khả năng dự đoán mẫu mới với việc chọn metric; leakage hoặc shift có thể làm estimate generalization sai.",
          "sourceIds": [
            "src.ml"
          ],
          "outcomeIds": [
                          "machine-learning-fundamentals.outcome.4",
                          "machine-learning-fundamentals.outcome.5"
                        ]
        },
        {
          "id": "ml.metrics",
          "title": "Metric và chi phí lỗi",
          "explanation": "Metric trả lời các câu hỏi khác nhau. Accuracy có thể cao khi lớp hiếm bị bỏ sót; precision đo tỷ lệ cảnh báo đúng, recall đo phần trường hợp dương tính bắt được, còn calibration kiểm tra xác suất có đáng tin hay không. Chọn ngưỡng bằng validation theo chi phí của cả hai loại lỗi, báo baseline và độ bất định; không tối ưu metric trên test. Đọc metric cùng gap train/validation và cách split để tránh một con số tốt giả do leakage hoặc overfit.",
          "sourceIds": [
            "src.learn.ml-metrics",
            "src.learn.ml-metrics-vi"
          ],
          "outcomeIds": [
            "machine-learning-fundamentals.outcome.3"
          ]
        },
        {
          "id": "ml.shift",
          "title": "Distribution shift và giám sát",
          "explanation": "Feature drift là thay đổi phân phối đầu vào, không đủ để kết luận mô hình sai hơn. Theo dõi chất lượng trên nhãn đến trễ, tỷ lệ abstain/lỗi nghiệp vụ và phân khúc; kiểm tra thay đổi nguồn dữ liệu hoặc quy trình. Chỉ tái huấn luyện sau khi xác nhận nhãn, leakage, metric và khả năng tái lập; tự động train khi PSI vượt ngưỡng có thể khuếch đại dữ liệu lỗi.",
          "sourceIds": [
            "src.learn.ml-production"
          ],
          "outcomeIds": [
            "machine-learning-fundamentals.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "src.ml",
        "src.learn.ml-metrics",
        "src.learn.ml-metrics-vi",
        "src.learn.ml-production"
      ],
      "granularityRationale": "Framing bài toán, kỷ luật dữ liệu, generalization, metric và shift tạo thành quy trình classical ML thống nhất. Deep learning, ứng dụng LLM và kỹ thuật nền tảng production có mục tiêu khác.",
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "learningReferences": [
        {
          "sourceId": "src.ml",
          "supports": "Bài toán, feature và target; Data split và leakage; Generalization và overfitting",
          "coreIdeaIds": [
            "ml.problem",
            "ml.splits",
            "ml.generalize"
          ]
        },
        {
          "sourceId": "src.learn.ml-metrics",
          "supports": "Metric và chi phí lỗi",
          "coreIdeaIds": [
            "ml.metrics"
          ]
        },
        {
          "sourceId": "src.learn.ml-metrics-vi",
          "supports": "Metric và chi phí lỗi",
          "coreIdeaIds": [
            "ml.metrics"
          ]
        },
        {
          "sourceId": "src.learn.ml-production",
          "supports": "Distribution shift và giám sát",
          "coreIdeaIds": [
            "ml.shift"
          ]
        }
      ],
      "reviewQuestions": [
        {
          "id": "machine-learning-fundamentals.review.01",
          "prompt": "Nhãn gian lận chỉ có sau 30 ngày. Có thể dùng cách chia ngẫu nhiên hôm nay để ước lượng hiệu quả triển khai ngày mai không?",
          "answer": "Không đáng tin nếu cách chia trộn dữ liệu tương lai với quá khứ; hãy chia theo thời gian và loại bỏ đặc trưng/nhãn chưa có tại thời điểm dự đoán.",
          "explanation": "Đánh giá phải mô phỏng thứ tự dữ liệu mà hệ thống sẽ gặp khi vận hành.",
          "coreIdeaIds": [
            "ml.problem"
          ]
        },
        {
          "id": "machine-learning-fundamentals.review.02",
          "prompt": "F1 trên tập huấn luyện là 0,98 nhưng trên validation chỉ 0,61. Nên kiểm tra gì trước khi đổi kích thước mô hình?",
          "answer": "Kiểm tra tính đại diện của cách chia, rò rỉ dữ liệu, biến thiên do cỡ mẫu và chất lượng nhãn; khoảng cách điểm số chưa xác định nguyên nhân.",
          "explanation": "Tăng độ phức tạp có thể làm vấn đề nặng thêm nếu dữ liệu hoặc cách đánh giá sai.",
          "coreIdeaIds": [
            "ml.splits"
          ]
        },
        {
          "id": "machine-learning-fundamentals.review.03",
          "prompt": "Chỉ 1% giao dịch là gian lận. Vì sao accuracy có thể gây hiểu nhầm?",
          "answer": "Mô hình luôn dự đoán bình thường vẫn đạt 99% accuracy nhưng recall gian lận bằng 0; cần xem precision, recall, chi phí lỗi và baseline.",
          "explanation": "Tỷ lệ lớp chi phối accuracy nên chỉ số này có thể che lấp việc bỏ sót toàn bộ lớp hiếm.",
          "coreIdeaIds": [
            "ml.metrics"
          ]
        },
        {
          "id": "machine-learning-fundamentals.review.04",
          "prompt": "Sau chiến dịch tiếp thị, bộ giám sát báo phân phối đầu vào thay đổi. Có nên tự động huấn luyện lại ngay?",
          "answer": "Chưa; hãy điều tra nguồn và quy trình dữ liệu, rồi đối chiếu nhãn thực tế và chất lượng dự đoán trước khi quyết định.",
          "explanation": "Feature đổi chưa chứng minh hiệu quả mô hình suy giảm.",
          "coreIdeaIds": [
            "ml.shift"
          ]
        },
        {
          "id": "machine-learning-fundamentals.review.05",
          "prompt": "Ngưỡng phân loại được chọn bằng cách tối đa hóa F1 trên tập test. Sai ở đâu?",
          "answer": "Tập test đã bị dùng để chọn ngưỡng; hãy chọn bằng validation rồi chỉ đánh giá test sau cùng.",
          "explanation": "Dùng test để ra quyết định khiến điểm số cuối không còn độc lập.",
          "coreIdeaIds": [
            "ml.splits"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Trong bài toán gian lận, nhãn được ghi nhận sau giao dịch; tập đánh giá theo thời gian chỉ chứa thông tin đã có tại lúc ra quyết định."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Khi chiến dịch tiếp thị làm đổi đầu vào, hãy kiểm tra nhãn theo cohort trước khi điều chỉnh ngưỡng hay huấn luyện lại."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng Machine Learning",
      "sourceIds": [
        "src.ml",
        "src.learn.ml-metrics",
        "src.learn.ml-metrics-vi",
        "src.learn.ml-production"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "microservices-architecture",
    "title": "Kiến trúc Microservices và Thiết kế hướng Miền (Domain-Driven Design)",
    "summary": "Phân rã hệ thống nguyên khối thành các dịch vụ độc lập dựa trên Bounded Contexts, cơ sở dữ liệu riêng biệt cho từng dịch vụ và API Gateway.",
    "content": {
      "scope": "Microservices, Monolith to Microservices, Domain-Driven Design (DDD), Bounded Contexts, Database-per-service pattern, API Gateway pattern, Service Discovery.",
      "inScope": [
        "Xác định ranh giới dịch vụ thông qua Bounded Contexts trong DDD",
        "Nguyên tắc bất di bất dịch: Mỗi microservice sở hữu cơ sở dữ liệu riêng (Database-per-service)",
        "Vai trò của API Gateway trong việc tập trung xác thực, phân quyền và định tuyến",
        "Xử lý bài toán giao dịch phân tán giữa các dịch vụ bằng mẫu Saga"
      ],
      "outOfScope": [
        "Tự viết Service Mesh Control Plane."
      ],
      "outcomes": [
        {
          "id": "microservices.outcome.boundaries",
          "description": "Phân rã nghiệp vụ phức tạp thành các dịch vụ có độ tự chủ cao, có thể phát triển và triển khai độc lập."
        },
        {
          "id": "microservices.outcome.database-per-service",
          "description": "Giữ quyền sở hữu dữ liệu ở service và phối hợp workflow nhiều service bằng local transaction/saga thay vì truy cập trực tiếp database chéo."
        },
        {
          "id": "microservices.outcome.saga",
          "description": "Điều phối transaction nhiều service bằng saga có bước bù, retry idempotent và trạng thái phục hồi."
        }
      ],
      "coreIdeas": [
        {
          "id": "sys.database-per-service",
          "title": "Mỗi microservice phải là chủ sở hữu duy nhất đối với kho dữ liệu của nó",
          "explanation": "Trong microservices, service sở hữu dữ liệu và API của miền mình; service khác gọi API hoặc tiêu thụ sự kiện đã công bố thay vì đọc/ghi trực tiếp bảng nội bộ. Ranh giới này cho phép schema thay đổi độc lập nhưng khiến truy vấn xuyên miền và giao dịch nhiều service khó hơn; cần chấp nhận dữ liệu eventual consistency hoặc thiết kế read model phù hợp.",
          "sourceIds": [
            "src.official.martin-fowler-microservices"
          ],
          "outcomeIds": [
            "microservices.outcome.database-per-service",
            "microservices.outcome.boundaries"
          ]
        },
        {
          "id": "sys.saga-pattern",
          "title": "Saga thay thế giao dịch hai pha (2PC) bằng một chuỗi các giao dịch cục bộ độc lập",
          "explanation": "Saga phối hợp một chuỗi transaction cục bộ qua sự kiện hoặc lệnh, với bước bù khi tiến trình cần hoàn tác nghiệp vụ. Bù trừ không phải rollback nguyên tử: nó có thể thất bại, cần retry idempotent, timeout, trạng thái trung gian và can thiệp phục hồi. Dùng saga khi nghiệp vụ thực sự đi qua nhiều owner; transaction trong một database vẫn nên dùng transaction thông thường.",
          "sourceIds": [
            "src.official.martin-fowler-microservices"
          ],
          "outcomeIds": [
            "microservices.outcome.saga",
            "microservices.outcome.database-per-service"
          ]
        },
        {
          "id": "sys.bounded-contexts",
          "title": "Bounded Context đặt ranh giới model theo ngôn ngữ và quy tắc nghiệp vụ",
          "explanation": "Bounded Context là ranh giới nơi một model/term có ý nghĩa nhất quán; không phải mỗi noun/domain object tự động thành service. Chọn service boundary theo ownership dữ liệu, thay đổi và năng lực deploy độc lập; ranh giới sai làm chatty calls hoặc phối hợp release tăng. Dùng context mapping để nói rõ tích hợp giữa các model.",
          "sourceIds": [
            "enrich.p3.fowler.bounded-context"
          ],
          "outcomeIds": [
            "microservices.outcome.boundaries"
          ]
        },
        {
          "id": "sys.gateway-discovery",
          "title": "Gateway và service discovery giải quyết hai ranh giới định tuyến khác nhau",
          "explanation": "API Gateway cung cấp entry point cho client và có thể định tuyến/cross-cutting policy; không nên gom toàn bộ nghiệp vụ hoặc trở thành điểm duy nhất không thể mở rộng. Service discovery tìm instance/service endpoint thay đổi theo môi trường; registration/health và authorization vẫn là trách nhiệm riêng. Chọn gateway/discovery theo topology và failure mode, không mặc định một sản phẩm tự giải quyết identity, health, retry và service ownership.",
          "sourceIds": [
            "enrich.p3.aws.api-gateway",
            "enrich.p3.consul.discovery"
          ],
          "outcomeIds": [
            "microservices.outcome.boundaries"
          ]
        }
      ],
      "sourceIds": [
        "src.official.martin-fowler-microservices",
        "enrich.p3.fowler.bounded-context",
        "enrich.p3.aws.api-gateway",
        "enrich.p3.consul.discovery"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.martin-fowler-microservices",
          "supports": "Mỗi microservice phải là chủ sở hữu duy nhất đối với kho dữ liệu của nó; Saga thay thế giao dịch hai pha (2PC) bằng một chuỗi các giao dịch cục bộ độc lập",
          "coreIdeaIds": [
            "sys.database-per-service",
            "sys.saga-pattern"
          ]
        },
        {
          "sourceId": "enrich.p3.fowler.bounded-context",
          "supports": "Bounded contexts and explicit model boundaries",
          "coreIdeaIds": [
            "sys.bounded-contexts"
          ]
        },
        {
          "sourceId": "enrich.p3.aws.api-gateway",
          "supports": "Gateway entry point capabilities and limits",
          "coreIdeaIds": [
            "sys.gateway-discovery"
          ]
        },
        {
          "sourceId": "enrich.p3.consul.discovery",
          "supports": "Service registration, lookup and discovery limits",
          "coreIdeaIds": [
            "sys.gateway-discovery"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "microservices-architecture.review.01",
          "prompt": "Hai service truy vấn trực tiếp bảng dữ liệu của nhau. Ranh giới nào đã bị phá vỡ?",
          "answer": "Mỗi service sở hữu dữ liệu miền của mình; service khác dùng API hoặc sự kiện đã công bố thay vì phụ thuộc bảng nội bộ.",
          "explanation": "Truy cập chéo khiến thay đổi schema của một service có thể làm hỏng service kia.",
          "coreIdeaIds": [
            "sys.database-per-service"
          ]
        },
        {
          "id": "microservices-architecture.review.02",
          "prompt": "Đơn hàng đã giữ chỗ hàng tồn nhưng thanh toán thất bại. Saga nên làm gì?",
          "answer": "Chạy bước bù trừ giải phóng hàng theo cách lặp lại an toàn, đồng thời lưu trạng thái để thử lại hoặc phục hồi.",
          "explanation": "Bù trừ là hành động nghiệp vụ mới, không phải rollback nguyên tử của cả chuỗi.",
          "coreIdeaIds": [
            "sys.saga-pattern"
          ]
        },
        {
          "id": "microservices-architecture.review.03",
          "prompt": "Một service cập nhật hai bảng trong cùng cơ sở dữ liệu của nó. Có cần Saga không?",
          "answer": "Không; dùng transaction cục bộ trong cơ sở dữ liệu do service đó sở hữu.",
          "explanation": "Saga dành cho quy trình trải qua nhiều owner độc lập.",
          "coreIdeaIds": [
            "sys.saga-pattern"
          ]
        },
        {
          "id": "microservices-architecture.review.04",
          "prompt": "Consumer nhận cùng một sự kiện hai lần. Bất biến nào ngăn tác dụng phụ bị lặp?",
          "answer": "Xử lý idempotent bằng khóa sự kiện/nghiệp vụ ổn định và lưu kết quả đã xử lý.",
          "explanation": "Giao nhận có thể lặp nên consumer phải nhận diện lần xử lý lại.",
          "coreIdeaIds": [
            "sys.saga-pattern"
          ]
        },
        {
          "id": "microservices-architecture.review.05",
          "prompt": "Database-per-service gây ra đánh đổi gì?",
          "answer": "Truy vấn xuyên service và transaction nguyên tử nhiều miền khó hơn; cần ghép qua API/sự kiện hoặc read model và chấp nhận độ trễ nhất quán đã thiết kế.",
          "explanation": "Quyền sở hữu độc lập giảm ghép chặt nhưng làm truy vấn liên miền phức tạp hơn.",
          "coreIdeaIds": [
            "sys.database-per-service"
          ]
        },
        {
          "id": "microservices-architecture.review.boundary",
          "prompt": "Hai team dùng từ “Account” với quy tắc và vòng đời khác nhau. Có nên ép vào một shared model?",
          "answer": "Không mặc định; xác định bounded context và mô hình tích hợp rõ trước khi chọn service boundary.",
          "explanation": "Một thuật ngữ có thể mang ý nghĩa khác nhau giữa các miền.",
          "coreIdeaIds": [
            "sys.bounded-contexts"
          ]
        },
        {
          "id": "microservices-architecture.review.routing",
          "prompt": "Gateway biết URL public nhưng instance backend thay đổi theo deploy. Cơ chế nào giải quyết việc tìm instance?",
          "answer": "Service discovery/registry cung cấp endpoint hiện hành; gateway và discovery vẫn là hai trách nhiệm khác nhau.",
          "explanation": "Entry routing và tra cứu service instance không cùng một chức năng.",
          "coreIdeaIds": [
            "sys.gateway-discovery"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Khi dịch vụ thanh toán cần dữ liệu kho, nó gọi hợp đồng của dịch vụ tồn kho thay vì đọc thẳng bảng nội bộ."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Nếu thanh toán lỗi sau khi giữ chỗ hàng, tiến trình bù phải có trạng thái lưu bền để phục hồi sau timeout."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiến trúc Microservices và Thiết kế hướng Miền (Domain-Driven Design)",
      "sourceIds": [
        "src.official.martin-fowler-microservices",
        "enrich.p3.fowler.bounded-context",
        "enrich.p3.aws.api-gateway",
        "enrich.p3.consul.discovery"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "ml-feature-engineering",
    "title": "Kỹ thuật Đặc trưng và Đánh giá Mô hình Học máy với Scikit-Learn",
    "summary": "Chuẩn bị dữ liệu huấn luyện chất lượng cao: mã hóa One-Hot, chuẩn hóa tỷ lệ, xử lý dữ liệu khuyết thiếu và đánh giá đa chỉ số.",
    "content": {
      "scope": "Scikit-learn, Feature Engineering, StandardScaler, OneHotEncoder, Train-Test Split, Cross-Validation, Precision, Recall, F1, ROC-AUC.",
      "inScope": [
        "Xử lý giá trị bị khuyết và loại bỏ ngoại lai",
        "Mã hóa biến phân loại với One-Hot Encoding",
        "Chuẩn hóa thang đo đặc trưng với StandardScaler và MinMaxScaler",
        "Đánh giá mô hình mất cân bằng dữ liệu bằng Precision, Recall, F1-score và đường cong ROC-AUC"
      ],
      "outOfScope": [
        "Huấn luyện mô hình Deep Learning hàng tỷ tham số."
      ],
      "outcomes": [
        {
          "id": "ml-features.outcome.pipeline",
          "description": "Xây dựng Scikit-Learn Pipeline tự động hóa tiền xử lý dữ liệu ngăn ngừa hiện tượng rò rỉ thông tin (Data Leakage)."
        },
        {
          "id": "ml-features.outcome.evaluation",
          "description": "Chọn metric theo chi phí false positive/false negative, cân bằng lớp, ngưỡng vận hành và mục tiêu nghiệp vụ; không có một metric tối ưu cho mọi bài toán."
        }
      ],
      "coreIdeas": [
        {
          "id": "ml.data-leakage-prevention",
          "title": "Không bao giờ chuẩn hóa dữ liệu dựa trên toàn bộ tập dữ liệu trước khi chia tập kiểm tra",
          "explanation": "Chia dữ liệu trước, rồi đặt chuẩn hóa/imputation/chọn đặc trưng trong pipeline để mỗi fold chỉ fit trên phần train của fold đó. Sau khi chọn cấu hình bằng validation, có thể fit pipeline cuối trên dữ liệu phát triển đã cho phép và đánh giá một lần trên test khóa kín. Fit scaler trước split truyền thống trị từ validation/test vào train và làm kết quả lạc quan.",
          "sourceIds": [
            "src.official.scikit-learn"
          ],
          "outcomeIds": [
            "ml-features.outcome.pipeline"
          ]
        },
        {
          "id": "ml.precision-recall-tradeoff",
          "title": "Độ chính xác tổng thể (Accuracy) là chỉ số đánh lừa trong bài toán mất cân bằng",
          "explanation": "Với 99% giao dịch bình thường, mô hình luôn dự đoán “bình thường” đạt accuracy 99% nhưng recall gian lận bằng 0. Precision trả lời “trong cảnh báo, bao nhiêu cảnh báo đúng”; recall trả lời “bao nhiêu gian lận được phát hiện”. Báo cả hai cùng confusion matrix và chọn threshold theo chi phí xử lý/cơ hội bỏ lọt, không coi một metric là tối ưu cho mọi bên.",
          "sourceIds": [
            "src.official.scikit-learn"
          ],
          "outcomeIds": [
            "ml-features.outcome.evaluation"
          ]
        }
      ],
      "sourceIds": [
        "src.official.scikit-learn"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.scikit-learn",
          "supports": "Không bao giờ chuẩn hóa dữ liệu dựa trên toàn bộ tập dữ liệu trước khi chia tập kiểm tra; Độ chính xác tổng thể (Accuracy) là chỉ số đánh lừa trong bài toán mất cân bằng",
          "coreIdeaIds": [
            "ml.data-leakage-prevention",
            "ml.precision-recall-tradeoff"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "ml-feature-engineering.review.01",
          "prompt": "Scaler được fit trước khi chạy cross-validation. Thông tin nào đã rò rỉ?",
          "answer": "Thống kê của fold validation đã lọt vào huấn luyện; đặt tiền xử lý trong pipeline để mỗi fold chỉ fit trên phần train.",
          "explanation": "Mọi thống kê học từ dữ liệu phải tính riêng trong từng fold.",
          "coreIdeaIds": [
            "ml.data-leakage-prevention"
          ]
        },
        {
          "id": "ml-feature-engineering.review.02",
          "prompt": "Gian lận chiếm 1%; mô hình đạt accuracy 99% nhưng không phát hiện giao dịch nào. Chỉ số nào phơi bày thất bại?",
          "answer": "Recall bằng 0; xem thêm confusion matrix, precision và chi phí của hai loại lỗi.",
          "explanation": "Accuracy cao chỉ phản ánh lớp bình thường chiếm đa số.",
          "coreIdeaIds": [
            "ml.precision-recall-tradeoff"
          ]
        },
        {
          "id": "ml-feature-engineering.review.03",
          "prompt": "Vì sao không dùng tập test để chọn ngưỡng xác suất?",
          "answer": "Chọn lặp lại trên test làm điểm số lạc quan; chọn ngưỡng bằng validation rồi đánh giá cuối trên test.",
          "explanation": "Test cần độc lập khỏi các quyết định chọn cấu hình.",
          "coreIdeaIds": [
            "ml.data-leakage-prevention"
          ]
        },
        {
          "id": "ml-feature-engineering.review.04",
          "prompt": "Hai dòng của cùng một người rơi vào train và test. Rủi ro nào xuất hiện?",
          "answer": "Thông tin tương quan theo danh tính có thể rò giữa hai tập; nếu triển khai trên người chưa gặp, hãy chia nhóm theo người.",
          "explanation": "Chia theo dòng không mô phỏng được tình huống gặp đối tượng mới.",
          "coreIdeaIds": [
            "ml.data-leakage-prevention"
          ]
        },
        {
          "id": "ml-feature-engineering.review.05",
          "prompt": "Imputer được fit trên toàn bộ dữ liệu trước khi chia. Chỉ dùng cột feature có đủ an toàn không?",
          "answer": "Không; phân phối feature của test vẫn ảnh hưởng phép biến đổi. Chỉ fit imputer trên train.",
          "explanation": "Không dùng nhãn vẫn có thể rò thống kê từ tập đánh giá.",
          "coreIdeaIds": [
            "ml.data-leakage-prevention"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Trong cross-validation, scaler được fit riêng trên fold train rồi áp dụng lên fold validation tương ứng."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Nếu một khách hàng có nhiều giao dịch, hãy giữ các dòng của họ cùng một fold khi đánh giá người dùng mới."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kỹ thuật Đặc trưng và Đánh giá Mô hình Học máy với Scikit-Learn",
      "sourceIds": [
        "src.official.scikit-learn"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "mlops-lifecycle",
    "title": "Vòng đời MLOps: Theo dõi Thử nghiệm, Quản lý Phiên bản Mô hình và Triển khai",
    "summary": "Đưa mô hình máy học từ sổ tay nghiên cứu vào vận hành sản xuất: MLflow, Model Registry, phát hiện suy giảm dữ liệu (Data Drift) và giám sát hiệu năng.",
    "content": {
      "scope": "MLOps, MLflow tracking, Model Registry, Data Drift, Concept Drift, Model Serving latency, Canary deployment.",
      "inScope": [
        "Ghi log các siêu tham số và chỉ số thử nghiệm tự động",
        "Quản lý phiên bản và trạng thái mô hình (Staging, Production) qua Model Registry",
        "Phát hiện hiện tượng trôi dạt dữ liệu (Data Drift) khi môi trường thực tế thay đổi",
        "Đóng gói mô hình thành dịch vụ REST API có độ trễ thấp"
      ],
      "outOfScope": [
        "Thiết kế cụm máy chủ siêu máy tính phân tán TPU."
      ],
      "outcomes": [
        {
          "id": "mlops.outcome.registry",
          "description": "Quản lý phiên bản, artifact, lineage và rollback model; ghi cấu hình/môi trường cần thiết để so sánh hoặc tái tạo thử nghiệm."
        },
        {
          "id": "mlops.outcome.drift",
          "description": "Thiết lập hệ thống cảnh báo sớm khi phân phối dữ liệu đầu vào thực tế lệch pha so với dữ liệu huấn luyện ban đầu."
        },
        {
          "id": "mlops.outcome.tracking",
          "description": "Ghi và tra cứu runs, metric, artifact và lineage để so sánh thử nghiệm."
        }
      ],
      "coreIdeas": [
        {
          "id": "mlops.reproducibility",
          "title": "Lineage và khả năng tái lập thử nghiệm",
          "explanation": "Khả năng tái lập giúp điều tra và so sánh thử nghiệm. Ghi phiên bản mã, tham chiếu bất biến tới dữ liệu, cấu hình, dependency và môi trường; giữ artifact, metric và lineage. Các thông tin này hỗ trợ tái tạo nhưng không luôn bảo đảm kết quả giống từng bit do phần cứng hoặc phép toán không xác định. Không ghi credential vào log.",
          "sourceIds": [
            "enrich.p3.mlflow.tracking",
            "src.official.scikit-learn"
          ],
          "outcomeIds": [
            "mlops.outcome.registry"
          ]
        },
        {
          "id": "mlops.silent-degradation",
          "title": "Mô hình học máy hỏng hóc một cách âm thầm (Silent failure) chứ không báo lỗi sập server",
          "explanation": "API có thể tiếp tục trả 200 trong khi dự đoán mất chất lượng. Theo dõi độ trễ/lỗi kỹ thuật riêng với phân phối đầu vào, phân bố prediction và metric có nhãn đến trễ; cảnh báo cần chỉ rõ cửa sổ, phân khúc và ngưỡng. Feature drift chỉ kích hoạt điều tra, không tự chứng minh concept drift hay authorize tự động deploy mô hình mới. Pipeline preprocessing cần được áp dụng nhất quán khi train và serve; drift/quality monitoring vẫn cần metric, log và nhãn production riêng, vì scikit-learn pipeline tự nó không phát cảnh báo vận hành.",
          "sourceIds": [
            "enrich.p3.mlflow.registry",
            "enrich.p3.mlflow.serving",
            "enrich.p3.argo.canary",
            "src.official.scikit-learn"
          ],
          "outcomeIds": [
            "mlops.outcome.drift"
          ]
        },
        {
          "id": "mlops.experiment-tracking",
          "title": "Theo dõi thử nghiệm bằng runs và artifacts",
          "explanation": "Mỗi run ghi tham số, metric, artifact và metadata để so sánh các thử nghiệm cùng quy trình đánh giá; đặt tên/nhãn giúp tìm run liên quan. Tracking ghi nhận bằng chứng, không bảo đảm dữ liệu đầu vào bất biến hay phép tính tái lập nếu không lưu lineage và môi trường.",
          "sourceIds": [
            "enrich.p3.mlflow.tracking"
          ],
          "outcomeIds": [
            "mlops.outcome.tracking"
          ]
        },
        {
          "id": "mlops.registry-serving",
          "title": "Registry, serving và rollout có kiểm soát",
          "explanation": "Registry quản lý phiên bản, lineage và alias để deployment tham chiếu artifact cụ thể; trạng thái registry tự nó không phê duyệt phát hành. Serving cần theo dõi lỗi, độ trễ và chất lượng dự đoán; canary tăng traffic theo giai đoạn và chỉ tiếp tục khi health checks cùng phân tích đạt tiêu chí, với khả năng rollback.",
          "sourceIds": [
            "enrich.p3.mlflow.registry",
            "enrich.p3.mlflow.serving",
            "enrich.p3.argo.canary"
          ],
          "outcomeIds": [
            "mlops.outcome.registry",
            "mlops.outcome.drift"
          ]
        }
      ],
      "sourceIds": [
        "src.official.scikit-learn",
        "enrich.p3.mlflow.tracking",
        "enrich.p3.mlflow.registry",
        "enrich.p3.mlflow.serving",
        "enrich.p3.argo.canary"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.scikit-learn",
          "supports": "Reusing fitted preprocessing and estimator steps as a pipeline; this does not provide production drift alerts.",
          "coreIdeaIds": [
            "mlops.reproducibility",
            "mlops.silent-degradation"
          ]
        },
        {
          "sourceId": "enrich.p3.mlflow.tracking",
          "supports": "Theo dõi run, tham số, metric và artifacts",
          "coreIdeaIds": [
            "mlops.reproducibility",
            "mlops.experiment-tracking"
          ]
        },
        {
          "sourceId": "enrich.p3.mlflow.registry",
          "supports": "Phiên bản, alias và lineage trong Model Registry",
          "coreIdeaIds": [
            "mlops.silent-degradation",
            "mlops.registry-serving"
          ]
        },
        {
          "sourceId": "enrich.p3.mlflow.serving",
          "supports": "Triển khai và serving model",
          "coreIdeaIds": [
            "mlops.silent-degradation",
            "mlops.registry-serving"
          ]
        },
        {
          "sourceId": "enrich.p3.argo.canary",
          "supports": "Rollout canary theo giai đoạn",
          "coreIdeaIds": [
            "mlops.registry-serving"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "mlops-lifecycle.review.01",
          "prompt": "Artifact mô hình có metric nhưng không có phiên bản dữ liệu. Có thể tái lập lần huấn luyện không?",
          "answer": "Không đáng tin; cần lưu tham chiếu dữ liệu bất biến, mã, cấu hình, dependency và môi trường chạy.",
          "explanation": "Cùng mã nhưng khác dữ liệu hoặc môi trường vẫn có thể cho kết quả khác.",
          "coreIdeaIds": [
            "mlops.reproducibility",
            "mlops.experiment-tracking"
          ]
        },
        {
          "id": "mlops-lifecycle.review.02",
          "prompt": "API vẫn trả 200 nhưng độ chính xác nghiệp vụ giảm. Thiếu lớp giám sát nào?",
          "answer": "Theo dõi chất lượng theo nhóm khi nhãn đến; chỉ số sẵn sàng API không đo được ích lợi của dự đoán.",
          "explanation": "Tình trạng kỹ thuật khỏe không đồng nghĩa dự đoán còn hữu ích.",
          "coreIdeaIds": [
            "mlops.silent-degradation"
          ]
        },
        {
          "id": "mlops-lifecycle.review.03",
          "prompt": "Cố định seed có bảo đảm trọng số giống từng bit giữa các GPU không?",
          "answer": "Không; phần cứng, thư viện và phép toán không xác định có thể tạo kết quả khác. Hãy ghi môi trường và giới hạn tái lập.",
          "explanation": "Seed chỉ kiểm soát một phần nguồn ngẫu nhiên, không chuẩn hóa toàn bộ phép tính.",
          "coreIdeaIds": [
            "mlops.reproducibility"
          ]
        },
        {
          "id": "mlops-lifecycle.review.04",
          "prompt": "Registry báo ứng viên đã qua validation. Mô hình tự động được phép lên production chưa?",
          "answer": "Chưa; cần quy trình phê duyệt, đánh giá tác động và kiểm soát triển khai rõ ràng.",
          "explanation": "Validation là bằng chứng kỹ thuật, không tự thay quyết định phát hành.",
          "coreIdeaIds": [
            "mlops.registry-serving"
          ]
        },
        {
          "id": "mlops-lifecycle.review.05",
          "prompt": "Không được lưu loại bí mật nào trong tham số thí nghiệm?",
          "answer": "Thông tin xác thực và API key; chỉ lưu tham chiếu an toàn, đồng thời che chúng khỏi log và artifact.",
          "explanation": "Metadata thí nghiệm không phải nơi cất credential.",
          "coreIdeaIds": [
            "mlops.reproducibility"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Để dựng lại mô hình được duyệt, nhóm lấy đúng snapshot dữ liệu, commit mã và cấu hình gắn với artifact."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Dashboard API vẫn xanh trong lúc kết quả dự đoán suy giảm; cần theo dõi nhãn và chất lượng theo phân khúc."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Vòng đời MLOps: Theo dõi Thử nghiệm, Quản lý Phiên bản Mô hình và Triển khai",
      "sourceIds": [
        "src.official.scikit-learn",
        "enrich.p3.mlflow.tracking",
        "enrich.p3.mlflow.registry",
        "enrich.p3.mlflow.serving",
        "enrich.p3.argo.canary"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "mlops-monitoring-drift",
    "title": "MLOps: Giám sát Mô hình, Data Drift & Tái huấn luyện Tự động",
    "summary": "Giám sát suy thoái hiệu năng mô hình AI trong sản xuất: Phát hiện Data Drift, Concept Drift và kích hoạt quy trình tự động huấn luyện lại.",
    "content": {
      "scope": "Kiểm định thống kê độ lệch dữ liệu (KS test, Wasserstein distance, PSI), Giám sát độ trễ và lỗi, Pipeline tự động tái huấn luyện.",
      "inScope": [
        "Thu thập và phân tích phân phối dữ liệu đầu vào thực tế so với tập dữ liệu huấn luyện",
        "Phát hiện sớm Data Drift và Concept Drift bằng các kiểm định thống kê chuyên dụng",
        "Thiết lập cảnh báo và luồng tự động trigger tái huấn luyện mô hình khi chất lượng suy giảm"
      ],
      "outOfScope": [
        "Thiết kế kiến trúc vi mạch bán dẫn chuyên dụng cho AI"
      ],
      "outcomes": [
        {
          "id": "mlops-monitoring-drift.out.1",
          "description": "Duy trì độ chính xác và tin cậy của các mô hình Machine Learning khi môi trường kinh doanh thực tế thay đổi."
        },
        {
          "id": "mlops-monitoring-drift.out.2",
          "description": "Tự động hóa chu kỳ vận hành mô hình khép kín từ giám sát đến cập nhật phiên bản mới."
        },
        {
          "id": "mlops.outcome.retraining-gates",
          "description": "Đánh giá ứng viên model qua dữ liệu, metric, policy và rollout có gate trước promotion."
        }
      ],
      "coreIdeas": [
        {
          "id": "mlops-monitoring-drift.idea.drift",
          "title": "Hiện tượng Data & Concept Drift",
          "explanation": "Data drift là thay đổi phân phối feature; concept drift là thay đổi quan hệ giữa feature và target. Một chỉ số phân phối tăng không chứng minh model utility đã giảm, còn chất lượng có thể giảm mà phân phối biên trông ổn định. So sánh theo thời gian/nhóm với baseline, kiểm tra chất lượng nguồn và đối chiếu nhãn thực khi có.",
          "sourceIds": [
            "src.official.mlflow"
          ],
          "outcomeIds": [
            "mlops-monitoring-drift.out.1"
          ]
        },
        {
          "id": "mlops-monitoring-drift.idea.monitoring",
          "title": "Giám sát thống kê liên tục",
          "explanation": "Theo dõi feature, prediction, lỗi kỹ thuật và metric có nhãn theo cùng định nghĩa, cửa sổ và phân khúc. KS hai mẫu so sánh phân phối liên tục theo CDF, còn Wasserstein đo khoảng cách phân phối theo đơn vị feature; cả hai nhạy với cỡ mẫu, scale và chọn feature. PSI so sánh histogram đã chia bin. Không phép đo drift nào tự chứng minh utility giảm; xác minh cảnh báo với dữ liệu nguồn và nhãn thực.",
          "sourceIds": [
            "src.official.mlflow",
            "enrich.p3.scipy.ks-test",
            "enrich.p3.scipy.wasserstein"
          ],
          "outcomeIds": [
            "mlops-monitoring-drift.out.2"
          ]
        },
        {
          "id": "mlops-monitoring-drift.idea.retraining-gates",
          "title": "Tái huấn luyện là pipeline có gate, không phải phản xạ theo ngưỡng drift",
          "explanation": "Tín hiệu drift có thể mở run huấn luyện ứng viên, nhưng trước khi promote cần kiểm tra chất lượng dữ liệu/nhãn, leakage, metric theo phân khúc, so sánh baseline, kiểm thử và phê duyệt theo policy. Đăng ký artifact/lineage, triển khai canary có health/quality gate và rollback đã thử. Tự động hóa các bước lặp lại được; không tự coi PSI/KS vượt ngưỡng là quyết định release.",
          "sourceIds": [
            "src.official.mlflow",
            "enrich.p3.mlflow.tracking",
            "enrich.p3.mlflow.registry",
            "enrich.p3.argo.canary"
          ],
          "outcomeIds": [
            "mlops.outcome.retraining-gates"
          ]
        }
      ],
      "sourceIds": [
        "src.official.mlflow",
        "enrich.p3.scipy.ks-test",
        "enrich.p3.scipy.wasserstein",
        "enrich.p3.mlflow.tracking",
        "enrich.p3.mlflow.registry",
        "enrich.p3.argo.canary"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.mlflow",
          "supports": "Hiện tượng Data & Concept Drift; Giám sát thống kê liên tục",
          "coreIdeaIds": [
            "mlops-monitoring-drift.idea.drift",
            "mlops-monitoring-drift.idea.monitoring"
          ]
        },
        {
          "sourceId": "enrich.p3.scipy.ks-test",
          "supports": "KS two-sample distribution comparison and its limits",
          "coreIdeaIds": [
            "mlops-monitoring-drift.idea.monitoring"
          ]
        },
        {
          "sourceId": "enrich.p3.scipy.wasserstein",
          "supports": "Wasserstein distance and feature-scale interpretation",
          "coreIdeaIds": [
            "mlops-monitoring-drift.idea.monitoring"
          ]
        },
        {
          "sourceId": "enrich.p3.mlflow.registry",
          "supports": "Model versioning and promotion workflow",
          "coreIdeaIds": [
            "mlops-monitoring-drift.idea.retraining-gates"
          ]
        },
        {
          "sourceId": "enrich.p3.argo.canary",
          "supports": "Canary analysis and guarded traffic rollout",
          "coreIdeaIds": [
            "mlops-monitoring-drift.idea.retraining-gates"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "mlops-monitoring-drift.review.01",
          "prompt": "PSI tăng sau khi thêm kênh tiếp thị mới nhưng nhãn chưa đến. Có thể kết luận điều gì?",
          "answer": "Phân phối đầu vào đã đổi; chỉ dấu này chưa chứng minh chất lượng dự đoán giảm.",
          "explanation": "PSI so sánh phân phối feature, không đo utility khi chưa có nhãn.",
          "coreIdeaIds": [
            "mlops-monitoring-drift.idea.drift"
          ]
        },
        {
          "id": "mlops-monitoring-drift.review.02",
          "prompt": "Nhãn đến trễ hai tuần. Giám sát chất lượng nên so sánh thế nào cho công bằng?",
          "answer": "Nhóm dự đoán theo ngày ra quyết định, so với cùng cửa sổ nhận nhãn và báo tỷ lệ nhãn còn thiếu.",
          "explanation": "Nếu bỏ qua độ trễ/thiếu nhãn, cohort mới trông kém hoặc tốt giả tạo.",
          "coreIdeaIds": [
            "mlops-monitoring-drift.idea.monitoring"
          ]
        },
        {
          "id": "mlops-monitoring-drift.review.03",
          "prompt": "Phân phối feature ổn định nhưng precision giảm. Khái niệm nào có thể giải thích?",
          "answer": "Quan hệ giữa feature và target có thể đổi (concept drift), dù phân phối biên của feature không đổi rõ.",
          "explanation": "Chỉ kiểm tra feature drift có thể bỏ sót thay đổi cơ chế sinh nhãn.",
          "coreIdeaIds": [
            "mlops-monitoring-drift.idea.drift"
          ]
        },
        {
          "id": "mlops-monitoring-drift.review.04",
          "prompt": "PSI vượt ngưỡng ở feature ít ảnh hưởng. Có nên tự huấn luyện lại mô hình?",
          "answer": "Không; coi ngưỡng là tín hiệu điều tra, xác nhận chất lượng dữ liệu và utility trên nhãn trước.",
          "explanation": "Ngưỡng thống kê không phải quy tắc tái huấn luyện phổ quát.",
          "coreIdeaIds": [
            "mlops-monitoring-drift.idea.monitoring"
          ]
        },
        {
          "id": "mlops-monitoring-drift.review.05",
          "prompt": "Bộ phân tích upstream bắt đầu đổi giá trị thiếu thành 0. Đây là drift dữ liệu hay lỗi nguồn?",
          "answer": "Trước tiên điều tra lỗi chất lượng/nguồn; phân biệt thay đổi dữ liệu thật với instrumentation bị hỏng.",
          "explanation": "Phân phối bất thường có thể do pipeline sai chứ không phải hành vi người dùng đổi.",
          "coreIdeaIds": [
            "mlops-monitoring-drift.idea.drift"
          ]
        },
        {
          "id": "mlops-monitoring-drift.review.retraining",
          "prompt": "Một batch mới vượt ngưỡng KS. Điều kiện nào cần có trước khi promotion model tự động?",
          "answer": "Ứng viên phải qua kiểm tra dữ liệu, metric/segment so với baseline, policy approval và canary gate; drift chỉ kích hoạt đánh giá.",
          "explanation": "Thống kê phân phối không thay thế đánh giá utility và kiểm soát phát hành.",
          "coreIdeaIds": [
            "mlops-monitoring-drift.idea.retraining-gates"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Kênh quảng cáo mới làm PSI tăng; cảnh báo yêu cầu kiểm tra dữ liệu và chờ nhãn trước khi kết luận chất lượng giảm."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Nhãn đến trễ được ghép theo ngày quyết định, không so lẫn các lứa có thời gian trưởng thành khác nhau."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "MLOps: Giám sát Mô hình, Data Drift & Tái huấn luyện Tự động",
      "sourceIds": [
        "src.official.mlflow",
        "enrich.p3.scipy.ks-test",
        "enrich.p3.scipy.wasserstein",
        "enrich.p3.mlflow.tracking",
        "enrich.p3.mlflow.registry",
        "enrich.p3.argo.canary"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "mobile-cross-platform-core",
    "title": "Phát triển Ứng dụng Di động Đa nền tảng: Kiến trúc React Native và Flutter",
    "summary": "Nắm mô hình hiển thị và vòng đời của React Native/Flutter, cùng các đánh đổi khi tích hợp giao diện và API riêng của từng nền tảng.",
    "content": {
      "scope": "React Native (Fabric architecture, TurboModules), Flutter (Dart, Skia/Impeller engine, Widget tree), Responsive mobile UI, Platform-specific code.",
      "inScope": [
        "Hiểu cách React Native giao tiếp với các thành phần Native của iOS và Android",
        "Mô hình cây Widget trong Flutter và cơ chế Stateless/Stateful",
        "Tối ưu hóa danh sách cuộn mượt mà (FlatList) không bị giật lag",
        "Xử lý các tính năng đặc thù nền tảng (Permissions, Camera, Geolocation)"
      ],
      "outOfScope": [
        "Viết ứng dụng hệ điều hành nhúng trên ô tô Android Auto."
      ],
      "outcomes": [
        {
          "id": "mobile.outcome.cross-platform",
          "description": "Thiết kế ứng dụng iOS/Android dùng chung phần logic phù hợp, xử lý khác biệt tích hợp và vòng đời nền tảng; đo hiệu năng trên thiết bị đích."
        },
        {
          "id": "mobile.outcome.performance",
          "description": "Đo ngân sách khung hình và điểm nghẽn render trên thiết bị đích; xét thêm phục hồi vòng đời khi hệ điều hành tạm dừng hoặc thu hồi tài nguyên."
        }
      ],
      "coreIdeas": [
        {
          "id": "mobile.native-rendering",
          "title": "Mô hình giao diện khác nhau giữa React Native và Flutter",
          "explanation": "React Native dùng renderer và host components để kết nối UI với nền tảng native; Flutter dùng framework và engine riêng để vẽ giao diện nhất quán trên các nền tảng. Hai mô hình đều có trade-off về tích hợp platform, fidelity và cập nhật; không thể khái quát rằng cả hai đều render widget native. React Native reuses React’s component model while providing native platform integration; Flutter’s framework/engine is distinct, so shared programming model does not imply the same renderer.",
          "sourceIds": [
            "enrich.p3.react-native.architecture",
            "enrich.p3.flutter.architecture",
            "src.official.react"
          ],
          "outcomeIds": [
            "mobile.outcome.cross-platform"
          ]
        },
        {
          "id": "mobile.lifecycle-background",
          "title": "Ứng dụng di động phải thích nghi với việc bị hệ điều hành tạm dừng hoặc thu hồi RAM bất cứ lúc nào",
          "explanation": "Hệ điều hành có thể pause, thu hồi process hoặc kết thúc ứng dụng nền mà không cho thời gian lưu mọi trạng thái. Lưu tiến độ quan trọng theo các mốc hợp lý và phục hồi từ dữ liệu bền vững; tránh ghi quá thường xuyên hoặc lưu bí mật không mã hóa. Lifecycle callback giúp phản ứng khi app background, nhưng không thay thế autosave bền vững. On app background/foreground transitions, pause or resume platform work and clean up React effects/subscriptions so stale timers or listeners do not survive the screen lifecycle.",
          "sourceIds": [
            "src.official.react"
          ],
          "outcomeIds": [
            "mobile.outcome.cross-platform",
            "mobile.outcome.performance"
          ]
        },
        {
          "id": "mobile.performance-budget",
          "title": "Đo hiệu năng giao diện trên thiết bị mục tiêu",
          "explanation": "Ngân sách mỗi frame phụ thuộc tần số refresh: khoảng 16,7 ms ở 60 Hz và ngắn hơn ở màn hình tần số cao. Profile JS/UI thread và rendering trên thiết bị mục tiêu để phân biệt tính toán, layout, hình ảnh và bridge/platform work; benchmark debug build hoặc một thiết bị không đại diện không đủ kết luận. Tối ưu điểm nghẽn đã đo và kiểm tra lại trải nghiệm cùng độ chính xác.",
          "sourceIds": [
            "enrich.p3.react-native.performance",
            "enrich.p3.flutter.performance"
          ],
          "outcomeIds": [
            "mobile.outcome.performance"
          ]
        }
      ],
      "sourceIds": [
        "src.official.react",
        "enrich.p3.react-native.architecture",
        "enrich.p3.flutter.architecture",
        "enrich.p3.react-native.performance",
        "enrich.p3.flutter.performance"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.react",
          "supports": "React component/effect model for UI composition and cleanup of subscriptions; platform lifecycle events still come from native integration.",
          "coreIdeaIds": [
            "mobile.native-rendering",
            "mobile.lifecycle-background"
          ]
        },
        {
          "sourceId": "enrich.p3.react-native.architecture",
          "supports": "Renderer và giao tiếp native của React Native",
          "coreIdeaIds": [
            "mobile.native-rendering"
          ]
        },
        {
          "sourceId": "enrich.p3.flutter.architecture",
          "supports": "Framework, engine và embedder của Flutter",
          "coreIdeaIds": [
            "mobile.native-rendering"
          ]
        },
        {
          "sourceId": "enrich.p3.react-native.performance",
          "supports": "Profiling JS/UI threads on target devices",
          "coreIdeaIds": [
            "mobile.performance-budget"
          ]
        },
        {
          "sourceId": "enrich.p3.flutter.performance",
          "supports": "Flutter rendering profiling and frame performance",
          "coreIdeaIds": [
            "mobile.performance-budget"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "mobile-cross-platform-core.review.01",
          "prompt": "React Native và Flutter đều được gọi là đa nền tảng. Chúng cùng hiển thị điều khiển native theo một cách chứ?",
          "answer": "Không. React Native ánh xạ component tới thành phần native; Flutter thường tự vẽ cây widget bằng engine. Hãy so yêu cầu tích hợp nền tảng.",
          "explanation": "Cả hai chia sẻ logic/UI nhưng mô hình kết xuất và cầu nối hệ điều hành khác nhau.",
          "coreIdeaIds": [
            "mobile.native-rendering"
          ]
        },
        {
          "id": "mobile-cross-platform-core.review.02",
          "prompt": "Ứng dụng bị đưa xuống nền khi biểu mẫu còn dang dở. Callback vòng đời có đủ để giữ dữ liệu không?",
          "answer": "Không; lưu bản nháp quan trọng bền vững và khôi phục sau khi process được tạo lại.",
          "explanation": "Hệ điều hành có thể kết thúc process mà không cho callback cuối để lưu.",
          "coreIdeaIds": [
            "mobile.lifecycle-background"
          ]
        },
        {
          "id": "mobile-cross-platform-core.review.03",
          "prompt": "Plugin camera cần thiết đã ngừng bảo trì trên một hệ điều hành đích. Cần cân nhắc gì?",
          "answer": "Hỗ trợ nền tảng, quyền truy cập và trách nhiệm nâng cấp plugin có thể quan trọng hơn mức tái sử dụng mã.",
          "explanation": "Plugin lỗi thời có thể làm lựa chọn đa nền tảng không còn khả thi.",
          "coreIdeaIds": [
            "mobile.native-rendering"
          ]
        },
        {
          "id": "mobile-cross-platform-core.review.04",
          "prompt": "Lưu mọi phím bấm bảo vệ dữ liệu nhưng tốn pin. Cần cân bằng thế nào?",
          "answer": "Dùng checkpoint có giới hạn hoặc debounce theo rủi ro mất dữ liệu và chi phí lưu.",
          "explanation": "Tần suất ghi cân bằng độ bền của bản nháp với tài nguyên thiết bị.",
          "coreIdeaIds": [
            "mobile.lifecycle-background"
          ]
        },
        {
          "id": "mobile-cross-platform-core.review.05",
          "prompt": "Giao diện trông giống native có chứng minh ứng dụng không dùng WebView không?",
          "answer": "Không; cần kiểm tra kiến trúc kết xuất và plugin thực tế.",
          "explanation": "Diện mạo không xác định công nghệ hiển thị giao diện.",
          "coreIdeaIds": [
            "mobile.native-rendering"
          ]
        },
        {
          "id": "mobile-cross-platform-core.review.performance",
          "prompt": "Animation rớt frame trên máy 120 Hz. Có thể dùng ngân sách 16,7 ms để kết luận còn dư thời gian không?",
          "answer": "Không; 120 Hz cần frame khoảng 8,3 ms. Profile trên thiết bị đích để tìm thread/bước render nghẽn.",
          "explanation": "Ngân sách frame phụ thuộc refresh rate và hiệu năng thiết bị.",
          "coreIdeaIds": [
            "mobile.performance-budget"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Màn hình dùng camera phụ thuộc plugin; cần kiểm tra quyền và hỗ trợ trên từng OS trước khi chọn framework."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Bản nháp biểu mẫu được lưu theo mốc khi ứng dụng chuyển nền để khôi phục sau khi hệ điều hành thu hồi process."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Phát triển Ứng dụng Di động Đa nền tảng: Kiến trúc React Native và Flutter",
      "sourceIds": [
        "src.official.react",
        "enrich.p3.react-native.architecture",
        "enrich.p3.flutter.architecture",
        "enrich.p3.react-native.performance",
        "enrich.p3.flutter.performance"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "mongodb-aggregation-pipeline",
    "title": "Xử lý dữ liệu với MongoDB Aggregation Pipeline",
    "summary": "Chuyển đổi, lọc, gom nhóm và tính toán dữ liệu đa tầng bằng các giai đoạn (stages) trong Aggregation Pipeline.",
    "content": {
      "scope": "MongoDB Aggregation, $match, $group, $project, $lookup, $unwind, $sort, $facet.",
      "inScope": [
        "Thực hiện phép lọc ban đầu với $match để tận dụng chỉ mục",
        "Gom nhóm và tính toán tổng hợp với $group và các accumulator ($sum, $avg)",
        "Liên kết dữ liệu giữa các collection với $lookup",
        "Phân nhánh phân tích đa chiều cùng lúc với $facet"
      ],
      "outOfScope": [
        "Map-Reduce cũ của MongoDB đã bị loại bỏ."
      ],
      "outcomes": [
        {
          "id": "mongo-agg.outcome.stages",
          "description": "Xây pipeline theo ngữ nghĩa từng stage và kiểm tra execution plan, kích thước dữ liệu trung gian trên mẫu đại diện."
        },
        {
          "id": "mongo-agg.outcome.lookup",
          "description": "Thực hiện phép JOIN dữ liệu linh hoạt giữa hai collection bằng giai đoạn $lookup."
        }
      ],
      "coreIdeas": [
        {
          "id": "mongo.pipeline-stages",
          "title": "Aggregation Pipeline hoạt động như một dây chuyền sản xuất xử lý tài liệu",
          "explanation": "Aggregation pipeline chuyển tài liệu qua các stage. `$match` sớm thường giảm dữ liệu cho stage sau và MongoDB có thể tối ưu/di chuyển bộ lọc khi ngữ nghĩa cho phép; khả năng dùng index phụ thuộc vị trí, biểu thức và phiên bản. Kiểm tra explain, số tài liệu trung gian và thời gian trên dữ liệu đại diện. `$sort` lớn có thể tốn kém nếu không được hỗ trợ bởi index.",
          "sourceIds": [
            "src.official.mongodb"
          ],
          "outcomeIds": [
            "mongo-agg.outcome.stages"
          ]
        },
        {
          "id": "mongo.lookup-left-outer-join",
          "title": "$lookup thực hiện phép Left Outer Join sang một collection khác",
          "explanation": "`$lookup` bổ sung các tài liệu khớp từ collection khác thành một mảng; không có kết quả thì mảng rỗng. Kiểm tra index của khóa join và cardinality vì `$unwind` có thể nhân số hàng. Với quan hệ lớn hoặc dùng chung, cân nhắc reference/read model; embedding đổi giảm round trip lấy chi phí cập nhật và kích thước tài liệu.",
          "sourceIds": [
            "src.official.mongodb"
          ],
          "outcomeIds": [
            "mongo-agg.outcome.lookup"
          ]
        }
      ],
      "sourceIds": [
        "src.official.mongodb"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.mongodb",
          "supports": "Aggregation Pipeline hoạt động như một dây chuyền sản xuất xử lý tài liệu; $lookup thực hiện phép Left Outer Join sang một collection khác",
          "coreIdeaIds": [
            "mongo.pipeline-stages",
            "mongo.lookup-left-outer-join"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "mongodb-aggregation-pipeline.review.01",
          "prompt": "Bộ lọc tenant giảm hàng triệu sự kiện còn ít bản ghi. Nên đặt ở đâu và xác nhận lợi ích bằng gì?",
          "answer": "Đặt `$match` sớm nếu không đổi ngữ nghĩa; kiểm tra explain và việc dùng index trên dữ liệu đại diện.",
          "explanation": "Lọc sớm thường giảm dữ liệu cho stage sau, nhưng execution plan mới xác nhận hiệu quả.",
          "coreIdeaIds": [
            "mongo.pipeline-stages"
          ]
        },
        {
          "id": "mongodb-aggregation-pipeline.review.02",
          "prompt": "`$lookup` rồi `$unwind` làm số dòng tăng mạnh. Nguyên nhân là gì?",
          "answer": "Mỗi tài liệu con khớp có thể mở rộng tài liệu cha thành một dòng; kiểm tra cardinality và gom nhóm/giới hạn quan hệ.",
          "explanation": "Số dòng tăng theo số kết quả khớp của quan hệ.",
          "coreIdeaIds": [
            "mongo.lookup-left-outer-join"
          ]
        },
        {
          "id": "mongodb-aggregation-pipeline.review.03",
          "prompt": "`$lookup` không tìm thấy tài liệu con thì kết quả chứa gì?",
          "answer": "Mảng kết quả rỗng; `$unwind` sau đó có thể loại tài liệu cha nếu không bật tùy chọn giữ phần tử rỗng.",
          "explanation": "Cần tách hành vi left lookup khỏi stage unwind kế tiếp.",
          "coreIdeaIds": [
            "mongo.lookup-left-outer-join"
          ]
        },
        {
          "id": "mongodb-aggregation-pipeline.review.04",
          "prompt": "Có nên luôn đặt `$sort` trước mọi stage khác không?",
          "answer": "Không; sort lớn không có index có thể tốn kém và stage trước có thể làm đổi ngữ nghĩa. Hãy xem explain.",
          "explanation": "Thứ tự stage phải vừa đúng kết quả vừa phù hợp plan thực tế.",
          "coreIdeaIds": [
            "mongo.pipeline-stages"
          ]
        },
        {
          "id": "mongodb-aggregation-pipeline.review.05",
          "prompt": "Khi nào read model có thể phù hợp hơn `$lookup` lớn lặp đi lặp lại?",
          "answer": "Khi chi phí ghép collection quá cao và dữ liệu phi chuẩn hóa có thể cập nhật với độ trễ phù hợp nghiệp vụ.",
          "explanation": "Read model đổi chi phí truy vấn lấy độ phức tạp đồng bộ và độ mới dữ liệu.",
          "coreIdeaIds": [
            "mongo.lookup-left-outer-join"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Truy vấn báo cáo theo tenant lọc bằng `$match` trước các bước gom nhóm khi điều đó giữ nguyên ngữ nghĩa."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Một phụ huynh có nhiều tài liệu con sẽ bung thành nhiều dòng sau `$unwind`; kiểm tra số khớp trước khi cộng tổng."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Xử lý dữ liệu với MongoDB Aggregation Pipeline",
      "sourceIds": [
        "src.official.mongodb"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "mongodb-document-model",
    "title": "Mô hình tài liệu MongoDB và Thiết kế Lược đồ (Schema Design)",
    "summary": "Thiết kế cơ sở dữ liệu hướng tài liệu linh hoạt với MongoDB, cân nhắc giữa nhúng (Embedding) và tham chiếu (Referencing).",
    "content": {
      "scope": "MongoDB BSON documents, Collections, Embedding vs Referencing, Schema validation, 1-1, 1-N, N-N modeling.",
      "inScope": [
        "Định dạng BSON và các kiểu dữ liệu ObjectId, Date",
        "Chiến lược nhúng dữ liệu (Embedding) cho quan hệ gắn kết chặt chẽ",
        "Chiến lược tham chiếu (Referencing) cho quan hệ mở rộng lớn",
        "Áp dụng các mẫu thiết kế: Bucket pattern, Subset pattern"
      ],
      "outOfScope": [
        "Quản trị cụm Sharding hàng trăm node vật lý."
      ],
      "outcomes": [
        {
          "id": "mongo-model.outcome.embed-vs-ref",
          "description": "Đưa ra quyết định nhúng hay tham chiếu dữ liệu dựa trên mô hình đọc/ghi thực tế của ứng dụng."
        },
        {
          "id": "mongo-model.outcome.validation",
          "description": "Dùng schema validation cho cấu trúc và kiểu dữ liệu; kiểm tra giới hạn document 16 MiB cùng ràng buộc nghiệp vụ, lựa chọn embed/reference để tránh document tăng không giới hạn."
        }
      ],
      "coreIdeas": [
        {
          "id": "mongo.embedding-philosophy",
          "title": "Dữ liệu được truy cập cùng nhau nên được lưu trữ cùng nhau",
          "explanation": "Embedding hữu ích khi dữ liệu con thường được đọc cùng cha, có vòng đời gắn với cha và tăng trưởng bị giới hạn; nó giảm round trip và cho phép cập nhật nguyên tử trong một document. Reference phù hợp quan hệ nhiều-nhiều, dữ liệu lớn/tăng vô hạn hoặc cần cập nhật độc lập. Thiết kế theo access pattern và nhất quán cập nhật, không áp dụng “store together” cho mọi quan hệ.",
          "sourceIds": [
            "src.official.mongodb"
          ],
          "outcomeIds": [
            "mongo-model.outcome.embed-vs-ref"
          ]
        },
        {
          "id": "mongo.document-size-limit",
          "title": "Giới hạn kích thước tài liệu BSON là 16MB",
          "explanation": "MongoDB giới hạn mỗi BSON document ở 16 MiB. Danh sách lớn hoặc tăng vô hạn gây document vượt giới hạn, bản ghi cập nhật ngày càng nặng và tranh chấp ghi; tách thành collection liên quan hoặc bucket hóa khi cần. Không nên tham chiếu hóa mọi mảng nhỏ có giới hạn vì sẽ tăng số lần đọc và độ phức tạp.",
          "sourceIds": [
            "src.official.mongodb"
          ],
          "outcomeIds": [
            "mongo-model.outcome.validation"
          ]
        }
      ],
      "sourceIds": [
        "src.official.mongodb"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.mongodb",
          "supports": "Dữ liệu được truy cập cùng nhau nên được lưu trữ cùng nhau; Giới hạn kích thước tài liệu BSON là 16MB",
          "coreIdeaIds": [
            "mongo.embedding-philosophy",
            "mongo.document-size-limit"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "mongodb-document-model.review.01",
          "prompt": "Hồ sơ có tối đa ba địa chỉ và thường được đọc cùng nhau. Vì sao có thể embed?",
          "answer": "Dữ liệu con có giới hạn, cùng vòng đời, có thể đọc/cập nhật cùng tài liệu cha.",
          "explanation": "Embedding hợp access pattern có quan hệ sở hữu rõ và tăng trưởng bị chặn.",
          "coreIdeaIds": [
            "mongo.embedding-philosophy"
          ]
        },
        {
          "id": "mongodb-document-model.review.02",
          "prompt": "Mảng lịch sử hoạt động có thể tăng vô hạn. Vì sao nên tham chiếu/tách collection?",
          "answer": "Tài liệu có thể tiến tới giới hạn 16 MiB và cập nhật ngày càng tốn kém; lưu sự kiện riêng.",
          "explanation": "Mảng không giới hạn làm phình tài liệu và khó phân trang/cập nhật.",
          "coreIdeaIds": [
            "mongo.document-size-limit"
          ]
        },
        {
          "id": "mongodb-document-model.review.03",
          "prompt": "Nhiều hồ sơ dùng chung một địa chỉ và địa chỉ đổi độc lập. Vì sao không nên nhân bản?",
          "answer": "Các bản sao dễ lệch khi cập nhật; tham chiếu bản ghi chung nếu việc dùng lại độc lập phổ biến.",
          "explanation": "Phi chuẩn hóa chỉ có lợi khi quản lý được đồng bộ các bản sao.",
          "coreIdeaIds": [
            "mongo.embedding-philosophy"
          ]
        },
        {
          "id": "mongodb-document-model.review.04",
          "prompt": "Embed giảm số lượt đọc. Cần kiểm tra đánh đổi ghi nào?",
          "answer": "Giá trị nhân bản có thể cũ và cạnh tranh cập nhật một tài liệu có thể tăng.",
          "explanation": "Đọc ít hơn có thể đổi lấy công sức giữ nhất quán và điểm nóng ghi.",
          "coreIdeaIds": [
            "mongo.embedding-philosophy"
          ]
        },
        {
          "id": "mongodb-document-model.review.05",
          "prompt": "Mọi mảng có kích thước giới hạn có nên tách thành collection riêng không?",
          "answer": "Không; dữ liệu nhỏ, luôn đi cùng cha có thể tốn thêm truy vấn/ghép nếu tách riêng.",
          "explanation": "Chọn theo cách truy cập và vòng đời thay vì áp dụng quy tắc tuyệt đối.",
          "coreIdeaIds": [
            "mongo.embedding-philosophy"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Danh sách địa chỉ giới hạn và thường đọc cùng hồ sơ phù hợp lưu trong cùng tài liệu."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Nhật ký hoạt động không giới hạn nên để ở collection riêng để tránh hồ sơ ngày càng phình lớn."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Mô hình tài liệu MongoDB và Thiết kế Lược đồ (Schema Design)",
      "sourceIds": [
        "src.official.mongodb"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "mysql-innodb-engine",
    "title": "Công cụ lưu trữ MySQL InnoDB: Kiến trúc, Buffer Pool và Khóa dòng",
    "summary": "Hiểu kiến trúc hoạt động bên trong của engine InnoDB, cơ chế đệm Buffer Pool, Redo Log (WAL) và các loại khóa (Record Lock, Gap Lock).",
    "content": {
      "scope": "MySQL 8.4 InnoDB engine, Buffer Pool, Redo Log, Undo Log, Clustered index, Row-level locking, Next-Key Lock.",
      "inScope": [
        "Vai trò của InnoDB Buffer Pool trong việc lưu trang dữ liệu trên RAM",
        "Ghi nhật ký trước khi ghi dữ liệu (Write-Ahead Logging với Redo Log)",
        "Chỉ mục gom cụm (Clustered Index) dựa trên Primary Key",
        "Cơ chế Next-Key Lock ngăn chặn hiện tượng Phantom Read"
      ],
      "outOfScope": [
        "Công cụ lưu trữ MyISAM lỗi thời, memory engine."
      ],
      "outcomes": [
        {
          "id": "mysql-innodb.outcome.clustered",
          "description": "Chọn khóa chính dựa trên tính ổn định, kích thước index và kiểu ghi; đánh giá khóa tăng dần trên workload thực tế."
        },
        {
          "id": "mysql-innodb.outcome.locking",
          "description": "Phân tích lock, working set và buffer-pool memory/I/O pressure để chẩn đoán độ trễ và tranh chấp trong workload InnoDB."
        },
        {
          "id": "mysql-innodb.outcome.recovery",
          "description": "Phân biệt redo, undo và backup trong recovery/rollback."
        },
        {
          "id": "mysql-innodb.outcome.buffer-pool",
          "description": "Đo và điều chỉnh buffer pool theo working set và giới hạn memory của workload."
        }
      ],
      "coreIdeas": [
        {
          "id": "mysql.clustered-index-layout",
          "title": "Trong InnoDB, bảng chính là một cây B-Tree Clustered Index",
          "explanation": "InnoDB tổ chức hàng theo clustered index; thường là primary key. Nếu không khai báo primary key, InnoDB chọn một unique index phù hợp hoặc tạo clustered index ẩn với row ID. Primary key rộng làm mọi secondary index tốn thêm chỗ vì secondary entry mang khóa chính; chọn khóa ổn định, ngắn và duy nhất khi có thể.",
          "sourceIds": [
            "src.official.mysql"
          ],
          "outcomeIds": [
            "mysql-innodb.outcome.clustered"
          ]
        },
        {
          "id": "mysql.buffer-pool-tuning",
          "title": "Buffer Pool là thành phần tiêu thụ RAM lớn nhất và quan trọng nhất của MySQL",
          "explanation": "Buffer pool giữ các trang dữ liệu và index thường dùng để giảm đọc vật lý; tỷ lệ RAM phù hợp phụ thuộc tổng RAM, workload, connection, OS và các tiến trình khác. Đo cache hit, I/O, memory pressure và working set rồi tăng dần trong giới hạn an toàn. Không lấy 70–80% RAM làm cấu hình mặc định cho mọi server/container. Khi buffer pool quá nhỏ so working set, I/O wait có thể kéo dài transaction và giữ locks lâu hơn; đo memory/I/O cùng lock wait trước khi tuning.",
          "sourceIds": [
            "src.official.mysql"
          ],
          "outcomeIds": [
            "mysql-innodb.outcome.buffer-pool",
            "mysql-innodb.outcome.locking"
          ]
        },
        {
          "id": "mysql.redo-undo-recovery",
          "title": "Redo và undo phục vụ phục hồi/transaction với mục đích khác nhau",
          "explanation": "Redo log ghi thông tin cần thiết để phục hồi thay đổi đã commit sau crash; undo lưu thông tin để rollback transaction và hỗ trợ consistent reads. Hai loại log không thay thế backup/PITR và restore rehearsal. Chọn durability/recovery policy theo cấu hình InnoDB và đo I/O, log capacity cùng mục tiêu RPO.",
          "sourceIds": [
            "enrich.p3.mysql.transactions"
          ],
          "outcomeIds": [
            "mysql-innodb.outcome.recovery"
          ]
        },
        {
          "id": "mysql.locking-contention",
          "title": "Index, isolation và predicate quyết định phạm vi lock",
          "explanation": "InnoDB có record, gap và next-key locks; phạm vi thực tế phụ thuộc isolation level, index được dùng và predicate của câu lệnh. Deadlock có thể xảy ra khi transaction lấy lock theo thứ tự khác nhau; giữ transaction ngắn, index phù hợp, đọc deadlock report rồi thiết kế retry giới hạn và idempotent. Không suy ra mọi UPDATE chỉ khóa đúng một row từ câu SQL bề mặt.",
          "sourceIds": [
            "enrich.p3.mysql.locking"
          ],
          "outcomeIds": [
            "mysql-innodb.outcome.locking"
          ]
        }
      ],
      "sourceIds": [
        "src.official.mysql",
        "enrich.p3.mysql.transactions",
        "enrich.p3.mysql.locking"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.mysql",
          "supports": "Trong InnoDB, bảng chính là một cây B-Tree Clustered Index; Buffer Pool là thành phần tiêu thụ RAM lớn nhất và quan trọng nhất của MySQL",
          "coreIdeaIds": [
            "mysql.clustered-index-layout",
            "mysql.buffer-pool-tuning"
          ]
        },
        {
          "sourceId": "enrich.p3.mysql.transactions",
          "supports": "Redo/undo roles and transaction recovery",
          "coreIdeaIds": [
            "mysql.redo-undo-recovery"
          ]
        },
        {
          "sourceId": "enrich.p3.mysql.locking",
          "supports": "Record, gap and next-key locking behavior",
          "coreIdeaIds": [
            "mysql.locking-contention"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "mysql-innodb-engine.review.01",
          "prompt": "Khóa chính dài xuất hiện trong mọi entry của secondary index. Chi phí là gì?",
          "answer": "Secondary index rộng hơn, tốn dung lượng/cache và có thể làm tăng I/O.",
          "explanation": "InnoDB dùng khóa chính làm phần định vị hàng trong secondary index.",
          "coreIdeaIds": [
            "mysql.clustered-index-layout"
          ]
        },
        {
          "id": "mysql-innodb-engine.review.02",
          "prompt": "Bảng không khai báo khóa chính thì InnoDB làm gì?",
          "answer": "InnoDB chọn unique index phù hợp, nếu không có thì tạo row ID ẩn; nên khai báo khóa ổn định, tường minh khi có thể.",
          "explanation": "Khóa tường minh giúp dự đoán định danh và chi phí index tốt hơn.",
          "coreIdeaIds": [
            "mysql.clustered-index-layout"
          ]
        },
        {
          "id": "mysql-innodb-engine.review.03",
          "prompt": "Container có thể dành an toàn 80% RAM máy chủ cho buffer pool không?",
          "answer": "Không thể áp dụng như quy tắc; cần tính giới hạn container, connection, hệ điều hành và tiến trình khác.",
          "explanation": "Cấp quá nhiều RAM có thể gây áp lực bộ nhớ hoặc OOM.",
          "coreIdeaIds": [
            "mysql.buffer-pool-tuning"
          ]
        },
        {
          "id": "mysql-innodb-engine.review.04",
          "prompt": "Tỷ lệ buffer-pool hit cao nhưng độ trễ vẫn kém. Yếu tố nào khác có thể chi phối?",
          "answer": "Khóa chờ, CPU, storage, query plan hoặc working set nóng; kiểm tra bằng chứng xuyên suốt request.",
          "explanation": "Hit ratio không đo toàn bộ điểm nghẽn của truy vấn.",
          "coreIdeaIds": [
            "mysql.buffer-pool-tuning"
          ]
        },
        {
          "id": "mysql-innodb-engine.review.05",
          "prompt": "Khóa chính UUID dài, ngẫu nhiên có thể gây đánh đổi gì?",
          "answer": "Độ cục bộ trang kém, page split và secondary index rộng hơn; đối chiếu với kiểu ghi và yêu cầu khóa.",
          "explanation": "Khóa ngẫu nhiên có thể làm tăng phân mảnh tùy workload.",
          "coreIdeaIds": [
            "mysql.clustered-index-layout"
          ]
        },
        {
          "id": "mysql-innodb-engine.review.logs",
          "prompt": "Crash recovery cần redo log; transaction rollback cần dữ liệu nào?",
          "answer": "Undo log giữ thông tin để rollback và consistent reads; backup/PITR vẫn phục vụ phục hồi dữ liệu rộng hơn.",
          "explanation": "Redo, undo và backup giải quyết các tình huống phục hồi khác nhau.",
          "coreIdeaIds": [
            "mysql.redo-undo-recovery"
          ]
        },
        {
          "id": "mysql-innodb-engine.review.locks",
          "prompt": "UPDATE lọc theo cột không có index giữ lock trên nhiều hàng. Nên kiểm tra gì?",
          "answer": "Execution plan/index, predicate, isolation level và lock wait/deadlock report.",
          "explanation": "Access path và transaction semantics ảnh hưởng phạm vi khóa.",
          "coreIdeaIds": [
            "mysql.locking-contention"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Bảng có nhiều secondary index chịu thêm dung lượng khi mỗi entry phải mang theo khóa chính dài."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Trong container, tăng buffer pool từng bước và theo dõi memory limit cùng dấu hiệu swap/OOM."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Công cụ lưu trữ MySQL InnoDB: Kiến trúc, Buffer Pool và Khóa dòng",
      "sourceIds": [
        "src.official.mysql",
        "enrich.p3.mysql.transactions",
        "enrich.p3.mysql.locking"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "nestjs-middleware-guards",
    "title": "Bảo vệ và Xử lý Request trong NestJS: Guards, Interceptors và Pipes",
    "summary": "Xây dựng luồng thực thi request mạnh mẽ với Guards kiểm tra xác thực/phân quyền, Interceptors biến đổi response và Pipes ép kiểu.",
    "content": {
      "scope": "NestJS Guards (CanActivate), Interceptors (CallHandler, RxJS), Pipes (Transform, Validate), Exception Filters.",
      "inScope": [
        "Tạo AuthGuard kiểm tra JWT token",
        "RoleGuard phân quyền theo vai trò người dùng với Custom Decorators",
        "Logging và biến đổi dữ liệu trả về bằng Interceptor",
        "Bắt ngoại lệ tập trung bằng ExceptionFilter"
      ],
      "outOfScope": [
        "Tự viết custom HTTP server adapter."
      ],
      "outcomes": [
        {
          "id": "nestjs-pipeline.outcome.guards",
          "description": "Bảo vệ route nhạy cảm bằng Guard và phân biệt quyết định authorize với interceptor xử lý response sau handler."
        },
        {
          "id": "nestjs-pipeline.outcome.interceptors",
          "description": "Dùng interceptor để bao quanh handler, chuẩn hóa response/đo thời gian; phân biệt thứ tự với Guard, nơi quyết định authorize request trước khi handler chạy."
        }
      ],
      "coreIdeas": [
        {
          "id": "nest.execution-order",
          "title": "Thứ tự thực thi rõ ràng: Middleware -> Guards -> Interceptors (trước) -> Pipes -> Handler -> Interceptors (sau)",
          "explanation": "Trong request lifecycle tiêu chuẩn của Nest, middleware chạy trước guards; interceptor bao quanh lời gọi handler và pipes biến đổi/validate argument trước handler. Dùng guard cho quyết định cho phép truy cập, pipe cho input, interceptor cho cross-cutting behavior như đo thời gian/định dạng response. Kiểm tra thứ tự với exception filter và adapter đang dùng thay vì nhét mọi logic vào middleware.",
          "sourceIds": [
            "src.official.nestjs"
          ],
          "outcomeIds": [
            "nestjs-pipeline.outcome.guards"
          ]
        },
        {
          "id": "nest.guards-authorization",
          "title": "Guards trả về boolean để quyết định request có được phép tiếp tục hay không",
          "explanation": "Guard trả `true` để tiếp tục, `false` thường tạo `ForbiddenException`; guard cũng có thể ném exception phù hợp. Guard có thể xác thực quyền theo metadata/actor, nhưng resource ownership thường cần dữ liệu resource trong service hoặc policy layer. Không coi `false` là lỗi mạng và không chỉ ẩn nút ở client để bảo vệ API. Guard quyết định trước handler; interceptor có thể tiếp tục đo/biến đổi response sau handler, nhưng không thay resource authorization.",
          "sourceIds": [
            "src.official.nestjs"
          ],
          "outcomeIds": [
            "nestjs-pipeline.outcome.guards",
            "nestjs-pipeline.outcome.interceptors"
          ]
        },
        {
          "id": "nest.interceptors-response",
          "title": "Interceptors bao quanh handler cho response và telemetry",
          "explanation": "Interceptor chạy sau Guard và bao quanh handler; nó có thể đo thời gian, map/serialize response hoặc xử lý lỗi theo policy. Giữ việc authorize ở Guard/service thay vì biến interceptor response thành security check.",
          "sourceIds": [
            "src.official.nestjs"
          ],
          "outcomeIds": [
            "nestjs-pipeline.outcome.interceptors"
          ]
        }
      ],
      "sourceIds": [
        "src.official.nestjs"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.nestjs",
          "supports": "Thứ tự thực thi rõ ràng: Middleware -> Guards -> Interceptors (trước) -> Pipes -> Handler -> Interceptors (sau); Guards trả về boolean để quyết định request có được phép tiếp tục hay không",
          "coreIdeaIds": [
            "nest.execution-order",
            "nest.guards-authorization"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "nestjs-middleware-guards.review.01",
          "prompt": "Route kiểm tra metadata vai trò trước khi controller chạy. Thành phần Nest nào phù hợp?",
          "answer": "Guard quyết định có cho request tiếp tục dựa trên actor và metadata.",
          "explanation": "Guard chạy trước handler và dành cho quyết định cho phép truy cập.",
          "coreIdeaIds": [
            "nest.guards-authorization"
          ]
        },
        {
          "id": "nestjs-middleware-guards.review.02",
          "prompt": "Tham số đường dẫn cần chuyển thành số nguyên đã được kiểm tra. Thành phần nào phù hợp?",
          "answer": "Pipe biến đổi và xác thực argument trước khi gọi handler.",
          "explanation": "Pipe xử lý kiểu và hình dạng dữ liệu đưa vào handler.",
          "coreIdeaIds": [
            "nest.execution-order"
          ]
        },
        {
          "id": "nestjs-middleware-guards.review.03",
          "prompt": "Cần đo thời gian trước và sau khi gọi handler. Thành phần nào phù hợp?",
          "answer": "Interceptor bao quanh handler nên quan sát được cả trước lẫn sau.",
          "explanation": "Interceptor dành cho hành vi xuyên suốt mà không trộn với nghiệp vụ.",
          "coreIdeaIds": [
            "nest.execution-order"
          ]
        },
        {
          "id": "nestjs-middleware-guards.review.04",
          "prompt": "Guard trả `false` thì thường xảy ra gì?",
          "answer": "Nest thường ném `ForbiddenException` (403); lỗi xác thực có thể được xử lý thành 401.",
          "explanation": "403 biểu thị request không được phép; 401 biểu thị chưa xác thực theo chính sách.",
          "coreIdeaIds": [
            "nest.guards-authorization"
          ]
        },
        {
          "id": "nestjs-middleware-guards.review.05",
          "prompt": "Vì sao ẩn nút trên giao diện không phải kiểm soát quyền?",
          "answer": "Người gọi vẫn có thể gửi request trực tiếp; phải kiểm tra quyền ở máy chủ.",
          "explanation": "Giao diện không phải ranh giới tin cậy của endpoint.",
          "coreIdeaIds": [
            "nest.guards-authorization"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Guard kiểm tra quyền vai trò; pipe chuyển ID route thành số đã validate trước khi handler nhận."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Nếu quyết định phụ thuộc chủ sở hữu bản ghi, kiểm tra resource trong service thay vì chỉ dựa metadata vai trò."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Bảo vệ và Xử lý Request trong NestJS: Guards, Interceptors và Pipes",
      "sourceIds": [
        "src.official.nestjs"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "nestjs-modules-controllers",
    "title": "Kiến trúc NestJS: Modules, Controllers, Providers và Dependency Injection",
    "summary": "Tổ chức ứng dụng Node.js quy mô lớn theo kiến trúc phân tầng rõ ràng lấy cảm hứng từ Angular, sử dụng Dependency Injection.",
    "content": {
      "scope": "NestJS Modules, Controllers, Providers, Injectable, Scope lifecycle, DTOs validation.",
      "inScope": [
        "Tổ chức module chức năng và module gốc (AppModule)",
        "Định nghĩa controller định tuyến REST endpoints",
        "Tiêm phụ thuộc (Dependency Injection) qua constructor với @Injectable()",
        "Xác thực request payload với ValidationPipe và class-validator"
      ],
      "outOfScope": [
        "Microservices transport gRPC hoặc Kafka trong NestJS (thuộc phần nâng cao)."
      ],
      "outcomes": [
        {
          "id": "nestjs-arch.outcome.di",
          "description": "Dùng IoC, provider và module boundary của NestJS để tổ chức dependency, đóng gói capability và kiểm thử implementation qua injection."
        },
        {
          "id": "nestjs-arch.outcome.validation",
          "description": "Validate/transform input tại boundary và tổ chức module/provider rõ ràng để validation policy không bị chia sẻ ngầm hoặc bỏ qua."
        },
        {
          "id": "nestjs-arch.outcome.controllers",
          "description": "Giữ controller mỏng: ánh xạ HTTP request/response, gọi provider/use case và giữ quy tắc nghiệp vụ ngoài transport boundary."
        }
      ],
      "coreIdeas": [
        {
          "id": "nest.ioc-container",
          "title": "NestJS IoC Container quản lý việc khởi tạo và vòng đời của các service",
          "explanation": "Nest container khởi tạo provider từ token và dependency khai báo trong module, hỗ trợ thay implementation bằng provider khác khi test hoặc cấu hình. Singleton scope là mặc định phù hợp nhiều service stateless; request scope có overhead và lan theo dependency graph. Không đăng ký cùng provider lặp ở module khác nếu cần cùng instance.",
          "sourceIds": [
            "src.official.nestjs",
            "enrich.p3.nest.providers"
          ],
          "outcomeIds": [
            "nestjs-arch.outcome.di"
          ]
        },
        {
          "id": "nest.modular-boundaries",
          "title": "Modules đóng gói tính năng và chỉ công khai những gì cần thiết",
          "explanation": "Module nhóm controller/provider, import module khác và chỉ export provider cần dùng bên ngoài. Boundary giúp phụ thuộc rõ và giảm chia sẻ ngầm; module có thể import nhau vòng tròn nhưng forwardRef chỉ xử lý kỹ thuật, không thay thiết kế dependency tốt. Giữ module theo capability/domain và test wiring ở composition boundary. Đặt ValidationPipe/DTO tại HTTP module boundary, export provider tường minh và tránh module wiring làm validation policy bị bỏ qua.",
          "sourceIds": [
            "src.official.nestjs",
            "enrich.p3.nest.modules"
          ],
          "outcomeIds": [
            "nestjs-arch.outcome.di",
            "nestjs-arch.outcome.validation"
          ]
        },
        {
          "id": "nest.controllers-http-boundary",
          "title": "Controller ánh xạ HTTP vào use case",
          "explanation": "Controller dùng route/parameter decorators để nhận request, gọi provider và biểu diễn response/status; giữ controller mỏng để quy tắc nghiệp vụ và transaction nằm ở service/use case có thể test độc lập. Route handler vẫn phải áp authentication/authorization phù hợp và không để HTTP DTO trở thành persistence model ngầm định.",
          "sourceIds": [
            "enrich.p3.nest.controllers"
          ],
          "outcomeIds": [
            "nestjs-arch.outcome.di",
            "nestjs-arch.outcome.controllers"
          ]
        },
        {
          "id": "nest.dto-validation",
          "title": "DTO và ValidationPipe kiểm tra dữ liệu đầu vào tại boundary",
          "explanation": "DTO class mô tả shape request; ValidationPipe cùng decorators kiểm tra ràng buộc, còn `transform` có thể chuyển đổi primitive theo cấu hình. Whitelist/forbidNonWhitelisted quyết định cách xử lý field lạ. Validation không thay authorization, kiểm tra ownership hoặc invariant liên quan database; input cần được kiểm tra tại server boundary.",
          "sourceIds": [
            "enrich.p3.nest.validation"
          ],
          "outcomeIds": [
            "nestjs-arch.outcome.validation"
          ]
        }
      ],
      "sourceIds": [
        "src.official.nestjs",
        "enrich.p3.nest.modules",
        "enrich.p3.nest.providers",
        "enrich.p3.nest.controllers",
        "enrich.p3.nest.validation"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.nestjs",
          "supports": "NestJS IoC Container quản lý việc khởi tạo và vòng đời của các service; Modules đóng gói tính năng và chỉ công khai những gì cần thiết",
          "coreIdeaIds": [
            "nest.ioc-container",
            "nest.modular-boundaries"
          ]
        },
        {
          "sourceId": "enrich.p3.nest.modules",
          "supports": "Imports, exports và module encapsulation",
          "coreIdeaIds": [
            "nest.modular-boundaries"
          ]
        },
        {
          "sourceId": "enrich.p3.nest.providers",
          "supports": "Provider injection và scope",
          "coreIdeaIds": [
            "nest.ioc-container"
          ]
        },
        {
          "sourceId": "enrich.p3.nest.controllers",
          "supports": "Route decorators and controller request handling",
          "coreIdeaIds": [
            "nest.controllers-http-boundary"
          ]
        },
        {
          "sourceId": "enrich.p3.nest.validation",
          "supports": "DTO validation and ValidationPipe behavior",
          "coreIdeaIds": [
            "nest.dto-validation"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "nestjs-modules-controllers.review.01",
          "prompt": "Billing cần PaymentGateway có thể thay thế trong test. Nên lấy dependency thế nào?",
          "answer": "Tiêm provider đã export qua module container thay vì tự tạo lớp cụ thể trong controller.",
          "explanation": "Dependency injection cho phép thay implementation theo cấu hình hoặc test.",
          "coreIdeaIds": [
            "nest.ioc-container"
          ]
        },
        {
          "id": "nestjs-modules-controllers.review.02",
          "prompt": "Hai feature module import lẫn nhau. Câu hỏi thiết kế nào cần giải quyết trước?",
          "answer": "Trách nhiệm có đang ghép chặt và nên được tách lại không; `forwardRef` chỉ xử lý vòng phụ thuộc.",
          "explanation": "Sửa cú pháp tham chiếu vòng không sửa ranh giới miền chưa hợp lý.",
          "coreIdeaIds": [
            "nest.modular-boundaries"
          ]
        },
        {
          "id": "nestjs-modules-controllers.review.03",
          "prompt": "Provider singleton lưu dữ liệu mutable theo request trong field. Điều gì có thể xảy ra?",
          "answer": "Request đồng thời có thể thấy trạng thái của nhau; giữ provider dùng chung không trạng thái hoặc chọn scope phù hợp.",
          "explanation": "Một instance singleton phục vụ nhiều request nên field mutable không thuộc riêng một request.",
          "coreIdeaIds": [
            "nest.ioc-container"
          ]
        },
        {
          "id": "nestjs-modules-controllers.review.04",
          "prompt": "Module khác không tìm thấy provider. Module sở hữu cần làm gì?",
          "answer": "Export provider và để module tiêu thụ import module sở hữu.",
          "explanation": "Provider chỉ khả dụng bên ngoài module khi được đưa vào exports.",
          "coreIdeaIds": [
            "nest.modular-boundaries"
          ]
        },
        {
          "id": "nestjs-modules-controllers.review.05",
          "prompt": "Vì sao nên giữ controller mỏng?",
          "answer": "Để ánh xạ HTTP tách khỏi quy tắc nghiệp vụ và xử lý transaction có thể tái sử dụng.",
          "explanation": "Tách lớp giúp nghiệp vụ không phụ thuộc trực tiếp vào giao thức HTTP.",
          "coreIdeaIds": [
            "nest.modular-boundaries"
          ]
        },
        {
          "id": "nestjs-modules-controllers.review.controller",
          "prompt": "Controller nhận request rồi chứa toàn bộ pricing, authorization và persistence logic. Nên tách gì?",
          "answer": "Giữ HTTP mapping ở controller và chuyển use case/transaction vào provider service với boundary test rõ.",
          "explanation": "Controller gọn giảm phụ thuộc transport và tránh nhân bản logic.",
          "coreIdeaIds": [
            "nest.controllers-http-boundary"
          ]
        },
        {
          "id": "nestjs-modules-controllers.review.dto",
          "prompt": "Request JSON có field ngoài DTO. Cấu hình nào vừa reject field lạ vừa validate?",
          "answer": "ValidationPipe với `whitelist: true` và `forbidNonWhitelisted: true`, cùng decorators phù hợp trên DTO.",
          "explanation": "Chuyển đổi/validation rõ ràng giữ boundary input theo contract.",
          "coreIdeaIds": [
            "nest.dto-validation"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Controller nhận PaymentGateway qua provider token để test thay implementation bằng fake."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Hai module cần `forwardRef`; xem lại dependency miền và cân nhắc tách trách nhiệm trước khi giữ vòng tham chiếu."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiến trúc NestJS: Modules, Controllers, Providers và Dependency Injection",
      "sourceIds": [
        "src.official.nestjs",
        "enrich.p3.nest.modules",
        "enrich.p3.nest.providers",
        "enrich.p3.nest.controllers",
        "enrich.p3.nest.validation"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "network-addressing-routing",
    "title": "Địa chỉ IP, subnet, route và NAT",
    "summary": "Đọc prefix CIDR, dự đoán next hop và nhận diện biến đổi địa chỉ ở ranh giới NAT.",
    "content": {
      "scope": "IPv4/CIDR subnet, forwarding table, default route và traditional NAT. Không bao gồm routing-protocol engineering, IPv6 hoặc thiết kế IPAM tổ chức.",
      "inScope": [
        "Tách network prefix và host bits theo CIDR.",
        "Dùng route khớp cụ thể nhất/default route để dự đoán next hop.",
        "Nhận biết NAT có thể đổi địa chỉ hoặc port quan sát được ở mỗi phía."
      ],
      "outOfScope": [
        "Cấu hình BGP/OSPF hoặc thiết kế topology Internet.",
        "Firewall policy, authentication hoặc authorization toàn hệ thống."
      ],
      "outcomes": [
        {
          "id": "network-addressing-routing.outcome.subnets",
          "description": "Tách network prefix và host bits từ CIDR, xác định hai địa chỉ có cùng subnet hay cần gateway."
        },
        {
          "id": "network-addressing-routing.outcome.routes",
          "description": "Đọc route cụ thể nhất và default route để dự đoán next hop mà không nhầm route với firewall policy."
        },
        {
          "id": "network-addressing-routing.outcome.nat",
          "description": "Mô tả NAT như phép biến đổi tại ranh giới và nhận diện ảnh hưởng lên địa chỉ/port được quan sát."
        }
      ],
      "coreIdeas": [
        {
          "id": "network-addressing-routing.cidr-subnet",
          "title": "Prefix CIDR chia network bits và host bits",
          "explanation": "CIDR `/n` chỉ số bit đầu tạo prefix mạng; các bit còn lại thuộc phần địa chỉ host trong subnet. So sánh prefix và mask để xác định đích cùng link hay cần gateway, rồi kiểm tra phạm vi địa chỉ theo subnet thực tế. Cùng subnet chỉ mô tả cách phân đoạn địa chỉ; nó không chứng minh link, ARP hay endpoint đang hoạt động.",
          "sourceIds": [
            "network.book.ipv4",
            "network.rfc4632"
          ],
          "outcomeIds": [
            "network-addressing-routing.outcome.subnets"
          ]
        },
        {
          "id": "network-addressing-routing.forwarding",
          "title": "Route chọn next hop, không đảm bảo packet tới ứng dụng",
          "explanation": "Router tra bảng forwarding và dùng route phù hợp nhất; default route áp dụng khi không có mục cụ thể hơn. Sau quyết định đó, firewall, ACL, NAT, link và trạng thái host vẫn có thể làm đường đi thất bại. Vì thế ping hoặc một route tồn tại là bằng chứng ở một ranh giới, không phải kiểm tra toàn bộ request.",
          "sourceIds": [
            "network.book.ipv4"
          ],
          "outcomeIds": [
            "network-addressing-routing.outcome.routes"
          ]
        },
        {
          "id": "network-addressing-routing.nat",
          "title": "NAT làm thay đổi tuple được quan sát ở từng phía",
          "explanation": "Traditional NAT ánh xạ địa chỉ nguồn/đích và có thể ánh xạ port transport tại ranh giới. Log trước và sau thiết bị có thể chứa tuple khác nhau, nên điều tra cần biết vị trí translation. NAT không tự quyết định danh tính người dùng, quyền truy cập hay policy firewall.",
          "sourceIds": [
            "network.book.ipv4",
            "network.rfc3022"
          ],
          "outcomeIds": [
            "network-addressing-routing.outcome.nat"
          ]
        }
      ],
      "sourceIds": [
        "network.book.ipv4",
        "network.rfc4632",
        "network.rfc3022"
      ],
      "learningReferences": [
        {
          "sourceId": "network.book.ipv4",
          "supports": "Prefix CIDR chia network bits và host bits; Route chọn next hop, không đảm bảo packet tới ứng dụng; NAT làm thay đổi tuple được quan sát ở từng phía",
          "coreIdeaIds": [
            "network-addressing-routing.cidr-subnet",
            "network-addressing-routing.forwarding",
            "network-addressing-routing.nat"
          ]
        },
        {
          "sourceId": "network.rfc4632",
          "supports": "Prefix CIDR chia network bits và host bits",
          "coreIdeaIds": [
            "network-addressing-routing.cidr-subnet"
          ]
        },
        {
          "sourceId": "network.rfc3022",
          "supports": "NAT làm thay đổi tuple được quan sát ở từng phía",
          "coreIdeaIds": [
            "network-addressing-routing.nat"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "network-addressing-routing.review.01",
          "prompt": "Hai máy cùng subnet `/24` nhưng không kết nối được. Mặt nạ mạng chưa chứng minh điều gì?",
          "answer": "Nó chỉ mô tả prefix/subnet; liên kết, ARP, firewall và tình trạng máy đích vẫn có thể lỗi.",
          "explanation": "Cùng subnet không kiểm tra trạng thái các tầng kết nối khác.",
          "coreIdeaIds": [
            "network-addressing-routing.cidr-subnet"
          ]
        },
        {
          "id": "network-addressing-routing.review.02",
          "prompt": "Có route tới đích nhưng TCP hết thời gian chờ. Nên kiểm tra tiếp gì?",
          "answer": "Khả năng tới next hop, ACL/firewall, route chiều về, NAT và cổng dịch vụ đang lắng nghe.",
          "explanation": "Có đường định tuyến không chứng minh gói đến được ứng dụng hai chiều.",
          "coreIdeaIds": [
            "network-addressing-routing.forwarding"
          ]
        },
        {
          "id": "network-addressing-routing.review.03",
          "prompt": "Log client và server ghi tuple nguồn khác nhau. Vì sao?",
          "answer": "NAT có thể đổi địa chỉ/cổng ở ranh giới; xác định vị trí thu log của mỗi phía.",
          "explanation": "Điểm quan sát trước và sau dịch địa chỉ sẽ thấy tuple khác nhau.",
          "coreIdeaIds": [
            "network-addressing-routing.nat"
          ]
        },
        {
          "id": "network-addressing-routing.review.04",
          "prompt": "NAT có tự cấp quyền đi qua firewall không?",
          "answer": "Không; dịch địa chỉ và lọc/ủy quyền truy cập là hai chính sách riêng.",
          "explanation": "NAT thay thông tin địa chỉ chứ không tự quyết định cho phép lưu lượng.",
          "coreIdeaIds": [
            "network-addressing-routing.nat"
          ]
        },
        {
          "id": "network-addressing-routing.review.05",
          "prompt": "Một mạng IPv4 `/26` có bao nhiêu địa chỉ?",
          "answer": "Có 64 địa chỉ tổng cộng; cách dùng subnet thông thường dành địa chỉ mạng và broadcast, còn 62 địa chỉ host.",
          "explanation": "Có 6 bit host nên tổng số địa chỉ là 2⁶ trước quy ước sử dụng.",
          "coreIdeaIds": [
            "network-addressing-routing.cidr-subnet"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Hai máy cùng prefix vẫn có thể lỗi do ARP hoặc firewall; kiểm tra link và đường phản hồi."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Log hai phía khác địa chỉ nguồn sau NAT; ghi tuple tại mỗi ranh giới để ghép request."
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "Networking addressing, routes and NAT",
      "sourceIds": [
        "network.book.ipv4",
        "network.rfc4632",
        "network.rfc3022"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "network-protocols-core",
    "title": "Các giao thức Mạng cốt lõi: DNS, TCP 3-Way Handshake và Bắt tay TLS 1.3",
    "summary": "Khám phá chi tiết những gì diễn ra đằng sau một yêu cầu web: phân giải tên miền DNS phân cấp, thiết lập kết nối tin cậy TCP và mã hóa an toàn với TLS 1.3.",
    "content": {
      "scope": "DNS hierarchy (Root, TLD, Authoritative, Recursive resolver, Records A, CNAME, MX), TCP 3-way handshake (SYN, SYN-ACK, ACK), TLS 1.3 handshake, Diffie-Hellman key exchange.",
      "inScope": [
        "Quy trình phân giải tên miền đệ quy qua các tầng máy chủ DNS",
        "Cơ chế bắt tay ba bước (3-Way Handshake) thiết lập kết nối có thứ tự của TCP",
        "Bảo mật truyền thông bằng TLS 1.3 với bắt tay 1-RTT tối ưu",
        "Xác minh chuỗi chứng chỉ số và trao đổi khóa bí mật an toàn"
      ],
      "outOfScope": [
        "Thiết kế thuật toán phân luồng cáp quang vật lý."
      ],
      "outcomes": [
        {
          "id": "net-proto.outcome.dns",
          "description": "Chẩn đoán đường từ name resolution tới transport: kiểm tra resolver/cache bằng dig/nslookup rồi phân biệt lỗi record DNS với retransmission, timeout hoặc kết nối TCP."
        },
        {
          "id": "net-proto.outcome.tls",
          "description": "Giải thích TLS bảo vệ dữ liệu trên kết nối tới điểm kết thúc TLS; phân biệt full handshake TLS 1.3 1-RTT với 0-RTT tùy điều kiện, cùng rủi ro replay của early data và nhu cầu bảo vệ các chặng sau proxy."
        },
        {
          "id": "net-proto.outcome.tcp",
          "description": "Giải thích byte stream có thứ tự, retransmission và trách nhiệm framing/timeout ở ứng dụng."
        }
      ],
      "coreIdeas": [
        {
          "id": "net.tcp-reliability",
          "title": "TCP cung cấp byte stream có thứ tự trong một kết nối",
          "explanation": "TCP cung cấp byte stream có thứ tự và cơ chế xác nhận/truyền lại trong kết nối; ứng dụng vẫn phải định nghĩa framing, timeout và xử lý disconnect. Mất gói có thể gây retransmission, tăng trễ hoặc giảm throughput; timeout không cho biết một side effect đã commit hay chưa. Dùng idempotency/recovery cho request nghiệp vụ có kết quả chưa rõ. Trong chẩn đoán end-to-end, kiểm tra DNS record trước rồi transport timeout/retransmission; tên resolve thành công chưa chứng minh socket kết nối được.",
          "sourceIds": [
            "src.official.ietf-tcp"
          ],
          "outcomeIds": [
            "net-proto.outcome.tcp",
            "net-proto.outcome.dns"
          ]
        },
        {
          "id": "net.tls13-speed-security",
          "title": "TLS 1.3 loại bỏ các thuật toán mã hóa lỗi thời và cắt giảm thời gian bắt tay xuống một nửa",
          "explanation": "TLS 1.3 thường hoàn tất bắt tay đầy đủ trong một round trip sau khi có kết nối transport; 0-RTT chỉ áp dụng khi điều kiện session resumption phù hợp và có rủi ro replay cho dữ liệu sớm. TLS xác thực peer theo cấu hình trust và bảo vệ confidentiality/integrity trên đoạn kết nối đó. TLS terminate ở proxy nghĩa là cần bảo vệ riêng đoạn proxy-to-origin.",
          "sourceIds": [
            "src.official.ietf-tls"
          ],
          "outcomeIds": [
            "net-proto.outcome.tls"
          ]
        },
        {
          "id": "net.dns-resolution-path",
          "title": "DNS phân giải tên qua resolver và cache trước khi kết nối IP",
          "explanation": "Stub/client hỏi recursive resolver; resolver có thể trả cache còn hạn hoặc truy vấn hệ thống phân cấp tới authoritative nameserver. A/AAAA, CNAME và MX có mục đích khác nhau; TTL giới hạn tuổi cache nhưng không đồng bộ mọi client. DNS thành công chỉ cung cấp record, chưa chứng minh route/TCP/TLS hay service hoạt động.",
          "sourceIds": [
            "network.rfc1034",
            "network.rfc1035"
          ],
          "outcomeIds": [
            "net-proto.outcome.dns"
          ]
        }
      ],
      "sourceIds": [
        "src.official.ietf-tcp",
        "src.official.ietf-tls",
        "network.rfc1034",
        "network.rfc1035"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.ietf-tcp",
          "supports": "TCP biến một mạng IP chập chờn thành một dòng dữ liệu byte tin cậy, không mất mát và đúng thứ tự",
          "coreIdeaIds": [
            "net.tcp-reliability"
          ]
        },
        {
          "sourceId": "src.official.ietf-tls",
          "supports": "TLS 1.3 loại bỏ các thuật toán mã hóa lỗi thời và cắt giảm thời gian bắt tay xuống một nửa",
          "coreIdeaIds": [
            "net.tls13-speed-security"
          ]
        },
        {
          "sourceId": "network.rfc1034",
          "supports": "DNS concepts, resolver path and cache boundaries",
          "coreIdeaIds": [
            "net.dns-resolution-path"
          ]
        },
        {
          "sourceId": "network.rfc1035",
          "supports": "DNS record types and resolver details",
          "coreIdeaIds": [
            "net.dns-resolution-path"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "network-protocols-core.review.01",
          "prompt": "Server đã ghi đơn hàng nhưng phản hồi bị mất. TCP retry có chứng minh thao tác chỉ chạy một lần không?",
          "answer": "Không; TCP truyền lại byte trong kết nối, không bảo đảm tính duy nhất nghiệp vụ. Hãy dùng khóa idempotency.",
          "explanation": "Client có thể không biết request đã commit hay chưa dù server đã xử lý.",
          "coreIdeaIds": [
            "net.tcp-reliability"
          ]
        },
        {
          "id": "network-protocols-core.review.02",
          "prompt": "Vì sao một lần đọc TCP có thể chỉ trả về một phần thông điệp ứng dụng?",
          "answer": "TCP cung cấp luồng byte có thứ tự, không giữ ranh giới thông điệp; ứng dụng phải định nghĩa framing.",
          "explanation": "Một lần ghi ở bên gửi không bắt buộc tương ứng với một lần đọc bên nhận.",
          "coreIdeaIds": [
            "net.tcp-reliability"
          ]
        },
        {
          "id": "network-protocols-core.review.03",
          "prompt": "Yêu cầu thanh toán gửi qua TLS 1.3 0-RTT có rủi ro gì?",
          "answer": "Dữ liệu sớm có thể bị phát lại; tránh thao tác không idempotent hoặc bảo vệ bằng cơ chế chống replay.",
          "explanation": "Giảm lượt bắt tay đánh đổi với khả năng replay của early data.",
          "coreIdeaIds": [
            "net.tls13-speed-security"
          ]
        },
        {
          "id": "network-protocols-core.review.04",
          "prompt": "Cipher mạnh nhưng hostname của chứng chỉ không khớp. Danh tính server đã được xác minh chưa?",
          "answer": "Chưa; mã hóa tới peer không được xác thực không chứng minh đó là máy chủ dự định.",
          "explanation": "Khớp hostname bổ sung cho việc kiểm tra chuỗi tin cậy của chứng chỉ.",
          "coreIdeaIds": [
            "net.tls13-speed-security"
          ]
        },
        {
          "id": "network-protocols-core.review.05",
          "prompt": "Mất gói có thể ảnh hưởng độ trễ ứng dụng TCP thế nào?",
          "answer": "Truyền lại và điều khiển tắc nghẽn có thể giữ độ tin cậy nhưng tăng trễ hoặc giảm thông lượng.",
          "explanation": "TCP ưu tiên luồng byte tin cậy nên phục hồi mất gói có thể làm chậm dữ liệu sau đó.",
          "coreIdeaIds": [
            "net.tcp-reliability"
          ]
        },
        {
          "id": "network-protocols-core.review.dns",
          "prompt": "Authoritative A record vừa đổi nhưng resolver trả IP cũ. Điều gì cần kiểm tra trước?",
          "answer": "Resolver/query type và TTL của câu trả lời đang cache; lưu kết quả trước khi flush hoặc đổi resolver.",
          "explanation": "Cache không đồng bộ cùng lúc và câu trả lời vẫn có thể còn hạn.",
          "coreIdeaIds": [
            "net.dns-resolution-path"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Client timeout sau lệnh tạo đơn nên tra cứu bằng idempotency key trước khi gửi lại."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Endpoint thanh toán không nên nhận thao tác không idempotent qua TLS 0-RTT nếu không có bảo vệ replay."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Các giao thức Mạng cốt lõi: DNS, TCP 3-Way Handshake và Bắt tay TLS 1.3",
      "sourceIds": [
        "src.official.ietf-tcp",
        "src.official.ietf-tls",
        "network.rfc1034",
        "network.rfc1035"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "networking-dns-resolution",
    "title": "DNS resolution và cache",
    "summary": "Theo dõi resolver tới bản ghi có thẩm quyền, đọc TTL và phân biệt kết quả cache với lỗi kết nối ứng dụng.",
    "content": {
      "scope": "Stub/local resolver, recursive resolver, authoritative data, record lookup và cache TTL; dùng `dig` hoặc `nslookup` làm phép kiểm tra quan sát. DNSSEC operations và quản trị zone ngoài phạm vi.",
      "inScope": [
        "Vai trò resolver đệ quy và authoritative name server.",
        "A/AAAA/CNAME ở mức đọc kết quả, TTL và cache visibility.",
        "Phân biệt lỗi resolution với lỗi route, transport, TLS hoặc HTTP."
      ],
      "outOfScope": [
        "Tự vận hành authoritative DNS, DNSSEC key management hoặc registrar.",
        "Cam kết mọi client cập nhật cùng lúc sau thay đổi DNS."
      ],
      "outcomes": [
        {
          "id": "networking-dns-resolution.outcome.resolver-path",
          "description": "Lần theo truy vấn từ resolver phía client qua resolver đệ quy tới nguồn có thẩm quyền và nhận diện loại bản ghi được trả về."
        },
        {
          "id": "networking-dns-resolution.outcome.ttl-cache",
          "description": "Giải thích TTL giới hạn tuổi cache nhưng không đồng bộ mọi cache cùng lúc; xác định resolver nào đã được hỏi khi kiểm tra thay đổi."
        },
        {
          "id": "networking-dns-resolution.outcome.diagnosis",
          "description": "Dùng kết quả `dig`/`nslookup` để phân biệt sai record, NXDOMAIN/servfail và lỗi xảy ra sau khi đã có địa chỉ."
        }
      ],
      "coreIdeas": [
        {
          "id": "networking-dns-resolution.resolver-path",
          "title": "Resolver che giấu chuỗi tra cứu nhưng không xóa các ranh giới",
          "explanation": "Ứng dụng thường hỏi stub resolver cục bộ; resolver đệ quy có thể trả cache hoặc lần lượt truy vấn name server có thẩm quyền. Loại record và câu trả lời phụ thuộc tên, loại truy vấn và trạng thái dữ liệu. Kết quả A/AAAA cho biết địa chỉ được phân giải, không chứng minh route, port hay service khỏe.",
          "sourceIds": [
            "network.book.ipv4-companions",
            "network.rfc1034"
          ],
          "outcomeIds": [
            "networking-dns-resolution.outcome.resolver-path"
          ]
        },
        {
          "id": "networking-dns-resolution.ttl-and-cache",
          "title": "TTL giới hạn thời gian lưu một câu trả lời DNS",
          "explanation": "Resolver cache dữ liệu trong khoảng TTL mà record cho phép; thay đổi ở authoritative server vì thế có thể chưa xuất hiện tại cache còn hạn. Hãy ghi tên resolver được hỏi, query type và thời điểm khi so sánh câu trả lời. TTL không phải một đồng hồ đồng bộ chung cho browser, OS, recursive resolver và ứng dụng.",
          "sourceIds": [
            "network.book.ipv4-companions",
            "network.rfc1034",
            "network.rfc1035"
          ],
          "outcomeIds": [
            "networking-dns-resolution.outcome.ttl-cache"
          ]
        },
        {
          "id": "networking-dns-resolution.resolution-diagnostics",
          "title": "Kiểm tra đúng resolver trước khi chuyển sang lớp kế tiếp",
          "explanation": "`dig` hoặc `nslookup` giúp ghi lại câu trả lời, resolver được hỏi và loại record. Nếu tên không có record, điều tra DNS; nếu đã có địa chỉ nhưng TCP timeout, tiếp tục kiểm tra route/firewall/port; nếu TLS báo sai tên, so hostname với certificate. Đừng sửa cache hoặc đổi resolver ngẫu nhiên trước khi lưu câu trả lời ban đầu.",
          "sourceIds": [
            "network.book.ipv4-companions",
            "network.sre.troubleshooting"
          ],
          "outcomeIds": [
            "networking-dns-resolution.outcome.diagnosis"
          ]
        }
      ],
      "sourceIds": [
        "network.book.ipv4-companions",
        "network.rfc1034",
        "network.rfc1035",
        "network.sre.troubleshooting"
      ],
      "learningReferences": [
        {
          "sourceId": "network.book.ipv4-companions",
          "supports": "Resolver che giấu chuỗi tra cứu nhưng không xóa các ranh giới; TTL giới hạn thời gian lưu một câu trả lời DNS; Kiểm tra đúng resolver trước khi chuyển sang lớp kế tiếp",
          "coreIdeaIds": [
            "networking-dns-resolution.resolver-path",
            "networking-dns-resolution.ttl-and-cache",
            "networking-dns-resolution.resolution-diagnostics"
          ]
        },
        {
          "sourceId": "network.rfc1034",
          "supports": "Resolver che giấu chuỗi tra cứu nhưng không xóa các ranh giới; TTL giới hạn thời gian lưu một câu trả lời DNS",
          "coreIdeaIds": [
            "networking-dns-resolution.resolver-path",
            "networking-dns-resolution.ttl-and-cache"
          ]
        },
        {
          "sourceId": "network.rfc1035",
          "supports": "TTL giới hạn thời gian lưu một câu trả lời DNS",
          "coreIdeaIds": [
            "networking-dns-resolution.ttl-and-cache"
          ]
        },
        {
          "sourceId": "network.sre.troubleshooting",
          "supports": "Kiểm tra đúng resolver trước khi chuyển sang lớp kế tiếp",
          "coreIdeaIds": [
            "networking-dns-resolution.resolution-diagnostics"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "networking-dns-resolution.review.01",
          "prompt": "DNS authoritative đã đổi nhưng một client vẫn nhận địa chỉ cũ. Nên ghi nhận gì?",
          "answer": "Resolver, loại truy vấn, thời điểm và TTL; các cache khác nhau có thể còn câu trả lời chưa hết hạn.",
          "explanation": "Kết quả phụ thuộc cache resolver và thời hạn bản ghi.",
          "coreIdeaIds": [
            "networking-dns-resolution.ttl-and-cache"
          ]
        },
        {
          "id": "networking-dns-resolution.review.02",
          "prompt": "Tên miền phân giải được nhưng TCP connect timeout. Cần điều tra tầng nào tiếp?",
          "answer": "Định tuyến, firewall, cổng đích và tiến trình lắng nghe; DNS thành công chỉ cung cấp địa chỉ.",
          "explanation": "Phân giải tên không kiểm tra đường truyền hay dịch vụ đang chạy.",
          "coreIdeaIds": [
            "networking-dns-resolution.resolution-diagnostics"
          ]
        },
        {
          "id": "networking-dns-resolution.review.03",
          "prompt": "Resolver đệ quy làm gì khi cache không có câu trả lời?",
          "answer": "Nó truy vấn các máy chủ DNS cần thiết tới authoritative, rồi trả và cache câu trả lời theo TTL cho phép.",
          "explanation": "Resolver thay client thực hiện chuỗi truy vấn để tìm câu trả lời.",
          "coreIdeaIds": [
            "networking-dns-resolution.resolver-path"
          ]
        },
        {
          "id": "networking-dns-resolution.review.04",
          "prompt": "Bản ghi A và AAAA cho kết quả khác nhau. Vì sao cần thử cả hai?",
          "answer": "Client có thể chọn đường IPv4 hoặc IPv6 khác nhau, làm lộ lỗi route/firewall riêng của từng giao thức.",
          "explanation": "Hai họ địa chỉ không nhất thiết đi qua cùng hạ tầng mạng.",
          "coreIdeaIds": [
            "networking-dns-resolution.resolution-diagnostics"
          ]
        },
        {
          "id": "networking-dns-resolution.review.05",
          "prompt": "TLS báo hostname không khớp dù DNS trả về IP. Có nên xóa cache DNS trước?",
          "answer": "Chưa; đối chiếu hostname yêu cầu với SAN của chứng chỉ và định tuyến proxy/origin trước.",
          "explanation": "Lỗi nhận dạng chứng chỉ thường không được sửa bằng xóa cache khi IP đã phân giải.",
          "coreIdeaIds": [
            "networking-dns-resolution.resolution-diagnostics"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Sau khi đổi bản ghi, resolver vẫn trả IP cũ trong TTL; đối chiếu resolver và thời điểm truy vấn."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Tên miền có A và AAAA nhưng kết nối chỉ lỗi IPv6; thử từng đường để khoanh vùng route/firewall."
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "Networking DNS resolution and caching",
      "sourceIds": [
        "network.book.ipv4-companions",
        "network.rfc1034",
        "network.rfc1035",
        "network.sre.troubleshooting"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "networking-fundamentals",
    "title": "Nền tảng mạng máy tính",
    "summary": "Theo dõi cách tên miền, địa chỉ, TCP, TLS và HTTP phối hợp trong một yêu cầu client-server.",
    "content": {
      "scope": "Các khái niệm cốt lõi về phân giải tên, địa chỉ, truyền tải, bảo mật và giao thức ứng dụng để phân tích kết nối web cũng như lỗi dịch vụ. Thiết kế giao thức định tuyến nằm ngoài phạm vi.",
      "inScope": [
        "Theo dõi cách tên miền, địa chỉ, TCP, TLS và HTTP phối hợp trong một yêu cầu client-server.",
        "Các khái niệm cốt lõi về phân giải tên, địa chỉ, truyền tải, bảo mật và giao thức ứng dụng để phân tích kết nối web cũng như lỗi dịch vụ. Thiết kế giao thức định tuyến nằm ngoài phạm vi.",
        "So sánh UDP datagram với TCP byte stream có kết nối và không suy ra delivery hoặc application success chỉ từ việc gửi gói.",
        "Phân biệt semantics HTTP với cách truyền tải HTTP/1.1, HTTP/2 và HTTP/3; không suy ra application behavior chỉ từ phiên bản transport.",
        "Phân loại dấu hiệu của DNS, route/connect, TLS và HTTP theo thứ tự request, đồng thời ghi lại thời điểm và endpoint đã kiểm tra.",
        "Lần theo một request qua link, IP, transport và application; xác định lớp của triệu chứng trước khi chọn phép kiểm tra tiếp theo.",
        "Phân biệt IP đích với TCP/UDP port và nhận biết route, socket listener, transport và ứng dụng là các ranh giới lỗi khác nhau."
      ],
      "outOfScope": [
        "Ôn thi chứng chỉ riêng của nhà cung cấp và tra cứu API toàn diện."
      ],
      "outcomes": [
        {
          "id": "networking-fundamentals.outcome.udp-tcp",
          "description": "So sánh UDP datagram với TCP byte stream có kết nối và không suy ra delivery hoặc application success chỉ từ việc gửi gói."
        },
        {
          "id": "networking-fundamentals.outcome.http-versions",
          "description": "Phân biệt semantics HTTP với cách truyền tải HTTP/1.1, HTTP/2 và HTTP/3; không suy ra application behavior chỉ từ phiên bản transport."
        },
        {
          "id": "networking-fundamentals.outcome.request-trace",
          "description": "Phân loại dấu hiệu của DNS, route/connect, TLS và HTTP theo thứ tự request, đồng thời ghi lại thời điểm và endpoint đã kiểm tra."
        },
        {
          "id": "networking-fundamentals.outcome.layers",
          "description": "Lần theo một request qua link, IP, transport và application; xác định lớp của triệu chứng trước khi chọn phép kiểm tra tiếp theo."
        },
        {
          "id": "networking-fundamentals.outcome.ports",
          "description": "Phân biệt IP đích với TCP/UDP port và nhận biết route, socket listener, transport và ứng dụng là các ranh giới lỗi khác nhau."
        }
      ],
      "coreIdeas": [
        {
          "id": "network.transport-choice",
          "title": "TCP và UDP cung cấp ngữ nghĩa khác nhau",
          "explanation": "TCP cung cấp byte stream có thứ tự qua kết nối và cơ chế truyền lại; ứng dụng vẫn phải xử lý đóng kết nối, timeout và lỗi đầu cuối. UDP gửi datagram không tạo cùng đảm bảo về thứ tự/giao nhận; ứng dụng xây độ tin cậy nếu cần. Cổng chỉ phân luồng endpoint trên transport, không tự mô tả service hay quyền truy cập.",
          "sourceIds": [
            "network.rfc9293"
          ],
          "outcomeIds": [
            "networking-fundamentals.outcome.udp-tcp"
          ]
        },
        {
          "id": "network.http-versions",
          "title": "HTTP semantics tách khỏi cách vận chuyển",
          "explanation": "Method, status và representation thuộc ngữ nghĩa HTTP; HTTP/1.1 và HTTP/2 thường chạy trên TCP/TLS còn HTTP/3 sử dụng QUIC trên UDP. Một API có thể giữ cùng semantics khi thay protocol version, nhưng framing, multiplexing, handshake và chẩn đoán ở lớp vận chuyển khác nhau. Kiểm tra implementation và negotiation thay vì đoán từ URL.",
          "sourceIds": [
            "network.mdnoverview.current",
            "network.rfc9110"
          ],
          "outcomeIds": [
            "networking-fundamentals.outcome.http-versions"
          ]
        },
        {
          "id": "network.request-trace",
          "title": "Theo dõi request theo các ranh giới",
          "explanation": "Tên không phân giải được trước khi có IP; IP đích có thể không định tuyến được; handshake TCP có thể timeout hoặc bị từ chối; TLS có thể thất bại do xác thực chứng chỉ; HTTP mới xuất hiện sau khi transport/security đã thiết lập. Proxy hoặc load balancer có thể tạo response riêng. Lưu timestamp, đích, lỗi và lớp quan sát được; không tắt kiểm tra TLS như cách xử lý.",
          "sourceIds": [
            "network.mdnoverview.current",
            "network.rfc9293"
          ],
          "outcomeIds": [
            "networking-fundamentals.outcome.request-trace"
          ]
        },
        {
          "id": "network.layers-and-packets",
          "title": "Mỗi lớp giữ một phần trách nhiệm của request",
          "explanation": "Link chuyển frame trên một kết nối cục bộ; IP định địa chỉ và chuyển packet qua các mạng; TCP hoặc UDP cung cấp cách giao tiếp giữa các endpoint; ứng dụng định nghĩa request và response. Lỗi “không kết nối được” còn quá rộng: hãy xác định lớp nào đã có bằng chứng thành công rồi kiểm tra lớp kế tiếp. Mô hình lớp giúp khoanh vùng mà không biến từng lớp thành một bảo đảm cho lớp trên.",
          "sourceIds": [
            "network.book.overview",
            "network.rfc1122"
          ],
          "outcomeIds": [
            "networking-fundamentals.outcome.layers"
          ]
        },
        {
          "id": "network.transport-endpoints",
          "title": "Địa chỉ và port cùng xác định endpoint transport",
          "explanation": "IP cho biết host hoặc interface được định tuyến tới; port phân biệt endpoint TCP/UDP trên host. TCP giữ luồng byte có thứ tự qua connection, còn UDP gửi datagram độc lập; port đang mở không chứng minh ứng dụng đã nhận, xác thực hay hoàn tất side effect. Khi chẩn đoán, ghi rõ protocol, địa chỉ, port và kết quả kết nối thay vì chỉ nói “host hoạt động”.",
          "sourceIds": [
            "network.book.tcp",
            "network.book.udp",
            "network.rfc9293",
            "network.rfc768"
          ],
          "outcomeIds": [
            "networking-fundamentals.outcome.udp-tcp",
            "networking-fundamentals.outcome.ports"
          ]
        },
        {
          "id": "network.request-diagnosis",
          "title": "Chọn bước kiểm tra theo bằng chứng gần nhất",
          "explanation": "Bắt đầu với host, port, protocol và thời điểm lỗi; phân biệt không phân giải được tên, không tới được route, TCP bị từ chối hoặc timeout, TLS không xác thực được peer, và HTTP trả status. Một lần DNS thành công không chứng minh port reachable; một TCP connect thành công không chứng minh API chấp nhận request. Thu hẹp phạm vi theo câu hỏi “ở đâu và điều gì vừa thay đổi”, rồi kiểm tra một giả thuyết mỗi lần.",
          "sourceIds": [
            "network.book.overview",
            "network.book.ipv4-companions",
            "network.sre.troubleshooting"
          ],
          "outcomeIds": [
            "networking-fundamentals.outcome.request-trace"
          ]
        }
      ],
      "sourceIds": [
        "network.rfc9293",
        "network.mdnoverview.current",
        "network.rfc9110",
        "network.book.overview",
        "network.rfc1122",
        "network.book.tcp",
        "network.book.udp",
        "network.rfc768",
        "network.book.ipv4-companions",
        "network.sre.troubleshooting"
      ],
      "granularityRationale": "Đây là năng lực có thể tái sử dụng, gồm các quyết định và dạng lỗi liên quan; lệnh, API và ví dụ riêng lẻ được giữ làm nội dung giảng dạy.",
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "learningReferences": [
        {
          "sourceId": "network.rfc9293",
          "supports": "TCP và UDP cung cấp ngữ nghĩa khác nhau; Theo dõi request theo các ranh giới; Địa chỉ và port cùng xác định endpoint transport",
          "coreIdeaIds": [
            "network.transport-choice",
            "network.request-trace",
            "network.transport-endpoints"
          ]
        },
        {
          "sourceId": "network.mdnoverview.current",
          "supports": "HTTP semantics tách khỏi cách vận chuyển; Theo dõi request theo các ranh giới",
          "coreIdeaIds": [
            "network.http-versions",
            "network.request-trace"
          ]
        },
        {
          "sourceId": "network.rfc9110",
          "supports": "HTTP semantics tách khỏi cách vận chuyển",
          "coreIdeaIds": [
            "network.http-versions"
          ]
        },
        {
          "sourceId": "network.book.overview",
          "supports": "Mỗi lớp giữ một phần trách nhiệm của request; Chọn bước kiểm tra theo bằng chứng gần nhất",
          "coreIdeaIds": [
            "network.layers-and-packets",
            "network.request-diagnosis"
          ]
        },
        {
          "sourceId": "network.rfc1122",
          "supports": "Mỗi lớp giữ một phần trách nhiệm của request",
          "coreIdeaIds": [
            "network.layers-and-packets"
          ]
        },
        {
          "sourceId": "network.book.tcp",
          "supports": "Địa chỉ và port cùng xác định endpoint transport",
          "coreIdeaIds": [
            "network.transport-endpoints"
          ]
        },
        {
          "sourceId": "network.book.udp",
          "supports": "Địa chỉ và port cùng xác định endpoint transport",
          "coreIdeaIds": [
            "network.transport-endpoints"
          ]
        },
        {
          "sourceId": "network.rfc768",
          "supports": "Địa chỉ và port cùng xác định endpoint transport",
          "coreIdeaIds": [
            "network.transport-endpoints"
          ]
        },
        {
          "sourceId": "network.book.ipv4-companions",
          "supports": "Chọn bước kiểm tra theo bằng chứng gần nhất",
          "coreIdeaIds": [
            "network.request-diagnosis"
          ]
        },
        {
          "sourceId": "network.sre.troubleshooting",
          "supports": "Chọn bước kiểm tra theo bằng chứng gần nhất",
          "coreIdeaIds": [
            "network.request-diagnosis"
          ]
        }
      ],
      "reviewQuestions": [
        {
          "id": "networking-fundamentals.review.01",
          "prompt": "DNS phân giải và TCP kết nối được nhưng HTTPS lỗi. Bằng chứng nào cần kiểm tra tiếp?",
          "answer": "Bắt tay TLS, chuỗi chứng chỉ và hostname; thành công ở tầng thấp chưa chứng minh tầng kế tiếp đúng.",
          "explanation": "HTTPS cần xác thực và thiết lập TLS sau kết nối TCP.",
          "coreIdeaIds": [
            "network.request-diagnosis"
          ]
        },
        {
          "id": "networking-fundamentals.review.02",
          "prompt": "Cổng 443 có phản hồi. Điều đó chứng minh caller đã được cấp quyền chưa?",
          "answer": "Chưa; kết nối tới transport không nói gì về danh tính HTTP hoặc quyền trên tài nguyên.",
          "explanation": "Reachability và authorization là hai vấn đề riêng.",
          "coreIdeaIds": [
            "network.transport-endpoints"
          ]
        },
        {
          "id": "networking-fundamentals.review.03",
          "prompt": "Vì sao HTTP/3 có thể lỗi trong khi HTTP/2 chạy được trên cùng URL?",
          "answer": "HTTP/3 dùng QUIC trên UDP, còn HTTP/2 thường chạy trên TCP; firewall và đường truyền có thể khác nhau.",
          "explanation": "Hai phiên bản ứng dụng dùng transport khác nên kết quả kết nối có thể khác.",
          "coreIdeaIds": [
            "network.http-versions"
          ]
        },
        {
          "id": "networking-fundamentals.review.04",
          "prompt": "Client timeout sau khi ghi dữ liệu nhưng server có thể đã commit. Transport tin cậy có cho biết kết quả ghi không?",
          "answer": "Không; ứng dụng cần khóa idempotency hoặc tra cứu trạng thái để xử lý kết quả chưa rõ.",
          "explanation": "TCP xác nhận truyền byte, không xác nhận trạng thái nghiệp vụ.",
          "coreIdeaIds": [
            "network.request-trace"
          ]
        },
        {
          "id": "networking-fundamentals.review.05",
          "prompt": "Ghi chú sự cố cần dữ liệu gì để xác định tầng bị lỗi?",
          "answer": "Thời điểm, endpoint, resolver, giao thức/cổng, lỗi chính xác và hop/tầng cuối cùng đã thành công.",
          "explanation": "Các mốc quan sát giúp thu hẹp vị trí sự cố thay vì suy đoán theo triệu chứng.",
          "coreIdeaIds": [
            "network.transport-endpoints"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "HTTPS lỗi sau khi TCP thành công; kiểm tra handshake, SAN và chuỗi chứng chỉ để xác định tầng lỗi."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "HTTP/3 không qua firewall chặn UDP trong khi HTTP/2 qua TCP vẫn hoạt động."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng mạng máy tính",
      "sourceIds": [
        "network.rfc9293",
        "network.mdnoverview.current",
        "network.rfc9110",
        "network.book.overview",
        "network.rfc1122",
        "network.book.tcp",
        "network.book.udp",
        "network.rfc768",
        "network.book.ipv4-companions",
        "network.sre.troubleshooting"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "networking-intermediaries",
    "title": "Proxy, load balancer và trust boundary",
    "summary": "Nhận diện intermediary trên request path, kiểm tra trạng thái backend và giới hạn trust với forwarded headers.",
    "content": {
      "scope": "Forward/reverse proxy, backend selection và health state, response/timeout theo từng hop, cùng trust boundary của forwarded metadata. Không bao gồm tuning vendor hoặc thuật toán load balancing production.",
      "inScope": [
        "Vị trí và vai trò forward/reverse proxy.",
        "Load balancer chọn backend và ý nghĩa hữu hạn của health check.",
        "Phân biệt lỗi client, proxy/upstream, TLS và application response.",
        "Chỉ tin forwarded client metadata từ proxy nằm trong trust configuration."
      ],
      "outOfScope": [
        "Cấu hình CDN hoặc sản phẩm ingress cụ thể.",
        "Thuật toán phân phối traffic và SLO production tuning."
      ],
      "outcomes": [
        {
          "id": "networking-intermediaries.outcome.proxy",
          "description": "Vẽ vị trí proxy so với client/origin và giải thích proxy nhận request, chuyển tiếp hoặc xử lý response ở đâu."
        },
        {
          "id": "networking-intermediaries.outcome.load-balancer",
          "description": "Giải thích chọn backend và health state, đồng thời nêu vì sao health check xanh không chứng minh toàn bộ user path khỏe."
        },
        {
          "id": "networking-intermediaries.outcome.diagnosis",
          "description": "Ghi endpoint, thời điểm, TLS boundary và status/hop quan sát được để khoanh vùng lỗi request."
        },
        {
          "id": "networking-intermediaries.outcome.security",
          "description": "Chỉ tin forwarded client address từ proxy được cấu hình tin cậy; không dùng header do caller gửi làm danh tính hoặc quyền."
        }
      ],
      "coreIdeas": [
        {
          "id": "networking-intermediaries.proxy",
          "title": "Proxy là một hop có thể thay đổi nơi kết thúc giao thức",
          "explanation": "Forward proxy đại diện phía client; reverse proxy nhận request phía trước origin. Proxy có thể lọc, cache hoặc kết thúc TLS nên client, proxy và origin có thể thấy connection/header khác nhau. Khi điều tra hãy xác định log thuộc hop nào thay vì coi mọi response là do ứng dụng cuối tạo.",
          "sourceIds": [
            "network.mdnoverview.current"
          ],
          "outcomeIds": [
            "networking-intermediaries.outcome.proxy"
          ]
        },
        {
          "id": "networking-intermediaries.load-balancer",
          "title": "Health check chỉ nói về điều kiện đã được kiểm tra",
          "explanation": "Load balancer chọn một backend trong pool theo policy và health signal. Check quá nông có thể đánh dấu instance khỏe dù use case cần thiết đã lỗi; check quá rộng có thể loại nhiều instance vì một dependency chung. Đối chiếu client-to-proxy, proxy-to-backend và backend dependency để hiểu scope của trạng thái “healthy”.",
          "sourceIds": [
            "network.sre.load-balancing-datacenter"
          ],
          "outcomeIds": [
            "networking-intermediaries.outcome.load-balancer"
          ]
        },
        {
          "id": "networking-intermediaries.diagnosis",
          "title": "Ghi nhận từng hop thay vì suy từ một status",
          "explanation": "502/503 hoặc timeout có thể được sinh bởi intermediary, origin hoặc dependency; status một mình chưa xác định nguyên nhân. So thời điểm, endpoint, connection/TLS result và log của hop kế tiếp; dùng triage/examine/diagnose để giảm tập giả thuyết. Kiểm tra cùng request identity đã làm sạch thay vì bật log body chứa dữ liệu nhạy cảm.",
          "sourceIds": [
            "network.sre.troubleshooting",
            "network.sre.load-balancing-datacenter"
          ],
          "outcomeIds": [
            "networking-intermediaries.outcome.diagnosis"
          ]
        },
        {
          "id": "networking-intermediaries.forwarded-trust",
          "title": "Forwarded header chỉ đáng tin sau cấu hình proxy có chủ đích",
          "explanation": "Forwarded headers do client gửi có thể giả mạo. Chỉ tin header sau khi ingress được kiểm soát xóa giá trị đầu vào, ghi giá trị mới, và ứng dụng giới hạn đúng số hop/proxy tin cậy theo topology. IP nguồn chỉ là tín hiệu mạng, không phải danh tính hay quyết định authorization; tránh log nguyên header không giới hạn.",
          "sourceIds": [
            "network.express.trust-proxy"
          ],
          "outcomeIds": [
            "networking-intermediaries.outcome.security"
          ]
        }
      ],
      "sourceIds": [
        "network.mdnoverview.current",
        "network.sre.load-balancing-datacenter",
        "network.sre.troubleshooting",
        "network.express.trust-proxy"
      ],
      "learningReferences": [
        {
          "sourceId": "network.mdnoverview.current",
          "supports": "Proxy là một hop có thể thay đổi nơi kết thúc giao thức",
          "coreIdeaIds": [
            "networking-intermediaries.proxy"
          ]
        },
        {
          "sourceId": "network.sre.load-balancing-datacenter",
          "supports": "Health check chỉ nói về điều kiện đã được kiểm tra; Ghi nhận từng hop thay vì suy từ một status",
          "coreIdeaIds": [
            "networking-intermediaries.load-balancer",
            "networking-intermediaries.diagnosis"
          ]
        },
        {
          "sourceId": "network.sre.troubleshooting",
          "supports": "Ghi nhận từng hop thay vì suy từ một status",
          "coreIdeaIds": [
            "networking-intermediaries.diagnosis"
          ]
        },
        {
          "sourceId": "network.express.trust-proxy",
          "supports": "Forwarded header chỉ đáng tin sau cấu hình proxy có chủ đích",
          "coreIdeaIds": [
            "networking-intermediaries.forwarded-trust"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "networking-intermediaries.review.01",
          "prompt": "Client tự gửi `X-Forwarded-For` giả. Ingress đáng tin cần làm gì?",
          "answer": "Xóa giá trị đầu vào rồi ghi giá trị ingress xác định; ứng dụng chỉ tin số hop proxy đã cấu hình.",
          "explanation": "Nếu giữ header do client kiểm soát, log và chính sách IP có thể bị giả mạo.",
          "coreIdeaIds": [
            "networking-intermediaries.forwarded-trust"
          ]
        },
        {
          "id": "networking-intermediaries.review.02",
          "prompt": "Health check xanh nhưng checkout lỗi do database. Probe đã chứng minh điều gì?",
          "answer": "Chỉ chứng minh phép kiểm tra được cấu hình đã qua, không chứng minh nghiệp vụ hoạt động.",
          "explanation": "Phạm vi health check quyết định chính xác điều nó xác nhận.",
          "coreIdeaIds": [
            "networking-intermediaries.load-balancer"
          ]
        },
        {
          "id": "networking-intermediaries.review.03",
          "prompt": "Trình duyệt thấy 502. Làm sao xác định nơi tạo lỗi?",
          "answer": "Đối chiếu request ID và thời điểm giữa log proxy/origin, gồm kết quả kết nối upstream.",
          "explanation": "502 có thể do proxy tạo khi upstream lỗi nên cần tương quan hai phía.",
          "coreIdeaIds": [
            "networking-intermediaries.diagnosis"
          ]
        },
        {
          "id": "networking-intermediaries.review.04",
          "prompt": "Readiness kiểm tra sâu thất bại do database dùng chung. Có thể xảy ra điều gì?",
          "answer": "Toàn bộ instance bị loại khỏi load balancer cùng lúc; readiness nên phản ánh instance có thể nhận traffic an toàn hay không.",
          "explanation": "Phụ thuộc sâu dùng chung có thể khiến tất cả bản sao bị đánh dấu không sẵn sàng.",
          "coreIdeaIds": [
            "networking-intermediaries.load-balancer"
          ]
        },
        {
          "id": "networking-intermediaries.review.05",
          "prompt": "Reverse proxy cache JSON theo đường dẫn nhưng response chứa dữ liệu từng người dùng. Rủi ro là gì?",
          "answer": "Rò dữ liệu giữa người dùng; cần cache key đúng hoặc chính sách không lưu response riêng tư.",
          "explanation": "Cache key chỉ theo path khiến nhiều danh tính dùng chung một bản sao.",
          "coreIdeaIds": [
            "networking-intermediaries.proxy"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Ingress xóa `X-Forwarded-For` do client gửi rồi tạo header đáng tin của chính nó."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Readiness không nên loại mọi replica chỉ vì dependency dùng chung lỗi nếu instance vẫn phục vụ an toàn."
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "Networking proxies, load balancing and diagnosis",
      "sourceIds": [
        "network.mdnoverview.current",
        "network.sre.load-balancing-datacenter",
        "network.sre.troubleshooting",
        "network.express.trust-proxy"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "networking-tls-certificates",
    "title": "TLS và chứng chỉ máy chủ",
    "summary": "Hiểu handshake, xác thực hostname/chứng chỉ và giới hạn bảo vệ của kênh TLS.",
    "content": {
      "scope": "Handshake TLS ở mức khái niệm, chứng chỉ máy chủ, hostname/trust validation và HTTPS. Không bao gồm tự triển khai thuật toán mật mã hoặc vận hành PKI nội bộ.",
      "inScope": [
        "Thỏa thuận tham số bảo mật và thiết lập khóa trong handshake.",
        "Xác minh certificate chain, hostname và thời hạn theo trust store client.",
        "Ranh giới giữa bảo vệ transport với authentication/authorization trong ứng dụng."
      ],
      "outOfScope": [
        "Tự xây TLS stack, PKI hoặc quy trình CA.",
        "Chọn cipher suite theo benchmark production hoặc audit hệ thống hoàn chỉnh."
      ],
      "outcomes": [
        {
          "id": "networking-tls-certificates.outcome.handshake",
          "description": "Mô tả handshake TLS thiết lập tham số và khóa trước khi gửi dữ liệu ứng dụng qua kênh bảo vệ."
        },
        {
          "id": "networking-tls-certificates.outcome.certificate-identity",
          "description": "Kiểm tra hostname, chain of trust và thời hạn chứng chỉ; không tắt xác minh để né lỗi."
        },
        {
          "id": "networking-tls-certificates.outcome.security-boundary",
          "description": "Giải thích TLS bảo vệ kênh tới điểm kết thúc TLS nhưng không tự xác thực user hoặc cấp quyền trong ứng dụng."
        }
      ],
      "coreIdeas": [
        {
          "id": "networking-tls-certificates.handshake",
          "title": "Handshake tạo kênh trước khi request HTTP đi qua",
          "explanation": "TLS handshake thương lượng phiên bản/cipher và tạo khóa phiên; certificate thường giúp client xác thực danh tính server theo hostname và trust store. TLS 1.3 và TLS 1.2 khác chi tiết bắt tay; không mô tả một chuỗi cố định cho mọi cấu hình. Chỉ request HTTP sau khi handshake thành công, và nếu proxy terminate TLS thì bảo mật đoạn tiếp theo riêng.",
          "sourceIds": [
            "network.mdntls.current",
            "network.rfc8446"
          ],
          "outcomeIds": [
            "networking-tls-certificates.outcome.handshake"
          ]
        },
        {
          "id": "networking-tls-certificates.certificate-validation",
          "title": "Certificate phải khớp hostname và chuỗi tin cậy",
          "explanation": "Client cần xác minh chain tới CA được tin, hostname khớp Subject Alternative Name và thời hạn/chính sách phù hợp. Chứng chỉ có chữ ký hợp lệ nhưng cấp cho tên khác vẫn không xác thực peer mong muốn. Sửa chain, hostname hoặc renewal; không tắt xác minh để che lỗi, đặc biệt với client gửi credential.",
          "sourceIds": [
            "network.mdntls.current",
            "network.owasp.tls.current"
          ],
          "outcomeIds": [
            "networking-tls-certificates.outcome.certificate-identity"
          ]
        },
        {
          "id": "networking-tls-certificates.transport-boundary",
          "title": "TLS không thay thế quyền ứng dụng",
          "explanation": "TLS bảo vệ dữ liệu giữa hai đầu TLS cụ thể. Nếu load balancer giải mã rồi gửi HTTP nội bộ, segment nội bộ không có cùng bảo vệ; nếu re-encrypt, phải xác minh certificate ở upstream. Vẽ rõ nơi kết thúc TLS, dữ liệu nhạy cảm và trust boundary để chọn TLS nội bộ, network controls và log an toàn.",
          "sourceIds": [
            "network.mdntls.current",
            "network.owasp.tls.current"
          ],
          "outcomeIds": [
            "networking-tls-certificates.outcome.security-boundary"
          ]
        }
      ],
      "sourceIds": [
        "network.mdntls.current",
        "network.rfc8446",
        "network.owasp.tls.current"
      ],
      "learningReferences": [
        {
          "sourceId": "network.mdntls.current",
          "supports": "Handshake tạo kênh trước khi request HTTP đi qua; Certificate phải khớp hostname và chuỗi tin cậy; TLS không thay thế quyền ứng dụng",
          "coreIdeaIds": [
            "networking-tls-certificates.handshake",
            "networking-tls-certificates.certificate-validation",
            "networking-tls-certificates.transport-boundary"
          ]
        },
        {
          "sourceId": "network.rfc8446",
          "supports": "Handshake tạo kênh trước khi request HTTP đi qua",
          "coreIdeaIds": [
            "networking-tls-certificates.handshake"
          ]
        },
        {
          "sourceId": "network.owasp.tls.current",
          "supports": "Certificate phải khớp hostname và chuỗi tin cậy; TLS không thay thế quyền ứng dụng",
          "coreIdeaIds": [
            "networking-tls-certificates.certificate-validation",
            "networking-tls-certificates.transport-boundary"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "networking-tls-certificates.review.01",
          "prompt": "Chuỗi CA được tin cậy nhưng SAN của chứng chỉ không có hostname yêu cầu. Có chấp nhận không?",
          "answer": "Không; việc khớp hostname là bước xác minh danh tính riêng.",
          "explanation": "Chứng chỉ hợp lệ cho tên khác không xác thực peer được yêu cầu.",
          "coreIdeaIds": [
            "networking-tls-certificates.certificate-validation"
          ]
        },
        {
          "id": "networking-tls-certificates.review.02",
          "prompt": "TLS kết thúc ở load balancer rồi backend dùng HTTP. Chặng nào còn lộ dữ liệu?",
          "answer": "Chặng từ load balancer tới backend; bảo vệ theo dữ liệu và ranh giới tin cậy mạng.",
          "explanation": "Mã hóa phía ngoài không tự bảo vệ hop sau điểm terminate TLS.",
          "coreIdeaIds": [
            "networking-tls-certificates.transport-boundary"
          ]
        },
        {
          "id": "networking-tls-certificates.review.03",
          "prompt": "Chứng chỉ hết hạn; vì sao không tắt xác minh để xử lý tạm?",
          "answer": "Cách đó bỏ xác thực peer và có thể cho phép nghe lén/giả mạo; hãy gia hạn hoặc sửa chuỗi/thời gian hệ thống.",
          "explanation": "TLS không kiểm tra chứng chỉ có thể mã hóa tới nhầm máy chủ.",
          "coreIdeaIds": [
            "networking-tls-certificates.certificate-validation"
          ]
        },
        {
          "id": "networking-tls-certificates.review.04",
          "prompt": "Request HTTP có được gửi trước bắt tay TLS của HTTPS không?",
          "answer": "Không; kết nối TLS được thiết lập trước khi gửi dữ liệu request HTTP được bảo vệ.",
          "explanation": "Bắt tay tạo kênh bảo vệ cho thông điệp ứng dụng.",
          "coreIdeaIds": [
            "networking-tls-certificates.handshake"
          ]
        },
        {
          "id": "networking-tls-certificates.review.05",
          "prompt": "Proxy mã hóa lại kết nối tới origin. Nó cần xác minh điều gì?",
          "answer": "Xác minh hostname upstream và chuỗi chứng chỉ origin; chứng chỉ ngoài phía client được kiểm tra riêng.",
          "explanation": "Hai kết nối TLS là hai ranh giới xác thực độc lập.",
          "coreIdeaIds": [
            "networking-tls-certificates.certificate-validation"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "TLS kết thúc ở load balancer không bảo vệ hop HTTP nội bộ; mã hóa backend theo ranh giới dữ liệu."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Proxy tới origin cần xác thực hostname upstream; bỏ kiểm tra chứng chỉ có thể kết nối nhầm máy chủ."
        }
      ]
    },
    "provenance": {
      "derivation": "BOOTSTRAP_PARAPHRASE",
      "topic": "Networking TLS, certificates and transport security",
      "sourceIds": [
        "network.mdntls.current",
        "network.rfc8446",
        "network.owasp.tls.current"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "neural-network-architectures",
    "title": "Mạng nơ-ron sâu và Kiến trúc Hiện đại với PyTorch",
    "summary": "Xây dựng mạng nơ-ron từ đầu bằng PyTorch: Tensors, Autograd, lớp tích chập (CNN), cơ chế Attention và kiến trúc Transformer.",
    "content": {
      "scope": "PyTorch, Tensor operations, Automatic Differentiation (Autograd), nn.Module, Loss functions, Optimizers (AdamW), Attention Mechanism, Transformers.",
      "inScope": [
        "Cơ chế tính gradient tự động với backward() và requires_grad",
        "Xây dựng vòng lặp huấn luyện (Training loop: forward, loss, backward, step)",
        "Lớp tích chập trích xuất đặc trưng không gian hình ảnh (CNN)",
        "Cơ chế tự chú ý (Self-Attention) và kiến trúc Transformer xử lý chuỗi văn bản"
      ],
      "outOfScope": [
        "Viết CUDA C++ kernel tùy biến cho GPU."
      ],
      "outcomes": [
        {
          "id": "pytorch.outcome.training-loop",
          "description": "Tự viết vòng lặp huấn luyện mô hình sâu có kiểm soát tính toán gradient và lưu checkpoint mô hình."
        },
        {
          "id": "pytorch.outcome.transformers",
          "description": "Giải thích và áp dụng cơ chế Self-Attention trong việc tính toán trọng số tương quan giữa các từ trong câu."
        },
        {
          "id": "pytorch.outcome.cnn",
          "description": "Giải thích shape và phép tích chập cơ bản khi dùng CNN cho dữ liệu dạng lưới như ảnh."
        }
      ],
      "coreIdeas": [
        {
          "id": "pytorch.autograd-graph",
          "title": "PyTorch xây dựng đồ thị tính toán động (Dynamic Computational Graph) trong thời gian chạy",
          "explanation": "Autograd ghi lại các phép toán có liên quan tới Tensor cần gradient khi grad mode đang bật; inference trong `no_grad`/`inference_mode`, tensor đã detach hoặc phép toán không khả vi có thể không tạo đường gradient. `loss.backward()` áp dụng chain rule ngược qua graph tới leaf parameters cần gradient. Gradient thường tích lũy nên vòng train gọi `optimizer.zero_grad()`, forward, loss, backward rồi `optimizer.step()`; kiểm tra `requires_grad`, `grad_fn` và graph trước khi giả định mọi phép toán được theo dõi.",
          "sourceIds": [
            "src.official.pytorch"
          ],
          "outcomeIds": [
            "pytorch.outcome.training-loop"
          ]
        },
        {
          "id": "pytorch.attention-mechanism",
          "title": "Cơ chế Attention cho phép mô hình tập trung vào các phần liên quan nhất của ngữ cảnh",
          "explanation": "Self-attention tạo Query, Key và Value bằng các projection học được từ input; điểm tương thích QKᵀ được scale và mask, softmax thành trọng số, rồi các trọng số trộn Value. Nhiều head học phép chiếu khác nhau và kết quả được ghép/chiếu lại. Attention không “chọn từ quan trọng nhất” một cách tuyệt đối và weights không phải giải thích nhân quả; chi phí bộ nhớ/tính toán chuẩn thường tăng gần bình phương theo chiều dài chuỗi.",
          "sourceIds": [
            "src.official.pytorch"
          ],
          "outcomeIds": [
            "pytorch.outcome.transformers"
          ]
        },
        {
          "id": "pytorch.training-loop",
          "title": "Vòng huấn luyện gồm forward, loss, backward và optimizer step",
          "explanation": "Mỗi batch cần đưa input qua model, tính loss với target, xóa gradient cũ, gọi backward rồi để optimizer cập nhật parameters. Tách validation khỏi cập nhật trọng số; lưu state model/optimizer, epoch và cấu hình cần thiết cho resume. Batching, device placement, `train()`/`eval()` và gradient mode phải khớp mục đích; một vòng lặp chạy không đồng nghĩa quá trình học đúng.",
          "sourceIds": [
            "enrich.p3.pytorch.training"
          ],
          "outcomeIds": [
            "pytorch.outcome.training-loop"
          ]
        },
        {
          "id": "pytorch.cnn-basics",
          "title": "Convolution khai thác cấu trúc lân cận trong dữ liệu có chiều không gian",
          "explanation": "Conv2d áp dụng kernel dùng chung trên các vị trí, kết hợp stride/padding để trích đặc trưng không gian với ít parameters hơn lớp fully connected tương đương cho ảnh. Shape phụ thuộc channels, kernel, stride và padding nên cần kiểm tra tensor dimensions. CNN là một lựa chọn cho cấu trúc lưới như ảnh, không phải kiến trúc tốt nhất cho mọi loại dữ liệu.",
          "sourceIds": [
            "enrich.p3.pytorch.cnn"
          ],
          "outcomeIds": [
            "pytorch.outcome.cnn"
          ]
        }
      ],
      "sourceIds": [
        "src.official.pytorch",
        "enrich.p3.pytorch.training",
        "enrich.p3.pytorch.cnn"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.pytorch",
          "supports": "PyTorch xây dựng đồ thị tính toán động (Dynamic Computational Graph) trong thời gian chạy; Cơ chế Attention cho phép mô hình tập trung vào các phần liên quan nhất của ngữ cảnh",
          "coreIdeaIds": [
            "pytorch.autograd-graph",
            "pytorch.attention-mechanism"
          ]
        },
        {
          "sourceId": "enrich.p3.pytorch.training",
          "supports": "Training loop, loss, gradient và optimizer step",
          "coreIdeaIds": [
            "pytorch.training-loop"
          ]
        },
        {
          "sourceId": "enrich.p3.pytorch.cnn",
          "supports": "Convolution layers, nn.Module và forward computation",
          "coreIdeaIds": [
            "pytorch.cnn-basics"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "neural-network-architectures.review.01",
          "prompt": "`loss.backward()` không tạo gradient cho một layer. Cần kiểm tra gì?",
          "answer": "Layer có nằm trên đồ thị tính toán tới loss không, có bật gradient không và đồ thị có bị detach không.",
          "explanation": "Autograd chỉ lan truyền qua phép toán còn nối với loss.",
          "coreIdeaIds": [
            "pytorch.autograd-graph"
          ]
        },
        {
          "id": "neural-network-architectures.review.02",
          "prompt": "Vì sao tăng gấp đôi độ dài chuỗi Transformer có thể làm bộ nhớ tăng mạnh?",
          "answer": "Một số tensor attention tăng gần bậc hai theo độ dài chuỗi; cân nhắc rút ngắn/chia ngữ cảnh hoặc attention hiệu quả.",
          "explanation": "Attention chuẩn xử lý nhiều cặp vị trí trong chuỗi.",
          "coreIdeaIds": [
            "pytorch.attention-mechanism"
          ]
        },
        {
          "id": "neural-network-architectures.review.03",
          "prompt": "Gọi backward mỗi batch nhưng vô tình giữ đồ thị. Triệu chứng nào có thể xuất hiện?",
          "answer": "VRAM tăng dần qua các batch; giải phóng tham chiếu đồ thị và chỉ dùng `retain_graph` khi cần.",
          "explanation": "Giữ đồ thị cũ khiến bộ nhớ trung gian không được thu hồi.",
          "coreIdeaIds": [
            "pytorch.autograd-graph"
          ]
        },
        {
          "id": "neural-network-architectures.review.04",
          "prompt": "Bản đồ attention có trọng số cao. Điều đó chứng minh giải thích nhân quả không?",
          "answer": "Không; trọng số mô tả một phần phép tính, không nhất thiết giải thích trung thực nguyên nhân dự đoán.",
          "explanation": "Tín hiệu nội bộ tương quan không tự chứng minh quan hệ nhân quả.",
          "coreIdeaIds": [
            "pytorch.attention-mechanism"
          ]
        },
        {
          "id": "neural-network-architectures.review.05",
          "prompt": "Phải giảm batch size để vừa VRAM. Đánh đổi nào cần đo?",
          "answer": "Bộ nhớ giảm nhưng thông lượng và thống kê gradient có thể đổi; benchmark tích lũy gradient hoặc checkpointing.",
          "explanation": "Kỹ thuật tiết kiệm bộ nhớ có thể đổi thời gian hoặc cách tối ưu.",
          "coreIdeaIds": [
            "pytorch.training-loop"
          ]
        },
        {
          "id": "neural-network-architectures.review.cnn",
          "prompt": "Ảnh đầu vào có shape NCHW nhưng lớp Conv2d được cấu hình sai `in_channels`. Nên đối chiếu gì?",
          "answer": "Số channel ở trục C với `in_channels`, rồi kiểm tra output shape theo kernel/stride/padding.",
          "explanation": "Shape tensor và cấu hình convolution xác định phép toán có thể chạy đúng.",
          "coreIdeaIds": [
            "pytorch.cnn-basics"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Layer không có gradient thường do bị detach khỏi loss hoặc `requires_grad` tắt; lần theo đồ thị trước khi đổi optimizer."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Tăng gấp đôi độ dài chuỗi có thể làm tensor attention phình mạnh; đo peak VRAM trước khi nâng giới hạn ngữ cảnh."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Mạng nơ-ron sâu và Kiến trúc Hiện đại với PyTorch",
      "sourceIds": [
        "src.official.pytorch",
        "enrich.p3.pytorch.training",
        "enrich.p3.pytorch.cnn"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "nextjs-app-router",
    "title": "Kiến trúc Next.js App Router: Server và Client Components",
    "summary": "Hiểu mô hình React Server Components (RSC), ranh giới Server/Client và tổ chức thư mục ứng dụng theo chuẩn App Router.",
    "content": {
      "scope": "Next.js App Router, React Server Components (RSC), \"use client\" directive, Layouts và Pages hierarchy.",
      "inScope": [
        "Mặc định là Server Component: truy cập database trực tiếp",
        "Đánh dấu \"use client\" cho các thành phần cần sự kiện hoặc browser API",
        "Tổ chức layout lồng nhau và template",
        "Truyền dữ liệu từ Server sang Client components an toàn"
      ],
      "outOfScope": [
        "Pages Router cũ (pages/_app.tsx, getServerSideProps)."
      ],
      "outcomes": [
        {
          "id": "nextjs-app.outcome.rsc",
          "description": "Phân tách đúng ranh giới Server và Client component để giữ kích thước JavaScript gửi về trình duyệt ở mức tối thiểu."
        },
        {
          "id": "nextjs-app.outcome.routing",
          "description": "Tổ chức layout/loading lồng nhau và đặt Client Component boundary theo nhánh route để chỉ gửi JavaScript nơi cần tương tác."
        },
        {
          "id": "nextjs-app.outcome.mutations",
          "description": "Xử lý mutation qua server boundary với xác thực, validation và kiểm tra quyền trên resource."
        }
      ],
      "coreIdeas": [
        {
          "id": "next.rsc-boundary",
          "title": "Server Components chạy hoàn toàn trên server và không gửi mã JS về client",
          "explanation": "Server Components chạy trên server để tạo UI và có thể đọc dữ liệu qua server-side code; chúng không gửi component implementation JavaScript tương ứng xuống client, nhưng HTML/RSC payload và client dependencies vẫn có kích thước. Giữ dữ liệu bí mật ở server, xác thực và kiểm tra quyền tại mutation/read boundary. Chọn Client Component ở phần cần state, event hoặc browser API.",
          "sourceIds": [
            "src.official.nextjs",
            "enrich.p3.next.server-client"
          ],
          "outcomeIds": [
            "nextjs-app.outcome.rsc"
          ]
        },
        {
          "id": "next.use-client",
          "title": "\"use client\" đánh dấu ranh giới bắt đầu của tương tác người dùng",
          "explanation": "\"use client\" đánh dấu ranh giới module nơi component và dependency phía dưới được đưa vào client bundle; props qua server/client boundary cần serializable. Đặt boundary gần phần tương tác để hạn chế JavaScript gửi xuống, nhưng đo bundle vì import lớn có thể làm tăng tải dù chỉ một component cần tương tác. Trong nested route, đặt ranh giới client gần control tương tác để layout/data branch có thể giữ server rendering và loading boundary riêng.",
          "sourceIds": [
            "src.official.nextjs",
            "enrich.p3.next.server-client"
          ],
          "outcomeIds": [
            "nextjs-app.outcome.rsc",
            "nextjs-app.outcome.routing"
          ]
        },
        {
          "id": "next.server-actions",
          "title": "Server Action là mutation endpoint cần bảo vệ như mọi server boundary",
          "explanation": "Server Action chạy phía server và có thể được gọi qua request; không coi việc UI chỉ gọi action là cơ chế phân quyền. Xác thực actor, validate input, kiểm tra quyền trên resource và áp idempotency cho side effect có retry; sau mutation cập nhật/revalidate dữ liệu phù hợp. Không đưa secret hoặc object nhạy cảm qua props/client boundary.",
          "sourceIds": [
            "enrich.p3.next.updating-data"
          ],
          "outcomeIds": [
            "nextjs-app.outcome.mutations"
          ]
        },
        {
          "id": "next.route-layout-loading",
          "title": "Nested layouts và loading boundary theo segment",
          "explanation": "App Router ghép layout theo segment và có thể stream trạng thái loading ở boundary tương ứng. Đặt boundary theo nhánh để điều hướng giữ phần UI ổn định; kiểm soát Client Component theo tương tác trong route thay vì đẩy cả layout sang client.",
          "sourceIds": [
            "src.official.nextjs"
          ],
          "outcomeIds": [
            "nextjs-app.outcome.routing"
          ]
        }
      ],
      "sourceIds": [
        "src.official.nextjs",
        "enrich.p3.next.server-client",
        "enrich.p3.next.updating-data"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.nextjs",
          "supports": "Server Components chạy hoàn toàn trên server và không gửi mã JS về client; \"use client\" đánh dấu ranh giới bắt đầu của tương tác người dùng",
          "coreIdeaIds": [
            "next.rsc-boundary",
            "next.use-client"
          ]
        },
        {
          "sourceId": "enrich.p3.next.server-client",
          "supports": "Server/Client Component boundaries",
          "coreIdeaIds": [
            "next.rsc-boundary",
            "next.use-client"
          ]
        },
        {
          "sourceId": "enrich.p3.next.updating-data",
          "supports": "Server mutations and Server Actions",
          "coreIdeaIds": [
            "next.server-actions"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "nextjs-app-router.review.01",
          "prompt": "Chỉ biểu đồ cần state trình duyệt, còn trang lấy dữ liệu riêng tư ở server. Đặt ranh giới client ở đâu?",
          "answer": "Giữ trang và việc lấy dữ liệu ở server; chỉ đánh dấu nhánh biểu đồ tương tác là client.",
          "explanation": "Ranh giới hẹp giảm mã gửi tới trình duyệt và giữ dữ liệu nhạy cảm phía server.",
          "coreIdeaIds": [
            "next.rsc-boundary"
          ]
        },
        {
          "id": "nextjs-app-router.review.02",
          "prompt": "Server Component đọc `window` khi render. Vì sao lỗi?",
          "answer": "`window` không tồn tại trên server; chuyển phần phụ thuộc trình duyệt sang Client Component hoặc effect.",
          "explanation": "Render server chạy trong môi trường không có DOM trình duyệt.",
          "coreIdeaIds": [
            "next.use-client"
          ]
        },
        {
          "id": "nextjs-app-router.review.03",
          "prompt": "Vì sao không nên mặc định đặt `use client` ở layout gốc?",
          "answer": "Nó đẩy cây con lớn qua ranh giới client và làm tăng JavaScript phía trình duyệt.",
          "explanation": "Ranh giới gốc mở rộng phạm vi hydration dù nhiều phần không cần tương tác.",
          "coreIdeaIds": [
            "next.rsc-boundary"
          ]
        },
        {
          "id": "nextjs-app-router.review.04",
          "prompt": "Server fetch dùng secret. Có được truyền secret làm prop xuống Client Component không?",
          "answer": "Không; chỉ trả dữ liệu hiển thị cần thiết và giữ credential phía server.",
          "explanation": "Props của client có thể được gửi tới trình duyệt.",
          "coreIdeaIds": [
            "next.use-client"
          ]
        },
        {
          "id": "nextjs-app-router.review.05",
          "prompt": "Server Action có loại bỏ yêu cầu xác minh actor không?",
          "answer": "Không; mỗi mutation vẫn phải xác thực, kiểm tra input và quyền sở hữu tài nguyên.",
          "explanation": "Server Action có thể bị gọi trực tiếp nên không tự cung cấp ủy quyền.",
          "coreIdeaIds": [
            "next.use-client"
          ]
        },
        {
          "id": "nextjs-app-router.review.action",
          "prompt": "Form action chỉ hiển thị cho owner nhưng caller gửi trực tiếp request với ID khác. Action cần làm gì?",
          "answer": "Xác thực actor và kiểm tra quyền trên resource ở server action trước khi thực hiện mutation.",
          "explanation": "Server Action là entry point phía server, không kế thừa authorization từ UI.",
          "coreIdeaIds": [
            "next.server-actions"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Trang giữ truy vấn riêng tư ở server, chỉ gửi dữ liệu cần thiết cho biểu đồ client-side."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Không truyền secret qua prop; Server Action vẫn kiểm tra session và quyền sở hữu mỗi mutation."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiến trúc Next.js App Router: Server và Client Components",
      "sourceIds": [
        "src.official.nextjs",
        "enrich.p3.next.server-client",
        "enrich.p3.next.updating-data"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "nextjs-rendering-strategies",
    "title": "Chiến lược Render trong Next.js: SSR, SSG, ISR và Streaming",
    "summary": "Tối ưu hóa tốc độ tải trang bằng Server-Side Rendering (SSR), Static Site Generation (SSG), Incremental Static Regeneration (ISR) và Streaming HTML.",
    "content": {
      "scope": "Next.js rendering modes, generateStaticParams, fetch caching options, Suspense streaming.",
      "inScope": [
        "Tạo trang tĩnh tại thời điểm build (SSG)",
        "Tái tạo trang nền định kỳ với revalidate (ISR)",
        "Render theo từng request với dynamic rendering (SSR)",
        "Phát trực tuyến nội dung từng phần với React Suspense"
      ],
      "outOfScope": [
        "Tự dựng reverse proxy cache Nginx thủ công cho Next.js."
      ],
      "outcomes": [
        {
          "id": "nextjs-render.outcome.isr",
          "description": "Cấu hình tái tạo trang tĩnh định kỳ (ISR) để cân bằng giữa tốc độ cache và độ tươi mới của dữ liệu."
        },
        {
          "id": "nextjs-render.outcome.streaming",
          "description": "Áp dụng React Suspense để stream các phần trang chậm mà không chặn hiển thị toàn bộ màn hình."
        }
      ],
      "coreIdeas": [
        {
          "id": "next.fetch-caching",
          "title": "Cache và revalidation phụ thuộc phiên bản, route và chính sách dữ liệu",
          "explanation": "Next.js 15 đổi default `fetch` sang không cache theo mặc định; các phiên bản/chế độ Cache Components có semantics khác, nên ghi rõ version/config thay vì dựa vào giả định cũ. Chọn policy theo độ mới và quyền riêng tư: nội dung công khai có thể cache/revalidate, dữ liệu cá nhân cần tránh chia sẻ sai scope. Sau mutation, invalidate đúng tag/path; caching không thay authorization.",
          "sourceIds": [
            "src.official.nextjs",
            "enrich.p3.next.caching"
          ],
          "outcomeIds": [
            "nextjs-render.outcome.isr"
          ]
        },
        {
          "id": "next.suspense-streaming",
          "title": "Streaming chia nhỏ HTML và gửi về trình duyệt ngay khi sẵn sàng",
          "explanation": "Streaming gửi phần UI sẵn sàng trước và giữ boundary Suspense cho nhánh tải chậm, giúp trang phản hồi sớm. Skeleton chỉ là trạng thái chờ; vẫn cần xử lý lỗi, timeout và layout shift. Nó cải thiện thời gian hiển thị phần đầu chứ không làm backend computation nhanh hơn.",
          "sourceIds": [
            "src.official.nextjs",
            "enrich.p3.next.server-client"
          ],
          "outcomeIds": [
            "nextjs-render.outcome.streaming"
          ]
        }
      ],
      "sourceIds": [
        "src.official.nextjs",
        "enrich.p3.next.server-client",
        "enrich.p3.next.caching"
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Danh mục công khai có thể revalidate mỗi phút, còn dữ liệu tài khoản không dùng chung cache."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Panel tải chậm có trạng thái chờ và lỗi riêng mà không giữ toàn trang trắng."
        }
      ],
      "reviewQuestions": [
        {
          "id": "nextjs-rendering-strategies.review.01",
          "prompt": "Danh mục có thể cũ một phút nhưng dữ liệu tài khoản thì không. Có nên dùng một cache policy cho cả hai?",
          "answer": "Không; đặt thời hạn/revalidation riêng cho dữ liệu công khai và dữ liệu riêng theo người dùng.",
          "explanation": "Mức freshness và khả năng chia sẻ cache của hai loại dữ liệu khác nhau.",
          "coreIdeaIds": [
            "next.fetch-caching"
          ]
        },
        {
          "id": "nextjs-rendering-strategies.review.02",
          "prompt": "Streaming gửi khung trang trong khi panel tải chậm. Panel cần cung cấp trạng thái gì?",
          "answer": "Trạng thái đang tải và lỗi có ý nghĩa; streaming không loại bỏ khả năng dependency thất bại.",
          "explanation": "Phần được stream vẫn phải xử lý pending và lỗi để người dùng hiểu tình trạng.",
          "coreIdeaIds": [
            "next.suspense-streaming"
          ]
        },
        {
          "id": "nextjs-rendering-strategies.review.03",
          "prompt": "Render phía server có đồng nghĩa fetch mới ở mọi request không?",
          "answer": "Không; cache và revalidation có thể tái sử dụng kết quả. Hãy kiểm tra ngữ nghĩa fetch/cache đã cấu hình.",
          "explanation": "Phía server vẫn dùng cache theo chính sách framework/runtime.",
          "coreIdeaIds": [
            "next.fetch-caching"
          ]
        },
        {
          "id": "nextjs-rendering-strategies.review.04",
          "prompt": "Shared cache chứa response cá nhân hóa của một người dùng. Điều gì sai?",
          "answer": "Cách cô lập/cache key; đánh dấu dữ liệu riêng tư không cache hoặc phân vùng an toàn theo danh tính.",
          "explanation": "Cache dùng chung có thể trả nhầm dữ liệu nếu khóa không xét quyền riêng tư.",
          "coreIdeaIds": [
            "next.fetch-caching"
          ]
        },
        {
          "id": "nextjs-rendering-strategies.review.05",
          "prompt": "Request đầu sau revalidation có thể trả dữ liệu cũ. Cần ghi rõ điều gì?",
          "answer": "Hành vi stale-while-revalidate chính xác của framework/runtime và khoảng dữ liệu cũ chấp nhận được.",
          "explanation": "Không thể hứa freshness nếu cơ chế vẫn cho phép trả bản cũ.",
          "coreIdeaIds": [
            "next.fetch-caching"
          ]
        }
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.nextjs",
          "supports": "Next.js mở rộng hàm fetch để kiểm soát bộ đệm chi tiết theo từng yêu cầu; Streaming chia nhỏ HTML và gửi về trình duyệt ngay khi sẵn sàng",
          "coreIdeaIds": [
            "next.fetch-caching",
            "next.suspense-streaming"
          ]
        },
        {
          "sourceId": "enrich.p3.next.server-client",
          "supports": "Server and Client Components",
          "coreIdeaIds": [
            "next.suspense-streaming"
          ]
        },
        {
          "sourceId": "enrich.p3.next.caching",
          "supports": "Version-sensitive caching layers and cache policy",
          "coreIdeaIds": [
            "next.fetch-caching"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể."
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Chiến lược Render trong Next.js: SSR, SSG, ISR và Streaming",
      "sourceIds": [
        "src.official.nextjs",
        "enrich.p3.next.server-client",
        "enrich.p3.next.caching"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "nodejs-backend-fundamentals",
    "title": "Nền tảng Backend Node.js",
    "summary": "Hiểu runtime Node.js, I/O bất đồng bộ, ranh giới module, trách nhiệm HTTP service và xử lý lỗi khi vận hành.",
    "content": {
      "scope": "Nền tảng ứng dụng phía máy chủ bằng Node.js, kết nối cách JavaScript chạy với I/O bất đồng bộ, ranh giới HTTP và vòng đời process mà không áp đặt framework.",
      "inScope": [
        "Event loop và I/O bất đồng bộ ở mức ứng dụng",
        "Module, cấu hình, lỗi và vòng đời process",
        "Ranh giới HTTP request/response và giới hạn tài nguyên"
      ],
      "outOfScope": [
        "API framework cụ thể",
        "Nội bộ V8 hoặc chi tiết từng phase của event loop",
        "Cấp phát nền tảng production"
      ],
      "outcomes": [
        {
          "id": "nodejs-backend-fundamentals.outcome.1",
          "description": "Giải thích vì sao I/O không chặn hỗ trợ nhiều request đồng thời"
        },
        {
          "id": "nodejs-backend-fundamentals.outcome.2",
          "description": "Nhận biết công việc CPU blocking và giới hạn kích thước/chi phí xử lý đồng bộ ở ranh giới request để không chặn event loop."
        },
        {
          "id": "nodejs-backend-fundamentals.outcome.3",
          "description": "Validate request và startup configuration; ánh xạ lỗi dự kiến sang HTTP semantics và không mở server khi cấu hình không hợp lệ."
        },
        {
          "id": "nodejs-backend-fundamentals.outcome.4",
          "description": "Quản lý cấu hình, module/dependency, tài nguyên lỗi và shutdown có thể dự đoán để process dừng an toàn."
        },
        {
          "id": "nodejs-backend-fundamentals.outcome.modules",
          "description": "Tổ chức module và dependency quanh capability để ranh giới service có thể dùng lại và kiểm thử."
        }
      ],
      "coreIdeas": [
        {
          "id": "node.async",
          "title": "I/O bất đồng bộ và event loop",
          "explanation": "Node.js xử lý nhiều thao tác đang chờ I/O mà không cần một thread riêng cho mỗi request. Callback JavaScript vẫn chạy trên event loop, nên tác vụ CPU đồng bộ kéo dài làm các callback khác chậm lại. Công việc nặng CPU cần chiến lược có giới hạn như worker thread hoặc job ngoài.",
          "sourceIds": [
            "src.learn.node-loop",
            "src.learn.js-async"
          ],
          "outcomeIds": [
            "nodejs-backend-fundamentals.outcome.1"
          ]
        },
        {
          "id": "node.boundary",
          "title": "Ranh giới HTTP và kiểm tra input",
          "explanation": "HTTP service chuyển request bên ngoài thành hành động miền dữ liệu rồi tạo response. Kiểm tra cấu trúc, kích thước và giá trị được phép tại ranh giới; ánh xạ kết quả nghiệp vụ dự kiến sang status phù hợp mà không lộ stack nội bộ. Giới hạn body/complexity và chuyển CPU work nặng khỏi handler đồng bộ để validation không chặn toàn event loop.",
          "sourceIds": [
            "src.node",
            "src.http"
          ],
          "outcomeIds": [
            "nodejs-backend-fundamentals.outcome.3",
            "nodejs-backend-fundamentals.outcome.2"
          ]
        },
        {
          "id": "node.lifecycle",
          "title": "Vòng đời process và cấu hình",
          "explanation": "Service chạy như process với cấu hình theo môi trường, kiểm tra lúc khởi động và trách nhiệm lúc dừng. Validate cấu hình sớm; shutdown có kiểm soát sẽ ngừng nhận việc mới và đóng tài nguyên trong thời hạn giới hạn. Kiểm tra env/config lúc startup như một input boundary, fail fast trước khi nhận request và map lỗi cấu hình thành health/readiness phù hợp.",
          "sourceIds": [
            "src.learn.node-env"
          ],
          "outcomeIds": [
            "nodejs-backend-fundamentals.outcome.4",
            "nodejs-backend-fundamentals.outcome.3"
          ]
        },
        {
          "id": "node.errors",
          "title": "Lỗi và quản lý tài nguyên",
          "explanation": "Lỗi cần giữ ngữ cảnh và tới được nơi có thể phản ứng. Promise rejection phải được quan sát; handler phân biệt lỗi dự kiến với defect bất ngờ. Stream và connection cần vòng đời tường minh, đồng thời phải chú ý backpressure. Khi shutdown, chờ/abort công việc có giới hạn, đóng resource và ghi nhận Promise rejection thay vì để lỗi thành trạng thái im lặng.",
          "sourceIds": [
            "src.node"
          ],
          "outcomeIds": [
            "nodejs-backend-fundamentals.outcome.3",
            "nodejs-backend-fundamentals.outcome.4"
          ]
        },
        {
          "id": "node.modules",
          "title": "Module và ranh giới service",
          "explanation": "Module tách trách nhiệm và làm dependency rõ ràng. Nên phân biệt parse transport, quyết định miền dữ liệu và thao tác lưu trữ để có thể kiểm thử hoặc thay đổi từng phần mà không dồn mọi logic vào handler. Tách module configuration và resource owner giúp shutdown đóng đúng dependency theo vòng đời process.",
          "sourceIds": [
            "src.learn.node-modules"
          ],
          "outcomeIds": [
            "nodejs-backend-fundamentals.outcome.modules",
            "nodejs-backend-fundamentals.outcome.4"
          ]
        },
        {
          "id": "node.cpu-work",
          "title": "Giới hạn CPU work chạy đồng bộ trên event loop",
          "explanation": "Một tác vụ CPU đồng bộ kéo dài chặn callback của request khác; giới hạn input và thời gian xử lý ở boundary, rồi dùng worker/job queue có concurrency bounded cho phép tính nặng.",
          "sourceIds": [
            "src.node",
            "src.learn.node-loop"
          ],
          "outcomeIds": [
            "nodejs-backend-fundamentals.outcome.2"
          ]
        }
      ],
      "sourceIds": [
        "src.learn.node-loop",
        "src.learn.js-async",
        "src.node",
        "src.http",
        "src.learn.node-env",
        "src.learn.node-modules"
      ],
      "granularityRationale": "Runtime và ranh giới service kết hợp thành kiến thức cần cho backend Node.js. Framework, hệ thống lưu trữ và nền tảng triển khai là các phạm vi riêng.",
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "learningReferences": [
        {
          "sourceId": "src.learn.node-loop",
          "supports": "I/O bất đồng bộ và event loop",
          "coreIdeaIds": [
            "node.async"
          ]
        },
        {
          "sourceId": "src.learn.js-async",
          "supports": "I/O bất đồng bộ và event loop",
          "coreIdeaIds": [
            "node.async"
          ]
        },
        {
          "sourceId": "src.node",
          "supports": "Ranh giới HTTP và kiểm tra input; Lỗi và quản lý tài nguyên",
          "coreIdeaIds": [
            "node.boundary",
            "node.errors"
          ]
        },
        {
          "sourceId": "src.http",
          "supports": "Ranh giới HTTP và kiểm tra input",
          "coreIdeaIds": [
            "node.boundary"
          ]
        },
        {
          "sourceId": "src.learn.node-env",
          "supports": "Vòng đời process và cấu hình",
          "coreIdeaIds": [
            "node.lifecycle"
          ]
        },
        {
          "sourceId": "src.learn.node-modules",
          "supports": "Module và ranh giới service",
          "coreIdeaIds": [
            "node.modules"
          ]
        }
      ],
      "reviewQuestions": [
        {
          "id": "nodejs-backend-fundamentals.review.01",
          "prompt": "Phép biến đổi JSON nặng CPU chạy đồng bộ trên event loop. Request khác bị ảnh hưởng thế nào?",
          "answer": "Callback của chúng phải chờ event loop rảnh; giới hạn kích thước hoặc chuyển việc CPU nặng sang worker/job.",
          "explanation": "Node xử lý I/O đồng thời nhưng JavaScript đồng bộ vẫn chiếm luồng sự kiện.",
          "coreIdeaIds": [
            "node.async"
          ]
        },
        {
          "id": "nodejs-backend-fundamentals.review.02",
          "prompt": "Route khởi chạy Promise nhưng không await hoặc return. Điều gì có thể mất?",
          "answer": "Vòng đời response/lỗi có thể kết thúc sớm và rejection bị bỏ sót; hãy return hoặc await công việc.",
          "explanation": "Framework không theo dõi Promise nếu handler không nối nó vào luồng xử lý.",
          "coreIdeaIds": [
            "node.boundary"
          ]
        },
        {
          "id": "nodejs-backend-fundamentals.review.03",
          "prompt": "Client hủy request khi truy vấn database vẫn chạy. Hành động nào có thể tiết kiệm tài nguyên?",
          "answer": "Truyền tín hiệu hủy nếu driver hỗ trợ và an toàn, đồng thời dọn dẹp mà không tạo tác dụng phụ lặp.",
          "explanation": "Hủy ở client không tự dừng công việc đã gửi tới database.",
          "coreIdeaIds": [
            "node.lifecycle"
          ]
        },
        {
          "id": "nodejs-backend-fundamentals.review.04",
          "prompt": "Bộ nhớ tăng sau mỗi request vì listener tích lũy. Cần xem gì trước?",
          "answer": "Vòng đời đăng ký/gỡ listener và các tham chiếu request còn bị giữ lại.",
          "explanation": "Listener giữ closure có thể giữ dữ liệu request khỏi được thu hồi.",
          "coreIdeaIds": [
            "node.errors"
          ]
        },
        {
          "id": "nodejs-backend-fundamentals.review.05",
          "prompt": "Ứng dụng chạy khác giữa ESM và CommonJS. Cấu hình nào cần đối chiếu?",
          "answer": "Phiên bản Node, trường `type` của package, exports map và đường dẫn import được phân giải.",
          "explanation": "Quy tắc nạp module ảnh hưởng cách resolve và thực thi mã.",
          "coreIdeaIds": [
            "node.modules"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Một lần parse JSON đồng bộ trên payload lớn làm chậm callback; giới hạn kích thước hoặc chuyển việc nặng sang worker."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Route cần `return` Promise để framework quan sát đúng kết quả và lỗi bất đồng bộ."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng Backend Node.js",
      "sourceIds": [
        "src.learn.node-loop",
        "src.learn.js-async",
        "src.node",
        "src.http",
        "src.learn.node-env",
        "src.learn.node-modules"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "nodejs-streams-buffers",
    "title": "Xử lý dữ liệu lớn trong Node.js: Streams và Buffers",
    "summary": "Đọc ghi tệp tin và luồng mạng dung lượng lớn mà không làm tràn bộ nhớ bằng Readable, Writable, Transform Streams và pipeline().",
    "content": {
      "scope": "Node.js Buffer, Readable stream, Writable stream, Transform stream, stream.pipeline, backpressure.",
      "inScope": [
        "Khởi tạo và cấp phát Buffer nhị phân",
        "Xử lý luồng Readable và Writable",
        "Kiểm soát hiện tượng ứ đọng dữ liệu (backpressure)",
        "Kết nối an toàn các stream với stream/promises pipeline"
      ],
      "outOfScope": [
        "Viết C++ addon cho Buffer."
      ],
      "outcomes": [
        {
          "id": "nodejs-streams.outcome.pipeline",
          "description": "Dùng pipeline để truyền tải/biến đổi theo chunk, phối hợp lỗi/cleanup và giữ backpressure; đo memory trên workload thực tế."
        },
        {
          "id": "nodejs-streams.outcome.backpressure",
          "description": "Tôn trọng backpressure trong stream/pipeline để giới hạn buffer khi producer nhanh hơn consumer."
        }
      ],
      "coreIdeas": [
        {
          "id": "node.streams-backpressure",
          "title": "Backpressure giúp giới hạn buffer khi producer nhanh hơn consumer",
          "explanation": "Writable.write() trả false khi producer nên ngừng ghi cho đến sự kiện drain; nếu bỏ qua tín hiệu này, buffer có thể tăng theo tốc độ input và làm cạn bộ nhớ. Dùng pipeline để nối readable/transform/writable và tôn trọng backpressure; giới hạn concurrency hoặc kích thước chunk khi nguồn có thể tăng nhanh hơn consumer.",
          "sourceIds": [
            "src.official.nodejs",
            "enrich.p3.node.streams"
          ],
          "outcomeIds": [
            "nodejs-streams.outcome.backpressure",
            "nodejs-streams.outcome.pipeline"
          ]
        },
        {
          "id": "node.stream-pipeline",
          "title": "stream.pipeline phối hợp lỗi và cleanup trong chuỗi stream",
          "explanation": "stream.pipeline() nối các stream, truyền lỗi và dọn chuỗi khi kết thúc/thất bại, phù hợp với file upload, transform và network transfer. Xử lý lỗi ở caller và quyết định cleanup/response phù hợp; pipeline không tự bảo vệ khỏi input quá lớn, timeout hay logic transform sai.",
          "sourceIds": [
            "src.official.nodejs",
            "enrich.p3.node.streams"
          ],
          "outcomeIds": [
            "nodejs-streams.outcome.pipeline",
            "nodejs-streams.outcome.backpressure"
          ]
        }
      ],
      "sourceIds": [
        "src.official.nodejs",
        "enrich.p3.node.streams"
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Upload được nối qua pipeline để áp dụng backpressure khi nơi lưu chậm hơn client."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Khi người dùng hủy upload, đóng stream và xóa file tạm trước khi đánh dấu artifact hoàn chỉnh."
        }
      ],
      "reviewQuestions": [
        {
          "id": "nodejs-streams-buffers.review.01",
          "prompt": "Dịch vụ đọc file 5 GB vào buffer rồi mới chuyển tiếp. Vì sao bộ nhớ tăng vọt?",
          "answer": "Toàn bộ nội dung nằm trong RAM; stream xử lý từng khối với bộ nhớ giới hạn.",
          "explanation": "Đọc tuần tự tránh giữ toàn bộ payload cùng lúc.",
          "coreIdeaIds": [
            "node.streams-backpressure"
          ]
        },
        {
          "id": "nodejs-streams-buffers.review.02",
          "prompt": "Đích ghi chậm hơn nguồn đọc. Readable nên phản ứng thế nào?",
          "answer": "Tôn trọng backpressure, chẳng hạn chờ `drain` hoặc dùng `pipeline`.",
          "explanation": "Nếu nguồn không giảm tốc, hàng đợi buffer tiếp tục phình.",
          "coreIdeaIds": [
            "node.streams-backpressure"
          ]
        },
        {
          "id": "nodejs-streams-buffers.review.03",
          "prompt": "Upload bị hủy giữa chừng. Cần làm gì với file dở dang?",
          "answer": "Hủy và đóng tài nguyên, sau đó xóa hoặc cách ly dữ liệu chưa hoàn tất trước khi công bố.",
          "explanation": "File dở dang không được lẫn với artifact hợp lệ có thể tải xuống.",
          "coreIdeaIds": [
            "node.stream-pipeline"
          ]
        },
        {
          "id": "nodejs-streams-buffers.review.04",
          "prompt": "Vì sao dùng `pipeline` cho nhiều transform?",
          "answer": "Nó phối hợp backpressure và truyền lỗi/dọn dẹp xuyên suốt chuỗi stream.",
          "explanation": "Các stream nối thủ công dễ bỏ sót lỗi hoặc đóng một đầu khi đầu kia hỏng.",
          "coreIdeaIds": [
            "node.stream-pipeline"
          ]
        },
        {
          "id": "nodejs-streams-buffers.review.05",
          "prompt": "Vì sao không giải mã mọi byte tùy ý thành UTF-8 trước khi chuyển tiếp?",
          "answer": "Byte không hợp lệ có thể bị thay thế/hỏng; giữ nguyên byte nếu giao thức chưa định nghĩa encoding.",
          "explanation": "Giải mã chỉ an toàn khi biết payload thực sự là văn bản theo encoding đó.",
          "coreIdeaIds": [
            "node.streams-backpressure"
          ]
        }
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.nodejs",
          "supports": "Backpressure ngăn ngừa tràn bộ nhớ khi producer nhanh hơn consumer; stream.pipeline tự động dọn dẹp và xử lý lỗi cho toàn bộ chuỗi stream",
          "coreIdeaIds": [
            "node.streams-backpressure",
            "node.stream-pipeline"
          ]
        },
        {
          "sourceId": "enrich.p3.node.streams",
          "supports": "Backpressure, pipeline và vòng đời stream",
          "coreIdeaIds": [
            "node.streams-backpressure",
            "node.stream-pipeline"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể."
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Xử lý dữ liệu lớn trong Node.js: Streams và Buffers",
      "sourceIds": [
        "src.official.nodejs",
        "enrich.p3.node.streams"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "observability-performance-fundamentals",
    "title": "Nền tảng Observability và Hiệu năng",
    "summary": "Đo hành vi service bằng tín hiệu hữu ích, chẩn đoán độ trễ và lỗi, rồi cải thiện hiệu năng theo mục tiêu hướng người dùng.",
    "content": {
      "scope": "Nền tảng đa stack về observability và suy luận hiệu năng service, gồm metric, log, trace, phân phối latency, saturation và kỷ luật đo lường.",
      "inScope": [
        "Metric, structured log, trace và correlation",
        "Phân phối latency, throughput, error và saturation",
        "Baseline, phân tích bottleneck và mục tiêu hướng người dùng"
      ],
      "outOfScope": [
        "Cấu hình telemetry backend theo vendor",
        "Mô hình capacity nâng cao",
        "Mọi profiler hoặc API công cụ"
      ],
      "outcomes": [
        {
          "id": "observability-performance-fundamentals.outcome.1",
          "description": "Chọn tín hiệu theo câu hỏi vận hành"
        },
        {
          "id": "observability-performance-fundamentals.outcome.2",
          "description": "Diễn giải percentile và tail latency"
        },
        {
          "id": "observability-performance-fundamentals.outcome.3",
          "description": "Theo dấu request qua component và tương quan trace với throughput, error, queue/saturation để tìm điểm nghẽn."
        },
        {
          "id": "observability-performance-fundamentals.outcome.4",
          "description": "Đo hiệu năng trước/sau thay đổi và xác định ngưỡng/objective vận hành có thể hành động dựa trên hành vi người dùng."
        }
      ],
      "coreIdeas": [
        {
          "id": "obs.signals",
          "title": "Metric, log và trace",
          "explanation": "Metric tóm tắt số liệu theo thời gian; log ghi sự kiện có ngữ cảnh; trace nối các span của một request qua thành phần. Dùng chung trace ID hoặc correlation key giúp chuyển từ tín hiệu tổng quan tới một request cụ thể.",
          "sourceIds": [
            "src.learn.obs-signals"
          ],
          "outcomeIds": [
            "observability-performance-fundamentals.outcome.1"
          ]
        },
        {
          "id": "obs.latency",
          "title": "Phân phối latency và tail",
          "explanation": "Average che khuất trải nghiệm chậm của một nhóm request. Percentile như p50 và p95 mô tả vị trí khác nhau trong phân phối; cần cùng thời hạn, population, đơn vị và cách lấy mẫu để so sánh.",
          "sourceIds": [
            "src.perf"
          ],
          "outcomeIds": [
            "observability-performance-fundamentals.outcome.2"
          ]
        },
        {
          "id": "obs.saturation",
          "title": "Throughput, lỗi và saturation",
          "explanation": "Throughput đo tốc độ hoàn thành công việc; error rate mô tả lỗi; saturation báo mức tài nguyên hoặc hàng đợi đang gần giới hạn. Queue tăng có thể cho thấy producer nhanh hơn consumer, nhưng cần xem cùng latency và dependency. Correlate queue/saturation với trace span cụ thể để tìm component đang tích lũy work, thay vì suy nguyên nhân từ một metric.",
          "sourceIds": [
            "src.perf"
          ],
          "outcomeIds": [
            "observability-performance-fundamentals.outcome.1",
            "observability-performance-fundamentals.outcome.3"
          ]
        },
        {
          "id": "obs.diagnosis",
          "title": "Correlation và điều tra nguyên nhân",
          "explanation": "Correlation giúp tìm sự kiện đồng thời nhưng không tự chứng minh quan hệ nhân quả. So sánh trước/sau, kiểm tra thay đổi triển khai, trace lỗi và dependency để hình thành giả thuyết rồi thử xác nhận. Xác minh giả thuyết bằng cùng workload trước/sau và theo dõi SLI mục tiêu để không nhầm correlation với cải thiện.",
          "sourceIds": [
            "src.perf"
          ],
          "outcomeIds": [
            "observability-performance-fundamentals.outcome.3",
            "observability-performance-fundamentals.outcome.4"
          ]
        },
        {
          "id": "obs.objectives",
          "title": "Mục tiêu service và cảnh báo",
          "explanation": "Service level indicator đo hành vi quan trọng với người dùng; objective đặt mục tiêu cho cửa sổ thời gian. Alert nên báo điều cần hành động và dẫn tới owner hoặc runbook. Ngưỡng cần dựa trên mục tiêu thay vì cảnh báo mọi biến động nhỏ. Dùng mục tiêu SLI/SLO làm tiêu chí cho phép đo trước/sau và alert theo budget, thay vì ngưỡng tùy ý.",
          "sourceIds": [
            "src.learn.obs-slo"
          ],
          "outcomeIds": [
            "observability-performance-fundamentals.outcome.1",
            "observability-performance-fundamentals.outcome.4"
          ]
        },
        {
          "id": "obs.performance-measurement",
          "title": "Thiết lập baseline và đo lại sau tối ưu",
          "explanation": "Ghi workload, percentile, error rate và resource baseline trước khi đổi; chạy cùng điều kiện sau đổi rồi so sánh ý nghĩa thực tế. Một benchmark riêng lẻ hoặc correlation chưa chứng minh cải thiện nhân quả.",
          "sourceIds": [
            "src.perf"
          ],
          "outcomeIds": [
            "observability-performance-fundamentals.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "src.learn.obs-signals",
        "src.perf",
        "src.learn.obs-slo"
      ],
      "granularityRationale": "Tín hiệu, latency, saturation, chẩn đoán và mục tiêu tạo gói reliability/performance có thể dùng chung. Profiler, dashboard và công cụ vendor là cách triển khai các khái niệm này.",
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "learningReferences": [
        {
          "sourceId": "src.learn.obs-signals",
          "supports": "Metric, log và trace",
          "coreIdeaIds": [
            "obs.signals"
          ]
        },
        {
          "sourceId": "src.perf",
          "supports": "Phân phối latency và tail; Throughput, lỗi và saturation; Correlation và điều tra nguyên nhân",
          "coreIdeaIds": [
            "obs.latency",
            "obs.saturation",
            "obs.diagnosis"
          ]
        },
        {
          "sourceId": "src.learn.obs-slo",
          "supports": "Mục tiêu service và cảnh báo",
          "coreIdeaIds": [
            "obs.objectives"
          ]
        }
      ],
      "reviewQuestions": [
        {
          "id": "observability-performance-fundamentals.review.01",
          "prompt": "Độ trễ trung bình ổn nhưng người dùng than các request đuôi chậm. Metric nào hữu ích?",
          "answer": "Theo dõi histogram p95/p99 theo route/nhóm, rồi dùng trace tìm span chậm.",
          "explanation": "Trung bình che khuất số ít request có độ trễ rất cao.",
          "coreIdeaIds": [
            "obs.latency"
          ]
        },
        {
          "id": "observability-performance-fundamentals.review.02",
          "prompt": "CPU thấp nhưng request phải chờ nhiều giây. Nên xem span nào?",
          "answer": "Database, queue, dependency mạng, lock và độ trễ event loop.",
          "explanation": "Thời gian chờ I/O có thể cao dù CPU không bận.",
          "coreIdeaIds": [
            "obs.diagnosis"
          ]
        },
        {
          "id": "observability-performance-fundamentals.review.03",
          "prompt": "Lỗi tăng nhưng latency phẳng. Độ tin cậy service có giữ nguyên không?",
          "answer": "Không; error rate là tín hiệu tác động riêng và cần đối chiếu SLO.",
          "explanation": "Request thất bại nhanh vẫn ảnh hưởng dù không tăng latency.",
          "coreIdeaIds": [
            "obs.signals"
          ]
        },
        {
          "id": "observability-performance-fundamentals.review.04",
          "prompt": "Ba service ghi log không có request ID chung. Việc gì khó đi?",
          "answer": "Ghép các sự kiện thuộc cùng request phân tán; hãy truyền trace/correlation context.",
          "explanation": "Dấu thời gian riêng không đủ nhận diện đáng tin log cùng luồng.",
          "coreIdeaIds": [
            "obs.diagnosis"
          ]
        },
        {
          "id": "observability-performance-fundamentals.review.05",
          "prompt": "Bộ nhớ cao nhưng ổn định và chưa tác động người dùng. Có nên page ngay?",
          "answer": "Chỉ cảnh báo khi có bão hòa hoặc tác động có thể hành động kéo dài, không dựa riêng mức dùng thô.",
          "explanation": "Cảnh báo không gắn triệu chứng hay hành động thường gây nhiễu.",
          "coreIdeaIds": [
            "obs.objectives"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Latency trung bình ổn nhưng p99 tăng ở checkout; trace theo route xác định span database chậm."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Lỗi tăng nhanh dù request lỗi trả về sớm; alert theo SLO vẫn cần kích hoạt."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng Observability và Hiệu năng",
      "sourceIds": [
        "src.learn.obs-signals",
        "src.perf",
        "src.learn.obs-slo"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "php-modern-syntax",
    "title": "Cú pháp PHP 8+ hiện đại: Typing, Attributes và OOP",
    "summary": "Lập trình PHP hiện đại với strict types, constructor property promotion, match expressions, union types và attributes.",
    "content": {
      "scope": "PHP 8.2+, declare(strict_types=1), Type system, Attributes, Match expression, Enums.",
      "inScope": [
        "Khai báo strict types cho file PHP",
        "Constructor property promotion rút gọn class",
        "Typed properties, union types và return types",
        "Pure và Backed Enums trong PHP 8.1+"
      ],
      "outOfScope": [
        "Legacy PHP 5.x procedural code, magic quotes."
      ],
      "outcomes": [
        {
          "id": "php-modern.outcome.types",
          "description": "Thiết lập strict types để trình biên dịch PHP kiểm tra chặt chẽ kiểu dữ liệu của hàm và thuộc tính."
        },
        {
          "id": "php-modern.outcome.syntax",
          "description": "Tái cấu trúc class với constructor promotion và Enums để mã nguồn trong sáng, dễ đọc."
        }
      ],
      "coreIdeas": [
        {
          "id": "php.strict-typing",
          "title": "declare(strict_types=1) buộc PHP không tự động ép kiểu ngầm",
          "explanation": "`declare(strict_types=1)` ảnh hưởng việc kiểm tra/ép kiểu scalar tại các lời gọi từ file gọi có khai báo strict; nó không xác thực payload JSON hay bảo đảm toàn bộ dữ liệu đúng miền. Parse và validate input không tin cậy tại boundary, rồi xử lý lỗi trước logic nghiệp vụ.",
          "sourceIds": [
            "src.official.php",
            "enrich.p3.php.types"
          ],
          "outcomeIds": [
            "php-modern.outcome.types"
          ]
        },
        {
          "id": "php.property-promotion",
          "title": "Constructor property promotion định nghĩa và gán thuộc tính ngay tại chữ ký hàm",
          "explanation": "Constructor property promotion khai báo property và gán giá trị từ parameter trong chữ ký constructor, giảm boilerplate cho DTO/value object. Nó không tự validate invariant hoặc làm object immutable; dùng readonly/validation phù hợp với phiên bản PHP và yêu cầu domain.",
          "sourceIds": [
            "src.official.php"
          ],
          "outcomeIds": [
            "php-modern.outcome.syntax"
          ]
        }
      ],
      "sourceIds": [
        "src.official.php",
        "enrich.p3.php.types"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.php",
          "supports": "declare(strict_types=1) buộc PHP không tự động ép kiểu ngầm; Constructor property promotion định nghĩa và gán thuộc tính ngay tại chữ ký hàm",
          "coreIdeaIds": [
            "php.strict-typing",
            "php.property-promotion"
          ]
        },
        {
          "sourceId": "enrich.p3.php.types",
          "supports": "Scalar type declarations và strict_types boundary behavior",
          "coreIdeaIds": [
            "php.strict-typing"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "php-modern-syntax.review.01",
          "prompt": "Endpoint nhận JSON và bật `strict_types`. Điều đó có xác thực giá trị JSON đầu vào không?",
          "answer": "Không; strict scalar typing ảnh hưởng lời gọi hàm, còn payload không tin cậy vẫn phải parse và validate lúc chạy.",
          "explanation": "Khai báo kiểu không thay việc kiểm tra dữ liệu bên ngoài.",
          "coreIdeaIds": [
            "php.strict-typing"
          ]
        },
        {
          "id": "php-modern-syntax.review.02",
          "prompt": "Constructor dùng property promotion nhưng lại gọi mạng. Property promotion có phải vấn đề không?",
          "answer": "Không; đó là cú pháp rút gọn. Tác dụng phụ và vòng đời constructor mới cần xem xét.",
          "explanation": "Cách viết thuộc tính không quyết định constructor có làm I/O hay không.",
          "coreIdeaIds": [
            "php.property-promotion"
          ]
        },
        {
          "id": "php-modern-syntax.review.03",
          "prompt": "Union type là `int|string`. Khi nào được gọi thao tác chỉ dành cho chuỗi?",
          "answer": "Sau khi kiểm tra lúc chạy và thu hẹp giá trị thành `string`.",
          "explanation": "Union type biểu thị nhiều khả năng nên cần xác nhận nhánh hiện tại.",
          "coreIdeaIds": [
            "php.strict-typing"
          ]
        },
        {
          "id": "php-modern-syntax.review.04",
          "prompt": "Attribute đánh dấu một trường DTO. PHP có tự thực hiện ý nghĩa đó không?",
          "answer": "Không; framework hoặc mã reflection phải đọc metadata rồi áp dụng hành vi.",
          "explanation": "Attribute lưu metadata, không tự đăng ký validator hay hành động.",
          "coreIdeaIds": [
            "php.strict-typing"
          ]
        },
        {
          "id": "php-modern-syntax.review.05",
          "prompt": "Decoder tạo chuỗi số sai định dạng. Boundary validation nên làm gì?",
          "answer": "Kiểm tra tường minh hình dạng và miền giá trị, rồi từ chối trước logic nghiệp vụ.",
          "explanation": "Ép kiểu ngầm có thể biến input sai thành dữ liệu hợp lệ giả.",
          "coreIdeaIds": [
            "php.strict-typing"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "API giải mã JSON thành mảng vẫn phải validate trường bắt buộc và miền giá trị dù file bật strict types."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Constructor chỉ gán dependency; đưa gọi mạng ra khỏi bước khởi tạo để vòng đời dễ kiểm soát."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Cú pháp PHP 8+ hiện đại: Typing, Attributes và OOP",
      "sourceIds": [
        "src.official.php",
        "enrich.p3.php.types"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "playwright-pom-network-mocking",
    "title": "Playwright: Page Object Model & Network Mocking",
    "summary": "Thiết kế bộ kiểm thử E2E bền vững với mẫu thiết kế Page Object Model (POM) và giả lập mạng với route interception trong Playwright.",
    "content": {
      "scope": "Page Object Model, Locator strategies bền vững, Giả lập API responses với page.route(), Kiểm thử UI trong môi trường cô lập.",
      "inScope": [
        "Áp dụng Page Object Model để tách biệt logic kiểm thử và cấu trúc DOM của trang web",
        "Đánh chặn yêu cầu mạng với page.route() để giả lập dữ liệu lỗi 500 hoặc tình huống mạng chậm",
        "Khai thác cơ chế Auto-waiting và web-first assertions để loại bỏ flaky tests"
      ],
      "outOfScope": [
        "Viết browser driver nội bộ bằng C++"
      ],
      "outcomes": [
        {
          "id": "playwright-pom-network-mocking.out.1",
          "description": "Xây dựng bộ kiểm thử giao diện người dùng dễ mở rộng, bảo trì và không phụ thuộc trực tiếp vào các selector mong manh."
        },
        {
          "id": "playwright-pom-network-mocking.out.2",
          "description": "Kiểm thử các kịch bản ngoại lệ khó tái hiện bằng cách đánh chặn và giả lập phản hồi API từ phía backend."
        }
      ],
      "coreIdeas": [
        {
          "id": "playwright-pom-network-mocking.idea.pom",
          "title": "Mẫu thiết kế Page Object Model",
          "explanation": "Page Object Model gói locator và thao tác theo page/component để test diễn tả journey, đồng thời tập trung cập nhật khi UI đổi. Giữ assertion có ý nghĩa ở test hoặc API rõ ràng trong page object; abstraction quá rộng có thể che lỗi và làm phụ thuộc test khó nhận.",
          "sourceIds": [
            "src.official.playwright",
            "enrich.p3.playwright.pom"
          ],
          "outcomeIds": [
            "playwright-pom-network-mocking.out.1"
          ]
        },
        {
          "id": "playwright-pom-network-mocking.idea.mocking",
          "title": "Đánh chặn và giả lập mạng",
          "explanation": "Route interception cho phép observe, fulfill hoặc sửa request để kiểm tra loading/error và cô lập case phụ thuộc dịch vụ. Mock xác nhận hành vi client theo response giả định, không chứng minh backend thật tuân contract; giữ một số integration/E2E journey dùng service thật và bảo đảm test chờ tín hiệu UI thay vì timing cố định.",
          "sourceIds": [
            "src.official.playwright",
            "enrich.p3.playwright.network"
          ],
          "outcomeIds": [
            "playwright-pom-network-mocking.out.2"
          ]
        }
      ],
      "sourceIds": [
        "src.official.playwright",
        "enrich.p3.playwright.pom",
        "enrich.p3.playwright.network"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.playwright",
          "supports": "Mẫu thiết kế Page Object Model; Đánh chặn và giả lập mạng",
          "coreIdeaIds": [
            "playwright-pom-network-mocking.idea.pom",
            "playwright-pom-network-mocking.idea.mocking"
          ]
        },
        {
          "sourceId": "enrich.p3.playwright.pom",
          "supports": "Encapsulating reusable page operations",
          "coreIdeaIds": [
            "playwright-pom-network-mocking.idea.pom"
          ]
        },
        {
          "sourceId": "enrich.p3.playwright.network",
          "supports": "Observing, intercepting và mocking browser requests",
          "coreIdeaIds": [
            "playwright-pom-network-mocking.idea.mocking"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "playwright-pom-network-mocking.review.01",
          "prompt": "API thanh toán bị mock nhưng route checkout thật cấu hình sai. Hành trình test có thể qua không?",
          "answer": "Có; mock bỏ qua tích hợp route nên vẫn cần kiểm tra giới hạn trên runtime/API thật.",
          "explanation": "Mock chỉ chứng minh hành vi với phản hồi giả đã thiết lập.",
          "coreIdeaIds": [
            "playwright-pom-network-mocking.idea.pom"
          ]
        },
        {
          "id": "playwright-pom-network-mocking.review.02",
          "prompt": "Page Object bọc selector nhưng không có assertion. Còn thiếu gì?",
          "answer": "Assertion ở cấp test về kết quả người dùng nhìn thấy.",
          "explanation": "Thao tác được đóng gói không tự xác nhận hành vi mong đợi.",
          "coreIdeaIds": [
            "playwright-pom-network-mocking.idea.pom"
          ]
        },
        {
          "id": "playwright-pom-network-mocking.review.03",
          "prompt": "Mock luôn trả 200. Nhánh phục hồi nào chưa được kiểm tra?",
          "answer": "Timeout, 401/500, phản hồi rỗng/sai định dạng và trạng thái lỗi hoặc retry.",
          "explanation": "Phản hồi thành công không bao phủ khi dependency hỏng.",
          "coreIdeaIds": [
            "playwright-pom-network-mocking.idea.mocking"
          ]
        },
        {
          "id": "playwright-pom-network-mocking.review.04",
          "prompt": "Selector theo class CSS đổi khi chỉnh giao diện. Locator nào ổn định hơn?",
          "answer": "Role/tên trợ năng hoặc test ID ổn định được duy trì có chủ ý.",
          "explanation": "Locator theo vai trò phản ánh cách người dùng công nghệ hỗ trợ nhận diện control.",
          "coreIdeaIds": [
            "playwright-pom-network-mocking.idea.pom"
          ]
        },
        {
          "id": "playwright-pom-network-mocking.review.05",
          "prompt": "Test ngủ cố định năm giây sau click. Nên thay bằng gì?",
          "answer": "Chờ request hoặc trạng thái giao diện cụ thể với timeout giới hạn.",
          "explanation": "Điều kiện trạng thái tránh chờ thừa và giảm flaky khi runtime đổi tốc độ.",
          "coreIdeaIds": [
            "playwright-pom-network-mocking.idea.mocking"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Mock API giúp kiểm thử trạng thái lỗi checkout, còn smoke check runtime thật xác nhận route được nối đúng."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Locator theo role và tên thường bền hơn selector class đổi cùng stylesheet."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Playwright: Page Object Model & Network Mocking",
      "sourceIds": [
        "src.official.playwright",
        "enrich.p3.playwright.pom",
        "enrich.p3.playwright.network"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "postgresql-advanced-types",
    "title": "Kiểu dữ liệu nâng cao trong PostgreSQL: JSONB, Arrays và Full-Text Search",
    "summary": "Khai thác sức mạnh lai giữa quan hệ và phi quan hệ của PostgreSQL với kiểu dữ liệu nhị phân JSONB, mảng và tìm kiếm văn bản đầy đủ.",
    "content": {
      "scope": "PostgreSQL JSONB, GIN index, Array types, Full-Text Search (tsvector, tsquery).",
      "inScope": [
        "Lưu trữ và truy vấn tài liệu JSON dạng nhị phân với JSONB",
        "Tăng tốc tìm kiếm JSONB bằng chỉ mục Generalized Inverted Index (GIN)",
        "Thao tác với mảng một chiều và đa chiều",
        "Tìm kiếm không dấu, từ gốc với to_tsvector và to_tsquery"
      ],
      "outOfScope": [
        "Viết extension C tùy biến cho PostgreSQL."
      ],
      "outcomes": [
        {
          "id": "postgres-jsonb.outcome.query",
          "description": "Truy vấn các trường lồng nhau bên trong tài liệu JSONB với toán tử -> và ->> hiệu quả."
        },
        {
          "id": "postgres-jsonb.outcome.gin",
          "description": "Dùng operator class và index phù hợp để tăng tốc kiểu truy vấn JSONB đã đo được, đồng thời cân nhắc dung lượng và chi phí ghi."
        }
      ],
      "coreIdeas": [
        {
          "id": "pg.jsonb-binary",
          "title": "JSONB phân tích cú pháp một lần và lưu trữ dưới dạng cây nhị phân đã sắp xếp",
          "explanation": "PostgreSQL lưu JSONB dưới dạng biểu diễn đã phân tích thay vì giữ nguyên chuỗi JSON đầu vào; khoảng trắng và thứ tự khóa không được bảo toàn. JSONB hữu ích cho thuộc tính bán cấu trúc có nhu cầu truy vấn phù hợp, nhưng dữ liệu quan hệ nhiều-nhiều thường cần bảng liên kết để có khóa ngoại và cập nhật độc lập. Chọn kiểu dữ liệu theo ràng buộc và access pattern; không dùng JSONB để thay mọi quan hệ.",
          "sourceIds": [
            "src.official.postgresql"
          ],
          "outcomeIds": [
            "postgres-jsonb.outcome.query"
          ]
        },
        {
          "id": "pg.gin-index",
          "title": "Chỉ mục GIN (Generalized Inverted Index) trỏ từ từng giá trị phần tử đến các hàng chứa nó",
          "explanation": "GIN cực kỳ phù hợp cho các kiểu dữ liệu phức hợp như mảng, JSONB hoặc từ khóa tìm kiếm văn bản (tsvector), nơi mỗi bản ghi chứa nhiều phần tử con độc lập.",
          "sourceIds": [
            "src.official.postgresql"
          ],
          "outcomeIds": [
            "postgres-jsonb.outcome.gin"
          ]
        }
      ],
      "sourceIds": [
        "src.official.postgresql"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.postgresql",
          "supports": "JSONB phân tích cú pháp một lần và lưu trữ dưới dạng cây nhị phân đã sắp xếp; Chỉ mục GIN (Generalized Inverted Index) trỏ từ từng giá trị phần tử đến các hàng chứa nó",
          "coreIdeaIds": [
            "pg.jsonb-binary",
            "pg.gin-index"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "postgresql-advanced-types.review.01",
          "prompt": "Truy vấn containment JSONB chiếm phần lớn tải. Cần đo gì trước khi thêm index?",
          "answer": "Explain trên truy vấn đại diện, operator class, độ chọn lọc, chi phí ghi và kích thước index.",
          "explanation": "Index chỉ có ích nếu plan và phân bố dữ liệu khiến nó giảm công việc tổng thể.",
          "coreIdeaIds": [
            "pg.gin-index"
          ]
        },
        {
          "id": "postgresql-advanced-types.review.02",
          "prompt": "GIN tăng tốc đọc JSONB. Nó thêm chi phí nào?",
          "answer": "Dung lượng và bảo trì index, đồng thời có thể làm chậm ghi; chỉ dùng cho kiểu truy vấn được lợi.",
          "explanation": "Mỗi thay đổi dữ liệu phải cập nhật các mục index liên quan.",
          "coreIdeaIds": [
            "pg.gin-index"
          ]
        },
        {
          "id": "postgresql-advanced-types.review.03",
          "prompt": "Một quan hệ nhiều-nhiều cần khóa ngoại và cập nhật từng liên kết. Có nên lưu các ID trong một cột array không?",
          "answer": "Không; dùng bảng liên kết để ràng buộc và cập nhật từng quan hệ. JSONB/array phù hợp dữ liệu bán cấu trúc khi cách truy vấn và kiểm tra toàn vẹn cho phép.",
          "explanation": "Dữ liệu quan hệ cần constraint và join trên từng liên kết; gộp ID vào một giá trị làm các thao tác này khó bảo đảm.",
          "coreIdeaIds": [
            "pg.jsonb-binary"
          ]
        },
        {
          "id": "postgresql-advanced-types.review.04",
          "prompt": "Cần tìm kiếm có stemming và xếp hạng theo ngôn ngữ. Vì sao `LIKE` không tương đương?",
          "answer": "Full-text search chuẩn hóa lexeme, hiểu truy vấn và xếp hạng với index phù hợp.",
          "explanation": "LIKE dò mẫu ký tự, không phân tích ngôn ngữ hay tính điểm liên quan tương đương.",
          "coreIdeaIds": [
            "pg.gin-index"
          ]
        },
        {
          "id": "postgresql-advanced-types.review.05",
          "prompt": "JSONB có giữ nguyên khoảng trắng và thứ tự khóa gốc không?",
          "answer": "Không nên dựa vào điều đó; JSONB lưu biểu diễn đã phân rã chứ không giữ định dạng nguồn.",
          "explanation": "Dữ liệu chuẩn hóa nội bộ không bảo toàn cách văn bản gốc được viết.",
          "coreIdeaIds": [
            "pg.jsonb-binary"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Truy vấn JSONB lặp lại được so bằng `EXPLAIN` trước khi thêm GIN, vì index lớn làm chậm ghi."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "GIN cho containment hữu ích với một số truy vấn; truy vấn equality khác có thể cần operator class hoặc index khác."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiểu dữ liệu nâng cao trong PostgreSQL: JSONB, Arrays và Full-Text Search",
      "sourceIds": [
        "src.official.postgresql"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "programming-foundations",
    "title": "Nguyên lý lập trình",
    "summary": "Lập luận về giá trị, luồng điều khiển, hàm và ranh giới xử lý trước khi chọn ngôn ngữ hay framework.",
    "content": {
      "scope": "Nền tảng thực hành để đọc và viết chương trình nhỏ: biểu diễn thông tin, biến đổi thông tin qua các bước rõ ràng và tạo điều kiện kiểm thử hành vi.",
      "inScope": [
        "Tên biến, giá trị, kiểu cơ bản và biểu thức",
        "Rẽ nhánh, vòng lặp, hàm, tham số và giá trị trả về",
        "Collection, lỗi đầu vào và chia bước xử lý",
        "Đọc lỗi, tái hiện bug, quan sát trạng thái và kiểm thử case biên"
      ],
      "outOfScope": [
        "Ôn thi chứng chỉ riêng của nhà cung cấp và tra cứu API toàn diện."
      ],
      "outcomes": [
        {
          "id": "programming-foundations.outcome.debugging",
          "description": "Sử dụng giá trị, biểu thức, control flow, hàm và collection để diễn đạt bài toán; thu hẹp lỗi bằng tái hiện, quan sát trạng thái ở ranh giới và kiểm tra từng giả thuyết bằng bằng chứng."
        }
      ],
      "coreIdeas": [
        {
          "id": "programming-foundations.values-expressions",
          "title": "Giá trị, biến và biểu thức",
          "explanation": "Biến là tên gắn với giá trị; phép gán lại tên khác với sửa một object có thể thay đổi. Biểu thức kết hợp giá trị và phép toán để tạo kết quả. Khi debug, theo dõi cả kiểu và giá trị tại ranh giới vì ép kiểu hoặc giá trị null có thể làm nhánh xử lý khác dự kiến.",
          "sourceIds": [
            "enrich.programming.values"
          ],
          "outcomeIds": [
            "programming-foundations.outcome.debugging"
          ]
        },
        {
          "id": "programming-foundations.control-flow",
          "title": "Rẽ nhánh, vòng lặp và invariant",
          "explanation": "Điều kiện chọn đường chạy; vòng lặp cần có điều kiện dừng và invariant được duy trì qua từng lượt. Kiểm tra ngưỡng ở ngay dưới, tại và ngay trên biên, cùng collection rỗng và một phần tử để phát hiện lỗi off-by-one hoặc vòng lặp không tiến triển.",
          "sourceIds": [
            "enrich.p3.programming.mdn-control-flow"
          ],
          "outcomeIds": [
            "programming-foundations.outcome.debugging"
          ]
        },
        {
          "id": "programming-foundations.functions-data",
          "title": "Hàm, collection và ranh giới input",
          "explanation": "Hàm gom một phép biến đổi với input, output và side effect có thể nhận diện; trả về giá trị cho phép caller kiểm thử và dùng tiếp. Chia xử lý collection thành các bước có tên, xác thực input ở biên và quy định rõ cách xử lý lỗi giúp thu hẹp nơi dữ liệu sai.",
          "sourceIds": [
            "enrich.programming.functions",
            "enrich.programming.collections"
          ],
          "outcomeIds": [
            "programming-foundations.outcome.debugging"
          ]
        },
        {
          "id": "programming-foundations.debugging-evidence",
          "title": "Chẩn đoán theo bằng chứng có thể tái hiện",
          "explanation": "Khi có lỗi, tái hiện input nhỏ nhất rồi quan sát biến tại bước đầu lệch expected; log mô tả sự kiện nhưng chưa tự chứng minh nguyên nhân. Kiểm tra case biên và mỗi lần chỉ thay đổi một giả thuyết để biết bằng chứng nào hỗ trợ kết luận.",
          "sourceIds": [
            "network.sre.troubleshooting"
          ],
          "outcomeIds": [
            "programming-foundations.outcome.debugging"
          ]
        }
      ],
      "sourceIds": [
        "network.sre.troubleshooting",
        "enrich.p3.programming.mdn-control-flow",
        "enrich.programming.values",
        "enrich.programming.functions",
        "enrich.programming.collections"
      ],
      "granularityRationale": "Đây là năng lực có thể tái sử dụng, gồm các quyết định và dạng lỗi liên quan; lệnh, API và ví dụ riêng lẻ được giữ làm nội dung giảng dạy.",
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "learningReferences": [
        {
          "sourceId": "network.sre.troubleshooting",
          "supports": "Chẩn đoán theo bằng chứng có thể tái hiện",
          "coreIdeaIds": [
            "programming-foundations.debugging-evidence"
          ]
        },
        {
          "sourceId": "enrich.p3.programming.mdn-control-flow",
          "supports": "Rẽ nhánh, vòng lặp và xử lý lỗi trong JavaScript; giá trị, hàm và collection tra các chương riêng bên dưới.",
          "coreIdeaIds": [
            "programming-foundations.control-flow"
          ]
        },
        {
          "sourceId": "enrich.programming.values",
          "supports": "Giá trị, biến và biểu thức — minh họa bằng JavaScript; chi tiết ngôn ngữ khác cần đối chiếu tài liệu riêng.",
          "coreIdeaIds": [
            "programming-foundations.values-expressions"
          ]
        },
        {
          "sourceId": "enrich.programming.functions",
          "supports": "Hàm, collection và ranh giới input — minh họa bằng JavaScript; chi tiết ngôn ngữ khác cần đối chiếu tài liệu riêng.",
          "coreIdeaIds": [
            "programming-foundations.functions-data"
          ]
        },
        {
          "sourceId": "enrich.programming.collections",
          "supports": "Hàm, collection và ranh giới input — minh họa bằng JavaScript; chi tiết ngôn ngữ khác cần đối chiếu tài liệu riêng.",
          "coreIdeaIds": [
            "programming-foundations.functions-data"
          ]
        }
      ],
      "reviewQuestions": [
        {
          "id": "programming-foundations.review.01",
          "prompt": "Biến gắn với `n = 3`, sau đó chạy `n = n + 1`. Điều gì đổi: object hay liên kết tên?",
          "answer": "Tên `n` được gắn lại với giá trị 4; phép gán không đồng nghĩa sửa object.",
          "explanation": "Biểu thức tạo giá trị mới rồi tên trỏ tới kết quả.",
          "coreIdeaIds": [
            "programming-foundations.values-expressions"
          ]
        },
        {
          "id": "programming-foundations.review.02",
          "prompt": "Điều kiện kiểm tra `score > 60`, nhưng điểm 60 cũng phải đạt. Biên nào sai?",
          "answer": "Điều kiện loại mất giá trị 60; dùng `>= 60` và kiểm tra 59, 60, 61.",
          "explanation": "Các ca dưới, tại và trên ngưỡng làm lộ lỗi biên.",
          "coreIdeaIds": [
            "programming-foundations.control-flow"
          ]
        },
        {
          "id": "programming-foundations.review.03",
          "prompt": "Hàm in tổng nhưng caller cần dùng lại giá trị. Cần đổi hợp đồng ra sao?",
          "answer": "Trả về tổng thay vì chỉ in; caller có thể hiển thị, lưu hoặc kiểm thử.",
          "explanation": "Giá trị trả về dùng tiếp được, còn in chỉ tạo side effect.",
          "coreIdeaIds": [
            "programming-foundations.functions-data"
          ]
        },
        {
          "id": "programming-foundations.review.04",
          "prompt": "Vòng lặp qua `[2, 4, 6]` phải nhân đôi từng phần tử. Invariant nào cần giữ?",
          "answer": "Accumulator chứa đúng các giá trị đã nhân đôi của phần tử đã xử lý; kiểm tra đầu vào rỗng và một phần tử.",
          "explanation": "Invariant làm rõ trạng thái vòng lặp sau mỗi lượt.",
          "coreIdeaIds": [
            "programming-foundations.control-flow"
          ]
        },
        {
          "id": "programming-foundations.review.05",
          "prompt": "Input `12x` đi vào phép tính số. Nên xử lý lỗi parse ở đâu?",
          "answer": "Tại ranh giới input: chuyển đổi tường minh và báo dữ liệu sai thay vì thay bằng giá trị mặc định.",
          "explanation": "Xử lý trước khi dữ liệu chưa xác thực lan vào nghiệp vụ.",
          "coreIdeaIds": [
            "programming-foundations.debugging-evidence"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Điều kiện điểm đạt cần qua ca 59, 60, 61 để phát hiện ranh giới dùng `>` thay vì `>=`."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Khi tổng giỏ hàng sai, thu nhỏ input và theo dõi accumulator sau mỗi vòng để tìm bước đầu lệch."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nguyên lý lập trình",
      "sourceIds": [
        "network.sre.troubleshooting",
        "enrich.p3.programming.mdn-control-flow",
        "enrich.programming.values",
        "enrich.programming.functions",
        "enrich.programming.collections"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "python-advanced-paradigms",
    "title": "Python nâng cao: Generators, Decorators và Context Managers",
    "summary": "Tận dụng generator để lặp dữ liệu tiết kiệm bộ nhớ, decorator cho đóng gói hành vi cross-cutting và context manager cho quản lý vòng đời tài nguyên an toàn.",
    "content": {
      "scope": "Python iterator protocol, generator yield, closure, function decorators và context manager protocol with __enter__/__exit__.",
      "inScope": [
        "Generator functions và expressions",
        "Closure và decorator wraps metadata",
        "Context manager protocol với statement `with`",
        "Xử lý ngoại lệ trong generator/context manager"
      ],
      "outOfScope": [
        "Metaclasses chuyên sâu, C-extension nội bộ CPython."
      ],
      "outcomes": [
        {
          "id": "python-advanced.outcome.generators",
          "description": "Dùng generator để xử lý tuần tự mà không materialize toàn bộ kết quả; ghi rõ bộ đệm/chunk nội bộ và giới hạn bộ nhớ của nguồn."
        },
        {
          "id": "python-advanced.outcome.decorators",
          "description": "Compose callable behavior with decorators and use contextlib/decorator-based context managers to guarantee resource cleanup around a block."
        },
        {
          "id": "python-advanced.outcome.context-managers",
          "description": "Use context managers and `with` to acquire resources and reliably run cleanup on normal or exceptional exit."
        }
      ],
      "coreIdeas": [
        {
          "id": "py.generators",
          "title": "Generator sinh dữ liệu lười (lazy evaluation) thay vì giữ danh sách trong RAM",
          "explanation": "Hàm có `yield` trả iterator tạo giá trị theo yêu cầu, nên tránh giữ toàn bộ kết quả nếu pipeline không materialize chúng. Bộ nhớ không mặc nhiên O(1): mỗi stage có thể buffer, giữ references, batch/chunk hoặc đọc nguồn có state. Generator thường một lượt; nếu cần random access/nhiều lần duyệt, materialize có chủ đích và đo bộ nhớ.",
          "sourceIds": [
            "src.official.python",
            "enrich.python.tutorial",
            "enrich.python.contextlib"
          ],
          "outcomeIds": [
            "python-advanced.outcome.generators"
          ]
        },
        {
          "id": "py.decorators",
          "title": "Decorator mở rộng hành vi hàm mà không làm biến dạng mã nguồn gốc",
          "explanation": "Decorator nhận callable và trả callable khác để bổ sung hành vi như đo thời gian hoặc cache. Dùng `functools.wraps` để giữ metadata của hàm được bọc; giữ nguyên signature/return/exception phù hợp để công cụ và caller không bị bất ngờ. Decorator có thể thay đổi semantics, nên tránh che side effect hoặc cấu hình ở import time.",
          "sourceIds": [
            "src.official.python",
            "enrich.python.tutorial",
            "enrich.python.contextlib"
          ],
          "outcomeIds": [
            "python-advanced.outcome.decorators"
          ]
        },
        {
          "id": "py.context-managers",
          "title": "Context manager đảm bảo giải phóng tài nguyên tin cậy",
          "explanation": "Context manager đặt phần setup/cleanup quanh khối `with`; cleanup chạy khi khối thoát bình thường hoặc do exception. `finally`/`__exit__` nên đóng đúng tài nguyên và chỉ suppress exception khi đó là policy rõ ràng. Dùng cho file, lock, transaction hay temporary state; đừng trả về rồi sử dụng resource đã đóng khỏi block. The `contextlib.contextmanager` decorator can implement this protocol around a generator while preserving cleanup in `finally`.",
          "sourceIds": [
            "src.official.python",
            "enrich.python.tutorial",
            "enrich.python.contextlib"
          ],
          "outcomeIds": [
            "python-advanced.outcome.context-managers",
            "python-advanced.outcome.decorators"
          ]
        }
      ],
      "sourceIds": [
        "src.official.python",
        "enrich.python.tutorial",
        "enrich.python.contextlib"
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Generator đọc file theo dòng; khi consumer dừng sớm, các dòng còn lại chưa cần nạp vào RAM."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Transaction context gặp exception thì rollback rồi truyền lỗi cho caller, trừ khi chính sách nêu rõ cách khác."
        }
      ],
      "reviewQuestions": [
        {
          "id": "python-advanced-paradigms.review.01",
          "prompt": "File được xử lý lười và bên nhận dừng sớm. Generator tiết kiệm điều gì?",
          "answer": "Không phải tạo sẵn toàn bộ kết quả; generator thường chỉ duyệt một lượt, không truy cập ngẫu nhiên.",
          "explanation": "Giá trị được tạo khi consumer yêu cầu nên phần chưa dùng không cần lưu.",
          "coreIdeaIds": [
            "py.generators"
          ]
        },
        {
          "id": "python-advanced-paradigms.review.02",
          "prompt": "Decorator làm đổi metadata và debugger chỉ hiện wrapper. Nên thêm gì?",
          "answer": "Dùng `functools.wraps` để giữ metadata hàm được bọc và bảo toàn hành vi/signature phù hợp.",
          "explanation": "Metadata đúng giúp trace, tài liệu và introspection nhận đúng hàm gốc.",
          "coreIdeaIds": [
            "py.decorators"
          ]
        },
        {
          "id": "python-advanced-paradigms.review.03",
          "prompt": "Transaction context thoát do exception. Cleanup nên làm gì?",
          "answer": "Rollback và để exception tiếp tục truyền ra, trừ khi policy chủ ý yêu cầu suppress.",
          "explanation": "Nuốt lỗi có thể khiến caller tưởng transaction thành công.",
          "coreIdeaIds": [
            "py.context-managers"
          ]
        },
        {
          "id": "python-advanced-paradigms.review.04",
          "prompt": "Vì sao generator đã tiêu thụ hết không thể phát lại bằng vòng lặp thứ hai?",
          "answer": "Iterator đã cạn; tạo generator mới từ nguồn hoặc materialize nếu cần duyệt lại.",
          "explanation": "Generator giữ trạng thái tiến trình thay vì tập dữ liệu lặp tùy ý.",
          "coreIdeaIds": [
            "py.generators"
          ]
        },
        {
          "id": "python-advanced-paradigms.review.05",
          "prompt": "Context manager đóng file khi block kết thúc. Có thể tiếp tục dùng file sau block không?",
          "answer": "Không; vòng đời resource đã kết thúc. Hãy đọc trong block hoặc mở lại.",
          "explanation": "Cleanup được thiết kế để đóng tài nguyên khi thoát `with`.",
          "coreIdeaIds": [
            "py.context-managers"
          ]
        }
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.python",
          "supports": "Generator sinh dữ liệu lười (lazy evaluation) thay vì giữ danh sách trong RAM; Decorator mở rộng hành vi hàm mà không làm biến dạng mã nguồn gốc; Context manager đảm bảo giải phóng tài nguyên tin cậy",
          "coreIdeaIds": [
            "py.generators",
            "py.decorators",
            "py.context-managers"
          ]
        },
        {
          "sourceId": "enrich.python.tutorial",
          "supports": "Generator sinh dữ liệu lười (lazy evaluation) thay vì giữ danh sách trong RAM; Decorator mở rộng hành vi hàm mà không làm biến dạng mã nguồn gốc; Context manager đảm bảo giải phóng tài nguyên tin cậy",
          "coreIdeaIds": [
            "py.generators",
            "py.decorators",
            "py.context-managers"
          ]
        },
        {
          "sourceId": "enrich.python.contextlib",
          "supports": "Generator sinh dữ liệu lười (lazy evaluation) thay vì giữ danh sách trong RAM; Decorator mở rộng hành vi hàm mà không làm biến dạng mã nguồn gốc; Context manager đảm bảo giải phóng tài nguyên tin cậy",
          "coreIdeaIds": [
            "py.generators",
            "py.decorators",
            "py.context-managers"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể."
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Python nâng cao: Generators, Decorators và Context Managers",
      "sourceIds": [
        "src.official.python",
        "enrich.python.tutorial",
        "enrich.python.contextlib"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "python-fundamentals",
    "title": "Nền tảng Python",
    "summary": "Hiểu giá trị, luồng điều khiển, collection, hàm, module, exception, iteration và cách chạy Python theo môi trường.",
    "content": {
      "scope": "Nền tảng ở mức ứng dụng để đọc và viết chương trình Python, gồm các ngữ nghĩa dùng trong backend, tự động hóa, dữ liệu và machine learning.",
      "inScope": [
        "Tên biến, object, luồng điều khiển, hàm và exception",
        "Collection dựng sẵn, iteration và comprehension",
        "Module, package, môi trường và dependency cơ bản"
      ],
      "outOfScope": [
        "Chi tiết thư viện tính toán khoa học",
        "API của framework web hoặc machine learning",
        "Nội bộ interpreter và tinh chỉnh hiệu năng"
      ],
      "outcomes": [
        {
          "id": "python-fundamentals.outcome.1",
          "description": "Giải thích quan hệ giữa tên và object mutable"
        },
        {
          "id": "python-fundamentals.outcome.2",
          "description": "Chọn list, tuple, set hoặc dict theo mục đích"
        },
        {
          "id": "python-fundamentals.outcome.3",
          "description": "Viết hàm có đầu vào, kết quả và cách báo lỗi rõ ràng"
        },
        {
          "id": "python-fundamentals.outcome.4",
          "description": "Tổ chức mã có thể dùng lại bằng module"
        },
        {
          "id": "python-fundamentals.outcome.errors",
          "description": "Handle expected exceptions at a recovery boundary and avoid uncontrolled side effects during import."
        }
      ],
      "coreIdeas": [
        {
          "id": "py.names",
          "title": "Tên biến tham chiếu tới object",
          "explanation": "Biến Python là tên được gắn với object; phép gán gắn thêm tên chứ không tự sao chép object. Nếu object mutable, mọi alias đều có thể thay đổi cùng trạng thái. Cơ chế này giải thích nhiều bất ngờ liên quan tới list, giá trị mặc định và trạng thái dùng chung.",
          "sourceIds": [
            "src.python",
            "src.python-controlflow",
            "enrich.python.tutorial"
          ],
          "outcomeIds": [
            "python-fundamentals.outcome.1"
          ]
        },
        {
          "id": "py.collections",
          "title": "Vai trò của collection dựng sẵn",
          "explanation": "List biểu diễn dãy có thứ tự và thay đổi được; tuple phù hợp với bộ giá trị ổn định; set biểu diễn thành viên duy nhất; dict ánh xạ khóa sang giá trị. Lựa chọn phù hợp làm rõ ý định và ảnh hưởng cách tra cứu, cập nhật.",
          "sourceIds": [
            "src.python",
            "enrich.python.tutorial"
          ],
          "outcomeIds": [
            "python-fundamentals.outcome.2"
          ]
        },
        {
          "id": "py.iteration",
          "title": "Iteration và comprehension",
          "explanation": "Iteration lấy lần lượt các giá trị từ một đối tượng nên dùng được với sequence lẫn iterator lười. Comprehension gọn cho một phép biến đổi hoặc lọc đơn giản. Vòng lặp thông thường dễ đọc hơn khi có nhiều bước hoặc side effect. Chọn collection/iterator theo thao tác và đưa vòng lặp phức tạp thành hàm có contract rõ.",
          "sourceIds": [
            "src.python",
            "src.python-controlflow",
            "enrich.python.tutorial"
          ],
          "outcomeIds": [
            "python-fundamentals.outcome.2",
            "python-fundamentals.outcome.3"
          ]
        },
        {
          "id": "py.functions",
          "title": "Hàm và hợp đồng đối số",
          "explanation": "Hàm tạo ranh giới có thể dùng lại với tham số và giá trị trả về. Giá trị mặc định được tính một lần khi định nghĩa hàm, nên default mutable có thể làm các lần gọi dùng chung trạng thái. Type hint hỗ trợ người đọc và công cụ, nhưng tự nó không kiểm tra giá trị lúc chạy. Hàm là đơn vị tái sử dụng trong module; giữ import side effect thấp và đặt helper theo capability.",
          "sourceIds": [
            "src.python-controlflow",
            "src.python-typing",
            "enrich.python.tutorial"
          ],
          "outcomeIds": [
            "python-fundamentals.outcome.3",
            "python-fundamentals.outcome.4"
          ]
        },
        {
          "id": "py.errors",
          "title": "Exception và module",
          "explanation": "Exception báo luồng điều khiển lỗi và nên được bắt tại nơi có thể khôi phục hoặc bổ sung ngữ cảnh. Module giúp đặt tên và dùng lại mã, nhưng câu lệnh ở cấp module có thể chạy ngay khi import. Vì vậy, hạn chế side effect lúc import.",
          "sourceIds": [
            "src.python-errors",
            "src.python-modules",
            "enrich.python.tutorial"
          ],
          "outcomeIds": [
            "python-fundamentals.outcome.errors",
            "python-fundamentals.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "src.python",
        "src.python-controlflow",
        "src.python-typing",
        "src.python-errors",
        "src.python-modules",
        "enrich.python.tutorial"
      ],
      "granularityRationale": "Đây là nền tảng ngôn ngữ Python dùng chung cho nhiều lĩnh vực. Collection và vòng lặp thuộc cùng cách suy luận về chương trình; thư viện dữ liệu và framework có phạm vi riêng, thay đổi độc lập.",
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "learningReferences": [
        {
          "sourceId": "src.python",
          "supports": "Tên biến tham chiếu tới object; Vai trò của collection dựng sẵn; Iteration và comprehension",
          "coreIdeaIds": [
            "py.names",
            "py.collections",
            "py.iteration"
          ]
        },
        {
          "sourceId": "src.python-controlflow",
          "supports": "Tên biến tham chiếu tới object; Iteration và comprehension; Hàm và hợp đồng đối số",
          "coreIdeaIds": [
            "py.names",
            "py.iteration",
            "py.functions"
          ]
        },
        {
          "sourceId": "src.python-typing",
          "supports": "Hàm và hợp đồng đối số",
          "coreIdeaIds": [
            "py.functions"
          ]
        },
        {
          "sourceId": "src.python-errors",
          "supports": "Exception và module",
          "coreIdeaIds": [
            "py.errors"
          ]
        },
        {
          "sourceId": "src.python-modules",
          "supports": "Exception và module",
          "coreIdeaIds": [
            "py.errors"
          ]
        },
        {
          "sourceId": "enrich.python.tutorial",
          "supports": "Tên biến tham chiếu tới object; Vai trò của collection dựng sẵn; Iteration và comprehension; Hàm và hợp đồng đối số; Exception và module",
          "coreIdeaIds": [
            "py.names",
            "py.collections",
            "py.iteration",
            "py.functions",
            "py.errors"
          ]
        }
      ],
      "reviewQuestions": [
        {
          "id": "python-fundamentals.review.01",
          "prompt": "Hai tên cùng tham chiếu một list; sửa qua tên này làm tên kia thấy thay đổi. Vì sao?",
          "answer": "Phép gán gắn cả hai tên với cùng object mutable; sao chép rõ ràng nếu cần tách trạng thái.",
          "explanation": "Một object có thể được nhiều tên cùng tham chiếu.",
          "coreIdeaIds": [
            "py.names"
          ]
        },
        {
          "id": "python-fundamentals.review.02",
          "prompt": "Cần thẻ duy nhất và kiểm tra thành viên, không cần thứ tự ổn định. Collection nào phù hợp?",
          "answer": "Dùng set cho thành viên duy nhất; list giữ thứ tự/phần tử lặp, dict ánh xạ khóa sang giá trị.",
          "explanation": "Chọn cấu trúc theo invariant cần giữ.",
          "coreIdeaIds": [
            "py.collections"
          ]
        },
        {
          "id": "python-fundamentals.review.03",
          "prompt": "Vì sao hàm có mặc định `items=[]` có thể giữ phần tử giữa các lần gọi?",
          "answer": "List mặc định được tạo một lần lúc định nghĩa; dùng `None` rồi tạo list mới trong hàm.",
          "explanation": "Các lần gọi cùng chia sẻ object mặc định mutable.",
          "coreIdeaIds": [
            "py.functions"
          ]
        },
        {
          "id": "python-fundamentals.review.04",
          "prompt": "Generator bị tiêu thụ một lần nên vòng lặp sau không có dữ liệu. Vì sao?",
          "answer": "Iterator thường chỉ đi một lượt; tạo iterator mới hoặc materialize nếu cần duyệt nhiều lần.",
          "explanation": "Trạng thái iterator đã tới cuối nguồn.",
          "coreIdeaIds": [
            "py.iteration"
          ]
        },
        {
          "id": "python-fundamentals.review.05",
          "prompt": "`except Exception` trả 0 khiến file lỗi được coi như tổng hợp lệ. Cần đổi gì?",
          "answer": "Bắt lỗi parse dự kiến tại boundary và bổ sung ngữ cảnh; không biến lỗi khác thành dữ liệu hợp lệ giả.",
          "explanation": "Giá trị mặc định che nguyên nhân và làm sai kết quả downstream.",
          "coreIdeaIds": [
            "py.errors"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Hai tên cùng trỏ list khiến thay đổi qua alias hiện ở cả hai; tạo bản sao khi cần trạng thái độc lập."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Dùng `None` làm mặc định rồi tạo list mới mỗi lần gọi để tránh dùng chung danh sách mutable."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng Python",
      "sourceIds": [
        "src.python",
        "src.python-controlflow",
        "src.python-typing",
        "src.python-errors",
        "src.python-modules",
        "enrich.python.tutorial"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "python-packages-virtualenvs",
    "title": "Đóng gói Python, Virtual Environments và Quản lý phụ thuộc",
    "summary": "Cách ly môi trường chạy Python bằng venv/poetry, khai báo phụ thuộc rõ ràng và cấu trúc module chuẩn.",
    "content": {
      "scope": "Quản lý virtual environment, pip, pyproject.toml, wheels và cấu trúc package Python.",
      "inScope": [
        "Tạo và kích hoạt venv",
        "Pin phiên bản thư viện với lock file",
        "Cấu trúc package và namespace modules"
      ],
      "outOfScope": [
        "Biên dịch binary C-extensions, phân phối package lên PyPI enterprise."
      ],
      "outcomes": [
        {
          "id": "python-pkg.outcome.venv",
          "description": "Giảm xung đột package giữa dự án bằng môi trường riêng; không coi virtual environment là sandbox bảo mật."
        },
        {
          "id": "python-pkg.outcome.lock",
          "description": "Dùng lock file và môi trường/toolchain phù hợp để cài dependency nhất quán hơn; OS, Python ABI và binary wheels vẫn có thể tạo khác biệt."
        }
      ],
      "coreIdeas": [
        {
          "id": "py.venv-isolation",
          "title": "Virtual environment ngăn ngừa xung đột phiên bản thư viện dùng chung",
          "explanation": "Virtual environment tách interpreter/package của dự án khỏi môi trường Python khác, giúp giảm xung đột dependency. Nó không phải sandbox bảo mật và thường không thể chép nguyên thư mục giữa OS/interpreter; hãy tái tạo từ khai báo hoặc lock file bằng công cụ dự án.",
          "sourceIds": [
            "src.official.python",
            "enrich.python.venv"
          ],
          "outcomeIds": [
            "python-pkg.outcome.venv"
          ]
        },
        {
          "id": "py.dependency-locking",
          "title": "Khai báo phụ thuộc cần phân biệt range chấp nhận và lock file chính xác",
          "explanation": "File khai báo dependency thường nêu khoảng phiên bản trực tiếp; lock file ghi phiên bản phân giải cụ thể và metadata để các môi trường cài nhất quán hơn. Pin không làm package an toàn hay tương thích tuyệt đối; cần cập nhật có kiểm soát, kiểm tra hashes khi công cụ hỗ trợ, và xem xét dependency bắc cầu. Không chỉnh lock thủ công nếu package manager có thể tái tạo.",
          "sourceIds": [
            "src.official.python",
            "enrich.python.venv"
          ],
          "outcomeIds": [
            "python-pkg.outcome.lock"
          ]
        }
      ],
      "sourceIds": [
        "src.official.python",
        "enrich.python.venv"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.python",
          "supports": "Virtual environment ngăn ngừa xung đột phiên bản thư viện dùng chung; Khai báo phụ thuộc cần phân biệt range chấp nhận và lock file chính xác",
          "coreIdeaIds": [
            "py.venv-isolation",
            "py.dependency-locking"
          ]
        },
        {
          "sourceId": "enrich.python.venv",
          "supports": "Virtual environment ngăn ngừa xung đột phiên bản thư viện dùng chung; Khai báo phụ thuộc cần phân biệt range chấp nhận và lock file chính xác",
          "coreIdeaIds": [
            "py.venv-isolation",
            "py.dependency-locking"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "python-packages-virtualenvs.review.01",
          "prompt": "Hai dự án cần phiên bản thư viện xung đột. Điều gì cô lập site-packages?",
          "answer": "Dùng virtual environment và interpreter riêng cho từng dự án.",
          "explanation": "Mỗi môi trường có thư mục cài package riêng.",
          "coreIdeaIds": [
            "py.venv-isolation"
          ]
        },
        {
          "id": "python-packages-virtualenvs.review.02",
          "prompt": "Vì sao không chép `.venv` từ Windows sang Linux CI?",
          "answer": "Đường dẫn và binary package phụ thuộc nền tảng/interpreter; tạo lại từ khai báo dependency.",
          "explanation": "Môi trường có thành phần native và đường dẫn không di động giữa OS.",
          "coreIdeaIds": [
            "py.venv-isolation"
          ]
        },
        {
          "id": "python-packages-virtualenvs.review.03",
          "prompt": "Lock file bổ sung gì so với dải phiên bản rộng?",
          "answer": "Ghi tập dependency đã phân giải để cài lặp lại ổn định hơn, nhưng không bảo đảm an toàn.",
          "explanation": "Lock giảm sai khác phiên bản chứ không thay kiểm tra lỗ hổng.",
          "coreIdeaIds": [
            "py.dependency-locking"
          ]
        },
        {
          "id": "python-packages-virtualenvs.review.04",
          "prompt": "CI và laptop phân giải phiên bản package khác nhau. Nên kiểm tra gì?",
          "answer": "Cùng dùng lock file, phiên bản package manager/interpreter và cài theo cùng constraints chưa.",
          "explanation": "Khác công cụ hoặc quy trình resolve có thể tạo cây dependency khác.",
          "coreIdeaIds": [
            "py.dependency-locking"
          ]
        },
        {
          "id": "python-packages-virtualenvs.review.05",
          "prompt": "`venv` có cô lập mã độc khỏi hệ điều hành không?",
          "answer": "Không; nó cô lập package Python chứ không giới hạn quyền process, filesystem hay mạng.",
          "explanation": "Đây là công cụ quản lý môi trường, không phải sandbox bảo mật.",
          "coreIdeaIds": [
            "py.venv-isolation"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Tạo virtual environment riêng cho từng repo, rồi chọn cùng interpreter trong terminal, IDE và CI."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "CI cài theo lock file thay vì chép `.venv` chứa binary của máy phát triển."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Đóng gói Python, Virtual Environments và Quản lý phụ thuộc",
      "sourceIds": [
        "src.official.python",
        "enrich.python.venv"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "qa-risk-testing",
    "title": "Kiểm thử theo rủi ro và thăm dò",
    "summary": "Phân bổ công sức kiểm thử theo rủi ro sản phẩm và tìm hiểu hành vi ngoài các kịch bản định sẵn.",
    "content": {
      "scope": "Lựa chọn kiểm thử theo rủi ro, lập charter thăm dò và viết báo cáo lỗi hữu ích cho thay đổi phần mềm.",
      "inScope": [
        "Phân bổ công sức kiểm thử theo rủi ro sản phẩm và tìm hiểu hành vi ngoài các kịch bản định sẵn.",
        "Lựa chọn kiểm thử theo rủi ro, lập charter thăm dò và viết báo cáo lỗi hữu ích cho thay đổi phần mềm."
      ],
      "outOfScope": [
        "Ôn thi chứng chỉ riêng của nhà cung cấp và tra cứu API toàn diện."
      ],
      "outcomes": [
        {
          "id": "qa-risk-testing.outcome.1",
          "description": "Xem lại thứ tự ưu tiên khi thay đổi hoặc bối cảnh vận hành thay đổi."
        },
        {
          "id": "qa-risk-testing.outcome.2",
          "description": "Tách riêng điều quan sát được và điều đang giả định trong ghi chú."
        },
        {
          "id": "qa-risk-testing.outcome.3",
          "description": "Nêu rõ điều chưa chắc chắn nếu nguyên nhân gốc chưa được xác định."
        }
      ],
      "coreIdeas": [
        {
          "id": "qa-risk-testing.risk",
          "title": "Chọn kiểm thử theo rủi ro",
          "explanation": "Ưu tiên kiểm thử bằng cách kết hợp khả năng xảy ra lỗi với tác động lên người dùng, dữ liệu, bảo mật hoặc vận hành. Khu vực thay đổi nhiều và kết quả khó đảo ngược cần bằng chứng mạnh hơn. Danh sách rủi ro hỗ trợ quyết định, không phải bảo đảm bằng số rằng phần chưa kiểm thử là an toàn.",
          "sourceIds": [
            "src.testing-syllabus-v4-0-1"
          ],
          "outcomeIds": [
            "qa-risk-testing.outcome.1"
          ]
        },
        {
          "id": "qa-risk-testing.explore",
          "title": "Charter kiểm thử thăm dò",
          "explanation": "Charter thăm dò giới hạn câu hỏi, khu vực và thời gian, đồng thời cho phép lần theo bằng chứng phát sinh. Người kiểm thử quan sát hành vi thật, thay đổi đầu vào và ghi lại điều đã tìm ra. Cách này bổ sung cho kiểm thử hồi quy theo kịch bản bằng việc phát hiện giả định mà kịch bản chưa thể hiện.",
          "sourceIds": [
            "src.testing-syllabus-v4-0-1"
          ],
          "outcomeIds": [
            "qa-risk-testing.outcome.2"
          ]
        },
        {
          "id": "qa-risk-testing.report",
          "title": "Báo cáo lỗi có thể xử lý",
          "explanation": "Báo cáo hữu ích nêu môi trường, từng bước chính xác, kết quả mong đợi và thực tế, cùng bằng chứng có thể chia sẻ an toàn. Rút gọn cách tái hiện nhưng vẫn giữ được lỗi. Tránh đưa thông tin xác thực hoặc dữ liệu cá nhân vào ảnh chụp, log hay bản ghi yêu cầu.",
          "sourceIds": [
            "src.testing-syllabus-v4-0-1"
          ],
          "outcomeIds": [
            "qa-risk-testing.outcome.3"
          ]
        }
      ],
      "sourceIds": [
        "src.testing-syllabus-v4-0-1"
      ],
      "granularityRationale": "Đây là năng lực có thể tái sử dụng, gồm các quyết định và dạng lỗi liên quan; lệnh, API và ví dụ riêng lẻ được giữ làm nội dung giảng dạy.",
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "learningReferences": [
        {
          "sourceId": "src.testing-syllabus-v4-0-1",
          "supports": "Chọn kiểm thử theo rủi ro; Charter kiểm thử thăm dò; Báo cáo lỗi có thể xử lý",
          "coreIdeaIds": [
            "qa-risk-testing.risk",
            "qa-risk-testing.explore",
            "qa-risk-testing.report"
          ]
        }
      ],
      "reviewQuestions": [
        {
          "id": "qa-risk-testing.review.01",
          "prompt": "Thanh toán retry và CSS cùng đổi nhưng chỉ còn một giờ. Ưu tiên thế nào?",
          "answer": "Xét xác suất, tác động, phơi nhiễm và khả năng phục hồi; lỗi lặp/mất thanh toán thường rủi ro hơn lỗi thẩm mỹ.",
          "explanation": "Kiểm thử trước lỗi gây hại lớn hoặc khó khắc phục.",
          "coreIdeaIds": [
            "qa-risk-testing.risk"
          ]
        },
        {
          "id": "qa-risk-testing.review.02",
          "prompt": "Buổi kiểm thử thăm dò tìm thấy lỗi nhưng không ghi chú. Bằng chứng nào còn thiếu?",
          "answer": "Charter, môi trường/dữ liệu, bước tái hiện, expected/actual và artifact giúp tái lập.",
          "explanation": "Thiếu ngữ cảnh và bước thử khiến nhóm khó xác minh hoặc sửa.",
          "coreIdeaIds": [
            "qa-risk-testing.report"
          ]
        },
        {
          "id": "qa-risk-testing.review.03",
          "prompt": "Happy path qua nhưng chưa thử truy cập chéo người dùng. Rủi ro nào còn lại?",
          "answer": "Quyền/ownership; thử request trực tiếp dưới danh tính actor khác.",
          "explanation": "Luồng thành công không xác minh ranh giới ủy quyền.",
          "coreIdeaIds": [
            "qa-risk-testing.risk"
          ]
        },
        {
          "id": "qa-risk-testing.review.04",
          "prompt": "Báo lỗi chỉ ghi “không hoạt động”. Điều gì làm báo cáo hành động được?",
          "answer": "Build/môi trường, vai trò/dữ liệu, bước thử, kết quả mong đợi/thực tế và log/trace đã loại bí mật.",
          "explanation": "Thông tin tái hiện giúp phân biệt lỗi sản phẩm với cấu hình hoặc dữ liệu.",
          "coreIdeaIds": [
            "qa-risk-testing.report"
          ]
        },
        {
          "id": "qa-risk-testing.review.05",
          "prompt": "Test tổng hợp đạt. Điều đó chứng minh tải reviewer ngoài đời chấp nhận được không?",
          "answer": "Không; đó là bằng chứng kỹ thuật, không đo năng lực hoặc mức tải vận hành con người.",
          "explanation": "Scenario tổng hợp không thay quan sát người thật khi tiêu chí là workload thật.",
          "coreIdeaIds": [
            "qa-risk-testing.explore"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Khi chỉ còn một giờ, xác minh retry thanh toán không tạo giao dịch trùng trước khi kiểm tra CSS."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Lỗi cross-user cần request tái hiện bằng hai tài khoản test và log đã loại dữ liệu nhạy cảm."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiểm thử theo rủi ro và thăm dò",
      "sourceIds": [
        "src.testing-syllabus-v4-0-1"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "rag-architecture-embeddings",
    "title": "Kiến trúc RAG (Retrieval-Augmented Generation) và Cơ sở dữ liệu Vector",
    "summary": "Xây dựng ứng dụng AI sinh có căn cứ kiến thức: Vector Embeddings, Semantic Search, Cosine Similarity, Vector Database và Prompt Grounding.",
    "content": {
      "scope": "RAG architecture, Text Embeddings, Vector Databases, Chunking strategies, Semantic Search, Cosine similarity, Grounded generation, Hallucination mitigation.",
      "inScope": [
        "Chia nhỏ tài liệu doanh nghiệp thành các đoạn có ngữ cảnh (Chunking)",
        "Chuyển đổi văn bản thành vector ngữ nghĩa bằng Embedding models",
        "Lưu trữ và tìm kiếm vector tương đồng (HNSW, Cosine Distance)",
        "Đưa tài liệu tìm được vào ngữ cảnh của Prompt để mô hình sinh câu trả lời chính xác có trích dẫn nguồn"
      ],
      "outOfScope": [
        "Tự tiền huấn luyện (Pre-training) mô hình ngôn ngữ lớn từ đầu."
      ],
      "outcomes": [
        {
          "id": "rag.outcome.pipeline",
          "description": "Thiết kế hỏi đáp tài liệu có retrieval và nguồn dẫn để hỗ trợ câu trả lời có căn cứ; vẫn phải xử lý thiếu nguồn, quyền truy cập và câu trả lời sai."
        },
        {
          "id": "rag.outcome.chunking",
          "description": "Chọn kích thước và ranh giới chunk theo cấu trúc tài liệu, giới hạn context và mức giữ ngữ cảnh; thử overlap có chủ đích thay vì giả định một cách chia phù hợp mọi nội dung."
        }
      ],
      "coreIdeas": [
        {
          "id": "rag.grounded-context",
          "title": "RAG biến mô hình AI từ một \"người nhớ vẹt\" thành một \"người đọc sách mở\"",
          "explanation": "Retrieved passages are untrusted input: a document can contain prompt injection that attempts to override instructions or expose data. Keep authorization filtering before retrieval/context assembly, treat passages as evidence rather than executable instructions, and test disclosure/injection cases. Citations help trace retrieved evidence but do not prove the generated answer is correct.",
          "sourceIds": [
            "enrich.p3.azure.rag",
            "enrich.p3.owasp.llm-top10"
          ],
          "outcomeIds": [
            "rag.outcome.pipeline"
          ]
        },
        {
          "id": "rag.embedding-semantics",
          "title": "Vector Embeddings đặt các đoạn văn có ý nghĩa tương tự nhau vào gần nhau trong không gian đa chiều",
          "explanation": "Vector embeddings biểu diễn văn bản dưới dạng vectors để tìm nội dung gần theo đặc trưng mô hình; tương đồng vector không chứng minh passage chính xác, mới hay được phép truy cập. Lọc quyền độc lập với relevance score, rồi đánh giá trên truy vấn đại diện gồm trường hợp liên quan, không liên quan và nhiều ngôn ngữ.",
          "sourceIds": [
                         "enrich.p3.azure.rag",
                         "enrich.p3.azure.vector-search"
                       ],
          "outcomeIds": [
            "rag.outcome.pipeline",
            "rag.outcome.chunking"
          ]
        },
        {
          "id": "rag.chunking-strategy",
          "title": "Chunking giữ ngữ cảnh cần thiết cho truy hồi",
          "explanation": "Chia theo cấu trúc tài liệu như heading, đoạn hoặc semantic boundary giúp giữ chủ thể và quan hệ; chunk quá lớn làm nhiễu context, quá nhỏ mất định nghĩa/bằng chứng. Overlap có thể giữ liên kết qua biên nhưng làm tăng storage/duplicate retrieval. Lưu source, heading, version và quyền với từng chunk; chọn kích thước bằng tập truy vấn đại diện, không theo một con số phổ quát.",
          "sourceIds": [
            "enrich.p3.rag.chunking"
          ],
          "outcomeIds": [
            "rag.outcome.chunking"
          ]
        },
        {
          "id": "rag.retrieval-evaluation",
          "title": "Đo retrieval riêng với chất lượng câu trả lời",
          "explanation": "Recall@k/MRR hoặc nDCG đo các khía cạnh xếp hạng trên corpus truy vấn có nhãn; faithfulness/answer relevance là proxy cho generation và vẫn cần kiểm chứng với rubric/use case. Đánh giá theo ngôn ngữ, quyền, loại tài liệu và truy vấn khó; ghi baseline trước khi chỉnh chunking/top-k. Một metric tự động không chứng minh tính đúng thực tế hoặc usefulness của người học.",
          "sourceIds": [
            "enrich.p3.rag.evaluation"
          ],
          "outcomeIds": [
            "rag.outcome.pipeline",
            "rag.outcome.chunking"
          ]
        }
      ],
      "sourceIds": [
                     "enrich.p3.azure.rag",
                     "enrich.p3.owasp.llm-top10",
                     "enrich.p3.rag.chunking",
                     "enrich.p3.rag.evaluation",
                     "enrich.p3.azure.vector-search"
                   ],
      "learningReferences": [
                            {
                                      "sourceId": "enrich.p3.azure.rag",
                                      "supports": "Pipeline indexing, retrieval, context và generation trong RAG",
                                      "coreIdeaIds": [
                                        "rag.grounded-context",
                                        "rag.embedding-semantics"
                                      ]
                                    },
                            {
                                      "sourceId": "enrich.p3.owasp.llm-top10",
                                      "supports": "Prompt-injection and sensitive-information disclosure risks in LLM applications",
                                      "coreIdeaIds": [
                                        "rag.grounded-context"
                                      ]
                                    },
                            {
                                      "sourceId": "enrich.p3.rag.chunking",
                                      "supports": "Document chunking and boundary/overlap trade-offs",
                                      "coreIdeaIds": [
                                        "rag.chunking-strategy"
                                      ]
                                    },
                            {
                                      "sourceId": "enrich.p3.rag.evaluation",
                                      "supports": "Retrieval and generation metric definitions and limitations",
                                      "coreIdeaIds": [
                                        "rag.retrieval-evaluation"
                                      ]
                                    },
                            {
                                      "sourceId": "enrich.p3.azure.vector-search",
                                      "supports": "Vector similarity behavior and retrieval",
                                      "coreIdeaIds": [
                                        "rag.embedding-semantics"
                                      ]
                                    }
                            ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "rag-architecture-embeddings.review.01",
          "prompt": "Retrieval trả về tài liệu nội bộ đã bị thu hồi. Cần làm gì trước khi tạo câu trả lời?",
          "answer": "Áp dụng quyền truy cập và phiên bản hiện hành ở retrieval; độ tương đồng ngữ nghĩa không cấp quyền.",
          "explanation": "Tài liệu tìm được vẫn phải qua kiểm tra chính sách trước khi vào ngữ cảnh.",
          "coreIdeaIds": [
            "rag.grounded-context"
          ]
        },
        {
          "id": "rag-architecture-embeddings.review.02",
          "prompt": "Cosine similarity cao có chứng minh hai đoạn đưa ra cùng khẳng định sự thật không?",
          "answer": "Không; embedding biểu diễn gần nghĩa đã học. Hãy kiểm tra nội dung và nguồn.",
          "explanation": "Vector gần nhau không đảm bảo hai mệnh đề cùng đúng hoặc cùng quan hệ.",
          "coreIdeaIds": [
            "rag.embedding-semantics"
          ]
        },
        {
          "id": "rag-architecture-embeddings.review.03",
          "prompt": "Câu trả lời không được ngữ cảnh đã truy xuất hỗ trợ. Hệ thống nên phản hồi thế nào?",
          "answer": "Dẫn chứng và từ chối suy đoán hoặc hỏi làm rõ khi thiếu nguồn phù hợp.",
          "explanation": "Giới hạn câu trả lời theo evidence giúp giảm khẳng định không căn cứ.",
          "coreIdeaIds": [
            "rag.grounded-context"
          ]
        },
        {
          "id": "rag-architecture-embeddings.review.04",
          "prompt": "Đổi embedding model nhưng giữ vector cũ. Sai lệch nào có thể xảy ra?",
          "answer": "Vector có thể thuộc không gian không tương thích; version hóa và tái embedding/index đồng bộ.",
          "explanation": "Khoảng cách từ hai model không còn cùng ý nghĩa.",
          "coreIdeaIds": [
            "rag.embedding-semantics"
          ]
        },
        {
          "id": "rag-architecture-embeddings.review.05",
          "prompt": "Chunk quá nhỏ nên bỏ mất chủ thể của định nghĩa. Điều gì suy giảm?",
          "answer": "Ngữ cảnh và độ chính xác retrieval; chỉnh kích thước/overlap rồi đánh giá trên bộ truy vấn.",
          "explanation": "Đoạn thiếu quan hệ nghĩa có thể khớp từ nhưng không đủ nội dung trả lời.",
          "coreIdeaIds": [
            "rag.grounded-context"
          ]
        },
        {
          "id": "rag-architecture-embeddings.review.chunking",
          "prompt": "Chunk cắt khỏi heading làm câu hỏi “ai chịu trách nhiệm?” mất chủ thể. Nên điều chỉnh gì và đánh giá ra sao?",
          "answer": "Giữ cấu trúc/metadata heading hoặc overlap phù hợp, rồi đo retrieval trên tập câu hỏi có nhãn.",
          "explanation": "Chunking cân bằng context với độ tập trung và phải được đo theo truy vấn.",
          "coreIdeaIds": [
            "rag.chunking-strategy"
          ]
        },
        {
          "id": "rag-architecture-embeddings.review.metrics",
          "prompt": "Recall@k tăng nhưng câu trả lời vẫn bịa chi tiết. Chỉ số retrieval chứng minh điều gì?",
          "answer": "Chỉ bằng chứng truy hồi theo nhãn; cần đánh giá grounding/answer quality riêng và kiểm tra nguồn.",
          "explanation": "Retrieval metrics không tự đo tính đúng của nội dung sinh.",
          "coreIdeaIds": [
            "rag.retrieval-evaluation"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Trước khi gửi đoạn truy xuất cho mô hình, lọc tài liệu theo quyền hiện tại và loại phiên bản đã thu hồi."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Hai đoạn có cosine cao vẫn cần đối chiếu nguồn để chắc chúng nói cùng sự kiện và không mâu thuẫn."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiến trúc RAG (Retrieval-Augmented Generation) và Cơ sở dữ liệu Vector",
      "sourceIds": [
        "src.official.owasp-top10",
        "enrich.p3.azure.rag",
        "enrich.p3.owasp.llm-top10",
        "enrich.p3.rag.chunking",
        "enrich.p3.rag.evaluation",
        "enrich.p3.azure.vector-search",
        "enrich.p3.azure.hybrid-search"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "rag-hybrid-search-reranking",
    "title": "RAG Nâng cao: Hybrid Search & Re-ranking",
    "summary": "Nâng cao độ chính xác truy xuất RAG bằng cách kết hợp Vector Search (Dense) với Từ khóa BM25 (Sparse) và mô hình Cross-Encoder Re-ranker.",
    "content": {
      "scope": "Hybrid Search (Vector + Keyword BM25), Reciprocal Rank Fusion (RRF), Cross-Encoder Re-rankers và Kỹ thuật Chunking tối ưu.",
      "inScope": [
        "Kết hợp kết quả tìm kiếm ngữ nghĩa (embeddings) với tìm kiếm từ khóa chính xác qua thuật toán RRF",
        "Áp dụng mô hình Re-ranker để chấm điểm lại top-k tài liệu trước khi đưa vào LLM Context Window",
        "Đánh giá chất lượng retrieval bằng các chỉ số Hit Rate và MRR (Mean Reciprocal Rank)"
      ],
      "outOfScope": [
        "Pre-training mô hình ngôn ngữ lớn từ đầu"
      ],
      "outcomes": [
        {
          "id": "rag-hybrid-search-reranking.out.1",
          "description": "Giải thích cách gộp danh sách lexical và vector bằng reciprocal-rank fusion, không cộng trực tiếp các score khác thang đo."
        },
        {
          "id": "rag-hybrid-search-reranking.out.2",
          "description": "Dùng reranker để sắp lại tài liệu đã truy xuất theo độ liên quan query và cân nhắc relevance với latency."
        }
      ],
      "coreIdeas": [
        {
          "id": "rag-hybrid-search-reranking.idea.hybrid",
          "title": "Tìm kiếm lai Hybrid Search",
          "explanation": "Lexical search (thường BM25) xếp hạng theo query terms, còn vector retrieval dùng tương đồng ngữ nghĩa. Hybrid thường gộp hai danh sách bằng reciprocal-rank fusion; score gốc có thể khác thang đo. Đánh giá trên bộ truy vấn đại diện; kết hợp không tự đảm bảo relevance cao hơn và thêm chi phí vận hành.",
          "sourceIds": [
            "enrich.p3.azure.hybrid-search"
          ],
          "outcomeIds": [
            "rag-hybrid-search-reranking.out.1"
          ]
        },
        {
          "id": "rag-hybrid-search-reranking.idea.reranking",
          "title": "Tái xếp hạng tài liệu đã truy xuất theo query",
          "explanation": "Reranker chấm mức liên quan của từng cặp query-document rồi sắp lại các ứng viên đã truy xuất. Nó không tìm lại tài liệu đã bị retrieval bỏ sót; đo mức cải thiện relevance và latency trên truy vấn đại diện trước khi bật.",
          "sourceIds": [
            "enrich.p3.cohere.rerank"
          ],
          "outcomeIds": [
            "rag-hybrid-search-reranking.out.2"
          ]
        }
      ],
      "sourceIds": [
        "enrich.p3.azure.hybrid-search",
        "enrich.p3.cohere.rerank"
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "BM25 bổ sung tìm kiếm vector khi người học nhập chính xác mã lỗi hoặc tên API hiếm."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Bật reranker khi cải thiện relevance trên bộ truy vấn đa dạng và vẫn nằm trong ngân sách latency."
        }
      ],
      "reviewQuestions": [
                           {
                             "id": "rag-hybrid-search-reranking.review.01",
                             "prompt": "Hybrid search thường kết hợp các danh sách kết quả như thế nào?",
                             "answer": "Gộp thứ hạng lexical và vector, thường bằng reciprocal-rank fusion; không giả định raw score cùng thang.",
                             "explanation": "RRF kết hợp rank đã chuẩn hóa theo vị trí thay vì cộng trực tiếp điểm nguồn.",
                             "coreIdeaIds": [
                               "rag-hybrid-search-reranking.idea.hybrid"
                             ]
                           },
                           {
                             "id": "rag-hybrid-search-reranking.review.02",
                             "prompt": "Reranking tăng độ liên quan nhưng làm p95 latency gấp đôi. Bằng chứng nào quyết định phát hành?",
                             "answer": "Mức tăng chất lượng theo nhóm truy vấn so với ngân sách trễ/chi phí và fallback.",
                             "explanation": "Cải thiện cần đủ lớn để biện minh chi phí vận hành thêm.",
                             "coreIdeaIds": [
                               "rag-hybrid-search-reranking.idea.reranking"
                             ]
                           },
                           {
                             "id": "rag-hybrid-search-reranking.review.03",
                             "prompt": "Điểm reranker cao có được phép truy cập tài liệu không?",
                             "answer": "Không; authorization phải lọc độc lập với điểm liên quan.",
                             "explanation": "Xếp hạng ngữ nghĩa không phải cơ chế phân quyền.",
                             "coreIdeaIds": [
                               "rag-hybrid-search-reranking.idea.hybrid"
                             ]
                           },
                           {
                             "id": "rag-hybrid-search-reranking.review.04",
                             "prompt": "Tăng top-k làm context lớn hơn nhưng câu trả lời kém đi. Vì sao?",
                             "answer": "Đoạn không liên quan thêm nhiễu và tốn token; chọn k theo recall và chất lượng câu trả lời đo được.",
                             "explanation": "Thêm ngữ cảnh không đảm bảo có thêm bằng chứng hữu ích.",
                             "coreIdeaIds": [
                               "rag-hybrid-search-reranking.idea.reranking"
                             ]
                           },
                           {
                             "id": "rag-hybrid-search-reranking.review.05",
                             "prompt": "Trọng số hybrid được chỉnh chỉ theo một truy vấn. Rủi ro nào còn lại?",
                             "answer": "Có thể khớp quá mức với ý định đó; đánh giá nhiều truy vấn có nhãn và ngôn ngữ.",
                             "explanation": "Một ví dụ không đại diện độ đa dạng truy vấn thực tế.",
                             "coreIdeaIds": [
                               "rag-hybrid-search-reranking.idea.hybrid"
                             ]
                           }
                         ],
      "learningReferences": [
        {
          "sourceId": "enrich.p3.azure.hybrid-search",
          "supports": "Hybrid lexical/vector ranking and reciprocal-rank fusion",
          "coreIdeaIds": [
            "rag-hybrid-search-reranking.idea.hybrid"
          ]
        },
        {
          "sourceId": "enrich.p3.cohere.rerank",
          "supports": "Query-document reranking behavior and limits",
          "coreIdeaIds": [
            "rag-hybrid-search-reranking.idea.reranking"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể."
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "RAG Nâng cao: Hybrid Search & Re-ranking",
      "sourceIds": [
        "src.official.langchain",
        "enrich.p3.azure.hybrid-search",
        "enrich.p3.cohere.rerank"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "react-fundamentals",
    "title": "Nền tảng React",
    "summary": "Xây dựng giao diện theo component bằng cách suy luận về props, state, render, effect, composition và tương tác.",
    "content": {
      "scope": "Nền tảng phát triển ứng dụng React theo mô hình component chính thức; tập trung vào quan hệ render và state thay vì liệt kê mọi Hook hoặc package hệ sinh thái.",
      "inScope": [
        "Component, props và composition",
        "Cập nhật state, render và identity trong danh sách",
        "Effect để đồng bộ hệ thống bên ngoài và xử lý event"
      ],
      "outOfScope": [
        "Lựa chọn routing, framework fetch dữ liệu và thư viện quản lý state",
        "Danh mục mọi Hook hoặc API",
        "Nội bộ React và cách cài đặt reconciliation"
      ],
      "outcomes": [
        {
          "id": "react-fundamentals.outcome.1",
          "description": "Chia UI thành component có đầu vào rõ ràng"
        },
        {
          "id": "react-fundamentals.outcome.2",
          "description": "Mô hình hóa state thay đổi mà không lưu bản sao dư thừa"
        },
        {
          "id": "react-fundamentals.outcome.3",
          "description": "Phân biệt xử lý event với effect đồng bộ"
        },
        {
          "id": "react-fundamentals.outcome.4",
          "description": "Dùng key ổn định để giữ identity của phần tử danh sách"
        }
      ],
      "coreIdeas": [
        {
          "id": "react.components",
          "title": "Component, props và composition",
          "explanation": "Component mô tả UI từ đầu vào. Props đi từ cha xuống con; composition cho phép cha sắp xếp nội dung mà không phụ thuộc cách cài đặt bên trong của con. Mỗi component nên có trách nhiệm và hợp đồng ổn định.",
          "sourceIds": [
            "src.react",
            "enrich.react.learn",
            "enrich.react.effects"
          ],
          "outcomeIds": [
            "react-fundamentals.outcome.1"
          ]
        },
        {
          "id": "react.state",
          "title": "State và render",
          "explanation": "State biểu diễn thông tin thay đổi theo thời gian và ảnh hưởng đầu ra. Cập nhật state lên lịch render; sửa trực tiếp object hiện có không thông báo cho React về thay đổi. Tránh lưu state có thể suy ra từ props hoặc state hiện hữu.",
          "sourceIds": [
            "src.react",
            "enrich.react.learn",
            "enrich.react.effects"
          ],
          "outcomeIds": [
            "react-fundamentals.outcome.2"
          ]
        },
        {
          "id": "react.identity",
          "title": "Identity trong danh sách và state component",
          "explanation": "Key giúp React gắn phần tử được render với identity qua các lần thêm, xóa và sắp xếp lại. Dùng chỉ số mảng sẽ không an toàn khi vị trí đổi, vì state có thể gắn sang nhầm phần tử logic. Identity của item cũng quyết định state và effect nào được giữ khi reorder; key ổn định tránh input/subscription bị gắn sang record khác.",
          "sourceIds": [
            "src.react",
            "enrich.react.learn",
            "enrich.react.effects"
          ],
          "outcomeIds": [
            "react-fundamentals.outcome.4",
            "react-fundamentals.outcome.3"
          ]
        },
        {
          "id": "react.effects",
          "title": "Event và effect",
          "explanation": "Effect đồng bộ component với hệ thống bên ngoài sau render: ví dụ subscribe, browser API hoặc request có cleanup. Không dùng effect để tính giá trị từ props/state hoặc xử lý event người dùng; derive trong render hoặc làm trong handler để tránh render thừa và state lệch. Khai báo dependency đúng và dọn subscription/request khi dependency đổi hoặc component unmount. Khi key làm component unmount vì identity đổi, cleanup effect cần giải phóng subscription/timer cũ trước lần mount mới.",
          "sourceIds": [
            "src.react",
            "enrich.react.learn",
            "enrich.react.effects"
          ],
          "outcomeIds": [
            "react-fundamentals.outcome.3",
            "react-fundamentals.outcome.4"
          ]
        },
        {
          "id": "react.forms",
          "title": "State điều khiển tương tác",
          "explanation": "Component tương tác cần một nguồn chuẩn cho giá trị hiện tại và các chuyển đổi. Field được điều khiển lấy giá trị hiển thị từ state rồi báo thay đổi qua event; nhờ đó validation và UI phụ thuộc trở nên rõ ràng. Với field động trong danh sách, key ổn định giữ input state đúng field khi thêm, xóa hoặc reorder.",
          "sourceIds": [
            "src.react",
            "enrich.react.learn",
            "enrich.react.effects"
          ],
          "outcomeIds": [
            "react-fundamentals.outcome.2",
            "react-fundamentals.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "src.react",
        "enrich.react.learn",
        "enrich.react.effects"
      ],
      "granularityRationale": "Component, state, identity và đồng bộ tạo thành một gói React nhập môn nhất quán. Routing và thư viện dữ liệu là lựa chọn độc lập; Hook được giải thích trong từng khái niệm thay vì tách thành node.",
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "learningReferences": [
        {
          "sourceId": "src.react",
          "supports": "Component, props và composition; State và render; Identity trong danh sách và state component; Event và effect; State điều khiển tương tác",
          "coreIdeaIds": [
            "react.components",
            "react.state",
            "react.identity",
            "react.effects",
            "react.forms"
          ]
        },
        {
          "sourceId": "enrich.react.learn",
          "supports": "Component, props và composition; State và render; Identity trong danh sách và state component; Event và effect; State điều khiển tương tác",
          "coreIdeaIds": [
            "react.components",
            "react.state",
            "react.identity",
            "react.effects",
            "react.forms"
          ]
        },
        {
          "sourceId": "enrich.react.effects",
          "supports": "Component, props và composition; State và render; Identity trong danh sách và state component; Event và effect; State điều khiển tương tác",
          "coreIdeaIds": [
            "react.components",
            "react.state",
            "react.identity",
            "react.effects",
            "react.forms"
          ]
        }
      ],
      "reviewQuestions": [
        {
          "id": "react-fundamentals.review.01",
          "prompt": "Danh sách đổi thứ tự nhưng dùng index làm key; ô nhập đã sửa chuyển sang hàng khác. Vì sao?",
          "answer": "React gắn state theo key/vị trí; dùng ID ổn định để identity theo đúng phần tử.",
          "explanation": "Khi thứ tự đổi, index không còn nhận diện cùng thực thể.",
          "coreIdeaIds": [
            "react.identity"
          ]
        },
        {
          "id": "react-fundamentals.review.02",
          "prompt": "Setter state chạy nhưng biến cục bộ vẫn mang giá trị cũ. Vì sao?",
          "answer": "State là snapshot của lần render hiện tại; cập nhật xuất hiện ở lần render kế tiếp.",
          "explanation": "Setter lên lịch render chứ không đổi biến trong closure đang chạy.",
          "coreIdeaIds": [
            "react.state"
          ]
        },
        {
          "id": "react-fundamentals.review.03",
          "prompt": "Effect chép props vào state sau mỗi render. Cách nào tránh bản sao cũ đơn giản hơn?",
          "answer": "Tính giá trị từ props lúc render, trừ khi cần đồng bộ hệ thống bên ngoài.",
          "explanation": "State dẫn xuất trùng dữ liệu tạo thêm nguồn sự thật và dễ lệch.",
          "coreIdeaIds": [
            "react.state"
          ]
        },
        {
          "id": "react-fundamentals.review.04",
          "prompt": "Component gửi request ngay trong lúc render. Vì sao không an toàn?",
          "answer": "Render có thể chạy lại hoặc bị hủy; side effect nên nằm trong event handler, effect hoặc cơ chế tải dữ liệu phù hợp.",
          "explanation": "Render cần lặp lại được mà không sinh tác dụng phụ ngoài ý muốn.",
          "coreIdeaIds": [
            "react.effects"
          ]
        },
        {
          "id": "react-fundamentals.review.05",
          "prompt": "Hai component con cùng sửa giá trị lựa chọn. State nên đặt ở đâu?",
          "answer": "Ở component cha gần nhất dùng chung, truyền giá trị xuống và callback cập nhật.",
          "explanation": "Một nguồn state chung giữ hai control nhất quán.",
          "coreIdeaIds": [
            "react.forms"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Danh sách có thể sắp xếp dùng ID bản ghi làm key để ô nhập giữ đúng state của dòng."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Giá trị dẫn xuất tính lúc render; effect chỉ đồng bộ hệ thống ngoài như subscription hoặc browser API."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng React",
      "sourceIds": [
        "src.react",
        "enrich.react.learn",
        "enrich.react.effects"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  },
  {
    "id": "react-native-navigation-storage",
    "title": "React Native: Điều hướng Màn hình & Lưu trữ Cục bộ",
    "summary": "Xây dựng luồng trải nghiệm di động mượt mà với React Navigation và lưu trữ trạng thái bền vững với MMKV / AsyncStorage.",
    "content": {
      "scope": "React Navigation (Native Stack, Bottom Tabs, Drawer), Deep Linking, Quản lý trạng thái Offline và Lưu trữ tốc độ cao MMKV.",
      "inScope": [
        "Cấu hình kiến trúc điều hướng đa màn hình kết hợp Native Stack và Bottom Tabs",
        "Lưu trữ dữ liệu ứng dụng và token bảo mật với thư viện MMKV siêu nhanh",
        "Xử lý Deep Linking để điều hướng người dùng trực tiếp vào màn hình chi tiết từ liên kết bên ngoài"
      ],
      "outOfScope": [
        "Viết native bridge Objective-C / Java tùy biến"
      ],
      "outcomes": [
        {
          "id": "react-native-navigation-storage.out.1",
          "description": "Tổ chức cấu trúc màn hình ứng dụng di động trực quan, chuẩn UX cho cả iOS và Android."
        },
        {
          "id": "react-native-navigation-storage.out.2",
          "description": "Lưu bền vững trạng thái ứng dụng cần thiết qua lần khởi động lại; phân biệt local persistence với đồng bộ ngoại tuyến và xử lý xung đột khi reconnect."
        }
      ],
      "coreIdeas": [
        {
          "id": "react-native-navigation-storage.idea.navigation",
          "title": "Kiến trúc điều hướng ứng dụng di động",
          "explanation": "Thư viện điều hướng quản lý stack/route, tham số và chuyển màn hình; cách hiển thị phụ thuộc navigator, nền tảng và thư viện native liên quan. Deep link cần kiểm tra route, tải tài nguyên, quyền truy cập và trạng thái không còn tồn tại thay vì giả định ID luôn hợp lệ. Kiểm thử riêng Back, khôi phục state và hành vi theo nền tảng.",
          "sourceIds": [
            "src.official.react-native",
            "enrich.mobile.navigation.nesting",
            "enrich.mobile.navigation.linking"
          ],
          "outcomeIds": [
            "react-native-navigation-storage.out.1"
          ]
        },
        {
          "id": "react-native-navigation-storage.idea.storage",
          "title": "Lưu trữ cục bộ tốc độ cao MMKV",
          "explanation": "Lưu trữ cục bộ có thể giữ thiết lập hoặc bản nháp qua lần chạy, nhưng lựa chọn phụ thuộc độ nhạy dữ liệu, kích thước và yêu cầu mã hóa. MMKV là lựa chọn lưu khóa-giá trị đồng bộ dựa trên mmap; tốc độ thực tế tùy workload và thiết bị, không nên suy ra một tỷ lệ nhanh hơn phổ quát. Token xác thực cần kho bảo mật của nền tảng.",
          "sourceIds": [
            "src.official.react-native",
            "enrich.mobile.mmkv"
          ],
          "outcomeIds": [
            "react-native-navigation-storage.out.2"
          ]
        },
        {
          "id": "react-native-navigation-storage.idea.sync-conflicts",
          "title": "Local persistence và đồng bộ ngoại tuyến là hai việc riêng",
          "explanation": "MMKV lưu dữ liệu trên thiết bị; nó không tự đồng bộ với server hay giải quyết chỉnh sửa đồng thời. Để cho phép sửa ngoại tuyến, lưu bản nháp và hàng đợi thao tác có ID bền vững, giữ phiên bản dữ liệu gốc và hiển thị rõ pending/synced/conflict. Khi có mạng, gửi lại có giới hạn với idempotency key nếu API hỗ trợ; API có thể dùng ETag/If-Match để từ chối ghi trên phiên bản đã cũ. Conflict cần chính sách theo miền: yêu cầu người dùng chọn/merge, hoặc last-write-wins chỉ khi chấp nhận mất chỉnh sửa. Không tự retry ghi đè dữ liệu server; kiểm lại quyền và dữ liệu đã xóa khi reconnect.",
          "sourceIds": [
            "network.rfc9110",
            "backend.aws.idempotent-apis"
          ],
          "outcomeIds": [
            "react-native-navigation-storage.out.2"
          ]
        }
      ],
      "sourceIds": [
        "src.official.react-native",
        "enrich.mobile.navigation.nesting",
        "enrich.mobile.navigation.linking",
        "enrich.mobile.mmkv",
        "network.rfc9110",
        "backend.aws.idempotent-apis"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.react-native",
          "supports": "Ngữ cảnh ứng dụng và môi trường React Native; chi tiết navigator/đọc ghi MMKV tra tài liệu riêng của các thư viện bên dưới.",
          "coreIdeaIds": [
            "react-native-navigation-storage.idea.navigation",
            "react-native-navigation-storage.idea.storage"
          ]
        },
        {
          "sourceId": "enrich.mobile.navigation.nesting",
          "supports": "Tổ chức navigator lồng nhau, tham số và cấu hình deep link; kiểm quyền tài nguyên vẫn thuộc backend.",
          "coreIdeaIds": [
            "react-native-navigation-storage.idea.navigation"
          ]
        },
        {
          "sourceId": "enrich.mobile.navigation.linking",
          "supports": "Tổ chức navigator lồng nhau, tham số và cấu hình deep link; kiểm quyền tài nguyên vẫn thuộc backend.",
          "coreIdeaIds": [
            "react-native-navigation-storage.idea.navigation"
          ]
        },
        {
          "sourceId": "enrich.mobile.mmkv",
          "supports": "MMKV persistence đồng bộ, cấu hình và giới hạn theo phiên bản; không áp dụng lời hứa tốc độ chung của marketing.",
          "coreIdeaIds": [
            "react-native-navigation-storage.idea.storage"
          ]
        },
        {
          "sourceId": "network.rfc9110",
          "supports": "Conditional request, ETag và If-Match cho optimistic concurrency; client/domain tự quyết định chính sách conflict.",
          "coreIdeaIds": [
            "react-native-navigation-storage.idea.sync-conflicts"
          ]
        },
        {
          "sourceId": "backend.aws.idempotent-apis",
          "supports": "Idempotency khi retry thao tác ghi; không phải thư viện đồng bộ hoặc chính sách giải quyết xung đột.",
          "coreIdeaIds": [
            "react-native-navigation-storage.idea.sync-conflicts"
          ]
        }
      ],
      "reviewQuestionRationale": "Câu hỏi đặt item vào bối cảnh triển khai, yêu cầu chọn quyết định, chẩn đoán, cân nhắc trade-off và xác minh giới hạn; đáp án liên kết tới core idea cụ thể.",
      "reviewQuestions": [
        {
          "id": "react-native-navigation-storage.review.01",
          "prompt": "Deep link chứa ID bài học đã bị xóa. Screen cần xử lý ra sao?",
          "answer": "Xác thực và tải tài nguyên, rồi hiển thị trạng thái không còn tồn tại cùng đường phục hồi.",
          "explanation": "Route có ID không chứng minh tài nguyên còn tồn tại hoặc actor có quyền.",
          "coreIdeaIds": [
            "react-native-navigation-storage.idea.navigation"
          ]
        },
        {
          "id": "react-native-navigation-storage.review.02",
          "prompt": "Process ứng dụng bị kết thúc khi biểu mẫu đang mở. Navigation state có đủ phục hồi bản nháp không?",
          "answer": "Không nhất thiết; lưu bản nháp riêng và xác thực lại khi khôi phục.",
          "explanation": "Navigation state mô tả route, không bảo đảm dữ liệu form đã lưu bền vững.",
          "coreIdeaIds": [
            "react-native-navigation-storage.idea.storage"
          ]
        },
        {
          "id": "react-native-navigation-storage.review.03",
          "prompt": "Refresh token xác thực nên lưu ở đâu?",
          "answer": "Trong vùng lưu trữ bảo mật nền tảng cung cấp, không phải preferences thường không mã hóa.",
          "explanation": "Token có thể cấp lại quyền truy cập nên phải bảo vệ như credential.",
          "coreIdeaIds": [
            "react-native-navigation-storage.idea.storage"
          ]
        },
        {
          "id": "react-native-navigation-storage.review.04",
          "prompt": "Cử chỉ Back đóng cả modal lồng và route. Cần kiểm tra hồi quy nào?",
          "answer": "Hành vi stack theo nền tảng, focus, phục hồi state và dọn tài nguyên.",
          "explanation": "Back gesture có thể khác nút Back và làm lộ lỗi điều hướng.",
          "coreIdeaIds": [
            "react-native-navigation-storage.idea.navigation"
          ]
        },
        {
          "id": "react-native-navigation-storage.review.05",
          "prompt": "Có nên giữ mọi field của mọi screen mãi trong global store không?",
          "answer": "Không; giới hạn state theo route/use case và chỉ lưu phần cần sống qua điều hướng hoặc khởi động lại.",
          "explanation": "State toàn cục kéo dài vòng đời và giữ dữ liệu không còn cần.",
          "coreIdeaIds": [
            "react-native-navigation-storage.idea.storage"
          ]
        },
        {
          "id": "react-native-navigation-storage.review.sync-conflict",
          "prompt": "Hai thiết bị sửa cùng bản nháp ngoại tuyến. Khi reconnect có nên ghi đè theo request đến sau không?",
          "answer": "Chỉ khi policy chấp nhận mất chỉnh sửa. Gửi phiên bản gốc/If-Match để phát hiện conflict rồi merge hoặc yêu cầu lựa chọn.",
          "explanation": "Local storage không giải quyết concurrency trên server; idempotency ngăn lặp cùng thao tác nhưng không ngăn hai thao tác khác nhau ghi đè nhau.",
          "coreIdeaIds": [
            "react-native-navigation-storage.idea.sync-conflicts"
          ]
        }
      ],
      "examples": [
        {
          "title": "Ví dụ áp dụng",
          "explanation": "Deep link mở bài học đã xóa cần báo trạng thái không tồn tại và đưa người học về danh sách phù hợp."
        },
        {
          "title": "Trade-off cần cân nhắc",
          "explanation": "Bản nháp lưu riêng với navigation state; refresh token đặt trong secure storage của hệ điều hành."
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "React Native: Điều hướng Màn hình & Lưu trữ Cục bộ",
      "sourceIds": [
        "src.official.react-native",
        "enrich.mobile.navigation.nesting",
        "enrich.mobile.navigation.linking",
        "enrich.mobile.mmkv",
        "network.rfc9110",
        "backend.aws.idempotent-apis"
      ],
      "accessedAt": "2026-10-14",
      "sourceRevision": "NexEdu independently authored Vietnamese knowledge enrichment and review corrections 2026-10-14; direct references checked, legacy source access limitations disclosed in learning references",
      "editorId": "nexedu.knowledge-enrichment"
    }
  }
];
