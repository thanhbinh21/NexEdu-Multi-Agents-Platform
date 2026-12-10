import type { RoadmapResource, RoadmapItemResourceMapping } from '../../../packages/types/src/roadmap.js';

export const WAVE1_EXTRA_MAPPING_OUTCOMES = new Map<string, readonly string[]>([
  ['microservices-architecture::resource.src.official.martin-fowler-microservices', ['microservices.outcome.saga']],
  ['network-protocols-core::resource.src.official.ietf-tcp', ['net-proto.outcome.tcp']],
  ['nextjs-app-router::resource.src.official.nextjs', ['nextjs-app.outcome.mutations']],
  ['nextjs-app-router::resource.demo.next.data-security', ['nextjs-app.outcome.mutations']],
  ['python-fundamentals::resource.src.python-errors', ['python-fundamentals.outcome.errors']],
]);

export const WAVE1_PROMOTED_RESOURCE_IDS = new Set<string>([
  "resource.src.aws_well",
  "resource.src.learn.de-airflow",
  "resource.src.learn.de-batchstream",
  "resource.src.learn.de-ingestion",
  "resource.src.learn.dl-mlp",
  "resource.src.learn.llm-evals",
  "resource.src.learn.llm-output",
  "resource.src.learn.llm-rag-eval",
  "resource.src.learn.llm-security",
  "resource.src.learn.llm-tools",
  "resource.src.learn.security-authz",
  "resource.src.learn.security-dependencies",
  "resource.src.learn.security-secrets",
  "resource.src.learn.security-sqli",
  "resource.src.learn.security-threat",
  "resource.src.learn.security-xss",
  "resource.src.learn.web-accessibility",
  "resource.src.learn.web-fetch",
  "resource.src.learn.web-layout",
  "resource.src.learn.web-semantic",
  "resource.src.mdn",
  "resource.src.ml",
  "resource.src.official.angular",
  "resource.src.official.aws",
  "resource.src.official.git",
  "resource.src.official.istqb",
  "resource.src.official.kubernetes",
  "resource.src.official.nodejs",
  "resource.src.official.python",
  "resource.src.official.pytorch",
  "resource.src.official.react-native",
  "resource.src.official.scikit-learn",
  "resource.src.official.spring-boot",
  "resource.src.openai",
  "resource.src.pact-how-it-works",
  "resource.src.wcag"
]);

export const WAVE1_PROMOTED_MAPPING_KEYS = new Set<string>([
  "angular-architecture-signals::resource.src.official.angular",
  "angular-rxjs-services::resource.src.official.angular",
  "aws-compute-storage::resource.src.official.aws",
  "aws-networking-vpc::resource.src.official.aws",
  "cloud-fundamentals::resource.src.aws_well",
  "cloud-fundamentals::resource.src.perf",
  "data-engineering-fundamentals::resource.postgresql.18.constraints",
  "data-engineering-fundamentals::resource.src.learn.de-airflow",
  "data-engineering-fundamentals::resource.src.learn.de-batchstream",
  "data-engineering-fundamentals::resource.src.learn.de-ingestion",
  "data-engineering-fundamentals::resource.src.learn.de-quality",
  "data-engineering-fundamentals::resource.src.perf",
  "deep-learning-fundamentals::resource.src.learn.dl-mlp",
  "devsecops-pipeline::resource.src.official.owasp-top10",
  "git-branching-strategies::resource.src.official.git",
  "integration-testing::resource.src.http",
  "integration-testing::resource.src.learn.test-e2e-cost",
  "integration-testing::resource.src.learn.test-pyramid",
  "integration-testing::resource.src.pact-how-it-works",
  "kubernetes-networking-ingress::resource.src.official.kubernetes",
  "llm-applications::resource.src.learn.llm-evals",
  "llm-applications::resource.src.learn.llm-output",
  "llm-applications::resource.src.learn.llm-rag-eval",
  "llm-applications::resource.src.learn.llm-security",
  "llm-applications::resource.src.learn.llm-tools",
  "llm-applications::resource.src.openai",
  "machine-learning-fundamentals::resource.src.learn.ml-production",
  "machine-learning-fundamentals::resource.src.ml",
  "ml-feature-engineering::resource.src.official.scikit-learn",
  "mlops-lifecycle::resource.src.official.scikit-learn",
  "neural-network-architectures::resource.src.official.pytorch",
  "nextjs-rendering-strategies::resource.src.official.nextjs",
  "nodejs-streams-buffers::resource.src.official.nodejs",
  "playwright-pom-network-mocking::resource.src.official.playwright",
  "python-advanced-paradigms::resource.src.official.python",
  "python-packages-virtualenvs::resource.src.official.python",
  "react-native-navigation-storage::resource.src.official.react-native",
  "software-security-fundamentals::resource.src.learn.security-authz",
  "software-security-fundamentals::resource.src.learn.security-dependencies",
  "software-security-fundamentals::resource.src.learn.security-secrets",
  "software-security-fundamentals::resource.src.learn.security-sqli",
  "software-security-fundamentals::resource.src.learn.security-threat",
  "software-security-fundamentals::resource.src.learn.security-xss",
  "spring-data-jpa::resource.src.official.spring-boot",
  "spring-security-jwt::resource.src.official.spring-boot",
  "terraform-modules-workspaces::resource.src.official.terraform",
  "test-driven-development::resource.src.official.istqb",
  "web-accessibility-responsive::resource.src.html-standard",
  "web-accessibility-responsive::resource.src.wcag",
  "web-platform-fundamentals::resource.src.learn.web-accessibility",
  "web-platform-fundamentals::resource.src.learn.web-fetch",
  "web-platform-fundamentals::resource.src.learn.web-layout",
  "web-platform-fundamentals::resource.src.learn.web-semantic",
  "web-platform-fundamentals::resource.src.mdn"
]);

