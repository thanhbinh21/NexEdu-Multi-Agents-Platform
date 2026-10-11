import type { Roadmap } from '../../../packages/types/src/roadmap.js';

export const EXPANDED_ROLE_ROADMAPS: Roadmap[] = [
  {
    id: 'roadmap.devsecops',
    slug: 'devsecops',
    title: 'Kỹ sư DevSecOps',
    description: '[CANDIDATE] Lộ trình tích hợp an toàn thông tin vào quy trình phát triển và vận hành phần mềm: quản lý lỗ hổng mã nguồn SAST/DAST, bảo mật container, quản lý bí mật (Secrets Management) và tuân thủ hạ tầng dưới dạng mã.',
    kind: 'ROLE_BASED',
    status: 'DRAFT',
    scope: {
      audience: 'Người tự học có nền tảng theo prerequisite của roadmap.',
      inScope: ['Kỹ sư DevSecOps'],
      outOfScope: ['Candidate testing; chưa cam kết đủ coverage hoặc job-ready.'],
      entryAssumptions: ['Đọc scope và prerequisite trước khi chọn nhánh.'],
      outcomes: [
        {
          id: 'scope.devsecops',
          description: '[CANDIDATE] Lộ trình tích hợp an toàn thông tin vào quy trình phát triển và vận hành phần mềm: quản lý lỗ hổng mã nguồn SAST/DAST, bảo mật container, quản lý bí mật (Secrets Management) và tuân thủ hạ tầng dưới dạng mã.'
        }
      ]
    },
    groups: [
      { id: 'dso-foundations', title: 'Nguyên lý DevSecOps và Văn hóa Shifting Left', order: 0 },
      { id: 'dso-code-sec', title: 'Bảo mật Mã nguồn và Phụ thuộc (SAST & SCA)', order: 1 },
      { id: 'dso-container-pipe', title: 'Bảo mật Container và Pipeline CI/CD', order: 2 },
      { id: 'dso-iac-governance', title: 'Quản lý Bí mật và Tuân thủ Hạ tầng (IaC Security)', order: 3 }
    ],
    placements: [
      { id: 'dso.p.linux', itemId: 'linux-fundamentals', groupId: 'dso-foundations', order: 0, importance: 'REQUIRED', context: 'Nền tảng quyền hạn hệ điều hành Linux và tiến trình an toàn.' },
      { id: 'dso.p.git', itemId: 'git-github-workflow', groupId: 'dso-foundations', order: 1, importance: 'REQUIRED', context: 'Quy trình kiểm soát mã nguồn và kiểm toán commit.' },
      { id: 'dso.p.sec-fund', itemId: 'software-security-fundamentals', groupId: 'dso-foundations', order: 2, importance: 'REQUIRED', context: 'Mô hình đe dọa, nguyên lý đặc quyền tối thiểu và phòng thủ chiều sâu.' },
      { id: 'dso.p.owasp', itemId: 'appsec-owasp-top10', groupId: 'dso-code-sec', order: 10, importance: 'REQUIRED', context: 'Nhận diện và phòng chống 10 lỗ hổng bảo mật ứng dụng phổ biến nhất.' },
      { id: 'dso.p.cicd', itemId: 'cicd-fundamentals', groupId: 'dso-code-sec', order: 11, importance: 'REQUIRED', context: 'Tự động hóa kiểm tra mã nguồn trong luồng tích hợp liên tục.' },
      { id: 'dso.p.dk-sec', itemId: 'docker-security-best-practices', groupId: 'dso-container-pipe', order: 20, importance: 'REQUIRED', context: 'Đóng gói container an toàn, non-root và quét ảnh lỗ hổng.' },
      { id: 'dso.p.pipeline', itemId: 'devsecops-pipeline', groupId: 'dso-container-pipe', order: 21, importance: 'REQUIRED', context: 'Tích hợp các cổng quét an ninh tự động vào pipeline CI/CD.' },
      { id: 'dso.p.iac', itemId: 'infrastructure-as-code', groupId: 'dso-iac-governance', order: 30, importance: 'REQUIRED', context: 'Quản lý cấu hình hạ tầng bất biến và tuân thủ chính sách an ninh.' }
    ],
    choiceSets: [],
    branches: [],
    relations: [
      { id: 'dso.r.1', fromPlacementId: 'dso.p.linux', toPlacementId: 'dso.p.sec-fund', type: 'PREREQUISITE', reason: 'Hiểu bảo mật hệ điều hành trước khi áp dụng nguyên lý an ninh phần mềm.' },
      { id: 'dso.r.2', fromPlacementId: 'dso.p.git', toPlacementId: 'dso.p.cicd', type: 'PREREQUISITE', reason: 'Thành thạo Git trước khi xây dựng pipeline tự động hóa.' },
      { id: 'dso.r.3', fromPlacementId: 'dso.p.sec-fund', toPlacementId: 'dso.p.owasp', type: 'PREREQUISITE', reason: 'Nắm nguyên lý an ninh trước khi phân tích các mẫu tấn công OWASP.' },
      { id: 'dso.r.4', fromPlacementId: 'dso.p.cicd', toPlacementId: 'dso.p.pipeline', type: 'PREREQUISITE', reason: 'Hiểu CI/CD cơ bản trước khi nhúng các công cụ kiểm tra bảo mật.' },
      { id: 'dso.r.5', fromPlacementId: 'dso.p.owasp', toPlacementId: 'dso.p.pipeline', type: 'PREREQUISITE', reason: 'Biết các lỗ hổng cần quét trước khi thiết lập quy tắc chặn trên pipeline.' },
      { id: 'dso.r.6', fromPlacementId: 'dso.p.dk-sec', toPlacementId: 'dso.p.pipeline', type: 'RECOMMENDED_BEFORE', reason: 'Tối ưu bảo mật ảnh container trước khi tự động hóa deploy.' },
      { id: 'dso.r.7', fromPlacementId: 'dso.p.pipeline', toPlacementId: 'dso.p.iac', type: 'PREREQUISITE', reason: 'Bảo đảm pipeline an toàn trước khi tự động hóa hạ tầng đám mây.' }
    ],
    links: [
      { id: 'dso.link.1', kind: 'FURTHER_LEARNING', targetRoadmapId: 'roadmap.devops', reason: 'Tìm hiểu sâu hơn về quản trị hạ tầng Kubernetes và CI/CD nâng cao.' }
    ],
    coverageManifest: {
      benchmarks: [],
      requirements: [
        {
          id: 'devsecops-pipeline',
          topic: 'Pipeline DevSecOps và Tự động hóa An ninh',
          importance: 'REQUIRED',
          status: 'PARTIAL',
          outcomes: [
            { id: 'dso.out.1', description: 'Xây dựng pipeline quét an ninh tự động tích hợp SAST, SCA và DAST.', scopeOutcomeIds: ['scope.devsecops'], status: 'PARTIAL', mappings: [] }
          ]
        }
      ]
    }
  },
  {
    id: 'roadmap.data-analyst',
    slug: 'data-analyst',
    title: 'Chuyên viên Phân tích Dữ liệu',
    description: '[CANDIDATE] Lộ trình phân tích dữ liệu kinh doanh: trích xuất dữ liệu nâng cao với SQL, tư duy thống kê thực nghiệm, tiền xử lý và khám phá dữ liệu (EDA) với Python, mô hình hóa kho dữ liệu và trực quan hóa Dashboard.',
    kind: 'ROLE_BASED',
    status: 'DRAFT',
    scope: {
      audience: 'Người tự học có nền tảng theo prerequisite của roadmap.',
      inScope: ['Chuyên viên Phân tích Dữ liệu'],
      outOfScope: ['Candidate testing; chưa cam kết đủ coverage hoặc job-ready.'],
      entryAssumptions: ['Đọc scope và prerequisite trước khi chọn nhánh.'],
      outcomes: [
        {
          id: 'scope.data-analyst',
          description: '[CANDIDATE] Lộ trình phân tích dữ liệu kinh doanh: trích xuất dữ liệu nâng cao với SQL, tư duy thống kê thực nghiệm, tiền xử lý và khám phá dữ liệu (EDA) với Python, mô hình hóa kho dữ liệu và trực quan hóa Dashboard.'
        }
      ]
    },
    groups: [
      { id: 'da-sql-retrieval', title: 'Truy vấn và Trích xuất Dữ liệu với SQL', order: 0 },
      { id: 'da-statistical-thinking', title: 'Thống kê Thực nghiệm và Tư duy Định lượng', order: 1 },
      { id: 'da-python-eda', title: 'Khám phá và Trực quan hóa Dữ liệu với Python', order: 2 },
      { id: 'da-data-warehousing-bi', title: 'Kho Dữ liệu và Thiết kế Báo cáo Trực quan', order: 3 }
    ],
    placements: [
      { id: 'da.p.sql', itemId: 'sql', groupId: 'da-sql-retrieval', order: 0, importance: 'REQUIRED', context: 'Truy vấn bảng dữ liệu, lọc điều kiện, kết nối JOIN và tổng hợp dữ liệu.' },
      { id: 'da.p.sql-adv', itemId: 'sql-advanced-queries', groupId: 'da-sql-retrieval', order: 1, importance: 'REQUIRED', context: 'Sử dụng Window Functions và CTEs để tính toán chỉ số nghiệp vụ phức tạp.' },
      { id: 'da.p.stat', itemId: 'statistics-experimental-reasoning', groupId: 'da-statistical-thinking', order: 10, importance: 'REQUIRED', context: 'Tư duy thống kê mô tả, phân phối xác suất và kiểm định giả thuyết A/B test.' },
      { id: 'da.p.py', itemId: 'python-fundamentals', groupId: 'da-python-eda', order: 20, importance: 'REQUIRED', context: 'Ngôn ngữ lập trình xử lý bảng dữ liệu với cấu trúc mảng và từ điển.' },
      { id: 'da.p.eda', itemId: 'eda-visualization', groupId: 'da-python-eda', order: 21, importance: 'REQUIRED', context: 'Làm sạch dữ liệu, phát hiện ngoại lai và vẽ đồ thị phân tích khám phá.' },
      { id: 'da.p.dm', itemId: 'data-modeling-fundamentals', groupId: 'da-data-warehousing-bi', order: 30, importance: 'REQUIRED', context: 'Nguyên lý chuẩn hóa dữ liệu và thiết kế khóa quan hệ.' },
      { id: 'da.p.dwh', itemId: 'data-warehousing-modeling', groupId: 'da-data-warehousing-bi', order: 31, importance: 'REQUIRED', context: 'Mô hình hóa lược đồ hình sao (Star Schema), bảng Fact và Dimension.' }
    ],
    choiceSets: [],
    branches: [],
    relations: [
      { id: 'da.r.1', fromPlacementId: 'da.p.sql', toPlacementId: 'da.p.sql-adv', type: 'PREREQUISITE', reason: 'Nắm vững SQL cơ bản trước khi viết các hàm phân tích cửa sổ (Window functions).' },
      { id: 'da.r.2', fromPlacementId: 'da.p.stat', toPlacementId: 'da.p.eda', type: 'PREREQUISITE', reason: 'Hiểu các đại lượng thống kê trước khi trực quan hóa phân phối dữ liệu.' },
      { id: 'da.r.3', fromPlacementId: 'da.p.py', toPlacementId: 'da.p.eda', type: 'PREREQUISITE', reason: 'Thành thạo cú pháp Python trước khi dùng thư viện phân tích dữ liệu.' },
      { id: 'da.r.4', fromPlacementId: 'da.p.sql-adv', toPlacementId: 'da.p.dm', type: 'RECOMMENDED_BEFORE', reason: 'Hiểu cấu trúc truy vấn giúp thiết kế lược đồ dữ liệu hiệu quả hơn.' },
      { id: 'da.r.5', fromPlacementId: 'da.p.dm', toPlacementId: 'da.p.dwh', type: 'PREREQUISITE', reason: 'Hiểu mô hình dữ liệu quan hệ trước khi xây dựng kho dữ liệu đa chiều.' }
    ],
    links: [
      { id: 'da.link.1', kind: 'FURTHER_LEARNING', targetRoadmapId: 'roadmap.data-engineer', reason: 'Tìm hiểu cách xây dựng đường ống ETL và tự động hóa trích xuất dữ liệu.' }
    ],
    coverageManifest: {
      benchmarks: [],
      requirements: [
        {
          id: 'data-analysis-core',
          topic: 'Phân tích Khám phá và Báo cáo Trực quan',
          importance: 'REQUIRED',
          status: 'PARTIAL',
          outcomes: [
            { id: 'da.out.1', description: 'Trích xuất và trực quan hóa các chỉ số kinh doanh phục vụ ra quyết định.', scopeOutcomeIds: ['scope.data-analyst'], status: 'PARTIAL', mappings: [] }
          ]
        }
      ]
    }
  },
  {
    id: 'roadmap.mlops-engineer',
    slug: 'mlops-engineer',
    title: 'Kỹ sư MLOps',
    description: '[CANDIDATE] Lộ trình vận hành hệ thống học máy (Machine Learning Operations): tự động hóa pipeline CI/CD cho mô hình, quản lý vòng đời huấn luyện và phiên bản, đóng gói container phục vụ suy luận API và giám sát độ lệch dữ liệu sản xuất.',
    kind: 'ROLE_BASED',
    status: 'DRAFT',
    scope: {
      audience: 'Người tự học có nền tảng theo prerequisite của roadmap.',
      inScope: ['Kỹ sư MLOps'],
      outOfScope: ['Candidate testing; chưa cam kết đủ coverage hoặc job-ready.'],
      entryAssumptions: ['Đọc scope và prerequisite trước khi chọn nhánh.'],
      outcomes: [
        {
          id: 'scope.mlops-engineer',
          description: '[CANDIDATE] Lộ trình vận hành hệ thống học máy (Machine Learning Operations): tự động hóa pipeline CI/CD cho mô hình, quản lý vòng đời huấn luyện và phiên bản, đóng gói container phục vụ suy luận API và giám sát độ lệch dữ liệu sản xuất.'
        }
      ]
    },
    groups: [
      { id: 'mlops-ml-foundations', title: 'Nền tảng Học máy và Ngôn ngữ Lập trình', order: 0 },
      { id: 'mlops-pipeline-exp', title: 'Tự động hóa Huấn luyện và Quản lý Thí nghiệm', order: 1 },
      { id: 'mlops-container-serving', title: 'Đóng gói Container và Phục vụ Mô hình (Serving)', order: 2 },
      { id: 'mlops-monitoring-drift', title: 'Giám sát Độ lệch Dữ liệu và Khả năng Quan sát', order: 3 }
    ],
    placements: [
      { id: 'mlops.p.py', itemId: 'python-fundamentals', groupId: 'mlops-ml-foundations', order: 0, importance: 'REQUIRED', context: 'Ngôn ngữ chuẩn mực cho thuật toán học máy và kịch bản vận hành.' },
      { id: 'mlops.p.ml', itemId: 'machine-learning-fundamentals', groupId: 'mlops-ml-foundations', order: 1, importance: 'REQUIRED', context: 'Hiểu quy trình huấn luyện, đánh giá mô hình và hàm mất mát.' },
      { id: 'mlops.p.cicd', itemId: 'cicd-pipeline-design', groupId: 'mlops-pipeline-exp', order: 10, importance: 'REQUIRED', context: 'Thiết kế luồng tự động hóa kiểm thử mã nguồn và đóng gói artifacts.' },
      { id: 'mlops.p.lifecycle', itemId: 'mlops-lifecycle', groupId: 'mlops-pipeline-exp', order: 11, importance: 'REQUIRED', context: 'Quản lý phiên bản dữ liệu, tham số thí nghiệm và Model Registry.' },
      { id: 'mlops.p.dk', itemId: 'docker', groupId: 'mlops-container-serving', order: 20, importance: 'REQUIRED', context: 'Đóng gói môi trường thực thi và trọng số mô hình vào container.' },
      { id: 'mlops.p.k8s', itemId: 'kubernetes-fundamentals', groupId: 'mlops-container-serving', order: 21, importance: 'REQUIRED', context: 'Điều phối cụm máy chủ phục vụ suy luận có khả năng tự động mở rộng.' },
      { id: 'mlops.p.drift', itemId: 'mlops-monitoring-drift', groupId: 'mlops-monitoring-drift', order: 30, importance: 'REQUIRED', context: 'Phát hiện suy giảm độ chính xác và độ lệch phân phối dữ liệu (Data Drift).' },
      { id: 'mlops.p.obs', itemId: 'observability-performance-fundamentals', groupId: 'mlops-monitoring-drift', order: 31, importance: 'REQUIRED', context: 'Thu thập số liệu đo lường độ trễ suy luận và tỷ lệ lỗi hệ thống.' }
    ],
    choiceSets: [],
    branches: [],
    relations: [
      { id: 'mlops.r.1', fromPlacementId: 'mlops.p.py', toPlacementId: 'mlops.p.ml', type: 'PREREQUISITE', reason: 'Thành thạo Python trước khi huấn luyện mô hình học máy.' },
      { id: 'mlops.r.2', fromPlacementId: 'mlops.p.ml', toPlacementId: 'mlops.p.lifecycle', type: 'PREREQUISITE', reason: 'Hiểu các bước huấn luyện trước khi quản lý vòng đời mô hình.' },
      { id: 'mlops.r.3', fromPlacementId: 'mlops.p.dk', toPlacementId: 'mlops.p.k8s', type: 'PREREQUISITE', reason: 'Đóng gói container độc lập trước khi triển khai lên cụm Kubernetes.' },
      { id: 'mlops.r.4', fromPlacementId: 'mlops.p.cicd', toPlacementId: 'mlops.p.lifecycle', type: 'PREREQUISITE', reason: 'Nắm quy trình CI/CD trước khi tự động hóa pipeline huấn luyện lại.' },
      { id: 'mlops.r.5', fromPlacementId: 'mlops.p.lifecycle', toPlacementId: 'mlops.p.drift', type: 'PREREQUISITE', reason: 'Theo dõi mô hình sau khi đưa vào Registry và phục vụ sản xuất.' },
      { id: 'mlops.r.6', fromPlacementId: 'mlops.p.drift', toPlacementId: 'mlops.p.obs', type: 'RECOMMENDED_BEFORE', reason: 'Kết hợp giám sát dữ liệu học máy với hạ tầng quan sát hệ thống.' }
    ],
    links: [
      { id: 'mlops.link.1', kind: 'FURTHER_LEARNING', targetRoadmapId: 'roadmap.ai-ml-engineer', reason: 'Đào sâu vào kiến trúc mạng nơ-ron sâu và kỹ thuật xây dựng ứng dụng LLM/RAG.' }
    ],
    coverageManifest: {
      benchmarks: [],
      requirements: [
        {
          id: 'mlops-lifecycle-mgmt',
          topic: 'Vận hành và Giám sát Mô hình Học máy Sản xuất',
          importance: 'REQUIRED',
          status: 'PARTIAL',
          outcomes: [
            { id: 'mlops.out.1', description: 'Tự động hóa quy trình triển khai mô hình và kích hoạt huấn luyện lại khi có dữ liệu mới.', scopeOutcomeIds: ['scope.mlops-engineer'], status: 'PARTIAL', mappings: [] }
          ]
        }
      ]
    }
  },
  {
    id: 'roadmap.network-engineer',
    slug: 'network-engineer',
    title: 'Kỹ sư Mạng và Hạ tầng',
    description: '[CANDIDATE] Lộ trình kỹ sư mạng và hạ tầng kết nối: mô hình phân tầng OSI/TCP-IP, cấp phát địa chỉ IP/Subnetting, giao thức vận chuyển TCP/UDP, phân giải tên miền DNS, an toàn kết nối TLS và chẩn đoán luồng gói tin hệ điều hành.',
    kind: 'ROLE_BASED',
    status: 'DRAFT',
    scope: {
      audience: 'Người tự học có nền tảng theo prerequisite của roadmap.',
      inScope: ['Kỹ sư Mạng và Hạ tầng'],
      outOfScope: ['Candidate testing; chưa cam kết đủ coverage hoặc job-ready.'],
      entryAssumptions: ['Đọc scope và prerequisite trước khi chọn nhánh.'],
      outcomes: [
        {
          id: 'scope.network-engineer',
          description: '[CANDIDATE] Lộ trình kỹ sư mạng và hạ tầng kết nối: mô hình phân tầng OSI/TCP-IP, cấp phát địa chỉ IP/Subnetting, giao thức vận chuyển TCP/UDP, phân giải tên miền DNS, an toàn kết nối TLS và chẩn đoán luồng gói tin hệ điều hành.'
        }
      ]
    },
    groups: [
      { id: 'ne-layering', title: 'Mô hình Phân tầng và Định địa chỉ Mạng', order: 0 },
      { id: 'ne-transport', title: 'Giao thức Vận chuyển và Ứng dụng Web', order: 1 },
      { id: 'ne-security-tls', title: 'Bảo mật Kết nối và Chứng chỉ Số', order: 2 },
      { id: 'ne-traffic', title: 'Hạ tầng Trung gian và Định tuyến Nâng cao', order: 3 }
    ],
    placements: [
      { id: 'ne.p.linux', itemId: 'linux-fundamentals', groupId: 'ne-layering', order: 0, importance: 'REQUIRED', context: 'Sử dụng lệnh chẩn đoán mạng trên hệ điều hành Linux (ip, ss, tcpdump).' },
      { id: 'ne.p.net-fund', itemId: 'networking-fundamentals', groupId: 'ne-layering', order: 1, importance: 'REQUIRED', context: 'Mô hình phân tầng OSI, đóng gói dữ liệu và kiểm tra kết nối ping/traceroute.' },
      { id: 'ne.p.addr', itemId: 'network-addressing-routing', groupId: 'ne-layering', order: 2, importance: 'REQUIRED', context: 'Quy hoạch dải mạng IPv4/IPv6, mặt nạ mạng Subnet Mask và cổng mặc định.' },
      { id: 'ne.p.proto', itemId: 'network-protocols-core', groupId: 'ne-transport', order: 10, importance: 'REQUIRED', context: 'Bắt tay 3 bước TCP, kiểm soát luồng dữ liệu và sự khác biệt với UDP.' },
      { id: 'ne.p.dns', itemId: 'networking-dns-resolution', groupId: 'ne-transport', order: 11, importance: 'REQUIRED', context: 'Cây phân giải tên miền đệ quy, máy chủ DNS ủy quyền và các bản ghi A/CNAME.' },
      { id: 'ne.p.http', itemId: 'http-api-fundamentals', groupId: 'ne-transport', order: 12, importance: 'REQUIRED', context: 'Ngữ nghĩa yêu cầu HTTP, mã trạng thái và truyền tải ứng dụng web.' },
      { id: 'ne.p.tls', itemId: 'networking-tls-certificates', groupId: 'ne-security-tls', order: 20, importance: 'REQUIRED', context: 'Quá trình bắt tay mã hóa TLS 1.3, trao đổi khóa và chuỗi chứng chỉ số X.509.' },
      { id: 'ne.p.interm', itemId: 'networking-intermediaries', groupId: 'ne-traffic', order: 30, importance: 'REQUIRED', context: 'Hoạt động của Forward Proxy, Reverse Proxy và thiết bị cân bằng tải.' },
      { id: 'ne.p.lb', itemId: 'load-balancing-caching', groupId: 'ne-traffic', order: 31, importance: 'REQUIRED', context: 'Phân phối lưu lượng thông minh và cơ chế bộ nhớ đệm tại biên mạng.' }
    ],
    choiceSets: [],
    branches: [],
    relations: [
      { id: 'ne.r.1', fromPlacementId: 'ne.p.linux', toPlacementId: 'ne.p.net-fund', type: 'RECOMMENDED_BEFORE', reason: 'Làm quen với dòng lệnh hệ thống trước khi phân tích gói tin mạng.' },
      { id: 'ne.r.2', fromPlacementId: 'ne.p.net-fund', toPlacementId: 'ne.p.addr', type: 'PREREQUISITE', reason: 'Hiểu nguyên lý phân tầng trước khi tính toán chia mạng con Subnetting.' },
      { id: 'ne.r.3', fromPlacementId: 'ne.p.addr', toPlacementId: 'ne.p.proto', type: 'PREREQUISITE', reason: 'Nắm rõ địa chỉ IP trước khi phân tích tầng giao vận TCP/UDP.' },
      { id: 'ne.r.4', fromPlacementId: 'ne.p.proto', toPlacementId: 'ne.p.dns', type: 'PREREQUISITE', reason: 'Hiểu giao thức UDP/TCP trước khi tìm hiểu cơ chế truy vấn DNS.' },
      { id: 'ne.r.5', fromPlacementId: 'ne.p.dns', toPlacementId: 'ne.p.http', type: 'PREREQUISITE', reason: 'Phân giải được tên miền IP trước khi gửi gói tin HTTP.' },
      { id: 'ne.r.6', fromPlacementId: 'ne.p.http', toPlacementId: 'ne.p.tls', type: 'PREREQUISITE', reason: 'Hiểu luồng dữ liệu HTTP thuần trước khi kích hoạt bảo mật HTTPS/TLS.' },
      { id: 'ne.r.7', fromPlacementId: 'ne.p.tls', toPlacementId: 'ne.p.interm', type: 'PREREQUISITE', reason: 'Nắm cơ chế mã hóa đầu cuối trước khi cấu hình chấm dứt TLS tại Reverse Proxy.' },
      { id: 'ne.r.8', fromPlacementId: 'ne.p.interm', toPlacementId: 'ne.p.lb', type: 'PREREQUISITE', reason: 'Hiểu vai trò proxy trung gian trước khi triển khai cân bằng tải đa máy chủ.' }
    ],
    links: [
      { id: 'ne.link.1', kind: 'FURTHER_LEARNING', targetRoadmapId: 'roadmap.security-engineer', reason: 'Khám phá các kỹ thuật phòng thủ tường lửa và bảo mật hạ tầng mạng chuyên sâu.' }
    ],
    coverageManifest: {
      benchmarks: [],
      requirements: [
        {
          id: 'network-infrastructure-core',
          topic: 'Kiến trúc Mạng và Bảo mật Truyền thông',
          importance: 'REQUIRED',
          status: 'PARTIAL',
          outcomes: [
            { id: 'ne.out.1', description: 'Chẩn đoán và thiết kế hạ tầng mạng an toàn, tin cậy cho ứng dụng phân tán.', scopeOutcomeIds: ['scope.network-engineer'], status: 'PARTIAL', mappings: [] }
          ]
        }
      ]
    }
  },
  {
    id: 'roadmap.sre-engineer',
    slug: 'sre-engineer',
    title: 'Kỹ sư SRE',
    description: '[CANDIDATE] Lộ trình Kỹ sư Độ tin cậy Hệ thống (Site Reliability Engineering): thiết lập ngân sách lỗi và chỉ số SLO/SLI, quản trị hệ thống Linux nâng cao, tự động hóa hạ tầng Kubernetes, phân tích sự cố phân tán và kỹ thuật phục hồi sau thảm họa.',
    kind: 'ROLE_BASED',
    status: 'DRAFT',
    scope: {
      audience: 'Người tự học có nền tảng theo prerequisite của roadmap.',
      inScope: ['Kỹ sư SRE'],
      outOfScope: ['Candidate testing; chưa cam kết đủ coverage hoặc job-ready.'],
      entryAssumptions: ['Đọc scope và prerequisite trước khi chọn nhánh.'],
      outcomes: [
        {
          id: 'scope.sre-engineer',
          description: '[CANDIDATE] Lộ trình Kỹ sư Độ tin cậy Hệ thống (Site Reliability Engineering): thiết lập ngân sách lỗi và chỉ số SLO/SLI, quản trị hệ thống Linux nâng cao, tự động hóa hạ tầng Kubernetes, phân tích sự cố phân tán và kỹ thuật phục hồi sau thảm họa.'
        }
      ]
    },
    groups: [
      { id: 'sre-systems', title: 'Quản trị Hệ thống Linux và Mạng Căn bản', order: 0 },
      { id: 'sre-orchestration', title: 'Đóng gói và Điều phối Hệ thống Phân tán', order: 1 },
      { id: 'sre-observability-slo', title: 'Khả năng Quan sát, SLO và Quản trị Sự cố', order: 2 },
      { id: 'sre-resilience', title: 'Kỹ thuật Chịu lỗi và Tự động hóa Hạ tầng', order: 3 }
    ],
    placements: [
      { id: 'sre.p.linux', itemId: 'linux-system-administration', groupId: 'sre-systems', order: 0, importance: 'REQUIRED', context: 'Quản lý tài nguyên CPU/RAM, systemd services và nhật ký journalctl.' },
      { id: 'sre.p.net', itemId: 'networking-fundamentals', groupId: 'sre-systems', order: 1, importance: 'REQUIRED', context: 'Chẩn đoán độ trễ mạng và xác định điểm nghẽn kết nối máy chủ.' },
      { id: 'sre.p.dk', itemId: 'docker', groupId: 'sre-orchestration', order: 10, importance: 'REQUIRED', context: 'Đóng gói ứng dụng thành container chuẩn mực và giới hạn tài nguyên.' },
      { id: 'sre.p.k8s', itemId: 'kubernetes-fundamentals', groupId: 'sre-orchestration', order: 11, importance: 'REQUIRED', context: 'Quản trị Pod, tự động khởi động lại và cơ chế thăm dò tính sẵn sàng (Probes).' },
      { id: 'sre.p.obs', itemId: 'observability-performance-fundamentals', groupId: 'sre-observability-slo', order: 20, importance: 'REQUIRED', context: 'Thiết lập 4 tín hiệu vàng (Latency, Traffic, Errors, Saturation) và cảnh báo.' },
      { id: 'sre.p.dist', itemId: 'backend-distributed-failures', groupId: 'sre-resilience', order: 30, importance: 'REQUIRED', context: 'Thiết kế ngắt mạch (Circuit Breaker), phân bổ thời gian chờ (Deadline) và xử lý sự cố dây chuyền.' },
      { id: 'sre.p.iac', itemId: 'infrastructure-as-code', groupId: 'sre-resilience', order: 31, importance: 'REQUIRED', context: 'Tự động hóa triển khai hạ tầng lặp lại và đồng nhất.' },
      { id: 'sre.p.cicd', itemId: 'cicd-pipeline-design', groupId: 'sre-resilience', order: 32, importance: 'REQUIRED', context: 'Quy trình triển khai an toàn Canary/Blue-Green có khả năng hoàn tác tức thì.' }
    ],
    choiceSets: [],
    branches: [],
    relations: [
      { id: 'sre.r.1', fromPlacementId: 'sre.p.linux', toPlacementId: 'sre.p.dk', type: 'PREREQUISITE', reason: 'Nắm cơ chế nhân Linux (cgroups, namespaces) trước khi vận hành container.' },
      { id: 'sre.r.2', fromPlacementId: 'sre.p.dk', toPlacementId: 'sre.p.k8s', type: 'PREREQUISITE', reason: 'Thành thạo Docker trước khi điều phối trên cụm phân tán Kubernetes.' },
      { id: 'sre.r.3', fromPlacementId: 'sre.p.net', toPlacementId: 'sre.p.obs', type: 'PREREQUISITE', reason: 'Hiểu luồng mạng trước khi đo lường độ trễ và tỷ lệ lỗi dịch vụ.' },
      { id: 'sre.r.4', fromPlacementId: 'sre.p.obs', toPlacementId: 'sre.p.dist', type: 'PREREQUISITE', reason: 'Cần có số liệu quan sát để phát hiện và ngăn chặn sự cố dây chuyền.' },
      { id: 'sre.r.5', fromPlacementId: 'sre.p.k8s', toPlacementId: 'sre.p.dist', type: 'RECOMMENDED_BEFORE', reason: 'Hiểu hành vi cụm máy chủ giúp thiết kế cơ chế phục hồi chính xác.' },
      { id: 'sre.r.6', fromPlacementId: 'sre.p.iac', toPlacementId: 'sre.p.cicd', type: 'PREREQUISITE', reason: 'Chuẩn hóa mã hạ tầng trước khi tự động hóa quy trình phát hành.' }
    ],
    links: [
      { id: 'sre.link.1', kind: 'FURTHER_LEARNING', targetRoadmapId: 'roadmap.devops', reason: 'Khám phá các công cụ quản lý vòng đời phát triển phần mềm toàn diện.' }
    ],
    coverageManifest: {
      benchmarks: [],
      requirements: [
        {
          id: 'sre-reliability-core',
          topic: 'Đo lường SLO và Quản trị Độ tin cậy Hệ thống Phân tán',
          importance: 'REQUIRED',
          status: 'PARTIAL',
          outcomes: [
            { id: 'sre.out.1', description: 'Đảm bảo hệ thống vận hành đạt cam kết SLO và giảm thiểu tối đa thời gian gián đoạn.', scopeOutcomeIds: ['scope.sre-engineer'], status: 'PARTIAL', mappings: [] }
          ]
        }
      ]
    }
  },
  {
    id: 'roadmap.database-administrator',
    slug: 'database-administrator',
    title: 'Quản trị viên Cơ sở Dữ liệu (DBA)',
    description: '[CANDIDATE] Lộ trình quản trị cơ sở dữ liệu quan hệ chuyên sâu: thiết kế mô hình dữ liệu quan hệ, kiểm soát giao dịch ACID và mức cô lập dữ liệu, tối ưu hóa chỉ mục và kế hoạch thực thi, sao lưu phục hồi và quản trị động cơ lưu trữ PostgreSQL/MySQL.',
    kind: 'ROLE_BASED',
    status: 'DRAFT',
    scope: {
      audience: 'Người tự học có nền tảng theo prerequisite của roadmap.',
      inScope: ['Quản trị viên Cơ sở Dữ liệu (DBA)'],
      outOfScope: ['Candidate testing; chưa cam kết đủ coverage hoặc job-ready.'],
      entryAssumptions: ['Đọc scope và prerequisite trước khi chọn nhánh.'],
      outcomes: [
        {
          id: 'scope.database-administrator',
          description: '[CANDIDATE] Lộ trình quản trị cơ sở dữ liệu quan hệ chuyên sâu: thiết kế mô hình dữ liệu quan hệ, kiểm soát giao dịch ACID và mức cô lập dữ liệu, tối ưu hóa chỉ mục và kế hoạch thực thi, sao lưu phục hồi và quản trị động cơ lưu trữ PostgreSQL/MySQL.'
        }
      ]
    },
    groups: [
      { id: 'dba-rdbms-foundations', title: 'Mô hình Dữ liệu và Thiết kế Lược đồ', order: 0 },
      { id: 'dba-transactions', title: 'Giao dịch ACID và Cô lập Dữ liệu', order: 1 },
      { id: 'dba-performance', title: 'Chỉ mục và Tối ưu Hóa Kế hoạch Thực thi', order: 2 },
      { id: 'dba-administration', title: 'Quản trị Động cơ Lưu trữ và Độ tin cậy Hệ thống', order: 3 }
    ],
    placements: [
      { id: 'dba.p.sql', itemId: 'sql', groupId: 'dba-rdbms-foundations', order: 0, importance: 'REQUIRED', context: 'Ngôn ngữ truy vấn dữ liệu chuẩn và ràng buộc toàn vẹn cơ bản.' },
      { id: 'dba.p.dm', itemId: 'data-modeling-fundamentals', groupId: 'dba-rdbms-foundations', order: 1, importance: 'REQUIRED', context: 'Chuẩn hóa cơ sở dữ liệu từ 1NF đến BCNF và chiến lược phi chuẩn hóa có kiểm soát.' },
      { id: 'dba.p.schema', itemId: 'sql-schema-evolution', groupId: 'dba-rdbms-foundations', order: 2, importance: 'REQUIRED', context: 'Di chuyển lược đồ an toàn không gây khóa bảng (Zero-downtime migrations).' },
      { id: 'dba.p.tx', itemId: 'sql-transactions-acid', groupId: 'dba-transactions', order: 10, importance: 'REQUIRED', context: 'Các mức cô lập giao dịch Read Committed, Repeatable Read, Serializable và hiện tượng Phantom Read.' },
      { id: 'dba.p.idx', itemId: 'sql-indexing-query-plans', groupId: 'dba-performance', order: 20, importance: 'REQUIRED', context: 'Đọc và phân tích EXPLAIN ANALYZE, cấu trúc B-Tree và chỉ mục bao phủ (Covering Index).' },
      { id: 'dba.p.linux', itemId: 'linux-system-administration', groupId: 'dba-administration', order: 29, importance: 'REQUIRED', context: 'Giám sát I/O đĩa cứng, cấu hình swap và cấp phát bộ nhớ cho máy chủ cơ sở dữ liệu.' },
      { id: 'dba.p.pg', itemId: 'postgresql-advanced-types', groupId: 'dba-administration', order: 30, importance: 'REQUIRED', context: 'Quản trị PostgreSQL: kiểu dữ liệu JSONB, phân vùng bảng Partitioning và cấu hình bộ nhớ.' },
      { id: 'dba.p.mysql', itemId: 'mysql-innodb-engine', groupId: 'dba-administration', order: 31, importance: 'REQUIRED', context: 'Quản trị MySQL: Động cơ lưu trữ InnoDB, bộ đệm Buffer Pool và nhật ký Redo/Undo Log.' }
    ],
    choiceSets: [],
    branches: [],
    relations: [
      { id: 'dba.r.1', fromPlacementId: 'dba.p.sql', toPlacementId: 'dba.p.dm', type: 'PREREQUISITE', reason: 'Nắm vững cú pháp SQL trước khi thiết kế mô hình thực thể quan hệ.' },
      { id: 'dba.r.2', fromPlacementId: 'dba.p.dm', toPlacementId: 'dba.p.schema', type: 'PREREQUISITE', reason: 'Hiểu cấu trúc quan hệ trước khi lập kế hoạch thay đổi lược đồ sản xuất.' },
      { id: 'dba.r.3', fromPlacementId: 'dba.p.schema', toPlacementId: 'dba.p.tx', type: 'PREREQUISITE', reason: 'Bảo vệ tính toàn vẹn dữ liệu thông qua cơ chế giao dịch ACID.' },
      { id: 'dba.r.4', fromPlacementId: 'dba.p.tx', toPlacementId: 'dba.p.idx', type: 'PREREQUISITE', reason: 'Hiểu cơ chế khóa dòng trước khi tinh chỉnh kế hoạch thực thi câu lệnh.' },
      { id: 'dba.r.5', fromPlacementId: 'dba.p.idx', toPlacementId: 'dba.p.pg', type: 'PREREQUISITE', reason: 'Áp dụng phân tích chỉ mục vào quản trị thực tế động cơ PostgreSQL.' },
      { id: 'dba.r.6', fromPlacementId: 'dba.p.pg', toPlacementId: 'dba.p.mysql', type: 'RECOMMENDED_BEFORE', reason: 'Mở rộng kiến thức so sánh cơ chế lưu trữ giữa PostgreSQL và MySQL InnoDB.' },
      { id: 'dba.r.7', fromPlacementId: 'dba.p.linux', toPlacementId: 'dba.p.pg', type: 'RECOMMENDED_BEFORE', reason: 'Tối ưu hóa tham số nhân Linux để đạt hiệu năng I/O cơ sở dữ liệu tối đa.' }
    ],
    links: [
      { id: 'dba.link.1', kind: 'FURTHER_LEARNING', targetRoadmapId: 'roadmap.data-engineer', reason: 'Tìm hiểu cách xây dựng đường ống dữ liệu quy mô lớn từ cơ sở dữ liệu giao dịch.' }
    ],
    coverageManifest: {
      benchmarks: [],
      requirements: [
        {
          id: 'database-administration-core',
          topic: 'Quản trị và Tối ưu Hóa Hiệu năng Cơ sở Dữ liệu',
          importance: 'REQUIRED',
          status: 'PARTIAL',
          outcomes: [
            { id: 'dba.out.1', description: 'Đảm bảo cơ sở dữ liệu hoạt động ổn định, bảo toàn dữ liệu và tối ưu thời gian phản hồi.', scopeOutcomeIds: ['scope.database-administrator'], status: 'PARTIAL', mappings: [] }
          ]
        }
      ]
    }
  },
  {
    id: 'roadmap.api-designer',
    slug: 'api-designer',
    title: 'Kỹ sư Thiết kế và Phát triển API',
    description: '[CANDIDATE] Lộ trình thiết kế kiến trúc giao diện lập trình ứng dụng (API): nguyên tắc RESTful API, hợp đồng dữ liệu chuẩn hóa, xác thực và bảo mật truy cập OAuth/JWT, kiến trúc hướng sự kiện, nhất quán bộ nhớ đệm và kiểm thử tự động hợp đồng.',
    kind: 'ROLE_BASED',
    status: 'DRAFT',
    scope: {
      audience: 'Người tự học có nền tảng theo prerequisite của roadmap.',
      inScope: ['Kỹ sư Thiết kế và Phát triển API'],
      outOfScope: ['Candidate testing; chưa cam kết đủ coverage hoặc job-ready.'],
      entryAssumptions: ['Đọc scope và prerequisite trước khi chọn nhánh.'],
      outcomes: [
        {
          id: 'scope.api-designer',
          description: '[CANDIDATE] Lộ trình thiết kế kiến trúc giao diện lập trình ứng dụng (API): nguyên tắc RESTful API, hợp đồng dữ liệu chuẩn hóa, xác thực và bảo mật truy cập OAuth/JWT, kiến trúc hướng sự kiện, nhất quán bộ nhớ đệm và kiểm thử tự động hợp đồng.'
        }
      ]
    },
    groups: [
      { id: 'api-standards', title: 'Chuẩn mực Giao thức HTTP và RESTful', order: 0 },
      { id: 'api-security', title: 'Bảo mật, Xác thực và Kiểm soát Quyền truy cập', order: 1 },
      { id: 'api-events', title: 'Kiến trúc Hướng Sự kiện và Giao tiếp Bất đồng bộ', order: 2 },
      { id: 'api-testing-cache', title: 'Kiểm thử Hợp đồng, Bộ nhớ đệm và Giám sát API', order: 3 }
    ],
    placements: [
      { id: 'api.p.http', itemId: 'http-api-fundamentals', groupId: 'api-standards', order: 0, importance: 'REQUIRED', context: 'Thiết kế endpoint chuẩn REST, định dạng URI, phương thức HTTP và mã trạng thái chuẩn hóa.' },
      { id: 'api.p.dm', itemId: 'data-modeling-fundamentals', groupId: 'api-standards', order: 1, importance: 'REQUIRED', context: 'Thiết kế cấu trúc JSON Payload nhất quán, phân trang (Pagination) và xử lý lỗi đồng nhất.' },
      { id: 'api.p.sec', itemId: 'backend-api-security', groupId: 'api-security', order: 10, importance: 'REQUIRED', context: 'Bảo vệ API bằng JWT, xác thực OAuth2, phân quyền RBAC và giới hạn tần suất (Rate Limiting).' },
      { id: 'api.p.event', itemId: 'event-driven-architecture', groupId: 'api-events', order: 20, importance: 'REQUIRED', context: 'Thiết kế Webhooks, phát sự kiện bất đồng bộ và mẫu Transactional Outbox.' },
      { id: 'api.p.test', itemId: 'api-contract-testing', groupId: 'api-testing-cache', order: 30, importance: 'REQUIRED', context: 'Kiểm thử hợp đồng người tiêu dùng định hướng (Consumer-driven contract testing) với Pact.' },
      { id: 'api.p.cache', itemId: 'backend-cache-consistency', groupId: 'api-testing-cache', order: 31, importance: 'REQUIRED', context: 'Sử dụng tiêu đề HTTP Cache-Control, ETag và chiến lược vô hiệu hóa bộ nhớ đệm an toàn.' },
      { id: 'api.p.obs', itemId: 'observability-performance-fundamentals', groupId: 'api-testing-cache', order: 32, importance: 'REQUIRED', context: 'Theo dõi chỉ số API qua mã trạng thái, thời gian đáp ứng P99 và phân tán Trace ID.' }
    ],
    choiceSets: [],
    branches: [],
    relations: [
      { id: 'api.r.1', fromPlacementId: 'api.p.http', toPlacementId: 'api.p.sec', type: 'PREREQUISITE', reason: 'Hiểu giao thức HTTP trước khi áp dụng cơ chế xác thực và bảo mật.' },
      { id: 'api.r.2', fromPlacementId: 'api.p.sec', toPlacementId: 'api.p.test', type: 'PREREQUISITE', reason: 'Bảo vệ API an toàn trước khi viết bộ kiểm thử hợp đồng tự động.' },
      { id: 'api.r.3', fromPlacementId: 'api.p.http', toPlacementId: 'api.p.event', type: 'RECOMMENDED_BEFORE', reason: 'Nắm giao tiếp đồng bộ trước khi mở rộng sang kiến trúc hướng sự kiện bất đồng bộ.' },
      { id: 'api.r.4', fromPlacementId: 'api.p.sec', toPlacementId: 'api.p.cache', type: 'PREREQUISITE', reason: 'Bảo đảm dữ liệu nhạy cảm không bị lưu đệm sai đối tượng truy cập.' },
      { id: 'api.r.5', fromPlacementId: 'api.p.test', toPlacementId: 'api.p.obs', type: 'RECOMMENDED_BEFORE', reason: 'Kết hợp kiểm thử hợp đồng với hệ thống đo lường hiệu năng thực tế.' }
    ],
    links: [
      { id: 'api.link.1', kind: 'FURTHER_LEARNING', targetRoadmapId: 'roadmap.backend', reason: 'Tìm hiểu cách hiện thực hóa kiến trúc API với các framework Backend chuyên nghiệp.' }
    ],
    coverageManifest: {
      benchmarks: [],
      requirements: [
        {
          id: 'api-design-core',
          topic: 'Thiết kế Kiến trúc và Kiểm thử Hợp đồng API Chuẩn mực',
          importance: 'REQUIRED',
          status: 'PARTIAL',
          outcomes: [
            { id: 'api.out.1', description: 'Thiết kế và duy trì hệ thống API bảo mật, dễ mở rộng và kiểm thử tự động.', scopeOutcomeIds: ['scope.api-designer'], status: 'PARTIAL', mappings: [] }
          ]
        }
      ]
    }
  },
  {
    id: 'roadmap.android-developer',
    slug: 'android-developer',
    title: 'Lập trình viên Android',
    description: '[CANDIDATE] Lộ trình lập trình ứng dụng di động Android: lập trình hướng đối tượng với Java, kiến trúc component ứng dụng di động, kết nối mạng HTTP RESTful, lưu trữ dữ liệu an toàn và quy trình kiểm thử tự động.',
    kind: 'ROLE_BASED',
    status: 'DRAFT',
    scope: {
      audience: 'Người tự học có nền tảng theo prerequisite của roadmap.',
      inScope: ['Lập trình viên Android'],
      outOfScope: ['Candidate testing; chưa cam kết đủ coverage hoặc job-ready.'],
      entryAssumptions: ['Đọc scope và prerequisite trước khi chọn nhánh.'],
      outcomes: [
        {
          id: 'scope.android-developer',
          description: '[CANDIDATE] Lộ trình lập trình ứng dụng di động Android: lập trình hướng đối tượng với Java, kiến trúc component ứng dụng di động, kết nối mạng HTTP RESTful, lưu trữ dữ liệu an toàn và quy trình kiểm thử tự động.'
        }
      ]
    },
    groups: [
      { id: 'and-prog-foundations', title: 'Nền tảng Ngôn ngữ và Lập trình Căn bản', order: 0 },
      { id: 'and-runtime-components', title: 'Kiến trúc Ứng dụng Di động và Vòng đời', order: 1 },
      { id: 'and-networking-security', title: 'Kết nối Mạng HTTP và Bảo mật Dữ liệu', order: 2 },
      { id: 'and-quality-testing', title: 'Kiểm thử Tự động và Quản lý Phiên bản', order: 3 }
    ],
    placements: [
      { id: 'and.p.prog', itemId: 'programming-foundations', groupId: 'and-prog-foundations', order: 0, importance: 'REQUIRED', context: 'Tư duy thuật toán, cấu trúc dữ liệu mảng, danh sách và điều kiện.' },
      { id: 'and.p.java', itemId: 'java-fundamentals', groupId: 'and-prog-foundations', order: 1, importance: 'REQUIRED', context: 'Ngôn ngữ lập trình hướng đối tượng, lớp, kế thừa và quản lý bộ nhớ trên JVM.' },
      { id: 'and.p.git', itemId: 'git-github-workflow', groupId: 'and-prog-foundations', order: 2, importance: 'REQUIRED', context: 'Quản lý phiên bản mã nguồn, tạo nhánh tính năng và quy trình Pull Request.' },
      { id: 'and.p.mobile', itemId: 'mobile-cross-platform-core', groupId: 'and-runtime-components', order: 10, importance: 'REQUIRED', context: 'Vòng đời ứng dụng di động, điều hướng màn hình và quản lý trạng thái máy khách.' },
      { id: 'and.p.http', itemId: 'http-api-fundamentals', groupId: 'and-networking-security', order: 20, importance: 'REQUIRED', context: 'Giao tiếp mạng HTTP an toàn với máy chủ backend và phân tích cú pháp JSON.' },
      { id: 'and.p.sec', itemId: 'backend-api-security', groupId: 'and-networking-security', order: 21, importance: 'REQUIRED', context: 'Lưu trữ Token an toàn trong Keystore và bảo vệ dữ liệu nhạy cảm trên thiết bị.' },
      { id: 'and.p.test', itemId: 'software-testing', groupId: 'and-quality-testing', order: 30, importance: 'REQUIRED', context: 'Viết Unit test cho logic nghiệp vụ và kiểm thử tích hợp giao diện.' }
    ],
    choiceSets: [],
    branches: [],
    relations: [
      { id: 'and.r.1', fromPlacementId: 'and.p.prog', toPlacementId: 'and.p.java', type: 'PREREQUISITE', reason: 'Nắm tư duy lập trình trước khi học sâu vào ngôn ngữ Java.' },
      { id: 'and.r.2', fromPlacementId: 'and.p.java', toPlacementId: 'and.p.mobile', type: 'PREREQUISITE', reason: 'Thành thạo lập trình đối tượng trước khi xây dựng kiến trúc ứng dụng Android.' },
      { id: 'and.r.3', fromPlacementId: 'and.p.mobile', toPlacementId: 'and.p.http', type: 'PREREQUISITE', reason: 'Xây dựng giao diện cơ bản trước khi kết nối dữ liệu từ máy chủ API.' },
      { id: 'and.r.4', fromPlacementId: 'and.p.http', toPlacementId: 'and.p.sec', type: 'PREREQUISITE', reason: 'Hiểu truyền tải HTTP trước khi lưu trữ và quản lý token xác thực an toàn.' },
      { id: 'and.r.5', fromPlacementId: 'and.p.sec', toPlacementId: 'and.p.test', type: 'PREREQUISITE', reason: 'Bảo vệ luồng ứng dụng trước khi viết bộ kiểm thử tự động.' },
      { id: 'and.r.6', fromPlacementId: 'and.p.git', toPlacementId: 'and.p.mobile', type: 'RECOMMENDED_BEFORE', reason: 'Quản lý phiên bản mã nguồn ngay từ khi bắt đầu dự án ứng dụng.' }
    ],
    links: [
      { id: 'and.link.1', kind: 'FURTHER_LEARNING', targetRoadmapId: 'roadmap.mobile-developer', reason: 'Tìm hiểu thêm về phát triển ứng dụng di động đa nền tảng với React Native.' }
    ],
    coverageManifest: {
      benchmarks: [],
      requirements: [
        {
          id: 'android-development-core',
          topic: 'Phát triển Ứng dụng Di động Android An toàn và Ổn định',
          importance: 'REQUIRED',
          status: 'PARTIAL',
          outcomes: [
            { id: 'and.out.1', description: 'Xây dựng ứng dụng Android đáp ứng tiêu chuẩn giao diện mượt mà và kết nối an toàn.', scopeOutcomeIds: ['scope.android-developer'], status: 'PARTIAL', mappings: [] }
          ]
        }
      ]
    }
  },
  {
    id: 'roadmap.ios-developer',
    slug: 'ios-developer',
    title: 'Lập trình viên iOS',
    description: '[CANDIDATE] Lộ trình lập trình ứng dụng di động iOS: tư duy kiến trúc hướng đối tượng, kiến trúc ứng dụng di động, kết nối mạng API an toàn, xử lý dữ liệu và kiểm thử chất lượng mã nguồn.',
    kind: 'ROLE_BASED',
    status: 'DRAFT',
    scope: {
      audience: 'Người tự học có nền tảng theo prerequisite của roadmap.',
      inScope: ['Lập trình viên iOS'],
      outOfScope: ['Candidate testing; chưa cam kết đủ coverage hoặc job-ready.'],
      entryAssumptions: ['Đọc scope và prerequisite trước khi chọn nhánh.'],
      outcomes: [
        {
          id: 'scope.ios-developer',
          description: '[CANDIDATE] Lộ trình lập trình ứng dụng di động iOS: tư duy kiến trúc hướng đối tượng, kiến trúc ứng dụng di động, kết nối mạng API an toàn, xử lý dữ liệu và kiểm thử chất lượng mã nguồn.'
        }
      ]
    },
    groups: [
      { id: 'ios-programming-foundations', title: 'Nền tảng Lập trình và Cấu trúc Mã nguồn', order: 0 },
      { id: 'ios-app-architecture', title: 'Kiến trúc Ứng dụng Di động và Vòng đời', order: 1 },
      { id: 'ios-network-security', title: 'Giao tiếp Mạng và Bảo mật Dữ liệu Máy khách', order: 2 },
      { id: 'ios-testing-version-control', title: 'Kiểm thử Phần mềm và Quản lý Phiên bản', order: 3 }
    ],
    placements: [
      { id: 'ios.p.prog', itemId: 'programming-foundations', groupId: 'ios-programming-foundations', order: 0, importance: 'REQUIRED', context: 'Tư duy thuật toán, cấu trúc dữ liệu mảng, danh sách và phân nhánh logic.' },
      { id: 'ios.p.git', itemId: 'git-github-workflow', groupId: 'ios-programming-foundations', order: 1, importance: 'REQUIRED', context: 'Quản lý phiên bản mã nguồn chuyên nghiệp với Git và GitHub.' },
      { id: 'ios.p.mobile', itemId: 'mobile-cross-platform-core', groupId: 'ios-app-architecture', order: 10, importance: 'REQUIRED', context: 'Vòng đời ứng dụng di động iOS, điều hướng màn hình Navigation và giao diện danh sách.' },
      { id: 'ios.p.http', itemId: 'http-api-fundamentals', groupId: 'ios-network-security', order: 20, importance: 'REQUIRED', context: 'Kết nối mạng HTTP RESTful, xử lý bất đồng bộ và ánh xạ JSON payload.' },
      { id: 'ios.p.sec', itemId: 'backend-api-security', groupId: 'ios-network-security', order: 21, importance: 'REQUIRED', context: 'Lưu trữ thông tin xác thực an toàn trong Keychain và mã hóa dữ liệu cục bộ.' },
      { id: 'ios.p.test', itemId: 'software-testing', groupId: 'ios-testing-version-control', order: 30, importance: 'REQUIRED', context: 'Kiểm thử hộp trắng cho logic xử lý và đảm bảo ứng dụng không bị crash.' }
    ],
    choiceSets: [],
    branches: [],
    relations: [
      { id: 'ios.r.1', fromPlacementId: 'ios.p.prog', toPlacementId: 'ios.p.mobile', type: 'PREREQUISITE', reason: 'Nắm tư duy lập trình căn bản trước khi phát triển ứng dụng di động.' },
      { id: 'ios.r.2', fromPlacementId: 'ios.p.mobile', toPlacementId: 'ios.p.http', type: 'PREREQUISITE', reason: 'Hiểu cấu trúc giao diện trước khi tải và hiển thị dữ liệu từ máy chủ API.' },
      { id: 'ios.r.3', fromPlacementId: 'ios.p.http', toPlacementId: 'ios.p.sec', type: 'PREREQUISITE', reason: 'Hiểu cách truyền nhận token mạng trước khi lưu trữ bảo mật vào Keychain.' },
      { id: 'ios.r.4', fromPlacementId: 'ios.p.sec', toPlacementId: 'ios.p.test', type: 'PREREQUISITE', reason: 'Thiết kế luồng an toàn trước khi viết kiểm thử tự động.' },
      { id: 'ios.r.5', fromPlacementId: 'ios.p.git', toPlacementId: 'ios.p.mobile', type: 'RECOMMENDED_BEFORE', reason: 'Quản lý mã nguồn theo phiên bản ngay từ giai đoạn khởi tạo ứng dụng.' }
    ],
    links: [
      { id: 'ios.link.1', kind: 'FURTHER_LEARNING', targetRoadmapId: 'roadmap.mobile-developer', reason: 'Tìm hiểu thêm về lập trình ứng dụng di động đa nền tảng.' }
    ],
    coverageManifest: {
      benchmarks: [],
      requirements: [
        {
          id: 'ios-development-core',
          topic: 'Phát triển Ứng dụng Di động iOS Hiện đại',
          importance: 'REQUIRED',
          status: 'PARTIAL',
          outcomes: [
            { id: 'ios.out.1', description: 'Xây dựng ứng dụng iOS tuân thủ hướng dẫn thiết kế Human Interface Guidelines và bảo mật.', scopeOutcomeIds: ['scope.ios-developer'], status: 'PARTIAL', mappings: [] }
          ]
        }
      ]
    }
  },
  {
    id: 'roadmap.blockchain-developer',
    slug: 'blockchain-developer',
    title: 'Lập trình viên Blockchain',
    description: '[CANDIDATE] Lộ trình phát triển ứng dụng phi tập trung (Web3/Blockchain): mật mã học nền tảng (hashing, chữ ký khóa công khai), hệ thống phân tán chịu lỗi, bảo mật ứng dụng và lập trình client-side tích hợp.',
    kind: 'ROLE_BASED',
    status: 'DRAFT',
    scope: {
      audience: 'Người tự học có nền tảng theo prerequisite của roadmap.',
      inScope: ['Lập trình viên Blockchain'],
      outOfScope: ['Candidate testing; chưa cam kết đủ coverage hoặc job-ready.'],
      entryAssumptions: ['Đọc scope và prerequisite trước khi chọn nhánh.'],
      outcomes: [
        {
          id: 'scope.blockchain-developer',
          description: '[CANDIDATE] Lộ trình phát triển ứng dụng phi tập trung (Web3/Blockchain): mật mã học nền tảng (hashing, chữ ký khóa công khai), hệ thống phân tán chịu lỗi, bảo mật ứng dụng và lập trình client-side tích hợp.'
        }
      ]
    },
    groups: [
      { id: 'bc-crypto-foundations', title: 'Mật mã học Căn bản và Cấu trúc Dữ liệu Bất biến', order: 0 },
      { id: 'bc-distributed-consensus', title: 'Hệ thống Phân tán và Cơ chế Đồng thuận', order: 1 },
      { id: 'bc-client-contract', title: 'Lập trình Tích hợp và Tương tác Phi tập trung', order: 2 },
      { id: 'bc-security-audit', title: 'Bảo mật Ứng dụng và Quản lý Phiên bản', order: 3 }
    ],
    placements: [
      { id: 'bc.p.crypto', itemId: 'cryptography-foundations', groupId: 'bc-crypto-foundations', order: 0, importance: 'REQUIRED', context: 'Hàm băm mật mã SHA-256, cây Merkle Tree và cặp khóa bất đối xứng Elliptic Curve.' },
      { id: 'bc.p.sec-fund', itemId: 'software-security-fundamentals', groupId: 'bc-crypto-foundations', order: 1, importance: 'REQUIRED', context: 'Phòng ngừa các mẫu lỗ hổng kinh điển: Reentrancy, tràn số và tấn công thao túng giá.' },
      { id: 'bc.p.git', itemId: 'git-github-workflow', groupId: 'bc-crypto-foundations', order: 2, importance: 'REQUIRED', context: 'Kiểm toán mã nguồn mở và lưu trữ phiên bản hợp đồng thông minh.' },
      { id: 'bc.p.dist', itemId: 'backend-distributed-failures', groupId: 'bc-distributed-consensus', order: 10, importance: 'REQUIRED', context: 'Bài toán các vị tướng Byzantine, phân vùng mạng và cơ chế đồng thuận phân tán.' },
      { id: 'bc.p.js', itemId: 'javascript-fundamentals', groupId: 'bc-client-contract', order: 20, importance: 'REQUIRED', context: 'Ngôn ngữ lập trình máy khách tương tác với ví điện tử Web3 và RPC Node.' },
      { id: 'bc.p.api-sec', itemId: 'backend-api-security', groupId: 'bc-security-audit', order: 30, importance: 'REQUIRED', context: 'Ký số giao dịch ngoài chuỗi (Off-chain signing) và bảo vệ khóa riêng tư (Private Key).' }
    ],
    choiceSets: [],
    branches: [],
    relations: [
      { id: 'bc.r.1', fromPlacementId: 'bc.p.crypto', toPlacementId: 'bc.p.dist', type: 'PREREQUISITE', reason: 'Hiểu cấu trúc dữ liệu mật mã trước khi phân tích cơ chế đồng thuận phân tán.' },
      { id: 'bc.r.2', fromPlacementId: 'bc.p.dist', toPlacementId: 'bc.p.api-sec', type: 'RECOMMENDED_BEFORE', reason: 'Hiểu mô hình phân tán trước khi xem xét cơ chế ký và gửi giao dịch.' },
      { id: 'bc.r.3', fromPlacementId: 'bc.p.js', toPlacementId: 'bc.p.api-sec', type: 'PREREQUISITE', reason: 'Thành thạo JavaScript trước khi xây dựng logic ký số giao dịch Web3.' },
      { id: 'bc.r.4', fromPlacementId: 'bc.p.sec-fund', toPlacementId: 'bc.p.api-sec', type: 'PREREQUISITE', reason: 'Nắm chắc nguyên lý an ninh trước khi quản lý khóa riêng tư người dùng.' },
      { id: 'bc.r.5', fromPlacementId: 'bc.p.git', toPlacementId: 'bc.p.js', type: 'RECOMMENDED_BEFORE', reason: 'Quản lý phiên bản mã nguồn trước khi tích hợp ứng dụng phi tập trung.' }
    ],
    links: [
      { id: 'bc.link.1', kind: 'FURTHER_LEARNING', targetRoadmapId: 'roadmap.security-engineer', reason: 'Nâng cao kỹ năng kiểm toán an ninh và phòng chống tấn công khai thác lỗ hổng.' }
    ],
    coverageManifest: {
      benchmarks: [],
      requirements: [
        {
          id: 'blockchain-architecture-core',
          topic: 'Kiến trúc Blockchain và Mật mã học Phân tán',
          importance: 'REQUIRED',
          status: 'PARTIAL',
          outcomes: [
            { id: 'bc.out.1', description: 'Xây dựng và bảo mật ứng dụng tương tác trên nền tảng sổ cái phân tán.', scopeOutcomeIds: ['scope.blockchain-developer'], status: 'PARTIAL', mappings: [] }
          ]
        }
      ]
    }
  },
  {
    id: 'roadmap.embedded-systems',
    slug: 'embedded-systems',
    title: 'Kỹ sư Hệ thống Nhúng và IoT',
    description: '[CANDIDATE] Lộ trình phát triển hệ thống nhúng và thiết bị IoT: lập trình C++ hiện đại, quản lý cấp phát bộ nhớ thủ công và con trỏ, hệ điều hành Linux nhúng và các giao thức mạng giao tiếp phần cứng.',
    kind: 'ROLE_BASED',
    status: 'DRAFT',
    scope: {
      audience: 'Người tự học có nền tảng theo prerequisite của roadmap.',
      inScope: ['Kỹ sư Hệ thống Nhúng và IoT'],
      outOfScope: ['Candidate testing; chưa cam kết đủ coverage hoặc job-ready.'],
      entryAssumptions: ['Đọc scope và prerequisite trước khi chọn nhánh.'],
      outcomes: [
        {
          id: 'scope.embedded-systems',
          description: '[CANDIDATE] Lộ trình phát triển hệ thống nhúng và thiết bị IoT: lập trình C++ hiện đại, quản lý cấp phát bộ nhớ thủ công và con trỏ, hệ điều hành Linux nhúng và các giao thức mạng giao tiếp phần cứng.'
        }
      ]
    },
    groups: [
      { id: 'emb-programming', title: 'Ngôn ngữ C++ và Quản lý Bộ nhớ Cấp thấp', order: 0 },
      { id: 'emb-memory-management', title: 'Con trỏ, Cấp phát Động và Tối ưu Tài nguyên', order: 1 },
      { id: 'emb-os-kernel', title: 'Hệ điều hành Linux và Tương tác Phần cứng', order: 2 },
      { id: 'emb-communication-proto', title: 'Giao thức Truyền thông và Kết nối Mạng', order: 3 }
    ],
    placements: [
      { id: 'emb.p.prog', itemId: 'programming-foundations', groupId: 'emb-programming', order: 0, importance: 'REQUIRED', context: 'Tư duy thuật toán, cấu trúc kiểu dữ liệu cơ bản và vòng lặp tối ưu.' },
      { id: 'emb.p.cpp', itemId: 'cpp-modern-features', groupId: 'emb-programming', order: 1, importance: 'REQUIRED', context: 'Ngôn ngữ C++ hiện đại: cấu trúc Struct/Class, RAII và Smart Pointers.' },
      { id: 'emb.p.mem', itemId: 'cpp-memory-management', groupId: 'emb-memory-management', order: 10, importance: 'REQUIRED', context: 'Quản lý bộ nhớ Stack vs Heap, căn chỉnh bộ nhớ (Memory Alignment) và tránh rò rỉ.' },
      { id: 'emb.p.linux', itemId: 'linux-fundamentals', groupId: 'emb-os-kernel', order: 20, importance: 'REQUIRED', context: 'Hệ điều hành Linux nhúng: tương tác thiết bị qua file /dev, sysfs và tín hiệu POSIX.' },
      { id: 'emb.p.proto', itemId: 'network-protocols-core', groupId: 'emb-communication-proto', order: 30, importance: 'REQUIRED', context: 'Giao thức truyền thông socket TCP/UDP và truyền tải gói tin nối tiếp.' }
    ],
    choiceSets: [],
    branches: [],
    relations: [
      { id: 'emb.r.1', fromPlacementId: 'emb.p.prog', toPlacementId: 'emb.p.cpp', type: 'PREREQUISITE', reason: 'Hiểu nền tảng lập trình trước khi tiếp cận cú pháp và mô hình C++.' },
      { id: 'emb.r.2', fromPlacementId: 'emb.p.cpp', toPlacementId: 'emb.p.mem', type: 'PREREQUISITE', reason: 'Nắm vững C++ trước khi trực tiếp quản lý con trỏ và vùng nhớ heap.' },
      { id: 'emb.r.3', fromPlacementId: 'emb.p.mem', toPlacementId: 'emb.p.linux', type: 'RECOMMENDED_BEFORE', reason: 'Hiểu quản lý bộ nhớ giúp viết mã tương tác nhân Linux an toàn.' },
      { id: 'emb.r.4', fromPlacementId: 'emb.p.linux', toPlacementId: 'emb.p.proto', type: 'PREREQUISITE', reason: 'Sử dụng hệ điều hành để lập trình giao tiếp mạng qua Socket mạng.' }
    ],
    links: [
      { id: 'emb.link.1', kind: 'FURTHER_LEARNING', targetRoadmapId: 'roadmap.network-engineer', reason: 'Khám phá sâu hơn về kiến trúc định tuyến và an toàn truyền thông mạng.' }
    ],
    coverageManifest: {
      benchmarks: [],
      requirements: [
        {
          id: 'embedded-systems-core',
          topic: 'Lập trình Nhúng C++ và Hệ thống Thời gian thực',
          importance: 'REQUIRED',
          status: 'PARTIAL',
          outcomes: [
            { id: 'emb.out.1', description: 'Phát triển phần mềm nhúng tối ưu dung lượng bộ nhớ và đảm bảo độ trễ thời gian thực.', scopeOutcomeIds: ['scope.embedded-systems'], status: 'PARTIAL', mappings: [] }
          ]
        }
      ]
    }
  },
  {
    id: 'roadmap.game-developer',
    slug: 'game-developer',
    title: 'Lập trình viên Trò chơi Điện tử',
    description: '[CANDIDATE] Lộ trình phát triển trò chơi điện tử: lập trình hướng đối tượng với C#/C++, quản lý bộ nhớ và tối ưu hiệu năng render thời gian thực, lập trình đa luồng bất đồng bộ và kiểm thử vòng đời trò chơi.',
    kind: 'ROLE_BASED',
    status: 'DRAFT',
    scope: {
      audience: 'Người tự học có nền tảng theo prerequisite của roadmap.',
      inScope: ['Lập trình viên Trò chơi Điện tử'],
      outOfScope: ['Candidate testing; chưa cam kết đủ coverage hoặc job-ready.'],
      entryAssumptions: ['Đọc scope và prerequisite trước khi chọn nhánh.'],
      outcomes: [
        {
          id: 'scope.game-developer',
          description: '[CANDIDATE] Lộ trình phát triển trò chơi điện tử: lập trình hướng đối tượng với C#/C++, quản lý bộ nhớ và tối ưu hiệu năng render thời gian thực, lập trình đa luồng bất đồng bộ và kiểm thử vòng đời trò chơi.'
        }
      ]
    },
    groups: [
      { id: 'game-programming-core', title: 'Nền tảng Lập trình Hướng đối tượng', order: 0 },
      { id: 'game-memory-perf', title: 'Quản lý Bộ nhớ Cấp thấp và Tối ưu Đồ họa', order: 1 },
      { id: 'game-concurrency', title: 'Lập trình Đa luồng và Xử lý Đồng thời', order: 2 },
      { id: 'game-testing-lifecycle', title: 'Kiểm thử Phần mềm và Đảm bảo Tính ổn định', order: 3 }
    ],
    placements: [
      { id: 'game.p.prog', itemId: 'programming-foundations', groupId: 'game-programming-core', order: 0, importance: 'REQUIRED', context: 'Tư duy thuật toán, cấu trúc dữ liệu và toán học vector cơ bản.' },
      { id: 'game.p.cs', itemId: 'csharp-language-fundamentals', groupId: 'game-programming-core', order: 1, importance: 'REQUIRED', context: 'Ngôn ngữ C#: Lập trình hướng đối tượng, quản lý bộ nhớ và generics.' },
      { id: 'game.p.cpp', itemId: 'cpp-modern-features', groupId: 'game-memory-perf', order: 10, importance: 'REQUIRED', context: 'Ngôn ngữ C++: Tối ưu hiệu năng vòng lặp trò chơi (Game loop) và con trỏ.' },
      { id: 'game.p.mem', itemId: 'cpp-memory-management', groupId: 'game-memory-perf', order: 11, importance: 'REQUIRED', context: 'Tránh thu gom rác (Garbage Collection spikes) bằng kỹ thuật Object Pooling.' },
      { id: 'game.p.async', itemId: 'csharp-async-threading', groupId: 'game-concurrency', order: 20, importance: 'REQUIRED', context: 'Xử lý tải tài nguyên bất đồng bộ trong background thread tránh giật khung hình.' },
      { id: 'game.p.test', itemId: 'software-testing', groupId: 'game-testing-lifecycle', order: 30, importance: 'REQUIRED', context: 'Kiểm thử tự động logic va chạm, tính điểm và tính toàn vẹn trạng thái game.' }
    ],
    choiceSets: [],
    branches: [],
    relations: [
      { id: 'game.r.1', fromPlacementId: 'game.p.prog', toPlacementId: 'game.p.cs', type: 'PREREQUISITE', reason: 'Nắm tư duy lập trình trước khi học sâu vào ngôn ngữ C#.' },
      { id: 'game.r.2', fromPlacementId: 'game.p.prog', toPlacementId: 'game.p.cpp', type: 'PREREQUISITE', reason: 'Hiểu nền tảng giải thuật trước khi học lập trình hệ thống C++.' },
      { id: 'game.r.3', fromPlacementId: 'game.p.cpp', toPlacementId: 'game.p.mem', type: 'PREREQUISITE', reason: 'Thành thạo cú pháp C++ trước khi quản lý cấp phát bộ nhớ thủ công.' },
      { id: 'game.r.4', fromPlacementId: 'game.p.cs', toPlacementId: 'game.p.async', type: 'PREREQUISITE', reason: 'Hiểu cấu trúc C# trước khi lập trình xử lý đa nhiệm bất đồng bộ.' },
      { id: 'game.r.5', fromPlacementId: 'game.p.async', toPlacementId: 'game.p.test', type: 'RECOMMENDED_BEFORE', reason: 'Kiểm thử kỹ lưỡng các tác vụ bất đồng bộ để tránh lỗi tranh chấp luồng (Race conditions).' }
    ],
    links: [
      { id: 'game.link.1', kind: 'FURTHER_LEARNING', targetRoadmapId: 'roadmap.system-architect', reason: 'Tìm hiểu cách thiết kế kiến trúc máy chủ trò chơi trực tuyến chịu tải cao.' }
    ],
    coverageManifest: {
      benchmarks: [],
      requirements: [
        {
          id: 'game-development-core',
          topic: 'Lập trình Động cơ và Tối ưu Khung hình Trò chơi',
          importance: 'REQUIRED',
          status: 'PARTIAL',
          outcomes: [
            { id: 'game.out.1', description: 'Phát triển logic trò chơi vận hành mượt mà ở tốc độ 60fps và quản lý tài nguyên tối ưu.', scopeOutcomeIds: ['scope.game-developer'], status: 'PARTIAL', mappings: [] }
          ]
        }
      ]
    }
  },
  {
    id: 'roadmap.bi-analyst',
    slug: 'bi-analyst',
    title: 'Chuyên viên Phân tích BI',
    description: '[CANDIDATE] Lộ trình chuyên viên Phân tích Nghiệp vụ Thông minh (Business Intelligence): thiết kế mô hình dữ liệu quan hệ và đa chiều (Star Schema), xử lý câu lệnh SQL phân tích phức tạp, xây dựng kho dữ liệu và trực quan hóa số liệu phân tích.',
    kind: 'ROLE_BASED',
    status: 'DRAFT',
    scope: {
      audience: 'Người tự học có nền tảng theo prerequisite của roadmap.',
      inScope: ['Chuyên viên Phân tích BI'],
      outOfScope: ['Candidate testing; chưa cam kết đủ coverage hoặc job-ready.'],
      entryAssumptions: ['Đọc scope và prerequisite trước khi chọn nhánh.'],
      outcomes: [
        {
          id: 'scope.bi-analyst',
          description: '[CANDIDATE] Lộ trình chuyên viên Phân tích Nghiệp vụ Thông minh (Business Intelligence): thiết kế mô hình dữ liệu quan hệ và đa chiều (Star Schema), xử lý câu lệnh SQL phân tích phức tạp, xây dựng kho dữ liệu và trực quan hóa số liệu phân tích.'
        }
      ]
    },
    groups: [
      { id: 'bi-sql-core', title: 'Truy vấn và Xử lý Dữ liệu SQL Nâng cao', order: 0 },
      { id: 'bi-data-modeling', title: 'Mô hình Hóa Dữ liệu Quan hệ và Đa chiều', order: 1 },
      { id: 'bi-warehousing', title: 'Kho Dữ liệu Doanh nghiệp và Thiết kế Lược đồ', order: 2 },
      { id: 'bi-eda-reporting', title: 'Phân tích Khám phá và Trực quan hóa Báo cáo', order: 3 }
    ],
    placements: [
      { id: 'bi.p.sql', itemId: 'sql', groupId: 'bi-sql-core', order: 0, importance: 'REQUIRED', context: 'Truy vấn cơ bản, hàm tổng hợp và nhóm dữ liệu GROUP BY.' },
      { id: 'bi.p.sql-adv', itemId: 'sql-advanced-queries', groupId: 'bi-sql-core', order: 1, importance: 'REQUIRED', context: 'Sử dụng Window Functions tính toán lũy kế (Running totals) và xếp hạng (Ranking).' },
      { id: 'bi.p.dm', itemId: 'data-modeling-fundamentals', groupId: 'bi-data-modeling', order: 10, importance: 'REQUIRED', context: 'Mô hình hóa quan hệ thực thể, ràng buộc khóa chính và khóa ngoại.' },
      { id: 'bi.p.dwh', itemId: 'data-warehousing-modeling', groupId: 'bi-warehousing', order: 20, importance: 'REQUIRED', context: 'Thiết kế lược đồ hình sao (Star Schema), phân biệt bảng Fact và Dimension.' },
      { id: 'bi.p.stat', itemId: 'statistics-experimental-reasoning', groupId: 'bi-eda-reporting', order: 30, importance: 'REQUIRED', context: 'Phương pháp phân tích tương quan và tư duy đánh giá chỉ số hiệu năng (KPI).' },
      { id: 'bi.p.eda', itemId: 'eda-visualization', groupId: 'bi-eda-reporting', order: 31, importance: 'REQUIRED', context: 'Thiết kế bảng điều khiển trực quan sinh động và trực giác cho người dùng kinh doanh.' }
    ],
    choiceSets: [],
    branches: [],
    relations: [
      { id: 'bi.r.1', fromPlacementId: 'bi.p.sql', toPlacementId: 'bi.p.sql-adv', type: 'PREREQUISITE', reason: 'Nắm chắc SQL cơ bản trước khi viết các biểu thức phân tích nâng cao.' },
      { id: 'bi.r.2', fromPlacementId: 'bi.p.sql-adv', toPlacementId: 'bi.p.dm', type: 'PREREQUISITE', reason: 'Hiểu cấu trúc truy vấn giúp thiết kế mô hình dữ liệu chính xác.' },
      { id: 'bi.r.3', fromPlacementId: 'bi.p.dm', toPlacementId: 'bi.p.dwh', type: 'PREREQUISITE', reason: 'Chuẩn hóa dữ liệu trước khi chuyển đổi sang mô hình kho dữ liệu đa chiều.' },
      { id: 'bi.r.4', fromPlacementId: 'bi.p.stat', toPlacementId: 'bi.p.eda', type: 'PREREQUISITE', reason: 'Hiểu ý nghĩa thống kê các chỉ số trước khi trực quan hóa lên biểu đồ.' },
      { id: 'bi.r.5', fromPlacementId: 'bi.p.dwh', toPlacementId: 'bi.p.eda', type: 'RECOMMENDED_BEFORE', reason: 'Có kho dữ liệu đa chiều chuẩn mực giúp xây dựng Dashboard báo cáo nhanh chóng.' }
    ],
    links: [
      { id: 'bi.link.1', kind: 'FURTHER_LEARNING', targetRoadmapId: 'roadmap.data-analyst', reason: 'Tìm hiểu cách sử dụng Python để mở rộng khả năng phân tích nâng cao.' }
    ],
    coverageManifest: {
      benchmarks: [],
      requirements: [
        {
          id: 'business-intelligence-core',
          topic: 'Thiết kế Kho Dữ liệu và Trực quan hóa Báo cáo BI',
          importance: 'REQUIRED',
          status: 'PARTIAL',
          outcomes: [
            { id: 'bi.out.1', description: 'Xây dựng kho dữ liệu đa chiều và báo cáo quản trị hỗ trợ ra quyết định kinh doanh.', scopeOutcomeIds: ['scope.bi-analyst'], status: 'PARTIAL', mappings: [] }
          ]
        }
      ]
    }
  },
  {
    id: 'roadmap.ai-red-teaming',
    slug: 'ai-red-teaming',
    title: 'Kỹ sư AI Red Teaming',
    description: '[CANDIDATE] Lộ trình kiểm thử bảo mật và an toàn cho mô hình Trí tuệ Nhân tạo: phân tích lỗ hổng mô hình ngôn ngữ lớn (LLM), tấn công Prompt Injection, kỹ thuật Jailbreaking, đánh giá rủi ro hệ thống RAG và thiết lập hàng rào bảo vệ (Guardrails).',
    kind: 'ROLE_BASED',
    status: 'DRAFT',
    scope: {
      audience: 'Người tự học có nền tảng theo prerequisite của roadmap.',
      inScope: ['Kỹ sư AI Red Teaming'],
      outOfScope: ['Candidate testing; chưa cam kết đủ coverage hoặc job-ready.'],
      entryAssumptions: ['Đọc scope và prerequisite trước khi chọn nhánh.'],
      outcomes: [
        {
          id: 'scope.ai-red-teaming',
          description: '[CANDIDATE] Lộ trình kiểm thử bảo mật và an toàn cho mô hình Trí tuệ Nhân tạo: phân tích lỗ hổng mô hình ngôn ngữ lớn (LLM), tấn công Prompt Injection, kỹ thuật Jailbreaking, đánh giá rủi ro hệ thống RAG và thiết lập hàng rào bảo vệ (Guardrails).'
        }
      ]
    },
    groups: [
      { id: 'airt-genai-core', title: 'Mô hình Ngôn ngữ Lớn và Hệ thống RAG', order: 0 },
      { id: 'airt-vulnerabilities', title: 'Lỗ hổng Ứng dụng và OWASP Top 10 cho AI', order: 1 },
      { id: 'airt-adversarial', title: 'Tấn công Đối kháng và Đánh giá Rủi ro Bảo mật', order: 2 },
      { id: 'airt-guardrails', title: 'Hàng rào Bảo vệ và Đảm bảo An toàn Hệ thống', order: 3 }
    ],
    placements: [
      { id: 'airt.p.py', itemId: 'python-fundamentals', groupId: 'airt-genai-core', order: 0, importance: 'REQUIRED', context: 'Ngôn ngữ lập trình xây dựng các công cụ tự động hóa kiểm thử đối kháng.' },
      { id: 'airt.p.llm', itemId: 'llm-applications', groupId: 'airt-genai-core', order: 1, importance: 'REQUIRED', context: 'Hiểu nguyên lý suy luận, cấu trúc prompt và cửa sổ ngữ cảnh của LLM.' },
      { id: 'airt.p.rag', itemId: 'rag-architecture-embeddings', groupId: 'airt-genai-core', order: 2, importance: 'REQUIRED', context: 'Kiến trúc truy xuất dữ liệu tăng cường và nguy cơ tiêm nhiễm tài liệu gián tiếp.' },
      { id: 'airt.p.sec-fund', itemId: 'software-security-fundamentals', groupId: 'airt-vulnerabilities', order: 9, importance: 'REQUIRED', context: 'Mô hình hóa đe dọa, phân tích bề mặt tấn công và nguyên lý kiểm soát dữ liệu đầu vào.' },
      { id: 'airt.p.owasp', itemId: 'appsec-owasp-top10', groupId: 'airt-vulnerabilities', order: 10, importance: 'REQUIRED', context: 'Nhận diện các lỗ hổng bảo mật ứng dụng web truyền thống và API.' },
      { id: 'airt.p.cyber', itemId: 'cybersecurity-core', groupId: 'airt-adversarial', order: 20, importance: 'REQUIRED', context: 'Kỹ thuật khai thác lỗ hổng thực tế, kỹ nghệ xã hội và phân tích rủi ro an toàn mạng.' }
    ],
    choiceSets: [],
    branches: [],
    relations: [
      { id: 'airt.r.1', fromPlacementId: 'airt.p.py', toPlacementId: 'airt.p.llm', type: 'PREREQUISITE', reason: 'Thành thạo Python trước khi tương tác với các API mô hình ngôn ngữ lớn.' },
      { id: 'airt.r.2', fromPlacementId: 'airt.p.llm', toPlacementId: 'airt.p.rag', type: 'PREREQUISITE', reason: 'Nắm rõ nguyên lý LLM trước khi tìm hiểu hệ thống RAG phức tạp.' },
      { id: 'airt.r.3', fromPlacementId: 'airt.p.sec-fund', toPlacementId: 'airt.p.owasp', type: 'PREREQUISITE', reason: 'Hiểu nguyên lý an ninh trước khi phân loại các nhóm lỗ hổng bảo mật.' },
      { id: 'airt.r.4', fromPlacementId: 'airt.p.owasp', toPlacementId: 'airt.p.cyber', type: 'PREREQUISITE', reason: 'Nắm các lỗ hổng cụ thể trước khi thực hiện các bài tấn công đối kháng mô phỏng.' },
      { id: 'airt.r.5', fromPlacementId: 'airt.p.rag', toPlacementId: 'airt.p.cyber', type: 'RECOMMENDED_BEFORE', reason: 'Hiểu luồng dữ liệu RAG để thực hiện các bài tấn công tiêm nhiễm tài liệu (Indirect Prompt Injection).' }
    ],
    links: [
      { id: 'airt.link.1', kind: 'FURTHER_LEARNING', targetRoadmapId: 'roadmap.security-engineer', reason: 'Tìm hiểu sâu hơn về kỹ thuật an toàn thông tin và bảo vệ hạ tầng ứng dụng.' }
    ],
    coverageManifest: {
      benchmarks: [],
      requirements: [
        {
          id: 'ai-red-teaming-core',
          topic: 'Kiểm thử Đối kháng và Đảm bảo An toàn Hệ thống GenAI',
          importance: 'REQUIRED',
          status: 'PARTIAL',
          outcomes: [
            { id: 'airt.out.1', description: 'Phát hiện lỗ hổng Prompt Injection và thiết lập rào chắn an toàn bảo vệ mô hình AI.', scopeOutcomeIds: ['scope.ai-red-teaming'], status: 'PARTIAL', mappings: [] }
          ]
        }
      ]
    }
  }
];
