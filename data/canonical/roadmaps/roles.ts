import type { Roadmap } from '../../../packages/types/src/roadmap.js';
import { EXPANDED_ROLE_ROADMAPS } from './roles-expanded.js';

const BASE_ROLE_ROADMAPS: Roadmap[] = [
  {
    "id": "roadmap.ai-ml-engineer",
    "slug": "ai-ml-engineer",
    "title": "Kỹ sư AI/ML",
    "description": "Lộ trình cho kỹ sư Trí tuệ Nhân tạo và Học máy: toán thống kê thực nghiệm, học máy truyền thống, mạng nơ-ron sâu với PyTorch, ứng dụng LLM/RAG hiện đại và quy trình vận hành MLOps.",
    "kind": "ROLE_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Kỹ sư AI/ML"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Đọc scope và prerequisite trước khi chọn nhánh."
      ],
      "outcomes": [
        {
          "id": "scope.ai-ml-engineer",
          "description": "Lộ trình cho kỹ sư Trí tuệ Nhân tạo và Học máy: toán thống kê thực nghiệm, học máy truyền thống, mạng nơ-ron sâu với PyTorch, ứng dụng LLM/RAG hiện đại và quy trình vận hành MLOps."
        }
      ]
    },
    "groups": [
      {
        "id": "math-eda",
        "title": "Toán học và Khám phá Dữ liệu",
        "order": 0
      },
      {
        "id": "machine-learning",
        "title": "Học máy Cổ điển và Đánh giá",
        "order": 1
      },
      {
        "id": "deep-learning",
        "title": "Học sâu và Thị giác/Ngôn ngữ",
        "order": 2
      },
      {
        "id": "llm-rag",
        "title": "Mô hình Ngôn ngữ lớn và RAG",
        "order": 3
      },
      {
        "id": "mlops-lifecycle",
        "title": "Vận hành và Triển khai Mô hình",
        "order": 4
      }
    ],
    "placements": [
      {
        "id": "ai.p.py",
        "itemId": "python-fundamentals",
        "groupId": "math-eda",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Ngôn ngữ chuẩn mực cho trí tuệ nhân tạo và khoa học dữ liệu."
      },
      {
        "id": "ai.p.stat",
        "itemId": "statistics-experimental-reasoning",
        "groupId": "math-eda",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Tư duy thống kê, phân phối xác suất và kiểm định giả thuyết."
      },
      {
        "id": "ai.p.ml-core",
        "itemId": "machine-learning-fundamentals",
        "groupId": "machine-learning",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Các thuật toán học có giám sát và không giám sát."
      },
      {
        "id": "ai.p.features",
        "itemId": "ml-feature-engineering",
        "groupId": "machine-learning",
        "order": 11,
        "importance": "REQUIRED",
        "context": "Kỹ thuật đặc trưng và đánh giá mô hình với Scikit-Learn."
      },
      {
        "id": "ai.p.dl-core",
        "itemId": "deep-learning-fundamentals",
        "groupId": "deep-learning",
        "order": 20,
        "importance": "REQUIRED",
        "context": "Mạng nơ-ron nhân tạo, lan truyền ngược và hàm mất mát."
      },
      {
        "id": "ai.p.pytorch",
        "itemId": "neural-network-architectures",
        "groupId": "deep-learning",
        "order": 21,
        "importance": "REQUIRED",
        "context": "Xây dựng kiến trúc Transformer và huấn luyện với PyTorch."
      },
      {
        "id": "ai.p.llm",
        "itemId": "llm-applications",
        "groupId": "llm-rag",
        "order": 30,
        "importance": "REQUIRED",
        "context": "Ứng dụng mô hình ngôn ngữ lớn và kỹ nghệ câu lệnh."
      },
      {
        "id": "ai.p.rag",
        "itemId": "rag-architecture-embeddings",
        "groupId": "llm-rag",
        "order": 31,
        "importance": "REQUIRED",
        "context": "Kiến trúc RAG có căn cứ với Vector Embeddings."
      },
      {
        "id": "ai.p.mlops",
        "itemId": "mlops-lifecycle",
        "groupId": "mlops-lifecycle",
        "order": 40,
        "importance": "REQUIRED",
        "context": "Quản lý phiên bản mô hình, MLflow và theo dõi Data Drift."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "ai.r.1",
        "fromPlacementId": "ai.p.py",
        "toPlacementId": "ai.p.ml-core",
        "type": "PREREQUISITE",
        "reason": "Cần Python để lập trình các mô hình học máy."
      },
      {
        "id": "ai.r.2",
        "fromPlacementId": "ai.p.ml-core",
        "toPlacementId": "ai.p.dl-core",
        "type": "PREREQUISITE",
        "reason": "Hiểu nguyên lý học máy trước khi tiếp cận học sâu."
      },
      {
        "id": "ai.r.3",
        "fromPlacementId": "ai.p.dl-core",
        "toPlacementId": "ai.p.pytorch",
        "type": "PREREQUISITE",
        "reason": "Nắm lý thuyết mạng nơ-ron trước khi lập trình PyTorch."
      },
      {
        "id": "ai.r.4",
        "fromPlacementId": "ai.p.llm",
        "toPlacementId": "ai.p.rag",
        "type": "PREREQUISITE",
        "reason": "Hiểu LLM trước khi kết hợp với kiến trúc RAG."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.python",
        "reason": "Nâng cao kỹ năng lập trình Python chuyên nghiệp."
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
        },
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
          "id": "mlops-lifecycle",
          "topic": "Vòng đời MLOps: Theo dõi Thử nghiệm, Quản lý Phiên bản Mô hình và Triển khai",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "mlops.outcome.registry",
              "description": "Kiểm soát chặt chẽ phiên bản mô hình được đưa lên production có khả năng rollback ngay lập tức khi phát sinh lỗi.",
              "scopeOutcomeIds": [
                "scope.ai-ml-engineer"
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
                "scope.ai-ml-engineer"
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
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.backend",
    "slug": "backend",
    "kind": "ROLE_BASED",
    "title": "Lập trình viên Backend — Java, Spring Boot, PostgreSQL",
    "description": "Lộ trình xây dựng API backend với stack Java, Spring Boot và PostgreSQL. Phạm vi kiến thức chung kết hợp với nhánh triển khai này; lộ trình không chứng minh mastery hoặc job readiness.",
    "status": "SUPPORTED",
    "scope": {
      "audience": "Người tự học muốn xây dựng API backend với Java, Spring Boot và PostgreSQL",
      "inScope": [
        "Backend API với Java, Spring Boot và PostgreSQL"
      ],
      "outOfScope": [
        "Không bao gồm các stack Node.js/Python; không chứng minh mastery hoặc job readiness"
      ],
      "entryAssumptions": [],
      "outcomes": [
        {
          "id": "scope.programming-debugging",
          "description": "programming debugging"
        },
        {
          "id": "scope.git-linux-network",
          "description": "git linux network"
        },
        {
          "id": "scope.java-runtime",
          "description": "java runtime"
        },
        {
          "id": "scope.relational-data",
          "description": "relational data"
        },
        {
          "id": "scope.api-contracts",
          "description": "api contracts"
        },
        {
          "id": "scope.identity-security",
          "description": "identity security"
        },
        {
          "id": "scope.cache-invalidation",
          "description": "cache invalidation"
        },
        {
          "id": "scope.background-work",
          "description": "background work"
        },
        {
          "id": "scope.tests",
          "description": "tests"
        },
        {
          "id": "scope.delivery",
          "description": "delivery"
        },
        {
          "id": "scope.operations",
          "description": "operations"
        },
        {
          "id": "scope.distributed-failure",
          "description": "distributed failure"
        }
      ]
    },
    "groups": [
      {
        "id": "foundation",
        "title": "Nền tảng Lập trình, Git & Mạng máy tính",
        "order": 0
      },
      {
        "id": "api-security",
        "title": "Giao thức HTTP, Thiết kế API & Bảo mật",
        "order": 1
      },
      {
        "id": "storage-caching",
        "title": "Bộ nhớ đệm Redis & Xử lý Tác vụ nền",
        "order": 2
      },
      {
        "id": "java-runtime",
        "title": "Java Core, Concurrency & Chẩn đoán JVM",
        "order": 3
      },
      {
        "id": "postgresql-sql",
        "title": "Cơ sở dữ liệu SQL & PostgreSQL",
        "order": 4
      },
      {
        "id": "spring-boot-backend",
        "title": "Phát triển Backend với Spring Boot",
        "order": 5
      },
      {
        "id": "testing-scale",
        "title": "Kiểm thử, CI/CD & Kiến trúc Phân tán",
        "order": 6
      }
    ],
    "choiceSets": [
      {
        "id": "backend.implementation-track",
        "title": "Nhánh triển khai",
        "required": true,
        "candidates": [
          {
            "id": "backend.java",
            "kind": "BRANCH",
            "branchId": "backend.java"
          }
        ]
      }
    ],
    "branches": [
      {
        "id": "backend.java",
        "title": "Java / Spring Boot / PostgreSQL",
        "choiceSetId": "backend.implementation-track",
        "status": "SUPPORTED",
        "scope": {
          "audience": "Người tự học muốn xây dựng API backend với Java, Spring Boot và PostgreSQL",
          "inScope": [
            "Backend API với Java, Spring Boot và PostgreSQL"
          ],
          "outOfScope": [
            "Không bao gồm các stack Node.js/Python; không chứng minh mastery hoặc job readiness"
          ],
          "entryAssumptions": [],
          "outcomes": [
            {
              "id": "scope.programming-debugging",
              "description": "programming debugging"
            },
            {
              "id": "scope.git-linux-network",
              "description": "git linux network"
            },
            {
              "id": "scope.java-runtime",
              "description": "java runtime"
            },
            {
              "id": "scope.relational-data",
              "description": "relational data"
            },
            {
              "id": "scope.api-contracts",
              "description": "api contracts"
            },
            {
              "id": "scope.identity-security",
              "description": "identity security"
            },
            {
              "id": "scope.cache-invalidation",
              "description": "cache invalidation"
            },
            {
              "id": "scope.background-work",
              "description": "background work"
            },
            {
              "id": "scope.tests",
              "description": "tests"
            },
            {
              "id": "scope.delivery",
              "description": "delivery"
            },
            {
              "id": "scope.operations",
              "description": "operations"
            },
            {
              "id": "scope.distributed-failure",
              "description": "distributed failure"
            },
            {
              "id": "scope.java.setup-runtime",
              "description": "java.setup runtime"
            },
            {
              "id": "scope.java.language-basics",
              "description": "java.language basics"
            },
            {
              "id": "scope.java.objects-composition",
              "description": "java.objects composition"
            },
            {
              "id": "scope.java.collections-generics",
              "description": "java.collections generics"
            },
            {
              "id": "scope.java.exceptions-resources",
              "description": "java.exceptions resources"
            },
            {
              "id": "scope.java.io",
              "description": "java.io"
            },
            {
              "id": "scope.java.streams-lambdas",
              "description": "java.streams lambdas"
            },
            {
              "id": "scope.java.concurrency",
              "description": "java.concurrency"
            },
            {
              "id": "scope.java.jvm-diagnostics",
              "description": "java.jvm diagnostics"
            },
            {
              "id": "scope.java.build-tools",
              "description": "java.build tools"
            },
            {
              "id": "scope.java.testing",
              "description": "java.testing"
            },
            {
              "id": "scope.spring.java-di-config",
              "description": "spring.java di config"
            },
            {
              "id": "scope.spring.mvc-validation",
              "description": "spring.mvc validation"
            },
            {
              "id": "scope.spring.persistence-transactions",
              "description": "spring.persistence transactions"
            },
            {
              "id": "scope.spring.security-auth",
              "description": "spring.security auth"
            },
            {
              "id": "scope.spring.tests",
              "description": "spring.tests"
            },
            {
              "id": "scope.spring.observability",
              "description": "spring.observability"
            },
            {
              "id": "scope.spring.package-deploy",
              "description": "spring.package deploy"
            },
            {
              "id": "scope.sql.relational-model",
              "description": "sql.relational model"
            },
            {
              "id": "scope.sql.select-filter-null",
              "description": "sql.select filter null"
            },
            {
              "id": "scope.sql.joins",
              "description": "sql.joins"
            },
            {
              "id": "scope.sql.aggregation",
              "description": "sql.aggregation"
            },
            {
              "id": "scope.sql.subqueries-ctes",
              "description": "sql.subqueries ctes"
            },
            {
              "id": "scope.sql.window-functions",
              "description": "sql.window functions"
            },
            {
              "id": "scope.sql.dml-ddl-constraints",
              "description": "sql.dml ddl constraints"
            },
            {
              "id": "scope.sql.transactions-isolation",
              "description": "sql.transactions isolation"
            },
            {
              "id": "scope.sql.indexes-plans",
              "description": "sql.indexes plans"
            },
            {
              "id": "scope.sql.parameterization",
              "description": "sql.parameterization"
            },
            {
              "id": "scope.sql.migrations",
              "description": "sql.migrations"
            }
          ]
        },
        "coverageManifest": {
          "requirements": [
            {
              "id": "programming-debugging",
              "topic": "programming debugging",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "programming-foundations.outcome.debugging",
                  "description": "Thu hẹp lỗi bằng cách tái hiện, quan sát trạng thái ở ranh giới liên quan và kiểm tra từng giả thuyết bằng bằng chứng.",
                  "scopeOutcomeIds": [
                    "scope.programming-debugging"
                  ],
                  "status": "ACCEPTED",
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
              "id": "git-linux-network",
              "topic": "git linux network",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "git-collaboration.outcome.snapshot",
                  "description": "Phân biệt working tree, index và commit để biết chính xác nội dung nào sẽ đi vào snapshot tiếp theo.",
                  "scopeOutcomeIds": [
                    "scope.git-linux-network"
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
                },
                {
                  "id": "linux-fundamentals.outcome.1",
                  "description": "Ưu tiên dừng êm thấm và kiểm tra log khi tiến trình thoát bất ngờ.",
                  "scopeOutcomeIds": [
                    "scope.git-linux-network"
                  ],
                  "status": "ACCEPTED",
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
                    "scope.git-linux-network"
                  ],
                  "status": "ACCEPTED",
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
                    "scope.git-linux-network"
                  ],
                  "status": "ACCEPTED",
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
                },
                {
                  "id": "networking-fundamentals.outcome.udp-tcp",
                  "description": "So sánh UDP datagram với TCP byte stream có kết nối và không suy ra delivery hoặc application success chỉ từ việc gửi gói.",
                  "scopeOutcomeIds": [
                    "scope.git-linux-network"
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
                  "id": "networking-fundamentals.outcome.http-versions",
                  "description": "Phân biệt semantics HTTP với cách truyền tải HTTP/1.1, HTTP/2 và HTTP/3; không suy ra application behavior chỉ từ phiên bản transport.",
                  "scopeOutcomeIds": [
                    "scope.git-linux-network"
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
                },
                {
                  "id": "networking-fundamentals.outcome.request-trace",
                  "description": "Phân loại dấu hiệu của DNS, route/connect, TLS và HTTP theo thứ tự request, đồng thời ghi lại thời điểm và endpoint đã kiểm tra.",
                  "scopeOutcomeIds": [
                    "scope.git-linux-network"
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
                        "resource.network.mdnoverview.current",
                        "resource.network.rfc9293",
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
                    "scope.git-linux-network"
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
                },
                {
                  "id": "networking-fundamentals.outcome.ports",
                  "description": "Phân biệt IP đích với TCP/UDP port và nhận biết route, socket listener, transport và ứng dụng là các ranh giới lỗi khác nhau.",
                  "scopeOutcomeIds": [
                    "scope.git-linux-network"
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
                        "resource.network.book.tcp",
                        "resource.network.book.udp",
                        "resource.network.rfc9293",
                        "resource.network.rfc768"
                      ]
                    }
                  ]
                },
                {
                  "id": "networking-dns-resolution.outcome.resolver-path",
                  "description": "Lần theo truy vấn từ resolver phía client qua resolver đệ quy tới nguồn có thẩm quyền và nhận diện loại bản ghi được trả về.",
                  "scopeOutcomeIds": [
                    "scope.git-linux-network"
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
                    "scope.git-linux-network"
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
                    "scope.git-linux-network"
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
                  "id": "networking-tls-certificates.outcome.handshake",
                  "description": "Mô tả handshake TLS thiết lập tham số và khóa trước khi gửi dữ liệu ứng dụng qua kênh bảo vệ.",
                  "scopeOutcomeIds": [
                    "scope.git-linux-network"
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
                    "scope.git-linux-network"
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
                    "scope.git-linux-network"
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
                },
                {
                  "id": "git-collaboration.outcome.refs-remotes",
                  "description": "Đọc refs, log và diff; phân biệt fetch cập nhật remote-tracking ref với merge/rebase đưa thay đổi vào nhánh hiện tại.",
                  "scopeOutcomeIds": [
                    "scope.git-linux-network"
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
                    "scope.git-linux-network"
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
                        "resource.git.pro.rebase",
                        "resource.git.pro.branching-merging"
                      ]
                    }
                  ]
                }
              ]
            },
            {
              "id": "java-runtime",
              "topic": "java runtime",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "java-fundamentals.outcome.setup",
                  "description": "Cài và chạy đúng JDK, phân biệt mã nguồn Java với bytecode và tiến trình JVM; kiểm tra phiên bản công cụ thay vì giả định môi trường.",
                  "scopeOutcomeIds": [
                    "scope.java-runtime"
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
                },
                {
                  "id": "java-fundamentals.outcome.language",
                  "description": "Viết biểu thức, khai báo kiểu, nhánh, vòng lặp và method với kiểu dữ liệu cùng luồng điều khiển tường minh.",
                  "scopeOutcomeIds": [
                    "scope.java-runtime"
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
                },
                {
                  "id": "java-fundamentals.outcome.objects",
                  "description": "Mô hình hóa trạng thái và hành vi bằng class, interface và composition; giữ invariant qua API đối tượng thay vì kế thừa mặc định.",
                  "scopeOutcomeIds": [
                    "scope.java-runtime"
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
                },
                {
                  "id": "java-fundamentals.outcome.collections",
                  "description": "Chọn List, Set hoặc Map theo ngữ nghĩa cần giữ; dùng generics và cặp equals/hashCode nhất quán khi phần tử là key hoặc tập hợp.",
                  "scopeOutcomeIds": [
                    "scope.java-runtime"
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
                },
                {
                  "id": "java-fundamentals.outcome.exceptions",
                  "description": "Phân biệt xử lý lỗi với luồng kết quả bình thường và giữ nguyên tài nguyên khi exception xảy ra.",
                  "scopeOutcomeIds": [
                    "scope.java-runtime"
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
              "id": "relational-data",
              "topic": "relational data",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "data-modeling-fundamentals.outcome.1",
                  "description": "Suy ra entity và quan hệ từ quy tắc nghiệp vụ",
                  "scopeOutcomeIds": [
                    "scope.relational-data"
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
                    "scope.relational-data"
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
                    "scope.relational-data"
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
                    "scope.relational-data"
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
                },
                {
                  "id": "sql.outcome.select-null",
                  "description": "Dự đoán hàng được chọn với WHERE, NULL và ba giá trị logic; dùng IS NULL thay vì so sánh NULL bằng dấu bằng.",
                  "scopeOutcomeIds": [
                    "scope.relational-data"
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
                },
                {
                  "id": "sql.outcome.joins-grain",
                  "description": "Chọn khóa join và nêu grain đầu vào/đầu ra để phát hiện hàng bị nhân hoặc bị loại ngoài ý muốn.",
                  "scopeOutcomeIds": [
                    "scope.relational-data"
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
                },
                {
                  "id": "sql.outcome.aggregation",
                  "description": "Nhóm và tổng hợp theo grain được nói rõ; phân biệt điều kiện lọc hàng trước nhóm với điều kiện lọc nhóm sau aggregation.",
                  "scopeOutcomeIds": [
                    "scope.relational-data"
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
                },
                {
                  "id": "sql-transactions.outcome.transaction",
                  "description": "Nhóm các thay đổi cần thành công cùng nhau, xử lý lỗi bằng rollback và giải thích giới hạn isolation cho concurrent transaction.",
                  "scopeOutcomeIds": [
                    "scope.relational-data"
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
                },
                {
                  "id": "sql-transactions.outcome.constraints",
                  "description": "Đặt key/constraint để database từ chối state vi phạm integrity dù writer nào gửi SQL.",
                  "scopeOutcomeIds": [
                    "scope.relational-data"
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
                },
                {
                  "id": "sql-query-plans.outcome.index-tradeoff",
                  "description": "Giải thích index có chi phí ghi/lưu trữ và chỉ giúp các truy vấn phù hợp với cấu trúc/index predicate.",
                  "scopeOutcomeIds": [
                    "scope.relational-data"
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
                    "scope.relational-data"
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
              "id": "api-contracts",
              "topic": "api contracts",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "http-api-fundamentals.outcome.validation-ownership",
                  "description": "Kiểm tra cấu trúc đầu vào riêng với quyền sở hữu tài nguyên; xác thực thành công không cấp quyền truy cập đối tượng.",
                  "scopeOutcomeIds": [
                    "scope.api-contracts"
                  ],
                  "status": "ACCEPTED",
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
                    "scope.api-contracts"
                  ],
                  "status": "ACCEPTED",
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
                    "scope.api-contracts"
                  ],
                  "status": "ACCEPTED",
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
                    "scope.api-contracts"
                  ],
                  "status": "ACCEPTED",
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
              "id": "identity-security",
              "topic": "identity security",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "backend-api-security.outcome.authentication-authorization",
                  "description": "Phân biệt nhận diện actor với quyết định actor được làm gì trên một resource cụ thể.",
                  "scopeOutcomeIds": [
                    "scope.identity-security"
                  ],
                  "status": "ACCEPTED",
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
                    "scope.identity-security"
                  ],
                  "status": "ACCEPTED",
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
                    "scope.identity-security"
                  ],
                  "status": "ACCEPTED",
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
                    "scope.identity-security"
                  ],
                  "status": "ACCEPTED",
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
              "id": "cache-invalidation",
              "topic": "cache invalidation",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "backend-cache-consistency.outcome.cache-aside",
                  "description": "Mô tả cache hit/miss và đọc từ source of truth trước khi nạp giá trị vào cache.",
                  "scopeOutcomeIds": [
                    "scope.cache-invalidation"
                  ],
                  "status": "ACCEPTED",
                  "mappings": [
                    {
                      "itemId": "backend-cache-consistency",
                      "outcomeId": "backend-cache-consistency.outcome.cache-aside",
                      "coreIdeaIds": [
                        "backend-cache-consistency.cache-aside"
                      ],
                      "resourceIds": [
                        "resource.backend.azure.cache-aside"
                      ]
                    }
                  ]
                },
                {
                  "id": "backend-cache-consistency.outcome.invalidation",
                  "description": "Chọn TTL hoặc invalidate/update sau commit, nêu mức dữ liệu stale chấp nhận được và cửa sổ không đồng bộ còn lại.",
                  "scopeOutcomeIds": [
                    "scope.cache-invalidation"
                  ],
                  "status": "ACCEPTED",
                  "mappings": [
                    {
                      "itemId": "backend-cache-consistency",
                      "outcomeId": "backend-cache-consistency.outcome.invalidation",
                      "coreIdeaIds": [
                        "backend-cache-consistency.invalidation"
                      ],
                      "resourceIds": [
                        "resource.backend.azure.cache-aside"
                      ]
                    }
                  ]
                },
                {
                  "id": "backend-cache-consistency.outcome.cache-failure",
                  "description": "Nêu cách cache chậm hoặc unavailable ảnh hưởng tải lên nguồn chính và giới hạn fallback theo nhu cầu dữ liệu.",
                  "scopeOutcomeIds": [
                    "scope.cache-invalidation"
                  ],
                  "status": "ACCEPTED",
                  "mappings": [
                    {
                      "itemId": "backend-cache-consistency",
                      "outcomeId": "backend-cache-consistency.outcome.cache-failure",
                      "coreIdeaIds": [
                        "backend-cache-consistency.cache-fallback"
                      ],
                      "resourceIds": [
                        "resource.backend.azure.cache-aside",
                        "resource.backend.sre.monitoring"
                      ]
                    }
                  ]
                }
              ]
            },
            {
              "id": "background-work",
              "topic": "background work",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "backend-background-work.outcome.queue-boundary",
                  "description": "Giải thích khi nào queue tách request khỏi worker, và vì sao consumer cần kiểm tra lại input/quyền ở boundary của mình.",
                  "scopeOutcomeIds": [
                    "scope.background-work"
                  ],
                  "status": "ACCEPTED",
                  "mappings": [
                    {
                      "itemId": "backend-background-work",
                      "outcomeId": "backend-background-work.outcome.queue-boundary",
                      "coreIdeaIds": [
                        "backend-background-work.queue-boundary"
                      ],
                      "resourceIds": [
                        "resource.backend.azure.queue-leveling",
                        "resource.backend.rabbitmq.work-queues"
                      ]
                    }
                  ]
                },
                {
                  "id": "backend-background-work.outcome.acknowledgment",
                  "description": "Phân biệt publisher confirmation với consumer acknowledgment và đặt ack sau khi kết quả công việc đã được lưu bền vững.",
                  "scopeOutcomeIds": [
                    "scope.background-work"
                  ],
                  "status": "ACCEPTED",
                  "mappings": [
                    {
                      "itemId": "backend-background-work",
                      "outcomeId": "backend-background-work.outcome.acknowledgment",
                      "coreIdeaIds": [
                        "backend-background-work.publisher-consumer-ack"
                      ],
                      "resourceIds": [
                        "resource.backend.rabbitmq.confirms.4_3"
                      ]
                    }
                  ]
                },
                {
                  "id": "backend-background-work.outcome.delivery-idempotency",
                  "description": "Xử lý duplicate/redelivery bằng định danh ổn định để một side effect nghiệp vụ không lặp.",
                  "scopeOutcomeIds": [
                    "scope.background-work"
                  ],
                  "status": "ACCEPTED",
                  "mappings": [
                    {
                      "itemId": "backend-background-work",
                      "outcomeId": "backend-background-work.outcome.delivery-idempotency",
                      "coreIdeaIds": [
                        "backend-background-work.idempotent-effects"
                      ],
                      "resourceIds": [
                        "resource.backend.rabbitmq.confirms.4_3",
                        "resource.backend.aws.idempotent-apis"
                      ]
                    }
                  ]
                },
                {
                  "id": "backend-background-work.outcome.retry",
                  "description": "Retry lỗi tạm thời với giới hạn attempts/deadline và backoff; chuyển lỗi lâu dài hoặc không hợp lệ sang luồng có owner để điều tra.",
                  "scopeOutcomeIds": [
                    "scope.background-work"
                  ],
                  "status": "ACCEPTED",
                  "mappings": [
                    {
                      "itemId": "backend-background-work",
                      "outcomeId": "backend-background-work.outcome.retry",
                      "coreIdeaIds": [
                        "backend-background-work.bounded-retry"
                      ],
                      "resourceIds": [
                        "resource.backend.azure.retry",
                        "resource.backend.aws.timeouts-retries",
                        "resource.backend.rabbitmq.dlx.4_3"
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
                  "id": "software-testing.outcome.1",
                  "description": "Viết test phân biệt được hành vi đúng và sai",
                  "scopeOutcomeIds": [
                    "scope.tests"
                  ],
                  "status": "ACCEPTED",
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
                    "scope.tests"
                  ],
                  "status": "ACCEPTED",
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
                    "scope.tests"
                  ],
                  "status": "ACCEPTED",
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
                    "scope.tests"
                  ],
                  "status": "ACCEPTED",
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
                },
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
              "id": "delivery",
              "topic": "delivery",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "cicd.outcome.pipeline",
                  "description": "Thiết kế quy trình CI tự động chặn merge nếu có bất kỳ bài test nào bị lỗi hoặc code style không đạt chuẩn.",
                  "scopeOutcomeIds": [
                    "scope.delivery"
                  ],
                  "status": "ACCEPTED",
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
                    "scope.delivery"
                  ],
                  "status": "ACCEPTED",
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
                },
                {
                  "id": "cicd-fundamentals.outcome.secrets",
                  "description": "Cấp credential cho job tối thiểu cần thiết, không đưa secret vào log, artifact, image hoặc pull request không tin cậy.",
                  "scopeOutcomeIds": [
                    "scope.delivery"
                  ],
                  "status": "ACCEPTED",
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
                },
                {
                  "id": "spring-boot-operations.outcome.package-config",
                  "description": "Đóng gói ứng dụng thành executable archive và cấp cấu hình riêng của môi trường ngoài artifact, không nhúng secret.",
                  "scopeOutcomeIds": [
                    "scope.delivery"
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
            },
            {
              "id": "operations",
              "topic": "operations",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "backend-distributed-failures.outcome.telemetry",
                  "description": "Đọc log/trace/metric có correlation không nhạy cảm để xác định service boundary có lỗi.",
                  "scopeOutcomeIds": [
                    "scope.operations"
                  ],
                  "status": "ACCEPTED",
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
                    "scope.operations"
                  ],
                  "status": "ACCEPTED",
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
            },
            {
              "id": "distributed-failure",
              "topic": "distributed failure",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "backend-distributed-failures.outcome.timeout",
                  "description": "Đặt timeout/deadline cho request và phân bổ thời gian còn lại cho dependency thay vì để một hop chờ vô hạn.",
                  "scopeOutcomeIds": [
                    "scope.distributed-failure"
                  ],
                  "status": "ACCEPTED",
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
                    "scope.distributed-failure"
                  ],
                  "status": "ACCEPTED",
                  "mappings": [
                    {
                      "itemId": "backend-distributed-failures",
                      "outcomeId": "backend-distributed-failures.outcome.partial-failure",
                      "coreIdeaIds": [
                        "backend-distributed-failures.partial-failure"
                      ],
                      "resourceIds": [
                        "resource.backend.azure.retry",
                        "resource.backend.aws.timeouts-retries",
                        "resource.backend.sre.cascading-failures",
                        "resource.backend.sre.overload"
                      ]
                    }
                  ]
                }
              ]
            },
            {
              "id": "java.setup-runtime",
              "topic": "java.setup runtime",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "java-fundamentals.outcome.setup",
                  "description": "Cài và chạy đúng JDK, phân biệt mã nguồn Java với bytecode và tiến trình JVM; kiểm tra phiên bản công cụ thay vì giả định môi trường.",
                  "scopeOutcomeIds": [
                    "scope.java.setup-runtime"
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
              "id": "java.language-basics",
              "topic": "java.language basics",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "java-fundamentals.outcome.language",
                  "description": "Viết biểu thức, khai báo kiểu, nhánh, vòng lặp và method với kiểu dữ liệu cùng luồng điều khiển tường minh.",
                  "scopeOutcomeIds": [
                    "scope.java.language-basics"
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
              "id": "java.objects-composition",
              "topic": "java.objects composition",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "java-fundamentals.outcome.objects",
                  "description": "Mô hình hóa trạng thái và hành vi bằng class, interface và composition; giữ invariant qua API đối tượng thay vì kế thừa mặc định.",
                  "scopeOutcomeIds": [
                    "scope.java.objects-composition"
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
              "id": "java.collections-generics",
              "topic": "java.collections generics",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "java-fundamentals.outcome.collections",
                  "description": "Chọn List, Set hoặc Map theo ngữ nghĩa cần giữ; dùng generics và cặp equals/hashCode nhất quán khi phần tử là key hoặc tập hợp.",
                  "scopeOutcomeIds": [
                    "scope.java.collections-generics"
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
              "id": "java.exceptions-resources",
              "topic": "java.exceptions resources",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "java-fundamentals.outcome.exceptions",
                  "description": "Phân biệt xử lý lỗi với luồng kết quả bình thường và giữ nguyên tài nguyên khi exception xảy ra.",
                  "scopeOutcomeIds": [
                    "scope.java.exceptions-resources"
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
              "id": "java.io",
              "topic": "java.io",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "java-io-streams.outcome.io",
                  "description": "Chọn byte hay character I/O, chỉ định encoding văn bản và đóng file/socket kể cả khi xử lý phát sinh lỗi.",
                  "scopeOutcomeIds": [
                    "scope.java.io"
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
              "id": "java.streams-lambdas",
              "topic": "java.streams lambdas",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "java-io-streams.outcome.streams",
                  "description": "Tạo Stream pipeline có terminal operation, nêu rõ thứ tự và tránh dùng side effect để truyền trạng thái giữa các bước.",
                  "scopeOutcomeIds": [
                    "scope.java.streams-lambdas"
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
              "id": "java.concurrency",
              "topic": "java.concurrency",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "java-concurrency.outcome.shared-state",
                  "description": "Nhận diện thao tác đồng thời lên trạng thái có thể đổi và chọn một ranh giới đồng bộ bảo vệ toàn bộ invariant liên quan.",
                  "scopeOutcomeIds": [
                    "scope.java.concurrency"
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
                    "scope.java.concurrency"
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
              "id": "java.jvm-diagnostics",
              "topic": "java.jvm diagnostics",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "java-jvm-diagnostics.outcome.classify",
                  "description": "Phân loại triệu chứng theo heap, native memory, thread hoặc CPU trước khi chọn công cụ và không mặc định mọi OOM đều do heap.",
                  "scopeOutcomeIds": [
                    "scope.java.jvm-diagnostics"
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
                    "scope.java.jvm-diagnostics"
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
              "id": "java.build-tools",
              "topic": "java.build tools",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "java-build-testing.outcome.build-tool",
                  "description": "Chạy build tái lập bằng Maven hoặc Gradle đã chọn, đọc dependency/test/task failure và phân biệt build descriptor của hai công cụ.",
                  "scopeOutcomeIds": [
                    "scope.java.build-tools"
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
              "id": "java.testing",
              "topic": "java.testing",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "java-build-testing.outcome.junit",
                  "description": "Viết unit test tập trung vào hành vi bình thường, biên và lỗi; không xem build xanh là bằng chứng đã kiểm tra mọi yêu cầu.",
                  "scopeOutcomeIds": [
                    "scope.java.testing"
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
            },
            {
              "id": "spring.java-di-config",
              "topic": "spring.java di config",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "spring-boot-foundations.outcome.di-config",
                  "description": "Tổ chức bean theo trách nhiệm, tiêm phụ thuộc bắt buộc qua constructor và đưa giá trị thay đổi theo môi trường ra cấu hình ngoài ứng dụng.",
                  "scopeOutcomeIds": [
                    "scope.spring.java-di-config"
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
                    "scope.spring.java-di-config"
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
              "id": "spring.mvc-validation",
              "topic": "spring.mvc validation",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "spring-boot-web.outcome.mvc",
                  "description": "Diễn giải đường request từ mapping/binding qua controller đến response serialization và phân biệt lỗi framework với lỗi nghiệp vụ.",
                  "scopeOutcomeIds": [
                    "scope.spring.mvc-validation"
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
                    "scope.spring.mvc-validation"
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
              "id": "spring.persistence-transactions",
              "topic": "spring.persistence transactions",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "spring-boot-persistence.outcome.repository",
                  "description": "Đặt repository phía sau application/service boundary và biết transaction metadata mặc định của Spring Data JPA repository method.",
                  "scopeOutcomeIds": [
                    "scope.spring.persistence-transactions"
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
                    "scope.spring.persistence-transactions"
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
              "id": "spring.security-auth",
              "topic": "spring.security auth",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "spring-boot-security.outcome.authentication",
                  "description": "Dùng security filter chain để thiết lập danh tính và rule request; không nhầm danh tính hợp lệ với quyền trên từng bản ghi.",
                  "scopeOutcomeIds": [
                    "scope.spring.security-auth"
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
                    "scope.spring.security-auth"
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
              "id": "spring.tests",
              "topic": "spring.tests",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "spring-boot-testing.outcome.unit-context",
                  "description": "Tách unit test policy khỏi test dựng Spring context và chọn test slice khi slice đó vẫn bao phủ wiring cần xác nhận.",
                  "scopeOutcomeIds": [
                    "scope.spring.tests"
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
                    "scope.spring.tests"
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
              "id": "spring.observability",
              "topic": "spring.observability",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "spring-boot-operations.outcome.actuator",
                  "description": "Chọn endpoint/health signal cần expose và giới hạn truy cập; phân biệt readiness với liveness theo hành vi phục hồi mong muốn.",
                  "scopeOutcomeIds": [
                    "scope.spring.observability"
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
              "id": "spring.package-deploy",
              "topic": "spring.package deploy",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "spring-boot-operations.outcome.package-config",
                  "description": "Đóng gói ứng dụng thành executable archive và cấp cấu hình riêng của môi trường ngoài artifact, không nhúng secret.",
                  "scopeOutcomeIds": [
                    "scope.spring.package-deploy"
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
            },
            {
              "id": "sql.relational-model",
              "topic": "sql.relational model",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "data-modeling-fundamentals.outcome.1",
                  "description": "Suy ra entity và quan hệ từ quy tắc nghiệp vụ",
                  "scopeOutcomeIds": [
                    "scope.sql.relational-model"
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
                    "scope.sql.relational-model"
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
                    "scope.sql.relational-model"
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
                    "scope.sql.relational-model"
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
              "id": "sql.select-filter-null",
              "topic": "sql.select filter null",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "sql.outcome.select-null",
                  "description": "Dự đoán hàng được chọn với WHERE, NULL và ba giá trị logic; dùng IS NULL thay vì so sánh NULL bằng dấu bằng.",
                  "scopeOutcomeIds": [
                    "scope.sql.select-filter-null"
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
              "id": "sql.joins",
              "topic": "sql.joins",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "sql.outcome.joins-grain",
                  "description": "Chọn khóa join và nêu grain đầu vào/đầu ra để phát hiện hàng bị nhân hoặc bị loại ngoài ý muốn.",
                  "scopeOutcomeIds": [
                    "scope.sql.joins"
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
              "id": "sql.aggregation",
              "topic": "sql.aggregation",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "sql.outcome.aggregation",
                  "description": "Nhóm và tổng hợp theo grain được nói rõ; phân biệt điều kiện lọc hàng trước nhóm với điều kiện lọc nhóm sau aggregation.",
                  "scopeOutcomeIds": [
                    "scope.sql.aggregation"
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
              "id": "sql.subqueries-ctes",
              "topic": "sql.subqueries ctes",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "sql-advanced-queries.outcome.subquery-cte",
                  "description": "Dùng subquery hoặc CTE để đặt tên bước tính; kiểm tra khóa/grain trung gian và không giả định CTE luôn nhanh hơn.",
                  "scopeOutcomeIds": [
                    "scope.sql.subqueries-ctes"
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
              "id": "sql.window-functions",
              "topic": "sql.window functions",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "sql-advanced-queries.outcome.window",
                  "description": "Viết window function nêu rõ partition, order và frame, đồng thời giữ lại mỗi hàng đầu vào.",
                  "scopeOutcomeIds": [
                    "scope.sql.window-functions"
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
              "id": "sql.dml-ddl-constraints",
              "topic": "sql.dml ddl constraints",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "sql-schema-evolution.outcome.ddl-dml",
                  "description": "Phân biệt thao tác thay dữ liệu bằng DML với thay cấu trúc bằng DDL, đặt constraint và xem xét lock/compatibility.",
                  "scopeOutcomeIds": [
                    "scope.sql.dml-ddl-constraints"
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
                    "scope.sql.dml-ddl-constraints"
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
              "id": "sql.transactions-isolation",
              "topic": "sql.transactions isolation",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "sql-transactions.outcome.transaction",
                  "description": "Nhóm các thay đổi cần thành công cùng nhau, xử lý lỗi bằng rollback và giải thích giới hạn isolation cho concurrent transaction.",
                  "scopeOutcomeIds": [
                    "scope.sql.transactions-isolation"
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
              "id": "sql.indexes-plans",
              "topic": "sql.indexes plans",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "sql-query-plans.outcome.index-tradeoff",
                  "description": "Giải thích index có chi phí ghi/lưu trữ và chỉ giúp các truy vấn phù hợp với cấu trúc/index predicate.",
                  "scopeOutcomeIds": [
                    "scope.sql.indexes-plans"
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
                    "scope.sql.indexes-plans"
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
              "id": "sql.parameterization",
              "topic": "sql.parameterization",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "sql-safe-queries.outcome.parameterization",
                  "description": "Binding user value qua parameter của driver; không nối chuỗi đầu vào và allow-list identifier/order expression động.",
                  "scopeOutcomeIds": [
                    "scope.sql.parameterization"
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
              "id": "sql.migrations",
              "topic": "sql.migrations",
              "importance": "REQUIRED",
              "status": "ACCEPTED",
              "outcomes": [
                {
                  "id": "sql-schema-evolution.outcome.migrations",
                  "description": "Chạy migration theo version/history có thứ tự và chia thay đổi phá tương thích thành các bước expand, backfill/chuyển code rồi contract.",
                  "scopeOutcomeIds": [
                    "scope.sql.migrations"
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
                            "title": "Backend Developer Roadmap",
                            "publisher": "roadmap.sh",
                            "url": "https://roadmap.sh/backend",
                            "version": "Live public roadmap landing content observed 2026-11-24",
                            "accessedAt": "2026-11-24",
                            "useBasis": "Breadth benchmark only; treat topics as candidates, not normative curriculum or proof of coverage."
                          },
                          {
                            "category": "OFFICIAL",
                            "title": "Java Language Specification 21",
                            "publisher": "Oracle",
                            "url": "https://docs.oracle.com/javase/specs/jls/se21/html/",
                            "version": "Java SE 21 edition; inspected 2026-11-24",
                            "accessedAt": "2026-11-24",
                            "useBasis": "Language semantics for the offered Java branch; platform APIs and Spring behavior use their own official references."
                          },
                          {
                            "category": "OFFICIAL",
                            "title": "Spring Boot Reference 4.2.0",
                            "publisher": "Spring",
                            "url": "https://docs.spring.io/spring-boot/reference/",
                            "version": "Spring Boot 4.2.0 stable; observed 2026-11-24",
                            "accessedAt": "2026-11-24",
                            "useBasis": "Official framework reference for the offered Spring branch; use only documented framework scope."
                          },
                          {
                            "category": "OFFICIAL",
                            "title": "PostgreSQL 19 Documentation",
                            "publisher": "PostgreSQL Global Development Group",
                            "url": "https://www.postgresql.org/docs/19/",
                            "version": "PostgreSQL 19.1 documentation; current version observed 2026-11-24",
                            "accessedAt": "2026-11-24",
                            "useBasis": "Database reference for the offered PostgreSQL branch; existing PostgreSQL 18 lesson resources remain supported and unchanged."
                          }
                        ]
        }
      }
    ],
    "placements": [
      {
        "id": "programming-foundations",
        "itemId": "programming-foundations",
        "groupId": "foundation",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Nguyên lý lập trình: dùng trong phạm vi Lập trình viên Backend."
      },
      {
        "id": "git-collaboration",
        "itemId": "git-collaboration",
        "groupId": "foundation",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Cộng tác với Git: dùng trong phạm vi Lập trình viên Backend."
      },
      {
        "id": "linux-fundamentals",
        "itemId": "linux-fundamentals",
        "groupId": "foundation",
        "order": 2,
        "importance": "REQUIRED",
        "context": "Nền tảng Linux: dùng trong phạm vi Lập trình viên Backend."
      },
      {
        "id": "networking-fundamentals",
        "itemId": "networking-fundamentals",
        "groupId": "foundation",
        "order": 3,
        "importance": "REQUIRED",
        "context": "Nền tảng mạng máy tính: dùng trong phạm vi Lập trình viên Backend."
      },
      {
        "id": "networking-dns-resolution",
        "itemId": "networking-dns-resolution",
        "groupId": "foundation",
        "order": 4,
        "importance": "REQUIRED",
        "context": "DNS resolution và cache: dùng trong phạm vi Lập trình viên Backend."
      },
      {
        "id": "networking-tls-certificates",
        "itemId": "networking-tls-certificates",
        "groupId": "foundation",
        "order": 5,
        "importance": "REQUIRED",
        "context": "TLS và chứng chỉ máy chủ: dùng trong phạm vi Lập trình viên Backend."
      },
      {
        "id": "http-api-fundamentals",
        "itemId": "http-api-fundamentals",
        "groupId": "api-security",
        "order": 6,
        "importance": "REQUIRED",
        "context": "HTTP và API: dùng trong phạm vi Lập trình viên Backend."
      },
      {
        "id": "backend-api-security",
        "itemId": "backend-api-security",
        "groupId": "api-security",
        "order": 7,
        "importance": "REQUIRED",
        "context": "Danh tính phiên và quyền trên API: dùng trong phạm vi Lập trình viên Backend."
      },
      {
        "id": "backend-cache-consistency",
        "itemId": "backend-cache-consistency",
        "groupId": "storage-caching",
        "order": 8,
        "importance": "REQUIRED",
        "context": "Cache và tính nhất quán: dùng trong phạm vi Lập trình viên Backend."
      },
      {
        "id": "backend-background-work",
        "itemId": "backend-background-work",
        "groupId": "storage-caching",
        "order": 9,
        "importance": "REQUIRED",
        "context": "Queue, retry và idempotency: dùng trong phạm vi Lập trình viên Backend."
      },
      {
        "id": "software-testing",
        "itemId": "software-testing",
        "groupId": "testing-scale",
        "order": 32,
        "importance": "REQUIRED",
        "context": "Nền tảng Kiểm thử Phần mềm: dùng trong phạm vi Lập trình viên Backend."
      },
      {
        "id": "cicd-pipeline-design",
        "itemId": "cicd-pipeline-design",
        "groupId": "testing-scale",
        "order": 33,
        "importance": "REQUIRED",
        "context": "Thiết kế Quy trình CI/CD Hiện đại: GitHub Actions và GitLab CI: dùng trong phạm vi Lập trình viên Backend."
      },
      {
        "id": "cicd-fundamentals",
        "itemId": "cicd-fundamentals",
        "groupId": "testing-scale",
        "order": 34,
        "importance": "REQUIRED",
        "context": "Nền tảng CI/CD: dùng trong phạm vi Lập trình viên Backend."
      },
      {
        "id": "backend-distributed-failures",
        "itemId": "backend-distributed-failures",
        "groupId": "testing-scale",
        "order": 35,
        "importance": "REQUIRED",
        "context": "Timeout và lỗi phân tán: dùng trong phạm vi Lập trình viên Backend."
      },
      {
        "id": "java-fundamentals",
        "itemId": "java-fundamentals",
        "groupId": "java-runtime",
        "order": 14,
        "importance": "REQUIRED",
        "context": "Nền tảng Java: dùng trong phạm vi Lập trình viên Backend.",
        "branchId": "backend.java",
        "choiceMembership": {
          "choiceSetId": "backend.implementation-track",
          "candidateId": "backend.java"
        }
      },
      {
        "id": "java-io-streams",
        "itemId": "java-io-streams",
        "groupId": "java-runtime",
        "order": 15,
        "importance": "REQUIRED",
        "context": "Java I/O và xử lý luồng dữ liệu: dùng trong phạm vi Lập trình viên Backend.",
        "branchId": "backend.java",
        "choiceMembership": {
          "choiceSetId": "backend.implementation-track",
          "candidateId": "backend.java"
        }
      },
      {
        "id": "java-concurrency",
        "itemId": "java-concurrency",
        "groupId": "java-runtime",
        "order": 16,
        "importance": "REQUIRED",
        "context": "Concurrency và Java Memory Model: dùng trong phạm vi Lập trình viên Backend.",
        "branchId": "backend.java",
        "choiceMembership": {
          "choiceSetId": "backend.implementation-track",
          "candidateId": "backend.java"
        }
      },
      {
        "id": "java-jvm-diagnostics",
        "itemId": "java-jvm-diagnostics",
        "groupId": "java-runtime",
        "order": 17,
        "importance": "REQUIRED",
        "context": "Chẩn đoán JVM có bằng chứng: dùng trong phạm vi Lập trình viên Backend.",
        "branchId": "backend.java",
        "choiceMembership": {
          "choiceSetId": "backend.implementation-track",
          "candidateId": "backend.java"
        }
      },
      {
        "id": "java-build-testing",
        "itemId": "java-build-testing",
        "groupId": "java-runtime",
        "order": 18,
        "importance": "REQUIRED",
        "context": "Build và kiểm thử ứng dụng Java: dùng trong phạm vi Lập trình viên Backend.",
        "branchId": "backend.java",
        "choiceMembership": {
          "choiceSetId": "backend.implementation-track",
          "candidateId": "backend.java"
        }
      },
      {
        "id": "data-modeling-fundamentals",
        "itemId": "data-modeling-fundamentals",
        "groupId": "postgresql-sql",
        "order": 19,
        "importance": "REQUIRED",
        "context": "Nền tảng Mô hình hóa Dữ liệu: dùng trong phạm vi Lập trình viên Backend.",
        "branchId": "backend.java",
        "choiceMembership": {
          "choiceSetId": "backend.implementation-track",
          "candidateId": "backend.java"
        }
      },
      {
        "id": "sql",
        "itemId": "sql",
        "groupId": "postgresql-sql",
        "order": 20,
        "importance": "REQUIRED",
        "context": "SQL: dùng trong phạm vi Lập trình viên Backend.",
        "branchId": "backend.java",
        "choiceMembership": {
          "choiceSetId": "backend.implementation-track",
          "candidateId": "backend.java"
        }
      },
      {
        "id": "sql-advanced-queries",
        "itemId": "sql-advanced-queries",
        "groupId": "postgresql-sql",
        "order": 21,
        "importance": "REQUIRED",
        "context": "Subquery, CTE và window function: dùng trong phạm vi Lập trình viên Backend.",
        "branchId": "backend.java",
        "choiceMembership": {
          "choiceSetId": "backend.implementation-track",
          "candidateId": "backend.java"
        }
      },
      {
        "id": "sql-schema-evolution",
        "itemId": "sql-schema-evolution",
        "groupId": "postgresql-sql",
        "order": 22,
        "importance": "REQUIRED",
        "context": "DDL và migration an toàn: dùng trong phạm vi Lập trình viên Backend.",
        "branchId": "backend.java",
        "choiceMembership": {
          "choiceSetId": "backend.implementation-track",
          "candidateId": "backend.java"
        }
      },
      {
        "id": "sql-transactions",
        "itemId": "sql-transactions",
        "groupId": "postgresql-sql",
        "order": 23,
        "importance": "REQUIRED",
        "context": "Transaction, isolation và ràng buộc dữ liệu: dùng trong phạm vi Lập trình viên Backend.",
        "branchId": "backend.java",
        "choiceMembership": {
          "choiceSetId": "backend.implementation-track",
          "candidateId": "backend.java"
        }
      },
      {
        "id": "sql-query-plans",
        "itemId": "sql-query-plans",
        "groupId": "postgresql-sql",
        "order": 24,
        "importance": "REQUIRED",
        "context": "Index và đọc query plan: dùng trong phạm vi Lập trình viên Backend.",
        "branchId": "backend.java",
        "choiceMembership": {
          "choiceSetId": "backend.implementation-track",
          "candidateId": "backend.java"
        }
      },
      {
        "id": "sql-safe-queries",
        "itemId": "sql-safe-queries",
        "groupId": "postgresql-sql",
        "order": 25,
        "importance": "REQUIRED",
        "context": "Parameter binding và SQL injection: dùng trong phạm vi Lập trình viên Backend.",
        "branchId": "backend.java",
        "choiceMembership": {
          "choiceSetId": "backend.implementation-track",
          "candidateId": "backend.java"
        }
      },
      {
        "id": "spring-boot-foundations",
        "itemId": "spring-boot-foundations",
        "groupId": "spring-boot-backend",
        "order": 26,
        "importance": "REQUIRED",
        "context": "Nền tảng Spring Boot: dùng trong phạm vi Lập trình viên Backend.",
        "branchId": "backend.java",
        "choiceMembership": {
          "choiceSetId": "backend.implementation-track",
          "candidateId": "backend.java"
        }
      },
      {
        "id": "spring-boot-web",
        "itemId": "spring-boot-web",
        "groupId": "spring-boot-backend",
        "order": 27,
        "importance": "REQUIRED",
        "context": "Spring Boot MVC, validation và lỗi HTTP: dùng trong phạm vi Lập trình viên Backend.",
        "branchId": "backend.java",
        "choiceMembership": {
          "choiceSetId": "backend.implementation-track",
          "candidateId": "backend.java"
        }
      },
      {
        "id": "spring-boot-persistence",
        "itemId": "spring-boot-persistence",
        "groupId": "spring-boot-backend",
        "order": 28,
        "importance": "REQUIRED",
        "context": "Persistence và transaction với Spring Data JPA: dùng trong phạm vi Lập trình viên Backend.",
        "branchId": "backend.java",
        "choiceMembership": {
          "choiceSetId": "backend.implementation-track",
          "candidateId": "backend.java"
        }
      },
      {
        "id": "spring-boot-security",
        "itemId": "spring-boot-security",
        "groupId": "spring-boot-backend",
        "order": 29,
        "importance": "REQUIRED",
        "context": "Spring Security và authorization theo resource: dùng trong phạm vi Lập trình viên Backend.",
        "branchId": "backend.java",
        "choiceMembership": {
          "choiceSetId": "backend.implementation-track",
          "candidateId": "backend.java"
        }
      },
      {
        "id": "spring-boot-testing",
        "itemId": "spring-boot-testing",
        "groupId": "spring-boot-backend",
        "order": 30,
        "importance": "REQUIRED",
        "context": "Unit và integration test cho Spring Boot: dùng trong phạm vi Lập trình viên Backend.",
        "branchId": "backend.java",
        "choiceMembership": {
          "choiceSetId": "backend.implementation-track",
          "candidateId": "backend.java"
        }
      },
      {
        "id": "spring-boot-operations",
        "itemId": "spring-boot-operations",
        "groupId": "spring-boot-backend",
        "order": 31,
        "importance": "REQUIRED",
        "context": "Health, Actuator và đóng gói Spring Boot: dùng trong phạm vi Lập trình viên Backend.",
        "branchId": "backend.java",
        "choiceMembership": {
          "choiceSetId": "backend.implementation-track",
          "candidateId": "backend.java"
        }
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
        "id": "prerequisite.java-fundamentals.spring-boot-foundations",
        "fromPlacementId": "java-fundamentals",
        "toPlacementId": "spring-boot-foundations",
        "type": "PREREQUISITE",
        "reason": "DI/configuration dùng object, interface và exception của Java."
      },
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
        "id": "prerequisite.sql-transactions.spring-boot-persistence",
        "fromPlacementId": "sql-transactions",
        "toPlacementId": "spring-boot-persistence",
        "type": "PREREQUISITE",
        "reason": "Hiểu atomicity và constraint trước ranh giới transaction của service."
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
        "id": "recommended.programming-foundations.java-fundamentals",
        "fromPlacementId": "programming-foundations",
        "toPlacementId": "java-fundamentals",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Áp dụng cách đọc/debug behavior vào cú pháp và runtime Java."
      },
      {
        "id": "recommended.networking-fundamentals.http-api-fundamentals",
        "fromPlacementId": "networking-fundamentals",
        "toPlacementId": "http-api-fundamentals",
        "type": "RECOMMENDED_BEFORE",
        "reason": "HTTP API được vận chuyển qua transport/network đã học."
      },
      {
        "id": "recommended.http-api-fundamentals.backend-api-security",
        "fromPlacementId": "http-api-fundamentals",
        "toPlacementId": "backend-api-security",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Ownership và authorization áp dụng trên request/resource contract."
      },
      {
        "id": "recommended.software-testing.cicd-pipeline-design",
        "fromPlacementId": "software-testing",
        "toPlacementId": "cicd-pipeline-design",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Pipeline chạy tests; chọn scope test trước khi tự động hóa CI."
      },
      {
        "id": "recommended.backend-cache-consistency.backend-distributed-failures",
        "fromPlacementId": "backend-cache-consistency",
        "toPlacementId": "backend-distributed-failures",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Cache failure/fallback là ví dụ cụ thể của partial failure."
      },
      {
        "id": "recommended.backend-background-work.backend-distributed-failures",
        "fromPlacementId": "backend-background-work",
        "toPlacementId": "backend-distributed-failures",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Ack/retry/idempotency giúp giải thích sự cố xử lý phân tán."
      },
      {
        "id": "recommended.java-concurrency.java-jvm-diagnostics",
        "fromPlacementId": "java-concurrency",
        "toPlacementId": "java-jvm-diagnostics",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Chẩn đoán thread/state cần hiểu synchronization và visibility."
      },
      {
        "id": "recommended.spring-boot-testing.spring-boot-operations",
        "fromPlacementId": "spring-boot-testing",
        "toPlacementId": "spring-boot-operations",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Xác minh service trước khi package và quan sát deployment."
      },
      {
        "id": "recommended.networking-dns-resolution.networking-tls-certificates",
        "fromPlacementId": "networking-dns-resolution",
        "toPlacementId": "networking-tls-certificates",
        "type": "RECOMMENDED_BEFORE",
        "reason": "Resolve đúng host trước khi chẩn đoán certificate/handshake."
      }
    ],
    "links": [],
    "coverageManifest": {
      "requirements": [
        {
          "id": "programming-debugging",
          "topic": "programming debugging",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "programming-foundations.outcome.debugging",
              "description": "Thu hẹp lỗi bằng cách tái hiện, quan sát trạng thái ở ranh giới liên quan và kiểm tra từng giả thuyết bằng bằng chứng.",
              "scopeOutcomeIds": [
                "scope.programming-debugging"
              ],
              "status": "ACCEPTED",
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
          "id": "git-linux-network",
          "topic": "git linux network",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "git-collaboration.outcome.snapshot",
              "description": "Phân biệt working tree, index và commit để biết chính xác nội dung nào sẽ đi vào snapshot tiếp theo.",
              "scopeOutcomeIds": [
                "scope.git-linux-network"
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
            },
            {
              "id": "linux-fundamentals.outcome.1",
              "description": "Ưu tiên dừng êm thấm và kiểm tra log khi tiến trình thoát bất ngờ.",
              "scopeOutcomeIds": [
                "scope.git-linux-network"
              ],
              "status": "ACCEPTED",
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
                "scope.git-linux-network"
              ],
              "status": "ACCEPTED",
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
                "scope.git-linux-network"
              ],
              "status": "ACCEPTED",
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
            },
            {
              "id": "networking-fundamentals.outcome.udp-tcp",
              "description": "So sánh UDP datagram với TCP byte stream có kết nối và không suy ra delivery hoặc application success chỉ từ việc gửi gói.",
              "scopeOutcomeIds": [
                "scope.git-linux-network"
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
              "id": "networking-fundamentals.outcome.http-versions",
              "description": "Phân biệt semantics HTTP với cách truyền tải HTTP/1.1, HTTP/2 và HTTP/3; không suy ra application behavior chỉ từ phiên bản transport.",
              "scopeOutcomeIds": [
                "scope.git-linux-network"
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
            },
            {
              "id": "networking-fundamentals.outcome.request-trace",
              "description": "Phân loại dấu hiệu của DNS, route/connect, TLS và HTTP theo thứ tự request, đồng thời ghi lại thời điểm và endpoint đã kiểm tra.",
              "scopeOutcomeIds": [
                "scope.git-linux-network"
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
                    "resource.network.mdnoverview.current",
                    "resource.network.rfc9293",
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
                "scope.git-linux-network"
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
            },
            {
              "id": "networking-fundamentals.outcome.ports",
              "description": "Phân biệt IP đích với TCP/UDP port và nhận biết route, socket listener, transport và ứng dụng là các ranh giới lỗi khác nhau.",
              "scopeOutcomeIds": [
                "scope.git-linux-network"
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
                    "resource.network.book.tcp",
                    "resource.network.book.udp",
                    "resource.network.rfc9293",
                    "resource.network.rfc768"
                  ]
                }
              ]
            },
            {
              "id": "networking-dns-resolution.outcome.resolver-path",
              "description": "Lần theo truy vấn từ resolver phía client qua resolver đệ quy tới nguồn có thẩm quyền và nhận diện loại bản ghi được trả về.",
              "scopeOutcomeIds": [
                "scope.git-linux-network"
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
                "scope.git-linux-network"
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
                "scope.git-linux-network"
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
              "id": "networking-tls-certificates.outcome.handshake",
              "description": "Mô tả handshake TLS thiết lập tham số và khóa trước khi gửi dữ liệu ứng dụng qua kênh bảo vệ.",
              "scopeOutcomeIds": [
                "scope.git-linux-network"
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
                "scope.git-linux-network"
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
                "scope.git-linux-network"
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
            },
            {
              "id": "git-collaboration.outcome.refs-remotes",
              "description": "Đọc refs, log và diff; phân biệt fetch cập nhật remote-tracking ref với merge/rebase đưa thay đổi vào nhánh hiện tại.",
              "scopeOutcomeIds": [
                "scope.git-linux-network"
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
                "scope.git-linux-network"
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
                    "resource.git.pro.rebase",
                    "resource.git.pro.branching-merging"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "java-runtime",
          "topic": "java runtime",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "java-fundamentals.outcome.setup",
              "description": "Cài và chạy đúng JDK, phân biệt mã nguồn Java với bytecode và tiến trình JVM; kiểm tra phiên bản công cụ thay vì giả định môi trường.",
              "scopeOutcomeIds": [
                "scope.java-runtime"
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
            },
            {
              "id": "java-fundamentals.outcome.language",
              "description": "Viết biểu thức, khai báo kiểu, nhánh, vòng lặp và method với kiểu dữ liệu cùng luồng điều khiển tường minh.",
              "scopeOutcomeIds": [
                "scope.java-runtime"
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
            },
            {
              "id": "java-fundamentals.outcome.objects",
              "description": "Mô hình hóa trạng thái và hành vi bằng class, interface và composition; giữ invariant qua API đối tượng thay vì kế thừa mặc định.",
              "scopeOutcomeIds": [
                "scope.java-runtime"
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
            },
            {
              "id": "java-fundamentals.outcome.collections",
              "description": "Chọn List, Set hoặc Map theo ngữ nghĩa cần giữ; dùng generics và cặp equals/hashCode nhất quán khi phần tử là key hoặc tập hợp.",
              "scopeOutcomeIds": [
                "scope.java-runtime"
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
            },
            {
              "id": "java-fundamentals.outcome.exceptions",
              "description": "Phân biệt xử lý lỗi với luồng kết quả bình thường và giữ nguyên tài nguyên khi exception xảy ra.",
              "scopeOutcomeIds": [
                "scope.java-runtime"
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
          "id": "relational-data",
          "topic": "relational data",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "data-modeling-fundamentals.outcome.1",
              "description": "Suy ra entity và quan hệ từ quy tắc nghiệp vụ",
              "scopeOutcomeIds": [
                "scope.relational-data"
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
                "scope.relational-data"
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
                "scope.relational-data"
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
                "scope.relational-data"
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
            },
            {
              "id": "sql.outcome.select-null",
              "description": "Dự đoán hàng được chọn với WHERE, NULL và ba giá trị logic; dùng IS NULL thay vì so sánh NULL bằng dấu bằng.",
              "scopeOutcomeIds": [
                "scope.relational-data"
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
            },
            {
              "id": "sql.outcome.joins-grain",
              "description": "Chọn khóa join và nêu grain đầu vào/đầu ra để phát hiện hàng bị nhân hoặc bị loại ngoài ý muốn.",
              "scopeOutcomeIds": [
                "scope.relational-data"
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
            },
            {
              "id": "sql.outcome.aggregation",
              "description": "Nhóm và tổng hợp theo grain được nói rõ; phân biệt điều kiện lọc hàng trước nhóm với điều kiện lọc nhóm sau aggregation.",
              "scopeOutcomeIds": [
                "scope.relational-data"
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
            },
            {
              "id": "sql-transactions.outcome.transaction",
              "description": "Nhóm các thay đổi cần thành công cùng nhau, xử lý lỗi bằng rollback và giải thích giới hạn isolation cho concurrent transaction.",
              "scopeOutcomeIds": [
                "scope.relational-data"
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
            },
            {
              "id": "sql-transactions.outcome.constraints",
              "description": "Đặt key/constraint để database từ chối state vi phạm integrity dù writer nào gửi SQL.",
              "scopeOutcomeIds": [
                "scope.relational-data"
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
            },
            {
              "id": "sql-query-plans.outcome.index-tradeoff",
              "description": "Giải thích index có chi phí ghi/lưu trữ và chỉ giúp các truy vấn phù hợp với cấu trúc/index predicate.",
              "scopeOutcomeIds": [
                "scope.relational-data"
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
                "scope.relational-data"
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
          "id": "api-contracts",
          "topic": "api contracts",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "http-api-fundamentals.outcome.validation-ownership",
              "description": "Kiểm tra cấu trúc đầu vào riêng với quyền sở hữu tài nguyên; xác thực thành công không cấp quyền truy cập đối tượng.",
              "scopeOutcomeIds": [
                "scope.api-contracts"
              ],
              "status": "ACCEPTED",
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
                "scope.api-contracts"
              ],
              "status": "ACCEPTED",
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
                "scope.api-contracts"
              ],
              "status": "ACCEPTED",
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
                "scope.api-contracts"
              ],
              "status": "ACCEPTED",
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
          "id": "identity-security",
          "topic": "identity security",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "backend-api-security.outcome.authentication-authorization",
              "description": "Phân biệt nhận diện actor với quyết định actor được làm gì trên một resource cụ thể.",
              "scopeOutcomeIds": [
                "scope.identity-security"
              ],
              "status": "ACCEPTED",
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
                "scope.identity-security"
              ],
              "status": "ACCEPTED",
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
                "scope.identity-security"
              ],
              "status": "ACCEPTED",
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
                "scope.identity-security"
              ],
              "status": "ACCEPTED",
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
          "id": "cache-invalidation",
          "topic": "cache invalidation",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "backend-cache-consistency.outcome.cache-aside",
              "description": "Mô tả cache hit/miss và đọc từ source of truth trước khi nạp giá trị vào cache.",
              "scopeOutcomeIds": [
                "scope.cache-invalidation"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "backend-cache-consistency",
                  "outcomeId": "backend-cache-consistency.outcome.cache-aside",
                  "coreIdeaIds": [
                    "backend-cache-consistency.cache-aside"
                  ],
                  "resourceIds": [
                    "resource.backend.azure.cache-aside"
                  ]
                }
              ]
            },
            {
              "id": "backend-cache-consistency.outcome.invalidation",
              "description": "Chọn TTL hoặc invalidate/update sau commit, nêu mức dữ liệu stale chấp nhận được và cửa sổ không đồng bộ còn lại.",
              "scopeOutcomeIds": [
                "scope.cache-invalidation"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "backend-cache-consistency",
                  "outcomeId": "backend-cache-consistency.outcome.invalidation",
                  "coreIdeaIds": [
                    "backend-cache-consistency.invalidation"
                  ],
                  "resourceIds": [
                    "resource.backend.azure.cache-aside"
                  ]
                }
              ]
            },
            {
              "id": "backend-cache-consistency.outcome.cache-failure",
              "description": "Nêu cách cache chậm hoặc unavailable ảnh hưởng tải lên nguồn chính và giới hạn fallback theo nhu cầu dữ liệu.",
              "scopeOutcomeIds": [
                "scope.cache-invalidation"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "backend-cache-consistency",
                  "outcomeId": "backend-cache-consistency.outcome.cache-failure",
                  "coreIdeaIds": [
                    "backend-cache-consistency.cache-fallback"
                  ],
                  "resourceIds": [
                    "resource.backend.azure.cache-aside",
                    "resource.backend.sre.monitoring"
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "background-work",
          "topic": "background work",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "backend-background-work.outcome.queue-boundary",
              "description": "Giải thích khi nào queue tách request khỏi worker, và vì sao consumer cần kiểm tra lại input/quyền ở boundary của mình.",
              "scopeOutcomeIds": [
                "scope.background-work"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "backend-background-work",
                  "outcomeId": "backend-background-work.outcome.queue-boundary",
                  "coreIdeaIds": [
                    "backend-background-work.queue-boundary"
                  ],
                  "resourceIds": [
                    "resource.backend.azure.queue-leveling",
                    "resource.backend.rabbitmq.work-queues"
                  ]
                }
              ]
            },
            {
              "id": "backend-background-work.outcome.acknowledgment",
              "description": "Phân biệt publisher confirmation với consumer acknowledgment và đặt ack sau khi kết quả công việc đã được lưu bền vững.",
              "scopeOutcomeIds": [
                "scope.background-work"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "backend-background-work",
                  "outcomeId": "backend-background-work.outcome.acknowledgment",
                  "coreIdeaIds": [
                    "backend-background-work.publisher-consumer-ack"
                  ],
                  "resourceIds": [
                    "resource.backend.rabbitmq.confirms.4_3"
                  ]
                }
              ]
            },
            {
              "id": "backend-background-work.outcome.delivery-idempotency",
              "description": "Xử lý duplicate/redelivery bằng định danh ổn định để một side effect nghiệp vụ không lặp.",
              "scopeOutcomeIds": [
                "scope.background-work"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "backend-background-work",
                  "outcomeId": "backend-background-work.outcome.delivery-idempotency",
                  "coreIdeaIds": [
                    "backend-background-work.idempotent-effects"
                  ],
                  "resourceIds": [
                    "resource.backend.rabbitmq.confirms.4_3",
                    "resource.backend.aws.idempotent-apis"
                  ]
                }
              ]
            },
            {
              "id": "backend-background-work.outcome.retry",
              "description": "Retry lỗi tạm thời với giới hạn attempts/deadline và backoff; chuyển lỗi lâu dài hoặc không hợp lệ sang luồng có owner để điều tra.",
              "scopeOutcomeIds": [
                "scope.background-work"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "backend-background-work",
                  "outcomeId": "backend-background-work.outcome.retry",
                  "coreIdeaIds": [
                    "backend-background-work.bounded-retry"
                  ],
                  "resourceIds": [
                    "resource.backend.azure.retry",
                    "resource.backend.aws.timeouts-retries",
                    "resource.backend.rabbitmq.dlx.4_3"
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
              "id": "software-testing.outcome.1",
              "description": "Viết test phân biệt được hành vi đúng và sai",
              "scopeOutcomeIds": [
                "scope.tests"
              ],
              "status": "ACCEPTED",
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
                "scope.tests"
              ],
              "status": "ACCEPTED",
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
                "scope.tests"
              ],
              "status": "ACCEPTED",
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
                "scope.tests"
              ],
              "status": "ACCEPTED",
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
            },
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
          "id": "delivery",
          "topic": "delivery",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "cicd.outcome.pipeline",
              "description": "Thiết kế quy trình CI tự động chặn merge nếu có bất kỳ bài test nào bị lỗi hoặc code style không đạt chuẩn.",
              "scopeOutcomeIds": [
                "scope.delivery"
              ],
              "status": "ACCEPTED",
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
                "scope.delivery"
              ],
              "status": "ACCEPTED",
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
            },
            {
              "id": "cicd-fundamentals.outcome.secrets",
              "description": "Cấp credential cho job tối thiểu cần thiết, không đưa secret vào log, artifact, image hoặc pull request không tin cậy.",
              "scopeOutcomeIds": [
                "scope.delivery"
              ],
              "status": "ACCEPTED",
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
            },
            {
              "id": "spring-boot-operations.outcome.package-config",
              "description": "Đóng gói ứng dụng thành executable archive và cấp cấu hình riêng của môi trường ngoài artifact, không nhúng secret.",
              "scopeOutcomeIds": [
                "scope.delivery"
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
        },
        {
          "id": "operations",
          "topic": "operations",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "backend-distributed-failures.outcome.telemetry",
              "description": "Đọc log/trace/metric có correlation không nhạy cảm để xác định service boundary có lỗi.",
              "scopeOutcomeIds": [
                "scope.operations"
              ],
              "status": "ACCEPTED",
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
                "scope.operations"
              ],
              "status": "ACCEPTED",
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
        },
        {
          "id": "distributed-failure",
          "topic": "distributed failure",
          "importance": "REQUIRED",
          "status": "ACCEPTED",
          "outcomes": [
            {
              "id": "backend-distributed-failures.outcome.timeout",
              "description": "Đặt timeout/deadline cho request và phân bổ thời gian còn lại cho dependency thay vì để một hop chờ vô hạn.",
              "scopeOutcomeIds": [
                "scope.distributed-failure"
              ],
              "status": "ACCEPTED",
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
                "scope.distributed-failure"
              ],
              "status": "ACCEPTED",
              "mappings": [
                {
                  "itemId": "backend-distributed-failures",
                  "outcomeId": "backend-distributed-failures.outcome.partial-failure",
                  "coreIdeaIds": [
                    "backend-distributed-failures.partial-failure"
                  ],
                  "resourceIds": [
                    "resource.backend.azure.retry",
                    "resource.backend.aws.timeouts-retries",
                    "resource.backend.sre.cascading-failures",
                    "resource.backend.sre.overload"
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
          "title": "Backend Developer Roadmap",
          "publisher": "roadmap.sh",
          "url": "https://roadmap.sh/backend",
          "version": "live roadmap data; metadata updated 2026-02-07; observed 2026-10-10",
          "accessedAt": "2026-10-10",
          "useBasis": "Breadth benchmark for the offered Java/Spring Boot/PostgreSQL backend branch; use topics and labels as candidates, not normative curriculum."
        },
        {
          "category": "OFFICIAL",
          "title": "Spring Boot Reference 4.2.0",
          "publisher": "Spring",
          "url": "https://docs.spring.io/spring-boot/reference/",
          "version": "Spring Boot 4.2.0 stable; observed 2026-11-24",
          "accessedAt": "2026-11-24",
          "useBasis": "Official reference for the offered Java/Spring backend branch; scope remains Java + Spring Boot + PostgreSQL."
        }
      ]
    }
  },
  {
    "id": "roadmap.cloud-engineer",
    "slug": "cloud-engineer",
    "title": "Kỹ sư Điện toán đám mây",
    "description": "Lộ trình đào tạo kỹ sư Cloud: mô hình trách nhiệm chung, kiến trúc hạ tầng tính toán, lưu trữ, mạng ảo VPC, bảo mật IAM và tự động hóa với Terraform.",
    "kind": "ROLE_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Kỹ sư Điện toán đám mây"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Đọc scope và prerequisite trước khi chọn nhánh."
      ],
      "outcomes": [
        {
          "id": "scope.cloud-engineer",
          "description": "Lộ trình đào tạo kỹ sư Cloud: mô hình trách nhiệm chung, kiến trúc hạ tầng tính toán, lưu trữ, mạng ảo VPC, bảo mật IAM và tự động hóa với Terraform."
        }
      ]
    },
    "groups": [
      {
        "id": "cloud-fundamentals",
        "title": "Nguyên lý Đám mây và Mô hình Dịch vụ",
        "order": 0
      },
      {
        "id": "provider-tracks",
        "title": "Nhà cung cấp Đám mây Chuyên sâu",
        "order": 1
      },
      {
        "id": "iac-automation",
        "title": "Tự động hóa Hạ tầng Đám mây",
        "order": 2
      }
    ],
    "placements": [
      {
        "id": "ce.p.fund",
        "itemId": "cloud-fundamentals",
        "groupId": "cloud-fundamentals",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Khái niệm IaaS, PaaS, SaaS và lợi ích kinh tế của đám mây."
      },
      {
        "id": "ce.p.net",
        "itemId": "network-addressing-routing",
        "groupId": "cloud-fundamentals",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Quy hoạch dải mạng CIDR và subnet cho đám mây."
      },
      {
        "id": "ce.p.aws-core",
        "itemId": "aws-compute-storage",
        "groupId": "provider-tracks",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Các dịch vụ tính toán và lưu trữ EC2, S3, RDS.",
        "branchId": "cloud.aws",
        "choiceMembership": {
          "choiceSetId": "cloud.provider-choice",
          "candidateId": "choice-aws"
        }
      },
      {
        "id": "ce.p.aws-vpc",
        "itemId": "aws-networking-vpc",
        "groupId": "provider-tracks",
        "order": 11,
        "importance": "REQUIRED",
        "context": "Thiết kế mạng ảo an toàn VPC, Subnet và phân quyền IAM.",
        "branchId": "cloud.aws",
        "choiceMembership": {
          "choiceSetId": "cloud.provider-choice",
          "candidateId": "choice-aws"
        }
      },
      {
        "id": "ce.p.dk",
        "itemId": "docker",
        "groupId": "provider-tracks",
        "order": 15,
        "importance": "REQUIRED",
        "context": "Đóng gói ứng dụng di động giữa các nền tảng đám mây.",
        "branchId": "cloud.agnostic",
        "choiceMembership": {
          "choiceSetId": "cloud.provider-choice",
          "candidateId": "choice-cloud-agnostic"
        }
      },
      {
        "id": "ce.p.tf-mod",
        "itemId": "terraform-modules-workspaces",
        "groupId": "provider-tracks",
        "order": 16,
        "importance": "REQUIRED",
        "context": "Mô-đun hóa tài nguyên hạ tầng đa môi trường.",
        "branchId": "cloud.agnostic",
        "choiceMembership": {
          "choiceSetId": "cloud.provider-choice",
          "candidateId": "choice-cloud-agnostic"
        }
      },
      {
        "id": "ce.p.tf",
        "itemId": "terraform-hcl-state",
        "groupId": "iac-automation",
        "order": 20,
        "importance": "REQUIRED",
        "context": "Khai báo toàn bộ hạ tầng đám mây bằng Terraform HCL."
      }
    ],
    "choiceSets": [
      {
        "id": "cloud.provider-choice",
        "title": "Lựa chọn Nền tảng Đám mây chính",
        "required": true,
        "candidates": [
          {
            "id": "choice-aws",
            "kind": "BRANCH",
            "branchId": "cloud.aws"
          },
          {
            "id": "choice-cloud-agnostic",
            "kind": "BRANCH",
            "branchId": "cloud.agnostic"
          }
        ]
      }
    ],
    "relations": [
      {
        "id": "ce.r.1",
        "fromPlacementId": "ce.p.fund",
        "toPlacementId": "ce.p.net",
        "type": "PREREQUISITE",
        "reason": "Hiểu đám mây trước khi quy hoạch dải mạng ảo."
      },
      {
        "id": "ce.r.2",
        "fromPlacementId": "ce.p.aws-core",
        "toPlacementId": "ce.p.aws-vpc",
        "type": "PREREQUISITE",
        "reason": "Nắm các dịch vụ tính toán trước khi cấu hình mạng VPC bảo vệ."
      },
      {
        "id": "ce.r.3",
        "fromPlacementId": "ce.p.dk",
        "toPlacementId": "ce.p.tf-mod",
        "type": "PREREQUISITE",
        "reason": "Đóng gói container trước khi viết module hạ tầng triển khai."
      },
      {
        "id": "ce.r.4",
        "fromPlacementId": "ce.p.net",
        "toPlacementId": "ce.p.tf",
        "type": "PREREQUISITE",
        "reason": "Hiểu kiến trúc mạng trước khi viết mã tự động hóa Terraform."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.devops",
        "reason": "Tìm hiểu cách kết hợp Cloud với quy trình CI/CD và Kubernetes."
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
                "scope.cloud-engineer"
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
                "scope.cloud-engineer"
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
                "scope.cloud-engineer"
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
                "scope.cloud-engineer"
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
                "scope.cloud-engineer"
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
                "scope.cloud-engineer"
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
                "scope.cloud-engineer"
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
          "id": "aws-compute-storage",
          "topic": "Các dịch vụ cốt lõi AWS: EC2, S3, RDS và Lambda",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "aws-core.outcome.s3",
              "description": "Tổ chức lưu trữ đối tượng an toàn trên S3 với vòng đời tệp tự động chuyển sang lưu trữ giá rẻ Glacier.",
              "scopeOutcomeIds": [
                "scope.cloud-engineer"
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
                "scope.cloud-engineer"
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
                "scope.cloud-engineer"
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
                "scope.cloud-engineer"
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
                "scope.cloud-engineer"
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
                "scope.cloud-engineer"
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
                "scope.cloud-engineer"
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
                "scope.cloud-engineer"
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
          "id": "terraform-modules-workspaces",
          "topic": "Terraform Modules, State Management & Workspaces",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "terraform-modules-workspaces.out.1",
              "description": "Đóng gói và tái sử dụng hạ tầng đám mây an toàn thông qua kiến trúc Terraform Modules chuẩn.",
              "scopeOutcomeIds": [
                "scope.cloud-engineer"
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
                "scope.cloud-engineer"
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
                "scope.cloud-engineer"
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
                "scope.cloud-engineer"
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
        }
      ]
    },
    "branches": [
      {
        "id": "cloud.aws",
        "title": "Nhánh Amazon Web Services (AWS)",
        "choiceSetId": "cloud.provider-choice",
        "status": "DRAFT",
        "scope": {
          "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
          "inScope": [
            "Chuyên sâu các dịch vụ AWS cốt lõi: EC2, S3, RDS, VPC và IAM."
          ],
          "outOfScope": [
            "Candidate testing; chưa cam kết đủ coverage hoặc job-ready."
          ],
          "entryAssumptions": [
            "Đọc scope và prerequisite trước khi chọn nhánh."
          ],
          "outcomes": [
            {
              "id": "branch.cloud.aws.out1",
              "description": "Thiết kế và vận hành kiến trúc hệ thống an toàn trên nền tảng AWS."
            }
          ]
        },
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
                    "branch.cloud.aws.out1"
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
                    "branch.cloud.aws.out1"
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
                    "branch.cloud.aws.out1"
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
                    "branch.cloud.aws.out1"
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
                    "branch.cloud.aws.out1"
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
                    "branch.cloud.aws.out1"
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
                    "branch.cloud.aws.out1"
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
              "id": "aws-compute-storage",
              "topic": "Các dịch vụ cốt lõi AWS: EC2, S3, RDS và Lambda",
              "importance": "REQUIRED",
              "status": "PARTIAL",
              "outcomes": [
                {
                  "id": "aws-core.outcome.s3",
                  "description": "Tổ chức lưu trữ đối tượng an toàn trên S3 với vòng đời tệp tự động chuyển sang lưu trữ giá rẻ Glacier.",
                  "scopeOutcomeIds": [
                    "branch.cloud.aws.out1"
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
                    "branch.cloud.aws.out1"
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
                    "branch.cloud.aws.out1"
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
                    "branch.cloud.aws.out1"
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
                    "branch.cloud.aws.out1"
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
                    "branch.cloud.aws.out1"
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
            }
          ]
        }
      },
      {
        "id": "cloud.agnostic",
        "title": "Nhánh Đa Đám mây & Tự động hóa Mở",
        "choiceSetId": "cloud.provider-choice",
        "status": "DRAFT",
        "scope": {
          "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
          "inScope": [
            "Chuyên sâu hạ tầng đa đám mây với container và Terraform Modules."
          ],
          "outOfScope": [
            "Candidate testing; chưa cam kết đủ coverage hoặc job-ready."
          ],
          "entryAssumptions": [
            "Đọc scope và prerequisite trước khi chọn nhánh."
          ],
          "outcomes": [
            {
              "id": "branch.cloud.agnostic.out1",
              "description": "Vận hành hạ tầng di động giữa các nhà cung cấp đám mây."
            }
          ]
        },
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
                    "branch.cloud.agnostic.out1"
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
                    "branch.cloud.agnostic.out1"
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
                    "branch.cloud.agnostic.out1"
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
                    "branch.cloud.agnostic.out1"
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
                    "branch.cloud.agnostic.out1"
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
                    "branch.cloud.agnostic.out1"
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
                    "branch.cloud.agnostic.out1"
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
              "id": "docker",
              "topic": "Docker",
              "importance": "REQUIRED",
              "status": "PARTIAL",
              "outcomes": [
                {
                  "id": "docker.outcome.1",
                  "description": "Giải thích image khác container thế nào",
                  "scopeOutcomeIds": [
                    "branch.cloud.agnostic.out1"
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
                    "branch.cloud.agnostic.out1"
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
                    "branch.cloud.agnostic.out1"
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
                    "branch.cloud.agnostic.out1"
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
              "id": "terraform-modules-workspaces",
              "topic": "Terraform Modules, State Management & Workspaces",
              "importance": "REQUIRED",
              "status": "PARTIAL",
              "outcomes": [
                {
                  "id": "terraform-modules-workspaces.out.1",
                  "description": "Đóng gói và tái sử dụng hạ tầng đám mây an toàn thông qua kiến trúc Terraform Modules chuẩn.",
                  "scopeOutcomeIds": [
                    "branch.cloud.agnostic.out1"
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
                    "branch.cloud.agnostic.out1"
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
                    "branch.cloud.agnostic.out1"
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
                    "branch.cloud.agnostic.out1"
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
            }
          ]
        }
      }
    ]
  },
  {
    "id": "roadmap.data-engineer",
    "slug": "data-engineer",
    "title": "Kỹ sư Dữ liệu",
    "description": "Lộ trình cho kỹ sư Data Engineering: lập trình xử lý dữ liệu với Python và SQL, mô hình hóa kho dữ liệu Data Warehouse, xử lý dòng sự kiện với Kafka và tính toán phân tán với Apache Spark.",
    "kind": "ROLE_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Kỹ sư Dữ liệu"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Đọc scope và prerequisite trước khi chọn nhánh."
      ],
      "outcomes": [
        {
          "id": "scope.data-engineer",
          "description": "Lộ trình cho kỹ sư Data Engineering: lập trình xử lý dữ liệu với Python và SQL, mô hình hóa kho dữ liệu Data Warehouse, xử lý dòng sự kiện với Kafka và tính toán phân tán với Apache Spark."
        }
      ]
    },
    "groups": [
      {
        "id": "data-foundations",
        "title": "Lập trình và Truy vấn Dữ liệu",
        "order": 0
      },
      {
        "id": "modeling-quality",
        "title": "Mô hình hóa và Chất lượng Dữ liệu",
        "order": 1
      },
      {
        "id": "streaming",
        "title": "Xử lý Dòng sự kiện thời gian thực",
        "order": 2
      },
      {
        "id": "distributed-compute",
        "title": "Tính toán Dữ liệu lớn Phân tán",
        "order": 3
      }
    ],
    "placements": [
      {
        "id": "de.p.py",
        "itemId": "python-fundamentals",
        "groupId": "data-foundations",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Ngôn ngữ lập trình chính cho các đường ống dữ liệu."
      },
      {
        "id": "de.p.sql",
        "itemId": "sql",
        "groupId": "data-foundations",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Truy vấn, tổng hợp và biến đổi dữ liệu quan hệ."
      },
      {
        "id": "de.p.pipe-qual",
        "itemId": "data-pipeline-quality",
        "groupId": "modeling-quality",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Kiểm soát chất lượng, xác thực schema và kiểm tra dữ liệu rác."
      },
      {
        "id": "de.p.wh",
        "itemId": "data-warehousing-modeling",
        "groupId": "modeling-quality",
        "order": 11,
        "importance": "REQUIRED",
        "context": "Thiết kế Star Schema, Fact/Dimension và kiến trúc Lakehouse."
      },
      {
        "id": "de.p.kafka",
        "itemId": "kafka-event-streaming",
        "groupId": "streaming",
        "order": 20,
        "importance": "REQUIRED",
        "context": "Tiếp nhận và xử lý dòng dữ liệu lớn với Apache Kafka."
      },
      {
        "id": "de.p.spark",
        "itemId": "spark-rdd-dataframes",
        "groupId": "distributed-compute",
        "order": 30,
        "importance": "REQUIRED",
        "context": "Tính toán dữ liệu quy mô terabyte với Apache Spark."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "de.r.1",
        "fromPlacementId": "de.p.py",
        "toPlacementId": "de.p.pipe-qual",
        "type": "PREREQUISITE",
        "reason": "Dùng Python để viết các bài kiểm tra chất lượng pipeline."
      },
      {
        "id": "de.r.2",
        "fromPlacementId": "de.p.sql",
        "toPlacementId": "de.p.wh",
        "type": "PREREQUISITE",
        "reason": "Thành thạo SQL trước khi thiết kế lược đồ Data Warehouse."
      },
      {
        "id": "de.r.3",
        "fromPlacementId": "de.p.py",
        "toPlacementId": "de.p.spark",
        "type": "PREREQUISITE",
        "reason": "Sử dụng PySpark DataFrame API để xử lý phân tán."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.sql",
        "reason": "Nâng cao kỹ thuật tối ưu hóa truy vấn dữ liệu phức tạp."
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
                "scope.data-engineer"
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
                "scope.data-engineer"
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
                "scope.data-engineer"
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
                "scope.data-engineer"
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
                "scope.data-engineer"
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
                "scope.data-engineer"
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
                "scope.data-engineer"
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
                "scope.data-engineer"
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
                                "resource.postgresql.18.constraints"
                              ]
                            }
                          ]
            },
            {
              "id": "data-pipeline-quality.outcome.2",
              "description": "Chuyển vi phạm nghiêm trọng đến người phụ trách kèm phương án khôi phục.",
              "scopeOutcomeIds": [
                "scope.data-engineer"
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
                                "resource.src.learn.de-quality"
                              ]
                            }
                          ]
            },
            {
              "id": "data-pipeline-quality.outcome.3",
              "description": "Ghi lại phiên bản phép biến đổi đã tạo ra từng kết quả phát hành.",
              "scopeOutcomeIds": [
                "scope.data-engineer"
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
                                "resource.src.airflow"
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
                "scope.data-engineer"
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
                "scope.data-engineer"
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
          "id": "kafka-event-streaming",
          "topic": "Kiến trúc Xử lý Dòng sự kiện phân tán với Apache Kafka",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "kafka.outcome.partitions",
              "description": "Thiết kế Partition Key phù hợp (ví dụ theo UserID) để đảm bảo toàn bộ sự kiện của một người dùng luôn được xử lý đúng thứ tự.",
              "scopeOutcomeIds": [
                "scope.data-engineer"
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
                "scope.data-engineer"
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
          "id": "spark-rdd-dataframes",
          "topic": "Xử lý Dữ liệu lớn Phân tán với Apache Spark và Spark SQL",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "spark.outcome.dataframe",
              "description": "Xử lý và làm sạch tập dữ liệu terabyte bằng các thao tác DataFrame phân tán chạy trên nhiều máy chủ.",
              "scopeOutcomeIds": [
                "scope.data-engineer"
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
                "scope.data-engineer"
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
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.devops",
    "slug": "devops",
    "title": "Kỹ sư DevOps",
    "description": "Lộ trình cho kỹ sư DevOps và SRE: quản trị Linux, hạ tầng mạng, tự động hóa CI/CD, điều phối container với Kubernetes, Hạ tầng dưới dạng mã (IaC) và giám sát hệ thống.",
    "kind": "ROLE_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Kỹ sư DevOps"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Đọc scope và prerequisite trước khi chọn nhánh."
      ],
      "outcomes": [
        {
          "id": "scope.devops",
          "description": "Lộ trình cho kỹ sư DevOps và SRE: quản trị Linux, hạ tầng mạng, tự động hóa CI/CD, điều phối container với Kubernetes, Hạ tầng dưới dạng mã (IaC) và giám sát hệ thống."
        }
      ]
    },
    "groups": [
      {
        "id": "systems-net",
        "title": "Hệ điều hành và Mạng máy tính",
        "order": 0
      },
      {
        "id": "automation-cicd",
        "title": "Tự động hóa và CI/CD Pipelines",
        "order": 1
      },
      {
        "id": "containers-k8s",
        "title": "Container và Điều phối Kubernetes",
        "order": 2
      },
      {
        "id": "iac-config",
        "title": "Hạ tầng dưới dạng mã (IaC)",
        "order": 3
      },
      {
        "id": "observability",
        "title": "Giám sát và Vận hành độ tin cậy",
        "order": 4
      }
    ],
    "placements": [
      {
        "id": "do.p.linux",
        "itemId": "linux-fundamentals",
        "groupId": "systems-net",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Vận hành và quản trị dòng lệnh máy chủ Linux."
      },
      {
        "id": "do.p.bash",
        "itemId": "bash-scripting-core",
        "groupId": "systems-net",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Kịch bản tự động hóa tác vụ hệ thống với Bash."
      },
      {
        "id": "do.p.net",
        "itemId": "networking-fundamentals",
        "groupId": "systems-net",
        "order": 2,
        "importance": "REQUIRED",
        "context": "Phân tích mạng, TCP/IP, DNS và cổng dịch vụ."
      },
      {
        "id": "do.p.git",
        "itemId": "git-collaboration",
        "groupId": "automation-cicd",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Quản lý kho mã nguồn và cấu hình GitOps."
      },
      {
        "id": "do.p.cicd",
        "itemId": "cicd-fundamentals",
        "groupId": "automation-cicd",
        "order": 11,
        "importance": "REQUIRED",
        "context": "Thiết kế quy trình CI/CD kiểm thử và đóng gói tự động."
      },
      {
        "id": "do.p.docker",
        "itemId": "docker",
        "groupId": "containers-k8s",
        "order": 20,
        "importance": "REQUIRED",
        "context": "Đóng gói ứng dụng vào image container độc lập."
      },
      {
        "id": "do.p.k8s",
        "itemId": "kubernetes-fundamentals",
        "groupId": "containers-k8s",
        "order": 21,
        "importance": "REQUIRED",
        "context": "Điều phối cụm container quy mô lớn với Kubernetes."
      },
      {
        "id": "do.p.iac",
        "itemId": "infrastructure-as-code",
        "groupId": "iac-config",
        "order": 30,
        "importance": "REQUIRED",
        "context": "Nguyên lý khai báo hạ tầng dưới dạng mã nguồn."
      },
      {
        "id": "do.p.tf",
        "itemId": "terraform-hcl-state",
        "groupId": "iac-config",
        "order": 31,
        "importance": "REQUIRED",
        "context": "Khởi tạo hạ tầng đám mây tự động với Terraform."
      },
      {
        "id": "do.p.obs",
        "itemId": "observability-performance-fundamentals",
        "groupId": "observability",
        "order": 40,
        "importance": "REQUIRED",
        "context": "Giám sát chỉ số Metrics, Logs và Traces phân tán."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "do.r.1",
        "fromPlacementId": "do.p.linux",
        "toPlacementId": "do.p.bash",
        "type": "PREREQUISITE",
        "reason": "Nắm lệnh Linux cơ bản trước khi viết Bash script."
      },
      {
        "id": "do.p.2",
        "fromPlacementId": "do.p.docker",
        "toPlacementId": "do.p.k8s",
        "type": "PREREQUISITE",
        "reason": "Docker container là khối đơn vị chạy của Kubernetes."
      },
      {
        "id": "do.p.3",
        "fromPlacementId": "do.p.iac",
        "toPlacementId": "do.p.tf",
        "type": "PREREQUISITE",
        "reason": "Hiểu nguyên lý IaC trước khi học công cụ Terraform cụ thể."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.docker",
        "reason": "Làm chủ tối ưu hóa và bảo mật container image."
      },
      {
        "id": "link.1",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.kubernetes",
        "reason": "Nâng cao kỹ năng quản trị cụm và mạng Kubernetes."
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
                "scope.devops"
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
                "scope.devops"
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
                "scope.devops"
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
                "scope.devops"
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
                "scope.devops"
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
          "id": "networking-fundamentals",
          "topic": "Nền tảng mạng máy tính",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "networking-fundamentals.outcome.udp-tcp",
              "description": "So sánh UDP datagram với TCP byte stream có kết nối và không suy ra delivery hoặc application success chỉ từ việc gửi gói.",
              "scopeOutcomeIds": [
                "scope.devops"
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
                "scope.devops"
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
                "scope.devops"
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
                "scope.devops"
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
                "scope.devops"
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
          "id": "git-collaboration",
          "topic": "Cộng tác với Git",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "git-collaboration.outcome.snapshot",
              "description": "Phân biệt working tree, index và commit để biết chính xác nội dung nào sẽ đi vào snapshot tiếp theo.",
              "scopeOutcomeIds": [
                "scope.devops"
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
                "scope.devops"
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
                "scope.devops"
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
                "scope.devops"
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
          "id": "docker",
          "topic": "Docker",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "docker.outcome.1",
              "description": "Giải thích image khác container thế nào",
              "scopeOutcomeIds": [
                "scope.devops"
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
                "scope.devops"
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
                "scope.devops"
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
                "scope.devops"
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
                "scope.devops"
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
                "scope.devops"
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
                "scope.devops"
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
                "scope.devops"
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
          "id": "infrastructure-as-code",
          "topic": "Hạ tầng dưới dạng mã",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "infrastructure-as-code.outcome.1",
              "description": "Rà soát việc thay thế tài nguyên và hành động phá hủy trước khi thực thi.",
              "scopeOutcomeIds": [
                "scope.devops"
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
                "scope.devops"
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
                "scope.devops"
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
                "scope.devops"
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
                "scope.devops"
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
          "id": "observability-performance-fundamentals",
          "topic": "Nền tảng Observability và Hiệu năng",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "observability-performance-fundamentals.outcome.1",
              "description": "Chọn tín hiệu theo câu hỏi vận hành",
              "scopeOutcomeIds": [
                "scope.devops"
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
                "scope.devops"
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
                "scope.devops"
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
                "scope.devops"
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
    "id": "roadmap.frontend",
    "slug": "frontend",
    "title": "Lập trình viên Frontend",
    "description": "Lộ trình bài bản cho kỹ sư Frontend hiện đại: HTML5/CSS3 chuẩn mực, JavaScript/TypeScript chuyên sâu, framework giao diện React/Vue/Angular, tối ưu hiệu năng Core Web Vitals và kiểm thử E2E.",
    "kind": "ROLE_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Lập trình viên Frontend"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Đọc scope và prerequisite trước khi chọn nhánh."
      ],
      "outcomes": [
        {
          "id": "scope.frontend",
          "description": "Lộ trình bài bản cho kỹ sư Frontend hiện đại: HTML5/CSS3 chuẩn mực, JavaScript/TypeScript chuyên sâu, framework giao diện React/Vue/Angular, tối ưu hiệu năng Core Web Vitals và kiểm thử E2E."
        }
      ]
    },
    "groups": [
      {
        "id": "web-foundations",
        "title": "Nền tảng Web và Trợ năng",
        "order": 0
      },
      {
        "id": "languages",
        "title": "Ngôn ngữ và Hệ thống kiểu",
        "order": 1
      },
      {
        "id": "frameworks",
        "title": "Framework UI và Ứng dụng",
        "order": 2
      },
      {
        "id": "styling",
        "title": "Thiết kế giao diện và CSS hiện đại",
        "order": 3
      },
      {
        "id": "performance-testing",
        "title": "Hiệu năng Web và Kiểm thử",
        "order": 4
      }
    ],
    "placements": [
      {
        "id": "fe.p.html",
        "itemId": "html5-semantic-structure",
        "groupId": "web-foundations",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Cấu trúc tài liệu ngữ nghĩa và biểu mẫu chuẩn."
      },
      {
        "id": "fe.p.css-layout",
        "itemId": "css-modern-layouts",
        "groupId": "web-foundations",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Bố cục một chiều Flexbox và hai chiều Grid."
      },
      {
        "id": "fe.p.css-resp",
        "itemId": "css-responsive-media",
        "groupId": "web-foundations",
        "order": 2,
        "importance": "REQUIRED",
        "context": "Thiết kế Mobile-first và biến CSS."
      },
      {
        "id": "fe.p.js",
        "itemId": "javascript-fundamentals",
        "groupId": "languages",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Ngôn ngữ lập trình cốt lõi của trình duyệt."
      },
      {
        "id": "fe.p.ts",
        "itemId": "typescript-fundamentals",
        "groupId": "languages",
        "order": 11,
        "importance": "REQUIRED",
        "context": "Kiểu tĩnh ngăn ngừa lỗi runtime phía client."
      },
      {
        "id": "fe.p.react",
        "itemId": "react-fundamentals",
        "groupId": "frameworks",
        "order": 20,
        "importance": "REQUIRED",
        "context": "Mô hình component và state trong React.",
        "branchId": "frontend.react",
        "choiceMembership": {
          "choiceSetId": "frontend.framework-track",
          "candidateId": "track-react"
        }
      },
      {
        "id": "fe.p.next",
        "itemId": "nextjs-app-router",
        "groupId": "frameworks",
        "order": 21,
        "importance": "REQUIRED",
        "context": "Fullstack React framework với Server Components.",
        "branchId": "frontend.react",
        "choiceMembership": {
          "choiceSetId": "frontend.framework-track",
          "candidateId": "track-react"
        }
      },
      {
        "id": "fe.p.vue",
        "itemId": "vue-reactivity-composition",
        "groupId": "frameworks",
        "order": 30,
        "importance": "REQUIRED",
        "context": "Reactivity system và Composition API của Vue 3.",
        "branchId": "frontend.vue",
        "choiceMembership": {
          "choiceSetId": "frontend.framework-track",
          "candidateId": "track-vue"
        }
      },
      {
        "id": "fe.p.pinia",
        "itemId": "vue-router-pinia",
        "groupId": "frameworks",
        "order": 31,
        "importance": "REQUIRED",
        "context": "Định tuyến và quản lý trạng thái tập trung với Pinia.",
        "branchId": "frontend.vue",
        "choiceMembership": {
          "choiceSetId": "frontend.framework-track",
          "candidateId": "track-vue"
        }
      },
      {
        "id": "fe.p.tailwind",
        "itemId": "tailwind-utility-first",
        "groupId": "styling",
        "order": 40,
        "importance": "RECOMMENDED",
        "context": "Xây dựng UI nhanh chóng theo triết lý Utility-first."
      },
      {
        "id": "fe.p.perf",
        "itemId": "frontend-performance-delivery",
        "groupId": "performance-testing",
        "order": 50,
        "importance": "REQUIRED",
        "context": "Tối ưu hóa tài nguyên tải trang và Core Web Vitals."
      },
      {
        "id": "fe.p.e2e",
        "itemId": "e2e-testing-playwright",
        "groupId": "performance-testing",
        "order": 51,
        "importance": "REQUIRED",
        "context": "Kiểm thử tự động hóa trải nghiệm người dùng với Playwright."
      }
    ],
    "choiceSets": [
      {
        "id": "frontend.framework-track",
        "title": "Lựa chọn Framework UI chính",
        "required": true,
        "candidates": [
          {
            "id": "track-react",
            "kind": "BRANCH",
            "branchId": "frontend.react"
          },
          {
            "id": "track-vue",
            "kind": "BRANCH",
            "branchId": "frontend.vue"
          }
        ]
      }
    ],
    "relations": [
      {
        "id": "fe.r.1",
        "fromPlacementId": "fe.p.html",
        "toPlacementId": "fe.p.css-layout",
        "type": "PREREQUISITE",
        "reason": "Nắm cấu trúc HTML trước khi định kiểu CSS."
      },
      {
        "id": "fe.r.2",
        "fromPlacementId": "fe.p.css-layout",
        "toPlacementId": "fe.p.css-resp",
        "type": "PREREQUISITE",
        "reason": "Hiểu bố cục trước khi thiết kế đáp ứng đa màn hình."
      },
      {
        "id": "fe.r.3",
        "fromPlacementId": "fe.p.js",
        "toPlacementId": "fe.p.ts",
        "type": "PREREQUISITE",
        "reason": "TypeScript mở rộng trên nền tảng JavaScript."
      },
      {
        "id": "fe.r.r1",
        "fromPlacementId": "fe.p.react",
        "toPlacementId": "fe.p.next",
        "type": "PREREQUISITE",
        "reason": "Thành thạo React trước khi sử dụng Next.js App Router."
      },
      {
        "id": "fe.r.v1",
        "fromPlacementId": "fe.p.vue",
        "toPlacementId": "fe.p.pinia",
        "type": "PREREQUISITE",
        "reason": "Hiểu reactivity trước khi tổ chức Pinia store."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.react",
        "reason": "Đào sâu các kỹ thuật tối ưu hóa React nâng cao."
      },
      {
        "id": "link.1",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.typescript",
        "reason": "Làm chủ các kiểu dữ liệu nâng cao trong TypeScript."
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
                "scope.frontend"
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
                "scope.frontend"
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
          "id": "css-modern-layouts",
          "topic": "Bố cục CSS hiện đại: Flexbox, Grid và Box Model",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "css-layouts.outcome.flexbox",
              "description": "Tạo thanh điều hướng, thẻ card và bố cục hàng/cột linh hoạt tự co giãn bằng Flexbox.",
              "scopeOutcomeIds": [
                "scope.frontend"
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
                "scope.frontend"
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
                "scope.frontend"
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
                "scope.frontend"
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
                "scope.frontend"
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
                "scope.frontend"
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
                "scope.frontend"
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
                "scope.frontend"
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
                "scope.frontend"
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
                "scope.frontend"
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
                "scope.frontend"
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
          "id": "react-fundamentals",
          "topic": "Nền tảng React",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "react-fundamentals.outcome.1",
              "description": "Chia UI thành component có đầu vào rõ ràng",
              "scopeOutcomeIds": [
                "scope.frontend"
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
                "scope.frontend"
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
                "scope.frontend"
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
                "scope.frontend"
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
                "scope.frontend"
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
                "scope.frontend"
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
          "id": "vue-reactivity-composition",
          "topic": "Hệ thống phản ứng Vue 3 và Composition API",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "vue-reactivity.outcome.ref-reactive",
              "description": "Chọn ref hoặc reactive phù hợp để khai báo trạng thái giao diện phản ứng nhanh.",
              "scopeOutcomeIds": [
                "scope.frontend"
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
                "scope.frontend"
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
                "scope.frontend"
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
                "scope.frontend"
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
        },
        {
          "id": "tailwind-utility-first",
          "topic": "Thiết kế giao diện với Tailwind CSS: Triết lý Utility-First",
          "importance": "RECOMMENDED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "tailwind.outcome.utilities",
              "description": "Soạn thảo giao diện hoàn chỉnh bằng utility classes với tốc độ cao và kích thước CSS bundle tối ưu.",
              "scopeOutcomeIds": [
                "scope.frontend"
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
                "scope.frontend"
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
                "scope.frontend"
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
                "scope.frontend"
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
                "scope.frontend"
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
          "id": "e2e-testing-playwright",
          "topic": "Kiểm thử đầu-cuối (E2E) tự động với Playwright",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "playwright.outcome.e2e-flow",
              "description": "Xây dựng kịch bản kiểm thử toàn diện quy trình người dùng từ đăng nhập, thêm vào giỏ hàng đến thanh toán.",
              "scopeOutcomeIds": [
                "scope.frontend"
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
                "scope.frontend"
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
        }
      ]
    },
    "branches": [
      {
        "id": "frontend.react",
        "title": "Nhánh React & Next.js",
        "choiceSetId": "frontend.framework-track",
        "status": "DRAFT",
        "scope": {
          "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
          "inScope": [
            "Chuyên sâu React component model, hooks và SSR/SSG với Next.js App Router."
          ],
          "outOfScope": [
            "Candidate testing; chưa cam kết đủ coverage hoặc job-ready."
          ],
          "entryAssumptions": [
            "Đọc scope và prerequisite trước khi chọn nhánh."
          ],
          "outcomes": [
            {
              "id": "branch.fe.react.out1",
              "description": "Xây dựng ứng dụng web hiện đại với React và Next.js."
            }
          ]
        },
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
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
              "id": "css-modern-layouts",
              "topic": "Bố cục CSS hiện đại: Flexbox, Grid và Box Model",
              "importance": "REQUIRED",
              "status": "PARTIAL",
              "outcomes": [
                {
                  "id": "css-layouts.outcome.flexbox",
                  "description": "Tạo thanh điều hướng, thẻ card và bố cục hàng/cột linh hoạt tự co giãn bằng Flexbox.",
                  "scopeOutcomeIds": [
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
              "id": "react-fundamentals",
              "topic": "Nền tảng React",
              "importance": "REQUIRED",
              "status": "PARTIAL",
              "outcomes": [
                {
                  "id": "react-fundamentals.outcome.1",
                  "description": "Chia UI thành component có đầu vào rõ ràng",
                  "scopeOutcomeIds": [
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
              "id": "tailwind-utility-first",
              "topic": "Thiết kế giao diện với Tailwind CSS: Triết lý Utility-First",
              "importance": "RECOMMENDED",
              "status": "PARTIAL",
              "outcomes": [
                {
                  "id": "tailwind.outcome.utilities",
                  "description": "Soạn thảo giao diện hoàn chỉnh bằng utility classes với tốc độ cao và kích thước CSS bundle tối ưu.",
                  "scopeOutcomeIds": [
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
              "id": "e2e-testing-playwright",
              "topic": "Kiểm thử đầu-cuối (E2E) tự động với Playwright",
              "importance": "REQUIRED",
              "status": "PARTIAL",
              "outcomes": [
                {
                  "id": "playwright.outcome.e2e-flow",
                  "description": "Xây dựng kịch bản kiểm thử toàn diện quy trình người dùng từ đăng nhập, thêm vào giỏ hàng đến thanh toán.",
                  "scopeOutcomeIds": [
                    "branch.fe.react.out1"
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
                    "branch.fe.react.out1"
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
            }
          ]
        }
      },
      {
        "id": "frontend.vue",
        "title": "Nhánh Vue.js & Pinia",
        "choiceSetId": "frontend.framework-track",
        "status": "DRAFT",
        "scope": {
          "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
          "inScope": [
            "Chuyên sâu Vue 3 Composition API, reactivity proxy và quản lý trạng thái Pinia."
          ],
          "outOfScope": [
            "Candidate testing; chưa cam kết đủ coverage hoặc job-ready."
          ],
          "entryAssumptions": [
            "Đọc scope và prerequisite trước khi chọn nhánh."
          ],
          "outcomes": [
            {
              "id": "branch.fe.vue.out1",
              "description": "Xây dựng ứng dụng SPA phản ứng nhanh với Vue 3."
            }
          ]
        },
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
                    "branch.fe.vue.out1"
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
                    "branch.fe.vue.out1"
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
              "id": "css-modern-layouts",
              "topic": "Bố cục CSS hiện đại: Flexbox, Grid và Box Model",
              "importance": "REQUIRED",
              "status": "PARTIAL",
              "outcomes": [
                {
                  "id": "css-layouts.outcome.flexbox",
                  "description": "Tạo thanh điều hướng, thẻ card và bố cục hàng/cột linh hoạt tự co giãn bằng Flexbox.",
                  "scopeOutcomeIds": [
                    "branch.fe.vue.out1"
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
                    "branch.fe.vue.out1"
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
                    "branch.fe.vue.out1"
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
                    "branch.fe.vue.out1"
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
                    "branch.fe.vue.out1"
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
                    "branch.fe.vue.out1"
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
                    "branch.fe.vue.out1"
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
                    "branch.fe.vue.out1"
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
                    "branch.fe.vue.out1"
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
                    "branch.fe.vue.out1"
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
                    "branch.fe.vue.out1"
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
              "id": "vue-reactivity-composition",
              "topic": "Hệ thống phản ứng Vue 3 và Composition API",
              "importance": "REQUIRED",
              "status": "PARTIAL",
              "outcomes": [
                {
                  "id": "vue-reactivity.outcome.ref-reactive",
                  "description": "Chọn ref hoặc reactive phù hợp để khai báo trạng thái giao diện phản ứng nhanh.",
                  "scopeOutcomeIds": [
                    "branch.fe.vue.out1"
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
                    "branch.fe.vue.out1"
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
                    "branch.fe.vue.out1"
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
                    "branch.fe.vue.out1"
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
            },
            {
              "id": "tailwind-utility-first",
              "topic": "Thiết kế giao diện với Tailwind CSS: Triết lý Utility-First",
              "importance": "RECOMMENDED",
              "status": "PARTIAL",
              "outcomes": [
                {
                  "id": "tailwind.outcome.utilities",
                  "description": "Soạn thảo giao diện hoàn chỉnh bằng utility classes với tốc độ cao và kích thước CSS bundle tối ưu.",
                  "scopeOutcomeIds": [
                    "branch.fe.vue.out1"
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
                    "branch.fe.vue.out1"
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
                    "branch.fe.vue.out1"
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
                    "branch.fe.vue.out1"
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
                    "branch.fe.vue.out1"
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
              "id": "e2e-testing-playwright",
              "topic": "Kiểm thử đầu-cuối (E2E) tự động với Playwright",
              "importance": "REQUIRED",
              "status": "PARTIAL",
              "outcomes": [
                {
                  "id": "playwright.outcome.e2e-flow",
                  "description": "Xây dựng kịch bản kiểm thử toàn diện quy trình người dùng từ đăng nhập, thêm vào giỏ hàng đến thanh toán.",
                  "scopeOutcomeIds": [
                    "branch.fe.vue.out1"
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
                    "branch.fe.vue.out1"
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
            }
          ]
        }
      }
    ]
  },
  {
    "id": "roadmap.full-stack",
    "slug": "full-stack",
    "title": "Lập trình viên Full Stack",
    "description": "Lộ trình kết nối trọn vẹn giữa Frontend và Backend: từ trải nghiệm người dùng tương tác, máy chủ API bảo mật, cơ sở dữ liệu đến quy trình phân phối tự động CI/CD.",
    "kind": "ROLE_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Lập trình viên Full Stack"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Đọc scope và prerequisite trước khi chọn nhánh."
      ],
      "outcomes": [
        {
          "id": "scope.full-stack",
          "description": "Lộ trình kết nối trọn vẹn giữa Frontend và Backend: từ trải nghiệm người dùng tương tác, máy chủ API bảo mật, cơ sở dữ liệu đến quy trình phân phối tự động CI/CD."
        }
      ]
    },
    "groups": [
      {
        "id": "shared-foundations",
        "title": "Nền tảng lập trình dùng chung",
        "order": 0
      },
      {
        "id": "frontend-tier",
        "title": "Tầng Frontend & Giao diện",
        "order": 1
      },
      {
        "id": "backend-tier",
        "title": "Tầng Backend & API",
        "order": 2
      },
      {
        "id": "database-tier",
        "title": "Tầng Lưu trữ & Dữ liệu",
        "order": 3
      },
      {
        "id": "delivery-tier",
        "title": "Tự động hóa Triển khai",
        "order": 4
      }
    ],
    "placements": [
      {
        "id": "fs.p.prog",
        "itemId": "programming-foundations",
        "groupId": "shared-foundations",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Nguyên lý lập trình căn bản."
      },
      {
        "id": "fs.p.git",
        "itemId": "git-collaboration",
        "groupId": "shared-foundations",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Hợp tác mã nguồn nhóm với Git."
      },
      {
        "id": "fs.p.js",
        "itemId": "javascript-fundamentals",
        "groupId": "shared-foundations",
        "order": 2,
        "importance": "REQUIRED",
        "context": "Ngôn ngữ chạy xuyên suốt cả client và server."
      },
      {
        "id": "fs.p.ts",
        "itemId": "typescript-fundamentals",
        "groupId": "shared-foundations",
        "order": 3,
        "importance": "REQUIRED",
        "context": "Chia sẻ Type definitions giữa Frontend và Backend."
      },
      {
        "id": "fs.p.html",
        "itemId": "html5-semantic-structure",
        "groupId": "frontend-tier",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Giao diện web ngữ nghĩa."
      },
      {
        "id": "fs.p.react",
        "itemId": "react-fundamentals",
        "groupId": "frontend-tier",
        "order": 11,
        "importance": "REQUIRED",
        "context": "Xây dựng Single Page Application với React."
      },
      {
        "id": "fs.p.node",
        "itemId": "nodejs-backend-fundamentals",
        "groupId": "backend-tier",
        "order": 20,
        "importance": "REQUIRED",
        "context": "Phát triển backend bất đồng bộ với Node.js."
      },
      {
        "id": "fs.p.http",
        "itemId": "http-api-fundamentals",
        "groupId": "backend-tier",
        "order": 21,
        "importance": "REQUIRED",
        "context": "Hợp đồng giao tiếp RESTful API."
      },
      {
        "id": "fs.p.sql",
        "itemId": "sql",
        "groupId": "database-tier",
        "order": 30,
        "importance": "REQUIRED",
        "context": "Lưu trữ và truy vấn cơ sở dữ liệu quan hệ."
      },
      {
        "id": "fs.p.docker",
        "itemId": "docker",
        "groupId": "delivery-tier",
        "order": 40,
        "importance": "REQUIRED",
        "context": "Đóng gói toàn bộ ứng dụng thành container."
      },
      {
        "id": "fs.p.cicd",
        "itemId": "cicd-fundamentals",
        "groupId": "delivery-tier",
        "order": 41,
        "importance": "REQUIRED",
        "context": "Quy trình kiểm thử và deploy tự động."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "fs.r.1",
        "fromPlacementId": "fs.p.prog",
        "toPlacementId": "fs.p.js",
        "type": "PREREQUISITE",
        "reason": "Tư duy lập trình cơ bản trước khi học JavaScript."
      },
      {
        "id": "fs.r.2",
        "fromPlacementId": "fs.p.js",
        "toPlacementId": "fs.p.ts",
        "type": "PREREQUISITE",
        "reason": "JavaScript là nền tảng của TypeScript."
      },
      {
        "id": "fs.r.3",
        "fromPlacementId": "fs.p.ts",
        "toPlacementId": "fs.p.react",
        "type": "PREREQUISITE",
        "reason": "Viết component React bằng TypeScript."
      },
      {
        "id": "fs.r.4",
        "fromPlacementId": "fs.p.ts",
        "toPlacementId": "fs.p.node",
        "type": "PREREQUISITE",
        "reason": "Xây dựng server Node.js an toàn kiểu."
      },
      {
        "id": "fs.r.5",
        "fromPlacementId": "fs.p.docker",
        "toPlacementId": "fs.p.cicd",
        "type": "PREREQUISITE",
        "reason": "Đóng gói container trước khi thiết lập pipeline tự động."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.backend",
        "reason": "Nâng cao kỹ năng kiến trúc backend chịu tải."
      },
      {
        "id": "link.1",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.frontend",
        "reason": "Nâng cao trải nghiệm người dùng và hiệu năng giao diện."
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
                "scope.full-stack"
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
          "id": "git-collaboration",
          "topic": "Cộng tác với Git",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "git-collaboration.outcome.snapshot",
              "description": "Phân biệt working tree, index và commit để biết chính xác nội dung nào sẽ đi vào snapshot tiếp theo.",
              "scopeOutcomeIds": [
                "scope.full-stack"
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
                "scope.full-stack"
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
                "scope.full-stack"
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
          "id": "javascript-fundamentals",
          "topic": "JavaScript cơ bản",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "javascript-fundamentals.outcome.1",
              "description": "Kiểm tra dữ liệu tại ranh giới đầu vào thay vì trông cậy vào ép kiểu.",
              "scopeOutcomeIds": [
                "scope.full-stack"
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
                "scope.full-stack"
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
                "scope.full-stack"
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
                "scope.full-stack"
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
                "scope.full-stack"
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
                "scope.full-stack"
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
                "scope.full-stack"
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
          "id": "html5-semantic-structure",
          "topic": "Cấu trúc ngữ nghĩa HTML5, Forms và Khả năng truy cập Web",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "html5.outcome.semantics",
              "description": "Xây dựng cây cấu trúc trang web rõ nghĩa giúp bộ máy tìm kiếm (SEO) và trình đọc màn hình hiểu đúng bố cục.",
              "scopeOutcomeIds": [
                "scope.full-stack"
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
                "scope.full-stack"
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
          "id": "react-fundamentals",
          "topic": "Nền tảng React",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "react-fundamentals.outcome.1",
              "description": "Chia UI thành component có đầu vào rõ ràng",
              "scopeOutcomeIds": [
                "scope.full-stack"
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
                "scope.full-stack"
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
                "scope.full-stack"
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
                "scope.full-stack"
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
          "id": "nodejs-backend-fundamentals",
          "topic": "Nền tảng Backend Node.js",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "nodejs-backend-fundamentals.outcome.1",
              "description": "Giải thích vì sao I/O không chặn hỗ trợ nhiều request đồng thời",
              "scopeOutcomeIds": [
                "scope.full-stack"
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
                "scope.full-stack"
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
                "scope.full-stack"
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
                "scope.full-stack"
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
          "id": "http-api-fundamentals",
          "topic": "HTTP và API",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "http-api-fundamentals.outcome.validation-ownership",
              "description": "Kiểm tra cấu trúc đầu vào riêng với quyền sở hữu tài nguyên; xác thực thành công không cấp quyền truy cập đối tượng.",
              "scopeOutcomeIds": [
                "scope.full-stack"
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
                "scope.full-stack"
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
                "scope.full-stack"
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
                "scope.full-stack"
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
          "id": "sql",
          "topic": "SQL",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "sql.outcome.select-null",
              "description": "Dự đoán hàng được chọn với WHERE, NULL và ba giá trị logic; dùng IS NULL thay vì so sánh NULL bằng dấu bằng.",
              "scopeOutcomeIds": [
                "scope.full-stack"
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
                "scope.full-stack"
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
                "scope.full-stack"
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
          "id": "docker",
          "topic": "Docker",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "docker.outcome.1",
              "description": "Giải thích image khác container thế nào",
              "scopeOutcomeIds": [
                "scope.full-stack"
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
                "scope.full-stack"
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
                "scope.full-stack"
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
                "scope.full-stack"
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
          "id": "cicd-fundamentals",
          "topic": "Nền tảng CI/CD",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "cicd-fundamentals.outcome.secrets",
              "description": "Cấp credential cho job tối thiểu cần thiết, không đưa secret vào log, artifact, image hoặc pull request không tin cậy.",
              "scopeOutcomeIds": [
                "scope.full-stack"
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
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.mobile-developer",
    "slug": "mobile-developer",
    "title": "Lập trình viên Di động",
    "description": "Lộ trình cho nhà phát triển ứng dụng di động: lập trình đa nền tảng với React Native, quản lý trạng thái cục bộ, tích hợp API an toàn và tối ưu hóa hiệu năng render 60fps.",
    "kind": "ROLE_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Lập trình viên Di động"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Đọc scope và prerequisite trước khi chọn nhánh."
      ],
      "outcomes": [
        {
          "id": "scope.mobile-developer",
          "description": "Lộ trình cho nhà phát triển ứng dụng di động: lập trình đa nền tảng với React Native, quản lý trạng thái cục bộ, tích hợp API an toàn và tối ưu hóa hiệu năng render 60fps."
        }
      ]
    },
    "groups": [
      {
        "id": "mobile-foundations",
        "title": "Nền tảng Lập trình Di động",
        "order": 0
      },
      {
        "id": "ui-state",
        "title": "Xây dựng Giao diện và Quản lý Trạng thái",
        "order": 1
      },
      {
        "id": "integration-deploy",
        "title": "Tích hợp Dịch vụ và Tối ưu Hiệu năng",
        "order": 2
      }
    ],
    "placements": [
      {
        "id": "mob.p.js",
        "itemId": "javascript-fundamentals",
        "groupId": "mobile-foundations",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Ngôn ngữ lập trình cốt lõi cho ứng dụng React Native."
      },
      {
        "id": "mob.p.react",
        "itemId": "react-fundamentals",
        "groupId": "mobile-foundations",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Mô hình component và state truyền dữ liệu."
      },
      {
        "id": "mob.p.cross",
        "itemId": "mobile-cross-platform-core",
        "groupId": "ui-state",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Kiến trúc Native runtime, vòng đời ứng dụng và FlatList."
      },
      {
        "id": "mob.p.http",
        "itemId": "http-api-fundamentals",
        "groupId": "integration-deploy",
        "order": 20,
        "importance": "REQUIRED",
        "context": "Giao tiếp mạng HTTP an toàn với máy chủ backend."
      },
      {
        "id": "mob.p.sec",
        "itemId": "backend-api-security",
        "groupId": "integration-deploy",
        "order": 21,
        "importance": "REQUIRED",
        "context": "Xác thực token JWT và bảo vệ dữ liệu nhạy cảm trên máy khách."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "mob.r.1",
        "fromPlacementId": "mob.p.js",
        "toPlacementId": "mob.p.react",
        "type": "PREREQUISITE",
        "reason": "Thành thạo JavaScript trước khi học React."
      },
      {
        "id": "mob.r.2",
        "fromPlacementId": "mob.p.react",
        "toPlacementId": "mob.p.cross",
        "type": "PREREQUISITE",
        "reason": "Nắm chắc React trước khi chuyển sang phát triển di động."
      },
      {
        "id": "mob.r.3",
        "fromPlacementId": "mob.p.http",
        "toPlacementId": "mob.p.sec",
        "type": "PREREQUISITE",
        "reason": "Hiểu HTTP trước khi triển khai bảo mật xác thực."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.react",
        "reason": "Củng cố tư duy component và hooks trong React."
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
                "scope.mobile-developer"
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
                "scope.mobile-developer"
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
                "scope.mobile-developer"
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
                "scope.mobile-developer"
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
                "scope.mobile-developer"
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
                "scope.mobile-developer"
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
                "scope.mobile-developer"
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
                "scope.mobile-developer"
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
                "scope.mobile-developer"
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
          "id": "http-api-fundamentals",
          "topic": "HTTP và API",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "http-api-fundamentals.outcome.validation-ownership",
              "description": "Kiểm tra cấu trúc đầu vào riêng với quyền sở hữu tài nguyên; xác thực thành công không cấp quyền truy cập đối tượng.",
              "scopeOutcomeIds": [
                "scope.mobile-developer"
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
                "scope.mobile-developer"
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
                "scope.mobile-developer"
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
                "scope.mobile-developer"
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
                "scope.mobile-developer"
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
                "scope.mobile-developer"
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
                "scope.mobile-developer"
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
                "scope.mobile-developer"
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
    "id": "roadmap.qa",
    "slug": "qa",
    "title": "Kỹ sư QA & Kiểm thử tự động",
    "description": "Lộ trình cho kỹ sư đảm bảo chất lượng phần mềm: nguyên lý kiểm thử theo chuẩn ISTQB, kiểm thử dựa trên rủi ro, kiểm thử API hợp đồng và tự động hóa UI với Playwright.",
    "kind": "ROLE_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Kỹ sư QA & Kiểm thử tự động"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Đọc scope và prerequisite trước khi chọn nhánh."
      ],
      "outcomes": [
        {
          "id": "scope.qa",
          "description": "Lộ trình cho kỹ sư đảm bảo chất lượng phần mềm: nguyên lý kiểm thử theo chuẩn ISTQB, kiểm thử dựa trên rủi ro, kiểm thử API hợp đồng và tự động hóa UI với Playwright."
        }
      ]
    },
    "groups": [
      {
        "id": "qa-foundations",
        "title": "Nguyên lý Kiểm thử và Quản lý Rủi ro",
        "order": 0
      },
      {
        "id": "api-testing",
        "title": "Kiểm thử Dịch vụ và Hợp đồng API",
        "order": 1
      },
      {
        "id": "ui-automation",
        "title": "Tự động hóa Kiểm thử Giao diện",
        "order": 2
      },
      {
        "id": "cicd-quality",
        "title": "Cổng chất lượng và Tích hợp CI/CD",
        "order": 3
      }
    ],
    "placements": [
      {
        "id": "qa.p.test-core",
        "itemId": "software-testing",
        "groupId": "qa-foundations",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Nguyên lý kiểm thử phần mềm và kỹ thuật thiết kế test case."
      },
      {
        "id": "qa.p.risk",
        "itemId": "qa-risk-testing",
        "groupId": "qa-foundations",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Kiểm thử dựa trên rủi ro và ưu tiên hóa nguồn lực."
      },
      {
        "id": "qa.p.http",
        "itemId": "http-api-fundamentals",
        "groupId": "api-testing",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Hiểu giao thức HTTP, mã phản hồi và cấu trúc payload."
      },
      {
        "id": "qa.p.contract",
        "itemId": "api-contract-testing",
        "groupId": "api-testing",
        "order": 11,
        "importance": "REQUIRED",
        "context": "Kiểm thử hợp đồng dịch vụ phân tán giữa Consumer và Provider."
      },
      {
        "id": "qa.p.js",
        "itemId": "javascript-fundamentals",
        "groupId": "ui-automation",
        "order": 20,
        "importance": "REQUIRED",
        "context": "Lập trình ngôn ngữ tự động hóa test script."
      },
      {
        "id": "qa.p.playwright",
        "itemId": "e2e-testing-playwright",
        "groupId": "ui-automation",
        "order": 21,
        "importance": "REQUIRED",
        "context": "Tự động hóa kiểm thử trình duyệt đầu-cuối với Playwright."
      },
      {
        "id": "qa.p.cicd",
        "itemId": "cicd-fundamentals",
        "groupId": "cicd-quality",
        "order": 30,
        "importance": "REQUIRED",
        "context": "Tích hợp bộ test tự động thành Quality Gate trong CI pipeline."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "qa.r.1",
        "fromPlacementId": "qa.p.test-core",
        "toPlacementId": "qa.p.risk",
        "type": "PREREQUISITE",
        "reason": "Nắm vững phân loại kiểm thử trước khi phân tích rủi ro."
      },
      {
        "id": "qa.r.2",
        "fromPlacementId": "qa.p.js",
        "toPlacementId": "qa.p.playwright",
        "type": "PREREQUISITE",
        "reason": "Thành thạo JavaScript trước khi viết kịch bản Playwright."
      },
      {
        "id": "qa.r.3",
        "fromPlacementId": "qa.p.http",
        "toPlacementId": "qa.p.contract",
        "type": "PREREQUISITE",
        "reason": "Hiểu HTTP API trước khi xác minh hợp đồng phân tán."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.cicd",
        "reason": "Đào sâu các phương pháp kiểm thử tự động trong quy trình CI/CD."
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
                "scope.qa"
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
                "scope.qa"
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
                "scope.qa"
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
                "scope.qa"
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
          "id": "qa-risk-testing",
          "topic": "Kiểm thử theo rủi ro và thăm dò",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "qa-risk-testing.outcome.1",
              "description": "Xem lại thứ tự ưu tiên khi thay đổi hoặc bối cảnh vận hành thay đổi.",
              "scopeOutcomeIds": [
                "scope.qa"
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
                "scope.qa"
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
                "scope.qa"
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
                "scope.qa"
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
                "scope.qa"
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
                "scope.qa"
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
                "scope.qa"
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
          "id": "api-contract-testing",
          "topic": "Kiểm thử hợp đồng API với Consumer-Driven Contract Testing (Pact)",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "pact.outcome.contract",
              "description": "Bắt chặt hợp đồng định dạng JSON trao đổi giữa client và server để phát hiện lỗi đổi tên trường ngay tại CI.",
              "scopeOutcomeIds": [
                "scope.qa"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "api-contract-testing",
                  "outcomeId": "pact.outcome.contract",
                  "coreIdeaIds": [
                    "pact.consumer-driven"
                  ],
                  "resourceIds": [
                    "resource.src.official.pact"
                  ]
                }
              ]
            },
            {
              "id": "pact.outcome.independent-deploy",
              "description": "Tự tin triển khai độc lập từng microservice mà không lo làm hỏng các dịch vụ đang phụ thuộc vào nó.",
              "scopeOutcomeIds": [
                "scope.qa"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "api-contract-testing",
                  "outcomeId": "pact.outcome.independent-deploy",
                  "coreIdeaIds": [
                    "pact.fast-integration-feedback"
                  ],
                  "resourceIds": [
                    "resource.src.official.pact"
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
                "scope.qa"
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
                "scope.qa"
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
                "scope.qa"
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
                "scope.qa"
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
                "scope.qa"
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
          "id": "cicd-fundamentals",
          "topic": "Nền tảng CI/CD",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "cicd-fundamentals.outcome.secrets",
              "description": "Cấp credential cho job tối thiểu cần thiết, không đưa secret vào log, artifact, image hoặc pull request không tin cậy.",
              "scopeOutcomeIds": [
                "scope.qa"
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
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.security-engineer",
    "slug": "security-engineer",
    "title": "Kỹ sư Bảo mật",
    "description": "Lộ trình toàn diện cho kỹ sư an ninh mạng và bảo mật phần mềm: nguyên lý an toàn thông tin, mật mã học ứng dụng, bảo mật ứng dụng web OWASP Top 10 và tích hợp DevSecOps vào CI/CD.",
    "kind": "ROLE_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Kỹ sư Bảo mật"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Đọc scope và prerequisite trước khi chọn nhánh."
      ],
      "outcomes": [
        {
          "id": "scope.security-engineer",
          "description": "Lộ trình toàn diện cho kỹ sư an ninh mạng và bảo mật phần mềm: nguyên lý an toàn thông tin, mật mã học ứng dụng, bảo mật ứng dụng web OWASP Top 10 và tích hợp DevSecOps vào CI/CD."
        }
      ]
    },
    "groups": [
      {
        "id": "sec-foundations",
        "title": "Nền tảng An toàn và Mật mã",
        "order": 0
      },
      {
        "id": "appsec",
        "title": "Bảo mật Ứng dụng Web và API",
        "order": 1
      },
      {
        "id": "devsecops",
        "title": "Tự động hóa Bảo mật trong CI/CD",
        "order": 2
      }
    ],
    "placements": [
      {
        "id": "se.p.core",
        "itemId": "cybersecurity-core",
        "groupId": "sec-foundations",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Tam giác CIA, mô hình đe dọa STRIDE và phòng thủ chiều sâu."
      },
      {
        "id": "se.p.crypto",
        "itemId": "cryptography-foundations",
        "groupId": "sec-foundations",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Mã hóa AES, RSA, băm mật khẩu an toàn và chữ ký số."
      },
      {
        "id": "se.p.net",
        "itemId": "network-protocols-core",
        "groupId": "sec-foundations",
        "order": 2,
        "importance": "REQUIRED",
        "context": "Giao thức mạng, bắt tay TCP và mã hóa TLS 1.3."
      },
      {
        "id": "se.p.owasp",
        "itemId": "appsec-owasp-top10",
        "groupId": "appsec",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Phòng chống 10 lỗ hổng bảo mật ứng dụng web OWASP Top 10."
      },
      {
        "id": "se.p.apisec",
        "itemId": "backend-api-security",
        "groupId": "appsec",
        "order": 11,
        "importance": "REQUIRED",
        "context": "Bảo vệ API, kiểm tra phân quyền và giới hạn Rate Limiting."
      },
      {
        "id": "se.p.devsec",
        "itemId": "devsecops-pipeline",
        "groupId": "devsecops",
        "order": 20,
        "importance": "REQUIRED",
        "context": "Tích hợp SAST, SCA quét lỗ hổng thư viện vào CI/CD."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "se.r.1",
        "fromPlacementId": "se.p.core",
        "toPlacementId": "se.p.crypto",
        "type": "PREREQUISITE",
        "reason": "Hiểu mục tiêu bảo mật trước khi nghiên cứu công cụ mật mã."
      },
      {
        "id": "se.r.2",
        "fromPlacementId": "se.p.crypto",
        "toPlacementId": "se.p.net",
        "type": "PREREQUISITE",
        "reason": "Mật mã học là nền tảng để vận hành giao thức an toàn TLS."
      },
      {
        "id": "se.r.3",
        "fromPlacementId": "se.p.owasp",
        "toPlacementId": "se.p.devsec",
        "type": "PREREQUISITE",
        "reason": "Hiểu các loại lỗ hổng trước khi cấu hình công cụ quét tự động."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.networking",
        "reason": "Củng cố kiến thức phân tích gói tin và giao thức mạng."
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
                "scope.security-engineer"
              ],
              "status": "PARTIAL",
              "mappings": [
                            {
                              "itemId": "cybersecurity-core",
                              "outcomeId": "sec-core.outcome.stride",
                              "coreIdeaIds": [
                                "sec.stride-framework"
                              ],
                              "resourceIds": [
                                "resource.enrich.p1.security.stride"
                              ]
                            }
                          ]
            },
            {
              "id": "sec-core.outcome.zero-trust",
              "description": "Thiết kế hệ thống theo triết lý Zero Trust: luôn xác thực, không bao giờ tin tưởng ngầm kể cả mạng nội bộ.",
              "scopeOutcomeIds": [
                "scope.security-engineer"
              ],
              "status": "PARTIAL",
              "mappings": [
                            {
                              "itemId": "cybersecurity-core",
                              "outcomeId": "sec-core.outcome.zero-trust",
                              "coreIdeaIds": [
                                "cybersecurity-core.idea.cia-zero-trust"
                              ],
                              "resourceIds": [
                                "resource.enrich.p1.security.zerotrust"
                              ]
                            }
                          ]
            },
            {
              "id": "sec-core.outcome.cia",
              "description": "Giải thích ba mục tiêu CIA và một tác động trade-off.",
              "scopeOutcomeIds": [
                "scope.security-engineer"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cybersecurity-core",
                  "outcomeId": "sec-core.outcome.cia",
                  "coreIdeaIds": [
                    "cybersecurity-core.idea.cia-zero-trust"
                  ],
                  "resourceIds": [
                    "resource.src.official.nist-security-glossary"
                  ]
                }
              ]
            },
            {
              "id": "sec-core.outcome.attack-surface",
              "description": "Lập bản đồ interface ứng dụng và rà soát lại khi thay đổi.",
              "scopeOutcomeIds": [
                "scope.security-engineer"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cybersecurity-core",
                  "outcomeId": "sec-core.outcome.attack-surface",
                  "coreIdeaIds": [
                    "cybersecurity-core.idea.cia-zero-trust"
                  ],
                  "resourceIds": [
                    "resource.src.official.owasp-attack-surface"
                  ]
                }
              ]
            },
            {
              "id": "sec-core.outcome.defense-in-depth",
              "description": "Giải thích defense-in-depth và kiểm tra lỗi phụ thuộc chung.",
              "scopeOutcomeIds": [
                "scope.security-engineer"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "cybersecurity-core",
                  "outcomeId": "sec-core.outcome.defense-in-depth",
                  "coreIdeaIds": [
                    "sec.defense-in-depth"
                  ],
                  "resourceIds": [
                    "resource.src.official.nist-defense-in-depth"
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
                "scope.security-engineer"
              ],
              "status": "PARTIAL",
              "mappings": []
            },
            {
              "id": "crypto.outcome.asymmetric",
              "description": "Ứng dụng cặp khóa công khai và bí mật để ký số và xác minh tính toàn vẹn của dữ liệu truyền qua mạng.",
              "scopeOutcomeIds": [
                "scope.security-engineer"
              ],
              "status": "PARTIAL",
              "mappings": []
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
                "scope.security-engineer"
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
                "scope.security-engineer"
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
                "scope.security-engineer"
              ],
              "status": "PARTIAL",
              "mappings": []
            },
            {
              "id": "owasp.outcome.injection",
              "description": "Loại bỏ hoàn toàn lỗ hổng Injection bằng cách tham số hóa tất cả các truy vấn cơ sở dữ liệu và lệnh hệ điều hành.",
              "scopeOutcomeIds": [
                "scope.security-engineer"
              ],
              "status": "PARTIAL",
              "mappings": []
            },
            {
              "id": "owasp.outcome.risk-categories",
              "description": "Nhận diện nhóm rủi ro OWASP Top 10:2025 để ưu tiên rà soát.",
              "scopeOutcomeIds": [
                "scope.security-engineer"
              ],
              "status": "PARTIAL",
              "mappings": [
                {
                  "itemId": "appsec-owasp-top10",
                  "outcomeId": "owasp.outcome.risk-categories",
                  "coreIdeaIds": [
                    "owasp.risk-categories"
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
                "scope.security-engineer"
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
                "scope.security-engineer"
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
                "scope.security-engineer"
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
                "scope.security-engineer"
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
          "id": "devsecops-pipeline",
          "topic": "Tích hợp Bảo mật vào CI/CD: SAST, DAST, SCA và Quản lý Secret",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "devsecops.outcome.sca",
              "description": "Tự động chặn đứng quá trình build khi phát hiện một thư viện npm/maven/pip có lỗ hổng CVE mức độ Critical.",
              "scopeOutcomeIds": [
                "scope.security-engineer"
              ],
              "status": "PARTIAL",
              "mappings": []
            },
            {
              "id": "devsecops.outcome.secret-leak",
              "description": "Cài đặt pre-commit hook để ngăn chặn lập trình viên vô tình đẩy khóa bí mật lên repository công khai.",
              "scopeOutcomeIds": [
                "scope.security-engineer"
              ],
              "status": "PARTIAL",
              "mappings": []
            }
          ]
        }
      ]
    },
    "branches": []
  },
  {
    "id": "roadmap.system-architect",
    "slug": "system-architect",
    "title": "Kiến trúc sư phần mềm",
    "description": "Lộ trình đỉnh cao cho kỹ sư thiết kế hệ thống lớn: nguyên lý phân tán CAP, phân rã microservices theo Domain-Driven Design, kiến trúc hướng sự kiện (EDA) và giải pháp chịu lỗi.",
    "kind": "ROLE_BASED",
    "status": "PREVIEW",
    "scope": {
      "audience": "Người tự học có nền tảng theo prerequisite của roadmap.",
      "inScope": [
        "Kiến trúc sư phần mềm"
      ],
      "outOfScope": [],
      "entryAssumptions": [
        "Đọc scope và prerequisite trước khi chọn nhánh."
      ],
      "outcomes": [
        {
          "id": "scope.system-architect",
          "description": "Lộ trình đỉnh cao cho kỹ sư thiết kế hệ thống lớn: nguyên lý phân tán CAP, phân rã microservices theo Domain-Driven Design, kiến trúc hướng sự kiện (EDA) và giải pháp chịu lỗi."
        }
      ]
    },
    "groups": [
      {
        "id": "distributed-principles",
        "title": "Nguyên lý Hệ thống Phân tán",
        "order": 0
      },
      {
        "id": "microservices-ddd",
        "title": "Phân rã Dịch vụ và Thiết kế hướng Miền",
        "order": 1
      },
      {
        "id": "event-driven-scale",
        "title": "Kiến trúc Hướng sự kiện và Chịu tải cao",
        "order": 2
      }
    ],
    "placements": [
      {
        "id": "sa.p.principles",
        "itemId": "system-design-principles",
        "groupId": "distributed-principles",
        "order": 0,
        "importance": "REQUIRED",
        "context": "Mở rộng theo chiều ngang, định lý CAP và tính sẵn sàng cao."
      },
      {
        "id": "sa.p.lb-cache",
        "itemId": "load-balancing-caching",
        "groupId": "distributed-principles",
        "order": 1,
        "importance": "REQUIRED",
        "context": "Cân bằng tải L4/L7, CDN edge caching và vô hiệu hóa bộ đệm."
      },
      {
        "id": "sa.p.microservices",
        "itemId": "microservices-architecture",
        "groupId": "microservices-ddd",
        "order": 10,
        "importance": "REQUIRED",
        "context": "Phân rã dịch vụ theo Bounded Contexts và Database-per-service."
      },
      {
        "id": "sa.p.eda",
        "itemId": "event-driven-architecture",
        "groupId": "event-driven-scale",
        "order": 20,
        "importance": "REQUIRED",
        "context": "Transactional Outbox Pattern, CQRS và Idempotent Consumers."
      },
      {
        "id": "sa.p.resilience",
        "itemId": "backend-distributed-failures",
        "groupId": "event-driven-scale",
        "order": 21,
        "importance": "REQUIRED",
        "context": "Circuit Breaker, Bulkhead và chống sập đổ dây chuyền."
      }
    ],
    "choiceSets": [],
    "relations": [
      {
        "id": "sa.r.1",
        "fromPlacementId": "sa.p.principles",
        "toPlacementId": "sa.p.lb-cache",
        "type": "PREREQUISITE",
        "reason": "Hiểu nguyên lý phân tán trước khi thiết kế tầng cân bằng tải."
      },
      {
        "id": "sa.r.2",
        "fromPlacementId": "sa.p.principles",
        "toPlacementId": "sa.p.microservices",
        "type": "PREREQUISITE",
        "reason": "Nắm vững định lý CAP trước khi phân chia ranh giới dịch vụ."
      },
      {
        "id": "sa.r.3",
        "fromPlacementId": "sa.p.microservices",
        "toPlacementId": "sa.p.eda",
        "type": "PREREQUISITE",
        "reason": "Phân rã microservices trước khi thiết kế luồng sự kiện bất đồng bộ."
      },
      {
        "id": "sa.r.4",
        "fromPlacementId": "sa.p.eda",
        "toPlacementId": "sa.p.resilience",
        "type": "PREREQUISITE",
        "reason": "Thiết kế giao tiếp trước khi cài đặt các cơ chế phòng chống lỗi."
      }
    ],
    "links": [
      {
        "id": "link.0",
        "kind": "FURTHER_LEARNING",
        "targetRoadmapId": "roadmap.backend",
        "reason": "Xem cách các mẫu thiết kế kiến trúc được áp dụng thực tế ở backend."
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
                "scope.system-architect"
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
                "scope.system-architect"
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
                "scope.system-architect"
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
                "scope.system-architect"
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
          "id": "microservices-architecture",
          "topic": "Kiến trúc Microservices và Thiết kế hướng Miền (Domain-Driven Design)",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "microservices.outcome.boundaries",
              "description": "Phân rã nghiệp vụ phức tạp thành các dịch vụ có độ tự chủ cao, có thể phát triển và triển khai độc lập.",
              "scopeOutcomeIds": [
                "scope.system-architect"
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
                "scope.system-architect"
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
          "id": "event-driven-architecture",
          "topic": "Kiến trúc Hướng sự kiện: Transactional Outbox, CQRS và Idempotency",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "eda.outcome.outbox",
              "description": "Áp dụng Transactional Outbox Pattern để bảo đảm sự kiện luôn được phát đi một cách tin cậy sau khi giao dịch cơ sở dữ liệu thành công.",
              "scopeOutcomeIds": [
                "scope.system-architect"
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
                "scope.system-architect"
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
          "id": "backend-distributed-failures",
          "topic": "Timeout và lỗi phân tán",
          "importance": "REQUIRED",
          "status": "PARTIAL",
          "outcomes": [
            {
              "id": "backend-distributed-failures.outcome.timeout",
              "description": "Đặt timeout/deadline cho request và phân bổ thời gian còn lại cho dependency thay vì để một hop chờ vô hạn.",
              "scopeOutcomeIds": [
                "scope.system-architect"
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
                "scope.system-architect"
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
                "scope.system-architect"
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
                "scope.system-architect"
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
  }
];

export const ROLE_ROADMAPS: Roadmap[] = [...BASE_ROLE_ROADMAPS, ...EXPANDED_ROLE_ROADMAPS];