export const WAVE1_ENRICHMENT_RESOURCES: RoadmapResource[] = [
  {
    "id": "resource.enrich.cdn.cloudflare-cache",
    "sourceId": "enrich.cdn.cloudflare-cache",
    "title": "Cache-Control",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.cdn.cloudflare-purge",
    "sourceId": "enrich.cdn.cloudflare-purge",
    "title": "Purge cache",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.http.semantics",
    "sourceId": "enrich.http.semantics",
    "title": "HTTP Semantics",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.java.collections",
    "sourceId": "enrich.java.collections",
    "title": "Object methods: equals and hashCode",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.java.concurrent",
    "sourceId": "enrich.java.concurrent",
    "title": "java.util.concurrent package summary",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.java.executor",
    "sourceId": "enrich.java.executor",
    "title": "ExecutorService",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.k8s.networking",
    "sourceId": "enrich.k8s.networking",
    "title": "Cluster Networking",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.k8s.service",
    "sourceId": "enrich.k8s.service",
    "title": "Service",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.linux.systemd",
    "sourceId": "enrich.linux.systemd",
    "title": "systemd.service",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.linux.ufw",
    "sourceId": "enrich.linux.ufw",
    "title": "Firewall",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.load-balancing.aws",
    "sourceId": "enrich.load-balancing.aws",
    "title": "How Elastic Load Balancing works",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.load-balancing.nginx",
    "sourceId": "enrich.load-balancing.nginx",
    "title": "Using nginx as an HTTP load balancer",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.mobile.mmkv",
    "sourceId": "enrich.mobile.mmkv",
    "title": "react-native-mmkv — maintainer README and usage",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.mobile.navigation.linking",
    "sourceId": "enrich.mobile.navigation.linking",
    "title": "Deep linking",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.mobile.navigation.nesting",
    "sourceId": "enrich.mobile.navigation.nesting",
    "title": "Nesting navigators",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.more.eda.cdc",
    "sourceId": "enrich.more.eda.cdc",
    "title": "Debezium architecture",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.more.eda.cqrs",
    "sourceId": "enrich.more.eda.cqrs",
    "title": "CQRS pattern",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.more.eda.dlq",
    "sourceId": "enrich.more.eda.dlq",
    "title": "Amazon SQS dead-letter queues",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.more.eda.outbox",
    "sourceId": "enrich.more.eda.outbox",
    "title": "Transactional outbox pattern",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.more.http.caching",
    "sourceId": "enrich.more.http.caching",
    "title": "RFC 9111 HTTP Caching",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.more.k8s.dns",
    "sourceId": "enrich.more.k8s.dns",
    "title": "DNS for Services and Pods",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.more.system.cap",
    "sourceId": "enrich.more.system.cap",
    "title": "Brewer’s CAP Theorem",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.more.system.pacelc",
    "sourceId": "enrich.more.system.pacelc",
    "title": "Problems with CAP",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.more.system.reliability",
    "sourceId": "enrich.more.system.reliability",
    "title": "Reliability Pillar",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p1.angular.control",
    "sourceId": "enrich.p1.angular.control",
    "title": "Angular control flow",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p1.angular.di",
    "sourceId": "enrich.p1.angular.di",
    "title": "Angular dependency injection",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p1.angular.signals",
    "sourceId": "enrich.p1.angular.signals",
    "title": "Signals",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p1.angular.standalone",
    "sourceId": "enrich.p1.angular.standalone",
    "title": "Component imports",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p1.aws.ec2",
    "sourceId": "enrich.p1.aws.ec2",
    "title": "What is Amazon EC2?",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p1.aws.ecs",
    "sourceId": "enrich.p1.aws.ecs",
    "title": "What is Amazon ECS?",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p1.aws.iam-roles",
    "sourceId": "enrich.p1.aws.iam-roles",
    "title": "IAM roles",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p1.aws.lambda",
    "sourceId": "enrich.p1.aws.lambda",
    "title": "What is AWS Lambda?",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p1.aws.rds",
    "sourceId": "enrich.p1.aws.rds",
    "title": "Amazon RDS Multi-AZ deployments",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p1.aws.s3",
    "sourceId": "enrich.p1.aws.s3",
    "title": "What is Amazon S3?",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p1.aws.vpc",
    "sourceId": "enrich.p1.aws.vpc",
    "title": "What is Amazon VPC?",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p1.cicd.workflow",
    "sourceId": "enrich.p1.cicd.workflow",
    "title": "Understanding GitHub Actions",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p1.crypto.certificates",
    "sourceId": "enrich.p1.crypto.certificates",
    "title": "Certificate verification",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p1.crypto.signatures",
    "sourceId": "enrich.p1.crypto.signatures",
    "title": "Digital signatures",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p1.devsecops.sast",
    "sourceId": "enrich.p1.devsecops.sast",
    "title": "Code scanning introduction",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p1.owasp.crypto",
    "sourceId": "enrich.p1.owasp.crypto",
    "title": "Cryptographic Storage Cheat Sheet",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p1.owasp.passwords",
    "sourceId": "enrich.p1.owasp.passwords",
    "title": "Password Storage Cheat Sheet",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p1.owasp.sqli",
    "sourceId": "enrich.p1.owasp.sqli",
    "title": "SQL Injection Prevention Cheat Sheet",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p1.owasp.ssrf",
    "sourceId": "enrich.p1.owasp.ssrf",
    "title": "Server Side Request Forgery Prevention Cheat Sheet",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p1.owasp.xss",
    "sourceId": "enrich.p1.owasp.xss",
    "title": "Cross Site Scripting Prevention Cheat Sheet",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.argo.canary",
    "sourceId": "enrich.p3.argo.canary",
    "title": "Canary Deployments",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.aws.api-gateway",
    "sourceId": "enrich.p3.aws.api-gateway",
    "title": "What is Amazon API Gateway?",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.azure.vector-search",
    "sourceId": "enrich.p3.azure.vector-search",
    "title": "Vector search in Azure AI Search",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.consul.discovery",
    "sourceId": "enrich.p3.consul.discovery",
    "title": "Service Discovery",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.flutter.architecture",
    "sourceId": "enrich.p3.flutter.architecture",
    "title": "Architecture overview",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.flutter.performance",
    "sourceId": "enrich.p3.flutter.performance",
    "title": "Performance best practices",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.fowler.bounded-context",
    "sourceId": "enrich.p3.fowler.bounded-context",
    "title": "Bounded Context",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.mlflow.registry",
    "sourceId": "enrich.p3.mlflow.registry",
    "title": "MLflow Model Registry",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.mlflow.serving",
    "sourceId": "enrich.p3.mlflow.serving",
    "title": "MLflow Deployments",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.mlflow.tracking",
    "sourceId": "enrich.p3.mlflow.tracking",
    "title": "MLflow Tracking",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.next.caching",
    "sourceId": "enrich.p3.next.caching",
    "title": "Caching",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.next.server-client",
    "sourceId": "enrich.p3.next.server-client",
    "title": "Server and Client Components",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.node.streams",
    "sourceId": "enrich.p3.node.streams",
    "title": "Stream",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.owasp.llm-top10",
    "sourceId": "enrich.p3.owasp.llm-top10",
    "title": "OWASP Top 10 for LLM Applications",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.playwright.network",
    "sourceId": "enrich.p3.playwright.network",
    "title": "Network",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.playwright.pom",
    "sourceId": "enrich.p3.playwright.pom",
    "title": "Page object models",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.pytorch.cnn",
    "sourceId": "enrich.p3.pytorch.cnn",
    "title": "Neural Networks",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.pytorch.training",
    "sourceId": "enrich.p3.pytorch.training",
    "title": "Optimization Loop",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.rag.evaluation",
    "sourceId": "enrich.p3.rag.evaluation",
    "title": "Available Metrics",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.react-native.architecture",
    "sourceId": "enrich.p3.react-native.architecture",
    "title": "Architecture Overview",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p3.react-native.performance",
    "sourceId": "enrich.p3.react-native.performance",
    "title": "Performance Overview",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p4.mysql.clustered",
    "sourceId": "enrich.p4.mysql.clustered",
    "title": "Clustered and Secondary Indexes",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p4.redis.cache",
    "sourceId": "enrich.p4.redis.cache",
    "title": "Cache-aside pattern",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p4.redis.persistence",
    "sourceId": "enrich.p4.redis.persistence",
    "title": "Redis persistence",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p4.redis.types",
    "sourceId": "enrich.p4.redis.types",
    "title": "Redis data types",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p4.spring.authentication",
    "sourceId": "enrich.p4.spring.authentication",
    "title": "Servlet Authentication Architecture",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.p4.spring.method-security",
    "sourceId": "enrich.p4.spring.method-security",
    "title": "Method Security",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.python.contextlib",
    "sourceId": "enrich.python.contextlib",
    "title": "contextlib — Utilities for with-statement contexts",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.python.tutorial",
    "sourceId": "enrich.python.tutorial",
    "title": "The Python Tutorial",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.python.venv",
    "sourceId": "enrich.python.venv",
    "title": "Installing Python Modules: venv and pip",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.spring.data",
    "sourceId": "enrich.spring.data",
    "title": "Spring Data JPA Reference",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.spring.security",
    "sourceId": "enrich.spring.security",
    "title": "Spring Security Reference",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.spring.testing",
    "sourceId": "enrich.spring.testing",
    "title": "Spring Boot Reference: Testing",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.statistics.distribution",
    "sourceId": "enrich.statistics.distribution",
    "title": "Skewness and the Mean, Median, and Mode",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.statistics.experiment",
    "sourceId": "enrich.statistics.experiment",
    "title": "Experimental Design and Ethics",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.statistics.hypotheses",
    "sourceId": "enrich.statistics.hypotheses",
    "title": "Null and Alternative Hypotheses",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.statistics.interval",
    "sourceId": "enrich.statistics.interval",
    "title": "A Single Population Mean using the Normal Distribution",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.enrich.statistics.sampling",
    "sourceId": "enrich.statistics.sampling",
    "title": "Data, Sampling, and Variation in Data and Sampling",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.airflow.concepts",
    "sourceId": "wave1.airflow.concepts",
    "title": "Apache Airflow: DAGs & Scheduling Semantics",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.angular.forms",
    "sourceId": "wave1.angular.forms",
    "title": "Angular Docs: Reactive Forms",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.angular.routing",
    "sourceId": "wave1.angular.routing",
    "title": "Angular Docs: Routing & Route Guards",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.angular.testing",
    "sourceId": "wave1.angular.testing",
    "title": "Angular Docs: Component & Service Testing",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.argocd.docs",
    "sourceId": "wave1.argocd.docs",
    "title": "Argo CD Docs: Declarative GitOps Continuous Delivery",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.aws.cloudwatch",
    "sourceId": "wave1.aws.cloudwatch",
    "title": "AWS CloudWatch Docs: Metrics, Logs & Alarms",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.aws.iam-evaluation",
    "sourceId": "wave1.aws.iam-evaluation",
    "title": "AWS IAM Docs: Policy Evaluation Logic",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.aws.kms",
    "sourceId": "wave1.aws.kms",
    "title": "AWS KMS Docs: Key Management & Envelope Encryption",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.aws.well-architected-rel",
    "sourceId": "wave1.aws.well-architected-rel",
    "title": "AWS Well-Architected: Disaster Recovery Objectives (RTO / RPO)",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.azure.rate-limiting",
    "sourceId": "wave1.azure.rate-limiting",
    "title": "Azure Architecture Center: Rate Limiting Pattern",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.azure.sharding",
    "sourceId": "wave1.azure.sharding",
    "title": "Azure Architecture Center: Sharding Pattern",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.cisa.sbom",
    "sourceId": "wave1.cisa.sbom",
    "title": "OWASP CycloneDX (ECMA-424): SBOM Specification Overview",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.cloudflare.firewall",
    "sourceId": "wave1.cloudflare.firewall",
    "title": "AWS VPC Docs: Security Groups vs Network ACLs (Stateful & Stateless Filtering)",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.dbt.models",
    "sourceId": "wave1.dbt.models",
    "title": "dbt Docs: SQL Transformation Models & Incremental Builds",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.docker.build-cache",
    "sourceId": "wave1.docker.build-cache",
    "title": "Docker Docs: Build Cache & BuildKit Cache Mounts",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.docker.multistage",
    "sourceId": "wave1.docker.multistage",
    "title": "Docker Docs: Multi-stage Builds",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.docker.network",
    "sourceId": "wave1.docker.network",
    "title": "Docker Docs: Engine Networking Overview",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.docker.volumes",
    "sourceId": "wave1.docker.volumes",
    "title": "Docker Docs: Storage & Volumes",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.evanmiller.ab",
    "sourceId": "wave1.evanmiller.ab",
    "title": "NIST/SEMATECH: Comparing Two Proportions & Sample Size Planning",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.express.routing",
    "sourceId": "wave1.express.routing",
    "title": "Express Guide: Routing & Error-Handling Middleware",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.fastapi.async",
    "sourceId": "wave1.fastapi.async",
    "title": "FastAPI Docs: Concurrency and async / await",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.fastify.docs",
    "sourceId": "wave1.fastify.docs",
    "title": "Fastify Docs: Getting Started & Schema Validation",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.finops.framework",
    "sourceId": "wave1.finops.framework",
    "title": "FinOps Foundation: Cloud FinOps Framework Overview",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.fowler.canary",
    "sourceId": "wave1.fowler.canary",
    "title": "Canary Release & Progressive Rollout",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.fowler.tdd",
    "sourceId": "wave1.fowler.tdd",
    "title": "Test Driven Development",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.fowler.testdouble",
    "sourceId": "wave1.fowler.testdouble",
    "title": "Test Double (Stub, Mock, Fake, Spy)",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.gh.flow",
    "sourceId": "wave1.gh.flow",
    "title": "GitHub Docs: GitHub Flow",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.git.branching",
    "sourceId": "wave1.git.branching",
    "title": "Pro Git: Branches in a Nutshell",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.google.ml-gradient",
    "sourceId": "wave1.google.ml-gradient",
    "title": "Google ML Crash Course: Linear Regression & Gradient Descent",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.hashicorp.vault",
    "sourceId": "wave1.hashicorp.vault",
    "title": "HashiCorp Vault: Dynamic Secrets & Lease Architecture",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.helm.docs",
    "sourceId": "wave1.helm.docs",
    "title": "Helm Docs: Using Helm Charts & Releases",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.iceberg.spec",
    "sourceId": "wave1.iceberg.spec",
    "title": "Apache Iceberg: Schema & Partition Evolution",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.ietf.rfc3022",
    "sourceId": "wave1.ietf.rfc3022",
    "title": "RFC 3022: Traditional IP Network Address Translator (NAT)",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.istqb.glossary",
    "sourceId": "wave1.istqb.glossary",
    "title": "ISTQB Official Glossary: Test Design Techniques",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.java.generics",
    "sourceId": "wave1.java.generics",
    "title": "Oracle Java Tutorial: Generics & Type Erasure",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.java.lambda",
    "sourceId": "wave1.java.lambda",
    "title": "Oracle Java Tutorial: Lambda Expressions & Method References",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.java.records",
    "sourceId": "wave1.java.records",
    "title": "Oracle Java 25 Language Guide: Record Classes",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.java.streams",
    "sourceId": "wave1.java.streams",
    "title": "Oracle Java 25 API: java.util.stream Package",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.junit5.userguide",
    "sourceId": "wave1.junit5.userguide",
    "title": "JUnit User Guide: Writing Tests & Assertions",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.k6.docs",
    "sourceId": "wave1.k6.docs",
    "title": "Grafana k6 Documentation: Load Testing Overview",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.k6.thresholds",
    "sourceId": "wave1.k6.thresholds",
    "title": "Grafana k6 Docs: Thresholds & Checks Pass/Fail Criteria",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.k8s.hpa",
    "sourceId": "wave1.k8s.hpa",
    "title": "Kubernetes Docs: Horizontal Pod Autoscaling",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.k8s.persistent-volumes",
    "sourceId": "wave1.k8s.persistent-volumes",
    "title": "Kubernetes Docs: Persistent Volumes & StorageClasses",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.k8s.rbac",
    "sourceId": "wave1.k8s.rbac",
    "title": "Kubernetes Docs: Using RBAC Authorization",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.k8s.workloads",
    "sourceId": "wave1.k8s.workloads",
    "title": "Kubernetes Docs: Deployments & StatefulSets",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.linux.man-ip-ss",
    "sourceId": "wave1.linux.man-ip-ss",
    "title": "Linux man7: ss(8) — Socket Statistics",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.linux.man-journalctl",
    "sourceId": "wave1.linux.man-journalctl",
    "title": "systemd Docs: journalctl — Query the systemd Journal",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.mdn.csp",
    "sourceId": "wave1.mdn.csp",
    "title": "MDN: Content Security Policy (CSP)",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.mdn.css-animations",
    "sourceId": "wave1.mdn.css-animations",
    "title": "MDN: Using CSS Animations",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.mdn.css-box-model",
    "sourceId": "wave1.mdn.css-box-model",
    "title": "MDN: Introduction to the CSS Box Model",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.mdn.css-cascade",
    "sourceId": "wave1.mdn.css-cascade",
    "title": "MDN: Introducing the CSS Cascade",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.mdn.css-stacking",
    "sourceId": "wave1.mdn.css-stacking",
    "title": "MDN: Understanding z-index & Stacking Context",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.mdn.html-form-validation",
    "sourceId": "wave1.mdn.html-form-validation",
    "title": "MDN: Client-side Form Validation",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.mdn.html-picture",
    "sourceId": "wave1.mdn.html-picture",
    "title": "MDN: The Picture Element & Responsive Images",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.mdn.js-closures",
    "sourceId": "wave1.mdn.js-closures",
    "title": "MDN: JavaScript Closures",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.mdn.js-dom-events",
    "sourceId": "wave1.mdn.js-dom-events",
    "title": "MDN: Event Bubbling & Event Delegation",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.mdn.js-event-loop",
    "sourceId": "wave1.mdn.js-event-loop",
    "title": "MDN: JavaScript Execution Model & Event Loop",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.mdn.js-fetch",
    "sourceId": "wave1.mdn.js-fetch",
    "title": "MDN: Using the Fetch API & AbortController",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.mdn.js-inheritance",
    "sourceId": "wave1.mdn.js-inheritance",
    "title": "MDN: Inheritance and the Prototype Chain",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.metricflow.semantic",
    "sourceId": "wave1.metricflow.semantic",
    "title": "dbt Semantic Layer & MetricFlow: Governed KPI Definitions",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.mockito.docs",
    "sourceId": "wave1.mockito.docs",
    "title": "Mockito Reference: Stubbing, Verify & ArgumentCaptor",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.nextjs.middleware",
    "sourceId": "wave1.nextjs.middleware",
    "title": "Next.js Docs: Route Handlers & Request Interception",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.nextjs.server-actions",
    "sourceId": "wave1.nextjs.server-actions",
    "title": "Next.js Docs: Server Actions and Mutations",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.nist.hypothesis",
    "sourceId": "wave1.nist.hypothesis",
    "title": "NIST/SEMATECH: Hypothesis Testing, Significance & Power",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.node.event-loop",
    "sourceId": "wave1.node.event-loop",
    "title": "Node.js Guide: Don’t Block the Event Loop",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.node.test-runner",
    "sourceId": "wave1.node.test-runner",
    "title": "Node.js Docs: Built-in Test Runner & Mocking",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.numpy.basics",
    "sourceId": "wave1.numpy.basics",
    "title": "NumPy: Absolute Beginners (Vector, Matrix & Broadcasting)",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.openai.evals",
    "sourceId": "wave1.openai.evals",
    "title": "OpenAI Platform Docs: Working with Evals",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.owasp.dom-xss",
    "sourceId": "wave1.owasp.dom-xss",
    "title": "OWASP Cheat Sheet: DOM-based XSS Prevention",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.owasp.llm-top10",
    "sourceId": "wave1.owasp.llm-top10",
    "title": "OWASP Top 10 for LLM & Generative AI Applications",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.pandas.userguide",
    "sourceId": "wave1.pandas.userguide",
    "title": "pandas User Guide: Working with Missing Data & Cleaning",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.parquet.docs",
    "sourceId": "wave1.parquet.docs",
    "title": "Apache Parquet: Columnar Storage Overview",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.pg18.backup-dump",
    "sourceId": "wave1.pg18.backup-dump",
    "title": "PostgreSQL 18: SQL Dump vs Continuous Archiving (PITR)",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.pg18.json",
    "sourceId": "wave1.pg18.json",
    "title": "PostgreSQL 18: JSON Types (json vs jsonb)",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.pg18.mvcc",
    "sourceId": "wave1.pg18.mvcc",
    "title": "PostgreSQL 18: Concurrency Control (MVCC)",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.pg18.rls",
    "sourceId": "wave1.pg18.rls",
    "title": "PostgreSQL 18: Row Security Policies (RLS)",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.pg18.textsearch",
    "sourceId": "wave1.pg18.textsearch",
    "title": "PostgreSQL 18: Full Text Search",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.pg18.triggers",
    "sourceId": "wave1.pg18.triggers",
    "title": "PostgreSQL 18: Trigger Functions & Execution Timing",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.pg18.vacuum-backup",
    "sourceId": "wave1.pg18.vacuum-backup",
    "title": "PostgreSQL 18: Routine Vacuuming & Autovacuum",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.pg18.views-constraints",
    "sourceId": "wave1.pg18.views-constraints",
    "title": "PostgreSQL 18: Constraints, Views & Generated Columns",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.pg18.window-functions",
    "sourceId": "wave1.pg18.window-functions",
    "title": "PostgreSQL 18: Window Functions & Frame Clause",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.polars.userguide",
    "sourceId": "wave1.polars.userguide",
    "title": "Polars User Guide: Lazy Execution & Vectorized Expressions",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.pytest.getting-started",
    "sourceId": "wave1.pytest.getting-started",
    "title": "pytest Documentation: Fixtures, Parametrize & Monkeypatch",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.python.asyncio",
    "sourceId": "wave1.python.asyncio",
    "title": "Python Docs: asyncio — Asynchronous I/O",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.python.classes",
    "sourceId": "wave1.python.classes",
    "title": "Python Docs: Classes, Inheritance & Dataclasses",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.python.typing",
    "sourceId": "wave1.python.typing",
    "title": "Python Docs: Support for Type Hints",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.react.effects",
    "sourceId": "wave1.react.effects",
    "title": "React Docs: You Might Not Need an Effect",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.react.hooks-rules",
    "sourceId": "wave1.react.hooks-rules",
    "title": "React Docs: Rules of Hooks",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.reactrouter.home",
    "sourceId": "wave1.reactrouter.home",
    "title": "React Router v7 Documentation: Routing",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.redis.cluster",
    "sourceId": "wave1.redis.cluster",
    "title": "Redis Docs: Scaling with Redis Cluster (Hash Slots)",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.redis.eviction",
    "sourceId": "wave1.redis.eviction",
    "title": "Redis Docs: Key Eviction Policies",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.redis.pubsub",
    "sourceId": "wave1.redis.pubsub",
    "title": "Redis Docs: Pub/Sub vs Streams Delivery Semantics",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.redis.ratelimit",
    "sourceId": "wave1.redis.ratelimit",
    "title": "Redis Reference: Rate Limiting & Sliding Window",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.sb41.extconfig",
    "sourceId": "wave1.sb41.extconfig",
    "title": "Spring Boot 4.1: Externalized Configuration & Profiles",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.sb41.using",
    "sourceId": "wave1.sb41.using",
    "title": "Spring Boot 4.1: Using Spring Boot (Auto-Configuration & Beans)",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.sigstore.cosign",
    "sourceId": "wave1.sigstore.cosign",
    "title": "Sigstore Docs: Cosign Signing & Supply-Chain Verification",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.sklearn.evaluation",
    "sourceId": "wave1.sklearn.evaluation",
    "title": "scikit-learn: Metrics and Scoring",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.sklearn.preprocessing",
    "sourceId": "wave1.sklearn.preprocessing",
    "title": "scikit-learn: Preprocessing Data",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.tanstack.query",
    "sourceId": "wave1.tanstack.query",
    "title": "TanStack Query: Overview & Server State Caching",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.tf.modules",
    "sourceId": "wave1.tf.modules",
    "title": "Terraform Language: Modules",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.tf.workspaces",
    "sourceId": "wave1.tf.workspaces",
    "title": "Terraform Language: Workspaces & State Isolation",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.ts.generics",
    "sourceId": "wave1.ts.generics",
    "title": "TypeScript Handbook: Generics",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.ts.narrowing",
    "sourceId": "wave1.ts.narrowing",
    "title": "TypeScript Handbook: Narrowing & Discriminated Unions",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.ts.tsconfig",
    "sourceId": "wave1.ts.tsconfig",
    "title": "TypeScript Reference: TSConfig Options",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.ts.utility-types",
    "sourceId": "wave1.ts.utility-types",
    "title": "TypeScript Reference: Utility & Mapped Types",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.vite.guide",
    "sourceId": "wave1.vite.guide",
    "title": "Vite Guide: Features & Production Build",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.webdev.css-animations",
    "sourceId": "wave1.webdev.css-animations",
    "title": "web.dev Learn CSS: Animations & Reduced Motion",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.webdev.seo-metadata",
    "sourceId": "wave1.webdev.seo-metadata",
    "title": "web.dev Learn HTML: Metadata & Document Head",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "TUTORIAL",
    "language": "en",
    "level": "Tài liệu kỹ thuật chính thức; đối chiếu ví dụ và điều kiện áp dụng từ nguồn",
    "reviewStatus": "REVIEWED"
  },
  {
    "id": "resource.wave1.zod.intro",
    "sourceId": "wave1.zod.intro",
    "title": "Zod: TypeScript-first Schema Validation",
    "origin": "EXTERNAL",
    "access": "FREE",
    "kind": "DOCUMENTATION",
    "language": "en",
    "level": "Tài liệu nền tảng chính thức; xem phạm vi áp dụng theo phiên bản nguồn",
    "reviewStatus": "REVIEWED"
  }
];

