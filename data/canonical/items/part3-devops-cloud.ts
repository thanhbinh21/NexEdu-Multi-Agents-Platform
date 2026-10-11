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
          "description": "Chọn metric theo chi phí lỗi và cân bằng dữ liệu"
        },
        {
          "id": "machine-learning-fundamentals.outcome.4",
          "description": "Nhận biết leakage và khác biệt phân phối"
        }
      ],
      "coreIdeas": [
        {
          "id": "ml.problem",
          "title": "Bài toán, feature và target",
          "explanation": "Mô hình dự đoán một target được xác định từ feature tại thời điểm có thể sử dụng. Cách đo phải khớp quyết định sẽ được hỗ trợ; label sai nghĩa hoặc feature chứa thông tin tương lai làm kết quả đánh giá mất giá trị.",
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
          "explanation": "Train dùng để fit tham số; validation hỗ trợ chọn mô hình; test dành cho đánh giá cuối. Leakage xuất hiện khi thông tin ngoài dữ liệu train làm lộ target, thường qua bước tiền xử lý hoặc chia dữ liệu sai thời gian.",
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
          "explanation": "Mục tiêu là hoạt động tốt trên dữ liệu chưa thấy, không chỉ khớp tập train. Chênh lệch lớn giữa train và validation có thể báo overfitting, nhưng cũng cần xem kích thước mẫu, biến thiên và cách split trước khi kết luận.",
          "sourceIds": [
            "src.ml"
          ],
          "outcomeIds": [
            "machine-learning-fundamentals.outcome.3"
          ]
        },
        {
          "id": "ml.metrics",
          "title": "Metric và chi phí lỗi",
          "explanation": "Accuracy có thể che khuất lỗi trên lớp hiếm. Precision, recall, F1, calibration hoặc chi phí quyết định trả lời các câu hỏi khác nhau. Chọn metric và threshold theo hậu quả của false positive/negative, rồi báo độ bất định cùng baseline.",
          "sourceIds": [
            "src.learn.ml-metrics",
            "src.learn.ml-metrics-vi"
          ],
          "outcomeIds": [
            "machine-learning-fundamentals.outcome.4"
          ]
        },
        {
          "id": "ml.shift",
          "title": "Distribution shift và giám sát",
          "explanation": "Dữ liệu production có thể khác dữ liệu đánh giá do thay đổi người dùng, nguồn hoặc quy trình. Drift feature không tự chứng minh chất lượng giảm; cần quan sát label trễ, metric quyết định và bối cảnh vận hành để kiểm tra giả thuyết.",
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
      "reviewQuestionRationale": "Câu hỏi kiểm tra tính toàn vẹn đánh giá và cách diễn giải quyết định, các kỹ năng cốt lõi để tránh tuyên bố sai về mô hình.",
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
      "accessedAt": "2026-10-09",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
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
          "description": "Ngăn chặn sự phụ thuộc chéo nguy hiểm bằng cách nghiêm cấm việc một dịch vụ truy cập thẳng vào database của dịch vụ khác."
        }
      ],
      "coreIdeas": [
        {
          "id": "sys.database-per-service",
          "title": "Mỗi microservice phải là chủ sở hữu duy nhất đối với kho dữ liệu của nó",
          "explanation": "Nếu hai dịch vụ cùng đọc ghi chung một database, chúng đã bị gắn chặt với nhau tại tầng dữ liệu, phá vỡ hoàn toàn lợi ích của microservices và gây ra xung đột migration không thể kiểm soát.",
          "sourceIds": [
            "src.official.martin-fowler-microservices"
          ],
          "outcomeIds": [
            "microservices.outcome.boundaries"
          ]
        },
        {
          "id": "sys.saga-pattern",
          "title": "Saga thay thế giao dịch hai pha (2PC) bằng một chuỗi các giao dịch cục bộ độc lập",
          "explanation": "Mỗi dịch vụ thực hiện giao dịch của mình và phát sự kiện tiếp theo. Nếu một bước thất bại, Saga sẽ kích hoạt các giao dịch bù trừ (Compensating Transactions) theo chiều ngược lại để hoàn trả trạng thái.",
          "sourceIds": [
            "src.official.martin-fowler-microservices"
          ],
          "outcomeIds": [
            "microservices.outcome.database-per-service"
          ]
        }
      ],
      "sourceIds": [
        "src.official.martin-fowler-microservices"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.martin-fowler-microservices",
          "supports": "Mỗi microservice phải là chủ sở hữu duy nhất đối với kho dữ liệu của nó; Saga thay thế giao dịch hai pha (2PC) bằng một chuỗi các giao dịch cục bộ độc lập",
          "coreIdeaIds": [
            "sys.database-per-service",
            "sys.saga-pattern"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiến trúc Microservices và Thiết kế hướng Miền (Domain-Driven Design)",
      "sourceIds": [
        "src.official.martin-fowler-microservices"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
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
          "description": "Lựa chọn đúng chỉ số đánh giá (F1-score thay vì Accuracy) khi bài toán có tỷ lệ dữ liệu mất cân bằng nghiêm trọng."
        }
      ],
      "coreIdeas": [
        {
          "id": "ml.data-leakage-prevention",
          "title": "Không bao giờ chuẩn hóa dữ liệu dựa trên toàn bộ tập dữ liệu trước khi chia tập kiểm tra",
          "explanation": "Mọi phép tính giá trị trung bình hay độ lệch chuẩn chỉ được phép học trên tập Train (fit), sau đó mới áp dụng phép biến đổi lên tập Test (transform) để phản ánh đúng năng lực tổng quát hóa của mô hình.",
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
          "explanation": "Nếu 99% mẫu là bình thường và 1% là gian lận, mô hình dự đoán tất cả là bình thường vẫn đạt Accuracy 99% nhưng vô dụng. Phải dùng Precision (độ chuẩn xác khi báo động) và Recall (khả năng tóm trúng tội phạm).",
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
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kỹ thuật Đặc trưng và Đánh giá Mô hình Học máy với Scikit-Learn",
      "sourceIds": [
        "src.official.scikit-learn"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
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
          "description": "Kiểm soát chặt chẽ phiên bản mô hình được đưa lên production có khả năng rollback ngay lập tức khi phát sinh lỗi."
        },
        {
          "id": "mlops.outcome.drift",
          "description": "Thiết lập hệ thống cảnh báo sớm khi phân phối dữ liệu đầu vào thực tế lệch pha so với dữ liệu huấn luyện ban đầu."
        }
      ],
      "coreIdeas": [
        {
          "id": "mlops.reproducibility",
          "title": "Một thử nghiệm học máy chỉ có giá trị khi nó có thể tái lập hoàn toàn",
          "explanation": "MLOps ghi lại bộ ba: Mã nguồn (Git commit) + Dữ liệu (Data snapshot) + Siêu tham số (Hyperparameters). Thiếu một trong ba yếu tố này, bạn sẽ không thể tái hiện lại mô hình có độ chính xác cao đó trong tương lai.",
          "sourceIds": [
            "src.official.scikit-learn"
          ],
          "outcomeIds": [
            "mlops.outcome.registry"
          ]
        },
        {
          "id": "mlops.silent-degradation",
          "title": "Mô hình học máy hỏng hóc một cách âm thầm (Silent failure) chứ không báo lỗi sập server",
          "explanation": "Khi thị hiếu người dùng hoặc kinh tế thay đổi (Concept Drift), mã nguồn API vẫn trả về HTTP 200 nhưng kết quả dự đoán ngày càng sai lệch. Cần liên tục giám sát chất lượng dự đoán thực tế trên môi trường live.",
          "sourceIds": [
            "src.official.scikit-learn"
          ],
          "outcomeIds": [
            "mlops.outcome.drift"
          ]
        }
      ],
      "sourceIds": [
        "src.official.scikit-learn"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.scikit-learn",
          "supports": "Một thử nghiệm học máy chỉ có giá trị khi nó có thể tái lập hoàn toàn; Mô hình học máy hỏng hóc một cách âm thầm (Silent failure) chứ không báo lỗi sập server",
          "coreIdeaIds": [
            "mlops.reproducibility",
            "mlops.silent-degradation"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Vòng đời MLOps: Theo dõi Thử nghiệm, Quản lý Phiên bản Mô hình và Triển khai",
      "sourceIds": [
        "src.official.scikit-learn"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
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
        }
      ],
      "coreIdeas": [
        {
          "id": "mlops-monitoring-drift.idea.drift",
          "title": "Hiện tượng Data & Concept Drift",
          "explanation": "Hành vi người dùng và dữ liệu thực tế luôn biến đổi theo thời gian; nếu không giám sát, mô hình AI sẽ nhanh chóng mất đi giá trị dự đoán.",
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
          "explanation": "Sử dụng các chỉ số như Population Stability Index (PSI) để định lượng mức độ thay đổi của phân phối tính năng và cảnh báo kịp thời.",
          "sourceIds": [
            "src.official.mlflow"
          ],
          "outcomeIds": [
            "mlops-monitoring-drift.out.2"
          ]
        }
      ],
      "sourceIds": [
        "src.official.mlflow"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.mlflow",
          "supports": "Hiện tượng Data & Concept Drift; Giám sát thống kê liên tục",
          "coreIdeaIds": [
            "mlops-monitoring-drift.idea.drift",
            "mlops-monitoring-drift.idea.monitoring"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "MLOps: Giám sát Mô hình, Data Drift & Tái huấn luyện Tự động",
      "sourceIds": [
        "src.official.mlflow"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "mobile-cross-platform-core",
    "title": "Phát triển Ứng dụng Di động Đa nền tảng: Kiến trúc React Native và Flutter",
    "summary": "Làm chủ các khái niệm cốt lõi khi phát triển ứng dụng di động đa nền tảng: Bridge vs Direct native invocation, Widget tree, Component lifecycle và tối ưu hóa hiệu năng render 60fps.",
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
          "description": "Xây dựng ứng dụng di động chạy đồng thời trên cả iOS và Android chia sẻ hơn 85% mã nguồn chung."
        },
        {
          "id": "mobile.outcome.performance",
          "description": "Tối ưu hóa giao diện ứng dụng đạt chuẩn tốc độ khung hình 60fps mượt mà trên cả các thiết bị cấu hình thấp."
        }
      ],
      "coreIdeas": [
        {
          "id": "mobile.native-rendering",
          "title": "Cả React Native và Flutter đều vẽ ra các thành phần đồ họa gốc, không phải chạy trong WebView",
          "explanation": "Điều này mang lại trải nghiệm cảm ứng chân thực, cử chỉ vuốt mượt mà và hiệu năng vượt trội so với các giải pháp ứng dụng lai HTML cũ.",
          "sourceIds": [
            "src.official.react"
          ],
          "outcomeIds": [
            "mobile.outcome.cross-platform"
          ]
        },
        {
          "id": "mobile.lifecycle-background",
          "title": "Ứng dụng di động phải thích nghi với việc bị hệ điều hành tạm dừng hoặc thu hồi RAM bất cứ lúc nào",
          "explanation": "Khi người dùng nhận cuộc gọi hoặc chuyển ứng dụng, hệ điều hành sẽ đưa app vào trạng thái nền (Background). Lập trình viên phải lưu lại trạng thái tức thì để khi người dùng quay lại không bị mất dữ liệu đang nhập dở.",
          "sourceIds": [
            "src.official.react"
          ],
          "outcomeIds": [
            "mobile.outcome.performance"
          ]
        }
      ],
      "sourceIds": [
        "src.official.react"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.react",
          "supports": "Cả React Native và Flutter đều vẽ ra các thành phần đồ họa gốc, không phải chạy trong WebView; Ứng dụng di động phải thích nghi với việc bị hệ điều hành tạm dừng hoặc thu hồi RAM bất cứ lúc nào",
          "coreIdeaIds": [
            "mobile.native-rendering",
            "mobile.lifecycle-background"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Phát triển Ứng dụng Di động Đa nền tảng: Kiến trúc React Native và Flutter",
      "sourceIds": [
        "src.official.react"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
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
          "description": "Xây dựng đường ống xử lý dữ liệu tuần tự với các giai đoạn được tối ưu thứ tự thực thi."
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
          "explanation": "Đầu ra của giai đoạn trước là đầu vào của giai đoạn sau. Đặt `$match` và `$sort` ở đầu đường ống để MongoDB có thể tận dụng chỉ mục trước khi chuyển dữ liệu vào RAM để tính toán gom nhóm.",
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
          "explanation": "Kết quả của các bản ghi khớp nhau sẽ được nhúng dưới dạng một mảng tài liệu vào bản ghi gốc, cho phép liên kết linh hoạt mà vẫn giữ nguyên bản chất hướng tài liệu.",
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
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Xử lý dữ liệu với MongoDB Aggregation Pipeline",
      "sourceIds": [
        "src.official.mongodb"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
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
          "description": "Thiết lập JSON Schema Validation ở tầng collection để ngăn ngừa dữ liệu rác."
        }
      ],
      "coreIdeas": [
        {
          "id": "mongo.embedding-philosophy",
          "title": "Dữ liệu được truy cập cùng nhau nên được lưu trữ cùng nhau",
          "explanation": "Nhúng tài liệu con giúp lấy toàn bộ thông tin cần thiết chỉ trong một thao tác đọc duy nhất từ đĩa, loại bỏ nhu cầu thực hiện các phép JOIN phức tạp tốn kém.",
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
          "explanation": "Không bao giờ nhúng một mảng có khả năng tăng trưởng vô hạn (unbounded array) vào trong tài liệu. Khi mảng có thể chứa hàng nghìn phần tử, bắt buộc phải chuyển sang mô hình tham chiếu.",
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
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Mô hình tài liệu MongoDB và Thiết kế Lược đồ (Schema Design)",
      "sourceIds": [
        "src.official.mongodb"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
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
          "description": "Thiết kế Primary Key số nguyên tăng tự động (Auto-increment) để tối ưu việc chèn trang dữ liệu vào Clustered Index."
        },
        {
          "id": "mysql-innodb.outcome.locking",
          "description": "Phân tích các loại khóa InnoDB để chẩn đoán nguyên nhân gây chậm trễ và tranh chấp khóa dòng giữa các giao dịch."
        }
      ],
      "coreIdeas": [
        {
          "id": "mysql.clustered-index-layout",
          "title": "Trong InnoDB, bảng chính là một cây B-Tree Clustered Index",
          "explanation": "Toàn bộ dữ liệu của hàng được lưu trữ ngay tại các trang lá của Primary Key. Nếu một bảng không có Primary Key, InnoDB buộc phải tự sinh một khóa ẩn 6 byte, gây lãng phí tài nguyên và làm giảm hiệu năng tìm kiếm.",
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
          "explanation": "Nó lưu trữ cả trang dữ liệu và trang chỉ mục trong bộ nhớ. Tinh chỉnh kích thước `innodb_buffer_pool_size` lên 70-80% dung lượng RAM máy chủ là bước tối ưu hóa quan trọng nhất cho hệ thống production.",
          "sourceIds": [
            "src.official.mysql"
          ],
          "outcomeIds": [
            "mysql-innodb.outcome.locking"
          ]
        }
      ],
      "sourceIds": [
        "src.official.mysql"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.mysql",
          "supports": "Trong InnoDB, bảng chính là một cây B-Tree Clustered Index; Buffer Pool là thành phần tiêu thụ RAM lớn nhất và quan trọng nhất của MySQL",
          "coreIdeaIds": [
            "mysql.clustered-index-layout",
            "mysql.buffer-pool-tuning"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Công cụ lưu trữ MySQL InnoDB: Kiến trúc, Buffer Pool và Khóa dòng",
      "sourceIds": [
        "src.official.mysql"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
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
          "description": "Bảo vệ các route API nhạy cảm bằng Guards chạy trước khi request chạm vào controller handler."
        },
        {
          "id": "nestjs-pipeline.outcome.interceptors",
          "description": "Chuẩn hóa định dạng JSON response và ghi log thời gian phản hồi bằng Interceptor toàn cục."
        }
      ],
      "coreIdeas": [
        {
          "id": "nest.execution-order",
          "title": "Thứ tự thực thi rõ ràng: Middleware -> Guards -> Interceptors (trước) -> Pipes -> Handler -> Interceptors (sau)",
          "explanation": "Hiểu vòng đời request giúp đặt đúng logic vào đúng vị trí: kiểm tra quyền ở Guard, biến đổi kiểu ở Pipe, đo đạc thời gian ở Interceptor.",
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
          "explanation": "Nếu Guard trả về `false`, NestJS tự động ném ra `ForbiddenException` (HTTP 403), ngăn chặn request truy cập trái phép mà không cần lặp lại logic if-else trong controller.",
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
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Bảo vệ và Xử lý Request trong NestJS: Guards, Interceptors và Pipes",
      "sourceIds": [
        "src.official.nestjs"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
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
          "description": "Áp dụng cơ chế Inversion of Control (IoC) của NestJS để xây dựng các service dễ dàng viết unit test với mock."
        },
        {
          "id": "nestjs-arch.outcome.validation",
          "description": "Tự động kiểm tra tính hợp lệ của dữ liệu đầu vào và chuyển đổi kiểu bằng ValidationPipe toàn cục."
        }
      ],
      "coreIdeas": [
        {
          "id": "nest.ioc-container",
          "title": "NestJS IoC Container quản lý việc khởi tạo và vòng đời của các service",
          "explanation": "Các service không tự tạo instance của dependency mà khai báo qua constructor. Container sẽ tự động tìm kiếm, khởi tạo và truyền instance vào, giúp mã nguồn decoupling hoàn toàn.",
          "sourceIds": [
            "src.official.nestjs"
          ],
          "outcomeIds": [
            "nestjs-arch.outcome.di"
          ]
        },
        {
          "id": "nest.modular-boundaries",
          "title": "Modules đóng gói tính năng và chỉ công khai những gì cần thiết",
          "explanation": "Mỗi module nhóm các controller và provider liên quan. Muốn service được module khác sử dụng, bạn bắt buộc phải thêm nó vào mảng `exports`, thiết lập ranh giới kiến trúc rõ ràng.",
          "sourceIds": [
            "src.official.nestjs"
          ],
          "outcomeIds": [
            "nestjs-arch.outcome.validation"
          ]
        }
      ],
      "sourceIds": [
        "src.official.nestjs"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.nestjs",
          "supports": "NestJS IoC Container quản lý việc khởi tạo và vòng đời của các service; Modules đóng gói tính năng và chỉ công khai những gì cần thiết",
          "coreIdeaIds": [
            "nest.ioc-container",
            "nest.modular-boundaries"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiến trúc NestJS: Modules, Controllers, Providers và Dependency Injection",
      "sourceIds": [
        "src.official.nestjs"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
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
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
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
          "description": "Chẩn đoán và khắc phục sự cố định tuyến tên miền bằng các công cụ nslookup, dig và hiểu rõ cơ chế DNS caching."
        },
        {
          "id": "net-proto.outcome.tls",
          "description": "Giải thích cách TLS 1.3 vừa mã hóa an toàn toàn bộ dữ liệu đường truyền vừa giảm độ trễ bắt tay xuống chỉ còn 1 vòng mạng (1-RTT)."
        }
      ],
      "coreIdeas": [
        {
          "id": "net.tcp-reliability",
          "title": "TCP biến một mạng IP chập chờn thành một dòng dữ liệu byte tin cậy, không mất mát và đúng thứ tự",
          "explanation": "Thông qua việc bắt tay 3 bước, đánh số thứ tự gói tin (Sequence Numbers) và gửi phản hồi xác nhận (ACK), TCP tự động gửi lại các gói tin bị mất và điều tiết tốc độ để không làm nghẽn đường truyền.",
          "sourceIds": [
            "src.official.ietf-tcp"
          ],
          "outcomeIds": [
            "net-proto.outcome.dns"
          ]
        },
        {
          "id": "net.tls13-speed-security",
          "title": "TLS 1.3 loại bỏ các thuật toán mã hóa lỗi thời và cắt giảm thời gian bắt tay xuống một nửa",
          "explanation": "Bằng cách kết hợp bước trao đổi khóa Diffie-Hellman ngay trong thông điệp ClientHello đầu tiên, TLS 1.3 chỉ mất duy nhất 1 vòng truyền nhận (1-RTT) để bắt đầu truyền dữ liệu mã hóa an toàn.",
          "sourceIds": [
            "src.official.ietf-tls"
          ],
          "outcomeIds": [
            "net-proto.outcome.tls"
          ]
        }
      ],
      "sourceIds": [
        "src.official.ietf-tcp",
        "src.official.ietf-tls"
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
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Các giao thức Mạng cốt lõi: DNS, TCP 3-Way Handshake và Bắt tay TLS 1.3",
      "sourceIds": [
        "src.official.ietf-tcp",
        "src.official.ietf-tls"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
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
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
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
      "reviewQuestionRationale": "Câu hỏi yêu cầu người học vận dụng cách lập luận và bằng chứng thay vì chỉ nhớ thuật ngữ rời rạc.",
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
      "accessedAt": "2026-10-11",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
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
          "explanation": "Client có thể gửi header giả nếu ingress không xóa/ghi lại giá trị hoặc app trust quá nhiều hop. Chỉ dùng forwarded address khi request đến từ proxy trong danh sách kiểm soát và cấu hình phù hợp topology; địa chỉ IP không thay thế authentication hay authorization.",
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
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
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
          "explanation": "Client và server thương lượng cấu hình, trao đổi thông tin cần thiết để tạo khóa phiên và xác thực server theo cơ chế TLS. HTTP qua HTTPS chỉ bắt đầu sau khi handshake thành công. Vì TLS có thể terminate ở reverse proxy, dữ liệu phía sau điểm terminate cần được bảo vệ theo ranh giới riêng.",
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
          "explanation": "Chứng chỉ chứa public key gắn với danh tính máy chủ theo chuỗi chứng thực mà client tin. Client cần kiểm tra chain, hostname và thời hạn; một kết nối mã hóa với certificate không được xác minh vẫn có thể tới nhầm peer. Thu thập lỗi cụ thể để sửa tên, chain hoặc thời hạn thay vì bỏ kiểm tra TLS.",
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
          "explanation": "TLS bảo vệ dữ liệu trên đoạn connection đã thiết lập và xác thực server theo trust model của client. Nó không tự chứng minh caller là user nào, caller được đọc resource gì, hay dữ liệu vẫn được bảo vệ sau khi TLS kết thúc ở proxy. API vẫn phải xác thực và authorization theo actor/resource.",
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
      "accessedAt": "2026-10-11",
      "sourceRevision": "Wave A source-backed core",
      "editorId": "nexedu.editor"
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
        }
      ],
      "coreIdeas": [
        {
          "id": "pytorch.autograd-graph",
          "title": "PyTorch xây dựng đồ thị tính toán động (Dynamic Computational Graph) trong thời gian chạy",
          "explanation": "Mỗi phép toán trên Tensor đều được ghi nhận lại. Khi gọi `loss.backward()`, PyTorch tự động áp dụng quy tắc đạo hàm chuỗi (Chain Rule) để tính gradient cho mọi trọng số cần cập nhật.",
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
          "explanation": "Thay vì nén toàn bộ chuỗi văn bản vào một vector kích thước cố định gây mất mát thông tin, Self-Attention tính toán ma trận tương quan giữa Query, Key và Value cho từng cặp từ, cách mạng hóa xử lý ngôn ngữ tự nhiên.",
          "sourceIds": [
            "src.official.pytorch"
          ],
          "outcomeIds": [
            "pytorch.outcome.transformers"
          ]
        }
      ],
      "sourceIds": [
        "src.official.pytorch"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.pytorch",
          "supports": "PyTorch xây dựng đồ thị tính toán động (Dynamic Computational Graph) trong thời gian chạy; Cơ chế Attention cho phép mô hình tập trung vào các phần liên quan nhất của ngữ cảnh",
          "coreIdeaIds": [
            "pytorch.autograd-graph",
            "pytorch.attention-mechanism"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Mạng nơ-ron sâu và Kiến trúc Hiện đại với PyTorch",
      "sourceIds": [
        "src.official.pytorch"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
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
          "description": "Xây dựng hệ thống điều hướng phân tầng với layout lồng nhau và loading states tự động."
        }
      ],
      "coreIdeas": [
        {
          "id": "next.rsc-boundary",
          "title": "Server Components chạy hoàn toàn trên server và không gửi mã JS về client",
          "explanation": "Chúng có thể truy vấn trực tiếp cơ sở dữ liệu, giữ kín API keys và render ra HTML tĩnh, giúp người dùng tải trang cực nhanh mà không phải chờ tải bundle khổng lồ.",
          "sourceIds": [
            "src.official.nextjs"
          ],
          "outcomeIds": [
            "nextjs-app.outcome.rsc"
          ]
        },
        {
          "id": "next.use-client",
          "title": "\"use client\" đánh dấu ranh giới bắt đầu của tương tác người dùng",
          "explanation": "Chỉ thêm chỉ thị \"use client\" khi component cần dùng React Hooks (useState, useEffect) hoặc lắng nghe sự kiện nhấp chuột. Càng đẩy ranh giới này xuống sâu ở các lá của cây component, ứng dụng càng nhẹ.",
          "sourceIds": [
            "src.official.nextjs"
          ],
          "outcomeIds": [
            "nextjs-app.outcome.routing"
          ]
        }
      ],
      "sourceIds": [
        "src.official.nextjs"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.nextjs",
          "supports": "Server Components chạy hoàn toàn trên server và không gửi mã JS về client; \"use client\" đánh dấu ranh giới bắt đầu của tương tác người dùng",
          "coreIdeaIds": [
            "next.rsc-boundary",
            "next.use-client"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiến trúc Next.js App Router: Server và Client Components",
      "sourceIds": [
        "src.official.nextjs"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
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
          "title": "Next.js mở rộng hàm fetch để kiểm soát bộ đệm chi tiết theo từng yêu cầu",
          "explanation": "Dữ liệu có thể được cache vĩnh viễn (`force-cache`), không cache (`no-store`) hoặc tự động revalidate sau số giây nhất định (`next: { revalidate: 60 }`).",
          "sourceIds": [
            "src.official.nextjs"
          ],
          "outcomeIds": [
            "nextjs-render.outcome.isr"
          ]
        },
        {
          "id": "next.suspense-streaming",
          "title": "Streaming chia nhỏ HTML và gửi về trình duyệt ngay khi sẵn sàng",
          "explanation": "Người dùng có thể nhìn thấy khung trang và dữ liệu nhanh ngay lập tức trong khi các widget tốn thời gian tính toán vẫn đang hiển thị skeleton loading.",
          "sourceIds": [
            "src.official.nextjs"
          ],
          "outcomeIds": [
            "nextjs-render.outcome.streaming"
          ]
        }
      ],
      "sourceIds": [
        "src.official.nextjs"
      ],
      "examples": [
        {
          "title": "Incremental Static Regeneration (ISR) với fetch cache",
          "explanation": "Trang tĩnh được phục vụ siêu nhanh từ Edge cache và tự động tái tạo nền khi hết hạn thời gian revalidate.",
          "code": "export default async function ProductPage({ params }: { params: { id: string } }) {\n  const res = await fetch(`https://api.example.com/products/${params.id}`, {\n    next: { revalidate: 3600 } // Revalidate tối đa 1 lần mỗi giờ\n  });\n  const product = await res.json();\n  return <div><h1>{product.name}</h1><p>{product.price}</p></div>;\n}",
          "language": "typescript",
          "expectedResult": "Người dùng nhận phản hồi HTML tức thì từ cache, tiến trình build ngầm tự kích hoạt khi có request sau 3600 giây."
        }
      ],
      "reviewQuestions": [
        {
          "id": "nextjs-rendering-strategies.q1",
          "prompt": "Trong Incremental Static Regeneration (ISR) của Next.js với `revalidate: 60`, khi một người dùng gửi request vào giây thứ 75, điều gì xảy ra?",
          "options": [
            "Request bị chặn (blocked) chờ server render xong HTML mới rồi mới gửi về cho người dùng",
            "Next.js trả về trang cũ đã cache ngay lập tức (stale content), đồng thời kích hoạt tác vụ tái tạo trang mới dưới nền cho các request tiếp theo",
            "Next.js trả về mã lỗi HTTP 429 Too Many Requests",
            "Toàn bộ trang web bị xóa cache và buộc người dùng tải lại từ đầu bằng Client-Side Rendering"
          ],
          "correctOption": 1,
          "answer": "Next.js trả về trang cũ đã cache ngay lập tức (stale content), đồng thời kích hoạt tác vụ tái tạo trang mới dưới nền cho các request tiếp theo.",
          "explanation": "Mô hình Stale-While-Revalidate của ISR đảm bảo độ trễ (latency) của request đầu tiên sau khi hết hạn vẫn là O(1) như trang tĩnh. Server gửi trang cũ ngay, sau đó thực thi render nền; nếu render thành công, bản cache mới sẽ thay thế bản cũ cho các người dùng tiếp theo.",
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
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Chiến lược Render trong Next.js: SSR, SSG, ISR và Streaming",
      "sourceIds": [
        "src.official.nextjs"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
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
          "description": "Nhận biết công việc CPU blocking và tác vụ không giới hạn"
        },
        {
          "id": "nodejs-backend-fundamentals.outcome.3",
          "description": "Validate input và ánh xạ lỗi sang ngữ nghĩa HTTP"
        },
        {
          "id": "nodejs-backend-fundamentals.outcome.4",
          "description": "Quản lý cấu hình và shutdown có thể dự đoán"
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
          "explanation": "HTTP service chuyển request bên ngoài thành hành động miền dữ liệu rồi tạo response. Kiểm tra cấu trúc, kích thước và giá trị được phép tại ranh giới; ánh xạ kết quả nghiệp vụ dự kiến sang status phù hợp mà không lộ stack nội bộ.",
          "sourceIds": [
            "src.node",
            "src.http"
          ],
          "outcomeIds": [
            "nodejs-backend-fundamentals.outcome.2"
          ]
        },
        {
          "id": "node.lifecycle",
          "title": "Vòng đời process và cấu hình",
          "explanation": "Service chạy như process với cấu hình theo môi trường, kiểm tra lúc khởi động và trách nhiệm lúc dừng. Validate cấu hình sớm; shutdown có kiểm soát sẽ ngừng nhận việc mới và đóng tài nguyên trong thời hạn giới hạn.",
          "sourceIds": [
            "src.learn.node-env"
          ],
          "outcomeIds": [
            "nodejs-backend-fundamentals.outcome.3"
          ]
        },
        {
          "id": "node.errors",
          "title": "Lỗi và quản lý tài nguyên",
          "explanation": "Lỗi cần giữ ngữ cảnh và tới được nơi có thể phản ứng. Promise rejection phải được quan sát; handler phân biệt lỗi dự kiến với defect bất ngờ. Stream và connection cần vòng đời tường minh, đồng thời phải chú ý backpressure.",
          "sourceIds": [
            "src.node"
          ],
          "outcomeIds": [
            "nodejs-backend-fundamentals.outcome.4"
          ]
        },
        {
          "id": "node.modules",
          "title": "Module và ranh giới service",
          "explanation": "Module tách trách nhiệm và làm dependency rõ ràng. Nên phân biệt parse transport, quyết định miền dữ liệu và thao tác lưu trữ để có thể kiểm thử hoặc thay đổi từng phần mà không dồn mọi logic vào handler.",
          "sourceIds": [
            "src.learn.node-modules"
          ],
          "outcomeIds": [
            "nodejs-backend-fundamentals.outcome.4"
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
      "reviewQuestionRationale": "Câu hỏi nhấn vào ranh giới bất đồng bộ, validation và vòng đời có ý nghĩa khi vận hành; không kiểm tra trivia runtime.",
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
      "accessedAt": "2026-10-09",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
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
          "description": "Truyền tải và nén tệp tin hàng gigabyte với bộ nhớ RAM duy trì ổn định dưới 50MB."
        },
        {
          "id": "nodejs-streams.outcome.backpressure",
          "description": "Xử lý đúng cơ chế backpressure để không làm sập tiến trình khi tốc độ đọc vượt quá tốc độ ghi."
        }
      ],
      "coreIdeas": [
        {
          "id": "node.streams-backpressure",
          "title": "Backpressure ngăn ngừa tràn bộ nhớ khi producer nhanh hơn consumer",
          "explanation": "Khi đệm ghi của Writable stream bị đầy, hàm `write()` trả về false. Readable stream phải tạm dừng phát dữ liệu cho đến khi sự kiện `drain` được kích hoạt.",
          "sourceIds": [
            "src.official.nodejs"
          ],
          "outcomeIds": [
            "nodejs-streams.outcome.pipeline"
          ]
        },
        {
          "id": "node.stream-pipeline",
          "title": "stream.pipeline tự động dọn dẹp và xử lý lỗi cho toàn bộ chuỗi stream",
          "explanation": "Khác với `pipe()` cũ có thể rò rỉ file descriptors khi có lỗi xảy ra ở giữa, `pipeline()` đảm bảo đóng tất cả các stream trong chuỗi khi có bất kỳ sự cố nào.",
          "sourceIds": [
            "src.official.nodejs"
          ],
          "outcomeIds": [
            "nodejs-streams.outcome.backpressure"
          ]
        }
      ],
      "sourceIds": [
        "src.official.nodejs"
      ],
      "examples": [
        {
          "title": "Nén và sao chép tệp tin lớn bằng `stream.promises.pipeline`",
          "explanation": "Sử dụng pipeline giúp xử lý tệp tin nhiều gigabytes với dung lượng RAM tiêu thụ cố định và tự động dọn file descriptor khi có lỗi mạng.",
          "code": "import { pipeline } from 'node:stream/promises';\nimport { createReadStream, createWriteStream } from 'node:fs';\nimport { createGzip } from 'node:zlib';\n\nawait pipeline(\n  createReadStream('large_dataset.csv'),\n  createGzip(),\n  createWriteStream('large_dataset.csv.gz')\n);",
          "language": "typescript",
          "expectedResult": "Tệp tin được nén trực tiếp vào tệp đích với mức tiêu thụ RAM ổn định dưới 30MB."
        }
      ],
      "reviewQuestions": [
        {
          "id": "nodejs-streams-buffers.q1",
          "prompt": "Hiện tượng Backpressure trong Node.js Streams xảy ra khi nào và tại sao cần được xử lý đúng cách?",
          "options": [
            "Xảy ra khi CPU bị quá tải 100%, cần ngắt kết nối mạng ngay lập tức",
            "Xảy ra khi tốc độ đọc của Readable Stream nhanh hơn tốc độ ghi của Writable Stream; nếu không tạm dừng đọc, dữ liệu đệm sẽ tích tụ không giới hạn trong RAM dẫn đến crash OOM",
            "Xảy ra khi Node.js Event Loop bị block bởi các hàm toán học đồng bộ",
            "Xảy ra khi tệp tin đích bị khóa quyền ghi file bởi hệ điều hành"
          ],
          "correctOption": 1,
          "answer": "Xảy ra khi tốc độ đọc của Readable Stream nhanh hơn tốc độ ghi của Writable Stream; nếu không tạm dừng đọc, dữ liệu đệm sẽ tích tụ không giới hạn trong RAM dẫn đến crash OOM.",
          "explanation": "Khi consumer không kịp ghi dữ liệu (ví dụ mạng chậm hoặc đĩa I/O bận), buffer nội bộ của stream sẽ tăng dần. Cơ chế backpressure báo hiệu bằng cách trả về `false` từ `write()`, yêu cầu producer dừng phát qua `pause()` và chỉ tiếp tục khi consumer phát tín hiệu `drain`.",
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
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Xử lý dữ liệu lớn trong Node.js: Streams và Buffers",
      "sourceIds": [
        "src.official.nodejs"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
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
          "description": "Theo dấu request qua nhiều component"
        },
        {
          "id": "observability-performance-fundamentals.outcome.4",
          "description": "Đo trước và sau thay đổi hiệu năng"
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
          "explanation": "Throughput đo tốc độ hoàn thành công việc; error rate mô tả lỗi; saturation báo mức tài nguyên hoặc hàng đợi đang gần giới hạn. Queue tăng có thể cho thấy producer nhanh hơn consumer, nhưng cần xem cùng latency và dependency.",
          "sourceIds": [
            "src.perf"
          ],
          "outcomeIds": [
            "observability-performance-fundamentals.outcome.3"
          ]
        },
        {
          "id": "obs.diagnosis",
          "title": "Correlation và điều tra nguyên nhân",
          "explanation": "Correlation giúp tìm sự kiện đồng thời nhưng không tự chứng minh quan hệ nhân quả. So sánh trước/sau, kiểm tra thay đổi triển khai, trace lỗi và dependency để hình thành giả thuyết rồi thử xác nhận.",
          "sourceIds": [
            "src.perf"
          ],
          "outcomeIds": [
            "observability-performance-fundamentals.outcome.4"
          ]
        },
        {
          "id": "obs.objectives",
          "title": "Mục tiêu service và cảnh báo",
          "explanation": "Service level indicator đo hành vi quan trọng với người dùng; objective đặt mục tiêu cho cửa sổ thời gian. Alert nên báo điều cần hành động và dẫn tới owner hoặc runbook. Ngưỡng cần dựa trên mục tiêu thay vì cảnh báo mọi biến động nhỏ.",
          "sourceIds": [
            "src.learn.obs-slo"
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
      "reviewQuestionRationale": "Câu hỏi kiểm tra chẩn đoán và kỷ luật bằng chứng thay vì học thuộc thuật ngữ sản phẩm observability.",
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
      "accessedAt": "2026-10-09",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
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
          "explanation": "Đặt khai báo strict types ở đầu file giúp loại bỏ các lỗi sai kiểu dữ liệu khó phát hiện khi truyền tham số hoặc trả về giá trị trong ứng dụng doanh nghiệp.",
          "sourceIds": [
            "src.official.php"
          ],
          "outcomeIds": [
            "php-modern.outcome.types"
          ]
        },
        {
          "id": "php.property-promotion",
          "title": "Constructor property promotion định nghĩa và gán thuộc tính ngay tại chữ ký hàm",
          "explanation": "Giảm bớt hàng chục dòng boilerplate lặp lại khi khởi tạo service dependencies hoặc Value Objects.",
          "sourceIds": [
            "src.official.php"
          ],
          "outcomeIds": [
            "php-modern.outcome.syntax"
          ]
        }
      ],
      "sourceIds": [
        "src.official.php"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.php",
          "supports": "declare(strict_types=1) buộc PHP không tự động ép kiểu ngầm; Constructor property promotion định nghĩa và gán thuộc tính ngay tại chữ ký hàm",
          "coreIdeaIds": [
            "php.strict-typing",
            "php.property-promotion"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Cú pháp PHP 8+ hiện đại: Typing, Attributes và OOP",
      "sourceIds": [
        "src.official.php"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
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
          "explanation": "Đóng gói các thao tác và phần tử của từng trang thành các class đại diện, khi giao diện thay đổi chỉ cần cập nhật một nơi duy nhất.",
          "sourceIds": [
            "src.official.playwright"
          ],
          "outcomeIds": [
            "playwright-pom-network-mocking.out.1"
          ]
        },
        {
          "id": "playwright-pom-network-mocking.idea.mocking",
          "title": "Đánh chặn và giả lập mạng",
          "explanation": "Playwright cho phép can thiệp trực tiếp vào luồng HTTP của trình duyệt, giúp kiểm thử frontend độc lập mà không cần môi trường backend thật.",
          "sourceIds": [
            "src.official.playwright"
          ],
          "outcomeIds": [
            "playwright-pom-network-mocking.out.2"
          ]
        }
      ],
      "sourceIds": [
        "src.official.playwright"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.playwright",
          "supports": "Mẫu thiết kế Page Object Model; Đánh chặn và giả lập mạng",
          "coreIdeaIds": [
            "playwright-pom-network-mocking.idea.pom",
            "playwright-pom-network-mocking.idea.mocking"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Playwright: Page Object Model & Network Mocking",
      "sourceIds": [
        "src.official.playwright"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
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
          "description": "Đánh chỉ mục GIN trên cột JSONB để tăng tốc độ tìm kiếm khóa-giá trị tương đương cơ sở dữ liệu NoSQL."
        }
      ],
      "coreIdeas": [
        {
          "id": "pg.jsonb-binary",
          "title": "JSONB phân tích cú pháp một lần và lưu trữ dưới dạng cây nhị phân đã sắp xếp",
          "explanation": "Khác với kiểu JSON thuần túy chỉ lưu chuỗi văn bản nguyên bản, JSONB loại bỏ khoảng trắng thừa, hỗ trợ truy cập phần tử tức thì và cho phép tạo chỉ mục GIN trên toàn bộ cấu trúc khóa-giá trị.",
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
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiểu dữ liệu nâng cao trong PostgreSQL: JSONB, Arrays và Full-Text Search",
      "sourceIds": [
        "src.official.postgresql"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  },
  {
    "id": "programming-foundations",
    "title": "Nguyên lý lập trình",
    "summary": "Lập luận về giá trị, luồng điều khiển, hàm và ranh giới xử lý trước khi chọn ngôn ngữ hay framework.",
    "content": {
      "scope": "Nền tảng thực hành để đọc và viết chương trình nhỏ: biểu diễn thông tin, biến đổi thông tin qua các bước rõ ràng và tạo điều kiện kiểm thử hành vi.",
      "inScope": [
        "Lập luận về giá trị, luồng điều khiển, hàm và ranh giới xử lý trước khi chọn ngôn ngữ hay framework.",
        "Nền tảng thực hành để đọc và viết chương trình nhỏ: biểu diễn thông tin, biến đổi thông tin qua các bước rõ ràng và tạo điều kiện kiểm thử hành vi.",
        "Thu hẹp lỗi bằng cách tái hiện, quan sát trạng thái ở ranh giới liên quan và kiểm tra từng giả thuyết bằng bằng chứng."
      ],
      "outOfScope": [
        "Ôn thi chứng chỉ riêng của nhà cung cấp và tra cứu API toàn diện."
      ],
      "outcomes": [
        {
          "id": "programming-foundations.outcome.debugging",
          "description": "Thu hẹp lỗi bằng cách tái hiện, quan sát trạng thái ở ranh giới liên quan và kiểm tra từng giả thuyết bằng bằng chứng."
        }
      ],
      "coreIdeas": [
        {
          "id": "programming-foundations.debugging-evidence",
          "title": "Chẩn đoán theo bằng chứng có thể tái hiện",
          "explanation": "Ghi lại điều kiện đầu vào, phiên bản và hành vi quan sát được trước khi sửa. Tách báo cáo thành triệu chứng, phạm vi ảnh hưởng và lần thay đổi gần nhất; kiểm tra một giả thuyết tại mỗi ranh giới thay vì thêm nhiều thay đổi cùng lúc. Sau khi tìm được nguyên nhân, giữ một kiểm tra hồi quy cho hành vi đã hỏng. Log hoặc trace mô tả điều đã xảy ra nhưng tự nó chưa chứng minh nguyên nhân.",
          "sourceIds": [
            "network.sre.troubleshooting"
          ],
          "outcomeIds": [
            "programming-foundations.outcome.debugging"
          ]
        }
      ],
      "sourceIds": [
        "network.sre.troubleshooting"
      ],
      "granularityRationale": "Đây là năng lực có thể tái sử dụng, gồm các quyết định và dạng lỗi liên quan; lệnh, API và ví dụ riêng lẻ được giữ làm nội dung giảng dạy.",
      "reviewQuestionRationale": "Câu hỏi yêu cầu người học vận dụng cách lập luận và bằng chứng thay vì chỉ nhớ thuật ngữ rời rạc.",
      "learningReferences": [
        {
          "sourceId": "network.sre.troubleshooting",
          "supports": "Chẩn đoán theo bằng chứng có thể tái hiện",
          "coreIdeaIds": [
            "programming-foundations.debugging-evidence"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nguyên lý lập trình",
      "sourceIds": [
        "network.sre.troubleshooting"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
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
          "description": "Viết generator pipeline xử lý stream dữ liệu tuần tự với mức tiêu thụ bộ nhớ cố định O(1)."
        },
        {
          "id": "python-advanced.outcome.decorators",
          "description": "Đóng gói logic đo đạc, kiểm tra quyền hoặc caching bằng decorator bảo toàn docstring và signature."
        }
      ],
      "coreIdeas": [
        {
          "id": "py.generators",
          "title": "Generator sinh dữ liệu lười (lazy evaluation) thay vì giữ danh sách trong RAM",
          "explanation": "Hàm chứa `yield` tạm dừng thực thi và trả về giá trị cho người gọi, giữ nguyên trạng thái local scope. Khi xử lý file log lớn hoặc dataset hàng triệu dòng, generator tránh cấp phát mảng khổng lồ trong bộ nhớ.",
          "sourceIds": [
            "src.official.python"
          ],
          "outcomeIds": [
            "python-advanced.outcome.generators"
          ]
        },
        {
          "id": "py.decorators",
          "title": "Decorator mở rộng hành vi hàm mà không làm biến dạng mã nguồn gốc",
          "explanation": "Decorator nhận vào một hàm hoặc phương thức và trả về callable mới đã được bổ sung hành vi bổ trợ (logging, timing, auth check). Dùng `functools.wraps` để bảo tồn tên hàm, docstring và signature.",
          "sourceIds": [
            "src.official.python"
          ],
          "outcomeIds": [
            "python-advanced.outcome.decorators"
          ]
        },
        {
          "id": "py.context-managers",
          "title": "Context manager đảm bảo giải phóng tài nguyên tin cậy",
          "explanation": "Cú pháp `with` kích hoạt `__enter__` khi bắt đầu và đảm bảo gọi `__exit__` kể cả khi có ngoại lệ phát sinh. Điều này loại bỏ rủi ro rò rỉ socket mạng, file descriptor hay database connection.",
          "sourceIds": [
            "src.official.python"
          ],
          "outcomeIds": [
            "python-advanced.outcome.decorators"
          ]
        }
      ],
      "sourceIds": [
        "src.official.python"
      ],
      "examples": [
        {
          "title": "Generator Pipeline đọc và lọc dòng log 100GB với RAM cố định",
          "explanation": "Sử dụng generator expression và yield để tạo đường ống xử lý tuần tự từng dòng thay vì nạp toàn bộ tệp vào bộ nhớ.",
          "code": "def filter_error_logs(file_path):\n    with open(file_path, 'r', encoding='utf-8') as f:\n        for line in f:\n            if 'ERROR' in line:\n                yield line.strip()\n\n# Pipeline tiêu thụ từng dòng, tiêu thụ O(1) RAM\nfor err in filter_error_logs('large_system.log'):\n    notify_alert(err)",
          "language": "python",
          "expectedResult": "Hệ thống chạy mượt mà trên tệp tin dung lượng lớn mà không bị Out-Of-Memory (OOM)."
        }
      ],
      "reviewQuestions": [
        {
          "id": "python-advanced-paradigms.q1",
          "prompt": "Khi xử lý một tệp log dung lượng 50GB trên máy tính có 8GB RAM, đoạn mã nào dưới đây an toàn và không gây lỗi Out-Of-Memory (OOM)?",
          "options": [
            "lines = [line.strip() for line in open(\"app.log\") if \"ERROR\" in line]",
            "lines = (line.strip() for line in open(\"app.log\") if \"ERROR\" in line) và lặp qua từng phần tử bằng for",
            "content = open(\"app.log\").read().splitlines() rồi lọc bằng hàm filter()",
            "lines = list(filter(lambda l: \"ERROR\" in l, open(\"app.log\").readlines()))"
          ],
          "correctOption": 1,
          "answer": "lines = (line.strip() for line in open(\"app.log\") if \"ERROR\" in line) và lặp qua từng phần tử bằng for",
          "explanation": "Dùng generator expression `(...)` tạo ra iterator sinh giá trị lười (lazy evaluation), mỗi thời điểm chỉ giữ đúng một dòng trong RAM (O(1) memory), trong khi list comprehension `[...]` hay `read()` sẽ cố gắng nạp toàn bộ 50GB dữ liệu vào RAM gây crash lập tức.",
          "coreIdeaIds": [
            "py.generators"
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
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Python nâng cao: Generators, Decorators và Context Managers",
      "sourceIds": [
        "src.official.python"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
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
        }
      ],
      "coreIdeas": [
        {
          "id": "py.names",
          "title": "Tên biến tham chiếu tới object",
          "explanation": "Biến Python là tên được gắn với object; phép gán gắn thêm tên chứ không tự sao chép object. Nếu object mutable, mọi alias đều có thể thay đổi cùng trạng thái. Cơ chế này giải thích nhiều bất ngờ liên quan tới list, giá trị mặc định và trạng thái dùng chung.",
          "sourceIds": [
            "src.python",
            "src.python-controlflow"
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
            "src.python"
          ],
          "outcomeIds": [
            "python-fundamentals.outcome.2"
          ]
        },
        {
          "id": "py.iteration",
          "title": "Iteration và comprehension",
          "explanation": "Iteration lấy lần lượt các giá trị từ một đối tượng nên dùng được với sequence lẫn iterator lười. Comprehension gọn cho một phép biến đổi hoặc lọc đơn giản. Vòng lặp thông thường dễ đọc hơn khi có nhiều bước hoặc side effect.",
          "sourceIds": [
            "src.python",
            "src.python-controlflow"
          ],
          "outcomeIds": [
            "python-fundamentals.outcome.3"
          ]
        },
        {
          "id": "py.functions",
          "title": "Hàm và hợp đồng đối số",
          "explanation": "Hàm tạo ranh giới có thể dùng lại với tham số và giá trị trả về. Giá trị mặc định được tính một lần khi định nghĩa hàm, nên default mutable có thể làm các lần gọi dùng chung trạng thái. Type hint hỗ trợ người đọc và công cụ, nhưng tự nó không kiểm tra giá trị lúc chạy.",
          "sourceIds": [
            "src.python-controlflow",
            "src.python-typing"
          ],
          "outcomeIds": [
            "python-fundamentals.outcome.4"
          ]
        },
        {
          "id": "py.errors",
          "title": "Exception và module",
          "explanation": "Exception báo luồng điều khiển lỗi và nên được bắt tại nơi có thể khôi phục hoặc bổ sung ngữ cảnh. Module giúp đặt tên và dùng lại mã, nhưng câu lệnh ở cấp module có thể chạy ngay khi import. Vì vậy, hạn chế side effect lúc import.",
          "sourceIds": [
            "src.python-errors",
            "src.python-modules"
          ],
          "outcomeIds": [
            "python-fundamentals.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "src.python",
        "src.python-controlflow",
        "src.python-typing",
        "src.python-errors",
        "src.python-modules"
      ],
      "granularityRationale": "Đây là nền tảng ngôn ngữ Python dùng chung cho nhiều lĩnh vực. Collection và vòng lặp thuộc cùng cách suy luận về chương trình; thư viện dữ liệu và framework có phạm vi riêng, thay đổi độc lập.",
      "reviewQuestionRationale": "Bộ câu hỏi bao quát identity của object, lựa chọn collection, độ dễ đọc, hợp đồng hàm và ranh giới lỗi bằng các tình huống áp dụng cho các ý cốt lõi.",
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
        "src.python-modules"
      ],
      "accessedAt": "2026-10-09",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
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
          "description": "Cách ly hoàn toàn các phụ thuộc giữa các dự án Python trên cùng một máy chủ development."
        },
        {
          "id": "python-pkg.outcome.lock",
          "description": "Sử dụng lock file để tái lập môi trường runtime đồng nhất giữa dev, staging và production."
        }
      ],
      "coreIdeas": [
        {
          "id": "py.venv-isolation",
          "title": "Virtual environment ngăn ngừa xung đột phiên bản thư viện dùng chung",
          "explanation": "Mỗi dự án cần sở hữu thư mục venv riêng chứa executable Python và site-packages cô lập. Tránh cài đặt thư viện vào global system Python để không làm hỏng công cụ hệ điều hành.",
          "sourceIds": [
            "src.official.python"
          ],
          "outcomeIds": [
            "python-pkg.outcome.venv"
          ]
        },
        {
          "id": "py.dependency-locking",
          "title": "Khai báo phụ thuộc cần phân biệt range chấp nhận và lock file chính xác",
          "explanation": "Trong pyproject.toml, phiên bản có thể khai báo dạng tương thích; nhưng khi triển khai cần lock file cố định mã băm (hash) và số phiên bản chính xác để ngăn supply-chain drift.",
          "sourceIds": [
            "src.official.python"
          ],
          "outcomeIds": [
            "python-pkg.outcome.lock"
          ]
        }
      ],
      "sourceIds": [
        "src.official.python"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.python",
          "supports": "Virtual environment ngăn ngừa xung đột phiên bản thư viện dùng chung; Khai báo phụ thuộc cần phân biệt range chấp nhận và lock file chính xác",
          "coreIdeaIds": [
            "py.venv-isolation",
            "py.dependency-locking"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Đóng gói Python, Virtual Environments và Quản lý phụ thuộc",
      "sourceIds": [
        "src.official.python"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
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
      "reviewQuestionRationale": "Câu hỏi yêu cầu người học vận dụng cách lập luận và bằng chứng thay vì chỉ nhớ thuật ngữ rời rạc.",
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
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiểm thử theo rủi ro và thăm dò",
      "sourceIds": [
        "src.testing-syllabus-v4-0-1"
      ],
      "accessedAt": "2026-10-10",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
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
          "description": "Thiết kế hệ thống hỏi đáp tài liệu nội bộ loại bỏ hiện tượng ảo giác (hallucination) bằng kỹ thuật RAG."
        },
        {
          "id": "rag.outcome.chunking",
          "description": "Chọn chiến lược phân đoạn văn bản (Recursive Character Chunking) giữ trọn vẹn ngữ nghĩa của đoạn văn."
        }
      ],
      "coreIdeas": [
        {
          "id": "rag.grounded-context",
          "title": "RAG biến mô hình AI từ một \"người nhớ vẹt\" thành một \"người đọc sách mở\"",
          "explanation": "Thay vì dựa vào trí nhớ bị đóng băng của LLM tại thời điểm huấn luyện, RAG tìm kiếm thông tin mới nhất và chính xác nhất từ cơ sở dữ liệu nội bộ rồi đưa vào ngữ cảnh yêu cầu LLM tổng hợp, ngăn chặn ảo giác.",
          "sourceIds": [
            "src.official.owasp-top10"
          ],
          "outcomeIds": [
            "rag.outcome.pipeline"
          ]
        },
        {
          "id": "rag.embedding-semantics",
          "title": "Vector Embeddings đặt các đoạn văn có ý nghĩa tương tự nhau vào gần nhau trong không gian đa chiều",
          "explanation": "Tìm kiếm ngữ nghĩa (Semantic Search) hiểu được ý định người dùng kể cả khi họ không dùng chính xác từ khóa trong tài liệu, khắc phục hoàn toàn điểm yếu của tìm kiếm từ khóa truyền thống.",
          "sourceIds": [
            "src.official.owasp-top10"
          ],
          "outcomeIds": [
            "rag.outcome.chunking"
          ]
        }
      ],
      "sourceIds": [
        "src.official.owasp-top10"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.owasp-top10",
          "supports": "RAG biến mô hình AI từ một \"người nhớ vẹt\" thành một \"người đọc sách mở\"; Vector Embeddings đặt các đoạn văn có ý nghĩa tương tự nhau vào gần nhau trong không gian đa chiều",
          "coreIdeaIds": [
            "rag.grounded-context",
            "rag.embedding-semantics"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Kiến trúc RAG (Retrieval-Augmented Generation) và Cơ sở dữ liệu Vector",
      "sourceIds": [
        "src.official.owasp-top10"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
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
          "description": "Khắc phục điểm mù của vector embeddings khi tìm kiếm các thuật ngữ chuyên ngành, mã số hoặc tên riêng."
        },
        {
          "id": "rag-hybrid-search-reranking.out.2",
          "description": "Tối ưu chất lượng ngữ cảnh cung cấp cho LLM, giảm thiểu ảo giác (hallucination) trong các ứng dụng AI."
        }
      ],
      "coreIdeas": [
        {
          "id": "rag-hybrid-search-reranking.idea.hybrid",
          "title": "Tìm kiếm lai Hybrid Search",
          "explanation": "Dense retrieval nắm bắt ngữ nghĩa tổng quát trong khi Sparse retrieval (BM25) bắt trúng các từ khóa đặc biệt, tạo nên bộ tìm kiếm toàn diện.",
          "sourceIds": [
            "src.official.langchain"
          ],
          "outcomeIds": [
            "rag-hybrid-search-reranking.out.1"
          ]
        },
        {
          "id": "rag-hybrid-search-reranking.idea.reranking",
          "title": "Tái xếp hạng với Cross-Encoder",
          "explanation": "Cross-encoder so sánh đồng thời câu hỏi và đoạn văn để chấm điểm tương đồng chính xác hơn nhiều so với khoảng cách cosine của bi-encoder.",
          "sourceIds": [
            "src.official.langchain"
          ],
          "outcomeIds": [
            "rag-hybrid-search-reranking.out.2"
          ]
        }
      ],
      "sourceIds": [
        "src.official.langchain"
      ],
      "examples": [
        {
          "title": "Kết hợp Vector Search và BM25 bằng Reciprocal Rank Fusion (RRF)",
          "explanation": "Tính điểm tổng hợp từ thứ hạng của hai chiến lược tìm kiếm để chọn ra top tài liệu toàn diện nhất.",
          "code": "def rrf_score(rank_dense, rank_sparse, k=60):\n    return (1.0 / (k + rank_dense)) + (1.0 / (k + rank_sparse))",
          "language": "python",
          "expectedResult": "Điểm số RRF cân bằng giữa kết quả tìm kiếm theo ngữ nghĩa và kết quả tìm kiếm theo từ khóa chính xác."
        }
      ],
      "reviewQuestions": [
        {
          "id": "rag-hybrid-search-reranking.q1",
          "prompt": "Trong hệ thống RAG, tại sao việc chỉ sử dụng Dense Vector Search (cosine similarity trên embeddings) thường thất bại khi người dùng truy vấn mã lỗi cụ thể (ví dụ: \"ERROR_CODE_40492\")?",
          "options": [
            "Vì cơ sở dữ liệu Vector Database không thể lưu trữ các chuỗi ký tự chứa dấu gạch dưới",
            "Vì mô hình embedding nén ngữ nghĩa vào không gian đa chiều, các token hiếm hoặc mã số riêng biệt có thể bị phân bố gần với các từ vựng chung, làm giảm độ chính xác từ khóa",
            "Vì vector search chỉ hoạt động với các đoạn văn bản có độ dài trên 1000 từ",
            "Vì cosine similarity luôn trả về giá trị âm khi so sánh các chuỗi ký tự ngắn"
          ],
          "correctOption": 1,
          "answer": "Vì mô hình embedding nén ngữ nghĩa vào không gian đa chiều, các token hiếm hoặc mã số riêng biệt có thể bị phân bố gần với các từ vựng chung, làm giảm độ chính xác từ khóa.",
          "explanation": "Dense embeddings biểu diễn ngữ nghĩa trừu tượng tốt nhưng có \"điểm mù\" lớn với các định danh chính xác, số hiệu kỹ thuật hoặc thuật ngữ hiếm. Kết hợp BM25 (sparse keyword search) trong Hybrid Search giải quyết triệt để vấn đề này.",
          "coreIdeaIds": [
            "rag-hybrid-search-reranking.idea.hybrid"
          ]
        }
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.langchain",
          "supports": "Tìm kiếm lai Hybrid Search; Tái xếp hạng với Cross-Encoder",
          "coreIdeaIds": [
            "rag-hybrid-search-reranking.idea.hybrid",
            "rag-hybrid-search-reranking.idea.reranking"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "RAG Nâng cao: Hybrid Search & Re-ranking",
      "sourceIds": [
        "src.official.langchain"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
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
            "src.react"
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
            "src.react"
          ],
          "outcomeIds": [
            "react-fundamentals.outcome.2"
          ]
        },
        {
          "id": "react.identity",
          "title": "Identity trong danh sách và state component",
          "explanation": "Key giúp React gắn phần tử được render với identity qua các lần thêm, xóa và sắp xếp lại. Dùng chỉ số mảng sẽ không an toàn khi vị trí đổi, vì state có thể gắn sang nhầm phần tử logic.",
          "sourceIds": [
            "src.react"
          ],
          "outcomeIds": [
            "react-fundamentals.outcome.3"
          ]
        },
        {
          "id": "react.effects",
          "title": "Event và effect",
          "explanation": "Handler phản hồi một hành động cụ thể của người dùng; effect đồng bộ component đã render với hệ thống ngoài như subscription hoặc API trình duyệt. Effect cần dependency rõ và cleanup khi quá trình đồng bộ có vòng đời.",
          "sourceIds": [
            "src.react"
          ],
          "outcomeIds": [
            "react-fundamentals.outcome.4"
          ]
        },
        {
          "id": "react.forms",
          "title": "State điều khiển tương tác",
          "explanation": "Component tương tác cần một nguồn chuẩn cho giá trị hiện tại và các chuyển đổi. Field được điều khiển lấy giá trị hiển thị từ state rồi báo thay đổi qua event; nhờ đó validation và UI phụ thuộc trở nên rõ ràng.",
          "sourceIds": [
            "src.react"
          ],
          "outcomeIds": [
            "react-fundamentals.outcome.4"
          ]
        }
      ],
      "sourceIds": [
        "src.react"
      ],
      "granularityRationale": "Component, state, identity và đồng bộ tạo thành một gói React nhập môn nhất quán. Routing và thư viện dữ liệu là lựa chọn độc lập; Hook được giải thích trong từng khái niệm thay vì tách thành node.",
      "reviewQuestionRationale": "Bộ câu hỏi bao quát hợp đồng component, tính đúng đắn của state, identity trong danh sách và ranh giới side effect; các ý này dùng lại được hơn việc học thuộc API.",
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
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "Nền tảng React",
      "sourceIds": [
        "src.react"
      ],
      "accessedAt": "2026-10-09",
      "sourceRevision": "NexEdu authored corpus",
      "editorId": "nexedu.editor"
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
          "description": "Duy trì trạng thái làm việc ngoại tuyến (offline-first) với bộ nhớ cục bộ hiệu năng cao."
        }
      ],
      "coreIdeas": [
        {
          "id": "react-native-navigation-storage.idea.navigation",
          "title": "Kiến trúc điều hướng ứng dụng di động",
          "explanation": "React Navigation ánh xạ trực tiếp các chuyển động màn hình với các thành phần gốc của hệ điều hành, đem lại cảm giác mượt mà 60fps.",
          "sourceIds": [
            "src.official.react-native"
          ],
          "outcomeIds": [
            "react-native-navigation-storage.out.1"
          ]
        },
        {
          "id": "react-native-navigation-storage.idea.storage",
          "title": "Lưu trữ cục bộ tốc độ cao MMKV",
          "explanation": "MMKV truy cập trực tiếp bộ nhớ thông qua cơ chế mmap, nhanh hơn gấp nhiều lần so với AsyncStorage dựa trên serialize JSON truyền thống.",
          "sourceIds": [
            "src.official.react-native"
          ],
          "outcomeIds": [
            "react-native-navigation-storage.out.2"
          ]
        }
      ],
      "sourceIds": [
        "src.official.react-native"
      ],
      "learningReferences": [
        {
          "sourceId": "src.official.react-native",
          "supports": "Kiến trúc điều hướng ứng dụng di động; Lưu trữ cục bộ tốc độ cao MMKV",
          "coreIdeaIds": [
            "react-native-navigation-storage.idea.navigation",
            "react-native-navigation-storage.idea.storage"
          ]
        }
      ]
    },
    "provenance": {
      "derivation": "NEXEDU_AUTHORED",
      "topic": "React Native: Điều hướng Màn hình & Lưu trữ Cục bộ",
      "sourceIds": [
        "src.official.react-native"
      ],
      "accessedAt": "2026-10-11",
      "sourceRevision": "Data Agent corpus 2026-10-11",
      "editorId": "nexedu.catalog-agent"
    }
  }
];