export const WAVE1_ENRICHMENT_MAPPINGS: RoadmapItemResourceMapping[] = [
  {
    "itemId": "angular-architecture-signals",
    "resourceId": "resource.enrich.p1.angular.signals",
    "supports": "Signals theo dõi giá trị reactive; computed dành cho trạng thái dẫn xuất",
    "outcomeIds": [
      "angular-signals.outcome.signals"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Angular, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "angular-architecture-signals",
    "resourceId": "resource.enrich.p1.angular.standalone",
    "supports": "Standalone Components khai báo dependencies tại component/route",
    "outcomeIds": [
      "angular-signals.outcome.standalone"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Angular, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "angular-architecture-signals",
    "resourceId": "resource.enrich.p1.angular.control",
    "supports": "Control flow giữ template rõ và DOM identity ổn định",
    "outcomeIds": [
      "angular-signals.outcome.signals"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Angular, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "angular-rxjs-services",
    "resourceId": "resource.enrich.p1.angular.di",
    "supports": "DI xác định nơi tạo và chia sẻ service",
    "outcomeIds": [
      "angular-rxjs-services.out.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Angular, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "appsec-owasp-top10",
    "resourceId": "resource.backend.owasp.authorization",
    "supports": "Kiểm tra quyền tại ranh giới actor, object và hành động",
    "outcomeIds": [
      "owasp.outcome.idor"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OWASP, truy cập 2026-10-11) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "appsec-owasp-top10",
    "resourceId": "resource.enrich.p1.owasp.sqli",
    "supports": "Dữ liệu người dùng gửi lên luôn là nguồn nguy cơ tiềm ẩn",
    "outcomeIds": [
      "owasp.outcome.injection"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OWASP, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "appsec-owasp-top10",
    "resourceId": "resource.enrich.p1.owasp.xss",
    "supports": "Dữ liệu người dùng gửi lên luôn là nguồn nguy cơ tiềm ẩn",
    "outcomeIds": [
      "owasp.outcome.injection"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OWASP, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "appsec-owasp-top10",
    "resourceId": "resource.enrich.p1.owasp.ssrf",
    "supports": "SSRF và cấu hình sai mở ranh giới ngoài ý muốn",
    "outcomeIds": [
      "owasp.outcome.injection"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OWASP, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "aws-compute-storage",
    "resourceId": "resource.enrich.p1.aws.s3",
    "supports": "S3 cung cấp object storage qua API",
    "outcomeIds": [
      "aws-core.outcome.s3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Amazon Web Services, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "aws-compute-storage",
    "resourceId": "resource.enrich.p1.aws.lambda",
    "supports": "Lambda thực thi handler theo event trong giới hạn dịch vụ",
    "outcomeIds": [
      "aws-core.outcome.compute"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Amazon Web Services, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "aws-compute-storage",
    "resourceId": "resource.enrich.p1.aws.ec2",
    "supports": "EC2, ECS và Lambda chia trách nhiệm vận hành khác nhau",
    "outcomeIds": [
      "aws-core.outcome.compute"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Amazon Web Services, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "aws-compute-storage",
    "resourceId": "resource.enrich.p1.aws.ecs",
    "supports": "EC2, ECS và Lambda chia trách nhiệm vận hành khác nhau",
    "outcomeIds": [
      "aws-core.outcome.compute"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Amazon Web Services, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "aws-compute-storage",
    "resourceId": "resource.enrich.p1.aws.rds",
    "supports": "RDS: failover, replica đọc và backup giải quyết việc khác nhau",
    "outcomeIds": [
      "aws-core.outcome.compute"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Amazon Web Services, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "aws-networking-vpc",
    "resourceId": "resource.enrich.p1.aws.vpc",
    "supports": "VPC tạo ranh giới mạng cần cấu hình route và policy",
    "outcomeIds": [
      "aws-net.outcome.vpc"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Amazon Web Services, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "aws-networking-vpc",
    "resourceId": "resource.enrich.p1.aws.iam-roles",
    "supports": "IAM role cấp credential tạm thời theo policy",
    "outcomeIds": [
      "aws-net.outcome.iam"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Amazon Web Services, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "backend-api-security",
    "resourceId": "resource.enrich.http.semantics",
    "supports": "Denial phản hồi rõ cho caller mà không lộ chi tiết nhạy cảm",
    "outcomeIds": [
      "backend-api-security.outcome.safe-errors"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (IETF, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "cicd-pipeline-design",
    "resourceId": "resource.enrich.p1.cicd.workflow",
    "supports": "CI nên sắp xếp checks để lỗi rẻ được phát hiện sớm",
    "outcomeIds": [
      "cicd.outcome.pipeline"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (GitHub Docs, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "cryptography-foundations",
    "resourceId": "resource.enrich.p1.owasp.crypto",
    "supports": "Dùng primitive và protocol mật mã chuẩn qua thư viện được duy trì",
    "outcomeIds": [
      "crypto.outcome.passwords"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OWASP, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "cryptography-foundations",
    "resourceId": "resource.enrich.p1.owasp.passwords",
    "supports": "Hash và encryption phục vụ mục tiêu khác nhau",
    "outcomeIds": [
      "crypto.outcome.asymmetric"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OWASP, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "cryptography-foundations",
    "resourceId": "resource.enrich.p1.crypto.signatures",
    "supports": "Khóa đối xứng, bất đối xứng, chữ ký và PKI",
    "outcomeIds": [
      "crypto.outcome.asymmetric"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (MDN Web Docs, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "cryptography-foundations",
    "resourceId": "resource.enrich.p1.crypto.certificates",
    "supports": "Khóa đối xứng, bất đối xứng, chữ ký và PKI",
    "outcomeIds": [
      "crypto.outcome.asymmetric"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OpenSSL, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "devsecops-pipeline",
    "resourceId": "resource.enrich.p1.devsecops.sast",
    "supports": "Tự động hóa security checks tạo feedback sớm",
    "outcomeIds": [
      "devsecops.outcome.sca",
      "devsecops.outcome.secret-leak"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (GitHub Docs, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "eda-visualization",
    "resourceId": "resource.enrich.statistics.sampling",
    "supports": "Cấu trúc và dữ liệu thiếu",
    "outcomeIds": [
      "eda-visualization.outcome.1"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OpenStax / Rice University, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "eda-visualization",
    "resourceId": "resource.enrich.statistics.distribution",
    "supports": "Kiểm tra phân phối và ngoại lệ",
    "outcomeIds": [
      "eda-visualization.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OpenStax / Rice University, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "eda-visualization",
    "resourceId": "resource.enrich.statistics.experiment",
    "supports": "Mối liên hệ và dấu hiệu rò rỉ dữ liệu",
    "outcomeIds": [
      "eda-visualization.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OpenStax / Rice University, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "event-driven-architecture",
    "resourceId": "resource.enrich.more.eda.outbox",
    "supports": "Lưu dữ liệu nghiệp vụ và sự kiện vào cùng một giao dịch database địa phương duy nhất",
    "outcomeIds": [
      "eda.outcome.outbox"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (AWS Prescriptive Guidance, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "event-driven-architecture",
    "resourceId": "resource.enrich.more.eda.cqrs",
    "supports": "CDC và CQRS hỗ trợ đồng bộ read model nhưng khác mục tiêu",
    "outcomeIds": [
      "eda.outcome.outbox"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Microsoft Learn, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "event-driven-architecture",
    "resourceId": "resource.enrich.more.eda.cdc",
    "supports": "CDC và CQRS hỗ trợ đồng bộ read model nhưng khác mục tiêu",
    "outcomeIds": [
      "eda.outcome.outbox"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Debezium, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "event-driven-architecture",
    "resourceId": "resource.enrich.more.eda.dlq",
    "supports": "Retry và DLQ cần phân loại lỗi, điểm dừng và cách phục hồi",
    "outcomeIds": [
      "eda.outcome.idempotent-consumer"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Amazon Web Services, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "git-branching-strategies",
    "resourceId": "resource.wave1.git.branching",
    "supports": "Cấu trúc con trỏ commit của branch, HEAD và tách nhánh thử nghiệm nhẹ trong Git",
    "outcomeIds": [
      "git-strat.outcome.trunk-based",
      "git-strat.outcome.rebase"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Git / Scott Chacon & Ben Straub, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "git-branching-strategies",
    "resourceId": "resource.wave1.gh.flow",
    "supports": "Quy trình GitHub Flow qua nhánh ngắn, Pull Request review và deploy từ main",
    "outcomeIds": [
      "git-strat.outcome.trunk-based",
      "git-strat.outcome.rebase"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (GitHub, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "java-concurrency",
    "resourceId": "resource.enrich.java.concurrent",
    "supports": "Đồng bộ theo invariant chứ không theo từng biến riêng; Visibility cần quan hệ đồng bộ được định nghĩa",
    "outcomeIds": [
      "java-concurrency.outcome.shared-state",
      "java-concurrency.outcome.visibility"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Oracle Java SE 25 API, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "java-concurrency",
    "resourceId": "resource.enrich.java.executor",
    "supports": "Đồng bộ theo invariant chứ không theo từng biến riêng",
    "outcomeIds": [
      "java-concurrency.outcome.shared-state",
      "java-concurrency.outcome.visibility"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Oracle Java SE 25 API, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "java-fundamentals",
    "resourceId": "resource.enrich.java.collections",
    "supports": "Chọn collection từ quy tắc tra cứu và trùng lặp",
    "outcomeIds": [
      "java-fundamentals.outcome.collections"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Oracle Java SE 25 API, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "kubernetes-networking-ingress",
    "resourceId": "resource.enrich.k8s.service",
    "supports": "Service cung cấp một địa chỉ IP ảo (Virtual IP) và DNS cố định cho nhóm Pods",
    "outcomeIds": [
      "k8s-net.outcome.ingress",
      "k8s-net.outcome.services"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Kubernetes Documentation, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "kubernetes-networking-ingress",
    "resourceId": "resource.enrich.k8s.networking",
    "supports": "CNI plugin hiện thực kết nối mạng cho Pod",
    "outcomeIds": [
      "k8s-net.outcome.services"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Kubernetes Documentation, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "kubernetes-networking-ingress",
    "resourceId": "resource.enrich.more.k8s.dns",
    "supports": "Service types và DNS công bố endpoint theo phạm vi",
    "outcomeIds": [
      "k8s-net.outcome.services"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Kubernetes, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "linux-system-administration",
    "resourceId": "resource.enrich.linux.systemd",
    "supports": "Systemd quản lý vòng đời service theo unit và policy",
    "outcomeIds": [
      "linux-admin.outcome.systemd"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (systemd project / Arch Linux manual pages, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "linux-system-administration",
    "resourceId": "resource.enrich.linux.ufw",
    "supports": "Tường lửa host chỉ nên cho phép cổng và nguồn cần thiết",
    "outcomeIds": [
      "linux-admin.outcome.troubleshoot"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Ubuntu Documentation, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "load-balancing-caching",
    "resourceId": "resource.enrich.load-balancing.nginx",
    "supports": "Load balancer phân phối connection hoặc request theo layer và trạng thái target",
    "outcomeIds": [
      "lb-cache.outcome.cdn"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (NGINX Documentation, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "load-balancing-caching",
    "resourceId": "resource.enrich.load-balancing.aws",
    "supports": "Load balancer phân phối connection hoặc request theo layer và trạng thái target",
    "outcomeIds": [
      "lb-cache.outcome.cdn"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Amazon Web Services Documentation, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "load-balancing-caching",
    "resourceId": "resource.enrich.cdn.cloudflare-cache",
    "supports": "CDN cache nội dung ở edge theo policy và cache key; Freshness và invalidation cần theo semantics của dữ liệu",
    "outcomeIds": [
      "lb-cache.outcome.cdn",
      "lb-cache.outcome.stampede"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Cloudflare Documentation, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "load-balancing-caching",
    "resourceId": "resource.enrich.cdn.cloudflare-purge",
    "supports": "Freshness và invalidation cần theo semantics của dữ liệu",
    "outcomeIds": [
      "lb-cache.outcome.stampede"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Cloudflare Documentation, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "load-balancing-caching",
    "resourceId": "resource.enrich.more.http.caching",
    "supports": "CDN cache nội dung ở edge theo policy và cache key; Freshness và invalidation cần theo semantics của dữ liệu",
    "outcomeIds": [
      "lb-cache.outcome.cdn",
      "lb-cache.outcome.stampede"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (IETF RFC Editor, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "microservices-architecture",
    "resourceId": "resource.enrich.p3.fowler.bounded-context",
    "supports": "Bounded contexts and explicit model boundaries",
    "outcomeIds": [
      "microservices.outcome.boundaries"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Martin Fowler, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "microservices-architecture",
    "resourceId": "resource.enrich.p3.aws.api-gateway",
    "supports": "Gateway entry point capabilities and limits",
    "outcomeIds": [
      "microservices.outcome.boundaries"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Amazon Web Services, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "microservices-architecture",
    "resourceId": "resource.enrich.p3.consul.discovery",
    "supports": "Service registration, lookup and discovery limits",
    "outcomeIds": [
      "microservices.outcome.boundaries"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (HashiCorp Developer, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "ml-feature-engineering",
    "resourceId": "resource.wave1.sklearn.preprocessing",
    "supports": "Chuẩn hóa số, mã hóa One-Hot/Target encoding an toàn và ColumnTransformer",
    "outcomeIds": [
      "ml-features.outcome.pipeline"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (scikit-learn, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "ml-feature-engineering",
    "resourceId": "resource.wave1.sklearn.evaluation",
    "supports": "Precision, Recall, F1, ROC-AUC vs PR-AUC và scoring trong Cross-Validation",
    "outcomeIds": [
      "ml-features.outcome.pipeline"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (scikit-learn, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "mlops-lifecycle",
    "resourceId": "resource.enrich.p3.mlflow.tracking",
    "supports": "Theo dõi run, tham số, metric và artifacts",
    "outcomeIds": [
      "mlops.outcome.registry",
      "mlops.outcome.tracking"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (MLflow, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "mlops-lifecycle",
    "resourceId": "resource.enrich.p3.mlflow.registry",
    "supports": "Phiên bản, alias và lineage trong Model Registry",
    "outcomeIds": [
      "mlops.outcome.drift",
      "mlops.outcome.registry"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (MLflow, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "mlops-lifecycle",
    "resourceId": "resource.enrich.p3.mlflow.serving",
    "supports": "Triển khai và serving model",
    "outcomeIds": [
      "mlops.outcome.drift",
      "mlops.outcome.registry"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (MLflow, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "mlops-lifecycle",
    "resourceId": "resource.enrich.p3.argo.canary",
    "supports": "Rollout canary theo giai đoạn",
    "outcomeIds": [
      "mlops.outcome.drift",
      "mlops.outcome.registry"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Argo Rollouts, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "mobile-cross-platform-core",
    "resourceId": "resource.enrich.p3.react-native.architecture",
    "supports": "Renderer và giao tiếp native của React Native",
    "outcomeIds": [
      "mobile.outcome.cross-platform"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (React Native, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "mobile-cross-platform-core",
    "resourceId": "resource.enrich.p3.flutter.architecture",
    "supports": "Framework, engine và embedder của Flutter",
    "outcomeIds": [
      "mobile.outcome.cross-platform"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Flutter, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "mobile-cross-platform-core",
    "resourceId": "resource.enrich.p3.react-native.performance",
    "supports": "Profiling JS/UI threads on target devices",
    "outcomeIds": [
      "mobile.outcome.performance"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (React Native, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "mobile-cross-platform-core",
    "resourceId": "resource.enrich.p3.flutter.performance",
    "supports": "Flutter rendering profiling and frame performance",
    "outcomeIds": [
      "mobile.outcome.performance"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Flutter, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "network-protocols-core",
    "resourceId": "resource.network.rfc1034",
    "supports": "DNS concepts, resolver path and cache boundaries",
    "outcomeIds": [
      "net-proto.outcome.dns"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (RFC Editor / IETF, truy cập 2026-10-11) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "network-protocols-core",
    "resourceId": "resource.network.rfc1035",
    "supports": "DNS record types and resolver details",
    "outcomeIds": [
      "net-proto.outcome.dns"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (RFC Editor / IETF, truy cập 2026-10-11) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "neural-network-architectures",
    "resourceId": "resource.enrich.p3.pytorch.training",
    "supports": "Training loop, loss, gradient và optimizer step",
    "outcomeIds": [
      "pytorch.outcome.training-loop"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (PyTorch, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "neural-network-architectures",
    "resourceId": "resource.enrich.p3.pytorch.cnn",
    "supports": "Convolution layers, nn.Module và forward computation",
    "outcomeIds": [
      "pytorch.outcome.cnn"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (PyTorch, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "nextjs-rendering-strategies",
    "resourceId": "resource.enrich.p3.next.server-client",
    "supports": "Server and Client Components",
    "outcomeIds": [
      "nextjs-render.outcome.streaming",
      "nextjs-render.outcome.isr"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Next.js, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "nextjs-rendering-strategies",
    "resourceId": "resource.enrich.p3.next.caching",
    "supports": "Version-sensitive caching layers and cache policy",
    "outcomeIds": [
      "nextjs-render.outcome.isr",
      "nextjs-render.outcome.streaming"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Next.js, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "nodejs-streams-buffers",
    "resourceId": "resource.enrich.p3.node.streams",
    "supports": "Backpressure, pipeline và vòng đời stream",
    "outcomeIds": [
      "nodejs-streams.outcome.backpressure",
      "nodejs-streams.outcome.pipeline"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Node.js, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "playwright-pom-network-mocking",
    "resourceId": "resource.enrich.p3.playwright.pom",
    "supports": "Encapsulating reusable page operations",
    "outcomeIds": [
      "playwright-pom-network-mocking.out.1",
      "playwright-pom-network-mocking.out.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Playwright, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "playwright-pom-network-mocking",
    "resourceId": "resource.enrich.p3.playwright.network",
    "supports": "Observing, intercepting và mocking browser requests",
    "outcomeIds": [
      "playwright-pom-network-mocking.out.2",
      "playwright-pom-network-mocking.out.1"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Playwright, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "postgresql-advanced-types",
    "resourceId": "resource.wave1.pg18.json",
    "supports": "Khác biệt json vs jsonb, toán tử ->>, @>, ? và cấu hình jsonb_path_ops GIN",
    "outcomeIds": [
      "postgres-jsonb.outcome.query",
      "postgres-jsonb.outcome.gin"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (PostgreSQL Global Development Group, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "postgresql-advanced-types",
    "resourceId": "resource.wave1.pg18.textsearch",
    "supports": "Cấu trúc tsvector/tsquery, cấu hình từ điển ngôn ngữ và GIN index cho Full-Text Search",
    "outcomeIds": [
      "postgres-jsonb.outcome.query",
      "postgres-jsonb.outcome.gin"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (PostgreSQL Global Development Group, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "python-advanced-paradigms",
    "resourceId": "resource.enrich.python.tutorial",
    "supports": "Generator sinh dữ liệu lười (lazy evaluation) thay vì giữ danh sách trong RAM; Decorator mở rộng hành vi hàm mà không làm biến dạng mã nguồn gốc; Context manager đảm bảo giải phóng tài nguyên tin cậy",
    "outcomeIds": [
      "python-advanced.outcome.generators",
      "python-advanced.outcome.decorators",
      "python-advanced.outcome.context-managers"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Python Software Foundation, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "python-advanced-paradigms",
    "resourceId": "resource.enrich.python.contextlib",
    "supports": "Generator sinh dữ liệu lười (lazy evaluation) thay vì giữ danh sách trong RAM; Decorator mở rộng hành vi hàm mà không làm biến dạng mã nguồn gốc; Context manager đảm bảo giải phóng tài nguyên tin cậy",
    "outcomeIds": [
      "python-advanced.outcome.generators",
      "python-advanced.outcome.decorators",
      "python-advanced.outcome.context-managers"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Python Software Foundation, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "python-packages-virtualenvs",
    "resourceId": "resource.enrich.python.venv",
    "supports": "Virtual environment ngăn ngừa xung đột phiên bản thư viện dùng chung; Khai báo phụ thuộc cần phân biệt range chấp nhận và lock file chính xác",
    "outcomeIds": [
      "python-pkg.outcome.venv",
      "python-pkg.outcome.lock"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Python Software Foundation, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "rag-architecture-embeddings",
    "resourceId": "resource.enrich.p3.owasp.llm-top10",
    "supports": "Prompt-injection and sensitive-information disclosure risks in LLM applications",
    "outcomeIds": [
      "rag.outcome.pipeline"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OWASP GenAI Security Project, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "rag-architecture-embeddings",
    "resourceId": "resource.enrich.p3.rag.evaluation",
    "supports": "Retrieval and generation metric definitions and limitations",
    "outcomeIds": [
      "rag.outcome.pipeline",
      "rag.outcome.chunking"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Ragas, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "rag-architecture-embeddings",
    "resourceId": "resource.enrich.p3.azure.vector-search",
    "supports": "Vector similarity behavior and retrieval",
    "outcomeIds": [
      "rag.outcome.pipeline",
      "rag.outcome.chunking"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Microsoft Learn, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "react-native-navigation-storage",
    "resourceId": "resource.enrich.mobile.navigation.nesting",
    "supports": "Tổ chức navigator lồng nhau, tham số và cấu hình deep link; kiểm quyền tài nguyên vẫn thuộc backend.",
    "outcomeIds": [
      "react-native-navigation-storage.out.1"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (React Navigation, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "react-native-navigation-storage",
    "resourceId": "resource.enrich.mobile.navigation.linking",
    "supports": "Tổ chức navigator lồng nhau, tham số và cấu hình deep link; kiểm quyền tài nguyên vẫn thuộc backend.",
    "outcomeIds": [
      "react-native-navigation-storage.out.1"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (React Navigation, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "react-native-navigation-storage",
    "resourceId": "resource.enrich.mobile.mmkv",
    "supports": "MMKV persistence đồng bộ, cấu hình và giới hạn theo phiên bản; không áp dụng lời hứa tốc độ chung của marketing.",
    "outcomeIds": [
      "react-native-navigation-storage.out.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Margelo / react-native-mmkv maintainers, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "react-native-navigation-storage",
    "resourceId": "resource.network.rfc9110",
    "supports": "Conditional request, ETag và If-Match cho optimistic concurrency; client/domain tự quyết định chính sách conflict.",
    "outcomeIds": [
      "react-native-navigation-storage.out.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (RFC Editor / IETF, truy cập 2026-10-11) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "react-native-navigation-storage",
    "resourceId": "resource.backend.aws.idempotent-apis",
    "supports": "Idempotency khi retry thao tác ghi; không phải thư viện đồng bộ hoặc chính sách giải quyết xung đột.",
    "outcomeIds": [
      "react-native-navigation-storage.out.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Amazon Builders’ Library, truy cập 2026-10-11) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "redis-data-structures",
    "resourceId": "resource.enrich.p4.redis.types",
    "supports": "Chọn cấu trúc theo thao tác, memory và truy vấn; Sorted Set phù hợp xếp hạng theo score.",
    "outcomeIds": [
      "redis.outcome.structures",
      "redis.outcome.cache-aside"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Redis, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "redis-data-structures",
    "resourceId": "resource.enrich.p4.redis.cache",
    "supports": "Cache-aside đọc nguồn authoritative khi miss, fill cache với TTL và xử lý freshness/invalidation.",
    "outcomeIds": [
      "redis.outcome.cache-aside"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Microsoft Learn, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "redis-data-structures",
    "resourceId": "resource.enrich.p4.redis.persistence",
    "supports": "Persistence và recovery cần theo mức durability của dữ liệu; cache có thể tái dựng, source-of-truth thì không mặc định.",
    "outcomeIds": [
      "redis.outcome.cache-aside"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Redis, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "spring-boot-foundations",
    "resourceId": "resource.wave1.sb41.using",
    "supports": "Tham chiếu chính thức từ Broadcom / Spring (Spring Boot 4.1: Using Spring Boot (Auto-Configuration & Beans)) cho chủ đề Nền tảng Spring Boot.",
    "outcomeIds": [
      "spring-boot-foundations.outcome.di-config",
      "spring-boot-foundations.outcome.profiles"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Broadcom / Spring, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "spring-boot-foundations",
    "resourceId": "resource.wave1.sb41.extconfig",
    "supports": "Tham chiếu chính thức từ Broadcom / Spring (Spring Boot 4.1: Externalized Configuration & Profiles) cho chủ đề Nền tảng Spring Boot.",
    "outcomeIds": [
      "spring-boot-foundations.outcome.di-config",
      "spring-boot-foundations.outcome.profiles"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Broadcom / Spring, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "spring-boot-persistence",
    "resourceId": "resource.enrich.spring.data",
    "supports": "Repository API không phải nơi đặt toàn bộ use case; Transaction chỉ bao bọc invariant cần tính nguyên tử",
    "outcomeIds": [
      "spring-boot-persistence.outcome.repository",
      "spring-boot-persistence.outcome.transaction"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Spring, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "spring-boot-security",
    "resourceId": "resource.enrich.spring.security",
    "supports": "Filter chain thiết lập ranh giới request được xác thực; Authentication không chứng minh ownership",
    "outcomeIds": [
      "spring-boot-security.outcome.authentication",
      "spring-boot-security.outcome.resource-authorization"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Spring, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "spring-boot-testing",
    "resourceId": "resource.enrich.spring.testing",
    "supports": "Unit test và context test trả lời câu hỏi khác nhau; Chọn database test cho claim cần kiểm tra",
    "outcomeIds": [
      "spring-boot-testing.outcome.unit-context",
      "spring-boot-testing.outcome.persistence"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Spring, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "spring-data-jpa",
    "resourceId": "resource.enrich.spring.data",
    "supports": "@Transactional tạo ra proxy quản lý commit hoặc rollback tự động; Bài toán N+1 phát sinh khi truy cập quan hệ Lazy trong vòng lặp",
    "outcomeIds": [
      "spring-jpa.outcome.transactions",
      "spring-jpa.outcome.n-plus-one"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Spring, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "spring-security-jwt",
    "resourceId": "resource.enrich.spring.security",
    "supports": "Kiến trúc servlet filter chain và ranh giới giữa xác thực với phân quyền.",
    "outcomeIds": [
      "spring-sec.outcome.filter-chain",
      "spring-sec.outcome.jwt"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Spring, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "spring-security-jwt",
    "resourceId": "resource.enrich.p4.spring.method-security",
    "supports": "Bật method security và kiểm tra quyền trước khi gọi phương thức bằng PreAuthorize.",
    "outcomeIds": [
      "spring-sec.outcome.jwt",
      "spring-sec.outcome.filter-chain"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Spring Security, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "spring-security-jwt",
    "resourceId": "resource.enrich.p4.spring.authentication",
    "supports": "AuthenticationManager, provider và luồng xác thực thông tin đăng nhập.",
    "outcomeIds": [
      "spring-sec.outcome.filter-chain",
      "spring-sec.outcome.jwt"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Spring Security, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "sql-indexing-query-plans",
    "resourceId": "resource.src.official.mysql",
    "supports": "Ngữ cảnh query planning của engine; cơ chế clustered/secondary index của InnoDB tra chương MySQL riêng.",
    "outcomeIds": [
      "sql-index.outcome.explain",
      "sql-index.outcome.composite"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Oracle Corporation, truy cập 2026-10-11) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "sql-indexing-query-plans",
    "resourceId": "resource.enrich.p4.mysql.clustered",
    "supports": "Clustered primary-key storage và secondary indexes của InnoDB; đối chiếu với heap và CLUSTER của PostgreSQL.",
    "outcomeIds": [
      "sql-index.outcome.explain",
      "sql-index.outcome.composite"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (MySQL, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "statistics-experimental-reasoning",
    "resourceId": "resource.enrich.statistics.distribution",
    "supports": "Biến thiên và phân phối",
    "outcomeIds": [
      "statistics-experimental-reasoning.outcome.1"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OpenStax / Rice University, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "statistics-experimental-reasoning",
    "resourceId": "resource.enrich.statistics.sampling",
    "supports": "Độ bất định do lấy mẫu",
    "outcomeIds": [
      "statistics-experimental-reasoning.outcome.2",
      "statistics-experimental-reasoning.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OpenStax / Rice University, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "statistics-experimental-reasoning",
    "resourceId": "resource.enrich.statistics.interval",
    "supports": "Độ bất định do lấy mẫu",
    "outcomeIds": [
      "statistics-experimental-reasoning.outcome.2",
      "statistics-experimental-reasoning.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OpenStax / Rice University, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "statistics-experimental-reasoning",
    "resourceId": "resource.enrich.statistics.hypotheses",
    "supports": "So sánh và giới hạn suy luận nhân quả",
    "outcomeIds": [
      "statistics-experimental-reasoning.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OpenStax / Rice University, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "statistics-experimental-reasoning",
    "resourceId": "resource.enrich.statistics.experiment",
    "supports": "So sánh và giới hạn suy luận nhân quả",
    "outcomeIds": [
      "statistics-experimental-reasoning.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OpenStax / Rice University, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "system-design-principles",
    "resourceId": "resource.enrich.more.system.cap",
    "supports": "Phát biểu CAP và giới hạn của consistency/availability khi có network partition",
    "outcomeIds": [
      "sys-design.outcome.cap"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Seth Gilbert and Nancy Lynch; MIT CSAIL, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "system-design-principles",
    "resourceId": "resource.enrich.more.system.pacelc",
    "supports": "PACELC mô tả trade-off latency-consistency ngoài partition",
    "outcomeIds": [
      "sys-design.outcome.cap",
      "sys-design.outcome.scale-out"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Daniel Abadi; DBMS Musings, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "system-design-principles",
    "resourceId": "resource.enrich.more.system.reliability",
    "supports": "Độ tin cậy, miền lỗi, phục hồi và tính sẵn sàng trong vận hành.",
    "outcomeIds": [
      "sys-design.outcome.cap",
      "sys-design.outcome.scale-out"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (AWS Well-Architected, truy cập 2026-10-14) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "terraform-modules-workspaces",
    "resourceId": "resource.wave1.tf.modules",
    "supports": "Tài liệu đối chiếu cho: Remote State Locking, Pinning Versions & Plan-Before-Apply Workflow",
    "outcomeIds": [
      "terraform-modules-workspaces.out.1",
      "terraform-modules-workspaces.out.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (HashiCorp, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "terraform-modules-workspaces",
    "resourceId": "resource.wave1.tf.workspaces",
    "supports": "Tài liệu đối chiếu cho: Remote State Locking, Pinning Versions & Plan-Before-Apply Workflow",
    "outcomeIds": [
      "terraform-modules-workspaces.out.1",
      "terraform-modules-workspaces.out.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (HashiCorp, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "test-driven-development",
    "resourceId": "resource.wave1.fowler.tdd",
    "supports": "Tài liệu đối chiếu cho: Test Behavior vs Implementation Details & Balanced Test Doubles",
    "outcomeIds": [
      "tdd.outcome.cycle",
      "tdd.outcome.test-doubles"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Martin Fowler, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "test-driven-development",
    "resourceId": "resource.wave1.fowler.testdouble",
    "supports": "Tài liệu đối chiếu cho: Test Behavior vs Implementation Details & Balanced Test Doubles",
    "outcomeIds": [
      "tdd.outcome.cycle",
      "tdd.outcome.test-doubles"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Martin Fowler, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "css-cascade-box-model",
    "resourceId": "resource.wave1.mdn.css-cascade",
    "supports": "Cơ chế Cascade, @layer và Specificity tuple",
    "outcomeIds": [
      "css-cascade-box-model.outcome.1"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (MDN Web Docs, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "css-cascade-box-model",
    "resourceId": "resource.wave1.mdn.css-box-model",
    "supports": "content-box, border-box và gộp margin",
    "outcomeIds": [
      "css-cascade-box-model.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (MDN Web Docs, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "css-cascade-box-model",
    "resourceId": "resource.wave1.mdn.css-stacking",
    "supports": "Nguyên nhân hình thành Stacking Context và z-index",
    "outcomeIds": [
      "css-cascade-box-model.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (MDN Web Docs, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "css-animations-architecture",
    "resourceId": "resource.wave1.mdn.css-animations",
    "supports": "Cú pháp keyframes, animation-fill-mode và timing function",
    "outcomeIds": [
      "css-animations-architecture.outcome.1",
      "css-animations-architecture.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (MDN Web Docs, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "css-animations-architecture",
    "resourceId": "resource.wave1.webdev.css-animations",
    "supports": "Tối ưu GPU compositing, reduced-motion và quy chuẩn motion UI",
    "outcomeIds": [
      "css-animations-architecture.outcome.1",
      "css-animations-architecture.outcome.2",
      "css-animations-architecture.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Google web.dev, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "html-forms-media-seo",
    "resourceId": "resource.wave1.mdn.html-form-validation",
    "supports": "Input validation, thuộc tính HTML5 và Constraint Validation API",
    "outcomeIds": [
      "html-forms-media-seo.outcome.1"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (MDN Web Docs, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "html-forms-media-seo",
    "resourceId": "resource.wave1.mdn.html-picture",
    "supports": "Lựa chọn định dạng ảnh và art direction bằng <picture> + srcset",
    "outcomeIds": [
      "html-forms-media-seo.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (MDN Web Docs, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "html-forms-media-seo",
    "resourceId": "resource.wave1.webdev.seo-metadata",
    "supports": "Meta description, canonical link và thẻ chia sẻ mạng xã hội",
    "outcomeIds": [
      "html-forms-media-seo.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Google web.dev, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "js-scope-closures-oop",
    "resourceId": "resource.wave1.mdn.js-closures",
    "supports": "Cơ chế closure, đóng gói trạng thái và bẫy biến trong vòng lặp",
    "outcomeIds": [
      "js-scope-closures-oop.outcome.1"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (MDN Web Docs, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "js-scope-closures-oop",
    "resourceId": "resource.wave1.mdn.js-inheritance",
    "supports": "Chuỗi prototype, Object.create, class và quy tắc binding this",
    "outcomeIds": [
      "js-scope-closures-oop.outcome.2",
      "js-scope-closures-oop.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (MDN Web Docs, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "js-async-dom-apis",
    "resourceId": "resource.wave1.mdn.js-event-loop",
    "supports": "Cơ chế Call Stack, Microtasks và Task scheduling trong trình duyệt",
    "outcomeIds": [
      "js-async-dom-apis.outcome.1"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (MDN Web Docs, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "js-async-dom-apis",
    "resourceId": "resource.wave1.mdn.js-fetch",
    "supports": "Kiểm tra response.ok, hủy request với AbortController và xử lý lỗi HTTP",
    "outcomeIds": [
      "js-async-dom-apis.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (MDN Web Docs, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "js-async-dom-apis",
    "resourceId": "resource.wave1.mdn.js-dom-events",
    "supports": "Event capturing/bubbling, target vs currentTarget và delegation",
    "outcomeIds": [
      "js-async-dom-apis.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (MDN Web Docs, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "ts-type-system-generics",
    "resourceId": "resource.wave1.ts.generics",
    "supports": "Generic functions, constraints và indexed access types",
    "outcomeIds": [
      "ts-type-system-generics.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Microsoft TypeScript, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "ts-type-system-generics",
    "resourceId": "resource.wave1.ts.narrowing",
    "supports": "Control flow narrowing, type predicates và exhaustive never",
    "outcomeIds": [
      "ts-type-system-generics.outcome.1"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Microsoft TypeScript, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "ts-type-system-generics",
    "resourceId": "resource.wave1.ts.utility-types",
    "supports": "Pick, Omit, Partial, Record, ReturnType và biến đổi kiểu",
    "outcomeIds": [
      "ts-type-system-generics.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Microsoft TypeScript, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "ts-tsconfig-zod-boundaries",
    "resourceId": "resource.wave1.ts.tsconfig",
    "supports": "Ý nghĩa các cờ strict, noUncheckedIndexedAccess và moduleResolution",
    "outcomeIds": [
      "ts-tsconfig-zod-boundaries.outcome.1",
      "ts-tsconfig-zod-boundaries.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Microsoft TypeScript, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "ts-tsconfig-zod-boundaries",
    "resourceId": "resource.wave1.zod.intro",
    "supports": "Validation dữ liệu runtime bằng safeParse và suy diễn z.infer",
    "outcomeIds": [
      "ts-tsconfig-zod-boundaries.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Zod, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "react-hooks-state-architecture",
    "resourceId": "resource.wave1.react.hooks-rules",
    "supports": "Nguyên lý thứ tự Hook và cách tổ chức điều kiện bên trong Hook",
    "outcomeIds": [
      "react-hooks-state-architecture.outcome.1",
      "react-hooks-state-architecture.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (React / Meta, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "react-hooks-state-architecture",
    "resourceId": "resource.wave1.react.effects",
    "supports": "Loại bỏ derived-state Effect dư thừa, event handlers và cleanup Effects",
    "outcomeIds": [
      "react-hooks-state-architecture.outcome.2",
      "react-hooks-state-architecture.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (React / Meta, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "react-routing-tanstack-query",
    "resourceId": "resource.wave1.reactrouter.home",
    "supports": "Nested Routes, Outlet, navigation và URL params trong React Router",
    "outcomeIds": [
      "react-routing-tanstack-query.outcome.1"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Remix Software / React Router, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "react-routing-tanstack-query",
    "resourceId": "resource.wave1.tanstack.query",
    "supports": "Cơ chế queryKey, staleTime, gcTime, deduping và mutation invalidation",
    "outcomeIds": [
      "react-routing-tanstack-query.outcome.2",
      "react-routing-tanstack-query.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (TanStack, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "nextjs-server-actions-middleware",
    "resourceId": "resource.wave1.nextjs.server-actions",
    "supports": "Cơ chế Server Actions, form action, bảo mật và revalidatePath/revalidateTag",
    "outcomeIds": [
      "nextjs-server-actions-middleware.outcome.1",
      "nextjs-server-actions-middleware.outcome.2",
      "nextjs-server-actions-middleware.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Vercel / Next.js, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "nextjs-server-actions-middleware",
    "resourceId": "resource.wave1.nextjs.middleware",
    "supports": "Route Handlers HTTP methods và giới hạn xử lý request trong App Router",
    "outcomeIds": [
      "nextjs-server-actions-middleware.outcome.2",
      "nextjs-server-actions-middleware.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Vercel / Next.js, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "angular-routing-forms-testing",
    "resourceId": "resource.wave1.angular.routing",
    "supports": "Lazy loadComponent và Functional Guards CanActivateFn",
    "outcomeIds": [
      "angular-routing-forms-testing.outcome.1"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Google Angular, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "angular-routing-forms-testing",
    "resourceId": "resource.wave1.angular.forms",
    "supports": "Typed Reactive Forms, Validators và valueChanges",
    "outcomeIds": [
      "angular-routing-forms-testing.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Google Angular, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "angular-routing-forms-testing",
    "resourceId": "resource.wave1.angular.testing",
    "supports": "TestBed, provideHttpClientTesting và HttpTestingController",
    "outcomeIds": [
      "angular-routing-forms-testing.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Google Angular, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "frontend-state-security-build",
    "resourceId": "resource.wave1.vite.guide",
    "supports": "Cơ chế Vite ESM dev server, production bundle và env variables",
    "outcomeIds": [
      "frontend-state-security-build.outcome.1"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Vite / VoidZero, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "frontend-state-security-build",
    "resourceId": "resource.wave1.owasp.dom-xss",
    "supports": "Các DOM sinks nguy hiểm, ngăn URL scheme javascript: và sanitization",
    "outcomeIds": [
      "frontend-state-security-build.outcome.2",
      "frontend-state-security-build.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OWASP Foundation, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "frontend-state-security-build",
    "resourceId": "resource.wave1.mdn.csp",
    "supports": "Chính sách Content Security Policy và cô lập thực thi script",
    "outcomeIds": [
      "frontend-state-security-build.outcome.2",
      "frontend-state-security-build.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (MDN Web Docs, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "nodejs-frameworks-databases",
    "resourceId": "resource.wave1.fastify.docs",
    "supports": "Plugin architecture, validation schema và hook lifecycle trong Fastify",
    "outcomeIds": [
      "nodejs-frameworks-databases.outcome.1",
      "nodejs-frameworks-databases.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Fastify, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "nodejs-frameworks-databases",
    "resourceId": "resource.wave1.express.routing",
    "supports": "Routing, error middleware 4 tham số và xử lý vòng đời HTTP trên Express",
    "outcomeIds": [
      "nodejs-frameworks-databases.outcome.1",
      "nodejs-frameworks-databases.outcome.2",
      "nodejs-frameworks-databases.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OpenJS Foundation / Express, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "nodejs-testing-profiling",
    "resourceId": "resource.wave1.node.test-runner",
    "supports": "Built-in test runner, mock timers và assertion trong Node.js",
    "outcomeIds": [
      "nodejs-testing-profiling.outcome.1",
      "nodejs-testing-profiling.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Node.js / OpenJS Foundation, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "nodejs-testing-profiling",
    "resourceId": "resource.wave1.node.event-loop",
    "supports": "Phân loại công việc chặn Event Loop/Worker Pool và giám sát hiệu năng",
    "outcomeIds": [
      "nodejs-testing-profiling.outcome.2",
      "nodejs-testing-profiling.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Node.js / OpenJS Foundation, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "python-oop-typing-pytest",
    "resourceId": "resource.wave1.python.classes",
    "supports": "Classes, scope thuộc tính class vs instance và Dunder/Dataclass design",
    "outcomeIds": [
      "python-oop-typing-pytest.outcome.1"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Python Software Foundation, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "python-oop-typing-pytest",
    "resourceId": "resource.wave1.python.typing",
    "supports": "Type Hints, Protocol, TypedDict và kiểm tra kiểu tĩnh",
    "outcomeIds": [
      "python-oop-typing-pytest.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Python Software Foundation, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "python-oop-typing-pytest",
    "resourceId": "resource.wave1.pytest.getting-started",
    "supports": "pytest assert introspection, fixtures, parametrize và monkeypatch",
    "outcomeIds": [
      "python-oop-typing-pytest.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (pytest, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "python-asyncio-web-apis",
    "resourceId": "resource.wave1.python.asyncio",
    "supports": "TaskGroup, Semaphore, timeout và quy tắc không block event loop",
    "outcomeIds": [
      "python-asyncio-web-apis.outcome.1",
      "python-asyncio-web-apis.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Python Software Foundation, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "python-asyncio-web-apis",
    "resourceId": "resource.wave1.fastapi.async",
    "supports": "Phân biệt hành vi thực thi async def và def trong FastAPI",
    "outcomeIds": [
      "python-asyncio-web-apis.outcome.2",
      "python-asyncio-web-apis.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (FastAPI / Sebastián Ramírez, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "java-oop-collections-generics",
    "resourceId": "resource.wave1.java.generics",
    "supports": "Generic bounds, invariant collections, PECS wildcards và Type Erasure",
    "outcomeIds": [
      "java-oop-collections-generics.outcome.1",
      "java-oop-collections-generics.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Oracle, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "java-oop-collections-generics",
    "resourceId": "resource.wave1.java.records",
    "supports": "Record classes, compact constructor, immutability và sealed hierarchies",
    "outcomeIds": [
      "java-oop-collections-generics.outcome.1",
      "java-oop-collections-generics.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Oracle, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "java-streams-functional",
    "resourceId": "resource.wave1.java.streams",
    "supports": "Lazy evaluation, Collectors, flatMap, non-interference và parallelStream caveats",
    "outcomeIds": [
      "java-streams-functional.outcome.1",
      "java-streams-functional.outcome.3",
      "java-streams-functional.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Oracle, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "java-streams-functional",
    "resourceId": "resource.wave1.java.lambda",
    "supports": "Functional interfaces, effectively final capture và method references",
    "outcomeIds": [
      "java-streams-functional.outcome.3",
      "java-streams-functional.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Oracle, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "java-junit-mockito-testing",
    "resourceId": "resource.wave1.junit5.userguide",
    "supports": "Test lifecycle, @ParameterizedTest, assertAll và assertThrows trong JUnit 5",
    "outcomeIds": [
      "java-junit-mockito-testing.outcome.1",
      "java-junit-mockito-testing.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (JUnit Team, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "java-junit-mockito-testing",
    "resourceId": "resource.wave1.mockito.docs",
    "supports": "Strict stubbing, verify, ArgumentCaptor và giới hạn sử dụng mock",
    "outcomeIds": [
      "java-junit-mockito-testing.outcome.2",
      "java-junit-mockito-testing.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Mockito, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "sql-views-constraints-triggers",
    "resourceId": "resource.wave1.pg18.views-constraints",
    "supports": "CHECK, UNIQUE, FOREIGN KEY ON DELETE actions và Generated Columns",
    "outcomeIds": [
      "sql-views-constraints-triggers.outcome.1",
      "sql-views-constraints-triggers.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (PostgreSQL Global Development Group, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "sql-views-constraints-triggers",
    "resourceId": "resource.wave1.pg18.triggers",
    "supports": "Cơ chế BEFORE/AFTER trigger, ROW vs STATEMENT và đánh đổi bảo trì",
    "outcomeIds": [
      "sql-views-constraints-triggers.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (PostgreSQL Global Development Group, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "postgresql-mvcc-vacuum-backup",
    "resourceId": "resource.wave1.pg18.mvcc",
    "supports": "Snapshot isolation, xmin/xmax và lý do readers/writers không chặn nhau",
    "outcomeIds": [
      "postgresql-mvcc-vacuum-backup.outcome.1"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (PostgreSQL Global Development Group, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "postgresql-mvcc-vacuum-backup",
    "resourceId": "resource.wave1.pg18.vacuum-backup",
    "supports": "Thu hồi dead tuples, visibility map, chống XID wraparound và VACUUM vs VACUUM FULL",
    "outcomeIds": [
      "postgresql-mvcc-vacuum-backup.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (PostgreSQL Global Development Group, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "postgresql-mvcc-vacuum-backup",
    "resourceId": "resource.wave1.pg18.backup-dump",
    "supports": "Logical pg_dump, pg_restore và Physical WAL Archiving cho PITR",
    "outcomeIds": [
      "postgresql-mvcc-vacuum-backup.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (PostgreSQL Global Development Group, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "postgresql-window-cte-security",
    "resourceId": "resource.wave1.pg18.window-functions",
    "supports": "Cú pháp PARTITION BY, ORDER BY, ROW_NUMBER, LAG và Window Frames",
    "outcomeIds": [
      "postgresql-window-cte-security.outcome.1",
      "postgresql-window-cte-security.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (PostgreSQL Global Development Group, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "postgresql-window-cte-security",
    "resourceId": "resource.wave1.pg18.rls",
    "supports": "ENABLE ROW LEVEL SECURITY, USING vs WITH CHECK và FORCE RLS cho table owner",
    "outcomeIds": [
      "postgresql-window-cte-security.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (PostgreSQL Global Development Group, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "redis-persistence-cluster",
    "resourceId": "resource.wave1.redis.eviction",
    "supports": "Cấu hình maxmemory, LRU vs LFU vs volatile policies và ứng xử khi đầy RAM",
    "outcomeIds": [
      "redis-persistence-cluster.outcome.1",
      "redis-persistence-cluster.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Redis, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "redis-persistence-cluster",
    "resourceId": "resource.wave1.redis.cluster",
    "supports": "16384 Hash Slots, Hash Tags, Replication và mở rộng Redis Cluster",
    "outcomeIds": [
      "redis-persistence-cluster.outcome.1",
      "redis-persistence-cluster.outcome.3",
      "redis-persistence-cluster.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Redis, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "redis-rate-limiting-pubsub",
    "resourceId": "resource.wave1.redis.ratelimit",
    "supports": "Rate limiting thuật toán Token/Sliding Window và thực thi nguyên tử với Lua",
    "outcomeIds": [
      "redis-rate-limiting-pubsub.outcome.1",
      "redis-rate-limiting-pubsub.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Redis, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "redis-rate-limiting-pubsub",
    "resourceId": "resource.wave1.redis.pubsub",
    "supports": "Cơ chế Pub/Sub fire-and-forget, pattern subscribe và so sánh với Streams",
    "outcomeIds": [
      "redis-rate-limiting-pubsub.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Redis, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "networking-switching-nat-firewall",
    "resourceId": "resource.wave1.cloudflare.firewall",
    "supports": "So sánh Stateful Security Group với Stateless Network ACL và quy tắc default-deny",
    "outcomeIds": [
      "networking-switching-nat-firewall.outcome.1",
      "networking-switching-nat-firewall.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Amazon Web Services, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "networking-switching-nat-firewall",
    "resourceId": "resource.wave1.ietf.rfc3022",
    "supports": "Đặc tả Traditional NAT, NAPT (Port Translation) và bảng ánh xạ IP:Port",
    "outcomeIds": [
      "networking-switching-nat-firewall.outcome.1",
      "networking-switching-nat-firewall.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (IETF, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "docker-multistage-buildkit",
    "resourceId": "resource.wave1.docker.multistage",
    "supports": "Multi-stage target builds, COPY --from và tối giản runtime image",
    "outcomeIds": [
      "docker-multistage-buildkit.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Docker, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "docker-multistage-buildkit",
    "resourceId": "resource.wave1.docker.build-cache",
    "supports": "Layer invalidation rules, BuildKit cache mounts và secret mounts",
    "outcomeIds": [
      "docker-multistage-buildkit.outcome.1",
      "docker-multistage-buildkit.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Docker, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "docker-networking-volumes",
    "resourceId": "resource.wave1.docker.network",
    "supports": "Default vs user-defined bridge, embedded DNS, host/none drivers và published ports",
    "outcomeIds": [
      "docker-networking-volumes.outcome.1",
      "docker-networking-volumes.outcome.3",
      "docker-networking-volumes.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Docker, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "docker-networking-volumes",
    "resourceId": "resource.wave1.docker.volumes",
    "supports": "Named volumes, bind mounts, tmpfs, read-only mounts và dọn dẹp volume",
    "outcomeIds": [
      "docker-networking-volumes.outcome.2",
      "docker-networking-volumes.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Docker, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "k8s-workloads-storage",
    "resourceId": "resource.wave1.k8s.workloads",
    "supports": "Deployment rolling updates, ReplicaSets và chiến lược điều phối Workload",
    "outcomeIds": [
      "k8s-workloads-storage.outcome.1",
      "k8s-workloads-storage.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (CNCF / Kubernetes, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "k8s-workloads-storage",
    "resourceId": "resource.wave1.k8s.persistent-volumes",
    "supports": "PV/PVC binding, StorageClass, AccessModes (RWO/RWX) và Reclaim Policy",
    "outcomeIds": [
      "k8s-workloads-storage.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (CNCF / Kubernetes, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "k8s-rbac-autoscaling-helm",
    "resourceId": "resource.wave1.k8s.rbac",
    "supports": "Role, ClusterRole, RoleBinding, ServiceAccount và least-privilege",
    "outcomeIds": [
      "k8s-rbac-autoscaling-helm.outcome.1"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (CNCF / Kubernetes, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "k8s-rbac-autoscaling-helm",
    "resourceId": "resource.wave1.k8s.hpa",
    "supports": "HPA scaling algorithms, dependency vào metrics-server và resources.requests",
    "outcomeIds": [
      "k8s-rbac-autoscaling-helm.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (CNCF / Kubernetes, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "k8s-rbac-autoscaling-helm",
    "resourceId": "resource.wave1.helm.docs",
    "supports": "Helm charts, values override, upgrade/rollback lifecycle",
    "outcomeIds": [
      "k8s-rbac-autoscaling-helm.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (CNCF / Helm, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "aws-iam-kms-governance",
    "resourceId": "resource.wave1.aws.iam-evaluation",
    "supports": "Logic đánh giá Explicit Deny, SCP, Permissions Boundary và Cross-Account access",
    "outcomeIds": [
      "aws-iam-kms-governance.outcome.1",
      "aws-iam-kms-governance.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Amazon Web Services, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "aws-iam-kms-governance",
    "resourceId": "resource.wave1.aws.kms",
    "supports": "KMS Key Policy, Data Keys, Envelope Encryption và kiểm toán CloudTrail",
    "outcomeIds": [
      "aws-iam-kms-governance.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Amazon Web Services, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "aws-serverless-monitoring",
    "resourceId": "resource.wave1.aws.cloudwatch",
    "supports": "Thu thập CloudWatch Metrics, Logs Insights query và Alarms giám sát",
    "outcomeIds": [
      "aws-serverless-monitoring.outcome.1",
      "aws-serverless-monitoring.outcome.2",
      "aws-serverless-monitoring.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Amazon Web Services, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "aws-serverless-monitoring",
    "resourceId": "resource.wave1.finops.framework",
    "supports": "Chu kỳ Inform/Optimize/Operate trong FinOps, cost visibility và optimization",
    "outcomeIds": [
      "aws-serverless-monitoring.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (FinOps Foundation, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "linux-networking-tls-troubleshoot",
    "resourceId": "resource.wave1.linux.man-ip-ss",
    "supports": "Lệnh ss(8), socket states, filtering TCP/UDP và công cụ chẩn đoán Linux network",
    "outcomeIds": [
      "linux-networking-tls-troubleshoot.outcome.1",
      "linux-networking-tls-troubleshoot.outcome.2",
      "linux-networking-tls-troubleshoot.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (The Linux man-pages project, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "linux-networking-tls-troubleshoot",
    "resourceId": "resource.wave1.linux.man-journalctl",
    "supports": "Truy vết log hệ thống systemd-networkd / systemd-resolved khi mạng lỗi",
    "outcomeIds": [
      "linux-networking-tls-troubleshoot.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (systemd, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "linux-storage-journald-perf",
    "resourceId": "resource.wave1.linux.man-journalctl",
    "supports": "Cú pháp journalctl, lọc unit/priority/time, kiểm tra boot trước và giới hạn journal",
    "outcomeIds": [
      "linux-storage-journald-perf.outcome.1",
      "linux-storage-journald-perf.outcome.2",
      "linux-storage-journald-perf.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (systemd, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "linux-storage-journald-perf",
    "resourceId": "resource.wave1.linux.man-ip-ss",
    "supports": "Lọc theo PID/socket liên kết tiến trình và thông số kernel runtime",
    "outcomeIds": [
      "linux-storage-journald-perf.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (The Linux man-pages project, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "cloud-iam-cost-disaster-recovery",
    "resourceId": "resource.wave1.aws.well-architected-rel",
    "supports": "Định nghĩa RPO/RTO và 4 mô hình Disaster Recovery trên đám mây",
    "outcomeIds": [
      "cloud-iam-cost-disaster-recovery.outcome.1",
      "cloud-iam-cost-disaster-recovery.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Amazon Web Services, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "cloud-iam-cost-disaster-recovery",
    "resourceId": "resource.wave1.finops.framework",
    "supports": "Chi phí lựa chọn mô hình tính toán, tagging allocation và quản trị chi phí cloud",
    "outcomeIds": [
      "cloud-iam-cost-disaster-recovery.outcome.2",
      "cloud-iam-cost-disaster-recovery.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (FinOps Foundation, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "cloud-iam-cost-disaster-recovery",
    "resourceId": "resource.wave1.aws.iam-evaluation",
    "supports": "Cách ly tài khoản Backup Vault đa tài khoản bằng SCP và IAM cross-account",
    "outcomeIds": [
      "cloud-iam-cost-disaster-recovery.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Amazon Web Services, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "devops-gitops-deployment-strategies",
    "resourceId": "resource.wave1.argocd.docs",
    "supports": "Kiến trúc Pull-based GitOps, Application manifest, Sync, Drift detection và App of Apps",
    "outcomeIds": [
      "devops-gitops-deployment-strategies.outcome.1",
      "devops-gitops-deployment-strategies.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (CNCF / Argo Project, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "devops-gitops-deployment-strategies",
    "resourceId": "resource.wave1.fowler.canary",
    "supports": "Canary Release, thu nhỏ blast radius, giám sát metrics và tương thích rollback",
    "outcomeIds": [
      "devops-gitops-deployment-strategies.outcome.2",
      "devops-gitops-deployment-strategies.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Martin Fowler, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "devsecops-secrets-sbom-supply-chain",
    "resourceId": "resource.wave1.hashicorp.vault",
    "supports": "Dynamic secrets, leases TTL, auto-revocation và tách khỏi secret tĩnh",
    "outcomeIds": [
      "devsecops-secrets-sbom-supply-chain.outcome.1"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (HashiCorp, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "devsecops-secrets-sbom-supply-chain",
    "resourceId": "resource.wave1.sigstore.cosign",
    "supports": "Ký keyless OIDC với Cosign, Fulcio, Rekor và kiểm chứng digest trước deploy",
    "outcomeIds": [
      "devsecops-secrets-sbom-supply-chain.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Linux Foundation / Sigstore, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "devsecops-secrets-sbom-supply-chain",
    "resourceId": "resource.wave1.cisa.sbom",
    "supports": "Chuẩn CycloneDX (ECMA-424) / SPDX và quản lý rủi ro phụ thuộc VEX",
    "outcomeIds": [
      "devsecops-secrets-sbom-supply-chain.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OWASP Foundation / CycloneDX, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "data-orchestration-airflow-dbt",
    "resourceId": "resource.wave1.airflow.concepts",
    "supports": "DAG scheduling, data interval, dynamic DAG best practices và idempotency",
    "outcomeIds": [
      "data-orchestration-airflow-dbt.outcome.1",
      "data-orchestration-airflow-dbt.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Apache Software Foundation, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "data-orchestration-airflow-dbt",
    "resourceId": "resource.wave1.dbt.models",
    "supports": "dbt models, ref(), view/table/incremental materializations và schema testing",
    "outcomeIds": [
      "data-orchestration-airflow-dbt.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (dbt Labs, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "data-formats-parquet-iceberg",
    "resourceId": "resource.wave1.parquet.docs",
    "supports": "Kiến trúc Row Group, Column Chunk, Footer statistics và columnar encoding",
    "outcomeIds": [
      "data-formats-parquet-iceberg.outcome.1",
      "data-formats-parquet-iceberg.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Apache Software Foundation, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "data-formats-parquet-iceberg",
    "resourceId": "resource.wave1.iceberg.spec",
    "supports": "Schema evolution theo ID, Hidden partitioning và In-place Partition evolution trong Iceberg",
    "outcomeIds": [
      "data-formats-parquet-iceberg.outcome.2",
      "data-formats-parquet-iceberg.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Apache Software Foundation, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "data-pandas-cleaning-features",
    "resourceId": "resource.wave1.pandas.userguide",
    "supports": "Ngữ nghĩa NA/NaN, nullable dtypes, fillna/interpolate và tránh làm lệch dữ liệu khi impute",
    "outcomeIds": [
      "data-pandas-cleaning-features.outcome.1",
      "data-pandas-cleaning-features.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (pandas, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "data-pandas-cleaning-features",
    "resourceId": "resource.wave1.polars.userguide",
    "supports": "Polars Expressions, LazyFrame query optimization và Apache Arrow execution",
    "outcomeIds": [
      "data-pandas-cleaning-features.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Polars, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "analytics-metrics-experimentation",
    "resourceId": "resource.wave1.evanmiller.ab",
    "supports": "Tính cỡ mẫu trước thí nghiệm, tỷ lệ chuyển đổi và sai lệch độ chính xác khi nhìn sớm",
    "outcomeIds": [
      "analytics-metrics-experimentation.outcome.2",
      "analytics-metrics-experimentation.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (NIST, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "analytics-metrics-experimentation",
    "resourceId": "resource.wave1.nist.hypothesis",
    "supports": "Kiểm định giả thuyết thống kê, α/β, Power và diễn giải ý nghĩa thống kê vs thực tiễn",
    "outcomeIds": [
      "analytics-metrics-experimentation.outcome.1",
      "analytics-metrics-experimentation.outcome.2",
      "analytics-metrics-experimentation.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (NIST, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "bi-storytelling-kpi-governance",
    "resourceId": "resource.wave1.metricflow.semantic",
    "supports": "Định nghĩa Semantic Model, Ratio Metrics, Dimensions và tránh Metric Drift giữa các BI tools",
    "outcomeIds": [
      "bi-storytelling-kpi-governance.outcome.1",
      "bi-storytelling-kpi-governance.outcome.2",
      "bi-storytelling-kpi-governance.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (dbt Labs, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "bi-storytelling-kpi-governance",
    "resourceId": "resource.wave1.dbt.models",
    "supports": "Cấu trúc tầng Mart sạch làm nền dữ liệu chuẩn cho BI và tính toàn vẹn số liệu",
    "outcomeIds": [
      "bi-storytelling-kpi-governance.outcome.1",
      "bi-storytelling-kpi-governance.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (dbt Labs, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "ai-math-optimization-foundations",
    "resourceId": "resource.wave1.google.ml-gradient",
    "supports": "Loss function, đạo hàm riêng, Stochastic Gradient Descent và chọn Learning Rate",
    "outcomeIds": [
      "ai-math-optimization-foundations.outcome.2",
      "ai-math-optimization-foundations.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Google Developers, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "ai-math-optimization-foundations",
    "resourceId": "resource.wave1.numpy.basics",
    "supports": "Vectors, matrices, shape broadcasting và vectorized dot product trong NumPy",
    "outcomeIds": [
      "ai-math-optimization-foundations.outcome.1",
      "ai-math-optimization-foundations.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (NumPy, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "llm-evals-agents-guardrails",
    "resourceId": "resource.wave1.openai.evals",
    "supports": "Thiết kế eval dataset, rubric chấm tự động, regression gates và kiểm thử lặp lại",
    "outcomeIds": [
      "llm-evals-agents-guardrails.outcome.1",
      "llm-evals-agents-guardrails.outcome.2"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OpenAI, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "llm-evals-agents-guardrails",
    "resourceId": "resource.wave1.owasp.llm-top10",
    "supports": "OWASP LLM01 Prompt Injection, LLM02 Sensitive Disclosure, LLM05 Improper Output, LLM06 Excessive Agency",
    "outcomeIds": [
      "llm-evals-agents-guardrails.outcome.2",
      "llm-evals-agents-guardrails.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (OWASP Foundation, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "qa-test-design-techniques",
    "resourceId": "resource.wave1.istqb.glossary",
    "supports": "Định nghĩa chuẩn ISTQB về Equivalence Partitioning, BVA, Decision Table và State Transition",
    "outcomeIds": [
      "qa-test-design-techniques.outcome.1",
      "qa-test-design-techniques.outcome.2",
      "qa-test-design-techniques.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (ISTQB, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "qa-test-design-techniques",
    "resourceId": "resource.src.official.istqb",
    "supports": "Khung phương pháp kiểm thử hộp đen (Black-box testing) và đánh giá bao phủ thử nghiệm",
    "outcomeIds": [
      "qa-test-design-techniques.outcome.1",
      "qa-test-design-techniques.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (International Software Testing Qualifications Board, truy cập 2026-10-11) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "qa-performance-testing-k6",
    "resourceId": "resource.wave1.k6.docs",
    "supports": "Virtual Users, Executors (ramping-vus vs ramping-arrival-rate), SharedArray và Scenarios",
    "outcomeIds": [
      "qa-performance-testing-k6.outcome.1",
      "qa-performance-testing-k6.outcome.2",
      "qa-performance-testing-k6.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Grafana Labs, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "qa-performance-testing-k6",
    "resourceId": "resource.wave1.k6.thresholds",
    "supports": "Định nghĩa SLA Thresholds, Checks, Sub-metrics tags và Exit Codes trong CI",
    "outcomeIds": [
      "qa-performance-testing-k6.outcome.2",
      "qa-performance-testing-k6.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Grafana Labs, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "system-design-scalability-patterns",
    "resourceId": "resource.wave1.azure.sharding",
    "supports": "Chiến lược Lookup/Range/Hash Sharding, Hot Spots, Resharding và trade-off thiết kế",
    "outcomeIds": [
      "system-design-scalability-patterns.outcome.1",
      "system-design-scalability-patterns.outcome.2",
      "system-design-scalability-patterns.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Microsoft Learn, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  },
  {
    "itemId": "system-design-scalability-patterns",
    "resourceId": "resource.wave1.azure.rate-limiting",
    "supports": "Rate Limiting bảo vệ tài nguyên dùng chung, HTTP 429 Retry-After và chống quá tải",
    "outcomeIds": [
      "system-design-scalability-patterns.outcome.3"
    ],
    "status": "REVIEWED",
    "additionalValue": "Nguồn chính thức (Microsoft Learn, truy cập 2026-12-10) bổ trợ trực tiếp cho bài học & bài tập thực hành."
  }
];
